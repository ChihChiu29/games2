import { useEffect, useState } from 'react';
import { t3 } from '../i18n';
import { useNotify } from '../notifications/NotificationCenter';

const BITE_SIZE_TIPS: { en: string; zh: string; ko: string }[] = [
  {
    en: '💡 Tip: Higher-rarity pets give bigger step boosts — and your 👑 Lead Pet gets ×1.5!',
    zh: '💡 小秘訣：高稀有度寵物步數加成更高，主寵物 (👑) 更享 ×1.5 倍加成！',
    ko: '💡 팁: 희귀도가 높은 펫일수록 부스트가 크고, 👑 대표 펫은 ×1.5 배예요!',
  },
  {
    en: '💡 Tip: Walk with up to 3 pets at once to stack their boosts (up to +53% with Lead ×1.5)!',
    zh: '💡 小秘訣：最多可帶 3 隻寵物散步，領隊 ×1.5 加成疊加最高可達 +53%！',
    ko: '💡 팁: 최대 3마리와 함께 산책하면 리더 ×1.5 포함 최대 +53%까지 합산돼요!',
  },
  {
    en: '💡 Tip: Pets from the current Gacha banner get an extra 🔥 +5% step boost!',
    zh: '💡 小秘訣：帶當期扭蛋寵物散步，額外享有 🔥 +5% 步數加成！',
    ko: '💡 팁: 이번 뽑기 배너 펫과 걸으면 🔥 +5% 추가 부스트를 받아요!',
  },
  {
    en: '💡 Tip: Walking speeds up snack foraging (+1 bonus hour per 2,000 steps)!',
    zh: '💡 小秘訣：多走路能加速寵物尋寶（每走 2,000 步額外 +1 小時尋寶）！',
    ko: '💡 팁: 많이 걸을수록 간식 탐색이 빨라져요 (2,000걸음당 +1시간)!',
  },
  {
    en: '💡 Tip: Raise any pet to 5.00♥ to unlock its exclusive illustrated souvenir postcard!',
    zh: '💡 小秘訣：把任何寵物養到 5.00♥，就能解鎖專屬插畫紀念明信片！',
    ko: '💡 팁: 펫을 5.00♥까지 키우면 전용 일러스트 기념 엽서가 해금돼요!',
  },
  {
    en: '💡 Tip: Tap a friend’s running pet on Party 3× to send a daily +0.1♥ cheer!',
    zh: '💡 小秘訣：在派對頁連點好友的寵物 3 下，就能送出每日 +0.1♥ 加油！',
    ko: '💡 팁: 파티에서 친구 펫을 3번 탭하면 매일 +0.1♥ 응원을 보낼 수 있어요!',
  },
  {
    en: '💡 Tip: Pin up to 5 favorite postcards to show them off next to your pet on Party!',
    zh: '💡 小秘訣：最多可釘選 5 張明信片展示在派對頁你的寵物旁邊！',
    ko: '💡 팁: 마음에 드는 엽서 최대 5장을 파티 페이지에 전시할 수 있어요!',
  },
  {
    en: '💡 Tip: Type @ in Social Chat to tag a friend and ping them with a notification!',
    zh: '💡 小秘訣：在社交群聊輸入 @ 標記好友，就會直接發送通知提醒對方！',
    ko: '💡 팁: 소셜 채팅에서 @를 입력해 친구를 태그하면 알림을 보낼 수 있어요!',
  },
];

/**
 * Low-priority (20) rotating gameplay tips banner shown periodically in GlobalBannerSlot.
 * Never overrides OTA updates, App Shell updates, offline alerts, or errors.
 */
export function useRotatingTips(enabled: boolean, lang: 'en' | 'zh' | 'ko') {
  const notify = useNotify();
  const [tipIndex, setTipIndex] = useState<number>(() =>
    Math.floor(Math.random() * BITE_SIZE_TIPS.length),
  );
  const [tipVisible, setTipVisible] = useState(false);

  useEffect(() => {
    if (!enabled) return;
    const initialTimer = setTimeout(() => setTipVisible(true), 4000);
    const periodicTimer = setInterval(() => {
      setTipIndex(prev => (prev + 1) % BITE_SIZE_TIPS.length);
      setTipVisible(true);
    }, 5 * 60 * 1000);
    return () => {
      clearTimeout(initialTimer);
      clearInterval(periodicTimer);
    };
  }, [enabled]);

  useEffect(() => {
    if (!tipVisible) return;
    const hideTimer = setTimeout(() => setTipVisible(false), 18000);
    return () => clearTimeout(hideTimer);
  }, [tipVisible, tipIndex]);

  useEffect(() => {
    if (tipVisible && enabled) {
      const tip = BITE_SIZE_TIPS[tipIndex % BITE_SIZE_TIPS.length];
      notify.setBanner({
        id: 'pro_tip',
        tone: 'info',
        priority: 20,
        message: t3(lang, tip.en, tip.zh, tip.ko),
        actionLabel: t3(lang, 'Next', '下一則', '다음'),
        onAction: () => setTipIndex(prev => (prev + 1) % BITE_SIZE_TIPS.length),
        onDismiss: () => setTipVisible(false),
        dismissible: true,
      });
    } else {
      notify.dismissBanner('pro_tip');
    }
  }, [tipVisible, tipIndex, enabled, lang]);
}
