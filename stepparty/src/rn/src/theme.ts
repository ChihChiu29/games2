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
    borderRadius: isSketch ? 12 : isClassic ? 18 : 24,
    padding: 14,
    borderWidth: isSketch ? 2 : isClassic ? 1 : 1.5,
    borderColor: isSketch ? '#483D6B' : COLORS.glassBorder,
    borderBottomWidth: isSketch ? 4 : isClassic ? 2.5 : 1.5,
    borderBottomColor: isSketch ? '#483D6B' : COLORS.glassEdge,
    borderRightWidth: isSketch ? 3 : isClassic ? 1 : 1.5,
    borderRightColor: isSketch ? '#483D6B' : COLORS.glassBorder,
  },
  roomCardHighlight: {
    backgroundColor: isSketch ? '#FFFFFF' : isClassic ? '#FFFDF8' : 'rgba(255, 251, 246, 0.64)',
    borderColor: isSketch ? '#483D6B' : isClassic ? '#EBD8C3' : 'rgba(255, 255, 255, 0.90)',
    borderTopWidth: isSketch ? 2 : isClassic ? 1 : 1.5,
    borderTopColor: isSketch ? '#483D6B' : isClassic ? '#EBD8C3' : 'rgba(255, 255, 255, 0.90)',
    borderBottomColor: isSketch ? '#483D6B' : isClassic ? '#D6BFA4' : 'rgba(255, 255, 255, 0.58)',
  },
  selfCard: {
    borderColor: isSketch ? '#483D6B' : isClassic ? COLORS.coral : 'rgba(240, 118, 86, 0.62)',
    borderWidth: isSketch ? 2 : isClassic ? 1.75 : 1.75,
    borderLeftWidth: isSketch ? 5 : isClassic ? 1.75 : 1.75,
    borderLeftColor: isSketch ? '#FF7597' : isClassic ? COLORS.coral : 'rgba(240, 118, 86, 0.62)',
    borderBottomWidth: isSketch ? 4 : isClassic ? 3 : 1.75,
    borderBottomColor: isSketch ? '#483D6B' : isClassic ? COLORS.coralDark : 'rgba(240, 118, 86, 0.42)',
    backgroundColor: isSketch ? '#FFF6F9' : isClassic ? '#FFF8F3' : 'rgba(255, 246, 241, 0.68)',
  },
  roomTitle: { fontSize: 17, fontWeight: '900', color: COLORS.espresso, letterSpacing: -0.2 },
  sectionTitle: { fontSize: 15, fontWeight: '900', color: COLORS.espresso },
  mutedText: { fontSize: 12, color: COLORS.muted, marginTop: 4 },
  infoText: { fontSize: 12, color: '#1F8A68', fontWeight: '700', marginTop: 6 },
  errorText: { fontSize: 12, color: '#C0392B', fontWeight: '700', marginTop: 6 },
  statusChip: {
    backgroundColor: isSketch ? '#D9F7EC' : '#F4E8D8',
    borderWidth: isSketch ? 1.5 : 1,
    borderColor: isSketch ? '#483D6B' : '#E3D0B8',
    borderRadius: isSketch ? 10 : 12,
    paddingHorizontal: 9,
    paddingVertical: 3,
  },
  statusChipText: { fontSize: 10, fontWeight: '800', color: COLORS.espresso },
  countdownText: { fontSize: 11, fontWeight: '800', color: COLORS.coral },
  chip: {
    backgroundColor: COLORS.peach,
    borderWidth: isSketch ? 1.5 : 1,
    borderColor: isSketch ? '#483D6B' : '#F6CCB4',
    borderRadius: isSketch ? 10 : 12,
    paddingHorizontal: 9,
    paddingVertical: 3,
  },
  chipDone: { backgroundColor: '#DFF7EA', borderColor: '#A7E2C5' },
  chipText: { fontSize: 10, fontWeight: '800', color: COLORS.coral },
  chipTextDone: { color: '#157A5C' },
  progressTrack: {
    height: 13,
    backgroundColor: COLORS.track,
    borderRadius: isSketch ? 6 : 9,
    borderWidth: 1,
    borderColor: isSketch ? '#CBBBA4' : '#E2D2BF',
    overflow: 'hidden',
    marginTop: 8,
  },
  progressFill: { height: 11, backgroundColor: COLORS.gold, borderRadius: isSketch ? 5 : 8 },
  rankBadge: {
    backgroundColor: COLORS.gold,
    borderWidth: 1,
    borderColor: isSketch ? 'rgba(62,47,38,0.22)' : 'rgba(59,40,32,0.12)',
    borderBottomWidth: isSketch ? 1.25 : 2.5,
    borderBottomColor: isSketch ? 'rgba(62,47,38,0.28)' : 'rgba(59,40,32,0.18)',
    borderRadius: isSketch ? 7 : 11,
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
    backgroundColor: isSketch ? '#FFFDF8' : isClassic ? '#FFFDF8' : 'rgba(255, 253, 250, 0.52)',
    borderRadius: isSketch ? 8 : 14,
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderWidth: isSketch ? 1 : 1.25,
    borderColor: isSketch ? '#D5C6B0' : isClassic ? '#E9D6C0' : 'rgba(255, 255, 255, 0.82)',
  },
  reactionPillActive: {
    backgroundColor: isSketch ? '#FBE8DA' : isClassic ? '#FFE8D8' : 'rgba(255, 224, 210, 0.82)',
    borderColor: COLORS.coral,
  },
  reactionText: { fontSize: 11, fontWeight: '700', color: COLORS.espresso },
  reactionTextActive: { color: COLORS.coral, fontWeight: '800' },
  commentsBox: {
    marginTop: 8,
    backgroundColor: isSketch ? '#FAF4E8' : isClassic ? '#FAF3E9' : 'rgba(255, 252, 248, 0.48)',
    borderWidth: isSketch ? 1 : 1.25,
    borderColor: isSketch ? '#DDD0BC' : isClassic ? '#E9D6C0' : 'rgba(255, 255, 255, 0.78)',
    borderRadius: isSketch ? 8 : 16,
    padding: 9,
  },
  commentLine: { fontSize: 12, color: COLORS.espresso, lineHeight: 17 },
  commentAuthor: { fontWeight: '800', color: COLORS.espresso },
  rawStepsText: { fontSize: 10.5, color: COLORS.muted },
  actionPill: {
    backgroundColor: COLORS.peach,
    borderWidth: 1,
    borderColor: isSketch ? '#E2B79E' : '#F4C5AB',
    borderBottomWidth: isSketch ? 1.25 : 2.5,
    borderBottomColor: isSketch ? '#D1A084' : '#E5A684',
    borderRadius: isSketch ? 8 : 13,
    paddingHorizontal: 9,
    paddingVertical: 4,
  },
  actionPillDone: { backgroundColor: '#DFF7EA', borderColor: '#A3DFC2', borderBottomColor: '#7AC8A3' },
  actionPillText: { fontSize: 11, fontWeight: '800', color: COLORS.coral },
  actionPillTextDone: { color: '#157A5C' },
  kickPill: { marginLeft: 5, backgroundColor: '#F4ECE2', borderRadius: isSketch ? 8 : 12, paddingHorizontal: 7, paddingVertical: 4 },
  kickPillVoted: { backgroundColor: '#FDECEC' },
  kickPillText: { fontSize: 11, fontWeight: '700', color: COLORS.muted },
  trackArea: { marginTop: 8 },
  grid4: { flexDirection: 'row', flexWrap: 'wrap', marginTop: 8, gap: 6 },
  petTile: {
    width: '23.3%',
    backgroundColor: isSketch ? '#FFFDF8' : isClassic ? '#FFFDF8' : 'rgba(255, 253, 250, 0.56)',
    borderRadius: isSketch ? 10 : 18,
    padding: 6,
    alignItems: 'center',
    borderWidth: isSketch ? 1.5 : 1.25,
    borderColor: isSketch ? '#483D6B' : isClassic ? '#E9D6C0' : 'rgba(255, 255, 255, 0.86)',
    borderBottomWidth: isSketch ? 3 : 1.25,
    borderBottomColor: isSketch ? '#483D6B' : isClassic ? '#E9D6C0' : 'rgba(255, 255, 255, 0.86)',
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
    borderRadius: isSketch ? 12 : 18,
    paddingVertical: 11,
    alignItems: 'center',
    borderWidth: isSketch ? 2 : 1,
    borderColor: isSketch ? '#483D6B' : '#E3593B',
    borderBottomWidth: isSketch ? 4 : 4,
    borderBottomColor: isSketch ? '#483D6B' : COLORS.coralDark,
  },
  smallPrimaryBtn: {
    backgroundColor: COLORS.coral,
    borderRadius: isSketch ? 10 : 14,
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderWidth: isSketch ? 1.75 : 0,
    borderColor: isSketch ? '#483D6B' : COLORS.coralDark,
    borderBottomWidth: isSketch ? 3 : 3,
    borderBottomColor: isSketch ? '#483D6B' : COLORS.coralDark,
  },
  disabledBtn: { opacity: 0.45 },
  primaryBtnText: { color: '#FFF', fontWeight: '900', fontSize: 13 },
  outlineBtn: {
    backgroundColor: isSketch ? '#FFFFFF' : isClassic ? '#FFFDF8' : 'rgba(255, 253, 250, 0.62)',
    borderWidth: isSketch ? 1.75 : 1.25,
    borderColor: isSketch ? '#483D6B' : isClassic ? '#E9D6C0' : 'rgba(255, 255, 255, 0.88)',
    borderBottomWidth: isSketch ? 3 : 1.25,
    borderBottomColor: isSketch ? '#483D6B' : isClassic ? '#E9D6C0' : 'rgba(255, 255, 255, 0.88)',
    borderRadius: isSketch ? 12 : 16,
    paddingVertical: 10,
    alignItems: 'center',
  },
  outlineBtnText: { color: COLORS.espresso, fontWeight: '800', fontSize: 13 },
  input: {
    borderWidth: isSketch ? 1.75 : 1.25,
    borderColor: isSketch ? '#483D6B' : isClassic ? '#E9D6C0' : 'rgba(255, 255, 255, 0.85)',
    borderRadius: isSketch ? 10 : 16,
    paddingHorizontal: 12,
    paddingVertical: 9,
    backgroundColor: isSketch ? '#FFFFFF' : isClassic ? '#FFFDF8' : 'rgba(255, 253, 250, 0.68)',
    color: COLORS.espresso,
  },
  subTabRow: {
    flexDirection: 'row',
    backgroundColor: isSketch ? '#EEF4FF' : isClassic ? '#EFE3D4' : 'rgba(255, 250, 246, 0.44)',
    borderWidth: isSketch ? 2 : 1.25,
    borderColor: isSketch ? '#483D6B' : isClassic ? '#E9D6C0' : 'rgba(255, 255, 255, 0.80)',
    borderBottomWidth: isSketch ? 3.5 : 1.25,
    borderBottomColor: isSketch ? '#483D6B' : isClassic ? '#E9D6C0' : 'rgba(255, 255, 255, 0.80)',
    margin: 12,
    marginBottom: 4,
    borderRadius: isSketch ? 12 : 20,
    padding: 4,
  },
  subTabBtn: { flex: 1, paddingVertical: 8, borderRadius: isSketch ? 8 : 15, alignItems: 'center' },
  subTabActive: {
    backgroundColor: isSketch ? '#FDE46B' : COLORS.coral,
    borderWidth: isSketch ? 1.5 : 0,
    borderColor: isSketch ? '#483D6B' : 'transparent',
    borderBottomWidth: isSketch ? 2.5 : 2,
    borderBottomColor: isSketch ? '#483D6B' : COLORS.coralDark,
  },
  subTabText: { fontSize: 13, fontWeight: '800', color: COLORS.espresso },
  subTabTextActive: { color: isSketch ? '#352C52' : '#FFF' },
  postBody: { fontSize: 14, color: COLORS.espresso, marginTop: 8, lineHeight: 20 },
  bottomBar: {
    flexDirection: 'row' as const,
    backgroundColor: isSketch ? '#FFFFFF' : isClassic ? '#FFFDF8' : 'rgba(255, 251, 248, 0.72)',
    borderWidth: isSketch ? 2 : isClassic ? 0 : 1.5,
    borderTopWidth: isSketch ? 2 : isClassic ? 1.5 : 1.5,
    borderBottomWidth: isSketch ? 4 : isClassic ? 0 : 1.5,
    borderColor: isSketch ? '#483D6B' : isClassic ? '#E9D6C0' : 'rgba(255, 255, 255, 0.90)',
    borderBottomColor: isSketch ? '#483D6B' : isClassic ? '#E9D6C0' : 'rgba(255, 255, 255, 0.90)',
    borderRadius: isSketch ? 14 : isClassic ? 0 : 26,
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
    borderRadius: isSketch ? 10 : 18,
    borderWidth: isSketch ? 1.5 : 1.25,
    borderColor: 'transparent',
  },
  navItemActive: {
    backgroundColor: isSketch ? '#FDE97A' : 'rgba(235, 94, 64, 0.16)',
    borderColor: isSketch ? '#483D6B' : 'rgba(255, 255, 255, 0.88)',
    borderBottomWidth: isSketch ? 2.5 : 1.25,
    borderBottomColor: isSketch ? '#483D6B' : 'rgba(255, 255, 255, 0.88)',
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
