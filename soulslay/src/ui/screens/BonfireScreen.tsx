import { useState } from 'react';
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
  getCopiesForNextLevel,
  getEquippedRelics,
  getRelicLevel,
} from '../../engine/relics';
import type { ContentRegistry } from '../../engine/registry';
import type { AttributeKey, GameState } from '../../engine/types';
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

  const node = state.map.nodes[state.currentNodeId];
  const litBonfires = Object.values(state.map.nodes).filter((n) => n.type === 'bonfire' && n.lit);
  const equippedCount = getEquippedRelics(state).length;
  const purifyCost = getPurifyCost(state.purifiesUsed);

  return (
    <div
      className="bonfire-layout art-backdrop"
      style={{
        backgroundImage: `linear-gradient(180deg, rgba(10,8,12,0.7) 0%, rgba(10,8,12,0.88) 100%), url(${BONFIRE_BG})`,
      }}
    >
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <h2 style={{ margin: 0, fontFamily: 'var(--font-display)', fontSize: 19 }}>
          🔥 {node?.name ?? 'Bonfire'}
        </h2>
        <div className="tab-bar">
          <button
            className={`tab-btn ${tab === 'rest' ? 'active' : ''}`}
            onClick={() => setTab('rest')}
            data-testid="tab-rest"
          >
            Rest & Warp
          </button>
          <button
            className={`tab-btn ${tab === 'level' ? 'active' : ''}`}
            onClick={() => setTab('level')}
            data-testid="tab-level"
          >
            Level Up
          </button>
          <button
            className={`tab-btn ${tab === 'relics' ? 'active' : ''}`}
            onClick={() => setTab('relics')}
            data-testid="tab-relics"
          >
            Relics ({equippedCount}/{state.maxRelicEquip})
          </button>
          <button
            className={`tab-btn ${tab === 'forge' ? 'active' : ''}`}
            onClick={() => setTab('forge')}
            data-testid="tab-forge"
          >
            Card Forge
          </button>
          <button className="btn btn-primary" onClick={onLeave} data-testid="btn-leave-bonfire">
            Return to Map
          </button>
        </div>
      </div>

      <div className="panel-scroll">
        {tab === 'rest' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                padding: 12,
                borderRadius: 8,
                background: 'rgba(232,135,44,0.1)',
                border: '1px solid rgba(232,135,44,0.45)',
              }}
            >
              <div>
                <strong>Rest at Bonfire</strong>
                <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>
                  Refills HP ({state.hp}/{state.maxHp} → {state.maxHp}/{state.maxHp}) and reactivates
                  all Minion sites so you can farm Souls, Cards, and Relics.
                </div>
              </div>
              <button className="btn btn-primary" onClick={onRest} data-testid="btn-rest">
                Rest
              </button>
            </div>

            <div>
              <h4 style={{ margin: '0 0 8px' }}>Fast Travel (Lit Bonfires)</h4>
              <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                {litBonfires.map((bf) => (
                  <button
                    key={bf.id}
                    className="btn"
                    disabled={bf.id === state.currentNodeId}
                    onClick={() => onFastTravel(bf.id)}
                  >
                    🔥 {bf.name} {bf.id === state.currentNodeId ? '(Here)' : ''}
                  </button>
                ))}
              </div>
            </div>
          </div>
        )}

        {tab === 'level' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            <div style={{ fontSize: 12, color: 'var(--text-muted)', display: 'flex', gap: 16 }}>
              <span>Base Energy: <strong>{computeBaseEnergy(state.attributes)}</strong></span>
              <span>Innate Str: <strong>+{computeInnateStrength(state.attributes)}</strong></span>
              <span>Extra Draw: <strong>{Math.round(computeExtraDrawChance(state.attributes) * 100)}%</strong></span>
              <span>Status Ward: <strong>-{Math.round(computeStatusDamageReduction(state.attributes) * 100)}%</strong></span>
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
                      <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>
                        {meta.description}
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
            <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>
              Equipped: <strong>{equippedCount}/{state.maxRelicEquip}</strong> · Satchel:{' '}
              <strong>{state.relics.length}/{state.maxRelicStockpile}</strong> · Duplicate drops
              automatically merge to raise Relic Level (Lv.1 → Lv.5).
            </div>
            <div className="relic-grid">
              {state.relics.map((inst) => {
                const def = registry.relics[inst.defId];
                if (!def) return null;
                const lvl = getRelicLevel(inst.copies);
                const nextCopies = getCopiesForNextLevel(inst.copies);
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
                    <div style={{ fontSize: 12, color: '#d7cde0' }}>
                      {formatRelicDescription(def, inst.copies)}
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
                Reinforce Card (Upgrade)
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
                      onClick={() => ok && state.souls >= cost && onUpgradeCard(card.uid)}
                    />
                  );
                }
                return (
                  <CardView
                    key={card.uid}
                    card={card}
                    def={def}
                    playable={state.deck.length > 5 && state.souls >= purifyCost}
                    footerOverride={`Remove ✦${purifyCost}`}
                    onClick={() =>
                      state.deck.length > 5 && state.souls >= purifyCost && onPurifyCard(card.uid)
                    }
                  />
                );
              })}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
