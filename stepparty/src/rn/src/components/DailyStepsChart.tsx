import React, { useMemo, useState } from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { t3 } from '../i18n';
import { getUiTheme } from '../theme';
import { RELIEF_TRANSPARENT_BOX, ReliefBackdrop, SurfaceCard } from './ui';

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
  const uiTheme = getUiTheme();
  const isRelief = uiTheme === 'relief';
  const isDarkGlass = uiTheme === 'darkglass';
  const isDark = isDarkGlass || uiTheme === 'celestial';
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
                isDark && !active && (isDarkGlass ? styles.rangeChipDarkGlass : styles.rangeChipDark),
                isDark && active && (isDarkGlass ? styles.rangeChipActiveDarkGlass : styles.rangeChipActiveDark),
                isRelief && [RELIEF_TRANSPARENT_BOX, { paddingVertical: 8 }],
              ]}
              onPress={() => {
                setSelectedIdx(null);
                onSelectRange(r.days);
              }}
            >
              <ReliefBackdrop kind={active ? 'pillDark' : 'badge'} />
              <Text
                style={[
                  styles.rangeText,
                  active && styles.rangeTextActive,
                  isDark && !active && { color: '#B8CBE8' },
                  isDark && active && { color: '#F4FAFF' },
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
            isDark && (isDarkGlass ? styles.statBoxDarkGlass : styles.statBoxDark),
            isRelief && [RELIEF_TRANSPARENT_BOX, { paddingVertical: 11, paddingHorizontal: 8 }],
          ]}
        >
          <ReliefBackdrop kind="plaque" />
          <Text style={[styles.statLabel, isDark && { color: '#9CB6DA' }]}>{t3(lang, 'Total', '總步數', '총 걸음')}</Text>
          <Text style={[styles.statVal, isDark && { color: '#F0F6FF' }]}>{fmtNum(stats.total)}</Text>
        </View>
        <View
          style={[
            styles.statBox,
            isDark && (isDarkGlass ? styles.statBoxDarkGlass : styles.statBoxDark),
            isRelief && [RELIEF_TRANSPARENT_BOX, { paddingVertical: 11, paddingHorizontal: 8 }],
          ]}
        >
          <ReliefBackdrop kind="plaque" />
          <Text style={[styles.statLabel, isDark && { color: '#9CB6DA' }]}>{t3(lang, 'Daily Avg', '日均', '일 평균')}</Text>
          <Text style={[styles.statVal, isDark && { color: '#F0F6FF' }]}>{fmtNum(stats.avg)}</Text>
        </View>
        <View
          style={[
            styles.statBox,
            isDark && (isDarkGlass ? styles.statBoxDarkGlass : styles.statBoxDark),
            isRelief && [RELIEF_TRANSPARENT_BOX, { paddingVertical: 11, paddingHorizontal: 8 }],
          ]}
        >
          <ReliefBackdrop kind="plaque" />
          <Text style={[styles.statLabel, isDark && { color: '#9CB6DA' }]}>{t3(lang, 'Best Day', '最高單日', '최고 기록')}</Text>
          <Text
            style={[
              styles.statVal,
              {
                color: isRelief
                  ? '#946240'
                  : isDarkGlass
                    ? '#60D8FF'
                    : isDark
                      ? '#F7C96E'
                      : '#F06A4B',
              },
            ]}
          >
            {fmtNum(stats.best)}
          </Text>
        </View>
      </View>

      {/* Interactive Bar Chart */}
      {bars.length === 0 ? (
        <Text style={[styles.emptyText, isDark && { color: '#A4BDDD' }]}>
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
            <View
              style={[
                styles.inspectPill,
                isDark && (isDarkGlass ? styles.inspectPillDarkGlass : styles.inspectPillDark),
                isRelief && [RELIEF_TRANSPARENT_BOX, { paddingHorizontal: 16, paddingVertical: 7 }],
              ]}
            >
              <ReliefBackdrop kind="pillBronze" />
              <Text style={[styles.inspectText, isDark && { color: '#EAF4FF' }, isRelief && { color: '#2A2522' }]}>
                📅 {activeBar.label} · 👣 {fmtNum(activeBar.steps)}{' '}
                {isBucketed ? t3(lang, 'avg/day', '步/日均', '일 평균') : t3(lang, 'steps', '步', '걸음')}
              </Text>
            </View>
          )}
          <View style={[styles.chartArea, isDark && { borderBottomColor: 'rgba(186, 222, 255, 0.20)' }]}>
            {bars.map((b, i) => {
              const hPct = Math.max(6, Math.round((b.steps / maxBar) * 100));
              const isSelected = (selectedIdx ?? bars.length - 1) === i;
              const barBg = isDarkGlass
                ? isSelected
                  ? '#38BDF8'
                  : b.steps >= 10_000
                    ? '#34D399'
                    : '#818CF8'
                : isSelected
                  ? '#F06A4B'
                  : b.steps >= 10_000
                    ? '#38B88C'
                    : '#FFD166';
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
                        backgroundColor: barBg,
                      },
                    ]}
                  />
                </TouchableOpacity>
              );
            })}
          </View>
          <View style={styles.axisRow}>
            <Text style={[styles.axisText, isDark && { color: '#A4BDDD' }]}>{sliced[0]?.date}</Text>
            {sliced.length > 1 && (
              <Text style={[styles.axisText, isDark && { color: '#A4BDDD' }]}>{sliced[sliced.length - 1]?.date}</Text>
            )}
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
  rangeChipDarkGlass: {
    backgroundColor: 'rgba(18, 30, 56, 0.56)',
    borderColor: 'rgba(190, 224, 255, 0.24)',
    borderTopColor: 'rgba(235, 248, 255, 0.42)',
  },
  rangeChipDark: {
    backgroundColor: 'rgba(22, 28, 54, 0.72)',
    borderColor: 'rgba(180, 198, 240, 0.24)',
  },
  rangeChipActiveDarkGlass: {
    backgroundColor: 'rgba(56, 189, 248, 0.28)',
    borderColor: 'rgba(125, 211, 252, 0.68)',
    borderTopColor: 'rgba(224, 246, 255, 0.85)',
    borderBottomWidth: 2,
    borderBottomColor: 'rgba(56, 189, 248, 0.55)',
  },
  rangeChipActiveDark: {
    backgroundColor: '#5B78E8',
    borderColor: '#8CA6FF',
    borderBottomWidth: 2,
    borderBottomColor: '#3E57BD',
  },
  statBoxDarkGlass: {
    backgroundColor: 'rgba(14, 24, 48, 0.54)',
    borderWidth: 1,
    borderColor: 'rgba(186, 222, 255, 0.22)',
    borderTopColor: 'rgba(235, 248, 255, 0.46)',
    borderBottomWidth: 1.5,
    borderBottomColor: 'rgba(56, 189, 248, 0.22)',
  },
  statBoxDark: {
    backgroundColor: 'rgba(20, 26, 52, 0.74)',
    borderColor: 'rgba(180, 198, 240, 0.24)',
    borderBottomColor: 'rgba(120, 146, 216, 0.30)',
  },
  inspectPillDarkGlass: {
    backgroundColor: 'rgba(20, 38, 72, 0.68)',
    borderColor: 'rgba(125, 211, 252, 0.42)',
    borderTopColor: 'rgba(232, 246, 255, 0.62)',
  },
  inspectPillDark: {
    backgroundColor: 'rgba(30, 38, 74, 0.85)',
    borderColor: 'rgba(165, 185, 240, 0.35)',
  },
});
