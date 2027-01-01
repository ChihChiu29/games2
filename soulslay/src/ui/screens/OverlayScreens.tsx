import { useEffect, useId, useRef, useState, type MouseEvent as ReactMouseEvent } from 'react';
import { ATTRIBUTE_META } from '../../engine/attributes';
import { computeEventSoulReward } from '../../engine/game';
import { formatRelicDescription, getRelicLevel } from '../../engine/relics';
import type { ContentRegistry } from '../../engine/registry';
import type { CardInstance, EventOptionDef, GameState, PendingDeckChoice } from '../../engine/types';
import { BONFIRE_BG, getBiomeBg } from '../artMap';
import { CardView } from '../components/CardView';
import {
  CardConfirmRitual,
  OfferingMedallion,
  OverlayStage,
  RitualButton,
  SanctuaryHeader,
} from '../components/DialogPrimitives';
import {
  BloodDropIcon,
  CoinBagIcon,
  CrownIcon,
  RelicArtIcon,
  ShrineIcon,
} from '../components/GameIcons';
import {
  rectFromElement,
  useHoverPreview,
  type HoverPreviewItem,
} from '../components/HoverPreview';
import {
  EmblemBadge,
  SpoilsSoulEmblem,
  SpoilsStage,
  type SpoilsCardItem,
  type SpoilsRelicItem,
} from '../components/SpoilsStage';
import { getCardKeywords, getRelicKeywords, getTextKeywords, type GlossaryEntry } from '../glossary';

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
  const rawRelics = [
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

  const relicItems: SpoilsRelicItem[] = rawRelics.map((entry) => {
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

    let badgeText: string | undefined;
    let badgeGold = false;
    if (!entry.claimed && ownedRelic) {
      badgeText = relicDef.nonScalable
        ? '+75 Souls (Duplicate Salvage)'
        : `Lv.${curLvl} → ${previewLvl > curLvl ? `Lv.${previewLvl}` : 'Merge'}`;
      badgeGold = Boolean(relicDef.nonScalable);
    }

    let statusNote: string | undefined;
    let statusNoteGold = false;
    if (entry.mergeInfo?.merged) {
      statusNote = `Lv.${entry.mergeInfo.oldLevel} → Lv.${entry.mergeInfo.newLevel}`;
    } else if (entry.mergeInfo?.dismantledForSouls) {
      statusNote = `+✦ ${entry.mergeInfo.dismantledForSouls}`;
      statusNoteGold = true;
    }

    return {
      key: `${relicDef.id}_${entry.index}`,
      def: relicDef,
      copies: previewCopies,
      claimed: entry.claimed,
      interactive: true,
      badgeText,
      badgeGold,
      statusNote,
      statusNoteGold,
      onClick: () => onClaimRelic(entry.index),
      testId: entry.index === 0 ? 'btn-claim-relic' : `btn-claim-relic-${entry.index}`,
    };
  });

  const cardItems: SpoilsCardItem[] =
    !r.cardClaimed && r.cardChoices.length > 0
      ? r.cardChoices.flatMap((cid) => {
          const def = registry.cards[cid];
          if (!def) return [];
          return [
            {
              key: cid,
              card: { uid: `rew_${cid}`, defId: cid, upgrades: 0 },
              def,
              onClick: () => {
                setPickedCardName(def.name);
                onClaimCard(cid);
              },
            },
          ];
        })
      : [];

  const hasUnclaimed =
    rawRelics.some((entry) => !entry.claimed) || (!r.cardClaimed && r.cardChoices.length > 0);
  const bg = getBiomeBackdrop(state);
  const headingText = isChest ? 'Treasure Found' : r.isBoss ? 'Boss Slain' : 'Victory';
  const hasRewardTokens =
    r.soulsGained > 0 ||
    r.recoveredBloodstainSouls > 0 ||
    r.relicPouchGained ||
    Boolean(r.regionUnlockedLabel);

  return (
    <SpoilsStage
      backdropUrl={bg}
      heading={headingText}
      tone={isChest ? 'treasure' : r.isBoss ? 'boss' : 'gold'}
      tokens={
        hasRewardTokens ? (
          <>
            {r.soulsGained > 0 && <SpoilsSoulEmblem amount={r.soulsGained} prefix="+" label="Souls" />}
            {r.recoveredBloodstainSouls > 0 && (
              <span className="spoils-token spoils-token-blood">
                <BloodDropIcon size={20} style={{ color: '#ff7b7b' }} />
                +{r.recoveredBloodstainSouls} Recovered
              </span>
            )}
            {r.relicPouchGained && (
              <span className="spoils-token spoils-token-gold">
                <CrownIcon size={18} style={{ color: '#f6d272' }} />
                +1 Relic Slot
              </span>
            )}
            {r.regionUnlockedLabel && (
              <span className="spoils-token spoils-token-gold">
                <ShrineIcon size={18} style={{ color: '#f6d272' }} />
                {r.regionUnlockedLabel}
              </span>
            )}
          </>
        ) : undefined
      }
      relics={relicItems}
      cardPrompt={cardItems.length > 0 ? 'Choose a Card' : undefined}
      cards={cardItems}
      fanCards={true}
      extraContent={
        r.cardClaimed && pickedCardName ? (
          <div className="spoils-claimed-ribbon" data-testid="reward-card-claimed">
            ✦ Added {pickedCardName} to Deck
          </div>
        ) : null
      }
      actions={
        !confirmSkip ? (
          <RitualButton
            variant="gold"
            flanked={true}
            onClick={() => {
              if (hasUnclaimed) {
                setConfirmSkip(true);
              } else {
                onFinish();
              }
            }}
            testId="btn-finish-reward"
          >
            {hasUnclaimed ? 'Skip' : 'Proceed'}
          </RitualButton>
        ) : (
          <div className="spoils-skip-confirm" data-testid="reward-skip-confirm">
            <span className="spoils-leave-label">Leave unclaimed spoils?</span>
            <RitualButton variant="ghost" onClick={() => setConfirmSkip(false)}>
              Stay
            </RitualButton>
            <RitualButton
              variant="crimson"
              onClick={onFinish}
              testId="btn-confirm-leave-reward"
            >
              Leave
            </RitualButton>
          </div>
        )
      }
    />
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
  const [pendingCardId, setPendingCardId] = useState<string | null>(null);
  const lastPointerTypeRef = useRef<string | null>(null);
  const hoverPreview = useHoverPreview();
  const hoverPrefix = useId();

  const isTouchMode = () => {
    if (lastPointerTypeRef.current === 'touch') return true;
    if (lastPointerTypeRef.current === 'mouse') return false;
    return typeof window !== 'undefined' && window.matchMedia?.('(pointer: coarse)').matches === true;
  };

  useEffect(() => () => hoverPreview.hide(), [hoverPreview]);

  if (!shop) return null;
  const bg = getBiomeBackdrop(state);
  const canPurify =
    !shop.purifyUsed && state.deck.length > 5 && state.souls >= shop.purifyCost;

  return (
    <div
      className="bonfire-layout art-backdrop"
      style={{
        backgroundImage: `linear-gradient(180deg, rgba(12,9,10,0.68) 0%, rgba(12,9,10,0.9) 100%), url(${bg})`,
      }}
    >
      <SanctuaryHeader
        backLabel="Map"
        backTestId="btn-leave-shop"
        onBack={onLeave}
        icon={<CoinBagIcon size={20} style={{ color: '#f2c14e', verticalAlign: '-3px', marginRight: 7 }} />}
        title="Hollow Peddler"
      />

      {/* Open Peddler's Rug & Pedestal Relics */}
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
                    selected={pendingCardId === item.id}
                    footerOverride={pendingCardId === item.id ? 'Tap again to buy' : undefined}
                    onPointerDown={(e) => {
                      lastPointerTypeRef.current = e.pointerType;
                    }}
                    onClick={() => {
                      if (!affordable) return;
                      if (isTouchMode()) {
                        if (pendingCardId !== item.id) {
                          setPendingCardId(item.id);
                          return;
                        }
                        setPendingCardId(null);
                      }
                      onBuy(item.id);
                    }}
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

        <div className="shop-medallion-row" data-testid="shop-relics-row">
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
              const hoverId = `${hoverPrefix}_relic_${item.id}`;
              const mergeNote =
                owned && !item.sold
                  ? def.nonScalable
                    ? '+75 Souls Salvage'
                    : `Lv.${curLvl} → ${previewLvl > curLvl ? `Lv.${previewLvl}` : 'Merge'}`
                  : undefined;

              return (
                <OfferingMedallion
                  key={item.id}
                  artNode={<RelicArtIcon defId={def.id} size={90} className="event-shrine-art" />}
                  title={def.name}
                  effectLabel={mergeNote}
                  effectTone="gold"
                  description={formatRelicDescription(def, previewCopies, state)}
                  price={item.price}
                  affordable={affordable}
                  soldLabel={item.sold ? 'SOLD' : undefined}
                  tone="gold"
                  disabled={!affordable}
                  hasPreview={true}
                  className="is-shop-pedestal"
                  testId={`shop-relic-${def.id}`}
                  onClick={() => {
                    if (!affordable) return;
                    hoverPreview.hide(hoverId);
                    onBuy(item.id);
                  }}
                  onMouseEnter={(e) => {
                    const relicDesc = formatRelicDescription(def, previewCopies, state);
                    const relicKeywords = getRelicKeywords(def, relicDesc);
                    hoverPreview.show({
                      id: hoverId,
                      rect: rectFromElement(e.currentTarget),
                      items: [
                        {
                          kind: 'glossary',
                          entry: {
                            title: def.name,
                            body: relicDesc,
                            relicId: def.id,
                          },
                        },
                        ...relicKeywords.map((kw) => ({ kind: 'glossary' as const, entry: kw })),
                      ],
                    });
                  }}
                  onMouseLeave={() => hoverPreview.hide(hoverId)}
                />
              );
            })}

          {/* Peddler's Ash-Purification Service (1 use per Shop) */}
          <OfferingMedallion
            artSrc="./art/bonfire/forge.webp"
            title="Purify in Ash"
            description={
              state.deck.length <= 5
                ? 'Deck cannot go below 5 cards.'
                : 'Permanently burn 1 card or Curse from your deck.'
            }
            price={shop.purifyCost}
            affordable={canPurify}
            soldLabel={shop.purifyUsed ? 'USED' : undefined}
            tone="crimson"
            disabled={!canPurify}
            className="is-shop-pedestal"
            testId="btn-shop-purify"
            onClick={() => canPurify && setPurifyOpen(true)}
          />
        </div>
      </div>

      {/* Shared Deck Purify Picker */}
      {purifyOpen && !purifyConfirm && (
        <OverlayStage
          onClose={() => setPurifyOpen(false)}
          modalOpen={modalOpen}
          maxWidth={880}
          testId="shop-purify-picker"
        >
          <div className="forge-ritual-heading">Purify in Ash · ✦ {shop.purifyCost}</div>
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
          <div className="forge-ritual-actions">
            <RitualButton variant="ghost" onClick={() => setPurifyOpen(false)}>
              Cancel
            </RitualButton>
          </div>
        </OverlayStage>
      )}

      {/* Shared Purify Ritual Confirmation */}
      {purifyConfirm && (() => {
        const def = registry.cards[purifyConfirm.defId];
        if (!def) return null;
        return (
          <CardConfirmRitual
            heading="Purify Card"
            card={purifyConfirm}
            def={def}
            confirmLabel={`Purify · ✦ ${shop.purifyCost}`}
            confirmVariant="crimson"
            cancelLabel="Back"
            modalOpen={modalOpen}
            testId="shop-purify-confirm"
            confirmTestId="btn-confirm-shop-purify"
            onConfirm={() => {
              onPurify(purifyConfirm.uid);
              setPurifyConfirm(null);
              setPurifyOpen(false);
            }}
            onCancel={() => setPurifyConfirm(null)}
          />
        );
      })()}
    </div>
  );
}

function buildEventOptionPreviewItems(
  opt: EventOptionDef,
  state: GameState,
  registry: ContentRegistry,
): HoverPreviewItem[] {
  const items: HoverPreviewItem[] = [];
  if (opt.effectKind === 'gain_relic_curse') {
    const curseDef = registry.cards.hollowing_curse;
    if (curseDef) {
      items.push({
        kind: 'card',
        card: { uid: 'preview_hollowing_curse', defId: curseDef.id, upgrades: 0 },
        def: curseDef,
        caption: 'Curse Added to Deck',
      });
      for (const kw of getCardKeywords(curseDef).slice(0, 1)) {
        items.push({ kind: 'glossary', entry: kw });
      }
    }
  } else if (opt.effectKind === 'gain_attribute_point' && opt.attribute) {
    items.push({
      kind: 'attribute',
      attr: opt.attribute,
      delta: 1,
      state,
      registry,
    });
  } else if (opt.effectKind === 'gain_souls_lose_hp') {
    const hpLoss = Math.max(1, Math.floor(state.maxHp * 0.2));
    const remainHp = Math.max(1, state.hp - hpLoss);
    const soulsReward = computeEventSoulReward(state, opt);
    items.push({
      kind: 'glossary',
      entry: {
        title: 'Blood Offering',
        body: `Costs ${hpLoss} HP (${state.hp} → ${remainHp} HP) to claim +${soulsReward} Souls (10× current level-up cost).`,
        sigilKey: 'bleed',
        accent: '#ff7b7b',
      },
    });
  } else if (opt.effectKind === 'heal_full') {
    const healAmt = Math.max(0, state.maxHp - state.hp);
    items.push({
      kind: 'glossary',
      entry: {
        title: 'Restore Vitality',
        body:
          healAmt > 0
            ? `Restores +${healAmt} HP (${state.hp} → ${state.maxHp} HP).`
            : `Already at full health (${state.hp}/${state.maxHp} HP).`,
        sigilKey: 'regen',
        accent: '#7ef0b8',
      },
    });
  } else if (opt.effectKind === 'upgrade_random_card') {
    items.push({
      kind: 'glossary',
      entry: {
        title: 'Temper a Card',
        body: 'Choose a card in your deck to permanently Upgrade for free.',
        sigilKey: 'forge',
        accent: '#f2c14e',
      },
    });
  }
  return items;
}

function getEventOfferingArt(opt: EventOptionDef): { src: string; toneClass: string } {
  if (opt.effectKind === 'gain_attribute_point' && opt.attribute) {
    return { src: `./art/attrs/${opt.attribute}.webp`, toneClass: 'tone-gold' };
  }
  if (opt.effectKind === 'gain_relic_curse') {
    return { src: './art/bonfire/relics.webp', toneClass: 'tone-curse' };
  }
  if (opt.effectKind === 'gain_souls_lose_hp') {
    return { src: './art/relics/blood_chalice.webp', toneClass: 'tone-blood' };
  }
  if (opt.effectKind === 'upgrade_random_card') {
    return { src: './art/bonfire/forge.webp', toneClass: 'tone-forge' };
  }
  if (opt.effectKind === 'heal_full') {
    return { src: './art/bonfire/rest.webp', toneClass: 'tone-heal' };
  }
  return { src: './art/bonfire/warp.webp', toneClass: 'tone-gold' };
}

function getEventOptionEffectLine(opt: EventOptionDef, state: GameState): { label: string; tone: string } | null {
  if (opt.effectKind === 'gain_relic_curse') {
    return { label: 'Relic  ·  Hollowing Curse', tone: 'curse' };
  }
  if (opt.effectKind === 'gain_attribute_point' && opt.attribute) {
    const meta = ATTRIBUTE_META[opt.attribute];
    return { label: `+1 ${meta.name}`, tone: 'gold' };
  }
  if (opt.effectKind === 'gain_souls_lose_hp') {
    const hpLoss = Math.max(1, Math.floor(state.maxHp * 0.2));
    const soulsReward = computeEventSoulReward(state, opt);
    return { label: `-${hpLoss} HP  ·  +${soulsReward} Souls`, tone: 'blood' };
  }
  if (opt.effectKind === 'upgrade_random_card') {
    return { label: 'Upgrade 1 Card', tone: 'gold' };
  }
  if (opt.effectKind === 'heal_full') {
    return { label: `Full HP (${state.maxHp})`, tone: 'heal' };
  }
  return null;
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
  const hoverPreview = useHoverPreview();
  const hoverPrefix = useId();

  // Brief 320ms accidental double-tap guard after an option resolves
  useEffect(() => {
    if (!evState?.resolved) {
      setCanDismiss(false);
      return;
    }
    const t = setTimeout(() => setCanDismiss(true), 320);
    return () => clearTimeout(t);
  }, [evState?.resolved]);

  useEffect(() => {
    return () => hoverPreview.hide();
  }, [hoverPreview]);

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

  // RESOLVED OUTCOME VIEW: Uses unified SpoilsStage (zero beige box!)
  if (evState.resolved) {
    const outcomeRelics: SpoilsRelicItem[] = [];
    if (gainedRelicDef) {
      let statusNote: string | undefined;
      let statusNoteGold = false;
      if (details?.relicMergeInfo) {
        if (details.relicMergeInfo.dismantledForSouls) {
          statusNote =
            gainedRelicDef.nonScalable && gainedRelicInst
              ? `+${details.relicMergeInfo.dismantledForSouls} Souls (Duplicate Salvage)`
              : `Satchel Full — Auto-Dismantled (+✦ ${details.relicMergeInfo.dismantledForSouls} Souls)`;
          statusNoteGold = true;
        } else if (details.relicMergeInfo.merged) {
          statusNote = `Merged! Lv.${details.relicMergeInfo.oldLevel} → Lv.${details.relicMergeInfo.newLevel}`;
        } else if (details.relicMergeInfo.autoEquipped) {
          statusNote = 'Auto-Equipped';
        } else {
          statusNote = 'Stored in Satchel';
        }
      }
      outcomeRelics.push({
        key: gainedRelicDef.id,
        def: gainedRelicDef,
        copies: gainedRelicInst?.copies ?? 1,
        interactive: false,
        statusNote,
        statusNoteGold,
        testId: 'event-gained-relic',
      });
    }

    const outcomeCards: SpoilsCardItem[] = [];
    if (upgradedCardInst && upgradedCardDef) {
      outcomeCards.push({
        key: `upg_${upgradedCardInst.uid}`,
        card: upgradedCardInst,
        def: upgradedCardDef,
        footerOverride: 'Upgraded!',
        playable: true,
        testId: 'event-upgraded-card',
      });
    }
    if (gainedCardInst && gainedCardDef) {
      outcomeCards.push({
        key: `gain_${gainedCardInst.uid}`,
        card: gainedCardInst,
        def: gainedCardDef,
        footerOverride: 'Added to Deck',
        playable: true,
        testId: 'event-gained-card',
      });
    }

    const hasTokens = Boolean(
      (details?.soulsDelta && details.soulsDelta !== 0) ||
        (details?.hpDelta && details.hpDelta !== 0) ||
        details?.attributeGained,
    );

    const handleAttrTokenEnter = (e: ReactMouseEvent<HTMLSpanElement>) => {
      if (!details?.attributeGained) return;
      hoverPreview.show({
        id: `${hoverPrefix}_outcome_attr`,
        rect: rectFromElement(e.currentTarget),
        items: [
          {
            kind: 'attribute',
            attr: details.attributeGained.attr,
            state,
            registry,
          },
        ],
      });
    };

    return (
      <SpoilsStage
        backdropUrl={bg}
        heading={def.title}
        subtitle={evState.outcomeText}
        tone="event"
        testId="event-outcome-box"
        tokens={
          hasTokens ? (
            <>
              {details?.soulsDelta && details.soulsDelta !== 0 && (
                <SpoilsSoulEmblem
                  amount={Math.abs(details.soulsDelta)}
                  prefix={details.soulsDelta > 0 ? '+' : '-'}
                  label="Souls"
                  negative={details.soulsDelta < 0}
                />
              )}
              {details?.hpDelta && details.hpDelta !== 0 && (
                <span className="spoils-token spoils-token-blood">
                  <BloodDropIcon size={16} style={{ color: details.hpDelta > 0 ? '#7ef0b8' : '#ff7b7b' }} />
                  {details.hpDelta > 0 ? `+${details.hpDelta}` : details.hpDelta} HP
                </span>
              )}
              {details?.attributeGained && (
                <span
                  className="spoils-token spoils-token-gold is-hoverable"
                  onMouseEnter={handleAttrTokenEnter}
                  onMouseLeave={() => hoverPreview.hide(`${hoverPrefix}_outcome_attr`)}
                >
                  <img
                    src={`./art/attrs/${details.attributeGained.attr}.webp`}
                    alt=""
                    className="spoils-token-attr-img"
                    draggable={false}
                  />
                  +1 {ATTRIBUTE_META[details.attributeGained.attr].name} ({details.attributeGained.newValue})
                </span>
              )}
            </>
          ) : undefined
        }
        relics={outcomeRelics}
        cards={outcomeCards}
        fanCards={false}
        actions={
          <RitualButton
            variant="gold"
            flanked={true}
            disabled={!canDismiss}
            onClick={onLeave}
            testId="btn-leave-event"
          >
            Continue
          </RitualButton>
        }
      />
    );
  }

  // CHOICE VIEW: Unified SpoilsStage with graphical painted shrine-offering medallions (ZERO officeware rows!)
  const ritualOptions = def.options.filter((o) => o.effectKind !== 'leave');
  const leaveOption = def.options.find((o) => o.effectKind === 'leave') ?? null;

  return (
    <SpoilsStage
      backdropUrl={bg}
      heading={def.title}
      subtitle={def.description}
      tone="event"
      testId="event-choice-stage"
      extraContent={
        <div className="event-shrine-row" data-offering-count={ritualOptions.length}>
          {ritualOptions.map((opt) => {
            const previewItems = buildEventOptionPreviewItems(opt, state, registry);
            const art = getEventOfferingArt(opt);
            const effectLine = getEventOptionEffectLine(opt, state);
            const optHoverId = `${hoverPrefix}_opt_${opt.id}`;

            const tone =
              art.toneClass === 'tone-blood'
                ? 'crimson'
                : art.toneClass === 'tone-heal'
                  ? 'emerald'
                  : art.toneClass === 'tone-curse'
                    ? 'spectral'
                    : 'gold';
            const effectTone =
              effectLine?.tone === 'blood'
                ? 'crimson'
                : effectLine?.tone === 'heal'
                  ? 'emerald'
                  : effectLine?.tone === 'curse'
                    ? 'spectral'
                    : 'gold';

            return (
              <OfferingMedallion
                key={opt.id}
                artSrc={art.src}
                title={opt.label}
                effectLabel={effectLine?.label}
                effectTone={effectTone}
                description={opt.description}
                tone={tone}
                className={art.toneClass}
                hasPreview={previewItems.length > 0}
                testId={`event-opt-${opt.id}`}
                onClick={() => {
                  hoverPreview.hide();
                  onChoose(opt.id);
                }}
                onMouseEnter={(e) => {
                  if (previewItems.length === 0) return;
                  hoverPreview.show({
                    id: optHoverId,
                    rect: rectFromElement(e.currentTarget),
                    items: previewItems,
                  });
                }}
                onMouseLeave={() => hoverPreview.hide(optHoverId)}
              />
            );
          })}
        </div>
      }
      actions={
        leaveOption ? (
          <RitualButton
            variant="ghost"
            flanked={true}
            onClick={() => {
              hoverPreview.hide();
              onChoose(leaveOption.id);
            }}
            testId={`event-opt-${leaveOption.id}`}
          >
            {leaveOption.label}
          </RitualButton>
        ) : undefined
      }
    />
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
  const bloodstainNodeName = state.bloodstain
    ? state.map.nodes[state.bloodstain.nodeId]?.name
    : undefined;

  return (
    <SpoilsStage
      backdropUrl={bg}
      heading="YOU DIED"
      subtitle={
        state.bloodstain
          ? `Your bloodstain flickers at ${bloodstainNodeName ?? 'where you fell'}.`
          : 'Minions have risen once more.'
      }
      tone="crimson"
      testId="death-screen"
      tokens={
        state.bloodstain ? (
          <EmblemBadge
            kind="bloodstain"
            value={state.bloodstain.souls}
            label="Dropped Souls"
            sublabel={bloodstainNodeName}
            testId="death-bloodstain-emblem"
          />
        ) : undefined
      }
      actions={
        <RitualButton
          variant="crimson"
          flanked={true}
          onClick={onRespawn}
          testId="btn-respawn"
        >
          Awaken at Bonfire
        </RitualButton>
      }
    />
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
    <SpoilsStage
      backdropUrl={BONFIRE_BG}
      heading="Lord of Ash Slain"
      subtitle="The Abyssal Heart has fallen silent."
      tone="gold"
      testId="victory-screen"
      tokens={
        <>
          <EmblemBadge kind="souls" value={state.stats.soulsEarned} label="Souls Earned" />
          <EmblemBadge kind="level" value={`Lv.${state.level}`} label="Vessel Rank" />
          <EmblemBadge kind="wins" value={state.stats.battlesWon} label="Battles Won" />
        </>
      }
      actions={
        <div className="victory-actions-row">
          <RitualButton
            variant="gold"
            flanked={true}
            onClick={onStartNgPlus}
            testId="btn-ng-plus"
          >
            NG+{state.ngPlus + 1}
          </RitualButton>
          <RitualButton variant="ghost" onClick={onContinueMap}>
            Explore World
          </RitualButton>
        </div>
      }
    />
  );
}

export function DeckChoiceModal({
  state,
  choice,
  registry,
  onConfirm,
}: {
  state: GameState;
  choice: PendingDeckChoice;
  registry: ContentRegistry;
  onConfirm: (selectedUids: string[]) => void;
}) {
  const [selected, setSelected] = useState<string[]>([]);

  useEffect(() => {
    setSelected([]);
  }, [choice.kind, choice.relicDefId, choice.title, choice.candidateUids.join(',')]);

  const candidateSet = new Set(choice.candidateUids);
  const candidates = state.deck.filter((c) => candidateSet.has(c.uid));

  const toggleCard = (uid: string) => {
    setSelected((prev) => {
      if (prev.includes(uid)) {
        return prev.filter((id) => id !== uid);
      }
      if (choice.maxSelect === 1) {
        return [uid];
      }
      if (prev.length >= choice.maxSelect) {
        return [...prev.slice(1), uid];
      }
      return [...prev, uid];
    });
  };

  const canConfirm =
    selected.length >= choice.minSelect && selected.length <= choice.maxSelect;
  const isDestructive = choice.kind === 'remove_cards';

  const confirmText = (() => {
    const n = selected.length;
    if (choice.allowZero && n === 0) return 'Skip';
    if (n < choice.minSelect) {
      const rem = choice.minSelect - n;
      return `Pick ${rem} more`;
    }
    if (choice.maxSelect > 1) {
      return `${choice.confirmLabel} (${n}/${choice.maxSelect})`;
    }
    return choice.confirmLabel;
  })();

  return (
    <OverlayStage
      onClose={() => {
        if (choice.allowZero) onConfirm([]);
      }}
      maxWidth={980}
      stageClassName="grimoire-spread-stage deck-choice-stage"
      testId="deck-choice-modal"
    >
      <div className="deck-choice-header">
        {choice.relicDefId && (
          <RelicArtIcon
            defId={choice.relicDefId}
            size={54}
            className="deck-choice-relic-icon"
          />
        )}
        <div className="forge-ritual-heading deck-choice-title">
          {choice.title}
        </div>
        <div className="hearth-whisper deck-choice-subtitle">
          {choice.subtitle}
        </div>
      </div>

      <div className="grimoire-spread-cards deck-choice-cards">
        {candidates.length === 0 ? (
          <div className="grimoire-empty-whisper">No eligible cards in your deck.</div>
        ) : (
          <div className="cards-grid deck-choice-grid">
            {candidates.map((card) => {
              const def = registry.cards[card.defId];
              if (!def) return null;
              const isPicked = selected.includes(card.uid);
              return (
                <div
                  key={card.uid}
                  className={`deck-choice-card-slot ${isPicked ? 'picked' : ''} ${
                    isDestructive ? 'kind-exhaust' : ''
                  }`}
                  data-testid={`deck-choice-card-${card.uid}`}
                  onDoubleClick={() => {
                    if (choice.maxSelect === 1 && choice.minSelect <= 1) {
                      onConfirm([card.uid]);
                    }
                  }}
                >
                  <CardView
                    card={card}
                    def={def}
                    playable={true}
                    selected={isPicked}
                    onClick={() => toggleCard(card.uid)}
                  />
                </div>
              );
            })}
          </div>
        )}
      </div>

      <div className="forge-ritual-actions deck-choice-actions">
        <RitualButton
          variant={isDestructive && selected.length > 0 ? 'crimson' : 'gold'}
          flanked={true}
          disabled={!canConfirm}
          onClick={() => onConfirm(selected)}
          testId="btn-deck-choice-confirm"
        >
          {confirmText}
        </RitualButton>
      </div>
    </OverlayStage>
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
    <OverlayStage
      onClose={onClose}
      maxWidth={960}
      stageClassName="grimoire-spread-stage"
      testId="pile-modal"
    >
      <div className="forge-ritual-heading">{title}</div>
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
      <div className="forge-ritual-actions">
        <RitualButton variant="ghost" onClick={onClose} testId="btn-close-pile">
          Close
        </RitualButton>
      </div>
    </OverlayStage>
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
  const keywordEntries =
    entry.keywords && entry.keywords.length > 0
      ? entry.keywords
      : entry.relicId
        ? getTextKeywords(entry.body, 5)
        : [];
  return (
    <OverlayStage
      onClose={onClose}
      frameless={true}
      backdropClassName="lore-slip-backdrop"
    >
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
          {entry.enemyMeta && (
            <div className="lore-enemy-meta" data-testid="inspect-enemy-meta">
              <span className={`lore-enemy-tier tier-${entry.enemyMeta.tier}`}>
                {entry.enemyMeta.tier === 'boss'
                  ? 'Boss'
                  : entry.enemyMeta.tier === 'elite'
                    ? 'Elite'
                    : 'Enemy'}
              </span>
              <span className="lore-enemy-hp">
                HP {entry.enemyMeta.hp}/{entry.enemyMeta.maxHp}
              </span>
              {entry.enemyMeta.block > 0 && (
                <span className="lore-enemy-block">Block {entry.enemyMeta.block}</span>
              )}
            </div>
          )}
          <div className="lore-artifact-slash" aria-hidden="true" />
          <p className="lore-artifact-body">{entry.body}</p>
          {keywordEntries.length > 0 && (
            <div className="lore-enemy-statuses" data-testid="inspect-keywords">
              {keywordEntries.map((kw) => (
                <div key={kw.title} className="lore-enemy-status-row">
                  <span
                    className="lore-enemy-status-tag"
                    style={kw.accent ? { color: kw.accent, borderColor: `${kw.accent}66` } : undefined}
                  >
                    {kw.title}
                  </span>
                  <span className="lore-enemy-status-desc">{kw.body}</span>
                </div>
              ))}
            </div>
          )}
          {entry.enemyStatuses && entry.enemyStatuses.length > 0 && (
            <div className="lore-enemy-statuses" data-testid="inspect-enemy-statuses">
              {entry.enemyStatuses.map((st) => (
                <div key={st.id} className="lore-enemy-status-row">
                  <span
                    className="lore-enemy-status-tag"
                    style={st.accent ? { color: st.accent, borderColor: `${st.accent}66` } : undefined}
                  >
                    {st.title} {st.stacks}
                  </span>
                  <span className="lore-enemy-status-desc">{st.body}</span>
                </div>
              ))}
            </div>
          )}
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
    </OverlayStage>
  );
}
