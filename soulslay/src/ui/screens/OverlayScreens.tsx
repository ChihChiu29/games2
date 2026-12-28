import { useEffect, useState } from 'react';
import { formatRelicDescription, getRelicLevel } from '../../engine/relics';
import type { ContentRegistry } from '../../engine/registry';
import type { CardInstance, GameState } from '../../engine/types';
import { BONFIRE_BG, getBiomeBg } from '../artMap';
import { CardView } from '../components/CardView';
import { BloodDropIcon, CoinBagIcon, CrownIcon, RelicArtIcon, ShrineIcon, SoulFlameIcon, SwordIcon } from '../components/GameIcons';
import type { GlossaryEntry } from '../glossary';

function getBiomeBackdrop(state: GameState): string {
  const nodeId = state.reward?.sourceNodeId ?? state.currentNodeId;
  return getBiomeBg(state.map.nodes[nodeId]?.biomeId, nodeId);
}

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
  const [pickedCardName, setPickedCardName] = useState<string | null>(null);
  const [confirmSkip, setConfirmSkip] = useState(false);
  if (!r) return null;
  const relicDef = r.relicDropId ? registry.relics[r.relicDropId] : null;
  const hasUnclaimed = (!r.relicClaimed && Boolean(relicDef)) || (!r.cardClaimed && r.cardChoices.length > 0);
  const bg = getBiomeBackdrop(state);

  return (
    <div
      className="center-stage art-backdrop"
      style={{
        backgroundImage: `linear-gradient(180deg, rgba(10,8,9,0.72) 0%, rgba(10,8,9,0.88) 100%), url(${bg})`,
        gap: 10,
      }}
    >
      <h2 className="spoils-heading">
        {r.isBoss ? 'HEIR OF ASH FELLED' : 'SPOILS OF BATTLE'}
      </h2>

      {/* Floating Graphical Spoils Strip */}
      <div className="spoils-loot-row">
        <span className="spoils-token" style={{ color: 'var(--soul)' }}>
          <SoulFlameIcon size={15} style={{ color: '#4ecdc4', verticalAlign: '-2px', marginRight: 4 }} />
          +{r.soulsGained}
        </span>
        {r.recoveredBloodstainSouls > 0 && (
          <span className="spoils-token" style={{ color: '#ff9c9c' }}>
            <BloodDropIcon size={14} style={{ color: '#ff6b6b', verticalAlign: '-2px', marginRight: 4 }} />
            +{r.recoveredBloodstainSouls} Reclaimed
          </span>
        )}
        {r.relicPouchGained && (
          <span className="spoils-token" style={{ color: 'var(--gold)' }}>
            <CrownIcon size={14} style={{ color: '#f2c14e', verticalAlign: '-2px', marginRight: 4 }} />
            +1 Relic Slot
          </span>
        )}
        {r.regionUnlockedLabel && (
          <span className="spoils-token" style={{ color: '#f2c14e' }}>
            <ShrineIcon size={14} style={{ color: '#f2c14e', verticalAlign: '-2px', marginRight: 4 }} />
            {r.regionUnlockedLabel}
          </span>
        )}
      </div>

      {/* Clickable Relic Medallion directly on stage */}
      {relicDef && (() => {
        const ownedRelic = state.relics.find((inst) => inst.defId === relicDef.id);
        const curLvl = ownedRelic ? getRelicLevel(ownedRelic.copies) : 0;
        const previewCopies = r.relicClaimed
          ? (ownedRelic ? ownedRelic.copies : 1)
          : ownedRelic
            ? ownedRelic.copies + 1
            : 1;
        const previewLvl = getRelicLevel(previewCopies);
        return (
          <button
            type="button"
            className={`spoils-relic-medallion ${r.relicClaimed ? 'claimed' : ''}`}
            disabled={r.relicClaimed}
            onClick={onClaimRelic}
            data-testid="btn-claim-relic"
          >
            <RelicArtIcon defId={relicDef.id} size={34} />
            <div style={{ textAlign: 'left' }}>
              <div style={{ fontWeight: 700, color: 'var(--gold)', fontSize: 13 }}>
                {relicDef.name} {r.relicClaimed ? '✓' : ''}
                {!r.relicClaimed && ownedRelic && (
                  <span style={{ color: 'var(--soul)', fontSize: 11, marginLeft: 5 }}>
                    (Lv.{curLvl} → {previewLvl > curLvl ? `Lv.${previewLvl}` : 'Merge'})
                  </span>
                )}
              </div>
              <div style={{ fontSize: 11.5, color: '#dfd2be' }}>
                {formatRelicDescription(relicDef, previewCopies)}
              </div>
              {r.relicMergeInfo?.merged && (
                <div style={{ color: 'var(--soul)', fontSize: 11, fontWeight: 700 }}>
                  Merged Lv.{r.relicMergeInfo.oldLevel} → Lv.{r.relicMergeInfo.newLevel}
                </div>
              )}
              {r.relicMergeInfo?.dismantledForSouls && (
                <div style={{ color: 'var(--gold)', fontSize: 11, fontWeight: 700 }}>
                  Satchel Full — Auto-Dismantled (+✦ {r.relicMergeInfo.dismantledForSouls} Souls)
                </div>
              )}
            </div>
          </button>
        );
      })()}

      {/* 3 Fanned Cards directly on the dimmed battlefield */}
      {!r.cardClaimed && r.cardChoices.length > 0 && (
        <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 8 }}>
          <div className="cards-grid" style={{ justifyContent: 'center' }}>
            {r.cardChoices.map((cid) => {
              const def = registry.cards[cid];
              if (!def) return null;
              return (
                <CardView
                  key={cid}
                  card={{ uid: `rew_${cid}`, defId: cid, upgrades: 0 }}
                  def={def}
                  onClick={() => {
                    setPickedCardName(def.name);
                    onClaimCard(cid);
                  }}
                />
              );
            })}
          </div>
        </div>
      )}

      {r.cardClaimed && pickedCardName && (
        <div className="outcome-stat-tag tag-soul" data-testid="reward-card-claimed">
          ✓ Added {pickedCardName} to deck
        </div>
      )}

      <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
        {!r.cardClaimed && r.cardChoices.length > 0 && !confirmSkip && (
          <button className="btn btn-sm" onClick={() => onClaimCard(null)}>
            Skip Card
          </button>
        )}

        {!confirmSkip ? (
          <button
            className="btn btn-primary"
            onClick={() => {
              if (hasUnclaimed) {
                setConfirmSkip(true);
              } else {
                onFinish();
              }
            }}
            data-testid="btn-finish-reward"
          >
            Proceed →
          </button>
        ) : (
          <div className="spoils-skip-confirm" data-testid="reward-skip-confirm">
            <span style={{ fontSize: 12, color: '#ffe0b5' }}>Leave unclaimed loot?</span>
            <button className="btn btn-sm" onClick={() => setConfirmSkip(false)}>
              Stay
            </button>
            <button className="btn btn-sm btn-crimson" onClick={onFinish} data-testid="btn-confirm-leave-reward">
              Leave
            </button>
          </div>
        )}
      </div>
    </div>
  );
}

export function ShopScreen({
  state,
  registry,
  modalOpen = false,
  onBuy,
  onPurify,
  onLeave,
}: {
  state: GameState;
  registry: ContentRegistry;
  modalOpen?: boolean;
  onBuy: (itemId: string) => void;
  onPurify: (cardUid: string) => void;
  onLeave: () => void;
}) {
  const shop = state.shop;
  const [purifyOpen, setPurifyOpen] = useState(false);
  const [purifyConfirm, setPurifyConfirm] = useState<CardInstance | null>(null);

  useEffect(() => {
    if ((!purifyOpen && !purifyConfirm) || modalOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      e.preventDefault();
      if (purifyConfirm) {
        setPurifyConfirm(null);
      } else if (purifyOpen) {
        setPurifyOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [purifyOpen, purifyConfirm, modalOpen]);

  if (!shop) return null;
  const bg = getBiomeBackdrop(state);
  const canPurify =
    !shop.purifyUsed && state.deck.length > 5 && state.souls >= shop.purifyCost;

  return (
    <div
      className="bonfire-layout art-backdrop"
      style={{
        backgroundImage: `linear-gradient(180deg, rgba(12,9,10,0.68) 0%, rgba(12,9,10,0.88) 100%), url(${bg})`,
      }}
    >
      <div className="bonfire-header">
        <h2 className="bonfire-title">
          <CoinBagIcon size={20} style={{ color: '#f2c14e', verticalAlign: '-3px', marginRight: 6 }} />
          Hollow Peddler
        </h2>
        <button type="button" className="game-link-btn" onClick={onLeave} data-testid="btn-leave-shop">
          ← Map
        </button>
      </div>

      {/* Merchant's Woven Rug (NO boxy .panel-scroll, NO disabled "SOLD" buttons!) */}
      <div className="shop-rug">
        <div className="shop-cards-shelf">
          {shop.items
            .filter((i) => i.kind === 'card')
            .map((item) => {
              const def = registry.cards[item.defId];
              if (!def) return null;
              const affordable = !item.sold && state.souls >= item.price;
              return (
                <div key={item.id} className={`shop-item-slot ${item.sold ? 'is-sold' : ''}`}>
                  <CardView
                    card={{ uid: item.id, defId: item.defId, upgrades: 0 }}
                    def={def}
                    playable={affordable}
                    onClick={() => affordable && onBuy(item.id)}
                  />
                  {item.sold ? (
                    <span className="sold-wax-stamp">SOLD</span>
                  ) : (
                    <span className={`shop-price-tag ${affordable ? '' : 'too-costly'}`}>
                      ✦ {item.price}
                    </span>
                  )}
                </div>
              );
            })}
        </div>

        <div className="shop-relics-shelf">
          {shop.items
            .filter((i) => i.kind === 'relic')
            .map((item) => {
              const def = registry.relics[item.defId];
              if (!def) return null;
              const owned = state.relics.find((r) => r.defId === item.defId);
              const curLvl = owned ? getRelicLevel(owned.copies) : 0;
              const previewCopies = item.sold
                ? (owned ? owned.copies : 1)
                : owned
                  ? owned.copies + 1
                  : 1;
              const previewLvl = getRelicLevel(previewCopies);
              const affordable = !item.sold && state.souls >= item.price;
              return (
                <button
                  type="button"
                  key={item.id}
                  className={`shop-relic-item ${item.sold ? 'is-sold' : ''} ${affordable ? 'can-buy' : ''}`}
                  disabled={!affordable}
                  onClick={() => affordable && onBuy(item.id)}
                >
                  <RelicArtIcon defId={def.id} size={32} />
                  <div style={{ textAlign: 'left', flex: 1 }}>
                    <div style={{ fontWeight: 700, color: '#f4e6ce', fontSize: 12.5 }}>
                      {def.name}{' '}
                      {owned && !item.sold && (
                        <span style={{ color: 'var(--gold)', fontSize: 10.5 }}>
                          (Lv.{curLvl} → {previewLvl > curLvl ? `Lv.${previewLvl}` : 'Merge'})
                        </span>
                      )}
                    </div>
                    <div style={{ fontSize: 11, color: '#cfc2b0' }}>
                      {formatRelicDescription(def, previewCopies)}
                    </div>
                  </div>
                  {item.sold ? (
                    <span className="sold-wax-stamp-inline">SOLD</span>
                  ) : (
                    <span className={`shop-price-tag ${affordable ? '' : 'too-costly'}`}>
                      ✦ {item.price}
                    </span>
                  )}
                </button>
              );
            })}

          {/* Peddler's Ash-Purification Service (1 use per Shop) */}
          <button
            type="button"
            className={`shop-relic-item ${shop.purifyUsed ? 'is-sold' : ''} ${canPurify ? 'can-buy' : ''}`}
            disabled={!canPurify}
            onClick={() => canPurify && setPurifyOpen(true)}
            data-testid="btn-shop-purify"
          >
            <SoulFlameIcon size={30} style={{ color: '#ff8a4c', flexShrink: 0 }} />
            <div style={{ textAlign: 'left', flex: 1 }}>
              <div style={{ fontWeight: 700, color: '#f4e6ce', fontSize: 12.5 }}>
                Purify in Ash
              </div>
              <div style={{ fontSize: 11, color: '#cfc2b0' }}>
                {state.deck.length <= 5
                  ? 'Deck cannot go below 5 cards.'
                  : 'Permanently burn 1 card or Curse from your deck.'}
              </div>
            </div>
            {shop.purifyUsed ? (
              <span className="sold-wax-stamp-inline">USED</span>
            ) : (
              <span className={`shop-price-tag ${canPurify ? '' : 'too-costly'}`}>
                ✦ {shop.purifyCost}
              </span>
            )}
          </button>
        </div>
      </div>

      {/* Open-stage Deck Purify Picker */}
      {purifyOpen && !purifyConfirm && (
        <div className="combat-choice-stage" onClick={() => setPurifyOpen(false)}>
          <div
            className="forge-ritual-stage"
            style={{ maxWidth: 880, width: '92%' }}
            onClick={(e) => e.stopPropagation()}
            data-testid="shop-purify-picker"
          >
            <div className="combat-choice-ribbon">
              <div className="combat-choice-title">
                Choose a Card to Purify (✦ {shop.purifyCost})
              </div>
            </div>
            <div className="cards-grid" style={{ justifyContent: 'center', maxHeight: '58vh', overflowY: 'auto' }}>
              {state.deck.map((card) => {
                const def = registry.cards[card.defId];
                if (!def) return null;
                return (
                  <CardView
                    key={card.uid}
                    card={card}
                    def={def}
                    playable={canPurify}
                    footerOverride={`✦${shop.purifyCost}`}
                    onClick={() => canPurify && setPurifyConfirm(card)}
                  />
                );
              })}
            </div>
            <div className="combat-choice-actions">
              <button type="button" className="game-link-btn" onClick={() => setPurifyOpen(false)}>
                Cancel
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Purify Ritual Confirmation */}
      {purifyConfirm && (() => {
        const def = registry.cards[purifyConfirm.defId];
        if (!def) return null;
        return (
          <div className="combat-choice-stage" onClick={() => setPurifyConfirm(null)}>
            <div
              className="forge-ritual-stage"
              onClick={(e) => e.stopPropagation()}
              data-testid="shop-purify-confirm"
            >
              <div className="combat-choice-ribbon">
                <div className="combat-choice-title">Purify in Ash</div>
              </div>
              <div className="forge-ritual-cards">
                <CardView card={purifyConfirm} def={def} />
              </div>
              <div className="combat-choice-actions">
                <button
                  type="button"
                  className="btn btn-crimson"
                  onClick={() => {
                    onPurify(purifyConfirm.uid);
                    setPurifyConfirm(null);
                    setPurifyOpen(false);
                  }}
                  data-testid="btn-confirm-shop-purify"
                >
                  Burn Permanently (✦ {shop.purifyCost})
                </button>
                <button type="button" className="game-link-btn" onClick={() => setPurifyConfirm(null)}>
                  Back
                </button>
              </div>
            </div>
          </div>
        );
      })()}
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
  const [canDismiss, setCanDismiss] = useState(false);

  // Brief 320ms accidental double-tap guard after an option resolves
  useEffect(() => {
    if (!evState?.resolved) {
      setCanDismiss(false);
      return;
    }
    const t = setTimeout(() => setCanDismiss(true), 320);
    return () => clearTimeout(t);
  }, [evState?.resolved]);

  if (!evState) return null;
  const def = registry.events[evState.eventId];
  if (!def) return null;

  const details = evState.outcomeDetails;
  const gainedRelicDef = details?.gainedRelicId ? registry.relics[details.gainedRelicId] : null;
  const gainedRelicInst = details?.gainedRelicId
    ? state.relics.find((r) => r.defId === details.gainedRelicId)
    : null;
  const gainedCardInst = details?.gainedCardUid
    ? state.deck.find((c) => c.uid === details.gainedCardUid)
    : null;
  const gainedCardDef = gainedCardInst ? registry.cards[gainedCardInst.defId] : null;
  const upgradedCardInst = details?.upgradedCardUid
    ? state.deck.find((c) => c.uid === details.upgradedCardUid)
    : null;
  const upgradedCardDef = upgradedCardInst ? registry.cards[upgradedCardInst.defId] : null;
  const bg = getBiomeBackdrop(state);

  return (
    <div
      className="center-stage art-backdrop"
      style={{
        backgroundImage: `linear-gradient(180deg, rgba(12,9,10,0.68) 0%, rgba(12,9,10,0.88) 100%), url(${bg})`,
        gap: 10,
      }}
    >
      <div className="event-folio" data-testid={evState.resolved ? 'event-outcome-box' : undefined}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 10 }}>
          <ShrineIcon size={26} style={{ color: '#7a4414' }} />
          <h2 className="event-codex-title" style={{ margin: 0, fontFamily: 'var(--font-display)' }}>
            {def.title}
          </h2>
        </div>

        {!evState.resolved ? (
          <>
            <p className="event-codex-desc" style={{ maxWidth: 540, fontSize: 13, margin: '2px 0 6px', lineHeight: 1.45 }}>
              {def.description}
            </p>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8, width: '100%', maxWidth: 480 }}>
              {def.options.map((opt) => (
                <button
                  key={opt.id}
                  className="btn event-choice-ribbon"
                  onClick={() => onChoose(opt.id)}
                  data-testid={`event-opt-${opt.id}`}
                >
                  <div>{opt.label}</div>
                  <div style={{ fontSize: 11, color: '#cfc2b0', fontWeight: 400 }}>
                    {opt.description}
                  </div>
                </button>
              ))}
            </div>
          </>
        ) : (
          <>
            <div className="event-outcome-text">
              {evState.outcomeText}
            </div>

            {/* Stat change tags */}
            {(details?.soulsDelta || details?.hpDelta || details?.attributeGained) && (
              <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', justifyContent: 'center' }}>
                {details.soulsDelta && details.soulsDelta !== 0 && (
                  <span className="outcome-stat-tag tag-soul">
                    {details.soulsDelta > 0 ? `+✦ ${details.soulsDelta}` : `✦ ${details.soulsDelta}`} Souls
                  </span>
                )}
                {details.hpDelta && details.hpDelta !== 0 && (
                  <span className="outcome-stat-tag tag-hp">
                    {details.hpDelta > 0 ? `+${details.hpDelta}` : details.hpDelta} HP
                  </span>
                )}
                {details.attributeGained && (
                  <span className="outcome-stat-tag tag-gold">
                    +1 {details.attributeGained.attr.toUpperCase()} ({details.attributeGained.newValue})
                  </span>
                )}
              </div>
            )}

            {/* Visual Showcase of Gained Relic & Gained/Upgraded Cards */}
            {(gainedRelicDef || (gainedCardInst && gainedCardDef) || (upgradedCardInst && upgradedCardDef)) && (
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: 16,
                  flexWrap: 'wrap',
                  paddingTop: 6,
                }}
              >
                {gainedRelicDef && (
                  <div
                    className="relic-plaque-card equipped"
                    style={{ maxWidth: 260, textAlign: 'left', color: '#f4e6ce' }}
                    data-testid="event-gained-relic"
                  >
                    <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8 }}>
                      <strong style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                        <RelicArtIcon defId={gainedRelicDef.id} size={24} /> {gainedRelicDef.name}
                      </strong>
                      <span style={{ color: 'var(--gold)', fontSize: 11, fontWeight: 700 }}>
                        Lv.{getRelicLevel(gainedRelicInst?.copies ?? 1)}
                      </span>
                    </div>
                    <div style={{ fontSize: 12, color: '#e5dac7' }}>
                      {formatRelicDescription(gainedRelicDef, gainedRelicInst?.copies ?? 1)}
                    </div>
                    {details?.relicMergeInfo && (
                      <div style={{ fontSize: 11, color: details.relicMergeInfo.dismantledForSouls ? 'var(--gold)' : 'var(--soul)', fontWeight: 600 }}>
                        {details.relicMergeInfo.dismantledForSouls
                          ? `Satchel Full — Auto-Dismantled (+✦ ${details.relicMergeInfo.dismantledForSouls} Souls)`
                          : details.relicMergeInfo.merged
                            ? `Merged! Lv.${details.relicMergeInfo.oldLevel} → Lv.${details.relicMergeInfo.newLevel}`
                            : details.relicMergeInfo.autoEquipped
                              ? 'Auto-Equipped!'
                              : 'Stored in Satchel'}
                      </div>
                    )}
                  </div>
                )}

                {upgradedCardInst && upgradedCardDef && (
                  <div data-testid="event-upgraded-card">
                    <CardView
                      card={upgradedCardInst}
                      def={upgradedCardDef}
                      footerOverride="Upgraded!"
                    />
                  </div>
                )}

                {gainedCardInst && gainedCardDef && (
                  <div data-testid="event-gained-card">
                    <CardView
                      card={gainedCardInst}
                      def={gainedCardDef}
                      footerOverride="Added to Deck"
                    />
                  </div>
                )}
              </div>
            )}

            <button
              className="btn btn-primary"
              disabled={!canDismiss}
              onClick={onLeave}
              data-testid="btn-leave-event"
            >
              Continue →
            </button>
          </>
        )}
      </div>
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
  const bg = getBiomeBackdrop(state);
  return (
    <div
      className="center-stage art-backdrop"
      style={{
        backgroundImage: `radial-gradient(circle at 50% 45%, rgba(65,12,12,0.42) 0%, rgba(8,5,6,0.92) 78%), url(${bg})`,
      }}
    >
      <div className="souls-banner-band band-crimson">
        <h1 className="souls-banner-title title-crimson">YOU DIED</h1>
      </div>
      <div className="bloodstain-whisper-scroll">
        {state.bloodstain ? (
          <>
            <BloodDropIcon size={16} style={{ color: '#ff6b6b', flexShrink: 0 }} />
            <span>
              {state.bloodstain.souls} Dropped Souls flicker as a Bloodstain at{' '}
              <strong>{state.map.nodes[state.bloodstain.nodeId]?.name}</strong>.
            </span>
          </>
        ) : (
          <span>Minions have risen once more.</span>
        )}
      </div>
      <button className="btn btn-crimson" onClick={onRespawn} data-testid="btn-respawn">
        Awaken at Bonfire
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
    <div
      className="center-stage art-backdrop"
      style={{
        backgroundImage: `radial-gradient(circle at 50% 45%, rgba(120,76,18,0.34) 0%, rgba(10,8,9,0.9) 80%), url(${BONFIRE_BG})`,
      }}
    >
      <CrownIcon size={46} style={{ color: '#f2c14e', filter: 'drop-shadow(0 4px 12px rgba(242,193,78,0.5))' }} />
      <div className="souls-banner-band band-gold">
        <h1 className="souls-banner-title title-gold">LORD OF ASH SLAIN</h1>
      </div>
      <div className="victory-medallions-row">
        <span className="victory-medallion">
          <CrownIcon size={15} style={{ color: '#f2c14e' }} /> Lv.{state.level}
        </span>
        <span className="victory-medallion">
          <SwordIcon size={15} style={{ color: '#e87848' }} /> {state.stats.battlesWon} Battles Won
        </span>
        <span className="victory-medallion">
          <SoulFlameIcon size={15} style={{ color: '#4ecdc4' }} /> {state.stats.soulsEarned} Souls
        </span>
      </div>
      <div style={{ display: 'flex', gap: 12 }}>
        <button className="btn btn-primary" onClick={onStartNgPlus} data-testid="btn-ng-plus">
          New Game +{state.ngPlus + 1}
        </button>
        <button className="btn" onClick={onContinueMap}>
          Explore World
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
    <PileModal title={`Active Deck (${state.deck.length})`} cards={state.deck} registry={registry} onClose={onClose} />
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
    <div className="grimoire-spread-backdrop" onClick={onClose}>
      <div className="grimoire-spread-stage" onClick={(e) => e.stopPropagation()} data-testid="pile-modal">
        <div className="grimoire-spread-header">
          <div className="combat-choice-ribbon">
            <div className="combat-choice-title">{title}</div>
          </div>
          <button
            type="button"
            className="lore-wax-close grimoire-spread-close"
            onClick={onClose}
            aria-label="Close"
            title="Return"
          >
            ✕
          </button>
        </div>
        <div className="grimoire-spread-cards">
          {cards.length === 0 ? (
            <div className="grimoire-empty-whisper">No cards rest in this pile.</div>
          ) : (
            <div className="cards-grid" style={{ justifyContent: 'center' }}>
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
  const dropCards = entry.dropCards ?? [];
  return (
    <div className="lore-slip-backdrop" onClick={onClose}>
      <div
        className={`lore-card-spread ${dropCards.length > 0 ? 'has-spoils' : ''}`}
        onClick={(e) => e.stopPropagation()}
        data-testid="inspect-popover"
      >
        <div className="lore-vellum-slip">
          <div className="lore-vellum-header">
            {entry.relicId && (
              <div className="lore-relic-medallion">
                <RelicArtIcon defId={entry.relicId} size={42} />
              </div>
            )}
            {!entry.relicId && entry.enemyArt && (
              <div className="lore-enemy-medallion">
                <img src={entry.enemyArt} alt={entry.enemyName ?? entry.title} draggable={false} />
              </div>
            )}
            <div style={{ flex: 1, minWidth: 0 }}>
              <div className="lore-vellum-title">{entry.title}</div>
            </div>
            <button
              type="button"
              className="lore-wax-close"
              onClick={onClose}
              aria-label="Close"
              title="Dismiss"
            >
              ✕
            </button>
          </div>
          <div className="lore-vellum-divider" />
          <p className="lore-vellum-body">{entry.body}</p>
        </div>

        {dropCards.length > 0 && (
          <div className="lore-spoils-tray" data-testid="inspect-spoils-cards">
            <div className="lore-spoils-ribbon">
              <span>POSSIBLE SPOILS</span>
            </div>
            <div className="lore-spoils-cards">
              {dropCards.map((cdef) => (
                <div key={cdef.id} className="lore-spoils-card-wrap">
                  <CardView
                    card={{ uid: `inspect_${cdef.id}`, defId: cdef.id, upgrades: 0 }}
                    def={cdef}
                    playable={true}
                  />
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
