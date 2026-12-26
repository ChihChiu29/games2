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
          <path d="M8 62 Q58 55 114 58 Q62 66 8 62 Z" fill="#ffffff" />
          <path d="M14 42 Q60 36 104 33 Q62 43 14 42 Z" fill="#8ef5ec" opacity="0.9" />
          <path d="M18 82 Q62 78 102 79 Q62 85 18 82 Z" fill="#7ef08a" opacity="0.85" />
          <path d="M92 48 L116 58 L92 68 L99 58 Z" fill="#e6fff9" />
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
          <path
            d="M28 74 C18 52 38 28 62 32 C84 22 104 48 92 70 C98 92 68 102 52 90 C36 96 22 86 28 74 Z"
            fill="rgba(78, 178, 72, 0.34)"
            stroke="#8ef286"
            strokeWidth="2.4"
          />
          <path d="M36 50 C44 38 56 42 52 56 C48 64 32 60 36 50 Z" fill="#7ef08a" opacity="0.9" />
          <path d="M68 48 C78 40 90 54 80 66 C70 72 62 56 68 48 Z" fill="#4eb857" opacity="0.9" />
          <path d="M52 68 C62 62 72 76 62 86 C52 90 44 76 52 68 Z" fill="#b8ffb2" opacity="0.85" />
          <path d="M84 28 C89 24 94 31 89 36 C84 38 81 31 84 28 Z" fill="#d8ffd6" />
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
          <path d="M60 4 L72 48 L112 60 L72 72 L60 116 L48 72 L8 60 L48 48 Z" fill="rgba(242, 193, 78, 0.36)" />
          <path d="M60 8 L66 52 L104 60 L66 68 L60 112 L54 68 L16 60 L54 52 Z" fill="#fff4cc" />
          <path d="M24 26 Q60 48 96 26 Q72 60 96 94 Q60 72 24 94 Q48 60 24 26 Z" fill="none" stroke="#f2c14e" strokeWidth="2.2" opacity="0.85" />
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
