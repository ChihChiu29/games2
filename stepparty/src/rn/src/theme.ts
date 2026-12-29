import { StyleSheet } from 'react-native';
import { PlatformBridge } from './platformBridge';

export type UiTheme = 'glass' | 'classic' | 'sketch' | 'celestial' | 'pixel' | 'stained';

export const ALL_UI_THEMES: readonly UiTheme[] = [
  'glass',
  'classic',
  'sketch',
  'celestial',
  'pixel',
  'stained',
];

export function isDarkUiTheme(theme: UiTheme = currentUiTheme): boolean {
  return theme === 'celestial' || theme === 'pixel';
}

export const REACTION_EMOJIS = ['❤️', '👏', '🔥', '😂', '🐾'];

const GLASS_COLORS = {
  bg: '#F4D9C8',
  card: 'rgba(255, 252, 249, 0.60)',
  cardSolid: '#FFFDF8',
  glassBorder: 'rgba(255, 255, 255, 0.86)',
  glassEdge: 'rgba(255, 255, 255, 0.52)',
  dialogSurface: '#FFFDF9',
  peach: 'rgba(255, 232, 216, 0.72)',
  coral: '#EB5E40',
  coralDark: '#C44228',
  gold: '#FFC84A',
  goldDark: '#DDA028',
  mint: '#2BB384',
  mintDark: '#1E8763',
  sky: '#DDF2FF',
  grass: '#D9F2C9',
  grassEdge: '#A9DC8E',
  espresso: '#35221B',
  muted: '#6E5549',
  border: 'rgba(255, 255, 255, 0.78)',
  borderDeep: 'rgba(210, 175, 152, 0.55)',
  track: 'rgba(255, 255, 255, 0.45)',
};

const CLASSIC_COLORS: typeof GLASS_COLORS = {
  bg: '#FDF5E8',
  card: '#FFFDF8',
  cardSolid: '#FFFDF8',
  glassBorder: '#E9D6C0',
  glassEdge: '#D7BEA2',
  dialogSurface: '#FFFDF8',
  peach: '#FFE8D8',
  coral: '#F06A4B',
  coralDark: '#C94A2F',
  gold: '#FFD166',
  goldDark: '#DDA028',
  mint: '#38B88C',
  mintDark: '#238C68',
  sky: '#DDF2FF',
  grass: '#D9F2C9',
  grassEdge: '#A9DC8E',
  espresso: '#3B2820',
  muted: '#7E6758',
  border: '#E9D6C0',
  borderDeep: '#D7BEA2',
  track: '#EFE3D4',
};

const SKETCH_COLORS: typeof GLASS_COLORS = {
  bg: '#C8DCFA',
  card: '#FFFFFF',
  cardSolid: '#FFFFFF',
  glassBorder: '#483D6B',
  glassEdge: '#483D6B',
  dialogSurface: '#FFFFFF',
  peach: '#FFF2B2',
  coral: '#FF7597',
  coralDark: '#483D6B',
  gold: '#FDE058',
  goldDark: '#483D6B',
  mint: '#58C9A4',
  mintDark: '#483D6B',
  sky: '#E3EEFF',
  grass: '#D4F5E5',
  grassEdge: '#483D6B',
  espresso: '#352C52',
  muted: '#665C85',
  border: '#483D6B',
  borderDeep: '#483D6B',
  track: '#EEF3FF',
};

const CELESTIAL_COLORS: typeof GLASS_COLORS = {
  bg: '#050507',
  card: 'rgba(9, 8, 13, 0.78)',
  cardSolid: '#0D0C12',
  glassBorder: 'rgba(245, 233, 206, 0.66)',
  glassEdge: 'rgba(214, 194, 145, 0.42)',
  dialogSurface: '#0E0D12',
  peach: 'rgba(245, 233, 206, 0.14)',
  coral: '#F0DFB0',
  coralDark: '#A68E52',
  gold: '#F5E9CE',
  goldDark: '#B59B5E',
  mint: '#A9D8C9',
  mintDark: '#557A6E',
  sky: '#15141C',
  grass: '#13221D',
  grassEdge: '#A9D8C9',
  espresso: '#F8F2E2',
  muted: '#B5AC96',
  border: 'rgba(245, 233, 206, 0.54)',
  borderDeep: 'rgba(214, 194, 145, 0.38)',
  track: '#08070B',
};

const PIXEL_COLORS: typeof GLASS_COLORS = {
  bg: '#0B0F0E',
  card: 'rgba(15, 22, 19, 0.94)',
  cardSolid: '#131C19',
  glassBorder: '#5E786C',
  glassEdge: '#080C0B',
  dialogSurface: '#131C19',
  peach: 'rgba(232, 212, 148, 0.18)',
  coral: '#C85A50',
  coralDark: '#7D332D',
  gold: '#E8D494',
  goldDark: '#9A854B',
  mint: '#6EB88E',
  mintDark: '#3D6E52',
  sky: '#1E2D28',
  grass: '#182A22',
  grassEdge: '#6EB88E',
  espresso: '#ECEADF',
  muted: '#9AB0A5',
  border: '#53675E',
  borderDeep: '#090D0C',
  track: '#0D1311',
};

const STAINED_COLORS: typeof GLASS_COLORS = {
  bg: '#F4F1EA',
  card: 'rgba(255, 252, 246, 0.86)',
  cardSolid: '#FFFDF8',
  glassBorder: '#161824',
  glassEdge: '#161824',
  dialogSurface: '#FFFDF8',
  peach: 'rgba(242, 184, 48, 0.18)',
  coral: '#D62839',
  coralDark: '#8F1622',
  gold: '#E6A817',
  goldDark: '#9A6B0A',
  mint: '#18965A',
  mintDark: '#0F613A',
  sky: '#EBF2FF',
  grass: '#E4F7EC',
  grassEdge: '#18965A',
  espresso: '#161826',
  muted: '#4B526E',
  border: '#161824',
  borderDeep: '#161824',
  track: '#EFECE3',
};

export const COLORS: typeof GLASS_COLORS = { ...GLASS_COLORS };

const UI_THEME_KV_KEY = 'ui_theme';
let currentUiTheme: UiTheme = 'glass';
const themeListeners = new Set<(t: UiTheme) => void>();

export function getUiTheme(): UiTheme {
  return currentUiTheme;
}

export function subscribeUiTheme(cb: (t: UiTheme) => void): () => void {
  themeListeners.add(cb);
  return () => {
    themeListeners.delete(cb);
  };
}

export async function hydrateUiTheme(): Promise<UiTheme> {
  try {
    const saved = await PlatformBridge.kv.get(UI_THEME_KV_KEY);
    if (
      saved === 'classic' ||
      saved === 'glass' ||
      saved === 'sketch' ||
      saved === 'celestial' ||
      saved === 'pixel' ||
      saved === 'stained'
    ) {
      applyUiTheme(saved, false);
    }
  } catch {
    // ignore storage read error, keep default 'glass'
  }
  return currentUiTheme;
}

export function applyUiTheme(next: UiTheme, persist = true): void {
  if (
    next !== 'glass' &&
    next !== 'classic' &&
    next !== 'sketch' &&
    next !== 'celestial' &&
    next !== 'pixel' &&
    next !== 'stained'
  ) {
    return;
  }
  currentUiTheme = next;
  const palette =
    next === 'classic'
      ? CLASSIC_COLORS
      : next === 'sketch'
        ? SKETCH_COLORS
        : next === 'celestial'
          ? CELESTIAL_COLORS
          : next === 'pixel'
            ? PIXEL_COLORS
            : next === 'stained'
              ? STAINED_COLORS
              : GLASS_COLORS;
  Object.assign(COLORS, palette);
  Object.assign(styles, buildStyles(next));
  themeListeners.forEach(cb => cb(next));
  if (persist) {
    PlatformBridge.kv.set(UI_THEME_KV_KEY, next).catch(() => {});
  }
}

export const RARITY_THEME: Record<string, { bg: string; border: string; text: string; labelEn: string; labelZh: string }> = {
  legend: { bg: '#FFF7DF', border: '#F2B830', text: '#B87400', labelEn: 'LEGEND', labelZh: '傳說' },
  epic: { bg: '#F7EEFF', border: '#B983FF', text: '#7B3FE4', labelEn: 'EPIC', labelZh: '史詩' },
  rare: { bg: '#EDF6FF', border: '#64B5F6', text: '#1E6FB8', labelEn: 'RARE', labelZh: '稀有' },
  common: { bg: '#FAF6F2', border: '#EBE2D9', text: '#7B675C', labelEn: 'COMMON', labelZh: '普通' },
};

export const rankBadgeBg = (rank: number) => {
  if (currentUiTheme === 'celestial') {
    return rank === 1 ? '#EFE6CE' : rank === 2 ? '#D0C8B6' : rank === 3 ? '#C8B088' : '#BDB49E';
  }
  if (currentUiTheme === 'pixel') {
    return rank === 1 ? '#E8D494' : rank === 2 ? '#B2C4BA' : rank === 3 ? '#D68A78' : '#8FA398';
  }
  if (currentUiTheme === 'stained') {
    return rank === 1 ? '#F2B830' : rank === 2 ? '#8AB8FF' : rank === 3 ? '#F07078' : '#78D6A4';
  }
  return rank === 1 ? '#FFD166' : rank === 2 ? '#DCE2EA' : rank === 3 ? '#F2C29B' : '#EFE6DE';
};

export const fmtNum = (n: number) => Math.max(0, Math.round(n)).toLocaleString('en-US');

export const formatRelativeTime = (createdAtMs: number, lang: string | boolean) => {
  const diffMs = Math.max(0, Date.now() - createdAtMs);
  const mins = Math.floor(diffMs / 60_000);
  const hours = Math.floor(diffMs / 3_600_000);
  const days = Math.floor(diffMs / 86_400_000);
  const isZh = lang === true || lang === 'zh';
  const isKo = lang === 'ko';
  if (mins < 1) return isZh ? '剛剛' : isKo ? '방금 전' : 'Just now';
  if (mins < 60) return isZh ? `${mins} 分鐘前` : isKo ? `${mins}분 전` : `${mins}m ago`;
  if (hours < 24) return isZh ? `${hours} 小時前` : isKo ? `${hours}시간 전` : `${hours}h ago`;
  return isZh ? `${days} 天前` : isKo ? `${days}일 전` : `${days}d ago`;
};

export const formatResetCountdown = (nextResetEpochMs: number, lang: string | boolean) => {
  const remMs = Math.max(0, nextResetEpochMs - Date.now());
  const totalHours = Math.floor(remMs / 3_600_000);
  const d = Math.floor(totalHours / 24);
  const h = totalHours % 24;
  const isZh = lang === true || lang === 'zh';
  const isKo = lang === 'ko';
  return isZh
    ? `⏳ 距離結算 ${d}天 ${h}小時`
    : isKo
      ? `⏳ 정산까지 ${d}일 ${h}시간`
      : `⏳ Resets in ${d}d ${h}h`;
};

function buildStyles(theme: UiTheme) {
  const isClassic = theme === 'classic';
  const isSketch = theme === 'sketch';
  const isCelestial = theme === 'celestial';
  const isPixel = theme === 'pixel';
  const isStained = theme === 'stained';
  const isDark = isCelestial || isPixel;
  return StyleSheet.create({
  container: { flex: 1, backgroundColor: COLORS.bg },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: COLORS.bg },
  pad: { padding: 14, paddingBottom: 24 },
  rowBetween: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  rowCenter: { flexDirection: 'row', alignItems: 'center' },
  brandCircle: {
    width: 34,
    height: 34,
    borderRadius: isPixel ? 3 : isStained ? 8 : 17,
    backgroundColor: COLORS.gold,
    borderWidth: isPixel || isStained ? 2.5 : 1.5,
    borderColor: isPixel ? '#0B0F0E' : isStained ? '#07070B' : '#E5A324',
    borderBottomWidth: 3,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 8,
  },
  brandTitle: {
    fontSize: 18,
    fontWeight: '900',
    color: isPixel ? '#E8D494' : COLORS.espresso,
    letterSpacing: isCelestial ? 0.8 : isPixel ? 0.6 : isStained ? 0.3 : -0.3,
  },
  versionPill: {
    marginLeft: 6,
    backgroundColor: isCelestial
      ? 'rgba(245, 233, 206, 0.12)'
      : isPixel
        ? '#121A17'
        : isStained
          ? '#FFF6DF'
          : '#FFFDF8',
    borderWidth: isPixel || isStained ? 1.5 : 1,
    borderColor: isCelestial
      ? 'rgba(245, 233, 206, 0.58)'
      : isPixel
        ? '#53675E'
        : isStained
          ? '#161824'
          : '#E9CFAF',
    borderRadius: isPixel ? 2 : isCelestial ? 4 : isStained ? 6 : 10,
    paddingHorizontal: 6,
    paddingVertical: 2,
  },
  versionPillText: {
    fontSize: 9.5,
    fontWeight: '800',
    color: isCelestial ? '#F5E9CE' : isPixel ? '#E8D494' : isStained ? '#1B3B8C' : '#B85D3B',
  },
  iconPill: {
    backgroundColor: isCelestial
      ? 'rgba(12, 11, 16, 0.86)'
      : isPixel
        ? '#1F2B27'
        : isStained
          ? '#FFFDF8'
          : '#FFFDF8',
    borderWidth: isPixel || isStained ? 2 : 1.5,
    borderBottomWidth: isPixel || isStained ? 3.5 : 3,
    borderColor: isStained ? '#161824' : COLORS.border,
    borderRadius: isPixel ? 3 : isCelestial ? 5 : isStained ? 8 : 14,
    paddingHorizontal: 8,
    paddingVertical: 5,
    marginLeft: 4,
  },
  iconPillText: {
    fontSize: 11,
    fontWeight: '800',
    color: isCelestial ? '#F5E9CE' : isPixel ? '#E8D494' : isStained ? '#1B3B8C' : COLORS.coral,
  },
  card: {
    backgroundColor: COLORS.card,
    borderRadius: isPixel ? 3 : isStained ? 10 : isSketch ? 12 : isCelestial ? 6 : isClassic ? 18 : 24,
    padding: 14,
    borderWidth: isStained ? 2.5 : isPixel ? 2 : isSketch ? 2 : isClassic ? 1 : 1.5,
    borderColor: isStained ? '#161824' : isPixel ? '#5B7066' : isSketch ? '#483D6B' : COLORS.glassBorder,
    borderBottomWidth: isStained ? 4 : isPixel ? 4 : isSketch ? 4 : isClassic ? 2.5 : 1.5,
    borderBottomColor: isStained ? '#161824' : isPixel ? '#080C0B' : isSketch ? '#483D6B' : COLORS.glassEdge,
    borderRightWidth: isStained ? 3 : isPixel ? 3 : isSketch ? 3 : isClassic ? 1 : 1.5,
    borderRightColor: isStained ? '#161824' : isPixel ? '#080C0B' : isSketch ? '#483D6B' : COLORS.glassBorder,
  },
  roomCardHighlight: {
    backgroundColor: isPixel
      ? 'rgba(22, 31, 27, 0.84)'
      : isStained
        ? 'rgba(255, 253, 248, 0.88)'
        : isCelestial
          ? 'rgba(11, 10, 15, 0.80)'
          : isSketch
            ? '#FFFFFF'
            : isClassic
              ? '#FFFDF8'
              : 'rgba(255, 251, 246, 0.64)',
    borderColor: isStained
      ? '#161824'
      : isPixel
        ? '#6F867B'
        : isCelestial
          ? 'rgba(245, 233, 206, 0.78)'
          : isSketch
            ? '#483D6B'
            : isClassic
              ? '#EBD8C3'
              : 'rgba(255, 255, 255, 0.90)',
    borderTopWidth: isStained ? 3.5 : isPixel ? 2.5 : isSketch ? 2 : isClassic ? 1 : 1.5,
    borderTopColor: isStained
      ? '#1E5FD6'
      : isPixel
        ? '#E8D494'
        : isCelestial
          ? 'rgba(245, 233, 206, 0.78)'
          : isSketch
            ? '#483D6B'
            : isClassic
              ? '#EBD8C3'
              : 'rgba(255, 255, 255, 0.90)',
    borderBottomColor: isStained
      ? '#161824'
      : isPixel
        ? '#080C0B'
        : isCelestial
          ? 'rgba(214, 194, 145, 0.50)'
          : isSketch
            ? '#483D6B'
            : isClassic
              ? '#D6BFA4'
              : 'rgba(255, 255, 255, 0.58)',
  },
  selfCard: {
    borderColor: isStained
      ? '#161824'
      : isPixel
        ? '#6F867B'
        : isCelestial
          ? '#F5E9CE'
          : isSketch
            ? '#483D6B'
            : isClassic
              ? COLORS.coral
              : 'rgba(240, 118, 86, 0.62)',
    borderWidth: isStained ? 2.5 : isPixel ? 2 : isSketch ? 2 : 1.75,
    borderLeftWidth: isStained ? 5 : isPixel ? 4 : isSketch ? 5 : 1.75,
    borderLeftColor: isStained
      ? '#D62839'
      : isPixel
        ? '#C85A50'
        : isCelestial
          ? '#F5E9CE'
          : isSketch
            ? '#FF7597'
            : isClassic
              ? COLORS.coral
              : 'rgba(240, 118, 86, 0.62)',
    borderBottomWidth: isStained ? 4 : isPixel ? 4.5 : isSketch ? 4 : isClassic ? 3 : 1.75,
    borderBottomColor: isStained
      ? '#161824'
      : isPixel
        ? '#080C0B'
        : isCelestial
          ? 'rgba(245, 233, 206, 0.62)'
          : isSketch
            ? '#483D6B'
            : isClassic
              ? COLORS.coralDark
              : 'rgba(240, 118, 86, 0.42)',
    backgroundColor: isStained
      ? 'rgba(255, 251, 246, 0.88)'
      : isPixel
        ? 'rgba(26, 34, 30, 0.85)'
        : isCelestial
          ? 'rgba(14, 13, 19, 0.82)'
          : isSketch
            ? '#FFF6F9'
            : isClassic
              ? '#FFF8F3'
              : 'rgba(255, 246, 241, 0.68)',
  },
  roomTitle: { fontSize: 17, fontWeight: '900', color: COLORS.espresso, letterSpacing: isPixel ? 0.5 : isCelestial ? 0.4 : -0.2 },
  sectionTitle: { fontSize: 15, fontWeight: '900', color: COLORS.espresso },
  mutedText: { fontSize: 12, color: COLORS.muted, marginTop: 4 },
  infoText: { fontSize: 12, color: isDark ? COLORS.mint : '#1F8A68', fontWeight: '700', marginTop: 6 },
  errorText: { fontSize: 12, color: isDark ? '#FF8FA3' : '#C0392B', fontWeight: '700', marginTop: 6 },
  statusChip: {
    backgroundColor: isPixel
      ? 'rgba(110, 184, 142, 0.16)'
      : isStained
        ? '#E3F7EC'
        : isCelestial
          ? 'rgba(169, 216, 201, 0.14)'
          : isSketch
            ? '#D9F7EC'
            : '#F4E8D8',
    borderWidth: isPixel || isStained ? 1.5 : isSketch ? 1.5 : 1,
    borderColor: isPixel
      ? '#6EB88E'
      : isStained
        ? '#161824'
        : isCelestial
          ? 'rgba(169, 216, 201, 0.56)'
          : isSketch
            ? '#483D6B'
            : '#E3D0B8',
    borderRadius: isPixel ? 2 : isCelestial ? 4 : isStained ? 6 : isSketch ? 10 : 12,
    paddingHorizontal: 9,
    paddingVertical: 3,
  },
  statusChipText: {
    fontSize: 10,
    fontWeight: '800',
    color: isPixel ? '#9EE3BC' : isStained ? '#0F613A' : isCelestial ? '#C4EBE0' : COLORS.espresso,
  },
  countdownText: { fontSize: 11, fontWeight: '800', color: isPixel ? '#E8D494' : isStained ? '#B86A00' : COLORS.coral },
  chip: {
    backgroundColor: COLORS.peach,
    borderWidth: isPixel || isStained ? 1.5 : isSketch ? 1.5 : 1,
    borderColor: isPixel
      ? '#E8D494'
      : isStained
        ? '#161824'
        : isCelestial
          ? 'rgba(245, 233, 206, 0.58)'
          : isSketch
            ? '#483D6B'
            : '#F6CCB4',
    borderRadius: isPixel ? 2 : isCelestial ? 4 : isStained ? 6 : isSketch ? 10 : 12,
    paddingHorizontal: 9,
    paddingVertical: 3,
  },
  chipDone: {
    backgroundColor: isDark ? 'rgba(110, 184, 142, 0.20)' : '#DFF7EA',
    borderColor: isStained ? '#161824' : isDark ? COLORS.mint : '#A7E2C5',
  },
  chipText: { fontSize: 10, fontWeight: '800', color: isPixel ? '#E8D494' : isStained ? '#8C4E00' : COLORS.coral },
  chipTextDone: { color: isDark ? '#9AF0C8' : '#157A5C' },
  progressTrack: {
    height: 13,
    backgroundColor: COLORS.track,
    borderRadius: isPixel ? 2 : isStained ? 4 : isSketch ? 6 : 9,
    borderWidth: isPixel || isStained ? 2 : 1,
    borderColor: isPixel
      ? '#4D6057'
      : isStained
        ? '#07070B'
        : isCelestial
          ? 'rgba(232, 217, 178, 0.45)'
          : isSketch
            ? '#CBBBA4'
            : '#E2D2BF',
    overflow: 'hidden',
    marginTop: 8,
  },
  progressFill: { height: 11, backgroundColor: COLORS.gold, borderRadius: isPixel ? 1 : isSketch ? 5 : 8 },
  rankBadge: {
    backgroundColor: COLORS.gold,
    borderWidth: isPixel || isStained ? 2 : 1,
    borderColor: isPixel
      ? '#0B0F0E'
      : isStained
        ? '#07070B'
        : isCelestial
          ? 'rgba(239, 230, 206, 0.65)'
          : isSketch
            ? 'rgba(62,47,38,0.22)'
            : 'rgba(59,40,32,0.12)',
    borderBottomWidth: isPixel || isStained ? 3 : isSketch ? 1.25 : 2.5,
    borderBottomColor: isPixel
      ? '#0B0F0E'
      : isStained
        ? '#07070B'
        : isCelestial
          ? 'rgba(120, 104, 72, 0.6)'
          : isSketch
            ? 'rgba(62,47,38,0.28)'
            : 'rgba(59,40,32,0.18)',
    borderRadius: isPixel ? 2 : isCelestial ? 4 : isStained ? 6 : isSketch ? 7 : 11,
    paddingHorizontal: isPixel || isStained ? 6 : 8,
    paddingVertical: 3,
    marginRight: isPixel || isStained ? 6 : 8,
  },
  rankText: { fontSize: 12, fontWeight: '900', color: isDark ? '#0B0D14' : COLORS.espresso },
  playerName: { fontSize: 14, fontWeight: '800', color: COLORS.espresso },
  scoreText: { fontSize: 15, fontWeight: '900', color: COLORS.espresso },
  boostBadge: {
    marginLeft: 5,
    backgroundColor: isDark ? 'rgba(110, 184, 142, 0.18)' : '#DFF7EA',
    borderWidth: isPixel || isStained ? 1.5 : 1,
    borderColor: isStained ? '#161824' : isDark ? COLORS.mint : '#A3DFC2',
    borderRadius: isPixel ? 2 : isCelestial ? 4 : isStained ? 5 : 9,
    paddingHorizontal: 6,
    paddingVertical: 2,
  },
  boostNeg: {
    backgroundColor: isDark ? 'rgba(224, 58, 69, 0.24)' : '#FDECEC',
    borderColor: isStained ? '#161824' : isDark ? '#FF8FA3' : '#F5BABA',
  },
  boostText: { fontSize: 10, fontWeight: '800', color: isDark ? '#9AF0C8' : '#157A5C' },
  boostTextNeg: { color: isDark ? '#FF9EB2' : '#C0392B' },
  streakBadge: {
    marginLeft: isStained ? 4 : 6,
    backgroundColor: isDark ? 'rgba(242, 184, 48, 0.18)' : '#FFF0D6',
    borderWidth: isPixel || isStained ? 1.5 : 1,
    borderColor: isStained ? '#161824' : isDark ? 'rgba(242, 184, 48, 0.52)' : '#F3CB8C',
    borderRadius: isPixel ? 2 : isCelestial ? 4 : isStained ? 5 : 10,
    paddingHorizontal: isStained ? 5 : 6,
    paddingVertical: 2,
  },
  streakText: { fontSize: 10, fontWeight: '800', color: isDark ? '#F5DFA4' : '#B84A14' },
  petTapHint: { fontSize: 9, fontWeight: '800', color: isPixel ? '#E8D494' : isStained ? '#1B3B8C' : COLORS.coral, marginTop: -2 },
  reactionPill: {
    backgroundColor: isPixel
      ? '#141D1A'
      : isStained
        ? 'rgba(255, 253, 248, 0.90)'
        : isCelestial
          ? 'rgba(20, 18, 26, 0.85)'
          : isSketch
            ? '#FFFDF8'
            : isClassic
              ? '#FFFDF8'
              : 'rgba(255, 253, 250, 0.52)',
    borderRadius: isPixel ? 2 : isStained ? 6 : isSketch ? 8 : 14,
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderWidth: isPixel || isStained ? 1.75 : isSketch ? 1 : 1.25,
    borderColor: isPixel
      ? '#4D6057'
      : isStained
        ? '#07070B'
        : isCelestial
          ? 'rgba(232, 217, 178, 0.34)'
          : isSketch
            ? '#D5C6B0'
            : isClassic
              ? '#E9D6C0'
              : 'rgba(255, 255, 255, 0.82)',
  },
  reactionPillActive: {
    backgroundColor: isPixel
      ? 'rgba(200, 90, 80, 0.28)'
      : isStained
        ? 'rgba(214, 40, 57, 0.14)'
        : isCelestial
          ? 'rgba(245, 233, 206, 0.22)'
          : isSketch
            ? '#FBE8DA'
            : isClassic
              ? '#FFE8D8'
              : 'rgba(255, 224, 210, 0.82)',
    borderColor: isStained ? '#D62839' : COLORS.coral,
  },
  reactionText: { fontSize: 11, fontWeight: '700', color: COLORS.espresso },
  reactionTextActive: { color: isPixel ? '#F5E6B8' : isStained ? '#D62839' : COLORS.coral, fontWeight: '800' },
  commentsBox: {
    marginTop: 8,
    backgroundColor: isPixel
      ? '#111816'
      : isStained
        ? 'rgba(255, 253, 248, 0.80)'
        : isCelestial
          ? 'rgba(10, 9, 13, 0.78)'
          : isSketch
            ? '#FAF4E8'
            : isClassic
              ? '#FAF3E9'
              : 'rgba(255, 252, 248, 0.48)',
    borderWidth: isPixel || isStained ? 2 : isSketch ? 1 : 1.25,
    borderColor: isPixel
      ? '#3F5048'
      : isStained
        ? '#07070B'
        : isCelestial
          ? 'rgba(232, 217, 178, 0.28)'
          : isSketch
            ? '#DDD0BC'
            : isClassic
              ? '#E9D6C0'
              : 'rgba(255, 255, 255, 0.78)',
    borderRadius: isPixel ? 2 : isStained ? 8 : isSketch ? 8 : 16,
    padding: 9,
  },
  commentLine: { fontSize: 12, color: COLORS.espresso, lineHeight: 17 },
  commentAuthor: { fontWeight: '800', color: COLORS.espresso },
  rawStepsText: { fontSize: 10.5, color: COLORS.muted },
  actionPill: {
    backgroundColor: COLORS.peach,
    borderWidth: isPixel || isStained ? 1.75 : 1,
    borderColor: isPixel
      ? '#53675E'
      : isStained
        ? '#07070B'
        : isCelestial
          ? 'rgba(232, 217, 178, 0.52)'
          : isSketch
            ? '#E2B79E'
            : '#F4C5AB',
    borderBottomWidth: isPixel || isStained ? 3 : isSketch ? 1.25 : 2.5,
    borderBottomColor: isPixel
      ? '#080C0B'
      : isStained
        ? '#07070B'
        : isCelestial
          ? 'rgba(232, 217, 178, 0.52)'
          : isSketch
            ? '#D1A084'
            : '#E5A684',
    borderRadius: isPixel ? 2 : isStained ? 7 : isSketch ? 8 : 13,
    paddingHorizontal: 9,
    paddingVertical: 4,
  },
  actionPillDone: {
    backgroundColor: isDark ? 'rgba(110, 184, 142, 0.22)' : '#DFF7EA',
    borderColor: isStained ? '#07070B' : isDark ? COLORS.mint : '#A3DFC2',
    borderBottomColor: isStained ? '#07070B' : isDark ? COLORS.mintDark : '#7AC8A3',
  },
  actionPillText: { fontSize: 11, fontWeight: '800', color: isPixel ? '#E8D494' : isStained ? '#8C4E00' : COLORS.coral },
  actionPillTextDone: { color: isDark ? '#9AF0C8' : '#157A5C' },
  kickPill: {
    marginLeft: 5,
    backgroundColor: isPixel ? '#222E2A' : isStained ? '#F4EFE5' : isCelestial ? 'rgba(30, 28, 38, 0.86)' : '#F4ECE2',
    borderRadius: isPixel ? 2 : isStained ? 6 : isSketch ? 8 : 12,
    borderWidth: isPixel || isStained ? 1.5 : 0,
    borderColor: isPixel ? '#4D6057' : '#161824',
    paddingHorizontal: 7,
    paddingVertical: 4,
  },
  kickPillVoted: { backgroundColor: isDark ? 'rgba(224, 58, 69, 0.28)' : '#FDECEC' },
  kickPillText: { fontSize: 11, fontWeight: '700', color: COLORS.muted },
  trackArea: { marginTop: 8 },
  grid4: { flexDirection: 'row', flexWrap: 'wrap', marginTop: 8, gap: 6 },
  petTile: {
    width: '23.3%',
    backgroundColor: isPixel
      ? 'rgba(20, 29, 26, 0.88)'
      : isStained
        ? 'rgba(255, 253, 248, 0.88)'
        : isCelestial
          ? 'rgba(14, 13, 20, 0.84)'
          : isSketch
            ? '#FFFDF8'
            : isClassic
              ? '#FFFDF8'
              : 'rgba(255, 253, 250, 0.56)',
    borderRadius: isPixel ? 3 : isStained ? 8 : isSketch ? 10 : 18,
    padding: 6,
    alignItems: 'center',
    borderWidth: isStained ? 2.5 : isPixel ? 2 : isSketch ? 1.5 : 1.25,
    borderColor: isStained
      ? '#07070B'
      : isPixel
        ? '#4D6057'
        : isCelestial
          ? 'rgba(232, 217, 178, 0.40)'
          : isSketch
            ? '#483D6B'
            : isClassic
              ? '#E9D6C0'
              : 'rgba(255, 255, 255, 0.86)',
    borderBottomWidth: isStained ? 4 : isPixel ? 3.5 : isSketch ? 3 : 1.25,
    borderBottomColor: isStained
      ? '#07070B'
      : isPixel
        ? '#080C0B'
        : isCelestial
          ? 'rgba(232, 217, 178, 0.40)'
          : isSketch
            ? '#483D6B'
            : isClassic
              ? '#E9D6C0'
              : 'rgba(255, 255, 255, 0.86)',
  },
  attachThumb: {
    marginRight: 8,
    padding: 4,
    borderRadius: isPixel ? 3 : isStained ? 7 : 12,
    borderWidth: 1.5,
    borderColor: COLORS.border,
    alignItems: 'center',
    backgroundColor: COLORS.cardSolid,
  },
  messengerChip: {
    width: 64,
    marginRight: 6,
    padding: 5,
    borderRadius: isPixel ? 3 : isStained ? 7 : 14,
    borderWidth: 1.5,
    borderColor: COLORS.border,
    alignItems: 'center',
    backgroundColor: isDark ? COLORS.cardSolid : '#FAF3E9',
  },
  historyRow: {
    marginTop: 8,
    paddingTop: 8,
    borderTopWidth: 1,
    borderTopColor: isCelestial
      ? 'rgba(232, 217, 178, 0.24)'
      : isPixel
        ? '#2F3E38'
        : isStained
          ? '#07070B'
          : '#EFE3D4',
  },
  eventRow: {
    width: '100%',
    backgroundColor: isPixel ? 'rgba(18, 26, 23, 0.88)' : isStained ? 'rgba(255, 253, 248, 0.86)' : isCelestial ? 'rgba(15, 14, 21, 0.82)' : '#FAF2E6',
    borderRadius: isPixel ? 3 : isStained ? 8 : 14,
    borderWidth: isPixel || isStained ? 2 : 1,
    borderColor: isPixel ? '#4D6057' : isStained ? '#161824' : isCelestial ? 'rgba(245, 233, 206, 0.34)' : '#EDE0CE',
    padding: 8,
    marginTop: 8,
  },
  fieldLabel: { fontSize: 11, fontWeight: '800', color: COLORS.muted, marginTop: 10, marginBottom: 4 },
  versionRow: { marginTop: 10 },
  versionLabel: { fontSize: 13, fontWeight: '800', color: COLORS.espresso },
  shellUpdateBox: {
    marginTop: 8,
    backgroundColor: isDark ? 'rgba(232, 212, 148, 0.14)' : '#FFF5EB',
    borderRadius: isPixel ? 3 : isStained ? 8 : 16,
    padding: 10,
    borderWidth: isPixel || isStained ? 2 : 1.5,
    borderColor: COLORS.coral,
  },
  petTileActive: {
    borderColor: isStained ? '#F2B830' : COLORS.coral,
    borderBottomColor: isPixel || isStained ? '#07070B' : COLORS.coralDark,
    borderWidth: 2,
    backgroundColor: COLORS.peach,
  },
  tileLabel: { fontSize: 10, fontWeight: '800', color: COLORS.espresso, textAlign: 'center', marginTop: 2 },
  heartText: { fontSize: 10, fontWeight: '800', color: isPixel ? '#E8D494' : isStained ? '#D62839' : COLORS.coral, marginTop: 2 },
  primaryBtn: {
    backgroundColor: COLORS.coral,
    borderRadius: isPixel ? 3 : isStained ? 8 : isSketch ? 12 : 18,
    paddingVertical: 11,
    alignItems: 'center',
    borderWidth: isStained ? 2.5 : isPixel ? 2 : isSketch ? 2 : 1,
    borderColor: isStained ? '#07070B' : isPixel ? '#E8D494' : isCelestial ? '#EFE6CE' : isSketch ? '#483D6B' : '#E3593B',
    borderBottomWidth: isPixel || isStained ? 4 : 4,
    borderBottomColor: isStained ? '#07070B' : isPixel ? '#080C0B' : isSketch ? '#483D6B' : COLORS.coralDark,
    borderRightWidth: isPixel || isStained ? 3 : 1,
    borderRightColor: isStained ? '#07070B' : isPixel ? '#080C0B' : isCelestial ? '#EFE6CE' : isSketch ? '#483D6B' : '#E3593B',
  },
  smallPrimaryBtn: {
    backgroundColor: COLORS.coral,
    borderRadius: isPixel ? 2 : isStained ? 7 : isSketch ? 10 : 14,
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderWidth: isPixel || isStained ? 2 : isSketch ? 1.75 : 0,
    borderColor: isStained ? '#07070B' : isPixel ? '#E8D494' : isSketch ? '#483D6B' : COLORS.coralDark,
    borderBottomWidth: isPixel || isStained ? 3.5 : 3,
    borderBottomColor: isStained ? '#07070B' : isPixel ? '#080C0B' : isSketch ? '#483D6B' : COLORS.coralDark,
  },
  disabledBtn: { opacity: 0.45 },
  primaryBtnText: {
    color: isCelestial ? '#09080C' : '#FFFDF8',
    fontWeight: '900',
    fontSize: 13,
  },
  outlineBtn: {
    backgroundColor: isPixel
      ? 'rgba(22, 32, 29, 0.88)'
      : isStained
        ? 'rgba(255, 253, 248, 0.88)'
        : isCelestial
          ? 'rgba(16, 15, 22, 0.84)'
          : isSketch
            ? '#FFFFFF'
            : isClassic
              ? '#FFFDF8'
              : 'rgba(255, 253, 250, 0.62)',
    borderWidth: isStained ? 2.5 : isPixel ? 2 : isSketch ? 1.75 : 1.25,
    borderColor: isStained
      ? '#07070B'
      : isPixel
        ? '#53675E'
        : isCelestial
          ? 'rgba(232, 217, 178, 0.48)'
          : isSketch
            ? '#483D6B'
            : isClassic
              ? '#E9D6C0'
              : 'rgba(255, 255, 255, 0.88)',
    borderBottomWidth: isStained ? 4 : isPixel ? 3.5 : isSketch ? 3 : 1.25,
    borderBottomColor: isStained
      ? '#07070B'
      : isPixel
        ? '#080C0B'
        : isCelestial
          ? 'rgba(232, 217, 178, 0.48)'
          : isSketch
            ? '#483D6B'
            : isClassic
              ? '#E9D6C0'
              : 'rgba(255, 255, 255, 0.88)',
    borderRadius: isPixel ? 3 : isStained ? 8 : isSketch ? 12 : 16,
    paddingVertical: 10,
    alignItems: 'center',
  },
  outlineBtnText: { color: COLORS.espresso, fontWeight: '800', fontSize: 13 },
  input: {
    borderWidth: isPixel || isStained ? 2 : isSketch ? 1.75 : 1.25,
    borderColor: isPixel
      ? '#53675E'
      : isStained
        ? '#07070B'
        : isCelestial
          ? 'rgba(232, 217, 178, 0.46)'
          : isSketch
            ? '#483D6B'
            : isClassic
              ? '#E9D6C0'
              : 'rgba(255, 255, 255, 0.85)',
    borderRadius: isPixel ? 2 : isStained ? 8 : isSketch ? 10 : 16,
    paddingHorizontal: 12,
    paddingVertical: 9,
    backgroundColor: isPixel
      ? '#0E1412'
      : isStained
        ? '#FFFDF8'
        : isCelestial
          ? '#0A090E'
          : isSketch
            ? '#FFFFFF'
            : isClassic
              ? '#FFFDF8'
              : 'rgba(255, 253, 250, 0.68)',
    color: COLORS.espresso,
  },
  subTabRow: {
    flexDirection: 'row',
    backgroundColor: isPixel
      ? 'rgba(17, 24, 22, 0.86)'
      : isStained
        ? 'rgba(255, 253, 248, 0.88)'
        : isCelestial
          ? 'rgba(11, 10, 15, 0.84)'
          : isSketch
            ? '#EEF4FF'
            : isClassic
              ? '#EFE3D4'
              : 'rgba(255, 250, 246, 0.44)',
    borderWidth: isStained ? 2.5 : isPixel ? 2 : isSketch ? 2 : 1.25,
    borderColor: isStained
      ? '#07070B'
      : isPixel
        ? '#53675E'
        : isCelestial
          ? 'rgba(232, 217, 178, 0.44)'
          : isSketch
            ? '#483D6B'
            : isClassic
              ? '#E9D6C0'
              : 'rgba(255, 255, 255, 0.80)',
    borderBottomWidth: isStained ? 4 : isPixel ? 3.5 : isSketch ? 3.5 : 1.25,
    borderBottomColor: isStained
      ? '#07070B'
      : isPixel
        ? '#080C0B'
        : isCelestial
          ? 'rgba(232, 217, 178, 0.44)'
          : isSketch
            ? '#483D6B'
            : isClassic
              ? '#E9D6C0'
              : 'rgba(255, 255, 255, 0.80)',
    margin: 12,
    marginBottom: 4,
    borderRadius: isPixel ? 3 : isStained ? 8 : isSketch ? 12 : 20,
    padding: 4,
  },
  subTabBtn: { flex: 1, paddingVertical: 8, borderRadius: isPixel ? 2 : isStained ? 6 : isSketch ? 8 : 15, alignItems: 'center' },
  subTabActive: {
    backgroundColor: isPixel ? '#C85A50' : isStained ? '#1E5FD6' : isSketch ? '#FDE46B' : COLORS.coral,
    borderWidth: isPixel || isStained ? 2 : isSketch ? 1.5 : 0,
    borderColor: isPixel ? '#E8D494' : isStained ? '#07070B' : isSketch ? '#483D6B' : 'transparent',
    borderBottomWidth: isPixel || isStained ? 3 : isSketch ? 2.5 : 2,
    borderBottomColor: isPixel ? '#080C0B' : isStained ? '#07070B' : isSketch ? '#483D6B' : COLORS.coralDark,
  },
  subTabText: { fontSize: 13, fontWeight: '800', color: isPixel ? '#9BB0A5' : COLORS.espresso },
  subTabTextActive: { color: isCelestial ? '#09080C' : isSketch ? '#352C52' : '#FFFDF8' },
  postBody: { fontSize: 14, color: COLORS.espresso, marginTop: 8, lineHeight: 20 },
  bottomBar: {
    flexDirection: 'row' as const,
    backgroundColor: isPixel
      ? 'rgba(18, 25, 22, 0.92)'
      : isStained
        ? 'rgba(255, 252, 246, 0.94)'
        : isCelestial
          ? 'rgba(9, 8, 13, 0.92)'
          : isSketch
            ? '#FFFFFF'
            : isClassic
              ? '#FFFDF8'
              : 'rgba(255, 251, 248, 0.72)',
    borderWidth: isStained ? 3 : isPixel ? 2 : isSketch ? 2 : isClassic ? 0 : 1.5,
    borderTopWidth: isStained ? 3 : isPixel ? 2.5 : isSketch ? 2 : 1.5,
    borderBottomWidth: isStained ? 4 : isPixel ? 4 : isSketch ? 4 : isClassic ? 0 : 1.5,
    borderColor: isStained
      ? '#07070B'
      : isPixel
        ? '#53675E'
        : isCelestial
          ? 'rgba(232, 217, 178, 0.52)'
          : isSketch
            ? '#483D6B'
            : isClassic
              ? '#E9D6C0'
              : 'rgba(255, 255, 255, 0.90)',
    borderBottomColor: isStained
      ? '#07070B'
      : isPixel
        ? '#080C0B'
        : isCelestial
          ? 'rgba(232, 217, 178, 0.38)'
          : isSketch
            ? '#483D6B'
            : isClassic
              ? '#E9D6C0'
              : 'rgba(255, 255, 255, 0.90)',
    borderRadius: isPixel ? 3 : isStained ? 10 : isSketch ? 14 : isClassic ? 0 : 26,
    marginHorizontal: isPixel ? 8 : isStained ? 8 : isSketch ? 10 : isClassic ? 0 : 10,
    marginBottom: isPixel ? 8 : isStained ? 8 : isSketch ? 8 : isClassic ? 0 : 8,
    marginTop: isClassic ? 0 : 2,
    paddingHorizontal: 6,
    paddingVertical: 6,
    gap: 4,
  },
  navItem: {
    flex: 1,
    alignItems: 'center',
    paddingVertical: 4,
    borderRadius: isPixel ? 2 : isStained ? 7 : isSketch ? 10 : 18,
    borderWidth: isPixel || isStained ? 1.5 : isSketch ? 1.5 : 1.25,
    borderColor: 'transparent',
  },
  navItemActive: {
    backgroundColor: isPixel
      ? 'rgba(232, 212, 148, 0.18)'
      : isStained
        ? 'rgba(30, 95, 214, 0.16)'
        : isCelestial
          ? 'rgba(245, 233, 206, 0.18)'
          : isSketch
            ? '#FDE97A'
            : 'rgba(235, 94, 64, 0.16)',
    borderColor: isPixel
      ? '#E8D494'
      : isStained
        ? '#161824'
        : isCelestial
          ? 'rgba(245, 233, 206, 0.72)'
          : isSketch
            ? '#483D6B'
            : 'rgba(255, 255, 255, 0.88)',
    borderBottomWidth: isPixel || isStained ? 2.5 : isSketch ? 2.5 : 1.25,
    borderBottomColor: isPixel
      ? '#080C0B'
      : isStained
        ? '#161824'
        : isCelestial
          ? 'rgba(245, 233, 206, 0.72)'
          : isSketch
            ? '#483D6B'
            : 'rgba(255, 255, 255, 0.88)',
  },
  navBadge: {
    position: 'absolute',
    top: -4,
    right: -12,
    backgroundColor: isPixel ? '#C85A50' : isStained ? '#D62839' : COLORS.coral,
    borderWidth: 1.5,
    borderColor: isPixel ? '#0B0F0E' : isStained ? '#161824' : isCelestial ? '#09080C' : '#FFFDF8',
    borderRadius: isPixel ? 2 : 9,
    minWidth: 17,
    paddingHorizontal: 4,
    alignItems: 'center',
  },
  navBadgeText: { color: isCelestial ? '#09080C' : '#FFF', fontSize: 9, fontWeight: '900' },
  navLabel: {
    fontSize: 10,
    fontWeight: '700',
    color: isPixel ? '#8FA398' : COLORS.muted,
    marginTop: 1,
  },
  navLabelActive: {
    color: isPixel ? '#E8D494' : isStained ? '#1B3B8C' : COLORS.coral,
    fontWeight: '900' as const,
  },
  });
}

export const styles: ReturnType<typeof buildStyles> = { ...buildStyles('glass') };
