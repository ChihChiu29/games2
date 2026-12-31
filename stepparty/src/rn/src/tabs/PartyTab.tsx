import React from 'react';
import { ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { CyclingSpeechBubble } from '../components/CyclingSpeechBubble';
import { PetSprite } from '../components/PetSprite';
import { PostcardView } from '../components/PostcardView';
import { ProgressBar, RELIEF_TRANSPARENT_BOX, ReliefBackdrop, SectionHeader, SurfaceCard } from '../components/ui';
import { NativeSvg } from '../components/ui/NativeVisuals';
import { SVG_RELIEF_PET_PEDESTAL, SVG_RELIEF_PILL, SVG_RELIEF_PILL_BRONZE } from '../components/ui/ThemeSvgs';
import { useDialog } from '../dialogs/DialogHost';
import { FriendVisitDialog } from '../dialogs/FriendVisitDialog';
import { PetCareDialog } from '../dialogs/PetCareDialog';
import { PostcardViewerDialog } from '../dialogs/PostcardDialogs';
import { t3 } from '../i18n';
import { PawPartyBridge } from '../nativeBridge';
import { useNotify } from '../notifications/NotificationCenter';
import {
  computeRoomCoopProgress,
  FIXED_ROOM_COOP_TARGET,
  useOtaCoopClaimed,
} from '../services/coopGoalService';
import { useOptimisticOverlay } from '../services/optimisticSync';
import { useOtaCheeredIds } from '../services/socialService';
import { COLORS, fmtNum, formatResetCountdown, getUiTheme, rankBadgeBg, styles } from '../theme';
import type { GachaSkin, PawPartyState, WalkingCompanion } from '../types';

interface PartyTabProps {
  state: PawPartyState;
  allUnlockedSkins: GachaSkin[];
  stepSourceBadge: string;
  isActive?: boolean;
}

export function PartyTab({ state, allUnlockedSkins, stepSourceBadge, isActive = true }: PartyTabProps) {
  const lang = state.language;
  const isZh = lang === 'zh';
  const isRelief = getUiTheme() === 'relief';
  const dialog = useDialog();
  const notify = useNotify();
  const otaCheeredIds = useOtaCheeredIds();
  const optimistic = useOptimisticOverlay(state.profile.roomId || '');
  const otaCoopClaimed = useOtaCoopClaimed(state.roomCurrent?.weekStart || '');
  const coopClaimed = !!state.roomCurrent?.coopClaimedThisWeek || otaCoopClaimed;
  const coopProgress = computeRoomCoopProgress(state.roomCurrent?.coopTotalRawSteps ?? 0);
  const players = state.roomCurrent?.players ?? [];
  const leaderSteps = players.reduce((m, p) => Math.max(m, p.weeklySteps), 0);

  const openPetCareById = (petId: string) => {
    const found =
      allUnlockedSkins.find(s => s.id === petId) ??
      state.gachaSeason.skins.find(s => s.id === petId) ??
      (() => {
        const pr = state.starterPresets.find(p => p.id === petId);
        if (!pr) return null;
        return {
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
        } as GachaSkin;
      })();
    if (!found) return;
    dialog.openDialog({
      id: `pet_care_${found.id}`,
      render: (close, live) => <PetCareDialog pet={found} state={live ?? state} onClose={close} />,
    });
  };

  const resolveSelfSquad = (): WalkingCompanion[] => {
    const ids = state.profile.equippedPetIds ?? (state.profile.avatarType === 'preset' ? [state.profile.avatarId] : []);
    return ids.slice(0, 3).map(pid => {
      const sk = allUnlockedSkins.find(s => s.id === pid) ?? state.gachaSeason.skins.find(s => s.id === pid);
      return { id: pid, frame1Url: sk?.frame1Url ?? null, frame2Url: sk?.frame2Url ?? null };
    });
  };

  return (
    <ScrollView contentContainerStyle={[styles.pad, { paddingBottom: 68 }]}>
      {/* Room Card with Countdown & Step Source Pill */}
      <SurfaceCard variant="featured" tape="left">
        <SectionHeader
          large
          accent
          title={`🏃 ${t3(lang, `Room ${state.profile.roomId || '—'}`, `房間 ${state.profile.roomId || '—'}`, `방 ${state.profile.roomId || '—'}`)}`}
          right={
            <TouchableOpacity
              style={[
                styles.statusChip,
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
              onPress={() => {
                if (state.stepSourceStatus === 'HEALTH_CONNECT_NEEDS_PERMISSION') {
                  PawPartyBridge.requestHealthConnect();
                } else {
                  PawPartyBridge.syncSteps();
                }
              }}
            >
              {isRelief && (
                <View pointerEvents="none" style={StyleSheet.absoluteFill}>
                  <NativeSvg xml={SVG_RELIEF_PILL} scaleMode="stretch" style={{ width: '100%', height: '100%' }} />
                </View>
              )}
              <Text style={styles.statusChipText}>{stepSourceBadge}</Text>
            </TouchableOpacity>
          }
        />
        {state.roomCurrent && (
          <View style={[styles.rowBetween, { marginTop: 6, flexWrap: 'wrap', gap: 4 }]}>
            <Text style={styles.mutedText}>
              👥 {players.length} {t3(lang, 'players', '位成員', '명')} · 📅 {state.roomCurrent.weekStart} ~ {state.roomCurrent.weekEnd}
            </Text>
            {state.roomCurrent.nextResetEpochMs > 0 && (
              <Text style={styles.countdownText}>
                {formatResetCountdown(state.roomCurrent.nextResetEpochMs, lang)}
              </Text>
            )}
          </View>
        )}
        {state.stepSourceStatus === 'HEALTH_CONNECT_NEEDS_PERMISSION' && (
          <TouchableOpacity style={[styles.primaryBtn, { marginTop: 8 }]} onPress={() => PawPartyBridge.requestHealthConnect()}>
            <Text style={styles.primaryBtnText}>
              {t3(lang, 'Allow Health Connect', '授權 Health Connect 讀取步數', 'Health Connect 권한 허용')}
            </Text>
          </TouchableOpacity>
        )}
      </SurfaceCard>

      {/* Weekly Room Co-op Goal */}
      {state.roomCurrent && players.length > 0 && (
        <SurfaceCard
          variant={coopClaimed || coopProgress >= 1 ? 'goalDone' : 'goal'}
          style={{ marginTop: 10 }}
        >
          <SectionHeader
            title={`🏔️ ${t3(lang, 'Weekly Room Goal', '房間每週共同目標', '주간 방 공동 목표')}`}
            right={
              <View
                style={[
                  styles.chip,
                  coopClaimed && styles.chipDone,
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
                    <NativeSvg
                      xml={coopClaimed ? SVG_RELIEF_PILL : SVG_RELIEF_PILL_BRONZE}
                      scaleMode="stretch"
                      style={{ width: '100%', height: '100%' }}
                    />
                  </View>
                )}
                <Text style={[styles.chipText, coopClaimed && styles.chipTextDone]}>
                  {coopClaimed
                    ? t3(lang, '✅ Claimed!', '✅ 已領取！', '✅ 수령 완료!')
                    : t3(lang, '🎁 +1 Pull · 2 Snacks', '🎁 +1 抽 · 2 點心', '🎁 뽑기 +1 · 간식 2')}
                </Text>
              </View>
            }
          />
          <ProgressBar
            variant="goal"
            progress={coopProgress}
            fillColor={coopClaimed || coopProgress >= 1 ? COLORS.mint : COLORS.gold}
          />
          <View style={[styles.rowBetween, { marginTop: 5 }]}>
            <Text style={[styles.mutedText, { marginTop: 0, fontWeight: '700' }]}>
              🐾 {fmtNum(state.roomCurrent.coopTotalRawSteps)} / {fmtNum(FIXED_ROOM_COOP_TARGET)}{' '}
              {t3(lang, 'raw steps', '原始步', '실제 걸음')}
            </Text>
            <Text
              style={[
                styles.countdownText,
                { color: coopClaimed || coopProgress >= 1 ? COLORS.mint : COLORS.coral },
              ]}
            >
              {Math.round(coopProgress * 100)}% {coopClaimed || coopProgress >= 1 ? '🏆' : '✨'}
            </Text>
          </View>
        </SurfaceCard>
      )}

      {/* Empty Room State */}
      {players.length === 0 && (
        <SurfaceCard style={{ marginTop: 10, alignItems: 'center', paddingVertical: 24 }}>
          <Text style={{ fontSize: 28 }}>🐾</Text>
          <Text style={[styles.mutedText, { textAlign: 'center', marginTop: 6 }]}>
            {state.profile.roomId
              ? t3(lang, 'Waiting for room players — tap ↻ to sync!', '正在載入房間成員或尚無步數紀錄，點右上角 ↻ 同步看看！', '방 멤버를 불러오는 중 — ↻를 눌러 동기화하세요!')
              : t3(lang, 'Not in a room yet — enter a Room ID in Settings.', '目前尚未加入房間，請到「設定」輸入房間代碼。', '아직 방에 참여하지 않았어요 — 설정에서 방 코드를 입력하세요.')}
          </Text>
        </SurfaceCard>
      )}

      {/* Player Race Cards */}
      {players.map((pl, idx) => {
        const isSelf = pl.userId === state.profile.userId;
        // Scale linearly: 0 steps = 0%, best player (leader) = 90%
        const scaledPct =
          leaderSteps > 0
            ? Math.min(90, Math.max(0, (pl.weeklySteps / leaderSteps) * 90))
            : 0;
        const cheered =
          state.cheeredTodayIds.includes(pl.userId) ||
          otaCheeredIds.has(pl.userId) ||
          optimistic.optimisticCheeredIds.has(pl.userId);
        const rankText = pl.rank === 1 ? '👑 #1' : pl.rank === 2 ? '🥈 #2' : pl.rank === 3 ? '🥉 #3' : `#${pl.rank}`;

        const companions =
          pl.companionPets && pl.companionPets.length > 0
            ? pl.companionPets.slice(0, 3)
            : isSelf
              ? resolveSelfSquad()
              : [];
        const extraCompanions = companions.filter(c => c.id !== pl.avatarId).slice(0, 2);

        return (
          <SurfaceCard key={pl.userId} variant={isSelf ? 'self' : 'default'} style={{ marginTop: 10 }}>
            <View style={styles.rowBetween}>
              <View style={[styles.rowCenter, { flex: 1, marginRight: 8 }]}>
                <View
                  style={[
                    styles.rankBadge,
                    isRelief
                      ? [RELIEF_TRANSPARENT_BOX, { paddingHorizontal: 13, paddingVertical: 5, minWidth: 56, alignItems: 'center', justifyContent: 'center' }]
                      : { backgroundColor: rankBadgeBg(pl.rank) },
                  ]}
                >
                  <ReliefBackdrop kind={pl.rank === 1 ? 'badgeBronze' : 'badge'} />
                  <Text style={styles.rankText}>{rankText}</Text>
                </View>
                <Text style={[styles.playerName, { flexShrink: 1 }]} numberOfLines={1}>
                  {isSelf ? `${pl.displayName} (${t3(lang, 'You', '你', '나')})` : pl.displayName}
                </Text>
                {(pl.walkStreak ?? 0) > 0 && (
                  <View
                    style={[
                      styles.streakBadge,
                      isRelief && [RELIEF_TRANSPARENT_BOX, { paddingHorizontal: 11, paddingVertical: 5 }],
                    ]}
                  >
                    <ReliefBackdrop kind="badge" />
                    <Text style={styles.streakText}>🔥 {pl.walkStreak}d</Text>
                  </View>
                )}
              </View>
              <View style={{ alignItems: 'flex-end' }}>
                <View style={styles.rowCenter}>
                  <Text style={[styles.scoreText, pl.rank === 1 && { color: COLORS.coral }]}>
                    {fmtNum(pl.weeklySteps)}
                  </Text>
                  {pl.petBoostPercent !== 0 && (
                    <TouchableOpacity
                      hitSlop={{ top: 6, bottom: 6, left: 6, right: 6 }}
                      style={[
                        styles.boostBadge,
                        pl.petBoostPercent < 0 && styles.boostNeg,
                        isRelief && [RELIEF_TRANSPARENT_BOX, { paddingHorizontal: 11, paddingVertical: 5 }],
                      ]}
                      onPress={() => {
                        const bonusDelta = pl.weeklySteps - pl.rawWeeklySteps;
                        const bonusStr = `${bonusDelta >= 0 ? '+' : '-'}${fmtNum(Math.abs(bonusDelta))}`;
                        const rateStr = `${pl.petBoostPercent > 0 ? '+' : ''}${pl.petBoostPercent}%`;
                        notify.toast(
                          t3(
                            lang,
                            `🐾 ${fmtNum(pl.rawWeeklySteps)} raw ${bonusStr} pet bonus = ${fmtNum(pl.weeklySteps)} (rate ${rateStr})`,
                            `🐾 原始 ${fmtNum(pl.rawWeeklySteps)} 步 ${bonusStr} 寵物加成 = ${fmtNum(pl.weeklySteps)}（目前倍率 ${rateStr}）`,
                            `🐾 실제 ${fmtNum(pl.rawWeeklySteps)} ${bonusStr} 펫 보너스 = ${fmtNum(pl.weeklySteps)} (현재 ${rateStr})`,
                          ),
                          'info',
                          3400,
                        );
                      }}
                    >
                      <ReliefBackdrop kind={pl.petBoostPercent > 0 ? 'badgeBronze' : 'badge'} />
                      <Text style={[styles.boostText, pl.petBoostPercent < 0 && styles.boostTextNeg]}>
                        {pl.petBoostPercent > 0 ? `+${pl.petBoostPercent}%` : `${pl.petBoostPercent}%`}
                      </Text>
                    </TouchableOpacity>
                  )}
                </View>
                <Text style={styles.rawStepsText}>
                  ☀️ {t3(lang, 'Today', '今日', '오늘')} {fmtNum(pl.todaySteps)}
                  {pl.petBoostPercent !== 0 ? ` · 👣 ${fmtNum(pl.rawWeeklySteps)}` : ''}
                </Text>
                {pl.rank > 1 && leaderSteps > pl.weeklySteps && (
                  <Text style={[styles.rawStepsText, { color: COLORS.coral, fontWeight: '700' }]}>
                    {t3(
                      lang,
                      `-${fmtNum(leaderSteps - pl.weeklySteps)} to #1`,
                      `距 #1 差 ${fmtNum(leaderSteps - pl.weeklySteps)} 步`,
                      `#1까지 ${fmtNum(leaderSteps - pl.weeklySteps)}`,
                    )}
                  </Text>
                )}
              </View>
            </View>

            {/* Cycling Speech Bubble */}
            <View style={[styles.rowBetween, { marginTop: 6 }]}>
              <CyclingSpeechBubble
                rank={pl.rank}
                totalPlayers={players.length}
                customMessages={pl.customMessages}
                lang={lang}
                staggerIndex={idx}
                isActive={isActive}
              />
            </View>

            {/* Unified Frosted-Glass Running Track — pet parade synced directly to progress tip */}
            {(() => {
              const minStartPct = isRelief
                ? (extraCompanions.length >= 2 ? 38 : extraCompanions.length === 1 ? 30 : 22)
                : (extraCompanions.length >= 2 ? 30 : extraCompanions.length === 1 ? 22 : 14);
              const runnerPct = Math.round(minStartPct + (scaledPct / 90) * (90 - minStartPct));
              const fillColor = pl.rank === 1 ? COLORS.coral : COLORS.mint;
              const trailGlow = pl.rank === 1 ? 'rgba(240, 106, 75, 0.14)' : 'rgba(56, 184, 140, 0.14)';
              return (
                <View style={[styles.trackArea, { marginTop: 10 }]}>
                  {/* Runner row: pet parade right-aligned to runnerPct so leader sits at ~90% */}
                  <View style={{ position: 'relative', minHeight: isRelief ? 62 : 50, justifyContent: 'flex-end' }}>
                    <View style={{ width: `${runnerPct}%`, alignItems: 'flex-end', zIndex: 2 }}>
                      <TouchableOpacity
                        activeOpacity={0.75}
                        hitSlop={{ top: 6, bottom: 8, left: 6, right: 6 }}
                        onPress={() => {
                          if (isSelf) {
                            if (state.profile.avatarType === 'preset') openPetCareById(state.profile.avatarId);
                          } else {
                            dialog.openDialog({
                              id: `friend_visit_${pl.userId}`,
                              render: (close, live) => <FriendVisitDialog friend={pl} state={live ?? state} onClose={close} />,
                            });
                          }
                        }}
                      >
                        <View
                          style={
                            isRelief
                              ? {
                                  position: 'relative',
                                  alignItems: 'center',
                                  justifyContent: 'center',
                                  paddingHorizontal: 14,
                                  paddingTop: 7,
                                  paddingBottom: 7,
                                  marginBottom: 4,
                                }
                              : { alignItems: 'center' }
                          }
                        >
                          {isRelief && (
                            <View
                              pointerEvents="none"
                              style={{ position: 'absolute', top: 0, right: 0, bottom: 0, left: 0 }}
                            >
                              <NativeSvg
                                xml={SVG_RELIEF_PET_PEDESTAL}
                                scaleMode="stretch"
                                style={{ width: '100%', height: '100%' }}
                              />
                            </View>
                          )}
                          <View style={[styles.rowCenter, { alignItems: 'flex-end', marginBottom: isRelief ? 0 : -5, zIndex: 2 }]}>
                            {extraCompanions.map(c => (
                              <View key={c.id} style={{ marginRight: -7 }}>
                                <PetSprite
                                  avatarType="preset"
                                  avatarId={c.id}
                                  frame1Url={c.frame1Url}
                                  frame2Url={c.frame2Url}
                                  size={34}
                                  animate={isActive}
                                />
                              </View>
                            ))}
                            <PetSprite
                              avatarType={pl.avatarType}
                              avatarId={pl.avatarId}
                              avatarBase64={pl.avatarBase64}
                              frame1Url={pl.avatarFrame1Url}
                              frame2Url={pl.avatarFrame2Url}
                              size={48}
                              animate={isActive}
                            />
                          </View>
                        </View>
                      </TouchableOpacity>
                    </View>

                    {/* Finish flag pinned cleanly at the right end of the track */}
                    <View
                      pointerEvents="none"
                      style={{ position: 'absolute', right: 2, bottom: 2, alignItems: 'center' }}
                    >
                      <Text style={{ fontSize: 15, opacity: 0.85 }}>🏁</Text>
                    </View>
                  </View>

                  {/* Theme-aware progress rail directly beneath the pets' feet (0 steps = 0%, leader = 90%) */}
                  <ProgressBar
                    variant="rail"
                    progress={scaledPct / 100}
                    minPct={0}
                    fillColor={fillColor}
                  />

                  {/* Subtle interactive hint pill aligned cleanly below the rail */}
                  <View style={[styles.rowBetween, { marginTop: 4 }]}>
                    <TouchableOpacity
                      activeOpacity={0.75}
                      style={
                        isRelief
                          ? {
                              paddingHorizontal: 13,
                              paddingVertical: 6,
                              justifyContent: 'center',
                              alignItems: 'center',
                            }
                          : getUiTheme() === 'celestial'
                            ? {
                                backgroundColor: 'transparent',
                                paddingHorizontal: 2,
                                paddingVertical: 2,
                              }
                            : {
                                backgroundColor: trailGlow,
                                borderRadius: 99,
                                paddingHorizontal: 8,
                                paddingVertical: 2,
                              }
                      }
                      onPress={() => {
                        if (isSelf) {
                          if (state.profile.avatarType === 'preset') openPetCareById(state.profile.avatarId);
                        } else {
                          dialog.openDialog({
                            id: `friend_visit_${pl.userId}`,
                            render: (close, live) => <FriendVisitDialog friend={pl} state={live ?? state} onClose={close} />,
                          });
                        }
                      }}
                    >
                      {isRelief && (
                        <View pointerEvents="none" style={StyleSheet.absoluteFill}>
                          <NativeSvg xml={SVG_RELIEF_PILL} scaleMode="stretch" style={{ width: '100%', height: '100%' }} />
                        </View>
                      )}
                      <Text style={[styles.petTapHint, { marginTop: 0, color: isRelief ? '#6E4B33' : fillColor }]}>
                        {isSelf
                          ? t3(lang, '✨ Tap pet to care', '✨ 點寵物照顧', '✨ 펫 눌러 돌보기')
                          : cheered
                            ? t3(lang, '💖 Cheered today', '💖 今日已互動', '💖 오늘 응원함')
                            : t3(lang, '🐾 Tap pet to visit', '🐾 點寵物互動', '🐾 펫 눌러 놀러가기')}
                      </Text>
                    </TouchableOpacity>
                  </View>
                </View>
              );
            })()}

            {/* Up to 5 Pinned Showoff Postcards (horizontal strip so 5 cards never clip!) */}
            {pl.showoffPostcards && pl.showoffPostcards.length > 0 && (
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                style={{ marginTop: 8 }}
                contentContainerStyle={[styles.rowCenter, { gap: 6 }]}
              >
                <Text style={{ fontSize: 12 }}>📌</Text>
                {pl.showoffPostcards.slice(0, 5).map(pc => (
                  <TouchableOpacity
                    key={pc.id}
                    onPress={() =>
                      dialog.openDialog({
                        id: `postcard_view_${pc.id}`,
                        render: (close, live) => <PostcardViewerDialog card={pc} state={live ?? state} onClose={close} />,
                      })
                    }
                  >
                    <PostcardView postcard={pc} mode="mini" isZh={isZh} />
                  </TouchableOpacity>
                ))}
              </ScrollView>
            )}
          </SurfaceCard>
        );
      })}
    </ScrollView>
  );
}
