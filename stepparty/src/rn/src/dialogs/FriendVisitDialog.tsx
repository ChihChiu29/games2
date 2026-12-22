import React, { useRef, useState } from 'react';
import { Animated, Text, TouchableOpacity, View } from 'react-native';
import { AppDialog } from '../components/AppDialog';
import { PetSprite } from '../components/PetSprite';
import { PawPartyBridge } from '../nativeBridge';
import { useNotify } from '../notifications/NotificationCenter';
import { COLORS, fmtNum, styles } from '../theme';
import type { PawPartyState, RoomPlayer } from '../types';

interface FriendVisitDialogProps {
  friend: RoomPlayer;
  state: PawPartyState;
  onClose: () => void;
}

/** Standalone Friend Pet Visit dialog — 3-tap patting sends daily +0.1♥ Cheer. */
export function FriendVisitDialog({ friend, state, onClose }: FriendVisitDialogProps) {
  const isZh = state.language === 'zh';
  const notify = useNotify();
  const [pats, setPats] = useState(0);
  const pokeScale = useRef(new Animated.Value(1)).current;

  const alreadyCheered = state.cheeredTodayIds.includes(friend.userId);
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
        <TouchableOpacity style={styles.outlineBtn} onPress={onClose}>
          <Text style={styles.outlineBtnText}>{isZh ? '關閉' : 'Close'}</Text>
        </TouchableOpacity>
      }
    >
      <TouchableOpacity
        style={{ marginVertical: 12, alignItems: 'center' }}
        activeOpacity={0.85}
        onPress={() => {
          triggerBounce();
          const cute = isZh
            ? ['💖 摸摸頭！好開心～', '✨ 搖尾巴中～', '🐾 加油加油！']
            : ['💖 Pat pat! So happy~', '✨ Wagging happily~', '🐾 You got this!'];
          if (alreadyCheered) {
            notify.toast(cute[Math.floor(Math.random() * cute.length)], 'info', 1300);
          } else {
            const next = pats + 1;
            setPats(next);
            if (next >= targetPats) {
              PawPartyBridge.cheerFriend(friend.userId, friend.displayName);
              notify.toast(isZh ? '🎉 加油完成！送出 +0.1♥ 💖' : '🎉 Cheered! Sent +0.1♥ 💖', 'success', 2000);
            } else {
              notify.toast(`${cute[next % cute.length]} (${next}/${targetPats})`, 'info', 1200);
            }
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
            ✓ {isZh ? '今天已幫他加油 (+0.1♥)！還可繼續摸摸～' : 'Cheered today (+0.1♥)! Keep patting for fun~'}
          </Text>
        </View>
      ) : (
        <>
          <Text style={[styles.heartText, { textAlign: 'center' }]}>
            {'💖'.repeat(Math.min(targetPats, pats))}
            {'🤍'.repeat(Math.max(0, targetPats - pats))}{' '}
            {isZh ? `連點寵物 ${targetPats} 次送出每日加油 (+0.1♥)` : `Tap pet ${targetPats} times to send daily Cheer (+0.1♥)`}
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
