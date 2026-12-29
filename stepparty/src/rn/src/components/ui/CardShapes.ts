import type { UiTheme } from '../../theme';
import type { SurfaceCardVariant } from './SurfaceCard';

export interface CardShapePadding {
  paddingTop: number;
  paddingBottom: number;
  paddingLeft: number;
  paddingRight: number;
}

const SHAPE_CACHE = new Map<string, string>();
const MAX_CACHE = 160;

function q(n: number): number {
  return Math.max(24, Math.round(n / 2) * 2);
}

function fmt(n: number): string {
  return Number.isInteger(n) ? String(n) : n.toFixed(1);
}

/**
 * Returns whether a theme+variant uses a non-rectangular SVG card silhouette.
 */
export function hasCustomCardShape(theme: UiTheme, noPadding: boolean): boolean {
  if (noPadding) return false;
  return theme === 'ukiyoe' || theme === 'sketch' || theme === 'celestial' || theme === 'stained';
}

/**
 * Minimum safe interior padding so card content never overlaps scroll rollers,
 * pitched Ema eaves, Gothic arches, torn paper edges, or concave tarot corners.
 */
export function getCardShapeMinPadding(
  theme: UiTheme,
  variant: SurfaceCardVariant,
): CardShapePadding {
  if (variant === 'inset') {
    return { paddingTop: 10, paddingBottom: 10, paddingLeft: 12, paddingRight: 12 };
  }
  if (theme === 'ukiyoe') {
    if (variant === 'featured') {
      // Open Folding Fan (Sensu) — deep convex top arc & angled tapered sides
      return { paddingTop: 28, paddingBottom: 22, paddingLeft: 20, paddingRight: 20 };
    }
    if (variant === 'goal' || variant === 'goalDone') {
      // Steep upturned Pagoda-Roof Ema trapezoid with hanging Shide streamers
      return { paddingTop: 38, paddingBottom: 16, paddingLeft: 28, paddingRight: 28 };
    }
    if (variant === 'self') {
      // Monumental Katomado (Zen temple cusped bell-window) with flame-ogee arch
      return { paddingTop: 40, paddingBottom: 18, paddingLeft: 22, paddingRight: 22 };
    }
    if (variant === 'mention') {
      // Asymmetric scalloped Uchiwa / Noshi origami charm
      return { paddingTop: 15, paddingBottom: 14, paddingLeft: 18, paddingRight: 18 };
    }
    // Default: True organic billowing Yamato-e Cloud (Kumo-gata) — zero straight lines
    return { paddingTop: 19, paddingBottom: 19, paddingLeft: 18, paddingRight: 18 };
  }
  if (theme === 'sketch') {
    if (variant === 'goal' || variant === 'goalDone') {
      return { paddingTop: 14, paddingBottom: 15, paddingLeft: 18, paddingRight: 18 };
    }
    if (variant === 'mention') {
      return { paddingTop: 13, paddingBottom: 14, paddingLeft: 14, paddingRight: 16 };
    }
    // Hand-torn deckled paper slip
    return { paddingTop: 16, paddingBottom: 18, paddingLeft: 15, paddingRight: 15 };
  }
  if (theme === 'celestial') {
    if (variant === 'goal' || variant === 'goalDone') {
      return { paddingTop: 24, paddingBottom: 15, paddingLeft: 17, paddingRight: 17 };
    }
    if (variant === 'mention') {
      return { paddingTop: 13, paddingBottom: 13, paddingLeft: 15, paddingRight: 15 };
    }
    // Concave-cornered astrolabe tarot plaque
    return { paddingTop: 16, paddingBottom: 16, paddingLeft: 18, paddingRight: 18 };
  }
  if (theme === 'stained') {
    if (variant === 'goal' || variant === 'goalDone') {
      return { paddingTop: 25, paddingBottom: 15, paddingLeft: 17, paddingRight: 17 };
    }
    if (variant === 'mention') {
      return { paddingTop: 13, paddingBottom: 13, paddingLeft: 15, paddingRight: 15 };
    }
    // Cathedral chamfered leaded-glass panel
    return { paddingTop: 15, paddingBottom: 15, paddingLeft: 18, paddingRight: 18 };
  }
  return { paddingTop: 12, paddingBottom: 12, paddingLeft: 14, paddingRight: 14 };
}

/**
 * Generates an exact-aspect AndroidSVG 1.4-compatible non-rectangular card silhouette
 * for the measured container dimensions (w x h).
 */
export function buildCardShapeSvg(
  theme: UiTheme,
  variant: SurfaceCardVariant,
  rawW: number,
  rawH: number,
): string {
  const W = q(rawW);
  const H = q(rawH);
  const key = `${theme}:${variant}:${W}x${H}`;
  const cached = SHAPE_CACHE.get(key);
  if (cached) return cached;

  let svg = '';
  if (theme === 'ukiyoe') {
    svg = buildUkiyoeShape(variant, W, H);
  } else if (theme === 'sketch') {
    svg = buildSketchShape(variant, W, H);
  } else if (theme === 'celestial') {
    svg = buildCelestialShape(variant, W, H);
  } else if (theme === 'stained') {
    svg = buildStainedShape(variant, W, H);
  }

  if (SHAPE_CACHE.size >= MAX_CACHE) {
    const firstKey = SHAPE_CACHE.keys().next().value;
    if (firstKey !== undefined) SHAPE_CACHE.delete(firstKey);
  }
  SHAPE_CACHE.set(key, svg);
  return svg;
}

// ============================================================================
// 1. 🌊 UKIYO-E — 4 Genuinely Non-Rectangular Edo Silhouettes (ZERO plain boxes!):
//    featured -> Open Folding Fan (Sensu 扇子) with sweeping top arc & tapered sides
//    goal     -> Steep Pagoda-Roof Ema (絵馬) Trapezoid with jutting upturned eaves
//    self     -> Monumental Katomado (火灯窓) Zen Temple Cusped Bell-Window Arch
//    default  -> Organic Billowing Yamato-e Cloud (Kumo-gata 雲形), zero straight edges
//    inset    -> Curved Hand-Brushed Washi Slip
//    mention  -> Origami Noshi / Scalloped Charm
// ============================================================================
function buildUkiyoeShape(variant: SurfaceCardVariant, W: number, H: number): string {
  const cx = W / 2;
  const cy = H / 2;

  if (variant === 'inset') {
    // Organic curved washi brush-ribbon slip (zero straight lines)
    const p =
      `M 12,3 Q ${fmt(cx)},0 ${W - 12},3 ` +
      `Q ${W - 1},${fmt(cy)} ${W - 12},${H - 3} ` +
      `Q ${fmt(cx)},${H} 12,${H - 3} ` +
      `Q 1,${fmt(cy)} 12,3 Z`;
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}">
      <path d="${p}" fill="#F6ECD8" fill-opacity="0.94" stroke="#163A5F" stroke-width="1.35"/>
    </svg>`;
  }

  if (variant === 'mention') {
    // Asymmetric scalloped origami Noshi charm pouch
    const p =
      `M ${fmt(cx)},2 Q ${fmt(W * 0.78)},4 ${W - 4},16 ` +
      `Q ${W - 1},${fmt(cy)} ${W - 10},${H - 6} ` +
      `Q ${fmt(cx)},${H - 1} 10,${H - 6} ` +
      `Q 1,${fmt(cy)} 4,16 ` +
      `Q ${fmt(W * 0.22)},4 ${fmt(cx)},2 Z`;
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}">
      <path d="${p}" transform="translate(2,3)" fill="#142030" fill-opacity="0.22"/>
      <path d="${p}" fill="#FDEEE4" fill-opacity="0.97" stroke="#C83E2B" stroke-width="2"/>
      <path d="M 18,9 Q ${fmt(cx)},4 ${W - 18},9" fill="none" stroke="#D49A2A" stroke-width="1.6"/>
      <circle cx="${fmt(cx)}" cy="7" r="3" fill="#C83E2B" stroke="#F4D37A" stroke-width="1.1"/>
    </svg>`;
  }

  if (variant === 'featured') {
    // Giant Open Folding Fan (Sensu 扇子): deep convex top arc, angled tapered sides, concave bottom arc & bamboo ribs!
    const topTipY = Math.min(34, Math.round(H * 0.28));
    const topCtrlY = -Math.round(topTipY * 0.42);
    const botInset = Math.min(28, Math.round(W * 0.082));
    const botEdgeY = H - 11;
    const botCtrlY = H - 25;
    const fan =
      `M 3,${topTipY} ` +
      `Q ${fmt(cx)},${topCtrlY} ${W - 3},${topTipY} ` +
      `L ${W - botInset},${botEdgeY} ` +
      `Q ${fmt(cx)},${botCtrlY} ${botInset},${botEdgeY} Z`;
    // Inner vermilion & gold fan rim arc
    const innerTopArc = `M 8,${topTipY + 5} Q ${fmt(cx)},${topCtrlY + 9} ${W - 8},${topTipY + 5}`;
    const innerGoldArc = `M 12,${topTipY + 10} Q ${fmt(cx)},${topCtrlY + 15} ${W - 12},${topTipY + 10}`;
    // Radiating bamboo ribs (hone) from pivot below bottom center
    const pivotY = H + 56;
    const ribs: string[] = [];
    for (let i = 1; i <= 9; i++) {
      const t = i / 10;
      const rx = 14 + (W - 28) * t;
      // Approximate point along top quadratic curve
      const ry = (1 - t) * (1 - t) * topTipY + 2 * (1 - t) * t * topCtrlY + t * t * topTipY + 4;
      // Approximate point along bottom arc
      const bx = botInset + (W - botInset * 2) * t;
      const by = (1 - t) * (1 - t) * botEdgeY + 2 * (1 - t) * t * botCtrlY + t * t * botEdgeY;
      ribs.push(
        `<line x1="${fmt(bx)}" y1="${fmt(by)}" x2="${fmt(rx)}" y2="${fmt(ry)}" stroke="#B8873B" stroke-width="0.85" stroke-opacity="0.34"/>`,
      );
      // Exposed bamboo rib stubs sticking below bottom arc toward pivot
      const stubX = bx + (cx - bx) * 0.14;
      const stubY = Math.min(H - 2, by + (pivotY - by) * 0.12);
      ribs.push(
        `<line x1="${fmt(bx)}" y1="${fmt(by)}" x2="${fmt(stubX)}" y2="${fmt(stubY)}" stroke="#142030" stroke-width="1.35" stroke-opacity="0.72"/>`,
      );
    }
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}">
      <path d="${fan}" transform="translate(0,4)" fill="#142030" fill-opacity="0.26"/>
      <path d="${fan}" fill="#FCF4E1" fill-opacity="0.97" stroke="#142030" stroke-width="2.2"/>
      <!-- Gold-leaf fan cloud wash & vermilion sun edge -->
      <path d="M ${fmt(W * 0.62)},${topTipY - 4} Q ${fmt(W * 0.80)},${topTipY + 4} ${W - 14},${topTipY + 22} L ${W - 22},${H - 20} Q ${fmt(W * 0.72)},${H - 26} ${fmt(W * 0.60)},${topTipY - 4} Z" fill="#E9C46A" fill-opacity="0.24"/>
      ${ribs.join('')}
      <!-- Bold vermilion & gold fan top rim -->
      <path d="${innerTopArc}" fill="none" stroke="#C83E2B" stroke-width="3.2" stroke-linecap="round"/>
      <path d="${innerGoldArc}" fill="none" stroke="#D49A2A" stroke-width="1.2" stroke-opacity="0.85"/>
      <!-- Outer dark bamboo guard sticks (oyabone) along angled left & right edges -->
      <line x1="3" y1="${topTipY}" x2="${botInset}" y2="${botEdgeY}" stroke="#143559" stroke-width="3.6" stroke-linecap="round"/>
      <line x1="${W - 3}" y1="${topTipY}" x2="${W - botInset}" y2="${botEdgeY}" stroke="#143559" stroke-width="3.6" stroke-linecap="round"/>
      <!-- Fan pivot ornament (kaname) at bottom center -->
      <circle cx="${fmt(cx)}" cy="${H - 6}" r="4.5" fill="#C83E2B" stroke="#142030" stroke-width="1.4"/>
      <circle cx="${fmt(cx)}" cy="${H - 6}" r="1.8" fill="#F4D37A"/>
    </svg>`;
  }

  if (variant === 'goal' || variant === 'goalDone') {
    // Steep Pagoda-Roof Ema (絵馬) Trapezoid: 34px pitched upturned eaves + tapered walls + curved wooden base!
    const eaveY = Math.min(34, Math.round(H * 0.30));
    const topWallX = 16;
    const botWallX = 28;
    const botY = H - 6;
    const fill = variant === 'goalDone' ? '#EEF7EE' : '#FBF0D4';
    const roofFill = variant === 'goalDone' ? '#1B5E55' : '#143559';

    const body =
      `M ${fmt(cx)},8 ` +
      `Q ${fmt(cx + W * 0.24)},${fmt(eaveY * 0.72)} ${W - topWallX},${eaveY + 1} ` +
      `L ${W - botWallX},${botY} ` +
      `Q ${fmt(cx)},${botY - 8} ${botWallX},${botY} ` +
      `L ${topWallX},${eaveY + 1} ` +
      `Q ${fmt(cx - W * 0.24)},${fmt(eaveY * 0.72)} ${fmt(cx)},8 Z`;

    // Dramatic upturned Irimoya pagoda eaves jutting out beyond the walls
    const roof =
      `M ${fmt(cx)},2 ` +
      `Q ${fmt(cx + W * 0.26)},${fmt(eaveY * 0.68)} ${W - 1},${eaveY - 6} ` +
      `Q ${W - 2},${eaveY + 3} ${W - 8},${eaveY + 4} ` +
      `Q ${fmt(cx + W * 0.22)},${fmt(eaveY * 0.82)} ${fmt(cx)},13 ` +
      `Q ${fmt(cx - W * 0.22)},${fmt(eaveY * 0.82)} 8,${eaveY + 4} ` +
      `Q 2,${eaveY + 3} 1,${eaveY - 6} ` +
      `Q ${fmt(cx - W * 0.26)},${fmt(eaveY * 0.68)} ${fmt(cx)},2 Z`;

    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}">
      <path d="${body}" transform="translate(0,4)" fill="#142030" fill-opacity="0.24"/>
      <path d="${body}" fill="${fill}" fill-opacity="0.97" stroke="#142030" stroke-width="2.1"/>
      <!-- Subtle Hinoki cypress wood grain & vermilion inner border -->
      <path d="M ${topWallX + 5},${eaveY + 6} L ${botWallX + 5},${botY - 6} Q ${fmt(cx)},${botY - 13} ${W - botWallX - 5},${botY - 6} L ${W - topWallX - 5},${eaveY + 6}" fill="none" stroke="#C83E2B" stroke-width="1" stroke-opacity="0.55"/>
      <!-- Dramatic upturned pagoda roof -->
      <path d="${roof}" fill="${roofFill}" stroke="#142030" stroke-width="1.6"/>
      <path d="M ${fmt(cx)},5.5 Q ${fmt(cx + W * 0.24)},${fmt(eaveY * 0.70)} ${W - 4},${eaveY - 1} M ${fmt(cx)},5.5 Q ${fmt(cx - W * 0.24)},${fmt(eaveY * 0.70)} 4,${eaveY - 1}" fill="none" stroke="#D49A2A" stroke-width="1.3"/>
      <!-- Twin sacred white Shide (紙垂) streamers hanging in open air off eaves -->
      <polygon points="7,${eaveY + 3} 14,${eaveY + 3} 11,${eaveY + 11} 15,${eaveY + 13} 10,${eaveY + 23} 5,${eaveY + 19} 9,${eaveY + 12} 5,${eaveY + 10}" fill="#FFFFFF" stroke="#142030" stroke-width="1"/>
      <polygon points="${W - 7},${eaveY + 3} ${W - 14},${eaveY + 3} ${W - 11},${eaveY + 11} ${W - 15},${eaveY + 13} ${W - 10},${eaveY + 23} ${W - 5},${eaveY + 19} ${W - 9},${eaveY + 12} ${W - 5},${eaveY + 10}" fill="#FFFFFF" stroke="#142030" stroke-width="1"/>
      <!-- Crimson & gold Shimenawa knot & tassels at apex -->
      <circle cx="${fmt(cx)}" cy="17" r="4.5" fill="#C83E2B" stroke="#F4D37A" stroke-width="1.3"/>
      <path d="M ${fmt(cx - 3.5)},20 L ${fmt(cx - 10)},28 M ${fmt(cx + 3.5)},20 L ${fmt(cx + 10)},28" stroke="#C83E2B" stroke-width="2" stroke-linecap="round"/>
    </svg>`;
  }

  if (variant === 'self') {
    // Monumental Katomado (火灯窓 — Zen Temple Cusped Bell-Window):
    // Pointed flame-ogee lotus arch at top, cusped shoulders, gracefully flared bell-walls & temple plinth!
    const archH = Math.min(44, Math.round(H * 0.24));
    const shX = 18;
    const baseY = H - 10;
    const bell =
      `M ${fmt(cx)},4 ` +
      `C ${fmt(cx + 14)},22 ${fmt(W - shX - 18)},16 ${W - shX},${archH} ` +
      `C ${W - 6},${fmt(archH + (baseY - archH) * 0.35)} ${W - 4},${fmt(baseY - 22)} ${W - 3},${baseY} ` +
      `L ${W - 1},${H - 4} L 1,${H - 4} L 3,${baseY} ` +
      `C 4,${fmt(baseY - 22)} 6,${fmt(archH + (baseY - archH) * 0.35)} ${shX},${archH} ` +
      `C ${fmt(shX + 18)},16 ${fmt(cx - 14)},22 ${fmt(cx)},4 Z`;

    const innerBell =
      `M ${fmt(cx)},12 ` +
      `C ${fmt(cx + 12)},28 ${fmt(W - shX - 20)},22 ${W - shX - 5},${archH + 4} ` +
      `C ${W - 12},${fmt(archH + (baseY - archH) * 0.38)} ${W - 10},${fmt(baseY - 22)} ${W - 10},${baseY - 3} ` +
      `L 10,${baseY - 3} ` +
      `C 10,${fmt(baseY - 22)} 12,${fmt(archH + (baseY - archH) * 0.38)} ${shX + 5},${archH + 4} ` +
      `C ${fmt(shX + 20)},22 ${fmt(cx - 12)},28 ${fmt(cx)},12 Z`;

    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}">
      <path d="${bell}" transform="translate(0,4)" fill="#142030" fill-opacity="0.28"/>
      <!-- Deep vermilion & indigo outer lacquered temple frame -->
      <path d="${bell}" fill="#C83E2B" stroke="#142030" stroke-width="2.2"/>
      <!-- Warm gilded washi inner bell-window sanctuary -->
      <path d="${innerBell}" fill="#FFF9EB" fill-opacity="0.97" stroke="#D49A2A" stroke-width="1.5"/>
      <!-- Shimmering Edo gold-leaf Kimpaku cloud wash -->
      <ellipse cx="${fmt(cx)}" cy="${archH + 6}" rx="${fmt(W * 0.24)}" ry="14" fill="#E9C46A" fill-opacity="0.20"/>
      <path d="M ${W - 84},${baseY - 10} Q ${W - 56},${baseY - 28} ${W - 32},${baseY - 12} Q ${W - 22},${baseY - 6} ${W - 14},${baseY - 14}" fill="none" stroke="#163A5F" stroke-width="1.4" stroke-opacity="0.22"/>
      <!-- Golden lotus finial (hoju) crowning the flame-ogee peak -->
      <circle cx="${fmt(cx)}" cy="14" r="4" fill="#D49A2A" stroke="#142030" stroke-width="1.2"/>
      <circle cx="${fmt(cx)}" cy="14" r="1.6" fill="#FFF9EB"/>
      <!-- Dark lacquered temple sill along flared base -->
      <rect x="1" y="${H - 9}" width="${W - 2}" height="5.5" rx="1.5" fill="#143559" stroke="#142030" stroke-width="1.2"/>
      <line x1="12" y1="${H - 6.5}" x2="${W - 12}" y2="${H - 6.5}" stroke="#D49A2A" stroke-width="1.1"/>
    </svg>`;
  }

  // Default: True Organic Billowing Yamato-e Cloud Silhouette (Kumo-gata 雲形) — ZERO straight lines!
  const cX = 14;
  const cY = 16;
  const cloud =
    `M ${cX},${cY} ` +
    // Top edge: 3 asymmetrical billowing cloud domes
    `Q ${fmt(W * 0.18)},1 ${fmt(W * 0.33)},12 ` +
    `Q ${fmt(W * 0.53)},-2 ${fmt(W * 0.72)},12 ` +
    `Q ${fmt(W * 0.87)},2 ${W - cX},${cY} ` +
    // Right edge: 2 organic cloud puffs
    `Q ${W}, ${fmt(H * 0.33)} ${W - 11},${fmt(H * 0.52)} ` +
    `Q ${W - 1},${fmt(H * 0.75)} ${W - cX},${H - cY} ` +
    // Bottom edge: 3 billowing cloud undersides
    `Q ${fmt(W * 0.83)},${H - 1} ${fmt(W * 0.66)},${H - 12} ` +
    `Q ${fmt(W * 0.46)},${H + 1} ${fmt(W * 0.27)},${H - 11} ` +
    `Q ${fmt(W * 0.13)},${H - 2} ${cX},${H - cY} ` +
    // Left edge: 2 organic cloud puffs
    `Q 1,${fmt(H * 0.70)} 11,${fmt(H * 0.48)} ` +
    `Q 0,${fmt(H * 0.27)} ${cX},${cY} Z`;

  const innerCloud =
    `M ${cX + 5},${cY + 4} ` +
    `Q ${fmt(W * 0.18)},7 ${fmt(W * 0.33)},17 ` +
    `Q ${fmt(W * 0.53)},5 ${fmt(W * 0.72)},17 ` +
    `Q ${fmt(W * 0.87)},8 ${W - cX - 5},${cY + 4} ` +
    `Q ${W - 6},${fmt(H * 0.33)} ${W - 16},${fmt(H * 0.52)} ` +
    `Q ${W - 7},${fmt(H * 0.75)} ${W - cX - 5},${H - cY - 4} ` +
    `Q ${fmt(W * 0.83)},${H - 7} ${fmt(W * 0.66)},${H - 17} ` +
    `Q ${fmt(W * 0.46)},${H - 6} ${fmt(W * 0.27)},${H - 16} ` +
    `Q ${fmt(W * 0.13)},${H - 8} ${cX + 5},${H - cY - 4} ` +
    `Q 7,${fmt(H * 0.70)} 16,${fmt(H * 0.48)} ` +
    `Q 6,${fmt(H * 0.27)} ${cX + 5},${cY + 4} Z`;

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}">
    <path d="${cloud}" transform="translate(2,4)" fill="#142030" fill-opacity="0.22"/>
    <path d="${cloud}" fill="#FCF5E6" fill-opacity="0.96" stroke="#142030" stroke-width="2.1"/>
    <!-- Warm Edo gold-leaf suyarigasumi cloud streaks inside the billowing domes -->
    <path d="M ${fmt(W * 0.08)},14 Q ${fmt(W * 0.20)},6 ${fmt(W * 0.30)},15" fill="none" stroke="#D49A2A" stroke-width="3.2" stroke-linecap="round" stroke-opacity="0.42"/>
    <path d="M ${fmt(W * 0.68)},${H - 14} Q ${fmt(W * 0.82)},${H - 6} ${fmt(W * 0.91)},${H - 15}" fill="none" stroke="#D49A2A" stroke-width="3.2" stroke-linecap="round" stroke-opacity="0.42"/>
    <!-- Nested inner woodblock cloud contour -->
    <path d="${innerCloud}" fill="none" stroke="#163A5F" stroke-width="0.9" stroke-opacity="0.38"/>
    <!-- Tiny vermilion cloud-crest accents in upper-right & lower-left puffs -->
    <circle cx="${fmt(W * 0.84)}" cy="10" r="2.2" fill="#C83E2B" fill-opacity="0.85"/>
    <circle cx="${fmt(W * 0.16)}" cy="${H - 10}" r="2.2" fill="#C83E2B" fill-opacity="0.85"/>
  </svg>`;
}

// ============================================================================
// 2. 📓 SKETCH / PAPER JOURNAL (Torn Deckled Paper & Perforated Ticket Stub)
// ============================================================================
function buildSketchShape(variant: SurfaceCardVariant, W: number, H: number): string {
  if (variant === 'inset' || variant === 'mention') {
    // Dog-eared sticky memo note (top-right folded paper flap)
    const fold = 13;
    const fill = variant === 'mention' ? '#FFF1F4' : '#F4F8FF';
    const stroke = variant === 'mention' ? '#E28BA3' : '#6A7BA6';
    const body = `M 4,2 L ${W - fold - 2},2 L ${W - 2},${fold + 2} L ${W - 2},${H - 4} Q ${W - 2},${H - 2} ${W - 4},${H - 2} L 4,${H - 2} Q 2,${H - 2} 2,${H - 4} L 2,4 Q 2,2 4,2 Z`;
    const flap = `M ${W - fold - 2},2 L ${W - fold - 2},${fold + 2} L ${W - 2},${fold + 2} Z`;
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}">
      <path d="${body}" transform="translate(1.5,2.5)" fill="#8B9BC2" fill-opacity="0.22"/>
      <path d="${body}" fill="${fill}" stroke="${stroke}" stroke-width="1.5" stroke-linejoin="round"/>
      <path d="${flap}" fill="#DCE5F8" stroke="${stroke}" stroke-width="1.2" stroke-linejoin="round"/>
    </svg>`;
  }

  if (variant === 'goal' || variant === 'goalDone') {
    // Vintage perforated ticket stub with semicircular side notches + dashed tear rule
    const fill = variant === 'goalDone' ? '#EFF9F0' : '#FFF8DF';
    const stroke = variant === 'goalDone' ? '#4C8B64' : '#8C6D3F';
    const r = 8;
    const midY = Math.round(H / 2);
    const ticket =
      `M 8,2 L ${W - 8},2 Q ${W - 2},2 ${W - 2},8 ` +
      `L ${W - 2},${midY - r} A ${r},${r} 0 0 0 ${W - 2},${midY + r} ` +
      `L ${W - 2},${H - 10} Q ${W - 2},${H - 4} ${W - 8},${H - 4} ` +
      `L 8,${H - 4} Q 2,${H - 4} 2,${H - 10} ` +
      `L 2,${midY + r} A ${r},${r} 0 0 0 2,${midY - r} ` +
      `L 2,8 Q 2,2 8,2 Z`;
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}">
      <path d="${ticket}" transform="translate(2,3)" fill="#7A86A8" fill-opacity="0.22"/>
      <path d="${ticket}" fill="${fill}" stroke="${stroke}" stroke-width="1.8"/>
      <rect x="9" y="7" width="${W - 18}" height="${H - 16}" rx="4" fill="none" stroke="${stroke}" stroke-width="1" stroke-dasharray="4 3" stroke-opacity="0.55"/>
    </svg>`;
  }

  // Default / Featured / Self: Hand-torn deckled notebook paper slip
  const fill =
    variant === 'self' ? '#FFFDF5' : variant === 'featured' ? '#FFFDF9' : '#FFFFFF';
  const stroke = '#483D6B';
  const seed = variant === 'self' ? 1.3 : variant === 'featured' ? 2.1 : 0.7;
  const step = 18;

  // Build organic torn top edge (x: 4 -> W-4)
  let d = `M 4,6`;
  for (let x = 4 + step; x < W - 4; x += step) {
    const wave = Math.sin(x * 0.17 + seed) * 2.6 + Math.cos(x * 0.39 + seed) * 1.4;
    const y = 5.5 + wave;
    d += ` L ${fmt(x)},${fmt(y)}`;
  }
  d += ` L ${W - 4},6`;

  // Slight organic right edge
  d += ` Q ${W - 2.2},${fmt(H * 0.5)} ${W - 4},${H - 8}`;

  // Build organic torn bottom edge (x: W-4 -> 4)
  for (let x = W - 4 - step; x > 4; x -= step) {
    const wave = Math.sin(x * 0.21 + seed * 1.7) * 2.8 + Math.cos(x * 0.43 + seed) * 1.5;
    const y = H - 7.5 + wave;
    d += ` L ${fmt(x)},${fmt(y)}`;
  }
  d += ` L 4,${H - 8}`;

  // Slight organic left edge
  d += ` Q 2.2,${fmt(H * 0.5)} 4,6 Z`;

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}">
    <path d="${d}" transform="translate(2,3)" fill="#6B78A6" fill-opacity="0.22"/>
    <path d="${d}" fill="${fill}" stroke="${stroke}" stroke-width="1.65" stroke-linejoin="round"/>
    <!-- Faint notebook ruled lines -->
    <line x1="12" y1="${fmt(H * 0.38)}" x2="${W - 12}" y2="${fmt(H * 0.38)}" stroke="#BFD0F2" stroke-width="0.6" stroke-opacity="0.35"/>
    <line x1="12" y1="${fmt(H * 0.68)}" x2="${W - 12}" y2="${fmt(H * 0.68)}" stroke="#BFD0F2" stroke-width="0.6" stroke-opacity="0.35"/>
  </svg>`;
}

// ============================================================================
// 3. 🌌 CELESTIAL (Concave Astrolabe Tarot Plaque & Ogee Crescent Arch)
// ============================================================================
function buildCelestialShape(variant: SurfaceCardVariant, W: number, H: number): string {
  const cx = W / 2;

  if (variant === 'inset' || variant === 'mention') {
    const c = 8;
    const fill = variant === 'mention' ? '#241B42' : '#1B1836';
    const stroke = variant === 'mention' ? '#F3D27A' : '#D9C28E';
    const pts = `${c},2 ${W - c},2 ${W - 2},${c} ${W - 2},${H - c} ${W - c},${H - 2} ${c},${H - 2} 2,${H - c} 2,${c}`;
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}">
      <polygon points="${pts}" fill="${fill}" fill-opacity="0.90" stroke="${stroke}" stroke-width="1.3" stroke-opacity="0.72"/>
    </svg>`;
  }

  if (variant === 'goal' || variant === 'goalDone') {
    // Pointed Celestial Ogee Arch Plaque with crown star
    const springY = 18;
    const fill = variant === 'goalDone' ? '#162830' : '#191433';
    const gold = variant === 'goalDone' ? '#8BE5C2' : '#F3D27A';
    const arch =
      `M ${cx},3 ` +
      `C ${cx + 26},3 ${W - 44},14 ${W - 6},${springY} ` +
      `L ${W - 4},${H - 10} L ${W - 10},${H - 3} ` +
      `L 10,${H - 3} L 4,${H - 10} ` +
      `L 6,${springY} ` +
      `C 44,14 ${cx - 26},3 ${cx},3 Z`;
    const inner =
      `M ${cx},8 ` +
      `C ${cx + 24},8 ${W - 46},17 ${W - 10},${springY + 3} ` +
      `L ${W - 8},${H - 12} L ${W - 12},${H - 7} ` +
      `L 12,${H - 7} L 8,${H - 12} ` +
      `L 10,${springY + 3} ` +
      `C 46,17 ${cx - 24},8 ${cx},8 Z`;
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}">
      <path d="${arch}" fill="${fill}" fill-opacity="0.92" stroke="${gold}" stroke-width="1.7" stroke-opacity="0.88"/>
      <path d="${inner}" fill="none" stroke="${gold}" stroke-width="0.75" stroke-opacity="0.48"/>
      <!-- Crown 4-point star -->
      <path d="M ${cx},7 L ${cx + 2},11.5 L ${cx + 6.5},13.5 L ${cx + 2},15.5 L ${cx},20 L ${cx - 2},15.5 L ${cx - 6.5},13.5 L ${cx - 2},11.5 Z" fill="${gold}" fill-opacity="0.92"/>
    </svg>`;
  }

  // Default / Featured / Self: Concave-Cornered Astrolabe / Tarot Plaque
  const r = 13;
  const fill = variant === 'self' ? '#1E183C' : variant === 'featured' ? '#191433' : '#16132B';
  const gold = '#F2D388';
  const outer =
    `M ${r + 2},2 L ${W - r - 2},2 ` +
    `A ${r},${r} 0 0 0 ${W - 2},${r + 2} ` +
    `L ${W - 2},${H - r - 2} ` +
    `A ${r},${r} 0 0 0 ${W - r - 2},${H - 2} ` +
    `L ${r + 2},${H - 2} ` +
    `A ${r},${r} 0 0 0 2,${H - r - 2} ` +
    `L 2,${r + 2} ` +
    `A ${r},${r} 0 0 0 ${r + 2},2 Z`;
  const r2 = 10;
  const inner =
    `M ${r2 + 6},6 L ${W - r2 - 6},6 ` +
    `A ${r2},${r2} 0 0 0 ${W - 6},${r2 + 6} ` +
    `L ${W - 6},${H - r2 - 6} ` +
    `A ${r2},${r2} 0 0 0 ${W - r2 - 6},${H - 6} ` +
    `L ${r2 + 6},${H - 6} ` +
    `A ${r2},${r2} 0 0 0 6,${H - r2 - 6} ` +
    `L 6,${r2 + 6} ` +
    `A ${r2},${r2} 0 0 0 ${r2 + 6},6 Z`;

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}">
    <path d="${outer}" fill="${fill}" fill-opacity="0.90" stroke="${gold}" stroke-width="1.65" stroke-opacity="0.86"/>
    <path d="${inner}" fill="none" stroke="${gold}" stroke-width="0.7" stroke-opacity="0.44"/>
    <!-- Tiny 4-point gold stars nestled inside the concave corner cutouts -->
    <circle cx="5" cy="5" r="2.1" fill="${gold}" fill-opacity="0.88"/>
    <circle cx="${W - 5}" cy="5" r="2.1" fill="${gold}" fill-opacity="0.88"/>
    <circle cx="5" cy="${H - 5}" r="2.1" fill="${gold}" fill-opacity="0.88"/>
    <circle cx="${W - 5}" cy="${H - 5}" r="2.1" fill="${gold}" fill-opacity="0.88"/>
    <!-- Subtle central astrolabe ring watermark -->
    <circle cx="${cx}" cy="${fmt(H / 2)}" r="${fmt(Math.min(W, H) * 0.32)}" fill="none" stroke="${gold}" stroke-width="0.6" stroke-opacity="0.14"/>
  </svg>`;
}

// ============================================================================
// 4. ⛪ STAINED GLASS (Gothic Lancet Arch & Chamfered Cathedral Leaded Panel)
// ============================================================================
function buildStainedShape(variant: SurfaceCardVariant, W: number, H: number): string {
  const cx = W / 2;
  const lead = '#231D29';

  if (variant === 'inset' || variant === 'mention') {
    const c = 8;
    const fill = variant === 'mention' ? '#FFF0F3' : '#FAF5EB';
    const pts = `${c},2 ${W - c},2 ${W - 2},${c} ${W - 2},${H - c} ${W - c},${H - 2} ${c},${H - 2} 2,${H - c} 2,${c}`;
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}">
      <polygon points="${pts}" fill="${fill}" fill-opacity="0.93" stroke="${lead}" stroke-width="1.8"/>
    </svg>`;
  }

  if (variant === 'goal' || variant === 'goalDone') {
    // True Cathedral Pointed Gothic Lancet Arch Window with jewel-toned crown panes
    const springY = 20;
    const fill = variant === 'goalDone' ? '#F1FBF3' : '#FCF7EE';
    const arch =
      `M ${cx},2 ` +
      `Q ${cx + W * 0.28},5 ${W - 3},${springY} ` +
      `L ${W - 3},${H - 4} L 3,${H - 4} L 3,${springY} ` +
      `Q ${cx - W * 0.28},5 ${cx},2 Z`;
    const crownBand =
      `M ${cx},2 ` +
      `Q ${cx + W * 0.28},5 ${W - 3},${springY} ` +
      `L ${W - 3},${springY + 4} L 3,${springY + 4} L 3,${springY} ` +
      `Q ${cx - W * 0.28},5 ${cx},2 Z`;
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}">
      <path d="${arch}" transform="translate(0,2.5)" fill="${lead}" fill-opacity="0.22"/>
      <path d="${arch}" fill="${fill}" fill-opacity="0.94"/>
      <!-- Jewel-toned stained glass crown segments -->
      <path d="${crownBand}" fill="#3B82C4" fill-opacity="0.26"/>
      <polygon points="${cx},2 ${cx + 42},10 ${cx + 26},${springY + 4} ${cx - 26},${springY + 4} ${cx - 42},10" fill="#D94E6A" fill-opacity="0.24"/>
      <polygon points="${cx},2 ${cx + 16},14 ${cx},${springY + 4} ${cx - 16},14" fill="#F2B84B" fill-opacity="0.34"/>
      <!-- Lead came dividers in the arch crown -->
      <line x1="3" y1="${springY + 4}" x2="${W - 3}" y2="${springY + 4}" stroke="${lead}" stroke-width="1.6"/>
      <line x1="${cx}" y1="2" x2="${cx}" y2="${springY + 4}" stroke="${lead}" stroke-width="1.3"/>
      <line x1="${cx - 42}" y1="10" x2="${cx - 26}" y2="${springY + 4}" stroke="${lead}" stroke-width="1.2"/>
      <line x1="${cx + 42}" y1="10" x2="${cx + 26}" y2="${springY + 4}" stroke="${lead}" stroke-width="1.2"/>
      <!-- Outer heavy lead came frame -->
      <path d="${arch}" fill="none" stroke="${lead}" stroke-width="2.4"/>
    </svg>`;
  }

  // Default / Featured / Self: Stepped-Shoulder Cathedral Leaded Glass Panel with Jewel Corner Quarries
  const c = 14;
  const fill = variant === 'self' ? '#FFF9EE' : '#FCF7EF';
  const outer =
    `M ${c},2 L ${W - c},2 L ${W - 2},${c} ` +
    `L ${W - 2},${H - c} L ${W - c},${H - 2} ` +
    `L ${c},${H - 2} L 2,${H - c} L 2,${c} Z`;
  const inner =
    `M ${c + 5},7 L ${W - c - 5},7 L ${W - 7},${c + 5} ` +
    `L ${W - 7},${H - c - 5} L ${W - c - 5},${H - 7} ` +
    `L ${c + 5},${H - 7} L 7,${H - c - 5} L 7,${c + 5} Z`;

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}">
    <path d="${outer}" transform="translate(0,2.5)" fill="${lead}" fill-opacity="0.20"/>
    <path d="${outer}" fill="${fill}" fill-opacity="0.94"/>
    <!-- Translucent jewel-toned corner quarry panes -->
    <polygon points="${c},2 ${c + 16},2 ${c + 5},7 7,${c + 5} 2,${c + 16} 2,${c}" fill="#C94262" fill-opacity="0.34" stroke="${lead}" stroke-width="1.2"/>
    <polygon points="${W - c},2 ${W - c - 16},2 ${W - c - 5},7 ${W - 7},${c + 5} ${W - 2},${c + 16} ${W - 2},${c}" fill="#2E75B8" fill-opacity="0.34" stroke="${lead}" stroke-width="1.2"/>
    <polygon points="${c},${H - 2} ${c + 16},${H - 2} ${c + 5},${H - 7} 7,${H - c - 5} 2,${H - c - 16} 2,${H - c}" fill="#2D8F6F" fill-opacity="0.32" stroke="${lead}" stroke-width="1.2"/>
    <polygon points="${W - c},${H - 2} ${W - c - 16},${H - 2} ${W - c - 5},${H - 7} ${W - 7},${H - c - 5} ${W - 2},${H - c - 16} ${W - 2},${H - c}" fill="#E6A635" fill-opacity="0.36" stroke="${lead}" stroke-width="1.2"/>
    <!-- Inner lead came border -->
    <path d="${inner}" fill="none" stroke="${lead}" stroke-width="1.1" stroke-opacity="0.52"/>
    <!-- Outer heavy lead came border -->
    <path d="${outer}" fill="none" stroke="${lead}" stroke-width="2.3"/>
  </svg>`;
}
