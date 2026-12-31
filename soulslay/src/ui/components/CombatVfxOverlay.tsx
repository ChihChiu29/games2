import type { CSSProperties } from 'react';
import type { AttackVfxStyle } from '../../engine/types';

/**
 * High-Craft Papercraft & Sumi-Ink Combat VFX
 * Sweeping razor-tapered Bezier blade arcs that slice across the standee,
 * leaving a momentary dark X-Acto paper-cut slit with exposed cream pulp lip
 * and fine flying kraft-paper shavings.
 */
interface PaperChip {
  points: string;
  fill: string;
  dx: string;
  dy: string;
  rot: string;
  delay?: string;
}

function PaperChips({ chips }: { chips: PaperChip[] }) {
  return (
    <g className="vfx-chips-layer">
      {chips.map((c, idx) => (
        <polygon
          key={idx}
          points={c.points}
          fill={c.fill}
          className="vfx-paper-chip"
          style={
            {
              '--chip-dx': c.dx,
              '--chip-dy': c.dy,
              '--chip-rot': c.rot,
              animationDelay: c.delay ?? '0.04s',
            } as CSSProperties
          }
        />
      ))}
    </g>
  );
}

const SLASH_CHIPS: PaperChip[] = [
  { points: '42,66 49,62 46,68', fill: '#f5e8cc', dx: '-18px', dy: '-14px', rot: '-65deg', delay: '0.03s' },
  { points: '62,48 70,45 66,51', fill: '#d6b078', dx: '16px', dy: '-18px', rot: '75deg', delay: '0.05s' },
  { points: '78,34 84,30 82,36', fill: '#fff5df', dx: '20px', dy: '-8px', rot: '110deg', delay: '0.06s' },
  { points: '52,58 58,56 54,62', fill: '#2a1a10', dx: '14px', dy: '16px', rot: '55deg', delay: '0.04s' },
  { points: '32,78 38,75 35,81', fill: '#c89e64', dx: '-16px', dy: '12px', rot: '-85deg', delay: '0.02s' },
  { points: '68,42 73,40 71,44', fill: '#f5e8cc', dx: '22px', dy: '6px', rot: '95deg', delay: '0.07s' },
];

const CLEAVE_CHIPS: PaperChip[] = [
  ...SLASH_CHIPS,
  { points: '46,42 53,39 50,45', fill: '#fff4d8', dx: '-20px', dy: '-16px', rot: '-90deg', delay: '0.08s' },
  { points: '74,74 81,71 78,77', fill: '#d99a4e', dx: '18px', dy: '18px', rot: '80deg', delay: '0.09s' },
];

const ENEMY_HIT_CHIPS: PaperChip[] = [
  { points: '72,42 79,39 76,45', fill: '#f5e8cc', dx: '18px', dy: '-12px', rot: '70deg', delay: '0.03s' },
  { points: '52,62 59,59 56,65', fill: '#d94c42', dx: '-18px', dy: '-10px', rot: '-75deg', delay: '0.05s' },
  { points: '36,78 42,75 40,81', fill: '#c89e64', dx: '-20px', dy: '14px', rot: '-105deg', delay: '0.06s' },
  { points: '60,54 66,52 63,58', fill: '#220c0a', dx: '14px', dy: '18px', rot: '60deg', delay: '0.04s' },
  { points: '46,70 51,68 49,73', fill: '#ffe8d8', dx: '-12px', dy: '18px', rot: '-55deg', delay: '0.07s' },
];

const MULTI_HIT_TRANSFORMS: readonly string[] = [
  'translate(0px, 0px) rotate(0deg)',
  'translate(6px, -7px) scaleX(-1) rotate(-8deg)',
  'translate(-7px, 6px) rotate(22deg)',
  'translate(5px, 9px) scaleX(-1) rotate(18deg)',
  'translate(-4px, -9px) rotate(-18deg)',
];

function getHitVariantStyle(hitIndex = 0): CSSProperties | undefined {
  if (hitIndex <= 0) return undefined;
  return {
    transform: MULTI_HIT_TRANSFORMS[hitIndex % MULTI_HIT_TRANSFORMS.length],
  };
}

export function AttackVfxSvg({ style, hitIndex = 0 }: { style: AttackVfxStyle; hitIndex?: number }) {
  const variantStyle = getHitVariantStyle(hitIndex);
  switch (style) {
    case 'cleave':
      return (
        <svg className="vfx-svg vfx-cleave" viewBox="0 0 120 120" style={variantStyle} aria-hidden="true">
          {/* Cut 1: Bottom-left to top-right X-Acto paper slit + exposed pulp lip */}
          <g className="vfx-cut-slit">
            <path d="M 16 98 Q 56 54 104 16" fill="none" stroke="#160c06" strokeWidth="4.2" strokeLinecap="round" />
            <path
              d="M 19 99 Q 58 56 105 18"
              fill="none"
              stroke="#f2e1bc"
              strokeWidth="1.6"
              strokeDasharray="9 3 5 2 12 3"
              strokeLinecap="round"
            />
          </g>
          {/* Cut 2: Top-left to bottom-right cross slit (delayed 55ms) */}
          <g className="vfx-cut-slit vfx-delay-2">
            <path d="M 20 20 Q 60 58 102 98" fill="none" stroke="#160c06" strokeWidth="3.8" strokeLinecap="round" />
            <path
              d="M 18 22 Q 58 60 100 100"
              fill="none"
              stroke="#f2e1bc"
              strokeWidth="1.5"
              strokeDasharray="8 3 6 2 10 3"
              strokeLinecap="round"
            />
          </g>
          {/* Sweeping razor-tapered crescent blade 1 */}
          <g className="vfx-blade-sweep">
            <path
              d="M 10 104 Q 50 48 112 10 Q 62 58 18 102 Z"
              fill="#e8be74"
              stroke="#1c1109"
              strokeWidth="1.5"
            />
            <path d="M 18 98 Q 54 52 106 15 Q 60 56 22 97 Z" fill="#fff8e6" />
          </g>
          {/* Sweeping razor-tapered crescent blade 2 */}
          <g className="vfx-blade-sweep vfx-delay-2">
            <path
              d="M 14 14 Q 62 50 108 104 Q 56 62 16 20 Z"
              fill="#d9944a"
              stroke="#1c1109"
              strokeWidth="1.4"
            />
            <path d="M 20 20 Q 60 54 102 98 Q 58 60 22 24 Z" fill="#fff6e0" />
          </g>
          <PaperChips chips={CLEAVE_CHIPS} />
        </svg>
      );

    case 'pierce':
      return (
        <svg className="vfx-svg vfx-pierce" viewBox="0 0 120 120" style={variantStyle} aria-hidden="true">
          {/* Horizontal paper-puncture slit */}
          <g className="vfx-cut-slit">
            <path d="M 12 60 Q 60 56 108 59" fill="none" stroke="#140c07" strokeWidth="3.4" strokeLinecap="round" />
            <path
              d="M 14 62 Q 60 58 106 61"
              fill="none"
              stroke="#e8f5e8"
              strokeWidth="1.4"
              strokeDasharray="10 3 6 2"
            />
          </g>
          {/* Sweeping needle lance */}
          <g className="vfx-blade-sweep">
            <path
              d="M 6 61 Q 56 52 116 58 Q 58 66 6 61 Z"
              fill="#d8f2e4"
              stroke="#18201a"
              strokeWidth="1.4"
            />
            <path d="M 18 60 Q 60 55 110 58 Q 60 63 18 60 Z" fill="#ffffff" />
            <path d="M 20 44 Q 60 39 98 37 Q 62 44 20 44 Z" fill="#8ad4bc" opacity="0.85" />
            <path d="M 22 76 Q 60 73 96 74 Q 62 79 22 76 Z" fill="#88cc94" opacity="0.8" />
          </g>
          <PaperChips
            chips={[
              { points: '92,48 99,45 96,51', fill: '#f5ecd6', dx: '18px', dy: '-14px', rot: '85deg', delay: '0.04s' },
              { points: '90,68 97,66 94,72', fill: '#94d4bc', dx: '18px', dy: '14px', rot: '65deg', delay: '0.05s' },
              { points: '76,54 82,52 79,57', fill: '#fff8e6', dx: '22px', dy: '-4px', rot: '110deg', delay: '0.06s' },
            ]}
          />
        </svg>
      );

    case 'fire':
      return (
        <svg className="vfx-svg vfx-fire" viewBox="0 0 120 120" style={variantStyle} aria-hidden="true">
          <path
            d="M60 16 C76 36 90 52 85 74 C80 94 40 94 35 74 C30 52 44 36 60 16 Z"
            fill="#d45a28"
            stroke="#1e1008"
            strokeWidth="2"
          />
          <path
            d="M60 30 C71 46 78 58 74 74 C70 86 50 86 46 74 C42 58 49 46 60 30 Z"
            fill="#f09c3e"
            stroke="#1e1008"
            strokeWidth="1.4"
          />
          <path
            d="M60 46 C66 56 70 64 67 74 C64 81 56 81 53 74 C50 64 54 56 60 46 Z"
            fill="#fff3cc"
          />
          <PaperChips
            chips={[
              { points: '34,42 40,38 38,45', fill: '#f09c3e', dx: '-16px', dy: '-18px', rot: '-70deg' },
              { points: '82,40 88,36 86,43', fill: '#fff3cc', dx: '16px', dy: '-20px', rot: '80deg' },
              { points: '58,20 63,16 62,22', fill: '#d45a28', dx: '4px', dy: '-22px', rot: '45deg' },
            ]}
          />
        </svg>
      );

    case 'venom':
      return (
        <svg className="vfx-svg vfx-venom" viewBox="0 0 120 120" aria-hidden="true">
          <path
            d="M28 74 C18 52 38 28 62 32 C84 22 104 48 92 70 C98 92 68 102 52 90 C36 96 22 86 28 74 Z"
            fill="rgba(78, 168, 72, 0.45)"
            stroke="#1a2416"
            strokeWidth="2"
          />
          <path d="M36 50 C44 38 56 42 52 56 C48 64 32 60 36 50 Z" fill="#82dc7a" stroke="#1a2416" strokeWidth="1.4" />
          <path d="M68 48 C78 40 90 54 80 66 C70 72 62 56 68 48 Z" fill="#58b85a" stroke="#1a2416" strokeWidth="1.4" />
          <path d="M52 68 C62 62 72 76 62 86 C52 90 44 76 52 68 Z" fill="#c4f7b8" stroke="#1a2416" strokeWidth="1.2" />
        </svg>
      );

    case 'doom':
      return (
        <svg className="vfx-svg vfx-doom" viewBox="0 0 120 120" aria-hidden="true">
          <circle cx="60" cy="60" r="44" fill="none" stroke="#c9a6ff" strokeWidth="3" strokeDasharray="10 5" />
          <path
            d="M40 78 L46 42 C48 28 72 28 74 42 L80 78 Z"
            fill="#734eb5"
            stroke="#1b1128"
            strokeWidth="2.2"
          />
          <circle cx="60" cy="84" r="6.5" fill="#ede2ff" stroke="#1b1128" strokeWidth="1.6" />
        </svg>
      );

    case 'oath':
      return (
        <svg className="vfx-svg vfx-oath" viewBox="0 0 120 120" aria-hidden="true">
          <path
            d="M60 6 L70 48 L112 60 L70 72 L60 114 L50 72 L8 60 L50 48 Z"
            fill="#e3b14a"
            stroke="#22160a"
            strokeWidth="1.8"
          />
          <path d="M60 16 L66 52 L100 60 L66 68 L60 104 L54 68 L20 60 L54 52 Z" fill="#fff6d6" />
        </svg>
      );

    case 'slash':
    default:
      return (
        <svg className="vfx-svg vfx-slash" viewBox="0 0 120 120" style={variantStyle} aria-hidden="true">
          {/* Layer 1: Momentary dark X-Acto paper-cut slit + torn cream paper-pulp edge */}
          <g className="vfx-cut-slit">
            <path
              d="M 16 100 Q 56 54 104 16"
              fill="none"
              stroke="#140a05"
              strokeWidth="4.4"
              strokeLinecap="round"
            />
            <path
              d="M 19 101 Q 59 56 106 18"
              fill="none"
              stroke="#f4e4c1"
              strokeWidth="1.7"
              strokeDasharray="10 3 6 2 14 3"
              strokeLinecap="round"
            />
            <path
              d="M 14 98 Q 53 51 101 14"
              fill="none"
              stroke="#c79e63"
              strokeWidth="1.2"
              strokeDasharray="7 4 9 3"
              strokeLinecap="round"
            />
          </g>
          {/* Layer 2: High-velocity sweeping razor-tapered sumi-ink & parchment blade arc */}
          <g className="vfx-blade-sweep">
            <path
              d="M 10 104 Q 48 48 112 10 Q 62 58 18 102 Z"
              fill="#e6be78"
              stroke="#1c1109"
              strokeWidth="1.6"
            />
            <path d="M 18 98 Q 54 52 106 15 Q 60 56 22 97 Z" fill="#fff9e8" />
          </g>
          {/* Layer 3: Fine torn-paper shavings flying outward from the cut */}
          <PaperChips chips={SLASH_CHIPS} />
        </svg>
      );
  }
}

export function ShieldEmblemSvg({ mode }: { mode: 'gain' | 'break' }) {
  if (mode === 'break') {
    return (
      <svg className="vfx-svg vfx-shield-break" viewBox="0 0 120 120" aria-hidden="true">
        <path
          d="M57 22 L28 34 L32 70 C36 86 48 96 57 102 L53 62 L59 44 Z"
          fill="#6fa4c9"
          stroke="#18120c"
          strokeWidth="2.2"
        />
        <path
          d="M65 22 L92 34 L88 70 C84 86 72 96 63 102 L66 64 L61 46 Z"
          fill="#6fa4c9"
          stroke="#18120c"
          strokeWidth="2.2"
        />
        <path d="M58 20 L63 45 L55 62 L62 102" fill="none" stroke="#c9362b" strokeWidth="3.6" strokeLinecap="round" />
        <PaperChips
          chips={[
            { points: '48,38 54,35 52,41', fill: '#e8f6ff', dx: '-14px', dy: '-14px', rot: '-65deg' },
            { points: '68,78 74,75 72,81', fill: '#8ec3e8', dx: '14px', dy: '14px', rot: '75deg' },
          ]}
        />
      </svg>
    );
  }
  return (
    <svg className="vfx-svg vfx-shield-gain" viewBox="0 0 120 120" aria-hidden="true">
      <path
        d="M60 20 L90 32 L86 68 C82 85 70 96 60 102 C50 96 38 85 34 68 L30 32 Z"
        fill="#5a8fb8"
        stroke="#18120c"
        strokeWidth="2.4"
      />
      <path
        d="M60 28 L82 37 L79 66 C76 79 67 88 60 93 C53 88 44 79 41 66 L38 37 Z"
        fill="#8ec3e8"
        stroke="#18120c"
        strokeWidth="1.4"
      />
      <path d="M60 34 L60 86 M43 53 L77 53" stroke="#f5f0e2" strokeWidth="2.8" strokeLinecap="round" />
    </svg>
  );
}

export function EnemyHitSlashSvg({ hitIndex = 0 }: { hitIndex?: number }) {
  const variantStyle = getHitVariantStyle(hitIndex);
  return (
    <svg className="vfx-svg vfx-enemy-hit" viewBox="0 0 120 120" style={variantStyle} aria-hidden="true">
      {/* Dark paper-cut slit + exposed cream pulp edge */}
      <g className="vfx-cut-slit">
        <path d="M 100 20 Q 58 54 18 98" fill="none" stroke="#180806" strokeWidth="4" strokeLinecap="round" />
        <path
          d="M 98 22 Q 56 56 16 100"
          fill="none"
          stroke="#f2dfc0"
          strokeWidth="1.5"
          strokeDasharray="9 3 6 2"
        />
      </g>
      {/* Sweeping twin crimson-ink curved claw slashes */}
      <g className="vfx-blade-sweep-rev">
        <path
          d="M 106 14 Q 62 46 12 102 Q 54 58 102 20 Z"
          fill="#c92e28"
          stroke="#1c0908"
          strokeWidth="1.5"
        />
        <path d="M 100 20 Q 60 52 20 94 Q 56 56 96 24 Z" fill="#ffe6dc" />
        <path
          d="M 108 38 Q 70 64 28 106 Q 64 72 104 42 Z"
          fill="#e0564a"
          stroke="#1c0908"
          strokeWidth="1.2"
          opacity="0.92"
        />
      </g>
      <PaperChips chips={ENEMY_HIT_CHIPS} />
    </svg>
  );
}
