import { useEffect, useState } from 'react';
import { PawPartyBridge } from '../nativeBridge';
import type { PawPartyState } from '../types';

const OVERLAY_TTL_MS = 8000;

interface SquadOverlay {
  squad: string[];
  expiresAtMs: number;
}

interface LeadOverlay {
  avatarId: string;
  expiresAtMs: number;
}

let squadOverlay: SquadOverlay | null = null;
let leadOverlay: LeadOverlay | null = null;
const listeners = new Set<() => void>();

function notify() {
  listeners.forEach(fn => fn());
}

function scheduleExpiry() {
  setTimeout(() => {
    const now = Date.now();
    let changed = false;
    if (squadOverlay && squadOverlay.expiresAtMs <= now) {
      squadOverlay = null;
      changed = true;
    }
    if (leadOverlay && leadOverlay.expiresAtMs <= now) {
      leadOverlay = null;
      changed = true;
    }
    if (changed) notify();
  }, OVERLAY_TTL_MS + 40);
}

function nativeSquadOf(state: PawPartyState): string[] {
  return (
    state.profile.equippedPetIds ??
    (state.profile.avatarType === 'preset' ? [state.profile.avatarId] : [])
  );
}

function arraysEqual(a: string[], b: string[]): boolean {
  return a.length === b.length && a.every((v, i) => v === b[i]);
}

/**
 * Single 0ms optimistic overlay for Walk Squad & Lead Pet changes (echo-convergent + 8s TTL).
 */
export function useEffectiveSquad(state: PawPartyState): {
  squad: string[];
  leadAvatarId: string | null;
} {
  const [, setTick] = useState(0);

  useEffect(() => {
    const bump = () => setTick(t => t + 1);
    listeners.add(bump);
    return () => {
      listeners.delete(bump);
    };
  }, []);

  // Echo convergence: prune once native profile matches
  useEffect(() => {
    let changed = false;
    const now = Date.now();
    const natSquad = nativeSquadOf(state);
    if (squadOverlay && (arraysEqual(squadOverlay.squad, natSquad) || squadOverlay.expiresAtMs <= now)) {
      squadOverlay = null;
      changed = true;
    }
    const natLead = state.profile.avatarType === 'preset' ? state.profile.avatarId : null;
    if (leadOverlay && (leadOverlay.avatarId === natLead || leadOverlay.expiresAtMs <= now)) {
      leadOverlay = null;
      changed = true;
    }
    if (changed) notify();
  }, [state.profile.equippedPetIds, state.profile.avatarType, state.profile.avatarId]);

  const now = Date.now();
  const squad =
    squadOverlay && squadOverlay.expiresAtMs > now ? squadOverlay.squad : nativeSquadOf(state);
  const leadAvatarId =
    leadOverlay && leadOverlay.expiresAtMs > now
      ? leadOverlay.avatarId
      : state.profile.avatarType === 'preset'
        ? state.profile.avatarId
        : null;

  return { squad, leadAvatarId };
}

export const ProfileStore = {
  /** 0ms optimistic Walk Squad toggle + background native persistence. */
  toggleWalkSquadPet(state: PawPartyState, petId: string): { nextSquad: string[]; joined: boolean } {
    const now = Date.now();
    const cur =
      squadOverlay && squadOverlay.expiresAtMs > now
        ? [...squadOverlay.squad]
        : [...nativeSquadOf(state)];
    const activeLead =
      leadOverlay && leadOverlay.expiresAtMs > now
        ? leadOverlay.avatarId
        : state.profile.avatarType === 'preset'
          ? state.profile.avatarId
          : null;
    const idx = cur.indexOf(petId);
    let joined = false;
    const exp = now + OVERLAY_TTL_MS;
    if (idx >= 0) {
      if (cur.length > 1) {
        cur.splice(idx, 1);
        // Mirror native behavior: removing the current Lead Pet promotes `cur[0]` to Lead Pet
        if (state.profile.avatarType === 'preset' && (idx === 0 || petId === activeLead) && cur[0]) {
          leadOverlay = { avatarId: cur[0], expiresAtMs: exp };
        }
      }
    } else if (cur.length < 3) {
      cur.push(petId);
      joined = true;
    }
    squadOverlay = { squad: cur, expiresAtMs: exp };
    notify();
    scheduleExpiry();
    PawPartyBridge.toggleWalkSquadPet(petId);
    return { nextSquad: cur, joined };
  },

  /** 0ms optimistic Lead Pet switch + background native persistence. */
  setLeadPet(
    state: PawPartyState,
    params: {
      avatarId: string;
      avatarFrame1Url?: string | null;
      avatarFrame2Url?: string | null;
      displayLabel: string;
    },
  ): void {
    const exp = Date.now() + OVERLAY_TTL_MS;
    leadOverlay = { avatarId: params.avatarId, expiresAtMs: exp };
    const cur =
      squadOverlay && squadOverlay.expiresAtMs > Date.now()
        ? [...squadOverlay.squad]
        : [...nativeSquadOf(state)];
    const filtered = cur.filter(id => id !== params.avatarId);
    squadOverlay = {
      squad: [params.avatarId, ...filtered].slice(0, 3),
      expiresAtMs: exp,
    };
    notify();
    scheduleExpiry();
    PawPartyBridge.equipAvatar({
      avatarType: 'preset',
      avatarId: params.avatarId,
      avatarFrame1Url: params.avatarFrame1Url,
      avatarFrame2Url: params.avatarFrame2Url,
      displayLabel: params.displayLabel,
    });
  },
};
