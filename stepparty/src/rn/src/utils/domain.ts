/**
 * Shared domain normalization, public URLs & Taiwan calendar helpers (Single Source of Truth).
 */

/** Public promotional website URL (update here when switching to a custom domain). */
export const OFFICIAL_WEBSITE_URL = 'https://pawparty-en9.pages.dev/';

/** Normalizes a room code: trimmed, uppercase, path-safe, max 32 chars. */
export function normalizeRoomId(raw: string): string {
  return (raw || '').trim().toUpperCase().replace(/[/\\]/g, '').slice(0, 32);
}

/** Returns YYYY-MM-DD in Asia/Taipei (UTC+8), matching native TwTimeUtils.todayTw(). */
export function todayTwDate(nowMs: number = Date.now()): string {
  const tw = new Date(nowMs + 8 * 3600 * 1000);
  const y = tw.getUTCFullYear();
  const m = String(tw.getUTCMonth() + 1).padStart(2, '0');
  const d = String(tw.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}
