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
import { BONFIRE_BG } from '../artMap';
import { CardView } from '../components/CardView';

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

type BonfireTab = 'rest' | 'level' | 'relics' | 'forge';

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
      return `Max HP: ${computeMaxHp(baseHp, cur)} → ${computeMaxHp(baseHp, next)}`;
    case 'endurance':
      return `Start 🛡: ${computeStartingBlock(cur)} → ${computeStartingBlock(next)} · Card 🛡: +${computeCardBlockBonus(cur)} → +${computeCardBlockBonus(next)}`;
    case 'might':
      return `Innate Str: +${computeInnateStrength(cur)} → +${computeInnateStrength(next)}`;
    case 'arcana':
      return `Arcana Bonus: +${computeArcanaBonus(cur)} → +${computeArcanaBonus(next)}`;
    case 'insight':
      return `Extra Draw: ${Math.round(computeExtraDrawChance(cur) * 100)}% → ${Math.round(computeExtraDrawChance(next) * 100)}%`;
    case 'focus': {
      const nextMilestone = cur.focus < 10 ? 10 : cur.focus < 22 ? 22 : null;
      return `Energy: ${computeBaseEnergy(cur)} → ${computeBaseEnergy(next)}${nextMilestone ? ` (+1 at ${nextMilestone})` : ''}`;
    }
    case 'ward':
      return `Status Ward: -${Math.round(computeStatusDamageReduction(cur) * 100)}% → -${Math.round(computeStatusDamageReduction(next) * 100)}%`;
    case 'luck':
      return `Card Drop: ${Math.round(computeMinionCardDropChance(cur) * 100)}% → ${Math.round(computeMinionCardDropChance(next) * 100)}%`;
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
  const [tab, setTab] = useState<BonfireTab>('rest');
  const [forgeMode, setForgeMode] = useState<'upgrade' | 'purify'>('upgrade');
  const [forgeConfirm, setForgeConfirm] = useState<{
    mode: 'upgrade' | 'purify';
    card: CardInstance;
  } | null>(null);
  const [restFlash, setRestFlash] = useState(false);

  const node = state.map.nodes[state.currentNodeId];
  const litBonfires = Object.values(state.map.nodes).filter((n) => n.type === 'bonfire' && n.lit);
  const equippedCount = getEquippedRelics(state).length;
  const purifyCost = getPurifyCost(state.purifiesUsed);

  const handleRestClick = () => {
    setRestFlash(true);
    setTimeout(() => setRestFlash(false), 600);
    onRest();
  };

  return (
    <div
      className={`bonfire-layout art-backdrop ${restFlash ? 'bonfire-rest-flash' : ''}`}
      style={{
        backgroundImage:
          tab === 'rest'
            ? `linear-gradient(180deg, rgba(12,9,10,0.52) 0%, rgba(12,9,10,0.18) 46%, rgba(12,9,10,0.82) 100%), url(${BONFIRE_BG})`
            : `linear-gradient(180deg, rgba(12,9,10,0.68) 0%, rgba(12,9,10,0.84) 100%), url(${BONFIRE_BG})`,
      }}
    >
      {/* Floating Borderless Bonfire Header & Medallion Tabs */}
      <div className="bonfire-header">
        <h2 className="bonfire-title">🔥 {node?.name ?? 'Bonfire'}</h2>
        <div className="tab-bar">
          <button
            className={`tab-btn ${tab === 'rest' ? 'active' : ''}`}
            onClick={() => setTab('rest')}
            data-testid="tab-rest"
          >
            🔥 Rest & Warp
          </button>
          <button
            className={`tab-btn ${tab === 'level' ? 'active' : ''}`}
            onClick={() => setTab('level')}
            data-testid="tab-level"
          >
            ✦ Level Up
          </button>
          <button
            className={`tab-btn ${tab === 'relics' ? 'active' : ''}`}
            onClick={() => setTab('relics')}
            data-testid="tab-relics"
          >
            💍 Relics ({equippedCount}/{state.maxRelicEquip})
          </button>
          <button
            className={`tab-btn ${tab === 'forge' ? 'active' : ''}`}
            onClick={() => setTab('forge')}
            data-testid="tab-forge"
          >
            ⚒ Forge
          </button>
          <button className="btn btn-primary" onClick={onLeave} data-testid="btn-leave-bonfire">
            🗺 Map
          </button>
        </div>
      </div>

      {/* REST TAB: Open diorama stage — let the Bonfire fire breathe! */}
      {tab === 'rest' ? (
        <div className="bonfire-rest-stage">
          <div className="bonfire-rest-actions">
            <button
              className="btn btn-primary bonfire-rest-cta"
              onClick={handleRestClick}
              data-testid="btn-rest"
            >
              🔥 Rest at Bonfire ({state.hp}/{state.maxHp} → {state.maxHp})
            </button>
            <div className="bonfire-rest-whisper">
              Refills HP to full and respawns Minion sites for farming Souls, Cards & Relics.
            </div>
            {litBonfires.length > 0 && (
              <div className="bonfire-warp-row">
                <span className="bonfire-warp-label">Warp:</span>
                {litBonfires.map((bf) => (
                  <button
                    key={bf.id}
                    className="btn btn-sm"
                    disabled={bf.id === state.currentNodeId}
                    onClick={() => onFastTravel(bf.id)}
                  >
                    🔥 {bf.name} {bf.id === state.currentNodeId ? '(Here)' : ''}
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>
      ) : (
        <div className="bonfire-drawer">
          {tab === 'level' && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              <div style={{ fontSize: 12, color: '#d8cbb8', display: 'flex', gap: 16, flexWrap: 'wrap' }}>
                <span>⚡ Energy: <strong>{computeBaseEnergy(state.attributes)}</strong></span>
                <span>⚔ Innate Str: <strong>+{computeInnateStrength(state.attributes)}</strong></span>
                <span>🃏 Extra Draw: <strong>{Math.round(computeExtraDrawChance(state.attributes) * 100)}%</strong></span>
                <span>🛡 Status Ward: <strong>-{Math.round(computeStatusDamageReduction(state.attributes) * 100)}%</strong></span>
              </div>
              <div className="attr-grid">
                {ATTRIBUTE_ORDER.map((key) => {
                  const meta = ATTRIBUTE_META[key];
                  const val = state.attributes[key];
                  const cost = getAttributeLevelUpCost(state.level, key, val);
                  return (
                    <div key={key} className="attr-row">
                      <div>
                        <div style={{ fontWeight: 700, color: meta.color }}>
                          {meta.name}: <span style={{ color: '#fff' }}>{val}</span>
                        </div>
                        <div style={{ fontSize: 11, color: '#e6d8be', fontWeight: 600 }}>
                          {getAttrDeltaPreview(state, registry, key)}
                        </div>
                      </div>
                      <button
                        className="btn btn-sm btn-primary"
                        disabled={state.souls < cost}
                        onClick={() => onLevelUp(key)}
                        data-testid={`levelup-${key}`}
                      >
                        +1 (✦{cost})
                      </button>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {tab === 'relics' && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              <div style={{ fontSize: 12, color: '#d8cbb8' }}>
                Equipped: <strong>{equippedCount}/{state.maxRelicEquip}</strong> · Satchel:{' '}
                <strong>{state.relics.length}/{state.maxRelicStockpile}</strong> · Duplicate drops
                auto-merge to raise Relic Level (Lv.1 → Lv.5).
              </div>
              <div className="relic-grid">
                {state.relics.map((inst) => {
                  const def = registry.relics[inst.defId];
                  if (!def) return null;
                  const lvl = getRelicLevel(inst.copies);
                  const nextCopies = getCopiesForNextLevel(inst.copies);
                  const curVal = getRelicValue(def, inst.copies);
                  const nextVal = lvl < 5 ? def.valuesByLevel[lvl] : null;
                  const progressPct = nextCopies
                    ? Math.min(100, Math.round((inst.copies / nextCopies) * 100))
                    : 100;
                  return (
                    <div
                      key={inst.defId}
                      className={`relic-card ${inst.equipped ? 'equipped' : ''}`}
                      data-testid={`relic-${inst.defId}`}
                    >
                      <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                        <strong>
                          {def.icon} {def.name}
                        </strong>
                        <span style={{ color: 'var(--gold)', fontSize: 12, fontWeight: 700 }}>
                          Lv.{lvl} {nextCopies ? `(${inst.copies}/${nextCopies})` : '(MAX)'}
                        </span>
                      </div>
                      <div style={{ fontSize: 12, color: '#e2d6c2' }}>
                        {formatRelicDescription(def, inst.copies)}
                      </div>
                      <div className="relic-merge-bar-wrap">
                        <div className="relic-merge-bar-track">
                          <div className="relic-merge-bar-fill" style={{ width: `${progressPct}%` }} />
                        </div>
                        {nextVal !== null && (
                          <span style={{ fontSize: 10.5, color: 'var(--soul)' }}>
                            Next Lv.{lvl + 1}: {curVal} → {nextVal}
                          </span>
                        )}
                      </div>
                      <div style={{ display: 'flex', gap: 6, marginTop: 'auto' }}>
                        <button
                          className="btn btn-sm"
                          onClick={() => onToggleRelic(inst.defId)}
                          data-testid={`toggle-relic-${inst.defId}`}
                        >
                          {inst.equipped ? 'Unequip' : 'Equip'}
                        </button>
                        {!inst.equipped && (
                          <button
                            className="btn btn-sm btn-crimson"
                            onClick={() => onDismantleRelic(inst.defId)}
                          >
                            Dismantle (+✦{45 * inst.copies})
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {tab === 'forge' && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                <button
                  className={`tab-btn ${forgeMode === 'upgrade' ? 'active' : ''}`}
                  onClick={() => setForgeMode('upgrade')}
                >
                  Reinforce Card (Preview Before Spend)
                </button>
                <button
                  className={`tab-btn ${forgeMode === 'purify' ? 'active' : ''}`}
                  onClick={() => setForgeMode('purify')}
                >
                  Purify Card (Remove · ✦{purifyCost})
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
                {isUpg ? '🔥 Reinforce Card?' : '💨 Purify Card from Deck?'}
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
                  {isUpg ? `Confirm Reinforce (✦${cost})` : `Confirm Purify (✦${cost})`}
                </button>
              </div>
            </div>
          </div>
        );
      })()}
    </div>
  );
}
