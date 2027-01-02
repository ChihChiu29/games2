import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Animated,
  Easing,
  type GestureResponderEvent,
  type LayoutChangeEvent,
  PanResponder,
  Pressable,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { PetSprite } from '../components/PetSprite';
import { RELIEF_TRANSPARENT_BOX, ReliefBackdrop } from '../components/ui';
import { petDisplayName, t3 } from '../i18n';
import { PetAwakeningStore, usePetAwakeningVersion } from '../services/petAwakeningStore';
import { getEffectivePetHeart, usePetCareVersion } from '../services/petCareStore';
import { PlatformBridge } from '../platformBridge';
import { COLORS, getUiTheme } from '../theme';
import type { GachaSkin, PawPartyState } from '../types';
import { useAppActive } from '../utils/appLifecycle';

export interface ParkPetItem {
  key: string;
  id: string;
  label: string;
  ownerName?: string;
  avatarType: string;
  avatarBase64?: string | null;
  frame1Url?: string | null;
  frame2Url?: string | null;
  rarity?: 'common' | 'rare' | 'epic' | 'legend';
  hearts?: number;
  awakeningLevel?: number;
  skin?: GachaSkin;
}

interface PetParkPaneProps {
  state: PawPartyState;
  allUnlockedSkins: GachaSkin[];
  onOpenPetCare: (skin: GachaSkin) => void;
  isActive?: boolean;
}

type PetMood = 'walking' | 'resting' | 'napping' | 'excited';

interface TreatSpot {
  id: number;
  x: number;
  y: number;
  emoji: string;
}

interface PetMotionTrack {
  startX: number;
  startY: number;
  targetX: number;
  targetY: number;
  startMs: number;
  durationMs: number;
  busy: boolean;
  onBump: (pushX: number, pushY: number, symbol: string | null) => void;
}

interface RoamingPetProps {
  pet: ParkPetItem;
  bounds: { w: number; h: number };
  initialX: number;
  initialY: number;
  treat: TreatSpot | null;
  chasingTreat: boolean;
  isActive: boolean;
  selected: boolean;
  trackerRef: React.MutableRefObject<Map<string, PetMotionTrack>>;
  onTap: (pet: ParkPetItem) => void;
}

const MAX_VISIBLE_PETS = 18;
const PET_SIZE = 48;
const TREAT_EMOJIS = ['🍓', '🍪', '🦴', '🐟', '🧁', '🥕'];
const HAPPY_EMOTES = ['💕', '✨', '🎵', '🐾', '💛'];
const BUMP_EMOTE_PAIRS: [string, string][] = [
  ['💫', '💥'],
  ['💕', '💕'],
  ['💬', '🎵'],
  ['✨', '🌟'],
  ['🐾', '💛'],
];

function estimatePetPos(t: PetMotionTrack, now: number): { x: number; y: number } {
  if (t.durationMs <= 0) return { x: t.targetX, y: t.targetY };
  const p = clamp((now - t.startMs) / t.durationMs, 0, 1);
  return {
    x: t.startX + (t.targetX - t.startX) * p,
    y: t.startY + (t.targetY - t.startY) * p,
  };
}

function clamp(v: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, v));
}

function randomInRange(lo: number, hi: number): number {
  if (hi <= lo) return lo;
  return lo + Math.random() * (hi - lo);
}

/**
 * Single roaming pet inside the Pet Park.
 * Uses native-driver Animated.timing for smooth 60fps wandering on Android without JS-bridge spam.
 */
const RoamingPet: React.FC<RoamingPetProps> = React.memo(
  ({ pet, bounds, initialX, initialY, treat, chasingTreat, isActive, selected, trackerRef, onTap }) => {
    const posX = useRef(new Animated.Value(initialX)).current;
    const posY = useRef(new Animated.Value(initialY)).current;
    const hopY = useRef(new Animated.Value(0)).current;
    const bodyScaleX = useRef(new Animated.Value(1)).current;
    const bodyScaleY = useRef(new Animated.Value(1)).current;
    const combinedY = useRef(Animated.add(posY, hopY)).current;
    const curPosRef = useRef({ x: initialX, y: initialY });
    const animRef = useRef<Animated.CompositeAnimation | null>(null);
    const bodyAnimRef = useRef<Animated.CompositeAnimation | null>(null);
    const hopAnimRef = useRef<Animated.CompositeAnimation | null>(null);
    const motionGenRef = useRef(0);
    const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
    const emoteTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
    const mountedRef = useRef(true);

    const [facing, setFacing] = useState<1 | -1>(() => (Math.random() < 0.5 ? 1 : -1));
    const [mood, setMood] = useState<PetMood>('walking');
    const [emote, setEmote] = useState<string | null>(null);
    const [zRow, setZRow] = useState<number>(Math.round(initialY));

    const boundsRef = useRef(bounds);
    boundsRef.current = bounds;
    const isActiveRef = useRef(isActive);
    isActiveRef.current = isActive;
    const onBumpRef = useRef<(pushX: number, pushY: number, symbol: string | null) => void>(() => {});
    const onFlickRef = useRef<(dx: number, dy: number, vx: number, vy: number) => void>(() => {});
    const onTapPetRef = useRef<() => void>(() => {});

    const updateTrack = useCallback(
      (startX: number, startY: number, targetX: number, targetY: number, durationMs: number, busy = false) => {
        if (!mountedRef.current) return;
        trackerRef.current.set(pet.key, {
          startX,
          startY,
          targetX,
          targetY,
          startMs: Date.now(),
          durationMs,
          busy,
          onBump: (px, py, sym) => onBumpRef.current(px, py, sym),
        });
      },
      [pet.key, trackerRef],
    );

    const clearMotion = useCallback(() => {
      motionGenRef.current += 1;
      if (timerRef.current) {
        clearTimeout(timerRef.current);
        timerRef.current = null;
      }
      if (animRef.current) {
        animRef.current.stop();
        animRef.current = null;
      }
      if (bodyAnimRef.current) {
        bodyAnimRef.current.stop();
        bodyAnimRef.current = null;
        bodyScaleX.setValue(1);
        bodyScaleY.setValue(1);
      }
      if (hopAnimRef.current) {
        hopAnimRef.current.stop();
        hopAnimRef.current = null;
        hopY.setValue(0);
      }
    }, [bodyScaleX, bodyScaleY, hopY]);

    const showBriefEmote = useCallback((symbol: string, ms = 1400) => {
      if (emoteTimerRef.current) clearTimeout(emoteTimerRef.current);
      setEmote(symbol);
      emoteTimerRef.current = setTimeout(() => {
        if (mountedRef.current) setEmote(null);
      }, ms);
    }, []);

    const triggerHop = useCallback((height = 14) => {
      if (hopAnimRef.current) {
        hopAnimRef.current.stop();
        hopAnimRef.current = null;
      }
      const anim = Animated.sequence([
        Animated.timing(hopY, {
          toValue: -height,
          duration: 160,
          easing: Easing.out(Easing.quad),
          useNativeDriver: true,
        }),
        Animated.timing(hopY, {
          toValue: 0,
          duration: 210,
          easing: Easing.bounce,
          useNativeDriver: true,
        }),
      ]);
      hopAnimRef.current = anim;
      anim.start(({ finished }) => {
        if (finished && hopAnimRef.current === anim) {
          hopAnimRef.current = null;
        }
      });
    }, [hopY]);

    const triggerStretch = useCallback(() => {
      if (bodyAnimRef.current) {
        bodyAnimRef.current.stop();
        bodyAnimRef.current = null;
      }
      const anim = Animated.sequence([
        Animated.parallel([
          Animated.timing(bodyScaleX, { toValue: 1.14, duration: 360, easing: Easing.inOut(Easing.quad), useNativeDriver: true }),
          Animated.timing(bodyScaleY, { toValue: 0.88, duration: 360, easing: Easing.inOut(Easing.quad), useNativeDriver: true }),
        ]),
        Animated.delay(240),
        Animated.parallel([
          Animated.timing(bodyScaleX, { toValue: 0.94, duration: 280, easing: Easing.inOut(Easing.quad), useNativeDriver: true }),
          Animated.timing(bodyScaleY, { toValue: 1.08, duration: 280, easing: Easing.inOut(Easing.quad), useNativeDriver: true }),
        ]),
        Animated.parallel([
          Animated.timing(bodyScaleX, { toValue: 1, duration: 220, easing: Easing.out(Easing.quad), useNativeDriver: true }),
          Animated.timing(bodyScaleY, { toValue: 1, duration: 220, easing: Easing.out(Easing.quad), useNativeDriver: true }),
        ]),
      ]);
      bodyAnimRef.current = anim;
      anim.start(() => {
        if (bodyAnimRef.current === anim) {
          bodyAnimRef.current = null;
        }
      });
    }, [bodyScaleX, bodyScaleY]);

    const scheduleNextAction = useCallback(
      (delayMs?: number) => {
        clearMotion();
        if (!mountedRef.current || !isActiveRef.current) return;
        const { w, h } = boundsRef.current;
        if (w < PET_SIZE + 16 || h < PET_SIZE + 40) return;

        const wait = delayMs ?? Math.round(randomInRange(1200, 3600));
        timerRef.current = setTimeout(() => {
          if (!mountedRef.current || !isActiveRef.current) return;
          const roll = Math.random();

          // 14% chance: cozy nap with gentle breathing (pure body animation, no floating emoji)
          if (roll < 0.14) {
            setMood('napping');
            setEmote(null);
            updateTrack(curPosRef.current.x, curPosRef.current.y, curPosRef.current.x, curPosRef.current.y, 0, true);
            const breath = Animated.loop(
              Animated.sequence([
                Animated.timing(bodyScaleY, { toValue: 0.91, duration: 900, easing: Easing.inOut(Easing.sin), useNativeDriver: true }),
                Animated.timing(bodyScaleY, { toValue: 1.03, duration: 900, easing: Easing.inOut(Easing.sin), useNativeDriver: true }),
              ]),
            );
            bodyAnimRef.current = breath;
            breath.start();
            timerRef.current = setTimeout(() => {
              if (!mountedRef.current) return;
              scheduleNextAction(Math.round(randomInRange(600, 1400)));
            }, Math.round(randomInRange(3800, 6600)));
            return;
          }

          // 14% chance: lazy stretch / yawn (schedule next AFTER stretch finishes so clearMotion doesn't kill it!)
          if (roll < 0.28) {
            setMood('resting');
            setEmote(null);
            updateTrack(curPosRef.current.x, curPosRef.current.y, curPosRef.current.x, curPosRef.current.y, 0, false);
            triggerStretch();
            timerRef.current = setTimeout(() => {
              if (!mountedRef.current || !isActiveRef.current) return;
              scheduleNextAction(Math.round(randomInRange(900, 2200)));
            }, 1250);
            return;
          }

          // 12% chance: curious look-around (flips left/right)
          if (roll < 0.40) {
            setMood('resting');
            setEmote(null);
            updateTrack(curPosRef.current.x, curPosRef.current.y, curPosRef.current.x, curPosRef.current.y, 0, false);
            setFacing(prev => (prev === 1 ? -1 : 1));
            timerRef.current = setTimeout(() => {
              if (!mountedRef.current || !isActiveRef.current) return;
              setFacing(prev => (prev === 1 ? -1 : 1));
              scheduleNextAction(Math.round(randomInRange(1400, 2800)));
            }, Math.round(randomInRange(700, 1100)));
            return;
          }

          // 11% chance: joyful little double-hop in place
          if (roll < 0.51) {
            setMood('excited');
            setEmote(null);
            updateTrack(curPosRef.current.x, curPosRef.current.y, curPosRef.current.x, curPosRef.current.y, 0, false);
            triggerHop(10);
            timerRef.current = setTimeout(() => {
              if (!mountedRef.current || !isActiveRef.current) return;
              triggerHop(8);
              timerRef.current = setTimeout(() => {
                if (!mountedRef.current) return;
                setMood('resting');
                scheduleNextAction(Math.round(randomInRange(1600, 3200)));
              }, 450);
            }, 340);
            return;
          }

          // Otherwise: slow, peaceful stroll across the meadow (15% chance to stroll toward a friend)
          const { w: bw, h: bh } = boundsRef.current;
          const minX = 6;
          const maxX = Math.max(minX, bw - PET_SIZE - 6);
          const minY = Math.round(bh * 0.22); // Keep pets on the grass below the sky
          const maxY = Math.max(minY, bh - PET_SIZE - 14);

          const cur = curPosRef.current;
          let tx = clamp(cur.x + randomInRange(-95, 95), minX, maxX);
          let ty = clamp(cur.y + randomInRange(-65, 65), minY, maxY);

          if (roll >= 0.51 && roll < 0.66 && trackerRef.current.size > 1) {
            const others: PetMotionTrack[] = [];
            trackerRef.current.forEach((tr, k) => {
              if (k !== pet.key && !tr.busy) others.push(tr);
            });
            if (others.length > 0) {
              const buddy = others[Math.floor(Math.random() * others.length)];
              const bPos = estimatePetPos(buddy, Date.now());
              tx = clamp(bPos.x + randomInRange(-24, 24), minX, maxX);
              ty = clamp(bPos.y + randomInRange(-18, 18), minY, maxY);
            }
          }

          const dx = tx - cur.x;
          const dy = ty - cur.y;
          const dist = Math.hypot(dx, dy);
          if (dist < 10) {
            scheduleNextAction(1000);
            return;
          }

          setFacing(dx >= 0 ? 1 : -1);
          setMood('walking');
          setEmote(null);
          setZRow(Math.round(ty));

          // Leisurely slow pace: 18–30 px/sec
          const speedPxPerSec = randomInRange(18, 30);
          const duration = clamp(Math.round((dist / speedPxPerSec) * 1000), 1100, 6200);
          updateTrack(cur.x, cur.y, tx, ty, duration, false);

          const anim = Animated.parallel([
            Animated.timing(posX, {
              toValue: tx,
              duration,
              easing: Easing.inOut(Easing.quad),
              useNativeDriver: true,
            }),
            Animated.timing(posY, {
              toValue: ty,
              duration,
              easing: Easing.inOut(Easing.quad),
              useNativeDriver: true,
            }),
          ]);
          animRef.current = anim;
          anim.start(({ finished }) => {
            if (finished && mountedRef.current) {
              curPosRef.current = { x: tx, y: ty };
              updateTrack(tx, ty, tx, ty, 0, false);
              if (isActiveRef.current) {
                setMood('resting');
                scheduleNextAction();
              }
            }
          });
        }, wait);
      },
      [bodyScaleY, clearMotion, pet.key, posX, posY, showBriefEmote, trackerRef, triggerHop, triggerStretch, updateTrack],
    );

    // Handle playful pet-to-pet bump: gentle recoil hop, emote only occasionally
    onBumpRef.current = (pushX: number, pushY: number, symbol: string | null) => {
      if (!mountedRef.current || !isActiveRef.current) return;
      clearMotion();
      const gen = motionGenRef.current;
      posX.stopAnimation(vx => {
        if (motionGenRef.current !== gen) return;
        curPosRef.current.x = vx;
        posY.stopAnimation(vy => {
          if (motionGenRef.current !== gen || !mountedRef.current || !isActiveRef.current) return;
          curPosRef.current.y = vy;
          const { w: bw, h: bh } = boundsRef.current;
          const minX = 6;
          const maxX = Math.max(minX, bw - PET_SIZE - 6);
          const minY = Math.round(bh * 0.22);
          const maxY = Math.max(minY, bh - PET_SIZE - 14);
          const tx = clamp(vx + pushX * 22, minX, maxX);
          const ty = clamp(vy + pushY * 18, minY, maxY);

          setFacing(pushX < 0 ? 1 : -1);
          setMood('resting');
          setZRow(Math.round(ty));
          triggerHop(9);
          if (symbol) showBriefEmote(symbol, 1300);
          updateTrack(vx, vy, tx, ty, 320, false);

          const anim = Animated.parallel([
            Animated.timing(posX, {
              toValue: tx,
              duration: 320,
              easing: Easing.out(Easing.back(1.2)),
              useNativeDriver: true,
            }),
            Animated.timing(posY, {
              toValue: ty,
              duration: 320,
              easing: Easing.out(Easing.back(1.2)),
              useNativeDriver: true,
            }),
          ]);
          animRef.current = anim;
          anim.start(({ finished }) => {
            if (finished && mountedRef.current) {
              curPosRef.current = { x: tx, y: ty };
              updateTrack(tx, ty, tx, ty, 0, false);
              setMood('resting');
              scheduleNextAction(Math.round(randomInRange(1400, 2800)));
            }
          });
        });
      });
    };

    // Flick / push gesture: launch pet smoothly across the grass with arc hop & deceleration
    onFlickRef.current = (dx: number, dy: number, gvx: number, gvy: number) => {
      if (!mountedRef.current || !isActiveRef.current) return;
      clearMotion();
      const gen = motionGenRef.current;
      if (PlatformBridge.isAvailable()) {
        PlatformBridge.haptics.trigger('medium').catch(() => {});
      }
      posX.stopAnimation(curX => {
        if (motionGenRef.current !== gen) return;
        curPosRef.current.x = curX;
        posY.stopAnimation(curY => {
          if (motionGenRef.current !== gen || !mountedRef.current || !isActiveRef.current) return;
          curPosRef.current.y = curY;
          const { w: bw, h: bh } = boundsRef.current;
          const minX = 6;
          const maxX = Math.max(minX, bw - PET_SIZE - 6);
          const minY = Math.round(bh * 0.22);
          const maxY = Math.max(minY, bh - PET_SIZE - 14);

          // Combine swipe direction + velocity into a crisp 65-185px push distance
          const dirX = Math.abs(gvx) > 0.08 ? gvx * 180 + dx * 0.9 : dx * 2.2;
          const dirY = Math.abs(gvy) > 0.08 ? gvy * 180 + dy * 0.9 : dy * 2.2;
          const rawDist = Math.hypot(dirX, dirY);
          const clampedDist = clamp(rawDist, 65, 185);
          const ux = rawDist > 0.01 ? dirX / rawDist : 1;
          const uy = rawDist > 0.01 ? dirY / rawDist : 0;

          const tx = clamp(curX + ux * clampedDist, minX, maxX);
          const ty = clamp(curY + uy * clampedDist, minY, maxY);
          const actualDist = Math.hypot(tx - curX, ty - curY);
          const duration = clamp(Math.round(380 + actualDist * 1.9), 420, 740);

          setFacing(ux >= 0 ? 1 : -1);
          setMood('excited');
          setZRow(Math.round(ty));
          triggerHop(22);
          updateTrack(curX, curY, tx, ty, duration, true);

          const anim = Animated.parallel([
            Animated.timing(posX, {
              toValue: tx,
              duration,
              easing: Easing.out(Easing.cubic),
              useNativeDriver: true,
            }),
            Animated.timing(posY, {
              toValue: ty,
              duration,
              easing: Easing.out(Easing.cubic),
              useNativeDriver: true,
            }),
          ]);
          animRef.current = anim;
          anim.start(({ finished }) => {
            if (finished && mountedRef.current) {
              curPosRef.current = { x: tx, y: ty };
              updateTrack(tx, ty, tx, ty, 0, false);
              setMood('resting');
              scheduleNextAction(Math.round(randomInRange(1400, 2600)));
            }
          });
        });
      });
    };

    // Start / pause wandering loop based on active state & valid layout bounds
    useEffect(() => {
      mountedRef.current = true;
      if (isActive && bounds.w > PET_SIZE + 16 && bounds.h > PET_SIZE + 40) {
        // Clamp initial position inside actual bounds
        const cx = clamp(curPosRef.current.x, 6, Math.max(6, bounds.w - PET_SIZE - 6));
        const cy = clamp(
          curPosRef.current.y,
          Math.round(bounds.h * 0.22),
          Math.max(Math.round(bounds.h * 0.22), bounds.h - PET_SIZE - 14),
        );
        curPosRef.current = { x: cx, y: cy };
        posX.setValue(cx);
        posY.setValue(cy);
        setZRow(Math.round(cy));
        updateTrack(cx, cy, cx, cy, 0, false);
        scheduleNextAction(Math.round(randomInRange(150, 1200)));
      } else {
        clearMotion();
        posX.stopAnimation(v => {
          curPosRef.current.x = v;
        });
        posY.stopAnimation(v => {
          curPosRef.current.y = v;
        });
      }
      return () => {
        mountedRef.current = false;
        trackerRef.current.delete(pet.key);
        clearMotion();
        if (emoteTimerRef.current) clearTimeout(emoteTimerRef.current);
      };
    }, [bounds.w, bounds.h, isActive, clearMotion, pet.key, posX, posY, scheduleNextAction, trackerRef, updateTrack]);

    // Excitedly run toward a tossed treat if selected as one of the chasers
    useEffect(() => {
      if (!treat || !chasingTreat || !isActive) return;
      const { w, h } = boundsRef.current;
      if (w < PET_SIZE + 16 || h < PET_SIZE + 40) return;

      let cancelled = false;
      clearMotion();
      const gen = motionGenRef.current;
      posX.stopAnimation(vx => {
        if (cancelled || motionGenRef.current !== gen) return;
        curPosRef.current.x = vx;
        posY.stopAnimation(vy => {
          if (cancelled || motionGenRef.current !== gen || !mountedRef.current || !isActiveRef.current) return;
          curPosRef.current.y = vy;
          const { w: bw, h: bh } = boundsRef.current;
          const minX = 6;
          const maxX = Math.max(minX, bw - PET_SIZE - 6);
          const minY = Math.round(bh * 0.22);
          const maxY = Math.max(minY, bh - PET_SIZE - 14);

          // Spread pets slightly around the treat so they don't stack on one pixel
          const angle = Math.random() * Math.PI * 2;
          const radius = randomInRange(14, 34);
          const tx = clamp(treat.x - PET_SIZE / 2 + Math.cos(angle) * radius, minX, maxX);
          const ty = clamp(treat.y - PET_SIZE / 2 + Math.sin(angle) * radius, minY, maxY);

          const dx = tx - vx;
          const dy = ty - vy;
          const dist = Math.hypot(dx, dy);

          setFacing(dx >= 0 ? 1 : -1);
          setMood('excited');
          setEmote(null);
          setZRow(Math.round(ty));

          const duration = clamp(Math.round((dist / 115) * 1000), 320, 1900);
          // Mark busy=true while chasing treat so pet-to-pet bumps don't abort the treat chase
          updateTrack(vx, vy, tx, ty, duration, true);
          const anim = Animated.parallel([
            Animated.timing(posX, {
              toValue: tx,
              duration,
              easing: Easing.out(Easing.cubic),
              useNativeDriver: true,
            }),
            Animated.timing(posY, {
              toValue: ty,
              duration,
              easing: Easing.out(Easing.cubic),
              useNativeDriver: true,
            }),
          ]);
          animRef.current = anim;
          anim.start(({ finished }) => {
            if (finished && !cancelled && mountedRef.current) {
              curPosRef.current = { x: tx, y: ty };
              updateTrack(tx, ty, tx, ty, 0, false);
              setMood('resting');
              triggerHop();
              scheduleNextAction(Math.round(randomInRange(1800, 3000)));
            }
          });
        });
      });
      return () => {
        cancelled = true;
        clearMotion();
        posX.stopAnimation(v => {
          curPosRef.current.x = v;
        });
        posY.stopAnimation(v => {
          curPosRef.current.y = v;
        });
        if (mountedRef.current && isActiveRef.current) {
          updateTrack(curPosRef.current.x, curPosRef.current.y, curPosRef.current.x, curPosRef.current.y, 0, false);
          setMood('resting');
          setEmote(null);
          scheduleNextAction(400);
        }
      };
    }, [treat?.id, chasingTreat, isActive, clearMotion, posX, posY, scheduleNextAction, showBriefEmote, triggerHop, updateTrack]);

    onTapPetRef.current = () => {
      if (PlatformBridge.isAvailable()) {
        PlatformBridge.haptics.trigger('light').catch(() => {});
      }
      triggerHop(12);
      onTap(pet);
    };

    const panResponder = useRef(
      PanResponder.create({
        onStartShouldSetPanResponder: () => true,
        onMoveShouldSetPanResponder: () => true,
        onPanResponderTerminationRequest: () => false,
        onPanResponderRelease: (_evt, gs) => {
          const moved = Math.hypot(gs.dx, gs.dy);
          const speed = Math.hypot(gs.vx, gs.vy);
          if (moved >= 10 || speed >= 0.22) {
            onFlickRef.current(gs.dx, gs.dy, gs.vx, gs.vy);
          } else {
            onTapPetRef.current();
          }
        },
      }),
    ).current;

    const isMoving = mood === 'walking' || mood === 'excited';

    return (
      <Animated.View
        {...panResponder.panHandlers}
        style={[
          parkStyles.petNode,
          {
            zIndex: selected ? 999 : 10 + zRow,
            transform: [{ translateX: posX }, { translateY: combinedY }],
          },
        ]}
      >
        <View style={parkStyles.petPressable}>
          {!!emote && (
            <View style={parkStyles.emoteBubble}>
              <Text style={parkStyles.emoteText}>{emote}</Text>
            </View>
          )}
          {!emote && (pet.awakeningLevel ?? 1) >= 2 && (
            <View
              pointerEvents="none"
              style={{
                position: 'absolute',
                top: -12,
                alignSelf: 'center',
                zIndex: 5,
              }}
            >
              <Text style={{ fontSize: (pet.awakeningLevel ?? 1) >= 5 ? 12 : 10, fontWeight: '900', color: '#E5A823' }}>
                {(pet.awakeningLevel ?? 1) >= 5 ? '👑' : `✦${pet.awakeningLevel}`}
              </Text>
            </View>
          )}
          <View style={[parkStyles.shadowOval, selected && parkStyles.selectedShadow]} />
          <Animated.View
            style={{ transform: [{ scaleX: bodyScaleX }, { scaleY: bodyScaleY }] }}
          >
            <View style={{ transform: [{ scaleX: facing }] }}>
              <PetSprite
                avatarType={pet.avatarType}
                avatarId={pet.id}
                avatarBase64={pet.avatarBase64}
                frame1Url={pet.frame1Url}
                frame2Url={pet.frame2Url}
                size={PET_SIZE}
                animate={isMoving}
                rarity={pet.rarity}
              />
            </View>
          </Animated.View>
          {!!pet.ownerName && (
            <View style={parkStyles.ownerPill}>
              <Text style={parkStyles.ownerPillText} numberOfLines={1}>
                {pet.ownerName}
              </Text>
            </View>
          )}
        </View>
      </Animated.View>
    );
  },
);

export function PetParkPane({ state, allUnlockedSkins, onOpenPetCare, isActive = true }: PetParkPaneProps) {
  const lang = state.language;
  const [mode, setMode] = useState<'mine' | 'party'>('mine');
  const [shuffleSeed, setShuffleSeed] = useState(0);
  const [bounds, setBounds] = useState({ w: 0, h: 0 });
  const [treat, setTreat] = useState<TreatSpot | null>(null);
  const [selectedPetKey, setSelectedPetKey] = useState<string | null>(null);
  const petCareVer = usePetCareVersion();
  const awakeningVer = usePetAwakeningVersion();
  const isAppActive = useAppActive();
  const effectiveActive = isAppActive && isActive;
  const treatTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const treatIdRef = useRef(1);
  const petTrackerRef = useRef<Map<string, PetMotionTrack>>(new Map());
  const pairCooldownRef = useRef<Map<string, number>>(new Map());

  const clearTreat = useCallback(() => {
    if (treatTimerRef.current) {
      clearTimeout(treatTimerRef.current);
      treatTimerRef.current = null;
    }
    setTreat(null);
  }, []);

  // Lightweight 450ms pet-to-pet bump detector (pure JS interpolation — zero per-frame RN bridge traffic)
  useEffect(() => {
    if (!effectiveActive) return;
    const interval = setInterval(() => {
      const entries = Array.from(petTrackerRef.current.entries());
      if (entries.length < 2) return;
      const now = Date.now();
      const positions = entries.map(([key, tr]) => ({
        key,
        tr,
        pos: estimatePetPos(tr, now),
      }));
      const bumpedThisTick = new Set<string>();
      for (let i = 0; i < positions.length; i++) {
        const a = positions[i];
        if (a.tr.busy || bumpedThisTick.has(a.key)) continue;
        for (let j = i + 1; j < positions.length; j++) {
          const b = positions[j];
          if (b.tr.busy || bumpedThisTick.has(b.key)) continue;
          const dx = b.pos.x - a.pos.x;
          const dy = b.pos.y - a.pos.y;
          const dist = Math.hypot(dx, dy);
          if (dist < 40) {
            const pairId = a.key < b.key ? `${a.key}|${b.key}` : `${b.key}|${a.key}`;
            const lastMs = pairCooldownRef.current.get(pairId) ?? 0;
            if (now - lastMs < 15000) continue;
            pairCooldownRef.current.set(pairId, now);
            bumpedThisTick.add(a.key);
            bumpedThisTick.add(b.key);
            const ux = dist > 0.5 ? dx / dist : Math.cos(Math.random() * Math.PI * 2);
            const uy = dist > 0.5 ? dy / dist : Math.sin(Math.random() * Math.PI * 2);
            a.tr.onBump(-ux, -uy, null);
            b.tr.onBump(ux, uy, null);
            break;
          }
        }
      }
      // Prune stale pair cooldowns to keep map tiny
      if (pairCooldownRef.current.size > 60) {
        pairCooldownRef.current.forEach((ts, k) => {
          if (now - ts > 15_000) pairCooldownRef.current.delete(k);
        });
      }
    }, 450);
    return () => clearInterval(interval);
  }, [effectiveActive]);

  useEffect(() => {
    return () => {
      if (treatTimerRef.current) clearTimeout(treatTimerRef.current);
    };
  }, []);

  // Build full list of player's own pets (exclusive + unlocked gacha + starters, deduped)
  const myPets = useMemo<ParkPetItem[]>(() => {
    const out: ParkPetItem[] = [];
    const seen = new Set<string>();
    for (const sk of allUnlockedSkins) {
      if (seen.has(sk.id)) continue;
      seen.add(sk.id);
      out.push({
        key: `my_${sk.id}`,
        id: sk.id,
        label: petDisplayName(lang, sk),
        avatarType: 'preset',
        frame1Url: sk.frame1Url,
        frame2Url: sk.frame2Url,
        rarity: sk.rarity,
        hearts: getEffectivePetHeart(state, sk.id, { isStarter: false, rarity: sk.rarity }).hearts,
        awakeningLevel: PetAwakeningStore.getLevel(sk.id),
        skin: sk,
      });
    }
    for (const pr of state.starterPresets) {
      if (seen.has(pr.id)) continue;
      seen.add(pr.id);
      const prLabel =
        lang === 'ko'
          ? pr.labelKo || petDisplayName('ko', { id: pr.id, nameEn: pr.labelEn || pr.label, nameZh: pr.label })
          : lang === 'en'
            ? pr.labelEn || pr.label
            : pr.label;
      const syntheticSkin: GachaSkin = {
        id: pr.id,
        nameEn: pr.labelEn || pr.label,
        nameZh: pr.label,
        nameKo: pr.labelKo,
        rarity: 'common',
        stars: '',
        frame1Url: null,
        frame2Url: null,
        souvenirPostcardUrl: null,
        seasonId: 'starter',
        hasBundledDrawable: true,
      };
      out.push({
        key: `my_${pr.id}`,
        id: pr.id,
        label: prLabel,
        avatarType: 'preset',
        hearts: getEffectivePetHeart(state, pr.id, { isStarter: true }).hearts,
        skin: syntheticSkin,
      });
    }
    return out;
  }, [allUnlockedSkins, state.starterPresets, state.gachaState.petHearts, petCareVer, awakeningVer, lang]);

  // Build list of Party room players' equipped pets
  const partyPets = useMemo<ParkPetItem[]>(() => {
    const players = state.roomCurrent?.players ?? [];
    const skinById = new Map<string, GachaSkin>();
    for (const sk of allUnlockedSkins) skinById.set(sk.id, sk);
    for (const sk of state.gachaSeason.skins) {
      if (!skinById.has(sk.id)) skinById.set(sk.id, sk);
    }
    for (const pr of state.starterPresets) {
      if (!skinById.has(pr.id)) {
        skinById.set(pr.id, {
          id: pr.id,
          nameEn: pr.labelEn || pr.label,
          nameZh: pr.label,
          nameKo: pr.labelKo,
          rarity: 'common',
          stars: '',
          frame1Url: null,
          frame2Url: null,
          souvenirPostcardUrl: null,
          seasonId: 'starter',
          hasBundledDrawable: true,
        });
      }
    }
    const out: ParkPetItem[] = [];
    for (const p of players) {
      if (p.avatarType === 'custom' && p.avatarBase64) {
        out.push({
          key: `party_${p.userId}_custom`,
          id: p.avatarId || 'custom',
          label: p.displayName,
          ownerName: p.displayName,
          avatarType: 'custom',
          avatarBase64: p.avatarBase64,
        });
        continue;
      }
      const leadId = p.avatarId || 'shiba';
      const leadSkin = skinById.get(leadId);
      const isSelf = p.userId === state.profile.userId;
      out.push({
        key: `party_${p.userId}_${leadId}_0`,
        id: leadId,
        label: leadSkin ? petDisplayName(lang, leadSkin) : leadId,
        ownerName: p.displayName,
        avatarType: 'preset',
        frame1Url: p.avatarFrame1Url ?? leadSkin?.frame1Url,
        frame2Url: p.avatarFrame2Url ?? leadSkin?.frame2Url,
        rarity: leadSkin?.rarity,
        hearts: isSelf
          ? getEffectivePetHeart(state, leadId, { isStarter: leadSkin?.seasonId === 'starter' }).hearts
          : undefined,
        skin: isSelf ? leadSkin : undefined,
      });
      (p.companionPets ?? []).forEach((comp, idx) => {
        if (!comp.id || comp.id === leadId) return;
        const sk = skinById.get(comp.id);
        out.push({
          key: `party_${p.userId}_${comp.id}_${idx + 1}`,
          id: comp.id,
          label: sk ? petDisplayName(lang, sk) : comp.id,
          ownerName: p.displayName,
          avatarType: 'preset',
          frame1Url: comp.frame1Url ?? sk?.frame1Url,
          frame2Url: comp.frame2Url ?? sk?.frame2Url,
          rarity: sk?.rarity,
          hearts: isSelf
            ? getEffectivePetHeart(state, comp.id, { isStarter: sk?.seasonId === 'starter' }).hearts
            : undefined,
          skin: isSelf ? sk : undefined,
        });
      });
    }
    return out;
  }, [
    state.roomCurrent?.players,
    state.gachaSeason.skins,
    state.starterPresets,
    state.gachaState.petHearts,
    petCareVer,
    state.profile.userId,
    allUnlockedSkins,
    lang,
  ]);

  const activePool = mode === 'mine' ? myPets : partyPets;
  const selectedPet = useMemo(
    () => (selectedPetKey ? activePool.find(p => p.key === selectedPetKey) ?? null : null),
    [activePool, selectedPetKey],
  );

  // Deterministic/shuffled slice capped at MAX_VISIBLE_PETS for silky 60fps
  const visiblePets = useMemo(() => {
    if (activePool.length <= MAX_VISIBLE_PETS) return activePool;
    const copy = [...activePool];
    // Simple seeded Fisher-Yates using shuffleSeed
    let s = (shuffleSeed + 1) * 2654435761;
    for (let i = copy.length - 1; i > 0; i--) {
      s = (s * 1664525 + 1013904223) >>> 0;
      const j = s % (i + 1);
      [copy[i], copy[j]] = [copy[j], copy[i]];
    }
    return copy.slice(0, MAX_VISIBLE_PETS);
  }, [activePool, shuffleSeed]);

  // Pick up to 6 pets to chase any newly tossed treat
  const treatChaserKeys = useMemo(() => {
    if (!treat) return new Set<string>();
    const chosen = new Set<string>();
    const maxChasers = Math.min(6, visiblePets.length);
    const offset = treat.id % Math.max(1, visiblePets.length);
    for (let i = 0; i < maxChasers; i++) {
      chosen.add(visiblePets[(offset + i * 2) % visiblePets.length].key);
    }
    return chosen;
  }, [treat, visiblePets]);

  // Stable initial coordinates per pet key
  const initialCoords = useMemo(() => {
    const map = new Map<string, { x: number; y: number }>();
    const w = bounds.w || 320;
    const h = bounds.h || 380;
    const minY = Math.round(h * 0.24);
    const maxY = Math.max(minY + 10, h - PET_SIZE - 16);
    const maxX = Math.max(12, w - PET_SIZE - 12);
    visiblePets.forEach((p, idx) => {
      // Spread nicely across a loose grid + jitter so pets don't spawn clumped
      const cols = Math.max(3, Math.ceil(Math.sqrt(visiblePets.length)));
      const rows = Math.max(2, Math.ceil(visiblePets.length / cols));
      const col = idx % cols;
      const row = Math.floor(idx / cols);
      const cellW = (maxX - 8) / cols;
      const cellH = (maxY - minY) / rows;
      const x = clamp(8 + col * cellW + randomInRange(0, cellW * 0.7), 6, maxX);
      const y = clamp(minY + row * cellH + randomInRange(0, cellH * 0.7), minY, maxY);
      map.set(p.key, { x, y });
    });
    return map;
  }, [visiblePets, bounds.w > 0, bounds.h > 0]);

  const handleLayout = (e: LayoutChangeEvent) => {
    const { width, height } = e.nativeEvent.layout;
    if (Math.abs(width - bounds.w) > 4 || Math.abs(height - bounds.h) > 4) {
      setBounds({ w: width, h: height });
    }
  };

  const handleTossTreat = (e: GestureResponderEvent) => {
    if (bounds.w < 60 || bounds.h < 80) return;
    const locX = e.nativeEvent.locationX;
    const locY = e.nativeEvent.locationY;
    if (typeof locX !== 'number' || typeof locY !== 'number') return;

    const minY = Math.round(bounds.h * 0.24);
    const x = clamp(locX, 20, bounds.w - 20);
    const y = clamp(locY, minY, bounds.h - 24);
    const emoji = TREAT_EMOJIS[treatIdRef.current % TREAT_EMOJIS.length];
    treatIdRef.current += 1;

    if (PlatformBridge.isAvailable()) {
      PlatformBridge.haptics.trigger('light').catch(() => {});
    }
    setSelectedPetKey(null);
    setTreat({ id: treatIdRef.current, x, y, emoji });
    if (treatTimerRef.current) clearTimeout(treatTimerRef.current);
    treatTimerRef.current = setTimeout(() => {
      setTreat(null);
    }, 4200);
  };

  const handleSelectPet = useCallback((pet: ParkPetItem) => {
    setSelectedPetKey(pet.key);
  }, []);

  return (
    <View style={parkStyles.container}>
      {/* Top control bar: My Pets vs Party + Shuffle */}
      <View style={parkStyles.topBar}>
        <View style={parkStyles.modePills}>
          <TouchableOpacity
            style={[
              parkStyles.modePill,
              mode === 'mine' && parkStyles.modePillActive,
              getUiTheme() === 'relief' && [RELIEF_TRANSPARENT_BOX, { paddingHorizontal: 14, paddingVertical: 7 }],
            ]}
            onPress={() => {
              setMode('mine');
              setSelectedPetKey(null);
              clearTreat();
            }}
          >
            <ReliefBackdrop kind={mode === 'mine' ? 'pillDark' : 'pill'} />
            <Text
              style={[
                parkStyles.modePillText,
                mode === 'mine' && parkStyles.modePillTextActive,
                getUiTheme() === 'relief' && mode === 'mine' && { color: '#FAF8F4' },
              ]}
            >
              🐾 {t3(lang, 'My Pets', '我的寵物', '내 펫')} ({myPets.length})
            </Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={[
              parkStyles.modePill,
              mode === 'party' && parkStyles.modePillActive,
              getUiTheme() === 'relief' && [RELIEF_TRANSPARENT_BOX, { paddingHorizontal: 14, paddingVertical: 7 }],
            ]}
            onPress={() => {
              setMode('party');
              setSelectedPetKey(null);
              clearTreat();
            }}
          >
            <ReliefBackdrop kind={mode === 'party' ? 'pillDark' : 'pill'} />
            <Text
              style={[
                parkStyles.modePillText,
                mode === 'party' && parkStyles.modePillTextActive,
                getUiTheme() === 'relief' && mode === 'party' && { color: '#FAF8F4' },
              ]}
            >
              🎉 {t3(lang, 'Party', '派對夥伴', '파티 펫')} ({partyPets.length})
            </Text>
          </TouchableOpacity>
        </View>
        {activePool.length > MAX_VISIBLE_PETS && (
          <TouchableOpacity
            style={parkStyles.shuffleBtn}
            onPress={() => {
              setShuffleSeed(s => s + 1);
              setSelectedPetKey(null);
              clearTreat();
            }}
          >
            <Text style={parkStyles.shuffleText}>
              🎲 {t3(lang, 'Shuffle', '換一批', '섞기')}
            </Text>
          </TouchableOpacity>
        )}
      </View>

      {/* Interactive Meadow Playground */}
      <Pressable style={parkStyles.meadowCard} onLayout={handleLayout} onPress={handleTossTreat}>
        {/* Sky band with sun & clouds */}
        <View style={parkStyles.skyBand} pointerEvents="none">
          <Text style={parkStyles.cloudLeft}>☁️</Text>
          <Text style={parkStyles.cloudMid}>☁️</Text>
          <Text style={parkStyles.sunIcon}>☀️</Text>
        </View>

        {/* Rolling distant hill & fence accent */}
        <View style={parkStyles.hillBand} pointerEvents="none" />

        {/* Decorative meadow props */}
        <View style={parkStyles.propsLayer} pointerEvents="none">
          <Text style={[parkStyles.propEmoji, { top: '23%', left: '7%' }]}>🌷</Text>
          <Text style={[parkStyles.propEmoji, { top: '25%', right: '9%' }]}>🌼</Text>
          <Text style={[parkStyles.propEmoji, { top: '52%', left: '4%' }]}>🌿</Text>
          <Text style={[parkStyles.propEmoji, { top: '64%', right: '6%' }]}>🍀</Text>
          <Text style={[parkStyles.propEmoji, { bottom: '8%', left: '14%' }]}>🌸</Text>
          <Text style={[parkStyles.propEmoji, { bottom: '10%', right: '16%' }]}>🌼</Text>
        </View>

        {/* Tossed treat marker */}
        {treat && (
          <View
            pointerEvents="none"
            style={[
              parkStyles.treatMarker,
              { left: treat.x - 16, top: treat.y - 16 },
            ]}
          >
            <Text style={{ fontSize: 22 }}>{treat.emoji}</Text>
            <View style={parkStyles.treatShadow} />
          </View>
        )}

        {/* Roaming pets */}
        {bounds.w > 0 &&
          visiblePets.map(pet => {
            const init = initialCoords.get(pet.key) ?? { x: 40, y: 120 };
            return (
              <RoamingPet
                key={`${pet.key}_${shuffleSeed}`}
                pet={pet}
                bounds={bounds}
                initialX={init.x}
                initialY={init.y}
                treat={treat}
                chasingTreat={treatChaserKeys.has(pet.key)}
                isActive={effectiveActive}
                selected={selectedPet?.key === pet.key}
                trackerRef={petTrackerRef}
                onTap={handleSelectPet}
              />
            );
          })}

        {visiblePets.length === 0 && (
          <View style={parkStyles.emptyWrap} pointerEvents="none">
            <Text style={parkStyles.emptyText}>
              {t3(
                lang,
                'Join a party room to see friends’ pets play here!',
                '加入派對房間就能看到大家的寵物在這裡玩耍！',
                '파티 방에 참여하면 친구들의 펫이 여기서 놀아요!',
              )}
            </Text>
          </View>
        )}
      </Pressable>

      {/* Bottom info strip: selected pet card or gentle tip */}
      {selectedPet ? (
        <View style={parkStyles.infoStrip}>
          <View style={{ flex: 1 }}>
            <Text style={parkStyles.selectedName} numberOfLines={1}>
              🐾 {selectedPet.label}
              {selectedPet.ownerName ? ` · ${selectedPet.ownerName}` : ''}
            </Text>
            {typeof selectedPet.hearts === 'number' && (
              <Text style={parkStyles.selectedMeta}>
                ❤️ {selectedPet.hearts.toFixed(1)} {t3(lang, 'hearts', '親密度', '하트')}
              </Text>
            )}
          </View>
          {selectedPet.skin && (
            <TouchableOpacity
              style={parkStyles.careBtn}
              onPress={() => onOpenPetCare(selectedPet.skin!)}
            >
              <Text style={parkStyles.careBtnText}>
                {t3(lang, 'Care →', '互動 →', '돌보기 →')}
              </Text>
            </TouchableOpacity>
          )}
          <TouchableOpacity
            style={parkStyles.closeChip}
            onPress={() => setSelectedPetKey(null)}
          >
            <Text style={parkStyles.closeChipText}>✕</Text>
          </TouchableOpacity>
        </View>
      ) : (
        <View style={parkStyles.tipStrip}>
          <Text style={parkStyles.tipText}>
            ✨{' '}
            {t3(
              lang,
              'Tap a pet to say hi, or tap the grass to toss a treat!',
              '點擊寵物打招呼，或點擊草地丟出小點心吸引牠們跑過來！',
              '펫을 탭해 인사하거나 잔디를 탭해 간식을 던져 보세요!',
            )}
            {activePool.length > MAX_VISIBLE_PETS
              ? ` (${visiblePets.length}/${activePool.length})`
              : ''}
          </Text>
        </View>
      )}
    </View>
  );
}

const parkStyles = StyleSheet.create({
  container: {
    flex: 1,
    paddingHorizontal: 12,
    paddingTop: 6,
    paddingBottom: 12,
  },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 8,
    gap: 8,
  },
  modePills: {
    flexDirection: 'row',
    gap: 6,
    flex: 1,
  },
  modePill: {
    backgroundColor: '#FFF',
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 12,
    paddingHorizontal: 10,
    paddingVertical: 6,
  },
  modePillActive: {
    backgroundColor: '#E1F7EE',
    borderColor: '#43B581',
  },
  modePillText: {
    fontSize: 12,
    fontWeight: '700',
    color: COLORS.muted,
  },
  modePillTextActive: {
    color: '#157A5C',
    fontWeight: '800',
  },
  shuffleBtn: {
    backgroundColor: COLORS.peach,
    borderRadius: 12,
    paddingHorizontal: 10,
    paddingVertical: 6,
  },
  shuffleText: {
    fontSize: 12,
    fontWeight: '800',
    color: COLORS.coral,
  },
  meadowCard: {
    flex: 1,
    minHeight: 340,
    borderRadius: 22,
    overflow: 'hidden',
    backgroundColor: '#C9EFC0',
    borderWidth: 1.5,
    borderColor: '#A8DBA0',
    position: 'relative',
  },
  skyBand: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    height: '22%',
    backgroundColor: '#DCF3FF',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 18,
  },
  cloudLeft: { fontSize: 22, opacity: 0.9, marginTop: -4 },
  cloudMid: { fontSize: 17, opacity: 0.75, marginTop: 8 },
  sunIcon: { fontSize: 26, marginTop: -2 },
  hillBand: {
    position: 'absolute',
    top: '18%',
    left: -30,
    right: -30,
    height: 36,
    borderTopLeftRadius: 120,
    borderTopRightRadius: 120,
    backgroundColor: '#BBE6B0',
  },
  propsLayer: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
  },
  propEmoji: {
    position: 'absolute',
    fontSize: 16,
    opacity: 0.75,
  },
  treatMarker: {
    position: 'absolute',
    width: 32,
    height: 32,
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 5,
  },
  treatShadow: {
    width: 18,
    height: 5,
    borderRadius: 3,
    backgroundColor: 'rgba(35, 85, 35, 0.20)',
    marginTop: -3,
  },
  petNode: {
    position: 'absolute',
    top: 0,
    left: 0,
  },
  petPressable: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  shadowOval: {
    position: 'absolute',
    bottom: 2,
    width: 32,
    height: 9,
    borderRadius: 6,
    backgroundColor: 'rgba(35, 85, 35, 0.16)',
  },
  selectedShadow: {
    width: 40,
    height: 12,
    borderRadius: 8,
    backgroundColor: 'rgba(255, 138, 101, 0.36)',
  },
  emoteBubble: {
    position: 'absolute',
    top: -16,
    backgroundColor: 'rgba(255, 255, 255, 0.92)',
    borderRadius: 10,
    paddingHorizontal: 5,
    paddingVertical: 1,
    borderWidth: 1,
    borderColor: '#EFE3D8',
    zIndex: 20,
  },
  emoteText: {
    fontSize: 11,
  },
  ownerPill: {
    marginTop: -2,
    backgroundColor: 'rgba(255, 255, 255, 0.85)',
    borderRadius: 7,
    paddingHorizontal: 5,
    paddingVertical: 1,
    maxWidth: 64,
  },
  ownerPillText: {
    fontSize: 9,
    fontWeight: '800',
    color: COLORS.espresso,
  },
  emptyWrap: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 24,
  },
  emptyText: {
    fontSize: 13,
    fontWeight: '700',
    color: '#346944',
    textAlign: 'center',
    backgroundColor: 'rgba(255,255,255,0.8)',
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 8,
  },
  infoStrip: {
    marginTop: 8,
    backgroundColor: '#FFF',
    borderRadius: 14,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderWidth: 1,
    borderColor: COLORS.border,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  selectedName: {
    fontSize: 13,
    fontWeight: '800',
    color: COLORS.espresso,
  },
  selectedMeta: {
    fontSize: 11,
    fontWeight: '700',
    color: COLORS.coral,
    marginTop: 1,
  },
  careBtn: {
    backgroundColor: COLORS.coral,
    borderRadius: 10,
    paddingHorizontal: 10,
    paddingVertical: 6,
  },
  careBtnText: {
    color: '#FFF',
    fontSize: 11,
    fontWeight: '800',
  },
  closeChip: {
    paddingHorizontal: 6,
    paddingVertical: 4,
  },
  closeChipText: {
    fontSize: 13,
    color: COLORS.muted,
    fontWeight: '800',
  },
  tipStrip: {
    marginTop: 8,
    backgroundColor: '#FFF',
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  tipText: {
    fontSize: 11,
    fontWeight: '700',
    color: COLORS.muted,
    textAlign: 'center',
  },
});
