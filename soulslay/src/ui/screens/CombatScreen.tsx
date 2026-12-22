import { useEffect, useState } from 'react';
import { resolveCard } from '../../engine/cards';
import { formatLiveCardDescription, previewEnemyIntentDamage } from '../../engine/combat';
import type { ContentRegistry } from '../../engine/registry';
import type { GameState } from '../../engine/types';
import { CardView } from '../components/CardView';

interface CombatScreenProps {
  state: GameState;
  registry: ContentRegistry;
  onPlayCard: (cardUid: string, targetEnemyUid?: string) => void;
  onEndTurn: () => void;
}

export function CombatScreen({ state, registry, onPlayCard, onEndTurn }: CombatScreenProps) {
  const combat = state.combat;
  const [selectedCardUid, setSelectedCardUid] = useState<string | null>(null);
  const [selectedEnemyUid, setSelectedEnemyUid] = useState<string | null>(null);

  useEffect(() => {
    if (!combat) return;
    const living = combat.enemies.find((e) => e.hp > 0);
    if (living && (!selectedEnemyUid || !combat.enemies.some((e) => e.uid === selectedEnemyUid && e.hp > 0))) {
      setSelectedEnemyUid(living.uid);
    }
  }, [combat, selectedEnemyUid]);

  if (!combat) return null;

  const cls = registry.classes[state.classId];
  const activeTargetId =
    selectedEnemyUid && combat.enemies.some((e) => e.uid === selectedEnemyUid && e.hp > 0)
      ? selectedEnemyUid
      : combat.enemies.find((e) => e.hp > 0)?.uid;

  const handleCardClick = (cardUid: string) => {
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

  const latestLog = combat.log[combat.log.length - 1] ?? '';

  return (
    <div className="combat-layout">
      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          fontSize: 12,
          color: 'var(--text-muted)',
        }}
      >
        <span>
          Turn <strong>{combat.turn}</strong>
          {combat.extraDrawTriggered && (
            <span style={{ color: 'var(--soul)', marginLeft: 8 }}>✦ Insight +1 Draw!</span>
          )}
        </span>
        <span style={{ color: '#d9c5a0' }}>{latestLog}</span>
      </div>

      <div className="combat-arena">
        {/* PLAYER BOX */}
        <div className="combatant-box" data-testid="player-combat-box">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <strong style={{ fontFamily: 'var(--font-display)' }}>
              {cls?.emblem} {cls?.name}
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
          {combat.stance !== 'none' && (
            <div className="status-tag" style={{ borderColor: 'var(--gold)', color: 'var(--gold)' }}>
              Stance: {combat.stance.toUpperCase()}
            </div>
          )}
          <div className="status-row">
            {Object.entries(combat.playerStatuses).map(([k, v]) => (
              <span key={k} className="status-tag">
                {k} {v}
              </span>
            ))}
          </div>
        </div>

        {/* ENEMIES */}
        <div className="enemy-row">
          {combat.enemies.map((enemy) => {
            const isTargeted = enemy.uid === activeTargetId && enemy.hp > 0;
            const intent = enemy.currentIntent;
            const isDef = intent.type === 'defend' || intent.type === 'buff';
            const dmgPreview = previewEnemyIntentDamage(combat, enemy);
            const dmgReduced = dmgPreview ? dmgPreview.effective < dmgPreview.base : false;
            const dmgBoosted = dmgPreview ? dmgPreview.effective > dmgPreview.base : false;
            return (
              <div
                key={enemy.uid}
                className={`combatant-box enemy-card ${isTargeted ? 'targeted' : ''} ${
                  enemy.hp <= 0 ? 'dead' : ''
                }`}
                onClick={() => enemy.hp > 0 && handleEnemyClick(enemy.uid)}
                data-testid={`enemy-${enemy.defId}`}
              >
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
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <span style={{ fontSize: 22 }}>{enemy.glyph}</span>
                  <strong style={{ fontSize: 13 }}>{enemy.name}</strong>
                </div>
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
                            : undefined
                      }
                    >
                      {k} {v}
                    </span>
                  ))}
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
          <span style={{ fontSize: 11, color: 'var(--text-muted)' }}>
            Draw: {combat.drawPile.length}
          </span>
        </div>

        <div
          className={`hand-row ${combat.hand.length >= 6 ? 'compact-hand' : ''}`}
          data-testid="combat-hand"
        >
          {combat.hand.map((card) => {
            const def = registry.cards[card.defId];
            if (!def) return null;
            const r = resolveCard(card, def);
            const playable = !r.unplayable && r.cost <= combat.energy;
            const targetEnemy =
              combat.enemies.find((e) => e.uid === activeTargetId && e.hp > 0) ?? null;
            const liveDesc = formatLiveCardDescription(state, combat, card, def, targetEnemy);
            return (
              <CardView
                key={card.uid}
                card={card}
                def={def}
                playable={playable}
                selected={selectedCardUid === card.uid}
                descriptionOverride={liveDesc}
                onClick={() => handleCardClick(card.uid)}
              />
            );
          })}
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end', gap: 6 }}>
          <button
            className="btn btn-primary"
            onClick={() => {
              setSelectedCardUid(null);
              onEndTurn();
            }}
            data-testid="btn-end-turn"
          >
            End Turn
          </button>
          <span style={{ fontSize: 11, color: 'var(--text-muted)' }}>
            Disc: {combat.discardPile.length} · Exh: {combat.exhaustPile.length}
          </span>
        </div>
      </div>
    </div>
  );
}
