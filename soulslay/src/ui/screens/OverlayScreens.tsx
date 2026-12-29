import { useEffect, useState } from 'react';
import { formatRelicDescription, getRelicLevel } from '../../engine/relics';
import type { ContentRegistry } from '../../engine/registry';
import type { CardInstance, GameState } from '../../engine/types';
import { BONFIRE_BG, getBiomeBg, getHeroArt } from '../artMap';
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
  onClaimRelic: (relicIndex?: number) => void;
  onFinish: () => void;
}) {
  const r = state.reward;
  const [pickedCardName, setPickedCardName] = useState<string | null>(null);
  const [confirmSkip, setConfirmSkip] = useState(false);
  if (!r) return null;
  const sourceNode = state.map.nodes[r.sourceNodeId];
  const isChest = sourceNode?.type === 'treasure';
  const relicEntries = [
    ...(r.relicDropId && registry.relics[r.relicDropId]
      ? [
          {
            index: 0,
            def: registry.relics[r.relicDropId],
            claimed: r.relicClaimed,
            mergeInfo: r.relicMergeInfo,
          },
        ]
      : []),
    ...(r.extraRelicDrops ?? []).flatMap((entry, idx) => {
      const extraDef = registry.relics[entry.relicDropId];
      return extraDef
        ? [
            {
              index: idx + 1,
              def: extraDef,
              claimed: entry.relicClaimed,
              mergeInfo: entry.relicMergeInfo,
            },
          ]
        : [];
    }),
  ];
  const hasUnclaimed =
    relicEntries.some((entry) => !entry.claimed) || (!r.cardClaimed && r.cardChoices.length > 0);
  const bg = getBiomeBackdrop(state);
  const headingText = isChest ? 'Treasure Found' : r.isBoss ? 'Boss Slain' : 'Victory';

  return (
    <div
      className={`center-stage art-backdrop spoils-stage ${isChest ? 'spoils-is-chest' : ''} ${r.isBoss ? 'spoils-is-boss' : ''}`}
      style={{
        backgroundImage: `radial-gradient(ellipse at 54% 46%, rgba(44,28,14,0.32) 0%, rgba(10,8,9,0.74) 64%, rgba(6,4,5,0.94) 100%), url(${bg})`,
      }}
    >
      {/* SVG die-cut sticker contour filter matching TitleScreen & hero standees */}
      <svg className="title-svg-filters" aria-hidden="true" focusable="false">
        <defs>
          <filter id="spoils-sticker-outline" x="-24%" y="-40%" width="148%" height="190%">
            <feMorphology in="SourceAlpha" operator="dilate" radius="2.6" result="expanded" />
            <feGaussianBlur in="expanded" stdDeviation="0.65" result="softened" />
            <feComponentTransfer in="softened" result="rounded">
              <feFuncA type="table" tableValues="0 0 1 1 1 1 1" />
            </feComponentTransfer>
            <feFlood floodColor="#f5e9d2" floodOpacity="0.98" result="rimColor" />
            <feComposite in="rimColor" in2="rounded" operator="in" result="rim" />
            <feMerge result="sticker">
              <feMergeNode in="rim" />
              <feMergeNode in="SourceGraphic" />
            </feMerge>
            <feDropShadow dx="0" dy="0" stdDeviation="6" floodColor="#ff9a2e" floodOpacity="0.45" />
            <feDropShadow dx="0" dy="5" stdDeviation="4" floodColor="#000000" floodOpacity="0.94" />
          </filter>
        </defs>
      </svg>

      {/* Rotating golden / crimson god-rays bursting behind the spoils */}
      <div className="spoils-godrays" aria-hidden="true" />
      <div className="spoils-floor-vignette" aria-hidden="true" />

      {/* Top Soulsborne Mist Slash Banner + Floating Soul/Bonus Glyphs */}
      <div className="spoils-header-wrap">
        <div className="spoils-mist-band">
          <h2 className={`spoils-heading ${isChest ? 'is-treasure' : r.isBoss ? 'is-boss' : ''}`}>
            {headingText}
          </h2>
        </div>

        <div className="spoils-loot-row">
          <span className="spoils-token spoils-token-soul">
            <SoulFlameIcon size={18} style={{ color: '#5ce6da' }} />
            +{r.soulsGained}
          </span>
          {r.recoveredBloodstainSouls > 0 && (
            <span className="spoils-token spoils-token-blood">
              <BloodDropIcon size={16} style={{ color: '#ff7b7b' }} />
              +{r.recoveredBloodstainSouls}
            </span>
          )}
          {r.relicPouchGained && (
            <span className="spoils-token spoils-token-gold">
              <CrownIcon size={16} style={{ color: '#f6d272' }} />
              +1 Relic Slot
            </span>
          )}
          {r.regionUnlockedLabel && (
            <span className="spoils-token spoils-token-gold">
              <ShrineIcon size={16} style={{ color: '#f6d272' }} />
              {r.regionUnlockedLabel}
            </span>
          )}
        </div>
      </div>

      {/* Theatrical Game Stage: Centered spoils on treasure chests, Hero + Spoils on combat victory */}
      <div className="spoils-theater">
        {!isChest && (
          <div className="spoils-actor-stage" aria-hidden="true">
            <div className="spoils-actor-aura" />
            <img
              src={getHeroArt(state.classId)}
              alt=""
              className="spoils-hero-standee"
              draggable={false}
            />
            <div className="spoils-actor-shadow" />
          </div>
        )}

        <div className="spoils-loot-stage">
          {/* Gleaming Floating Relic Showcase (Unboxed — hoverable glowing treasure) */}
          {relicEntries.map((entry) => {
            const relicDef = entry.def;
            const ownedRelic = state.relics.find((inst) => inst.defId === relicDef.id);
            const curLvl = ownedRelic ? getRelicLevel(ownedRelic.copies) : 0;
            const previewCopies =
              entry.claimed || relicDef.nonScalable
                ? (ownedRelic ? ownedRelic.copies : 1)
                : ownedRelic
                  ? ownedRelic.copies + 1
                  : 1;
            const previewLvl = getRelicLevel(previewCopies);
            return (
              <button
                key={`${relicDef.id}_${entry.index}`}
                type="button"
                className={`spoils-relic-medallion ${entry.claimed ? 'claimed' : 'unclaimed'}`}
                disabled={entry.claimed}
                onClick={() => onClaimRelic(entry.index)}
                data-testid={entry.index === 0 ? 'btn-claim-relic' : `btn-claim-relic-${entry.index}`}
              >
                <span className="spoils-relic-crest">
                  <span className="spoils-relic-halo" aria-hidden="true" />
                  <RelicArtIcon defId={relicDef.id} size={74} />
                </span>
                <div className="spoils-relic-info">
                  <div className="spoils-relic-name">
                    {relicDef.name}
                    {!entry.claimed && ownedRelic && (
                      <span
                        className="spoils-relic-merge"
                        style={relicDef.nonScalable ? { color: 'var(--gold)' } : undefined}
                      >
                        {relicDef.nonScalable
                          ? '+75 Souls (Duplicate Salvage)'
                          : `Lv.${curLvl} → ${previewLvl > curLvl ? `Lv.${previewLvl}` : 'Merge'}`}
                      </span>
                    )}
                    {!entry.claimed && !ownedRelic && (
                      <span className="spoils-relic-claim-cue">✦ Claim</span>
                    )}
                    {entry.claimed && (
                      <span className="spoils-relic-claimed-tag">✓ Claimed</span>
                    )}
                  </div>
                  <div className="spoils-relic-desc">
                    {formatRelicDescription(relicDef, previewCopies)}
                  </div>
                  {entry.mergeInfo?.merged && (
                    <div className="spoils-relic-merge">
                      Lv.{entry.mergeInfo.oldLevel} → Lv.{entry.mergeInfo.newLevel}
                    </div>
                  )}
                  {entry.mergeInfo?.dismantledForSouls && (
                    <div className="spoils-relic-merge" style={{ color: 'var(--gold)' }}>
                      +✦ {entry.mergeInfo.dismantledForSouls}
                    </div>
                  )}
                </div>
              </button>
            );
          })}

          {/* 3 Fanned Tabletop Reward Cards */}
          {!r.cardClaimed && r.cardChoices.length > 0 && (
            <div className="spoils-cards-wrap">
              <div className="spoils-cards-prompt">Choose a Card</div>
              <div className="spoils-card-fan">
                {r.cardChoices.map((cid, idx) => {
                  const def = registry.cards[cid];
                  if (!def) return null;
                  const mid = (r.cardChoices.length - 1) / 2;
                  const rel = idx - mid;
                  return (
                    <div
                      key={cid}
                      className="spoils-card-slot"
                      style={{
                        '--fan-rot': `${rel * 3.4}deg`,
                        '--fan-drop': `${Math.round(rel * rel * 5)}px`,
                      } as React.CSSProperties}
                    >
                      <CardView
                        card={{ uid: `rew_${cid}`, defId: cid, upgrades: 0 }}
                        def={def}
                        onClick={() => {
                          setPickedCardName(def.name);
                          onClaimCard(cid);
                        }}
                      />
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {r.cardClaimed && pickedCardName && (
            <div className="spoils-claimed-ribbon" data-testid="reward-card-claimed">
              ✦ Added {pickedCardName} to Deck
            </div>
          )}
        </div>
      </div>

      <div className="spoils-actions">
        {!confirmSkip ? (
          <button
            type="button"
            className="spoils-proceed-btn"
            onClick={() => {
              if (hasUnclaimed) {
                setConfirmSkip(true);
              } else {
                onFinish();
              }
            }}
            data-testid="btn-finish-reward"
          >
            <SwordIcon size={18} className="spoils-proceed-sword" />
            <span>{hasUnclaimed ? 'Skip' : 'Proceed'}</span>
            <SwordIcon size={18} className="spoils-proceed-sword spoils-proceed-sword-r" />
          </button>
        ) : (
          <div className="spoils-skip-confirm" data-testid="reward-skip-confirm">
            <span className="spoils-leave-label">Leave unclaimed spoils?</span>
            <button type="button" className="spoils-skip-btn" onClick={() => setConfirmSkip(false)}>
              Stay
            </button>
            <button
              type="button"
              className="spoils-leave-btn"
              onClick={onFinish}
              data-testid="btn-confirm-leave-reward"
            >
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
              const previewCopies =
                item.sold || def.nonScalable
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
                          {def.nonScalable
                            ? '(+75 Souls Duplicate Salvage)'
                            : `(Lv.${curLvl} → ${previewLvl > curLvl ? `Lv.${previewLvl}` : 'Merge'})`}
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
        <div className="combat-choice-stage centered" onClick={() => setPurifyOpen(false)}>
          <div
            className="forge-ritual-stage"
            style={{ maxWidth: 880, width: '92%' }}
            onClick={(e) => e.stopPropagation()}
            data-testid="shop-purify-picker"
          >
            <div className="combat-choice-ribbon">
              <div className="combat-choice-title">
                Purify · ✦ {shop.purifyCost}
              </div>
            </div>
            <div className="cards-grid" style={{ justifyContent: 'center', maxHeight: '58vh', overflowY: 'auto' }}>
              {state.deck.map((card) => {
                const def = registry.cards[card.defId];
                if (!def) return null;
                const isUnremovableCurse = card.defId === 'necronomicurse';
                return (
                  <CardView
                    key={card.uid}
                    card={card}
                    def={def}
                    playable={canPurify && !isUnremovableCurse}
                    footerOverride={isUnremovableCurse ? 'Bound' : `✦${shop.purifyCost}`}
                    onClick={() => canPurify && !isUnremovableCurse && setPurifyConfirm(card)}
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
          <div className="combat-choice-stage centered" onClick={() => setPurifyConfirm(null)}>
            <div
              className="forge-ritual-stage"
              onClick={(e) => e.stopPropagation()}
              data-testid="shop-purify-confirm"
            >
              <div className="combat-choice-ribbon">
                <div className="combat-choice-title">Purify</div>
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
                  Purify · ✦ {shop.purifyCost}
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
                        {gainedRelicDef.nonScalable
                          ? 'Non-Scalable'
                          : `Lv.${getRelicLevel(gainedRelicInst?.copies ?? 1)}`}
                      </span>
                    </div>
                    <div style={{ fontSize: 12, color: '#e5dac7' }}>
                      {formatRelicDescription(gainedRelicDef, gainedRelicInst?.copies ?? 1)}
                    </div>
                    {details?.relicMergeInfo && (
                      <div style={{ fontSize: 11, color: details.relicMergeInfo.dismantledForSouls ? 'var(--gold)' : 'var(--soul)', fontWeight: 600 }}>
                        {details.relicMergeInfo.dismantledForSouls
                          ? gainedRelicDef.nonScalable && gainedRelicInst
                            ? `+${details.relicMergeInfo.dismantledForSouls} Souls (Duplicate Salvage)`
                            : `Satchel Full — Auto-Dismantled (+✦ ${details.relicMergeInfo.dismantledForSouls} Souls)`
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
      className="center-stage art-backdrop victory-stage"
      style={{
        backgroundImage: `radial-gradient(ellipse at 50% 38%, rgba(168,108,28,0.38) 0%, rgba(28,16,8,0.72) 48%, rgba(8,6,7,0.94) 86%), url(${BONFIRE_BG})`,
      }}
    >
      <div className="victory-hero-wrap" aria-hidden="true">
        <div className="victory-hero-aura" />
        <img
          src={getHeroArt(state.classId)}
          alt=""
          className="victory-hero-standee"
          draggable={false}
        />
        <div className="victory-hero-shadow" />
      </div>

      <CrownIcon size={44} className="victory-crown" />

      <div className="souls-banner-band band-gold victory-banner-band">
        <h1 className="souls-banner-title title-gold victory-banner-title">LORD OF ASH SLAIN</h1>
      </div>

      <div className="victory-medallions-row">
        <div className="victory-medallion">
          <CrownIcon size={16} style={{ color: '#f2c14e' }} />
          <span className="victory-stat-num">Lv.{state.level}</span>
        </div>
        <div className="victory-medallion">
          <SwordIcon size={16} style={{ color: '#e87848' }} />
          <span className="victory-stat-num">{state.stats.battlesWon}</span>
          <span className="victory-stat-label">Wins</span>
        </div>
        <div className="victory-medallion">
          <SoulFlameIcon size={16} style={{ color: '#4ecdc4' }} />
          <span className="victory-stat-num">{state.stats.soulsEarned}</span>
          <span className="victory-stat-label">Souls</span>
        </div>
      </div>

      <div className="victory-actions-row">
        <button
          type="button"
          className="victory-action-btn victory-action-primary"
          onClick={onStartNgPlus}
          data-testid="btn-ng-plus"
        >
          <SwordIcon size={15} className="victory-action-icon" />
          <span>NG+{state.ngPlus + 1}</span>
        </button>
        <button
          type="button"
          className="victory-action-btn"
          onClick={onContinueMap}
        >
          <span>Explore World</span>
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
        className={`lore-card-spread ${dropCards.length > 0 ? 'has-spoils' : ''} ${entry.relicId ? 'is-relic' : ''}`}
        onClick={onClose}
        data-testid="inspect-popover"
      >
        <div className={`lore-artifact-stage ${entry.relicId ? 'is-relic' : ''}`}>
          {entry.relicId && (
            <div className="lore-artifact-hero">
              <div className="lore-artifact-rays" aria-hidden="true" />
              <div className="lore-artifact-halo" aria-hidden="true" />
              <RelicArtIcon defId={entry.relicId} size={132} className="lore-artifact-art" />
            </div>
          )}
          {!entry.relicId && entry.enemyArt && (
            <div className="lore-artifact-hero">
              <div className="lore-artifact-halo is-enemy" aria-hidden="true" />
              <img
                src={entry.enemyArt}
                alt={entry.enemyName ?? entry.title}
                draggable={false}
                className="lore-artifact-enemy-art"
              />
            </div>
          )}
          <div className="lore-artifact-title">{entry.title}</div>
          <div className="lore-artifact-slash" aria-hidden="true" />
          <p className="lore-artifact-body">{entry.body}</p>
        </div>

        {dropCards.length > 0 && (
          <div className="lore-spoils-tray" data-testid="inspect-spoils-cards" onClick={(e) => e.stopPropagation()}>
            <div className="lore-spoils-ribbon">
              <span>DROP</span>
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
