import { useEffect, useState } from 'react';
import { AppState, Platform } from 'react-native';
import { PawPartyBridge } from '../nativeBridge';
import { PlatformBridge } from '../platformBridge';
import type { PawPartyState } from '../types';

const POLL_INTERVAL_MS = 5_000;
const PROBE_TIMEOUT_MS = 2_000;
const FOREGROUND_RESUME_DELAY_MS = 300;

export interface ConnectivityCallbacks {
  getState: () => PawPartyState | null;
  hasPendingWork: () => boolean;
  flushAllOutboxes: (opts: { forceOnline: boolean }) => Promise<{ chatSent: number }>;
  onChatSent?: (count: number) => void;
}

// Single source of truth for online/offline across ALL tabs (Party, Social, Pets, Postcards, Dialogs)
let nativeIsOffline = false;
let jsProbeOnline: boolean | null = null;
let inFlightProbe: Promise<boolean> | null = null;
let inFlightRecovery: Promise<boolean> | null = null;
let lastNativeOffline = false;
let registeredCallbacks: ConnectivityCallbacks | null = null;
const listeners = new Set<() => void>();

function notifyListeners() {
  listeners.forEach(fn => {
    try {
      fn();
    } catch {
      // ignore listener errors
    }
  });
}

function computeEffectiveOffline(state?: PawPartyState | null): boolean {
  const nat = state ? Boolean(state.isOffline) : nativeIsOffline;
  // If a recent JS probe confirmed we are offline, reflect it immediately across all tabs
  if (jsProbeOnline === false) return true;
  // If native still reports offline, treat as offline until recovery clears it
  if (nat) return true;
  return false;
}

/**
 * Cheap, deduplicated ~100-byte HEAD probe to detect real internet reachability.
 * Multiple concurrent callers share the exact same in-flight promise.
 */
export async function probeReachability(timeoutMs = PROBE_TIMEOUT_MS): Promise<boolean> {
  if (typeof fetch !== 'function') {
    jsProbeOnline = true;
    return true;
  }
  if (inFlightProbe) return inFlightProbe;

  let p!: Promise<boolean>;
  p = (async (): Promise<boolean> => {
    const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
    let timer: ReturnType<typeof setTimeout> | null = null;
    try {
      const fetchPromise = fetch('https://clients3.google.com/generate_204', {
        method: 'HEAD',
        cache: 'no-store',
        ...(controller ? { signal: controller.signal } : {}),
      });
      fetchPromise.catch(() => {});
      const timeoutPromise = new Promise<never>((_, reject) => {
        timer = setTimeout(() => {
          try {
            controller?.abort();
          } catch {
            // ignore
          }
          reject(new Error('Connectivity probe timeout'));
        }, timeoutMs);
      });
      const resp = await Promise.race([fetchPromise, timeoutPromise]);
      const ok = Boolean(resp && resp.status === 204);
      const prev = jsProbeOnline;
      jsProbeOnline = ok;
      if (prev !== ok) notifyListeners();
      return ok;
    } catch {
      const prev = jsProbeOnline;
      jsProbeOnline = false;
      if (prev !== false) notifyListeners();
      return false;
    } finally {
      if (timer) clearTimeout(timer);
      if (inFlightProbe === p) inFlightProbe = null;
    }
  })();

  inFlightProbe = p;
  return p;
}

/**
 * Reactive hook: SINGLE source of truth for offline status across ALL tabs & dialogs.
 */
export function useIsOffline(state?: PawPartyState | null): boolean {
  const [, setTick] = useState(0);
  useEffect(() => {
    const bump = () => setTick(t => t + 1);
    listeners.add(bump);
    return () => {
      listeners.delete(bump);
    };
  }, []);
  return computeEffectiveOffline(state);
}

/**
 * Unified Connectivity & Recovery Service:
 * - One single `isOffline()` truth shared by Party, Social, Pets, Postcards, and all services.
 * - Cheap 5-second foreground poll ONLY while offline or while pending outbox items exist
 *   (zero battery/network cost when online & clean or when backgrounded).
 * - Unified single-flight recovery: refreshes Auth token, bounces stuck Firestore gRPC network,
 *   syncs Party steps, reloads Postcards/Gacha, and flushes ALL outboxes in one place.
 */
export const ConnectivityService = {
  isOffline(state?: PawPartyState | null): boolean {
    return computeEffectiveOffline(state);
  },

  probeReachability,

  registerCallbacks(callbacks: ConnectivityCallbacks | null): void {
    registeredCallbacks = callbacks;
  },

  /**
   * Manual retry entry point shared by the top Offline banner "Retry" button
   * and Social tab's pending-message "↻" button — one unified recovery path.
   */
  async retryNow(): Promise<boolean> {
    if (!registeredCallbacks) return false;
    return ConnectivityService.recoverOnline(registeredCallbacks, {
      bounceFirestore: true,
    });
  },

  /**
   * Non-bouncing recovery triggered when native itself just transitioned `offline -> online`
   * (e.g. Party tab recovered on reopen): flushes all outboxes & reloads Postcards/Gacha
   * without tearing down the freshly-recovered Firestore gRPC stream.
   */
  async onNativeReconnected(): Promise<boolean> {
    if (!registeredCallbacks) return false;
    return ConnectivityService.recoverOnline(registeredCallbacks, {
      bounceFirestore: false,
      skipProbe: true,
    });
  },

  /**
   * Called from App.tsx whenever a native `PawPartyState` snapshot arrives.
   * Detects native `offline -> online` transitions so Social/Postcards/Outboxes
   * recover immediately in lockstep with Party tab.
   */
  syncNativeState(next: PawPartyState, onNativeReconnected?: () => void): void {
    const nextOffline = Boolean(next.isOffline);
    const transitionedOnline = lastNativeOffline && !nextOffline;
    lastNativeOffline = nextOffline;

    let changed = false;
    if (nativeIsOffline !== nextOffline) {
      nativeIsOffline = nextOffline;
      changed = true;
    }
    // Only clear a prior jsProbeOnline=false when native genuinely transitioned offline -> online
    // (never on unrelated local snapshots like step increments or pet pokes while still offline).
    if (transitionedOnline && jsProbeOnline === false) {
      jsProbeOnline = true;
      changed = true;
    }
    if (changed) notifyListeners();
    if (transitionedOnline) {
      onNativeReconnected?.();
    }
  },

  /**
   * Marks offline immediately when a Firestore/network call fails due to connectivity loss,
   * so all tabs switch to offline in lockstep and the 5s foreground poll starts immediately.
   */
  markProbeOffline(): void {
    if (jsProbeOnline !== false) {
      jsProbeOnline = false;
      notifyListeners();
    }
  },

  /**
   * Unified single-flight online recovery used by:
   * - 5-second foreground poll
   * - App reopen / foreground resume
   * - Native offline -> online transition
   * - Offline banner "Retry" button & Social pending-message "↻" button
   * Returns `true` if device is reachable and recovery ran, `false` if still offline.
   */
  async recoverOnline(
    callbacks: ConnectivityCallbacks,
    options?: { bounceFirestore?: boolean; skipProbe?: boolean },
  ): Promise<boolean> {
    if (inFlightRecovery) return inFlightRecovery;

    let run!: Promise<boolean>;
    run = (async (): Promise<boolean> => {
      const cur = callbacks.getState();
      if (!cur || !cur.initialized || !cur.profile.setupComplete) return false;

      const reachable = options?.skipProbe ? true : await probeReachability(PROBE_TIMEOUT_MS);
      if (!reachable) return false;

      if (jsProbeOnline !== true) {
        jsProbeOnline = true;
        notifyListeners();
      }

      const afterProbe = callbacks.getState();
      if (!afterProbe || !afterProbe.initialized || !afterProbe.profile.setupComplete) return false;

      const shouldBounce = Boolean(options?.bounceFirestore || afterProbe.isOffline);
      if (shouldBounce && PlatformBridge.hasRpc()) {
        try {
          await PlatformBridge.auth.getIdToken(true);
          await PlatformBridge.call('fs.disableNetwork');
          await new Promise(r => setTimeout(r, 150));
          await PlatformBridge.call('fs.enableNetwork');
        } catch {
          // Non-fatal: continue with sync & outbox flush
        }
      }

      // Sync ALL tabs in lockstep: Party steps, Postcards, Gacha, and all JS outboxes
      if (afterProbe.isOffline && !afterProbe.isSyncing) {
        PawPartyBridge.syncSteps();
      }
      PawPartyBridge.loadPostcards();
      PawPartyBridge.loadGachaData();

      const { chatSent } = await callbacks.flushAllOutboxes({ forceOnline: true });
      if (chatSent > 0) {
        callbacks.onChatSent?.(chatSent);
      }
      return true;
    })().finally(() => {
      if (inFlightRecovery === run) inFlightRecovery = null;
    });

    inFlightRecovery = run;
    return run;
  },

  /**
   * Starts the cheap 5-second foreground poll.
   * Active ONLY while `offline || hasPendingWork()` and app is in foreground.
   * Returns a cleanup function for `useEffect`.
   */
  startForegroundMonitor(
    callbacks: ConnectivityCallbacks,
    isActive: boolean,
  ): () => void {
    if (!isActive) return () => {};

    let cancelled = false;
    let timer: ReturnType<typeof setTimeout> | null = null;
    let isForeground = Platform.OS === 'web' || AppState.currentState === 'active';

    const clearTimer = () => {
      if (timer) {
        clearTimeout(timer);
        timer = null;
      }
    };

    const scheduleNext = (delayMs: number) => {
      clearTimer();
      if (cancelled || !isForeground) return;
      timer = setTimeout(async () => {
        timer = null;
        if (cancelled || !isForeground) return;
        const cur = callbacks.getState();
        if (!cur || !cur.initialized || !cur.profile.setupComplete) return;

        const stillNeedsRecovery =
          computeEffectiveOffline(cur) || callbacks.hasPendingWork();
        if (stillNeedsRecovery) {
          await ConnectivityService.recoverOnline(callbacks, {
            bounceFirestore: Boolean(cur.isOffline),
          }).catch(() => {});
        }

        // Always keep the 5s foreground loop alive while mounted; ConnectivityMonitor's
        // useEffect cleanup cancels it immediately once `shouldMonitor` flips to false.
        if (!cancelled && isForeground) {
          scheduleNext(POLL_INTERVAL_MS);
        }
      }, delayMs);
    };

    // Start polling every 5 seconds while offline / pending work exists
    scheduleNext(POLL_INTERVAL_MS);

    const sub = AppState?.addEventListener?.('change', next => {
      isForeground = next === 'active';
      if (isForeground) {
        // Immediate cheap probe on reopen/resume (300ms) instead of waiting 5s
        scheduleNext(FOREGROUND_RESUME_DELAY_MS);
      } else {
        clearTimer();
      }
    });

    return () => {
      cancelled = true;
      clearTimer();
      sub?.remove?.();
    };
  },
};
