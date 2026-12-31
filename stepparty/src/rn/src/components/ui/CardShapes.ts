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
  return (
    theme === 'ukiyoe' ||
    theme === 'sketch' ||
    theme === 'celestial' ||
    theme === 'stained' ||
    theme === 'relief'
  );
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
      // Surging Hokusai Great Wave (crest breaking top-left -> top-right)
      return { paddingTop: 28, paddingBottom: 22, paddingLeft: 20, paddingRight: 20 };
    }
    if (variant === 'goal' || variant === 'goalDone') {
      // Twin-crest surging tide wave
      return { paddingTop: 28, paddingBottom: 22, paddingLeft: 20, paddingRight: 20 };
    }
    if (variant === 'self') {
      // Master Hokusai Great Wave off Kanagawa (giant left-rising curling claw)
      return { paddingTop: 32, paddingBottom: 24, paddingLeft: 22, paddingRight: 20 };
    }
    if (variant === 'mention') {
      // Curling vermilion-sun wave splash
      return { paddingTop: 18, paddingBottom: 16, paddingLeft: 18, paddingRight: 18 };
    }
    // Default: Rolling cresting ocean wave (mirror swell rising toward top-right)
    return { paddingTop: 26, paddingBottom: 22, paddingLeft: 20, paddingRight: 20 };
  }
  if (theme === 'sketch') {
    if (variant === 'featured') {
      // Spiral-bound journal index-tab page with torn bottom (14px side padding keeps full room title intact)
      return { paddingTop: 28, paddingBottom: 22, paddingLeft: 14, paddingRight: 14 };
    }
    if (variant === 'goal' || variant === 'goalDone') {
      // Scalloped perforated vintage ticket / stamp cutout
      return { paddingTop: 20, paddingBottom: 20, paddingLeft: 20, paddingRight: 20 };
    }
    if (variant === 'self') {
      // Scalloped cloud-memo taped scrapbook card with notebook margin rule
      return { paddingTop: 28, paddingBottom: 22, paddingLeft: 20, paddingRight: 20 };
    }
    if (variant === 'mention') {
      // Swallowtail hand-drawn ribbon pennant banner
      return { paddingTop: 14, paddingBottom: 14, paddingLeft: 20, paddingRight: 20 };
    }
    // Default: Hand-torn deckled spiral-notebook slip with punched binder holes
    return { paddingTop: 20, paddingBottom: 20, paddingLeft: 22, paddingRight: 18 };
  }
  if (theme === 'celestial') {
    if (variant === 'featured') {
      // Waxing Crescent-Moon & Sunburst Astrolabe Crest
      return { paddingTop: 30, paddingBottom: 22, paddingLeft: 14, paddingRight: 14 };
    }
    if (variant === 'goal' || variant === 'goalDone') {
      // Pointed Zodiac Star-Gate Arch
      return { paddingTop: 32, paddingBottom: 20, paddingLeft: 20, paddingRight: 20 };
    }
    if (variant === 'self') {
      // Grand Celestial Orrery & Twin-Crescent Sanctum
      return { paddingTop: 34, paddingBottom: 22, paddingLeft: 22, paddingRight: 22 };
    }
    if (variant === 'mention') {
      return { paddingTop: 15, paddingBottom: 15, paddingLeft: 18, paddingRight: 18 };
    }
    // Default: Sculpted Crescent-Cutout Starlight Medallion (zero straight edges)
    return { paddingTop: 22, paddingBottom: 22, paddingLeft: 20, paddingRight: 20 };
  }
  if (theme === 'stained') {
    if (variant === 'featured') {
      // Cathedral Rose-Window Crowned Gothic Arch (14px side padding keeps full room title intact)
      return { paddingTop: 32, paddingBottom: 20, paddingLeft: 14, paddingRight: 14 };
    }
    if (variant === 'goal' || variant === 'goalDone') {
      // Gothic Trefoil-Crowned Pointed Lancet Window
      return { paddingTop: 30, paddingBottom: 18, paddingLeft: 18, paddingRight: 18 };
    }
    if (variant === 'self') {
      // Grand Cathedral Choir Ogee Arch & Rose Sanctum
      return { paddingTop: 34, paddingBottom: 20, paddingLeft: 20, paddingRight: 20 };
    }
    if (variant === 'mention') {
      return { paddingTop: 14, paddingBottom: 14, paddingLeft: 18, paddingRight: 18 };
    }
    // Default: Pointed Gothic Lancet-Arch & Trefoil-Footed Stained Glass Window
    return { paddingTop: 24, paddingBottom: 20, paddingLeft: 18, paddingRight: 18 };
  }
  if (theme === 'relief') {
    if (variant === 'featured') {
      return { paddingTop: 28, paddingBottom: 24, paddingLeft: 14, paddingRight: 14 };
    }
    if (variant === 'self') {
      return { paddingTop: 30, paddingBottom: 24, paddingLeft: 20, paddingRight: 20 };
    }
    if (variant === 'goal' || variant === 'goalDone') {
      return { paddingTop: 28, paddingBottom: 22, paddingLeft: 18, paddingRight: 18 };
    }
    if (variant === 'mention') {
      return { paddingTop: 15, paddingBottom: 15, paddingLeft: 18, paddingRight: 18 };
    }
    return { paddingTop: 24, paddingBottom: 22, paddingLeft: 18, paddingRight: 18 };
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
  } else if (theme === 'relief') {
    svg = buildReliefShape(variant, W, H);
  }

  if (SHAPE_CACHE.size >= MAX_CACHE) {
    const firstKey = SHAPE_CACHE.keys().next().value;
    if (firstKey !== undefined) SHAPE_CACHE.delete(firstKey);
  }
  SHAPE_CACHE.set(key, svg);
  return svg;
}

// ============================================================================
// 1. 🌊 UKIYO-E — EVERY CARD IS A BREAKING HOKUSAI GREAT WAVE (浮世繪海浪)!
//    featured -> Left-rising curling Great Wave with sunlit vermilion sky peek
//    goal     -> Twin-crest surging ocean tide wave
//    self     -> Monumental Great Wave off Kanagawa with giant seafoam claws
//    default  -> Mirror rolling cresting wave (surging toward top-right)
//    inset    -> Drifting seafoam wave-wisp
//    mention  -> Vermilion-sun curling splash
// ============================================================================
function buildUkiyoeShape(variant: SurfaceCardVariant, W: number, H: number): string {
  const cx = W / 2;
  const cy = H / 2;

  if (variant === 'inset') {
    // Organic undulating seafoam wave-wisp
    const p =
      `M 8,${fmt(cy)} ` +
      `Q 10,4 ${fmt(W * 0.28)},5 ` +
      `Q ${fmt(cx)},0 ${fmt(W * 0.74)},6 ` +
      `Q ${W - 6},4 ${W - 6},${fmt(cy)} ` +
      `Q ${W - 10},${H - 3} ${fmt(W * 0.72)},${H - 5} ` +
      `Q ${fmt(cx)},${H} ${fmt(W * 0.26)},${H - 5} ` +
      `Q 6,${H - 3} 8,${fmt(cy)} Z`;
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}">
      <path d="${p}" fill="#FAF4E6" fill-opacity="0.93" stroke="#163A5F" stroke-width="1.35"/>
    </svg>`;
  }

  if (variant === 'mention') {
    // Curling wave-crest splash with vermilion sunset accent
    const p =
      `M 10,${H - 8} ` +
      `C 2,${fmt(H * 0.62)} 4,14 28,6 ` +
      `Q ${fmt(W * 0.52)},1 ${fmt(W * 0.78)},12 ` +
      `Q ${W - 4},18 ${W - 6},${fmt(H * 0.56)} ` +
      `Q ${W - 3},${H - 6} ${fmt(W * 0.74)},${H - 4} ` +
      `Q ${fmt(cx)},${H - 10} ${fmt(W * 0.26)},${H - 3} ` +
      `Q 14,${H - 2} 10,${H - 8} Z`;
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}">
      <path d="${p}" transform="translate(2,3)" fill="#142030" fill-opacity="0.22"/>
      <path d="${p}" fill="#FDEEE4" fill-opacity="0.97" stroke="#C83E2B" stroke-width="2"/>
      <path d="M 16,13 Q ${fmt(W * 0.36)},4 ${fmt(W * 0.58)},11" fill="none" stroke="#143559" stroke-width="2" stroke-linecap="round"/>
      <circle cx="${W - 18}" cy="11" r="2.4" fill="#C83E2B"/>
    </svg>`;
  }

  // Helper: rolling 3-swell ocean base from right (W-10, H-12) to left (10, H-12)
  const waveBottomPath =
    `Q ${fmt(W * 0.84)},${H - 1} ${fmt(W * 0.68)},${H - 12} ` +
    `Q ${fmt(W * 0.50)},${H + 1} ${fmt(W * 0.32)},${H - 12} ` +
    `Q ${fmt(W * 0.16)},${H - 1} 10,${H - 14}`;

  const innerBottomPath =
    `Q ${fmt(W * 0.84)},${H - 10} ${fmt(W * 0.68)},${H - 18} ` +
    `Q ${fmt(W * 0.50)},${H - 9} ${fmt(W * 0.32)},${H - 18} ` +
    `Q ${fmt(W * 0.16)},${H - 10} 15,${H - 18}`;

  if (variant === 'featured') {
    // Left-rising Great Wave crest arching across top with white seafoam claws & vermilion sun peek!
    const waveOuter =
      `M 10,${H - 14} ` +
      `C 0,${fmt(H * 0.68)} 1,22 28,8 ` +
      `C 56,-2 98,2 132,14 ` +
      `Q ${fmt(W * 0.62)},22 ${fmt(W * 0.82)},10 ` +
      `Q ${W - 12},4 ${W - 4},22 ` +
      `C ${W},${fmt(H * 0.52)} ${W - 2},${fmt(H * 0.78)} ${W - 10},${H - 14} ` +
      `${waveBottomPath} Z`;

    const foamHeart =
      `M 15,${H - 18} ` +
      `C 10,${fmt(H * 0.66)} 11,28 30,19 ` +
      `Q ${fmt(W * 0.36)},13 ${fmt(W * 0.64)},22 ` +
      `Q ${fmt(W * 0.84)},16 ${W - 13},25 ` +
      `C ${W - 9},${fmt(H * 0.52)} ${W - 10},${fmt(H * 0.76)} ${W - 15},${H - 18} ` +
      `${innerBottomPath} Z`;

    // Hokusai sculpted white seafoam claws breaking off top-left crest
    const foamClaw =
      `M 14,22 C 26,4 64,-2 104,6 C 122,10 136,16 146,23 ` +
      `C 132,18 118,21 108,16 C 98,22 82,16 68,18 C 52,14 34,20 22,28 Z`;

    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}">
      <!-- Vermilion sun peeking behind right wave trough -->
      <circle cx="${W - 36}" cy="16" r="14" fill="#C83E2B" fill-opacity="0.82"/>
      <!-- Cast ocean shadow -->
      <path d="${waveOuter}" transform="translate(0,4)" fill="#142030" fill-opacity="0.26"/>
      <!-- Deep Prussian-indigo outer surging wave body -->
      <path d="${waveOuter}" fill="#143559" stroke="#142030" stroke-width="2.1"/>
      <!-- Mid-tone Hiroshige blue wave swell band along bottom -->
      <path d="M 10,${H - 14} Q ${fmt(W * 0.25)},${H - 28} ${fmt(cx)},${H - 18} Q ${fmt(W * 0.78)},${H - 10} ${W - 10},${H - 14} ${waveBottomPath} Z" fill="#2B6290" fill-opacity="0.72"/>
      <!-- Luminous ivory seafoam wave-heart (high contrast readable interior) -->
      <path d="${foamHeart}" fill="#FCF6E8" fill-opacity="0.96" stroke="#2D6699" stroke-width="1.2"/>
      <!-- Curved woodblock water striations along bottom trough -->
      <path d="M 22,${H - 11} Q ${fmt(W * 0.34)},${H - 20} ${fmt(W * 0.54)},${H - 11} Q ${fmt(W * 0.74)},${H - 4} ${W - 22},${H - 11}" fill="none" stroke="#78AED4" stroke-width="1.4" stroke-opacity="0.85"/>
      <!-- Sculpted Hokusai white seafoam claws cresting over top-left -->
      <path d="${foamClaw}" fill="#FFFFFF" stroke="#142030" stroke-width="1.3"/>
      <!-- Flying seafoam spray droplets -->
      <circle cx="154" cy="14" r="2.8" fill="#FFFFFF" stroke="#142030" stroke-width="0.9"/>
      <circle cx="164" cy="19" r="2.1" fill="#FFFFFF" stroke="#142030" stroke-width="0.8"/>
      <circle cx="144" cy="7" r="2.0" fill="#FFFFFF" stroke="#142030" stroke-width="0.8"/>
    </svg>`;
  }

  if (variant === 'goal' || variant === 'goalDone') {
    // Twin-crest surging ocean tide wave (cresting from left & right toward center)
    const outerFill = variant === 'goalDone' ? '#1A5E56' : '#143559';
    const midFill = variant === 'goalDone' ? '#328A7E' : '#2B6290';
    const heartFill = variant === 'goalDone' ? '#F0F9F4' : '#FBF3DF';

    const waveOuter =
      `M 10,${H - 14} ` +
      `C 0,${fmt(H * 0.65)} 2,20 26,8 ` +
      `Q ${fmt(W * 0.28)},-1 ${fmt(cx)},14 ` +
      `Q ${fmt(W * 0.72)},-1 ${W - 26},8 ` +
      `C ${W - 2},20 ${W},${fmt(H * 0.65)} ${W - 10},${H - 14} ` +
      `${waveBottomPath} Z`;

    const foamHeart =
      `M 15,${H - 18} ` +
      `C 10,${fmt(H * 0.65)} 12,26 28,19 ` +
      `Q ${fmt(W * 0.30)},13 ${fmt(cx)},21 ` +
      `Q ${fmt(W * 0.70)},13 ${W - 28},19 ` +
      `C ${W - 12},26 ${W - 10},${fmt(H * 0.65)} ${W - 15},${H - 18} ` +
      `${innerBottomPath} Z`;

    const leftClaw = `M 14,20 C 26,4 58,-1 92,7 C 104,10 112,15 118,19 C 104,15 92,18 82,14 C 66,18 44,14 26,24 Z`;
    const rightClaw = `M ${W - 14},20 C ${W - 26},4 ${W - 58},-1 ${W - 92},7 C ${W - 104},10 ${W - 112},15 ${W - 118},19 C ${W - 104},15 ${W - 92},18 ${W - 82},14 C ${W - 66},18 ${W - 44},14 ${W - 26},24 Z`;

    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}">
      <path d="${waveOuter}" transform="translate(0,4)" fill="#142030" fill-opacity="0.25"/>
      <path d="${waveOuter}" fill="${outerFill}" stroke="#142030" stroke-width="2.1"/>
      <path d="M 10,${H - 14} Q ${fmt(W * 0.25)},${H - 26} ${fmt(cx)},${H - 18} Q ${fmt(W * 0.75)},${H - 10} ${W - 10},${H - 14} ${waveBottomPath} Z" fill="${midFill}" fill-opacity="0.72"/>
      <path d="${foamHeart}" fill="${heartFill}" fill-opacity="0.96" stroke="${midFill}" stroke-width="1.2"/>
      <!-- Twin breaking seafoam crests -->
      <path d="${leftClaw}" fill="#FFFFFF" stroke="#142030" stroke-width="1.25"/>
      <path d="${rightClaw}" fill="#FFFFFF" stroke="#142030" stroke-width="1.25"/>
      <!-- Center spray droplets & Edo-gold tide jewel -->
      <circle cx="${fmt(cx)}" cy="8" r="3" fill="#D49A2A" stroke="#142030" stroke-width="1"/>
      <circle cx="${fmt(cx - 14)}" cy="11" r="2.1" fill="#FFFFFF" stroke="#142030" stroke-width="0.8"/>
      <circle cx="${fmt(cx + 14)}" cy="11" r="2.1" fill="#FFFFFF" stroke="#142030" stroke-width="0.8"/>
      <path d="M 24,${H - 11} Q ${fmt(cx)},${H - 19} ${W - 24},${H - 11}" fill="none" stroke="#85C2DF" stroke-width="1.4" stroke-opacity="0.82"/>
    </svg>`;
  }

  if (variant === 'self') {
    // MONUMENTAL GREAT WAVE OFF KANAGAWA: Giant curling left-side seafoam claw + soaring wave swell!
    const waveOuter =
      `M 10,${H - 15} ` +
      `C -1,${fmt(H * 0.72)} 0,${fmt(H * 0.30)} 14,18 ` +
      `C 30,2 78,-3 128,8 ` +
      `C 158,14 176,22 204,20 ` +
      `Q ${fmt(W * 0.78)},16 ${W - 20},10 ` +
      `Q ${W - 4},10 ${W - 3},30 ` +
      `C ${W},${fmt(H * 0.58)} ${W - 1},${fmt(H * 0.80)} ${W - 10},${H - 15} ` +
      `${waveBottomPath} Z`;

    const foamHeart =
      `M 17,${H - 20} ` +
      `C 11,${fmt(H * 0.72)} 11,${fmt(H * 0.34)} 22,25 ` +
      `Q ${fmt(W * 0.34)},18 ${fmt(W * 0.62)},26 ` +
      `Q ${fmt(W * 0.84)},20 ${W - 13},28 ` +
      `C ${W - 9},${fmt(H * 0.58)} ${W - 10},${fmt(H * 0.78)} ${W - 15},${H - 20} ` +
      `${innerBottomPath} Z`;

    // Iconic multi-fingered Hokusai white seafoam claw arching over top-left
    const greatClaw =
      `M 10,32 C 14,12 42,0 84,3 C 118,5 148,14 166,26 ` +
      `C 152,21 138,24 128,18 C 116,25 100,19 88,22 ` +
      `C 74,17 58,23 46,19 C 34,25 22,26 14,38 Z`;

    // Secondary breaking crest at top-right
    const rightCurl =
      `M ${W - 76},18 Q ${W - 40},5 ${W - 12},14 Q ${W - 4},20 ${W - 8},30 ` +
      `Q ${W - 22},20 ${W - 42},22 Q ${W - 60},18 ${W - 76},18 Z`;

    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}">
      <path d="${waveOuter}" transform="translate(0,4.5)" fill="#142030" fill-opacity="0.28"/>
      <!-- Deep Prussian-indigo Great Wave hull -->
      <path d="${waveOuter}" fill="#123254" stroke="#142030" stroke-width="2.2"/>
      <!-- Sweeping Hiroshige blue outer wave bands climbing the left & bottom -->
      <path d="M 10,${H - 15} C 2,${fmt(H * 0.72)} 3,${fmt(H * 0.45)} 14,34 L 22,42 C 13,${fmt(H * 0.56)} 14,${fmt(H * 0.76)} 26,${H - 18} Q ${fmt(cx)},${H - 8} ${W - 12},${H - 15} ${waveBottomPath} Z" fill="#275E8E" fill-opacity="0.84"/>
      <!-- Warm sunlit ivory seafoam heart (crisp readable card interior) -->
      <path d="${foamHeart}" fill="#FFF9EC" fill-opacity="0.97" stroke="#1E5280" stroke-width="1.35"/>
      <!-- Delicate gold-leaf mist glow & faint wave watermark inside bottom-right -->
      <path d="M ${W - 92},${H - 24} Q ${W - 62},${H - 42} ${W - 34},${H - 26} Q ${W - 22},${H - 18} ${W - 14},${H - 28}" fill="none" stroke="#2D6699" stroke-width="1.5" stroke-opacity="0.24"/>
      <!-- Iconic Hokusai woodblock curved water striations on left wall & bottom trough -->
      <path d="M 6,${fmt(H * 0.64)} C 5,${fmt(H * 0.46)} 8,${fmt(H * 0.30)} 18,22" fill="none" stroke="#7BB4DC" stroke-width="1.5" stroke-opacity="0.78"/>
      <path d="M 22,${H - 11} Q ${fmt(W * 0.32)},${H - 21} ${fmt(W * 0.52)},${H - 11} Q ${fmt(W * 0.74)},${H - 3} ${W - 22},${H - 11}" fill="none" stroke="#7BB4DC" stroke-width="1.5" stroke-opacity="0.88"/>
      <!-- Sculpted Hokusai white seafoam claws -->
      <path d="${greatClaw}" fill="#FFFFFF" stroke="#142030" stroke-width="1.4"/>
      <path d="${rightCurl}" fill="#FFFFFF" stroke="#142030" stroke-width="1.2"/>
      <!-- Flying seafoam spray droplets & crimson sunset spark -->
      <circle cx="174" cy="16" r="3.2" fill="#FFFFFF" stroke="#142030" stroke-width="0.95"/>
      <circle cx="186" cy="22" r="2.3" fill="#FFFFFF" stroke="#142030" stroke-width="0.85"/>
      <circle cx="164" cy="8" r="2.2" fill="#FFFFFF" stroke="#142030" stroke-width="0.85"/>
      <circle cx="196" cy="15" r="1.8" fill="#FFFFFF" stroke="#142030" stroke-width="0.8"/>
    </svg>`;
  }

  // Default (Teammates, Settings, Standard Cards): Mirror Rolling Cresting Wave surging toward top-right!
  const waveOuter =
    `M 10,${H - 14} ` +
    `C 1,${fmt(H * 0.72)} 2,26 16,14 ` +
    `Q ${fmt(W * 0.24)},6 ${fmt(W * 0.46)},16 ` +
    `C ${fmt(W * 0.64)},4 ${W - 54},-2 ${W - 22},10 ` +
    `C ${W - 2},20 ${W},${fmt(H * 0.58)} ${W - 10},${H - 14} ` +
    `${waveBottomPath} Z`;

  const foamHeart =
    `M 15,${H - 18} ` +
    `C 10,${fmt(H * 0.70)} 11,30 22,22 ` +
    `Q ${fmt(W * 0.28)},16 ${fmt(W * 0.50)},23 ` +
    `Q ${fmt(W * 0.74)},14 ${W - 18},22 ` +
    `C ${W - 9},32 ${W - 10},${fmt(H * 0.68)} ${W - 15},${H - 18} ` +
    `${innerBottomPath} Z`;

  const rightClaw =
    `M ${W - 12},24 C ${W - 22},6 ${W - 58},-1 ${W - 102},7 ` +
    `C ${W - 120},10 ${W - 134},16 ${W - 144},22 ` +
    `C ${W - 128},17 ${W - 114},21 ${W - 104},16 ` +
    `C ${W - 90},21 ${W - 72},15 ${W - 56},19 ` +
    `C ${W - 40},14 ${W - 24},21 ${W - 16},29 Z`;

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}">
    <path d="${waveOuter}" transform="translate(0,4)" fill="#142030" fill-opacity="0.24"/>
    <!-- Deep Prussian-indigo outer rolling wave -->
    <path d="${waveOuter}" fill="#173D66" stroke="#142030" stroke-width="2.1"/>
    <!-- Hiroshige blue wave swell along lower trough -->
    <path d="M 10,${H - 14} Q ${fmt(W * 0.26)},${H - 26} ${fmt(cx)},${H - 18} Q ${fmt(W * 0.76)},${H - 10} ${W - 10},${H - 14} ${waveBottomPath} Z" fill="#2D6699" fill-opacity="0.72"/>
    <!-- Warm luminous ivory seafoam heart -->
    <path d="${foamHeart}" fill="#FCF6E8" fill-opacity="0.96" stroke="#2D6699" stroke-width="1.2"/>
    <!-- Sculpted Hokusai white seafoam claw breaking at top-right -->
    <path d="${rightClaw}" fill="#FFFFFF" stroke="#142030" stroke-width="1.3"/>
    <!-- Flying spray droplets off the breaking crest -->
    <circle cx="${fmt(Math.max(12, W - 152))}" cy="13" r="2.7" fill="#FFFFFF" stroke="#142030" stroke-width="0.9"/>
    <circle cx="${fmt(Math.max(6, W - 162))}" cy="18" r="2.0" fill="#FFFFFF" stroke="#142030" stroke-width="0.8"/>
    <circle cx="${fmt(Math.max(18, W - 142))}" cy="6" r="1.9" fill="#FFFFFF" stroke="#142030" stroke-width="0.8"/>
    <!-- Curved bottom water striations -->
    <path d="M 22,${H - 11} Q ${fmt(W * 0.34)},${H - 20} ${fmt(W * 0.54)},${H - 11} Q ${fmt(W * 0.74)},${H - 4} ${W - 22},${H - 11}" fill="none" stroke="#78AED4" stroke-width="1.35" stroke-opacity="0.82"/>
  </svg>`;
}

// ============================================================================
// 2. 📓 SKETCH / PAPER JOURNAL — SIGNATURE SCRAPBOOK CUTOUTS (ZERO RECTANGLES!)
//    featured -> Spiral-bound journal page with raised pastel index-tab & torn bottom
//    goal     -> Scalloped perforated vintage admission ticket / stamp cutout
//    self     -> Scalloped cloud-memo scrapbook cutout with angled washi tape & margin rule
//    default  -> Deeply hand-torn deckled spiral-notebook slip with binder holes & page curl
//    inset    -> Bowed sticky-note cutout with folded dog-ear flap & mini washi strip
//    mention  -> Swallowtail hand-drawn ribbon pennant banner
// ============================================================================
function buildSketchShape(variant: SurfaceCardVariant, W: number, H: number): string {
  const ink = '#483D6B';
  const cx = W / 2;
  const cy = H / 2;

  if (variant === 'inset') {
    // Organic bowed sticky-note cutout with prominent dog-ear fold & mini top washi strip
    const fold = Math.min(15, Math.max(10, Math.round(Math.min(W, H) * 0.22)));
    const body =
      `M 6,4 Q ${fmt(cx * 0.55)},1.5 ${fmt(W - fold - 3)},4 ` +
      `L ${fmt(W - 3)},${fmt(fold + 4)} ` +
      `Q ${fmt(W - 1)},${fmt(cy)} ${fmt(W - 4)},${fmt(H - 5)} ` +
      `Q ${fmt(cx)},${fmt(H - 1.5)} 5,${fmt(H - 5)} ` +
      `Q 1.5,${fmt(cy)} 6,4 Z`;
    const flap =
      `M ${fmt(W - fold - 3)},4 Q ${fmt(W - fold - 1)},${fmt(fold + 2)} ${fmt(W - 3)},${fmt(fold + 4)} ` +
      `L ${fmt(W - fold - 3)},${fmt(fold + 4)} Z`;
    const tapeW = Math.min(44, Math.max(24, W * 0.26));
    const tapeX = cx - tapeW / 2;
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}">
      <path d="${body}" transform="translate(1.5,2.5)" fill="#6B78A6" fill-opacity="0.18"/>
      <path d="${body}" fill="#F6F9FF" stroke="${ink}" stroke-width="1.5" stroke-linejoin="round"/>
      <path d="${flap}" fill="#D6E4FF" stroke="${ink}" stroke-width="1.2" stroke-linejoin="round"/>
      <path d="M ${fmt(tapeX)},1 L ${fmt(tapeX + tapeW)},1 L ${fmt(tapeX + tapeW - 2)},7 L ${fmt(tapeX + 2)},7 Z" fill="#FDE97A" fill-opacity="0.88" stroke="${ink}" stroke-width="1"/>
    </svg>`;
  }

  if (variant === 'mention') {
    // Hand-drawn swallowtail ribbon pennant banner
    const notch = 12;
    const ribbon =
      `M 3,4 Q ${fmt(cx)},1 ${fmt(W - 3)},4 ` +
      `L ${fmt(W - notch)},${fmt(cy)} L ${fmt(W - 3)},${fmt(H - 4)} ` +
      `Q ${fmt(cx)},${fmt(H - 1)} 3,${fmt(H - 4)} ` +
      `L ${fmt(notch)},${fmt(cy)} Z`;
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}">
      <path d="${ribbon}" transform="translate(2,3)" fill="#6B78A6" fill-opacity="0.22"/>
      <path d="${ribbon}" fill="#FFF7C2" stroke="${ink}" stroke-width="1.8" stroke-linejoin="round"/>
      <path d="M 16,7 Q ${fmt(cx)},5 ${fmt(W - 16)},7" fill="none" stroke="#FF9EBB" stroke-width="1.3" stroke-dasharray="4,3" stroke-linecap="round"/>
      <path d="M 16,${fmt(H - 7)} Q ${fmt(cx)},${fmt(H - 5)} ${fmt(W - 16)},${fmt(H - 7)}" fill="none" stroke="#FF9EBB" stroke-width="1.3" stroke-dasharray="4,3" stroke-linecap="round"/>
    </svg>`;
  }

  if (variant === 'goal' || variant === 'goalDone') {
    // Scalloped vintage admission ticket / perforated postage-stamp cutout
    const fill = variant === 'goalDone' ? '#EFFBF4' : '#FFF9E4';
    const accent = variant === 'goalDone' ? '#58C9A4' : '#FF9EBB';
    const r = 9;
    const midY = Math.round(H / 2);
    // Scalloped top & bottom edges + deep semicircular side ticket notches + concave corners
    const topSegs = Math.max(4, Math.floor((W - 32) / 30));
    const topStep = (W - 32) / topSegs;
    let topEdge = `M 16,5`;
    for (let i = 0; i < topSegs; i++) {
      const x1 = 16 + (i + 0.5) * topStep;
      const x2 = 16 + (i + 1) * topStep;
      topEdge += ` Q ${fmt(x1)},1.5 ${fmt(x2)},5`;
    }
    let botEdge = '';
    for (let i = topSegs - 1; i >= 0; i--) {
      const x1 = 16 + (i + 0.5) * topStep;
      const x0 = 16 + i * topStep;
      botEdge += ` Q ${fmt(x1)},${fmt(H - 1.5)} ${fmt(x0)},${fmt(H - 5)}`;
    }
    const ticket =
      `${topEdge} ` +
      `Q ${fmt(W - 10)},10 ${fmt(W - 5)},15 ` +
      `L ${fmt(W - 5)},${fmt(Math.max(16, midY - r))} ` +
      `A ${r},${r} 0 0 0 ${fmt(W - 5)},${fmt(Math.min(H - 16, midY + r))} ` +
      `L ${fmt(W - 5)},${fmt(H - 15)} ` +
      `Q ${fmt(W - 10)},${fmt(H - 10)} ${fmt(W - 16)},${fmt(H - 5)}` +
      `${botEdge} ` +
      `Q 10,${fmt(H - 10)} 5,${fmt(H - 15)} ` +
      `L 5,${fmt(Math.min(H - 16, midY + r))} ` +
      `A ${r},${r} 0 0 0 5,${fmt(Math.max(16, midY - r))} ` +
      `L 5,15 Q 10,10 16,5 Z`;
    const innerW = Math.max(12, W - 30);
    const innerH = Math.max(12, H - 24);
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}">
      <path d="${ticket}" transform="translate(2,3.5)" fill="#6B78A6" fill-opacity="0.22"/>
      <path d="${ticket}" fill="${fill}" stroke="${ink}" stroke-width="1.9" stroke-linejoin="round"/>
      <rect x="15" y="12" width="${fmt(innerW)}" height="${fmt(innerH)}" rx="7" fill="none" stroke="${accent}" stroke-width="1.35" stroke-dasharray="5,3.5" stroke-opacity="0.82"/>
      <!-- Tiny decorative stamp flower dot at top-right -->
      <circle cx="${fmt(W - 18)}" cy="14" r="3.4" fill="${accent}" fill-opacity="0.72" stroke="${ink}" stroke-width="1"/>
      <circle cx="${fmt(W - 18)}" cy="14" r="1.2" fill="#FDE97A"/>
    </svg>`;
  }

  if (variant === 'featured') {
    // Spiral-bound journal page with raised pastel index-tab on top-left, wire rings top-right, & torn bottom!
    const tabRight = Math.min(W * 0.56, 175);
    // Build deeply hand-torn deckled bottom edge (x: W-6 -> 6)
    const ripStep = 14;
    let botRip = '';
    for (let x = W - 6 - ripStep; x > 6; x -= ripStep) {
      const rip = Math.sin(x * 0.25 + 1.1) * 3.8 + Math.cos(x * 0.53) * 2.2;
      botRip += ` L ${fmt(x)},${fmt(H - 7 + rip)}`;
    }
    const page =
      `M 10,16 L 16,16 C 20,5 26,3 36,3 L ${fmt(tabRight - 14)},3 ` +
      `C ${fmt(tabRight - 4)},3 ${fmt(tabRight + 2)},6 ${fmt(tabRight + 8)},16 ` +
      `Q ${fmt((tabRight + W) * 0.52)},13 ${fmt(W - 7)},17 ` +
      `Q ${fmt(W - 2.5)},${fmt(cy)} ${fmt(W - 6)},${fmt(H - 7)}` +
      `${botRip} L 6,${fmt(H - 7)} ` +
      `Q 2.5,${fmt(cy)} 10,16 Z`;
    // Pastel index-tab highlight fill along the raised top tab
    const tabFill =
      `M 16,16 C 20,5 26,3 36,3 L ${fmt(tabRight - 14)},3 ` +
      `C ${fmt(tabRight - 4)},3 ${fmt(tabRight + 2)},6 ${fmt(tabRight + 8)},16 Z`;
    // Spiral binder rings along the upper-right margin
    let rings = '';
    const ringStart = Math.round(tabRight + 24);
    const ringEnd = Math.round(W - 24);
    for (let rx = ringStart; rx <= ringEnd; rx += 24) {
      rings +=
        `<circle cx="${rx}" cy="20" r="3.2" fill="#D6E4FF" stroke="${ink}" stroke-width="1.2"/>` +
        `<path d="M ${rx},19 C ${rx},8 ${rx + 9},8 ${rx + 9},19" fill="none" stroke="#FDE97A" stroke-width="3.4" stroke-linecap="round"/>` +
        `<path d="M ${rx},19 C ${rx},8 ${rx + 9},8 ${rx + 9},19" fill="none" stroke="${ink}" stroke-width="1.4" stroke-linecap="round"/>`;
    }
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}">
      <path d="${page}" transform="translate(2,3.5)" fill="#6B78A6" fill-opacity="0.22"/>
      <path d="${page}" fill="#FFFDF8" stroke="${ink}" stroke-width="1.9" stroke-linejoin="round"/>
      <path d="${tabFill}" fill="#FDE97A" fill-opacity="0.72" stroke="${ink}" stroke-width="1.5" stroke-linejoin="round"/>
      <!-- Stitched pastel pink accent line inside index tab -->
      <line x1="30" y1="10" x2="${fmt(Math.max(40, tabRight - 16))}" y2="10" stroke="#FF85A8" stroke-width="1.5" stroke-dasharray="4,3" stroke-linecap="round"/>
      ${rings}
      <!-- Faint notebook dot-rule lines -->
      <line x1="16" y1="${fmt(H * 0.48)}" x2="${fmt(W - 16)}" y2="${fmt(H * 0.48)}" stroke="#BFD0F2" stroke-width="0.7" stroke-opacity="0.48"/>
      <line x1="16" y1="${fmt(H * 0.72)}" x2="${fmt(W - 16)}" y2="${fmt(H * 0.72)}" stroke="#BFD0F2" stroke-width="0.7" stroke-opacity="0.48"/>
    </svg>`;
  }

  if (variant === 'self') {
    // Scalloped cloud-memo scrapbook cutout held by two angled pastel washi tape strips!
    const topBumps = Math.max(5, Math.floor((W - 28) / 36));
    const topStep = (W - 28) / topBumps;
    let d = `M 14,15`;
    for (let i = 0; i < topBumps; i++) {
      const mx = 14 + (i + 0.5) * topStep;
      const ex = 14 + (i + 1) * topStep;
      d += ` Q ${fmt(mx)},7 ${fmt(ex)},15`;
    }
    // Right scalloped side
    const sideBumps = Math.max(2, Math.floor((H - 30) / 34));
    const sideStep = (H - 30) / sideBumps;
    for (let i = 0; i < sideBumps; i++) {
      const my = 15 + (i + 0.5) * sideStep;
      const ey = 15 + (i + 1) * sideStep;
      d += ` Q ${fmt(W - 4)},${fmt(my)} ${fmt(W - 12)},${fmt(ey)}`;
    }
    // Bottom scalloped edge
    for (let i = topBumps - 1; i >= 0; i--) {
      const mx = 14 + (i + 0.5) * topStep;
      const ex = 14 + i * topStep;
      d += ` Q ${fmt(mx)},${fmt(H - 3)} ${fmt(ex)},${fmt(H - 13)}`;
    }
    // Left scalloped side
    for (let i = sideBumps - 1; i >= 0; i--) {
      const my = 15 + (i + 0.5) * sideStep;
      const ey = 15 + i * sideStep;
      d += ` Q 4,${fmt(my)} 14,${fmt(ey)}`;
    }
    d += ' Z';

    // Two tilted pastel washi tape strips taping the top-left & top-right corners
    const tapeLeft = `M 18,16 L 58,2 L 64,12 L 24,26 Z`;
    const tapeRight = `M ${fmt(W - 64)},12 L ${fmt(W - 58)},2 L ${fmt(W - 18)},16 L ${fmt(W - 24)},26 Z`;
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}">
      <path d="${d}" transform="translate(2,3.5)" fill="#6B78A6" fill-opacity="0.22"/>
      <path d="${d}" fill="#FFFDF4" stroke="${ink}" stroke-width="1.9" stroke-linejoin="round"/>
      <!-- Pink Japanese notebook margin line + faint horizontal rules -->
      <line x1="22" y1="20" x2="22" y2="${fmt(H - 18)}" stroke="#FF9EBB" stroke-width="1.1" stroke-opacity="0.55"/>
      <line x1="16" y1="${fmt(H * 0.42)}" x2="${fmt(W - 16)}" y2="${fmt(H * 0.42)}" stroke="#BFD0F2" stroke-width="0.7" stroke-opacity="0.45"/>
      <line x1="16" y1="${fmt(H * 0.68)}" x2="${fmt(W - 16)}" y2="${fmt(H * 0.68)}" stroke="#BFD0F2" stroke-width="0.7" stroke-opacity="0.45"/>
      <!-- Corner pastel washi tapes -->
      <path d="${tapeLeft}" fill="#FFB5C8" fill-opacity="0.88" stroke="${ink}" stroke-width="1.35" stroke-linejoin="round"/>
      <path d="${tapeRight}" fill="#FDE97A" fill-opacity="0.90" stroke="${ink}" stroke-width="1.35" stroke-linejoin="round"/>
      <!-- Tiny hand-drawn heart sticker at top-center -->
      <path d="M ${fmt(cx)},19 C ${fmt(cx)},19 ${fmt(cx - 7)},14.5 ${fmt(cx - 7)},10.5 C ${fmt(cx - 7)},8 ${fmt(cx - 4.8)},6.5 ${fmt(cx - 2.6)},6.5 C ${fmt(cx - 1.2)},6.5 ${fmt(cx - 0.3)},7.4 ${fmt(cx)},8.4 C ${fmt(cx + 0.3)},7.4 ${fmt(cx + 1.2)},6.5 ${fmt(cx + 2.6)},6.5 C ${fmt(cx + 4.8)},6.5 ${fmt(cx + 7)},8 ${fmt(cx + 7)},10.5 C ${fmt(cx + 7)},14.5 ${fmt(cx)},19 ${fmt(cx)},19 Z" fill="#FF9EBB" stroke="${ink}" stroke-width="1.3" stroke-linejoin="round"/>
    </svg>`;
  }

  // Default: Deeply hand-torn deckled spiral-notebook slip with 3 binder punch holes & curled bottom-right corner
  const step = 14;
  const curl = Math.min(16, Math.max(11, Math.round(H * 0.14)));
  let d = `M 8,8`;
  for (let x = 8 + step; x < W - 8; x += step) {
    const wave = Math.sin(x * 0.22 + 0.7) * 3.8 + Math.cos(x * 0.47) * 2.0;
    d += ` L ${fmt(x)},${fmt(7 + wave)}`;
  }
  d += ` L ${fmt(W - 6)},8`;
  d += ` Q ${fmt(W - 2.5)},${fmt(cy)} ${fmt(W - 6)},${fmt(H - curl - 5)}`;
  // Curled bottom-right paper corner
  d += ` L ${fmt(W - curl - 6)},${fmt(H - 7)}`;
  for (let x = W - curl - 6 - step; x > 8; x -= step) {
    const wave = Math.sin(x * 0.25 + 1.6) * 3.8 + Math.cos(x * 0.51) * 2.1;
    d += ` L ${fmt(x)},${fmt(H - 7.5 + wave)}`;
  }
  d += ` L 8,${fmt(H - 8)} Q 3.5,${fmt(cy)} 8,8 Z`;

  const curlFlap =
    `M ${fmt(W - 6)},${fmt(H - curl - 5)} ` +
    `Q ${fmt(W - curl - 3)},${fmt(H - curl - 3)} ${fmt(W - curl - 6)},${fmt(H - 7)} ` +
    `L ${fmt(W - curl - 6)},${fmt(H - curl - 5)} Z`;

  // 3 notebook binder punch holes along the left edge
  const holeYs = [H * 0.26, H * 0.52, H * 0.78];
  const holes = holeYs
    .map(
      hy =>
        `<circle cx="13" cy="${fmt(hy)}" r="3.1" fill="#EBF2FF" stroke="${ink}" stroke-width="1.2"/>` +
        `<path d="M 3,${fmt(hy)} Q 7,${fmt(hy - 2.5)} 12,${fmt(hy)}" fill="none" stroke="${ink}" stroke-width="1.35" stroke-linecap="round"/>`,
    )
    .join('');

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}">
    <path d="${d}" transform="translate(2,3.5)" fill="#6B78A6" fill-opacity="0.22"/>
    <path d="${d}" fill="#FFFFFF" stroke="${ink}" stroke-width="1.8" stroke-linejoin="round"/>
    <!-- Faint notebook ruled lines -->
    <line x1="22" y1="${fmt(H * 0.36)}" x2="${fmt(W - 14)}" y2="${fmt(H * 0.36)}" stroke="#BFD0F2" stroke-width="0.7" stroke-opacity="0.45"/>
    <line x1="22" y1="${fmt(H * 0.66)}" x2="${fmt(W - 14)}" y2="${fmt(H * 0.66)}" stroke="#BFD0F2" stroke-width="0.7" stroke-opacity="0.45"/>
    <!-- Curled bottom-right page corner -->
    <path d="${curlFlap}" fill="#FDE97A" fill-opacity="0.78" stroke="${ink}" stroke-width="1.3" stroke-linejoin="round"/>
    ${holes}
  </svg>`;
}

// ============================================================================
// 3. 🌌 CELESTIAL — NON-RECTANGULAR ASTROLABE, CRESCENT & STAR-GATE SILHOUETTES!
//    featured -> Crescent-Moon & Sunburst Astrolabe Dome
//    goal     -> Pointed Zodiac Star-Gate Arch with hanging starlight
//    self     -> Grand Celestial Orrery Sanctum with soaring ogee dome & orbits
//    default  -> Bowed Crescent-Cutout Starlight Medallion (zero straight edges)
//    inset    -> Curved Starlight Scroll-Arc
//    mention  -> Diamond-Pointed Shooting-Star Crest
// ============================================================================
function buildCelestialShape(variant: SurfaceCardVariant, W: number, H: number): string {
  const cx = W / 2;
  const cy = H / 2;

  // Helper: 4-point gold star path centered at (x, y) with outer radius R and inner radius r
  const star4 = (x: number, y: number, R: number, r: number) =>
    `M ${fmt(x)},${fmt(y - R)} L ${fmt(x + r)},${fmt(y - r)} L ${fmt(x + R)},${fmt(y)} ` +
    `L ${fmt(x + r)},${fmt(y + r)} L ${fmt(x)},${fmt(y + R)} L ${fmt(x - r)},${fmt(y + r)} ` +
    `L ${fmt(x - R)},${fmt(y)} L ${fmt(x - r)},${fmt(y - r)} Z`;

  if (variant === 'inset') {
    // Curved starlight scroll-arc (zero straight edges)
    const p =
      `M 12,${fmt(cy)} Q 10,3 ${fmt(W * 0.25)},4 Q ${fmt(cx)},0 ${fmt(W * 0.75)},4 ` +
      `Q ${W - 10},3 ${W - 12},${fmt(cy)} Q ${W - 10},${H - 3} ${fmt(W * 0.75)},${H - 4} ` +
      `Q ${fmt(cx)},${H} ${fmt(W * 0.25)},${H - 4} Q 10,${H - 3} 12,${fmt(cy)} Z`;
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}">
      <path d="${p}" fill="#14112B" fill-opacity="0.92" stroke="#E5CA83" stroke-width="1.25" stroke-opacity="0.72"/>
    </svg>`;
  }

  if (variant === 'mention') {
    // Diamond-pointed shooting-star crest
    const p =
      `M ${fmt(cx)},2 Q ${fmt(W * 0.80)},5 ${W - 4},${fmt(cy)} ` +
      `Q ${fmt(W * 0.80)},${H - 5} ${fmt(cx)},${H - 2} ` +
      `Q ${fmt(W * 0.20)},${H - 5} 4,${fmt(cy)} ` +
      `Q ${fmt(W * 0.20)},5 ${fmt(cx)},2 Z`;
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}">
      <path d="${p}" fill="#221942" fill-opacity="0.94" stroke="#F4D582" stroke-width="1.6"/>
      <path d="${star4(13, cy, 4.5, 1.5)}" fill="#F4D582"/>
      <path d="${star4(W - 13, cy, 4.5, 1.5)}" fill="#F4D582"/>
    </svg>`;
  }

  if (variant === 'featured') {
    // Waxing Crescent-Moon & Sunburst Astrolabe Dome (curved horizon top, bowed crescent sides, curved orbit base!)
    const gold = '#F4D582';
    const dome =
      `M 16,24 Q ${fmt(cx)},-4 ${W - 16},24 ` +
      `Q ${W - 1},${fmt(cy)} ${W - 16},${H - 18} ` +
      `Q ${fmt(cx)},${H + 2} 16,${H - 18} ` +
      `Q 1,${fmt(cy)} 16,24 Z`;
    const inner =
      `M 22,29 Q ${fmt(cx)},4 ${W - 22},29 ` +
      `Q ${W - 8},${fmt(cy)} ${W - 22},${H - 23} ` +
      `Q ${fmt(cx)},${H - 6} 22,${H - 23} ` +
      `Q 8,${fmt(cy)} 22,29 Z`;
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}">
      <path d="${dome}" fill="#14102A" fill-opacity="0.93" stroke="${gold}" stroke-width="1.85" stroke-opacity="0.92"/>
      <path d="${inner}" fill="none" stroke="${gold}" stroke-width="0.75" stroke-opacity="0.45"/>
      <!-- Glowing crescent moon & sunburst crowning the dome apex -->
      <path d="M ${fmt(cx - 5)},8 A 7,7 0 1,0 ${fmt(cx + 6)},15 A 5.2,5.2 0 1,1 ${fmt(cx - 5)},8 Z" fill="${gold}"/>
      <path d="${star4(cx + 16, 13, 3.8, 1.2)}" fill="#FAF0D2" fill-opacity="0.9"/>
      <path d="${star4(cx - 16, 13, 3.8, 1.2)}" fill="#FAF0D2" fill-opacity="0.9"/>
      <!-- Faint concentric astrolabe orbit arc inside -->
      <ellipse cx="${fmt(cx)}" cy="${fmt(cy)}" rx="${fmt(W * 0.42)}" ry="${fmt(H * 0.36)}" fill="none" stroke="${gold}" stroke-width="0.6" stroke-opacity="0.16"/>
      <path d="${star4(cx, H - 10, 4.2, 1.4)}" fill="${gold}" fill-opacity="0.88"/>
    </svg>`;
  }

  if (variant === 'goal' || variant === 'goalDone') {
    // Pointed Zodiac Star-Gate Arch (sweeping double-curved ogee starlight arch + concave moon-notched base!)
    const fill = variant === 'goalDone' ? '#12262E' : '#171232';
    const gold = variant === 'goalDone' ? '#8BE5C2' : '#F4D582';
    const springY = 26;
    const arch =
      `M ${fmt(cx)},3 ` +
      `C ${fmt(cx + 28)},5 ${W - 40},18 ${W - 10},${springY} ` +
      `Q ${W - 1},${fmt(cy + 6)} ${W - 14},${H - 18} ` +
      `A 14,14 0 0 0 ${W - 28},${H - 4} ` +
      `Q ${fmt(cx)},${H + 1} 28,${H - 4} ` +
      `A 14,14 0 0 0 14,${H - 18} ` +
      `Q 1,${fmt(cy + 6)} 10,${springY} ` +
      `C 40,18 ${fmt(cx - 28)},5 ${fmt(cx)},3 Z`;
    const inner =
      `M ${fmt(cx)},10 ` +
      `C ${fmt(cx + 26)},12 ${W - 42},23 ${W - 15},${springY + 4} ` +
      `Q ${W - 8},${fmt(cy + 6)} ${W - 19},${H - 21} ` +
      `Q ${fmt(cx)},${H - 8} 19,${H - 21} ` +
      `Q 8,${fmt(cy + 6)} 15,${springY + 4} ` +
      `C 42,23 ${fmt(cx - 26)},12 ${fmt(cx)},10 Z`;
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}">
      <path d="${arch}" fill="${fill}" fill-opacity="0.93" stroke="${gold}" stroke-width="1.85" stroke-opacity="0.92"/>
      <path d="${inner}" fill="none" stroke="${gold}" stroke-width="0.75" stroke-opacity="0.45"/>
      <!-- Radiant 8-point Polaris crown star at the pointed arch apex -->
      <path d="${star4(cx, 14, 7.5, 2.2)}" fill="${gold}"/>
      <path d="${star4(cx, 14, 4.2, 1.4)}" fill="#FFFFFF" fill-opacity="0.88"/>
      <!-- Twin hanging constellation stars in lower crescent cutouts -->
      <path d="${star4(12, H - 9, 4.0, 1.3)}" fill="${gold}" fill-opacity="0.9"/>
      <path d="${star4(W - 12, H - 9, 4.0, 1.3)}" fill="${gold}" fill-opacity="0.9"/>
    </svg>`;
  }

  if (variant === 'self') {
    // Grand Celestial Orrery & Twin-Crescent Sanctum (soaring pointed starlight dome + curved orbital flanks + crescent base!)
    const gold = '#F5D88A';
    const archH = Math.min(34, Math.round(H * 0.22));
    const sanctum =
      `M ${fmt(cx)},3 ` +
      `C ${fmt(cx + 32)},6 ${W - 44},20 ${W - 12},${archH} ` +
      `Q ${W - 1},${fmt(cy)} ${W - 12},${H - 22} ` +
      `A 18,18 0 0 0 ${W - 30},${H - 4} ` +
      `Q ${fmt(cx)},${H + 1} 30,${H - 4} ` +
      `A 18,18 0 0 0 12,${H - 22} ` +
      `Q 1,${fmt(cy)} 12,${archH} ` +
      `C 44,20 ${fmt(cx - 32)},6 ${fmt(cx)},3 Z`;
    const inner =
      `M ${fmt(cx)},11 ` +
      `C ${fmt(cx + 30)},14 ${W - 46},26 ${W - 18},${archH + 4} ` +
      `Q ${W - 8},${fmt(cy)} ${W - 18},${H - 25} ` +
      `Q ${fmt(cx)},${H - 10} 18,${H - 25} ` +
      `Q 8,${fmt(cy)} 18,${archH + 4} ` +
      `C 46,26 ${fmt(cx - 30)},14 ${fmt(cx)},11 Z`;
    const ringR = Math.min(W, H) * 0.34;
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}">
      <path d="${sanctum}" fill="#191338" fill-opacity="0.94" stroke="${gold}" stroke-width="2" stroke-opacity="0.94"/>
      <path d="${inner}" fill="none" stroke="${gold}" stroke-width="0.8" stroke-opacity="0.48"/>
      <!-- Subtle golden celestial orrery rings watermark -->
      <circle cx="${fmt(cx)}" cy="${fmt(cy)}" r="${fmt(ringR)}" fill="none" stroke="${gold}" stroke-width="0.7" stroke-opacity="0.16"/>
      <ellipse cx="${fmt(cx)}" cy="${fmt(cy)}" rx="${fmt(W * 0.40)}" ry="${fmt(ringR * 0.55)}" fill="none" stroke="${gold}" stroke-width="0.6" stroke-opacity="0.14"/>
      <!-- Radiant Polaris star & flanking crescents crowning the sanctum -->
      <path d="${star4(cx, 15, 8.2, 2.3)}" fill="${gold}"/>
      <path d="${star4(cx, 15, 4.4, 1.4)}" fill="#FFFFFF" fill-opacity="0.9"/>
      <circle cx="${fmt(cx - 22)}" cy="16" r="2.1" fill="${gold}" fill-opacity="0.8"/>
      <circle cx="${fmt(cx + 22)}" cy="16" r="2.1" fill="${gold}" fill-opacity="0.8"/>
      <!-- Stars nestled in the deep lower crescent cutouts -->
      <path d="${star4(13, H - 10, 4.8, 1.5)}" fill="${gold}" fill-opacity="0.92"/>
      <path d="${star4(W - 13, H - 10, 4.8, 1.5)}" fill="${gold}" fill-opacity="0.92"/>
    </svg>`;
  }

  // Default (Teammates, Settings, Standard Cards): Bowed Crescent-Cutout Starlight Medallion (ZERO straight sides!)
  const r = 18;
  const gold = '#F2D388';
  const outer =
    `M ${r + 4},8 Q ${fmt(cx)},0 ${W - r - 4},8 ` +
    `A ${r},${r} 0 0 0 ${W - 6},${r + 6} ` +
    `Q ${W - 1},${fmt(cy)} ${W - 6},${H - r - 6} ` +
    `A ${r},${r} 0 0 0 ${W - r - 4},${H - 8} ` +
    `Q ${fmt(cx)},${H} ${r + 4},${H - 8} ` +
    `A ${r},${r} 0 0 0 6,${H - r - 6} ` +
    `Q 1,${fmt(cy)} 6,${r + 6} ` +
    `A ${r},${r} 0 0 0 ${r + 4},8 Z`;
  const inner =
    `M ${r + 8},13 Q ${fmt(cx)},6 ${W - r - 8},13 ` +
    `Q ${W - 12},${fmt(cy)} ${W - r - 8},${H - 13} ` +
    `Q ${fmt(cx)},${H - 6} ${r + 8},${H - 13} ` +
    `Q 12,${fmt(cy)} ${r + 8},13 Z`;

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}">
    <path d="${outer}" fill="#141029" fill-opacity="0.92" stroke="${gold}" stroke-width="1.75" stroke-opacity="0.88"/>
    <path d="${inner}" fill="none" stroke="${gold}" stroke-width="0.7" stroke-opacity="0.40"/>
    <!-- 4-point gold stars cradled inside all 4 deep crescent moon cutouts -->
    <path d="${star4(10, 10, 4.5, 1.4)}" fill="${gold}" fill-opacity="0.92"/>
    <path d="${star4(W - 10, 10, 4.5, 1.4)}" fill="${gold}" fill-opacity="0.92"/>
    <path d="${star4(10, H - 10, 4.5, 1.4)}" fill="${gold}" fill-opacity="0.92"/>
    <path d="${star4(W - 10, H - 10, 4.5, 1.4)}" fill="${gold}" fill-opacity="0.92"/>
    <!-- Subtle central astrolabe orbit ring -->
    <circle cx="${fmt(cx)}" cy="${fmt(cy)}" r="${fmt(Math.min(W, H) * 0.30)}" fill="none" stroke="${gold}" stroke-width="0.6" stroke-opacity="0.14"/>
  </svg>`;
}

// ============================================================================
// 4. ⛪ STAINED GLASS — NON-RECTANGULAR GOTHIC LANCET ARCHES & ROSE WINDOWS!
//    featured -> Cathedral Rose-Window Crowned Gothic Arch
//    goal     -> Gothic Trefoil-Crowned Pointed Lancet Window
//    self     -> Grand Cathedral Choir Ogee Arch & Rose Sanctum
//    default  -> Pointed Gothic Lancet-Arch & Trefoil-Footed Window (zero box corners)
//    inset    -> Pointed Gothic Mandorla / Vesica-Piscis Leaded Plaque
//    mention  -> Diamond-Ended Stained-Glass Banner
// ============================================================================
function buildStainedShape(variant: SurfaceCardVariant, W: number, H: number): string {
  const cx = W / 2;
  const cy = H / 2;
  const lead = '#1E1A28';
  const ruby = '#C94262';
  const cobalt = '#2E75B8';
  const emerald = '#2D8F6F';
  const amber = '#E6A635';

  // Helper: 8-petal Gothic stained-glass rose-window medallion centered at (rx, ry)
  const roseWindow = (rx: number, ry: number, R: number) => {
    const rMid = R * 0.52;
    const rCore = R * 0.28;
    const star =
      `M ${fmt(rx)},${fmt(ry - R * 0.88)} L ${fmt(rx + rMid * 0.48)},${fmt(ry - rMid * 0.48)} ` +
      `L ${fmt(rx + R * 0.88)},${fmt(ry)} L ${fmt(rx + rMid * 0.48)},${fmt(ry + rMid * 0.48)} ` +
      `L ${fmt(rx)},${fmt(ry + R * 0.88)} L ${fmt(rx - rMid * 0.48)},${fmt(ry + rMid * 0.48)} ` +
      `L ${fmt(rx - R * 0.88)},${fmt(ry)} L ${fmt(rx - rMid * 0.48)},${fmt(ry - rMid * 0.48)} Z`;
    return `
      <circle cx="${fmt(rx)}" cy="${fmt(ry)}" r="${fmt(R)}" fill="${cobalt}" fill-opacity="0.72" stroke="${lead}" stroke-width="1.8"/>
      <path d="${star}" fill="${ruby}" fill-opacity="0.82" stroke="${lead}" stroke-width="1.1"/>
      <circle cx="${fmt(rx)}" cy="${fmt(ry)}" r="${fmt(rCore)}" fill="${amber}" fill-opacity="0.95" stroke="${lead}" stroke-width="1.1"/>
    `;
  };

  if (variant === 'inset') {
    // Pointed Gothic Mandorla / Vesica-Piscis Leaded Plaque
    const p =
      `M 3,${fmt(cy)} Q 12,4 ${fmt(cx)},3 Q ${W - 12},4 ${W - 3},${fmt(cy)} ` +
      `Q ${W - 12},${H - 4} ${fmt(cx)},${H - 3} Q 12,${H - 4} 3,${fmt(cy)} Z`;
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}">
      <path d="${p}" transform="translate(0,2)" fill="${lead}" fill-opacity="0.16"/>
      <path d="${p}" fill="#FCF8F0" fill-opacity="0.94" stroke="${lead}" stroke-width="1.8"/>
      <polygon points="3,${fmt(cy)} 14,${fmt(Math.max(5, cy - 8))} 14,${fmt(Math.min(H - 5, cy + 8))}" fill="${cobalt}" fill-opacity="0.30" stroke="${lead}" stroke-width="1.1"/>
      <polygon points="${W - 3},${fmt(cy)} ${W - 14},${fmt(Math.max(5, cy - 8))} ${W - 14},${fmt(Math.min(H - 5, cy + 8))}" fill="${ruby}" fill-opacity="0.30" stroke="${lead}" stroke-width="1.1"/>
    </svg>`;
  }

  if (variant === 'mention') {
    // Pointed Lancet-Ended Stained-Glass Banner
    const p =
      `M 2,${fmt(cy)} L 14,4 Q ${fmt(cx)},1 ${W - 14},4 L ${W - 2},${fmt(cy)} ` +
      `L ${W - 14},${H - 4} Q ${fmt(cx)},${H - 1} 14,${H - 4} Z`;
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}">
      <path d="${p}" transform="translate(0,2)" fill="${lead}" fill-opacity="0.18"/>
      <path d="${p}" fill="#FFF6EC" fill-opacity="0.95" stroke="${lead}" stroke-width="1.9"/>
      <polygon points="2,${fmt(cy)} 14,4 18,${fmt(cy)} 14,${H - 4}" fill="${amber}" fill-opacity="0.46" stroke="${lead}" stroke-width="1.2"/>
      <polygon points="${W - 2},${fmt(cy)} ${W - 14},4 ${W - 18},${fmt(cy)} ${W - 14},${H - 4}" fill="${ruby}" fill-opacity="0.38" stroke="${lead}" stroke-width="1.2"/>
    </svg>`;
  }

  if (variant === 'featured') {
    // Cathedral Rose-Window Crowned Gothic Arch with jewel-toned lancet spandrels & scalloped sill
    const springY = Math.min(26, Math.max(16, H * 0.24));
    const arch =
      `M ${fmt(cx)},3 ` +
      `Q ${fmt(cx + W * 0.24)},5 ${fmt(W - 14)},${fmt(springY - 6)} ` +
      `Q ${W - 3},${fmt(springY)} ${W - 4},${fmt(springY + 12)} ` +
      `Q ${W - 2},${fmt(cy)} ${W - 5},${H - 16} ` +
      `Q ${W - 12},${H - 4} ${fmt(W - 28)},${H - 5} ` +
      `Q ${fmt(cx)},${H - 1} 28,${H - 5} ` +
      `Q 12,${H - 4} 5,${H - 16} ` +
      `Q 2,${fmt(cy)} 4,${fmt(springY + 12)} ` +
      `Q 3,${fmt(springY)} 14,${fmt(springY - 6)} ` +
      `Q ${fmt(cx - W * 0.24)},5 ${fmt(cx)},3 Z`;
    const crownLineY = fmt(springY + 2);
    const leftSpandrel = `M 5,${crownLineY} Q 8,${fmt(springY - 6)} ${fmt(cx - 18)},8 L ${fmt(cx - 14)},${crownLineY} Z`;
    const rightSpandrel = `M ${W - 5},${crownLineY} Q ${W - 8},${fmt(springY - 6)} ${fmt(cx + 18)},8 L ${fmt(cx + 14)},${crownLineY} Z`;
    const innerArch =
      `M ${fmt(cx)},10 Q ${fmt(cx + W * 0.24)},12 ${W - 10},${fmt(springY + 10)} ` +
      `L ${W - 10},${H - 16} Q ${fmt(cx)},${H - 7} 10,${H - 16} L 10,${fmt(springY + 10)} ` +
      `Q ${fmt(cx - W * 0.24)},12 ${fmt(cx)},10 Z`;
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}">
      <path d="${arch}" transform="translate(0,2.5)" fill="${lead}" fill-opacity="0.22"/>
      <path d="${arch}" fill="#FDF9F1" fill-opacity="0.95"/>
      <!-- Translucent jewel stained-glass spandrels in the Gothic arch crown -->
      <path d="${leftSpandrel}" fill="${cobalt}" fill-opacity="0.28" stroke="${lead}" stroke-width="1.2"/>
      <path d="${rightSpandrel}" fill="${emerald}" fill-opacity="0.28" stroke="${lead}" stroke-width="1.2"/>
      <!-- Subtle stained-glass diamond quarries at bottom corners -->
      <polygon points="5,${H - 16} 22,${H - 5} 14,${H - 18}" fill="${ruby}" fill-opacity="0.26" stroke="${lead}" stroke-width="1.1"/>
      <polygon points="${W - 5},${H - 16} ${W - 22},${H - 5} ${W - 14},${H - 18}" fill="${amber}" fill-opacity="0.34" stroke="${lead}" stroke-width="1.1"/>
      <!-- Lead came crown transom & inner mullion -->
      <path d="M 5,${crownLineY} Q ${fmt(cx)},${fmt(springY - 3)} ${W - 5},${crownLineY}" fill="none" stroke="${lead}" stroke-width="1.5"/>
      <path d="${innerArch}" fill="none" stroke="${lead}" stroke-width="0.9" stroke-opacity="0.35"/>
      <path d="${arch}" fill="none" stroke="${lead}" stroke-width="2.4"/>
      <!-- Glowing stained-glass Rose-Window medallion crowning the apex -->
      ${roseWindow(cx, 12.5, 9.5)}
    </svg>`;
  }

  if (variant === 'goal' || variant === 'goalDone') {
    // Gothic Trefoil-Crowned Pointed Lancet Window
    const springY = Math.min(26, Math.max(16, H * 0.24));
    const fill = variant === 'goalDone' ? '#F2FBF4' : '#FDF8EE';
    const arch =
      `M ${fmt(cx)},2 ` +
      `C ${fmt(cx + W * 0.16)},3 ${fmt(cx + W * 0.34)},8 ${W - 4},${fmt(springY)} ` +
      `Q ${W - 2},${fmt(cy)} ${W - 5},${H - 14} ` +
      `Q ${W - 12},${H - 4} ${fmt(W - 26)},${H - 5} ` +
      `Q ${fmt(cx)},${H - 1} 26,${H - 5} ` +
      `Q 12,${H - 4} 5,${H - 14} ` +
      `Q 2,${fmt(cy)} 4,${fmt(springY)} ` +
      `C ${fmt(cx - W * 0.34)},8 ${fmt(cx - W * 0.16)},3 ${fmt(cx)},2 Z`;
    const crownBand =
      `M ${fmt(cx)},2 C ${fmt(cx + W * 0.16)},3 ${fmt(cx + W * 0.34)},8 ${W - 4},${fmt(springY)} ` +
      `L ${W - 4},${fmt(springY + 4)} Q ${fmt(cx)},${fmt(springY - 1)} 4,${fmt(springY + 4)} ` +
      `L 4,${fmt(springY)} C ${fmt(cx - W * 0.34)},8 ${fmt(cx - W * 0.16)},3 ${fmt(cx)},2 Z`;
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}">
      <path d="${arch}" transform="translate(0,2.5)" fill="${lead}" fill-opacity="0.22"/>
      <path d="${arch}" fill="${fill}" fill-opacity="0.95"/>
      <!-- Jewel-toned Gothic trefoil stained-glass crown panes -->
      <path d="${crownBand}" fill="${cobalt}" fill-opacity="0.26"/>
      <polygon points="${fmt(cx)},2 ${fmt(cx + 46)},10 ${fmt(cx + 28)},${fmt(springY + 2)} ${fmt(cx - 28)},${fmt(springY + 2)} ${fmt(cx - 46)},10" fill="${ruby}" fill-opacity="0.26"/>
      <polygon points="${fmt(cx)},2 ${fmt(cx + 18)},13 ${fmt(cx)},${fmt(springY + 2)} ${fmt(cx - 18)},13" fill="${amber}" fill-opacity="0.40"/>
      <!-- Lead came dividers in the Gothic crown -->
      <path d="M 4,${fmt(springY + 4)} Q ${fmt(cx)},${fmt(springY - 1)} ${W - 4},${fmt(springY + 4)}" fill="none" stroke="${lead}" stroke-width="1.6"/>
      <line x1="${fmt(cx)}" y1="2" x2="${fmt(cx)}" y2="${fmt(springY + 2)}" stroke="${lead}" stroke-width="1.3"/>
      <line x1="${fmt(cx - 46)}" y1="10" x2="${fmt(cx - 28)}" y2="${fmt(springY + 2)}" stroke="${lead}" stroke-width="1.2"/>
      <line x1="${fmt(cx + 46)}" y1="10" x2="${fmt(cx + 28)}" y2="${fmt(springY + 2)}" stroke="${lead}" stroke-width="1.2"/>
      <!-- Trefoil emerald & gold bottom corner quarries -->
      <polygon points="5,${H - 14} 22,${H - 5} 14,${H - 17}" fill="${emerald}" fill-opacity="0.30" stroke="${lead}" stroke-width="1.1"/>
      <polygon points="${W - 5},${H - 14} ${W - 22},${H - 5} ${W - 14},${H - 17}" fill="${cobalt}" fill-opacity="0.30" stroke="${lead}" stroke-width="1.1"/>
      <!-- Outer heavy lead came frame -->
      <path d="${arch}" fill="none" stroke="${lead}" stroke-width="2.4"/>
      <circle cx="${fmt(cx)}" cy="12" r="4.2" fill="${amber}" stroke="${lead}" stroke-width="1.3"/>
    </svg>`;
  }

  if (variant === 'self') {
    // Grand Cathedral Choir Ogee Arch & Rose Sanctum
    const springY = Math.min(30, Math.max(18, H * 0.14));
    const ogee =
      `M ${fmt(cx)},3 ` +
      `C ${fmt(cx + 22)},3 ${fmt(cx + 38)},14 ${fmt(cx + 68)},14 ` +
      `Q ${fmt(W - 24)},14 ${W - 4},${fmt(springY)} ` +
      `Q ${W - 2},${fmt(cy)} ${W - 5},${H - 16} ` +
      `Q ${W - 14},${H - 4} ${fmt(W - 30)},${H - 5} ` +
      `Q ${fmt(cx)},${H - 1} 30,${H - 5} ` +
      `Q 14,${H - 4} 5,${H - 16} ` +
      `Q 2,${fmt(cy)} 4,${fmt(springY)} ` +
      `Q 24,14 ${fmt(cx - 68)},14 ` +
      `C ${fmt(cx - 38)},14 ${fmt(cx - 22)},3 ${fmt(cx)},3 Z`;
    const innerMullion =
      `M 10,${fmt(springY + 6)} L 10,${H - 16} Q ${fmt(cx)},${H - 8} ${W - 10},${H - 16} L ${W - 10},${fmt(springY + 6)}`;
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}">
      <path d="${ogee}" transform="translate(0,2.5)" fill="${lead}" fill-opacity="0.22"/>
      <path d="${ogee}" fill="#FFFBF2" fill-opacity="0.96"/>
      <!-- Glowing stained-glass choir shoulder panes -->
      <path d="M 4,${fmt(springY)} Q 24,14 ${fmt(cx - 42)},14 L ${fmt(cx - 34)},${fmt(springY + 2)} L 4,${fmt(springY + 4)} Z" fill="${cobalt}" fill-opacity="0.28" stroke="${lead}" stroke-width="1.2"/>
      <path d="M ${W - 4},${fmt(springY)} Q ${W - 24},14 ${fmt(cx + 42)},14 L ${fmt(cx + 34)},${fmt(springY + 2)} L ${W - 4},${fmt(springY + 4)} Z" fill="${ruby}" fill-opacity="0.28" stroke="${lead}" stroke-width="1.2"/>
      <!-- Subtle stained-glass cathedral rose watermark behind the runner -->
      <circle cx="${fmt(cx)}" cy="${fmt(cy)}" r="${fmt(Math.min(W, H) * 0.28)}" fill="none" stroke="${cobalt}" stroke-width="0.9" stroke-opacity="0.12"/>
      <circle cx="${fmt(cx)}" cy="${fmt(cy)}" r="${fmt(Math.min(W, H) * 0.16)}" fill="none" stroke="${amber}" stroke-width="0.9" stroke-opacity="0.14"/>
      <!-- Bottom jewel quarries -->
      <polygon points="5,${H - 16} 26,${H - 5} 16,${H - 18}" fill="${emerald}" fill-opacity="0.32" stroke="${lead}" stroke-width="1.2"/>
      <polygon points="${W - 5},${H - 16} ${W - 26},${H - 5} ${W - 16},${H - 18}" fill="${amber}" fill-opacity="0.38" stroke="${lead}" stroke-width="1.2"/>
      <!-- Inner Gothic mullion & heavy outer lead came -->
      <path d="${innerMullion}" fill="none" stroke="${lead}" stroke-width="1" stroke-opacity="0.34"/>
      <path d="${ogee}" fill="none" stroke="${lead}" stroke-width="2.5"/>
      <!-- Grand 8-petal Rose-Window Medallion at apex -->
      ${roseWindow(cx, 13.5, 10.5)}
    </svg>`;
  }

  // Default: Pointed Gothic Lancet-Arch & Trefoil-Footed Stained Glass Window (ZERO box corners!)
  const springY = Math.min(22, Math.max(14, H * 0.14));
  const lancet =
    `M ${fmt(cx)},3 ` +
    `Q ${fmt(cx + W * 0.28)},5 ${W - 4},${fmt(springY)} ` +
    `Q ${W - 2},${fmt(cy)} ${W - 5},${H - 14} ` +
    `Q ${W - 14},${H - 4} ${fmt(W - 26)},${H - 5} ` +
    `Q ${fmt(cx)},${H - 1} 26,${H - 5} ` +
    `Q 14,${H - 4} 5,${H - 14} ` +
    `Q 2,${fmt(cy)} 4,${fmt(springY)} ` +
    `Q ${fmt(cx - W * 0.28)},5 ${fmt(cx)},3 Z`;

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}">
    <path d="${lancet}" transform="translate(0,2.5)" fill="${lead}" fill-opacity="0.20"/>
    <path d="${lancet}" fill="#FDF8F0" fill-opacity="0.95"/>
    <!-- Translucent stained-glass lancet corner panes -->
    <path d="M 4,${fmt(springY)} Q 22,9 46,7 L 36,${fmt(springY + 2)} L 4,${fmt(springY + 4)} Z" fill="${ruby}" fill-opacity="0.30" stroke="${lead}" stroke-width="1.2"/>
    <path d="M ${W - 4},${fmt(springY)} Q ${W - 22},9 ${W - 46},7 L ${W - 36},${fmt(springY + 2)} L ${W - 4},${fmt(springY + 4)} Z" fill="${cobalt}" fill-opacity="0.30" stroke="${lead}" stroke-width="1.2"/>
    <polygon points="5,${H - 14} 24,${H - 5} 15,${H - 17}" fill="${emerald}" fill-opacity="0.30" stroke="${lead}" stroke-width="1.2"/>
    <polygon points="${W - 5},${H - 14} ${W - 24},${H - 5} ${W - 15},${H - 17}" fill="${amber}" fill-opacity="0.36" stroke="${lead}" stroke-width="1.2"/>
    <!-- Subtle inner Gothic lead tracery -->
    <path d="M 10,${fmt(springY + 6)} L 10,${H - 16} Q ${fmt(cx)},${H - 8} ${W - 10},${H - 16} L ${W - 10},${fmt(springY + 6)}" fill="none" stroke="${lead}" stroke-width="0.9" stroke-opacity="0.34"/>
    <!-- Heavy outer lead came outline -->
    <path d="${lancet}" fill="none" stroke="${lead}" stroke-width="2.3"/>
    <!-- Jewel apex keystone diamond -->
    <polygon points="${fmt(cx)},1 ${fmt(cx + 8)},7 ${fmt(cx)},13 ${fmt(cx - 8)},7" fill="${amber}" stroke="${lead}" stroke-width="1.3"/>
    <circle cx="${fmt(cx)}" cy="7" r="2.2" fill="${ruby}"/>
  </svg>`;
}

// ============================================================================
// 5. 🗿 CARVED RELIEF — SCULPTED CURVY WHITE PLASTER BAS-RELIEF (阳刻浮雕)!
//    Zero straight rectangles! Every card is a billowing, flowing 3D white
//    plaster wave silhouette sculpted off the gallery board with multi-layer
//    directional cast shadows, creamy alabaster gradients, crisp sunlit white
//    crest rims, whipped-plaster curls & pearl droplets, and subtle bronze /
//    obsidian-amethyst specular glints.
// ============================================================================
function reliefPlasterDefs(id: string): string {
  return `<defs>
    <linearGradient id="${id}Face" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="#FFFFFF"/>
      <stop offset="38%" stop-color="#FAF8F4"/>
      <stop offset="78%" stop-color="#EFECE5"/>
      <stop offset="100%" stop-color="#E3DDD3"/>
    </linearGradient>
    <linearGradient id="${id}Curl" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="#FFFFFF"/>
      <stop offset="55%" stop-color="#F6F3ED"/>
      <stop offset="100%" stop-color="#DED7CC"/>
    </linearGradient>
    <linearGradient id="${id}Rim" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="#FFFFFF" stop-opacity="0.98"/>
      <stop offset="48%" stop-color="#F7F4EE" stop-opacity="0.55"/>
      <stop offset="100%" stop-color="#A89F92" stop-opacity="0.88"/>
    </linearGradient>
  </defs>`;
}

function buildReliefShape(variant: SurfaceCardVariant, W: number, H: number): string {
  const id = `rl_${variant}_${W}_${H}`;
  const bronze = '#946240';
  const violetGlint = '#7A64B8';

  // Helper: renders a 3-layer soft studio cast shadow + raised creamy plaster silhouette + sunlit rim
  const renderRaisedBody = (d: string, shadowScale = 1): string => `
    <path d="${d}" fill="#7C7367" fill-opacity="${(0.18 * shadowScale).toFixed(2)}" transform="translate(${fmt(5.2 * shadowScale)},${fmt(6.8 * shadowScale)})"/>
    <path d="${d}" fill="#90877B" fill-opacity="${(0.30 * shadowScale).toFixed(2)}" transform="translate(${fmt(3.2 * shadowScale)},${fmt(4.2 * shadowScale)})"/>
    <path d="${d}" fill="#786F63" fill-opacity="${(0.42 * shadowScale).toFixed(2)}" transform="translate(${fmt(1.6 * shadowScale)},${fmt(2.2 * shadowScale)})"/>
    <path d="${d}" fill="url(#${id}Face)" stroke="url(#${id}Rim)" stroke-width="2.0" stroke-linejoin="round"/>`;

  // Helper: renders a thick sculpted whipped-plaster wave curl (cast shadow + plump ivory body + white crest highlight)
  const renderPlasterCurl = (d: string, width: number): string => `
    <path d="${d}" fill="none" stroke="#7A7165" stroke-width="${fmt(width + 3.0)}" stroke-opacity="0.32" stroke-linecap="round" transform="translate(2.5,3.6)"/>
    <path d="${d}" fill="none" stroke="#9F9689" stroke-width="${fmt(width + 1.4)}" stroke-opacity="0.46" stroke-linecap="round" transform="translate(1.2,1.8)"/>
    <path d="${d}" fill="none" stroke="url(#${id}Curl)" stroke-width="${fmt(width)}" stroke-linecap="round"/>
    <path d="${d}" fill="none" stroke="#FFFFFF" stroke-width="${fmt(Math.max(1.8, width * 0.40))}" stroke-opacity="0.98" stroke-linecap="round" transform="translate(-1.1,-1.3)"/>`;

  // Helper: tiny sculpted 3D plaster pearl droplet (阳刻 bead with shadow + specular dot)
  const renderPearl = (cx: number, cy: number, r: number): string => `
    <circle cx="${fmt(cx + 1.3)}" cy="${fmt(cy + 1.8)}" r="${fmt(r + 0.5)}" fill="#8C8377" fill-opacity="0.34"/>
    <circle cx="${fmt(cx)}" cy="${fmt(cy)}" r="${fmt(r)}" fill="#F9F7F3" stroke="#D2C9BC" stroke-width="0.6"/>
    <circle cx="${fmt(cx - r * 0.32)}" cy="${fmt(cy - r * 0.32)}" r="${fmt(Math.max(0.7, r * 0.34))}" fill="#FFFFFF"/>`;

  if (variant === 'inset') {
    // 阳刻 raised curvy plaster cushion (organic pillowy silhouette floating off the card!)
    const d =
      `M 10,${fmt(H * 0.34)} ` +
      `C 8,8 26,3 ${fmt(W * 0.36)},6 ` +
      `C ${fmt(W * 0.62)},9 ${fmt(W * 0.80)},3 ${fmt(W - 14)},9 ` +
      `C ${fmt(W - 5)},14 ${fmt(W - 5)},${fmt(H * 0.45)} ${fmt(W - 8)},${fmt(H * 0.68)} ` +
      `C ${fmt(W - 10)},${fmt(H - 8)} ${fmt(W - 26)},${fmt(H - 5)} ${fmt(W * 0.64)},${fmt(H - 7)} ` +
      `C ${fmt(W * 0.38)},${fmt(H - 9)} 24,${fmt(H - 4)} 12,${fmt(H - 9)} ` +
      `C 5,${fmt(H - 14)} 7,${fmt(H * 0.58)} 10,${fmt(H * 0.34)} Z`;
    const highlightTop =
      `M 14,${fmt(Math.min(18, H * 0.35))} C 14,9 30,6 ${fmt(W * 0.36)},8.5 C ${fmt(W * 0.60)},11 ${fmt(W * 0.78)},6 ${fmt(W - 18)},11`;
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}">
      ${reliefPlasterDefs(id)}
      ${renderRaisedBody(d, 0.72)}
      <path d="${highlightTop}" fill="none" stroke="#FFFFFF" stroke-width="1.9" stroke-opacity="0.95" stroke-linecap="round"/>
    </svg>`;
  }

  if (variant === 'mention') {
    // Sinuous S-curved raised plaster ribbon banner
    const d =
      `M 12,${fmt(H * 0.52)} ` +
      `C 6,14 20,4 50,7 ` +
      `C ${fmt(W * 0.38)},11 ${fmt(W * 0.66)},2 ${fmt(W - 26)},7 ` +
      `C ${fmt(W - 8)},10 ${fmt(W - 5)},${fmt(H * 0.42)} ${fmt(W - 10)},${fmt(H * 0.66)} ` +
      `C ${fmt(W - 14)},${fmt(H - 7)} ${fmt(W - 36)},${fmt(H - 5)} ${fmt(W * 0.64)},${fmt(H - 9)} ` +
      `C ${fmt(W * 0.36)},${fmt(H - 12)} 34,${fmt(H - 4)} 16,${fmt(H - 8)} ` +
      `C 6,${fmt(H - 12)} 6,${fmt(H * 0.72)} 12,${fmt(H * 0.52)} Z`;
    const curl = `M ${fmt(W - 44)},8 C ${fmt(W - 22)},7 ${fmt(W - 11)},14 ${fmt(W - 11)},${fmt(Math.min(28, H * 0.6))}`;
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}">
      ${reliefPlasterDefs(id)}
      ${renderRaisedBody(d, 0.85)}
      ${renderPlasterCurl(curl, 4.2)}
      ${renderPearl(15, 11, 2.2)}
      <circle cx="${fmt(W - 17)}" cy="12" r="1.8" fill="${bronze}" fill-opacity="0.72"/>
    </svg>`;
  }

  if (variant === 'featured') {
    // Sweeping S-wave billowing plaster hero board (high left crest -> graceful right wave curl)
    const d =
      `M 10,${fmt(Math.min(36, H * 0.28))} ` +
      `C 6,12 28,2 78,6 ` +
      `C ${fmt(W * 0.38)},11 ${fmt(W * 0.64)},2 ${fmt(W - 38)},9 ` +
      `C ${fmt(W - 12)},14 ${fmt(W - 5)},28 ${fmt(W - 8)},${fmt(H * 0.48)} ` +
      `C ${fmt(W - 11)},${fmt(H * 0.74)} ${fmt(W - 6)},${fmt(H - 16)} ${fmt(W - 28)},${fmt(H - 9)} ` +
      `C ${fmt(W * 0.74)},${fmt(H - 4)} ${fmt(W * 0.46)},${fmt(H - 14)} ${fmt(W * 0.24)},${fmt(H - 8)} ` +
      `C 34,${fmt(H - 4)} 8,${fmt(H - 12)} 7,${fmt(H - 34)} ` +
      `C 6,${fmt(H * 0.62)} 13,${fmt(H * 0.44)} 10,${fmt(Math.min(36, H * 0.28))} Z`;
    const topWave =
      `M 20,12 C ${fmt(W * 0.22)},4 ${fmt(W * 0.38)},16 ${fmt(W * 0.58)},9 ` +
      `C ${fmt(W * 0.78)},3 ${fmt(W - 20)},12 ${fmt(W - 11)},${fmt(Math.min(48, H * 0.38))}`;
    const bottomSwirl =
      `M 10,${fmt(Math.max(H - 46, H * 0.62))} C 12,${fmt(H - 18)} 34,${fmt(H - 11)} 72,${fmt(H - 13)} ` +
      `C ${fmt(W * 0.36)},${fmt(H - 15)} ${fmt(W * 0.52)},${fmt(H - 8)} ${fmt(W * 0.64)},${fmt(H - 10)}`;
    const rightWhisp =
      `M ${fmt(W - 12)},${fmt(H * 0.56)} C ${fmt(W - 16)},${fmt(H - 22)} ${fmt(W - 34)},${fmt(H - 12)} ${fmt(W - 64)},${fmt(H - 13)}`;
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}">
      ${reliefPlasterDefs(id)}
      ${renderRaisedBody(d, 1.1)}
      ${renderPlasterCurl(topWave, 6.2)}
      ${renderPlasterCurl(bottomSwirl, 5.2)}
      ${renderPlasterCurl(rightWhisp, 4.0)}
      <!-- Subtle sculpted antique-bronze specular accent along top-left crest -->
      <path d="M 26,11 C ${fmt(W * 0.16)},6 ${fmt(W * 0.26)},9 ${fmt(W * 0.34)},12" fill="none" stroke="${bronze}" stroke-width="1.35" stroke-opacity="0.58" stroke-linecap="round"/>
      ${renderPearl(18, 17, 2.8)}
      ${renderPearl(26, 22, 1.8)}
      ${renderPearl(W - 17, Math.min(54, H * 0.42), 2.5)}
      <circle cx="${fmt(W - 22)}" cy="16" r="2.0" fill="${violetGlint}" fill-opacity="0.52"/>
    </svg>`;
  }

  if (variant === 'self') {
    // Grand Sculpted Plaster Medallion Wave (lush double-billow crest + sweeping embrace swirls)
    const d =
      `M 10,${fmt(Math.min(40, H * 0.26))} ` +
      `C 4,14 26,3 66,8 ` +
      `C ${fmt(W * 0.32)},14 ${fmt(W * 0.48)},2 ${fmt(W * 0.68)},7 ` +
      `C ${fmt(W - 36)},11 ${fmt(W - 10)},6 ${fmt(W - 7)},28 ` +
      `C ${fmt(W - 4)},${fmt(H * 0.50)} ${fmt(W - 12)},${fmt(H * 0.76)} ${fmt(W - 9)},${fmt(H - 22)} ` +
      `C ${fmt(W - 7)},${fmt(H - 7)} ${fmt(W - 36)},${fmt(H - 5)} ${fmt(W * 0.68)},${fmt(H - 10)} ` +
      `C ${fmt(W * 0.42)},${fmt(H - 15)} ${fmt(W * 0.22)},${fmt(H - 4)} 22,${fmt(H - 10)} ` +
      `C 7,${fmt(H - 14)} 6,${fmt(H - 36)} 9,${fmt(H * 0.58)} ` +
      `C 11,${fmt(H * 0.42)} 12,${fmt(H * 0.34)} 10,${fmt(Math.min(40, H * 0.26))} Z`;
    const crestLeft =
      `M 14,${fmt(Math.min(54, H * 0.36))} C 10,18 28,8 68,12 C ${fmt(W * 0.34)},16 ${fmt(W * 0.50)},6 ${fmt(W * 0.68)},11`;
    const crestRight =
      `M ${fmt(W * 0.60)},9 C ${fmt(W * 0.78)},14 ${fmt(W - 16)},8 ${fmt(W - 11)},32 C ${fmt(W - 8)},${fmt(H * 0.52)} ${fmt(W - 16)},${fmt(H * 0.70)} ${fmt(W - 13)},${fmt(H - 24)}`;
    const bottomEmbrace =
      `M 12,${fmt(Math.max(H - 44, H * 0.68))} C 16,${fmt(H - 14)} 46,${fmt(H - 10)} ${fmt(W * 0.34)},${fmt(H - 14)} ` +
      `C ${fmt(W * 0.54)},${fmt(H - 17)} ${fmt(W * 0.74)},${fmt(H - 9)} ${fmt(W - 26)},${fmt(H - 12)}`;
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}">
      ${reliefPlasterDefs(id)}
      ${renderRaisedBody(d, 1.15)}
      ${renderPlasterCurl(crestLeft, 6.4)}
      ${renderPlasterCurl(crestRight, 5.4)}
      ${renderPlasterCurl(bottomEmbrace, 5.4)}
      <path d="M ${fmt(W * 0.44)},8.5 C ${fmt(W * 0.54)},5.5 ${fmt(W * 0.64)},8 ${fmt(W * 0.72)},11" fill="none" stroke="${bronze}" stroke-width="1.5" stroke-opacity="0.64" stroke-linecap="round"/>
      ${renderPearl(17, 17, 3.0)}
      ${renderPearl(25, 11, 1.9)}
      ${renderPearl(W - 17, 18, 2.6)}
      ${renderPearl(W - 22, H - 15, 2.4)}
      <circle cx="${fmt(W - 24)}" cy="24" r="2.1" fill="${violetGlint}" fill-opacity="0.56"/>
    </svg>`;
  }

  if (variant === 'goal' || variant === 'goalDone') {
    // Twin-Billow Sculpted Plaster Arch Wave (symmetrical rising center swell + curled wings)
    const d =
      `M 9,${fmt(Math.min(34, H * 0.30))} ` +
      `C 8,14 28,10 ${fmt(W * 0.28)},8 ` +
      `C ${fmt(W * 0.42)},6 ${fmt(W * 0.46)},2 ${fmt(W * 0.50)},2 ` +
      `C ${fmt(W * 0.54)},2 ${fmt(W * 0.58)},6 ${fmt(W * 0.72)},8 ` +
      `C ${fmt(W - 28)},10 ${fmt(W - 8)},14 ${fmt(W - 9)},${fmt(Math.min(34, H * 0.30))} ` +
      `C ${fmt(W - 11)},${fmt(H * 0.58)} ${fmt(W - 6)},${fmt(H - 16)} ${fmt(W - 24)},${fmt(H - 9)} ` +
      `C ${fmt(W * 0.72)},${fmt(H - 5)} ${fmt(W * 0.58)},${fmt(H - 12)} ${fmt(W * 0.50)},${fmt(H - 9)} ` +
      `C ${fmt(W * 0.42)},${fmt(H - 12)} ${fmt(W * 0.28)},${fmt(H - 5)} 24,${fmt(H - 9)} ` +
      `C 6,${fmt(H - 16)} 11,${fmt(H * 0.58)} 9,${fmt(Math.min(34, H * 0.30))} Z`;
    const leftWing = `M 14,${fmt(Math.min(40, H * 0.34))} C 16,14 44,12 ${fmt(W * 0.44)},6`;
    const rightWing = `M ${fmt(W * 0.56)},6 C ${fmt(W - 44)},12 ${fmt(W - 16)},14 ${fmt(W - 14)},${fmt(Math.min(40, H * 0.34))}`;
    const baseWave = `M 24,${fmt(H - 12)} C ${fmt(W * 0.34)},${fmt(H - 7)} ${fmt(W * 0.66)},${fmt(H - 16)} ${fmt(W - 24)},${fmt(H - 11)}`;
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}">
      ${reliefPlasterDefs(id)}
      ${renderRaisedBody(d, 1.05)}
      ${renderPlasterCurl(leftWing, 5.6)}
      ${renderPlasterCurl(rightWing, 5.6)}
      ${renderPlasterCurl(baseWave, 4.8)}
      ${renderPearl(W * 0.50, 7.5, 3.0)}
      ${renderPearl(W * 0.50 - 9, 9.5, 1.8)}
      ${renderPearl(W * 0.50 + 9, 9.5, 1.8)}
      ${variant === 'goalDone' ? `<circle cx="${fmt(W * 0.50)}" cy="7.5" r="1.5" fill="${bronze}" fill-opacity="0.78"/>` : ''}
    </svg>`;
  }

  // Default: Organic Flowing Plaster Cloud-Wave (ZERO straight edges — soft billow top-left, curled wave bottom-right)
  const d =
    `M 9,${fmt(Math.min(34, H * 0.30))} ` +
    `C 5,12 24,3 64,7 ` +
    `C ${fmt(W * 0.42)},12 ${fmt(W * 0.68)},3 ${fmt(W - 30)},8 ` +
    `C ${fmt(W - 10)},12 ${fmt(W - 5)},26 ${fmt(W - 9)},${fmt(H * 0.52)} ` +
    `C ${fmt(W - 12)},${fmt(H * 0.78)} ${fmt(W - 6)},${fmt(H - 14)} ${fmt(W - 26)},${fmt(H - 8)} ` +
    `C ${fmt(W * 0.70)},${fmt(H - 4)} ${fmt(W * 0.42)},${fmt(H - 13)} 42,${fmt(H - 8)} ` +
    `C 14,${fmt(H - 5)} 5,${fmt(H - 16)} 8,${fmt(H * 0.64)} ` +
    `C 10,${fmt(H * 0.46)} 11,${fmt(H * 0.38)} 9,${fmt(Math.min(34, H * 0.30))} Z`;
  const topCurl =
    `M ${fmt(W * 0.48)},9 C ${fmt(W * 0.68)},4 ${fmt(W - 18)},10 ${fmt(W - 12)},${fmt(Math.min(44, H * 0.42))}`;
  const bottomCurl =
    `M 11,${fmt(Math.max(H - 40, H * 0.60))} C 13,${fmt(H - 15)} 34,${fmt(H - 10)} ${fmt(Math.min(W * 0.48, 152))},${fmt(H - 12)}`;

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}">
    ${reliefPlasterDefs(id)}
    ${renderRaisedBody(d, 0.96)}
    ${renderPlasterCurl(topCurl, 5.2)}
    ${renderPlasterCurl(bottomCurl, 4.8)}
    ${renderPearl(17, 13, 2.3)}
    ${renderPearl(W - 17, Math.min(48, H * 0.45), 2.1)}
  </svg>`;
}
