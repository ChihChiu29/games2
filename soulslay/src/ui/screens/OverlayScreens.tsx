import { formatRelicDescription, getRelicLevel } from '../../engine/relics';
import type { ContentRegistry } from '../../engine/registry';
import type { CardInstance, GameState } from '../../engine/types';
import { CardView } from '../components/CardView';
import type { GlossaryEntry } from '../glossary';

export function RewardScreen({
  state,
  registry,
  onClaimCard,
  onClaimRelic,
  onFinish,
}: {
  state: GameState;
  registry: ContentRegistry;
  onClaimCard: (defId: string | null) => void;
  onClaimRelic: () => void;
  onFinish: () => void;
}) {
  const r = state.reward;
  if (!r) return null;
  const relicDef = r.relicDropId ? registry.relics[r.relicDropId] : null;

  return (
    <div className="center-stage" style={{ gap: 10 }}>
      <h2 style={{ margin: 0, fontFamily: 'var(--font-display)', color: 'var(--gold)' }}>
        {r.isBoss ? '👑 HEIR OF ASH FELLED' : '⚔ VICTORY'}
      </h2>
      <div style={{ display: 'flex', gap: 14, fontSize: 14 }}>
        <span style={{ color: 'var(--soul)' }}>+✦ {r.soulsGained} Souls</span>
        {r.recoveredBloodstainSouls > 0 && (
          <span style={{ color: '#ff9c9c' }}>
            🩸 Recovered +{r.recoveredBloodstainSouls} Bloodstain Souls!
          </span>
        )}
        {r.relicPouchGained && (
          <span style={{ color: 'var(--gold)' }}>🎒 Relic Pouch: +1 Max Equipped Relic!</span>
        )}
      </div>
      {r.shortcutUnlockedLabel && (
        <div style={{ fontSize: 12, color: '#f2c14e' }}>
          🔓 Shortcut Unlocked: {r.shortcutUnlockedLabel}
        </div>
      )}

      {relicDef && (
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: 12,
            padding: '8px 14px',
            borderRadius: 8,
            background: 'rgba(201,151,63,0.14)',
            border: '1px solid var(--border-gold)',
          }}
        >
          <span style={{ fontSize: 22 }}>{relicDef.icon}</span>
          <div style={{ textAlign: 'left', fontSize: 12 }}>
            <strong>{relicDef.name}</strong>
            <div style={{ color: 'var(--text-muted)' }}>{formatRelicDescription(relicDef, 1)}</div>
            {r.relicMergeInfo?.merged && (
              <div style={{ color: 'var(--gold)' }}>
                Duplicate Merged! Lv.{r.relicMergeInfo.oldLevel} → Lv.{r.relicMergeInfo.newLevel}
              </div>
            )}
          </div>
          {!r.relicClaimed ? (
            <button className="btn btn-primary btn-sm" onClick={onClaimRelic} data-testid="btn-claim-relic">
              Claim Relic
            </button>
          ) : (
            <span style={{ color: 'var(--gold)', fontSize: 12 }}>Claimed ✓</span>
          )}
        </div>
      )}

      {!r.cardClaimed && r.cardChoices.length > 0 && (
        <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 8 }}>
          <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>Choose 1 Card to add to your deck:</div>
          <div className="cards-grid" style={{ justifyContent: 'center' }}>
            {r.cardChoices.map((cid) => {
              const def = registry.cards[cid];
              if (!def) return null;
              return (
                <CardView
                  key={cid}
                  card={{ uid: `rew_${cid}`, defId: cid, upgrades: 0 }}
                  def={def}
                  onClick={() => onClaimCard(cid)}
                />
              );
            })}
          </div>
          <button className="btn btn-sm" onClick={() => onClaimCard(null)}>
            Skip Card
          </button>
        </div>
      )}

      <button className="btn btn-primary" onClick={onFinish} data-testid="btn-finish-reward">
        Continue
      </button>
    </div>
  );
}

export function ShopScreen({
  state,
  registry,
  onBuy,
  onLeave,
}: {
  state: GameState;
  registry: ContentRegistry;
  onBuy: (itemId: string) => void;
  onLeave: () => void;
}) {
  const shop = state.shop;
  if (!shop) return null;

  return (
    <div className="bonfire-layout">
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <h2 style={{ margin: 0, fontFamily: 'var(--font-display)' }}>🪙 Hollow Peddler</h2>
        <button className="btn btn-primary" onClick={onLeave} data-testid="btn-leave-shop">
          Return to Map
        </button>
      </div>
      <div className="panel-scroll" style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
        <div className="cards-grid">
          {shop.items
            .filter((i) => i.kind === 'card')
            .map((item) => {
              const def = registry.cards[item.defId];
              if (!def) return null;
              return (
                <CardView
                  key={item.id}
                  card={{ uid: item.id, defId: item.defId, upgrades: 0 }}
                  def={def}
                  playable={!item.sold && state.souls >= item.price}
                  footerOverride={item.sold ? 'SOLD' : `✦${item.price}`}
                  onClick={() => !item.sold && state.souls >= item.price && onBuy(item.id)}
                />
              );
            })}
        </div>
        <div className="relic-grid">
          {shop.items
            .filter((i) => i.kind === 'relic')
            .map((item) => {
              const def = registry.relics[item.defId];
              if (!def) return null;
              const owned = state.relics.find((r) => r.defId === item.defId);
              return (
                <div key={item.id} className="relic-card">
                  <strong>
                    {def.icon} {def.name}{' '}
                    {owned && (
                      <span style={{ color: 'var(--gold)', fontSize: 11 }}>
                        (Owned Lv.{getRelicLevel(owned.copies)} — Merges!)
                      </span>
                    )}
                  </strong>
                  <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>
                    {formatRelicDescription(def, 1)}
                  </div>
                  <button
                    className="btn btn-sm btn-primary"
                    disabled={item.sold || state.souls < item.price}
                    onClick={() => onBuy(item.id)}
                  >
                    {item.sold ? 'SOLD' : `Buy (✦${item.price})`}
                  </button>
                </div>
              );
            })}
        </div>
      </div>
    </div>
  );
}

export function EventScreen({
  state,
  registry,
  onChoose,
  onLeave,
}: {
  state: GameState;
  registry: ContentRegistry;
  onChoose: (optionId: string) => void;
  onLeave: () => void;
}) {
  const evState = state.event;
  if (!evState) return null;
  const def = registry.events[evState.eventId];
  if (!def) return null;

  return (
    <div className="center-stage">
      <div style={{ fontSize: 38 }}>{def.glyph}</div>
      <h2 style={{ margin: 0, fontFamily: 'var(--font-display)' }}>{def.title}</h2>
      <p style={{ maxWidth: 560, fontSize: 13, color: 'var(--text-muted)' }}>{def.description}</p>
      {!evState.resolved ? (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 8, width: '100%', maxWidth: 460 }}>
          {def.options.map((opt) => (
            <button
              key={opt.id}
              className="btn"
              style={{ textAlign: 'left', padding: '10px 14px' }}
              onClick={() => onChoose(opt.id)}
              data-testid={`event-opt-${opt.id}`}
            >
              <div>{opt.label}</div>
              <div style={{ fontSize: 11, color: 'var(--text-muted)', fontWeight: 400 }}>
                {opt.description}
              </div>
            </button>
          ))}
        </div>
      ) : (
        <>
          <div style={{ color: 'var(--gold)', fontSize: 14 }}>{evState.outcomeText}</div>
          <button className="btn btn-primary" onClick={onLeave} data-testid="btn-leave-event">
            Return to Map
          </button>
        </>
      )}
    </div>
  );
}

export function DeathScreen({
  state,
  onRespawn,
}: {
  state: GameState;
  onRespawn: () => void;
}) {
  return (
    <div className="center-stage">
      <h1
        style={{
          fontFamily: 'var(--font-display)',
          fontSize: 52,
          color: '#c92a2a',
          letterSpacing: '0.22em',
          margin: 0,
          textShadow: '0 0 28px rgba(185,35,35,0.6)',
        }}
      >
        YOU DIED
      </h1>
      <p style={{ maxWidth: 460, fontSize: 13, color: 'var(--text-muted)' }}>
        {state.bloodstain
          ? `Your ${state.bloodstain.souls} unspent Souls remain as a Bloodstain at ${
              state.map.nodes[state.bloodstain.nodeId]?.name
            }. Reclaim them before falling again.`
          : 'You had no unspent Souls to lose. Minions have risen once more.'}
      </p>
      <button className="btn btn-crimson" onClick={onRespawn} data-testid="btn-respawn">
        Awaken at Last Bonfire
      </button>
    </div>
  );
}

export function VictoryScreen({
  state,
  onContinueMap,
  onStartNgPlus,
}: {
  state: GameState;
  onContinueMap: () => void;
  onStartNgPlus: () => void;
}) {
  return (
    <div className="center-stage">
      <div style={{ fontSize: 44 }}>👑</div>
      <h1 className="title-logo" style={{ fontSize: 40 }}>
        LORD OF ASH SLAIN
      </h1>
      <p style={{ maxWidth: 500, fontSize: 13, color: 'var(--text-muted)' }}>
        You conquered the Sunken Crypt at Level {state.level} ({state.stats.battlesWon} battles won,{' '}
        {state.stats.soulsEarned} Souls harvested). Keep your level, deck, and upgraded Relics into
        New Game +{state.ngPlus + 1}!
      </p>
      <div style={{ display: 'flex', gap: 12 }}>
        <button className="btn btn-primary" onClick={onStartNgPlus} data-testid="btn-ng-plus">
          Enter New Game +{state.ngPlus + 1}
        </button>
        <button className="btn" onClick={onContinueMap}>
          Keep Exploring World
        </button>
      </div>
    </div>
  );
}

export function DeckModal({
  state,
  registry,
  onClose,
}: {
  state: GameState;
  registry: ContentRegistry;
  onClose: () => void;
}) {
  return (
    <PileModal title={`Active Deck (${state.deck.length} Cards)`} cards={state.deck} registry={registry} onClose={onClose} />
  );
}

export function PileModal({
  title,
  cards,
  registry,
  onClose,
}: {
  title: string;
  cards: CardInstance[];
  registry: ContentRegistry;
  onClose: () => void;
}) {
  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal-box" onClick={(e) => e.stopPropagation()} data-testid="pile-modal">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <h3 style={{ margin: 0, fontFamily: 'var(--font-display)' }}>{title}</h3>
          <button className="btn btn-sm" onClick={onClose}>
            Close
          </button>
        </div>
        <div className="panel-scroll">
          {cards.length === 0 ? (
            <div style={{ color: 'var(--text-muted)', fontSize: 13 }}>No cards in this pile.</div>
          ) : (
            <div className="cards-grid">
              {cards.map((c) => {
                const def = registry.cards[c.defId];
                if (!def) return null;
                return <CardView key={c.uid} card={c} def={def} />;
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

export function InspectPopover({
  entry,
  onClose,
}: {
  entry: GlossaryEntry;
  onClose: () => void;
}) {
  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div
        className="inspect-card"
        style={{ borderColor: entry.accent ?? 'var(--border-gold)' }}
        onClick={(e) => e.stopPropagation()}
        data-testid="inspect-popover"
      >
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12 }}>
          <strong style={{ fontFamily: 'var(--font-display)', color: entry.accent ?? '#f2e4cc', fontSize: 15 }}>
            {entry.title}
          </strong>
          <button type="button" className="btn btn-sm" onClick={onClose}>
            OK
          </button>
        </div>
        <p style={{ margin: 0, fontSize: 13, color: '#e5dac7', lineHeight: 1.45 }}>{entry.body}</p>
      </div>
    </div>
  );
}
