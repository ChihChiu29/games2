import type { SVGProps } from 'react';

type IconProps = SVGProps<SVGSVGElement> & { size?: number };

export function SwordIcon({ size = 24, ...rest }: IconProps) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true" {...rest}>
      <path
        d="M20.5 3.5L13.5 5.2L6.2 12.5L4.2 10.8L2.6 12.4L6.2 16L2.8 19.4L4.6 21.2L8 17.8L11.6 21.4L13.2 19.8L11.5 17.8L18.8 10.5L20.5 3.5Z"
        fill="currentColor"
        stroke="#160d08"
        strokeWidth="1.6"
        strokeLinejoin="round"
      />
      <path d="M18.2 5.8L9.5 14.5" stroke="rgba(255,255,255,0.45)" strokeWidth="1.4" strokeLinecap="round" />
    </svg>
  );
}

export function CrossedSwordsIcon({ size = 22, ...rest }: IconProps) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true" {...rest}>
      <path
        d="M4 4L8 5L19 16L17 18L6 7L4 4ZM20 4L16 5L5 16L7 18L18 7L20 4Z"
        fill="currentColor"
        stroke="#1e130c"
        strokeWidth="1.2"
        strokeLinejoin="round"
      />
      <path
        d="M4.5 19.5L8 16M19.5 19.5L16 16M6 14.5L9.5 18M18 14.5L14.5 18"
        stroke="currentColor"
        strokeWidth="2.3"
        strokeLinecap="round"
      />
    </svg>
  );
}

export function ShieldIcon({ size = 22, ...rest }: IconProps) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true" {...rest}>
      <path
        d="M12 2.2L4.2 5.3V11.8C4.2 16.8 7.5 20.5 12 22.2C16.5 20.5 19.8 16.8 19.8 11.8V5.3L12 2.2Z"
        fill="currentColor"
        stroke="#101822"
        strokeWidth="1.7"
        strokeLinejoin="round"
      />
      <path d="M12 4.5V19.6" stroke="rgba(255,255,255,0.4)" strokeWidth="1.4" />
    </svg>
  );
}

export function FlameIcon({ size = 24, ...rest }: IconProps) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true" {...rest}>
      <path
        d="M12 2.5C15.5 6.8 18 9.6 18 13.8A6 6 0 0 1 6 13.8C6 9.6 8.5 6.8 12 2.5Z"
        fill="currentColor"
        stroke="#2b1408"
        strokeWidth="1.4"
        strokeLinejoin="round"
      />
      <path
        d="M12 9.5C13.8 11.8 14.8 13.2 14.8 15A2.8 2.8 0 0 1 9.2 15C9.2 13.2 10.2 11.8 12 9.5Z"
        fill="#ffe28a"
      />
      <path d="M12 4.5V19.5M9.5 8.5H14.5" stroke="#24130a" strokeWidth="1.5" strokeLinecap="round" />
    </svg>
  );
}

export function SkullIcon({ size = 22, ...rest }: IconProps) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true" {...rest}>
      <path
        d="M12 3C7.3 3 4.5 6.1 4.5 10.2C4.5 12.8 5.8 14.7 7.5 15.8V19.5H16.5V15.8C18.2 14.7 19.5 12.8 19.5 10.2C19.5 6.1 16.7 3 12 3Z"
        fill="currentColor"
        stroke="#1c120d"
        strokeWidth="1.4"
        strokeLinejoin="round"
      />
      <circle cx="9.2" cy="10.8" r="1.8" fill="#1c120d" />
      <circle cx="14.8" cy="10.8" r="1.8" fill="#1c120d" />
      <path d="M10 19.5V17M12 19.5V17M14 19.5V17" stroke="#1c120d" strokeWidth="1.4" />
    </svg>
  );
}

export function CrownIcon({ size = 26, ...rest }: IconProps) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true" {...rest}>
      <path
        d="M3 18L4.5 7.5L9 12L12 5L15 12L19.5 7.5L21 18H3Z"
        fill="currentColor"
        stroke="#2a110d"
        strokeWidth="1.5"
        strokeLinejoin="round"
      />
      <rect x="4" y="18" width="16" height="2.6" rx="1" fill="currentColor" stroke="#2a110d" strokeWidth="1.2" />
    </svg>
  );
}

export function CoinBagIcon({ size = 22, ...rest }: IconProps) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true" {...rest}>
      <path
        d="M9 4.5L10.5 7H13.5L15 4.5H9Z"
        fill="currentColor"
        stroke="#24170c"
        strokeWidth="1.3"
        strokeLinejoin="round"
      />
      <path
        d="M10 7.5C6.5 9.2 5 12.5 5 15.5C5 18.8 7.8 20.5 12 20.5C16.2 20.5 19 18.8 19 15.5C19 12.5 17.5 9.2 14 7.5H10Z"
        fill="currentColor"
        stroke="#24170c"
        strokeWidth="1.4"
      />
      <circle cx="12" cy="14.2" r="2.2" fill="#f7d574" stroke="#24170c" strokeWidth="1.1" />
    </svg>
  );
}

export function ShrineIcon({ size = 22, ...rest }: IconProps) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true" {...rest}>
      <path
        d="M12 3L6.5 10.5L12 21L17.5 10.5L12 3Z"
        fill="currentColor"
        stroke="#1e1510"
        strokeWidth="1.4"
        strokeLinejoin="round"
      />
      <circle cx="12" cy="11" r="2.2" fill="#f6e6c8" />
    </svg>
  );
}

export function ChestIcon({ size = 22, ...rest }: IconProps) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true" {...rest}>
      <rect x="3.5" y="7" width="17" height="12.5" rx="2" fill="currentColor" stroke="#24160b" strokeWidth="1.5" />
      <path d="M3.5 12H20.5" stroke="#24160b" strokeWidth="1.6" />
      <rect x="10.2" y="10.4" width="3.6" height="3.6" rx="0.8" fill="#f2c14e" stroke="#24160b" strokeWidth="1.1" />
    </svg>
  );
}

export function SparkIcon({ size = 22, ...rest }: IconProps) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true" {...rest}>
      <path
        d="M12 2.2L14.8 9.2L21.8 12L14.8 14.8L12 21.8L9.2 14.8L2.2 12L9.2 9.2L12 2.2Z"
        fill="currentColor"
        stroke="#1c140e"
        strokeWidth="1.5"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export function AnvilIcon({ size = 24, ...rest }: IconProps) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true" {...rest}>
      <path
        d="M3 8.5H17.5L21 10.5L17.5 13H15L16.5 18.5H6.5L8 13H5.5L3 10.5V8.5Z"
        fill="currentColor"
        stroke="#1a1410"
        strokeWidth="1.5"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export function RingIcon({ size = 24, ...rest }: IconProps) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true" {...rest}>
      <circle cx="12" cy="13.5" r="6" stroke="currentColor" strokeWidth="3" />
      <path d="M12 3.8L15 7.5L12 9.8L9 7.5L12 3.8Z" fill="#4ecdc4" stroke="#1a1410" strokeWidth="1.3" />
    </svg>
  );
}

export function CompassIcon({ size = 24, ...rest }: IconProps) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true" {...rest}>
      <circle cx="12" cy="12" r="8.5" stroke="currentColor" strokeWidth="2" />
      <path d="M12 5L14.5 12L12 19L9.5 12L12 5Z" fill="currentColor" />
    </svg>
  );
}

export function CardStackIcon({ size = 24, accent = '#d4a145', ...rest }: IconProps & { accent?: string }) {
  return (
    <svg width={size} height={size} viewBox="0 0 26 26" fill="none" aria-hidden="true" {...rest}>
      {/* Back card */}
      <rect
        x="4"
        y="3"
        width="13"
        height="18"
        rx="2"
        transform="rotate(-8 10 12)"
        fill="#2b211b"
        stroke="#8f7a62"
        strokeWidth="1.4"
      />
      {/* Front card */}
      <rect
        x="8"
        y="4"
        width="13.5"
        height="18.5"
        rx="2"
        transform="rotate(5 15 13)"
        fill="#3a2c22"
        stroke={accent}
        strokeWidth="1.6"
      />
      <path d="M14.8 9.2L16.6 13L14.8 16.8L13 13L14.8 9.2Z" fill={accent} />
    </svg>
  );
}

export function VolumeIcon({ size = 18, muted = false, ...rest }: IconProps & { muted?: boolean }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true" {...rest}>
      <path
        d="M4 9.5H8.5L13.5 5V19L8.5 14.5H4V9.5Z"
        fill="currentColor"
        stroke="#120d0a"
        strokeWidth="1.2"
        strokeLinejoin="round"
      />
      {muted ? (
        <path d="M16.5 9L21 15M21 9L16.5 15" stroke="#ff7b7b" strokeWidth="2.2" strokeLinecap="round" />
      ) : (
        <>
          <path d="M16.5 8.5C18 10 18 14 16.5 15.5" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
          <path d="M19.2 6C21.8 9 21.8 15 19.2 18" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" opacity="0.7" />
        </>
      )}
    </svg>
  );
}

/** Ornate forged-brass Astrolabe/Gear Crest (replaces SaaS 3-line hamburger!) */
export function MenuBarsIcon({ size = 18, ...rest }: IconProps) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true" {...rest}>
      <circle cx="12" cy="12" r="7.5" stroke="currentColor" strokeWidth="1.9" />
      <circle cx="12" cy="12" r="3" fill="currentColor" opacity="0.88" />
      <path
        d="M12 2V5M12 19V22M2 12H5M19 12H22M4.9 4.9L7.1 7.1M16.9 16.9L19.1 19.1M19.1 4.9L16.9 7.1M7.1 16.9L4.9 19.1"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
      />
    </svg>
  );
}

/** Cartographer's Lantern vs. All-Seeing Eye toggle icon (replaces bare DEV/FOG text) */
export function LanternEyeIcon({ size = 16, revealed = false, ...rest }: IconProps & { revealed?: boolean }) {
  return revealed ? (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true" {...rest}>
      <path d="M2.5 12C5 7.2 8.4 5 12 5C15.6 5 19 7.2 21.5 12C19 16.8 15.6 19 12 19C8.4 19 5 16.8 2.5 12Z" stroke="currentColor" strokeWidth="1.9" />
      <circle cx="12" cy="12" r="3.2" fill="currentColor" />
    </svg>
  ) : (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true" {...rest}>
      <path d="M8.5 5H15.5L17 9.5V17.5L15 20H9L7 17.5V9.5L8.5 5Z" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round" />
      <path d="M12 10.5C13.3 12 13.8 13.2 13.8 14.3A1.8 1.8 0 0 1 10.2 14.3C10.2 13.2 10.7 12 12 10.5Z" fill="#ffb84d" />
      <path d="M10 3.5H14" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
    </svg>
  );
}

/** Winged Hourglass / Pace Sigil (replaces bare 1x/2x text toggle) */
export function HourglassSpeedIcon({ size = 15, fast = false, ...rest }: IconProps & { fast?: boolean }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true" {...rest}>
      <path d="M6.5 3.5H17.5M6.5 20.5H17.5M8 4V7.5L12 12L8 16.5V20M16 4V7.5L12 12L16 16.5V20" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
      {fast && <path d="M18.5 9L21.5 12L18.5 15" stroke="#f2c14e" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round" />}
    </svg>
  );
}

/** Bespoke Necrobinder Osty Skeletal Shield Crest (distinguishes Osty HP from normal Block!) */
export function OstySkullShieldIcon({ size = 22, ...rest }: IconProps) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true" {...rest}>
      <path
        d="M12 2.5C7.6 2.5 4.8 5.6 4.8 9.6C4.8 12.1 6 14 7.4 15.2L8.2 20.2L12 21.8L15.8 20.2L16.6 15.2C18 14 19.2 12.1 19.2 9.6C19.2 5.6 16.4 2.5 12 2.5Z"
        fill="#1e4444"
        stroke="#7ef0e8"
        strokeWidth="1.7"
        strokeLinejoin="round"
      />
      <circle cx="9.4" cy="10" r="1.7" fill="#0c1c1c" />
      <circle cx="14.6" cy="10" r="1.7" fill="#0c1c1c" />
      <path d="M10 17.2V19.6M12 17.2V20.2M14 17.2V19.6" stroke="#7ef0e8" strokeWidth="1.3" strokeLinecap="round" />
    </svg>
  );
}

/** Sculpted Celestial Astrolabe Medallion for Regent Cosmic Stars (replaces bare text "★ 3") */
export function StarMedallionSvg({ stars }: { stars: number }) {
  return (
    <div className="star-medallion-wrap" title="Regent Cosmic Stars (persists across turns)" data-testid="combat-stars">
      <svg width="42" height="42" viewBox="0 0 44 44" fill="none" aria-hidden="true" className="star-medallion-svg">
        <defs>
          <radialGradient id="starOrbGrad" cx="38%" cy="32%" r="68%">
            <stop offset="0%" stopColor="#fff7cc" />
            <stop offset="48%" stopColor="#d99a26" />
            <stop offset="100%" stopColor="#4f2c06" />
          </radialGradient>
        </defs>
        <circle cx="22" cy="22" r="18.5" fill="url(#starOrbGrad)" stroke="#f2d282" strokeWidth="2" />
        <circle cx="22" cy="22" r="14.5" stroke="#361e05" strokeWidth="1.2" strokeDasharray="3 3" opacity="0.65" />
        <path
          d="M22 6.5 L25.2 17 L36 18.5 L27.5 25 L30 35.5 L22 29.5 L14 35.5 L16.5 25 L8 18.5 L18.8 17 Z"
          fill="#fff5cc"
          opacity="0.28"
        />
      </svg>
      <span className="star-medallion-num">{stars}</span>
    </div>
  );
}

/** Unified Hand-Inked SVG Status Sigils (replaces raw OS/Slack emojis in Combat Status Rows!) */
export function StatusSigilIcon({ status, size = 14 }: { status: string; size?: number }) {
  switch (status) {
    case 'strength':
    case 'vigor':
    case 'ritual':
    case 'double_tap':
    case 'gain_strength':
      return (
        <svg width={size} height={size} viewBox="0 0 20 20" fill="none" aria-hidden="true">
          <path d="M15.5 3L7 11.5L5 9.5L3.5 11L6.5 14L4 16.5L5.5 18L8 15.5L11 18.5L12.5 17L10.5 15L19 6.5V3H15.5Z" fill="currentColor" stroke="#120c08" strokeWidth="1.2" />
        </svg>
      );
    case 'strength_down':
    case 'dexterity_down':
    case 'weak':
      return (
        <svg width={size} height={size} viewBox="0 0 20 20" fill="none" aria-hidden="true">
          <path d="M10 3L15.5 11.5C16.5 13.8 14.8 17 10 17C5.2 17 3.5 13.8 4.5 11.5L10 3Z" fill="currentColor" stroke="#120c08" strokeWidth="1.3" />
          <path d="M7.5 12.5L12.5 12.5" stroke="#120c08" strokeWidth="1.6" strokeLinecap="round" />
        </svg>
      );
    case 'vulnerable':
      return (
        <svg width={size} height={size} viewBox="0 0 20 20" fill="none" aria-hidden="true">
          <path d="M10 2.5L16.5 5.2V10.5C16.5 14.2 13.5 16.8 10 18C6.5 16.8 3.5 14.2 3.5 10.5V5.2L10 2.5Z" fill="currentColor" stroke="#120c08" strokeWidth="1.3" />
          <path d="M10.8 5L8.2 9.8L11.5 10.5L8.8 15.5" stroke="#120c08" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      );
    case 'frail':
      return (
        <svg width={size} height={size} viewBox="0 0 20 20" fill="none" aria-hidden="true">
          <circle cx="7" cy="7" r="3.4" stroke="currentColor" strokeWidth="2" />
          <circle cx="13" cy="13" r="3.4" stroke="currentColor" strokeWidth="2" />
          <path d="M8.5 11.5L11.5 8.5" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
        </svg>
      );
    case 'dexterity':
    case 'metallicize':
    case 'plated_armor':
    case 'barricade':
    case 'blur':
    case 'buffer':
    case 'after_image':
    case 'feel_no_pain':
    case 'mental_fortress':
    case 'like_water':
    case 'talk_to_the_hand':
    case 'rage':
    case 'colossus':
    case 'crimson_mantle':
    case 'unmovable':
      return (
        <svg width={size} height={size} viewBox="0 0 20 20" fill="none" aria-hidden="true">
          <path d="M10 2.2L16.5 5V10.4C16.5 14.3 13.6 16.8 10 18C6.4 16.8 3.5 14.3 3.5 10.4V5L10 2.2Z" fill="currentColor" stroke="#120c08" strokeWidth="1.3" />
          <path d="M10 5.5V14.5" stroke="#120c08" strokeWidth="1.4" strokeLinecap="round" opacity="0.6" />
        </svg>
      );
    case 'poison':
    case 'noxious':
    case 'corpse_explosion':
      return (
        <svg width={size} height={size} viewBox="0 0 20 20" fill="none" aria-hidden="true">
          <circle cx="10" cy="8.5" r="5" fill="currentColor" stroke="#120c08" strokeWidth="1.3" />
          <circle cx="8.2" cy="8" r="1.2" fill="#120c08" />
          <circle cx="11.8" cy="8" r="1.2" fill="#120c08" />
          <path d="M7.5 14.5H12.5M8.5 12.5V16M11.5 12.5V16" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
        </svg>
      );
    case 'bleed':
    case 'beat_of_death':
    case 'rupture':
    case 'brutality':
    case 'crimson_mantle_stacks':
    case 'inferno_stacks':
      return (
        <svg width={size} height={size} viewBox="0 0 20 20" fill="none" aria-hidden="true">
          <path d="M10 2.5C10 2.5 4.5 9 4.5 12.8A5.5 5.5 0 0 0 15.5 12.8C15.5 9 10 2.5 10 2.5Z" fill="currentColor" stroke="#120c08" strokeWidth="1.3" />
        </svg>
      );
    case 'doom':
    case 'blasphemy':
      return (
        <svg width={size} height={size} viewBox="0 0 20 20" fill="none" aria-hidden="true">
          <path d="M10 3C6.8 3 5.2 5.6 5 9L3.5 14.5H16.5L15 9C14.8 5.6 13.2 3 10 3Z" fill="currentColor" stroke="#120c08" strokeWidth="1.3" />
          <circle cx="10" cy="16.5" r="1.8" fill="currentColor" />
        </svg>
      );
    case 'thorns':
    case 'flame_barrier':
    case 'juggernaut':
      return (
        <svg width={size} height={size} viewBox="0 0 20 20" fill="none" aria-hidden="true">
          <path d="M10 2L12.5 7.5L18 7.5L13.5 11.5L15.5 17.5L10 14L4.5 17.5L6.5 11.5L2 7.5L7.5 7.5Z" fill="currentColor" stroke="#120c08" strokeWidth="1.2" />
        </svg>
      );
    case 'focus_orb':
    case 'electro':
    case 'echo_form':
    case 'bias':
      return (
        <svg width={size} height={size} viewBox="0 0 20 20" fill="none" aria-hidden="true">
          <path d="M11.5 2L4.5 11H10L8.5 18L15.5 9H10L11.5 2Z" fill="currentColor" stroke="#120c08" strokeWidth="1.2" strokeLinejoin="round" />
        </svg>
      );
    case 'bone_armor':
      return <OstySkullShieldIcon size={size} />;
    case 'regen':
    case 'self_repair':
      return (
        <svg width={size} height={size} viewBox="0 0 20 20" fill="none" aria-hidden="true">
          <path d="M10 17S3.5 12.6 3.5 7.8C3.5 5.3 5.3 3.5 7.5 3.5C8.8 3.5 9.6 4.2 10 5C10.4 4.2 11.2 3.5 12.5 3.5C14.7 3.5 16.5 5.3 16.5 7.8C16.5 12.6 10 17 10 17Z" fill="currentColor" stroke="#120c08" strokeWidth="1.2" />
        </svg>
      );
    case 'wrath':
      return (
        <svg width={size} height={size} viewBox="0 0 20 20" fill="none" aria-hidden="true">
          <path d="M10 2C13.5 6 15.5 9 15 13A5 5 0 0 1 5 13C4.5 9 6.5 6 10 2Z" fill="currentColor" stroke="#120c08" strokeWidth="1.2" />
        </svg>
      );
    case 'calm':
      return (
        <svg width={size} height={size} viewBox="0 0 20 20" fill="none" aria-hidden="true">
          <path d="M10 3C13 6.5 13.5 10.5 10 15C6.5 10.5 7 6.5 10 3ZM3 12C6.5 11.5 9 13.5 10 16.5C6.5 16.5 4 14.8 3 12ZM17 12C13.5 11.5 11 13.5 10 16.5C13.5 16.5 16 14.8 17 12Z" fill="currentColor" stroke="#120c08" strokeWidth="1.1" />
        </svg>
      );
    case 'divinity':
      return (
        <svg width={size} height={size} viewBox="0 0 20 20" fill="none" aria-hidden="true">
          <circle cx="10" cy="10" r="4" fill="currentColor" stroke="#120c08" strokeWidth="1.1" />
          <path d="M10 1.5V4.5M10 15.5V18.5M1.5 10H4.5M15.5 10H18.5M4 4L6.2 6.2M13.8 13.8L16 16M16 4L13.8 6.2M6.2 13.8L4 16" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" />
        </svg>
      );
    case 'penance':
      return (
        <svg width={size} height={size} viewBox="0 0 20 20" fill="none" aria-hidden="true">
          <path d="M10 3V17M4 6H16M5 6L3 12H7L5 6ZM15 6L13 12H17L15 6Z" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      );
    case 'mantra':
    case 'devotion':
      return (
        <svg width={size} height={size} viewBox="0 0 20 20" fill="none" aria-hidden="true">
          <circle cx="10" cy="10" r="6.5" stroke="currentColor" strokeWidth="1.6" />
          <path d="M10 5L12 10L10 15L8 10Z" fill="currentColor" />
        </svg>
      );
    case 'mark':
      return (
        <svg width={size} height={size} viewBox="0 0 20 20" fill="none" aria-hidden="true">
          <circle cx="10" cy="10" r="5.5" stroke="currentColor" strokeWidth="1.6" />
          <path d="M10 2V6M10 14V18M2 10H6M14 10H18" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
          <circle cx="10" cy="10" r="1.8" fill="currentColor" />
        </svg>
      );
    case 'intangible':
    case 'wraith_form':
    case 'ethereal':
      return (
        <svg width={size} height={size} viewBox="0 0 20 20" fill="none" aria-hidden="true">
          <path d="M10 2.5C6.4 2.5 4.2 5.2 4.2 9.2V16.8L6.8 14.8L10 17L13.2 14.8L15.8 16.8V9.2C15.8 5.2 13.6 2.5 10 2.5Z" fill="currentColor" stroke="#120c08" strokeWidth="1.2" />
          <circle cx="8" cy="8.5" r="1.2" fill="#120c08" />
          <circle cx="12" cy="8.5" r="1.2" fill="#120c08" />
        </svg>
      );
    case 'artifact':
      return (
        <svg width={size} height={size} viewBox="0 0 20 20" fill="none" aria-hidden="true">
          <polygon points="10,2 17,6 17,14 10,18 3,14 3,6" fill="currentColor" stroke="#120c08" strokeWidth="1.3" />
          <polygon points="10,5.5 13.8,7.8 13.8,12.2 10,14.5 6.2,12.2 6.2,7.8" fill="none" stroke="#120c08" strokeWidth="1.2" />
        </svg>
      );
    case 'forge':
      return (
        <svg width={size} height={size} viewBox="0 0 20 20" fill="none" aria-hidden="true">
          <path d="M3 7H17V10.5C15 11.5 13.5 12 13 13.5H15.5V16.5H4.5V13.5H7C6.5 12 5 11.5 3 10.5V7Z" fill="currentColor" stroke="#120c08" strokeWidth="1.2" />
        </svg>
      );
    case 'dark_embrace':
    case 'rushdown':
      return (
        <svg width={size} height={size} viewBox="0 0 20 20" fill="none" aria-hidden="true">
          <rect x="4" y="4" width="8.5" height="12" rx="1.4" fill="currentColor" stroke="#120c08" strokeWidth="1.2" />
          <rect x="8" y="3" width="8.5" height="12" rx="1.4" fill="currentColor" stroke="#120c08" strokeWidth="1.2" />
        </svg>
      );
    case 'vicious':
      return (
        <svg width={size} height={size} viewBox="0 0 20 20" fill="none" aria-hidden="true">
          <rect x="3.5" y="4" width="9.5" height="12.5" rx="1.4" fill="currentColor" stroke="#120c08" strokeWidth="1.2" />
          <path d="M14.5 2.5L11.2 9.2L15.2 10.2L12 17" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round" />
          <path d="M14.5 2.5L11.2 9.2L15.2 10.2L12 17" stroke="#120c08" strokeWidth="0.9" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      );
    case 'evolve':
      return (
        <svg width={size} height={size} viewBox="0 0 20 20" fill="none" aria-hidden="true">
          <rect x="3.5" y="4.5" width="9" height="12" rx="1.4" fill="currentColor" stroke="#120c08" strokeWidth="1.2" />
          <path d="M15 14V5.5M15 5.5L12.3 8.2M15 5.5L17.7 8.2" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      );
    case 'fire_breathing':
      return (
        <svg width={size} height={size} viewBox="0 0 20 20" fill="none" aria-hidden="true">
          <path d="M5.5 10C8 6.5 12 5 17 4.5C14.7 8 14.7 12 17 15.5C12 15 8 13.5 5.5 10Z" fill="currentColor" stroke="#120c08" strokeWidth="1.2" strokeLinejoin="round" />
          <circle cx="4" cy="10" r="1.8" fill="currentColor" />
        </svg>
      );
    case 'accuracy':
    case 'fan_of_knives':
      return (
        <svg width={size} height={size} viewBox="0 0 20 20" fill="none" aria-hidden="true">
          <path d="M10 2L11.8 12.5H8.2L10 2Z" fill="currentColor" stroke="#120c08" strokeWidth="1" />
          <path d="M4 5L8.2 13.2L6.2 14.5L4 5Z" fill="currentColor" stroke="#120c08" strokeWidth="1" />
          <path d="M16 5L13.8 14.5L11.8 13.2L16 5Z" fill="currentColor" stroke="#120c08" strokeWidth="1" />
          <rect x="8.5" y="13.5" width="3" height="4" rx="0.8" fill="currentColor" />
        </svg>
      );
    case 'burst':
      return (
        <svg width={size} height={size} viewBox="0 0 20 20" fill="none" aria-hidden="true">
          <circle cx="8" cy="10" r="4.5" stroke="currentColor" strokeWidth="1.8" />
          <circle cx="12.5" cy="10" r="4.5" stroke="currentColor" strokeWidth="1.8" />
        </svg>
      );
    case 'curiosity':
      return (
        <svg width={size} height={size} viewBox="0 0 20 20" fill="none" aria-hidden="true">
          <path d="M2 10C4.2 5.8 7 4.5 10 4.5C13 4.5 15.8 5.8 18 10C15.8 14.2 13 15.5 10 15.5C7 15.5 4.2 14.2 2 10Z" fill="currentColor" stroke="#120c08" strokeWidth="1.2" />
          <circle cx="10" cy="10" r="2.6" fill="#120c08" />
        </svg>
      );
    case 'deva':
      return (
        <svg width={size} height={size} viewBox="0 0 20 20" fill="none" aria-hidden="true">
          <circle cx="10" cy="10" r="5" fill="currentColor" stroke="#120c08" strokeWidth="1.2" />
          <path d="M10 2V4.5M10 15.5V18M2 10H4.5M15.5 10H18" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
        </svg>
      );
    case 'fasting':
      return (
        <svg width={size} height={size} viewBox="0 0 20 20" fill="none" aria-hidden="true">
          <circle cx="10" cy="10" r="6" stroke="currentColor" strokeWidth="1.8" />
          <path d="M5.5 5.5L14.5 14.5" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
        </svg>
      );
    case 'no_draw':
      return (
        <svg width={size} height={size} viewBox="0 0 20 20" fill="none" aria-hidden="true">
          <rect x="4.5" y="3" width="11" height="14" rx="1.6" stroke="currentColor" strokeWidth="1.7" />
          <path d="M4.5 16L15.5 4" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
        </svg>
      );
    case 'confused':
      return (
        <svg width={size} height={size} viewBox="0 0 20 20" fill="none" aria-hidden="true">
          <path d="M2.5 10C4.5 6.2 7.2 4.8 10 4.8C12.8 4.8 15.5 6.2 17.5 10C15.5 13.8 12.8 15.2 10 15.2C7.2 15.2 4.5 13.8 2.5 10Z" fill="currentColor" stroke="#120c08" strokeWidth="1.2" />
          <circle cx="10" cy="10" r="2.6" fill="#120c08" />
          <circle cx="10" cy="10" r="1" fill="currentColor" />
        </svg>
      );
    case 'retain_hand':
    case 'retain':
      return (
        <svg width={size} height={size} viewBox="0 0 20 20" fill="none" aria-hidden="true">
          <path d="M10 2.5V16M6 6.5H14M5 12.5C5 15.2 7.2 17 10 17C12.8 17 15 15.2 15 12.5" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
          <circle cx="10" cy="4" r="1.8" fill="currentColor" />
        </svg>
      );
    case 'combust':
      return (
        <svg width={size} height={size} viewBox="0 0 20 20" fill="none" aria-hidden="true">
          <path d="M10 2L12.2 6.8L17.5 5.5L14.2 10L17.5 14.5L12.2 13.2L10 18L7.8 13.2L2.5 14.5L5.8 10L2.5 5.5L7.8 6.8Z" fill="currentColor" stroke="#120c08" strokeWidth="1.1" />
        </svg>
      );
    case 'inferno':
      return (
        <svg width={size} height={size} viewBox="0 0 20 20" fill="none" aria-hidden="true">
          <path d="M10 2C12.8 5.2 15.2 8 14.8 11.8C14.4 14.9 12.3 17.2 10 18C7.7 17.2 5.6 14.9 5.2 11.8C4.8 8 7.2 5.2 10 2Z" fill="currentColor" stroke="#120c08" strokeWidth="1.2" />
          <path d="M10 8.5C11.3 10.2 12 11.6 11.8 13.3C11.6 14.7 10.8 15.6 10 16C9.2 15.6 8.4 14.7 8.2 13.3C8 11.6 8.7 10.2 10 8.5Z" fill="#120c08" opacity="0.6" />
        </svg>
      );
    case 'berserk':
      return (
        <svg width={size} height={size} viewBox="0 0 20 20" fill="none" aria-hidden="true">
          <path d="M4 5C4 9 6 12 10 16C14 12 16 9 16 5L13 8L10 4L7 8L4 5Z" fill="currentColor" stroke="#120c08" strokeWidth="1.2" strokeLinejoin="round" />
        </svg>
      );
    case 'choked':
      return (
        <svg width={size} height={size} viewBox="0 0 20 20" fill="none" aria-hidden="true">
          <circle cx="10" cy="11.5" r="5" stroke="currentColor" strokeWidth="2" />
          <path d="M10 2.5V6.5M7.5 4.5H12.5" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
        </svg>
      );
    case 'tesla_coil':
      return (
        <svg width={size} height={size} viewBox="0 0 20 20" fill="none" aria-hidden="true">
          <path d="M10 3V17M6 7H14M5 11H15M7 15H13" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" />
          <circle cx="10" cy="3.5" r="2.2" fill="currentColor" />
        </svg>
      );
    case 'exhaust':
      return (
        <svg width={size} height={size} viewBox="0 0 20 20" fill="none" aria-hidden="true">
          <path d="M10 2.5C12.5 5.5 14.5 8 14 11.5C13.6 14.3 11.8 16.5 10 17.5C8.2 16.5 6.4 14.3 6 11.5C5.5 8 7.5 5.5 10 2.5Z" fill="currentColor" stroke="#120c08" strokeWidth="1.2" />
          <path d="M4 16L16 4" stroke="#120c08" strokeWidth="1.6" strokeLinecap="round" />
        </svg>
      );
    case 'innate':
      return (
        <svg width={size} height={size} viewBox="0 0 20 20" fill="none" aria-hidden="true">
          <path d="M10 2L12.4 7.6L18 10L12.4 12.4L10 18L7.6 12.4L2 10L7.6 7.6Z" fill="currentColor" stroke="#120c08" strokeWidth="1.2" />
        </svg>
      );
    case 'du_vu_doll':
      return (
        <svg width={size} height={size} viewBox="0 0 20 20" fill="none" aria-hidden="true">
          <path d="M10 2C7.5 2 6 4 6 6.5C6 8.5 7.5 10 9 10.5V12C7.5 12.5 5 14 5 17.5V18H15V17.5C15 14 12.5 12.5 11 12V10.5C12.5 10 14 8.5 14 6.5C14 4 12.5 2 10 2Z" fill="currentColor" stroke="#120c08" strokeWidth="1.2" />
          <circle cx="10" cy="6.5" r="2.2" fill="#120c08" />
        </svg>
      );
    default:
      return (
        <svg width={size} height={size} viewBox="0 0 20 20" fill="none" aria-hidden="true">
          <path d="M10 2.5L12.8 7.2L17.5 10L12.8 12.8L10 17.5L7.2 12.8L2.5 10L7.2 7.2Z" fill="currentColor" stroke="#120c08" strokeWidth="1.2" />
        </svg>
      );
  }
}

const RELIC_ART_IDS = new Set([
  'akabeko',
  'anchor',
  'archaic_tooth',
  'ashen_ring',
  'astrolabe',
  'bag_of_marbles',
  'bag_of_preparation',
  'beating_remnant',
  'bellows',
  'bird_faced_urn',
  'black_blood',
  'black_star',
  'blood_chalice',
  'blood_vial',
  'blue_candle',
  'bottled_flame',
  'bottled_lightning',
  'bottled_tornado',
  'bound_phylactery',
  'brimstone',
  'bronze_scales',
  'burning_blood',
  'busted_crown',
  'calipers',
  'captains_wheel',
  'centennial_puzzle',
  'ceramic_fish',
  'champion_belt',
  'charons_ashes',
  'chemical_x',
  'cinder_blade',
  'clockwork_souvenir',
  'coffee_dripper',
  'cracked_core',
  'cursed_key',
  'dead_branch',
  'divine_destiny',
  'divine_right',
  'dream_catcher',
  'duality',
  'du_vu_doll',
  'ember_prism',
  'empty_cage',
  'eternal_feather',
  'fossilized_helix',
  'frozen_core',
  'frozen_egg',
  'fusion_hammer',
  'gambling_chip',
  'ginger',
  'gold_plated_cables',
  'gremlin_horn',
  'happy_flower',
  'holy_water',
  'horn_cleat',
  'ice_cream',
  'incense_burner',
  'ink_bottle',
  'iron_bulwark',
  'kunai',
  'lantern',
  'lees_waffle',
  'letter_opener',
  'lizard_tail',
  'magic_flower',
  'mark_of_pain',
  'meal_ticket',
  'meat_on_the_bone',
  'medkit',
  'membership_card',
  'mercury_hourglass',
  'molten_egg',
  'mummified_hand',
  'mutagenic_strength',
  'necronomicon',
  'nunchaku',
  'oddly_smooth_stone',
  'odd_mushroom',
  'orange_pellets',
  'orichalcum',
  'ornamental_fan',
  'paels_blood',
  'pandoras_box',
  'pantograph',
  'paper_krane',
  'paper_phrog',
  'pear',
  'pen_nib',
  'philosophers_stone',
  'phylactery_unbound',
  'pocketwatch',
  'preserved_insect',
  'pure_water',
  'question_card',
  'red_mask',
  'red_skull',
  'regalite',
  'regal_pillow',
  'ring_of_the_serpent',
  'ring_of_the_snake',
  'runic_cube',
  'runic_dome',
  'runic_pyramid',
  'scholars_lens',
  'self_forming_clay',
  'serpent_idol',
  'shuriken',
  'slavers_collar',
  'sling_of_courage',
  'smiling_mask',
  'snecko_eye',
  'stone_calendar',
  'strange_spoon',
  'strawberry',
  'strike_dummy',
  'sundial',
  'the_abacus',
  'the_boot',
  'thief_signet',
  'thorn_crown',
  'torii',
  'tough_bandages',
  'toxic_egg',
  'tungsten_rod',
  'turnip',
  'unceasing_top',
  'vajra',
  'velvet_choker',
  'ward_talisman',
  'war_paint',
  'whetstone',
]);

/**
 * Painted dark-fantasy relic illustration (256x256 transparent WebP under ./art/relics/).
 * Falls back to legacy inline SVG only if an unknown relic ID is added later.
 */
export function RelicArtIcon({ defId, size = 28, ...rest }: IconProps & { defId: string }) {
  if (RELIC_ART_IDS.has(defId)) {
    return (
      <img
        src={`./art/relics/${defId}.webp`}
        alt=""
        width={size}
        height={size}
        draggable={false}
        aria-hidden="true"
        style={{
          width: size,
          height: size,
          objectFit: 'contain',
          display: 'block',
          ...rest.style,
        }}
        className={rest.className}
      />
    );
  }
  switch (defId) {
    case 'ginger':
      return (
        <svg width={size} height={size} viewBox="0 0 28 28" fill="none" aria-hidden="true" {...rest}>
          <path d="M8 12C8 9 11 7 14 7C17 7 20 9 20 12C20 15 17 18 14 21C11 18 8 15 8 12Z" fill="#d9a441" stroke="#24160b" strokeWidth="1.5" />
          <circle cx="14" cy="12" r="3" fill="#f4ecd8" opacity="0.6" />
        </svg>
      );
    case 'turnip':
      return (
        <svg width={size} height={size} viewBox="0 0 28 28" fill="none" aria-hidden="true" {...rest}>
          <ellipse cx="14" cy="15" rx="7" ry="6.5" fill="#e5dac7" stroke="#24160b" strokeWidth="1.5" />
          <path d="M14 8V4M12 5L14 3L16 5" stroke="#4a7c59" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      );
    case 'ashen_ring':
      return (
        <svg width={size} height={size} viewBox="0 0 28 28" fill="none" aria-hidden="true" {...rest}>
          <ellipse cx="14" cy="17.5" rx="7.5" ry="6.2" stroke="#d9a441" strokeWidth="3.4" />
          <ellipse cx="14" cy="17.5" rx="7.5" ry="6.2" stroke="#24160b" strokeWidth="0.9" />
          <path d="M14 4L18.5 9.8L14 13.5L9.5 9.8L14 4Z" fill="#ff7433" stroke="#24160b" strokeWidth="1.4" strokeLinejoin="round" />
          <path d="M14 6.2L16.2 9.5L14 11.4L11.8 9.5L14 6.2Z" fill="#ffe28a" />
        </svg>
      );
    case 'thief_signet':
      return (
        <svg width={size} height={size} viewBox="0 0 28 28" fill="none" aria-hidden="true" {...rest}>
          <path d="M14 3.5L22.5 8.5V19.5L14 24.5L5.5 19.5V8.5L14 3.5Z" fill="#cfa042" stroke="#1e130a" strokeWidth="1.6" strokeLinejoin="round" />
          <path d="M14 8L18.5 14L14 20L9.5 14L14 8Z" fill="#2b211a" />
          <circle cx="14" cy="14" r="2.6" fill="#4ecdc4" />
        </svg>
      );
    case 'ember_prism':
      return (
        <svg width={size} height={size} viewBox="0 0 28 28" fill="none" aria-hidden="true" {...rest}>
          <path d="M14 2.5L23.5 14L14 25.5L4.5 14L14 2.5Z" fill="#e86a24" stroke="#1e0e08" strokeWidth="1.6" strokeLinejoin="round" />
          <path d="M14 2.5L19 14L14 25.5L14 2.5Z" fill="#ffb84d" opacity="0.7" />
          <path d="M14 8.5L17.5 14L14 19.5L10.5 14L14 8.5Z" fill="#fff2b8" />
        </svg>
      );
    case 'iron_bulwark':
      return (
        <svg width={size} height={size} viewBox="0 0 28 28" fill="none" aria-hidden="true" {...rest}>
          <path d="M14 3L5 6.5V14C5 19.5 8.8 23.4 14 25.2C19.2 23.4 23 19.5 23 14V6.5L14 3Z" fill="#6b8ba4" stroke="#141c24" strokeWidth="1.7" strokeLinejoin="round" />
          <path d="M14 5.5V22.5M7.5 12H20.5" stroke="#d4e7f7" strokeWidth="1.8" strokeLinecap="round" />
        </svg>
      );
    case 'cinder_blade':
      return (
        <svg width={size} height={size} viewBox="0 0 28 28" fill="none" aria-hidden="true" {...rest}>
          <path d="M22 4L14.5 6.5L7 14L5 12.2L3.2 14L7.2 18L4 21.2L5.8 23L9 19.8L13 23.8L14.8 22L13 20L20.5 12.5L22 4Z" fill="#ff7a2e" stroke="#220e08" strokeWidth="1.5" strokeLinejoin="round" />
          <path d="M19.5 6.5L10.5 15.5" stroke="#fff0b3" strokeWidth="1.6" strokeLinecap="round" />
        </svg>
      );
    case 'serpent_idol':
      return (
        <svg width={size} height={size} viewBox="0 0 28 28" fill="none" aria-hidden="true" {...rest}>
          <path d="M14 4C9.5 4 7 7 7 10.5C7 14.5 17 13.5 17 18C17 20.5 14.5 22 11 22" stroke="#5eb857" strokeWidth="4.2" strokeLinecap="round" />
          <path d="M14 4C9.5 4 7 7 7 10.5C7 14.5 17 13.5 17 18C17 20.5 14.5 22 11 22" stroke="#182b16" strokeWidth="1.1" strokeLinecap="round" />
          <circle cx="15.5" cy="5.5" r="3.2" fill="#7be072" stroke="#182b16" strokeWidth="1.3" />
          <circle cx="16.5" cy="5" r="1" fill="#182b16" />
        </svg>
      );
    case 'scholars_lens':
      return (
        <svg width={size} height={size} viewBox="0 0 28 28" fill="none" aria-hidden="true" {...rest}>
          <circle cx="12.5" cy="12" r="7" fill="#5e42a6" stroke="#d4a145" strokeWidth="2.4" />
          <circle cx="10.5" cy="9.8" r="2.2" fill="#c7b3ff" opacity="0.75" />
          <path d="M17.8 17.5L23.5 23.2" stroke="#d4a145" strokeWidth="3.2" strokeLinecap="round" />
        </svg>
      );
    case 'thorn_crown':
      return (
        <svg width={size} height={size} viewBox="0 0 28 28" fill="none" aria-hidden="true" {...rest}>
          <path d="M4 20L6 8L10.5 13.5L14 5.5L17.5 13.5L22 8L24 20H4Z" fill="#b83b3b" stroke="#220c0c" strokeWidth="1.6" strokeLinejoin="round" />
          <rect x="5" y="20" width="18" height="3.2" rx="1" fill="#d4a145" stroke="#220c0c" strokeWidth="1.3" />
        </svg>
      );
    case 'blood_chalice':
      return (
        <svg width={size} height={size} viewBox="0 0 28 28" fill="none" aria-hidden="true" {...rest}>
          <path d="M7 5H21V11C21 15 17.8 18 14 18C10.2 18 7 15 7 11V5Z" fill="#d4a145" stroke="#24150a" strokeWidth="1.6" />
          <path d="M8.5 7.5H19.5V10.5C19.5 13 17 15 14 15C11 15 8.5 13 8.5 10.5V7.5Z" fill="#c92a2a" />
          <path d="M14 18V23M9.5 23.5H18.5" stroke="#d4a145" strokeWidth="2.6" strokeLinecap="round" />
        </svg>
      );
    case 'ward_talisman':
      return (
        <svg width={size} height={size} viewBox="0 0 28 28" fill="none" aria-hidden="true" {...rest}>
          <path d="M14 3L22 14L14 25L6 14L14 3Z" fill="#3a86b8" stroke="#101c26" strokeWidth="1.6" strokeLinejoin="round" />
          <circle cx="14" cy="14" r="4.2" fill="#e6f4ff" stroke="#101c26" strokeWidth="1.2" />
          <circle cx="14" cy="14" r="2" fill="#184066" />
        </svg>
      );
    case 'burning_blood':
      return (
        <svg width={size} height={size} viewBox="0 0 28 28" fill="none" aria-hidden="true" {...rest}>
          <path d="M14 3C14 3 6.5 11.2 6.5 16.4A7.5 7.5 0 0 0 21.5 16.4C21.5 11.2 14 3 14 3Z" fill="#c94a4a" stroke="#220808" strokeWidth="1.6" />
          <path d="M14 10C16 12.6 17.4 14.5 17.4 16.8A3.4 3.4 0 0 1 10.6 16.8C10.6 14.5 12 12.6 14 10Z" fill="#ffb84d" />
        </svg>
      );
    case 'meat_on_the_bone':
      return (
        <svg width={size} height={size} viewBox="0 0 28 28" fill="none" aria-hidden="true" {...rest}>
          <path d="M17 8L20 11L13 18L10 15L17 8Z" fill="#d9a441" stroke="#24160b" strokeWidth="1.5" />
          <circle cx="21" cy="7.5" r="3" fill="#f4ecd8" stroke="#24160b" strokeWidth="1.3" />
          <circle cx="23" cy="9.5" r="3" fill="#f4ecd8" stroke="#f4ecd8" strokeWidth="1.3" />
          <ellipse cx="10" cy="18" rx="4.5" ry="3.8" fill="#c94a4a" stroke="#24160b" strokeWidth="1.3" />
        </svg>
      );
    case 'ring_of_the_snake':
      return (
        <svg width={size} height={size} viewBox="0 0 28 28" fill="none" aria-hidden="true" {...rest}>
          <circle cx="14" cy="15" r="7.5" stroke="#4eb857" strokeWidth="3.6" />
          <circle cx="14" cy="15" r="7.5" stroke="#142616" strokeWidth="1.1" />
          <path d="M10.5 7.2L14 4.5L17.5 7.2L14 10Z" fill="#7be882" stroke="#142616" strokeWidth="1.3" />
          <circle cx="14" cy="7.2" r="1.2" fill="#ffe27a" />
        </svg>
      );
    case 'cracked_core':
      return (
        <svg width={size} height={size} viewBox="0 0 28 28" fill="none" aria-hidden="true" {...rest}>
          <circle cx="14" cy="14" r="9.5" fill="#2f6ea8" stroke="#101c28" strokeWidth="1.8" />
          <circle cx="14" cy="14" r="5.5" fill="#78d4ff" />
          <path d="M11 6L14 13L11.5 16L16.5 22" stroke="#ffe77a" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      );
    case 'pure_water':
      return (
        <svg width={size} height={size} viewBox="0 0 28 28" fill="none" aria-hidden="true" {...rest}>
          <path d="M11 4H17V7.5L21 15.5C21.8 18.8 19.2 23 14 23C8.8 23 6.2 18.8 7 15.5L11 7.5V4Z" fill="#a86bf5" stroke="#1e102e" strokeWidth="1.6" />
          <path d="M9.5 16.5C11 15.5 13 17.5 15 16.5C16.5 15.8 18 16.2 19 17.2C18.5 19.8 16.5 21 14 21C11.5 21 9.8 19.5 9.5 16.5Z" fill="#7ce8ff" />
        </svg>
      );
    case 'bound_phylactery':
      return (
        <svg width={size} height={size} viewBox="0 0 28 28" fill="none" aria-hidden="true" {...rest}>
          <path d="M14 3.5L21 9.5V19L14 24.5L7 19V9.5L14 3.5Z" fill="#2b4242" stroke="#d4c4a1" strokeWidth="1.7" />
          <circle cx="14" cy="14" r="4.2" fill="#4ecdc4" stroke="#0d2222" strokeWidth="1.3" />
          <path d="M7 11.5L21 16.5M21 11.5L7 16.5" stroke="#b7a387" strokeWidth="1.2" opacity="0.7" />
        </svg>
      );
    case 'divine_right':
      return (
        <svg width={size} height={size} viewBox="0 0 28 28" fill="none" aria-hidden="true" {...rest}>
          <path d="M4 19L6.5 8L11 13L14 5L17 13L21.5 8L24 19H4Z" fill="#f2c14e" stroke="#261808" strokeWidth="1.6" strokeLinejoin="round" />
          <path d="M14 9.5L15.4 13L19 14.4L15.4 15.8L14 19.4L12.6 15.8L9 14.4L12.6 13L14 9.5Z" fill="#fff7cc" />
        </svg>
      );
    case 'anchor':
      return (
        <svg width={size} height={size} viewBox="0 0 28 28" fill="none" aria-hidden="true" {...rest}>
          <circle cx="14" cy="6.5" r="2.6" stroke="#8eb4d4" strokeWidth="2" />
          <path d="M14 9V22M9 12H19M7 17.5C7.5 21 10.5 23 14 23C17.5 23 20.5 21 21 17.5" stroke="#8eb4d4" strokeWidth="2.4" strokeLinecap="round" />
        </svg>
      );
    case 'eternal_feather':
      return (
        <svg width={size} height={size} viewBox="0 0 28 28" fill="none" aria-hidden="true" {...rest}>
          <path d="M14 3C14 3 6 8 6 16C6 21 10 25 14 26C18 25 22 21 22 16C22 8 14 3 14 3Z" fill="#a2d2ff" stroke="#48cae4" strokeWidth="1.6" strokeLinejoin="round" />
          <path d="M14 5V24M10 12L14 15M18 10L14 13M9 17L14 19M19 15L14 17" stroke="#ffffff" strokeWidth="1.2" strokeLinecap="round" />
        </svg>
      );
    case 'fossilized_helix':
      return (
        <svg width={size} height={size} viewBox="0 0 28 28" fill="none" aria-hidden="true" {...rest}>
          <path d="M14 4C8.47715 4 4 8.47715 4 14C4 19.5228 8.47715 24 14 24C19.5228 24 24 19.5228 24 14C24 9.5 20 6 15 6C11 6 8 9 8 13C8 16 11 18 14 18C16 18 18 16.5 18 14.5" stroke="#e5dac7" strokeWidth="2.2" strokeLinecap="round" />
        </svg>
      );
    case 'vajra':
      return (
        <svg width={size} height={size} viewBox="0 0 28 28" fill="none" aria-hidden="true" {...rest}>
          <path d="M14 3L17.5 8.5L14 14L10.5 8.5L14 3ZM14 25L17.5 19.5L14 14L10.5 19.5L14 25Z" fill="#f2c14e" stroke="#241508" strokeWidth="1.5" />
          <circle cx="14" cy="14" r="2.8" fill="#e85838" stroke="#241508" strokeWidth="1.3" />
        </svg>
      );
    case 'oddly_smooth_stone':
      return (
        <svg width={size} height={size} viewBox="0 0 28 28" fill="none" aria-hidden="true" {...rest}>
          <ellipse cx="14" cy="15" rx="9.5" ry="7" fill="#7c9eb2" stroke="#182228" strokeWidth="1.7" />
          <ellipse cx="11.5" cy="12.5" rx="3.2" ry="1.8" fill="#d4ecfa" opacity="0.6" />
        </svg>
      );
    case 'bag_of_preparation':
      return (
        <svg width={size} height={size} viewBox="0 0 28 28" fill="none" aria-hidden="true" {...rest}>
          <path d="M10 6L12 9H16L18 6H10Z" fill="#c9933a" stroke="#24160a" strokeWidth="1.4" />
          <path d="M11 9.5C7 11.5 6 15.5 6 18.5C6 21.8 9 23.5 14 23.5C19 23.5 22 21.8 22 18.5C22 15.5 21 11.5 17 9.5H11Z" fill="#8f5c32" stroke="#24160a" strokeWidth="1.6" />
          <path d="M10.5 15.5H17.5" stroke="#f2c14e" strokeWidth="1.8" strokeLinecap="round" />
        </svg>
      );
    case 'bag_of_marbles':
      return (
        <svg width={size} height={size} viewBox="0 0 28 28" fill="none" aria-hidden="true" {...rest}>
          <circle cx="10.5" cy="17.5" r="5" fill="#e85a5a" stroke="#200d0d" strokeWidth="1.5" />
          <circle cx="18" cy="17.5" r="5" fill="#5aa8e8" stroke="#0d1b26" strokeWidth="1.5" />
          <circle cx="14" cy="10.5" r="5" fill="#63c76b" stroke="#0f2412" strokeWidth="1.5" />
        </svg>
      );
    case 'red_mask':
      return (
        <svg width={size} height={size} viewBox="0 0 28 28" fill="none" aria-hidden="true" {...rest}>
          <path d="M6 7C6 5.5 9.5 4.5 14 4.5C18.5 4.5 22 5.5 22 7V15.5C22 20 18.5 23.5 14 24.5C9.5 23.5 6 20 6 15.5V7Z" fill="#b82c2c" stroke="#220909" strokeWidth="1.6" />
          <path d="M9.5 12.5L12.5 13.5M18.5 12.5L15.5 13.5" stroke="#ffe4b8" strokeWidth="2" strokeLinecap="round" />
          <path d="M10.5 18.5Q14 21 17.5 18.5" stroke="#220909" strokeWidth="1.8" strokeLinecap="round" />
        </svg>
      );
    case 'clockwork_souvenir':
      return (
        <svg width={size} height={size} viewBox="0 0 28 28" fill="none" aria-hidden="true" {...rest}>
          <circle cx="14" cy="14" r="7.5" fill="#c9933a" stroke="#221608" strokeWidth="1.8" />
          <circle cx="14" cy="14" r="3.2" fill="#261b10" stroke="#ffe49e" strokeWidth="1.2" />
          <path d="M14 3.5V6.5M14 21.5V24.5M3.5 14H6.5M21.5 14H24.5" stroke="#e5b152" strokeWidth="2.4" strokeLinecap="round" />
        </svg>
      );
    case 'shuriken':
      return (
        <svg width={size} height={size} viewBox="0 0 28 28" fill="none" aria-hidden="true" {...rest}>
          <path d="M14 2.5L17 11L25.5 14L17 17L14 25.5L11 17L2.5 14L11 11L14 2.5Z" fill="#b8c4cf" stroke="#182026" strokeWidth="1.6" strokeLinejoin="round" />
          <circle cx="14" cy="14" r="2.2" fill="#242c33" />
        </svg>
      );
    case 'kunai':
      return (
        <svg width={size} height={size} viewBox="0 0 28 28" fill="none" aria-hidden="true" {...rest}>
          <path d="M22 6L12 11L10 16L12 18L17 16L22 6Z" fill="#aebbc7" stroke="#161c22" strokeWidth="1.6" strokeLinejoin="round" />
          <path d="M10.5 17.5L7.5 20.5" stroke="#c9933a" strokeWidth="2.4" strokeLinecap="round" />
          <circle cx="5.8" cy="22.2" r="2" stroke="#c9933a" strokeWidth="1.6" />
        </svg>
      );
    case 'ornamental_fan':
      return (
        <svg width={size} height={size} viewBox="0 0 28 28" fill="none" aria-hidden="true" {...rest}>
          <path d="M14 22L4.5 11.5C7 7.5 10.5 6 14 6C17.5 6 21 7.5 23.5 11.5L14 22Z" fill="#d45c5c" stroke="#241010" strokeWidth="1.6" strokeLinejoin="round" />
          <path d="M14 22V6.5M14 22L9 8.2M14 22L19 8.2" stroke="#f2c14e" strokeWidth="1.3" />
        </svg>
      );
    case 'bronze_scales':
      return (
        <svg width={size} height={size} viewBox="0 0 28 28" fill="none" aria-hidden="true" {...rest}>
          <path d="M8 8L14 5L20 8L17 15H11L8 8Z" fill="#c78338" stroke="#241408" strokeWidth="1.5" />
          <path d="M5 15L11 12L17 15L14 22H8L5 15Z" fill="#a86826" stroke="#241408" strokeWidth="1.5" />
          <path d="M11 15L17 12L23 15L20 22H14L11 15Z" fill="#e09a48" stroke="#241408" strokeWidth="1.5" />
        </svg>
      );
    case 'lantern':
      return (
        <svg width={size} height={size} viewBox="0 0 28 28" fill="none" aria-hidden="true" {...rest}>
          <path d="M10 5H18V8H10V5ZM9 8H19L20.5 20H7.5L9 8Z" fill="#2e241d" stroke="#d4a145" strokeWidth="1.5" />
          <ellipse cx="14" cy="14.5" rx="3.4" ry="4.5" fill="#ffcf5c" />
          <path d="M8 21.5H20" stroke="#d4a145" strokeWidth="2.2" strokeLinecap="round" />
        </svg>
      );
    case 'philosophers_stone':
      return (
        <svg width={size} height={size} viewBox="0 0 28 28" fill="none" aria-hidden="true" {...rest}>
          <polygon points="14,3 23,10 19.5,23 8.5,23 5,10" fill="#e84855" stroke="#240a0e" strokeWidth="1.7" />
          <polygon points="14,6.5 19,11 17,19.5 11,19.5 9,11" fill="#ff9ea8" opacity="0.55" />
        </svg>
      );
    case 'cursed_key':
      return (
        <svg width={size} height={size} viewBox="0 0 28 28" fill="none" aria-hidden="true" {...rest}>
          <circle cx="9.5" cy="14" r="5" fill="#7c4eb8" stroke="#1a0e29" strokeWidth="1.7" />
          <circle cx="9.5" cy="14" r="1.8" fill="#1a0e29" />
          <path d="M14.5 14H24M20 14V18M23 14V17.5" stroke="#c89eff" strokeWidth="2.4" strokeLinecap="round" />
        </svg>
      );
    case 'slavers_collar':
      return (
        <svg width={size} height={size} viewBox="0 0 28 28" fill="none" aria-hidden="true" {...rest}>
          <ellipse cx="14" cy="15" rx="9" ry="6.5" stroke="#7d8a96" strokeWidth="3.6" />
          <ellipse cx="14" cy="15" rx="9" ry="6.5" stroke="#181c20" strokeWidth="1.1" />
          <path d="M14 21.5V25M11 8.5L14 5.5L17 8.5" stroke="#c9933a" strokeWidth="1.8" strokeLinecap="round" />
        </svg>
      );
    case 'black_blood':
      return (
        <svg width={size} height={size} viewBox="0 0 28 28" fill="none" aria-hidden="true" {...rest}>
          <path d="M14 3C14 3 6.5 11.2 6.5 16.4A7.5 7.5 0 0 0 21.5 16.4C21.5 11.2 14 3 14 3Z" fill="#2e1118" stroke="#d94646" strokeWidth="1.7" />
          <path d="M14 10.5C15.8 13 17 14.8 17 16.8A3 3 0 0 1 11 16.8C11 14.8 12.2 13 14 10.5Z" fill="#ff5252" />
        </svg>
      );
    default:
      return <RingIcon size={size} style={{ color: '#f2c14e' }} {...rest} />;
  }
}

export function HeartIcon({ size = 16, ...rest }: IconProps) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true" {...rest}>
      <path
        d="M12 20.6C12 20.6 3.5 15.2 3.5 9.1C3.5 6.1 5.8 3.8 8.6 3.8C10.3 3.8 11.4 4.7 12 5.9C12.6 4.7 13.7 3.8 15.4 3.8C18.2 3.8 20.5 6.1 20.5 9.1C20.5 15.2 12 20.6 12 20.6Z"
        fill="currentColor"
        stroke="#220909"
        strokeWidth="1.6"
        strokeLinejoin="round"
      />
      <path d="M7.4 7.5C6.5 8.2 6.2 9.4 6.5 10.4" stroke="rgba(255,230,220,0.55)" strokeWidth="1.4" strokeLinecap="round" />
    </svg>
  );
}

export function SoulFlameIcon({ size = 16, ...rest }: IconProps) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true" {...rest}>
      <path
        d="M12 2.2L15.4 8.6L21.8 12L15.4 15.4L12 21.8L8.6 15.4L2.2 12L8.6 8.6L12 2.2Z"
        fill="currentColor"
        stroke="#0c2624"
        strokeWidth="1.5"
        strokeLinejoin="round"
      />
      <circle cx="12" cy="12" r="2.6" fill="#e6fffd" />
    </svg>
  );
}

export function BloodDropIcon({ size = 16, ...rest }: IconProps) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true" {...rest}>
      <path
        d="M12 3C12 3 5.5 10.6 5.5 15A6.5 6.5 0 0 0 18.5 15C18.5 10.6 12 3 12 3Z"
        fill="currentColor"
        stroke="#260606"
        strokeWidth="1.6"
        strokeLinejoin="round"
      />
      <path d="M9.2 14.5C9.2 16 10 17.2 11.2 17.8" stroke="rgba(255,210,210,0.55)" strokeWidth="1.4" strokeLinecap="round" />
    </svg>
  );
}

export function AttrSigilIcon({
  attr,
  size = 20,
  ...rest
}: IconProps & { attr: string }) {
  switch (attr) {
    case 'vitality':
      return <HeartIcon size={size} {...rest} />;
    case 'endurance':
      return <ShieldIcon size={size} {...rest} />;
    case 'might':
      return <SwordIcon size={size} {...rest} />;
    case 'arcana':
      return <SparkIcon size={size} {...rest} />;
    case 'insight':
      return (
        <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true" {...rest}>
          <path d="M2.5 12C5 7.2 8.2 5.2 12 5.2C15.8 5.2 19 7.2 21.5 12C19 16.8 15.8 18.8 12 18.8C8.2 18.8 5 16.8 2.5 12Z" fill="currentColor" fillOpacity="0.24" stroke="currentColor" strokeWidth="1.7" strokeLinejoin="round" />
          <circle cx="12" cy="12" r="3.4" fill="currentColor" />
          <circle cx="12" cy="12" r="1.3" fill="#181210" />
        </svg>
      );
    case 'focus':
      return <FlameIcon size={size} {...rest} />;
    case 'ward':
      return (
        <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true" {...rest}>
          <path d="M12 2.8L20 12L12 21.2L4 12L12 2.8Z" fill="currentColor" fillOpacity="0.28" stroke="currentColor" strokeWidth="1.7" strokeLinejoin="round" />
          <circle cx="12" cy="12" r="3" fill="currentColor" />
        </svg>
      );
    case 'luck':
    default:
      return (
        <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true" {...rest}>
          <path d="M12 2.5L14.5 9.5L21.5 12L14.5 14.5L12 21.5L9.5 14.5L2.5 12L9.5 9.5L12 2.5Z" fill="currentColor" stroke="#1c140a" strokeWidth="1.3" strokeLinejoin="round" />
        </svg>
      );
  }
}

export function EnergyOrbSvg({
  energy,
  maxEnergy,
  shake,
}: {
  energy: number;
  maxEnergy: number;
  shake: boolean;
}) {
  const depleted = energy <= 0;
  return (
    <div
      className={`energy-medallion ${depleted ? 'depleted' : ''} ${shake ? 'energy-shake' : ''}`}
      data-testid="combat-energy"
    >
      <svg className="energy-medallion-svg" viewBox="0 0 88 88" width="66" height="66" aria-hidden="true">
        <defs>
          <radialGradient id="emberCore" cx="42%" cy="35%" r="62%">
            <stop offset="0%" stopColor={depleted ? '#5a4e46' : '#fff0a8'} />
            <stop offset="45%" stopColor={depleted ? '#362d28' : '#e87820'} />
            <stop offset="100%" stopColor={depleted ? '#1a1513' : '#6e1f08'} />
          </radialGradient>
        </defs>
        {/* Outer hand-forged iron & brass ring with cardinal rivets */}
        <circle cx="44" cy="44" r="39" fill="#181210" stroke="#c9933a" strokeWidth="2.6" />
        <circle
          cx="44"
          cy="44"
          r="34"
          fill="url(#emberCore)"
          stroke={depleted ? '#5c4e43' : '#ffd57a'}
          strokeWidth="1.6"
        />
        {/* Rotating filigree dashed ring */}
        <circle
          cx="44"
          cy="44"
          r="36.5"
          fill="none"
          stroke={depleted ? 'rgba(180,160,140,0.22)' : 'rgba(255,224,148,0.65)'}
          strokeWidth="1.6"
          strokeDasharray="6 8"
          className={depleted ? undefined : 'energy-filigree-spin'}
        />
        {/* 4 cardinal brass diamonds */}
        <polygon points="44,1 48,6 44,11 40,6" fill="#e5b152" stroke="#1a110b" strokeWidth="1" />
        <polygon points="44,77 48,82 44,87 40,82" fill="#e5b152" stroke="#1a110b" strokeWidth="1" />
        <polygon points="1,44 6,40 11,44 6,48" fill="#e5b152" stroke="#1a110b" strokeWidth="1" />
        <polygon points="77,44 82,40 87,44 82,48" fill="#e5b152" stroke="#1a110b" strokeWidth="1" />
      </svg>
      <span className="energy-medallion-num">
        {energy}/{maxEnergy}
      </span>
    </div>
  );
}
