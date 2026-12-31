import React, { useState } from 'react';
import { ScrollView, Text, TouchableOpacity, View } from 'react-native';
import { DailyStepsChart } from '../components/DailyStepsChart';
import { PetSprite } from '../components/PetSprite';
import { RELIEF_TRANSPARENT_BOX, ReliefBackdrop, SurfaceCard } from '../components/ui';
import { t3 } from '../i18n';
import { PawPartyBridge } from '../nativeBridge';
import { COLORS, fmtNum, getUiTheme, rankBadgeBg, styles } from '../theme';
import type { PawPartyState } from '../types';

interface HistoryTabProps {
  state: PawPartyState;
  dailyRange: number;
  onChangeDailyRange: (days: number) => void;
}

export function HistoryTab({ state, dailyRange, onChangeDailyRange }: HistoryTabProps) {
  const lang = state.language;
  const isRelief = getUiTheme() === 'relief';
  const [historySub, setHistorySub] = useState<number>(1); // 1=My Daily Steps (default), 0=Weekly Ranks
  const players = state.roomCurrent?.players ?? [];
  const selfPlayer = players.find(p => p.userId === state.profile.userId);

  return (
    <View style={{ flex: 1 }}>
      <View style={styles.subTabRow}>
        <TouchableOpacity
          style={[
            styles.subTabBtn,
            historySub === 0 && styles.subTabActive,
            isRelief && historySub === 0 && RELIEF_TRANSPARENT_BOX,
          ]}
          onPress={() => setHistorySub(0)}
        >
          {historySub === 0 && <ReliefBackdrop kind="pill" />}
          <Text style={[styles.subTabText, historySub === 0 && styles.subTabTextActive]}>
            🏆 {t3(lang, 'Weekly Ranks', '每週排名', '주간 순위')}
          </Text>
        </TouchableOpacity>
        <TouchableOpacity
          style={[
            styles.subTabBtn,
            historySub === 1 && styles.subTabActive,
            isRelief && historySub === 1 && RELIEF_TRANSPARENT_BOX,
          ]}
          onPress={() => {
            setHistorySub(1);
            PawPartyBridge.loadDailyHistory(dailyRange);
          }}
        >
          {historySub === 1 && <ReliefBackdrop kind="pill" />}
          <Text style={[styles.subTabText, historySub === 1 && styles.subTabTextActive]}>
            📊 {t3(lang, 'My Daily Steps', '我的每日步數', '일일 걸음 수')}
          </Text>
        </TouchableOpacity>
      </View>

      <ScrollView contentContainerStyle={[styles.pad, { paddingBottom: 68 }]}>
        {historySub === 0 ? (
          (state.roomHistory?.weeks ?? []).length === 0 ? (
            <SurfaceCard style={{ alignItems: 'center', paddingVertical: 24 }}>
              <Text style={{ fontSize: 28 }}>🏆</Text>
              <Text style={[styles.mutedText, { marginTop: 6 }]}>
                {t3(lang, 'No past weekly rankings yet!', '目前還沒有歷史週榜紀錄喔！', '아직 지난 주간 랭킹 기록이 없어요!')}
              </Text>
            </SurfaceCard>
          ) : (
            (state.roomHistory?.weeks ?? []).map(w => (
              <SurfaceCard key={w.weekStart} style={{ marginBottom: 10 }}>
                <Text style={styles.sectionTitle}>📅 {w.weekStart} ~ {w.weekEnd}</Text>
                {(w.rankings ?? []).map(r => {
                  const live = players.find(p => p.userId === r.userId);
                  const isSelf = r.userId === state.profile.userId;
                  const medal = r.rank === 1 ? '👑' : r.rank === 2 ? '🥈' : r.rank === 3 ? '🥉' : `#${r.rank}`;
                  return (
                    <View key={r.userId} style={[styles.rowBetween, styles.historyRow]}>
                      <View style={[styles.rowCenter, { flex: 1, marginRight: 8 }]}>
                        <View
                          style={[
                            styles.rankBadge,
                            { minWidth: 34, alignItems: 'center', justifyContent: 'center' },
                            isRelief
                              ? [RELIEF_TRANSPARENT_BOX, { minWidth: 44, paddingVertical: 5, paddingHorizontal: 10 }]
                              : { backgroundColor: rankBadgeBg(r.rank) },
                          ]}
                        >
                          <ReliefBackdrop kind={r.rank === 1 ? 'badgeBronze' : 'badge'} />
                          <Text style={styles.rankText}>{medal}</Text>
                        </View>
                        <View
                          style={
                            isRelief
                              ? { width: 42, height: 42, alignItems: 'center', justifyContent: 'center' }
                              : undefined
                          }
                        >
                          <ReliefBackdrop kind="pebble" />
                          <PetSprite
                            avatarType={live ? live.avatarType : (r.avatarType || 'preset')}
                            avatarId={live ? live.avatarId : (r.avatarId || 'shiba')}
                            avatarBase64={live ? live.avatarBase64 : null}
                            frame1Url={live ? live.avatarFrame1Url : r.avatarFrame1Url}
                            frame2Url={live ? live.avatarFrame2Url : null}
                            size={32}
                            animate={false}
                          />
                        </View>
                        <Text style={[styles.playerName, { marginLeft: 8, flexShrink: 1 }]} numberOfLines={1}>
                          {isSelf ? `${r.displayName} (${t3(lang, 'You', '你', '나')})` : r.displayName}
                        </Text>
                      </View>
                      <Text style={[styles.scoreText, r.rank === 1 && { color: COLORS.coral }]}>
                        👣 {fmtNum(r.weeklySteps)}
                      </Text>
                    </View>
                  );
                })}
              </SurfaceCard>
            ))
          )
        ) : (
          <>
            <SurfaceCard variant="featured" tape="left" style={[styles.rowBetween, { marginBottom: 10 }]}>
              <View style={[styles.rowCenter, { flex: 1 }]}>
                <View
                  style={
                    isRelief
                      ? { width: 50, height: 50, alignItems: 'center', justifyContent: 'center' }
                      : undefined
                  }
                >
                  <ReliefBackdrop kind="pebble" />
                  <PetSprite
                    avatarType={state.profile.avatarType}
                    avatarId={state.profile.avatarId}
                    avatarBase64={state.profile.avatarBase64}
                    frame1Url={state.profile.avatarFrame1Url}
                    frame2Url={state.profile.avatarFrame2Url}
                    size={38}
                    animate
                  />
                </View>
                <View style={{ marginLeft: 10, flex: 1 }}>
                  <Text style={styles.sectionTitle} numberOfLines={1}>{state.profile.displayName}</Text>
                  <Text style={styles.rawStepsText}>
                    {t3(lang, 'Daily step trend & summary', '每日步數趨勢與統計', '일일 걸음 추이 및 요약')}
                  </Text>
                </View>
                {selfPlayer && (
                  <View
                    style={[
                      styles.chip,
                      isRelief && [RELIEF_TRANSPARENT_BOX, { paddingHorizontal: 14, paddingVertical: 7 }],
                    ]}
                  >
                    <ReliefBackdrop kind="badgeBronze" />
                    <Text style={styles.chipText}>☀️ {fmtNum(selfPlayer.todaySteps)}</Text>
                  </View>
                )}
              </View>
            </SurfaceCard>

            <DailyStepsChart
              days={state.dailyHistory?.days ?? []}
              selectedRange={dailyRange}
              onSelectRange={days => {
                onChangeDailyRange(days);
                PawPartyBridge.loadDailyHistory(days);
              }}
              lang={lang}
            />

            {(state.dailyHistory?.days ?? []).slice(-30).reverse().map(d => (
              <SurfaceCard key={d.date} style={[styles.rowBetween, { marginBottom: 6, paddingVertical: 10 }]}>
                <Text style={styles.playerName}>{d.steps >= 10_000 ? '🔥' : '🐾'} {d.date}</Text>
                <Text style={styles.scoreText}>👣 {fmtNum(d.steps)}</Text>
              </SurfaceCard>
            ))}
          </>
        )}
      </ScrollView>
    </View>
  );
}
