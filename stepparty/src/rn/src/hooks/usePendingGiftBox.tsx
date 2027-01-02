import React, { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { AppDialog } from '../components/AppDialog';
import { PetSprite } from '../components/PetSprite';
import { useDialog } from '../dialogs/DialogHost';
import { foodDisplayName, t3 } from '../i18n';
import { useNotify } from '../notifications/NotificationCenter';
import { PlatformBridge } from '../platformBridge';
import { useIsOffline } from '../services/connectivityService';
import {
  claimPendingGift,
  fetchPendingGift,
  type PendingGiftDoc,
  type PendingGiftPet,
} from '../services/giftBoxService';
import { COLORS, RARITY_THEME } from '../theme';
import type { PawPartyState } from '../types';
import { onAppResume } from '../utils/appLifecycle';

const DIALOG_ID = 'pending_gift_box_dialog';
const MIN_CHECK_INTERVAL_MS = 25_000;

function pickLocalized(lang: string, en?: string, zh?: string, ko?: string): string {
  if (lang === 'zh') return (zh || en || ko || '').trim();
  if (lang === 'ko') return (ko || en || zh || '').trim();
  return (en || zh || ko || '').trim();
}

function rarityLabel(lang: string, rarity: PendingGiftPet['rarity']): string {
  switch (rarity) {
    case 'legend':
      return t3(lang, '★★★ LEGENDARY', '★★★ 傳說', '★★★ 전설');
    case 'epic':
      return t3(lang, '★★ EPIC', '★★ 史詩', '★★ 에픽');
    case 'rare':
      return t3(lang, '★ RARE', '★ 稀有', '★ 레어');
    default:
      return t3(lang, 'COMMON', '普通', '일반');
  }
}

function PendingGiftDialogContent({
  uid,
  gift,
  lang,
  foodCatalog,
  claimingRef,
  onClose,
  onClaimed,
}: {
  uid: string;
  gift: PendingGiftDoc;
  lang: PawPartyState['language'];
  foodCatalog: PawPartyState['foodCatalog'];
  claimingRef: React.MutableRefObject<boolean>;
  onClose: () => void;
  onClaimed: () => void;
}) {
  const notify = useNotify();
  const [claiming, setClaiming] = useState(false);
  const mountedRef = useRef(true);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      claimingRef.current = false;
    };
  }, [claimingRef]);

  const title =
    pickLocalized(lang, gift.titleEn, gift.titleZh, gift.titleKo) ||
    t3(lang, 'Special Gift!', '特別禮物！', '특별 선물!');
  const subtitle =
    pickLocalized(lang, gift.subtitleEn, gift.subtitleZh, gift.subtitleKo) || undefined;
  const body = pickLocalized(lang, gift.bodyEn, gift.bodyZh, gift.bodyKo);
  const cta =
    pickLocalized(lang, gift.ctaEn, gift.ctaZh, gift.ctaKo) ||
    t3(lang, 'Accept Gift 🎁', '收下禮物 🎁', '선물 받기 🎁');
  const icon = (gift.icon ?? '').trim() || '🎁';
  const pets = gift.pets ?? [];
  const snackEntries = gift.snacks ? Object.entries(gift.snacks).filter(([, qty]) => qty > 0) : [];

  const handleAccept = async () => {
    if (claimingRef.current) return;
    claimingRef.current = true;
    setClaiming(true);
    try {
      const res = await claimPendingGift(uid, gift);
      if (!mountedRef.current) return;
      if (!res.ok) {
        notify.toast(
          res.error === 'Offline'
            ? t3(lang, '⚠️ Offline — reconnect to accept gift', '⚠️ 目前離線，連線後即可領取禮物', '⚠️ 오프라인 상태예요. 연결 후 다시 시도해 주세요')
            : t3(lang, '⚠️ Failed to claim gift, please try again', '⚠️ 領取失敗，請稍後再試', '⚠️ 선물 수령에 실패했어요'),
        );
        claimingRef.current = false;
        setClaiming(false);
        return;
      }
      notify.toast(
        pets.length > 0
          ? t3(
              lang,
              `🎉 Accepted! ${pets.length} new pet${pets.length > 1 ? 's' : ''} joined your collection!`,
              `🎉 已收下！${pets.length} 隻新寵物已加入收藏！`,
              `🎉 선물 수령 완료! 새 펫 ${pets.length}마리가 합류했어요!`,
            )
          : t3(lang, '🎉 Gift accepted!', '🎉 已收下禮物！', '🎉 선물을 받았어요!'),
      );
      onClaimed();
    } catch {
      if (mountedRef.current) {
        claimingRef.current = false;
        setClaiming(false);
      }
    }
  };

  return (
    <AppDialog
      icon={icon}
      title={title}
      subtitle={subtitle}
      dismissible={!claiming}
      onClose={onClose}
      centerBody
      footer={
        <TouchableOpacity
          activeOpacity={0.85}
          disabled={claiming}
          style={[styles.ctaBtn, { backgroundColor: COLORS.coral, opacity: claiming ? 0.7 : 1 }]}
          onPress={handleAccept}
        >
          {claiming ? (
            <ActivityIndicator size="small" color="#FFFFFF" />
          ) : (
            <Text style={styles.ctaText}>{cta}</Text>
          )}
        </TouchableOpacity>
      }
    >
      {Boolean(body) && (
        <Text style={[styles.bodyText, { color: COLORS.espresso }]}>{body}</Text>
      )}
      {pets.length > 0 && (
        <View style={styles.petGrid}>
          {pets.map(pet => {
            const rt = RARITY_THEME[pet.rarity] ?? RARITY_THEME.rare;
            const petName = pickLocalized(lang, pet.nameEn, pet.nameZh, pet.nameKo) || pet.id;
            return (
              <View
                key={pet.id}
                style={[
                  styles.petCard,
                  {
                    backgroundColor: rt.bg,
                    borderColor: rt.border,
                  },
                ]}
              >
                <PetSprite
                  avatarType="preset"
                  avatarId={pet.id}
                  frame1Url={pet.frame1Url}
                  frame2Url={pet.frame2Url}
                  size={84}
                  animate
                  rarity={pet.rarity}
                />
                <Text style={[styles.petName, { color: rt.text }]} numberOfLines={2}>
                  {petName}
                </Text>
                <View style={[styles.rarityPill, { backgroundColor: rt.border }]}>
                  <Text style={styles.rarityText}>{rarityLabel(lang, pet.rarity)}</Text>
                </View>
              </View>
            );
          })}
        </View>
      )}
      {Boolean(gift.bonusTickets && gift.bonusTickets > 0) && (
        <View style={styles.bonusPill}>
          <Text style={styles.bonusText}>
            🎟️ {t3(lang, `+${gift.bonusTickets} Bonus Ticket${gift.bonusTickets! > 1 ? 's' : ''}`, `+${gift.bonusTickets} 張免費扭蛋券`, `+${gift.bonusTickets} 보너스 티켓`)}
          </Text>
        </View>
      )}
      {snackEntries.length > 0 && (
        <View style={styles.snackRow}>
          {snackEntries.map(([foodId, qty]) => {
            const item = foodCatalog.find(f => f.id === foodId);
            const label = item ? `${item.emoji} ${foodDisplayName(lang, item)}` : `🍪 ${foodId}`;
            return (
              <View key={foodId} style={styles.bonusPill}>
                <Text style={styles.bonusText}>{`${label} ×${qty}`}</Text>
              </View>
            );
          })}
        </View>
      )}
    </AppDialog>
  );
}

/**
 * Checks Firestore `users/${uid}/gacha/pendingGift` on launch, resume, and reconnect.
 * Shows an interactive Gift Box dialog with animated pet previews and an "Accept Gift" button.
 */
export function usePendingGiftBox(
  state: PawPartyState | null,
  onNavigateTab?: (tabIndex: number) => void,
) {
  const dialog = useDialog();
  const dialogRef = useRef(dialog);
  dialogRef.current = dialog;

  const isOffline = useIsOffline();
  const uid = (state?.profile?.userId ?? '').trim();
  const isReady = Boolean(state?.initialized && state?.profile?.setupComplete && uid);
  const lang = state?.language ?? 'en';

  const lastCheckedRef = useRef<number>(0);
  const dismissedThisSessionRef = useRef<string | null>(null);
  const fetchGenRef = useRef<number>(0);
  const activeFetchGenRef = useRef<number>(0);
  const activeUidRef = useRef<string>('');
  const langRef = useRef<PawPartyState['language']>(lang);
  langRef.current = lang;
  const foodCatalogRef = useRef<PawPartyState['foodCatalog']>(state?.foodCatalog ?? []);
  foodCatalogRef.current = state?.foodCatalog ?? [];
  const navRef = useRef(onNavigateTab);
  navRef.current = onNavigateTab;

  // Reset per-user session state and close any open gift dialog on sign-out or account switch
  useEffect(() => {
    if (uid !== activeUidRef.current) {
      activeUidRef.current = uid;
      lastCheckedRef.current = 0;
      dismissedThisSessionRef.current = null;
      fetchGenRef.current += 1;
      activeFetchGenRef.current = 0;
      dialogRef.current.closeDialog(DIALOG_ID);
    }
  }, [uid]);

  useEffect(() => {
    if (!isReady || isOffline || !PlatformBridge.isAvailable()) return;

    let cancelled = false;

    const checkGift = async (force: boolean) => {
      if (cancelled || activeFetchGenRef.current !== 0) return;
      if (dialogRef.current.hasDialog(DIALOG_ID)) return;
      const now = Date.now();
      if (!force && now - lastCheckedRef.current < MIN_CHECK_INTERVAL_MS) return;
      lastCheckedRef.current = now;
      const gen = ++fetchGenRef.current;
      activeFetchGenRef.current = gen;
      try {
        const gift = await fetchPendingGift(uid);
        if (cancelled || fetchGenRef.current !== gen || activeUidRef.current !== uid) return;
        if (!gift || dismissedThisSessionRef.current === gift.id) return;
        if (dialogRef.current.hasDialog(DIALOG_ID)) return;

        const claimingRef: React.MutableRefObject<boolean> = { current: false };
        dialogRef.current.openDialog({
          id: DIALOG_ID,
          dismissible: () => !claimingRef.current,
          onDismiss: () => {
            dismissedThisSessionRef.current = gift.id;
          },
          render: close => (
            <PendingGiftDialogContent
              uid={uid}
              gift={gift}
              lang={langRef.current}
              foodCatalog={foodCatalogRef.current}
              claimingRef={claimingRef}
              onClose={close}
              onClaimed={() => {
                dismissedThisSessionRef.current = gift.id;
                close();
                if ((gift.pets?.length ?? 0) > 0) {
                  navRef.current?.(1); // Jump to Pets tab to admire the new pets
                }
              }}
            />
          ),
        });
      } catch {
        // Silent fail — never interrupt gameplay
      } finally {
        if (activeFetchGenRef.current === gen) {
          activeFetchGenRef.current = 0;
        }
      }
    };

    checkGift(true);

    const unsubResume = onAppResume(() => {
      checkGift(false);
    });

    return () => {
      cancelled = true;
      fetchGenRef.current += 1;
      activeFetchGenRef.current = 0;
      unsubResume();
    };
  }, [uid, isReady, isOffline]);
}

const styles = StyleSheet.create({
  bodyText: {
    fontSize: 14,
    lineHeight: 20,
    textAlign: 'center',
    marginBottom: 12,
  },
  petGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'center',
    gap: 10,
    marginVertical: 4,
  },
  petCard: {
    width: 132,
    paddingVertical: 10,
    paddingHorizontal: 8,
    borderRadius: 18,
    borderWidth: 2,
    alignItems: 'center',
  },
  petName: {
    fontSize: 13,
    fontWeight: '800',
    textAlign: 'center',
    marginTop: 6,
  },
  rarityPill: {
    marginTop: 5,
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 999,
  },
  rarityText: {
    fontSize: 10,
    fontWeight: '800',
    color: '#FFFFFF',
    letterSpacing: 0.3,
  },
  snackRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'center',
    gap: 6,
  },
  bonusPill: {
    marginTop: 10,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 999,
    backgroundColor: '#FFF7E0',
    borderWidth: 1,
    borderColor: '#E8B931',
  },
  bonusText: {
    fontSize: 13,
    fontWeight: '800',
    color: '#7A5400',
  },
  ctaBtn: {
    width: '100%',
    paddingVertical: 13,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
  },
  ctaText: {
    color: '#FFFFFF',
    fontSize: 16,
    fontWeight: '800',
  },
});
