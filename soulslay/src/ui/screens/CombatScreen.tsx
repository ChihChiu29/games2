import { useEffect, useRef, useState } from 'react';
import type { PointerEvent as ReactPointerEvent } from 'react';
import { resolveCard } from '../../engine/cards';
import { formatLiveCardDescription, previewEnemyIntentDamage } from '../../engine/combat';
import type { ContentRegistry } from '../../engine/registry';
import type { GameState, TargetType } from '../../engine/types';
import { getBiomeBg, getEnemyArt, getHeroArt } from '../artMap';
import { playSfx } from '../audio';
import { CardView } from '../components/CardView';

interface CombatScreenProps {
  state: GameState;
  registry: ContentRegistry;
  onPlayCard: (cardUid: string, targetEnemyUid?: string) => void;
  onEndTurn: () => void;
}

interface DragState {
  cardUid: string;
  targetType: TargetType;
  startX: number;
  startY: number;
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

export function CombatScreen({ state, registry, onPlayCard, onEndTurn }: CombatScreenProps) {
  const combat = state.combat;
  const [selectedCardUid, setSelectedCardUid] = useState<string | null>(null);
  const [selectedEnemyUid, setSelectedEnemyUid] = useState<string | null>(null);
  const [drag, setDrag] = useState<DragState | null>(null);
  const [floatingVfx, setFloatingVfx] = useState<FloatingVfx[]>([]);
  const [hitTargets, setHitTargets] = useState<Record<string, boolean>>({});
  const [lungeTargets, setLungeTargets] = useState<Record<string, 'right' | 'left'>>({});
  const [shieldTargets, setShieldTargets] = useState<Record<string, boolean>>({});
  const [slashTargets, setSlashTargets] = useState<Record<string, number>>({});
  const lastProcessedVfxId = useRef<number>(0);
  const enemyRefs = useRef<Record<string, HTMLDivElement | null>>({});
  const suppressNextClickRef = useRef<boolean>(false);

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

  // Process newly emitted engine VFX events into floating numbers & hit-shakes
  useEffect(() => {
    if (!combat || combat.vfxQueue.length === 0) return;
    const fresh = combat.vfxQueue.filter((v) => v.id > lastProcessedVfxId.current);
    if (fresh.length === 0) return;
    lastProcessedVfxId.current = fresh[fresh.length - 1].id;

    const created: FloatingVfx[] = [];
    const shaken: string[] = [];
    const lunges: Array<{ id: string; dir: 'right' | 'left' }> = [];
    const shields: string[] = [];
    const slashes: Array<{ id: string; key: number }> = [];

    for (const ev of fresh) {
      if (ev.kind === 'slash') {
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
          slashes.push({ id: ev.targetId, key: ev.id });
        }
      } else if (ev.kind === 'poison') {
        created.push({
          id: ev.id,
          kind: 'poison',
          targetId: ev.targetId,
          text: `☠ +${ev.value ?? 0}`,
          color: '#7ef08a',
        });
      } else if (ev.kind === 'doom') {
        created.push({
          id: ev.id,
          kind: 'doom',
          targetId: ev.targetId,
          text: `DOOM ${ev.value ?? ''}`,
          color: '#c9a6ff',
        });
        if (ev.targetId) shaken.push(ev.targetId);
      } else if (ev.kind === 'block') {
        created.push({
          id: ev.id,
          kind: 'block',
          targetId: 'player',
          text: `+${ev.value ?? 0} 🛡`,
          color: '#8cc9ff',
        });
        shields.push('player');
      } else if (ev.kind === 'blocked_hit') {
        playSfx('block');
        created.push({
          id: ev.id,
          kind: 'blocked_hit',
          targetId: 'player',
          text: `🛡 Blocked ${ev.blocked ?? 0}!`,
          color: '#7cd4ff',
        });
        shields.push('player');
        if (ev.sourceId) lunges.push({ id: ev.sourceId, dir: 'left' });
      } else if (ev.kind === 'enemy_block') {
        created.push({
          id: ev.id,
          kind: 'enemy_block',
          targetId: ev.targetId,
          text: `+${ev.value ?? 0} 🛡`,
          color: '#8cc9ff',
        });
        if (ev.targetId) shields.push(ev.targetId);
      } else if (ev.kind === 'heal') {
        created.push({
          id: ev.id,
          kind: 'heal',
          targetId: 'player',
          text: `+${ev.value ?? 0} ♥`,
          color: '#7ef0b8',
        });
      } else if (ev.kind === 'hit_player') {
        const blk = ev.blocked ?? 0;
        created.push({
          id: ev.id,
          kind: 'hit_player',
          targetId: 'player',
          text: blk > 0 ? `🛡 ${blk} · -${ev.value ?? 0} HP` : `-${ev.value ?? 0} HP`,
          color: '#ff5c5c',
        });
        shaken.push('player');
        if (blk > 0) shields.push('player');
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

    if (created.length > 0) {
      setFloatingVfx((prev) => [...prev.slice(-10), ...created]);
      const ids = new Set(created.map((c) => c.id));
      setTimeout(() => {
        setFloatingVfx((prev) => prev.filter((item) => !ids.has(item.id)));
      }, 1150);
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
        for (const id of shields) next[id] = true;
        return next;
      });
      setTimeout(() => {
        setShieldTargets((prev) => {
          const next = { ...prev };
          for (const id of shields) delete next[id];
          return next;
        });
      }, 520);
    }

    if (slashes.length > 0) {
      setSlashTargets((prev) => {
        const next = { ...prev };
        for (const s of slashes) next[s.id] = s.key;
        return next;
      });
      setTimeout(() => {
        setSlashTargets((prev) => {
          const next = { ...prev };
          for (const s of slashes) {
            if (next[s.id] === s.key) delete next[s.id];
          }
          return next;
        });
      }, 360);
    }
  }, [combat?.vfxQueue]);

  // Global pointer move/up listeners while dragging a card (StS drag-to-play & targeting arrow)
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
      const dx = e.clientX - drag.startX;
      const dy = e.clientY - drag.startY;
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
      const dx = e.clientX - drag.startX;
      const dy = e.clientY - drag.startY;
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
          // Self / AoE card: releasing above the hand area plays it!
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
  const arenaBg = getBiomeBg(currentBiomeId);

  const activeTargetId =
    drag?.hoveredEnemyUid ??
    (selectedEnemyUid && combat.enemies.some((e) => e.uid === selectedEnemyUid && e.hp > 0)
      ? selectedEnemyUid
      : combat.enemies.find((e) => e.hp > 0)?.uid);

  const handleCardPointerDown = (
    e: ReactPointerEvent<HTMLButtonElement>,
    cardUid: string,
    targetType: TargetType,
    playable: boolean,
  ) => {
    if (!playable || e.button > 0) return;
    const rect = e.currentTarget.getBoundingClientRect();
    setDrag({
      cardUid,
      targetType,
      startX: rect.left + rect.width / 2,
      startY: rect.top + rect.height * 0.35,
      curX: e.clientX,
      curY: e.clientY,
      moved: false,
      hoveredEnemyUid: null,
    });
  };

  const handleCardClick = (cardUid: string) => {
    if (suppressNextClickRef.current) return;
    const inst = combat.hand.find((c) => c.uid === cardUid);
    if (!inst) return;
    const def = registry.cards[inst.defId];
    if (!def) return;
    const r = resolveCard(inst, def);
    if (r.unplayable || r.cost > combat.energy) return;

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
    if (selectedCardUid) {
      onPlayCard(selectedCardUid, enemyUid);
      setSelectedCardUid(null);
    }
  };

  const recentLogs = combat.log.slice(-2).join('  ·  ');
  const isSelfDragActive = Boolean(drag?.moved && drag.targetType !== 'single_enemy');
  const isSelfDragReady = isSelfDragActive && (drag?.curY ?? 9999) < window.innerHeight * 0.72;
  const draggedCardInst = isSelfDragActive
    ? combat.hand.find((c) => c.uid === drag?.cardUid) ?? null
    : null;
  const draggedCardDef = draggedCardInst ? registry.cards[draggedCardInst.defId] : null;

  // Compute StS curved Bezier targeting arrow path
  let arrowPath: string | null = null;
  let arrowAngle = 0;
  if (drag?.moved && drag.targetType === 'single_enemy') {
    const sx = drag.startX;
    const sy = drag.startY;
    const ex = drag.curX;
    const ey = drag.curY;
    const cx = (sx + ex) / 2;
    const cy = Math.min(sy, ey) - Math.max(60, Math.abs(ex - sx) * 0.25);
    arrowPath = `M ${sx} ${sy} Q ${cx} ${cy} ${ex} ${ey}`;
    arrowAngle = (Math.atan2(ey - cy, ex - cx) * 180) / Math.PI;
  }

  return (
    <div
      className={`combat-layout art-backdrop ${isSelfDragReady ? 'arena-drop-ready' : ''}`}
      style={{
        backgroundImage: `linear-gradient(180deg, rgba(10,8,12,0.5) 0%, rgba(10,8,12,0.28) 45%, rgba(10,8,12,0.86) 100%), url(${arenaBg})`,
      }}
    >
      {/* Top combat ticker */}
      <div className="combat-topbar">
        <span>
          Turn <strong>{combat.turn}</strong>
          {combat.extraDrawTriggered && (
            <span style={{ color: 'var(--soul)', marginLeft: 8 }}>✦ Insight +1 Draw!</span>
          )}
        </span>
        <span style={{ color: '#e8d7b7', textShadow: '0 1px 4px #000' }}>{recentLogs}</span>
      </div>

      {/* Main Battle Stage */}
      <div className="combat-arena">
        {/* HERO STAGE */}
        <div
          className={`hero-stage ${hitTargets.player ? 'hit-shake' : ''} ${
            lungeTargets.player === 'right' ? 'lunge-right' : ''
          }`}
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

          <div className="sprite-stage-wrap">
            {shieldTargets.player && <div className="shield-aura-fx" aria-hidden="true" />}
            <div className="ground-shadow" />
            <img
              src={getHeroArt(state.classId)}
              alt={cls?.name ?? 'Hero'}
              className="combat-sprite hero-sprite"
              draggable={false}
            />
          </div>

          <div className="unit-plate">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <strong style={{ fontFamily: 'var(--font-display)', fontSize: 12 }}>
                {cls?.name}
              </strong>
              {combat.block > 0 && (
                <span className="status-tag" style={{ borderColor: '#5fa8e8', color: '#a8d5ff' }}>
                  🛡 {combat.block}
                </span>
              )}
            </div>
            <div className="hp-bar-track">
              <div
                className="hp-bar-fill"
                style={{ width: `${Math.max(0, (state.hp / state.maxHp) * 100)}%` }}
              />
              <span className="hp-bar-text">
                {state.hp} / {state.maxHp}
              </span>
            </div>
            <div className="status-row">
              {combat.stance !== 'none' && (
                <span className="status-tag" style={{ borderColor: 'var(--gold)', color: 'var(--gold)' }}>
                  {combat.stance.toUpperCase()}
                </span>
              )}
              {Object.entries(combat.playerStatuses).map(([k, v]) => (
                <span key={k} className="status-tag">
                  {k} {v}
                </span>
              ))}
            </div>
          </div>
        </div>

        {/* ENEMIES STAGE */}
        <div className="enemy-row">
          {combat.enemies.map((enemy) => {
            const isTargeted = enemy.uid === activeTargetId && enemy.hp > 0;
            const isDragHovered = drag?.hoveredEnemyUid === enemy.uid;
            const intent = enemy.currentIntent;
            const isDef = intent.type === 'defend' || intent.type === 'buff';
            const dmgPreview = previewEnemyIntentDamage(combat, enemy);
            const dmgReduced = dmgPreview ? dmgPreview.effective < dmgPreview.base : false;
            const dmgBoosted = dmgPreview ? dmgPreview.effective > dmgPreview.base : false;
            const isBig = enemy.tier === 'boss' || enemy.tier === 'elite';

            return (
              <div
                key={enemy.uid}
                ref={(el) => {
                  enemyRefs.current[enemy.uid] = el;
                }}
                className={`enemy-stage ${isTargeted ? 'targeted' : ''} ${
                  isDragHovered ? 'drag-hovered' : ''
                } ${enemy.hp <= 0 ? 'dead' : ''} ${hitTargets[enemy.uid] ? 'hit-shake' : ''} ${
                  lungeTargets[enemy.uid] === 'left' ? 'lunge-left' : ''
                }`}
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

                {/* Enemy Intent Badge floating above sprite */}
                <div
                  className={`intent-badge ${isDef ? 'defend' : ''} ${dmgReduced ? 'weakened' : ''}`}
                  data-testid={`intent-${enemy.defId}`}
                >
                  {dmgPreview ? (
                    <span>
                      ⚔{' '}
                      <strong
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
                            marginLeft: 4,
                            fontSize: 10,
                          }}
                        >
                          {dmgPreview.base}
                        </span>
                      )}
                    </span>
                  ) : intent.block ? (
                    <span>🛡 {intent.block}</span>
                  ) : (
                    <span>✨</span>
                  )}
                  <span>{intent.label}</span>
                </div>

                {/* Enemy Painted Sprite */}
                <div className="sprite-stage-wrap">
                  {shieldTargets[enemy.uid] && <div className="shield-aura-fx" aria-hidden="true" />}
                  {slashTargets[enemy.uid] && (
                    <svg
                      key={slashTargets[enemy.uid]}
                      className="slash-fx-svg"
                      viewBox="0 0 120 120"
                      aria-hidden="true"
                    >
                      <path
                        d="M 18 98 Q 58 46 104 16"
                        fill="none"
                        stroke="#ffd38c"
                        strokeWidth="7"
                        strokeLinecap="round"
                      />
                      <path
                        d="M 22 96 Q 60 50 100 20"
                        fill="none"
                        stroke="#ffffff"
                        strokeWidth="2.5"
                        strokeLinecap="round"
                      />
                    </svg>
                  )}
                  <div className="ground-shadow" />
                  <img
                    src={getEnemyArt(enemy.defId)}
                    alt={enemy.name}
                    className={`combat-sprite enemy-sprite ${isBig ? 'boss-sprite' : ''}`}
                    draggable={false}
                  />
                </div>

                {/* Compact Unit Plate */}
                <div className="unit-plate">
                  <strong style={{ fontSize: 12, textAlign: 'center' }}>{enemy.name}</strong>
                  <div className="hp-bar-track">
                    <div
                      className="hp-bar-fill"
                      style={{ width: `${Math.max(0, (enemy.hp / enemy.maxHp) * 100)}%` }}
                    />
                    <span className="hp-bar-text">
                      {enemy.hp}/{enemy.maxHp} {enemy.block > 0 ? `(🛡${enemy.block})` : ''}
                    </span>
                  </div>
                  <div className="status-row">
                    {Object.entries(enemy.statuses).map(([k, v]) => (
                      <span
                        key={k}
                        className="status-tag"
                        style={
                          k === 'poison'
                            ? { borderColor: 'var(--poison)', color: '#9cf296' }
                            : k === 'doom'
                              ? { borderColor: 'var(--arcane)', color: '#c8b3ff' }
                              : k === 'weak'
                                ? { borderColor: '#4ecdc4', color: '#8ef5ec' }
                                : undefined
                        }
                      >
                        {k} {v}
                      </span>
                    ))}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* BOTTOM HAND & CONTROLS */}
      <div className="combat-bottom">
        <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 4 }}>
          <div className="energy-orb" data-testid="combat-energy">
            <span>
              {combat.energy}/{combat.maxEnergy}
            </span>
          </div>
          <span className="pile-pill">Draw {combat.drawPile.length}</span>
        </div>

        <div
          className={`hand-row ${combat.hand.length >= 6 ? 'compact-hand' : ''}`}
          data-testid="combat-hand"
        >
          {combat.hand.map((card, idx) => {
            const def = registry.cards[card.defId];
            if (!def) return null;
            const r = resolveCard(card, def);
            const playable = !r.unplayable && r.cost <= combat.energy;
            const targetEnemy =
              combat.enemies.find((e) => e.uid === activeTargetId && e.hp > 0) ?? null;
            const liveDesc = formatLiveCardDescription(state, combat, card, def, targetEnemy);

            // Subtle StS fan angle & arch
            const mid = (combat.hand.length - 1) / 2;
            const offset = idx - mid;
            const rot = offset * (combat.hand.length >= 6 ? 1.8 : 2.6);
            const archY = Math.abs(offset) * Math.abs(offset) * 1.4;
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
                style={fanStyle}
                descriptionOverride={liveDesc}
                onPointerDown={(e) => handleCardPointerDown(e, card.uid, r.target, playable)}
                onClick={() => handleCardClick(card.uid)}
              />
            );
          })}
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end', gap: 6 }}>
          <button
            className="btn btn-primary end-turn-btn"
            onClick={() => {
              setSelectedCardUid(null);
              onEndTurn();
            }}
            data-testid="btn-end-turn"
          >
            End Turn
          </button>
          <span className="pile-pill">
            Disc {combat.discardPile.length} · Exh {combat.exhaustPile.length}
          </span>
        </div>
      </div>

      {/* Floating Dragged Card for Self / AoE cards (follows pointer!) */}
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

      {/* StS Curved SVG Targeting Arrow Overlay */}
      {arrowPath && drag && (
        <svg className="targeting-svg" aria-hidden="true">
          <path
            d={arrowPath}
            fill="none"
            stroke={drag.hoveredEnemyUid ? '#ff4d4d' : '#f2a649'}
            strokeWidth="5"
            strokeDasharray="10 8"
            strokeLinecap="round"
          />
          <g transform={`translate(${drag.curX}, ${drag.curY}) rotate(${arrowAngle})`}>
            <polygon
              points="12,0 -8,-9 -4,0 -8,9"
              fill={drag.hoveredEnemyUid ? '#ff4d4d' : '#f2c14e'}
              stroke="#120d14"
              strokeWidth="1.5"
            />
          </g>
        </svg>
      )}
    </div>
  );
}
