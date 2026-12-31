import React, { useEffect, useMemo, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { COLORS, getUiTheme } from '../theme';
import { NativeSvg } from './ui/NativeVisuals';
import {
  SVG_CELESTIAL_DIVIDER_WIDE,
  SVG_RELIEF_SPEECH_WAVE,
  SVG_SKETCH_SPEECH_CLOUD,
  SVG_UKIYOE_SPEECH_WAVE,
} from './ui/ThemeSvgs';
type AppLang = 'en' | 'zh' | 'ko';

interface Props {
  rank: number;
  totalPlayers: number;
  customMessages: string[];
  lang: AppLang;
  staggerIndex: number;
  isActive?: boolean;
}

function defaultRankLines(rank: number, total: number, lang: AppLang): string[] {
  if (total <= 1) {
    if (lang === 'zh') return ['🐾 一起散步吧！', '✨ 享受悠閒步調～'];
    if (lang === 'ko') return ['🐾 함께 산책해요!', '✨ 여유로운 발걸음~'];
    return ['🐾 Let’s walk!', '✨ Enjoying the stroll~'];
  }
  if (rank === 1) {
    if (lang === 'zh') return ['👑 目前第一名！', '🔥 狀態絕佳！'];
    if (lang === 'ko') return ['👑 현재 1위!', '🔥 기세 최고예요!'];
    return ['👑 Leading the pack!', '🔥 Feeling unstoppable!'];
  }
  if (rank === 2) {
    if (lang === 'zh') return ['🥈 快追上第一了！', '💨 加速衝刺中！'];
    if (lang === 'ko') return ['🥈 1위 바로 뒤예요!', '💨 격차를 좁히는 중!'];
    return ['🥈 Right behind #1!', '💨 Closing the gap!'];
  }
  if (rank === 3) {
    if (lang === 'zh') return ['🥉 穩居前三名！', '🐾 一步一腳印！'];
    if (lang === 'ko') return ['🥉 TOP 3 유지 중!', '🐾 꾸준히 걷는 중!'];
    return ['🥉 Holding top 3!', '🐾 Steady steps!'];
  }
  if (rank === total) {
    if (lang === 'zh') return ['🐢 慢慢走也很棒～', '💪 準備反超！'];
    if (lang === 'ko') return ['🐢 천천히 꾸준히~', '💪 역전 준비 중!'];
    return ['🐢 Slow & steady~', '💪 Comeback time!'];
  }
  if (lang === 'zh') return ['🐾 繼續加油！', '✨ 今天也要散步！'];
  if (lang === 'ko') return ['🐾 계속 힘내요!', '✨ 오늘도 산책해요!'];
  return ['🐾 Keep walking!', '✨ Great pace today!'];
}

export const CyclingSpeechBubble: React.FC<Props> = ({
  rank,
  totalPlayers,
  customMessages,
  lang,
  staggerIndex,
  isActive = true,
}) => {
  const msgKey = (customMessages ?? []).join('\u0001');
  const lines = useMemo(() => {
    const custom = msgKey
      .split('\u0001')
      .map(m => m.trim())
      .filter(m => m.length > 0);
    const banter = defaultRankLines(rank, totalPlayers, lang);
    if (custom.length === 0) return banter;
    // Interleave all 5 custom messages with rank banter so every custom line gets shown
    const merged: string[] = [];
    const max = Math.max(custom.length, banter.length);
    for (let i = 0; i < max; i++) {
      if (i < custom.length) merged.push(custom[i]);
      if (i < banter.length) merged.push(banter[i]);
    }
    return merged;
  }, [rank, totalPlayers, msgKey, lang]);

  const [idx, setIdx] = useState(0);

  useEffect(() => {
    setIdx(0);
    if (!isActive || lines.length <= 1) return;
    let intervalId: ReturnType<typeof setInterval> | null = null;
    const delayTimer = setTimeout(() => {
      intervalId = setInterval(() => {
        setIdx(prev => (prev + 1) % lines.length);
      }, 3000);
    }, (staggerIndex % 5) * 450);
    return () => {
      clearTimeout(delayTimer);
      if (intervalId) clearInterval(intervalId);
    };
  }, [lines, staggerIndex, isActive]);

  const uiTheme = getUiTheme();
  const isDarkGlass = uiTheme === 'darkglass';
  const isRelief = uiTheme === 'relief';
  const isCelestial = uiTheme === 'celestial';
  const isUkiyoe = uiTheme === 'ukiyoe';
  const isSketch = uiTheme === 'sketch';

  if (isCelestial) {
    return (
      <View style={{ flex: 1, paddingHorizontal: 2, paddingTop: 2, paddingBottom: 2 }}>
        <Text
          style={[styles.bubbleText, { color: COLORS.espresso, opacity: 0.92 }]}
          numberOfLines={1}
        >
          {lines[idx % lines.length]}
        </Text>
        <NativeSvg
          xml={SVG_CELESTIAL_DIVIDER_WIDE}
          scaleMode="contain"
          style={{ width: '100%', height: 8, marginTop: 4 }}
        />
      </View>
    );
  }

  return (
    <View
      style={[
        styles.bubble,
        isDarkGlass && {
          backgroundColor: 'rgba(14, 22, 42, 0.72)',
          borderColor: 'rgba(155, 195, 255, 0.22)',
        },
        isRelief && {
          backgroundColor: 'transparent',
          borderColor: 'transparent',
          borderWidth: 0,
          paddingHorizontal: 18,
          paddingVertical: 7,
          overflow: 'visible',
        },
        isUkiyoe && {
          backgroundColor: 'transparent',
          borderColor: 'transparent',
          borderWidth: 0,
          paddingHorizontal: 14,
          paddingVertical: 6,
          overflow: 'visible',
        },
        isSketch && {
          backgroundColor: 'transparent',
          borderColor: 'transparent',
          borderWidth: 0,
          paddingHorizontal: 20,
          paddingVertical: 6,
          overflow: 'visible',
        },
      ]}
    >
      {(isUkiyoe || isSketch || isRelief) && (
        <View pointerEvents="none" style={StyleSheet.absoluteFill}>
          <NativeSvg
            xml={
              isUkiyoe
                ? SVG_UKIYOE_SPEECH_WAVE
                : isRelief
                  ? SVG_RELIEF_SPEECH_WAVE
                  : SVG_SKETCH_SPEECH_CLOUD
            }
            scaleMode="stretch"
            style={StyleSheet.absoluteFill}
          />
        </View>
      )}
      <Text style={[styles.bubbleText, { color: COLORS.espresso }]} numberOfLines={1}>
        {lines[idx % lines.length]}
      </Text>
    </View>
  );
};

const styles = StyleSheet.create({
  bubble: {
    flex: 1,
    backgroundColor: '#FAF4EE',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#F0E4DA',
    paddingHorizontal: 10,
    paddingVertical: 5,
  },
  bubbleText: {
    fontSize: 12,
    color: '#3B2820',
  },
});
