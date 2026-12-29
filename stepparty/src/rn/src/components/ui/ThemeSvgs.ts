/**
 * Handcrafted, AndroidSVG-compatible inline SVG assets for:
 *  - Celestial Night ('celestial'): gold filigree corners, crescent moon,
 *    constellation dividers, starfield backdrop & header trim.
 *  - Retro Pixel Handheld ('pixel'): 8-bit stepped corner brackets, pixel
 *    hearts/stars/trophies/diamonds, console LEDs & checkered pixel trims.
 *
 * Strict AndroidSVG 1.4 compatibility rules:
 *  - Valid XML with xmlns="http://www.w3.org/2000/svg" and viewBox
 *  - Simple primitives only (<path>, <rect>, <circle>, <polygon>, <line>, <g>)
 *  - Explicit hex colors & opacity attributes (no CSS var(), no <filter>)
 */

/* ============================================================================
 * 1. CELESTIAL NIGHT ('celestial') — Gold Filigree & Starlight
 * ========================================================================== */

/** Subtle full-width starry night constellation sky overlay (top of screen). */
export const SVG_CELESTIAL_SKY = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 360 220">
  <!-- Faint constellation lines -->
  <path d="M28,46 L68,26 L112,52 L148,34" fill="none" stroke="#F6D58E" stroke-width="0.8" stroke-opacity="0.22" stroke-dasharray="3 3"/>
  <path d="M236,30 L278,56 L326,38 L342,84" fill="none" stroke="#B7A6FF" stroke-width="0.8" stroke-opacity="0.24" stroke-dasharray="3 3"/>
  <path d="M54,154 L96,178 L142,146" fill="none" stroke="#8EE8E0" stroke-width="0.8" stroke-opacity="0.18"/>
  <!-- 4-point twinkling gold stars -->
  <path d="M68,18 L70,24 L76,26 L70,28 L68,34 L66,28 L60,26 L66,24 Z" fill="#FFE29A" opacity="0.72"/>
  <path d="M278,48 L280,54 L286,56 L280,58 L278,64 L276,58 L270,56 L276,54 Z" fill="#FFE29A" opacity="0.65"/>
  <path d="M182,16 L183.5,20.5 L188,22 L183.5,23.5 L182,28 L180.5,23.5 L176,22 L180.5,20.5 Z" fill="#D5C8FF" opacity="0.75"/>
  <path d="M326,32 L327.5,36.5 L332,38 L327.5,39.5 L326,44 L324.5,39.5 L320,38 L324.5,36.5 Z" fill="#FFE29A" opacity="0.58"/>
  <path d="M44,126 L45.5,130.5 L50,132 L45.5,133.5 L44,138 L42.5,133.5 L38,132 L42.5,130.5 Z" fill="#9AF0E6" opacity="0.55"/>
  <path d="M308,162 L309.5,166.5 L314,168 L309.5,169.5 L308,174 L306.5,169.5 L302,168 L306.5,166.5 Z" fill="#FFE29A" opacity="0.50"/>
  <!-- Starlight dust dots -->
  <circle cx="28" cy="46" r="1.8" fill="#FFF2CC" opacity="0.65"/>
  <circle cx="112" cy="52" r="1.6" fill="#D7CCFF" opacity="0.6"/>
  <circle cx="148" cy="34" r="1.4" fill="#FFF2CC" opacity="0.55"/>
  <circle cx="236" cy="30" r="1.8" fill="#B7A6FF" opacity="0.65"/>
  <circle cx="342" cy="84" r="1.5" fill="#FFF2CC" opacity="0.5"/>
  <circle cx="204" cy="96" r="1.3" fill="#9AF0E6" opacity="0.45"/>
  <circle cx="96" cy="178" r="1.6" fill="#FFF2CC" opacity="0.45"/>
  <circle cx="246" cy="142" r="1.4" fill="#D7CCFF" opacity="0.4"/>
  <circle cx="164" cy="188" r="1.2" fill="#FFE29A" opacity="0.45"/>
  <!-- Soft crescent moon silhouette in upper-right sky -->
  <path d="M214,60 A16,16 0 1,0 232,78 A12,12 0 1,1 214,60 Z" fill="#FFE6A3" opacity="0.22"/>
</svg>`;

/** Delicate gold filigree & hanging starlight trim beneath the Celestial header. */
export const SVG_CELESTIAL_HEADER_TRIM = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 360 14">
  <line x1="0" y1="2" x2="360" y2="2" stroke="#E8C670" stroke-width="1.2" stroke-opacity="0.65"/>
  <path d="M40,2 Q60,9 80,2" fill="none" stroke="#E8C670" stroke-width="0.9" stroke-opacity="0.5"/>
  <path d="M140,2 Q180,11 220,2" fill="none" stroke="#E8C670" stroke-width="1" stroke-opacity="0.65"/>
  <path d="M280,2 Q300,9 320,2" fill="none" stroke="#E8C670" stroke-width="0.9" stroke-opacity="0.5"/>
  <path d="M180,3 L182,7 L186,8.5 L182,10 L180,13.5 L178,10 L174,8.5 L178,7 Z" fill="#FFE29A"/>
  <circle cx="60" cy="6.5" r="1.5" fill="#F6D58E" opacity="0.8"/>
  <circle cx="300" cy="6.5" r="1.5" fill="#F6D58E" opacity="0.8"/>
  <circle cx="115" cy="2" r="1.6" fill="#B7A6FF" opacity="0.75"/>
  <circle cx="245" cy="2" r="1.6" fill="#B7A6FF" opacity="0.75"/>
</svg>`;

/** Art-nouveau / tarot gold filigree top-left card corner ornament. */
export const SVG_GOLD_CORNER_TL = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 36 36">
  <path d="M3,32 L3,10 Q3,3 10,3 L32,3" fill="none" stroke="#F0CC76" stroke-width="1.6" stroke-linecap="round"/>
  <path d="M7,24 L7,12 Q7,7 12,7 L24,7" fill="none" stroke="#F0CC76" stroke-width="0.9" stroke-opacity="0.65" stroke-linecap="round"/>
  <polygon points="10,7 12.5,10 10,13 7.5,10" fill="#FFE29A"/>
  <circle cx="28" cy="3" r="1.5" fill="#FFE29A"/>
  <circle cx="3" cy="28" r="1.5" fill="#FFE29A"/>
</svg>`;

/** Matching gold filigree bottom-right card corner ornament. */
export const SVG_GOLD_CORNER_BR = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 36 36">
  <path d="M33,4 L33,26 Q33,33 26,33 L4,33" fill="none" stroke="#F0CC76" stroke-width="1.6" stroke-linecap="round"/>
  <path d="M29,12 L29,24 Q29,29 24,29 L12,29" fill="none" stroke="#F0CC76" stroke-width="0.9" stroke-opacity="0.65" stroke-linecap="round"/>
  <polygon points="26,23 28.5,26 26,29 23.5,26" fill="#FFE29A"/>
  <circle cx="8" cy="33" r="1.5" fill="#FFE29A"/>
  <circle cx="33" cy="8" r="1.5" fill="#FFE29A"/>
</svg>`;

/** Luminous golden crescent moon & star medallion for Celestial featured/self cards. */
export const SVG_CRESCENT_MEDALLION = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32">
  <circle cx="16" cy="16" r="13.5" fill="#181D45" stroke="#F0CC76" stroke-width="1.6"/>
  <circle cx="16" cy="16" r="10.8" fill="none" stroke="#F0CC76" stroke-width="0.7" stroke-opacity="0.5"/>
  <path d="M18,8.5 A7.5,7.5 0 1,0 23.2,20.2 A5.8,5.8 0 1,1 18,8.5 Z" fill="#FFE29A"/>
  <path d="M21.5,10.5 L22.5,12.8 L24.8,13.8 L22.5,14.8 L21.5,17.1 L20.5,14.8 L18.2,13.8 L20.5,12.8 Z" fill="#9AF0E6"/>
</svg>`;

/** 8-point North Star compass medallion for Celestial goal cards. */
export const SVG_NORTH_STAR = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32">
  <circle cx="16" cy="16" r="13.5" fill="#181D45" stroke="#5AE6C4" stroke-width="1.5"/>
  <path d="M16,5 L18.2,13.8 L27,16 L18.2,18.2 L16,27 L13.8,18.2 L5,16 L13.8,13.8 Z" fill="#FFE29A"/>
  <path d="M16,9.5 L17.3,14.7 L22.5,16 L17.3,17.3 L16,22.5 L14.7,17.3 L9.5,16 L14.7,14.7 Z" fill="#FFFFFF"/>
</svg>`;

/** Small glowing 4-point gold star bullet for Celestial section headers. */
export const SVG_GOLD_SPARKLE = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 20 20">
  <path d="M10,1.5 L12,8 L18.5,10 L12,12 L10,18.5 L8,12 L1.5,10 L8,8 Z" fill="#FFE29A"/>
  <circle cx="10" cy="10" r="2" fill="#FFFFFF"/>
</svg>`;

/** Delicate constellation-diamond underline for Celestial section headers. */
export const SVG_CELESTIAL_DIVIDER = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 8">
  <line x1="2" y1="4" x2="50" y2="4" stroke="#E8C670" stroke-width="1.2" stroke-opacity="0.7" stroke-linecap="round"/>
  <polygon points="60,1 64,4 60,7 56,4" fill="#FFE29A"/>
  <line x1="70" y1="4" x2="118" y2="4" stroke="#B7A6FF" stroke-width="1.2" stroke-opacity="0.55" stroke-linecap="round"/>
  <circle cx="4" cy="4" r="1.4" fill="#FFE29A"/>
  <circle cx="116" cy="4" r="1.4" fill="#B7A6FF"/>
</svg>`;

/* ============================================================================
 * 2. RETRO PIXEL HANDHELD ('pixel') — 8-Bit / 16-Bit Pokéwalker Arcade
 * ========================================================================== */

/** Subtle retro pixel clouds & sparkles in the handheld LCD sky background. */
export const SVG_PIXEL_BG_CLOUDS = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 360 180">
  <!-- Left pixel cloud -->
  <g fill="#EAF6E8" opacity="0.65">
    <rect x="24" y="34" width="24" height="8"/>
    <rect x="16" y="42" width="44" height="8"/>
    <rect x="20" y="50" width="36" height="6"/>
  </g>
  <!-- Right pixel cloud -->
  <g fill="#EAF6E8" opacity="0.6">
    <rect x="274" y="22" width="28" height="8"/>
    <rect x="264" y="30" width="52" height="8"/>
    <rect x="270" y="38" width="40" height="6"/>
  </g>
  <!-- Mid-right small cloud -->
  <g fill="#EAF6E8" opacity="0.45">
    <rect x="210" y="108" width="20" height="6"/>
    <rect x="204" y="114" width="32" height="6"/>
  </g>
  <!-- 8-bit pixel plus sparkles -->
  <g fill="#222639" opacity="0.14">
    <rect x="128" y="26" width="4" height="12"/>
    <rect x="124" y="30" width="12" height="4"/>
    <rect x="330" y="88" width="4" height="12"/>
    <rect x="326" y="92" width="12" height="4"/>
    <rect x="52" y="122" width="4" height="12"/>
    <rect x="48" y="126" width="12" height="4"/>
  </g>
</svg>`;

/** Classic handheld console 3-LED power/link indicator + pixel checkered trim. */
export const SVG_PIXEL_CHECKER_TRIM = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 360 8">
  <rect x="0" y="0" width="360" height="4" fill="#222639"/>
  <rect x="0" y="4" width="12" height="4" fill="#F7C948"/>
  <rect x="24" y="4" width="12" height="4" fill="#F7C948"/>
  <rect x="48" y="4" width="12" height="4" fill="#F7C948"/>
  <rect x="72" y="4" width="12" height="4" fill="#F7C948"/>
  <rect x="96" y="4" width="12" height="4" fill="#F7C948"/>
  <rect x="120" y="4" width="12" height="4" fill="#F7C948"/>
  <rect x="144" y="4" width="12" height="4" fill="#F7C948"/>
  <rect x="168" y="4" width="12" height="4" fill="#F7C948"/>
  <rect x="192" y="4" width="12" height="4" fill="#F7C948"/>
  <rect x="216" y="4" width="12" height="4" fill="#F7C948"/>
  <rect x="240" y="4" width="12" height="4" fill="#F7C948"/>
  <rect x="264" y="4" width="12" height="4" fill="#F7C948"/>
  <rect x="288" y="4" width="12" height="4" fill="#F7C948"/>
  <rect x="312" y="4" width="12" height="4" fill="#F7C948"/>
  <rect x="336" y="4" width="12" height="4" fill="#F7C948"/>
  <rect x="12" y="4" width="12" height="4" fill="#38B764"/>
  <rect x="36" y="4" width="12" height="4" fill="#38B764"/>
  <rect x="60" y="4" width="12" height="4" fill="#38B764"/>
  <rect x="84" y="4" width="12" height="4" fill="#38B764"/>
  <rect x="108" y="4" width="12" height="4" fill="#38B764"/>
  <rect x="132" y="4" width="12" height="4" fill="#38B764"/>
  <rect x="156" y="4" width="12" height="4" fill="#38B764"/>
  <rect x="180" y="4" width="12" height="4" fill="#38B764"/>
  <rect x="204" y="4" width="12" height="4" fill="#38B764"/>
  <rect x="228" y="4" width="12" height="4" fill="#38B764"/>
  <rect x="252" y="4" width="12" height="4" fill="#38B764"/>
  <rect x="276" y="4" width="12" height="4" fill="#38B764"/>
  <rect x="300" y="4" width="12" height="4" fill="#38B764"/>
  <rect x="324" y="4" width="12" height="4" fill="#38B764"/>
  <rect x="348" y="4" width="12" height="4" fill="#38B764"/>
</svg>`;

/** 8-bit stepped corner pixel bracket (top-left). */
export const SVG_PIXEL_CORNER_TL = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 20 20">
  <rect x="0" y="0" width="16" height="4" fill="#E84A5F"/>
  <rect x="0" y="4" width="4" height="12" fill="#E84A5F"/>
  <rect x="4" y="4" width="4" height="4" fill="#F7C948"/>
</svg>`;

/** 8-bit stepped corner pixel bracket (bottom-right). */
export const SVG_PIXEL_CORNER_BR = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 20 20">
  <rect x="4" y="16" width="16" height="4" fill="#38B764"/>
  <rect x="16" y="4" width="4" height="12" fill="#38B764"/>
  <rect x="12" y="12" width="4" height="4" fill="#F7C948"/>
</svg>`;

/** 8-bit retro pixel heart icon (for self card corner). */
export const SVG_PIXEL_HEART = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 18 16">
  <!-- Dark pixel outline -->
  <rect x="2" y="0" width="5" height="2" fill="#222639"/>
  <rect x="11" y="0" width="5" height="2" fill="#222639"/>
  <rect x="0" y="2" width="2" height="6" fill="#222639"/>
  <rect x="16" y="2" width="2" height="6" fill="#222639"/>
  <rect x="7" y="2" width="4" height="2" fill="#222639"/>
  <rect x="2" y="8" width="2" height="2" fill="#222639"/>
  <rect x="14" y="8" width="2" height="2" fill="#222639"/>
  <rect x="4" y="10" width="2" height="2" fill="#222639"/>
  <rect x="12" y="10" width="2" height="2" fill="#222639"/>
  <rect x="6" y="12" width="2" height="2" fill="#222639"/>
  <rect x="10" y="12" width="2" height="2" fill="#222639"/>
  <rect x="8" y="14" width="2" height="2" fill="#222639"/>
  <!-- Red heart fill -->
  <rect x="2" y="2" width="5" height="6" fill="#E84A5F"/>
  <rect x="11" y="2" width="5" height="6" fill="#E84A5F"/>
  <rect x="7" y="4" width="4" height="4" fill="#E84A5F"/>
  <rect x="4" y="8" width="10" height="2" fill="#E84A5F"/>
  <rect x="6" y="10" width="6" height="2" fill="#E84A5F"/>
  <rect x="8" y="12" width="2" height="2" fill="#E84A5F"/>
  <!-- White pixel specular -->
  <rect x="3" y="3" width="2" height="2" fill="#FFFFFF"/>
</svg>`;

/** 8-bit retro pixel coin/star medal (for featured card corner). */
export const SVG_PIXEL_STAR = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 18 18">
  <rect x="7" y="0" width="4" height="2" fill="#222639"/>
  <rect x="5" y="2" width="2" height="4" fill="#222639"/>
  <rect x="11" y="2" width="2" height="4" fill="#222639"/>
  <rect x="0" y="6" width="5" height="2" fill="#222639"/>
  <rect x="13" y="6" width="5" height="2" fill="#222639"/>
  <rect x="2" y="8" width="2" height="2" fill="#222639"/>
  <rect x="14" y="8" width="2" height="2" fill="#222639"/>
  <rect x="4" y="10" width="2" height="4" fill="#222639"/>
  <rect x="12" y="10" width="2" height="4" fill="#222639"/>
  <rect x="2" y="14" width="4" height="2" fill="#222639"/>
  <rect x="12" y="14" width="4" height="2" fill="#222639"/>
  <rect x="6" y="12" width="6" height="2" fill="#222639"/>
  <!-- Gold fill -->
  <rect x="7" y="2" width="4" height="10" fill="#F7C948"/>
  <rect x="4" y="8" width="10" height="2" fill="#F7C948"/>
  <rect x="6" y="10" width="6" height="2" fill="#F7C948"/>
  <rect x="4" y="12" width="2" height="2" fill="#F7C948"/>
  <rect x="12" y="12" width="2" height="2" fill="#F7C948"/>
  <rect x="7" y="4" width="2" height="2" fill="#FFF7CC"/>
</svg>`;

/** 8-bit retro pixel trophy (for goal card corner). */
export const SVG_PIXEL_TROPHY = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 18 18">
  <rect x="3" y="1" width="12" height="2" fill="#222639"/>
  <rect x="1" y="3" width="2" height="5" fill="#222639"/>
  <rect x="15" y="3" width="2" height="5" fill="#222639"/>
  <rect x="3" y="3" width="12" height="7" fill="#F7C948"/>
  <rect x="5" y="4" width="2" height="4" fill="#FFF7CC"/>
  <rect x="5" y="10" width="8" height="2" fill="#222639"/>
  <rect x="7" y="12" width="4" height="2" fill="#F7C948"/>
  <rect x="4" y="14" width="10" height="3" fill="#222639"/>
  <rect x="5" y="15" width="8" height="1" fill="#38B764"/>
</svg>`;

/** 8-bit RPG cursor arrow for Pixel section headers. */
export const SVG_PIXEL_ARROW = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 14 14">
  <rect x="2" y="1" width="3" height="12" fill="#F7C948"/>
  <rect x="5" y="3" width="3" height="8" fill="#F7C948"/>
  <rect x="8" y="5" width="3" height="4" fill="#F7C948"/>
  <rect x="11" y="6" width="2" height="2" fill="#FFF7CC"/>
</svg>`;

/** 8-bit pixel diamond bullet + dashed pixel underline. */
export const SVG_PIXEL_DIAMOND = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 14 14">
  <rect x="5" y="1" width="4" height="12" fill="#38B764"/>
  <rect x="1" y="5" width="12" height="4" fill="#38B764"/>
  <rect x="3" y="3" width="8" height="8" fill="#38B764"/>
  <rect x="5" y="5" width="4" height="4" fill="#F7C948"/>
</svg>`;

export const SVG_PIXEL_RULE = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 4">
  <rect x="0" y="0" width="10" height="3" fill="#222639"/>
  <rect x="14" y="0" width="10" height="3" fill="#38B764"/>
  <rect x="28" y="0" width="10" height="3" fill="#F7C948"/>
  <rect x="42" y="0" width="10" height="3" fill="#E84A5F"/>
  <rect x="56" y="0" width="10" height="3" fill="#222639"/>
  <rect x="70" y="0" width="10" height="3" fill="#38B764"/>
  <rect x="84" y="0" width="10" height="3" fill="#F7C948"/>
  <rect x="98" y="0" width="10" height="3" fill="#E84A5F"/>
</svg>`;
