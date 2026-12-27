import React, { useState } from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { AppDialog } from '../components/AppDialog';
import { PetSprite } from '../components/PetSprite';
import { t3 } from '../i18n';
import { COLORS, fmtNum, styles } from '../theme';
import type { PawPartyState } from '../types';

type AppLang = PawPartyState['language'];

export const HOW_TO_PLAY_DIALOG_ID = 'how_to_play';

interface TutorialPage {
  badge: string;
  title: string;
  bullets: string[];
  renderIllustration: (lang: AppLang) => React.ReactNode;
}

const PAGES_EN_ZH_KO = (lang: AppLang, stepsPerDraw: number): TutorialPage[] => {
  const spd = fmtNum(Math.max(1, Math.round(stepsPerDraw)));
  return [
  {
    badge: t3(lang, 'Step 1 · Party & Race', '第 1 頁 · 派對與共同目標', '1단계 · 파티 & 목표'),
    title: t3(lang, '🏃 Walk Together & 150k Goal', '🏃 每週步數賽與 15 萬步目標', '🏃 함께 걷기 & 15만 걸음 목표'),
    bullets: [
      t3(
        lang,
        '• Weekly race resets every Sunday 00:00 Taiwan time (UTC+8).',
        '• 每週競賽於台灣時間週日 00:00 結算歸零重新開跑。',
        '• 주간 레이스는 매주 일요일 00:00(대만시간)에 초기화돼요.',
      ),
      t3(
        lang,
        '• #1 place (in a 2+ walker room) earns +1 bonus Gacha Pull!',
        '• 房間 2 人以上時，週冠軍可獲得 +1 抽獎券獎勵！',
        '• 2명 이상 방에서 1위를 하면 보너스 뽑기 +1장을 받아요!',
      ),
      t3(
        lang,
        '• Every room shares a fixed 150,000 raw-step Weekly Goal: reach it together for +1 Pull & 2 Rare/Epic snacks!',
        '• 每個房間共享固定 150,000 原始步數目標，全體達成每人拿 +1 抽與 2 個稀有/史詩點心！',
        '• 모든 방은 고정 150,000 걸음 공동 목표를 공유하며 달성 시 뽑기 +1 & 희귀/에픽 간식 2개를 받아요!',
      ),
    ],
    renderIllustration: l => (
      <View style={[illus.scene, { backgroundColor: '#FFF7EE', borderColor: '#F3DFC8' }]}>
        <View style={illus.trackRow}>
          <View style={illus.rankBadge}><Text style={illus.rankBadgeText}>#1</Text></View>
          <View style={illus.trackLine}>
            <View style={[illus.trackFill, { width: '78%', backgroundColor: COLORS.coral }]} />
          </View>
          <PetSprite avatarType="preset" avatarId="shiba" size={40} animate />
        </View>
        <View style={[illus.trackRow, { marginTop: 6 }]}>
          <View style={[illus.rankBadge, { backgroundColor: '#F2E8DF' }]}><Text style={[illus.rankBadgeText, { color: COLORS.espresso }]}>#2</Text></View>
          <View style={illus.trackLine}>
            <View style={[illus.trackFill, { width: '58%', backgroundColor: '#F4A261' }]} />
          </View>
          <PetSprite avatarType="preset" avatarId="cat" size={38} animate />
        </View>
        <View style={illus.goalBox}>
          <View style={styles.rowBetween}>
            <Text style={illus.goalLabel}>🏔️ {t3(l, 'Room Goal', '房間共同目標', '방 공동 목표')}</Text>
            <Text style={illus.goalVal}>150,000 👣</Text>
          </View>
          <View style={illus.goalBarBg}>
            <View style={[illus.goalBarFill, { width: '82%' }]} />
          </View>
          <Text style={illus.goalReward}>🎁 +1 {t3(l, 'Pull', '抽', '뽑기')} · 🍓 ×2</Text>
        </View>
      </View>
    ),
  },
  {
    badge: t3(lang, 'Step 2 · Walk Squad', '第 2 頁 · 散步小隊與愛心', '2단계 · 산책 팀 & 하트'),
    title: t3(lang, '🐾 3 Pets, Boosts & 5♥ Cards', '🐾 3 隻夥伴、加成與 5♥ 紀念卡', '🐾 펫 3마리, 부스트 & 5♥ 엽서'),
    bullets: [
      t3(
        lang,
        '• Equip up to 3 pets in your Walk Squad — your Lead pet gives 1.5× boost!',
        '• 最多可派 3 隻寵物組成散步小隊，領隊寵物享有 1.5× 加成！',
        '• 최대 3마리의 펫을 산책 팀에 편성할 수 있으며 리더 펫은 부스트가 1.5배예요!',
      ),
      t3(
        lang,
        '• Walk together or feed snacks to grow hearts up to 5♥ and stack all 3 pets’ step boosts.',
        '• 帶著走路或餵食點心可提升好感度至 5♥，並疊加 3 隻寵物的步數加成。',
        '• 함께 걷거나 간식을 주면 하트가 최대 5♥까지 오르며 펫 3마리의 부스트가 모두 중첩돼요.',
      ),
      t3(
        lang,
        '• Reaching 5♥ unlocks a permanent ⭐ 5♥ Souvenir Postcard from that pet!',
        '• 達到 5♥ 滿心即可獲得該寵物專屬的 ⭐ 5♥ 紀念明信片！',
        '• 5♥를 달성하면 해당 펫의 영구 ⭐ 5♥ 기념 엽서를 받아요!',
      ),
    ],
    renderIllustration: l => (
      <View style={[illus.scene, { backgroundColor: '#FFF5F8', borderColor: '#F3D2DF' }]}>
        <View style={illus.squadRow}>
          <View style={illus.petSpot}>
            <PetSprite avatarType="preset" avatarId="bunny" size={40} animate />
            <Text style={illus.spotTag}>+10%</Text>
          </View>
          <View style={[illus.petSpot, illus.leadSpot]}>
            <Text style={illus.leadCrown}>👑 {t3(l, 'Lead 1.5×', '領隊 1.5×', '리더 1.5×')}</Text>
            <PetSprite avatarType="preset" avatarId="shiba" size={50} animate />
            <Text style={[illus.spotTag, { color: COLORS.coral }]}>+15%</Text>
          </View>
          <View style={illus.petSpot}>
            <PetSprite avatarType="preset" avatarId="panda" size={40} animate />
            <Text style={illus.spotTag}>+10%</Text>
          </View>
        </View>
        <View style={illus.heartBanner}>
          <Text style={illus.heartsText}>♥♥♥♥♥ 5.00</Text>
          <View style={illus.souvenirChip}>
            <Text style={illus.souvenirChipText}>⭐ {t3(l, '5♥ Souvenir Card!', '5♥ 紀念明信片！', '5♥ 기념 엽서!')}</Text>
          </View>
        </View>
      </View>
    ),
  },
  {
    badge: t3(lang, 'Step 3 · Gacha & Park', '第 3 頁 · 抽獎與寵物公園', '3단계 · 뽑기 & 펫 파크'),
    title: t3(lang, '🎁 Gacha Pulls & 🌿 Pet Park', '🎁 步數抽獎與 🌿 寵物公園', '🎁 걸음 뽑기 & 🌿 펫 파크'),
    bullets: [
      t3(
        lang,
        `• Every ${spd} raw steps earns 1 Gacha Pull to unlock seasonal pets!`,
        `• 每累積 ${spd} 原始步數即可獲得 1 張抽獎券，收集當期限定寵物！`,
        `• ${spd} 걸음마다 뽑기권 1장을 얻어 시즌 펫을 수집할 수 있어요!`,
      ),
      t3(
        lang,
        '• Pets forage snacks every hour — walking speeds it up (+1 hour per 2,000 steps).',
        '• 寵物每小時自動外出尋寶撿點心，走路還能加速（每 2,000 步加速 1 小時）。',
        '• 펫이 매시간 간식을 찾아오며, 걸을수록 빨라져요 (2,000걸음당 1시간 가속).',
      ),
      t3(
        lang,
        '• Open Pets → 🌿 Park to watch all your pets roam, bump, nap, and chase treats you toss!',
        '• 打開「寵物 → 🌿 公園」，看所有寵物自由散步、互碰打招呼、打盹，還能點擊草地丟點心！',
        '• 펫 → 🌿 파크에서 모든 펫이 뛰어놀고 인사하고 간식을 쫓아가는 모습을 구경하세요!',
      ),
    ],
    renderIllustration: l => (
      <View style={[illus.scene, { backgroundColor: '#EDF8E8', borderColor: '#CBE6BF' }]}>
        <View style={illus.parkHeader}>
          <View style={illus.pillCoral}>
            <Text style={illus.pillCoralText}>🎁 {spd} 👣 = 1 {t3(l, 'Pull', '抽', '뽑기')}</Text>
          </View>
          <View style={illus.pillGreen}>
            <Text style={illus.pillGreenText}>🌿 {t3(l, 'Pet Park', '寵物公園', '펫 파크')}</Text>
          </View>
        </View>
        <View style={illus.parkGrass}>
          <View style={{ alignItems: 'center' }}>
            <Text style={{ fontSize: 12 }}>💕</Text>
            <PetSprite avatarType="preset" avatarId="frog" size={42} animate />
          </View>
          <View style={{ alignItems: 'center', marginTop: 10 }}>
            <Text style={{ fontSize: 16 }}>🍓</Text>
            <Text style={illus.tossHint}>{t3(l, 'Tap grass!', '點草地餵食!', '탭해서 간식!')}</Text>
          </View>
          <View style={{ alignItems: 'center' }}>
            <Text style={{ fontSize: 12 }}>✨</Text>
            <PetSprite avatarType="preset" avatarId="duck" size={42} animate />
          </View>
        </View>
      </View>
    ),
  },
  {
    badge: t3(lang, 'Step 4 · Social & Cards', '第 4 頁 · 社交與實體明信片', '4단계 · 소셜 & 엽서'),
    title: t3(lang, '💬 Social Chat & Postcards', '💬 社交群聊與實體明信片', '💬 소셜 채팅 & 실물 엽서'),
    bullets: [
      t3(
        lang,
        '• In Social, tap @ to multi-tag friends (sends instant push alerts) and tap emojis for instant reactions.',
        '• 在「社交」群聊點 @ 可一次標記多位好友（立即發送通知），點表情符號可即時回應。',
        '• 소셜 채팅에서 @로 여러 친구를 태그해 알림을 보내고 이모지로 즉시 반응할 수 있어요.',
      ),
      t3(
        lang,
        '• Tap a friend’s pet on Party 3× to send a daily +0.1♥ cheer!',
        '• 在派對頁連點好友的寵物 3 下，每天送出 +0.1♥ 加油鼓勵！',
        '• 파티 탭에서 친구 펫을 3번 탭하면 매일 +0.1♥ 응원을 보낼 수 있어요!',
      ),
      t3(
        lang,
        '• Postcards are physical: mailing transfers the card to 1 friend; posting to Social shares it with the room. Pin up to 5 on Party!',
        '• 明信片如同實體卡片：寄給 1 位好友會移交給對方收藏；發到群聊會分享給全房。最多可釘選 5 張展示在派對頁！',
        '• 엽서는 실물 카드처럼 1명에게 보내면 상대방에게 전달되고, 채팅에 올리면 방 전체와 공유돼요. 최대 5장 전시 가능!',
      ),
    ],
    renderIllustration: l => (
      <View style={[illus.scene, { backgroundColor: '#F5F7FF', borderColor: '#D5DDF5' }]}>
        <View style={illus.chatBubble}>
          <Text style={illus.chatText}>
            <Text style={{ color: COLORS.coral, fontWeight: '800' }}>@Alex @Mina </Text>
            {t3(l, 'Morning walk done! 🌅', '早安散步完成！🌅', '아침 산책 완료! 🌅')}
          </Text>
          <View style={illus.reactionRow}>
            <View style={illus.rxPill}><Text style={illus.rxText}>❤️ 2</Text></View>
            <View style={illus.rxPill}><Text style={illus.rxText}>🔥 1</Text></View>
            <View style={illus.rxPill}><Text style={illus.rxText}>👏 1</Text></View>
          </View>
        </View>
        <View style={illus.postcardMini}>
          <PetSprite avatarType="preset" avatarId="penguin" size={34} animate />
          <View style={{ flex: 1, marginLeft: 8 }}>
            <Text style={illus.pcTitle}>✉️ {t3(l, 'Physical Postcard', '實體明信片', '실물 엽서')}</Text>
            <Text style={illus.pcSub}>
              {t3(l, 'Mail to 1 friend → transfers ownership', '寄給 1 位好友 → 移交對方收藏', '친구 1명에게 전송 → 소유권 이동')}
            </Text>
          </View>
        </View>
      </View>
    ),
  },
  {
    badge: t3(lang, 'Step 5 · Sync & Setup', '第 5 頁 · 步數同步與權限', '5단계 · 동기화 & 권한'),
    title: t3(lang, '🛡️ Accurate Step Sync Tips', '🛡️ 步數準確同步小撇步', '🛡️ 정확한 걸음 동기화 팁'),
    bullets: [
      t3(
        lang,
        '• Connect Google Fit, Samsung Health, or Fitbit to write steps into Health Connect.',
        '• 請確認 Google Fit、Samsung Health 或 Fitbit 已連結並將步數寫入 Health Connect。',
        '• Google Fit, Samsung Health 또는 Fitbit이 Health Connect에 걸음 수를 기록하도록 연결해 주세요.',
      ),
      t3(
        lang,
        '• Turn on Background Step Read & Unrestricted Battery for automatic 15-min background sync.',
        '• 開啟「背景讀取步數」與「電池不受限制」，即可在背景每 15 分鐘自動同步（也可在設定關閉以省電）。',
        '• 백그라운드 읽기 및 배터리 제한 없음을 켜면 15분마다 자동 동기화돼요 (설정에서 끌 수 있어요).',
      ),
      t3(
        lang,
        '• You can re-open this tutorial or the Permissions Checklist anytime from Settings!',
        '• 隨時都能在「設定」頁重新開啟本教學或「權限與步數設定檢查表」！',
        '• 설정 탭에서 언제든 이 가이드와 권한 체크리스트를 다시 열 수 있어요!',
      ),
    ],
    renderIllustration: l => (
      <View style={[illus.scene, { backgroundColor: '#F3FBF5', borderColor: '#CBEAD4' }]}>
        <View style={illus.checkGrid}>
          {[
            t3(l, '✅ Health Connect Steps', '✅ Health Connect 步數', '✅ Health Connect 걸음'),
            t3(l, '✅ Background Sync (15m)', '✅ 背景每 15 分鐘同步', '✅ 백그라운드 동기화'),
            t3(l, '✅ Push Notifications', '✅ 即時通知推播', '✅ 푸시 알림'),
            t3(l, '✅ Battery Unrestricted', '✅ 電池不受限制', '✅ 배터리 제한 없음'),
          ].map((line, i) => (
            <View key={i} style={illus.checkPill}>
              <Text style={illus.checkPillText}>{line}</Text>
            </View>
          ))}
        </View>
      </View>
    ),
  },
  ];
};

export function HowToPlayDialog({
  lang,
  stepsPerDraw = 10_000,
  onClose,
}: {
  lang: AppLang;
  stepsPerDraw?: number;
  onClose: () => void;
}) {
  const [pageIdx, setPageIdx] = useState(0);
  const pages = PAGES_EN_ZH_KO(lang, stepsPerDraw);
  const safeIdx = Math.min(pageIdx, pages.length - 1);
  const page = pages[safeIdx];
  const isFirst = safeIdx === 0;
  const isLast = safeIdx === pages.length - 1;

  return (
    <AppDialog
      onClose={onClose}
      scrollEnabled
      title={page.title}
      subtitle={`${page.badge}  (${safeIdx + 1}/${pages.length})`}
      footer={
        <View style={{ width: '100%', gap: 10 }}>
          {/* Tappable page indicator dots */}
          <View style={illus.dotsRow}>
            {pages.map((_, idx) => (
              <TouchableOpacity
                key={idx}
                hitSlop={{ top: 8, bottom: 8, left: 6, right: 6 }}
                onPress={() => setPageIdx(idx)}
                style={[illus.dot, idx === safeIdx && illus.dotActive]}
              />
            ))}
          </View>
          {/* Prev / Next (or Done) controls — user can also tap ✕ anytime to close early */}
          <View style={[styles.rowBetween, { gap: 8 }]}>
            <TouchableOpacity
              disabled={isFirst}
              style={[styles.outlineBtn, { flex: 1 }, isFirst && { opacity: 0.4 }]}
              onPress={() => setPageIdx(i => Math.max(0, i - 1))}
            >
              <Text style={styles.outlineBtnText}>
                ← {t3(lang, 'Prev', '上一頁', '이전')}
              </Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={[styles.primaryBtn, { flex: 1.3 }]}
              onPress={() => {
                if (isLast) {
                  onClose();
                } else {
                  setPageIdx(i => Math.min(pages.length - 1, i + 1));
                }
              }}
            >
              <Text style={styles.primaryBtnText}>
                {isLast
                  ? t3(lang, 'Got It ✓', '知道了 ✓', '확인 ✓')
                  : `${t3(lang, 'Next', '下一頁', '다음')} →`}
              </Text>
            </TouchableOpacity>
          </View>
        </View>
      }
    >
      <View style={{ width: '100%', gap: 10 }}>
        {page.renderIllustration(lang)}
        <View style={{ gap: 6, paddingHorizontal: 2 }}>
          {page.bullets.map((b, i) => (
            <Text key={i} style={illus.bulletText}>
              {b}
            </Text>
          ))}
        </View>
      </View>
    </AppDialog>
  );
}

const illus = StyleSheet.create({
  scene: {
    width: '100%',
    borderRadius: 14,
    borderWidth: 1,
    padding: 12,
  },
  trackRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  rankBadge: {
    width: 26,
    height: 22,
    borderRadius: 8,
    backgroundColor: COLORS.coral,
    alignItems: 'center',
    justifyContent: 'center',
  },
  rankBadgeText: {
    fontSize: 11,
    fontWeight: '800',
    color: '#FFFFFF',
  },
  trackLine: {
    flex: 1,
    height: 10,
    borderRadius: 6,
    backgroundColor: '#EFE4D8',
    overflow: 'hidden',
  },
  trackFill: {
    height: '100%',
    borderRadius: 6,
  },
  goalBox: {
    marginTop: 10,
    backgroundColor: '#FFFFFF',
    borderRadius: 10,
    padding: 8,
    borderWidth: 1,
    borderColor: '#EFE2D3',
  },
  goalLabel: {
    fontSize: 11.5,
    fontWeight: '700',
    color: COLORS.espresso,
  },
  goalVal: {
    fontSize: 11.5,
    fontWeight: '800',
    color: '#2E7D32',
  },
  goalBarBg: {
    marginTop: 5,
    height: 7,
    borderRadius: 4,
    backgroundColor: '#E8F3E8',
    overflow: 'hidden',
  },
  goalBarFill: {
    height: '100%',
    borderRadius: 4,
    backgroundColor: '#4CAF50',
  },
  goalReward: {
    marginTop: 4,
    fontSize: 11,
    color: COLORS.muted,
    textAlign: 'right',
  },
  squadRow: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    justifyContent: 'space-around',
  },
  petSpot: {
    alignItems: 'center',
    paddingHorizontal: 6,
    paddingVertical: 4,
  },
  leadSpot: {
    backgroundColor: '#FFFFFF',
    borderRadius: 12,
    borderWidth: 1.5,
    borderColor: COLORS.coral,
    paddingHorizontal: 10,
    paddingVertical: 6,
  },
  leadCrown: {
    fontSize: 10,
    fontWeight: '800',
    color: COLORS.coral,
    marginBottom: 2,
  },
  spotTag: {
    marginTop: 2,
    fontSize: 11,
    fontWeight: '700',
    color: COLORS.muted,
  },
  heartBanner: {
    marginTop: 10,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: '#FFFFFF',
    borderRadius: 10,
    paddingHorizontal: 10,
    paddingVertical: 7,
    borderWidth: 1,
    borderColor: '#F3D2DF',
  },
  heartsText: {
    fontSize: 12.5,
    fontWeight: '800',
    color: '#E0537B',
  },
  souvenirChip: {
    backgroundColor: '#FFF3CD',
    borderRadius: 8,
    paddingHorizontal: 8,
    paddingVertical: 3,
  },
  souvenirChipText: {
    fontSize: 11,
    fontWeight: '700',
    color: '#8D5B00',
  },
  parkHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 8,
  },
  pillCoral: {
    backgroundColor: COLORS.coral,
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  pillCoralText: {
    fontSize: 11,
    fontWeight: '800',
    color: '#FFFFFF',
  },
  pillGreen: {
    backgroundColor: '#D6F0CB',
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  pillGreenText: {
    fontSize: 11,
    fontWeight: '800',
    color: '#2E6B24',
  },
  parkGrass: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-around',
    backgroundColor: '#DFF2D5',
    borderRadius: 12,
    paddingVertical: 10,
  },
  tossHint: {
    fontSize: 10,
    fontWeight: '700',
    color: '#3B6E30',
    marginTop: 2,
  },
  chatBubble: {
    backgroundColor: '#FFFFFF',
    borderRadius: 12,
    padding: 10,
    borderWidth: 1,
    borderColor: '#DCE3F5',
  },
  chatText: {
    fontSize: 12.5,
    color: COLORS.espresso,
    lineHeight: 18,
  },
  reactionRow: {
    flexDirection: 'row',
    gap: 6,
    marginTop: 6,
  },
  rxPill: {
    backgroundColor: '#FFF3EC',
    borderRadius: 999,
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderWidth: 1,
    borderColor: '#F3D5BE',
  },
  rxText: {
    fontSize: 11,
    fontWeight: '700',
    color: COLORS.espresso,
  },
  postcardMini: {
    marginTop: 8,
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FFFDF7',
    borderRadius: 10,
    padding: 8,
    borderWidth: 1,
    borderStyle: 'dashed',
    borderColor: '#D9C39E',
  },
  pcTitle: {
    fontSize: 12,
    fontWeight: '800',
    color: COLORS.espresso,
  },
  pcSub: {
    fontSize: 11,
    color: COLORS.muted,
    marginTop: 1,
  },
  checkGrid: {
    gap: 6,
  },
  checkPill: {
    backgroundColor: '#FFFFFF',
    borderRadius: 10,
    paddingHorizontal: 10,
    paddingVertical: 7,
    borderWidth: 1,
    borderColor: '#CBEAD4',
  },
  checkPillText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#22612B',
  },
  bulletText: {
    fontSize: 12.5,
    lineHeight: 18.5,
    color: COLORS.espresso,
  },
  dotsRow: {
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    gap: 8,
  },
  dot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: '#DFD2C6',
  },
  dotActive: {
    width: 22,
    backgroundColor: COLORS.coral,
  },
});
