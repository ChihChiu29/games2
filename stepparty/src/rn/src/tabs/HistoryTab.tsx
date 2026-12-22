import React, { useState } from 'react';
import { ScrollView, Text, TouchableOpacity, View } from 'react-native';
import { DailyStepsChart } from '../components/DailyStepsChart';
import { PetSprite } from '../components/PetSprite';
import { PawPartyBridge } from '../nativeBridge';
import { COLORS, fmtNum, rankBadgeBg, styles } from '../theme';
import type { PawPartyState } from '../types';

interface HistoryTabProps {
  state: PawPartyState;
  dailyRange: number;
  onChangeDailyRange: (days: number) => void;
}

export function HistoryTab({ state, dailyRange, onChangeDailyRange }: HistoryTabProps) {
  const isZh = state.language === 'zh';
  const [historySub, setHistorySub] = useState<number>(1); // 1=My Daily Steps (default), 0=Weekly Ranks
  const players = state.roomCurrent?.players ?? [];

  return (
    <View style={{ flex: 1 }}>
      <View style={styles.subTabRow}>
        <TouchableOpacity
          style={[styles.subTabBtn, historySub === 0 && styles.subTabActive]}
          onPress={() => setHistorySub(0)}
        >
          <Text style={[styles.subTabText, historySub === 0 && styles.subTabTextActive]}>
            🏆 {isZh ? '每週排名' : 'Weekly Ranks'}
          </Text>
        </TouchableOpacity>
        <TouchableOpacity
          style={[styles.subTabBtn, historySub === 1 && styles.subTabActive]}
          onPress={() => {
            setHistorySub(1);
            PawPartyBridge.loadDailyHistory(dailyRange);
          }}
        >
          <Text style={[styles.subTabText, historySub === 1 && styles.subTabTextActive]}>
            📊 {isZh ? '我的每日步數' : 'My Daily Steps'}
          </Text>
        </TouchableOpacity>
      </View>

      <ScrollView contentContainerStyle={styles.pad}>
        {historySub === 0 ? (
          (state.roomHistory?.weeks ?? []).length === 0 ? (
            <View style={[styles.card, { alignItems: 'center', paddingVertical: 24 }]}>
              <Text style={{ fontSize: 28 }}>🏆</Text>
              <Text style={[styles.mutedText, { marginTop: 6 }]}>
                {isZh ? '目前還沒有歷史週榜紀錄喔！' : 'No past weekly rankings yet!'}
              </Text>
            </View>
          ) : (
            (state.roomHistory?.weeks ?? []).map(w => (
              <View key={w.weekStart} style={[styles.card, { marginBottom: 10 }]}>
                <Text style={styles.sectionTitle}>📅 {w.weekStart} ~ {w.weekEnd}</Text>
                {(w.rankings ?? []).map(r => {
                  const live = players.find(p => p.userId === r.userId);
                  const isSelf = r.userId === state.profile.userId;
                  const medal = r.rank === 1 ? '👑' : r.rank === 2 ? '🥈' : r.rank === 3 ? '🥉' : `#${r.rank}`;
                  return (
                    <View key={r.userId} style={[styles.rowBetween, styles.historyRow]}>
                      <View style={[styles.rowCenter, { flex: 1, marginRight: 8 }]}>
                        <View style={[styles.rankBadge, { minWidth: 34, alignItems: 'center', backgroundColor: rankBadgeBg(r.rank) }]}>
                          <Text style={styles.rankText}>{medal}</Text>
                        </View>
                        <PetSprite
                          avatarType={live ? live.avatarType : (r.avatarType || 'preset')}
                          avatarId={live ? live.avatarId : (r.avatarId || 'shiba')}
                          avatarBase64={live ? live.avatarBase64 : null}
                          frame1Url={live ? live.avatarFrame1Url : r.avatarFrame1Url}
                          frame2Url={live ? live.avatarFrame2Url : null}
                          size={32}
                          animate={false}
                        />
                        <Text style={[styles.playerName, { marginLeft: 8, flexShrink: 1 }]} numberOfLines={1}>
                          {isSelf ? `${r.displayName} (${isZh ? '你' : 'You'})` : r.displayName}
                        </Text>
                      </View>
                      <Text style={[styles.scoreText, r.rank === 1 && { color: COLORS.coral }]}>
                        👣 {fmtNum(r.weeklySteps)}
                      </Text>
                    </View>
                  );
                })}
              </View>
            ))
          )
        ) : (
          <>
            <View style={[styles.card, styles.rowBetween, { marginBottom: 10 }]}>
              <View style={[styles.rowCenter, { flex: 1 }]}>
                <PetSprite
                  avatarType={state.profile.avatarType}
                  avatarId={state.profile.avatarId}
                  avatarBase64={state.profile.avatarBase64}
                  frame1Url={state.profile.avatarFrame1Url}
                  frame2Url={state.profile.avatarFrame2Url}
                  size={38}
                  animate
                />
                <View style={{ marginLeft: 10, flex: 1 }}>
                  <Text style={styles.sectionTitle} numberOfLines={1}>{state.profile.displayName}</Text>
                  <Text style={styles.rawStepsText}>
                    {isZh ? '每日步數趨勢與統計' : 'Daily step trend & summary'}
                  </Text>
                </View>
              </View>
            </View>

            <DailyStepsChart
              days={state.dailyHistory?.days ?? []}
              selectedRange={dailyRange}
              onSelectRange={days => {
                onChangeDailyRange(days);
                PawPartyBridge.loadDailyHistory(days);
              }}
              isZh={isZh}
            />

            {(state.dailyHistory?.days ?? []).slice(-30).reverse().map(d => (
              <View key={d.date} style={[styles.card, styles.rowBetween, { marginBottom: 6, paddingVertical: 10 }]}>
                <Text style={styles.playerName}>{d.steps >= 10_000 ? '🔥' : '🐾'} {d.date}</Text>
                <Text style={styles.scoreText}>👣 {fmtNum(d.steps)}</Text>
              </View>
            ))}
          </>
        )}
      </ScrollView>
    </View>
  );
}
