import React, { useEffect, useRef, useState } from 'react';
import { Animated, ScrollView, Text, TouchableOpacity, View } from 'react-native';
import { AppDialog } from '../components/AppDialog';
import { PetSprite } from '../components/PetSprite';
import { useTapAnimationQueue } from '../hooks/useTapAnimationQueue';
import { foodDisplayName, petDisplayName, t3 } from '../i18n';
import { PawPartyBridge } from '../nativeBridge';
import { useNotify } from '../notifications/NotificationCenter';
import { PlatformBridge } from '../platformBridge';
import { MAX_AWAKENING_LEVEL, PetAwakeningStore, usePetAwakeningVersion } from '../services/petAwakeningStore';
import {
  feedPetUnified,
  flushPendingPokes,
  getEffectiveFoodCount,
  getEffectivePetHeart,
  pokePetUnified,
  usePetCareVersion,
} from '../services/petCareStore';
import { ProfileStore, useEffectiveSquad } from '../services/profileStore';
import { COLORS, RARITY_THEME, styles } from '../theme';
import type { GachaSkin, PawPartyState } from '../types';
import { computeEffectivePetBoostPercent, formatSignedPct, MAX_HEARTS } from '../utils/petBoost';

interface PetCareDialogProps {
  pet: GachaSkin;
  state: PawPartyState;
  onClose: () => void;
}

/**
 * Standalone Pet Care dialog — identical behavior & styling from Party or Pets.
 * Supports 1..3 walking squad management (Join/Leave Squad + Set as Lead).
 */
export function PetCareDialog({ pet, state, onClose }: PetCareDialogProps) {
  const lang = state.language;
  const isZh = lang === 'zh';
  const notify = useNotify();
  const pokeScale = useRef(new Animated.Value(1)).current;
  const popOpacity = useRef(new Animated.Value(0)).current;
  const popTranslateY = useRef(new Animated.Value(0)).current;
  const lastHapticMsRef = useRef(0);
  const lastToastMsRef = useRef(0);
  const [popText, setPopText] = useState<string>('');
  const [selectedFoodId, setSelectedFoodId] = useState<string | null>(null);
  usePetCareVersion();
  usePetAwakeningVersion();
  const perks = PetAwakeningStore.getPerks(pet.id);
  const isStarterPet = pet.seasonId === 'starter';

  const ph = getEffectivePetHeart(state, pet.id, {
    isStarter: pet.seasonId === 'starter',
    rarity: pet.rarity,
  });
  const hearts = ph.hearts;
  const inBanner = ph.inCurrentBanner;
  const baseBoost = ph.boostPercent;
  const { squad, leadAvatarId } = useEffectiveSquad(state);
  const inSquad = squad.includes(pet.id);
  const isLead = leadAvatarId === pet.id;
  const effectiveBoost = isLead && baseBoost > 0 ? Math.round(baseBoost * 1.5) : baseBoost;
  const squadFull = squad.length >= 3;
  const displayName = petDisplayName(lang, pet);

  const rt = RARITY_THEME[pet.rarity] ?? RARITY_THEME.common;
  const rarityLabel =
    pet.rarity === 'legend'
      ? t3(lang, rt.labelEn, rt.labelZh, '전설')
      : pet.rarity === 'epic'
        ? t3(lang, rt.labelEn, rt.labelZh, '에픽')
        : pet.rarity === 'rare'
          ? t3(lang, rt.labelEn, rt.labelZh, '희귀')
          : t3(lang, rt.labelEn, rt.labelZh, '일반');
  const ownedSnacks = state.foodCatalog.filter(f => getEffectiveFoodCount(state, f.id) > 0);
  // Guard against floating-point values like 4.996 displaying "5.00" with only 4 filled hearts
  const displayHearts = hearts >= 4.995 ? 5.0 : hearts;
  const fullHearts = Math.min(5, Math.floor(displayHearts + 1e-6));
  const isMaxHearts = displayHearts >= 5.0;
  const heartIcons = '♥'.repeat(fullHearts) + '♡'.repeat(Math.max(0, 5 - fullHearts));
  const currentHeartFrac = isMaxHearts ? 1 : Math.max(0, Math.min(1, displayHearts - fullHearts));

  const selectedSnack = ownedSnacks.find(f => f.id === selectedFoodId) ?? null;
  useEffect(() => {
    if (selectedFoodId && !ownedSnacks.some(f => f.id === selectedFoodId)) {
      setSelectedFoodId(null);
    }
  }, [selectedFoodId, ownedSnacks.length]);

  const { enqueue: triggerBounce, stopAll: stopCheerAnimation } = useTapAnimationQueue<string | undefined>({
    idleStopMs: 200,
    maxQueue: 4,
    runStep: (floatingLabel, onComplete) => {
      pokeScale.setValue(0.88);
      const bounce = Animated.timing(pokeScale, {
        toValue: 1,
        duration: 120,
        useNativeDriver: true,
      });
      bounce.start(({ finished }) => {
        if (finished) onComplete();
      });

      let pop: Animated.CompositeAnimation | null = null;
      if (floatingLabel) {
        setPopText(floatingLabel);
        popOpacity.setValue(1);
        popTranslateY.setValue(0);
        pop = Animated.parallel([
          Animated.timing(popTranslateY, {
            toValue: -22,
            duration: 165,
            useNativeDriver: true,
          }),
          Animated.timing(popOpacity, {
            toValue: 0,
            duration: 165,
            useNativeDriver: true,
          }),
        ]);
        pop.start();
      }
      return { primary: bounce, secondary: pop };
    },
    onReset: isMounted => {
      pokeScale.setValue(1);
      popOpacity.setValue(0);
      popTranslateY.setValue(0);
      if (isMounted) setPopText('');
    },
  });

  useEffect(() => {
    return () => {
      flushPendingPokes(pet.id);
    };
  }, [pet.id]);

  const handleClose = () => {
    stopCheerAnimation();
    onClose();
  };

  return (
    <AppDialog
      icon="🐾"
      title={displayName}
      subtitle={`${rarityLabel} ${pet.stars}`.trim()}
      onClose={handleClose}
      centerBody
      footer={
        <View style={{ gap: 8 }}>
          <View style={[styles.rowBetween, { gap: 8 }]}>
            <TouchableOpacity
              disabled={(!inSquad && squadFull) || (inSquad && squad.length <= 1)}
              style={[
                inSquad ? styles.outlineBtn : styles.primaryBtn,
                { flex: 1 },
                ((!inSquad && squadFull) || (inSquad && squad.length <= 1)) && styles.disabledBtn,
              ]}
              onPress={() => {
                const { nextSquad, joined } = ProfileStore.toggleWalkSquadPet(state, pet.id);
                notify.toast(
                  joined
                    ? t3(lang, `🐾 Joined Walk Squad (${nextSquad.length}/3)!`, `🐾 已加入散步小隊 (${nextSquad.length}/3)！`, `🐾 산책 팀에 합류 (${nextSquad.length}/3)!`)
                    : t3(lang, `Removed from Walk Squad`, `已移出散步小隊`, `산책 팀에서 제외했어요`),
                );
              }}
            >
              <Text style={inSquad ? styles.outlineBtnText : styles.primaryBtnText}>
                {inSquad
                  ? t3(lang, `Leave Squad (${squad.length}/3)`, `移出小隊 (${squad.length}/3)`, `팀 제외 (${squad.length}/3)`)
                  : squadFull
                    ? t3(lang, `Squad Full (3/3)`, `小隊已滿 (3/3)`, `팀 가득 참 (3/3)`)
                    : t3(lang, `+ Walk Together (${squad.length}/3)`, `+ 加入散步小隊 (${squad.length}/3)`, `+ 함께 걷기 (${squad.length}/3)`)}
              </Text>
            </TouchableOpacity>

            <TouchableOpacity
              disabled={isLead}
              style={[styles.primaryBtn, { flex: 1 }, isLead && styles.disabledBtn]}
              onPress={() => {
                ProfileStore.setLeadPet(state, {
                  avatarId: pet.id,
                  avatarFrame1Url: pet.frame1Url,
                  avatarFrame2Url: pet.frame2Url,
                  displayLabel: displayName,
                });
                notify.toast(
                  t3(lang, `👑 ${displayName} is now Lead Pet (×1.5 boost)!`, `👑 已設 ${displayName} 為主寵物（×1.5 倍加成）！`, `👑 ${displayName}을(를) 대표 펫으로 설정 (×1.5 배)!`),
                );
                onClose();
              }}
            >
              <Text style={styles.primaryBtnText}>
                {isLead
                  ? t3(lang, '👑 Lead Pet', '👑 目前主寵物', '👑 대표 펫')
                  : t3(lang, '👑 Set as Lead', '👑 設為主寵物', '👑 대표 펫 설정')}
              </Text>
            </TouchableOpacity>
          </View>
        </View>
      }
    >
      <Text
        style={[
          styles.mutedText,
          {
            marginTop: 0,
            color: effectiveBoost > 0 ? '#157A5C' : effectiveBoost < 0 ? '#C0392B' : COLORS.muted,
            fontWeight: '700',
          },
        ]}
      >
        {t3(lang, 'Pet Boost', '單隻步數加成', '펫 부스트')}: {effectiveBoost > 0 ? `+${effectiveBoost}%` : `${effectiveBoost}%`}
        {isLead && baseBoost > 0
          ? t3(lang, ' (👑 Lead ×1.5)', ' (👑 主寵物 ×1.5)', ' (👑 대표 ×1.5)')
          : ''}
        {ph?.inCurrentBanner
          ? t3(lang, ' (incl. Featured +5% 🔥)', ' (含當期 +5% 🔥)', ' (이번 배너 +5% 🔥)')
          : ''}
      </Text>

      <TouchableOpacity
        style={{ marginVertical: 10, alignItems: 'center' }}
        activeOpacity={0.85}
        onPress={() => {
          const res = pokePetUnified(state, pet.id, { isStarter: pet.seasonId === 'starter' });
          if (res.isMax && res.gained <= 0) {
            stopCheerAnimation();
            return;
          }
          if (res.gained <= 0 && res.hitDailyCap) {
            stopCheerAnimation();
            notify.toast(
              t3(
                lang,
                '💤 Daily poke cap reached — walk or feed snacks to grow hearts!',
                '💤 今日互動愛心已達上限 — 帶去散步或餵點心繼續升心！',
                '💤 오늘 쓰다듬기 한도에 도달했어요 — 산책하거나 간식을 주세요!',
              ),
              'info',
              2000,
            );
            return;
          }
          if (res.isMax || res.hitDailyCap) {
            stopCheerAnimation();
          } else {
            triggerBounce(`+${res.gained.toFixed(2)}♥`);
          }
          const nowMs = Date.now();
          if (PlatformBridge.isAvailable() && nowMs - lastHapticMsRef.current >= 90) {
            lastHapticMsRef.current = nowMs;
            PlatformBridge.haptics.trigger('light').catch(() => {});
          }
          if (nowMs - lastToastMsRef.current >= 400) {
            lastToastMsRef.current = nowMs;
            const gainStr = `+${res.gained.toFixed(2)}♥`;
            const cute = isZh
              ? [`💖 貼貼！好開心～ (${gainStr})`, `✨ 蹭蹭你～ (${gainStr})`, `💕 喜歡散步！ (${gainStr})`]
              : lang === 'ko'
                ? [`💖 좋아해요~ (${gainStr})`, `✨ 부비부비~ (${gainStr})`, `💕 산책 좋아요! (${gainStr})`]
                : [`💖 Yay! So happy~ (${gainStr})`, `✨ Nuzzle~ (${gainStr})`, `💕 Loves walks! (${gainStr})`];
            notify.toast(cute[Math.floor(Math.random() * cute.length)], 'success', 1400);
          }
        }}
      >
        <View style={{ alignItems: 'center', justifyContent: 'center' }}>
          <Animated.View style={{ transform: [{ scale: pokeScale }] }}>
            <PetSprite
              avatarType="preset"
              avatarId={pet.id}
              frame1Url={pet.frame1Url}
              frame2Url={pet.frame2Url}
              size={108}
              animate
              rarity={pet.rarity}
            />
          </Animated.View>
          {!!popText && (
            <Animated.Text
              pointerEvents="none"
              style={{
                position: 'absolute',
                top: -4,
                fontSize: 14,
                fontWeight: '800',
                color: '#E0537B',
                opacity: popOpacity,
                transform: [{ translateY: popTranslateY }],
              }}
            >
              {popText}
            </Animated.Text>
          )}
        </View>
      </TouchableOpacity>

      <Text style={[styles.heartText, { fontSize: 13 }]}>
        {heartIcons}  {displayHearts.toFixed(2)} / 5.00
      </Text>
      {!isStarterPet && perks.isAwakened && (
        <View
          style={{
            marginTop: 6,
            paddingHorizontal: 10,
            paddingVertical: 5,
            borderRadius: 12,
            backgroundColor: perks.isMax ? '#FFF3CC' : '#FFF8E6',
            borderWidth: 1,
            borderColor: perks.isMax ? '#D99B26' : '#E8C574',
            alignItems: 'center',
          }}
        >
          <Text style={{ fontSize: 11.5, fontWeight: '900', color: '#7A4B08' }}>
            {perks.isMax ? '👑 ' : '✦ '}
            {'★'.repeat(perks.level)}
            {'☆'.repeat(Math.max(0, MAX_AWAKENING_LEVEL - perks.level))}
            {' · '}
            {t3(
              lang,
              `Awakening Lv.${perks.level}`,
              `覺醒 ★${perks.level}`,
              `각성 ★${perks.level}`,
            )}
          </Text>
          <Text style={{ fontSize: 10.5, fontWeight: '700', color: '#946218', marginTop: 1 }}>
            {t3(
              lang,
              `Poke +${perks.pokeGain.toFixed(2)}♥ (${perks.pokeDailyCap.toFixed(2)}♥/day) · Snacks +${perks.snackBonusPct}%`,
              `戳戳 +${perks.pokeGain.toFixed(2)}♥（每日 ${perks.pokeDailyCap.toFixed(2)}♥）· 點心 +${perks.snackBonusPct}%`,
              `쓰다듬기 +${perks.pokeGain.toFixed(2)}♥ (하루 ${perks.pokeDailyCap.toFixed(2)}♥) · 간식 +${perks.snackBonusPct}%`,
            )}
          </Text>
        </View>
      )}
      {!isMaxHearts && ph?.pokeCapReached && (
        <Text style={[styles.rawStepsText, { color: '#B0722C', marginTop: 3 }]}>
          💤 {t3(
            lang,
            `Daily poke limit reached (${perks.pokeDailyCap.toFixed(2)}♥/day)`,
            `今日戳戳已達上限（每日 ${perks.pokeDailyCap.toFixed(2)}♥）`,
            `오늘 쓰다듬기 한도 도달 (하루 ${perks.pokeDailyCap.toFixed(2)}♥)`,
          )}
        </Text>
      )}
      {/* 5-segment per-heart progress bar so progress inside each heart (including heart 5) is clearly visible */}
      <View style={{ flexDirection: 'row', width: '100%', gap: 4, marginTop: 8 }}>
        {[0, 1, 2, 3, 4].map(idx => {
          const fillPct =
            idx < fullHearts
              ? 100
              : idx === fullHearts && !isMaxHearts
                ? Math.round(currentHeartFrac * 100)
                : 0;
          return (
            <View
              key={idx}
              style={{
                flex: 1,
                height: 10,
                backgroundColor: COLORS.track,
                borderRadius: 6,
                overflow: 'hidden',
              }}
            >
              <View
                style={{
                  width: `${fillPct}%`,
                  height: 10,
                  backgroundColor: isMaxHearts ? '#E5534B' : COLORS.coral,
                  borderRadius: 6,
                }}
              />
            </View>
          );
        })}
      </View>
      <Text style={[styles.rawStepsText, { textAlign: 'center', marginTop: 6 }]}>
        {isMaxHearts
          ? t3(
              lang,
              '⭐ 5♥ Souvenir Postcard unlocked!',
              '⭐ 已解鎖專屬 5♥ 紀念明信片！',
              '⭐ 전용 5♥ 기념 엽서 해금 완료!',
            )
          : t3(
              lang,
              `⭐ ${(MAX_HEARTS - displayHearts).toFixed(2)}♥ left to unlock 5♥ Souvenir Postcard`,
              `⭐ 再累積 ${(MAX_HEARTS - displayHearts).toFixed(2)}♥ 即可解鎖專屬 5♥ 紀念明信片`,
              `⭐ 5♥ 기념 엽서까지 ${(MAX_HEARTS - displayHearts).toFixed(2)}♥ 남았어요`,
            )}
      </Text>

      {isMaxHearts ? (
        <View style={[styles.chip, styles.chipDone, { marginTop: 12 }]}>
          <Text style={[styles.chipText, styles.chipTextDone]}>
            🌟 {t3(lang, 'MAX ♥ Reached!', '已滿心 MAX ♥', '최대 ♥ 달성!')}
          </Text>
        </View>
      ) : ownedSnacks.length > 0 ? (
        <View style={{ width: '100%', marginTop: 12 }}>
          <Text style={[styles.fieldLabel, { marginTop: 0 }]}>
            🍓 {t3(lang, 'Feed Snacks (tap to preview)', '餵食點心（點擊預覽效果）', '간식 주기 (탭하여 미리보기)')}
          </Text>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginTop: 4 }}>
            {ownedSnacks.map(f => {
              const selected = f.id === selectedSnack?.id;
              return (
                <TouchableOpacity
                  key={f.id}
                  style={[
                    styles.actionPill,
                    { marginRight: 6 },
                    selected && { backgroundColor: COLORS.coral, borderColor: COLORS.coral },
                  ]}
                  onPress={() => setSelectedFoodId(selected ? null : f.id)}
                >
                  <Text style={[styles.actionPillText, selected && { color: '#FFFFFF' }]}>
                    {f.emoji} {foodDisplayName(lang, f)} ×{getEffectiveFoodCount(state, f.id)} (+{f.heartGain}♥)
                  </Text>
                </TouchableOpacity>
              );
            })}
          </ScrollView>
          {selectedSnack && (() => {
            const boostedSnackGain = PetAwakeningStore.applySnackBonus(selectedSnack.heartGain, pet.id);
            const nextHearts = Math.min(MAX_HEARTS, displayHearts + boostedSnackGain);
            const actualGain = Math.max(0, nextHearts - displayHearts);
            const overflows = displayHearts + boostedSnackGain > MAX_HEARTS + 1e-6;
            const beforeBoost = computeEffectivePetBoostPercent(displayHearts, pet.rarity, inBanner, isLead);
            const afterBoost = computeEffectivePetBoostPercent(nextHearts, pet.rarity, inBanner, isLead);
            return (
              <View
                style={{
                  marginTop: 8,
                  padding: 10,
                  borderRadius: 12,
                  backgroundColor: '#FFF7F0',
                  borderWidth: 1,
                  borderColor: '#F3D5BE',
                }}
              >
                <Text style={{ fontSize: 12.5, fontWeight: '800', color: COLORS.espresso, textAlign: 'center' }}>
                  {displayHearts.toFixed(2)}♥ ({formatSignedPct(beforeBoost)}) →{' '}
                  <Text style={{ color: '#157A5C' }}>
                    {nextHearts.toFixed(2)}♥ ({formatSignedPct(afterBoost)})
                  </Text>
                </Text>
                {overflows && (
                  <Text style={{ fontSize: 11, color: '#B0722C', textAlign: 'center', marginTop: 3 }}>
                    ⚠️ {t3(lang, 'Caps at 5.00♥ (extra hearts won’t carry over)', '最多達 5.00♥（超出部分不會保留）', '최대 5.00♥까지 오릅니다 (초과분은 사라져요)')}
                  </Text>
                )}
                <TouchableOpacity
                  style={[styles.primaryBtn, { marginTop: 8, paddingVertical: 8 }]}
                  onPress={() => {
                    triggerBounce(`+${actualGain.toFixed(2)}♥`);
                    if (PlatformBridge.isAvailable()) {
                      PlatformBridge.haptics.trigger('medium').catch(() => {});
                    }
                    feedPetUnified(state, pet.id, selectedSnack.id, selectedSnack.heartGain, {
                      isStarter: pet.seasonId === 'starter',
                    });
                    notify.toast(
                      `${selectedSnack.emoji} ${displayHearts.toFixed(2)}♥ → ${nextHearts.toFixed(2)}♥ 💖`,
                      'success',
                      1700,
                    );
                  }}
                >
                  <Text style={styles.primaryBtnText}>
                    {selectedSnack.emoji} {t3(lang, `Feed ${foodDisplayName(lang, selectedSnack)}`, `餵食 ${foodDisplayName(lang, selectedSnack)}`, `${foodDisplayName(lang, selectedSnack)} 먹이기`)}
                  </Text>
                </TouchableOpacity>
              </View>
            );
          })()}
        </View>
      ) : (
        <Text style={[styles.mutedText, { marginTop: 10, textAlign: 'center' }]}>
          {t3(
            lang,
            'No snacks in bag — poke or walk together to grow hearts!',
            '目前沒有點心可餵，戳戳互動或帶去散步也能增加愛心喔！',
            '가방에 간식이 없어요 — 쓰다듬거나 함께 걸으며 하트를 키워보세요!',
          )}
        </Text>
      )}
    </AppDialog>
  );
}
