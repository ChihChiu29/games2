import { useEffect, useState } from 'react';
import { PawPartyBridge } from '../nativeBridge';
import { PlatformBridge } from '../platformBridge';
import type { PawPartyState } from '../types';
import { ConnectivityService } from './connectivityService';

const TRANSIT_TTL_MS = 14 * 86_400_000;
const KICK_COOLDOWN_MS = 7 * 86_400_000;
const KICK_VOTE_THRESHOLD = 3;
const CHEER_HEART_BONUS = 0.1;

function normalizeRoomId(raw: string): string {
  return raw.trim().toUpperCase().replace(/[/\\]/g, '').slice(0, 32);
}

/** Returns today's date in Asia/Taipei (UTC+8) as YYYY-MM-DD. */
function todayTwDate(): string {
  const twMs = Date.now() + 8 * 3600_000;
  return new Date(twMs).toISOString().slice(0, 10);
}

function cheerKvPrefix(day = todayTwDate()): string {
  return `cheered:${day}:`;
}

function cheerKvKey(targetUid: string, day = todayTwDate()): string {
  return `${cheerKvPrefix(day)}${targetUid}`;
}

// Shared reactive in-memory cache + synchronous in-flight guards for OTA cheers & kick votes
let cheeredCacheDay = '';
let cheeredCacheSet = new Set<string>();
let hydratedDay = '';
const cheerListeners = new Set<() => void>();
const inFlightCheers = new Set<string>();
const inFlightKickVotes = new Set<string>();

function ensureCacheDay(): string {
  const today = todayTwDate();
  if (cheeredCacheDay !== today) {
    cheeredCacheDay = today;
    cheeredCacheSet = new Set<string>();
  }
  return today;
}

function notifyCheerListeners() {
  cheerListeners.forEach(fn => fn());
}

async function hydrateTodayCheers(): Promise<void> {
  const today = ensureCacheDay();
  if (hydratedDay === today || !PlatformBridge.isAvailable()) return;
  hydratedDay = today;
  try {
    const prefix = cheerKvPrefix(today);
    const all = await PlatformBridge.kv.getAll(prefix);
    let nextSet: Set<string> | null = null;
    Object.entries(all).forEach(([k, v]) => {
      if (v === '1' && k.startsWith(prefix)) {
        const uid = k.slice(prefix.length);
        if (uid && !cheeredCacheSet.has(uid)) {
          if (!nextSet) nextSet = new Set(cheeredCacheSet);
          nextSet.add(uid);
        }
      }
    });
    if (nextSet) {
      cheeredCacheSet = nextSet;
      notifyCheerListeners();
    }
  } catch {
    hydratedDay = '';
  }
}

/** Reactive hook returning today's OTA-cheered user IDs (hydrated from PlatformBridge.kv). */
export function useOtaCheeredIds(): Set<string> {
  const [, setTick] = useState(0);
  useEffect(() => {
    const listener = () => setTick(t => t + 1);
    cheerListeners.add(listener);
    hydrateTodayCheers();
    return () => {
      cheerListeners.delete(listener);
    };
  }, []);
  ensureCacheDay();
  return cheeredCacheSet;
}

/**
 * OTA-controlled Room Social actions (Daily Cheer + Anonymous Vote-to-Kick).
 * Uses `PlatformBridge` (atomic Firestore `arrayUnion`/`arrayRemove`, KV, & Push Relay)
 * on v4.31+ APKs with automatic fallback to legacy `PawPartyBridge` on pre-v4.31 shells.
 */
export const SocialService = {
  async isCheeredToday(state: PawPartyState, targetUserId: string): Promise<boolean> {
    if (state.cheeredTodayIds.includes(targetUserId)) return true;
    const today = ensureCacheDay();
    if (cheeredCacheSet.has(targetUserId)) return true;
    if (!PlatformBridge.isAvailable()) return false;
    const v = await PlatformBridge.kv.get(cheerKvKey(targetUserId, today));
    if (v === '1') {
      cheeredCacheSet = new Set(cheeredCacheSet);
      cheeredCacheSet.add(targetUserId);
      notifyCheerListeners();
      return true;
    }
    return false;
  },

  async cheerFriend(
    state: PawPartyState,
    targetUserId: string,
    targetDisplayName: string,
  ): Promise<boolean> {
    const roomId = normalizeRoomId(state.profile.roomId || '');
    const selfUid = (state.profile.userId || '').trim();
    if (!roomId || !selfUid || !targetUserId || targetUserId === selfUid) return false;

    if (!PlatformBridge.isAvailable()) {
      PawPartyBridge.cheerFriend(targetUserId, targetDisplayName);
      return true;
    }
    if (ConnectivityService.isOffline(state)) {
      throw new Error('Offline');
    }

    const today = ensureCacheDay();
    if (inFlightCheers.has(targetUserId) || cheeredCacheSet.has(targetUserId)) return false;
    inFlightCheers.add(targetUserId);
    try {
      if (await SocialService.isCheeredToday(state, targetUserId)) return false;

      const nowMs = Date.now();
      const senderName = (state.profile.displayName || 'Friend').trim().slice(0, 32) || 'Friend';
      const evId = `cheer_${nowMs}_${Math.floor(1000 + Math.random() * 9000)}`;

      await PlatformBridge.fs.setDoc(`rooms/${roomId}/socialEvents/${evId}`, {
        id: evId,
        type: 'cheer',
        fromUserId: selfUid,
        fromDisplayName: senderName,
        toUserId: targetUserId,
        heartBonus: CHEER_HEART_BONUS,
        createdAtMs: nowMs,
        expireAt: PlatformBridge.fs.timestampMs(nowMs + TRANSIT_TTL_MS),
      });
      await PlatformBridge.kv.set(cheerKvKey(targetUserId, today), '1');
      cheeredCacheSet = new Set(cheeredCacheSet);
      cheeredCacheSet.add(targetUserId);
      notifyCheerListeners();

      PlatformBridge.push
        .send({
          roomId,
          targets: [{ uid: targetUserId, eventId: evId }],
          type: 'cheer',
          fromName: senderName,
          preview: '',
          openTarget: 'social',
        })
        .catch(() => {});

      return true;
    } finally {
      inFlightCheers.delete(targetUserId);
    }
  },

  async voteToKick(
    state: PawPartyState,
    targetUserId: string,
    targetDisplayName: string,
  ): Promise<{ voted: boolean; kicked: boolean; voteCount: number; skipped?: boolean }> {
    const roomId = normalizeRoomId(state.profile.roomId || '');
    const selfUid = (state.profile.userId || '').trim();
    if (!roomId || !selfUid || !targetUserId || targetUserId === selfUid) {
      return { voted: false, kicked: false, voteCount: 0, skipped: true };
    }

    if (!PlatformBridge.isAvailable()) {
      PawPartyBridge.voteToKick(targetUserId, targetDisplayName);
      // Native ViewModel emits its own infoMessage toast; mark skipped to avoid false (0/3) or double toast
      return { voted: false, kicked: false, voteCount: 0, skipped: true };
    }
    if (ConnectivityService.isOffline(state)) {
      throw new Error('Offline');
    }

    if (inFlightKickVotes.has(targetUserId)) {
      return { voted: false, kicked: false, voteCount: 0, skipped: true };
    }
    inFlightKickVotes.add(targetUserId);
    try {
      const votePath = `rooms/${roomId}/kickVotes/${targetUserId}`;
      const preSnap = await PlatformBridge.fs.getDoc<{ voters?: string[] }>(votePath);
      const curVoters = Array.isArray(preSnap.data?.voters) ? preSnap.data!.voters : [];
      const withdrawing = curVoters.includes(selfUid);
      const nowMs = Date.now();

      // Use server-atomic arrayRemove / arrayUnion so concurrent voters never overwrite each other
      if (withdrawing) {
        await PlatformBridge.fs.updateDoc(votePath, {
          targetUserId,
          voters: PlatformBridge.fs.arrayRemove(selfUid),
          updatedAtMs: nowMs,
        });
      } else {
        await PlatformBridge.fs.setDoc(
          votePath,
          {
            targetUserId,
            voters: PlatformBridge.fs.arrayUnion(selfUid),
            updatedAtMs: nowMs,
            expireAt: PlatformBridge.fs.timestampMs(nowMs + TRANSIT_TTL_MS),
          },
          true,
        );
      }

      // Read authoritative post-mutation voters list
      const postSnap = await PlatformBridge.fs.getDoc<{ voters?: string[] }>(votePath);
      const finalVoters = Array.isArray(postSnap.data?.voters) ? postSnap.data!.voters : [];

      if (finalVoters.length === 0) {
        await PlatformBridge.fs.deleteDoc(votePath).catch(() => {});
        return { voted: false, kicked: false, voteCount: 0 };
      }

      if (finalVoters.length >= KICK_VOTE_THRESHOLD) {
        const bannedUntilMs = nowMs + KICK_COOLDOWN_MS;
        try {
          await PlatformBridge.fs.setDoc(`rooms/${roomId}/kicks/${targetUserId}`, {
            roomId,
            targetUserId,
            kickedAtMs: nowMs,
            bannedUntil: PlatformBridge.fs.timestampMs(bannedUntilMs),
            bannedUntilMs,
            noticed: false,
            expireAt: PlatformBridge.fs.timestampMs(nowMs + TRANSIT_TTL_MS),
          });
        } catch (err) {
          // If a concurrent 3rd/4th voter already finalized the kick and deleted kickVotes, treat as kicked
          const checkSnap = await PlatformBridge.fs.getDoc(votePath).catch(() => null);
          if (checkSnap && !checkSnap.exists) {
            return { voted: true, kicked: true, voteCount: finalVoters.length };
          }
          throw err;
        }
        await PlatformBridge.fs.deleteDoc(`rooms/${roomId}/members/${targetUserId}`).catch(() => {});
        await PlatformBridge.fs.deleteDoc(votePath).catch(() => {});
        return { voted: true, kicked: true, voteCount: finalVoters.length };
      }

      return { voted: !withdrawing, kicked: false, voteCount: finalVoters.length };
    } finally {
      inFlightKickVotes.delete(targetUserId);
    }
  },
};
