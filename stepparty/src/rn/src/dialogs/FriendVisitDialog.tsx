import React, { useRef, useState } from 'react';
import { Animated, Text, TouchableOpacity, View } from 'react-native';
import { AppDialog } from '../components/AppDialog';
import { PetSprite } from '../components/PetSprite';
import { t3 } from '../i18n';
import { PawPartyBridge } from '../nativeBridge';
import { useNotify } from '../notifications/NotificationCenter';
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
  const pokeScale = useRef(new Animated.Value(1)).current;

  const alreadyCheered = state.cheeredTodayIds.includes(friend.userId);
  const kickInfo = state.kickVotesByTarget[friend.userId];
  const voteCount = kickInfo?.voteCount ?? 0;
  const votedByMe = kickInfo?.votedByMe ?? false;
  const targetPats = 3;

  const triggerBounce = () => {
    pokeScale.setValue(0.86);
    Animated.spring(pokeScale, {
      toValue: 1,
      friction: 4,
      tension: 160,
      useNativeDriver: true,
    }).start();
  };

  return (
    <AppDialog
      icon="🐾"
      title={isZh ? `拜訪 ${friend.displayName} 的夥伴` : `Visiting ${friend.displayName}'s Pet`}
      subtitle={`👣 ${fmtNum(friend.weeklySteps)} ${isZh ? '本週分數' : 'weekly score'}${(friend.walkStreak ?? 0) > 0 ? ` · 🔥 ${friend.walkStreak}d` : ''}`}
      onClose={onClose}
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
                        ? (isZh ? `收回對 ${friend.displayName} 的投票？` : `Withdraw kick vote for ${friend.displayName}?`)
                        : (isZh ? `匿名投票移出 ${friend.displayName}？` : `Vote to kick ${friend.displayName}?`)
                    }
                    message={
                      isZh
                        ? `滿 3 票將移出房間（目前 ${voteCount}/3 票），7 天後才可重新加入，投票完全匿名。`
                        : `Removed at 3 votes (currently ${voteCount}/3) with a 7-day cooldown. Completely anonymous.`
                    }
                    cancelLabel={isZh ? '取消' : 'Cancel'}
                    confirmLabel={votedByMe ? (isZh ? '收回' : 'Withdraw') : (isZh ? '確認投票' : 'Vote Kick')}
                    destructive={!votedByMe}
                    onConfirm={() => PawPartyBridge.voteToKick(friend.userId, friend.displayName)}
                    onClose={closeConfirm}
                  />
                ),
              })
            }
          >
            <Text style={[styles.outlineBtnText, { color: COLORS.muted, fontSize: 12 }]}>
              {votedByMe
                ? (isZh ? `🚪 已投票移出 (${voteCount}/3) · 點擊收回` : `🚪 Voted to Kick (${voteCount}/3) · Withdraw`)
                : voteCount > 0
                  ? (isZh ? `🚪 匿名投票移出 (${voteCount}/3)` : `🚪 Vote to Kick (${voteCount}/3)`)
                  : (isZh ? '🚪 匿名投票移出房間' : '🚪 Vote to Kick from Room')}
            </Text>
          </TouchableOpacity>
        </View>
      }
    >
      <TouchableOpacity
        style={{ marginVertical: 12, alignItems: 'center' }}
        activeOpacity={0.85}
        onPress={() => {
          triggerBounce();
          // Already cheered today — silent bounce only, no toast spam
          if (alreadyCheered) return;
          const cute = isZh
            ? ['💖 摸摸頭！好開心～', '✨ 搖尾巴中～', '🐾 加油加油！']
            : lang === 'ko'
              ? ['💖 쓰담쓰담! 신나요~', '✨ 꼬리 살랑살랑~', '🐾 화이팅!']
              : ['💖 Pat pat! So happy~', '✨ Wagging happily~', '🐾 You got this!'];
          const next = pats + 1;
          setPats(next);
          if (next >= targetPats) {
            PawPartyBridge.cheerFriend(friend.userId, friend.displayName);
            notify.toast(
              t3(lang, '🎉 Cheered! Sent +0.1♥ 💖', '🎉 加油完成！送出 +0.1♥ 💖', '🎉 응원 완료! +0.1♥ 전송 💖'),
              'success',
              2000,
            );
          } else {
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
          <View style={[styles.progressTrack, { width: '100%' }]}>
            <View
              style={[
                styles.progressFill,
                { width: `${Math.min(100, Math.round((pats / targetPats) * 100))}%`, backgroundColor: COLORS.coral },
              ]}
            />
          </View>
        </>
      )}
    </AppDialog>
  );
}
