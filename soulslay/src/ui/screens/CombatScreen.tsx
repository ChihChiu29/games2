import { useCallback, useEffect, useRef, useState } from 'react';
import type { PointerEvent as ReactPointerEvent } from 'react';
import { isCardInClassPool, resolveCard } from '../../engine/cards';
import {
  computeLiveCardMetrics,
  isCardPlayableInCombat,
  previewEnemyIntentDamage,
} from '../../engine/combat';
import { areEnemyIntentsHidden } from '../../engine/relics';
import type { ContentRegistry } from '../../engine/registry';
import type { AttackVfxStyle, CardInstance, EnemyInstance, GameState, StatusId, TargetType } from '../../engine/types';
import {
  getBiomeStageSpec,
  getEnemyArt,
  getEnemySpriteScale,
  getHeroArt,
  getHeroSpriteScale,
} from '../artMap';
import { playSfx } from '../audio';
import { groupVfxEventsIntoWaves } from '../combatVfxTimeline';
import { CardView } from '../components/CardView';
import { EndTurnPlaque, HealthGauge, StatusMedallionRow } from '../components/CombatHud';
import { OverlayStage, RitualButton } from '../components/DialogPrimitives';
import { CardStackIcon, EnergyOrbSvg, HeartIcon, OstySkullShieldIcon, ShieldIcon, SkullIcon, SoulFlameIcon, SparkIcon, StarMedallionSvg, StatusSigilIcon, SwordIcon } from '../components/GameIcons';
import { AttackVfxSvg, EnemyHitSlashSvg, ShieldEmblemSvg } from '../components/CombatVfxOverlay';
import {
  describeEnemyIntent,
  STATUS_GLOSSARY,
  type GlossaryEntry,
} from '../glossary';

interface CombatScreenProps {
  state: GameState;
  registry: ContentRegistry;
  enemyTurnBusy?: boolean;
  fastMode?: boolean;
  modalOpen?: boolean;
  actingEnemyUid?: string | null;
  telegraphEnemyUid?: string | null;
  onPlayCard: (cardUid: string, targetEnemyUid?: string) => void;
  onResolveChoice?: (selectedUids: string[]) => void;
  onEndTurn: () => void;
  onRelicProc: (relicId: string) => void;
  onInspect: (entry: GlossaryEntry) => void;
  onOpenPile: (title: string, cards: CardInstance[]) => void;
}

interface DragState {
  cardUid: string;
  targetType: TargetType;
  pointerId: number;
  pointerType: string;
  /** Exact pointer down coordinates for accurate 12px drag threshold (fixes tap-on-center bug!). */
  pointerStartX: number;
  pointerStartY: number;
  /** Card anchor for curved targeting arrow origin. */
  arrowOriginX: number;
  arrowOriginY: number;
  curX: number;
  curY: number;
  moved: boolean;
  hoveredEnemyUid: string | null;
}

interface FloatingVfx {
  id: number;
  kind: string;
  targetId?: string;
  text: string;
  color: string;
  icon?: 'skull' | 'shield' | 'heart' | 'soul';
  offsetX?: number;
  offsetY?: number;
}

function FloatingVfxGlyph({ icon }: { icon?: FloatingVfx['icon'] }) {
  if (!icon) return null;
  const st = { verticalAlign: '-2px', marginRight: 3 } as const;
  if (icon === 'skull') return <SkullIcon size={13} style={st} />;
  if (icon === 'shield') return <ShieldIcon size={13} style={st} />;
  if (icon === 'heart') return <HeartIcon size={13} style={st} />;
  if (icon === 'soul') return <SoulFlameIcon size={13} style={st} />;
  return null;
}

export function CombatScreen({
  state,
  registry,
  enemyTurnBusy = false,
  fastMode = false,
  modalOpen = false,
  actingEnemyUid = null,
  telegraphEnemyUid = null,
  onPlayCard,
  onResolveChoice,
  onEndTurn,
  onRelicProc,
  onInspect,
  onOpenPile,
}: CombatScreenProps) {
  const combat = state.combat;
  const [selectedCardUid, setSelectedCardUid] = useState<string | null>(null);
  const [hoveredCardUid, setHoveredCardUid] = useState<string | null>(null);
  const [hoveredEnemyUid, setHoveredEnemyUid] = useState<string | null>(null);
  const [selectedEnemyUid, setSelectedEnemyUid] = useState<string | null>(null);
  const [energyShake, setEnergyShake] = useState(false);
  const [drag, setDrag] = useState<DragState | null>(null);
  const [floatingVfx, setFloatingVfx] = useState<FloatingVfx[]>([]);
  const [hitTargets, setHitTargets] = useState<Record<string, { key: number; alt: boolean }>>({});
  const [lungeTargets, setLungeTargets] = useState<
    Record<string, { dir: 'right' | 'left'; key: number; alt: boolean }>
  >({});
  const [shieldTargets, setShieldTargets] = useState<Record<string, { mode: 'gain' | 'break'; key: number }>>({});
  const [slashTargets, setSlashTargets] = useState<
    Record<string, Array<{ style: AttackVfxStyle; key: number; hitIndex: number }>>
  >({});
  const [heroHits, setHeroHits] = useState<Array<{ key: number; hitIndex: number }>>([]);
  const [statusFlash, setStatusFlash] = useState<Record<string, string>>({});
  const [turnBanner, setTurnBanner] = useState<number | null>(null);
  const [choiceSelected, setChoiceSelected] = useState<string[]>([]);
  const lastProcessedVfxId = useRef<number>(0);
  const animSeqRef = useRef<number>(0);

  const pendingChoice = combat?.pendingChoice ?? null;
  useEffect(() => {
    setChoiceSelected([]);
  }, [pendingChoice]);
  const lastTurnRef = useRef<number>(0);
  const prevStanceRef = useRef<string | null>(null);
  const prevOrbsSigRef = useRef<string | null>(null);
  const enemyRefs = useRef<Record<string, HTMLDivElement | null>>({});
  const suppressNextClickRef = useRef<boolean>(false);
  const lastPointerTypeRef = useRef<string>('mouse');
  const timersRef = useRef<Set<number>>(new Set());

  const isTouchInteraction = useCallback((pointerType?: string) => {
    if (pointerType === 'touch') return true;
    if (pointerType !== undefined) return false;
    if (lastPointerTypeRef.current === 'touch') return true;
    if (lastPointerTypeRef.current === 'mouse') return false;
    return (
      typeof window !== 'undefined' &&
      window.matchMedia?.('(pointer: coarse)').matches === true
    );
  }, []);

  const scheduleTimer = useCallback((fn: () => void, ms: number) => {
    const id = window.setTimeout(() => {
      timersRef.current.delete(id);
      fn();
    }, ms);
    timersRef.current.add(id);
    return id;
  }, []);

  useEffect(() => {
    return () => {
      for (const id of timersRef.current) {
        window.clearTimeout(id);
      }
      timersRef.current.clear();
    };
  }, []);

  // Turn start banner + card rustle cue
  useEffect(() => {
    if (!combat) return;
    if (combat.turn > 0 && combat.turn !== lastTurnRef.current) {
      lastTurnRef.current = combat.turn;
      setTurnBanner(combat.turn);
      playSfx('card');
      const t = setTimeout(() => setTurnBanner(null), 950);
      return () => clearTimeout(t);
    }
  }, [combat?.turn]);

  // Distinct Web Audio SFX for Stance switches and Orb channel/evoke
  useEffect(() => {
    if (!combat) return;
    if (prevStanceRef.current !== null && prevStanceRef.current !== combat.stance) {
      playSfx('stance');
    }
    prevStanceRef.current = combat.stance;
  }, [combat?.stance]);

  useEffect(() => {
    if (!combat) return;
    const sig = combat.orbs.map((o) => o.type).join(',');
    if (prevOrbsSigRef.current !== null && prevOrbsSigRef.current !== sig) {
      const prevLen = prevOrbsSigRef.current ? prevOrbsSigRef.current.split(',').length : 0;
      playSfx(combat.orbs.length < prevLen ? 'orb_evoke' : 'orb_channel');
    }
    prevOrbsSigRef.current = sig;
  }, [combat?.orbs]);

  // Keep a valid living enemy targeted
  useEffect(() => {
    if (!combat) return;
    const living = combat.enemies.find((e) => e.hp > 0);
    if (
      living &&
      (!selectedEnemyUid || !combat.enemies.some((e) => e.uid === selectedEnemyUid && e.hp > 0))
    ) {
      setSelectedEnemyUid(living.uid);
    }
  }, [combat, selectedEnemyUid]);

  // Process newly emitted engine VFX events into staggered multi-hit animations, audio & floating callouts
  useEffect(() => {
    if (!combat || combat.vfxQueue.length === 0) return;
    const fresh = combat.vfxQueue.filter((v) => v.id > lastProcessedVfxId.current);
    if (fresh.length === 0) return;
    lastProcessedVfxId.current = fresh[fresh.length - 1].id;

    const waves = groupVfxEventsIntoWaves(fresh, fastMode);
    const isMultiHit = waves.length > 1;
    const jitterXPattern = [-18, 18, -12, 14, -22, 20];
    const jitterYPattern = [0, -10, -4, -14, -6, -12];

    const dispatchWave = (waveEvents: typeof fresh, hitIndex: number) => {
      const created: FloatingVfx[] = [];
      const shaken: string[] = [];
      const lunges: Array<{ id: string; dir: 'right' | 'left' }> = [];
      const shields: Array<{ id: string; mode: 'gain' | 'break'; key: number }> = [];
      const slashes: Array<{ id: string; style: AttackVfxStyle; key: number; hitIndex: number }> = [];
      const flashes: Array<{ id: string; cls: string }> = [];
      const newHeroHits: Array<{ key: number; hitIndex: number }> = [];
      let playedSlashSfx = false;
      const pitchScale = 1 + Math.min(hitIndex, 6) * 0.055;
      const ox = isMultiHit ? jitterXPattern[hitIndex % jitterXPattern.length] : 0;
      const oy = isMultiHit ? jitterYPattern[hitIndex % jitterYPattern.length] : 0;

      for (const ev of waveEvents) {
        if (ev.kind === 'relic_proc' && ev.relicId) {
          onRelicProc(ev.relicId);
          playSfx('relic');
        } else if (ev.kind === 'slash') {
          if (!playedSlashSfx) {
            playSfx('slash', pitchScale);
            playedSlashSfx = true;
          }
          created.push({
            id: ev.id,
            kind: 'slash',
            targetId: ev.targetId,
            text: `-${ev.value ?? 0}`,
            color: '#ff944d',
            offsetX: ox,
            offsetY: oy,
          });
          if (ev.sourceId === 'player') lunges.push({ id: 'player', dir: 'right' });
          if (ev.targetId) {
            shaken.push(ev.targetId);
            slashes.push({ id: ev.targetId, style: ev.vfxStyle ?? 'slash', key: ev.id, hitIndex });
          }
        } else if (ev.kind === 'poison') {
          playSfx('poison');
          created.push({
            id: ev.id,
            kind: 'poison',
            targetId: ev.targetId,
            text: `+${ev.value ?? 0}`,
            color: '#7ef08a',
            icon: 'skull',
          });
          if (ev.targetId) {
            flashes.push({ id: ev.targetId, cls: 'status-flash-poison' });
            slashes.push({ id: ev.targetId, style: 'venom', key: ev.id, hitIndex });
          }
        } else if (ev.kind === 'doom') {
          playSfx('doom');
          created.push({
            id: ev.id,
            kind: 'doom',
            targetId: ev.targetId,
            text: `DOOM ${ev.value ?? ''}`,
            color: '#c9a6ff',
          });
          if (ev.targetId) {
            shaken.push(ev.targetId);
            flashes.push({ id: ev.targetId, cls: 'status-flash-doom' });
            slashes.push({ id: ev.targetId, style: 'doom', key: ev.id, hitIndex });
          }
        } else if (ev.kind === 'status_applied' && ev.status) {
          const sTitle = STATUS_GLOSSARY[ev.status]?.title ?? ev.status;
          const sColor = STATUS_GLOSSARY[ev.status]?.accent ?? '#d8ccb8';
          const val = ev.value ?? 0;
          created.push({
            id: ev.id,
            kind: 'status_applied',
            targetId: ev.targetId,
            text: `${val > 0 ? '+' : ''}${val} ${sTitle}`,
            color: sColor,
          });
          if (ev.targetId) flashes.push({ id: ev.targetId, cls: 'status-flash-weak' });
        } else if (ev.kind === 'block') {
          created.push({
            id: ev.id,
            kind: 'block',
            targetId: 'player',
            text: `+${ev.value ?? 0}`,
            color: '#8cc9ff',
            icon: 'shield',
          });
          shields.push({ id: 'player', mode: 'gain', key: ev.id });
        } else if (ev.kind === 'blocked_hit') {
          playSfx('block', pitchScale);
          created.push({
            id: ev.id,
            kind: 'blocked_hit',
            targetId: 'player',
            text: `Blocked ${ev.blocked ?? 0}!`,
            color: '#7cd4ff',
            icon: 'shield',
            offsetX: ox,
            offsetY: oy,
          });
          shields.push({ id: 'player', mode: 'gain', key: ev.id });
          if (ev.sourceId) lunges.push({ id: ev.sourceId, dir: 'left' });
        } else if (ev.kind === 'block_break') {
          playSfx('block_break', pitchScale);
          created.push({
            id: ev.id,
            kind: 'block_break',
            targetId: 'player',
            text: `-${ev.blocked ?? 0}`,
            color: '#7cd4ff',
            icon: 'shield',
            offsetX: ox - 10,
            offsetY: oy - 12,
          });
          shields.push({ id: 'player', mode: 'break', key: ev.id });
        } else if (ev.kind === 'enemy_block') {
          created.push({
            id: ev.id,
            kind: 'enemy_block',
            targetId: ev.targetId,
            text: `+${ev.value ?? 0}`,
            color: '#8cc9ff',
            icon: 'shield',
          });
          if (ev.targetId) shields.push({ id: ev.targetId, mode: 'gain', key: ev.id });
        } else if (ev.kind === 'heal') {
          created.push({
            id: ev.id,
            kind: 'heal',
            targetId: 'player',
            text: `+${ev.value ?? 0}`,
            color: '#7ef0b8',
            icon: 'heart',
          });
        } else if (ev.kind === 'hit_player') {
          playSfx('hit', pitchScale);
          created.push({
            id: ev.id,
            kind: 'hit_player',
            targetId: 'player',
            text: `-${ev.value ?? 0} HP`,
            color: '#ff5c5c',
            offsetX: ox,
            offsetY: oy,
          });
          shaken.push('player');
          newHeroHits.push({ key: ev.id, hitIndex });
          if (ev.sourceId) lunges.push({ id: ev.sourceId, dir: 'left' });
        } else if (ev.kind === 'soul_burst') {
          created.push({
            id: ev.id,
            kind: 'soul_burst',
            targetId: 'player',
            text: `+${ev.value ?? 0}`,
            color: '#4ecdc4',
            icon: 'soul',
          });
        }
      }

      if (newHeroHits.length > 0) {
        const hitKeys = new Set(newHeroHits.map((h) => h.key));
        setHeroHits((prev) => [...prev.slice(-4), ...newHeroHits]);
        scheduleTimer(() => {
          setHeroHits((prev) => prev.filter((h) => !hitKeys.has(h.key)));
        }, 380);
      }

      if (created.length > 0) {
        setFloatingVfx((prev) => [...prev.slice(-14), ...created]);
        const ids = new Set(created.map((c) => c.id));
        scheduleTimer(() => {
          setFloatingVfx((prev) => prev.filter((item) => !ids.has(item.id)));
        }, 1050);
      }

      if (shaken.length > 0) {
        const hitTokens: Record<string, number> = {};
        setHitTargets((prev) => {
          const next = { ...prev };
          for (const id of shaken) {
            const tok = ++animSeqRef.current;
            hitTokens[id] = tok;
            next[id] = { key: tok, alt: !(prev[id]?.alt ?? false) };
          }
          return next;
        });
        scheduleTimer(() => {
          setHitTargets((prev) => {
            const next = { ...prev };
            for (const id of shaken) {
              if (next[id]?.key === hitTokens[id]) delete next[id];
            }
            return next;
          });
        }, 280);
      }

      if (lunges.length > 0) {
        const lungeTokens: Record<string, number> = {};
        setLungeTargets((prev) => {
          const next = { ...prev };
          for (const l of lunges) {
            const tok = ++animSeqRef.current;
            lungeTokens[l.id] = tok;
            next[l.id] = { dir: l.dir, key: tok, alt: !(prev[l.id]?.alt ?? false) };
          }
          return next;
        });
        scheduleTimer(() => {
          setLungeTargets((prev) => {
            const next = { ...prev };
            for (const l of lunges) {
              if (next[l.id]?.key === lungeTokens[l.id]) delete next[l.id];
            }
            return next;
          });
        }, 240);
      }

      if (shields.length > 0) {
        setShieldTargets((prev) => {
          const next = { ...prev };
          for (const s of shields) next[s.id] = { mode: s.mode, key: s.key };
          return next;
        });
        scheduleTimer(() => {
          setShieldTargets((prev) => {
            const next = { ...prev };
            for (const s of shields) {
              if (next[s.id]?.key === s.key) delete next[s.id];
            }
            return next;
          });
        }, 520);
      }

      if (slashes.length > 0) {
        const slashKeys = new Set(slashes.map((s) => s.key));
        setSlashTargets((prev) => {
          const next = { ...prev };
          for (const s of slashes) {
            const list = next[s.id] ? [...next[s.id].slice(-4)] : [];
            list.push({ style: s.style, key: s.key, hitIndex: s.hitIndex });
            next[s.id] = list;
          }
          return next;
        });
        scheduleTimer(() => {
          setSlashTargets((prev) => {
            const next = { ...prev };
            for (const s of slashes) {
              const cur = next[s.id];
              if (!cur) continue;
              const filtered = cur.filter((entry) => !slashKeys.has(entry.key));
              if (filtered.length > 0) next[s.id] = filtered;
              else delete next[s.id];
            }
            return next;
          });
        }, 420);
      }

      if (flashes.length > 0) {
        setStatusFlash((prev) => {
          const next = { ...prev };
          for (const f of flashes) next[f.id] = f.cls;
          return next;
        });
        scheduleTimer(() => {
          setStatusFlash((prev) => {
            const next = { ...prev };
            for (const f of flashes) delete next[f.id];
            return next;
          });
        }, 420);
      }
    };

    for (const wave of waves) {
      if (wave.delayMs <= 0) {
        dispatchWave(wave.events, wave.hitIndex);
      } else {
        scheduleTimer(() => {
          dispatchWave(wave.events, wave.hitIndex);
        }, wave.delayMs);
      }
    }
  }, [combat?.vfxQueue, fastMode, onRelicProc, scheduleTimer]);

  // Global pointer move/up listeners while dragging a card
  useEffect(() => {
    if (!drag || !combat) return;

    const hitTestEnemy = (x: number, y: number): string | null => {
      for (const enemy of combat.enemies) {
        if (enemy.hp <= 0) continue;
        const el = enemyRefs.current[enemy.uid];
        if (!el) continue;
        const rect = el.getBoundingClientRect();
        if (x >= rect.left - 12 && x <= rect.right + 12 && y >= rect.top - 12 && y <= rect.bottom + 12) {
          return enemy.uid;
        }
      }
      return null;
    };

    const resolveSingleEnemyDrop = (x: number, y: number): string | null => {
      const directHit = hitTestEnemy(x, y);
      if (directHit) return directHit;
      const living = combat.enemies.filter((en) => en.hp > 0);
      if (living.length === 1 && y < window.innerHeight * 0.72) {
        return living[0].uid;
      }
      return null;
    };

    const handleMove = (e: PointerEvent) => {
      if (e.pointerId !== drag.pointerId) return;
      const dx = e.clientX - drag.pointerStartX;
      const dy = e.clientY - drag.pointerStartY;
      const moved = drag.moved || Math.hypot(dx, dy) > 12;
      const hoveredEnemyUid =
        moved && drag.targetType === 'single_enemy'
          ? resolveSingleEnemyDrop(e.clientX, e.clientY)
          : null;
      setDrag((prev) =>
        prev
          ? {
              ...prev,
              curX: e.clientX,
              curY: e.clientY,
              moved,
              hoveredEnemyUid,
            }
          : null,
      );
    };

    const handleUp = (e: PointerEvent) => {
      if (e.pointerId !== drag.pointerId) return;
      const dx = e.clientX - drag.pointerStartX;
      const dy = e.clientY - drag.pointerStartY;
      const moved = drag.moved || Math.hypot(dx, dy) > 12;

      if (moved) {
        suppressNextClickRef.current = true;
        scheduleTimer(() => {
          suppressNextClickRef.current = false;
        }, 60);

        if (drag.targetType === 'single_enemy') {
          const hitId = resolveSingleEnemyDrop(e.clientX, e.clientY);
          if (hitId) {
            onPlayCard(drag.cardUid, hitId);
            setSelectedCardUid(null);
          }
        } else {
          const playThresholdY = window.innerHeight * 0.72;
          if (e.clientY < playThresholdY) {
            onPlayCard(drag.cardUid, undefined);
            setSelectedCardUid(null);
          }
        }
      }
      setDrag(null);
    };

    const handleCancel = (e: PointerEvent) => {
      if (e.pointerId !== drag.pointerId) return;
      setDrag(null);
    };

    window.addEventListener('pointermove', handleMove);
    window.addEventListener('pointerup', handleUp);
    window.addEventListener('pointercancel', handleCancel);
    return () => {
      window.removeEventListener('pointermove', handleMove);
      window.removeEventListener('pointerup', handleUp);
      window.removeEventListener('pointercancel', handleCancel);
    };
  }, [drag, combat, onPlayCard, scheduleTimer]);

  // Combat keyboard shortcuts: 1-9/0 play/select hand card, E/Space End Turn, Escape cancel/close
  useEffect(() => {
    if (!combat || modalOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.repeat) return;
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || e.ctrlKey || e.metaKey || e.altKey) return;

      if (e.key === 'Escape') {
        if (selectedCardUid) {
          e.preventDefault();
          setSelectedCardUid(null);
        } else if (pendingChoice && pendingChoice.allowZero && onResolveChoice) {
          e.preventDefault();
          onResolveChoice([]);
        } else if (choiceSelected.length > 0) {
          e.preventDefault();
          setChoiceSelected([]);
        }
        return;
      }

      if (pendingChoice) {
        if (e.key === 'Enter' || e.key === ' ') {
          const valid =
            choiceSelected.length >= pendingChoice.minSelect &&
            choiceSelected.length <= pendingChoice.maxSelect;
          if (valid && onResolveChoice) {
            e.preventDefault();
            onResolveChoice(choiceSelected);
          }
          return;
        }
        if (/^[1-9]$/.test(e.key)) {
          const idx = Number(e.key) - 1;
          const cand = pendingChoice.candidates[idx];
          if (cand) {
            e.preventDefault();
            playSfx('click');
            setChoiceSelected((prev) => {
              if (prev.includes(cand.uid)) return prev.filter((u) => u !== cand.uid);
              if (pendingChoice.maxSelect === 1) return [cand.uid];
              if (prev.length >= pendingChoice.maxSelect) return [...prev.slice(1), cand.uid];
              return [...prev, cand.uid];
            });
          }
        }
        return;
      }

      if (enemyTurnBusy) return;

      const lower = e.key.toLowerCase();
      if (lower === 'e' || e.key === ' ') {
        e.preventDefault();
        setSelectedCardUid(null);
        onEndTurn();
        return;
      }

      if (/^[0-9]$/.test(e.key)) {
        const idx = e.key === '0' ? 9 : Number(e.key) - 1;
        const card = combat.hand[idx];
        if (!card) return;
        e.preventDefault();
        const def = registry.cards[card.defId];
        if (!def) return;
        const playable = isCardPlayableInCombat(combat, card, registry, state);
        if (!playable) {
          setEnergyShake(true);
          playSfx('click');
          scheduleTimer(() => setEnergyShake(false), 380);
          return;
        }
        const r = resolveCard(card, def);
        if (r.target === 'single_enemy') {
          const living = combat.enemies.filter((en) => en.hp > 0);
          const targetId =
            (selectedEnemyUid && living.some((en) => en.uid === selectedEnemyUid)
              ? selectedEnemyUid
              : living[0]?.uid) ?? undefined;
          if (selectedCardUid === card.uid || living.length <= 1) {
            setSelectedCardUid(null);
            onPlayCard(card.uid, targetId);
          } else {
            setSelectedCardUid(card.uid);
          }
        } else {
          setSelectedCardUid(null);
          onPlayCard(card.uid, undefined);
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    state,
    combat,
    modalOpen,
    enemyTurnBusy,
    pendingChoice,
    selectedCardUid,
    selectedEnemyUid,
    choiceSelected,
    registry,
    onPlayCard,
    onEndTurn,
    onResolveChoice,
    scheduleTimer,
  ]);

  if (!combat) return null;

  const cls = registry.classes[state.classId];
  const currentBiomeId = state.map.nodes[combat.nodeId]?.biomeId;
  const stageSpec = getBiomeStageSpec(currentBiomeId, combat.nodeId);

  const activeTargetId =
    drag?.hoveredEnemyUid ??
    (selectedEnemyUid && combat.enemies.some((e) => e.uid === selectedEnemyUid && e.hp > 0)
      ? selectedEnemyUid
      : combat.enemies.find((e) => e.hp > 0)?.uid);

  const triggerEnergyShake = () => {
    setEnergyShake(true);
    playSfx('click');
    scheduleTimer(() => setEnergyShake(false), 380);
  };

  const handleCardPointerDown = (
    e: ReactPointerEvent<HTMLButtonElement>,
    cardUid: string,
    targetType: TargetType,
    playable: boolean,
  ) => {
    lastPointerTypeRef.current = e.pointerType;
    if (enemyTurnBusy || e.button > 0) return;
    if (!playable) return;
    const rect = e.currentTarget.getBoundingClientRect();
    setDrag({
      cardUid,
      targetType,
      pointerId: e.pointerId,
      pointerType: e.pointerType,
      pointerStartX: e.clientX,
      pointerStartY: e.clientY,
      arrowOriginX: rect.left + rect.width / 2,
      arrowOriginY: rect.top + rect.height * 0.35,
      curX: e.clientX,
      curY: e.clientY,
      moved: false,
      hoveredEnemyUid: null,
    });
  };

  const handleCardClick = (cardUid: string) => {
    if (enemyTurnBusy || suppressNextClickRef.current) return;
    const inst = combat.hand.find((c) => c.uid === cardUid);
    if (!inst) return;
    const def = registry.cards[inst.defId];
    if (!def) return;
    const r = resolveCard(inst, def);
    if (!isCardPlayableInCombat(combat, inst, registry, state)) return;

    // On touch devices, ALL card selection is two-tap so accidental taps never fire a card:
    // 1st tap highlights/raises the card; 2nd tap plays it (including single-enemy attacks).
    // Dragging up or onto an enemy also continues to work.
    if (isTouchInteraction()) {
      if (selectedCardUid !== cardUid) {
        setSelectedCardUid(cardUid);
        return;
      }
      if (r.target === 'single_enemy') {
        onPlayCard(cardUid, activeTargetId);
      } else {
        onPlayCard(cardUid, undefined);
      }
      setSelectedCardUid(null);
      return;
    }

    if (r.target === 'single_enemy') {
      const livingEnemies = combat.enemies.filter((e) => e.hp > 0);
      if (livingEnemies.length === 1 || selectedCardUid === cardUid) {
        onPlayCard(cardUid, activeTargetId);
        setSelectedCardUid(null);
      } else {
        setSelectedCardUid(cardUid);
      }
    } else {
      onPlayCard(cardUid, undefined);
      setSelectedCardUid(null);
    }
  };

  const inspectEnemy = (enemy: EnemyInstance) => {
    const intent = enemy.currentIntent;
    const dmgPreview = previewEnemyIntentDamage(combat, enemy, state);
    const dropCards = (enemy.dropCardIds ?? [])
      .map((cid) => registry.cards[cid])
      .filter((cdef): cdef is NonNullable<typeof cdef> =>
        Boolean(cdef && isCardInClassPool(state.classId, cdef)),
      );
    const entry = intentsHidden
      ? {
          title: `${enemy.name} — Hidden Intent`,
          body: 'Blindfold Helm conceals this enemy’s intent.',
          accent: '#b8a898',
        }
      : describeEnemyIntent(enemy.name, intent, dmgPreview);
    const enemyStatuses = (Object.entries(enemy.statuses) as Array<[StatusId, number]>)
      .filter(([, amt]) => amt !== 0)
      .map(([id, stacks]) => {
        const info = STATUS_GLOSSARY[id];
        return {
          id,
          title: info?.title ?? id,
          stacks,
          body: info?.body ?? '',
          accent: info?.accent,
        };
      });
    onInspect({
      ...entry,
      enemyArt: getEnemyArt(enemy.defId),
      enemyName: enemy.name,
      enemyMeta: {
        tier: enemy.tier,
        hp: enemy.hp,
        maxHp: enemy.maxHp,
        block: enemy.block,
      },
      enemyStatuses: enemyStatuses.length > 0 ? enemyStatuses : undefined,
      dropCards: dropCards.length > 0 ? dropCards : undefined,
    });
  };

  const handleEnemyClick = (enemyUid: string) => {
    setSelectedEnemyUid(enemyUid);
    if (selectedCardUid && !enemyTurnBusy) {
      const inst = combat.hand.find((c) => c.uid === selectedCardUid);
      const def = inst ? registry.cards[inst.defId] : null;
      const r = inst && def ? resolveCard(inst, def) : null;
      if (r?.target === 'single_enemy') {
        onPlayCard(selectedCardUid, enemyUid);
        setSelectedCardUid(null);
      } else if (isTouchInteraction()) {
        // Tapping an enemy while a non-targeted card is selected just changes target & clears selection
        setSelectedCardUid(null);
      } else {
        onPlayCard(selectedCardUid, enemyUid);
        setSelectedCardUid(null);
      }
      return;
    }
    const enemy = combat.enemies.find((e) => e.uid === enemyUid);
    if (enemy && enemy.hp > 0) {
      inspectEnemy(enemy);
    }
  };

  const isSelfDragActive = Boolean(drag?.moved && drag.targetType !== 'single_enemy');
  const isSelfDragReady = isSelfDragActive && (drag?.curY ?? 9999) < window.innerHeight * 0.72;
  const draggedCardInst = isSelfDragActive
    ? combat.hand.find((c) => c.uid === drag?.cardUid) ?? null
    : null;
  const draggedCardDef = draggedCardInst ? registry.cards[draggedCardInst.defId] : null;

  const intentsHidden = areEnemyIntentsHidden(state);

  // Total incoming damage vs current Block (Zero Mental Math!)
  let totalIncoming = 0;
  if (!intentsHidden) {
    for (const enemy of combat.enemies) {
      if (enemy.hp <= 0) continue;
      const p = previewEnemyIntentDamage(combat, enemy, state);
      if (p) totalIncoming += p.effective * p.hits;
    }
  }
  const boneArmor = combat.playerStatuses.bone_armor ?? 0;
  const unblockedIncoming = Math.max(0, totalIncoming - combat.block - boneArmor);

  // Smart End Turn highlight when 0 playable cards remain
  const hasPlayableCard = combat.hand.some((c) => isCardPlayableInCombat(combat, c, registry, state));

  // Focused card for lethal indicator (keyword callouts now render via shared CardView HoverPreview)
  const focusedCardUid = drag?.cardUid ?? selectedCardUid ?? hoveredCardUid;
  const focusedCardInst = focusedCardUid
    ? combat.hand.find((c) => c.uid === focusedCardUid) ?? null
    : null;
  const focusedCardDef = focusedCardInst ? registry.cards[focusedCardInst.defId] : null;

  let arrowPath: string | null = null;
  let arrowAngle = 0;
  if (drag?.moved && drag.targetType === 'single_enemy') {
    const sx = drag.arrowOriginX;
    const sy = drag.arrowOriginY;
    const ex = drag.curX;
    const ey = drag.curY;
    const cx = (sx + ex) / 2;
    const cy = Math.min(sy, ey) - Math.max(60, Math.abs(ex - sx) * 0.25);
    arrowPath = `M ${sx} ${sy} Q ${cx} ${cy} ${ex} ${ey}`;
    arrowAngle = (Math.atan2(ey - cy, ex - cx) * 180) / Math.PI;
  }

  const incomingDangerHp = Math.min(state.hp, unblockedIncoming);
  const safeHpPct = Math.max(0, ((state.hp - incomingDangerHp) / state.maxHp) * 100);
  const dangerSlicePct = Math.max(0, (incomingDangerHp / state.maxHp) * 100);

  return (
    <div
      className={`combat-layout ${isSelfDragReady ? 'arena-drop-ready' : ''}`}
      data-testid="combat-screen"
    >
      {/* Dark Tabletop Hand Tray strictly below the battle arena */}
      <div className="combat-tray-backdrop" aria-hidden="true" />

      {/* Turn Start Banner */}
      {turnBanner !== null && (
        <div className="turn-banner" aria-hidden="true">
          TURN {turnBanner}
        </div>
      )}

      {/* Main Battle Stage: Diorama background + Per-Background Ground-Y Rule (never guesses by form factor!) */}
      <div
        className={`combat-arena biome-floor-${currentBiomeId ?? 'exordium_outskirts'}`}
        style={{
          backgroundImage: `linear-gradient(180deg, rgba(10,8,9,0.22) 0%, rgba(10,8,9,0.06) 62%, rgba(12,9,10,0.34) 100%), url(${stageSpec.bg})`,
        }}
        onClick={(e) => {
          if (e.target === e.currentTarget && selectedCardUid) {
            setSelectedCardUid(null);
          }
        }}
      >
        {/* HERO STAGE — pinned to exact per-background groundYPercent & balanced heroXPercent */}
        <div
          className={`hero-stage ${
            hitTargets.player ? (hitTargets.player.alt ? 'hit-shake-b' : 'hit-shake') : ''
          } ${
            lungeTargets.player?.dir === 'right'
              ? lungeTargets.player.alt
                ? 'lunge-right-b'
                : 'lunge-right'
              : ''
          } ${statusFlash.player ?? ''}`}
          style={{
            left: `${stageSpec.heroXPercent}%`,
            bottom: `calc(${Math.max(12, Math.min(20, 100 - stageSpec.groundYPercent))}% + var(--arena-floor-clearance, 56px))`,
          }}
          data-testid="player-combat-box"
        >
          <div className="vfx-anchor">
            {floatingVfx
              .filter((v) => v.targetId === 'player')
              .map((v) => (
                <span
                  key={v.id}
                  className="floating-num"
                  style={
                    {
                      color: v.color,
                      '--float-x': `${v.offsetX ?? 0}px`,
                      '--float-y': `${v.offsetY ?? 0}px`,
                    } as React.CSSProperties
                  }
                >
                  <FloatingVfxGlyph icon={v.icon} />
                  {v.text}
                </span>
              ))}
          </div>

          {/* Defect-Only Channeled Orbs: Curved Orbiting Arcane Halo & Brass Astrolabe Sockets */}
          {state.classId === 'defect' && combat.orbSlots > 0 && (
            <div className="hero-orbs-arc" data-testid="hero-orbs">
              {Array.from({ length: combat.orbSlots }, (_, idx) => {
                const orb = combat.orbs[idx];
                const mid = (combat.orbSlots - 1) / 2;
                const rel = idx - mid;
                const arcLift = Math.round(rel * rel * 5.5);
                if (!orb) {
                  return (
                    <span
                      key={idx}
                      className="orb-astrolabe-empty"
                      style={{ transform: `translateY(${arcLift}px)` }}
                      title="Empty Arcane Conduit"
                    >
                      <svg viewBox="0 0 36 36" width="32" height="32" aria-hidden="true">
                        <circle cx="18" cy="18" r="14" fill="rgba(16, 12, 10, 0.55)" stroke="#9a7c4e" strokeWidth="1.6" strokeDasharray="3 3" />
                        <circle cx="18" cy="18" r="9" fill="none" stroke="rgba(186, 152, 98, 0.45)" strokeWidth="1" />
                        <path d="M18 2 L18 7 M18 29 L18 34 M2 18 L7 18 M29 18 L34 18" stroke="#b8945c" strokeWidth="1.4" />
                      </svg>
                    </span>
                  );
                }
                const label =
                  orb.type === 'lightning'
                    ? `${Math.max(0, 3 + (combat.playerStatuses.focus_orb ?? 0))}`
                    : orb.type === 'frost'
                      ? `${Math.max(0, 2 + (combat.playerStatuses.focus_orb ?? 0))}`
                      : orb.type === 'dark'
                        ? `${orb.value}`
                        : '+1';
                return (
                  <span
                    key={idx}
                    className={`orb-crystal orb-${orb.type}`}
                    style={{ transform: `translateY(${arcLift}px)` }}
                    title={`${orb.type.toUpperCase()} Orb (${label})`}
                  >
                    <img
                      src={`./art/orb_${orb.type}.webp`}
                      alt={`${orb.type} orb`}
                      className="orb-sprite-img"
                      draggable={false}
                    />
                    <span className="orb-crystal-val">{label}</span>
                  </span>
                );
              })}
            </div>
          )}

          <div className={`sprite-stage-wrap ${combat.stance !== 'none' ? `stance-aura-${combat.stance}` : ''}`}>
            {shieldTargets.player && (
              <ShieldEmblemSvg key={shieldTargets.player.key} mode={shieldTargets.player.mode} />
            )}
            {heroHits.map((hit) => (
              <EnemyHitSlashSvg key={hit.key} hitIndex={hit.hitIndex} />
            ))}
            {(() => {
              const heroScale = getHeroSpriteScale(state.classId);
              return (
                <>
                  <div
                    className="ground-shadow"
                    style={{ '--shadow-w': `${heroScale.shadowWidth}px` } as React.CSSProperties}
                  />
                  <img
                    src={getHeroArt(state.classId)}
                    alt={cls?.name ?? 'Hero'}
                    className="combat-sprite hero-sprite"
                    style={
                      {
                        '--sprite-h': `${heroScale.height}px`,
                        '--sprite-w': `${heroScale.maxWidth}px`,
                      } as React.CSSProperties
                    }
                    draggable={false}
                  />
                </>
              );
            })()}
            {boneArmor > 0 && (
              <button
                type="button"
                className="osty-companion-stage"
                data-testid="osty-companion-standee"
                title={`Marrow Companion (${boneArmor} HP) — intercepts damage after Block & strikes on Marrow cards`}
                onClick={() =>
                  onInspect({
                    title: `Marrow · Bone Companion (${boneArmor} HP)`,
                    body: 'Your summoned skeletal hand companion. Marrow intercepts incoming damage after Block and strikes enemies for its current HP when you play Marrow Attack cards.',
                    sigilKey: 'bone_armor',
                    accent: '#9ef0c2',
                  })
                }
              >
                <div className="osty-ground-shadow" />
                <img
                  src="./art/osty_companion.webp"
                  alt="Marrow Companion"
                  className="osty-companion-sprite"
                  draggable={false}
                />
                <span className="osty-hp-badge" data-testid="osty-companion-hp">
                  <OstySkullShieldIcon size={14} />
                  <span>{boneArmor}</span>
                </span>
              </button>
            )}
          </div>

          {/* StS Graphical Floor HP Bar (Stamped Shield + Pulsing Incoming-Damage Danger Slice!) */}
          <div className="unit-plate">
            <div className="unit-name-row">
              <strong className="unit-name">{cls?.name}</strong>
              {(combat.playerStatuses.doom ?? 0) > 0 && (combat.playerStatuses.doom ?? 0) >= state.hp && (
                <span
                  className="lethal-badge"
                  data-testid="hero-doom-lethal-warn"
                  title="Doom will execute you at the end of your turn unless you heal above it!"
                >
                  <SkullIcon size={12} style={{ verticalAlign: '-1px', marginRight: 3 }} />
                  DOOM
                </span>
              )}
              {unblockedIncoming >= state.hp && totalIncoming > 0 && (
                <span className="lethal-badge" data-testid="hero-lethal-warn">
                  <SkullIcon size={12} style={{ verticalAlign: '-1px', marginRight: 3 }} />
                  -{unblockedIncoming}
                </span>
              )}
            </div>
            <HealthGauge
              hp={state.hp}
              maxHp={state.maxHp}
              block={combat.block}
              boneArmor={boneArmor}
              safeHpPct={safeHpPct}
              dangerSlicePct={dangerSlicePct}
              isHero
            />
            <StatusMedallionRow
              stance={combat.stance}
              statuses={combat.playerStatuses}
              onInspect={onInspect}
            />
          </div>
        </div>

        {/* ENEMIES STAGE — pinned to exact same per-background groundYPercent, pulled closer to hero */}
        <div
          className="enemy-row"
          style={{
            right: `${Math.max(12, stageSpec.enemyRightPercent - Math.max(0, combat.enemies.length - 1) * 4)}%`,
            bottom: `calc(${Math.max(12, Math.min(20, 100 - stageSpec.groundYPercent))}% + var(--arena-floor-clearance, 56px))`,
          }}
        >
          {combat.enemies.map((enemy) => {
            const isTargeted = enemy.uid === activeTargetId && enemy.hp > 0;
            const isDragHovered = drag?.hoveredEnemyUid === enemy.uid;
            const intent = enemy.currentIntent;
            const isDef = intent.type === 'defend' || intent.type === 'buff';
            const dmgPreview = previewEnemyIntentDamage(combat, enemy, state);
            const dmgReduced = dmgPreview ? dmgPreview.effective < dmgPreview.base : false;
            const dmgBoosted = dmgPreview ? dmgPreview.effective > dmgPreview.base : false;
            const isBig = enemy.tier === 'boss' || enemy.tier === 'elite';
            const enemyScale = getEnemySpriteScale(enemy.defId, enemy.tier);
            const isActivelyPointedAt =
              enemy.hp > 0 &&
              (drag?.hoveredEnemyUid === enemy.uid ||
                (Boolean(selectedCardUid) && hoveredEnemyUid === enemy.uid));
            const showLethal =
              enemy.hp > 0 &&
              !enemyTurnBusy &&
              !combat.forceEndTurn &&
              focusedCardInst &&
              focusedCardDef &&
              isCardPlayableInCombat(combat, focusedCardInst, registry, state) &&
              (resolveCard(focusedCardInst, focusedCardDef).target === 'all_enemies' || isActivelyPointedAt) &&
              computeLiveCardMetrics(state, combat, focusedCardInst, focusedCardDef, enemy, registry).isLethal;
            const intentStatusId = intent.status ?? null;
            const intentSelfStatusId = intent.selfStatus ?? null;

            return (
              <div
                key={enemy.uid}
                ref={(el) => {
                  enemyRefs.current[enemy.uid] = el;
                }}
                className={`enemy-stage ${enemy.tier === 'boss' ? 'is-boss' : enemy.tier === 'elite' ? 'is-elite' : ''} ${isTargeted ? 'targeted' : ''} ${
                  isDragHovered ? 'drag-hovered' : ''
                } ${actingEnemyUid === enemy.uid ? 'acting-enemy' : ''} ${
                  telegraphEnemyUid === enemy.uid ? 'telegraphing-enemy' : ''
                } ${enemy.hp <= 0 ? 'dead' : ''} ${
                  hitTargets[enemy.uid] ? (hitTargets[enemy.uid].alt ? 'hit-shake-b' : 'hit-shake') : ''
                } ${
                  lungeTargets[enemy.uid]?.dir === 'left'
                    ? lungeTargets[enemy.uid].alt
                      ? 'lunge-left-b'
                      : 'lunge-left'
                    : ''
                } ${statusFlash[enemy.uid] ?? ''}`}
                onMouseEnter={() => enemy.hp > 0 && setHoveredEnemyUid(enemy.uid)}
                onMouseLeave={() => setHoveredEnemyUid((cur) => (cur === enemy.uid ? null : cur))}
                onPointerDown={(e) => {
                  lastPointerTypeRef.current = e.pointerType;
                }}
                onClick={() => enemy.hp > 0 && handleEnemyClick(enemy.uid)}
                data-testid={`enemy-${enemy.defId}`}
              >
                <div className="vfx-anchor">
                  {floatingVfx
                    .filter((v) => v.targetId === enemy.uid)
                    .map((v) => (
                      <span
                        key={v.id}
                        className="floating-num"
                        style={
                          {
                            color: v.color,
                            '--float-x': `${v.offsetX ?? 0}px`,
                            '--float-y': `${v.offsetY ?? 0}px`,
                          } as React.CSSProperties
                        }
                      >
                        <FloatingVfxGlyph icon={v.icon} />
                        {v.text}
                      </span>
                    ))}
                </div>

                {/* Icon-First Enemy Intent Badge (tap to inspect full details & fixed drops!) */}
                <div style={{ display: 'flex', alignItems: 'center', gap: 5 }}>
                  <button
                    type="button"
                    className={`intent-badge ${intentsHidden ? 'hidden-intent' : `${isDef ? 'defend' : ''} ${dmgReduced ? 'weakened' : ''}`}`}
                    data-testid={`intent-${enemy.defId}`}
                    onClick={(e) => {
                      e.stopPropagation();
                      inspectEnemy(enemy);
                    }}
                  >
                    {intentsHidden ? (
                      <span className="intent-pair" data-testid={`intent-hidden-${enemy.defId}`}>
                        <strong className="intent-num" style={{ color: '#b8a898' }}>
                          ?
                        </strong>
                      </span>
                    ) : (
                      <>
                        {dmgPreview ? (
                          <span className="intent-pair">
                            <SwordIcon size={25} style={{ color: dmgReduced ? '#7ef0b8' : '#ff6b60' }} />
                            <strong
                              className="intent-num"
                              style={{
                                color: dmgReduced ? '#7ef0b8' : dmgBoosted ? '#ff6b6b' : undefined,
                              }}
                            >
                              {dmgPreview.effective}
                              {dmgPreview.hits > 1 ? `×${dmgPreview.hits}` : ''}
                            </strong>
                            {dmgPreview.effective !== dmgPreview.base && (
                              <span
                                style={{
                                  textDecoration: 'line-through',
                                  opacity: 0.65,
                                  marginLeft: 2,
                                  fontSize: 12,
                                }}
                              >
                                {dmgPreview.base}
                              </span>
                            )}
                          </span>
                        ) : null}
                        {intent.block ? (
                          <span className="intent-pair">
                            <ShieldIcon size={23} style={{ color: '#7cc8ff' }} />
                            <strong className="intent-num">{intent.block}</strong>
                          </span>
                        ) : null}
                        {intentStatusId ? (
                          <span className="intent-pair">
                            <StatusSigilIcon status={intentStatusId} size={18} />
                          </span>
                        ) : null}
                        {intentSelfStatusId ? (
                          <span className="intent-pair" data-testid={`intent-self-buff-${enemy.defId}`}>
                            <StatusSigilIcon status={intentSelfStatusId} size={18} />
                            {intent.selfStatusAmount ? (
                              <strong className="intent-num" style={{ color: '#f2c14e', fontSize: 13 }}>
                                +{intent.selfStatusAmount}
                              </strong>
                            ) : null}
                          </span>
                        ) : null}
                        {!dmgPreview && !intent.block && !intentStatusId && !intentSelfStatusId ? (
                          <SparkIcon size={23} style={{ color: '#f2c14e' }} />
                        ) : null}
                      </>
                    )}
                  </button>
                  {showLethal && (
                    <span className="lethal-badge" data-testid={`lethal-${enemy.defId}`}>
                      <SkullIcon size={12} style={{ verticalAlign: '-1px', marginRight: 3 }} />
                      LETHAL
                    </span>
                  )}
                </div>

                {/* Enemy Paper Standee */}
                <div className="sprite-stage-wrap">
                  {shieldTargets[enemy.uid] && (
                    <ShieldEmblemSvg
                      key={shieldTargets[enemy.uid].key}
                      mode={shieldTargets[enemy.uid].mode}
                    />
                  )}
                  {slashTargets[enemy.uid]?.map((slash) => (
                    <AttackVfxSvg
                      key={slash.key}
                      style={slash.style}
                      hitIndex={slash.hitIndex}
                    />
                  ))}
                  <div
                    className="ground-shadow"
                    style={{ '--shadow-w': `${enemyScale.shadowWidth}px` } as React.CSSProperties}
                  />
                  <img
                    src={getEnemyArt(enemy.defId)}
                    alt={enemy.name}
                    className={`combat-sprite enemy-sprite ${isBig ? 'boss-sprite' : ''}`}
                    style={
                      {
                        '--sprite-h': `${enemyScale.height}px`,
                        '--sprite-w': `${enemyScale.maxWidth}px`,
                      } as React.CSSProperties
                    }
                    draggable={false}
                  />
                </div>

                {/* StS Graphical Enemy Floor HP Bar */}
                <div className="unit-plate">
                  <strong className="unit-name">{enemy.name}</strong>
                  <HealthGauge hp={enemy.hp} maxHp={enemy.maxHp} block={enemy.block} />
                  <StatusMedallionRow
                    statuses={enemy.statuses}
                    onInspect={onInspect}
                    leading={
                      <>
                        {enemy.defId === 'boss_time_eater' && enemy.hp > 0 && (
                          <button
                            type="button"
                            className={`boss-mechanic-badge time-warp ${combat.timeEaterCounter >= 10 ? 'urgent' : ''}`}
                            data-testid="boss-time-warp-badge"
                            onClick={(e) => {
                              e.stopPropagation();
                              onInspect({
                                title: `Time Warp (${combat.timeEaterCounter}/12)`,
                                body: 'Every 12 cards played, Hourglass Devourer gains +2 Strength and immediately ends your turn.',
                                accent: '#c084fc',
                              });
                            }}
                          >
                            <svg width="14" height="14" viewBox="0 0 16 16" aria-hidden="true">
                              <circle cx="8" cy="8" r="6.5" fill="rgba(35,18,52,0.9)" stroke="#c084fc" strokeWidth="1.5" />
                              <line x1="8" y1="8" x2="8" y2="3.5" stroke="#f3e8ff" strokeWidth="1.5" strokeLinecap="round" transform={`rotate(${(combat.timeEaterCounter / 12) * 360} 8 8)`} />
                              <circle cx="8" cy="8" r="1.2" fill="#f2c14e" />
                            </svg>
                            <span>{combat.timeEaterCounter}/12</span>
                          </button>
                        )}
                        {enemy.defId === 'boss_corrupt_heart' && enemy.hp > 0 && (() => {
                          const remainingCap = Math.max(0, 200 - combat.heartDamageThisTurn);
                          const capPct = Math.max(0, Math.min(100, (remainingCap / 200) * 100));
                          return (
                            <button
                              type="button"
                              className={`boss-mechanic-badge invincible-cap ${remainingCap === 0 ? 'capped' : ''}`}
                              data-testid="boss-invincible-badge"
                              onClick={(e) => {
                                e.stopPropagation();
                                onInspect({
                                  title: `Invincible (${remainingCap}/200 left)`,
                                  body: `The Pulsing Core can only lose 200 HP per turn (${combat.heartDamageThisTurn}/200 dealt this turn). Resets at the start of your next turn.`,
                                  accent: '#f87171',
                                });
                              }}
                            >
                              <span className="invincible-cap-fill" style={{ width: `${capPct}%` }} />
                              <svg width="13" height="13" viewBox="0 0 16 16" aria-hidden="true" style={{ position: 'relative', zIndex: 1 }}>
                                <path d="M8 1.5L13.5 3.8V8.2C13.5 11.4 11.1 13.7 8 14.8C4.9 13.7 2.5 11.4 2.5 8.2V3.8L8 1.5Z" fill="rgba(60,12,18,0.9)" stroke="#f87171" strokeWidth="1.4" />
                                <path d="M5.5 7.5L8 10L10.5 7.5" fill="none" stroke="#fecaca" strokeWidth="1.4" strokeLinecap="round" />
                              </svg>
                              <span style={{ position: 'relative', zIndex: 1 }}>{remainingCap}/200</span>
                            </button>
                          );
                        })()}
                      </>
                    }
                  />
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* BOTTOM HAND & CONTROLS (Graphical Deck Stacks — NO CSS circle wrappers!) */}
      <div className="combat-bottom">
        <div className="corner-stack">
          <EnergyOrbSvg
            energy={combat.energy}
            maxEnergy={combat.maxEnergy}
            shake={energyShake}
          />
          {(combat.stars > 0 || state.classId === 'regent') && (
            <StarMedallionSvg stars={combat.stars} />
          )}
          <button
            type="button"
            className="pile-deck-btn"
            title="Inspect Draw Pile"
            onClick={() => onOpenPile('Draw Pile', combat.drawPile)}
            data-testid="btn-draw-pile"
          >
            <CardStackIcon size={36} accent="#e8a45c" />
            <span className="pile-deck-count">{combat.drawPile.length}</span>
          </button>
        </div>

        <div
          className={`hand-row ${combat.hand.length >= 6 ? 'compact-hand' : ''}`}
          data-testid="combat-hand"
        >
          {combat.hand.map((card, idx) => {
            const def = registry.cards[card.defId];
            if (!def) return null;
            const r = resolveCard(card, def);
            const playable = isCardPlayableInCombat(combat, card, registry, state);
            // Only apply target-specific modifiers (e.g. enemy Vulnerable) when THIS card is
            // actively pointed at an enemy (dragging onto an enemy, or selected + hovering an enemy).
            // Otherwise compute damage using ONLY player info (target = null).
            const pointedEnemyId =
              drag?.cardUid === card.uid
                ? drag.hoveredEnemyUid
                : selectedCardUid === card.uid
                  ? hoveredEnemyUid
                  : null;
            const targetEnemy = pointedEnemyId
              ? combat.enemies.find((e) => e.uid === pointedEnemyId && e.hp > 0) ?? null
              : null;
            const liveMetrics = computeLiveCardMetrics(state, combat, card, def, targetEnemy, registry);

            const mid = (combat.hand.length - 1) / 2;
            const offset = idx - mid;
            const rot = offset * (combat.hand.length >= 6 ? 1.5 : 2.2);
            const archY = Math.min(8, Math.abs(offset) * Math.abs(offset) * 1.1);
            const isDraggingThis = drag?.cardUid === card.uid && drag.moved;
            const isFloatingGhost = isDraggingThis && isSelfDragActive;
            const fanStyle = {
              '--fan-rot': `${rot.toFixed(1)}deg`,
              '--fan-y': `${archY.toFixed(1)}px`,
              opacity: isFloatingGhost ? 0.22 : undefined,
            } as React.CSSProperties;

            return (
              <CardView
                key={card.uid}
                card={card}
                def={def}
                playable={playable}
                selected={selectedCardUid === card.uid}
                dragging={isDraggingThis}
                drawIndex={idx}
                style={fanStyle}
                liveMetrics={liveMetrics}
                onMouseEnter={() => setHoveredCardUid(card.uid)}
                onMouseLeave={() => setHoveredCardUid((cur) => (cur === card.uid ? null : cur))}
                onPointerDown={(e) => handleCardPointerDown(e, card.uid, r.target, playable)}
                onClick={() => {
                  if (enemyTurnBusy) return;
                  if (!playable) {
                    triggerEnergyShake();
                    return;
                  }
                  handleCardClick(card.uid);
                }}
              />
            );
          })}
        </div>

        <div className="corner-stack corner-right">
          <EndTurnPlaque
            ready={!hasPlayableCard && !enemyTurnBusy && !pendingChoice}
            busy={enemyTurnBusy}
            disabled={enemyTurnBusy || Boolean(pendingChoice)}
            onClick={() => {
              setSelectedCardUid(null);
              onEndTurn();
            }}
          />
          <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
            <button
              type="button"
              className="pile-deck-btn"
              title="Inspect Discard Pile"
              onClick={() => onOpenPile('Discard Pile', combat.discardPile)}
              data-testid="btn-discard-pile"
            >
              <CardStackIcon size={36} accent="#7cc8ff" />
              <span className="pile-deck-count">{combat.discardPile.length}</span>
            </button>
            {combat.exhaustPile.length > 0 && (
              <button
                type="button"
                className="pile-deck-btn"
                title="Inspect Exhaust Pile"
                onClick={() => onOpenPile('Exhaust Pile', combat.exhaustPile)}
                data-testid="btn-exhaust-pile"
              >
                <CardStackIcon size={30} accent="#9c8978" />
                <span className="pile-deck-count">{combat.exhaustPile.length}</span>
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Floating Dragged Card for Self / AoE cards */}
      {isSelfDragActive && drag && draggedCardInst && draggedCardDef && (
        <div
          className={`floating-drag-card ${isSelfDragReady ? 'ready' : ''}`}
          style={{ left: drag.curX, top: drag.curY }}
          data-testid="floating-drag-card"
        >
          {isSelfDragReady && <div className="release-play-pill">Release to Play</div>}
          <CardView
            card={draggedCardInst}
            def={draggedCardDef}
            playable
            liveMetrics={computeLiveCardMetrics(
              state,
              combat,
              draggedCardInst,
              draggedCardDef,
              null,
              registry,
            )}
          />
        </div>
      )}

      {/* StS Flowing Rune-Chevron Targeting Chain Overlay (NO PowerPoint dashed lines!) */}
      {arrowPath && drag && (
        <svg className="targeting-svg" aria-hidden="true">
          <path
            d={arrowPath}
            fill="none"
            stroke={drag.hoveredEnemyUid ? 'rgba(255, 58, 58, 0.35)' : 'rgba(242, 182, 72, 0.32)'}
            strokeWidth="12"
            strokeLinecap="round"
          />
          <path
            d={arrowPath}
            fill="none"
            stroke={drag.hoveredEnemyUid ? '#ff5247' : '#f2c14e'}
            strokeWidth="4.5"
            strokeDasharray="3 13"
            strokeLinecap="round"
            className="targeting-chain-flow"
          />
          <g transform={`translate(${drag.curX}, ${drag.curY}) rotate(${arrowAngle})`}>
            <polygon
              points="16,0 -10,-11 -3,0 -10,11"
              fill={drag.hoveredEnemyUid ? '#ff4d4d' : '#f4c85a'}
              stroke="#24130a"
              strokeWidth="2"
            />
          </g>
        </svg>
      )}

      {/* Interactive In-World Tabletop Card Choice Overlay (Discard, Exhaust, Upgrade, Scry, Fetch) */}
      {pendingChoice && (() => {
        const activeTargetEnemy =
          combat.enemies.find((e) => e.uid === activeTargetId && e.hp > 0) ?? null;
        const totalCands = pendingChoice.candidates.length;
        const useFan = totalCands > 1 && totalCands <= 7;
        const fanMid = (totalCands - 1) / 2;
        const isDiscardLike =
          pendingChoice.kind === 'discard_from_hand' || pendingChoice.kind === 'scry';
        const isExhaustLike = pendingChoice.kind === 'exhaust_from_hand';
        const pipTotal = Math.min(pendingChoice.maxSelect, 5);
        const renderSealSvg = () => {
          if (isDiscardLike) {
            return (
              <svg viewBox="0 0 18 18" width="14" height="14" aria-hidden="true">
                <path d="M9 3v8M5.5 8.5L9 12l3.5-3.5M4 14.5h10" fill="none" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
            );
          }
          if (isExhaustLike) {
            return (
              <svg viewBox="0 0 18 18" width="14" height="14" aria-hidden="true">
                <path d="M9 2.2c2.5 2.7 4 4.8 4 7.3a4 4 0 0 1-8 0c0-1.6.7-3 1.8-4.2.1 1.1.7 1.8 1.5 2 .1-1.8.2-3.4.7-5.1z" fill="currentColor" />
              </svg>
            );
          }
          if (pendingChoice.kind === 'upgrade_in_hand') {
            return (
              <svg viewBox="0 0 18 18" width="14" height="14" aria-hidden="true">
                <path d="M9 2l1.8 4.6L15.5 8l-4.7 1.4L9 14l-1.8-4.6L2.5 8l4.7-1.4z" fill="currentColor" />
              </svg>
            );
          }
          return (
            <svg viewBox="0 0 18 18" width="14" height="14" aria-hidden="true">
              <path d="M9 15V5M5.5 8.5L9 5l3.5 3.5" fill="none" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          );
        };
        return (
          <OverlayStage
            dismissible={false}
            frameless={true}
            modalOpen={modalOpen}
            backdropClassName="is-combat-choice"
          >
            <div className="combat-choice-inner" data-testid="combat-choice-overlay">
              <div className="combat-choice-ribbon">
                <div className="combat-choice-title">{pendingChoice.title}</div>
                {pipTotal > 0 && (
                  <div className="combat-choice-pips" aria-label={`${choiceSelected.length} of ${pendingChoice.maxSelect} selected`}>
                    {Array.from({ length: pipTotal }, (_, i) => (
                      <span
                        key={i}
                        className={`combat-choice-pip ${i < choiceSelected.length ? 'filled' : ''}`}
                      />
                    ))}
                    {pendingChoice.maxSelect > 5 && (
                      <span className="combat-choice-pip-count">
                        {choiceSelected.length}/{pendingChoice.maxSelect}
                      </span>
                    )}
                  </div>
                )}
              </div>

              <div className={`combat-choice-spread ${useFan ? 'fanned' : ''}`}>
                {pendingChoice.candidates.map((card, idx) => {
                  const def = registry.cards[card.defId];
                  if (!def) return null;
                  const isPicked = choiceSelected.includes(card.uid);
                  const fanRel = useFan ? idx - fanMid : 0;
                  const fanRot = useFan ? fanRel * 2.4 : 0;
                  const fanDrop = useFan ? Math.round(fanRel * fanRel * 2.2) : 0;
                  const toggleChoiceCard = () => {
                    playSfx('click');
                    setChoiceSelected((prev) => {
                      if (prev.includes(card.uid)) {
                        return prev.filter((u) => u !== card.uid);
                      }
                      if (pendingChoice.maxSelect === 1) {
                        return [card.uid];
                      }
                      if (prev.length >= pendingChoice.maxSelect) {
                        return [...prev.slice(1), card.uid];
                      }
                      return [...prev, card.uid];
                    });
                  };
                  const handleDoubleClick = () => {
                    if (pendingChoice.maxSelect === 1 && pendingChoice.minSelect <= 1 && onResolveChoice) {
                      playSfx('click');
                      onResolveChoice([card.uid]);
                    }
                  };
                  return (
                    <div
                      key={card.uid}
                      className={`combat-choice-card-slot ${isPicked ? 'picked' : ''} ${
                        isDiscardLike ? 'kind-discard' : isExhaustLike ? 'kind-exhaust' : ''
                      }`}
                      style={
                        useFan
                          ? ({
                              '--fan-rot': `${fanRot}deg`,
                              '--fan-drop': `${fanDrop}px`,
                            } as React.CSSProperties)
                          : undefined
                      }
                      onDoubleClick={handleDoubleClick}
                    >
                      {isPicked && (
                        <div className="combat-choice-wax-mark" aria-hidden="true">
                          {renderSealSvg()}
                        </div>
                      )}
                      <CardView
                        card={card}
                        def={def}
                        playable
                        selected={isPicked}
                        onClick={toggleChoiceCard}
                        liveMetrics={computeLiveCardMetrics(state, combat, card, def, activeTargetEnemy, registry)}
                      />
                    </div>
                  );
                })}
              </div>

              <div className="combat-choice-actions">
                <RitualButton
                  variant={isExhaustLike ? 'crimson' : 'gold'}
                  flanked={true}
                  testId="btn-combat-choice-confirm"
                  disabled={
                    choiceSelected.length < pendingChoice.minSelect ||
                    choiceSelected.length > pendingChoice.maxSelect
                  }
                  onClick={() => onResolveChoice?.(choiceSelected)}
                >
                  {(() => {
                    const n = choiceSelected.length;
                    const need = pendingChoice.minSelect;
                    if (pendingChoice.kind === 'retain_from_hand') {
                      if (n === 0) return 'Skip';
                      return pendingChoice.maxSelect === 1 ? 'Retain' : `Retain ${n}`;
                    }
                    if (pendingChoice.allowZero && n === 0) return 'Keep';
                    if (n < need) return `Pick ${need - n}`;
                    const single = pendingChoice.maxSelect === 1;
                    if (pendingChoice.kind === 'setup_from_hand') {
                      return 'Place on Top';
                    }
                    if (pendingChoice.kind === 'nightmare_from_hand') {
                      return 'Nightmare';
                    }
                    if (
                      pendingChoice.kind === 'put_on_draw_from_hand' ||
                      pendingChoice.kind === 'put_on_draw_from_discard'
                    ) {
                      return single ? 'Top of Deck' : `Top ${n}`;
                    }
                    if (
                      pendingChoice.kind === 'fetch_from_draw' ||
                      pendingChoice.kind === 'fetch_from_discard'
                    ) {
                      return single ? 'Draw' : `Draw ${n}`;
                    }
                    if (pendingChoice.kind === 'wish_choice') {
                      return 'Claim';
                    }
                    if (pendingChoice.kind === 'dual_wield_from_hand') {
                      return 'Copy';
                    }
                    if (pendingChoice.kind === 'exhume_from_exhaust') {
                      return single ? 'Exhume' : `Exhume ${n}`;
                    }
                    const verb =
                      pendingChoice.kind === 'discard_from_hand' || pendingChoice.kind === 'scry'
                        ? 'Discard'
                        : pendingChoice.kind === 'exhaust_from_hand'
                          ? 'Exhaust'
                          : 'Forge';
                    return single ? verb : `${verb} ${n}`;
                  })()}
                </RitualButton>
              </div>
            </div>
          </OverlayStage>
        );
      })()}
    </div>
  );
}
