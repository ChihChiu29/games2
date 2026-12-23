import type { SVGProps } from 'react';

type IconProps = SVGProps<SVGSVGElement> & { size?: number };

export function SwordIcon({ size = 20, ...rest }: IconProps) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true" {...rest}>
      <path
        d="M19.5 3.5L14 5L6.5 12.5L4.5 11.5L3 13L6.5 16.5L3.5 19.5L4.5 20.5L7.5 17.5L11 21L12.5 19.5L11.5 17.5L19 10L20.5 4.5L19.5 3.5Z"
        fill="currentColor"
        stroke="#1a110a"
        strokeWidth="1.2"
        strokeLinejoin="round"
      />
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
        strokeWidth="1.1"
        strokeLinejoin="round"
      />
      <path
        d="M4.5 19.5L8 16M19.5 19.5L16 16M6 14.5L9.5 18M18 14.5L14.5 18"
        stroke="currentColor"
        strokeWidth="2.2"
        strokeLinecap="round"
      />
    </svg>
  );
}

export function ShieldIcon({ size = 20, ...rest }: IconProps) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true" {...rest}>
      <path
        d="M12 2.5L4.5 5.5V11.8C4.5 16.6 7.7 20.3 12 22C16.3 20.3 19.5 16.6 19.5 11.8V5.5L12 2.5Z"
        fill="currentColor"
        stroke="#121c26"
        strokeWidth="1.5"
        strokeLinejoin="round"
      />
      <path d="M12 4.5V19.6" stroke="rgba(255,255,255,0.35)" strokeWidth="1.2" />
    </svg>
  );
}

export function FlameIcon({ size = 22, ...rest }: IconProps) {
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

export function SparkIcon({ size = 20, ...rest }: IconProps) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true" {...rest}>
      <path
        d="M12 2.5L14.5 9.5L21.5 12L14.5 14.5L12 21.5L9.5 14.5L2.5 12L9.5 9.5L12 2.5Z"
        fill="currentColor"
        stroke="#1c140e"
        strokeWidth="1.3"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export function AnvilIcon({ size = 22, ...rest }: IconProps) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true" {...rest}>
      <path
        d="M3 8.5H17.5L21 10.5L17.5 13H15L16.5 18.5H6.5L8 13H5.5L3 10.5V8.5Z"
        fill="currentColor"
        stroke="#1a1410"
        strokeWidth="1.4"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export function RingIcon({ size = 22, ...rest }: IconProps) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true" {...rest}>
      <circle cx="12" cy="13.5" r="6" stroke="currentColor" strokeWidth="2.8" />
      <path d="M12 4L14.6 7.5L12 9.5L9.4 7.5L12 4Z" fill="#4ecdc4" stroke="#1a1410" strokeWidth="1.2" />
    </svg>
  );
}

export function CompassIcon({ size = 22, ...rest }: IconProps) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true" {...rest}>
      <circle cx="12" cy="12" r="8.5" stroke="currentColor" strokeWidth="1.8" />
      <path d="M12 5.5L14 12L12 18.5L10 12L12 5.5Z" fill="currentColor" />
    </svg>
  );
}
