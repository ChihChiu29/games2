import React, { useMemo, useState } from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { t3 } from '../i18n';
import { getUiTheme } from '../theme';
import { SurfaceCard } from './ui';

interface DayPoint {
  date: string;
  steps: number;
}

interface Props {
  days: DayPoint[];
  selectedRange: number;
  onSelectRange: (days: number) => void;
  lang: 'en' | 'zh' | 'ko';
}

const RANGES = [
  { days: 7, en: '7D', zh: '7天', ko: '7일' },
  { days: 30, en: '30D', zh: '30天', ko: '30일' },
  { days: 90, en: '90D', zh: '90天', ko: '90일' },
  { days: 365, en: '1Y', zh: '1年', ko: '1년' },
  { days: 730, en: '2Y', zh: '2年', ko: '2년' },
];

const fmtNum = (n: number) => Math.max(0, Math.round(n)).toLocaleString('en-US');

export const DailyStepsChart: React.FC<Props> = ({ days, selectedRange, onSelectRange, lang }) => {
  const isRelief = getUiTheme() === 'relief';
  const sliced = useMemo(() => days.slice(-selectedRange), [days, selectedRange]);
  const [selectedIdx, setSelectedIdx] = useState<number | null>(null);

  const stats = useMemo(() => {
    if (sliced.length === 0) return { total: 0, avg: 0, best: 0, bestDate: '' };
    let total = 0;
    let best = 0;
    let bestDate = '';
    for (const d of sliced) {
      total += d.steps;
      if (d.steps >= best) {
        best = d.steps;
        bestDate = d.date;
      }
    }
    return { total, avg: Math.round(total / sliced.length), best, bestDate };
  }, [sliced]);

  // Bucket into at most 28 bars so 90D/1Y/2Y stays crisp and tappable on phone screens
  const isBucketed = sliced.length > 28;
  const bars = useMemo(() => {
    if (sliced.length <= 28) {
      return sliced.map(d => ({ label: d.date, steps: d.steps }));
    }
    const bucketSize = Math.ceil(sliced.length / 28);
    const showYear = selectedRange >= 365;
    const fmtDate = (d: string) => (showYear ? d : d.slice(5));
    const out: { label: string; steps: number }[] = [];
    for (let i = 0; i < sliced.length; i += bucketSize) {
      const chunk = sliced.slice(i, i + bucketSize);
      const avgSteps = Math.round(chunk.reduce((s, x) => s + x.steps, 0) / chunk.length);
      const label =
        chunk.length === 1
          ? chunk[0].date
          : `${fmtDate(chunk[0].date)} ~ ${fmtDate(chunk[chunk.length - 1].date)}`;
      out.push({ label, steps: avgSteps });
    }
    return out;
  }, [sliced, selectedRange]);

  const maxBar = Math.max(1000, ...bars.map(b => b.steps));
  const activeBar = selectedIdx != null && selectedIdx < bars.length ? bars[selectedIdx] : bars[bars.length - 1];

  return (
    <SurfaceCard style={{ marginBottom: 10 }}>
      {/* Range Chips */}
      <View style={styles.rangeRow}>
        {RANGES.map(r => {
          const active = selectedRange === r.days;
          return (
            <TouchableOpacity
              key={r.days}
              style={[
                styles.rangeChip,
                active && styles.rangeChipActive,
                isRelief && !active && {
                  backgroundColor: '#FAF8F4',
                  borderColor: '#FFFFFF',
                  borderBottomColor: '#AFA699',
                  borderRightColor: '#BDB4A7',
                  borderWidth: 1.5,
                  borderBottomWidth: 3,
                  borderRightWidth: 2,
                  borderRadius: 18,
                  elevation: 3,
                },
                isRelief && active && {
                  backgroundColor: '#2A2522',
                  borderColor: '#8C6248',
                  borderBottomColor: '#100D0B',
                  borderRightColor: '#151210',
                  borderWidth: 1.5,
                  borderBottomWidth: 3,
                  borderRightWidth: 2,
                  borderRadius: 18,
                  elevation: 5,
                },
              ]}
              onPress={() => {
                setSelectedIdx(null);
                onSelectRange(r.days);
              }}
            >
              <Text
                style={[
                  styles.rangeText,
                  active && styles.rangeTextActive,
                  isRelief && !active && { color: '#2A2522' },
                  isRelief && active && { color: '#F7F3ED' },
                ]}
              >
                {t3(lang, r.en, r.zh, r.ko)}
              </Text>
            </TouchableOpacity>
          );
        })}
      </View>

      {/* 3 Summary Stat Cards */}
      <View style={styles.statRow}>
        <View
          style={[
            styles.statBox,
            isRelief && {
              backgroundColor: '#FAF8F4',
              borderColor: '#FFFFFF',
              borderBottomColor: '#AFA699',
              borderRightColor: '#BDB4A7',
              borderWidth: 1.5,
              borderBottomWidth: 3,
              borderRightWidth: 2,
              borderRadius: 18,
              elevation: 3,
            },
          ]}
        >
          <Text style={styles.statLabel}>{t3(lang, 'Total', '總步數', '총 걸음')}</Text>
          <Text style={styles.statVal}>{fmtNum(stats.total)}</Text>
        </View>
        <View
          style={[
            styles.statBox,
            isRelief && {
              backgroundColor: '#FAF8F4',
              borderColor: '#FFFFFF',
              borderBottomColor: '#AFA699',
              borderRightColor: '#BDB4A7',
              borderWidth: 1.5,
              borderBottomWidth: 3,
              borderRightWidth: 2,
              borderRadius: 18,
              elevation: 3,
            },
          ]}
        >
          <Text style={styles.statLabel}>{t3(lang, 'Daily Avg', '日均', '일 평균')}</Text>
          <Text style={styles.statVal}>{fmtNum(stats.avg)}</Text>
        </View>
        <View
          style={[
            styles.statBox,
            isRelief && {
              backgroundColor: '#FAF8F4',
              borderColor: '#FFFFFF',
              borderBottomColor: '#AFA699',
              borderRightColor: '#BDB4A7',
              borderWidth: 1.5,
              borderBottomWidth: 3,
              borderRightWidth: 2,
              borderRadius: 18,
              elevation: 3,
            },
          ]}
        >
          <Text style={styles.statLabel}>{t3(lang, 'Best Day', '最高單日', '최고 기록')}</Text>
          <Text style={[styles.statVal, { color: isRelief ? '#946240' : '#F06A4B' }]}>{fmtNum(stats.best)}</Text>
        </View>
      </View>

      {/* Interactive Bar Chart */}
      {bars.length === 0 ? (
        <Text style={styles.emptyText}>
          {t3(
            lang,
            'No daily step records yet — sync your steps after a walk!',
            '目前還沒有每日步數紀錄，先去散步同步看看吧！',
            '아직 일일 걸음 기록이 없어요 — 산책 후 걸음 수를 동기화해 보세요!',
          )}
        </Text>
      ) : (
        <>
          {activeBar && (
            <View style={styles.inspectPill}>
              <Text style={styles.inspectText}>
                📅 {activeBar.label} · 👣 {fmtNum(activeBar.steps)}{' '}
                {isBucketed ? t3(lang, 'avg/day', '步/日均', '일 평균') : t3(lang, 'steps', '步', '걸음')}
              </Text>
            </View>
          )}
          <View style={styles.chartArea}>
            {bars.map((b, i) => {
              const hPct = Math.max(6, Math.round((b.steps / maxBar) * 100));
              const isSelected = (selectedIdx ?? bars.length - 1) === i;
              return (
                <TouchableOpacity
                  key={`${b.label}_${i}`}
                  style={styles.barCol}
                  activeOpacity={0.7}
                  onPress={() => setSelectedIdx(i)}
                >
                  <View
                    style={[
                      styles.barFill,
                      {
                        height: `${hPct}%`,
                        backgroundColor: isSelected ? '#F06A4B' : b.steps >= 10_000 ? '#38B88C' : '#FFD166',
                      },
                    ]}
                  />
                </TouchableOpacity>
              );
            })}
          </View>
          <View style={styles.axisRow}>
            <Text style={styles.axisText}>{sliced[0]?.date}</Text>
            {sliced.length > 1 && <Text style={styles.axisText}>{sliced[sliced.length - 1]?.date}</Text>}
          </View>
        </>
      )}
    </SurfaceCard>
  );
};

const styles = StyleSheet.create({
  rangeRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: 6,
  },
  rangeChip: {
    flex: 1,
    paddingVertical: 6,
    borderRadius: 12,
    backgroundColor: '#F5EAD9',
    borderWidth: 1,
    borderColor: '#E5D1B8',
    alignItems: 'center',
  },
  rangeChipActive: {
    backgroundColor: '#F06A4B',
    borderColor: '#D95638',
    borderBottomWidth: 3,
    borderBottomColor: '#C94A2F',
  },
  rangeText: {
    fontSize: 11,
    fontWeight: '800',
    color: '#7E6758',
  },
  rangeTextActive: {
    color: '#FFFFFF',
  },
  statRow: {
    flexDirection: 'row',
    gap: 6,
    marginTop: 10,
  },
  statBox: {
    flex: 1,
    backgroundColor: '#FFF7EA',
    borderRadius: 14,
    padding: 8,
    alignItems: 'center',
    borderWidth: 1.5,
    borderColor: '#ECD8C1',
    borderBottomWidth: 3,
    borderBottomColor: '#DEC4A8',
  },
  statLabel: {
    fontSize: 10,
    fontWeight: '800',
    color: '#7E6758',
  },
  statVal: {
    fontSize: 13,
    fontWeight: '900',
    color: '#3B2820',
    marginTop: 2,
  },
  inspectPill: {
    alignSelf: 'center',
    backgroundColor: '#FFE8D8',
    borderWidth: 1,
    borderColor: '#F4C5AB',
    borderRadius: 12,
    paddingHorizontal: 11,
    paddingVertical: 4,
    marginTop: 10,
  },
  inspectText: {
    fontSize: 11,
    fontWeight: '800',
    color: '#3B2820',
  },
  chartArea: {
    height: 110,
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: 3,
    marginTop: 10,
    paddingTop: 6,
    borderBottomWidth: 1,
    borderBottomColor: '#F0E6DD',
  },
  barCol: {
    flex: 1,
    height: '100%',
    justifyContent: 'flex-end',
    alignItems: 'center',
  },
  barFill: {
    width: '85%',
    borderTopLeftRadius: 4,
    borderTopRightRadius: 4,
  },
  axisRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginTop: 4,
  },
  axisText: {
    fontSize: 10,
    color: '#7B675C',
  },
  emptyText: {
    fontSize: 12,
    color: '#7B675C',
    textAlign: 'center',
    marginTop: 12,
  },
});
