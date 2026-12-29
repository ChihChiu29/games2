/**
 * Hand-drawn kawaii bullet-journal SVG vector library for the `📓 手帳風` ('sketch') theme.
 * Rendered natively at full device DPR via `PawSvgView` (AndroidSVG on APK v4.36+)
 * and via SVG data-URI `<Image>` on web preview.
 */

const INK = '#483D6B';

/** Torn-edge pastel yellow washi tape strip with hand-drawn stitch dashes. */
export const SVG_TORN_TAPE_YELLOW = `
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 104 24" preserveAspectRatio="none">
  <path d="M5,4 L10,2 L94,3 L99,5 L96,10 L100,14 L96,20 L92,21 L12,20 L5,21 L8,15 L4,10 Z"
        fill="#FDE97A" stroke="${INK}" stroke-width="2.1" stroke-linejoin="round"/>
  <path d="M18,12 L28,12 M36,12 L46,12 M54,12 L64,12 M72,12 L84,12"
        stroke="#FFFFFF" stroke-width="2.4" stroke-linecap="round"/>
</svg>`.trim();

/** Torn-edge pastel pink washi tape strip with cute white polka dots. */
export const SVG_TORN_TAPE_PINK = `
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 104 24" preserveAspectRatio="none">
  <path d="M6,5 L11,3 L95,2 L99,6 L96,11 L100,16 L95,21 L10,21 L5,18 L8,12 Z"
        fill="#FFB5C8" stroke="${INK}" stroke-width="2.1" stroke-linejoin="round"/>
  <circle cx="24" cy="12" r="2.6" fill="#FFFFFF"/>
  <circle cx="42" cy="12" r="2.6" fill="#FFFFFF"/>
  <circle cx="60" cy="12" r="2.6" fill="#FFFFFF"/>
  <circle cx="78" cy="12" r="2.6" fill="#FFFFFF"/>
</svg>`.trim();

/** Plump hand-drawn sunshine-yellow star sticker with indigo marker outline. */
export const SVG_HAND_STAR = `
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32">
  <path d="M16,3 L19.6,10.8 L28,11.8 L21.7,17.5 L23.5,25.8 L16,21.6 L8.5,25.8 L10.3,17.5 L4,11.8 L12.4,10.8 Z"
        fill="#FDE97A" stroke="${INK}" stroke-width="2.4" stroke-linejoin="round"/>
  <circle cx="14.5" cy="13.5" r="1.7" fill="#FFFFFF"/>
</svg>`.trim();

/** Puffy hand-drawn pastel-pink heart sticker with indigo marker outline. */
export const SVG_HAND_HEART = `
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32">
  <path d="M16,27 C16,27 5,20.2 5,12.2 C5,8.2 8.1,5.5 11.4,5.5 C13.6,5.5 15.2,6.8 16,8.3 C16.8,6.8 18.4,5.5 20.6,5.5 C23.9,5.5 27,8.2 27,12.2 C27,20.2 16,27 16,27 Z"
        fill="#FF9EBB" stroke="${INK}" stroke-width="2.4" stroke-linejoin="round"/>
  <path d="M9.5,11.5 C9.5,9.8 10.7,8.8 12.1,8.8" fill="none" stroke="#FFFFFF" stroke-width="2" stroke-linecap="round"/>
</svg>`.trim();

/** Cute 5-petal kawaii flower doodle matching the reference bullet journal. */
export const SVG_HAND_FLOWER = `
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32">
  <circle cx="16" cy="8.5" r="4.6" fill="#FFB5C8" stroke="${INK}" stroke-width="2"/>
  <circle cx="23.1" cy="13.7" r="4.6" fill="#FFB5C8" stroke="${INK}" stroke-width="2"/>
  <circle cx="20.4" cy="22.1" r="4.6" fill="#FFB5C8" stroke="${INK}" stroke-width="2"/>
  <circle cx="11.6" cy="22.1" r="4.6" fill="#FFB5C8" stroke="${INK}" stroke-width="2"/>
  <circle cx="8.9" cy="13.7" r="4.6" fill="#FFB5C8" stroke="${INK}" stroke-width="2"/>
  <circle cx="16" cy="16" r="4.2" fill="#FDE97A" stroke="${INK}" stroke-width="2"/>
</svg>`.trim();

/** Hand-inked 3-stripe pastel rainbow corner doodle (pink / yellow / mint). */
export const SVG_RAINBOW_CORNER = `
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 88 54">
  <path d="M6,50 C6,22 30,6 82,6 L82,16 C37,16 17,28 17,50 Z" fill="#FF9EBB" stroke="${INK}" stroke-width="2.2" stroke-linejoin="round"/>
  <path d="M17,50 C17,28 37,16 82,16 L82,26 C44,26 28,35 28,50 Z" fill="#FDE97A" stroke="${INK}" stroke-width="2.2" stroke-linejoin="round"/>
  <path d="M28,50 C28,35 44,26 82,26 L82,36 C51,36 39,42 39,50 Z" fill="#6EE0B8" stroke="${INK}" stroke-width="2.2" stroke-linejoin="round"/>
</svg>`.trim();

/** Hand-drawn jagged sticky-note ribbon banner for section headers ("My Goals" / "To do List" style). */
export const SVG_RIBBON_YELLOW = `
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 220 36" preserveAspectRatio="none">
  <path d="M8,6 L211,5 L215,11 L211,18 L215,25 L210,32 L7,31 L4,24 L8,18 L4,11 Z"
        fill="#483D6B" transform="translate(2,3)"/>
  <path d="M8,5 L211,4 L215,10 L211,17 L215,24 L210,30 L7,30 L4,23 L8,17 L4,10 Z"
        fill="#FDE97A" stroke="${INK}" stroke-width="2.3" stroke-linejoin="round"/>
</svg>`.trim();

/** Hand-drawn spiral notebook binder rings strip for the top header edge. */
export const SVG_SPIRAL_BINDER = `
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 360 18" preserveAspectRatio="none">
  <g stroke="${INK}" stroke-width="2" fill="none" stroke-linecap="round">
    <circle cx="24" cy="12" r="4" fill="#D6E4FF"/>
    <path d="M24,11 C24,2 34,2 34,11" stroke="#FDE97A" stroke-width="4.2"/>
    <path d="M24,11 C24,2 34,2 34,11" stroke="${INK}" stroke-width="1.8"/>

    <circle cx="72" cy="12" r="4" fill="#D6E4FF"/>
    <path d="M72,11 C72,2 82,2 82,11" stroke="#FDE97A" stroke-width="4.2"/>
    <path d="M72,11 C72,2 82,2 82,11" stroke="${INK}" stroke-width="1.8"/>

    <circle cx="120" cy="12" r="4" fill="#D6E4FF"/>
    <path d="M120,11 C120,2 130,2 130,11" stroke="#FDE97A" stroke-width="4.2"/>
    <path d="M120,11 C120,2 130,2 130,11" stroke="${INK}" stroke-width="1.8"/>

    <circle cx="168" cy="12" r="4" fill="#D6E4FF"/>
    <path d="M168,11 C168,2 178,2 178,11" stroke="#FDE97A" stroke-width="4.2"/>
    <path d="M168,11 C168,2 178,2 178,11" stroke="${INK}" stroke-width="1.8"/>

    <circle cx="216" cy="12" r="4" fill="#D6E4FF"/>
    <path d="M216,11 C216,2 226,2 226,11" stroke="#FDE97A" stroke-width="4.2"/>
    <path d="M216,11 C216,2 226,2 226,11" stroke="${INK}" stroke-width="1.8"/>

    <circle cx="264" cy="12" r="4" fill="#D6E4FF"/>
    <path d="M264,11 C264,2 274,2 274,11" stroke="#FDE97A" stroke-width="4.2"/>
    <path d="M264,11 C264,2 274,2 274,11" stroke="${INK}" stroke-width="1.8"/>

    <circle cx="312" cy="12" r="4" fill="#D6E4FF"/>
    <path d="M312,11 C312,2 322,2 322,11" stroke="#FDE97A" stroke-width="4.2"/>
    <path d="M312,11 C312,2 322,2 322,11" stroke="${INK}" stroke-width="1.8"/>
  </g>
</svg>`.trim();

/** Hand-drawn pastel pink wavy underline squiggle. */
export const SVG_SQUIGGLE_LINE = `
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 10" preserveAspectRatio="none">
  <path d="M3,6 Q13,1 23,6 T43,6 T63,6 T83,6 T103,6 T117,5"
        fill="none" stroke="#FF85A8" stroke-width="2.6" stroke-linecap="round"/>
</svg>`.trim();
