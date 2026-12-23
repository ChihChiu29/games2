import type { AttackVfxStyle } from '../../engine/types';

export function AttackVfxSvg({ style }: { style: AttackVfxStyle }) {
  switch (style) {
    case 'cleave':
      return (
        <svg className="vfx-svg vfx-cleave" viewBox="0 0 120 120" aria-hidden="true">
          <path d="M 16 102 Q 60 52 104 16" fill="none" stroke="#ff944d" strokeWidth="9" strokeLinecap="round" />
          <path d="M 20 20 Q 62 62 102 100" fill="none" stroke="#ffd38c" strokeWidth="7" strokeLinecap="round" />
          <path d="M 20 98 Q 60 54 100 20" fill="none" stroke="#ffffff" strokeWidth="2.5" strokeLinecap="round" />
          <circle cx="60" cy="58" r="14" fill="rgba(255, 211, 140, 0.45)" />
        </svg>
      );
    case 'pierce':
      return (
        <svg className="vfx-svg vfx-pierce" viewBox="0 0 120 120" aria-hidden="true">
          <line x1="12" y1="42" x2="106" y2="34" stroke="#8ef5ec" strokeWidth="4.5" strokeLinecap="round" />
          <line x1="8" y1="62" x2="112" y2="60" stroke="#ffffff" strokeWidth="5.5" strokeLinecap="round" />
          <line x1="16" y1="84" x2="104" y2="80" stroke="#7ef08a" strokeWidth="4" strokeLinecap="round" />
          <polygon points="112,60 94,52 98,60 94,68" fill="#ffffff" />
        </svg>
      );
    case 'fire':
      return (
        <svg className="vfx-svg vfx-fire" viewBox="0 0 120 120" aria-hidden="true">
          <circle cx="60" cy="62" r="36" fill="rgba(232,135,44,0.28)" stroke="#ff944d" strokeWidth="4" strokeDasharray="10 6" />
          <path
            d="M60 18 C75 38 88 52 84 74 C80 94 40 94 36 74 C32 52 45 38 60 18 Z"
            fill="rgba(255, 148, 77, 0.72)"
            stroke="#ffe1a8"
            strokeWidth="3"
          />
          <path
            d="M60 36 C69 48 74 58 72 72 C69 84 51 84 48 72 C46 58 51 48 60 36 Z"
            fill="#fff0c2"
          />
        </svg>
      );
    case 'venom':
      return (
        <svg className="vfx-svg vfx-venom" viewBox="0 0 120 120" aria-hidden="true">
          <circle cx="60" cy="62" r="34" fill="rgba(94, 184, 87, 0.25)" stroke="#7ef08a" strokeWidth="3.5" strokeDasharray="7 5" />
          <circle cx="42" cy="48" r="10" fill="#7ef08a" opacity="0.85" />
          <circle cx="76" cy="54" r="12" fill="#5eb857" opacity="0.85" />
          <circle cx="58" cy="76" r="14" fill="#9cf296" opacity="0.8" />
          <circle cx="38" cy="78" r="6" fill="#d4ffd2" />
          <circle cx="84" cy="36" r="5" fill="#d4ffd2" />
        </svg>
      );
    case 'doom':
      return (
        <svg className="vfx-svg vfx-doom" viewBox="0 0 120 120" aria-hidden="true">
          <circle cx="60" cy="60" r="46" fill="none" stroke="#c9a6ff" strokeWidth="4" strokeDasharray="10 5" />
          <path
            d="M40 78 L46 42 C48 28 72 28 74 42 L80 78 Z"
            fill="rgba(138, 92, 246, 0.55)"
            stroke="#e8dcff"
            strokeWidth="3"
          />
          <circle cx="60" cy="84" r="7" fill="#e8dcff" />
        </svg>
      );
    case 'oath':
      return (
        <svg className="vfx-svg vfx-oath" viewBox="0 0 120 120" aria-hidden="true">
          <rect x="44" y="6" width="32" height="108" rx="8" fill="rgba(242, 193, 78, 0.38)" />
          <line x1="60" y1="6" x2="60" y2="114" stroke="#fff2c2" strokeWidth="6" strokeLinecap="round" />
          <line x1="34" y1="44" x2="86" y2="44" stroke="#f2c14e" strokeWidth="5" strokeLinecap="round" />
        </svg>
      );
    case 'slash':
    default:
      return (
        <svg className="vfx-svg vfx-slash" viewBox="0 0 120 120" aria-hidden="true">
          <path d="M 18 98 Q 58 46 104 16" fill="none" stroke="#ffd38c" strokeWidth="7.5" strokeLinecap="round" />
          <path d="M 22 96 Q 60 50 100 20" fill="none" stroke="#ffffff" strokeWidth="2.5" strokeLinecap="round" />
        </svg>
      );
  }
}

export function ShieldEmblemSvg({ mode }: { mode: 'gain' | 'break' }) {
  if (mode === 'break') {
    return (
      <svg className="vfx-svg vfx-shield-break" viewBox="0 0 120 120" aria-hidden="true">
        <circle cx="60" cy="60" r="44" fill="none" stroke="#ff7b7b" strokeWidth="3.5" strokeDasharray="8 6" />
        <path
          d="M57 22 L28 34 L32 70 C36 86 48 96 57 102 L53 62 L59 44 Z"
          fill="rgba(124, 212, 255, 0.42)"
          stroke="#e8f6ff"
          strokeWidth="2.5"
        />
        <path
          d="M65 22 L92 34 L88 70 C84 86 72 96 63 102 L66 64 L61 46 Z"
          fill="rgba(124, 212, 255, 0.42)"
          stroke="#e8f6ff"
          strokeWidth="2.5"
        />
        <path d="M58 20 L63 45 L55 62 L62 102" fill="none" stroke="#ff5c5c" strokeWidth="4" strokeLinecap="round" />
      </svg>
    );
  }
  return (
    <svg className="vfx-svg vfx-shield-gain" viewBox="0 0 120 120" aria-hidden="true">
      <circle cx="60" cy="60" r="46" fill="rgba(95, 168, 232, 0.22)" stroke="#7cd4ff" strokeWidth="3.5" />
      <path
        d="M60 20 L90 32 L86 68 C82 85 70 96 60 102 C50 96 38 85 34 68 L30 32 Z"
        fill="rgba(95, 168, 232, 0.52)"
        stroke="#e8f6ff"
        strokeWidth="3.5"
      />
      <path d="M60 30 L60 90 M42 52 L78 52" stroke="#dff4ff" strokeWidth="2.5" strokeLinecap="round" opacity="0.85" />
    </svg>
  );
}

export function EnemyHitSlashSvg() {
  return (
    <svg className="vfx-svg vfx-enemy-hit" viewBox="0 0 120 120" aria-hidden="true">
      <path d="M 96 22 Q 56 54 22 96" fill="none" stroke="#ff4d4d" strokeWidth="8" strokeLinecap="round" />
      <path d="M 102 42 Q 66 68 34 102" fill="none" stroke="#ffb3b3" strokeWidth="4" strokeLinecap="round" />
    </svg>
  );
}
