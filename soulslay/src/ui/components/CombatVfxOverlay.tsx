import type { AttackVfxStyle } from '../../engine/types';

/**
 * Physical Cut-Cardboard & Torn-Paper Combat VFX
 * Layered kraft/parchment cutouts, dark ink outlines, corrugated notch edges,
 * and flying torn paper scraps — zero neon glow!
 */
export function AttackVfxSvg({ style }: { style: AttackVfxStyle }) {
  switch (style) {
    case 'cleave':
      return (
        <svg className="vfx-svg vfx-cleave" viewBox="0 0 120 120" aria-hidden="true">
          {/* Cut-paper X-slash backing shadow */}
          <g transform="translate(3, 4)" opacity="0.58">
            <polygon points="10,96 42,58 64,42 108,12 96,34 68,58 34,90 16,106" fill="#180e08" />
            <polygon points="18,16 54,48 84,74 108,104 88,96 58,68 28,36 12,24" fill="#180e08" />
          </g>
          {/* Main torn kraft/amber cardstock slashes */}
          <polygon
            points="10,96 42,58 64,42 108,12 96,34 68,58 34,90 16,106"
            fill="#d9944a"
            stroke="#1e120a"
            strokeWidth="2.6"
            strokeLinejoin="miter"
          />
          <polygon
            points="18,16 54,48 84,74 108,104 88,96 58,68 28,36 12,24"
            fill="#e6b86e"
            stroke="#1e120a"
            strokeWidth="2.6"
            strokeLinejoin="miter"
          />
          {/* Inner cream paper-core tear */}
          <polygon points="20,90 54,56 98,20 84,36 52,64 26,92" fill="#fff4d8" />
          <polygon points="24,24 58,56 96,94 82,88 52,60 22,30" fill="#fff4d8" />
          {/* Center paper-burst star cutout */}
          <polygon
            points="60,36 66,51 82,52 69,62 74,78 60,68 46,78 51,62 38,52 54,51"
            fill="#f4e2bc"
            stroke="#1e120a"
            strokeWidth="2.2"
            strokeLinejoin="miter"
          />
          {/* Flying cut-paper scraps */}
          <g className="vfx-scraps">
            <polygon points="26,42 35,38 32,48" fill="#e8cfa0" stroke="#1e120a" strokeWidth="1.6" />
            <polygon points="88,46 98,40 94,52" fill="#d9944a" stroke="#1e120a" strokeWidth="1.6" />
            <polygon points="44,94 54,88 50,100" fill="#fff0cc" stroke="#1e120a" strokeWidth="1.6" />
            <polygon points="74,22 82,16 80,28" fill="#e6b86e" stroke="#1e120a" strokeWidth="1.6" />
          </g>
        </svg>
      );
    case 'pierce':
      return (
        <svg className="vfx-svg vfx-pierce" viewBox="0 0 120 120" aria-hidden="true">
          {/* Paper spear-thrust shadow */}
          <g transform="translate(3, 4)" opacity="0.55">
            <polygon points="6,62 56,52 114,58 58,68 10,66" fill="#180e08" />
          </g>
          {/* Torn secondary paper ribbons */}
          <polygon
            points="14,43 60,36 104,33 66,43 18,45"
            fill="#8ec9b8"
            stroke="#1a1814"
            strokeWidth="2"
            strokeLinejoin="miter"
          />
          <polygon
            points="18,80 62,75 102,78 64,84 22,84"
            fill="#94c98e"
            stroke="#1a1814"
            strokeWidth="2"
            strokeLinejoin="miter"
          />
          {/* Primary cut-cardstock needle lance */}
          <polygon
            points="6,62 56,51 115,58 58,68 10,66"
            fill="#f5ecd6"
            stroke="#1c120b"
            strokeWidth="2.6"
            strokeLinejoin="miter"
          />
          <polygon points="26,61 62,56 102,58 62,62" fill="#ffffff" />
          {/* Impact paper-punch burst */}
          <g className="vfx-scraps">
            <polygon points="92,42 103,36 98,48" fill="#f5ecd6" stroke="#1c120b" strokeWidth="1.6" />
            <polygon points="90,74 102,72 96,84" fill="#8ec9b8" stroke="#1c120b" strokeWidth="1.6" />
            <polygon points="78,48 86,44 82,53" fill="#fff4d8" stroke="#1c120b" strokeWidth="1.4" />
          </g>
        </svg>
      );
    case 'fire':
      return (
        <svg className="vfx-svg vfx-fire" viewBox="0 0 120 120" aria-hidden="true">
          {/* Layered paper flame cutouts (3 stacked cardstock tiers) */}
          <polygon
            points="60,14 74,36 92,30 86,58 98,74 80,96 40,96 22,74 34,58 28,30 46,36"
            fill="#c94f24"
            stroke="#1e110a"
            strokeWidth="2.6"
            strokeLinejoin="miter"
          />
          <polygon
            points="60,28 72,48 82,46 78,72 68,88 52,88 42,72 38,46 48,48"
            fill="#e88a34"
            stroke="#1e110a"
            strokeWidth="2.2"
            strokeLinejoin="miter"
          />
          <polygon
            points="60,44 68,60 66,80 54,80 52,60"
            fill="#fff0c2"
            stroke="#1e110a"
            strokeWidth="1.8"
            strokeLinejoin="miter"
          />
          <g className="vfx-scraps">
            <polygon points="24,42 32,36 30,46" fill="#e88a34" stroke="#1e110a" strokeWidth="1.5" />
            <polygon points="90,38 99,32 95,44" fill="#fff0c2" stroke="#1e110a" strokeWidth="1.5" />
          </g>
        </svg>
      );
    case 'venom':
      return (
        <svg className="vfx-svg vfx-venom" viewBox="0 0 120 120" aria-hidden="true">
          {/* Cut-paper poison splash layers */}
          <polygon
            points="30,74 18,52 38,30 62,34 86,24 102,48 90,72 96,90 66,100 50,88 32,94"
            fill="#488f46"
            stroke="#161f14"
            strokeWidth="2.6"
            strokeLinejoin="miter"
          />
          <polygon
            points="36,52 46,38 60,44 54,60 36,60"
            fill="#88d47a"
            stroke="#161f14"
            strokeWidth="2"
            strokeLinejoin="miter"
          />
          <polygon
            points="68,48 82,42 88,58 76,68 64,58"
            fill="#6ab85e"
            stroke="#161f14"
            strokeWidth="2"
            strokeLinejoin="miter"
          />
          <polygon
            points="50,68 64,64 68,80 54,86 44,76"
            fill="#c6f5b8"
            stroke="#161f14"
            strokeWidth="1.8"
            strokeLinejoin="miter"
          />
          <g className="vfx-scraps">
            <polygon points="84,26 93,20 90,32" fill="#c6f5b8" stroke="#161f14" strokeWidth="1.5" />
            <polygon points="22,36 30,30 28,41" fill="#88d47a" stroke="#161f14" strokeWidth="1.5" />
          </g>
        </svg>
      );
    case 'doom':
      return (
        <svg className="vfx-svg vfx-doom" viewBox="0 0 120 120" aria-hidden="true">
          <polygon
            points="60,12 96,28 108,60 96,92 60,108 24,92 12,60 24,28"
            fill="rgba(78, 52, 128, 0.35)"
            stroke="#c9a6ff"
            strokeWidth="3"
            strokeDasharray="10 5"
          />
          <polygon
            points="38,80 46,38 60,26 74,38 82,80"
            fill="#6e4ba8"
            stroke="#1b1228"
            strokeWidth="2.6"
            strokeLinejoin="miter"
          />
          <polygon points="54,80 66,80 60,94" fill="#e8dcff" stroke="#1b1228" strokeWidth="2" />
        </svg>
      );
    case 'oath':
      return (
        <svg className="vfx-svg vfx-oath" viewBox="0 0 120 120" aria-hidden="true">
          <polygon
            points="60,6 72,46 112,60 72,74 60,114 48,74 8,60 48,46"
            fill="#d9a441"
            stroke="#22160a"
            strokeWidth="2.6"
            strokeLinejoin="miter"
          />
          <polygon
            points="60,18 67,51 98,60 67,69 60,102 53,69 22,60 53,51"
            fill="#fff3cc"
            stroke="#22160a"
            strokeWidth="2"
            strokeLinejoin="miter"
          />
        </svg>
      );
    case 'slash':
    default:
      return (
        <svg className="vfx-svg vfx-slash" viewBox="0 0 120 120" aria-hidden="true">
          {/* Offset dark kraft shadow cutout (gives physical 3D cardboard lift) */}
          <polygon
            points="10,98 34,68 62,42 108,10 98,32 72,56 44,82 18,106"
            transform="translate(3.5, 4.5)"
            fill="rgba(22, 12, 6, 0.62)"
          />
          {/* Outer torn kraft/parchment cardstock blade-rip */}
          <polygon
            points="10,98 34,68 48,58 62,42 84,28 108,10 98,32 82,44 72,56 54,68 44,82 18,106"
            fill="#e3c084"
            stroke="#1e120a"
            strokeWidth="2.8"
            strokeLinejoin="miter"
          />
          {/* Secondary crimson/rust ink-cut notch along the inner edge */}
          <polygon
            points="18,96 42,70 68,46 102,16 92,34 66,56 38,82 22,98"
            fill="#fff3d6"
            stroke="#3a2212"
            strokeWidth="1.6"
            strokeLinejoin="miter"
          />
          {/* Hand-inked speed-cut hatch marks */}
          <line x1="30" y1="78" x2="40" y2="86" stroke="#1e120a" strokeWidth="2" />
          <line x1="56" y1="54" x2="66" y2="62" stroke="#1e120a" strokeWidth="2" />
          <line x1="80" y1="32" x2="88" y2="39" stroke="#1e120a" strokeWidth="2" />
          {/* Flying cut-cardboard triangular scraps & paper chips */}
          <g className="vfx-scraps">
            <polygon points="34,46 46,40 42,52" fill="#e8cfa0" stroke="#1e120a" strokeWidth="1.8" />
            <polygon points="74,64 86,58 82,70" fill="#d9a45b" stroke="#1e120a" strokeWidth="1.8" />
            <polygon points="54,28 63,21 61,32" fill="#fff3d6" stroke="#1e120a" strokeWidth="1.6" />
            <polygon points="48,88 57,83 54,94" fill="#c99552" stroke="#1e120a" strokeWidth="1.6" />
            <polygon points="88,42 96,38 94,47" fill="#fff3d6" stroke="#1e120a" strokeWidth="1.5" />
          </g>
        </svg>
      );
  }
}

export function ShieldEmblemSvg({ mode }: { mode: 'gain' | 'break' }) {
  if (mode === 'break') {
    return (
      <svg className="vfx-svg vfx-shield-break" viewBox="0 0 120 120" aria-hidden="true">
        {/* Split cardboard shield halves */}
        <polygon
          points="56,20 26,32 30,70 42,90 56,102 52,62 58,44"
          fill="#6fa4c9"
          stroke="#18120c"
          strokeWidth="2.8"
          strokeLinejoin="miter"
        />
        <polygon
          points="66,20 94,32 90,70 78,90 64,102 68,64 62,46"
          fill="#6fa4c9"
          stroke="#18120c"
          strokeWidth="2.8"
          strokeLinejoin="miter"
        />
        {/* Jagged paper-rip crack */}
        <polyline
          points="58,18 64,45 54,62 63,104"
          fill="none"
          stroke="#c9362b"
          strokeWidth="4.2"
          strokeLinejoin="miter"
        />
        <g className="vfx-scraps">
          <polygon points="46,16 54,12 52,22" fill="#e8cfa0" stroke="#18120c" strokeWidth="1.6" />
          <polygon points="72,96 82,92 78,103" fill="#8cc4e8" stroke="#18120c" strokeWidth="1.6" />
        </g>
      </svg>
    );
  }
  return (
    <svg className="vfx-svg vfx-shield-gain" viewBox="0 0 120 120" aria-hidden="true">
      <polygon
        points="60,18 92,30 88,68 74,90 60,104 46,90 32,68 28,30"
        fill="#5a8fb8"
        stroke="#18120c"
        strokeWidth="3"
        strokeLinejoin="miter"
      />
      <polygon
        points="60,26 84,36 80,66 70,84 60,94 50,84 40,66 36,36"
        fill="#8ec3e8"
        stroke="#18120c"
        strokeWidth="2"
        strokeLinejoin="miter"
      />
      <path d="M60 32 L60 88 M42 52 L78 52" stroke="#f5f0e2" strokeWidth="3.2" strokeLinecap="square" />
    </svg>
  );
}

export function EnemyHitSlashSvg() {
  return (
    <svg className="vfx-svg vfx-enemy-hit" viewBox="0 0 120 120" aria-hidden="true">
      {/* Dark kraft paper backing shadow */}
      <g transform="translate(3, 4)" opacity="0.6">
        <polygon points="104,18 68,48 44,72 16,102 28,82 54,54 84,26" fill="#180a08" />
        <polygon points="108,42 78,66 56,86 30,108 42,90 68,66 94,44" fill="#180a08" />
      </g>
      {/* Twin crimson torn-cardstock claw/blade rips */}
      <polygon
        points="104,18 68,48 44,72 16,102 28,82 54,54 84,26"
        fill="#b82924"
        stroke="#1c0b09"
        strokeWidth="2.6"
        strokeLinejoin="miter"
      />
      <polygon
        points="108,42 78,66 56,86 30,108 42,90 68,66 94,44"
        fill="#d95348"
        stroke="#1c0b09"
        strokeWidth="2.4"
        strokeLinejoin="miter"
      />
      {/* Torn cream paper core */}
      <polygon points="96,24 62,54 26,92 38,76 66,48" fill="#ffe8d6" />
      {/* Flying crimson & parchment paper scraps */}
      <g className="vfx-scraps">
        <polygon points="44,34 54,28 50,40" fill="#d95348" stroke="#1c0b09" strokeWidth="1.6" />
        <polygon points="78,80 88,74 84,86" fill="#e8cfa0" stroke="#1c0b09" strokeWidth="1.6" />
        <polygon points="24,64 34,58 30,70" fill="#ffe8d6" stroke="#1c0b09" strokeWidth="1.5" />
      </g>
    </svg>
  );
}
