import { useEffect, useState } from 'react';
import { t3 } from '../i18n';
import { useNotify } from '../notifications/NotificationCenter';

const BITE_SIZE_TIPS: { en: string; zh: string; ko: string }[] = [
  {
    en: '💡 Lead Pet (👑) gets ×1.5 step boost!',
    zh: '💡 主寵物 (👑) 享 ×1.5 倍步數加成！',
    ko: '💡 대표 펫(👑)은 ×1.5 배 부스트를 받아요!',
  },
  {
    en: '💡 Walk 3 pets to stack boosts (up to +53% w/ Lead ×1.5)!',
    zh: '💡 帶 3 隻寵物散步，領隊 ×1.5 疊加最高 +53%！',
    ko: '💡 3마리 산책 시 리더 ×1.5 포함 최대 +53% 합산!',
  },
  {
    en: '💡 Current banner pets give an extra 🔥 +5% boost!',
    zh: '💡 當期扭蛋寵物額外享 🔥 +5% 步數加成！',
    ko: '💡 이번 배너 펫은 🔥 +5% 추가 부스트!',
  },
  {
    en: '💡 Walking speeds up foraging (+1h / 2,000 steps)!',
    zh: '💡 走路加速尋寶（每 2,000 步 +1 小時）！',
    ko: '💡 걸을수록 간식 탐색 가속 (2,000걸음당 +1시간)!',
  },
  {
    en: '💡 Reach 5.00♥ on any pet for its souvenir postcard!',
    zh: '💡 養到 5.00♥ 解鎖專屬插畫紀念明信片！',
    ko: '💡 5.00♥ 달성 시 전용 기념 엽서 해금!',
  },
  {
    en: '💡 Tap a friend’s pet 3× on Party for +0.1♥ cheer!',
    zh: '💡 連點好友寵物 3 下送出每日 +0.1♥ 加油！',
    ko: '💡 친구 펫을 3번 탭해 매일 +0.1♥ 응원!',
  },
  {
    en: '💡 Pin up to 5 favorite postcards on Party!',
    zh: '💡 最多可釘選 5 張明信片展示在派對頁！',
    ko: '💡 파티 페이지에 엽서 최대 5장 전시 가능!',
  },
  {
    en: '💡 Type @ in Social Chat to ping friends!',
    zh: '💡 在社交群聊輸入 @ 可即時通知好友！',
    ko: '💡 소셜 채팅에서 @로 친구에게 알림 전송!',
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
