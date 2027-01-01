import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { FlatList, InteractionManager, ScrollView, Text, TouchableOpacity, View } from 'react-native';
import { PostcardView } from '../../components/PostcardView';
import { SurfaceCard } from '../../components/ui';
import { useDialog } from '../../dialogs/DialogHost';
import { PostcardComposerDialog, PostcardViewerDialog } from '../../dialogs/PostcardDialogs';
import { t3 } from '../../i18n';
import { usePostcardOverlay } from '../../services/postcardService';
import { COLORS, formatRelativeTime, styles } from '../../theme';
import type { GachaSkin, PawPartyState, PostcardData } from '../../types';

interface PostcardsPaneProps {
  state: PawPartyState;
  allUnlockedSkins: GachaSkin[];
  combinedPostcards: { card: PostcardData; inTransit: boolean }[];
}

type InventoryFilter = 'all' | 'souvenir' | 'created' | 'friends';

export function PostcardsPane({ state, allUnlockedSkins, combinedPostcards }: PostcardsPaneProps) {
  const lang = state.language;
  const isZh = lang === 'zh';
  const dialog = useDialog();
  const [filter, setFilter] = useState<InventoryFilter>('all');
  const myUid = state.profile.userId;
  const postcardOverlay = usePostcardOverlay(state);
  // Physical-card model: inventory only shows cards you currently own (sent/in-transit & optimistically deleted cards have left your hand)
  const ownedPostcards = useMemo(
    () => combinedPostcards.filter(x => !x.inTransit && !postcardOverlay.hiddenIds.has(x.card.id)),
    [combinedPostcards, postcardOverlay],
  );

  const counts = useMemo(() => {
    let souvenir = 0;
    let created = 0;
    let friends = 0;
    for (const { card } of ownedPostcards) {
      if (card.isSouvenir) souvenir += 1;
      else if (card.fromUserId === myUid) created += 1;
      else friends += 1;
    }
    return { all: ownedPostcards.length, souvenir, created, friends };
  }, [ownedPostcards, myUid]);

  const visiblePostcards = useMemo(() => {
    if (filter === 'all') return ownedPostcards;
    return ownedPostcards.filter(({ card }) => {
      if (filter === 'souvenir') return card.isSouvenir;
      if (filter === 'created') return !card.isSouvenir && card.fromUserId === myUid;
      return !card.isSouvenir && card.fromUserId !== myUid;
    });
  }, [ownedPostcards, filter, myUid]);

  // Progressive first-mount hydration: render top 3 postcards immediately, then hydrate rest in background
  const [renderLimit, setRenderLimit] = useState<number>(3);
  useEffect(() => {
    let cancelled = false;
    let t1: ReturnType<typeof setTimeout> | null = null;
    let t2: ReturnType<typeof setTimeout> | null = null;
    const task = InteractionManager.runAfterInteractions(() => {
      if (cancelled) return;
      t1 = setTimeout(() => {
        if (cancelled) return;
        setRenderLimit(10);
        t2 = setTimeout(() => {
          if (!cancelled) setRenderLimit(Number.MAX_SAFE_INTEGER);
        }, 140);
      }, 90);
    });
    return () => {
      cancelled = true;
      task.cancel();
      if (t1) clearTimeout(t1);
      if (t2) clearTimeout(t2);
    };
  }, []);

  const displayedPostcards = useMemo(
    () =>
      renderLimit >= visiblePostcards.length
        ? visiblePostcards
        : visiblePostcards.slice(0, renderLimit),
    [visiblePostcards, renderLimit],
  );

  const filterChips: { id: InventoryFilter; label: string; count: number }[] = [
    { id: 'all', label: t3(lang, 'All', '全部', '전체'), count: counts.all },
    { id: 'souvenir', label: t3(lang, '⭐ 5♥ Pets', '⭐ 5♥ 寵物', '⭐ 5♥ 펫'), count: counts.souvenir },
    { id: 'created', label: t3(lang, '🎨 Created', '🎨 自製', '🎨 만든 엽서'), count: counts.created },
    { id: 'friends', label: t3(lang, '✉️ Friends', '✉️ 好友', '✉️ 친구'), count: counts.friends },
  ];

  const renderPostcardItem = useCallback(
    ({ item: { card: pc, inTransit } }: { item: { card: PostcardData; inTransit: boolean } }) => {
      const isPinned = postcardOverlay.isPinned(pc.id);
      return (
        <SurfaceCard
          style={{ marginBottom: 10 }}
          onPress={() =>
            dialog.openDialog({
              id: `postcard_view_${pc.id}`,
              render: (close, live) => (
                <PostcardViewerDialog card={pc} state={live ?? state} onClose={close} />
              ),
            })
          }
        >
          <View style={styles.rowBetween}>
            <Text style={styles.playerName} numberOfLines={1}>
              {inTransit
                ? t3(
                    lang,
                    `✈️ In transit to ${pc.toDisplayName}`,
                    `✈️ 寄送中給 ${pc.toDisplayName}`,
                    `✈️ ${pc.toDisplayName}님께 배송 중`,
                  )
                : pc.isSouvenir
                  ? t3(lang, '⭐ 5♥ Souvenir', '⭐ 5♥ 專屬紀念', '⭐ 5♥ 기념 엽서')
                  : pc.fromUserId === myUid
                    ? t3(lang, '🎨 Created by Me', '🎨 我的創作', '🎨 내가 만든 엽서')
                    : `✉️ ${pc.fromDisplayName}`}
              {isPinned ? ' 📌' : ''}
            </Text>
            <Text style={styles.rawStepsText}>{formatRelativeTime(pc.createdAtMs, lang)}</Text>
          </View>
          <PostcardView postcard={pc} mode="card" isZh={isZh} />
        </SurfaceCard>
      );
    },
    [state, lang, isZh, myUid, dialog, postcardOverlay],
  );

  return (
    <FlatList
      data={displayedPostcards}
      keyExtractor={item => item.card.id}
      renderItem={renderPostcardItem}
      contentContainerStyle={[styles.pad, { paddingBottom: 68 }]}
      initialNumToRender={3}
      maxToRenderPerBatch={2}
      updateCellsBatchingPeriod={50}
      windowSize={4}
      removeClippedSubviews
      ListHeaderComponent={
        <View>
          <View style={[styles.rowBetween, { marginBottom: 8 }]}>
            <Text style={styles.mutedText}>
              {t3(
                lang,
                `${ownedPostcards.length} remaining · Tap any to send`,
                `剩餘 ${ownedPostcards.length} 張 · 點擊可直接寄給好友`,
                `보유 ${ownedPostcards.length}장 · 탭해서 친구에게 보내기`,
              )}
            </Text>
            <TouchableOpacity
              style={styles.smallPrimaryBtn}
              onPress={() =>
                dialog.openDialog({
                  id: 'postcard_composer',
                  render: (close, live) => (
                    <PostcardComposerDialog
                      state={live ?? state}
                      allUnlockedSkins={allUnlockedSkins}
                      mode="inventory"
                      onClose={close}
                    />
                  ),
                })
              }
            >
              <Text style={styles.primaryBtnText}>
                ✨ {t3(lang, 'Create', '製作', '만들기')}
              </Text>
            </TouchableOpacity>
          </View>

          {/* Postcard Inventory filter bar */}
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            style={{ marginBottom: 10 }}
            contentContainerStyle={{ gap: 6 }}
          >
            {filterChips.map(ch => {
              const active = filter === ch.id;
              return (
                <TouchableOpacity
                  key={ch.id}
                  style={[
                    styles.actionPill,
                    { backgroundColor: active ? COLORS.coral : COLORS.cardSolid, borderWidth: 1, borderColor: active ? COLORS.coral : COLORS.border },
                  ]}
                  onPress={() => setFilter(ch.id)}
                >
                  <Text style={[styles.actionPillText, { color: active ? '#FFF' : COLORS.muted }]}>
                    {ch.label} ({ch.count})
                  </Text>
                </TouchableOpacity>
              );
            })}
          </ScrollView>
        </View>
      }
      ListEmptyComponent={
        <SurfaceCard style={{ alignItems: 'center', paddingVertical: 24 }}>
          <Text style={{ fontSize: 28 }}>✉️</Text>
          <Text style={[styles.mutedText, { textAlign: 'center', marginTop: 6 }]}>
            {filter === 'all'
              ? t3(
                  lang,
                  'No postcards yet! Raise a pet to 5♥ or create one to send to a friend.',
                  '還沒有明信片！把寵物養到 5♥ 或製作一張明信片寄給好友吧。',
                  '아직 엽서가 없어요! 펫을 5♥까지 키우거나 친구에게 엽서를 만들어 보세요.',
                )
              : t3(
                  lang,
                  'No postcards in this category yet.',
                  '這個分類目前還沒有明信片喔。',
                  '이 분류에는 아직 엽서가 없어요.',
                )}
          </Text>
        </SurfaceCard>
      }
    />
  );
}
