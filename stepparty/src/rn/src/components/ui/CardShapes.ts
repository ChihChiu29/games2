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
      // Shinto Shrine Torii Gate / Temple Nameboard (Hengaku) with curved Kasagi roof
      return { paddingTop: 26, paddingBottom: 15, paddingLeft: 18, paddingRight: 18 };
    }
    if (variant === 'goal' || variant === 'goalDone') {
      // Ornate Shinto Ema wooden wish plaque with pitched eaves & Shide streamers
      return { paddingTop: 29, paddingBottom: 15, paddingLeft: 18, paddingRight: 18 };
    }
    if (variant === 'self') {
      // Royal Master Kakemono hanging scroll with protruding rollers & Futai wind-ribbons
      return { paddingTop: 22, paddingBottom: 20, paddingLeft: 20, paddingRight: 20 };
    }
    if (variant === 'mention') {
      // Omamori temple lucky charm tag
      return { paddingTop: 15, paddingBottom: 13, paddingLeft: 16, paddingRight: 16 };
    }
    // Default: Cloud-notched Kumo-gata Nishiki-e woodblock print sheet
    return { paddingTop: 16, paddingBottom: 16, paddingLeft: 18, paddingRight: 18 };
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
// 1. 🌊 UKIYO-E — 4 Distinct Iconic Edo Artifacts:
//    featured -> Shinto Torii Gate / Hengaku Temple Nameboard
//    goal     -> Ornate Ema Wish Plaque with Shide Paper Streamers
//    self     -> Royal Master Kakemono Scroll with Futai Ribbons & Gold Kimpaku
//    default  -> Cloud-Notched Kumo-gata Nishiki-e Woodblock Print Sheet
//    mention  -> Omamori Lucky Charm Tag
// ============================================================================
function buildUkiyoeShape(variant: SurfaceCardVariant, W: number, H: number): string {
  const cx = W / 2;

  if (variant === 'inset') {
    // Concave Kumo washi note slip
    const r = 6;
    const p =
      `M ${r + 2},2 L ${W - r - 2},2 A ${r},${r} 0 0 0 ${W - 2},${r + 2} ` +
      `L ${W - 2},${H - r - 2} A ${r},${r} 0 0 0 ${W - r - 2},${H - 2} ` +
      `L ${r + 2},${H - 2} A ${r},${r} 0 0 0 2,${H - r - 2} ` +
      `L 2,${r + 2} A ${r},${r} 0 0 0 ${r + 2},2 Z`;
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}">
      <path d="${p}" fill="#F7EEDB" fill-opacity="0.95" stroke="#142030" stroke-width="1.5"/>
    </svg>`;
  }

  if (variant === 'mention') {
    // Vermilion-lacquered Omamori (御守り) temple charm pouch silhouette
    const cut = 14;
    const p =
      `M ${cut},2 L ${W - cut},2 L ${W - 2},${cut} L ${W - 2},${H - 4} ` +
      `L ${W - 6},${H - 2} L 6,${H - 2} L 2,${H - 4} L 2,${cut} Z`;
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}">
      <path d="${p}" transform="translate(2,3)" fill="#142030" fill-opacity="0.20"/>
      <path d="${p}" fill="#FDEEE6" fill-opacity="0.97" stroke="#C83E2B" stroke-width="2"/>
      <!-- Brocade top ribbon & knot -->
      <line x1="${cut + 4}" y1="6.5" x2="${W - cut - 4}" y2="6.5" stroke="#D49A2A" stroke-width="1.6"/>
      <circle cx="${cx}" cy="6.5" r="2.6" fill="#C83E2B" stroke="#F4D37A" stroke-width="1"/>
    </svg>`;
  }

  if (variant === 'featured') {
    // Shinto Shrine Torii Gate / Temple Nameboard (扁額) with curved upturned Kasagi roof beam!
    const pillarL = 10;
    const pillarR = W - 10;
    const topBodyY = 17;
    const botY = H - 5;
    // Curved upturned Kasagi roof silhouette
    const kasagiTop =
      `M 1,6 Q ${cx},14 ${W - 1},6 L ${W - 4},13 Q ${cx},20 4,13 Z`;
    const shimaki =
      `M 3,12 Q ${cx},19 ${W - 3},12 L ${W - 6},17 Q ${cx},23 6,17 Z`;
    const board =
      `M ${pillarL},${topBodyY} L ${pillarR},${topBodyY} L ${pillarR},${botY - 6} ` +
      `Q ${pillarR},${botY} ${pillarR - 6},${botY} L ${pillarL + 6},${botY} ` +
      `Q ${pillarL},${botY} ${pillarL},${botY - 6} Z`;
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}">
      <!-- Cast shadow -->
      <path d="${board}" transform="translate(0,3.5)" fill="#142030" fill-opacity="0.24"/>
      <!-- Main temple nameboard washi panel -->
      <path d="${board}" fill="#FCF5E6" fill-opacity="0.97" stroke="#142030" stroke-width="2"/>
      <!-- Twin vermilion shrine pillars along left & right edges -->
      <rect x="${pillarL}" y="${topBodyY}" width="5" height="${botY - topBodyY}" fill="#C83E2B"/>
      <rect x="${pillarR - 5}" y="${topBodyY}" width="5" height="${botY - topBodyY}" fill="#C83E2B"/>
      <!-- Inner Edo-gold frame rule -->
      <rect x="${pillarL + 8}" y="${topBodyY + 5}" width="${W - 36}" height="${botY - topBodyY - 10}" fill="none" stroke="#D49A2A" stroke-width="0.9" stroke-opacity="0.65"/>
      <!-- Upturned Vermilion Shimaki & Black Sumi-Ink Kasagi Roof Cap -->
      <path d="${shimaki}" fill="#C83E2B" stroke="#142030" stroke-width="1.3"/>
      <path d="${kasagiTop}" fill="#142030" stroke="#142030" stroke-width="1"/>
      <!-- Gold Kazarikanagu studs & central shrine crest -->
      <circle cx="${cx}" cy="13.5" r="3" fill="#D49A2A" stroke="#142030" stroke-width="1"/>
      <circle cx="${pillarL + 2.5}" cy="${botY - 5}" r="1.8" fill="#D49A2A"/>
      <circle cx="${pillarR - 2.5}" cy="${botY - 5}" r="1.8" fill="#D49A2A"/>
      <!-- Subtle dark plinth feet -->
      <rect x="${pillarL - 2}" y="${botY - 3}" width="9" height="4" rx="1" fill="#142030"/>
      <rect x="${pillarR - 7}" y="${botY - 3}" width="9" height="4" rx="1" fill="#142030"/>
    </svg>`;
  }

  if (variant === 'goal' || variant === 'goalDone') {
    // Ornate Shinto Ema (絵馬) Wooden Wish Plaque with dramatic upturned eaves & Shide paper streamers
    const eaveY = 23;
    const bodyX = 9;
    const botY = H - 4;
    const fill = variant === 'goalDone' ? '#EFF7EE' : '#FBF0D6';
    const roofFill = variant === 'goalDone' ? '#1F635B' : '#143559';
    const plaque =
      `M ${cx},5 ` +
      `Q ${cx + W * 0.25},14 ${W - 2},${eaveY - 3} ` +
      `L ${W - bodyX},${eaveY + 3} ` +
      `L ${W - bodyX},${botY} ` +
      `L ${bodyX},${botY} ` +
      `L ${bodyX},${eaveY + 3} ` +
      `L 2,${eaveY - 3} ` +
      `Q ${cx - W * 0.25},14 ${cx},5 Z`;
    const inner =
      `M ${cx},12 L ${W - bodyX - 4},${eaveY + 5} L ${W - bodyX - 4},${botY - 4} ` +
      `L ${bodyX + 4},${botY - 4} L ${bodyX + 4},${eaveY + 5} Z`;
    const roofBeam =
      `M ${cx},2 ` +
      `Q ${cx + W * 0.26},11 ${W - 1},${eaveY - 5} ` +
      `L ${W - 3},${eaveY + 2} ` +
      `Q ${cx + W * 0.24},17 ${cx},9.5 ` +
      `Q ${cx - W * 0.24},17 3,${eaveY + 2} ` +
      `L 1,${eaveY - 5} ` +
      `Q ${cx - W * 0.26},11 ${cx},2 Z`;
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}">
      <path d="${plaque}" transform="translate(0,3.5)" fill="#142030" fill-opacity="0.22"/>
      <path d="${plaque}" fill="${fill}" fill-opacity="0.97" stroke="#142030" stroke-width="2"/>
      <!-- Warm Hinoki cypress wood grain wisps -->
      <line x1="${bodyX + 10}" y1="${eaveY + 22}" x2="${W - bodyX - 10}" y2="${eaveY + 22}" stroke="#D49A2A" stroke-width="0.7" stroke-opacity="0.26"/>
      <line x1="${bodyX + 16}" y1="${botY - 16}" x2="${W - bodyX - 16}" y2="${botY - 16}" stroke="#D49A2A" stroke-width="0.7" stroke-opacity="0.26"/>
      <path d="${inner}" fill="none" stroke="#C83E2B" stroke-width="0.95" stroke-opacity="0.58"/>
      <!-- Curved pagoda roof beam with gold ridge trim -->
      <path d="${roofBeam}" fill="${roofFill}" stroke="#142030" stroke-width="1.4"/>
      <path d="M ${cx},4 Q ${cx + W * 0.24},12 ${W - 5},${eaveY - 2} M ${cx},4 Q ${cx - W * 0.24},12 5,${eaveY - 2}" fill="none" stroke="#D49A2A" stroke-width="1" stroke-opacity="0.82"/>
      <!-- Twin sacred white Shide (紙垂) lightning paper streamers at eaves -->
      <polygon points="10,${eaveY + 1} 16,${eaveY + 1} 14,${eaveY + 7} 17,${eaveY + 9} 13,${eaveY + 16} 9,${eaveY + 13} 12,${eaveY + 8} 9,${eaveY + 6}" fill="#FFFFFF" stroke="#142030" stroke-width="0.9"/>
      <polygon points="${W - 10},${eaveY + 1} ${W - 16},${eaveY + 1} ${W - 14},${eaveY + 7} ${W - 17},${eaveY + 9} ${W - 13},${eaveY + 16} ${W - 9},${eaveY + 13} ${W - 12},${eaveY + 8} ${W - 9},${eaveY + 6}" fill="#FFFFFF" stroke="#142030" stroke-width="0.9"/>
      <!-- Crimson & Gold Shimenawa hanging knot -->
      <circle cx="${cx}" cy="13" r="3.6" fill="#C83E2B" stroke="#F4D37A" stroke-width="1.2"/>
      <path d="M ${cx - 3},15.5 L ${cx - 8},22 M ${cx + 3},15.5 L ${cx + 8},22" stroke="#C83E2B" stroke-width="1.8" stroke-linecap="round"/>
    </svg>`;
  }

  if (variant === 'self') {
    // Royal Master Kakemono (掛軸) Hanging Silk Scroll with Futai Wind-Ribbons & Gold Kimpaku Leaf!
    const paperX = 10;
    const paperW = W - 20;
    const topRollerY = 2;
    const botRollerY = H - 12;
    const rollerH = 10;
    const capW = 10;
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}">
      <!-- Cast scroll shadow -->
      <rect x="${paperX + 2}" y="12" width="${paperW}" height="${H - 22}" rx="1" fill="#142030" fill-opacity="0.22"/>
      <rect x="2" y="${botRollerY + 3}" width="${W - 4}" height="${rollerH}" rx="4" fill="#142030" fill-opacity="0.28"/>

      <!-- Warm gilded washi scroll body -->
      <rect x="${paperX}" y="11" width="${paperW}" height="${H - 22}" fill="#FFF9EB" fill-opacity="0.98" stroke="#142030" stroke-width="1.9"/>

      <!-- Shimmering Edo gold-leaf Kimpaku (金箔) square patches in corners -->
      <rect x="${paperX + 4}" y="20" width="22" height="18" fill="#E9C46A" fill-opacity="0.22"/>
      <rect x="${paperX + 18}" y="28" width="14" height="12" fill="#E9C46A" fill-opacity="0.16"/>
      <rect x="${W - paperX - 28}" y="${H - 42}" width="24" height="20" fill="#E9C46A" fill-opacity="0.24"/>
      <rect x="${W - paperX - 42}" y="${H - 34}" width="16" height="12" fill="#E9C46A" fill-opacity="0.16"/>

      <!-- Subtle sumi-ink wave flourish watermark in lower-right corner -->
      <path d="M ${W - 76},${H - 22} Q ${W - 56},${H - 36} ${W - 36},${H - 24} Q ${W - 24},${H - 18} ${W - 16},${H - 26}" fill="none" stroke="#163A5F" stroke-width="1.3" stroke-opacity="0.18"/>

      <!-- Rich Vermilion Silk Brocade Mounting Bands (Hyogu 表具) -->
      <rect x="${paperX + 1}" y="11" width="${paperW - 2}" height="6" fill="#C83E2B"/>
      <line x1="${paperX + 1}" y1="17.5" x2="${W - paperX - 1}" y2="17.5" stroke="#D49A2A" stroke-width="1.3"/>
      <rect x="${paperX + 1}" y="${H - 17}" width="${paperW - 2}" height="6" fill="#C83E2B"/>
      <line x1="${paperX + 1}" y1="${H - 17.5}" x2="${W - paperX - 1}" y2="${H - 17.5}" stroke="#D49A2A" stroke-width="1.3"/>

      <!-- Twin hanging silk Futai (風帯) wind-ribbons draped from top roller -->
      <path d="M ${cx - 42},11 L ${cx - 34},11 L ${cx - 34},23 L ${cx - 38},20 L ${cx - 42},23 Z" fill="#143559" stroke="#D49A2A" stroke-width="0.9"/>
      <path d="M ${cx + 34},11 L ${cx + 42},11 L ${cx + 42},23 L ${cx + 38},20 L ${cx + 34},23 Z" fill="#143559" stroke="#D49A2A" stroke-width="0.9"/>

      <!-- Inner ink margin -->
      <rect x="${paperX + 4.5}" y="20" width="${paperW - 9}" height="${H - 40}" fill="none" stroke="#142030" stroke-width="0.7" stroke-opacity="0.28"/>

      <!-- Top & Bottom lacquered scroll rollers with stepped Edo-gold end-caps -->
      <rect x="${capW}" y="${topRollerY}" width="${W - capW * 2}" height="${rollerH}" fill="#143559" stroke="#142030" stroke-width="1.5"/>
      <line x1="${capW + 2}" y1="${topRollerY + 2.8}" x2="${W - capW - 2}" y2="${topRollerY + 2.8}" stroke="#6AA0CE" stroke-width="1.3" stroke-opacity="0.72"/>
      <rect x="1" y="${topRollerY + 0.5}" width="${capW}" height="${rollerH - 1}" rx="3" fill="#D49A2A" stroke="#142030" stroke-width="1.4"/>
      <rect x="${W - capW - 1}" y="${topRollerY + 0.5}" width="${capW}" height="${rollerH - 1}" rx="3" fill="#D49A2A" stroke="#142030" stroke-width="1.4"/>

      <rect x="${capW}" y="${botRollerY}" width="${W - capW * 2}" height="${rollerH}" fill="#143559" stroke="#142030" stroke-width="1.5"/>
      <line x1="${capW + 2}" y1="${botRollerY + 2.8}" x2="${W - capW - 2}" y2="${botRollerY + 2.8}" stroke="#6AA0CE" stroke-width="1.3" stroke-opacity="0.72"/>
      <rect x="1" y="${botRollerY + 0.5}" width="${capW}" height="${rollerH - 1}" rx="3" fill="#D49A2A" stroke="#142030" stroke-width="1.4"/>
      <rect x="${W - capW - 1}" y="${botRollerY + 0.5}" width="${capW}" height="${rollerH - 1}" rx="3" fill="#D49A2A" stroke="#142030" stroke-width="1.4"/>
    </svg>`;
  }

  // Default: Cloud-Notched Kumo-gata Nishiki-e Woodblock Print Sheet (浮世絵版画)
  const r = 12;
  const outer =
    `M ${r + 2},2 L ${W - r - 2},2 ` +
    `A ${r},${r} 0 0 0 ${W - 2},${r + 2} ` +
    `L ${W - 2},${H - r - 2} ` +
    `A ${r},${r} 0 0 0 ${W - r - 2},${H - 2} ` +
    `L ${r + 2},${H - 2} ` +
    `A ${r},${r} 0 0 0 2,${H - r - 2} ` +
    `L 2,${r + 2} ` +
    `A ${r},${r} 0 0 0 ${r + 2},2 Z`;
  const r2 = 9;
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
    <path d="${outer}" transform="translate(2,3)" fill="#142030" fill-opacity="0.22"/>
    <path d="${outer}" fill="#FCF6EA" fill-opacity="0.96" stroke="#142030" stroke-width="2"/>
    <!-- Edo gold suyarigasumi corner accents -->
    <rect x="16" y="6" width="38" height="3.5" rx="1.5" fill="#D49A2A" fill-opacity="0.48"/>
    <rect x="${W - 54}" y="${H - 9.5}" width="38" height="3.5" rx="1.5" fill="#D49A2A" fill-opacity="0.48"/>
    <!-- Inner woodblock print frame -->
    <path d="${inner}" fill="none" stroke="#163A5F" stroke-width="0.9" stroke-opacity="0.42"/>
    <!-- Tiny vermilion woodblock Kento registration pips in concave cutouts -->
    <circle cx="5.5" cy="5.5" r="2.1" fill="#C83E2B"/>
    <circle cx="${W - 5.5}" cy="5.5" r="2.1" fill="#C83E2B"/>
    <circle cx="5.5" cy="${H - 5.5}" r="2.1" fill="#C83E2B"/>
    <circle cx="${W - 5.5}" cy="${H - 5.5}" r="2.1" fill="#C83E2B"/>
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
