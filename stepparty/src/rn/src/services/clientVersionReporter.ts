import { useEffect } from 'react';
import { PlatformBridge } from '../platformBridge';
import type { PawPartyState } from '../types';
import { ConnectivityService, useIsOffline } from './connectivityService';

/**
 * Single owner for reporting the client's installed native + OTA version to
 * Firestore `users/${uid}`.
 *
 * Data channel: Client -> Server Push (best-effort async, 0ms UI impact).
 * Writes ONCE per version change (comparing against local KV
 * `last_reported_client_version_v1:${uid}`), so normal launches perform 0
 * Firestore writes, and offline/failed writes automatically retry on reconnect.
 */

const KV_PREFIX = 'last_reported_client_version_v1:';
const inFlightKeys = new Set<string>();
const reportedThisSession = new Map<string, string>();

export interface ClientVersionSnapshot {
  uid: string;
  nativeVersionName: string;
  nativeVersionCode: number;
  activeJsVersion: string;
  isUsingOta: boolean;
}

export function buildClientVersionFingerprint(s: Omit<ClientVersionSnapshot, 'uid'>): string {
  return `${s.nativeVersionCode}|${s.nativeVersionName}|${s.activeJsVersion}|${s.isUsingOta ? 'ota' : 'bundled'}`;
}

export async function reportClientVersionIfChanged(
  snapshot: ClientVersionSnapshot,
): Promise<boolean> {
  const uid = snapshot.uid.trim();
  const nativeVersionName = snapshot.nativeVersionName.trim();
  const activeJsVersion = snapshot.activeJsVersion.trim();
  if (
    !uid ||
    !nativeVersionName ||
    !activeJsVersion ||
    !PlatformBridge.isAvailable() ||
    ConnectivityService.isOffline()
  ) {
    return false;
  }

  const fingerprint = buildClientVersionFingerprint({
    nativeVersionName,
    nativeVersionCode: snapshot.nativeVersionCode,
    activeJsVersion,
    isUsingOta: snapshot.isUsingOta,
  });

  if (reportedThisSession.get(uid) === fingerprint) {
    return false;
  }

  const inflightKey = `${uid}::${fingerprint}`;
  if (inFlightKeys.has(inflightKey)) {
    return false;
  }

  inFlightKeys.add(inflightKey);
  try {
    const kvKey = `${KV_PREFIX}${uid}`;
    const lastReported = await PlatformBridge.kv.get(kvKey).catch(() => null);
    if (lastReported === fingerprint) {
      reportedThisSession.set(uid, fingerprint);
      return false;
    }

    await PlatformBridge.fs.setDoc(
      `users/${uid}`,
      {
        appVersionName: nativeVersionName,
        appVersionCode: snapshot.nativeVersionCode,
        otaBundleVersion: activeJsVersion,
        isUsingOta: snapshot.isUsingOta,
        versionUpdatedAtMs: Date.now(),
      },
      true,
    );

    reportedThisSession.set(uid, fingerprint);
    await PlatformBridge.kv.set(kvKey, fingerprint).catch(() => {});
    return true;
  } catch {
    // Best-effort: leave KV and session cache untouched so reconnect / next launch retries.
    return false;
  } finally {
    inFlightKeys.delete(inflightKey);
  }
}

export function useClientVersionReporter(state: PawPartyState | null) {
  const isOffline = useIsOffline();
  const initialized = Boolean(state?.initialized);
  const uid = (state?.profile?.userId ?? '').trim();
  const nativeVersionName = (state?.nativeVersionName ?? '').trim();
  const nativeVersionCode =
    typeof state?.nativeVersionCode === 'number' && Number.isFinite(state.nativeVersionCode)
      ? state.nativeVersionCode
      : 0;
  const activeJsVersion = (state?.activeJsVersion ?? '').trim();
  const isUsingOta = Boolean(state?.isUsingOta);

  useEffect(() => {
    if (!initialized || !uid || isOffline || !nativeVersionName || !activeJsVersion) return;
    void reportClientVersionIfChanged({
      uid,
      nativeVersionName,
      nativeVersionCode,
      activeJsVersion,
      isUsingOta,
    });
  }, [initialized, uid, isOffline, nativeVersionName, nativeVersionCode, activeJsVersion, isUsingOta]);
}
