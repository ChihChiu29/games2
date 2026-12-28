import { useEffect, useRef, useState } from 'react';
import {
  ATTRIBUTE_META,
  ATTRIBUTE_ORDER,
  computeArcanaBonus,
  computeBaseEnergy,
  computeCardBlockBonus,
  computeExtraDrawChance,
  computeInnateStrength,
  computeMaxHp,
  computeMinionCardDropChance,
  computeSoulsMultiplier,
  computeStartingBlock,
  computeStatusDamageReduction,
  getAttributeLevelUpCost,
} from '../../engine/attributes';
import { canUpgradeCard } from '../../engine/cards';
import { getCardUpgradeCost, getPurifyCost } from '../../engine/game';
import {
  formatRelicDescription,
  getCopiesForNextLevel,
  getEquippedRelics,
  getRelicLevel,
  getRelicValue,
} from '../../engine/relics';
import type { ContentRegistry } from '../../engine/registry';
import type { AttributeKey, CardInstance, GameState } from '../../engine/types';
import { BONFIRE_BG, getHeroArt } from '../artMap';
import { CardView } from '../components/CardView';
import {
  AnvilIcon,
  AttrSigilIcon,
  CompassIcon,
  FlameIcon,
  HeartIcon,
  RelicArtIcon,
  RingIcon,
  SoulFlameIcon,
  SparkIcon,
} from '../components/GameIcons';

interface BonfireScreenProps {
  state: GameState;
  registry: ContentRegistry;
  modalOpen?: boolean;
  onRest: () => void;
  onLevelUp: (attr: AttributeKey) => void;
  onToggleRelic: (defId: string) => void;
  onDismantleRelic: (defId: string) => void;
  onUpgradeCard: (cardUid: string) => void;
  onPurifyCard: (cardUid: string) => void;
  onFastTravel: (bonfireNodeId: string) => void;
  onLeave: () => void;
}

type BonfireMode = 'hub' | 'level' | 'relics' | 'forge' | 'warp';

function getAttrCurrentEffect(
  state: GameState,
  registry: ContentRegistry,
  key: AttributeKey,
): string {
  const cur = state.attributes;
  const baseHp = registry.classes[state.classId]?.baseHp ?? 60;
  switch (key) {
    case 'vitality':
      return `Max HP is ${computeMaxHp(baseHp, cur)}.`;
    case 'endurance': {
      const startBlk = computeStartingBlock(cur);
      const cardBlk = computeCardBlockBonus(cur);
      return cardBlk > 0
        ? `Start battle with ${startBlk} Block; Block cards grant ${cardBlk} extra Block.`
        : `Start battle with ${startBlk} Block (extra card Block at Endurance 4).`;
    }
    case 'might': {
      const str = computeInnateStrength(cur);
      return str > 0
        ? `Start battle with ${str} Strength (attacks deal ${str} more damage).`
        : `0 starting Strength (gain 1 Strength at Might 3).`;
    }
    case 'arcana': {
      const arc = computeArcanaBonus(cur);
      return arc > 0
        ? `Poison, Bleed, Doom & Arcane effects gain ${arc} extra potency.`
        : `0 Arcane potency (gain 1 potency at Arcana 3).`;
    }
    case 'insight': {
      const pct = Math.round(computeExtraDrawChance(cur) * 100);
      return `${pct}% chance to draw an extra card each turn.`;
    }
    case 'focus': {
      const energy = computeBaseEnergy(cur);
      if (cur.focus < 10) return `${energy} Energy per turn (4th Energy at Focus 10).`;
      if (cur.focus < 22) return `${energy} Energy per turn (5th Energy at Focus 22).`;
      return `${energy} Energy per turn (max milestone reached).`;
    }
    case 'ward': {
      const pct = Math.round(computeStatusDamageReduction(cur) * 100);
      return `Take ${pct}% less damage from Poison & Bleed.`;
    }
    case 'luck': {
      const dropPct = Math.round(computeMinionCardDropChance(cur) * 100);
      const soulsPct = Math.round((computeSoulsMultiplier(cur) - 1) * 100);
      return `${dropPct}% minion card drop chance; earn ${soulsPct}% more Souls.`;
    }
  }
}

export function BonfireScreen({
  state,
  registry,
  modalOpen = false,
  onRest,
  onLevelUp,
  onToggleRelic,
  onDismantleRelic,
  onUpgradeCard,
  onPurifyCard,
  onFastTravel,
  onLeave,
}: BonfireScreenProps) {
  const [mode, setMode] = useState<BonfireMode>('hub');
  const [forgeMode, setForgeMode] = useState<'upgrade' | 'purify'>('upgrade');
  const [forgeConfirm, setForgeConfirm] = useState<{
    mode: 'upgrade' | 'purify';
    card: CardInstance;
  } | null>(null);
  const [restFlash, setRestFlash] = useState(false);
  const [levelFlash, setLevelFlash] = useState(false);
  const restTimerRef = useRef<number | null>(null);
  const levelTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (restTimerRef.current !== null) window.clearTimeout(restTimerRef.current);
      if (levelTimerRef.current !== null) window.clearTimeout(levelTimerRef.current);
    };
  }, []);

  useEffect(() => {
    if (!forgeConfirm || modalOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        setForgeConfirm(null);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [forgeConfirm, modalOpen]);

  const node = state.map.nodes[state.currentNodeId];
  const otherLitBonfires = Object.values(state.map.nodes).filter(
    (n) => n.type === 'bonfire' && n.lit && n.id !== state.currentNodeId,
  );
  const equippedCount = getEquippedRelics(state).length;
  const purifyCost = getPurifyCost(state.purifiesUsed);
  const needsRest = state.hp < state.maxHp;
  const canLevelUp = ATTRIBUTE_ORDER.some(
    (k) => state.souls >= getAttributeLevelUpCost(state.level, k, state.attributes[k]),
  );
  const upgradableCount = state.deck.filter((c) => {
    const def = registry.cards[c.defId];
    return Boolean(def && canUpgradeCard(c, def));
  }).length;

  const handleRestClick = () => {
    setRestFlash(true);
    if (restTimerRef.current !== null) window.clearTimeout(restTimerRef.current);
    restTimerRef.current = window.setTimeout(() => {
      restTimerRef.current = null;
      setRestFlash(false);
    }, 600);
    onRest();
  };

  const handleLevelClick = (key: AttributeKey) => {
    setLevelFlash(true);
    if (levelTimerRef.current !== null) window.clearTimeout(levelTimerRef.current);
    levelTimerRef.current = window.setTimeout(() => {
      levelTimerRef.current = null;
      setLevelFlash(false);
    }, 450);
    onLevelUp(key);
  };

  return (
    <div
      className={`bonfire-layout art-backdrop ${restFlash ? 'bonfire-rest-flash' : ''}`}
      style={{
        backgroundImage:
          mode === 'hub'
            ? `linear-gradient(180deg, rgba(12,9,10,0.42) 0%, rgba(12,9,10,0.12) 45%, rgba(12,9,10,0.78) 100%), url(${BONFIRE_BG})`
            : `linear-gradient(180deg, rgba(12,9,10,0.72) 0%, rgba(12,9,10,0.88) 100%), url(${BONFIRE_BG})`,
      }}
    >
      {/* Engraved Sanctuary Header — centered area crest in hub, clean back nav in sub-stages */}
      <div className={`bonfire-header ${mode === 'hub' ? 'is-hub' : ''}`}>
        <div className="bonfire-header-left">
          {mode !== 'hub' && (
            <button type="button" className="game-link-btn" onClick={() => setMode('hub')}>
              ← Bonfire
            </button>
          )}
        </div>

        <div className="bonfire-sanctuary-crest">
          <span className="bonfire-crest-rule" aria-hidden="true" />
          <h2 className="bonfire-title">
            <FlameIcon size={18} style={{ color: '#e8872c', verticalAlign: '-3px', marginRight: 6 }} />
            {node?.name ?? 'Bonfire'}
          </h2>
          <span className="bonfire-crest-rule bonfire-crest-rule-r" aria-hidden="true" />
        </div>

        <div className="bonfire-header-right">
          <button type="button" className="game-link-btn" onClick={onLeave} data-testid="btn-leave-bonfire">
            ← Map
          </button>
        </div>
      </div>

      {/* HUB VIEW: Borderless Ritual Emblems floating directly over the Bonfire! */}
      {mode === 'hub' ? (
        <div className="bonfire-hub-stage">
          <div className="bonfire-emblem-row">
            <button
              type="button"
              className={`bonfire-emblem-btn emblem-ember ${needsRest ? 'can-act' : ''}`}
              onClick={handleRestClick}
              data-testid="btn-rest"
            >
              <span className="bonfire-medallion-ring">
                <FlameIcon size={48} className="bonfire-emblem-svg" style={{ color: '#ff9d3b' }} />
              </span>
              <strong className="bonfire-emblem-label">Rest</strong>
              <span className="bonfire-emblem-sub">
                <HeartIcon size={11} style={{ color: '#e8534a', verticalAlign: '-1px', marginRight: 3 }} />
                {needsRest ? `${state.hp} → ${state.maxHp}` : 'Full'}
              </span>
            </button>

            <button
              type="button"
              className={`bonfire-emblem-btn emblem-soul ${canLevelUp ? 'can-act' : ''}`}
              onClick={() => setMode('level')}
              data-testid="tab-level"
            >
              <span className="bonfire-medallion-ring">
                <SparkIcon size={46} className="bonfire-emblem-svg" style={{ color: '#4ecdc4' }} />
              </span>
              <strong className="bonfire-emblem-label">Level Up</strong>
              <span className="bonfire-emblem-sub">
                <SoulFlameIcon size={11} style={{ color: '#4ecdc4', verticalAlign: '-1px', marginRight: 3 }} />
                {state.souls}
              </span>
            </button>

            <button
              type="button"
              className="bonfire-emblem-btn"
              onClick={() => setMode('relics')}
              data-testid="tab-relics"
            >
              <span className="bonfire-medallion-ring">
                <RingIcon size={46} className="bonfire-emblem-svg" style={{ color: '#f2c14e' }} />
              </span>
              <strong className="bonfire-emblem-label">Relics</strong>
              <span className="bonfire-emblem-sub">
                {equippedCount}/{state.maxRelicEquip}
              </span>
            </button>

            <button
              type="button"
              className="bonfire-emblem-btn"
              onClick={() => setMode('forge')}
              data-testid="tab-forge"
            >
              <span className="bonfire-medallion-ring">
                <AnvilIcon size={46} className="bonfire-emblem-svg" style={{ color: '#e6c896' }} />
              </span>
              <strong className="bonfire-emblem-label">Forge</strong>
              <span className="bonfire-emblem-sub">
                {upgradableCount > 0 ? `${upgradableCount} Ready` : 'Purify'}
              </span>
            </button>

            {otherLitBonfires.length > 0 && (
              <button
                type="button"
                className="bonfire-emblem-btn"
                onClick={() => setMode('warp')}
                data-testid="tab-warp"
              >
                <span className="bonfire-medallion-ring">
                  <CompassIcon size={46} className="bonfire-emblem-svg" style={{ color: '#e8a45c' }} />
                </span>
                <strong className="bonfire-emblem-label">Warp</strong>
                <span className="bonfire-emblem-sub">{otherLitBonfires.length} Lit</span>
              </button>
            )}
          </div>
        </div>
      ) : mode === 'level' ? (
        /* v3.6.1 ALTAR OF EMBERS: Open full-stage runic shrine with 8 clickable Carved Stone Rune Plaques (ZERO form tables!) */
        <div className="ember-altar-stage">
          <div className="ember-altar-vessel">
            <div className={`ember-altar-standee-wrap ${levelFlash ? 'vessel-ascend' : ''}`}>
              <div className="ember-altar-rune-circle" aria-hidden="true" />
              <img
                src={getHeroArt(state.classId)}
                alt="Hero Vessel"
                className="ember-altar-standee"
                draggable={false}
              />
            </div>
            <div className="ember-altar-crest">
              <span className="ember-altar-lvl">LV. {state.level}</span>
              <span className="ember-altar-souls">
                <SoulFlameIcon size={14} style={{ color: '#4ecdc4' }} />
                {state.souls}
              </span>
            </div>
            <div className="ember-altar-whispers">
              <span>{computeBaseEnergy(state.attributes)} Energy / turn</span>
              <span>{computeInnateStrength(state.attributes)} Base Strength</span>
              <span>{Math.round(computeExtraDrawChance(state.attributes) * 100)}% Extra Draw</span>
              <span>{Math.round(computeStatusDamageReduction(state.attributes) * 100)}% Status Resist</span>
            </div>
          </div>

          <div className="rune-plaque-grid">
            {ATTRIBUTE_ORDER.map((key) => {
              const meta = ATTRIBUTE_META[key];
              const val = state.attributes[key];
              const cost = getAttributeLevelUpCost(state.level, key, val);
              const canAfford = state.souls >= cost;
              return (
                <button
                  type="button"
                  key={key}
                  className={`rune-plaque-card ${canAfford ? 'can-channel' : 'locked'}`}
                  disabled={!canAfford}
                  onClick={() => handleLevelClick(key)}
                  data-testid={`levelup-${key}`}
                >
                  <div className="rune-plaque-top">
                    <div
                      className="rune-plaque-socket"
                      style={{ borderColor: meta.color, boxShadow: `0 0 12px ${meta.color}44` }}
                    >
                      <AttrSigilIcon attr={key} size={26} style={{ color: meta.color }} />
                    </div>
                    <div className="rune-plaque-rank-wrap">
                      <span className="rune-plaque-name" style={{ color: meta.color }}>
                        {meta.name}
                      </span>
                      <span className="rune-plaque-val">{val}</span>
                    </div>
                  </div>
                  <div className="rune-plaque-blessing">
                    {getAttrCurrentEffect(state, registry, key)}
                  </div>
                  <div className={`rune-plaque-cost-seal ${canAfford ? 'ready' : ''}`}>
                    <SoulFlameIcon size={12} style={{ color: canAfford ? '#7ef0e8' : '#8a7e72' }} />
                    <span>{cost}</span>
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      ) : (
        /* v3.7.0 Open Bonfire Sub-Stages (Reliquary Altar, Blacksmith's Hearth, Waystone Ring — ZERO gray SaaS box!) */
        <div className="bonfire-open-stage">
          {mode === 'warp' && (
            <div className="bonfire-waystone-stage">
              <div className="combat-choice-ribbon">
                <div className="combat-choice-title">Waystone Fast Travel</div>
              </div>
              <div className="waystone-ring">
                {otherLitBonfires.map((bf) => (
                  <button
                    type="button"
                    key={bf.id}
                    className="waystone-medallion"
                    onClick={() => {
                      onFastTravel(bf.id);
                      setMode('hub');
                    }}
                  >
                    <FlameIcon size={24} style={{ color: '#ffb84d' }} />
                    <span>{bf.name}</span>
                  </button>
                ))}
              </div>
            </div>
          )}

          {mode === 'relics' && (
            <div className="reliquary-open-stage">
              <div className="reliquary-header-bar">
                <span className="reliquary-tally">
                  Equipped <strong style={{ color: 'var(--gold)' }}>{equippedCount}/{state.maxRelicEquip}</strong>
                </span>
                <span className="reliquary-tally">
                  Satchel <strong>{state.relics.length}/{state.maxRelicStockpile}</strong>
                </span>
              </div>
              <div className="relic-plaque-grid">
                {state.relics.map((inst) => {
                  const def = registry.relics[inst.defId];
                  if (!def) return null;
                  const lvl = getRelicLevel(inst.copies);
                  const nextCopies = getCopiesForNextLevel(inst.copies);
                  const curVal = getRelicValue(def, inst.copies);
                  const nextVal = lvl < 5 ? def.valuesByLevel[lvl] : null;
                  return (
                    <div
                      key={inst.defId}
                      className={`relic-plaque-card ${inst.equipped ? 'equipped' : ''}`}
                      data-testid={`relic-${inst.defId}`}
                    >
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 6 }}>
                        <strong style={{ display: 'inline-flex', alignItems: 'center', gap: 7, fontFamily: 'var(--font-display)', fontSize: 13 }}>
                          <span className={`relic-art-aura ${inst.equipped ? 'active' : ''}`}>
                            <RelicArtIcon defId={inst.defId} size={26} />
                          </span>
                          {def.name}
                        </strong>
                        <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                          {inst.equipped && <span className="relic-wax-seal">EQUIPPED</span>}
                          <span style={{ color: 'var(--gold)', fontSize: 12, fontWeight: 700 }}>
                            Lv.{lvl}
                          </span>
                        </span>
                      </div>
                      <div style={{ fontSize: 12, color: '#e2d6c2' }}>
                        {formatRelicDescription(def, inst.copies)}
                      </div>
                      <div style={{ fontSize: 11, color: 'var(--soul)' }}>
                        {nextVal !== null && nextCopies !== null
                          ? `${nextCopies - inst.copies} more to Level ${lvl + 1} (${curVal} → ${nextVal})`
                          : 'Max Level'}
                      </div>
                      <div style={{ display: 'flex', gap: 14, marginTop: 'auto', paddingTop: 4 }}>
                        <button
                          type="button"
                          className="game-link-btn"
                          style={{ padding: '2px 0', fontSize: 12 }}
                          onClick={() => onToggleRelic(inst.defId)}
                          data-testid={`toggle-relic-${inst.defId}`}
                        >
                          {inst.equipped ? '✦ Unequip' : '✦ Equip'}
                        </button>
                        {!inst.equipped && (
                          <button
                            type="button"
                            className="game-link-btn danger"
                            style={{ padding: '2px 0', fontSize: 12 }}
                            onClick={() => onDismantleRelic(inst.defId)}
                          >
                            Dismantle (+{45 * inst.copies})
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {mode === 'forge' && (
            <div className="hearth-forge-stage">
              <div className="hearth-mode-row">
                <button
                  type="button"
                  className={`hearth-mode-sigil ${forgeMode === 'upgrade' ? 'active' : ''}`}
                  onClick={() => setForgeMode('upgrade')}
                >
                  <AnvilIcon size={18} />
                  <span>Reinforce Card</span>
                </button>
                <button
                  type="button"
                  className={`hearth-mode-sigil ${forgeMode === 'purify' ? 'active' : ''}`}
                  onClick={() => setForgeMode('purify')}
                >
                  <FlameIcon size={18} />
                  <span>Purify Card ({purifyCost} Souls)</span>
                </button>
              </div>
              <div className="cards-grid" style={{ justifyContent: 'center' }}>
                {state.deck.map((card) => {
                  const def = registry.cards[card.defId];
                  if (!def) return null;
                  if (forgeMode === 'upgrade') {
                    const ok = canUpgradeCard(card, def);
                    const cost = getCardUpgradeCost(card.upgrades);
                    return (
                      <CardView
                        key={card.uid}
                        card={card}
                        def={def}
                        playable={ok && state.souls >= cost}
                        footerOverride={ok ? `✦${cost}` : 'MAX'}
                        onClick={() =>
                          ok && state.souls >= cost && setForgeConfirm({ mode: 'upgrade', card })
                        }
                      />
                    );
                  }
                  return (
                    <CardView
                      key={card.uid}
                      card={card}
                      def={def}
                      playable={state.deck.length > 5 && state.souls >= purifyCost}
                      footerOverride={`✦${purifyCost}`}
                      onClick={() =>
                        state.deck.length > 5 &&
                        state.souls >= purifyCost &&
                        setForgeConfirm({ mode: 'purify', card })
                      }
                    />
                  );
                })}
              </div>
            </div>
          )}
        </div>
      )}

      {/* v3.7.0 Open Anvil Forge Ritual Confirmation Overlay (ZERO dark SaaS modal box!) */}
      {forgeConfirm && (() => {
        const def = registry.cards[forgeConfirm.card.defId];
        if (!def) return null;
        const isUpg = forgeConfirm.mode === 'upgrade';
        const cost = isUpg ? getCardUpgradeCost(forgeConfirm.card.upgrades) : purifyCost;
        const upgradedPreview: CardInstance = {
          ...forgeConfirm.card,
          upgrades: forgeConfirm.card.upgrades + 1,
        };
        return (
          <div className="combat-choice-stage centered" onClick={() => setForgeConfirm(null)}>
            <div className="forge-ritual-stage" onClick={(e) => e.stopPropagation()} data-testid="forge-confirm-modal">
              <div className="combat-choice-ribbon">
                <div className="combat-choice-title">
                  {isUpg ? 'Reinforce' : 'Purify'}
                </div>
              </div>
              <div className="forge-ritual-cards">
                <CardView card={forgeConfirm.card} def={def} />
                {isUpg && (
                  <>
                    <svg width="44" height="28" viewBox="0 0 44 28" fill="none" aria-hidden="true" className="forge-molten-arrow">
                      <path d="M4 14 H34 M24 5 L38 14 L24 23" stroke="#f2c14e" strokeWidth="3.5" strokeLinecap="round" strokeLinejoin="round" />
                    </svg>
                    <CardView card={upgradedPreview} def={def} />
                  </>
                )}
              </div>
              <div style={{ display: 'flex', gap: 14, alignItems: 'center' }}>
                <button
                  type="button"
                  className="lore-wax-close"
                  onClick={() => setForgeConfirm(null)}
                  aria-label="Cancel"
                  title="Cancel"
                >
                  ✕
                </button>
                <button
                  type="button"
                  className="combat-choice-confirm-btn"
                  data-testid="btn-confirm-forge"
                  onClick={() => {
                    if (isUpg) {
                      onUpgradeCard(forgeConfirm.card.uid);
                    } else {
                      onPurifyCard(forgeConfirm.card.uid);
                    }
                    setForgeConfirm(null);
                  }}
                >
                  {isUpg ? `Reinforce · ✦ ${cost}` : `Purify · ✦ ${cost}`}
                </button>
              </div>
            </div>
          </div>
        );
      })()}
    </div>
  );
}
