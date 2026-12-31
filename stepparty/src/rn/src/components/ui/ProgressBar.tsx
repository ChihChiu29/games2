import React from 'react';
import { StyleProp, StyleSheet, View, ViewStyle } from 'react-native';
import { COLORS, getUiTheme } from '../../theme';
import { NativeGradient, NativeSvg } from './NativeVisuals';

export type ProgressBarVariant = 'goal' | 'rail' | 'compact';

/**
 * Generates an undulating, NON-FLAT Hokusai Great Wave progress stream SVG:
 * - Unfilled track is a rolling sine-wave sea channel (no flat rectangle!)
 * - Filled progress surges along the wave and breaks into a curling white
 *   Hokusai seafoam crest + flying spray droplets right at `pct%`!
 */
function buildUkiyoeWaveProgressSvg(
  pct: number,
  variant: ProgressBarVariant,
): string {
  const W = 280;
  const H = variant === 'goal' ? 30 : variant === 'rail' ? 24 : 20;
  const midY = H * 0.56;
  const amp = variant === 'goal' ? 4.4 : 3.4;
  const bandHalf = variant === 'goal' ? 5.2 : 4.2;

  const waveY = (x: number) => midY + Math.sin((x / W) * Math.PI * 5.0) * amp;

  // Build full undulating empty sea channel (top edge forward, bottom edge backward)
  const steps = 28;
  const topPts: string[] = [];
  const botPts: string[] = [];
  for (let i = 0; i <= steps; i++) {
    const x = (W * i) / steps;
    const y = waveY(x);
    topPts.push(`${x.toFixed(1)},${(y - bandHalf).toFixed(1)}`);
    botPts.unshift(`${x.toFixed(1)},${(y + bandHalf).toFixed(1)}`);
  }
  const channelPath = `M ${topPts[0]} L ${topPts.slice(1).join(' L ')} L ${botPts.join(' L ')} Z`;

  // Center water ripple line inside empty channel
  const ripplePts: string[] = [];
  for (let i = 0; i <= steps; i++) {
    const x = (W * i) / steps;
    ripplePts.push(`${x.toFixed(1)},${waveY(x).toFixed(1)}`);
  }
  const ripplePath = `M ${ripplePts[0]} L ${ripplePts.slice(1).join(' L ')}`;

  const clampedPct = Math.max(0, Math.min(100, pct));
  const fillX = Math.max(16, Math.min(W - 8, (W * clampedPct) / 100));

  let fillSvg = '';
  if (clampedPct > 0) {
    const fSteps = Math.max(6, Math.round((fillX / W) * steps));
    const fTop: string[] = [];
    const fBot: string[] = [];
    for (let i = 0; i <= fSteps; i++) {
      const x = (fillX * i) / fSteps;
      const y = waveY(x);
      // Wave swells taller as it approaches the breaking head at fillX!
      const swell = Math.pow(i / fSteps, 2.2) * (variant === 'goal' ? 6.5 : 5.0);
      fTop.push(`${x.toFixed(1)},${Math.max(3, y - bandHalf - swell).toFixed(1)}`);
      fBot.unshift(`${x.toFixed(1)},${Math.min(H - 1.5, y + bandHalf + 1).toFixed(1)}`);
    }
    const fillPath = `M ${fTop[0]} L ${fTop.slice(1).join(' L ')} L ${fBot.join(' L ')} Z`;

    // Curling Hokusai white seafoam crest right at the breaking head (fillX)
    const headY = Math.max(4, waveY(fillX) - bandHalf - (variant === 'goal' ? 6.5 : 5.0));
    const claw =
      `M ${(fillX - 15).toFixed(1)},${(headY + 5).toFixed(1)} ` +
      `C ${(fillX - 8).toFixed(1)},${Math.max(1, headY - 4).toFixed(1)} ` +
      `${(fillX + 4).toFixed(1)},${Math.max(1, headY - 4).toFixed(1)} ` +
      `${(fillX + 9).toFixed(1)},${(headY + 4).toFixed(1)} ` +
      `C ${(fillX + 5).toFixed(1)},${(headY + 7).toFixed(1)} ` +
      `${(fillX + 1).toFixed(1)},${(headY + 3).toFixed(1)} ` +
      `${(fillX - 2).toFixed(1)},${(headY + 6).toFixed(1)} ` +
      `C ${(fillX - 6).toFixed(1)},${(headY + 4).toFixed(1)} ` +
      `${(fillX - 10).toFixed(1)},${(headY + 7).toFixed(1)} ` +
      `${(fillX - 15).toFixed(1)},${(headY + 5).toFixed(1)} Z`;

    const fillColorMain = variant === 'goal' ? '#1E5B7A' : '#143559';
    const fillStripe = variant === 'goal' ? '#D49A2A' : '#C83E2B';
    const foamHighlight: string[] = [];
    for (let i = 0; i <= fSteps; i++) {
      const x = (fillX * i) / fSteps;
      const y = waveY(x);
      foamHighlight.push(`${x.toFixed(1)},${(y + 1.2).toFixed(1)}`);
    }

    fillSvg = `
      <path d="${fillPath}" fill="${fillColorMain}" stroke="#142030" stroke-width="1.5"/>
      <path d="M ${foamHighlight[0]} L ${foamHighlight.slice(1).join(' L ')}" fill="none" stroke="${fillStripe}" stroke-width="2" stroke-opacity="0.88" stroke-linecap="round"/>
      <path d="${claw}" fill="#FFFFFF" stroke="#142030" stroke-width="1.15"/>
      <circle cx="${Math.min(W - 3, fillX + 12).toFixed(1)}" cy="${Math.max(2.5, headY + 1).toFixed(1)}" r="2.1" fill="#FFFFFF" stroke="#142030" stroke-width="0.75"/>
      <circle cx="${Math.min(W - 2, fillX + 16).toFixed(1)}" cy="${Math.max(3, headY + 5).toFixed(1)}" r="1.4" fill="#FFFFFF" stroke="#142030" stroke-width="0.7"/>
    `;
  }

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}">
    <path d="${channelPath}" fill="#E6DEC9" fill-opacity="0.88" stroke="#163A5F" stroke-width="1.35" stroke-opacity="0.72"/>
    <path d="${ripplePath}" fill="none" stroke="#2D6699" stroke-width="0.95" stroke-opacity="0.34" stroke-dasharray="6,4"/>
    ${fillSvg}
  </svg>`;
}

/**
 * Generates a NON-FLAT curved Celestial Starlight Orbit / Shooting-Comet progress SVG:
 * - Unfilled track is a gracefully arched celestial orbit studded with gold star waypoints
 * - Filled progress sweeps along the curved orbit as a glowing gold-to-ivory comet tail
 *   culminating in a radiant 8-point Polaris star & stardust flare right at `pct%`!
 */
function buildCelestialOrbitProgressSvg(
  pct: number,
  variant: ProgressBarVariant,
): string {
  const W = 280;
  const H = variant === 'goal' ? 30 : variant === 'rail' ? 24 : 20;
  const baseY = H * 0.72;
  const archLift = variant === 'goal' ? 9.5 : 7.5;
  const orbitY = (x: number) => {
    const t = x / W;
    return baseY - 4 * t * (1 - t) * archLift;
  };

  const steps = 28;
  const orbitPts: string[] = [];
  for (let i = 0; i <= steps; i++) {
    const x = 6 + ((W - 12) * i) / steps;
    orbitPts.push(`${x.toFixed(1)},${orbitY(x).toFixed(1)}`);
  }
  const orbitPath = `M ${orbitPts[0]} L ${orbitPts.slice(1).join(' L ')}`;

  // Faint constellation waypoint stars along the empty orbit
  const waypoints = [0.25, 0.5, 0.75].map(frac => {
    const wx = 6 + (W - 12) * frac;
    const wy = orbitY(wx);
    return `<circle cx="${wx.toFixed(1)}" cy="${wy.toFixed(1)}" r="2" fill="#E8D39B" fill-opacity="0.52"/>`;
  }).join('');

  const clampedPct = Math.max(0, Math.min(100, pct));
  const headX = Math.max(14, Math.min(W - 12, 6 + ((W - 12) * clampedPct) / 100));
  const headY = orbitY(headX);

  let cometSvg = '';
  if (clampedPct > 0) {
    const fSteps = Math.max(6, Math.round((clampedPct / 100) * steps));
    const topPts: string[] = [];
    const botPts: string[] = [];
    for (let i = 0; i <= fSteps; i++) {
      const frac = i / fSteps;
      const x = 6 + (headX - 6) * frac;
      const y = orbitY(x);
      // Comet tail tapers from fine starlight thread at 0% to luminous beam at headX
      const half = 1.4 + frac * (variant === 'goal' ? 3.8 : 3.0);
      topPts.push(`${x.toFixed(1)},${Math.max(1.5, y - half).toFixed(1)}`);
      botPts.unshift(`${x.toFixed(1)},${Math.min(H - 1.5, y + half).toFixed(1)}`);
    }
    const tailPath = `M ${topPts[0]} L ${topPts.slice(1).join(' L ')} L ${botPts.join(' L ')} Z`;
    const corePts: string[] = [];
    for (let i = 0; i <= fSteps; i++) {
      const x = 6 + ((headX - 6) * i) / fSteps;
      corePts.push(`${x.toFixed(1)},${orbitY(x).toFixed(1)}`);
    }
    const R = variant === 'goal' ? 7.8 : 6.4;
    const r = variant === 'goal' ? 2.2 : 1.8;
    const starPath =
      `M ${headX.toFixed(1)},${Math.max(1, headY - R).toFixed(1)} ` +
      `L ${(headX + r).toFixed(1)},${(headY - r).toFixed(1)} ` +
      `L ${(headX + R).toFixed(1)},${headY.toFixed(1)} ` +
      `L ${(headX + r).toFixed(1)},${(headY + r).toFixed(1)} ` +
      `L ${headX.toFixed(1)},${Math.min(H - 1, headY + R).toFixed(1)} ` +
      `L ${(headX - r).toFixed(1)},${(headY + r).toFixed(1)} ` +
      `L ${(headX - R).toFixed(1)},${headY.toFixed(1)} ` +
      `L ${(headX - r).toFixed(1)},${(headY - r).toFixed(1)} Z`;

    cometSvg = `
      <path d="${tailPath}" fill="#D9B35C" fill-opacity="0.88" stroke="#FAF2DC" stroke-width="0.8" stroke-opacity="0.65"/>
      <path d="M ${corePts[0]} L ${corePts.slice(1).join(' L ')}" fill="none" stroke="#FFF9E6" stroke-width="1.7" stroke-linecap="round"/>
      <circle cx="${headX.toFixed(1)}" cy="${headY.toFixed(1)}" r="${(R * 0.95).toFixed(1)}" fill="#F4D582" fill-opacity="0.28"/>
      <path d="${starPath}" fill="#FFF9E6" stroke="#D4A645" stroke-width="0.9"/>
      <circle cx="${Math.max(3, headX - 11).toFixed(1)}" cy="${Math.max(2, headY - 5).toFixed(1)}" r="1.4" fill="#FAF2DC" fill-opacity="0.85"/>
      <circle cx="${Math.max(3, headX - 16).toFixed(1)}" cy="${Math.min(H - 2, headY + 4).toFixed(1)}" r="1.1" fill="#F4D582" fill-opacity="0.78"/>
    `;
  }

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}">
    <path d="${orbitPath}" fill="none" stroke="#E8D39B" stroke-width="6.5" stroke-opacity="0.16" stroke-linecap="round"/>
    <path d="${orbitPath}" fill="none" stroke="#E8D39B" stroke-width="1.4" stroke-opacity="0.62" stroke-dasharray="5,4"/>
    ${waypoints}
    ${cometSvg}
  </svg>`;
}

/**
 * Generates a NON-FLAT arched Gothic stained-glass lancet progress bar for the
 * Stained Glass theme: a vaulted leaded-glass ribbon of faceted jewel panes
 * (cobalt -> emerald -> amber -> ruby) that light up like sunlight streaming
 * through cathedral glass, culminating in a glowing Rose-Window medallion at `pct%`.
 */
function buildStainedGlassProgressSvg(pct: number, variant: ProgressBarVariant): string {
  const W = 300;
  const H = variant === 'goal' ? 30 : variant === 'rail' ? 24 : 20;
  const startX = 10;
  const endX = 290;
  const span = endX - startX;
  const baseY = H * 0.64;
  const archLift = variant === 'goal' ? 6.5 : 4.8;
  const halfH = variant === 'goal' ? 5.0 : 4.0;
  const lead = '#1E1A28';
  const palette = ['#2E75B8', '#2D8F6F', '#E6A635', '#C94262'];

  const archY = (x: number) => {
    const t = Math.max(0, Math.min(1, (x - startX) / span));
    return baseY - archLift * Math.sin(Math.PI * t);
  };

  const clampedPct = Math.max(0, Math.min(100, pct));
  const fillX = startX + (span * clampedPct) / 100;
  const numPanes = 12;
  const step = span / numPanes;

  let panesSvg = '';
  for (let i = 0; i < numPanes; i++) {
    const x0 = startX + i * step;
    const x1 = x0 + step;
    const xm = (x0 + x1) / 2;
    const y0 = archY(x0);
    const y1 = archY(x1);
    const lit = clampedPct > 0 && (xm <= fillX || (i === 0 && clampedPct > 0));
    const paneFill = lit ? palette[i % palette.length] : '#EAE4D8';
    const paneOpacity = lit ? '0.88' : '0.72';
    const pts =
      `${x0.toFixed(1)},${(y0 - halfH).toFixed(1)} ` +
      `${x1.toFixed(1)},${(y1 - halfH).toFixed(1)} ` +
      `${x1.toFixed(1)},${(y1 + halfH).toFixed(1)} ` +
      `${x0.toFixed(1)},${(y0 + halfH).toFixed(1)}`;
    panesSvg += `<polygon points="${pts}" fill="${paneFill}" fill-opacity="${paneOpacity}" stroke="${lead}" stroke-width="1.35"/>`;
    if (lit) {
      // Sunlit glass highlight streak along upper facet
      panesSvg += `<line x1="${(x0 + 2).toFixed(1)}" y1="${(y0 - halfH + 2).toFixed(1)}" x2="${(x1 - 2).toFixed(1)}" y2="${(y1 - halfH + 2).toFixed(1)}" stroke="#FFFDF5" stroke-width="1.2" stroke-opacity="0.65" stroke-linecap="round"/>`;
    }
  }

  // Pointed Gothic lancet end-caps at left & right of the vaulted bar
  const yStart = archY(startX);
  const yEnd = archY(endX);
  const leftCap = `M 2,${yStart.toFixed(1)} L ${startX},${(yStart - halfH).toFixed(1)} L ${startX},${(yStart + halfH).toFixed(1)} Z`;
  const rightCap = `M ${W - 2},${yEnd.toFixed(1)} L ${endX},${(yEnd - halfH).toFixed(1)} L ${endX},${(yEnd + halfH).toFixed(1)} Z`;

  let roseSvg = '';
  if (clampedPct > 0) {
    const headX = Math.max(12, Math.min(288, fillX));
    const headY = archY(headX);
    const R = variant === 'goal' ? 7.8 : 6.4;
    const r = R * 0.42;
    const starPath =
      `M ${headX.toFixed(1)},${(headY - R * 0.85).toFixed(1)} ` +
      `L ${(headX + r * 0.55).toFixed(1)},${(headY - r * 0.55).toFixed(1)} ` +
      `L ${(headX + R * 0.85).toFixed(1)},${headY.toFixed(1)} ` +
      `L ${(headX + r * 0.55).toFixed(1)},${(headY + r * 0.55).toFixed(1)} ` +
      `L ${headX.toFixed(1)},${(headY + R * 0.85).toFixed(1)} ` +
      `L ${(headX - r * 0.55).toFixed(1)},${(headY + r * 0.55).toFixed(1)} ` +
      `L ${(headX - R * 0.85).toFixed(1)},${headY.toFixed(1)} ` +
      `L ${(headX - r * 0.55).toFixed(1)},${(headY - r * 0.55).toFixed(1)} Z`;
    roseSvg = `
      <circle cx="${headX.toFixed(1)}" cy="${headY.toFixed(1)}" r="${R.toFixed(1)}" fill="#2E75B8" stroke="${lead}" stroke-width="1.6"/>
      <path d="${starPath}" fill="#C94262" stroke="${lead}" stroke-width="0.9"/>
      <circle cx="${headX.toFixed(1)}" cy="${headY.toFixed(1)}" r="${(R * 0.30).toFixed(1)}" fill="#F4C44E" stroke="${lead}" stroke-width="0.9"/>
    `;
  }

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}">
    <path d="${leftCap}" fill="${clampedPct > 0 ? '#2E75B8' : '#EAE4D8'}" stroke="${lead}" stroke-width="1.35"/>
    <path d="${rightCap}" fill="${clampedPct >= 100 ? '#C94262' : '#EAE4D8'}" stroke="${lead}" stroke-width="1.35"/>
    ${panesSvg}
    ${roseSvg}
  </svg>`;
}

/**
 * Generates a NON-FLAT hand-drawn pastel highlighter / colored-pencil squiggle
 * progress path for the Paper Journal ('sketch') theme:
 * - Unfilled track is an undulating stitched pencil trail with cute hollow dots
 * - Filled progress sweeps along the wavy ribbon in layered pastel pink/yellow/mint
 *   marker strokes, ending in a plump hand-drawn 5-point sunshine star sticker at `pct%`!
 */
function buildSketchDoodleProgressSvg(pct: number, variant: ProgressBarVariant): string {
  const W = 280;
  const H = variant === 'goal' ? 30 : variant === 'rail' ? 24 : 20;
  const startX = 10;
  const endX = W - 10;
  const span = endX - startX;
  const midY = H * 0.52;
  const amp = variant === 'goal' ? 4.2 : 3.2;
  const ink = '#483D6B';

  const waveY = (x: number) => {
    const t = (x - startX) / span;
    return midY + Math.sin(t * Math.PI * 4.0) * amp;
  };

  const steps = 28;
  const trackPts: string[] = [];
  for (let i = 0; i <= steps; i++) {
    const x = startX + (span * i) / steps;
    trackPts.push(`${x.toFixed(1)},${waveY(x).toFixed(1)}`);
  }
  const trackPath = `M ${trackPts[0]} L ${trackPts.slice(1).join(' L ')}`;

  // Tiny hollow doodle dots along empty trail
  const dots = [0.25, 0.5, 0.75]
    .map(f => {
      const dx = startX + span * f;
      const dy = waveY(dx);
      return `<circle cx="${dx.toFixed(1)}" cy="${dy.toFixed(1)}" r="2.2" fill="#FFFDF8" stroke="${ink}" stroke-width="1.1" stroke-opacity="0.55"/>`;
    })
    .join('');

  const clampedPct = Math.max(0, Math.min(100, pct));
  let fillSvg = '';
  if (clampedPct > 0) {
    const headX = Math.max(startX + 6, Math.min(endX - 2, startX + (span * clampedPct) / 100));
    const headY = waveY(headX);
    const fSteps = Math.max(5, Math.round((clampedPct / 100) * steps));
    const fPts: string[] = [];
    for (let i = 0; i <= fSteps; i++) {
      const x = startX + ((headX - startX) * i) / fSteps;
      fPts.push(`${x.toFixed(1)},${waveY(x).toFixed(1)}`);
    }
    const fPath = `M ${fPts[0]} L ${fPts.slice(1).join(' L ')}`;
    const strokeOuter = variant === 'goal' ? 11.5 : 9.2;
    const strokeInner = variant === 'goal' ? 8.2 : 6.4;
    const strokeHi = variant === 'goal' ? 3.2 : 2.5;
    const mainColor = variant === 'goal' ? '#6EE0B8' : '#FF9EBB';

    // Plump 5-point hand-drawn sunshine star sticker at headX, headY
    const R = variant === 'goal' ? 8.2 : 6.6;
    const r = R * 0.48;
    const starPts: string[] = [];
    for (let k = 0; k < 10; k++) {
      const ang = -Math.PI / 2 + (k * Math.PI) / 5;
      const rad = k % 2 === 0 ? R : r;
      const sx = Math.max(1.5, Math.min(W - 1.5, headX + Math.cos(ang) * rad));
      const sy = Math.max(1.5, Math.min(H - 1.5, headY + Math.sin(ang) * rad));
      starPts.push(`${sx.toFixed(1)},${sy.toFixed(1)}`);
    }
    fillSvg = `
      <path d="${fPath}" fill="none" stroke="${ink}" stroke-width="${strokeOuter}" stroke-linecap="round" stroke-linejoin="round"/>
      <path d="${fPath}" fill="none" stroke="${mainColor}" stroke-width="${strokeInner}" stroke-linecap="round" stroke-linejoin="round"/>
      <path d="${fPath}" fill="none" stroke="#FDE97A" stroke-width="${strokeHi}" stroke-linecap="round" stroke-linejoin="round" stroke-dasharray="8,6"/>
      <polygon points="${starPts.join(' ')}" fill="#FDE97A" stroke="${ink}" stroke-width="1.45" stroke-linejoin="round"/>
      <circle cx="${Math.max(2, headX - 1.4).toFixed(1)}" cy="${Math.max(2, headY - 1.2).toFixed(1)}" r="1.2" fill="#FFFFFF"/>
    `;
  }

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}">
    <path d="${trackPath}" fill="none" stroke="#D6E4FF" stroke-width="${variant === 'goal' ? 9.5 : 7.5}" stroke-linecap="round"/>
    <path d="${trackPath}" fill="none" stroke="${ink}" stroke-width="1.45" stroke-opacity="0.52" stroke-dasharray="5,4" stroke-linecap="round"/>
    ${dots}
    ${fillSvg}
  </svg>`;
}

interface ProgressBarProps {
  /** Normalized progress in [0, 1] (values outside are clamped). */
  progress: number;
  variant?: ProgressBarVariant;
  /** Override fill color (defaults to COLORS.gold for goal, COLORS.coral for compact/rail). */
  fillColor?: string;
  /** Minimum visible fill percentage when > 0 or always (e.g. 3 for goal bar, 5 for runner rail). */
  minPct?: number;
  /** Override bar height. */
  height?: number;
  style?: StyleProp<ViewStyle>;
}

/**
 * Unified theme-aware progress bar primitive.
 * - Warm Glass: frosted pill track with crisp white specular border & stride dot.
 * - Classic: warm cream rounded bar with clean border.
 * - Paper Journal ('sketch'): matte notebook-ruled track with flatter corners & ink tick.
 */
export function ProgressBar({
  progress,
  variant = 'goal',
  fillColor,
  minPct,
  height,
  style,
}: ProgressBarProps) {
  const theme = getUiTheme();
  const isGlass = theme === 'glass';
  const isDarkGlass = theme === 'darkglass';
  const isRelief = theme === 'relief';
  const isSketch = theme === 'sketch';
  const isCelestial = theme === 'celestial';
  const isUkiyoe = theme === 'ukiyoe';
  const isStained = theme === 'stained';

  const clamped = Math.max(0, Math.min(1, Number.isFinite(progress) ? progress : 0));
  const floorPct = minPct ?? (variant === 'rail' ? 5 : variant === 'goal' ? 3 : 0);
  const pct = clamped <= 0 && floorPct === 0 ? 0 : Math.min(100, Math.max(floorPct, Math.round(clamped * 100)));

  if (isRelief) {
    // NON-FLAT curvy 阳刻 sculpted white plaster & burnished-bronze wave progress stream!
    const h = height ?? (variant === 'goal' ? 30 : variant === 'rail' ? 24 : 22);
    const W = 280;
    const H = 28;
    const midY = 14;
    // Graceful S-wave centerline sampled across 0..100%
    const waveY = (x: number): number =>
      midY + Math.sin((x / W) * Math.PI * 2.4 - 0.5) * 4.2;
    const buildCurvePath = (endX: number): string => {
      const steps = Math.max(4, Math.round((endX - 10) / 14));
      let d = `M 10,${waveY(10).toFixed(1)}`;
      for (let i = 1; i <= steps; i++) {
        const x = 10 + ((endX - 10) * i) / steps;
        const prevX = 10 + ((endX - 10) * (i - 1)) / steps;
        const cx = (prevX + x) / 2;
        const cy = waveY(cx);
        d += ` Q ${cx.toFixed(1)},${cy.toFixed(1)} ${x.toFixed(1)},${waveY(x).toFixed(1)}`;
      }
      return d;
    };
    const fullTrack = buildCurvePath(W - 10);
    const fillEndX = pct > 0 ? Math.max(22, 10 + ((W - 20) * pct) / 100) : 0;
    const fillCurve = fillEndX > 0 ? buildCurvePath(fillEndX) : '';
    const tipY = fillEndX > 0 ? waveY(fillEndX) : midY;
    const bronzeA = variant === 'goal' ? '#C08A56' : '#A16E4A';
    const bronzeB = variant === 'goal' ? '#865831' : '#6B4229';

    const reliefSvg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}">
      <defs>
        <linearGradient id="rlWaveFill" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stop-color="#FFFFFF"/>
          <stop offset="28%" stop-color="${bronzeA}"/>
          <stop offset="100%" stop-color="${bronzeB}"/>
        </linearGradient>
        <linearGradient id="rlTrackFace" x1="0%" y1="0%" x2="0%" y2="100%">
          <stop offset="0%" stop-color="#CFC7BA"/>
          <stop offset="100%" stop-color="#E9E4DC"/>
        </linearGradient>
      </defs>
      <!-- Curvy sculpted plaster base ribbon channel (阳刻 raised rail with soft shadow + sunlit rim) -->
      <path d="${fullTrack}" fill="none" stroke="#9B9285" stroke-opacity="0.34" stroke-width="11.5" stroke-linecap="round" transform="translate(1.5,2.4)"/>
      <path d="${fullTrack}" fill="none" stroke="url(#rlTrackFace)" stroke-width="9.5" stroke-linecap="round"/>
      <path d="${fullTrack}" fill="none" stroke="#FFFFFF" stroke-opacity="0.82" stroke-width="2.2" stroke-linecap="round" transform="translate(-0.7,-2.2)"/>
      ${
        fillCurve
          ? `<!-- 阳刻 raised sculpted wave crest surging along the curve -->
             <path d="${fillCurve}" fill="none" stroke="#6E655A" stroke-opacity="0.38" stroke-width="10.2" stroke-linecap="round" transform="translate(1.8,2.8)"/>
             <path d="${fillCurve}" fill="none" stroke="url(#rlWaveFill)" stroke-width="8.4" stroke-linecap="round"/>
             <path d="${fillCurve}" fill="none" stroke="#FFFDF9" stroke-opacity="0.86" stroke-width="2.2" stroke-linecap="round" transform="translate(-0.9,-2.0)"/>
             <!-- 3D sculpted 阳刻 plaster pearl medallion at the leading wave crest -->
             <circle cx="${(fillEndX + 1.4).toFixed(1)}" cy="${(tipY + 2.1).toFixed(1)}" r="6.2" fill="#7D7468" fill-opacity="0.38"/>
             <circle cx="${fillEndX.toFixed(1)}" cy="${tipY.toFixed(1)}" r="5.6" fill="#FAF8F4" stroke="#B8AFA2" stroke-width="1"/>
             <circle cx="${(fillEndX - 1.5).toFixed(1)}" cy="${(tipY - 1.5).toFixed(1)}" r="2.1" fill="#FFFFFF"/>
             <circle cx="${fillEndX.toFixed(1)}" cy="${tipY.toFixed(1)}" r="2.0" fill="${bronzeA}" fill-opacity="0.85"/>`
          : ''
      }
    </svg>`;
    return (
      <View
        style={[
          {
            height: h,
            backgroundColor: 'transparent',
            overflow: 'visible',
            marginTop: variant === 'goal' ? 6 : 0,
          },
          style,
        ]}
      >
        <NativeSvg xml={reliefSvg} scaleMode="stretch" style={StyleSheet.absoluteFill} />
      </View>
    );
  }

  if (isUkiyoe) {
    // NON-FLAT surging Hokusai ocean wave progress stream (no rectangular bar!)
    const waveH = height ?? (variant === 'goal' ? 30 : variant === 'rail' ? 24 : 20);
    const waveSvg = buildUkiyoeWaveProgressSvg(pct, variant);
    return (
      <View
        style={[
          {
            height: waveH,
            backgroundColor: 'transparent',
            overflow: 'visible',
            marginTop: variant === 'goal' ? 6 : 0,
          },
          style,
        ]}
      >
        <NativeSvg xml={waveSvg} scaleMode="stretch" style={StyleSheet.absoluteFill} />
      </View>
    );
  }

  if (isCelestial) {
    // NON-FLAT curved shooting-comet celestial orbit progress meter!
    const orbitH = height ?? (variant === 'goal' ? 30 : variant === 'rail' ? 24 : 20);
    const orbitSvg = buildCelestialOrbitProgressSvg(pct, variant);
    return (
      <View
        style={[
          {
            height: orbitH,
            backgroundColor: 'transparent',
            overflow: 'visible',
            marginTop: variant === 'goal' ? 6 : 0,
          },
          style,
        ]}
      >
        <NativeSvg xml={orbitSvg} scaleMode="stretch" style={StyleSheet.absoluteFill} />
      </View>
    );
  }

  if (isStained) {
    // NON-FLAT vaulted Gothic stained-glass lancet progress bar with rose-window head!
    const glassH = height ?? (variant === 'goal' ? 30 : variant === 'rail' ? 24 : 20);
    const glassSvg = buildStainedGlassProgressSvg(pct, variant);
    return (
      <View
        style={[
          {
            height: glassH,
            backgroundColor: 'transparent',
            overflow: 'visible',
            marginTop: variant === 'goal' ? 6 : 0,
          },
          style,
        ]}
      >
        <NativeSvg xml={glassSvg} scaleMode="stretch" style={StyleSheet.absoluteFill} />
      </View>
    );
  }

  if (isSketch) {
    // NON-FLAT hand-drawn wavy pastel highlighter squiggle progress trail with star sticker!
    const sketchH = height ?? (variant === 'goal' ? 30 : variant === 'rail' ? 24 : 20);
    const sketchSvg = buildSketchDoodleProgressSvg(pct, variant);
    return (
      <View
        style={[
          {
            height: sketchH,
            backgroundColor: 'transparent',
            overflow: 'visible',
            marginTop: variant === 'goal' ? 6 : 0,
          },
          style,
        ]}
      >
        <NativeSvg xml={sketchSvg} scaleMode="stretch" style={StyleSheet.absoluteFill} />
      </View>
    );
  }

  if (variant === 'rail') {
    const h = height ?? (isUkiyoe || isStained ? 12 : isSketch ? 11 : 10);
    const radius = isUkiyoe ? 3 : isStained ? 4 : isSketch ? 6 : isGlass || isDarkGlass || isCelestial ? 99 : 8;
    const trackBg = isUkiyoe
      ? '#EAE0CA'
      : isStained
        ? '#F2EDE2'
        : isCelestial
          ? '#08070B'
          : isDarkGlass
            ? 'rgba(10, 16, 34, 0.78)'
            : isSketch
              ? '#FFFFFF'
              : isGlass
                ? 'rgba(226, 212, 198, 0.55)'
                : '#EFE3D4';
    const trackBorder = isUkiyoe
      ? '#1A2636'
      : isStained
        ? '#161824'
        : isCelestial
          ? 'rgba(245, 233, 206, 0.58)'
          : isDarkGlass
            ? 'rgba(160, 198, 255, 0.28)'
            : isSketch
              ? '#483D6B'
              : isGlass
                ? 'rgba(255, 255, 255, 0.85)'
                : '#D7BEA2';
    const color = fillColor ?? COLORS.coral;
    const useGradient = isSketch || isCelestial || isUkiyoe || isStained || isDarkGlass;
    const darkGlassRailGradient =
      color === COLORS.mint
        ? ['#0C3B5E', '#0D9488', '#38BDF8', '#A5F3FC']
        : color === COLORS.gold
          ? ['#1E1B4B', '#4F46E5', '#818CF8', '#E0E7FF']
          : ['#2E1065', '#6D28D9', '#9333EA', '#E879F9'];

    return (
      <View
        style={[
          {
            height: h,
            borderRadius: radius,
            backgroundColor: isDarkGlass ? 'rgba(6, 12, 28, 0.84)' : trackBg,
            borderWidth: isUkiyoe || isStained ? 1.75 : isSketch ? 1.75 : 1,
            borderColor: isDarkGlass ? 'rgba(130, 185, 255, 0.24)' : trackBorder,
            borderTopColor: isDarkGlass ? 'rgba(205, 232, 255, 0.38)' : trackBorder,
            overflow: 'hidden',
            justifyContent: 'center',
          },
          style,
        ]}
      >
        <View
          style={{
            height: '100%',
            width: `${pct}%`,
            backgroundColor: useGradient ? 'transparent' : color,
            borderRadius: isUkiyoe || isStained ? 0 : Math.max(2, radius - 2),
            paddingRight: isSketch || isUkiyoe || isStained ? 1.5 : 2,
            alignItems: 'flex-end',
            justifyContent: 'center',
            overflow: 'hidden',
          }}
        >
          {isDarkGlass && (
            <>
              <NativeGradient
                colors={darkGlassRailGradient}
                angle={90}
                noiseAlpha={0.03}
                style={StyleSheet.absoluteFill}
              />
              <View
                pointerEvents="none"
                style={{
                  position: 'absolute',
                  top: 1,
                  left: 3,
                  right: 3,
                  height: Math.max(2, Math.round(h * 0.26)),
                  borderRadius: 4,
                  backgroundColor: 'rgba(235, 248, 255, 0.36)',
                }}
              />
            </>
          )}
          {isSketch && (
            <NativeGradient
              colors={fillColor ? [fillColor, '#FDE97A'] : ['#FF9EBB', '#FDE97A', '#6EE0B8']}
              angle={90}
              noiseAlpha={0.07}
              style={StyleSheet.absoluteFill}
            />
          )}
          {isCelestial && (
            <NativeGradient
              colors={fillColor ? ['#A68B4C', fillColor, '#FAF2DC'] : ['#B89658', '#E5CF9A', '#FAF2DC']}
              angle={90}
              noiseAlpha={0.07}
              style={StyleSheet.absoluteFill}
            />
          )}
          {isUkiyoe && (
            <NativeGradient
              colors={fillColor ? ['#143559', fillColor, '#E3B34C'] : ['#143559', '#2A6F68', '#C83E2B', '#D49A2A']}
              angle={90}
              noiseAlpha={0.07}
              style={StyleSheet.absoluteFill}
            />
          )}
          {isStained && (
            <NativeGradient
              colors={['#1E5FD6', '#D92B3A', '#F2B830', '#28B872']}
              angle={90}
              noiseAlpha={0.05}
              style={StyleSheet.absoluteFill}
            />
          )}
          {isSketch ? (
            <View
              style={{
                width: 2.5,
                height: h - 3,
                borderRadius: 1,
                backgroundColor: '#483D6B',
              }}
            />
          ) : isUkiyoe ? (
            <View
              style={{
                width: 3,
                height: h - 2,
                backgroundColor: '#FAF3E3',
              }}
            />
          ) : isStained ? (
            <View
              style={{
                width: 2.5,
                height: h,
                backgroundColor: '#07070B',
              }}
            />
          ) : (
            /* Glossy specular orb at the runner's exact stride point */
            <View
              style={{
                width: 5,
                height: 5,
                borderRadius: 3,
                backgroundColor: isCelestial
                  ? '#F5EFE0'
                  : isDarkGlass
                    ? '#E0F7FF'
                    : isGlass
                      ? 'rgba(255, 255, 255, 0.85)'
                      : 'rgba(255, 253, 248, 0.82)',
              }}
            />
          )}
        </View>
        {(isSketch || isUkiyoe || isStained || isCelestial) && (
          <View pointerEvents="none" style={{ position: 'absolute', top: 0, bottom: 0, left: 0, right: 0 }}>
            {(isStained
              ? ['16%', '33%', '50%', '66%', '83%']
              : ['25%', '50%', '75%']
            ).map(pos => (
              <View
                key={pos}
                style={{
                  position: 'absolute',
                  left: pos as any,
                  top: 0,
                  bottom: 0,
                  width: isStained ? 2.5 : isUkiyoe ? 1.5 : 1,
                  backgroundColor: isStained
                    ? '#161824'
                    : isUkiyoe
                      ? 'rgba(26, 38, 54, 0.36)'
                      : isCelestial
                        ? 'rgba(9, 8, 13, 0.55)'
                        : 'rgba(72, 61, 107, 0.26)',
                }}
              />
            ))}
          </View>
        )}
      </View>
    );
  }

  // 'goal' or 'compact' bar
  const isGoal = variant === 'goal';
  const h = height ?? (isUkiyoe || isStained ? (isGoal ? 17 : 14) : isGoal ? 16 : 13);
  const radius = isUkiyoe ? 3 : isStained ? 5 : isSketch ? 7 : isGoal ? 10 : 9;
  const trackBg = isUkiyoe
    ? '#EAE0CA'
    : isStained
      ? '#F2EDE2'
      : isCelestial
        ? '#08070B'
        : isDarkGlass
          ? 'rgba(6, 12, 28, 0.84)'
          : isSketch
            ? '#FFFFFF'
            : isGlass
              ? (isGoal ? 'rgba(243, 229, 204, 0.78)' : COLORS.track)
              : (isGoal ? '#F3E5CC' : COLORS.track);
  const trackBorder = isUkiyoe
    ? '#1A2636'
    : isStained
      ? '#161824'
      : isCelestial
        ? 'rgba(245, 233, 206, 0.58)'
        : isDarkGlass
          ? 'rgba(130, 185, 255, 0.24)'
          : isSketch
            ? '#483D6B'
            : isGlass
              ? (isGoal ? 'rgba(255, 255, 255, 0.82)' : 'rgba(255, 255, 255, 0.78)')
              : (isGoal ? '#E5CFA8' : '#E2D2BF');
  const color = fillColor ?? (isGoal ? COLORS.gold : COLORS.coral);
  const useGradient = isSketch || isCelestial || isUkiyoe || isStained || isDarkGlass;
  const darkGlassGradient = isGoal
    ? color === COLORS.mint
      ? ['#0C3B5E', '#0E7490', '#22D3EE', '#A5F3FC']
      : ['#172554', '#1D4ED8', '#38BDF8', '#BAE6FD']
    : color === COLORS.mint
      ? ['#0C3B5E', '#0D9488', '#38BDF8', '#A5F3FC']
      : color === COLORS.gold
        ? ['#1E1B4B', '#4F46E5', '#818CF8', '#E0E7FF']
        : ['#2E1065', '#6D28D9', '#9333EA', '#E879F9'];

  return (
    <View
      style={[
        {
          height: h,
          borderRadius: radius,
          backgroundColor: trackBg,
          borderWidth: isUkiyoe || isStained || isSketch ? 2 : 1,
          borderColor: trackBorder,
          borderTopColor: isDarkGlass ? 'rgba(220, 238, 255, 0.42)' : trackBorder,
          overflow: 'hidden',
          justifyContent: 'center',
          marginTop: 8,
        },
        style,
      ]}
    >
      <View
        style={{
          height: Math.max(2, h - (isUkiyoe || isStained || isSketch ? 4 : 2)),
          width: `${pct}%`,
          backgroundColor: useGradient ? 'transparent' : color,
          borderRadius: isUkiyoe || isStained ? 0 : Math.max(2, radius - 2),
          borderRightWidth: (isSketch || isUkiyoe || isStained) && pct > 0 && pct < 100 ? 2 : 0,
          borderRightColor: isStained ? '#07070B' : isUkiyoe ? '#1A2636' : '#483D6B',
          overflow: 'hidden',
        }}
      >
        {isDarkGlass && (
          <>
            <NativeGradient
              colors={darkGlassGradient}
              angle={90}
              noiseAlpha={0.03}
              style={StyleSheet.absoluteFill}
            />
            <View
              pointerEvents="none"
              style={{
                position: 'absolute',
                top: 1,
                left: 3,
                right: 3,
                height: Math.max(2, Math.round(h * 0.24)),
                borderRadius: 4,
                backgroundColor: 'rgba(255, 255, 255, 0.42)',
              }}
            />
          </>
        )}
        {isSketch && (
          <NativeGradient
            colors={isGoal ? ['#FF9EBB', '#FDE97A', '#6EE0B8'] : [color, '#FDE97A']}
            angle={90}
            noiseAlpha={0.08}
            style={StyleSheet.absoluteFill}
          />
        )}
        {isCelestial && (
          <NativeGradient
            colors={isGoal ? ['#B89658', '#E5CF9A', '#FAF2DC'] : ['#B89658', '#F5E9CE']}
            angle={90}
            noiseAlpha={0.07}
            style={StyleSheet.absoluteFill}
          />
        )}
        {isUkiyoe && (
          <NativeGradient
            colors={isGoal ? ['#143559', '#2A6F68', '#D49A2A'] : ['#143559', '#C83E2B']}
            angle={90}
            noiseAlpha={0.07}
            style={StyleSheet.absoluteFill}
          />
        )}
        {isStained && (
          <NativeGradient
            colors={isGoal ? ['#1E5FD6', '#D92B3A', '#F2B830', '#28B872'] : ['#D92B3A', '#F2B830']}
            angle={90}
            noiseAlpha={0.05}
            style={StyleSheet.absoluteFill}
          />
        )}
      </View>
      {(isSketch || isUkiyoe || isStained || isCelestial) && (
        <View pointerEvents="none" style={{ position: 'absolute', top: 0, bottom: 0, left: 0, right: 0 }}>
          {(isStained
            ? ['16%', '33%', '50%', '66%', '83%']
            : ['25%', '50%', '75%']
          ).map(pos => (
            <View
              key={pos}
              style={{
                position: 'absolute',
                left: pos as any,
                top: 0,
                bottom: 0,
                width: isStained ? 2.5 : isUkiyoe ? 1.5 : 1,
                backgroundColor: isStained
                  ? '#161824'
                  : isUkiyoe
                    ? 'rgba(26, 38, 54, 0.36)'
                    : isCelestial
                      ? 'rgba(9, 8, 13, 0.55)'
                      : 'rgba(72, 61, 107, 0.25)',
              }}
            />
          ))}
        </View>
      )}
    </View>
  );
}
