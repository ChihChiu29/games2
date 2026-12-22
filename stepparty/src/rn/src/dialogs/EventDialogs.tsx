import React from 'react';
import { Text, TouchableOpacity, View } from 'react-native';
import { AppDialog } from '../components/AppDialog';
import { PetSprite } from '../components/PetSprite';
import { PawPartyBridge } from '../nativeBridge';
import { useNotify } from '../notifications/NotificationCenter';
import { COLORS, fmtNum, rankBadgeBg, RARITY_THEME, styles } from '../theme';
import type { GachaSkin, PawPartyState } from '../types';

type GachaRollData = NonNullable<PawPartyState['lastGachaRoll']>;
type WeeklyRecapData = NonNullable<PawPartyState['weeklyRecap']>;

/* ── Gift Snack Dialog ───────────────────────────────────────────────────── */
export function GiftSnackDialog({
  foodId,
  state,
  onClose,
}: {
  foodId: string;
  state: PawPartyState;
  onClose: () => void;
}) {
  const isZh = state.language === 'zh';
  const notify = useNotify();
  const food = state.foodCatalog.find(f => f.id === foodId);
  const count = state.gachaState.foodInventory[foodId] ?? 0;
  const roomFriends = (state.roomCurrent?.players ?? []).filter(p => p.userId !== state.profile.userId);

  return (
    <AppDialog
      icon={food?.emoji ?? '🎁'}
      title={food ? `${isZh ? food.nameZh : food.nameEn} (×${count})` : (isZh ? '贈送點心給好友' : 'Gift Snack')}
      subtitle={isZh ? '選擇要贈送的好友' : 'Choose a friend to gift'}
      onClose={onClose}
    >
      {roomFriends.length === 0 ? (
        <Text style={styles.mutedText}>{isZh ? '房間裡還沒有其他好友喔！' : 'No other friends in room yet!'}</Text>
      ) : (
        roomFriends.map(f => (
          <TouchableOpacity
            key={f.userId}
            style={[styles.primaryBtn, { width: '100%', marginTop: 8 }]}
            onPress={() => {
              PawPartyBridge.giftSnack(foodId, f.userId, f.displayName);
              notify.toast(isZh ? `🎁 已送點心給 ${f.displayName}！` : `🎁 Sent snack to ${f.displayName}!`);
              onClose();
            }}
          >
            <Text style={styles.primaryBtnText}>🎁 {f.displayName}</Text>
          </TouchableOpacity>
        ))
      )}
    </AppDialog>
  );
}

/* ── Gacha Result Dialog ─────────────────────────────────────────────────── */
export function GachaResultDialog({
  roll,
  state,
  onClose,
}: {
  roll: GachaRollData;
  state: PawPartyState;
  onClose: () => void;
}) {
  const isZh = state.language === 'zh';
  const notify = useNotify();
  const sk = roll.skin;
  const rt = RARITY_THEME[sk.rarity] ?? RARITY_THEME.common;

  return (
    <AppDialog
      icon="✨"
      title={roll.isNew ? (isZh ? '獲得新角色！' : 'NEW PET!') : (isZh ? '獲得星星碎片 +1' : '+1 Star Dust')}
      subtitle={roll.guaranteedByPity ? (isZh ? '🌟 保底必中未擁有角色！' : '🌟 Pity Guaranteed New Pet!') : undefined}
      onClose={() => {
        PawPartyBridge.dismissGachaResult();
        onClose();
      }}
      centerBody
      footer={
        <View style={{ gap: 8 }}>
          <TouchableOpacity
            style={styles.primaryBtn}
            onPress={() => {
              PawPartyBridge.equipAvatar({
                avatarType: 'preset',
                avatarId: sk.id,
                avatarFrame1Url: sk.frame1Url,
                avatarFrame2Url: sk.frame2Url,
                displayLabel: isZh ? sk.nameZh : sk.nameEn,
              });
              PawPartyBridge.dismissGachaResult();
              notify.toast(isZh ? `🐾 已裝備 ${sk.nameZh}！` : `🐾 Equipped ${sk.nameEn}!`);
              onClose();
            }}
          >
            <Text style={styles.primaryBtnText}>🐾 {isZh ? '立刻裝備！' : 'Equip Now!'}</Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={styles.outlineBtn}
            onPress={() => {
              PawPartyBridge.dismissGachaResult();
              onClose();
            }}
          >
            <Text style={styles.outlineBtnText}>{isZh ? '太棒了！' : 'Awesome!'}</Text>
          </TouchableOpacity>
        </View>
      }
    >
      <View style={{ marginVertical: 10 }}>
        <PetSprite
          avatarType="preset"
          avatarId={sk.id}
          frame1Url={sk.frame1Url}
          frame2Url={sk.frame2Url}
          size={112}
          animate
          rarity={sk.rarity}
        />
      </View>
      <Text style={[styles.sectionTitle, { color: rt.text }]}>
        {isZh ? sk.nameZh : sk.nameEn} {sk.stars}
      </Text>
    </AppDialog>
  );
}

/* ── Sunday Weekly Recap Dialog ──────────────────────────────────────────── */
export function WeeklyRecapDialog({
  recap,
  state,
  onClose,
}: {
  recap: WeeklyRecapData;
  state: PawPartyState;
  onClose: () => void;
}) {
  const isZh = state.language === 'zh';
  const players = state.roomCurrent?.players ?? [];
  const podium = recap.rankings.slice(0, 3);
  const myEntry = recap.rankings.find(r => r.userId === state.profile.userId);
  const wonCrown = myEntry?.rank === 1 && recap.rankings.length >= 2;

  return (
    <AppDialog
      icon="🏆"
      title={isZh ? '上週派對結算！' : "Last Week's Recap!"}
      subtitle={`📅 ${recap.weekStart} ~ ${recap.weekEnd}`}
      onClose={() => {
        PawPartyBridge.dismissWeeklyRecap();
        onClose();
      }}
      centerBody
      footer={
        <TouchableOpacity
          style={styles.primaryBtn}
          onPress={() => {
            PawPartyBridge.dismissWeeklyRecap();
            onClose();
          }}
        >
          <Text style={styles.primaryBtnText}>{isZh ? '開始新的一週！🐾' : 'Start New Week! 🐾'}</Text>
        </TouchableOpacity>
      }
    >
      {wonCrown && (
        <View style={[styles.chip, { marginBottom: 8 }]}>
          <Text style={styles.chipText}>
            👑 {isZh ? '恭喜奪冠！獲得 +1 抽獎券 🎟️' : 'You won #1! Earned +1 Gacha Ticket 🎟️'}
          </Text>
        </View>
      )}
      <View style={{ width: '100%' }}>
        {podium.map(r => {
          const live = players.find(p => p.userId === r.userId);
          const medal = r.rank === 1 ? '👑' : r.rank === 2 ? '🥈' : '🥉';
          return (
            <View key={r.userId} style={[styles.rowBetween, styles.eventRow]}>
              <View style={[styles.rowCenter, { flex: 1, marginRight: 8 }]}>
                <View style={[styles.rankBadge, { minWidth: 32, alignItems: 'center', backgroundColor: rankBadgeBg(r.rank) }]}>
                  <Text style={styles.rankText}>{medal}</Text>
                </View>
                <PetSprite
                  avatarType={live ? live.avatarType : (r.avatarType || 'preset')}
                  avatarId={live ? live.avatarId : (r.avatarId || 'shiba')}
                  avatarBase64={live ? live.avatarBase64 : null}
                  frame1Url={live ? live.avatarFrame1Url : r.avatarFrame1Url}
                  frame2Url={live ? live.avatarFrame2Url : null}
                  size={34}
                  animate
                />
                <Text style={[styles.playerName, { marginLeft: 8, flexShrink: 1 }]} numberOfLines={1}>
                  {r.displayName}
                </Text>
              </View>
              <Text style={[styles.scoreText, r.rank === 1 && { color: COLORS.coral }]}>
                👣 {fmtNum(r.weeklySteps)}
              </Text>
            </View>
          );
        })}
      </View>
    </AppDialog>
  );
}

/* ── Foraged Snacks Discovery Dialog ─────────────────────────────────────── */
export function ForageDropsDialog({
  state,
  allUnlockedSkins,
  onClose,
}: {
  state: PawPartyState;
  allUnlockedSkins: GachaSkin[];
  onClose: () => void;
}) {
  const isZh = state.language === 'zh';
  return (
    <AppDialog
      icon="🍓"
      title={isZh ? '寵物尋寶找到點心！' : 'Your Pets Found Snacks!'}
      onClose={() => {
        PawPartyBridge.dismissForageDrops();
        onClose();
      }}
      footer={
        <TouchableOpacity
          style={styles.primaryBtn}
          onPress={() => {
            PawPartyBridge.dismissForageDrops();
            onClose();
          }}
        >
          <Text style={styles.primaryBtnText}>{isZh ? '收進點心袋 🎒' : 'Put in Bag 🎒'}</Text>
        </TouchableOpacity>
      }
    >
      {(state.recentForageDrops ?? []).map((d, idx) => {
        const sk = allUnlockedSkins.find(s => s.id === d.skinId);
        return (
          <View key={`${d.skinId}_${d.foodId}_${idx}`} style={[styles.rowCenter, styles.eventRow]}>
            <PetSprite
              avatarType="preset"
              avatarId={d.skinId}
              frame1Url={sk?.frame1Url ?? null}
              frame2Url={sk?.frame2Url ?? null}
              rarity={sk?.rarity}
              size={34}
              animate
            />
            <Text style={[styles.postBody, { marginTop: 0, marginLeft: 8, flex: 1 }]}>
              {d.emoji} {isZh ? `${d.petName} 撿到了 ${d.nameZh}！` : `${d.petName} found ${d.nameEn}!`}
            </Text>
          </View>
        );
      })}
    </AppDialog>
  );
}

/* ── Social Inbox Dialog ─────────────────────────────────────────────────── */
export function SocialInboxDialog({
  state,
  onClose,
}: {
  state: PawPartyState;
  onClose: () => void;
}) {
  const isZh = state.language === 'zh';
  return (
    <AppDialog
      icon="🎉"
      title={isZh ? '收到加油與禮物！' : 'Cheers & Gifts!'}
      onClose={() => {
        PawPartyBridge.dismissSocialInbox();
        onClose();
      }}
      footer={
        <TouchableOpacity
          style={styles.primaryBtn}
          onPress={() => {
            PawPartyBridge.dismissSocialInbox();
            onClose();
          }}
        >
          <Text style={styles.primaryBtnText}>{isZh ? '太棒了！' : 'Awesome!'}</Text>
        </TouchableOpacity>
      }
    >
      {state.incomingSocialEvents.map(ev => {
        const food = ev.foodId ? state.foodCatalog.find(f => f.id === ev.foodId) : null;
        return (
          <View key={ev.id} style={styles.eventRow}>
            <Text style={[styles.postBody, { marginTop: 0 }]}>
              {ev.type === 'cheer'
                ? (isZh ? `👏 ${ev.fromDisplayName} 幫你加油！寵物 +0.1♥ 💖` : `👏 ${ev.fromDisplayName} cheered for you! Pet +0.1♥ 💖`)
                : food
                  ? (isZh ? `🎁 ${ev.fromDisplayName} 送了你 ${food.emoji} ${food.nameZh}！` : `🎁 ${ev.fromDisplayName} gifted you ${food.emoji} ${food.nameEn}!`)
                  : (isZh ? `🎁 ${ev.fromDisplayName} 送了你一份點心！` : `🎁 ${ev.fromDisplayName} gifted you a snack!`)}
            </Text>
          </View>
        );
      })}
    </AppDialog>
  );
}

/* ── Kicked from Room Notice Dialog ──────────────────────────────────────── */
export function KickedDialog({
  roomId,
  isZh,
  onClose,
}: {
  roomId: string;
  isZh: boolean;
  onClose: () => void;
}) {
  return (
    <AppDialog
      icon="🚪"
      title={isZh ? '已被移出房間' : 'Removed from Room'}
      dismissible={false}
      footer={
        <TouchableOpacity
          style={styles.primaryBtn}
          onPress={() => {
            PawPartyBridge.dismissKickedNotice();
            onClose();
          }}
        >
          <Text style={styles.primaryBtnText}>{isZh ? '知道了' : 'OK'}</Text>
        </TouchableOpacity>
      }
    >
      <Text style={[styles.postBody, { marginTop: 0 }]}>
        {isZh
          ? `你已被移出房間 ${roomId}，需等待 7 天後才能重新加入。你也可以隨時在設定頁面加入其他房間。`
          : `You have been removed from Room ${roomId} and can rejoin after 7 days. You can join another room anytime in Settings.`}
      </Text>
    </AppDialog>
  );
}
