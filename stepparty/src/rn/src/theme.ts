import { StyleSheet } from 'react-native';

export const REACTION_EMOJIS = ['❤️', '👏', '🔥', '😂', '🐾'];

export const COLORS = {
  bg: '#FFF9F4',
  card: '#FFFFFF',
  dialogSurface: '#FFFDF9',
  peach: '#FFEBE0',
  coral: '#F06A4B',
  gold: '#FFD166',
  mint: '#38B88C',
  espresso: '#3B2820',
  muted: '#7B675C',
  border: '#F3DFD2',
  track: '#F0E6DD',
};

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

export const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: COLORS.bg },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: COLORS.bg },
  pad: { padding: 14, paddingBottom: 24 },
  rowBetween: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  rowCenter: { flexDirection: 'row', alignItems: 'center' },
  brandCircle: { width: 30, height: 30, borderRadius: 15, backgroundColor: COLORS.gold, alignItems: 'center', justifyContent: 'center', marginRight: 7 },
  brandTitle: { fontSize: 17, fontWeight: '800', color: COLORS.espresso },
  versionPill: { marginLeft: 5, backgroundColor: COLORS.peach, borderRadius: 8, paddingHorizontal: 6, paddingVertical: 2 },
  versionPillText: { fontSize: 10, fontWeight: '800', color: COLORS.coral },
  iconPill: { backgroundColor: '#FFF', borderWidth: 1, borderColor: COLORS.border, borderRadius: 13, paddingHorizontal: 8, paddingVertical: 5, marginLeft: 4 },
  iconPillText: { fontSize: 11, fontWeight: '700', color: COLORS.coral },
  card: { backgroundColor: COLORS.card, borderRadius: 20, padding: 14, borderWidth: 1, borderColor: COLORS.border },
  roomCardHighlight: { backgroundColor: '#FFFBF6', borderColor: '#F7D4BE' },
  selfCard: { borderColor: COLORS.coral, borderWidth: 1.6, backgroundColor: '#FFFBF7' },
  roomTitle: { fontSize: 17, fontWeight: '800', color: COLORS.espresso },
  sectionTitle: { fontSize: 15, fontWeight: '800', color: COLORS.espresso },
  mutedText: { fontSize: 12, color: COLORS.muted, marginTop: 4 },
  infoText: { fontSize: 12, color: '#1F8A68', fontWeight: '700', marginTop: 6 },
  errorText: { fontSize: 12, color: '#C0392B', fontWeight: '700', marginTop: 6 },
  statusChip: { backgroundColor: '#F5EFE9', borderRadius: 10, paddingHorizontal: 8, paddingVertical: 3 },
  statusChipText: { fontSize: 10, fontWeight: '800', color: COLORS.espresso },
  countdownText: { fontSize: 11, fontWeight: '800', color: COLORS.coral },
  chip: { backgroundColor: COLORS.peach, borderRadius: 9, paddingHorizontal: 8, paddingVertical: 3 },
  chipDone: { backgroundColor: '#E1F7EE' },
  chipText: { fontSize: 10, fontWeight: '800', color: COLORS.coral },
  chipTextDone: { color: '#157A5C' },
  progressTrack: { height: 10, backgroundColor: COLORS.track, borderRadius: 6, overflow: 'hidden', marginTop: 8 },
  progressFill: { height: 10, backgroundColor: COLORS.gold, borderRadius: 6 },
  rankBadge: { backgroundColor: COLORS.gold, borderRadius: 9, paddingHorizontal: 8, paddingVertical: 3, marginRight: 8 },
  rankText: { fontSize: 12, fontWeight: '800', color: COLORS.espresso },
  playerName: { fontSize: 14, fontWeight: '700', color: COLORS.espresso },
  scoreText: { fontSize: 15, fontWeight: '800', color: COLORS.espresso },
  boostBadge: { marginLeft: 5, backgroundColor: '#E1F7EE', borderRadius: 7, paddingHorizontal: 5, paddingVertical: 1 },
  boostNeg: { backgroundColor: '#FDECEC' },
  boostText: { fontSize: 10, fontWeight: '800', color: '#157A5C' },
  boostTextNeg: { color: '#C0392B' },
  streakBadge: { marginLeft: 6, backgroundColor: '#FFF0E0', borderRadius: 8, paddingHorizontal: 6, paddingVertical: 2 },
  streakText: { fontSize: 10, fontWeight: '800', color: '#D95D24' },
  petTapHint: { fontSize: 9, fontWeight: '800', color: COLORS.coral, marginTop: -2 },
  reactionPill: { backgroundColor: '#FAF4EE', borderRadius: 12, paddingHorizontal: 8, paddingVertical: 4, borderWidth: 1, borderColor: '#EFE4DA' },
  reactionPillActive: { backgroundColor: COLORS.peach, borderColor: COLORS.coral },
  reactionText: { fontSize: 11, fontWeight: '700', color: COLORS.espresso },
  reactionTextActive: { color: COLORS.coral, fontWeight: '800' },
  commentsBox: { marginTop: 8, backgroundColor: '#FAF6F2', borderRadius: 12, padding: 8 },
  commentLine: { fontSize: 12, color: COLORS.espresso, lineHeight: 16 },
  commentAuthor: { fontWeight: '800', color: COLORS.espresso },
  rawStepsText: { fontSize: 10, color: COLORS.muted },
  actionPill: { backgroundColor: COLORS.peach, borderRadius: 11, paddingHorizontal: 8, paddingVertical: 4 },
  actionPillDone: { backgroundColor: '#E1F7EE' },
  actionPillText: { fontSize: 11, fontWeight: '800', color: COLORS.coral },
  actionPillTextDone: { color: '#157A5C' },
  kickPill: { marginLeft: 5, backgroundColor: '#F5F1ED', borderRadius: 11, paddingHorizontal: 7, paddingVertical: 4 },
  kickPillVoted: { backgroundColor: '#FDECEC' },
  kickPillText: { fontSize: 11, fontWeight: '700', color: COLORS.muted },
  trackArea: { marginTop: 8 },
  grid4: { flexDirection: 'row', flexWrap: 'wrap', marginTop: 8, gap: 6 },
  petTile: { width: '23.3%', backgroundColor: '#FAF6F2', borderRadius: 14, padding: 6, alignItems: 'center', borderWidth: 1, borderColor: '#EBE2D9' },
  attachThumb: { marginRight: 8, padding: 4, borderRadius: 10, borderWidth: 1, borderColor: COLORS.border, alignItems: 'center', backgroundColor: '#FFF' },
  messengerChip: { width: 64, marginRight: 6, padding: 5, borderRadius: 12, borderWidth: 1, borderColor: COLORS.border, alignItems: 'center', backgroundColor: '#FAF6F2' },
  historyRow: { marginTop: 8, paddingTop: 8, borderTopWidth: 1, borderTopColor: '#F6EDE6' },
  eventRow: { width: '100%', backgroundColor: '#FAF4EE', borderRadius: 12, padding: 8, marginTop: 8 },
  fieldLabel: { fontSize: 11, fontWeight: '700', color: COLORS.muted, marginTop: 10, marginBottom: 4 },
  versionRow: { marginTop: 10 },
  versionLabel: { fontSize: 13, fontWeight: '800', color: COLORS.espresso },
  shellUpdateBox: { marginTop: 8, backgroundColor: '#FFF7F2', borderRadius: 14, padding: 10, borderWidth: 1, borderColor: COLORS.coral },
  petTileActive: { borderColor: COLORS.coral, borderWidth: 2, backgroundColor: COLORS.peach },
  tileLabel: { fontSize: 10, fontWeight: '700', color: COLORS.espresso, textAlign: 'center', marginTop: 2 },
  heartText: { fontSize: 10, fontWeight: '700', color: COLORS.coral, marginTop: 2 },
  primaryBtn: { backgroundColor: COLORS.coral, borderRadius: 14, paddingVertical: 11, alignItems: 'center' },
  smallPrimaryBtn: { backgroundColor: COLORS.coral, borderRadius: 12, paddingHorizontal: 12, paddingVertical: 7 },
  disabledBtn: { opacity: 0.45 },
  primaryBtnText: { color: '#FFF', fontWeight: '800', fontSize: 13 },
  outlineBtn: { borderWidth: 1, borderColor: COLORS.border, borderRadius: 14, paddingVertical: 10, alignItems: 'center' },
  outlineBtnText: { color: COLORS.espresso, fontWeight: '700', fontSize: 13 },
  input: { borderWidth: 1, borderColor: COLORS.border, borderRadius: 12, paddingHorizontal: 12, paddingVertical: 9, backgroundColor: '#FFF', color: COLORS.espresso },
  subTabRow: { flexDirection: 'row', backgroundColor: '#FFF', margin: 12, marginBottom: 4, borderRadius: 14, padding: 4 },
  subTabBtn: { flex: 1, paddingVertical: 8, borderRadius: 10, alignItems: 'center' },
  subTabActive: { backgroundColor: COLORS.coral },
  subTabText: { fontSize: 13, fontWeight: '800', color: COLORS.muted },
  subTabTextActive: { color: '#FFF' },
  postBody: { fontSize: 14, color: COLORS.espresso, marginTop: 8, lineHeight: 20 },
  bottomBar: { flexDirection: 'row', backgroundColor: '#FFF', borderTopWidth: 1, borderTopColor: COLORS.border, paddingVertical: 8 },
  navItem: { flex: 1, alignItems: 'center' },
  navBadge: { position: 'absolute', top: -4, right: -12, backgroundColor: COLORS.coral, borderRadius: 8, minWidth: 16, paddingHorizontal: 4, alignItems: 'center' },
  navBadgeText: { color: '#FFF', fontSize: 9, fontWeight: '800' },
  navLabel: { fontSize: 10, fontWeight: '700', color: COLORS.muted, marginTop: 2 },
  navLabelActive: { color: COLORS.coral, fontWeight: '800' },
});
