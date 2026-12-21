import React, { useEffect, useMemo, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

interface Props {
  rank: number;
  totalPlayers: number;
  customMessages: string[];
  isZh: boolean;
  staggerIndex: number;
}

function defaultRankLines(rank: number, total: number, isZh: boolean): string[] {
  if (total <= 1) {
    return isZh ? ['🐾 一起散步吧！', '✨ 享受悠閒步調～'] : ['🐾 Let’s walk!', '✨ Enjoying the stroll~'];
  }
  if (rank === 1) {
    return isZh ? ['👑 目前第一名！', '🔥 狀態絕佳！'] : ['👑 Leading the pack!', '🔥 Feeling unstoppable!'];
  }
  if (rank === 2) {
    return isZh ? ['🥈 快追上第一了！', '💨 加速衝刺中！'] : ['🥈 Right behind #1!', '💨 Closing the gap!'];
  }
  if (rank === 3) {
    return isZh ? ['🥉 穩居前三名！', '🐾 一步一腳印！'] : ['🥉 Holding top 3!', '🐾 Steady steps!'];
  }
  if (rank === total) {
    return isZh ? ['🐢 慢慢走也很棒～', '💪 準備反超！'] : ['🐢 Slow & steady~', '💪 Comeback time!'];
  }
  return isZh ? ['🐾 繼續加油！', '✨ 今天也要散步！'] : ['🐾 Keep walking!', '✨ Great pace today!'];
}

export const CyclingSpeechBubble: React.FC<Props> = ({
  rank,
  totalPlayers,
  customMessages,
  isZh,
  staggerIndex,
}) => {
  const msgKey = (customMessages ?? []).join('\u0001');
  const lines = useMemo(() => {
    const custom = msgKey
      .split('\u0001')
      .map(m => m.trim())
      .filter(m => m.length > 0);
    const banter = defaultRankLines(rank, totalPlayers, isZh);
    if (custom.length === 0) return banter;
    // Interleave all 5 custom messages with rank banter so every custom line gets shown
    const merged: string[] = [];
    const max = Math.max(custom.length, banter.length);
    for (let i = 0; i < max; i++) {
      if (i < custom.length) merged.push(custom[i]);
      if (i < banter.length) merged.push(banter[i]);
    }
    return merged;
  }, [rank, totalPlayers, msgKey, isZh]);

  const [idx, setIdx] = useState(0);

  useEffect(() => {
    setIdx(0);
    if (lines.length <= 1) return;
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
  }, [lines, staggerIndex]);

  return (
    <View style={styles.bubble}>
      <Text style={styles.bubbleText} numberOfLines={1}>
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
