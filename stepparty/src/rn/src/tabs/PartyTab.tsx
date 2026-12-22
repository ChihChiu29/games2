import React from 'react';
import { ScrollView, Text, TouchableOpacity, View } from 'react-native';
import { CyclingSpeechBubble } from '../components/CyclingSpeechBubble';
import { PetSprite } from '../components/PetSprite';
import { PostcardView } from '../components/PostcardView';
import { ConfirmDialog } from '../dialogs/ConfirmDialog';
import { useDialog } from '../dialogs/DialogHost';
import { FriendVisitDialog } from '../dialogs/FriendVisitDialog';
import { PetCareDialog } from '../dialogs/PetCareDialog';
import { PostcardViewerDialog } from '../dialogs/PostcardDialogs';
import { PawPartyBridge } from '../nativeBridge';
import { COLORS, fmtNum, formatResetCountdown, rankBadgeBg, styles } from '../theme';
import type { GachaSkin, PawPartyState } from '../types';

interface PartyTabProps {
  state: PawPartyState;
  allUnlockedSkins: GachaSkin[];
  stepSourceBadge: string;
}

export function PartyTab({ state, allUnlockedSkins, stepSourceBadge }: PartyTabProps) {
  const isZh = state.language === 'zh';
  const dialog = useDialog();
  const players = state.roomCurrent?.players ?? [];
  const maxSteps = Math.max(10_000, Math.round((players[0]?.weeklySteps ?? 0) * 1.25));

  const openOwnPetCare = () => {
    if (state.profile.avatarType !== 'preset') return;
    const found =
      allUnlockedSkins.find(s => s.id === state.profile.avatarId) ??
      state.gachaSeason.skins.find(s => s.id === state.profile.avatarId) ??
      (() => {
        const pr = state.starterPresets.find(p => p.id === state.profile.avatarId);
        if (!pr) return null;
        return {
          id: pr.id,
          nameEn: pr.label,
          nameZh: pr.label,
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

  return (
    <ScrollView contentContainerStyle={styles.pad}>
      {/* Room Card with Countdown & Step Source Pill */}
      <View style={[styles.card, styles.roomCardHighlight]}>
        <View style={styles.rowBetween}>
          <Text style={styles.roomTitle}>
            🏃 {isZh ? `房間 ${state.profile.roomId || '—'}` : `Room ${state.profile.roomId || '—'}`}
          </Text>
          <TouchableOpacity
            style={styles.statusChip}
            onPress={() => {
              if (state.stepSourceStatus === 'HEALTH_CONNECT_NEEDS_PERMISSION') {
                PawPartyBridge.requestHealthConnect();
              } else {
                PawPartyBridge.syncSteps();
              }
            }}
          >
            <Text style={styles.statusChipText}>{stepSourceBadge}</Text>
          </TouchableOpacity>
        </View>
        {state.roomCurrent && (
          <View style={[styles.rowBetween, { marginTop: 6, flexWrap: 'wrap', gap: 4 }]}>
            <Text style={styles.mutedText}>
              👥 {players.length} {isZh ? '位成員' : 'players'} · 📅 {state.roomCurrent.weekStart} ~ {state.roomCurrent.weekEnd}
            </Text>
            {state.roomCurrent.nextResetEpochMs > 0 && (
              <Text style={styles.countdownText}>
                {formatResetCountdown(state.roomCurrent.nextResetEpochMs, isZh)}
              </Text>
            )}
          </View>
        )}
        {state.stepSourceStatus === 'HEALTH_CONNECT_NEEDS_PERMISSION' && (
          <TouchableOpacity style={[styles.primaryBtn, { marginTop: 8 }]} onPress={() => PawPartyBridge.requestHealthConnect()}>
            <Text style={styles.primaryBtnText}>{isZh ? '授權 Health Connect 讀取步數' : 'Allow Health Connect'}</Text>
          </TouchableOpacity>
        )}
      </View>

      {/* Weekly Room Co-op Goal */}
      {state.roomCurrent && players.length > 0 && (
        <View style={[styles.card, { marginTop: 10 }]}>
          <View style={styles.rowBetween}>
            <Text style={styles.sectionTitle}>🏔️ {isZh ? '房間每週共同目標' : 'Weekly Room Goal'}</Text>
            <View style={[styles.chip, state.roomCurrent.coopClaimedThisWeek && styles.chipDone]}>
              <Text style={[styles.chipText, state.roomCurrent.coopClaimedThisWeek && styles.chipTextDone]}>
                {state.roomCurrent.coopClaimedThisWeek
                  ? (isZh ? '✅ 已領取！' : '✅ Claimed!')
                  : (isZh ? '🎁 +1 抽 · 2 點心' : '🎁 +1 Pull · 2 Snacks')}
              </Text>
            </View>
          </View>
          <View style={styles.progressTrack}>
            <View
              style={[
                styles.progressFill,
                {
                  width: `${Math.min(100, Math.round(state.roomCurrent.coopProgress * 100))}%`,
                  backgroundColor:
                    state.roomCurrent.coopClaimedThisWeek || state.roomCurrent.coopProgress >= 1
                      ? COLORS.mint
                      : COLORS.gold,
                },
              ]}
            />
          </View>
          <Text style={styles.mutedText}>
            {fmtNum(state.roomCurrent.coopTotalRawSteps)} / {fmtNum(state.roomCurrent.coopTargetSteps)}{' '}
            {isZh ? '原始步' : 'raw steps'} ({Math.round(state.roomCurrent.coopProgress * 100)}%)
          </Text>
        </View>
      )}

      {/* Empty Room State */}
      {players.length === 0 && (
        <View style={[styles.card, { marginTop: 10, alignItems: 'center', paddingVertical: 24 }]}>
          <Text style={{ fontSize: 28 }}>🐾</Text>
          <Text style={[styles.mutedText, { textAlign: 'center', marginTop: 6 }]}>
            {state.profile.roomId
              ? (isZh ? '正在載入房間成員或尚無步數紀錄，點右上角 ↻ 同步看看！' : 'Waiting for room players — tap ↻ to sync!')
              : (isZh ? '目前尚未加入房間，請到「設定」輸入房間代碼。' : 'Not in a room yet — enter a Room ID in Settings.')}
          </Text>
        </View>
      )}

      {/* Player Race Cards */}
      {players.map((pl, idx) => {
        const isSelf = pl.userId === state.profile.userId;
        const pct = Math.min(100, Math.max(4, Math.round((pl.weeklySteps / maxSteps) * 100)));
        const cheered = state.cheeredTodayIds.includes(pl.userId);
        const kickInfo = !isSelf ? state.kickVotesByTarget[pl.userId] : undefined;
        const voteCount = kickInfo?.voteCount ?? 0;
        const votedByMe = kickInfo?.votedByMe ?? false;
        const rankText = pl.rank === 1 ? '👑 #1' : pl.rank === 2 ? '🥈 #2' : pl.rank === 3 ? '🥉 #3' : `#${pl.rank}`;

        return (
          <View key={pl.userId} style={[styles.card, { marginTop: 10 }, isSelf && styles.selfCard]}>
            <View style={styles.rowBetween}>
              <View style={[styles.rowCenter, { flex: 1, marginRight: 8 }]}>
                <View style={[styles.rankBadge, { backgroundColor: rankBadgeBg(pl.rank) }]}>
                  <Text style={styles.rankText}>{rankText}</Text>
                </View>
                <Text style={[styles.playerName, { flexShrink: 1 }]} numberOfLines={1}>
                  {isSelf ? `${pl.displayName} (${isZh ? '你' : 'You'})` : pl.displayName}
                </Text>
                {(pl.walkStreak ?? 0) > 0 && (
                  <View style={styles.streakBadge}>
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
                    <View style={[styles.boostBadge, pl.petBoostPercent < 0 && styles.boostNeg]}>
                      <Text style={[styles.boostText, pl.petBoostPercent < 0 && styles.boostTextNeg]}>
                        {pl.petBoostPercent > 0 ? `+${pl.petBoostPercent}%` : `${pl.petBoostPercent}%`}
                      </Text>
                    </View>
                  )}
                </View>
                <Text style={styles.rawStepsText}>
                  👣 {fmtNum(pl.rawWeeklySteps)} {isZh ? '步' : 'steps'}
                </Text>
              </View>
            </View>

            {/* Cycling Speech Bubble + Anonymous Vote-to-Kick */}
            <View style={[styles.rowBetween, { marginTop: 6 }]}>
              <CyclingSpeechBubble
                rank={pl.rank}
                totalPlayers={players.length}
                customMessages={pl.customMessages}
                isZh={isZh}
                staggerIndex={idx}
              />
              {!isSelf && (
                <View style={[styles.rowCenter, { marginLeft: 6 }]}>
                  <TouchableOpacity
                    style={[styles.kickPill, votedByMe && styles.kickPillVoted]}
                    onPress={() =>
                      dialog.openDialog({
                        id: `kick_confirm_${pl.userId}`,
                        render: close => (
                          <ConfirmDialog
                            icon="🚪"
                            title={
                              votedByMe
                                ? (isZh ? `收回對 ${pl.displayName} 的投票？` : `Withdraw kick vote for ${pl.displayName}?`)
                                : (isZh ? `投票移出 ${pl.displayName}？` : `Vote to kick ${pl.displayName}?`)
                            }
                            message={
                              isZh
                                ? `滿 3 票將移出房間（目前 ${voteCount}/3 票），投票完全匿名。`
                                : `Removed at 3 votes (currently ${voteCount}/3). Completely anonymous.`
                            }
                            cancelLabel={isZh ? '取消' : 'Cancel'}
                            confirmLabel={votedByMe ? (isZh ? '收回' : 'Withdraw') : (isZh ? '確認投票' : 'Vote Kick')}
                            destructive={!votedByMe}
                            onConfirm={() => PawPartyBridge.voteToKick(pl.userId, pl.displayName)}
                            onClose={close}
                          />
                        ),
                      })
                    }
                  >
                    <Text style={styles.kickPillText}>
                      {votedByMe ? `✓ ${voteCount}/3` : voteCount > 0 ? `🚪 ${voteCount}/3` : '🚪'}
                    </Text>
                  </TouchableOpacity>
                </View>
              )}
            </View>

            {/* Race track with animated running pet (tap own pet -> PetCareDialog, friend's pet -> FriendVisitDialog) */}
            <View style={styles.trackArea}>
              <View style={styles.rowBetween}>
                <TouchableOpacity
                  activeOpacity={0.75}
                  style={{ marginLeft: `${Math.min(74, pct - 4)}%`, alignItems: 'center' }}
                  onPress={() => {
                    if (isSelf) {
                      openOwnPetCare();
                    } else {
                      dialog.openDialog({
                        id: `friend_visit_${pl.userId}`,
                        render: (close, live) => <FriendVisitDialog friend={pl} state={live ?? state} onClose={close} />,
                      });
                    }
                  }}
                >
                  <PetSprite
                    avatarType={pl.avatarType}
                    avatarId={pl.avatarId}
                    avatarBase64={pl.avatarBase64}
                    frame1Url={pl.avatarFrame1Url}
                    frame2Url={pl.avatarFrame2Url}
                    size={52}
                    animate
                  />
                  {!isSelf && (
                    <Text style={styles.petTapHint}>
                      {cheered ? '💖' : (isZh ? '👆 互動' : '👆 Pet')}
                    </Text>
                  )}
                </TouchableOpacity>
                <Text style={{ fontSize: 14, opacity: 0.75, marginRight: 2 }}>🏁</Text>
              </View>
              <View style={styles.progressTrack}>
                <View
                  style={[
                    styles.progressFill,
                    { width: `${pct}%`, backgroundColor: pl.rank === 1 ? COLORS.coral : COLORS.mint },
                  ]}
                />
              </View>
            </View>

            {/* Showoff Postcard Mini Thumbnails */}
            {pl.showoffPostcards && pl.showoffPostcards.length > 0 && (
              <View style={[styles.rowCenter, { marginTop: 8, gap: 6 }]}>
                <Text style={{ fontSize: 12 }}>📌</Text>
                {pl.showoffPostcards.slice(0, 3).map(pc => (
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
              </View>
            )}
          </View>
        );
      })}
    </ScrollView>
  );
}
