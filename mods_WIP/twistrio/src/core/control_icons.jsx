import React from 'react';
import pinchHandIcon from '../assets/icon_pinch.png';

export const CONTROL_META = {
  twist: { label: 'TWIST', bg: '#e9ba4b', fg: '#3a2a1d' },
  tap: { label: 'TAP', bg: '#dc5747', fg: '#f8f2e4' },
  slice: { label: 'SLICE', bg: '#e9ba4b', fg: '#3a2a1d' },
  pinch: { label: 'PINCH', bg: '#55a59f', fg: '#f8f2e4' },
};

// Cut-paper SVG icon primitives in a unified 40x40 viewBox (ZERO black outlines).
// Shared by both the Home Hero Wheel and every Microgame Control Hint Badge.
export function ControlIconGlyph({ type = 'twist', color = '#f8f2e4' }) {
  if (type === 'tap') {
    // Pointing hand tapping upward with crisp burst rays
    return (
      <g fill={color}>
        {/* Tap burst rays around fingertip */}
        <rect x="18.6" y="1.5" width="2.8" height="5.5" rx="1.4" />
        <rect x="10.2" y="4.2" width="2.8" height="5.2" rx="1.4" transform="rotate(-38 11.6 6.8)" />
        <rect x="27" y="4.2" width="2.8" height="5.2" rx="1.4" transform="rotate(38 28.4 6.8)" />
        {/* Extended index finger */}
        <rect x="16.8" y="9" width="6.4" height="15" rx="3.2" />
        {/* Curled middle/ring/pinky fingers */}
        <rect x="23" y="16.5" width="4.8" height="9" rx="2.4" />
        <rect x="27.4" y="18.2" width="4.5" height="8" rx="2.2" />
        {/* Thumb tucked left */}
        <rect x="11.2" y="19.2" width="5.8" height="9" rx="2.9" transform="rotate(-24 14 23.5)" />
        {/* Rounded palm */}
        <path d="M13.5,22.5 C13.5,20 31.8,20 31.8,24.5 L31.2,30 C30.6,34.8 26.8,37.5 21.8,37.5 C16.6,37.5 13.2,34.4 13.2,29.5 Z" />
      </g>
    );
  }

  if (type === 'slice') {
    // Swiping hand/finger with a bold crescent slash arc
    return (
      <g fill={color}>
        {/* Sweeping slash arc */}
        <path
          d="M4,15 Q17,3 35,9 Q18,8 7,19 Z"
          opacity="0.96"
        />
        {/* Angled swiping finger + palm */}
        <g transform="translate(21, 24) rotate(-32)">
          <rect x="-3.2" y="-13" width="6.4" height="15" rx="3.2" />
          <rect x="3" y="-6.5" width="4.6" height="8.5" rx="2.3" />
          <rect x="7.2" y="-5" width="4.2" height="7.5" rx="2.1" />
          <rect x="-8.4" y="-3.5" width="5.4" height="8" rx="2.7" transform="rotate(-20 -5.5 0.5)" />
          <path d="M-6,0 C-6,-2 11.4,-2 11.4,2.2 L10.8,7.4 C10.2,11.6 6.8,14 2,14 C-2.8,14 -6,11.2 -6,6.8 Z" />
        </g>
      </g>
    );
  }

  if (type === 'pinch') {
    // Crisp generated cut-paper pinching hand silhouette (5-finger hand + inward pinch arrows)
    return (
      <image
        href={pinchHandIcon}
        x="0"
        y="0"
        width="40"
        height="40"
        preserveAspectRatio="xMidYMid meet"
      />
    );
  }

  // Default: 'twist' — bold curved paper arrow matching the Home hero wheel
  return (
    <g>
      <path
        d="M30,22 A11.5,11.5 0 1,1 26.2,11.2"
        fill="none"
        stroke={color}
        strokeWidth="4.6"
        strokeLinecap="round"
      />
      <polygon points="29.5,6.5 29.8,16.8 20.6,12" fill={color} />
    </g>
  );
}

export function ControlBadge({ type = 'twist', compact = false }) {
  const meta = CONTROL_META[type] || CONTROL_META.twist;
  return (
    <div
      className={`control-badge ${compact ? 'compact' : ''}`}
      style={{ background: meta.bg, color: meta.fg }}
      aria-label={`Control: ${meta.label}`}
    >
      <svg className="control-badge-icon" viewBox="0 0 40 40" aria-hidden="true">
        <ControlIconGlyph type={type} color={meta.fg} />
      </svg>
      <span>{meta.label}</span>
    </div>
  );
}
