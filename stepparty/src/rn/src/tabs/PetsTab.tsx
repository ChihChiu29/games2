import React, { useEffect, useRef, useState } from 'react';
import { Animated, ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { PetTile } from '../components/PetTile';
import { ProgressBar, RELIEF_TRANSPARENT_BOX, ReliefBackdrop, SurfaceCard } from '../components/ui';
import { NativeSvg } from '../components/ui/NativeVisuals';
import {
  SVG_CELESTIAL_DIVIDER_WIDE,
  SVG_RELIEF_PET_TILE,
  SVG_RELIEF_PILL_BRONZE,
  SVG_RELIEF_TITLE_RIBBON,
} from '../components/ui/ThemeSvgs';
import { useDialog } from '../dialogs/DialogHost';
import { GachaResultDialog, GiftSnackDialog } from '../dialogs/EventDialogs';
import { PetCareDialog } from '../dialogs/PetCareDialog';
import { foodDisplayName, petDisplayName, t3 } from '../i18n';
import { PawPartyBridge } from '../nativeBridge';
import { useNotify } from '../notifications/NotificationCenter';
import { PlatformBridge } from '../platformBridge';
import {
  drawFromBanner,
  recordOptimisticDrawSpend,
  useActiveGachaSummary,
} from '../services/bannerOverrideService';
import { PetAwakeningStore, usePetAwakeningVersion } from '../services/petAwakeningStore';
import {
  getEffectiveFoodCount,
  getEffectivePetHeart,
  usePetCareVersion,
} from '../services/petCareStore';
import { useEffectiveSquad } from '../services/profileStore';
import { COLORS, fmtNum, getUiTheme, RARITY_THEME, styles } from '../theme';
import type { GachaSkin, PawPartyState } from '../types';
import { PetParkPane } from './PetParkPane';

interface PetsTabProps {
  state: PawPartyState;
  allUnlockedSkins: GachaSkin[];
  onPickCustomAvatar: () => void;
  isActive?: boolean;
}

export function PetsTab({ state, allUnlockedSkins, onPickCustomAvatar, isActive = true }: PetsTabProps) {
  const lang = state.language;
  const isZh = lang === 'zh';
  const isRelief = getUiTheme() === 'relief';
  const dialog = useDialog();
  const notify = useNotify();
  const [sub, setSub] = useState<number>(0); // 0=Gacha, 1=Collection, 2=Snacks, 3=Park
  const [drawingOverride, setDrawingOverride] = useState(false);
  usePetCareVersion();
  usePetAwakeningVersion();
  const drawPulse = useRef(new Animated.Value(1)).current;
  const {
    overrideSeason,
    activeSeason: resolvedSeason,
    activeStepsPerDraw,
    activeAvailableTickets,
    activeStepsIntoTicket,
  } = useActiveGachaSummary(state);
  const activeSeason = resolvedSeason ?? state.gachaSeason;
  const isDrawingAny = state.isDrawingGacha || drawingOverride;

  useEffect(() => {
    if (!isDrawingAny) {
      drawPulse.setValue(1);
      return;
    }
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(drawPulse, { toValue: 1.04, duration: 220, useNativeDriver: true }),
        Animated.timing(drawPulse, { toValue: 0.97, duration: 220, useNativeDriver: true }),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, [isDrawingAny, drawPulse]);

  const handleDrawGacha = async () => {
    if (isDrawingAny || activeAvailableTickets <= 0) return;
    if (PlatformBridge.isAvailable()) {
      PlatformBridge.haptics.trigger('light').catch(() => {});
    }
    setDrawingOverride(true);
    try {
      const res = await drawFromBanner(state, activeSeason);
      if (res.ok) {
        recordOptimisticDrawSpend(
          state.gachaState.bonusTickets,
          state.gachaState.spentSteps,
          res.spentBonus,
          res.spentCost,
        );
        dialog.openDialog({
          id: 'ota_gacha_result',
          render: (close, live) => (
            <GachaResultDialog roll={res.roll} state={live ?? state} onClose={close} />
          ),
        });
      } else if (res.fallbackNative && !overrideSeason) {
        PawPartyBridge.drawGacha();
      } else {
        notify.toast(`⚠️ ${res.error}`, 'error');
      }
    } catch (e: any) {
      notify.toast(`⚠️ ${String(e?.message || e)}`, 'error');
    } finally {
      setDrawingOverride(false);
    }
  };

  const { squad } = useEffectiveSquad(state);
  const slotOf = (id: string): number | undefined => {
    const idx = squad.indexOf(id);
    return idx >= 0 ? idx + 1 : undefined;
  };

  const exclusiveSkins = allUnlockedSkins.filter(s => s.seasonId.toLowerCase() === 'exclusive');
  const regularUnlocked = allUnlockedSkins.filter(s => s.seasonId.toLowerCase() !== 'exclusive');
  const ownedSnacks = state.foodCatalog.filter(f => getEffectiveFoodCount(state, f.id) > 0);
  const totalSnacks = ownedSnacks.reduce((acc, f) => acc + getEffectiveFoodCount(state, f.id), 0);

  const openPetCare = (sk: GachaSkin) => {
    dialog.openDialog({
      id: `pet_care_${sk.id}`,
      render: (close, live) => <PetCareDialog pet={sk} state={live ?? state} onClose={close} />,
    });
  };

  return (
    <View style={{ flex: 1 }}>
      <View style={styles.subTabRow}>
        <TouchableOpacity
          style={[styles.subTabBtn, { paddingHorizontal: 2 }, sub === 0 && styles.subTabActive, isRelief && sub === 0 && RELIEF_TRANSPARENT_BOX]}
          onPress={() => setSub(0)}
        >
          {sub === 0 && <ReliefBackdrop kind="pill" />}
          <Text
            style={[styles.subTabText, { fontSize: 11.5, textAlign: 'center', width: '100%' }, sub === 0 && styles.subTabTextActive]}
            numberOfLines={1}
          >
            🎁 {t3(lang, 'Gacha', '扭蛋', '뽑기')}{activeAvailableTickets > 0 ? `(${activeAvailableTickets})` : ''}
          </Text>
        </TouchableOpacity>
        <TouchableOpacity
          style={[styles.subTabBtn, { paddingHorizontal: 2 }, sub === 1 && styles.subTabActive, isRelief && sub === 1 && RELIEF_TRANSPARENT_BOX]}
          onPress={() => setSub(1)}
        >
          {sub === 1 && <ReliefBackdrop kind="pill" />}
          <Text
            style={[styles.subTabText, { fontSize: 11.5, textAlign: 'center', width: '100%' }, sub === 1 && styles.subTabTextActive]}
            numberOfLines={1}
          >
            🐾 {t3(lang, 'Pets', '寵物', '펫')}({squad.length}/3)
          </Text>
        </TouchableOpacity>
        <TouchableOpacity
          style={[styles.subTabBtn, { paddingHorizontal: 2 }, sub === 2 && styles.subTabActive, isRelief && sub === 2 && RELIEF_TRANSPARENT_BOX]}
          onPress={() => setSub(2)}
        >
          {sub === 2 && <ReliefBackdrop kind="pill" />}
          <Text
            style={[styles.subTabText, { fontSize: 11.5, textAlign: 'center', width: '100%' }, sub === 2 && styles.subTabTextActive]}
            numberOfLines={1}
          >
            🍓 {t3(lang, 'Snacks', '點心', '간식')}{totalSnacks > 0 ? `(${totalSnacks})` : ''}
          </Text>
        </TouchableOpacity>
        <TouchableOpacity
          style={[styles.subTabBtn, { paddingHorizontal: 2 }, sub === 3 && styles.subTabActive, isRelief && sub === 3 && RELIEF_TRANSPARENT_BOX]}
          onPress={() => setSub(3)}
        >
          {sub === 3 && <ReliefBackdrop kind="pill" />}
          <Text
            style={[styles.subTabText, { fontSize: 11.5, textAlign: 'center', width: '100%' }, sub === 3 && styles.subTabTextActive]}
            numberOfLines={1}
          >
            🌿 {t3(lang, 'Park', '公園', '공원')}
          </Text>
        </TouchableOpacity>
      </View>

      {sub === 1 && (
        <ScrollView contentContainerStyle={[styles.pad, { paddingBottom: 68 }]}>
          {/* Exclusive Pets */}
          {exclusiveSkins.length > 0 && (
            <SurfaceCard style={{ marginBottom: 10 }}>
              <Text style={styles.sectionTitle}>
                ✨ {t3(lang, 'Exclusive', '限定專屬', '한정 펫')} ({exclusiveSkins.length})
              </Text>
              <View style={styles.grid4}>
                {exclusiveSkins.map(sk => (
                  <PetTile
                    key={sk.id}
                    id={sk.id}
                    label={petDisplayName(lang, sk)}
                    rarity={sk.rarity}
                    stars={sk.stars}
                    hearts={getEffectivePetHeart(state, sk.id, { isStarter: false, rarity: sk.rarity }).hearts}
                    frame1Url={sk.frame1Url}
                    frame2Url={sk.frame2Url}
                    squadSlot={slotOf(sk.id)}
                    awakeningLevel={PetAwakeningStore.getLevel(sk.id)}
                    onPress={() => openPetCare(sk)}
                  />
                ))}
              </View>
            </SurfaceCard>
          )}

          {/* Unlocked Gacha Pets */}
          <SurfaceCard style={{ marginBottom: 10 }}>
            <Text style={styles.sectionTitle}>
              ⭐ {t3(lang, 'Unlocked Pets', '已解鎖寵物', '보유한 펫')} ({regularUnlocked.length})
            </Text>
            {regularUnlocked.length === 0 ? (
              <Text style={styles.mutedText}>
                {t3(lang, 'No gacha pets yet — check the Gacha tab!', '尚未抽到扭蛋寵物，去「扭蛋」分頁試試手氣吧！', '아직 뽑은 펫이 없어요 — 뽑기 탭에서 도전해 보세요!')}
              </Text>
            ) : (
              <View style={styles.grid4}>
                {regularUnlocked.map(sk => (
                  <PetTile
                    key={sk.id}
                    id={sk.id}
                    label={petDisplayName(lang, sk)}
                    rarity={sk.rarity}
                    stars={sk.stars}
                    hearts={getEffectivePetHeart(state, sk.id, { isStarter: false, rarity: sk.rarity }).hearts}
                    frame1Url={sk.frame1Url}
                    frame2Url={sk.frame2Url}
                    squadSlot={slotOf(sk.id)}
                    awakeningLevel={PetAwakeningStore.getLevel(sk.id)}
                    onPress={() => openPetCare(sk)}
                  />
                ))}
              </View>
            )}
          </SurfaceCard>

          {/* Starter Pets + Custom Photo Avatar */}
          <SurfaceCard>
            <View style={styles.rowBetween}>
              <Text style={styles.sectionTitle}>🐾 {t3(lang, 'Starter Pets', '基本角色', '기본 펫')}</Text>
              <TouchableOpacity
                style={[styles.actionPill, isRelief && [RELIEF_TRANSPARENT_BOX, { paddingHorizontal: 14, paddingVertical: 8 }]]}
                onPress={onPickCustomAvatar}
              >
                <ReliefBackdrop kind="pill" />
                <Text style={styles.actionPillText}>📷 {t3(lang, 'Custom Photo', '自訂頭像', '사진 아바타')}</Text>
              </TouchableOpacity>
            </View>
            <View style={styles.grid4}>
              {state.starterPresets.map(pr => {
                const prLabel = lang === 'ko'
                  ? (pr.labelKo || petDisplayName('ko', { id: pr.id, nameEn: pr.labelEn || pr.label, nameZh: pr.label }))
                  : lang === 'en'
                    ? (pr.labelEn || pr.label)
                    : pr.label;
                return (
                  <PetTile
                    key={pr.id}
                    id={pr.id}
                    label={prLabel}
                    hearts={getEffectivePetHeart(state, pr.id, { isStarter: true }).hearts}
                    squadSlot={slotOf(pr.id)}
                    onPress={() =>
                      openPetCare({
                        id: pr.id,
                        nameEn: pr.labelEn || pr.label,
                        nameZh: pr.label,
                        nameKo: pr.labelKo,
                        rarity: 'common',
                        stars: '',
                        frame1Url: null,
                        frame2Url: null,
                        souvenirPostcardUrl: null,
                        seasonId: 'starter',
                        hasBundledDrawable: true,
                      })
                    }
                  />
                );
              })}
            </View>
          </SurfaceCard>
        </ScrollView>
      )}

      {sub === 3 && (
        <PetParkPane
          state={state}
          allUnlockedSkins={allUnlockedSkins}
          onOpenPetCare={openPetCare}
          isActive={isActive}
        />
      )}

      {sub === 0 && (
        <ScrollView contentContainerStyle={[styles.pad, { paddingBottom: 68 }]}>
          {/* Toy Gashapon Capsule Machine Cabinet */}
          <SurfaceCard variant={isRelief ? 'featured' : 'goal'} noPadding={!isRelief}>
            {/* Festive Machine Canopy */}
            {isRelief ? (
              <View style={[styles.rowBetween, { marginBottom: 10 }]}>
                <View style={{ flex: 1, marginRight: 8, paddingHorizontal: 14, paddingVertical: 8, justifyContent: 'center' }}>
                  <View pointerEvents="none" style={StyleSheet.absoluteFill}>
                    <NativeSvg xml={SVG_RELIEF_TITLE_RIBBON} scaleMode="stretch" style={{ width: '100%', height: '100%' }} />
                  </View>
                  <Text style={[styles.sectionTitle, { fontSize: 13.5, color: '#26211E' }]} numberOfLines={1}>
                    {activeSeason.themeIcon} {activeSeason.seasonId}{' '}
                    {lang === 'zh'
                      ? activeSeason.titleZh
                      : lang === 'ko'
                        ? (activeSeason.titleKo || activeSeason.titleEn)
                        : activeSeason.titleEn}
                  </Text>
                </View>
                <View style={{ paddingHorizontal: 13, paddingVertical: 7, justifyContent: 'center', alignItems: 'center' }}>
                  <View pointerEvents="none" style={StyleSheet.absoluteFill}>
                    <NativeSvg xml={SVG_RELIEF_PILL_BRONZE} scaleMode="stretch" style={{ width: '100%', height: '100%' }} />
                  </View>
                  <Text style={[styles.rankText, { color: '#5E3B1E' }]}>🎟️ {activeAvailableTickets}</Text>
                </View>
              </View>
            ) : getUiTheme() === 'celestial' ? (
              <View style={{ paddingHorizontal: 14, paddingTop: 10, paddingBottom: 4 }}>
                <View style={styles.rowBetween}>
                  <Text style={[styles.sectionTitle, { flex: 1, color: '#F6E6B8' }]}>
                    {activeSeason.themeIcon} {activeSeason.seasonId}{' '}
                    {lang === 'zh'
                      ? activeSeason.titleZh
                      : lang === 'ko'
                        ? (activeSeason.titleKo || activeSeason.titleEn)
                        : activeSeason.titleEn}
                  </Text>
                  <Text style={[styles.rankText, { color: '#F4D582', marginLeft: 8 }]}>
                    🎟️ {activeAvailableTickets}
                  </Text>
                </View>
                <NativeSvg
                  xml={SVG_CELESTIAL_DIVIDER_WIDE}
                  scaleMode="contain"
                  style={{ width: '100%', height: 8, marginTop: 6 }}
                />
              </View>
            ) : (
              <View
                style={{
                  backgroundColor: COLORS.coral,
                  paddingHorizontal: 14,
                  paddingVertical: 10,
                  borderBottomWidth: 2,
                  borderBottomColor: COLORS.coralDark,
                }}
              >
                <View style={styles.rowBetween}>
                  <Text style={[styles.sectionTitle, { flex: 1, color: '#FFF' }]}>
                    {activeSeason.themeIcon} {activeSeason.seasonId}{' '}
                    {lang === 'zh'
                      ? activeSeason.titleZh
                      : lang === 'ko'
                        ? (activeSeason.titleKo || activeSeason.titleEn)
                        : activeSeason.titleEn}
                  </Text>
                  <View
                    style={[
                      styles.rankBadge,
                      {
                        marginRight: 0,
                        backgroundColor: '#FFE07A',
                        borderColor: '#E5A823',
                        borderBottomColor: '#C98A12',
                      },
                    ]}
                  >
                    <Text style={[styles.rankText, { color: '#5E3B1E' }]}>🎟️ {activeAvailableTickets}</Text>
                  </View>
                </View>
              </View>
            )}

            {/* Capsule Dome Window + Step Meter + Chunky Crank Button */}
            <View style={isRelief ? undefined : { padding: 14 }}>
              <SurfaceCard
                variant="inset"
                style={{ paddingHorizontal: 12, paddingVertical: 8, marginBottom: 8 }}
              >
                <View style={styles.rowBetween}>
                  <Text style={{ fontSize: 12, fontWeight: '800', color: COLORS.espresso }}>
                    🎟️ {t3(lang, 'Next Ticket', '距離下張券', '다음 티켓')}
                  </Text>
                  <Text style={{ fontSize: 12, fontWeight: '900', color: COLORS.coral }}>
                    {fmtNum(activeStepsIntoTicket)} / {fmtNum(activeStepsPerDraw)}
                  </Text>
                </View>
                <ProgressBar
                  variant="compact"
                  progress={activeStepsIntoTicket / activeStepsPerDraw}
                  fillColor={COLORS.coral}
                  height={14}
                  minPct={3}
                  style={{ marginTop: 6 }}
                />
              </SurfaceCard>
              <Animated.View style={{ transform: [{ scale: drawPulse }] }}>
                <TouchableOpacity
                  disabled={activeAvailableTickets <= 0 || isDrawingAny}
                  style={[
                    styles.primaryBtn,
                    { marginTop: 4 },
                    isRelief && [RELIEF_TRANSPARENT_BOX, { paddingVertical: 13 }],
                    (activeAvailableTickets <= 0 || isDrawingAny) && styles.disabledBtn,
                  ]}
                  onPress={handleDrawGacha}
                >
                  <ReliefBackdrop kind="pillDark" />
                  <Text style={styles.primaryBtnText}>
                    {isDrawingAny
                      ? t3(lang, '✨ Rolling Capsule…', '✨ 扭蛋轉動中…', '✨ 뽑기 진행 중…')
                      : activeAvailableTickets > 0
                        ? t3(lang, '🎁 Turn Crank! (1 Ticket)', '🎁 轉動扭蛋機！(1 張券)', '🎁 뽑기 돌리기! (티켓 1장)')
                        : t3(lang, 'Walk more to earn tickets!', '繼續走路收集抽獎券！', '더 걸어서 뽑기 티켓을 모으세요!')}
                  </Text>
                </TouchableOpacity>
              </Animated.View>
            </View>
          </SurfaceCard>

          <SurfaceCard style={{ marginTop: 10 }}>
            <View style={styles.rowBetween}>
              <Text style={styles.sectionTitle}>
                {activeSeason.themeIcon} {t3(lang, 'Current Banner', '當期扭蛋角色', '이번 배너 펫')}
              </Text>
              {overrideSeason ? (
                <View style={[styles.chip, { backgroundColor: '#EFE9FF' }]}>
                  <Text style={[styles.chipText, { color: '#5B3CC4' }]}>
                    ✨ {t3(lang, 'Early Access', '搶先體驗', '얼리 액세스')}
                  </Text>
                </View>
              ) : (
                <View
                  style={[
                    styles.chip,
                    isRelief && {
                      backgroundColor: 'transparent',
                      borderWidth: 0,
                      borderBottomWidth: 0,
                      borderRightWidth: 0,
                      elevation: 0,
                      paddingHorizontal: 14,
                      paddingVertical: 7,
                    },
                  ]}
                >
                  {isRelief && (
                    <View pointerEvents="none" style={StyleSheet.absoluteFill}>
                      <NativeSvg xml={SVG_RELIEF_PILL_BRONZE} scaleMode="stretch" style={{ width: '100%', height: '100%' }} />
                    </View>
                  )}
                  <Text style={styles.chipText}>🔥 {t3(lang, 'Featured +5%', '當期 +5%', '배너 +5%')}</Text>
                </View>
              )}
            </View>
            <View style={styles.grid4}>
              {activeSeason.skins.map(sk => {
                const unlocked = state.gachaState.unlockedSkinIds.includes(sk.id);
                return (
                  <PetTile
                    key={sk.id}
                    id={sk.id}
                    label={petDisplayName(lang, sk)}
                    rarity={sk.rarity}
                    stars={sk.stars}
                    hearts={getEffectivePetHeart(state, sk.id, { isStarter: false, rarity: sk.rarity }).hearts}
                    frame1Url={sk.frame1Url}
                    frame2Url={sk.frame2Url}
                    unlocked={unlocked}
                    squadSlot={slotOf(sk.id)}
                    awakeningLevel={unlocked ? PetAwakeningStore.getLevel(sk.id) : 1}
                    onPress={() => {
                      if (unlocked) {
                        openPetCare(sk);
                      } else {
                        notify.toast(
                          t3(lang, '🔒 Walk to earn tickets and draw Gacha to unlock!', '🔒 走路收集抽獎券來抽扭蛋解鎖喔！', '🔒 걸어서 티켓을 모아 뽑기로 해금하세요!'),
                          'info',
                        );
                      }
                    }}
                  />
                );
              })}
            </View>
          </SurfaceCard>
        </ScrollView>
      )}

      {sub === 2 && (
        <ScrollView contentContainerStyle={[styles.pad, { paddingBottom: 68 }]}>
          <SurfaceCard>
            <Text style={styles.sectionTitle}>
              🎒 {t3(lang, 'Snacks Bag', '點心袋', '간식 가방')} ({totalSnacks})
            </Text>
            <Text style={styles.mutedText}>
              {t3(
                lang,
                'Tap a snack to gift a friend, or tap any pet to feed! Walking speeds up foraging (+1h per 2,000 steps) 🚶',
                '點擊點心可送給好友，或在「寵物」點寵物餵食！走路可加速尋寶（每 2,000 步額外 +1 小時尋寶）🚶',
                '간식을 탭해 친구에게 선물하거나 펫에게 먹여보세요! 걸을수록 탐색 속도가 빨라져요 (2,000걸음당 +1시간) 🚶',
              )}
            </Text>
            {ownedSnacks.length === 0 ? (
              <Text style={[styles.mutedText, { marginTop: 10 }]}>
                {t3(
                  lang,
                  'Bag is empty — pets above 3♥ forage snacks every hour & faster as you walk!',
                  '點心袋空空的～把寵物養到 3♥ 以上每小時有機會幫忙尋寶，走路更快喔！',
                  '가방이 비었어요 — 3♥ 이상 펫이 매시간 간식을 찾아오며, 걸을수록 더 빨라져요!',
                )}
              </Text>
            ) : (
              <View style={styles.grid4}>
                {ownedSnacks.map(f => {
                  const rt = RARITY_THEME[f.rarity] ?? RARITY_THEME.common;
                  return (
                    <TouchableOpacity
                      key={f.id}
                      style={[
                        styles.petTile,
                        !isRelief && { backgroundColor: rt.bg, borderColor: rt.border },
                        isRelief && {
                          backgroundColor: 'transparent',
                          borderWidth: 0,
                          borderBottomWidth: 0,
                          paddingVertical: 9,
                          paddingHorizontal: 5,
                        },
                      ]}
                      onPress={() =>
                        dialog.openDialog({
                          id: `gift_snack_${f.id}`,
                          render: (close, live) => <GiftSnackDialog foodId={f.id} state={live ?? state} onClose={close} />,
                        })
                      }
                    >
                      {isRelief && (
                        <View pointerEvents="none" style={StyleSheet.absoluteFill}>
                          <NativeSvg xml={SVG_RELIEF_PET_TILE} scaleMode="stretch" style={{ width: '100%', height: '100%' }} />
                        </View>
                      )}
                      <Text style={{ fontSize: 22 }}>{f.emoji}</Text>
                      <Text style={[styles.tileLabel, { color: isRelief ? '#2A2522' : rt.text }]} numberOfLines={2}>{foodDisplayName(lang, f)}</Text>
                      <Text style={styles.heartText}>×{getEffectiveFoodCount(state, f.id)} (+{f.heartGain}♥)</Text>
                    </TouchableOpacity>
                  );
                })}
              </View>
            )}
          </SurfaceCard>
        </ScrollView>
      )}
    </View>
  );
}
