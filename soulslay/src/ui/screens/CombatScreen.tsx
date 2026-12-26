import { useEffect, useRef, useState } from 'react';
import type { PointerEvent as ReactPointerEvent } from 'react';
import { resolveCard } from '../../engine/cards';
import {
  computeLiveCardMetrics,
  formatLiveCardDescription,
  isCardPlayableInCombat,
  previewEnemyIntentDamage,
} from '../../engine/combat';
import type { ContentRegistry } from '../../engine/registry';
import type { AttackVfxStyle, CardInstance, GameState, StatusId, TargetType } from '../../engine/types';
import { getBiomeStageSpec, getEnemyArt, getHeroArt } from '../artMap';
import { playSfx } from '../audio';
import { CardView } from '../components/CardView';
import { CardStackIcon, EnergyOrbSvg, OstySkullShieldIcon, ShieldIcon, SparkIcon, SwordIcon } from '../components/GameIcons';
import { AttackVfxSvg, EnemyHitSlashSvg, ShieldEmblemSvg } from '../components/CombatVfxOverlay';
import {
  describeEnemyIntent,
  getCardKeywords,
  STANCE_GLOSSARY,
  STATUS_GLOSSARY,
  type GlossaryEntry,
} from '../glossary';

interface CombatScreenProps {
  state: GameState;
  registry: ContentRegistry;
  enemyTurnBusy?: boolean;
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
}

export function CombatScreen({
  state,
  registry,
  enemyTurnBusy = false,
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
  const [hitTargets, setHitTargets] = useState<Record<string, boolean>>({});
  const [lungeTargets, setLungeTargets] = useState<Record<string, 'right' | 'left'>>({});
  const [shieldTargets, setShieldTargets] = useState<Record<string, { mode: 'gain' | 'break'; key: number }>>({});
  const [slashTargets, setSlashTargets] = useState<Record<string, { style: AttackVfxStyle; key: number }>>({});
  const [heroHitKey, setHeroHitKey] = useState<number | null>(null);
  const [statusFlash, setStatusFlash] = useState<Record<string, string>>({});
  const [turnBanner, setTurnBanner] = useState<number | null>(null);
  const [choiceSelected, setChoiceSelected] = useState<string[]>([]);
  const lastProcessedVfxId = useRef<number>(0);

  const pendingChoice = combat?.pendingChoice ?? null;
  useEffect(() => {
    setChoiceSelected([]);
  }, [pendingChoice]);
  const lastTurnRef = useRef<number>(0);
  const enemyRefs = useRef<Record<string, HTMLDivElement | null>>({});
  const suppressNextClickRef = useRef<boolean>(false);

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

  // Process newly emitted engine VFX events into animations, audio & floating callouts
  useEffect(() => {
    if (!combat || combat.vfxQueue.length === 0) return;
    const fresh = combat.vfxQueue.filter((v) => v.id > lastProcessedVfxId.current);
    if (fresh.length === 0) return;
    lastProcessedVfxId.current = fresh[fresh.length - 1].id;

    const created: FloatingVfx[] = [];
    const shaken: string[] = [];
    const lunges: Array<{ id: string; dir: 'right' | 'left' }> = [];
    const shields: Array<{ id: string; mode: 'gain' | 'break'; key: number }> = [];
    const slashes: Array<{ id: string; style: AttackVfxStyle; key: number }> = [];
    const flashes: Array<{ id: string; cls: string }> = [];
    let latestHeroHit: number | null = null;

    for (const ev of fresh) {
      if (ev.kind === 'relic_proc' && ev.relicId) {
        onRelicProc(ev.relicId);
        playSfx('relic');
      } else if (ev.kind === 'slash') {
        created.push({
          id: ev.id,
          kind: 'slash',
          targetId: ev.targetId,
          text: `-${ev.value ?? 0}`,
          color: '#ff944d',
        });
        if (ev.sourceId === 'player') lunges.push({ id: 'player', dir: 'right' });
        if (ev.targetId) {
          shaken.push(ev.targetId);
          slashes.push({ id: ev.targetId, style: ev.vfxStyle ?? 'slash', key: ev.id });
        }
      } else if (ev.kind === 'poison') {
        playSfx('poison');
        created.push({
          id: ev.id,
          kind: 'poison',
          targetId: ev.targetId,
          text: `☠ +${ev.value ?? 0}`,
          color: '#7ef08a',
        });
        if (ev.targetId) {
          flashes.push({ id: ev.targetId, cls: 'status-flash-poison' });
          slashes.push({ id: ev.targetId, style: 'venom', key: ev.id });
        }
      } else if (ev.kind === 'doom') {
        playSfx('poison');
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
          slashes.push({ id: ev.targetId, style: 'doom', key: ev.id });
        }
      } else if (ev.kind === 'status_applied' && ev.status) {
        const sTitle = STATUS_GLOSSARY[ev.status]?.title ?? ev.status;
        const sColor = STATUS_GLOSSARY[ev.status]?.accent ?? '#d8ccb8';
        created.push({
          id: ev.id,
          kind: 'status_applied',
          targetId: ev.targetId,
          text: `+${ev.value ?? 0} ${sTitle}`,
          color: sColor,
        });
        if (ev.targetId) flashes.push({ id: ev.targetId, cls: 'status-flash-weak' });
      } else if (ev.kind === 'block') {
        created.push({
          id: ev.id,
          kind: 'block',
          targetId: 'player',
          text: `+${ev.value ?? 0} 🛡`,
          color: '#8cc9ff',
        });
        shields.push({ id: 'player', mode: 'gain', key: ev.id });
      } else if (ev.kind === 'blocked_hit') {
        playSfx('block');
        created.push({
          id: ev.id,
          kind: 'blocked_hit',
          targetId: 'player',
          text: `🛡 Blocked ${ev.blocked ?? 0}!`,
          color: '#7cd4ff',
        });
        shields.push({ id: 'player', mode: 'gain', key: ev.id });
        if (ev.sourceId) lunges.push({ id: ev.sourceId, dir: 'left' });
      } else if (ev.kind === 'block_break') {
        playSfx('block_break');
        created.push({
          id: ev.id,
          kind: 'block_break',
          targetId: 'player',
          text: `🛡 -${ev.blocked ?? 0}`,
          color: '#7cd4ff',
        });
        shields.push({ id: 'player', mode: 'break', key: ev.id });
      } else if (ev.kind === 'enemy_block') {
        created.push({
          id: ev.id,
          kind: 'enemy_block',
          targetId: ev.targetId,
          text: `+${ev.value ?? 0} 🛡`,
          color: '#8cc9ff',
        });
        if (ev.targetId) shields.push({ id: ev.targetId, mode: 'gain', key: ev.id });
      } else if (ev.kind === 'heal') {
        created.push({
          id: ev.id,
          kind: 'heal',
          targetId: 'player',
          text: `+${ev.value ?? 0} ♥`,
          color: '#7ef0b8',
        });
      } else if (ev.kind === 'hit_player') {
        playSfx('hit');
        created.push({
          id: ev.id,
          kind: 'hit_player',
          targetId: 'player',
          text: `-${ev.value ?? 0} HP`,
          color: '#ff5c5c',
        });
        shaken.push('player');
        latestHeroHit = ev.id;
        if (ev.sourceId) lunges.push({ id: ev.sourceId, dir: 'left' });
      } else if (ev.kind === 'soul_burst') {
        created.push({
          id: ev.id,
          kind: 'soul_burst',
          targetId: 'player',
          text: `+✦${ev.value ?? 0}`,
          color: '#4ecdc4',
        });
      }
    }

    if (latestHeroHit !== null) {
      const hitId = latestHeroHit;
      setHeroHitKey(hitId);
      setTimeout(() => {
        setHeroHitKey((cur) => (cur === hitId ? null : cur));
      }, 360);
    }

    if (created.length > 0) {
      setFloatingVfx((prev) => [...prev.slice(-10), ...created]);
      const ids = new Set(created.map((c) => c.id));
      setTimeout(() => {
        setFloatingVfx((prev) => prev.filter((item) => !ids.has(item.id)));
      }, 1100);
    }

    if (shaken.length > 0) {
      setHitTargets((prev) => {
        const next = { ...prev };
        for (const id of shaken) next[id] = true;
        return next;
      });
      setTimeout(() => {
        setHitTargets((prev) => {
          const next = { ...prev };
          for (const id of shaken) delete next[id];
          return next;
        });
      }, 340);
    }

    if (lunges.length > 0) {
      setLungeTargets((prev) => {
        const next = { ...prev };
        for (const l of lunges) next[l.id] = l.dir;
        return next;
      });
      setTimeout(() => {
        setLungeTargets((prev) => {
          const next = { ...prev };
          for (const l of lunges) delete next[l.id];
          return next;
        });
      }, 320);
    }

    if (shields.length > 0) {
      setShieldTargets((prev) => {
        const next = { ...prev };
        for (const s of shields) next[s.id] = { mode: s.mode, key: s.key };
        return next;
      });
      setTimeout(() => {
        setShieldTargets((prev) => {
          const next = { ...prev };
          for (const s of shields) {
            if (next[s.id]?.key === s.key) delete next[s.id];
          }
          return next;
        });
      }, 540);
    }

    if (slashes.length > 0) {
      setSlashTargets((prev) => {
        const next = { ...prev };
        for (const s of slashes) next[s.id] = { style: s.style, key: s.key };
        return next;
      });
      setTimeout(() => {
        setSlashTargets((prev) => {
          const next = { ...prev };
          for (const s of slashes) {
            if (next[s.id]?.key === s.key) delete next[s.id];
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
      setTimeout(() => {
        setStatusFlash((prev) => {
          const next = { ...prev };
          for (const f of flashes) delete next[f.id];
          return next;
        });
      }, 420);
    }
  }, [combat?.vfxQueue, onRelicProc]);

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

    const handleMove = (e: PointerEvent) => {
      const dx = e.clientX - drag.pointerStartX;
      const dy = e.clientY - drag.pointerStartY;
      const moved = drag.moved || Math.hypot(dx, dy) > 12;
      const hoveredEnemyUid =
        drag.targetType === 'single_enemy' ? hitTestEnemy(e.clientX, e.clientY) : null;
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
      const dx = e.clientX - drag.pointerStartX;
      const dy = e.clientY - drag.pointerStartY;
      const moved = drag.moved || Math.hypot(dx, dy) > 12;

      if (moved) {
        suppressNextClickRef.current = true;
        setTimeout(() => {
          suppressNextClickRef.current = false;
        }, 60);

        if (drag.targetType === 'single_enemy') {
          const hitId = hitTestEnemy(e.clientX, e.clientY);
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

    window.addEventListener('pointermove', handleMove);
    window.addEventListener('pointerup', handleUp);
    window.addEventListener('pointercancel', handleUp);
    return () => {
      window.removeEventListener('pointermove', handleMove);
      window.removeEventListener('pointerup', handleUp);
      window.removeEventListener('pointercancel', handleUp);
    };
  }, [drag, combat, onPlayCard]);

  if (!combat) return null;

  const cls = registry.classes[state.classId];
  const currentBiomeId = state.map.nodes[combat.nodeId]?.biomeId;
  const stageSpec = getBiomeStageSpec(currentBiomeId);

  const activeTargetId =
    drag?.hoveredEnemyUid ??
    (selectedEnemyUid && combat.enemies.some((e) => e.uid === selectedEnemyUid && e.hp > 0)
      ? selectedEnemyUid
      : combat.enemies.find((e) => e.hp > 0)?.uid);

  const triggerEnergyShake = () => {
    setEnergyShake(true);
    playSfx('click');
    setTimeout(() => setEnergyShake(false), 380);
  };

  const handleCardPointerDown = (
    e: ReactPointerEvent<HTMLButtonElement>,
    cardUid: string,
    targetType: TargetType,
    playable: boolean,
  ) => {
    if (enemyTurnBusy || e.button > 0) return;
    if (!playable) {
      triggerEnergyShake();
      return;
    }
    const rect = e.currentTarget.getBoundingClientRect();
    setDrag({
      cardUid,
      targetType,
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
    if (!isCardPlayableInCombat(combat, inst, registry)) return;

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

  const handleEnemyClick = (enemyUid: string) => {
    setSelectedEnemyUid(enemyUid);
    if (selectedCardUid && !enemyTurnBusy) {
      onPlayCard(selectedCardUid, enemyUid);
      setSelectedCardUid(null);
    }
  };

  const isSelfDragActive = Boolean(drag?.moved && drag.targetType !== 'single_enemy');
  const isSelfDragReady = isSelfDragActive && (drag?.curY ?? 9999) < window.innerHeight * 0.72;
  const draggedCardInst = isSelfDragActive
    ? combat.hand.find((c) => c.uid === drag?.cardUid) ?? null
    : null;
  const draggedCardDef = draggedCardInst ? registry.cards[draggedCardInst.defId] : null;

  // Total incoming damage vs current Block (Zero Mental Math!)
  let totalIncoming = 0;
  for (const enemy of combat.enemies) {
    if (enemy.hp <= 0) continue;
    const p = previewEnemyIntentDamage(combat, enemy);
    if (p) totalIncoming += p.effective * p.hits;
  }
  const boneArmor = combat.playerStatuses.bone_armor ?? 0;
  const unblockedIncoming = Math.max(0, totalIncoming - combat.block - boneArmor);

  // Smart End Turn highlight when 0 playable cards remain
  const hasPlayableCard = combat.hand.some((c) => isCardPlayableInCombat(combat, c, registry));

  // Focused card for keyword callouts & lethal indicator
  const focusedCardUid = drag?.cardUid ?? selectedCardUid ?? hoveredCardUid;
  const focusedCardInst = focusedCardUid
    ? combat.hand.find((c) => c.uid === focusedCardUid) ?? null
    : null;
  const focusedCardDef = focusedCardInst ? registry.cards[focusedCardInst.defId] : null;
  const focusedKeywords = focusedCardDef ? getCardKeywords(focusedCardDef) : [];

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

  const playerHpPct = Math.max(0, (state.hp / state.maxHp) * 100);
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
      >
        {/* HERO STAGE — pinned to exact per-background groundYPercent & balanced heroXPercent */}
        <div
          className={`hero-stage ${hitTargets.player ? 'hit-shake' : ''} ${
            lungeTargets.player === 'right' ? 'lunge-right' : ''
          } ${statusFlash.player ?? ''}`}
          style={{
            left: `${stageSpec.heroXPercent}%`,
            bottom: `calc(${100 - stageSpec.groundYPercent}% - 46px)`,
          }}
          data-testid="player-combat-box"
        >
          <div className="vfx-anchor">
            {floatingVfx
              .filter((v) => v.targetId === 'player')
              .map((v) => (
                <span key={v.id} className="floating-num" style={{ color: v.color }}>
                  {v.text}
                </span>
              ))}
          </div>

          {/* Defect Channeled Orbs: Curved Orbiting Arcane Halo & Brass Astrolabe Sockets */}
          {combat.orbSlots > 0 && (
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
                    <svg viewBox="0 0 40 40" width="36" height="36" aria-hidden="true" className="orb-crystal-svg">
                      {orb.type === 'lightning' && (
                        <g>
                          <circle cx="20" cy="20" r="15" fill="rgba(255, 206, 68, 0.25)" stroke="#f5c64e" strokeWidth="1.8" />
                          <circle cx="20" cy="20" r="11" fill="#d98916" stroke="#fff0a6" strokeWidth="1.4" />
                          <path d="M22 6 L14 20 L21 20 L17 34 L27 18 L20 18 Z" fill="#fff7cc" opacity="0.9" />
                        </g>
                      )}
                      {orb.type === 'frost' && (
                        <g>
                          <polygon points="20,3 34,12 34,28 20,37 6,28 6,12" fill="rgba(116, 204, 255, 0.28)" stroke="#9be0ff" strokeWidth="1.8" />
                          <polygon points="20,8 30,15 30,25 20,32 10,25 10,15" fill="#2c7cb8" stroke="#d8f4ff" strokeWidth="1.3" />
                        </g>
                      )}
                      {orb.type === 'dark' && (
                        <g>
                          <circle cx="20" cy="20" r="15" fill="rgba(118, 44, 186, 0.32)" stroke="#c084fc" strokeWidth="1.8" />
                          <circle cx="20" cy="20" r="10" fill="#1e0d2e" stroke="#a855f7" strokeWidth="1.6" />
                          <path d="M9 17 Q20 8 31 17 Q20 26 9 17" fill="none" stroke="#e9d5ff" strokeWidth="1.3" opacity="0.8" />
                        </g>
                      )}
                      {orb.type === 'plasma' && (
                        <g>
                          <circle cx="20" cy="20" r="15" fill="rgba(255, 138, 60, 0.3)" stroke="#ffb86c" strokeWidth="1.8" />
                          <circle cx="20" cy="20" r="10" fill="#ea580c" stroke="#fef08a" strokeWidth="1.5" />
                        </g>
                      )}
                    </svg>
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
            {heroHitKey !== null && <EnemyHitSlashSvg key={heroHitKey} />}
            <div className="ground-shadow" />
            <img
              src={getHeroArt(state.classId)}
              alt={cls?.name ?? 'Hero'}
              className="combat-sprite hero-sprite"
              draggable={false}
            />
          </div>

          {/* StS Graphical Floor HP Bar (Stamped Shield + Pulsing Incoming-Damage Danger Slice!) */}
          <div className="unit-plate">
            <div className="unit-name-row">
              <strong className="unit-name">{cls?.name}</strong>
              {unblockedIncoming >= state.hp && totalIncoming > 0 && (
                <span className="lethal-badge" data-testid="hero-lethal-warn">
                  ☠ -{unblockedIncoming}
                </span>
              )}
            </div>
            <div className={`hp-bar-wrap ${combat.block > 0 || boneArmor > 0 ? 'armored' : ''}`}>
              {combat.block > 0 && (
                <span className="hp-shield-stamp" data-testid="hero-block-stamp">
                  <ShieldIcon size={22} style={{ color: '#6ec4ff' }} />
                  <span className="hp-shield-num">{combat.block}</span>
                </span>
              )}
              {boneArmor > 0 && (
                <span className="hp-shield-stamp hp-bone-stamp" title="Osty Companion HP" data-testid="hero-bone-stamp">
                  <OstySkullShieldIcon size={22} />
                  <span className="hp-shield-num">{boneArmor}</span>
                </span>
              )}
              <div className={`hp-bar-track ${combat.block > 0 || boneArmor > 0 ? 'hp-bar-armored' : ''}`}>
                <div className="hp-bar-trail" style={{ width: `${playerHpPct}%` }} />
                <div className="hp-bar-fill" style={{ width: `${playerHpPct}%` }} />
                {dangerSlicePct > 0 && (
                  <div
                    className="hp-bar-danger-slice"
                    style={{ left: `${safeHpPct}%`, width: `${dangerSlicePct}%` }}
                    data-testid="hp-danger-slice"
                  />
                )}
                <span className="hp-bar-text">
                  {state.hp} / {state.maxHp}
                </span>
              </div>
            </div>
            <div className="status-row">
              {combat.stance !== 'none' && (
                <button
                  type="button"
                  className="status-tag status-btn"
                  style={{ borderColor: 'var(--gold)', color: 'var(--gold)' }}
                  onClick={() =>
                    onInspect(STANCE_GLOSSARY[combat.stance as Exclude<typeof combat.stance, 'none'>])
                  }
                >
                  {STANCE_GLOSSARY[combat.stance as Exclude<typeof combat.stance, 'none'>]?.icon}{' '}
                  {combat.stance.toUpperCase()}
                </button>
              )}
              {Object.entries(combat.playerStatuses).map(([k, v]) => {
                const sid = k as StatusId;
                const info = STATUS_GLOSSARY[sid];
                return (
                  <button
                    type="button"
                    key={k}
                    className="status-tag status-btn"
                    style={info?.accent ? { borderColor: info.accent, color: info.accent } : undefined}
                    onClick={() =>
                      onInspect(
                        info
                          ? { title: `${info.icon ?? ''} ${info.title} (${v})`, body: info.body, accent: info.accent }
                          : { title: `${k} (${v})`, body: 'Active combat status.' },
                      )
                    }
                  >
                    {info?.icon ?? k} {v}
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        {/* ENEMIES STAGE — pinned to exact same per-background groundYPercent */}
        <div
          className="enemy-row"
          style={{
            right: `${stageSpec.enemyRightPercent}%`,
            bottom: `calc(${100 - stageSpec.groundYPercent}% - 46px)`,
          }}
        >
          {combat.enemies.map((enemy) => {
            const isTargeted = enemy.uid === activeTargetId && enemy.hp > 0;
            const isDragHovered = drag?.hoveredEnemyUid === enemy.uid;
            const intent = enemy.currentIntent;
            const isDef = intent.type === 'defend' || intent.type === 'buff';
            const dmgPreview = previewEnemyIntentDamage(combat, enemy);
            const dmgReduced = dmgPreview ? dmgPreview.effective < dmgPreview.base : false;
            const dmgBoosted = dmgPreview ? dmgPreview.effective > dmgPreview.base : false;
            const isBig = enemy.tier === 'boss' || enemy.tier === 'elite';
            const enemyHpPct = Math.max(0, (enemy.hp / enemy.maxHp) * 100);
            const isActivelyPointedAt =
              enemy.hp > 0 &&
              (drag?.hoveredEnemyUid === enemy.uid ||
                (Boolean(selectedCardUid) && hoveredEnemyUid === enemy.uid));
            const showLethal =
              enemy.hp > 0 &&
              focusedCardInst &&
              focusedCardDef &&
              (resolveCard(focusedCardInst, focusedCardDef).target === 'all_enemies' || isActivelyPointedAt) &&
              computeLiveCardMetrics(state, combat, focusedCardInst, focusedCardDef, enemy).isLethal;
            const intentStatusIcon = intent.status ? STATUS_GLOSSARY[intent.status]?.icon ?? '✨' : '';

            return (
              <div
                key={enemy.uid}
                ref={(el) => {
                  enemyRefs.current[enemy.uid] = el;
                }}
                className={`enemy-stage ${isTargeted ? 'targeted' : ''} ${
                  isDragHovered ? 'drag-hovered' : ''
                } ${actingEnemyUid === enemy.uid ? 'acting-enemy' : ''} ${
                  telegraphEnemyUid === enemy.uid ? 'telegraphing-enemy' : ''
                } ${enemy.hp <= 0 ? 'dead' : ''} ${hitTargets[enemy.uid] ? 'hit-shake' : ''} ${
                  lungeTargets[enemy.uid] === 'left' ? 'lunge-left' : ''
                } ${statusFlash[enemy.uid] ?? ''}`}
                onMouseEnter={() => enemy.hp > 0 && setHoveredEnemyUid(enemy.uid)}
                onMouseLeave={() => setHoveredEnemyUid((cur) => (cur === enemy.uid ? null : cur))}
                onClick={() => enemy.hp > 0 && handleEnemyClick(enemy.uid)}
                data-testid={`enemy-${enemy.defId}`}
              >
                <div className="vfx-anchor">
                  {floatingVfx
                    .filter((v) => v.targetId === enemy.uid)
                    .map((v) => (
                      <span key={v.id} className="floating-num" style={{ color: v.color }}>
                        {v.text}
                      </span>
                    ))}
                </div>

                {/* Icon-First Enemy Intent Badge (tap to inspect full details & fixed drops!) */}
                <div style={{ display: 'flex', alignItems: 'center', gap: 5 }}>
                  <button
                    type="button"
                    className={`intent-badge ${isDef ? 'defend' : ''} ${dmgReduced ? 'weakened' : ''}`}
                    data-testid={`intent-${enemy.defId}`}
                    onClick={(e) => {
                      e.stopPropagation();
                      const dropNames = (enemy.dropCardIds ?? [])
                        .map((cid) => registry.cards[cid]?.name ?? cid)
                        .join(', ');
                      const entry = describeEnemyIntent(enemy.name, intent, dmgPreview);
                      onInspect({
                        ...entry,
                        body: dropNames ? `${entry.body}  |  Drops: ${dropNames}.` : entry.body,
                      });
                    }}
                  >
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
                    {intentStatusIcon ? <span>{intentStatusIcon}</span> : null}
                    {!dmgPreview && !intent.block && !intentStatusIcon ? (
                      <SparkIcon size={23} style={{ color: '#f2c14e' }} />
                    ) : null}
                  </button>
                  {showLethal && (
                    <span className="lethal-badge" data-testid={`lethal-${enemy.defId}`}>
                      ☠ LETHAL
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
                  {slashTargets[enemy.uid] && (
                    <AttackVfxSvg
                      key={slashTargets[enemy.uid].key}
                      style={slashTargets[enemy.uid].style}
                    />
                  )}
                  <div className="ground-shadow" />
                  <img
                    src={getEnemyArt(enemy.defId)}
                    alt={enemy.name}
                    className={`combat-sprite enemy-sprite ${isBig ? 'boss-sprite' : ''}`}
                    draggable={false}
                  />
                </div>

                {/* StS Graphical Enemy Floor HP Bar */}
                <div className="unit-plate">
                  <strong className="unit-name">{enemy.name}</strong>
                  <div className={`hp-bar-wrap ${enemy.block > 0 ? 'armored' : ''}`}>
                    {enemy.block > 0 && (
                      <span className="hp-shield-stamp">
                        <ShieldIcon size={20} style={{ color: '#6ec4ff' }} />
                        <span className="hp-shield-num">{enemy.block}</span>
                      </span>
                    )}
                    <div className={`hp-bar-track ${enemy.block > 0 ? 'hp-bar-armored' : ''}`}>
                      <div className="hp-bar-trail" style={{ width: `${enemyHpPct}%` }} />
                      <div className="hp-bar-fill" style={{ width: `${enemyHpPct}%` }} />
                      <span className="hp-bar-text">
                        {enemy.hp}/{enemy.maxHp}
                      </span>
                    </div>
                  </div>
                  <div className="status-row">
                    {Object.entries(enemy.statuses).map(([k, v]) => {
                      const sid = k as StatusId;
                      const info = STATUS_GLOSSARY[sid];
                      return (
                        <button
                          type="button"
                          key={k}
                          className="status-tag status-btn"
                          style={
                            info?.accent ? { borderColor: info.accent, color: info.accent } : undefined
                          }
                          onClick={(e) => {
                            e.stopPropagation();
                            onInspect(
                              info
                                ? { title: `${info.icon ?? ''} ${info.title} (${v})`, body: info.body, accent: info.accent }
                                : { title: `${k} (${v})`, body: 'Active combat status.' },
                            );
                          }}
                        >
                          {info?.icon ?? k} {v}
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Dynamic Keyword Callout Stack for focused card */}
      {focusedKeywords.length > 0 && !enemyTurnBusy && (
        <div className="keyword-callout-stack" data-testid="keyword-callouts">
          {focusedKeywords.map((kw) => (
            <div key={kw.title} className="keyword-callout-chip">
              <strong>
                {kw.icon} {kw.title}
              </strong>
              <span>{kw.body}</span>
            </div>
          ))}
        </div>
      )}

      {/* BOTTOM HAND & CONTROLS (Graphical Deck Stacks — NO CSS circle wrappers!) */}
      <div className="combat-bottom">
        <div className="corner-stack">
          <EnergyOrbSvg
            energy={combat.energy}
            maxEnergy={combat.maxEnergy}
            shake={energyShake}
          />
          {(combat.stars > 0 || state.classId === 'regent') && (
            <div className="stars-crest" title="Regent Cosmic Stars (persists across turns)" data-testid="combat-stars">
              ★ {combat.stars}
            </div>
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
            const playable = isCardPlayableInCombat(combat, card, registry);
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
            const liveMetrics = computeLiveCardMetrics(state, combat, card, def, targetEnemy);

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
          <button
            className={`btn end-turn-btn ${!hasPlayableCard && !enemyTurnBusy && !pendingChoice ? 'btn-primary end-turn-ready' : ''}`}
            disabled={enemyTurnBusy || Boolean(pendingChoice)}
            onClick={() => {
              setSelectedCardUid(null);
              onEndTurn();
            }}
            data-testid="btn-end-turn"
          >
            {enemyTurnBusy ? 'Enemy Turn...' : 'End Turn'}
          </button>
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
            descriptionOverride={formatLiveCardDescription(
              state,
              combat,
              draggedCardInst,
              draggedCardDef,
              null,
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

      {/* v3.1.0 Interactive Tabletop Card Choice Overlay (Discard, Exhaust, Upgrade, Scry, Fetch) */}
      {pendingChoice && (
        <div className="combat-choice-stage" data-testid="combat-choice-overlay">
          <div className="combat-choice-ribbon">
            <div className="combat-choice-title">{pendingChoice.title}</div>
            <div className="combat-choice-subtitle">{pendingChoice.subtitle}</div>
          </div>

          <div className="combat-choice-spread">
            {pendingChoice.candidates.map((card) => {
              const def = registry.cards[card.defId];
              if (!def) return null;
              const isPicked = choiceSelected.includes(card.uid);
              return (
                <div
                  key={card.uid}
                  className={`combat-choice-card-slot ${isPicked ? 'picked' : ''}`}
                  onClick={() => {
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
                  }}
                >
                  {isPicked && <div className="combat-choice-wax-mark">✓</div>}
                  <CardView
                    card={card}
                    def={def}
                    playable
                    selected={isPicked}
                    descriptionOverride={formatLiveCardDescription(state, combat, card, def, null)}
                  />
                </div>
              );
            })}
          </div>

          <div className="combat-choice-actions">
            <button
              type="button"
              className="combat-choice-confirm-btn"
              disabled={
                choiceSelected.length < pendingChoice.minSelect ||
                choiceSelected.length > pendingChoice.maxSelect
              }
              onClick={() => onResolveChoice?.(choiceSelected)}
            >
              {pendingChoice.allowZero && choiceSelected.length === 0
                ? 'Keep All'
                : pendingChoice.minSelect === pendingChoice.maxSelect
                  ? `Confirm (${choiceSelected.length} / ${pendingChoice.maxSelect})`
                  : `Confirm (${choiceSelected.length} selected)`}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
