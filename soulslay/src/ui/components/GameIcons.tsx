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

export function MenuBarsIcon({ size = 18, ...rest }: IconProps) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true" {...rest}>
      <path d="M4 6.5H20M4 12H20M4 17.5H20" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" />
    </svg>
  );
}

/**
 * Unwrapped, bespoke Dark Paper Cardboard SVG illustration for every Relic (NO circle wrapper!).
 */
export function RelicArtIcon({ defId, size = 28, ...rest }: IconProps & { defId: string }) {
  switch (defId) {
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
    default:
      return <RingIcon size={size} style={{ color: '#f2c14e' }} {...rest} />;
  }
}
