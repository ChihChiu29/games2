import { StyleSheet } from 'react-native';
import { PlatformBridge } from './platformBridge';

export type UiTheme = 'glass' | 'darkglass' | 'relief' | 'classic' | 'sketch' | 'celestial' | 'ukiyoe' | 'stained';

export const ALL_UI_THEMES: readonly UiTheme[] = [
  'glass',
  'darkglass',
  'relief',
  'classic',
  'sketch',
  'celestial',
  'ukiyoe',
  'stained',
];

export function isDarkUiTheme(theme: UiTheme = currentUiTheme): boolean {
  return theme === 'celestial' || theme === 'darkglass';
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

const DARK_GLASS_COLORS: typeof GLASS_COLORS = {
  bg: '#060A17',
  card: 'rgba(18, 28, 52, 0.54)',
  cardSolid: '#121C34',
  glassBorder: 'rgba(195, 224, 255, 0.28)',
  glassEdge: 'rgba(105, 148, 220, 0.14)',
  dialogSurface: '#131B2F',
  peach: 'rgba(125, 160, 255, 0.18)',
  coral: '#FF7A68',
  coralDark: '#CC4E3E',
  gold: '#FFD166',
  goldDark: '#C79422',
  mint: '#4CE0B3',
  mintDark: '#249C77',
  sky: '#15223D',
  grass: '#142B2A',
  grassEdge: '#38A889',
  espresso: '#F4F7FF',
  muted: '#9AA8C7',
  border: 'rgba(186, 214, 255, 0.22)',
  borderDeep: 'rgba(130, 170, 235, 0.14)',
  track: 'rgba(255, 255, 255, 0.10)',
};

const RELIEF_COLORS: typeof GLASS_COLORS = {
  bg: '#EAE6DF',
  card: '#F3F0EA',
  cardSolid: '#F5F2EC',
  glassBorder: '#FFFFFF',
  glassEdge: '#C4BCB0',
  dialogSurface: '#F3F0EA',
  peach: '#E8DFD5',
  coral: '#8C5A3C',
  coralDark: '#5C3823',
  gold: '#A67442',
  goldDark: '#734E28',
  mint: '#4A735A',
  mintDark: '#30503D',
  sky: '#E2E6EB',
  grass: '#DDE6DE',
  grassEdge: '#8CA894',
  espresso: '#231F1D',
  muted: '#6C645C',
  border: '#CFC8BC',
  borderDeep: '#B8B0A3',
  track: '#DFD9CE',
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

const UKIYOE_COLORS: typeof GLASS_COLORS = {
  bg: '#F3E6CD',
  card: 'rgba(252, 246, 234, 0.92)',
  cardSolid: '#FCF6EA',
  glassBorder: '#1A2636',
  glassEdge: '#1A2636',
  dialogSurface: '#FCF6EA',
  peach: 'rgba(200, 62, 43, 0.12)',
  coral: '#C83E2B',
  coralDark: '#8E2618',
  gold: '#D49A2A',
  goldDark: '#946714',
  mint: '#2A6F68',
  mintDark: '#1A4B46',
  sky: '#E6EFF6',
  grass: '#E3F0EB',
  grassEdge: '#2A6F68',
  espresso: '#1A222E',
  muted: '#55606E',
  border: '#1A2636',
  borderDeep: '#1A2636',
  track: '#EAE0CA',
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
    if (saved === 'pixel') {
      // Seamlessly migrate retired 'pixel' theme to the new 'ukiyoe' woodblock theme
      applyUiTheme('ukiyoe', true);
    } else if (
      saved === 'classic' ||
      saved === 'glass' ||
      saved === 'darkglass' ||
      saved === 'relief' ||
      saved === 'sketch' ||
      saved === 'celestial' ||
      saved === 'ukiyoe' ||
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
    next !== 'darkglass' &&
    next !== 'relief' &&
    next !== 'classic' &&
    next !== 'sketch' &&
    next !== 'celestial' &&
    next !== 'ukiyoe' &&
    next !== 'stained'
  ) {
    return;
  }
  currentUiTheme = next;
  const palette =
    next === 'darkglass'
      ? DARK_GLASS_COLORS
      : next === 'relief'
        ? RELIEF_COLORS
        : next === 'classic'
          ? CLASSIC_COLORS
          : next === 'sketch'
            ? SKETCH_COLORS
            : next === 'celestial'
              ? CELESTIAL_COLORS
              : next === 'ukiyoe'
                ? UKIYOE_COLORS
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
  if (currentUiTheme === 'darkglass') {
    return rank === 1 ? '#FFD166' : rank === 2 ? '#C5D4EC' : rank === 3 ? '#F0B68A' : '#8FA3C7';
  }
  if (currentUiTheme === 'relief') {
    return rank === 1 ? '#F6EBDC' : rank === 2 ? '#F4F1EC' : rank === 3 ? '#F3E8DE' : '#F7F4EE';
  }
  if (currentUiTheme === 'celestial') {
    return rank === 1 ? '#EFE6CE' : rank === 2 ? '#D0C8B6' : rank === 3 ? '#C8B088' : '#BDB49E';
  }
  if (currentUiTheme === 'ukiyoe') {
    return rank === 1 ? '#E3B34C' : rank === 2 ? '#B8CEE0' : rank === 3 ? '#E69B84' : '#E8DEC8';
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
  const isDarkGlass = theme === 'darkglass';
  const isRelief = theme === 'relief';
  const isClassic = theme === 'classic';
  const isSketch = theme === 'sketch';
  const isCelestial = theme === 'celestial';
  const isUkiyoe = theme === 'ukiyoe';
  const isStained = theme === 'stained';
  const isDark = isCelestial || isDarkGlass;
  return StyleSheet.create({
  container: { flex: 1, backgroundColor: COLORS.bg },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: COLORS.bg },
  pad: { padding: 14, paddingBottom: 24 },
  rowBetween: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  rowCenter: { flexDirection: 'row', alignItems: 'center' },
  brandCircle: {
    width: 34,
    height: 34,
    borderRadius: isUkiyoe ? 5 : isStained ? 8 : 17,
    backgroundColor: COLORS.gold,
    borderWidth: isUkiyoe || isStained ? 2 : 1.5,
    borderColor: isUkiyoe ? '#1A2636' : isStained ? '#07070B' : '#E5A324',
    borderBottomWidth: 3,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 8,
  },
  brandTitle: {
    fontSize: 18,
    fontWeight: '900',
    color: isUkiyoe ? '#163A5F' : COLORS.espresso,
    letterSpacing: isCelestial ? 0.8 : isUkiyoe ? 0.6 : isStained ? 0.3 : -0.3,
  },
  versionPill: {
    marginLeft: 6,
    backgroundColor: isDarkGlass
      ? 'rgba(130, 170, 255, 0.14)'
      : isRelief
        ? '#E4DFD6'
        : isCelestial
          ? 'rgba(245, 233, 206, 0.12)'
          : isUkiyoe
            ? '#F6E8CC'
            : isStained
              ? '#FFF6DF'
              : '#FFFDF8',
    borderWidth: isUkiyoe || isStained ? 1.5 : 1,
    borderColor: isDarkGlass
      ? 'rgba(186, 214, 255, 0.32)'
      : isRelief
        ? '#C2BAB0'
        : isCelestial
          ? 'rgba(245, 233, 206, 0.58)'
          : isUkiyoe
            ? '#1A3B5D'
            : isStained
              ? '#161824'
              : '#E9CFAF',
    borderBottomColor: isRelief ? '#AFA699' : undefined,
    borderRightColor: isRelief ? '#BEB5A8' : undefined,
    borderRadius: isUkiyoe ? 3 : isCelestial ? 4 : isStained ? 6 : isRelief ? 16 : 10,
    paddingHorizontal: 7,
    paddingVertical: 2,
    ...(isRelief ? { backgroundColor: '#FAF8F4', borderColor: '#FFFFFF', borderBottomWidth: 2, elevation: 2 } : {}),
  },
  versionPillText: {
    fontSize: 9.5,
    fontWeight: '800',
    color: isDarkGlass ? '#C8DCFF' : isRelief ? '#6B452C' : isCelestial ? '#F5E9CE' : isUkiyoe ? '#C83E2B' : isStained ? '#1B3B8C' : '#B85D3B',
  },
  iconPill: {
    backgroundColor: isDarkGlass
      ? 'rgba(28, 40, 68, 0.78)'
      : isRelief
        ? '#F4F1EB'
        : isCelestial
          ? 'rgba(12, 11, 16, 0.86)'
          : isUkiyoe
            ? '#FAF2E1'
            : isStained
              ? '#FFFDF8'
              : '#FFFDF8',
    borderWidth: isUkiyoe || isStained ? 1.75 : 1.5,
    borderBottomWidth: isUkiyoe || isStained ? 3 : isDarkGlass ? 1.5 : 3,
    borderColor: isRelief ? '#FFFFFF' : isUkiyoe ? '#1A2636' : isStained ? '#161824' : COLORS.border,
    borderBottomColor: isRelief ? '#ABA294' : undefined,
    borderRightColor: isRelief ? '#B9B0A3' : undefined,
    borderRadius: isUkiyoe ? 4 : isCelestial ? 5 : isStained ? 8 : isRelief ? 20 : 14,
    paddingHorizontal: 9,
    paddingVertical: 5,
    marginLeft: 4,
    ...(isRelief ? { backgroundColor: '#FAF8F4', elevation: 4, shadowColor: '#7A7165', shadowOffset: { width: 1, height: 3 }, shadowOpacity: 0.28, shadowRadius: 4 } : {}),
  },
  iconPillText: {
    fontSize: 11,
    fontWeight: '800',
    color: isDarkGlass ? '#E6EFFF' : isRelief ? '#3D2B22' : isCelestial ? '#F5E9CE' : isUkiyoe ? '#1A3B5D' : isStained ? '#1B3B8C' : COLORS.coral,
  },
  card: {
    backgroundColor: COLORS.card,
    borderRadius: isUkiyoe ? 5 : isStained ? 10 : isSketch ? 12 : isCelestial ? 6 : isClassic ? 18 : 24,
    padding: 14,
    borderWidth: isStained ? 2.5 : isUkiyoe ? 2 : isSketch ? 2 : isClassic ? 1 : 1.5,
    borderColor: isStained ? '#161824' : isUkiyoe ? '#1A2636' : isSketch ? '#483D6B' : COLORS.glassBorder,
    borderTopColor: isDarkGlass ? 'rgba(232, 244, 255, 0.48)' : isStained ? '#161824' : isUkiyoe ? '#1A2636' : isSketch ? '#483D6B' : COLORS.glassBorder,
    borderBottomWidth: isStained ? 4 : isUkiyoe ? 3.5 : isSketch ? 4 : isClassic ? 2.5 : 1.5,
    borderBottomColor: isStained ? '#161824' : isUkiyoe ? '#1A2636' : isSketch ? '#483D6B' : COLORS.glassEdge,
    borderRightWidth: isStained ? 3 : isUkiyoe ? 2.5 : isSketch ? 3 : isClassic ? 1 : 1.5,
    borderRightColor: isStained ? '#161824' : isUkiyoe ? '#1A2636' : isSketch ? '#483D6B' : COLORS.glassBorder,
  },
  roomCardHighlight: {
    backgroundColor: isDarkGlass
      ? 'rgba(24, 38, 70, 0.58)'
      : isUkiyoe
        ? 'rgba(252, 246, 234, 0.94)'
        : isStained
          ? 'rgba(255, 253, 248, 0.88)'
          : isCelestial
            ? 'rgba(11, 10, 15, 0.80)'
            : isSketch
              ? '#FFFFFF'
              : isClassic
                ? '#FFFDF8'
                : 'rgba(255, 251, 246, 0.64)',
    borderColor: isDarkGlass
      ? 'rgba(196, 222, 255, 0.34)'
      : isStained
        ? '#161824'
        : isUkiyoe
          ? '#1A2636'
          : isCelestial
            ? 'rgba(245, 233, 206, 0.78)'
            : isSketch
              ? '#483D6B'
              : isClassic
                ? '#EBD8C3'
                : 'rgba(255, 255, 255, 0.90)',
    borderTopWidth: isStained ? 3.5 : isUkiyoe ? 3.5 : isSketch ? 2 : isClassic ? 1 : 1.5,
    borderTopColor: isDarkGlass
      ? 'rgba(235, 246, 255, 0.56)'
      : isStained
        ? '#1E5FD6'
        : isUkiyoe
          ? '#1A3B5D'
          : isCelestial
            ? 'rgba(245, 233, 206, 0.78)'
            : isSketch
              ? '#483D6B'
              : isClassic
                ? '#EBD8C3'
                : 'rgba(255, 255, 255, 0.90)',
    borderBottomColor: isDarkGlass
      ? 'rgba(130, 170, 235, 0.20)'
      : isStained
        ? '#161824'
        : isUkiyoe
          ? '#1A2636'
          : isCelestial
            ? 'rgba(214, 194, 145, 0.50)'
            : isSketch
              ? '#483D6B'
              : isClassic
                ? '#D6BFA4'
                : 'rgba(255, 255, 255, 0.58)',
  },
  selfCard: {
    borderColor: isDarkGlass
      ? 'rgba(255, 122, 104, 0.56)'
      : isStained
        ? '#161824'
        : isUkiyoe
          ? '#1A2636'
          : isCelestial
            ? '#F5E9CE'
            : isSketch
              ? '#483D6B'
              : isClassic
                ? COLORS.coral
                : 'rgba(240, 118, 86, 0.62)',
    borderWidth: isStained ? 2.5 : isUkiyoe ? 2 : isSketch ? 2 : 1.75,
    borderLeftWidth: isStained ? 5 : isUkiyoe ? 5 : isSketch ? 5 : 1.75,
    borderLeftColor: isDarkGlass
      ? 'rgba(255, 122, 104, 0.65)'
      : isStained
        ? '#D62839'
        : isUkiyoe
          ? '#C83E2B'
          : isCelestial
            ? '#F5E9CE'
            : isSketch
              ? '#FF7597'
              : isClassic
                ? COLORS.coral
                : 'rgba(240, 118, 86, 0.62)',
    borderBottomWidth: isStained ? 4 : isUkiyoe ? 3.5 : isSketch ? 4 : isClassic ? 3 : 1.75,
    borderBottomColor: isDarkGlass
      ? 'rgba(255, 122, 104, 0.34)'
      : isStained
        ? '#161824'
        : isUkiyoe
          ? '#1A2636'
          : isCelestial
            ? 'rgba(245, 233, 206, 0.62)'
            : isSketch
              ? '#483D6B'
              : isClassic
                ? COLORS.coralDark
                : 'rgba(240, 118, 86, 0.42)',
    backgroundColor: isDarkGlass
      ? 'rgba(38, 34, 62, 0.72)'
      : isStained
        ? 'rgba(255, 251, 246, 0.88)'
        : isUkiyoe
          ? 'rgba(253, 244, 234, 0.94)'
          : isCelestial
            ? 'rgba(14, 13, 19, 0.82)'
            : isSketch
              ? '#FFF6F9'
              : isClassic
                ? '#FFF8F3'
                : 'rgba(255, 246, 241, 0.68)',
  },
  roomTitle: { fontSize: 17, fontWeight: '900', color: COLORS.espresso, letterSpacing: isUkiyoe ? 0.4 : isCelestial ? 0.4 : -0.2 },
  sectionTitle: { fontSize: 15, fontWeight: '900', color: COLORS.espresso },
  mutedText: { fontSize: 12, color: COLORS.muted, marginTop: 4 },
  infoText: { fontSize: 12, color: isDark ? COLORS.mint : '#1F8A68', fontWeight: '700', marginTop: 6 },
  errorText: { fontSize: 12, color: isDark ? '#FF8FA3' : '#C0392B', fontWeight: '700', marginTop: 6 },
  statusChip: {
    backgroundColor: isDarkGlass
      ? 'rgba(76, 224, 179, 0.14)'
      : isRelief
        ? '#FAF8F4'
        : isUkiyoe
          ? '#E3F0EB'
          : isStained
            ? '#E3F7EC'
            : isCelestial
              ? 'rgba(169, 216, 201, 0.14)'
              : isSketch
                ? '#D9F7EC'
                : '#F4E8D8',
    borderWidth: isUkiyoe || isStained ? 1.5 : isSketch ? 1.5 : isRelief ? 1.5 : 1,
    borderColor: isDarkGlass
      ? 'rgba(76, 224, 179, 0.42)'
      : isRelief
        ? '#FFFFFF'
        : isUkiyoe
          ? '#2A6F68'
          : isStained
            ? '#161824'
            : isCelestial
              ? 'rgba(169, 216, 201, 0.56)'
              : isSketch
                ? '#483D6B'
                : '#E3D0B8',
    borderBottomWidth: isRelief ? 3 : undefined,
    borderBottomColor: isRelief ? '#AFA699' : undefined,
    borderRightWidth: isRelief ? 2 : undefined,
    borderRightColor: isRelief ? '#BDB4A7' : undefined,
    borderRadius: isUkiyoe ? 3 : isCelestial ? 4 : isStained ? 6 : isSketch ? 10 : isRelief ? 20 : 12,
    paddingHorizontal: isRelief ? 11 : 9,
    paddingVertical: isRelief ? 4 : 3,
    ...(isRelief ? { elevation: 4, shadowColor: '#7A7165', shadowOffset: { width: 1, height: 3 }, shadowOpacity: 0.28, shadowRadius: 4 } : {}),
  },
  statusChipText: {
    fontSize: 10,
    fontWeight: '800',
    color: isDarkGlass ? '#9AF0D6' : isRelief ? '#2A2522' : isUkiyoe ? '#1A4B46' : isStained ? '#0F613A' : isCelestial ? '#C4EBE0' : COLORS.espresso,
  },
  countdownText: { fontSize: 11, fontWeight: '800', color: isUkiyoe ? '#C83E2B' : isStained ? '#B86A00' : COLORS.coral },
  chip: {
    backgroundColor: isRelief ? '#FAF8F4' : COLORS.peach,
    borderWidth: isUkiyoe || isStained ? 1.5 : isSketch ? 1.5 : isRelief ? 1.5 : 1,
    borderColor: isDarkGlass
      ? 'rgba(186, 214, 255, 0.34)'
      : isRelief
        ? '#FFFFFF'
        : isUkiyoe
          ? '#C83E2B'
          : isStained
            ? '#161824'
            : isCelestial
              ? 'rgba(245, 233, 206, 0.58)'
              : isSketch
                ? '#483D6B'
                : '#F6CCB4',
    borderBottomWidth: isRelief ? 3 : undefined,
    borderBottomColor: isRelief ? '#AFA699' : undefined,
    borderRightWidth: isRelief ? 2 : undefined,
    borderRightColor: isRelief ? '#BDB4A7' : undefined,
    borderRadius: isUkiyoe ? 3 : isCelestial ? 4 : isStained ? 6 : isSketch ? 10 : isRelief ? 20 : 12,
    paddingHorizontal: isRelief ? 11 : 9,
    paddingVertical: isRelief ? 4 : 3,
    ...(isRelief ? { elevation: 4, shadowColor: '#7A7165', shadowOffset: { width: 1, height: 3 }, shadowOpacity: 0.26, shadowRadius: 4 } : {}),
  },
  chipDone: {
    backgroundColor: isRelief ? '#F6F2EA' : isDark ? 'rgba(110, 184, 142, 0.20)' : '#DFF7EA',
    borderColor: isRelief ? '#FFFFFF' : isUkiyoe ? '#2A6F68' : isStained ? '#161824' : isDark ? COLORS.mint : '#A7E2C5',
    borderBottomColor: isRelief ? '#A89F92' : undefined,
    borderRightColor: isRelief ? '#B8AFA2' : undefined,
  },
  chipText: { fontSize: 10, fontWeight: '800', color: isRelief ? '#8C5937' : isUkiyoe ? '#A62D1E' : isStained ? '#8C4E00' : COLORS.coral },
  chipTextDone: { color: isRelief ? '#226A54' : isDark ? '#9AF0C8' : '#157A5C' },
  progressTrack: {
    height: 13,
    backgroundColor: COLORS.track,
    borderRadius: isUkiyoe ? 3 : isStained ? 4 : isSketch ? 6 : 9,
    borderWidth: isUkiyoe || isStained ? 2 : 1,
    borderColor: isUkiyoe
      ? '#1A2636'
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
  progressFill: { height: 11, backgroundColor: COLORS.gold, borderRadius: isUkiyoe ? 2 : isSketch ? 5 : 8 },
  rankBadge: {
    backgroundColor: COLORS.gold,
    borderWidth: isUkiyoe || isStained ? 1.75 : isRelief ? 1.5 : 1,
    borderColor: isRelief
      ? '#FFFFFF'
      : isUkiyoe
        ? '#1A2636'
        : isStained
          ? '#07070B'
          : isCelestial
            ? 'rgba(239, 230, 206, 0.65)'
            : isSketch
              ? 'rgba(62,47,38,0.22)'
              : 'rgba(59,40,32,0.12)',
    borderBottomWidth: isUkiyoe || isStained ? 2.5 : isRelief ? 3 : isSketch ? 1.25 : 2.5,
    borderBottomColor: isRelief
      ? '#A69B8C'
      : isUkiyoe
        ? '#1A2636'
        : isStained
          ? '#07070B'
          : isCelestial
            ? 'rgba(120, 104, 72, 0.6)'
            : isSketch
              ? 'rgba(62,47,38,0.28)'
              : 'rgba(59,40,32,0.18)',
    borderRightWidth: isRelief ? 2 : undefined,
    borderRightColor: isRelief ? '#B8AEA0' : undefined,
    borderRadius: isUkiyoe ? 3 : isCelestial ? 4 : isStained ? 6 : isSketch ? 7 : isRelief ? 18 : 11,
    paddingHorizontal: isUkiyoe || isStained ? 6 : isRelief ? 9 : 8,
    paddingVertical: isRelief ? 4 : 3,
    marginRight: isUkiyoe || isStained ? 6 : 8,
    ...(isRelief ? { elevation: 4, shadowColor: '#7A7165', shadowOffset: { width: 1, height: 3 }, shadowOpacity: 0.28, shadowRadius: 4 } : {}),
  },
  rankText: { fontSize: 12, fontWeight: '900', color: isDark ? '#0B0D14' : COLORS.espresso },
  playerName: { fontSize: 14, fontWeight: '800', color: COLORS.espresso },
  scoreText: { fontSize: 15, fontWeight: '900', color: COLORS.espresso },
  boostBadge: {
    marginLeft: 5,
    backgroundColor: isRelief ? '#FAF8F4' : isDark ? 'rgba(110, 184, 142, 0.18)' : isUkiyoe ? '#E3F0EB' : '#DFF7EA',
    borderWidth: isUkiyoe || isStained ? 1.5 : isRelief ? 1.25 : 1,
    borderColor: isRelief ? '#FFFFFF' : isUkiyoe ? '#2A6F68' : isStained ? '#161824' : isDark ? COLORS.mint : '#A3DFC2',
    borderBottomWidth: isRelief ? 2.5 : undefined,
    borderBottomColor: isRelief ? '#AFA699' : undefined,
    borderRightWidth: isRelief ? 1.5 : undefined,
    borderRightColor: isRelief ? '#BDB4A7' : undefined,
    borderRadius: isUkiyoe ? 3 : isCelestial ? 4 : isStained ? 5 : isRelief ? 16 : 9,
    paddingHorizontal: isRelief ? 8 : 6,
    paddingVertical: isRelief ? 3 : 2,
    ...(isRelief ? { elevation: 3, shadowColor: '#7A7165', shadowOffset: { width: 1, height: 2 }, shadowOpacity: 0.24, shadowRadius: 3 } : {}),
  },
  boostNeg: {
    backgroundColor: isRelief ? '#F8F2EE' : isDark ? 'rgba(224, 58, 69, 0.24)' : '#FDECEC',
    borderColor: isRelief ? '#FFFFFF' : isUkiyoe ? '#C83E2B' : isStained ? '#161824' : isDark ? '#FF8FA3' : '#F5BABA',
  },
  boostText: { fontSize: 10, fontWeight: '800', color: isRelief ? '#1F6B54' : isDark ? '#9AF0C8' : isUkiyoe ? '#1A4B46' : '#157A5C' },
  boostTextNeg: { color: isDark ? '#FF9EB2' : '#C0392B' },
  streakBadge: {
    marginLeft: isStained ? 4 : 6,
    backgroundColor: isRelief ? '#FAF8F4' : isDark ? 'rgba(242, 184, 48, 0.18)' : isUkiyoe ? '#FBF0D9' : '#FFF0D6',
    borderWidth: isUkiyoe || isStained ? 1.5 : isRelief ? 1.25 : 1,
    borderColor: isRelief ? '#FFFFFF' : isUkiyoe ? '#C7932E' : isStained ? '#161824' : isDark ? 'rgba(242, 184, 48, 0.52)' : '#F3CB8C',
    borderBottomWidth: isRelief ? 2.5 : undefined,
    borderBottomColor: isRelief ? '#AFA699' : undefined,
    borderRightWidth: isRelief ? 1.5 : undefined,
    borderRightColor: isRelief ? '#BDB4A7' : undefined,
    borderRadius: isUkiyoe ? 3 : isCelestial ? 4 : isStained ? 5 : isRelief ? 16 : 10,
    paddingHorizontal: isStained ? 5 : isRelief ? 8 : 6,
    paddingVertical: isRelief ? 3 : 2,
    ...(isRelief ? { elevation: 3, shadowColor: '#7A7165', shadowOffset: { width: 1, height: 2 }, shadowOpacity: 0.24, shadowRadius: 3 } : {}),
  },
  streakText: { fontSize: 10, fontWeight: '800', color: isRelief ? '#9C4E1A' : isDark ? '#F5DFA4' : isUkiyoe ? '#946714' : '#B84A14' },
  petTapHint: { fontSize: 9, fontWeight: '800', color: isUkiyoe ? '#1A3B5D' : isStained ? '#1B3B8C' : COLORS.coral, marginTop: -2 },
  reactionPill: {
    backgroundColor: isDarkGlass
      ? 'rgba(30, 42, 72, 0.72)'
      : isRelief
        ? '#F4F1EB'
        : isUkiyoe
          ? '#FAF2E1'
          : isStained
            ? 'rgba(255, 253, 248, 0.90)'
            : isCelestial
              ? 'rgba(20, 18, 26, 0.85)'
              : isSketch
                ? '#FFFDF8'
                : isClassic
                  ? '#FFFDF8'
                  : 'rgba(255, 253, 250, 0.52)',
    borderRadius: isUkiyoe ? 4 : isStained ? 6 : isSketch ? 8 : isRelief ? 18 : 14,
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderWidth: isUkiyoe || isStained ? 1.5 : isSketch ? 1 : 1.25,
    borderColor: isDarkGlass
      ? 'rgba(186, 214, 255, 0.24)'
      : isRelief
        ? '#FFFFFF'
        : isUkiyoe
          ? '#1A2636'
          : isStained
            ? '#07070B'
            : isCelestial
              ? 'rgba(232, 217, 178, 0.34)'
              : isSketch
                ? '#D5C6B0'
                : isClassic
                  ? '#E9D6C0'
                  : 'rgba(255, 255, 255, 0.82)',
    borderBottomColor: isRelief ? '#ABA294' : undefined,
    borderRightColor: isRelief ? '#B9B0A3' : undefined,
    borderBottomWidth: isRelief ? 2.5 : undefined,
    ...(isRelief ? { backgroundColor: '#FAF8F4', elevation: 3, shadowColor: '#7A7165', shadowOffset: { width: 1, height: 2 }, shadowOpacity: 0.24, shadowRadius: 3 } : {}),
  },
  reactionPillActive: {
    backgroundColor: isDarkGlass
      ? 'rgba(255, 122, 104, 0.22)'
      : isRelief
        ? '#E4DBD1'
        : isUkiyoe
          ? 'rgba(200, 62, 43, 0.16)'
          : isStained
            ? 'rgba(214, 40, 57, 0.14)'
            : isCelestial
              ? 'rgba(245, 233, 206, 0.22)'
              : isSketch
                ? '#FBE8DA'
                : isClassic
                  ? '#FFE8D8'
                  : 'rgba(255, 224, 210, 0.82)',
    borderColor: isRelief ? '#B7ABA0' : isUkiyoe ? '#C83E2B' : isStained ? '#D62839' : COLORS.coral,
    borderBottomColor: isRelief ? '#FFFFFF' : undefined,
    borderRightColor: isRelief ? '#FFFFFF' : undefined,
  },
  reactionText: { fontSize: 11, fontWeight: '700', color: COLORS.espresso },
  reactionTextActive: { color: isUkiyoe ? '#C83E2B' : isStained ? '#D62839' : COLORS.coral, fontWeight: '800' },
  commentsBox: {
    marginTop: 8,
    backgroundColor: isDarkGlass
      ? 'rgba(16, 24, 44, 0.68)'
      : isRelief
        ? '#E4DFD6'
        : isUkiyoe
          ? '#F4EAD5'
          : isStained
            ? 'rgba(255, 253, 248, 0.80)'
            : isCelestial
              ? 'rgba(10, 9, 13, 0.78)'
              : isSketch
                ? '#FAF4E8'
                : isClassic
                  ? '#FAF3E9'
                  : 'rgba(255, 252, 248, 0.48)',
    borderWidth: isUkiyoe || isStained ? 1.75 : isRelief ? 1.5 : isSketch ? 1 : 1.25,
    borderColor: isDarkGlass
      ? 'rgba(186, 214, 255, 0.20)'
      : isRelief
        ? '#BDB5A8'
        : isUkiyoe
          ? '#1A2636'
          : isStained
            ? '#07070B'
            : isCelestial
              ? 'rgba(232, 217, 178, 0.28)'
              : isSketch
                ? '#DDD0BC'
                : isClassic
                  ? '#E9D6C0'
                  : 'rgba(255, 255, 255, 0.78)',
    borderBottomColor: isRelief ? '#FFFFFF' : undefined,
    borderRightColor: isRelief ? '#FFFFFF' : undefined,
    borderRadius: isUkiyoe ? 4 : isStained ? 8 : isSketch ? 8 : isRelief ? 12 : 16,
    padding: 9,
  },
  commentLine: { fontSize: 12, color: COLORS.espresso, lineHeight: 17 },
  commentAuthor: { fontWeight: '800', color: COLORS.espresso },
  rawStepsText: { fontSize: 10.5, color: COLORS.muted },
  actionPill: {
    backgroundColor: isRelief ? '#FAF8F4' : COLORS.peach,
    borderWidth: isUkiyoe || isStained ? 1.5 : isRelief ? 1.5 : 1,
    borderColor: isDarkGlass
      ? 'rgba(186, 214, 255, 0.30)'
      : isRelief
        ? '#FFFFFF'
        : isUkiyoe
          ? '#1A2636'
          : isStained
            ? '#07070B'
            : isCelestial
              ? 'rgba(232, 217, 178, 0.52)'
              : isSketch
                ? '#E2B79E'
                : '#F4C5AB',
    borderBottomWidth: isUkiyoe || isStained ? 2.5 : isRelief ? 3 : isDarkGlass ? 1.5 : isSketch ? 1.25 : 2.5,
    borderBottomColor: isDarkGlass
      ? 'rgba(130, 170, 235, 0.22)'
      : isRelief
        ? '#AFA699'
        : isUkiyoe
          ? '#1A2636'
          : isStained
            ? '#07070B'
            : isCelestial
              ? 'rgba(232, 217, 178, 0.52)'
              : isSketch
                ? '#D1A084'
                : '#E5A684',
    borderRightWidth: isRelief ? 2 : undefined,
    borderRightColor: isRelief ? '#BDB4A7' : undefined,
    borderRadius: isUkiyoe ? 4 : isStained ? 7 : isSketch ? 8 : isRelief ? 20 : 13,
    paddingHorizontal: isRelief ? 11 : 9,
    paddingVertical: isRelief ? 5 : 4,
    ...(isRelief ? { elevation: 4, shadowColor: '#7A7165', shadowOffset: { width: 1, height: 3 }, shadowOpacity: 0.28, shadowRadius: 4 } : {}),
  },
  actionPillDone: {
    backgroundColor: isRelief ? '#F4F0E8' : isDark ? 'rgba(110, 184, 142, 0.22)' : isUkiyoe ? '#E3F0EB' : '#DFF7EA',
    borderColor: isRelief ? '#FFFFFF' : isUkiyoe ? '#2A6F68' : isStained ? '#07070B' : isDark ? COLORS.mint : '#A3DFC2',
    borderBottomColor: isRelief ? '#A89F92' : isUkiyoe ? '#1A4B46' : isStained ? '#07070B' : isDark ? COLORS.mintDark : '#7AC8A3',
  },
  actionPillText: { fontSize: 11, fontWeight: '800', color: isDarkGlass ? '#DCE8FF' : isRelief ? '#2A2522' : isUkiyoe ? '#A62D1E' : isStained ? '#8C4E00' : COLORS.coral },
  actionPillTextDone: { color: isRelief ? '#226A54' : isDark ? '#9AF0C8' : isUkiyoe ? '#1A4B46' : '#157A5C' },
  kickPill: {
    marginLeft: 5,
    backgroundColor: isDarkGlass ? 'rgba(30, 42, 70, 0.78)' : isUkiyoe ? '#EFE3CC' : isStained ? '#F4EFE5' : isCelestial ? 'rgba(30, 28, 38, 0.86)' : '#F4ECE2',
    borderRadius: isUkiyoe ? 4 : isStained ? 6 : isSketch ? 8 : 12,
    borderWidth: isUkiyoe || isStained ? 1.5 : 0,
    borderColor: isUkiyoe ? '#1A2636' : '#161824',
    paddingHorizontal: 7,
    paddingVertical: 4,
  },
  kickPillVoted: { backgroundColor: isDark ? 'rgba(224, 58, 69, 0.28)' : '#FDECEC' },
  kickPillText: { fontSize: 11, fontWeight: '700', color: COLORS.muted },
  trackArea: { marginTop: 8 },
  grid4: { flexDirection: 'row', flexWrap: 'wrap', marginTop: 8, gap: 6 },
  petTile: {
    width: '23.3%',
    backgroundColor: isDarkGlass
      ? 'rgba(24, 34, 60, 0.74)'
      : isUkiyoe
        ? '#FAF2E1'
        : isStained
          ? 'rgba(255, 253, 248, 0.88)'
          : isCelestial
            ? 'rgba(14, 13, 20, 0.84)'
            : isSketch
              ? '#FFFDF8'
              : isClassic
                ? '#FFFDF8'
                : 'rgba(255, 253, 250, 0.56)',
    borderRadius: isUkiyoe ? 5 : isStained ? 8 : isSketch ? 10 : 18,
    padding: 6,
    alignItems: 'center',
    borderWidth: isStained ? 2.5 : isUkiyoe ? 1.75 : isSketch ? 1.5 : 1.25,
    borderColor: isDarkGlass
      ? 'rgba(186, 214, 255, 0.24)'
      : isStained
        ? '#07070B'
        : isUkiyoe
          ? '#1A2636'
          : isCelestial
            ? 'rgba(232, 217, 178, 0.40)'
            : isSketch
              ? '#483D6B'
              : isClassic
                ? '#E9D6C0'
                : 'rgba(255, 255, 255, 0.86)',
    borderBottomWidth: isStained ? 4 : isUkiyoe ? 3 : isSketch ? 3 : 1.25,
    borderBottomColor: isDarkGlass
      ? 'rgba(130, 170, 235, 0.16)'
      : isStained
        ? '#07070B'
        : isUkiyoe
          ? '#1A2636'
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
    borderRadius: isUkiyoe ? 4 : isStained ? 7 : 12,
    borderWidth: 1.5,
    borderColor: COLORS.border,
    alignItems: 'center',
    backgroundColor: COLORS.cardSolid,
  },
  messengerChip: {
    width: 64,
    marginRight: 6,
    padding: 5,
    borderRadius: isUkiyoe ? 4 : isStained ? 7 : 14,
    borderWidth: 1.5,
    borderColor: COLORS.border,
    alignItems: 'center',
    backgroundColor: isDark ? COLORS.cardSolid : isUkiyoe ? '#F5EBD7' : '#FAF3E9',
  },
  historyRow: {
    marginTop: 8,
    paddingTop: 8,
    borderTopWidth: 1,
    borderTopColor: isDarkGlass
      ? 'rgba(186, 214, 255, 0.16)'
      : isCelestial
        ? 'rgba(232, 217, 178, 0.24)'
        : isUkiyoe
          ? 'rgba(26, 59, 93, 0.22)'
          : isStained
            ? '#07070B'
            : '#EFE3D4',
  },
  eventRow: {
    width: '100%',
    backgroundColor: isDarkGlass ? 'rgba(22, 32, 58, 0.78)' : isUkiyoe ? '#F6ECD8' : isStained ? 'rgba(255, 253, 248, 0.86)' : isCelestial ? 'rgba(15, 14, 21, 0.82)' : '#FAF2E6',
    borderRadius: isUkiyoe ? 4 : isStained ? 8 : 14,
    borderWidth: isUkiyoe || isStained ? 1.75 : 1,
    borderColor: isDarkGlass ? 'rgba(186, 214, 255, 0.22)' : isUkiyoe ? '#1A2636' : isStained ? '#161824' : isCelestial ? 'rgba(245, 233, 206, 0.34)' : '#EDE0CE',
    padding: 8,
    marginTop: 8,
  },
  fieldLabel: { fontSize: 11, fontWeight: '800', color: COLORS.muted, marginTop: 10, marginBottom: 4 },
  versionRow: { marginTop: 10 },
  versionLabel: { fontSize: 13, fontWeight: '800', color: COLORS.espresso },
  shellUpdateBox: {
    marginTop: 8,
    backgroundColor: isDark ? 'rgba(232, 212, 148, 0.14)' : '#FFF5EB',
    borderRadius: isUkiyoe ? 5 : isStained ? 8 : 16,
    padding: 10,
    borderWidth: isUkiyoe || isStained ? 2 : 1.5,
    borderColor: COLORS.coral,
  },
  petTileActive: {
    borderColor: isStained ? '#F2B830' : COLORS.coral,
    borderBottomColor: isUkiyoe ? '#8E2618' : isStained ? '#07070B' : COLORS.coralDark,
    borderWidth: 2,
    backgroundColor: COLORS.peach,
  },
  tileLabel: { fontSize: 10, fontWeight: '800', color: COLORS.espresso, textAlign: 'center', marginTop: 2 },
  heartText: { fontSize: 10, fontWeight: '800', color: isUkiyoe ? '#C83E2B' : isStained ? '#D62839' : COLORS.coral, marginTop: 2 },
  primaryBtn: {
    backgroundColor: isRelief ? '#2A2522' : COLORS.coral,
    borderRadius: isUkiyoe ? 5 : isStained ? 8 : isSketch ? 12 : isRelief ? 24 : 18,
    paddingVertical: 11,
    alignItems: 'center',
    borderWidth: isStained ? 2.5 : isUkiyoe ? 2 : isSketch ? 2 : isRelief ? 1.5 : 1,
    borderColor: isRelief ? '#8C6248' : isStained ? '#07070B' : isUkiyoe ? '#1A2636' : isCelestial ? '#EFE6CE' : isSketch ? '#483D6B' : '#E3593B',
    borderBottomWidth: isUkiyoe || isStained ? 3.5 : 4,
    borderBottomColor: isRelief ? '#100D0B' : isStained ? '#07070B' : isUkiyoe ? '#1A2636' : isSketch ? '#483D6B' : COLORS.coralDark,
    borderRightWidth: isUkiyoe || isStained ? 2.5 : isRelief ? 2.5 : 1,
    borderRightColor: isRelief ? '#151210' : isStained ? '#07070B' : isUkiyoe ? '#1A2636' : isCelestial ? '#EFE6CE' : isSketch ? '#483D6B' : '#E3593B',
    ...(isRelief ? { elevation: 6, shadowColor: '#5C5248', shadowOffset: { width: 2, height: 4 }, shadowOpacity: 0.36, shadowRadius: 6 } : {}),
  },
  smallPrimaryBtn: {
    backgroundColor: isRelief ? '#2A2522' : COLORS.coral,
    borderRadius: isUkiyoe ? 4 : isStained ? 7 : isSketch ? 10 : isRelief ? 20 : 14,
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderWidth: isUkiyoe || isStained ? 1.75 : isSketch ? 1.75 : isRelief ? 1.25 : 0,
    borderColor: isRelief ? '#8C6248' : isStained ? '#07070B' : isUkiyoe ? '#1A2636' : isSketch ? '#483D6B' : COLORS.coralDark,
    borderBottomWidth: isUkiyoe || isStained ? 3 : 3,
    borderBottomColor: isRelief ? '#100D0B' : isStained ? '#07070B' : isUkiyoe ? '#1A2636' : isSketch ? '#483D6B' : COLORS.coralDark,
    ...(isRelief ? { elevation: 4, shadowColor: '#5C5248', shadowOffset: { width: 1, height: 3 }, shadowOpacity: 0.32, shadowRadius: 4 } : {}),
  },
  disabledBtn: { opacity: 0.45 },
  primaryBtnText: {
    color: isCelestial ? '#09080C' : isRelief ? '#F7F3ED' : '#FFFDF8',
    fontWeight: '900',
    fontSize: 13,
  },
  outlineBtn: {
    backgroundColor: isDarkGlass
      ? 'rgba(28, 40, 68, 0.68)'
      : isRelief
        ? '#F4F1EB'
        : isUkiyoe
          ? '#FAF2E1'
          : isStained
            ? 'rgba(255, 253, 248, 0.88)'
            : isCelestial
              ? 'rgba(16, 15, 22, 0.84)'
              : isSketch
                ? '#FFFFFF'
                : isClassic
                  ? '#FFFDF8'
                  : 'rgba(255, 253, 250, 0.62)',
    borderWidth: isStained ? 2.5 : isUkiyoe ? 1.75 : isSketch ? 1.75 : isRelief ? 1.5 : 1.25,
    borderColor: isDarkGlass
      ? 'rgba(186, 214, 255, 0.28)'
      : isRelief
        ? '#FFFFFF'
        : isStained
          ? '#07070B'
          : isUkiyoe
            ? '#1A2636'
            : isCelestial
              ? 'rgba(232, 217, 178, 0.48)'
              : isSketch
                ? '#483D6B'
                : isClassic
                  ? '#E9D6C0'
                  : 'rgba(255, 255, 255, 0.88)',
    borderBottomWidth: isStained ? 4 : isUkiyoe ? 3 : isSketch ? 3 : isRelief ? 3 : 1.25,
    borderBottomColor: isDarkGlass
      ? 'rgba(130, 170, 235, 0.18)'
      : isRelief
        ? '#BEB6A9'
        : isStained
          ? '#07070B'
          : isUkiyoe
            ? '#1A2636'
            : isCelestial
              ? 'rgba(232, 217, 178, 0.48)'
              : isSketch
                ? '#483D6B'
                : isClassic
                  ? '#E9D6C0'
                  : 'rgba(255, 255, 255, 0.88)',
    borderRightWidth: isRelief ? 2.5 : undefined,
    borderRightColor: isRelief ? '#B8AFA1' : undefined,
    borderRadius: isUkiyoe ? 5 : isStained ? 8 : isSketch ? 12 : isRelief ? 24 : 16,
    paddingVertical: 10,
    alignItems: 'center',
    ...(isRelief ? { elevation: 5, shadowColor: '#7A7165', shadowOffset: { width: 2, height: 4 }, shadowOpacity: 0.30, shadowRadius: 5 } : {}),
  },
  outlineBtnText: { color: COLORS.espresso, fontWeight: '800', fontSize: 13 },
  input: {
    borderWidth: isUkiyoe || isStained ? 1.75 : isSketch ? 1.75 : isRelief ? 1.5 : 1.25,
    borderColor: isDarkGlass
      ? 'rgba(186, 214, 255, 0.28)'
      : isRelief
        ? '#BCB4A7'
        : isUkiyoe
          ? '#1A2636'
          : isStained
            ? '#07070B'
            : isCelestial
              ? 'rgba(232, 217, 178, 0.46)'
              : isSketch
                ? '#483D6B'
                : isClassic
                  ? '#E9D6C0'
                  : 'rgba(255, 255, 255, 0.85)',
    borderBottomColor: isRelief ? '#FFFFFF' : undefined,
    borderRightColor: isRelief ? '#FFFFFF' : undefined,
    borderRadius: isUkiyoe ? 4 : isStained ? 8 : isSketch ? 10 : isRelief ? 12 : 16,
    paddingHorizontal: 12,
    paddingVertical: 9,
    backgroundColor: isDarkGlass
      ? 'rgba(14, 21, 40, 0.78)'
      : isRelief
        ? '#E3DED5'
        : isUkiyoe
          ? '#FCF6EA'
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
    backgroundColor: isDarkGlass
      ? 'rgba(18, 27, 48, 0.70)'
      : isRelief
        ? '#E3DED5'
        : isUkiyoe
          ? '#F4E8D0'
          : isStained
            ? 'rgba(255, 253, 248, 0.88)'
            : isCelestial
              ? 'rgba(11, 10, 15, 0.84)'
              : isSketch
                ? '#EEF4FF'
                : isClassic
                  ? '#EFE3D4'
                  : 'rgba(255, 250, 246, 0.44)',
    borderWidth: isStained ? 2.5 : isUkiyoe ? 2 : isSketch ? 2 : isRelief ? 1.5 : 1.25,
    borderColor: isDarkGlass
      ? 'rgba(186, 214, 255, 0.24)'
      : isRelief
        ? '#BCB4A7'
        : isStained
          ? '#07070B'
          : isUkiyoe
            ? '#1A2636'
            : isCelestial
              ? 'rgba(232, 217, 178, 0.44)'
              : isSketch
                ? '#483D6B'
                : isClassic
                  ? '#E9D6C0'
                  : 'rgba(255, 255, 255, 0.80)',
    borderBottomWidth: isStained ? 4 : isUkiyoe ? 3.5 : isSketch ? 3.5 : isRelief ? 1.5 : 1.25,
    borderBottomColor: isDarkGlass
      ? 'rgba(130, 170, 235, 0.16)'
      : isRelief
        ? '#FFFFFF'
        : isStained
          ? '#07070B'
          : isUkiyoe
            ? '#1A2636'
            : isCelestial
              ? 'rgba(232, 217, 178, 0.44)'
              : isSketch
                ? '#483D6B'
                : isClassic
                  ? '#E9D6C0'
                  : 'rgba(255, 255, 255, 0.80)',
    borderRightColor: isRelief ? '#FFFFFF' : undefined,
    margin: 12,
    marginBottom: 4,
    borderRadius: isUkiyoe ? 5 : isStained ? 8 : isSketch ? 12 : isRelief ? 22 : 20,
    padding: 4,
  },
  subTabBtn: { flex: 1, paddingVertical: 8, borderRadius: isUkiyoe ? 3 : isStained ? 6 : isSketch ? 8 : isRelief ? 18 : 15, alignItems: 'center' },
  subTabActive: {
    backgroundColor: isRelief ? '#FAF8F4' : isUkiyoe ? '#1A3B5D' : isStained ? '#1E5FD6' : isSketch ? '#FDE46B' : COLORS.coral,
    borderWidth: isUkiyoe || isStained ? 1.5 : isSketch ? 1.5 : isRelief ? 1.5 : 0,
    borderColor: isRelief ? '#FFFFFF' : isUkiyoe ? '#D49A2A' : isStained ? '#07070B' : isSketch ? '#483D6B' : 'transparent',
    borderBottomWidth: isUkiyoe || isStained ? 2.5 : isSketch ? 2.5 : isRelief ? 3 : 2,
    borderBottomColor: isRelief ? '#AFA699' : isUkiyoe ? '#10253B' : isStained ? '#07070B' : isSketch ? '#483D6B' : COLORS.coralDark,
    borderRightColor: isRelief ? '#BDB4A7' : undefined,
    ...(isRelief ? { elevation: 4, shadowColor: '#7A7165', shadowOffset: { width: 1, height: 3 }, shadowOpacity: 0.28, shadowRadius: 4 } : {}),
  },
  subTabText: { fontSize: 13, fontWeight: '800', color: COLORS.espresso },
  subTabTextActive: { color: isRelief ? '#231F1D' : isCelestial ? '#09080C' : isSketch ? '#352C52' : '#FAF3E3' },
  postBody: { fontSize: 14, color: COLORS.espresso, marginTop: 8, lineHeight: 20 },
  bottomBar: {
    flexDirection: 'row' as const,
    backgroundColor: isDarkGlass
      ? 'rgba(12, 20, 40, 0.78)'
      : isRelief
        ? '#F2EFE9'
        : isUkiyoe
          ? 'rgba(22, 46, 74, 0.96)'
          : isStained
            ? 'rgba(255, 252, 246, 0.94)'
            : isCelestial
              ? 'rgba(9, 8, 13, 0.92)'
              : isSketch
                ? '#FFFFFF'
                : isClassic
                  ? '#FFFDF8'
                  : 'rgba(255, 251, 248, 0.72)',
    borderWidth: isStained ? 3 : isUkiyoe ? 2 : isSketch ? 2 : isRelief ? 1.75 : isClassic ? 0 : 1.5,
    borderTopWidth: isStained ? 3 : isUkiyoe ? 2.5 : isSketch ? 2 : isRelief ? 2 : 1.5,
    borderBottomWidth: isStained ? 4 : isUkiyoe ? 3.5 : isSketch ? 4 : isRelief ? 3.5 : isClassic ? 0 : 1.5,
    borderColor: isDarkGlass
      ? 'rgba(196, 224, 255, 0.30)'
      : isRelief
        ? '#FFFFFF'
        : isStained
          ? '#07070B'
          : isUkiyoe
            ? '#D49A2A'
            : isCelestial
              ? 'rgba(232, 217, 178, 0.52)'
              : isSketch
                ? '#483D6B'
                : isClassic
                  ? '#E9D6C0'
                  : 'rgba(255, 255, 255, 0.90)',
    borderTopColor: isDarkGlass ? 'rgba(232, 244, 255, 0.46)' : undefined,
    borderBottomColor: isDarkGlass
      ? 'rgba(130, 170, 235, 0.18)'
      : isRelief
        ? '#BEB6A9'
        : isStained
          ? '#07070B'
          : isUkiyoe
            ? '#0E1F33'
            : isCelestial
              ? 'rgba(232, 217, 178, 0.38)'
              : isSketch
                ? '#483D6B'
                : isClassic
                  ? '#E9D6C0'
                  : 'rgba(255, 255, 255, 0.90)',
    borderRightColor: isRelief ? '#C8C0B4' : undefined,
    borderRadius: isUkiyoe ? 6 : isStained ? 10 : isSketch ? 14 : isRelief ? 16 : isClassic ? 0 : 26,
    marginHorizontal: isUkiyoe ? 8 : isStained ? 8 : isSketch ? 10 : isRelief ? 10 : isClassic ? 0 : 10,
    marginBottom: isUkiyoe ? 8 : isStained ? 8 : isSketch ? 8 : isRelief ? 8 : isClassic ? 0 : 8,
    marginTop: isClassic ? 0 : 2,
    paddingHorizontal: 6,
    paddingVertical: 6,
    gap: 4,
  },
  navItem: {
    flex: 1,
    alignItems: 'center',
    paddingVertical: 4,
    borderRadius: isUkiyoe ? 4 : isStained ? 7 : isSketch ? 10 : isRelief ? 20 : 18,
    borderWidth: isUkiyoe || isStained ? 1.5 : isSketch ? 1.5 : isRelief ? 1.5 : 1.25,
    borderColor: 'transparent',
  },
  navItemActive: {
    backgroundColor: isDarkGlass
      ? 'rgba(255, 122, 104, 0.22)'
      : isRelief
        ? '#FAF8F4'
        : isUkiyoe
          ? '#C83E2B'
          : isStained
            ? 'rgba(30, 95, 214, 0.16)'
            : isCelestial
              ? 'rgba(245, 233, 206, 0.18)'
              : isSketch
                ? '#FDE97A'
                : 'rgba(235, 94, 64, 0.16)',
    borderColor: isDarkGlass
      ? 'rgba(255, 150, 134, 0.48)'
      : isRelief
        ? '#FFFFFF'
        : isUkiyoe
          ? '#E3B34C'
          : isStained
            ? '#161824'
            : isCelestial
              ? 'rgba(245, 233, 206, 0.72)'
              : isSketch
                ? '#483D6B'
                : 'rgba(255, 255, 255, 0.88)',
    borderBottomWidth: isUkiyoe || isStained ? 2.5 : isSketch ? 2.5 : isRelief ? 3 : 1.25,
    borderBottomColor: isDarkGlass
      ? 'rgba(255, 150, 134, 0.34)'
      : isRelief
        ? '#AFA699'
        : isUkiyoe
          ? '#8E2618'
          : isStained
            ? '#161824'
            : isCelestial
              ? 'rgba(245, 233, 206, 0.72)'
              : isSketch
                ? '#483D6B'
                : 'rgba(255, 255, 255, 0.88)',
    borderRightColor: isRelief ? '#BDB4A7' : undefined,
    ...(isRelief ? { elevation: 4, shadowColor: '#7A7165', shadowOffset: { width: 1, height: 3 }, shadowOpacity: 0.30, shadowRadius: 4 } : {}),
  },
  navBadge: {
    position: 'absolute',
    top: -4,
    right: -12,
    backgroundColor: isUkiyoe ? '#E3B34C' : isStained ? '#D62839' : COLORS.coral,
    borderWidth: 1.5,
    borderColor: isDarkGlass ? '#0C1224' : isUkiyoe ? '#162E4A' : isStained ? '#161824' : isCelestial ? '#09080C' : '#FFFDF8',
    borderRadius: isUkiyoe ? 3 : 9,
    minWidth: 17,
    paddingHorizontal: 4,
    alignItems: 'center',
  },
  navBadgeText: { color: isCelestial || isUkiyoe ? '#162231' : '#FFF', fontSize: 9, fontWeight: '900' },
  navLabel: {
    fontSize: 10,
    fontWeight: '700',
    color: isUkiyoe ? '#CBD8E6' : COLORS.muted,
    marginTop: 1,
  },
  navLabelActive: {
    color: isUkiyoe ? '#FAF3E3' : isStained ? '#1B3B8C' : COLORS.coral,
    fontWeight: '900' as const,
  },
  });
}

export const styles: ReturnType<typeof buildStyles> = { ...buildStyles('glass') };
