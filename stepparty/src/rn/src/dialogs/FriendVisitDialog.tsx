import React, { useEffect, useRef, useState } from 'react';
import { Animated, Text, TouchableOpacity, View } from 'react-native';
import { AppDialog } from '../components/AppDialog';
import { PetSprite } from '../components/PetSprite';
import { ProgressBar } from '../components/ui';
import { t3 } from '../i18n';
import { useNotify } from '../notifications/NotificationCenter';
import { OptimisticSync, useOptimisticOverlay } from '../services/optimisticSync';
import { SocialService, useOtaCheeredIds } from '../services/socialService';
import { COLORS, fmtNum, styles } from '../theme';
import type { PawPartyState, RoomPlayer } from '../types';
import { ConfirmDialog } from './ConfirmDialog';
import { useDialog } from './DialogHost';

interface FriendVisitDialogProps {
  friend: RoomPlayer;
  state: PawPartyState;
  onClose: () => void;
}

/** Standalone Friend Pet Visit dialog — 3-tap patting sends daily +0.1♥ Cheer. */
export function FriendVisitDialog({ friend, state, onClose }: FriendVisitDialogProps) {
  const lang = state.language;
  const isZh = lang === 'zh';
  const notify = useNotify();
  const dialog = useDialog();
  const [pats, setPats] = useState(0);
  const patsRef = useRef(0);
  const cheeredTriggeredRef = useRef(false);
  const [cheeredLocal, setCheeredLocal] = useState(false);
  const otaCheeredIds = useOtaCheeredIds();
  const optimistic = useOptimisticOverlay(state.profile.roomId || '');
  const pokeScale = useRef(new Animated.Value(1)).current;
  const bounceAnimRef = useRef<Animated.CompositeAnimation | null>(null);
  const animQueueCountRef = useRef(0);
  const animRunningRef = useRef(false);
  const stopAnimTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    let active = true;
    SocialService.isCheeredToday(state, friend.userId)
      .then(v => {
        if (active && v) setCheeredLocal(true);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [friend.userId, state.cheeredTodayIds]);

  const alreadyCheered =
    cheeredLocal ||
    otaCheeredIds.has(friend.userId) ||
    optimistic.optimisticCheeredIds.has(friend.userId) ||
    state.cheeredTodayIds.includes(friend.userId);
  const kickInfo = state.kickVotesByTarget[friend.userId];
  const voteCount = kickInfo?.voteCount ?? 0;
  const votedByMe = kickInfo?.votedByMe ?? false;
  const targetPats = 3;

  const stopCheerAnimation = () => {
    animQueueCountRef.current = 0;
    animRunningRef.current = false;
    if (stopAnimTimerRef.current) {
      clearTimeout(stopAnimTimerRef.current);
      stopAnimTimerRef.current = null;
    }
    if (bounceAnimRef.current) {
      bounceAnimRef.current.stop();
      bounceAnimRef.current = null;
    }
    pokeScale.setValue(1);
  };

  useEffect(() => {
    return () => {
      stopCheerAnimation();
    };
  }, []);

  const playNextCheerAnim = () => {
    if (animQueueCountRef.current <= 0) {
      animRunningRef.current = false;
      return;
    }
    animQueueCountRef.current -= 1;
    animRunningRef.current = true;
    pokeScale.setValue(0.88);
    const bounce = Animated.timing(pokeScale, {
      toValue: 1,
      duration: 120,
      useNativeDriver: true,
    });
    bounceAnimRef.current = bounce;
    bounce.start(({ finished }) => {
      if (finished && bounceAnimRef.current === bounce) {
        bounceAnimRef.current = null;
        playNextCheerAnim();
      }
    });
  };

  const triggerBounce = () => {
    // Only animation is queued; pat count already updated synchronously.
    // Once user stops clicking (200ms idle) or closes dialog, empty the queue & stop immediately.
    if (stopAnimTimerRef.current) {
      clearTimeout(stopAnimTimerRef.current);
    }
    stopAnimTimerRef.current = setTimeout(() => {
      stopCheerAnimation();
    }, 200);
    animQueueCountRef.current = Math.min(4, animQueueCountRef.current + 1);
    if (!animRunningRef.current) {
      playNextCheerAnim();
    }
  };

  const handleClose = () => {
    stopCheerAnimation();
    onClose();
  };

  return (
    <AppDialog
      icon="🐾"
      title={t3(lang, `Visiting ${friend.displayName}'s Pet`, `拜訪 ${friend.displayName} 的夥伴`, `${friend.displayName}님의 펫 방문`)}
      subtitle={`👣 ${fmtNum(friend.weeklySteps)} ${t3(lang, 'weekly score', '本週分數', '주간 점수')}${(friend.walkStreak ?? 0) > 0 ? ` · 🔥 ${friend.walkStreak}d` : ''}`}
      onClose={handleClose}
      centerBody
      footer={
        <View style={{ gap: 8 }}>
          <TouchableOpacity
            style={[styles.outlineBtn, votedByMe && { borderColor: '#F3C5C5' }]}
            onPress={() =>
              dialog.openDialog({
                id: `kick_confirm_${friend.userId}`,
                render: closeConfirm => (
                  <ConfirmDialog
                    icon="🚪"
                    title={
                      votedByMe
                        ? t3(lang, `Withdraw kick vote for ${friend.displayName}?`, `收回對 ${friend.displayName} 的投票？`, `${friend.displayName}님 추방 투표를 철회할까요?`)
                        : t3(lang, `Vote to kick ${friend.displayName}?`, `匿名投票移出 ${friend.displayName}？`, `${friend.displayName}님 추방에 투표할까요?`)
                    }
                    message={t3(
                      lang,
                      `Removed at 3 votes (currently ${voteCount}/3) with a 7-day cooldown. Completely anonymous.`,
                      `滿 3 票將移出房間（目前 ${voteCount}/3 票），7 天後才可重新加入，投票完全匿名。`,
                      `3표 달성 시 방에서 제외되며 7일간 재입장이 제한됩니다 (현재 ${voteCount}/3표, 완전 익명).`,
                    )}
                    cancelLabel={t3(lang, 'Cancel', '取消', '취소')}
                    confirmLabel={
                      votedByMe
                        ? t3(lang, 'Withdraw', '收回', '철회')
                        : t3(lang, 'Vote Kick', '確認投票', '투표하기')
                    }
                    destructive={!votedByMe}
                    onConfirm={() => {
                      SocialService.voteToKick(state, friend.userId, friend.displayName)
                        .then(res => {
                          if (res.skipped) return;
                          if (res.kicked) {
                            notify.toast(t3(lang, `${friend.displayName} was removed from the room`, `${friend.displayName} 已被移出房間`, `${friend.displayName}님이 방에서 제외되었습니다`), 'info');
                            onClose();
                          } else if (res.voted) {
                            notify.toast(
                              t3(lang, `Vote recorded (${res.voteCount}/3)`, `已匿名投票 (${res.voteCount}/3)`, `익명 투표 완료 (${res.voteCount}/3)`),
                              'info',
                            );
                          } else {
                            notify.toast(
                              t3(lang, 'Kick vote withdrawn', '已收回移出投票', '추방 투표를 철회했습니다'),
                              'info',
                            );
                          }
                        })
                        .catch(() => {
                          notify.toast(t3(lang, 'Failed to submit vote', '投票失敗，請稍後再試', '투표 처리에 실패했습니다'), 'error');
                        });
                    }}
                    onClose={closeConfirm}
                  />
                ),
              })
            }
          >
            <Text style={[styles.outlineBtnText, { color: COLORS.muted, fontSize: 12 }]}>
              {votedByMe
                ? t3(lang, `🚪 Voted to Kick (${voteCount}/3) · Withdraw`, `🚪 已投票移出 (${voteCount}/3) · 點擊收回`, `🚪 추방 투표 완료 (${voteCount}/3) · 철회`)
                : voteCount > 0
                  ? t3(lang, `🚪 Vote to Kick (${voteCount}/3)`, `🚪 匿名投票移出 (${voteCount}/3)`, `🚪 익명 추방 투표 (${voteCount}/3)`)
                  : t3(lang, '🚪 Vote to Kick from Room', '🚪 匿名投票移出房間', '🚪 방에서 익명 추방 투표')}
            </Text>
          </TouchableOpacity>
        </View>
      }
    >
      <TouchableOpacity
        style={{ marginVertical: 12, alignItems: 'center' }}
        activeOpacity={0.85}
        onPress={() => {
          // Already cheered today — silent snappy bounce only, no toast spam
          if (alreadyCheered || cheeredTriggeredRef.current) {
            triggerBounce();
            return;
          }
          const cute = isZh
            ? ['💖 摸摸頭！好開心～', '✨ 搖尾巴中～', '🐾 加油加油！']
            : lang === 'ko'
              ? ['💖 쓰담쓰담! 신나요~', '✨ 꼬리 살랑살랑~', '🐾 화이팅!']
              : ['💖 Pat pat! So happy~', '✨ Wagging happily~', '🐾 You got this!'];
          // Use ref counter so rapidly queued taps are all counted without stale-state drops
          const next = patsRef.current + 1;
          patsRef.current = next;
          setPats(next);
          if (next >= targetPats) {
            cheeredTriggeredRef.current = true;
            setCheeredLocal(true);
            stopCheerAnimation();
            OptimisticSync.enqueueCheer(state, friend.userId, friend.displayName);
            notify.toast(
              state.isOffline
                ? t3(lang, '🎉 Cheered! Will sync +0.1♥ when online 💖', '🎉 已加油！恢復連線後自動送出 +0.1♥ 💖', '🎉 응원 저장됨! 온라인 시 +0.1♥ 전송 💖')
                : t3(lang, '🎉 Cheered! Sent +0.1♥ 💖', '🎉 加油完成！送出 +0.1♥ 💖', '🎉 응원 완료! +0.1♥ 전송 💖'),
              'success',
              2000,
            );
          } else {
            triggerBounce();
            notify.toast(`${cute[next % cute.length]} (${next}/${targetPats})`, 'info', 1200);
          }
        }}
      >
        <Animated.View style={{ transform: [{ scale: pokeScale }] }}>
          <PetSprite
            avatarType={friend.avatarType}
            avatarId={friend.avatarId}
            avatarBase64={friend.avatarBase64}
            frame1Url={friend.avatarFrame1Url}
            frame2Url={friend.avatarFrame2Url}
            size={112}
            animate
          />
        </Animated.View>
      </TouchableOpacity>

      {alreadyCheered ? (
        <View style={[styles.chip, styles.chipDone]}>
          <Text style={[styles.chipText, styles.chipTextDone]}>
            ✓ {t3(
              lang,
              'Cheered today (+0.1♥)! Keep patting for fun~',
              '今天已幫他加油 (+0.1♥)！還可繼續摸摸～',
              '오늘 응원 완료 (+0.1♥)! 계속 쓰다듬어 보세요~',
            )}
          </Text>
        </View>
      ) : (
        <>
          <Text style={[styles.heartText, { textAlign: 'center' }]}>
            {'🐾'.repeat(Math.min(targetPats, pats))}
            {'○'.repeat(Math.max(0, targetPats - pats))} ({pats}/{targetPats}){' '}
            {t3(
              lang,
              `Tap ${targetPats}× to cheer (+0.1♥ total)`,
              `連點 ${targetPats} 下送出加油（共 +0.1♥）`,
              `${targetPats}번 탭해 응원 보내기 (총 +0.1♥)`,
            )}
          </Text>
          <ProgressBar
            variant="compact"
            progress={pats / targetPats}
            fillColor={COLORS.coral}
            style={{ width: '100%' }}
          />
        </>
      )}
    </AppDialog>
  );
}
