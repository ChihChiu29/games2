import React from 'react';
import { Text, TouchableOpacity, View } from 'react-native';
import { AppDialog } from '../components/AppDialog';
import { PetSprite } from '../components/PetSprite';
import { foodDisplayName, petDisplayName, t3 } from '../i18n';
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
  const lang = state.language;
  const isZh = lang === 'zh';
  const notify = useNotify();
  const food = state.foodCatalog.find(f => f.id === foodId);
  const count = state.gachaState.foodInventory[foodId] ?? 0;
  const roomFriends = (state.roomCurrent?.players ?? []).filter(p => p.userId !== state.profile.userId);

  return (
    <AppDialog
      icon={food?.emoji ?? '🎁'}
      title={food ? `${foodDisplayName(lang, food)} (×${count})` : t3(lang, 'Gift Snack', '贈送點心給好友', '간식 선물')}
      subtitle={t3(lang, 'Choose a friend to gift', '選擇要贈送的好友', '선물할 친구를 선택하세요')}
      onClose={onClose}
    >
      {roomFriends.length === 0 ? (
        <Text style={styles.mutedText}>
          {t3(lang, 'No other friends in room yet!', '房間裡還沒有其他好友喔！', '방에 아직 다른 친구가 없어요!')}
        </Text>
      ) : (
        roomFriends.map(f => (
          <TouchableOpacity
            key={f.userId}
            style={[styles.primaryBtn, { width: '100%', marginTop: 8 }]}
            onPress={() => {
              if (state.isOffline) {
                notify.toast(
                  t3(
                    lang,
                    '⚠️ Offline — reconnect to gift snacks',
                    '⚠️ 離線中 — 連線後才能贈送點心',
                    '⚠️ 오프라인 — 연결 후 간식을 선물할 수 있어요',
                  ),
                  'warning',
                );
                return;
              }
              PawPartyBridge.giftSnack(foodId, f.userId, f.displayName);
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
  const lang = state.language;
  const isZh = lang === 'zh';
  const notify = useNotify();
  const sk = roll.skin;
  const skName = petDisplayName(lang, sk);
  const rt = RARITY_THEME[sk.rarity] ?? RARITY_THEME.common;

  return (
    <AppDialog
      icon="✨"
      title={
        roll.isNew
          ? t3(lang, 'NEW PET!', '獲得新角色！', '새 펫 획득!')
          : t3(lang, 'Already Owned!', '已經擁有囉！', '이미 보유한 펫!')
      }
      onClose={onClose}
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
                displayLabel: skName,
              });
              notify.toast(t3(lang, `🐾 Equipped ${skName}!`, `🐾 已裝備 ${skName}！`, `🐾 ${skName} 장착!`));
              onClose();
            }}
          >
            <Text style={styles.primaryBtnText}>🐾 {t3(lang, 'Equip Now!', '立刻裝備！', '지금 장착!')}</Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={styles.outlineBtn}
            onPress={onClose}
          >
            <Text style={styles.outlineBtnText}>{t3(lang, 'Awesome!', '太棒了！', '좋아요!')}</Text>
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
        {skName} {sk.stars}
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
  const lang = state.language;
  const players = state.roomCurrent?.players ?? [];
  const podium = recap.rankings.slice(0, 3);
  const myEntry = recap.rankings.find(r => r.userId === state.profile.userId);
  const wonCrown = myEntry?.rank === 1 && recap.rankings.length >= 2;

  return (
    <AppDialog
      icon="🏆"
      title={t3(lang, "Last Week's Recap!", '上週派對結算！', '지난주 파티 결산!')}
      subtitle={`📅 ${recap.weekStart} ~ ${recap.weekEnd}`}
      onClose={onClose}
      centerBody
      footer={
        <TouchableOpacity
          style={styles.primaryBtn}
          onPress={onClose}
        >
          <Text style={styles.primaryBtnText}>{t3(lang, 'Start New Week! 🐾', '開始新的一週！🐾', '새 한 주 시작! 🐾')}</Text>
        </TouchableOpacity>
      }
    >
      {wonCrown && (
        <View style={[styles.chip, { marginBottom: 8 }]}>
          <Text style={styles.chipText}>
            👑 {t3(lang, 'You won #1! Earned +1 Gacha Ticket 🎟️', '恭喜奪冠！獲得 +1 抽獎券 🎟️', '1위 축하해요! 뽑기 티켓 +1 🎟️')}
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
  const lang = state.language;
  return (
    <AppDialog
      icon="🍓"
      title={t3(lang, 'Your Pets Found Snacks!', '寵物尋寶找到點心！', '펫이 간식을 찾아왔어요!')}
      onClose={onClose}
      footer={
        <TouchableOpacity
          style={styles.primaryBtn}
          onPress={onClose}
        >
          <Text style={styles.primaryBtnText}>{t3(lang, 'Put in Bag 🎒', '收進點心袋 🎒', '가방에 넣기 🎒')}</Text>
        </TouchableOpacity>
      }
    >
      {(state.recentForageDrops ?? []).map((d, idx) => {
        const sk = allUnlockedSkins.find(s => s.id === d.skinId);
        const fName = foodDisplayName(lang, d);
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
              {d.emoji}{' '}
              {t3(
                lang,
                `${d.petName} found ${fName}!`,
                `${d.petName} 撿到了 ${fName}！`,
                `${d.petName}이(가) ${fName}을(를) 찾았어요!`,
              )}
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
  const lang = state.language;
  return (
    <AppDialog
      icon="🎉"
      title={t3(lang, 'Social Updates!', '收到互動通知！', '소셜 알림!')}
      onClose={onClose}
      footer={
        <TouchableOpacity
          style={styles.primaryBtn}
          onPress={onClose}
        >
          <Text style={styles.primaryBtnText}>{t3(lang, 'Awesome!', '太棒了！', '좋아요!')}</Text>
        </TouchableOpacity>
      }
    >
      {state.incomingSocialEvents.map(ev => {
        const food = ev.foodId ? state.foodCatalog.find(f => f.id === ev.foodId) : null;
        return (
          <View key={ev.id} style={styles.eventRow}>
            <Text style={[styles.postBody, { marginTop: 0 }]}>
              {ev.type === 'cheer'
                ? t3(
                    lang,
                    `👏 ${ev.fromDisplayName} cheered for you! Pet +0.1♥ 💖`,
                    `👏 ${ev.fromDisplayName} 幫你加油！寵物 +0.1♥ 💖`,
                    `👏 ${ev.fromDisplayName}님이 응원했어요! 펫 +0.1♥ 💖`,
                  )
                : ev.type === 'mention'
                  ? t3(
                      lang,
                      `💬 ${ev.fromDisplayName} mentioned you: "${ev.mentionPreview ?? ''}"`,
                      `💬 ${ev.fromDisplayName} 在群聊標記了你：「${ev.mentionPreview ?? ''}」`,
                      `💬 ${ev.fromDisplayName}님이 멘션했어요: "${ev.mentionPreview ?? ''}"`,
                    )
                  : ev.type === 'chat_photo'
                    ? t3(
                        lang,
                        `🖼️ ${ev.fromDisplayName} shared a postcard in Chat${ev.mentionPreview ? `: "${ev.mentionPreview}"` : '!'}`,
                        `🖼️ ${ev.fromDisplayName} 在群聊分享了明信片${ev.mentionPreview ? `：「${ev.mentionPreview}」` : '！'}`,
                        `🖼️ ${ev.fromDisplayName}님이 채팅에 엽서를 공유했어요${ev.mentionPreview ? `: "${ev.mentionPreview}"` : '!'}`,
                      )
                    : food
                    ? t3(
                        lang,
                        `🎁 ${ev.fromDisplayName} gifted you ${food.emoji} ${foodDisplayName(lang, food)}!`,
                        `🎁 ${ev.fromDisplayName} 送了你 ${food.emoji} ${foodDisplayName(lang, food)}！`,
                        `🎁 ${ev.fromDisplayName}님이 ${food.emoji} ${foodDisplayName(lang, food)}을(를) 선물했어요!`,
                      )
                    : t3(
                        lang,
                        `🎁 ${ev.fromDisplayName} gifted you a snack!`,
                        `🎁 ${ev.fromDisplayName} 送了你一份點心！`,
                        `🎁 ${ev.fromDisplayName}님이 간식을 선물했어요!`,
                      )}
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
  lang,
  onClose,
}: {
  roomId: string;
  lang: PawPartyState['language'];
  onClose: () => void;
}) {
  return (
    <AppDialog
      icon="🚪"
      title={t3(lang, 'Removed from Room', '已被移出房間', '방에서 내보내짐')}
      dismissible={false}
      footer={
        <TouchableOpacity
          style={styles.primaryBtn}
          onPress={() => {
            PawPartyBridge.dismissKickedNotice();
            onClose();
          }}
        >
          <Text style={styles.primaryBtnText}>{t3(lang, 'OK', '知道了', '확인')}</Text>
        </TouchableOpacity>
      }
    >
      <Text style={[styles.postBody, { marginTop: 0 }]}>
        {t3(
          lang,
          `You have been removed from Room ${roomId} and can rejoin after 7 days. You can join another room anytime in Settings.`,
          `你已被移出房間 ${roomId}，需等待 7 天後才能重新加入。你也可以隨時在設定頁面加入其他房間。`,
          `방 ${roomId}에서 내보내져 7일 후 다시 참여할 수 있어요. 설정에서 언제든 다른 방에 참여할 수 있습니다.`,
        )}
      </Text>
    </AppDialog>
  );
}
