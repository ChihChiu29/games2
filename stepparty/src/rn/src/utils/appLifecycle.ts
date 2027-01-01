import { useEffect, useState } from 'react';
import { AppState, Platform, type AppStateStatus } from 'react-native';

/**
 * Single centralized AppState lifecycle owner for the entire RN app.
 * Registers ONE native `AppState.addEventListener('change', ...)` listener
 * instead of 11+ scattered listeners across tabs, hooks, and services.
 */

type ActiveListener = (active: boolean) => void;

let currentActive: boolean =
  Platform.OS === 'web' || AppState.currentState === 'active';
let initialized = false;
const listeners = new Set<ActiveListener>();

function ensureSubscribed() {
  if (initialized || Platform.OS === 'web') return;
  initialized = true;
  AppState?.addEventListener?.('change', (next: AppStateStatus) => {
    const nextActive = next === 'active';
    if (nextActive === currentActive) return;
    currentActive = nextActive;
    listeners.forEach(fn => {
      try {
        fn(nextActive);
      } catch {
        // ignore listener errors
      }
    });
  });
}

/** Synchronous check: true when the app is currently in the foreground (or on web). */
export function isAppActive(): boolean {
  ensureSubscribed();
  return currentActive;
}

/** Subscribe to foreground/background boolean transitions. Returns unsubscribe function. */
export function subscribeAppActive(cb: ActiveListener): () => void {
  ensureSubscribed();
  listeners.add(cb);
  return () => {
    listeners.delete(cb);
  };
}

/** Subscribe to app foreground resume events (`background/inactive -> active`). */
export function onAppResume(cb: () => void): () => void {
  return subscribeAppActive(active => {
    if (active) cb();
  });
}

/** Subscribe to app background/inactive events (`active -> background/inactive`). */
export function onAppBackground(cb: () => void): () => void {
  return subscribeAppActive(active => {
    if (!active) cb();
  });
}

/** React hook returning live `isAppActive` boolean backed by the single AppState listener. */
export function useAppActive(): boolean {
  const [active, setActive] = useState<boolean>(() => isAppActive());
  useEffect(() => {
    setActive(isAppActive());
    return subscribeAppActive(setActive);
  }, []);
  return active;
}
