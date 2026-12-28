import { StyleSheet } from 'react-native';
import { PlatformBridge } from './platformBridge';

export type UiTheme = 'glass' | 'classic' | 'sketch';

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
  bg: '#F8F2E4',
  card: 'rgba(255, 253, 247, 0.80)',
  cardSolid: '#FFFDF7',
  glassBorder: 'rgba(138, 114, 94, 0.42)',
  glassEdge: 'rgba(138, 114, 94, 0.50)',
  dialogSurface: '#FFFDF7',
  peach: 'rgba(255, 232, 214, 0.78)',
  coral: '#D96B52',
  coralDark: '#B24F3A',
  gold: '#EFC464',
  goldDark: '#C99B3A',
  mint: '#6AA887',
  mintDark: '#4B8265',
  sky: '#E0EFF6',
  grass: '#E3EFCF',
  grassEdge: '#A3C482',
  espresso: '#4A382E',
  muted: '#847063',
  border: 'rgba(138, 114, 94, 0.38)',
  borderDeep: 'rgba(138, 114, 94, 0.52)',
  track: 'rgba(235, 224, 206, 0.72)',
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
    if (saved === 'classic' || saved === 'glass' || saved === 'sketch') {
      applyUiTheme(saved, false);
    }
  } catch {
    // ignore storage read error, keep default 'glass'
  }
  return currentUiTheme;
}

export function applyUiTheme(next: UiTheme, persist = true): void {
  if (next !== 'glass' && next !== 'classic' && next !== 'sketch') return;
  currentUiTheme = next;
  const palette =
    next === 'classic'
      ? CLASSIC_COLORS
      : next === 'sketch'
        ? SKETCH_COLORS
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

export const rankBadgeBg = (rank: number) =>
  rank === 1 ? '#FFD166' : rank === 2 ? '#DCE2EA' : rank === 3 ? '#F2C29B' : '#EFE6DE';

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
  return StyleSheet.create({
  container: { flex: 1, backgroundColor: COLORS.bg },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: COLORS.bg },
  pad: { padding: 14, paddingBottom: 24 },
  rowBetween: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  rowCenter: { flexDirection: 'row', alignItems: 'center' },
  brandCircle: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: COLORS.gold,
    borderWidth: 1.5,
    borderColor: '#E5A324',
    borderBottomWidth: 3,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 8,
  },
  brandTitle: { fontSize: 18, fontWeight: '900', color: COLORS.espresso, letterSpacing: -0.3 },
  versionPill: {
    marginLeft: 6,
    backgroundColor: '#FFFDF8',
    borderWidth: 1,
    borderColor: '#E9CFAF',
    borderRadius: 10,
    paddingHorizontal: 6,
    paddingVertical: 2,
  },
  versionPillText: { fontSize: 9.5, fontWeight: '800', color: '#B85D3B' },
  iconPill: {
    backgroundColor: '#FFFDF8',
    borderWidth: 1.5,
    borderBottomWidth: 3,
    borderColor: COLORS.border,
    borderRadius: 14,
    paddingHorizontal: 8,
    paddingVertical: 5,
    marginLeft: 4,
  },
  iconPillText: { fontSize: 11, fontWeight: '800', color: COLORS.coral },
  card: {
    backgroundColor: COLORS.card,
    borderRadius: isSketch ? 16 : isClassic ? 18 : 24,
    padding: 14,
    borderWidth: isSketch ? 1.25 : isClassic ? 1 : 1.5,
    borderStyle: isSketch ? ('dashed' as const) : ('solid' as const),
    borderColor: COLORS.glassBorder,
    borderBottomWidth: isSketch ? 1.5 : isClassic ? 2.5 : 1.5,
    borderBottomColor: COLORS.glassEdge,
  },
  roomCardHighlight: {
    backgroundColor: isSketch ? 'rgba(255, 250, 236, 0.84)' : isClassic ? '#FFFDF8' : 'rgba(255, 251, 246, 0.64)',
    borderColor: isSketch ? 'rgba(155, 126, 98, 0.48)' : isClassic ? '#EBD8C3' : 'rgba(255, 255, 255, 0.90)',
    borderBottomColor: isSketch ? 'rgba(155, 126, 98, 0.56)' : isClassic ? '#D6BFA4' : 'rgba(255, 255, 255, 0.58)',
  },
  selfCard: {
    borderColor: isSketch ? 'rgba(217, 107, 82, 0.58)' : isClassic ? COLORS.coral : 'rgba(240, 118, 86, 0.62)',
    borderWidth: isSketch ? 1.5 : 1.75,
    borderStyle: isSketch ? ('dashed' as const) : ('solid' as const),
    borderBottomWidth: isSketch ? 1.75 : isClassic ? 3 : 1.75,
    borderBottomColor: isSketch ? 'rgba(178, 79, 58, 0.62)' : isClassic ? COLORS.coralDark : 'rgba(240, 118, 86, 0.42)',
    backgroundColor: isSketch ? 'rgba(255, 244, 236, 0.86)' : isClassic ? '#FFF8F3' : 'rgba(255, 246, 241, 0.68)',
  },
  roomTitle: { fontSize: 17, fontWeight: '900', color: COLORS.espresso, letterSpacing: -0.2 },
  sectionTitle: { fontSize: 15, fontWeight: '900', color: COLORS.espresso },
  mutedText: { fontSize: 12, color: COLORS.muted, marginTop: 4 },
  infoText: { fontSize: 12, color: '#1F8A68', fontWeight: '700', marginTop: 6 },
  errorText: { fontSize: 12, color: '#C0392B', fontWeight: '700', marginTop: 6 },
  statusChip: {
    backgroundColor: '#F4E8D8',
    borderWidth: 1,
    borderColor: '#E3D0B8',
    borderRadius: 12,
    paddingHorizontal: 9,
    paddingVertical: 3,
  },
  statusChipText: { fontSize: 10, fontWeight: '800', color: COLORS.espresso },
  countdownText: { fontSize: 11, fontWeight: '800', color: COLORS.coral },
  chip: {
    backgroundColor: COLORS.peach,
    borderWidth: 1,
    borderColor: '#F6CCB4',
    borderRadius: 12,
    paddingHorizontal: 9,
    paddingVertical: 3,
  },
  chipDone: { backgroundColor: '#DFF7EA', borderColor: '#A7E2C5' },
  chipText: { fontSize: 10, fontWeight: '800', color: COLORS.coral },
  chipTextDone: { color: '#157A5C' },
  progressTrack: {
    height: 13,
    backgroundColor: COLORS.track,
    borderRadius: 9,
    borderWidth: 1,
    borderColor: '#E2D2BF',
    overflow: 'hidden',
    marginTop: 8,
  },
  progressFill: { height: 11, backgroundColor: COLORS.gold, borderRadius: 8 },
  rankBadge: {
    backgroundColor: COLORS.gold,
    borderWidth: 1,
    borderColor: 'rgba(59,40,32,0.12)',
    borderBottomWidth: 2.5,
    borderBottomColor: 'rgba(59,40,32,0.18)',
    borderRadius: 11,
    paddingHorizontal: 8,
    paddingVertical: 3,
    marginRight: 8,
  },
  rankText: { fontSize: 12, fontWeight: '900', color: COLORS.espresso },
  playerName: { fontSize: 14, fontWeight: '800', color: COLORS.espresso },
  scoreText: { fontSize: 15, fontWeight: '900', color: COLORS.espresso },
  boostBadge: {
    marginLeft: 5,
    backgroundColor: '#DFF7EA',
    borderWidth: 1,
    borderColor: '#A3DFC2',
    borderRadius: 9,
    paddingHorizontal: 6,
    paddingVertical: 2,
  },
  boostNeg: { backgroundColor: '#FDECEC', borderColor: '#F5BABA' },
  boostText: { fontSize: 10, fontWeight: '800', color: '#157A5C' },
  boostTextNeg: { color: '#C0392B' },
  streakBadge: {
    marginLeft: 6,
    backgroundColor: '#FFF0D6',
    borderWidth: 1,
    borderColor: '#F3CB8C',
    borderRadius: 10,
    paddingHorizontal: 6,
    paddingVertical: 2,
  },
  streakText: { fontSize: 10, fontWeight: '800', color: '#D45A1F' },
  petTapHint: { fontSize: 9, fontWeight: '800', color: COLORS.coral, marginTop: -2 },
  reactionPill: {
    backgroundColor: isSketch ? 'rgba(255, 250, 238, 0.86)' : isClassic ? '#FFFDF8' : 'rgba(255, 253, 250, 0.52)',
    borderRadius: 14,
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderWidth: 1.25,
    borderStyle: isSketch ? ('dashed' as const) : ('solid' as const),
    borderColor: isSketch ? 'rgba(138, 114, 94, 0.40)' : isClassic ? '#E9D6C0' : 'rgba(255, 255, 255, 0.82)',
  },
  reactionPillActive: {
    backgroundColor: isSketch ? 'rgba(255, 224, 210, 0.88)' : isClassic ? '#FFE8D8' : 'rgba(255, 224, 210, 0.82)',
    borderColor: COLORS.coral,
  },
  reactionText: { fontSize: 11, fontWeight: '700', color: COLORS.espresso },
  reactionTextActive: { color: COLORS.coral, fontWeight: '800' },
  commentsBox: {
    marginTop: 8,
    backgroundColor: isSketch ? 'rgba(255, 251, 242, 0.78)' : isClassic ? '#FAF3E9' : 'rgba(255, 252, 248, 0.48)',
    borderWidth: 1.25,
    borderStyle: isSketch ? ('dashed' as const) : ('solid' as const),
    borderColor: isSketch ? 'rgba(138, 114, 94, 0.36)' : isClassic ? '#E9D6C0' : 'rgba(255, 255, 255, 0.78)',
    borderRadius: 16,
    padding: 9,
  },
  commentLine: { fontSize: 12, color: COLORS.espresso, lineHeight: 17 },
  commentAuthor: { fontWeight: '800', color: COLORS.espresso },
  rawStepsText: { fontSize: 10.5, color: COLORS.muted },
  actionPill: {
    backgroundColor: COLORS.peach,
    borderWidth: 1,
    borderColor: '#F4C5AB',
    borderBottomWidth: 2.5,
    borderBottomColor: '#E5A684',
    borderRadius: 13,
    paddingHorizontal: 9,
    paddingVertical: 4,
  },
  actionPillDone: { backgroundColor: '#DFF7EA', borderColor: '#A3DFC2', borderBottomColor: '#7AC8A3' },
  actionPillText: { fontSize: 11, fontWeight: '800', color: COLORS.coral },
  actionPillTextDone: { color: '#157A5C' },
  kickPill: { marginLeft: 5, backgroundColor: '#F4ECE2', borderRadius: 12, paddingHorizontal: 7, paddingVertical: 4 },
  kickPillVoted: { backgroundColor: '#FDECEC' },
  kickPillText: { fontSize: 11, fontWeight: '700', color: COLORS.muted },
  trackArea: { marginTop: 8 },
  grid4: { flexDirection: 'row', flexWrap: 'wrap', marginTop: 8, gap: 6 },
  petTile: {
    width: '23.3%',
    backgroundColor: isSketch ? 'rgba(255, 252, 244, 0.84)' : isClassic ? '#FFFDF8' : 'rgba(255, 253, 250, 0.56)',
    borderRadius: isSketch ? 14 : 18,
    padding: 6,
    alignItems: 'center',
    borderWidth: 1.25,
    borderStyle: isSketch ? ('dashed' as const) : ('solid' as const),
    borderColor: isSketch ? 'rgba(138, 114, 94, 0.42)' : isClassic ? '#E9D6C0' : 'rgba(255, 255, 255, 0.86)',
  },
  attachThumb: { marginRight: 8, padding: 4, borderRadius: 12, borderWidth: 1.5, borderColor: COLORS.border, alignItems: 'center', backgroundColor: '#FFFDF8' },
  messengerChip: { width: 64, marginRight: 6, padding: 5, borderRadius: 14, borderWidth: 1.5, borderColor: COLORS.border, alignItems: 'center', backgroundColor: '#FAF3E9' },
  historyRow: { marginTop: 8, paddingTop: 8, borderTopWidth: 1, borderTopColor: '#EFE3D4' },
  eventRow: { width: '100%', backgroundColor: '#FAF2E6', borderRadius: 14, borderWidth: 1, borderColor: '#EDE0CE', padding: 8, marginTop: 8 },
  fieldLabel: { fontSize: 11, fontWeight: '800', color: COLORS.muted, marginTop: 10, marginBottom: 4 },
  versionRow: { marginTop: 10 },
  versionLabel: { fontSize: 13, fontWeight: '800', color: COLORS.espresso },
  shellUpdateBox: { marginTop: 8, backgroundColor: '#FFF5EB', borderRadius: 16, padding: 10, borderWidth: 1.5, borderColor: COLORS.coral },
  petTileActive: { borderColor: COLORS.coral, borderBottomColor: COLORS.coralDark, borderWidth: 2, backgroundColor: COLORS.peach },
  tileLabel: { fontSize: 10, fontWeight: '800', color: COLORS.espresso, textAlign: 'center', marginTop: 2 },
  heartText: { fontSize: 10, fontWeight: '800', color: COLORS.coral, marginTop: 2 },
  primaryBtn: {
    backgroundColor: COLORS.coral,
    borderRadius: 18,
    paddingVertical: 11,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#E3593B',
    borderBottomWidth: 4,
    borderBottomColor: COLORS.coralDark,
  },
  smallPrimaryBtn: {
    backgroundColor: COLORS.coral,
    borderRadius: 14,
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderBottomWidth: 3,
    borderBottomColor: COLORS.coralDark,
  },
  disabledBtn: { opacity: 0.45 },
  primaryBtnText: { color: '#FFF', fontWeight: '900', fontSize: 13 },
  outlineBtn: {
    backgroundColor: isSketch ? 'rgba(255, 253, 247, 0.85)' : isClassic ? '#FFFDF8' : 'rgba(255, 253, 250, 0.62)',
    borderWidth: 1.25,
    borderStyle: isSketch ? ('dashed' as const) : ('solid' as const),
    borderColor: isSketch ? 'rgba(138, 114, 94, 0.45)' : isClassic ? '#E9D6C0' : 'rgba(255, 255, 255, 0.88)',
    borderRadius: 16,
    paddingVertical: 10,
    alignItems: 'center',
  },
  outlineBtnText: { color: COLORS.espresso, fontWeight: '800', fontSize: 13 },
  input: {
    borderWidth: 1.25,
    borderColor: isSketch ? 'rgba(138, 114, 94, 0.42)' : isClassic ? '#E9D6C0' : 'rgba(255, 255, 255, 0.85)',
    borderRadius: 16,
    paddingHorizontal: 12,
    paddingVertical: 9,
    backgroundColor: isSketch ? 'rgba(255, 253, 248, 0.90)' : isClassic ? '#FFFDF8' : 'rgba(255, 253, 250, 0.68)',
    color: COLORS.espresso,
  },
  subTabRow: {
    flexDirection: 'row',
    backgroundColor: isSketch ? 'rgba(255, 252, 245, 0.72)' : isClassic ? '#EFE3D4' : 'rgba(255, 250, 246, 0.44)',
    borderWidth: 1.25,
    borderStyle: isSketch ? ('dashed' as const) : ('solid' as const),
    borderColor: isSketch ? 'rgba(138, 114, 94, 0.38)' : isClassic ? '#E9D6C0' : 'rgba(255, 255, 255, 0.80)',
    margin: 12,
    marginBottom: 4,
    borderRadius: 20,
    padding: 4,
  },
  subTabBtn: { flex: 1, paddingVertical: 8, borderRadius: 15, alignItems: 'center' },
  subTabActive: {
    backgroundColor: COLORS.coral,
    borderBottomWidth: 2,
    borderBottomColor: COLORS.coralDark,
  },
  subTabText: { fontSize: 13, fontWeight: '800', color: COLORS.espresso },
  subTabTextActive: { color: '#FFF' },
  postBody: { fontSize: 14, color: COLORS.espresso, marginTop: 8, lineHeight: 20 },
  bottomBar: {
    flexDirection: 'row' as const,
    backgroundColor: isSketch ? 'rgba(255, 252, 245, 0.88)' : isClassic ? '#FFFDF8' : 'rgba(255, 251, 248, 0.72)',
    borderWidth: isSketch ? 1.25 : isClassic ? 0 : 1.5,
    borderTopWidth: isSketch ? 1.25 : isClassic ? 1.5 : 1.5,
    borderStyle: isSketch ? ('dashed' as const) : ('solid' as const),
    borderColor: isSketch ? 'rgba(138, 114, 94, 0.42)' : isClassic ? '#E9D6C0' : 'rgba(255, 255, 255, 0.90)',
    borderRadius: isSketch ? 18 : isClassic ? 0 : 26,
    marginHorizontal: isSketch ? 10 : isClassic ? 0 : 10,
    marginBottom: isSketch ? 8 : isClassic ? 0 : 8,
    marginTop: isClassic ? 0 : 2,
    paddingHorizontal: 6,
    paddingVertical: 6,
    gap: 4,
  },
  navItem: {
    flex: 1,
    alignItems: 'center',
    paddingVertical: 4,
    borderRadius: 18,
    borderWidth: 1.25,
    borderColor: 'transparent',
  },
  navItemActive: {
    backgroundColor: 'rgba(235, 94, 64, 0.16)',
    borderColor: 'rgba(255, 255, 255, 0.88)',
  },
  navBadge: {
    position: 'absolute',
    top: -4,
    right: -12,
    backgroundColor: COLORS.coral,
    borderWidth: 1.5,
    borderColor: '#FFFDF8',
    borderRadius: 9,
    minWidth: 17,
    paddingHorizontal: 4,
    alignItems: 'center',
  },
  navBadgeText: { color: '#FFF', fontSize: 9, fontWeight: '900' },
  navLabel: { fontSize: 10, fontWeight: '700', color: COLORS.muted, marginTop: 1 },
  navLabelActive: { color: COLORS.coral, fontWeight: '900' as const },
  });
}

export const styles: ReturnType<typeof buildStyles> = { ...buildStyles('glass') };
