import { useEffect, useRef, useState } from 'react';
import {
  ATTRIBUTE_META,
  ATTRIBUTE_ORDER,
  computeBaseEnergy,
  computeExtraDrawChance,
  computeInnateStrength,
  computeStatusDamageReduction,
  getAttributeLevelUpCost,
} from '../../engine/attributes';
import { canUpgradeCard } from '../../engine/cards';
import { getCardUpgradeCost, getPurifyCost } from '../../engine/game';
import {
  formatRelicDescription,
  getBottledCardDisplayName,
  getCopiesForNextLevel,
  getEquippedRelics,
  getRelicDismantleSouls,
  getRelicLevel,
  getRelicValue,
} from '../../engine/relics';
import type { ContentRegistry } from '../../engine/registry';
import type { AttributeKey, CardInstance, GameState } from '../../engine/types';
import { BONFIRE_BG, getHeroArt } from '../artMap';
import { CardView } from '../components/CardView';
import { CardConfirmRitual, SanctuaryHeader } from '../components/DialogPrimitives';
import {
  AnvilIcon,
  FlameIcon,
  HeartIcon,
  RelicArtIcon,
  SoulFlameIcon,
} from '../components/GameIcons';
import { getAttributeLiveEffect, getRelicKeywords } from '../glossary';
import { rectFromElement, useHoverPreview } from '../components/HoverPreview';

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

const LEFT_ATTRS: AttributeKey[] = ['vitality', 'endurance', 'might', 'arcana'];
const RIGHT_ATTRS: AttributeKey[] = ['insight', 'focus', 'ward', 'luck'];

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
  const hoverPreview = useHoverPreview();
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

  const node = state.map.nodes[state.currentNodeId];
  const otherLitBonfires = Object.values(state.map.nodes).filter(
    (n) => n.type === 'bonfire' && n.lit && n.id !== state.currentNodeId,
  );
  const equippedCount = getEquippedRelics(state).length;
  const purifyCost = getPurifyCost(state.purifiesUsed, state, registry);
  const hasCoffeeDripper = getEquippedRelics(state).some((r) => r.defId === 'coffee_dripper');
  const hasFusionHammer = getEquippedRelics(state).some((r) => r.defId === 'fusion_hammer');
  const needsRest = !hasCoffeeDripper && state.hp < state.maxHp;
  const canLevelUp = ATTRIBUTE_ORDER.some(
    (k) => state.souls >= getAttributeLevelUpCost(state.level, k, state.attributes[k]),
  );
  const upgradableCount = hasFusionHammer
    ? 0
    : state.deck.filter((c) => {
        const def = registry.cards[c.defId];
        return Boolean(def && canUpgradeCard(c, def));
      }).length;

  const handleRestClick = () => {
    if (!hasCoffeeDripper) {
      setRestFlash(true);
      if (restTimerRef.current !== null) window.clearTimeout(restTimerRef.current);
      restTimerRef.current = window.setTimeout(() => {
        restTimerRef.current = null;
        setRestFlash(false);
      }, 600);
    }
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
      {/* Shared Engraved Sanctuary Header */}
      <SanctuaryHeader
        isHub={mode === 'hub'}
        backLabel={mode === 'hub' ? 'Map' : 'Bonfire'}
        backTestId={mode === 'hub' ? 'btn-leave-bonfire' : 'btn-back-bonfire'}
        onBack={mode === 'hub' ? onLeave : () => setMode('hub')}
        icon={<FlameIcon size={20} style={{ color: '#e8872c', verticalAlign: '-3px', marginRight: 7 }} />}
        title={
          mode === 'hub'
            ? (node?.name ?? 'Bonfire')
            : mode === 'level'
              ? 'Level Up'
              : mode === 'relics'
                ? 'Reliquary'
                : mode === 'forge'
                  ? 'Ember Forge'
                  : 'Waystones'
        }
      />

      {/* HUB VIEW: Hand-painted dark-fantasy Sanctuary Offerings framing the Bonfire */}
      {mode === 'hub' ? (
        <div className="bonfire-hub-stage">
          <div className={`bonfire-emblem-ring ${otherLitBonfires.length > 0 ? 'has-warp' : ''}`}>
            <button
              type="button"
              className={`bonfire-emblem-btn emblem-ember slot-rest ${needsRest ? 'can-act' : ''}`}
              onClick={handleRestClick}
              data-testid="btn-rest"
            >
              <span className="bonfire-medallion-ring">
                <span className="bonfire-emblem-aura" aria-hidden="true" />
                <img
                  src="./art/bonfire/rest.webp"
                  alt=""
                  className="bonfire-emblem-art"
                  draggable={false}
                />
              </span>
              <strong className="bonfire-emblem-label">Rest</strong>
              <span className="bonfire-emblem-sub">
                <HeartIcon size={12} style={{ color: '#ff736a', verticalAlign: '-2px', marginRight: 4 }} />
                {hasCoffeeDripper ? 'Blocked' : needsRest ? `${state.hp} → ${state.maxHp}` : 'Full'}
              </span>
            </button>

            <button
              type="button"
              className={`bonfire-emblem-btn emblem-soul slot-level ${canLevelUp ? 'can-act' : ''}`}
              onClick={() => setMode('level')}
              data-testid="tab-level"
            >
              <span className="bonfire-medallion-ring">
                <span className="bonfire-emblem-aura" aria-hidden="true" />
                <img
                  src="./art/bonfire/level.webp"
                  alt=""
                  className="bonfire-emblem-art"
                  draggable={false}
                />
              </span>
              <strong className="bonfire-emblem-label">Level Up</strong>
              <span className="bonfire-emblem-sub">
                <SoulFlameIcon size={12} style={{ color: '#5ce6da', verticalAlign: '-2px', marginRight: 4 }} />
                {state.souls}
              </span>
            </button>

            <button
              type="button"
              className="bonfire-emblem-btn emblem-gold slot-relics"
              onClick={() => setMode('relics')}
              data-testid="tab-relics"
            >
              <span className="bonfire-medallion-ring">
                <span className="bonfire-emblem-aura" aria-hidden="true" />
                <img
                  src="./art/bonfire/relics.webp"
                  alt=""
                  className="bonfire-emblem-art"
                  draggable={false}
                />
              </span>
              <strong className="bonfire-emblem-label">Relics</strong>
              <span className="bonfire-emblem-sub">
                {equippedCount}/{state.maxRelicEquip} Equipped
              </span>
            </button>

            <button
              type="button"
              className="bonfire-emblem-btn emblem-forge slot-forge"
              onClick={() => setMode('forge')}
              data-testid="tab-forge"
            >
              <span className="bonfire-medallion-ring">
                <span className="bonfire-emblem-aura" aria-hidden="true" />
                <img
                  src="./art/bonfire/forge.webp"
                  alt=""
                  className="bonfire-emblem-art"
                  draggable={false}
                />
              </span>
              <strong className="bonfire-emblem-label">Forge</strong>
              <span className="bonfire-emblem-sub">
                {upgradableCount > 0 ? `${upgradableCount} Ready` : 'Purify'}
              </span>
            </button>

            {otherLitBonfires.length > 0 && (
              <button
                type="button"
                className="bonfire-emblem-btn emblem-warp slot-warp"
                onClick={() => setMode('warp')}
                data-testid="tab-warp"
              >
                <span className="bonfire-medallion-ring">
                  <span className="bonfire-emblem-aura" aria-hidden="true" />
                  <img
                    src="./art/bonfire/warp.webp"
                    alt=""
                    className="bonfire-emblem-art"
                    draggable={false}
                  />
                </span>
                <strong className="bonfire-emblem-label">Warp</strong>
                <span className="bonfire-emblem-sub">{otherLitBonfires.length} Lit</span>
              </button>
            )}
          </div>
        </div>
      ) : mode === 'level' ? (
        /* ALTAR OF EMBERS: Centered Hero Vessel flanked by 4-left / 4-right hand-painted Attribute Offerings */
        <div className="ember-altar-stage">
          <div className="altar-attr-col col-left">
            {LEFT_ATTRS.map((key, idx) => {
              const meta = ATTRIBUTE_META[key];
              const val = state.attributes[key];
              const cost = getAttributeLevelUpCost(state.level, key, val);
              const canAfford = state.souls >= cost;
              return (
                <button
                  type="button"
                  key={key}
                  className={`altar-attr-offering side-left pos-${idx} ${canAfford ? 'can-channel' : 'locked'}`}
                  disabled={!canAfford}
                  onClick={() => handleLevelClick(key)}
                  data-testid={`levelup-${key}`}
                >
                  <span className="altar-attr-emblem-wrap">
                    <span
                      className="altar-attr-aura"
                      style={{
                        background: `radial-gradient(circle, ${meta.color}55 0%, ${meta.color}18 52%, transparent 76%)`,
                      }}
                      aria-hidden="true"
                    />
                    <img
                      src={`./art/attrs/${key}.webp`}
                      alt=""
                      className="altar-attr-art"
                      draggable={false}
                    />
                  </span>
                  <span className="altar-attr-body">
                    <span className="altar-attr-head">
                      <span className="altar-attr-name" style={{ color: meta.color }}>
                        {meta.name}
                      </span>
                      <span className="altar-attr-val">{val}</span>
                      <span className={`altar-attr-cost ${canAfford ? 'ready' : ''}`}>
                        <SoulFlameIcon size={13} style={{ color: canAfford ? '#7ef0e8' : '#8a7e72' }} />
                        {cost}
                      </span>
                    </span>
                    <span className="altar-attr-blessing">
                      {getAttributeLiveEffect(state, registry, key)}
                    </span>
                  </span>
                </button>
              );
            })}
          </div>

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
              <span className="ember-altar-lvl">Level {state.level}</span>
              <span className="ember-altar-dot" aria-hidden="true">·</span>
              <span className="ember-altar-souls">
                <SoulFlameIcon size={17} style={{ color: '#5ce6da' }} />
                {state.souls}
              </span>
            </div>
            <div className="ember-altar-whispers">
              <span>{computeBaseEnergy(state.attributes)} Energy</span>
              <span>·</span>
              <span>{computeInnateStrength(state.attributes)} Str</span>
              <span>·</span>
              <span>{Math.round(computeExtraDrawChance(state.attributes) * 100)}% Draw</span>
              <span>·</span>
              <span>{Math.round(computeStatusDamageReduction(state.attributes) * 100)}% Resist</span>
            </div>
          </div>

          <div className="altar-attr-col col-right">
            {RIGHT_ATTRS.map((key, idx) => {
              const meta = ATTRIBUTE_META[key];
              const val = state.attributes[key];
              const cost = getAttributeLevelUpCost(state.level, key, val);
              const canAfford = state.souls >= cost;
              return (
                <button
                  type="button"
                  key={key}
                  className={`altar-attr-offering side-right pos-${idx} ${canAfford ? 'can-channel' : 'locked'}`}
                  disabled={!canAfford}
                  onClick={() => handleLevelClick(key)}
                  data-testid={`levelup-${key}`}
                >
                  <span className="altar-attr-emblem-wrap">
                    <span
                      className="altar-attr-aura"
                      style={{
                        background: `radial-gradient(circle, ${meta.color}55 0%, ${meta.color}18 52%, transparent 76%)`,
                      }}
                      aria-hidden="true"
                    />
                    <img
                      src={`./art/attrs/${key}.webp`}
                      alt=""
                      className="altar-attr-art"
                      draggable={false}
                    />
                  </span>
                  <span className="altar-attr-body">
                    <span className="altar-attr-head">
                      <span className="altar-attr-name" style={{ color: meta.color }}>
                        {meta.name}
                      </span>
                      <span className="altar-attr-val">{val}</span>
                      <span className={`altar-attr-cost ${canAfford ? 'ready' : ''}`}>
                        <SoulFlameIcon size={13} style={{ color: canAfford ? '#7ef0e8' : '#8a7e72' }} />
                        {cost}
                      </span>
                    </span>
                    <span className="altar-attr-blessing">
                      {getAttributeLiveEffect(state, registry, key)}
                    </span>
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      ) : (
        /* Open Bonfire Sub-Stages (Reliquary Altar, Ember Forge, Waystones — ZERO officeware cards or tabs!) */
        <div className="bonfire-open-stage">
          {mode === 'warp' && (
            <div className="bonfire-waystone-stage">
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
                    <img src="./art/bonfire/warp.webp" alt="" className="waystone-art" draggable={false} />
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
                  Equipped <strong>{equippedCount}/{state.maxRelicEquip}</strong>
                </span>
                <span className="reliquary-sep" aria-hidden="true">✦</span>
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
                  const bottledName = getBottledCardDisplayName(inst, state, registry);
                  const baseDesc = formatRelicDescription(def, inst.copies, state);
                  const desc = bottledName ? `${baseDesc} (Sealed: ${bottledName})` : baseDesc;
                  const relicKeywords = getRelicKeywords(def, desc);
                  const hoverId = `bonfire-relic-${inst.defId}`;
                  return (
                    <div
                      key={inst.defId}
                      className={`relic-plaque-card ${inst.equipped ? 'equipped' : ''}`}
                      data-testid={`relic-${inst.defId}`}
                      onMouseEnter={(e) => {
                        if (relicKeywords.length === 0) return;
                        hoverPreview.show({
                          id: hoverId,
                          rect: rectFromElement(e.currentTarget),
                          items: relicKeywords.map((entry) => ({ kind: 'glossary', entry })),
                        });
                      }}
                      onMouseLeave={() => {
                        if (relicKeywords.length > 0) hoverPreview.hide(hoverId);
                      }}
                    >
                      <button
                        type="button"
                        className="relic-pedestal-btn"
                        onClick={() => onToggleRelic(inst.defId)}
                        data-testid={`toggle-relic-${inst.defId}`}
                        title={
                          def.lockedEquip && inst.equipped
                            ? 'Locked Boss relic (cannot be unequipped)'
                            : inst.equipped
                              ? 'Click to unequip'
                              : 'Click to equip'
                        }
                      >
                        <span className="relic-pedestal-stage">
                          <span className="relic-pedestal-aura" aria-hidden="true" />
                          <RelicArtIcon defId={inst.defId} size={82} />
                        </span>
                        <span className="relic-pedestal-name">{def.name}</span>
                        <span className="relic-pedestal-rank">
                          {inst.equipped && <span className="relic-equipped-mark">✦ Equipped · </span>}
                          {def.nonScalable ? 'Non-Scalable / Max Rank' : `Level ${lvl}`}
                        </span>
                      </button>

                      <div className="relic-pedestal-desc">
                        {desc}
                      </div>
                      <div className="relic-pedestal-progress">
                        {def.nonScalable
                          ? 'Non-Scalable / Max Rank'
                          : nextVal !== null && nextCopies !== null
                            ? `${nextCopies - inst.copies} more to Level ${lvl + 1} (${curVal} → ${nextVal})`
                            : 'Max Level'}
                      </div>

                      <div className="relic-pedestal-actions">
                        <button
                          type="button"
                          className={`relic-action-link ${inst.equipped ? 'is-equipped' : ''}`}
                          onClick={() => onToggleRelic(inst.defId)}
                          disabled={Boolean(def.lockedEquip && inst.equipped)}
                        >
                          {inst.equipped ? (def.lockedEquip ? 'Locked' : 'Unequip') : 'Equip'}
                        </button>
                        {!inst.equipped && !def.lockedEquip && (
                          <button
                            type="button"
                            className="relic-action-link danger"
                            onClick={() => onDismantleRelic(inst.defId)}
                          >
                            Dismantle (+{getRelicDismantleSouls(state, inst.copies)})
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
                  <AnvilIcon size={22} />
                  <span>Reinforce</span>
                </button>
                <span className="hearth-mode-divider" aria-hidden="true" />
                <button
                  type="button"
                  className={`hearth-mode-sigil is-purify ${forgeMode === 'purify' ? 'active' : ''}`}
                  onClick={() => setForgeMode('purify')}
                >
                  <FlameIcon size={22} />
                  <span>Purify</span>
                  <span className="hearth-mode-cost">✦ {purifyCost}</span>
                </button>
              </div>
              <div className="hearth-whisper">
                {forgeMode === 'upgrade'
                  ? hasFusionHammer
                    ? 'Fusion Hammer: You can no longer Reinforce cards at Bonfires.'
                    : 'Select a card to temper in the embers'
                  : 'Select a card to burn away from your deck'}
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
                        playable={!hasFusionHammer && ok && state.souls >= cost}
                        footerOverride={hasFusionHammer ? 'Blocked' : ok ? `✦${cost}` : 'MAX'}
                        onClick={() =>
                          !hasFusionHammer &&
                          ok &&
                          state.souls >= cost &&
                          setForgeConfirm({ mode: 'upgrade', card })
                        }
                      />
                    );
                  }
                  const isUnremovableCurse = card.defId === 'necronomicurse';
                  return (
                    <CardView
                      key={card.uid}
                      card={card}
                      def={def}
                      playable={!isUnremovableCurse && state.deck.length > 5 && state.souls >= purifyCost}
                      footerOverride={isUnremovableCurse ? 'Bound' : `✦${purifyCost}`}
                      onClick={() =>
                        !isUnremovableCurse &&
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

      {/* Shared Anvil Forge Ritual Confirmation Overlay */}
      {forgeConfirm && (() => {
        const def = registry.cards[forgeConfirm.card.defId];
        if (!def) return null;
        const isUpg = forgeConfirm.mode === 'upgrade';
        const cost = isUpg ? getCardUpgradeCost(forgeConfirm.card.upgrades) : purifyCost;
        const upgradedPreview: CardInstance | undefined = isUpg
          ? { ...forgeConfirm.card, upgrades: forgeConfirm.card.upgrades + 1 }
          : undefined;
        return (
          <CardConfirmRitual
            heading={isUpg ? 'Reinforce Card' : 'Purify Card'}
            card={forgeConfirm.card}
            def={def}
            upgradedPreview={upgradedPreview}
            confirmLabel={isUpg ? `Reinforce · ✦ ${cost}` : `Purify · ✦ ${cost}`}
            confirmVariant={isUpg ? 'gold' : 'crimson'}
            modalOpen={modalOpen}
            testId="forge-confirm-modal"
            confirmTestId="btn-confirm-forge"
            onConfirm={() => {
              if (isUpg) {
                onUpgradeCard(forgeConfirm.card.uid);
              } else {
                onPurifyCard(forgeConfirm.card.uid);
              }
              setForgeConfirm(null);
            }}
            onCancel={() => setForgeConfirm(null)}
          />
        );
      })()}
    </div>
  );
}
