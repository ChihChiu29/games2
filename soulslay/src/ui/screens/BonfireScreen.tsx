import { useState } from 'react';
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

function getAttrDeltaPreview(
  state: GameState,
  registry: ContentRegistry,
  key: AttributeKey,
): string {
  const cur = state.attributes;
  const next = { ...cur, [key]: cur[key] + 1 };
  const baseHp = registry.classes[state.classId]?.baseHp ?? 60;
  switch (key) {
    case 'vitality':
      return `HP ${computeMaxHp(baseHp, cur)} → ${computeMaxHp(baseHp, next)}`;
    case 'endurance':
      return `Start Block ${computeStartingBlock(cur)} → ${computeStartingBlock(next)} · Card +${computeCardBlockBonus(cur)} → +${computeCardBlockBonus(next)}`;
    case 'might':
      return `Innate Str +${computeInnateStrength(cur)} → +${computeInnateStrength(next)}`;
    case 'arcana':
      return `Arcana +${computeArcanaBonus(cur)} → +${computeArcanaBonus(next)}`;
    case 'insight':
      return `Extra Draw ${Math.round(computeExtraDrawChance(cur) * 100)}% → ${Math.round(computeExtraDrawChance(next) * 100)}%`;
    case 'focus': {
      const nextMilestone = cur.focus < 10 ? 10 : cur.focus < 22 ? 22 : null;
      return `Energy ${computeBaseEnergy(cur)} → ${computeBaseEnergy(next)}${nextMilestone ? ` (+1 @${nextMilestone})` : ''}`;
    }
    case 'ward':
      return `Ward -${Math.round(computeStatusDamageReduction(cur) * 100)}% → -${Math.round(computeStatusDamageReduction(next) * 100)}%`;
    case 'luck':
      return `Drops ${Math.round(computeMinionCardDropChance(cur) * 100)}% → ${Math.round(computeMinionCardDropChance(next) * 100)}%`;
  }
}

export function BonfireScreen({
  state,
  registry,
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

  const node = state.map.nodes[state.currentNodeId];
  const otherLitBonfires = Object.values(state.map.nodes).filter(
    (n) => n.type === 'bonfire' && n.lit && n.id !== state.currentNodeId,
  );
  const equippedCount = getEquippedRelics(state).length;
  const purifyCost = getPurifyCost(state.purifiesUsed);

  const handleRestClick = () => {
    setRestFlash(true);
    setTimeout(() => setRestFlash(false), 600);
    onRest();
  };

  const handleLevelClick = (key: AttributeKey) => {
    setLevelFlash(true);
    setTimeout(() => setLevelFlash(false), 450);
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
      {/* Minimal Floating Header — NO web-app tab bar! */}
      <div className="bonfire-header">
        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          {mode !== 'hub' && (
            <button type="button" className="hud-icon-btn" onClick={() => setMode('hub')}>
              ← Bonfire
            </button>
          )}
          <h2 className="bonfire-title">
            <FlameIcon size={20} style={{ color: '#e8872c', verticalAlign: '-3px', marginRight: 6 }} />
            {node?.name ?? 'Bonfire'}
          </h2>
        </div>

        <button type="button" className="game-link-btn" onClick={onLeave} data-testid="btn-leave-bonfire">
          ← Map
        </button>
      </div>

      {/* HUB VIEW: Unwrapped Graphical Rest Site Emblems floating directly over the Bonfire! */}
      {mode === 'hub' ? (
        <div className="bonfire-hub-stage">
          <div className="bonfire-emblem-row">
            <button
              type="button"
              className="bonfire-emblem-btn emblem-ember"
              onClick={handleRestClick}
              data-testid="btn-rest"
            >
              <FlameIcon size={44} className="bonfire-emblem-svg" style={{ color: '#ff9d3b' }} />
              <strong className="bonfire-emblem-label">Rest</strong>
              <span className="bonfire-emblem-sub">
                <HeartIcon size={12} style={{ color: '#e8534a', verticalAlign: '-1px', marginRight: 3 }} />
                {state.hp} → {state.maxHp}
              </span>
            </button>

            <button
              type="button"
              className="bonfire-emblem-btn"
              onClick={() => setMode('level')}
              data-testid="tab-level"
            >
              <SparkIcon size={42} className="bonfire-emblem-svg" style={{ color: '#4ecdc4' }} />
              <strong className="bonfire-emblem-label">Level Up</strong>
              <span className="bonfire-emblem-sub">
                <SoulFlameIcon size={12} style={{ color: '#4ecdc4', verticalAlign: '-1px', marginRight: 3 }} />
                {state.souls}
              </span>
            </button>

            <button
              type="button"
              className="bonfire-emblem-btn"
              onClick={() => setMode('relics')}
              data-testid="tab-relics"
            >
              <RingIcon size={42} className="bonfire-emblem-svg" style={{ color: '#f2c14e' }} />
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
              <AnvilIcon size={42} className="bonfire-emblem-svg" style={{ color: '#e6c896' }} />
              <strong className="bonfire-emblem-label">Forge</strong>
              <span className="bonfire-emblem-sub">Reinforce · Purify</span>
            </button>

            {otherLitBonfires.length > 0 && (
              <button
                type="button"
                className="bonfire-emblem-btn"
                onClick={() => setMode('warp')}
                data-testid="tab-warp"
              >
                <CompassIcon size={42} className="bonfire-emblem-svg" style={{ color: '#e8a45c' }} />
                <strong className="bonfire-emblem-label">Warp</strong>
                <span className="bonfire-emblem-sub">{otherLitBonfires.length} Lit</span>
              </button>
            )}
          </div>
        </div>
      ) : (
        <div className="bonfire-stage-panel">
          {mode === 'warp' && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              <div style={{ fontFamily: 'var(--font-display)', fontSize: 14, color: 'var(--gold)' }}>
                Warp to Lit Bonfire
              </div>
              <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
                {otherLitBonfires.map((bf) => (
                  <button
                    key={bf.id}
                    className="btn btn-primary"
                    onClick={() => {
                      onFastTravel(bf.id);
                      setMode('hub');
                    }}
                  >
                    <FlameIcon size={14} style={{ color: '#ffe28a', verticalAlign: '-2px', marginRight: 5 }} />
                    {bf.name}
                  </button>
                ))}
              </div>
            </div>
          )}

          {mode === 'level' && (
            <div className="soul-altar-layout">
              {/* Left: Live Hero Vessel Standee pulsing with Soul Embers */}
              <div className="soul-altar-vessel">
                <div className={`soul-altar-standee-wrap ${levelFlash ? 'vessel-ascend' : ''}`}>
                  <img
                    src={getHeroArt(state.classId)}
                    alt="Hero Vessel"
                    className="soul-altar-standee"
                    draggable={false}
                  />
                </div>
                <div className="soul-altar-lvl">VESSEL LV.{state.level}</div>
                <div className="soul-altar-summary">
                  <span>{computeBaseEnergy(state.attributes)} Energy</span>
                  <span>+{computeInnateStrength(state.attributes)} Innate Str</span>
                  <span>+{Math.round(computeExtraDrawChance(state.attributes) * 100)}% Draw</span>
                  <span>-{Math.round(computeStatusDamageReduction(state.attributes) * 100)}% Ward</span>
                </div>
              </div>

              {/* Right: Engraved Attribute Runes with Segmented Brass Pips */}
              <div className="attr-grid">
                {ATTRIBUTE_ORDER.map((key) => {
                  const meta = ATTRIBUTE_META[key];
                  const val = state.attributes[key];
                  const cost = getAttributeLevelUpCost(state.level, key, val);
                  const canAfford = state.souls >= cost;
                  const pipCount = Math.min(10, Math.max(1, val));
                  return (
                    <div key={key} className="attr-row">
                      <div className="attr-sigil-col">
                        <AttrSigilIcon attr={key} size={20} style={{ color: meta.color, flexShrink: 0 }} />
                        <div style={{ minWidth: 0 }}>
                          <div style={{ fontWeight: 700, color: meta.color, display: 'flex', alignItems: 'center', gap: 6 }}>
                            <span style={{ fontFamily: 'var(--font-display)', fontSize: 13 }}>{meta.name}</span>
                            <span style={{ color: '#fff4df', fontSize: 14 }}>{val}</span>
                            <span className="attr-pip-strip" aria-hidden="true">
                              {Array.from({ length: 10 }, (_, idx) => (
                                <span
                                  key={idx}
                                  className={`attr-pip ${idx < pipCount ? 'filled' : ''}`}
                                  style={idx < pipCount ? { background: meta.color } : undefined}
                                />
                              ))}
                            </span>
                          </div>
                          <div style={{ fontSize: 11.5, color: '#dfd1b8' }}>
                            {getAttrDeltaPreview(state, registry, key)}
                          </div>
                        </div>
                      </div>
                      <button
                        className="btn btn-sm btn-primary"
                        disabled={!canAfford}
                        onClick={() => handleLevelClick(key)}
                        data-testid={`levelup-${key}`}
                      >
                        <SoulFlameIcon size={11} style={{ color: '#9cf5ee', verticalAlign: '-1px', marginRight: 3 }} />
                        {cost}
                      </button>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {mode === 'relics' && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              <div style={{ fontSize: 13, color: '#d8cbb8', fontFamily: 'var(--font-display)', letterSpacing: '0.04em' }}>
                Equipped <strong style={{ color: 'var(--gold)' }}>{equippedCount}/{state.maxRelicEquip}</strong> · Satchel{' '}
                <strong>{state.relics.length}/{state.maxRelicStockpile}</strong>
              </div>
              <div className="relic-grid">
                {state.relics.map((inst) => {
                  const def = registry.relics[inst.defId];
                  if (!def) return null;
                  const lvl = getRelicLevel(inst.copies);
                  const nextCopies = getCopiesForNextLevel(inst.copies);
                  const curVal = getRelicValue(def, inst.copies);
                  const nextVal = lvl < 5 ? def.valuesByLevel[lvl] : null;
                  const totalPips = nextCopies ? Math.min(8, nextCopies) : 5;
                  const filledPips = nextCopies
                    ? Math.min(totalPips, Math.round((inst.copies / nextCopies) * totalPips))
                    : totalPips;
                  return (
                    <div
                      key={inst.defId}
                      className={`relic-card ${inst.equipped ? 'equipped' : ''}`}
                      data-testid={`relic-${inst.defId}`}
                    >
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 6 }}>
                        <strong style={{ display: 'inline-flex', alignItems: 'center', gap: 7, fontFamily: 'var(--font-display)', fontSize: 13.5 }}>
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
                      <div style={{ fontSize: 12.5, color: '#e2d6c2' }}>
                        {formatRelicDescription(def, inst.copies)}
                      </div>
                      {/* Glowing Soul-Gem Merge Pips (NO flat HTML progress bar!) */}
                      <div className="relic-gem-row">
                        <span className="relic-gem-pips" aria-label={`Merge progress ${inst.copies} of ${nextCopies ?? inst.copies}`}>
                          {Array.from({ length: totalPips }, (_, idx) => (
                            <span key={idx} className={`soul-gem-pip ${idx < filledPips ? 'lit' : ''}`} />
                          ))}
                        </span>
                        <span style={{ fontSize: 11, color: 'var(--soul)' }}>
                          {nextVal !== null
                            ? `${inst.copies}/${nextCopies} → Lv.${lvl + 1} (${curVal}→${nextVal})`
                            : 'MAX LEVEL'}
                        </span>
                      </div>
                      <div style={{ display: 'flex', gap: 14, marginTop: 'auto' }}>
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
            <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                <button
                  className={`tab-btn ${forgeMode === 'upgrade' ? 'active' : ''}`}
                  onClick={() => setForgeMode('upgrade')}
                >
                  Reinforce Card
                </button>
                <button
                  className={`tab-btn ${forgeMode === 'purify' ? 'active' : ''}`}
                  onClick={() => setForgeMode('purify')}
                >
                  Purify Card (✦{purifyCost})
                </button>
              </div>
              <div className="cards-grid">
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

      {/* Side-by-Side Before -> After Card Forge Confirmation Modal */}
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
          <div className="modal-backdrop" onClick={() => setForgeConfirm(null)}>
            <div
              className="inspect-card"
              style={{ maxWidth: 480, alignItems: 'center' }}
              onClick={(e) => e.stopPropagation()}
              data-testid="forge-confirm-modal"
            >
              <h3 style={{ margin: 0, fontFamily: 'var(--font-display)', color: 'var(--gold)' }}>
                {isUpg ? 'Reinforce Card?' : 'Purify Card from Deck?'}
              </h3>
              <div style={{ display: 'flex', alignItems: 'center', gap: 16, padding: '8px 0' }}>
                <CardView card={forgeConfirm.card} def={def} />
                {isUpg && (
                  <>
                    <span style={{ fontSize: 22, color: 'var(--gold)', fontWeight: 800 }}>→</span>
                    <CardView card={upgradedPreview} def={def} />
                  </>
                )}
              </div>
              <div style={{ display: 'flex', gap: 10 }}>
                <button className="btn" onClick={() => setForgeConfirm(null)}>
                  Cancel
                </button>
                <button
                  className={`btn ${isUpg ? 'btn-primary' : 'btn-crimson'}`}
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
                  {isUpg ? `Reinforce (✦${cost})` : `Purify (✦${cost})`}
                </button>
              </div>
            </div>
          </div>
        );
      })()}
    </div>
  );
}
