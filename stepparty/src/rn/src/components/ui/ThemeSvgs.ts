/**
 * Handcrafted, AndroidSVG-compatible inline SVG assets for:
 *  - Celestial Tarot ('celestial'): pitch-black esoteric woodcut engraving —
 *    ringed Saturn, radiant eclipse sun, lunar phases, constellation wireframes,
 *    shooting comets, sacred-geometry corners & alchemical dividers.
 *  - Retro PC-98 Pixel ('pixel'): 16-bit cyberpunk noir night skyline,
 *    sodium-amber lit skyscraper windows, CRT scanline trims, beveled metallic
 *    corners & dithered pixel badges.
 *  - Cathedral Stained Glass ('stained'): Gothic lancet & rose-window backdrops,
 *    thick black lead-came mosaic trims, Chartres ruby/sapphire/amber/emerald
 *    corner glass panes & leaded jewel dividers.
 *
 * Strict AndroidSVG 1.4 compatibility rules:
 *  - Valid XML with xmlns="http://www.w3.org/2000/svg" and viewBox
 *  - Simple primitives only (<path>, <rect>, <circle>, <ellipse>, <polygon>, <line>, <g>)
 *  - Explicit hex colors & opacity attributes (no CSS var(), no <filter>)
 */

/* ============================================================================
 * 1. CELESTIAL TAROT ('celestial') — Pitch-Black Woodcut & Occult Astronomy
 * ========================================================================== */

/** Full-width esoteric astronomy engraving backdrop (ringed Saturn, eclipse, moons, constellations). */
export const SVG_CELESTIAL_SKY = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 360 240">
  <!-- Upper-left lunar-phase halo & radiant sun-moon engraving -->
  <g stroke="#EFE6CE" fill="none" opacity="0.28">
    <circle cx="58" cy="56" r="22" stroke-width="1"/>
    <circle cx="58" cy="56" r="18" stroke-width="0.6" stroke-dasharray="2 2"/>
    <circle cx="58" cy="56" r="32" stroke-width="0.6" stroke-dasharray="1.5 3.5"/>
    <!-- Woodcut sun rays -->
    <line x1="58" y1="14" x2="58" y2="26" stroke-width="0.9"/>
    <line x1="58" y1="86" x2="58" y2="98" stroke-width="0.9"/>
    <line x1="16" y1="56" x2="28" y2="56" stroke-width="0.9"/>
    <line x1="88" y1="56" x2="100" y2="56" stroke-width="0.9"/>
    <line x1="28" y1="26" x2="37" y2="35" stroke-width="0.8"/>
    <line x1="79" y1="77" x2="88" y2="86" stroke-width="0.8"/>
    <line x1="88" y1="26" x2="79" y2="35" stroke-width="0.8"/>
    <line x1="37" y1="77" x2="28" y2="86" stroke-width="0.8"/>
    <!-- Orbiting lunar phase discs -->
    <circle cx="58" cy="24" r="3.5" fill="#EFE6CE" fill-opacity="0.35"/>
    <circle cx="90" cy="56" r="3.5" fill="#050507" stroke-width="0.9"/>
    <circle cx="58" cy="88" r="3.5" fill="#050507" stroke-width="0.9"/>
    <circle cx="26" cy="56" r="3.5" fill="#EFE6CE" fill-opacity="0.25"/>
  </g>
  <!-- Center-right ringed Saturn with woodcut hatching -->
  <g transform="translate(262 118) rotate(-22)" stroke="#EFE6CE" fill="none" opacity="0.26">
    <ellipse cx="0" cy="0" rx="54" ry="12" stroke-width="1.1"/>
    <ellipse cx="0" cy="0" rx="46" ry="8.5" stroke-width="0.7" stroke-dasharray="4 2"/>
    <circle cx="0" cy="0" r="22" fill="#050507" stroke-width="1.1"/>
    <path d="M-20,-8 Q0,-4 20,-8" stroke-width="0.7"/>
    <path d="M-22,0 Q0,4 22,0" stroke-width="0.8"/>
    <path d="M-19,9 Q0,13 19,9" stroke-width="0.7"/>
    <path d="M-54,0 A54,12 0 0,0 54,0" stroke-width="1.2"/>
  </g>
  <!-- Sacred geometry hexagram & circle in lower-left -->
  <g stroke="#D6C291" fill="none" opacity="0.20">
    <circle cx="72" cy="186" r="28" stroke-width="0.8"/>
    <polygon points="72,154 99,202 45,202" stroke-width="0.8"/>
    <polygon points="72,218 99,170 45,170" stroke-width="0.8"/>
    <circle cx="72" cy="186" r="10" stroke-width="0.8"/>
    <circle cx="72" cy="186" r="2" fill="#EFE6CE"/>
  </g>
  <!-- All-seeing alchemical eye at top-center -->
  <g stroke="#EFE6CE" fill="none" opacity="0.26">
    <path d="M164,34 Q180,22 196,34 Q180,46 164,34 Z" stroke-width="1"/>
    <circle cx="180" cy="34" r="4.5" stroke-width="0.9"/>
    <circle cx="180" cy="34" r="1.8" fill="#EFE6CE"/>
    <line x1="180" y1="16" x2="180" y2="21" stroke-width="0.8"/>
    <line x1="171" y1="19" x2="174" y2="24" stroke-width="0.7"/>
    <line x1="189" y1="19" x2="186" y2="24" stroke-width="0.7"/>
  </g>
  <!-- Constellation wireframes -->
  <path d="M132,74 L168,58 L206,84 L244,52 L292,66 L332,42" fill="none" stroke="#EFE6CE" stroke-width="0.7" stroke-opacity="0.22" stroke-dasharray="2.5 3"/>
  <path d="M126,184 L162,158 L204,174 L246,198 L302,176" fill="none" stroke="#D6C291" stroke-width="0.7" stroke-opacity="0.20" stroke-dasharray="2.5 3"/>
  <!-- Shooting comets -->
  <g stroke="#EFE6CE" opacity="0.34">
    <line x1="216" y1="36" x2="248" y2="18" stroke-width="1.2" stroke-linecap="round"/>
    <line x1="220" y1="38" x2="240" y2="27" stroke-width="0.6"/>
    <circle cx="215" cy="37" r="2" fill="#EFE6CE"/>
    <line x1="142" y1="126" x2="172" y2="108" stroke-width="1" stroke-linecap="round"/>
    <circle cx="141" cy="127" r="1.6" fill="#EFE6CE"/>
  </g>
  <!-- Engraved 4-point tarot stars & stippled starlight dust -->
  <path d="M168,52 L169.5,56.5 L174,58 L169.5,59.5 L168,64 L166.5,59.5 L162,58 L166.5,56.5 Z" fill="#EFE6CE" opacity="0.52"/>
  <path d="M324,36 L325.5,40.5 L330,42 L325.5,43.5 L324,48 L322.5,43.5 L318,42 L322.5,40.5 Z" fill="#EFE6CE" opacity="0.46"/>
  <path d="M204,168 L205.5,172.5 L210,174 L205.5,175.5 L204,180 L202.5,175.5 L198,174 L202.5,172.5 Z" fill="#D6C291" opacity="0.44"/>
  <circle cx="132" cy="74" r="1.4" fill="#EFE6CE" opacity="0.5"/>
  <circle cx="206" cy="84" r="1.3" fill="#EFE6CE" opacity="0.45"/>
  <circle cx="244" cy="52" r="1.5" fill="#EFE6CE" opacity="0.5"/>
  <circle cx="292" cy="66" r="1.2" fill="#D6C291" opacity="0.45"/>
  <circle cx="28" cy="124" r="1.2" fill="#EFE6CE" opacity="0.4"/>
  <circle cx="116" cy="142" r="1.1" fill="#EFE6CE" opacity="0.38"/>
  <circle cx="336" cy="158" r="1.3" fill="#EFE6CE" opacity="0.4"/>
  <circle cx="302" cy="176" r="1.4" fill="#D6C291" opacity="0.45"/>
  <circle cx="246" cy="198" r="1.2" fill="#EFE6CE" opacity="0.4"/>
  <circle cx="162" cy="158" r="1.2" fill="#EFE6CE" opacity="0.4"/>
  <circle cx="18" cy="212" r="1.1" fill="#D6C291" opacity="0.35"/>
  <circle cx="344" cy="214" r="1.2" fill="#EFE6CE" opacity="0.35"/>
</svg>`;

/** Fine bone-ivory occult hairline trim with lunar phases & centered diamond eye. */
export const SVG_CELESTIAL_HEADER_TRIM = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 360 14">
  <line x1="0" y1="2" x2="360" y2="2" stroke="#D6C291" stroke-width="1" stroke-opacity="0.72"/>
  <line x1="16" y1="4.5" x2="152" y2="4.5" stroke="#EFE6CE" stroke-width="0.6" stroke-opacity="0.38" stroke-dasharray="3 3"/>
  <line x1="208" y1="4.5" x2="344" y2="4.5" stroke="#EFE6CE" stroke-width="0.6" stroke-opacity="0.38" stroke-dasharray="3 3"/>
  <!-- Center sacred diamond + eye -->
  <polygon points="180,0.5 190,7 180,13.5 170,7" fill="#0A090D" stroke="#EFE6CE" stroke-width="1"/>
  <circle cx="180" cy="7" r="2" fill="#EFE6CE"/>
  <!-- Flanking crescents -->
  <path d="M116,3 A4,4 0 1,0 116,11 A3,3 0 1,1 116,3 Z" fill="#EFE6CE" opacity="0.8"/>
  <path d="M244,3 A4,4 0 1,1 244,11 A3,3 0 1,0 244,3 Z" fill="#EFE6CE" opacity="0.8"/>
  <circle cx="64" cy="4.5" r="1.3" fill="#D6C291"/>
  <circle cx="296" cy="4.5" r="1.3" fill="#D6C291"/>
</svg>`;

/** Tarot sacred-geometry double-hairline corner ornament (top-left). */
export const SVG_GOLD_CORNER_TL = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 36 36">
  <path d="M3,33 L3,3 L33,3" fill="none" stroke="#EFE6CE" stroke-width="1.3"/>
  <path d="M7,26 L7,7 L26,7" fill="none" stroke="#D6C291" stroke-width="0.8" stroke-opacity="0.75"/>
  <polygon points="11,7 14,11 11,15 8,11" fill="none" stroke="#EFE6CE" stroke-width="0.9"/>
  <circle cx="11" cy="11" r="1.4" fill="#EFE6CE"/>
  <circle cx="30" cy="3" r="1.4" fill="#EFE6CE"/>
  <circle cx="3" cy="30" r="1.4" fill="#EFE6CE"/>
</svg>`;

/** Tarot sacred-geometry double-hairline corner ornament (bottom-right). */
export const SVG_GOLD_CORNER_BR = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 36 36">
  <path d="M33,3 L33,33 L3,33" fill="none" stroke="#EFE6CE" stroke-width="1.3"/>
  <path d="M29,10 L29,29 L10,29" fill="none" stroke="#D6C291" stroke-width="0.8" stroke-opacity="0.75"/>
  <polygon points="25,21 28,25 25,29 22,25" fill="none" stroke="#EFE6CE" stroke-width="0.9"/>
  <circle cx="25" cy="25" r="1.4" fill="#EFE6CE"/>
  <circle cx="6" cy="33" r="1.4" fill="#EFE6CE"/>
  <circle cx="33" cy="6" r="1.4" fill="#EFE6CE"/>
</svg>`;

/** Woodcut solar-eclipse & lunar-ring medallion for Celestial featured/self cards. */
export const SVG_CRESCENT_MEDALLION = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32">
  <circle cx="16" cy="16" r="14" fill="#09080C" stroke="#EFE6CE" stroke-width="1.3"/>
  <circle cx="16" cy="16" r="11" fill="none" stroke="#D6C291" stroke-width="0.7" stroke-dasharray="2 2"/>
  <line x1="16" y1="3" x2="16" y2="7" stroke="#EFE6CE" stroke-width="1"/>
  <line x1="16" y1="25" x2="16" y2="29" stroke="#EFE6CE" stroke-width="1"/>
  <line x1="3" y1="16" x2="7" y2="16" stroke="#EFE6CE" stroke-width="1"/>
  <line x1="25" y1="16" x2="29" y2="16" stroke="#EFE6CE" stroke-width="1"/>
  <circle cx="16" cy="16" r="6.5" fill="#EFE6CE"/>
  <circle cx="18.2" cy="15.2" r="5.2" fill="#09080C"/>
  <circle cx="11.5" cy="16" r="1.1" fill="#09080C"/>
</svg>`;

/** Sacred-geometry hexagram compass medallion for Celestial goal cards. */
export const SVG_NORTH_STAR = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32">
  <circle cx="16" cy="16" r="14" fill="#09080C" stroke="#EFE6CE" stroke-width="1.3"/>
  <polygon points="16,4.5 26,21.5 6,21.5" fill="none" stroke="#D6C291" stroke-width="1"/>
  <polygon points="16,27.5 26,10.5 6,10.5" fill="none" stroke="#D6C291" stroke-width="1"/>
  <circle cx="16" cy="16" r="3.5" fill="#EFE6CE"/>
  <circle cx="16" cy="16" r="1.4" fill="#09080C"/>
</svg>`;

/** Engraved 8-ray tarot star bullet for Celestial section headers. */
export const SVG_GOLD_SPARKLE = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 20 20">
  <path d="M10,1 L11.4,8.6 L19,10 L11.4,11.4 L10,19 L8.6,11.4 L1,10 L8.6,8.6 Z" fill="#EFE6CE"/>
  <line x1="4.5" y1="4.5" x2="15.5" y2="15.5" stroke="#D6C291" stroke-width="0.9"/>
  <line x1="15.5" y1="4.5" x2="4.5" y2="15.5" stroke="#D6C291" stroke-width="0.9"/>
  <circle cx="10" cy="10" r="1.8" fill="#09080C"/>
</svg>`;

/** Lunar-phase & sacred diamond hairline divider for Celestial section headers. */
export const SVG_CELESTIAL_DIVIDER = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 8">
  <line x1="2" y1="4" x2="46" y2="4" stroke="#D6C291" stroke-width="0.9" stroke-opacity="0.72"/>
  <path d="M51,1.5 A2.5,2.5 0 1,0 51,6.5 A1.8,1.8 0 1,1 51,1.5 Z" fill="#EFE6CE"/>
  <polygon points="60,1 63.5,4 60,7 56.5,4" fill="none" stroke="#EFE6CE" stroke-width="1"/>
  <path d="M69,1.5 A2.5,2.5 0 1,1 69,6.5 A1.8,1.8 0 1,0 69,1.5 Z" fill="#EFE6CE"/>
  <line x1="74" y1="4" x2="118" y2="4" stroke="#D6C291" stroke-width="0.9" stroke-opacity="0.72"/>
  <circle cx="3" cy="4" r="1.1" fill="#EFE6CE"/>
  <circle cx="117" cy="4" r="1.1" fill="#EFE6CE"/>
</svg>`;

/* ============================================================================
 * 2. RETRO PC-98 PIXEL ('pixel') — 16-Bit Noir Rainy-Night Cyberpunk City
 * ========================================================================== */

/** 16-bit PC-98 night skyscraper skyline with sodium-amber windows, overpass & CRT scanlines. */
export const SVG_PIXEL_BG_CLOUDS = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 360 220">
  <!-- Distant dark-olive skyscraper silhouettes -->
  <rect x="8" y="42" width="44" height="178" fill="#131B18"/>
  <rect x="60" y="20" width="54" height="200" fill="#16201C"/>
  <rect x="122" y="64" width="48" height="156" fill="#121917"/>
  <rect x="180" y="14" width="60" height="206" fill="#18231F"/>
  <rect x="248" y="48" width="50" height="172" fill="#141C19"/>
  <rect x="306" y="26" width="48" height="194" fill="#1A2622"/>
  <!-- Lit sodium-amber skyscraper window grids -->
  <g fill="#E8D494" opacity="0.42">
    <rect x="16" y="54" width="6" height="4"/>
    <rect x="28" y="54" width="6" height="4"/>
    <rect x="16" y="66" width="6" height="4"/>
    <rect x="40" y="66" width="6" height="4"/>
    <rect x="28" y="82" width="6" height="4"/>
    <rect x="70" y="32" width="8" height="4"/>
    <rect x="86" y="32" width="8" height="4"/>
    <rect x="70" y="44" width="8" height="4"/>
    <rect x="98" y="44" width="8" height="4"/>
    <rect x="86" y="56" width="8" height="4"/>
    <rect x="70" y="72" width="8" height="4"/>
    <rect x="98" y="72" width="8" height="4"/>
    <rect x="190" y="28" width="8" height="4"/>
    <rect x="206" y="28" width="8" height="4"/>
    <rect x="222" y="28" width="8" height="4"/>
    <rect x="190" y="42" width="8" height="4"/>
    <rect x="222" y="42" width="8" height="4"/>
    <rect x="206" y="56" width="8" height="4"/>
    <rect x="190" y="70" width="8" height="4"/>
    <rect x="222" y="70" width="8" height="4"/>
    <rect x="258" y="62" width="6" height="4"/>
    <rect x="274" y="62" width="6" height="4"/>
    <rect x="258" y="78" width="6" height="4"/>
    <rect x="316" y="40" width="8" height="4"/>
    <rect x="332" y="40" width="8" height="4"/>
    <rect x="316" y="56" width="8" height="4"/>
    <rect x="332" y="72" width="8" height="4"/>
  </g>
  <!-- Cool CRT phosphor-cyan accent windows -->
  <g fill="#7FA89E" opacity="0.30">
    <rect x="132" y="76" width="8" height="4"/>
    <rect x="148" y="88" width="8" height="4"/>
    <rect x="132" y="102" width="8" height="4"/>
    <rect x="274" y="92" width="6" height="4"/>
    <rect x="332" y="88" width="8" height="4"/>
  </g>
  <!-- Elevated monorail / overpass steel girder -->
  <polygon points="0,164 360,118 360,130 0,176" fill="#222E29" opacity="0.72"/>
  <polygon points="0,164 360,118 360,121 0,167" fill="#53675E" opacity="0.55"/>
  <!-- Muted rust-red neon street signboard -->
  <rect x="236" y="100" width="54" height="16" fill="#7D332D" opacity="0.65"/>
  <rect x="238" y="102" width="50" height="12" fill="#C85A50" opacity="0.45"/>
  <rect x="244" y="106" width="12" height="4" fill="#F5E6B8" opacity="0.6"/>
  <rect x="262" y="106" width="18" height="4" fill="#F5E6B8" opacity="0.6"/>
  <!-- Subtle horizontal CRT scanlines -->
  <g fill="#000000" opacity="0.22">
    <rect x="0" y="12" width="360" height="2"/>
    <rect x="0" y="28" width="360" height="2"/>
    <rect x="0" y="44" width="360" height="2"/>
    <rect x="0" y="60" width="360" height="2"/>
    <rect x="0" y="76" width="360" height="2"/>
    <rect x="0" y="92" width="360" height="2"/>
    <rect x="0" y="108" width="360" height="2"/>
    <rect x="0" y="124" width="360" height="2"/>
    <rect x="0" y="140" width="360" height="2"/>
    <rect x="0" y="156" width="360" height="2"/>
    <rect x="0" y="172" width="360" height="2"/>
    <rect x="0" y="188" width="360" height="2"/>
    <rect x="0" y="204" width="360" height="2"/>
  </g>
</svg>`;

/** PC-98 metallic console trim with dithered steel, rust-red & sodium-amber LEDs. */
export const SVG_PIXEL_CHECKER_TRIM = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 360 8">
  <rect x="0" y="0" width="360" height="2" fill="#53675E"/>
  <rect x="0" y="2" width="360" height="4" fill="#0B0F0E"/>
  <rect x="0" y="6" width="360" height="2" fill="#2A3832"/>
  <!-- Alternating sodium-amber & rust-red pixel status ticks -->
  <rect x="8" y="2" width="12" height="4" fill="#C85A50"/>
  <rect x="24" y="2" width="12" height="4" fill="#E8D494"/>
  <rect x="40" y="2" width="8" height="4" fill="#6EB88E"/>
  <rect x="84" y="3" width="18" height="2" fill="#4D6057"/>
  <rect x="114" y="3" width="18" height="2" fill="#4D6057"/>
  <rect x="144" y="3" width="72" height="2" fill="#E8D494" opacity="0.75"/>
  <rect x="228" y="3" width="18" height="2" fill="#4D6057"/>
  <rect x="258" y="3" width="18" height="2" fill="#4D6057"/>
  <rect x="312" y="2" width="8" height="4" fill="#6EB88E"/>
  <rect x="324" y="2" width="12" height="4" fill="#E8D494"/>
  <rect x="340" y="2" width="12" height="4" fill="#C85A50"/>
</svg>`;

/** Beveled 16-bit PC-98 steel corner bracket (top-left). */
export const SVG_PIXEL_CORNER_TL = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 20 20">
  <rect x="0" y="0" width="16" height="3" fill="#6F867B"/>
  <rect x="0" y="3" width="3" height="13" fill="#6F867B"/>
  <rect x="3" y="3" width="4" height="4" fill="#C85A50"/>
  <rect x="4" y="4" width="2" height="2" fill="#E8D494"/>
</svg>`;

/** Beveled 16-bit PC-98 steel corner bracket (bottom-right). */
export const SVG_PIXEL_CORNER_BR = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 20 20">
  <rect x="4" y="17" width="16" height="3" fill="#6F867B"/>
  <rect x="17" y="4" width="3" height="13" fill="#6F867B"/>
  <rect x="13" y="13" width="4" height="4" fill="#6EB88E"/>
  <rect x="14" y="14" width="2" height="2" fill="#E8D494"/>
</svg>`;

/** PC-98 rust-red & sodium-amber dithered pixel heart. */
export const SVG_PIXEL_HEART = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 18 16">
  <rect x="2" y="0" width="5" height="2" fill="#0B0F0E"/>
  <rect x="11" y="0" width="5" height="2" fill="#0B0F0E"/>
  <rect x="0" y="2" width="2" height="6" fill="#0B0F0E"/>
  <rect x="16" y="2" width="2" height="6" fill="#0B0F0E"/>
  <rect x="7" y="2" width="4" height="2" fill="#0B0F0E"/>
  <rect x="2" y="8" width="2" height="2" fill="#0B0F0E"/>
  <rect x="14" y="8" width="2" height="2" fill="#0B0F0E"/>
  <rect x="4" y="10" width="2" height="2" fill="#0B0F0E"/>
  <rect x="12" y="10" width="2" height="2" fill="#0B0F0E"/>
  <rect x="6" y="12" width="2" height="2" fill="#0B0F0E"/>
  <rect x="10" y="12" width="2" height="2" fill="#0B0F0E"/>
  <rect x="8" y="14" width="2" height="2" fill="#0B0F0E"/>
  <rect x="2" y="2" width="5" height="6" fill="#C85A50"/>
  <rect x="11" y="2" width="5" height="6" fill="#C85A50"/>
  <rect x="7" y="4" width="4" height="4" fill="#C85A50"/>
  <rect x="4" y="8" width="10" height="2" fill="#A64139"/>
  <rect x="6" y="10" width="6" height="2" fill="#A64139"/>
  <rect x="8" y="12" width="2" height="2" fill="#7D332D"/>
  <rect x="3" y="3" width="2" height="2" fill="#F5E6B8"/>
</svg>`;

/** PC-98 sodium-amber pixel beacon star. */
export const SVG_PIXEL_STAR = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 18 18">
  <rect x="7" y="0" width="4" height="2" fill="#0B0F0E"/>
  <rect x="5" y="2" width="2" height="4" fill="#0B0F0E"/>
  <rect x="11" y="2" width="2" height="4" fill="#0B0F0E"/>
  <rect x="0" y="6" width="5" height="2" fill="#0B0F0E"/>
  <rect x="13" y="6" width="5" height="2" fill="#0B0F0E"/>
  <rect x="2" y="8" width="2" height="2" fill="#0B0F0E"/>
  <rect x="14" y="8" width="2" height="2" fill="#0B0F0E"/>
  <rect x="4" y="10" width="2" height="4" fill="#0B0F0E"/>
  <rect x="12" y="10" width="2" height="4" fill="#0B0F0E"/>
  <rect x="2" y="14" width="4" height="2" fill="#0B0F0E"/>
  <rect x="12" y="14" width="4" height="2" fill="#0B0F0E"/>
  <rect x="6" y="12" width="6" height="2" fill="#0B0F0E"/>
  <rect x="7" y="2" width="4" height="10" fill="#E8D494"/>
  <rect x="4" y="8" width="10" height="2" fill="#E8D494"/>
  <rect x="6" y="10" width="6" height="2" fill="#C4AD68"/>
  <rect x="4" y="12" width="2" height="2" fill="#C4AD68"/>
  <rect x="12" y="12" width="2" height="2" fill="#C4AD68"/>
  <rect x="7" y="4" width="2" height="2" fill="#FFF9E0"/>
</svg>`;

/** PC-98 phosphor-green & sodium-amber pixel trophy. */
export const SVG_PIXEL_TROPHY = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 18 18">
  <rect x="3" y="1" width="12" height="2" fill="#0B0F0E"/>
  <rect x="1" y="3" width="2" height="5" fill="#0B0F0E"/>
  <rect x="15" y="3" width="2" height="5" fill="#0B0F0E"/>
  <rect x="3" y="3" width="12" height="7" fill="#E8D494"/>
  <rect x="5" y="4" width="2" height="4" fill="#FFF9E0"/>
  <rect x="5" y="10" width="8" height="2" fill="#0B0F0E"/>
  <rect x="7" y="12" width="4" height="2" fill="#C4AD68"/>
  <rect x="4" y="14" width="10" height="3" fill="#0B0F0E"/>
  <rect x="5" y="15" width="8" height="1" fill="#6EB88E"/>
</svg>`;

/** PC-98 sodium-amber terminal cursor arrow. */
export const SVG_PIXEL_ARROW = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 14 14">
  <rect x="2" y="1" width="3" height="12" fill="#E8D494"/>
  <rect x="5" y="3" width="3" height="8" fill="#E8D494"/>
  <rect x="8" y="5" width="3" height="4" fill="#C85A50"/>
  <rect x="11" y="6" width="2" height="2" fill="#FFF9E0"/>
</svg>`;

/** PC-98 CRT phosphor-green & amber pixel pip. */
export const SVG_PIXEL_DIAMOND = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 14 14">
  <rect x="5" y="1" width="4" height="12" fill="#6EB88E"/>
  <rect x="1" y="5" width="12" height="4" fill="#6EB88E"/>
  <rect x="3" y="3" width="8" height="8" fill="#6EB88E"/>
  <rect x="5" y="5" width="4" height="4" fill="#E8D494"/>
</svg>`;

/** PC-98 dithered steel, amber & rust-red pixel rule. */
export const SVG_PIXEL_RULE = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 4">
  <rect x="0" y="0" width="10" height="3" fill="#53675E"/>
  <rect x="14" y="0" width="10" height="3" fill="#6EB88E"/>
  <rect x="28" y="0" width="10" height="3" fill="#E8D494"/>
  <rect x="42" y="0" width="10" height="3" fill="#C85A50"/>
  <rect x="56" y="0" width="10" height="3" fill="#53675E"/>
  <rect x="70" y="0" width="10" height="3" fill="#6EB88E"/>
  <rect x="84" y="0" width="10" height="3" fill="#E8D494"/>
  <rect x="98" y="0" width="10" height="3" fill="#C85A50"/>
</svg>`;

/* ============================================================================
 * 3. CATHEDRAL STAINED GLASS ('stained') — Gothic Lead-Came & Jewel Tones
 * ========================================================================== */

/** Backlit gothic cathedral rose-window & flanking lancet stained-glass backdrop. */
export const SVG_STAINED_BG = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 360 240">
  <!-- Subtle backlit central rose window behind top area -->
  <g opacity="0.26">
    <circle cx="180" cy="72" r="64" fill="#16286B" stroke="#07070B" stroke-width="4"/>
    <!-- Alternating ruby & sapphire petals -->
    <polygon points="180,72 166,14 194,14" fill="#D92B3A" stroke="#07070B" stroke-width="2.5"/>
    <polygon points="180,72 166,130 194,130" fill="#D92B3A" stroke="#07070B" stroke-width="2.5"/>
    <polygon points="180,72 122,58 122,86" fill="#1E5FD6" stroke="#07070B" stroke-width="2.5"/>
    <polygon points="180,72 238,58 238,86" fill="#1E5FD6" stroke="#07070B" stroke-width="2.5"/>
    <polygon points="180,72 132,26 154,18" fill="#F2B830" stroke="#07070B" stroke-width="2.5"/>
    <polygon points="180,72 228,26 206,18" fill="#F2B830" stroke="#07070B" stroke-width="2.5"/>
    <polygon points="180,72 132,118 154,126" fill="#1E9B5B" stroke="#07070B" stroke-width="2.5"/>
    <polygon points="180,72 228,118 206,126" fill="#1E9B5B" stroke="#07070B" stroke-width="2.5"/>
    <circle cx="180" cy="72" r="18" fill="#F2B830" stroke="#07070B" stroke-width="3"/>
    <circle cx="180" cy="72" r="8" fill="#D92B3A" stroke="#07070B" stroke-width="2"/>
  </g>
  <!-- Left gothic lancet stained-glass margin -->
  <g opacity="0.34" stroke="#07070B" stroke-width="2.5">
    <path d="M0,24 Q18,8 34,24 L34,240 L0,240 Z" fill="#1E5FD6"/>
    <rect x="0" y="34" width="17" height="32" fill="#D92B3A"/>
    <rect x="17" y="34" width="17" height="32" fill="#1E5FD6"/>
    <rect x="0" y="66" width="17" height="34" fill="#F2B830"/>
    <rect x="17" y="66" width="17" height="34" fill="#1E9B5B"/>
    <rect x="0" y="100" width="17" height="36" fill="#1E5FD6"/>
    <rect x="17" y="100" width="17" height="36" fill="#D92B3A"/>
    <rect x="0" y="136" width="17" height="34" fill="#1E9B5B"/>
    <rect x="17" y="136" width="17" height="34" fill="#F2B830"/>
    <rect x="0" y="170" width="17" height="36" fill="#D92B3A"/>
    <rect x="17" y="170" width="17" height="36" fill="#1E5FD6"/>
    <rect x="0" y="206" width="34" height="34" fill="#16286B"/>
  </g>
  <!-- Right gothic lancet stained-glass margin -->
  <g opacity="0.34" stroke="#07070B" stroke-width="2.5">
    <path d="M326,24 Q342,8 360,24 L360,240 L326,240 Z" fill="#1E5FD6"/>
    <rect x="326" y="34" width="17" height="32" fill="#1E5FD6"/>
    <rect x="343" y="34" width="17" height="32" fill="#D92B3A"/>
    <rect x="326" y="66" width="17" height="34" fill="#1E9B5B"/>
    <rect x="343" y="66" width="17" height="34" fill="#F2B830"/>
    <rect x="326" y="100" width="17" height="36" fill="#D92B3A"/>
    <rect x="343" y="100" width="17" height="36" fill="#1E5FD6"/>
    <rect x="326" y="136" width="17" height="34" fill="#F2B830"/>
    <rect x="343" y="136" width="17" height="34" fill="#1E9B5B"/>
    <rect x="326" y="170" width="17" height="36" fill="#1E5FD6"/>
    <rect x="343" y="170" width="17" height="36" fill="#D92B3A"/>
    <rect x="326" y="206" width="34" height="34" fill="#16286B"/>
  </g>
</svg>`;

/** Horizontal leaded stained-glass border strip beneath the Stained Glass header. */
export const SVG_STAINED_HEADER_TRIM = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 360 12">
  <rect x="0" y="0" width="360" height="12" fill="#07070B"/>
  <!-- Alternating Chartres jewel glass panes separated by thick black lead came -->
  <rect x="2" y="2" width="26" height="8" fill="#1E5FD6"/>
  <rect x="31" y="2" width="26" height="8" fill="#D92B3A"/>
  <rect x="60" y="2" width="26" height="8" fill="#F2B830"/>
  <rect x="89" y="2" width="26" height="8" fill="#1E9B5B"/>
  <rect x="118" y="2" width="26" height="8" fill="#1E5FD6"/>
  <rect x="147" y="2" width="22" height="8" fill="#D92B3A"/>
  <!-- Center backlit amber-gold rose jewel -->
  <polygon points="180,0.5 190,6 180,11.5 170,6" fill="#F2B830" stroke="#07070B" stroke-width="2"/>
  <circle cx="180" cy="6" r="2.2" fill="#D92B3A"/>
  <rect x="191" y="2" width="22" height="8" fill="#D92B3A"/>
  <rect x="216" y="2" width="26" height="8" fill="#1E5FD6"/>
  <rect x="245" y="2" width="26" height="8" fill="#1E9B5B"/>
  <rect x="274" y="2" width="26" height="8" fill="#F2B830"/>
  <rect x="303" y="2" width="26" height="8" fill="#D92B3A"/>
  <rect x="332" y="2" width="26" height="8" fill="#1E5FD6"/>
</svg>`;

/** Leaded stained-glass mosaic corner (top-left) with ruby, sapphire & amber panes. */
export const SVG_STAINED_CORNER_TL = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32">
  <polygon points="0,0 30,0 18,12 0,12" fill="#1E5FD6" stroke="#07070B" stroke-width="2.4"/>
  <polygon points="0,12 12,12 12,18 0,30" fill="#D92B3A" stroke="#07070B" stroke-width="2.4"/>
  <polygon points="0,0 13,0 13,13 0,13" fill="#F2B830" stroke="#07070B" stroke-width="2.4"/>
  <circle cx="6.5" cy="6.5" r="2.5" fill="#1E9B5B" stroke="#07070B" stroke-width="1.4"/>
</svg>`;

/** Leaded stained-glass mosaic corner (bottom-right) with emerald, ruby & amber panes. */
export const SVG_STAINED_CORNER_BR = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32">
  <polygon points="32,32 2,32 14,20 32,20" fill="#1E9B5B" stroke="#07070B" stroke-width="2.4"/>
  <polygon points="32,20 20,20 20,14 32,2" fill="#1E5FD6" stroke="#07070B" stroke-width="2.4"/>
  <polygon points="32,32 19,32 19,19 32,19" fill="#D92B3A" stroke="#07070B" stroke-width="2.4"/>
  <circle cx="25.5" cy="25.5" r="2.5" fill="#F2B830" stroke="#07070B" stroke-width="1.4"/>
</svg>`;

/** Gothic circular rose-window medallion for Stained Glass featured/self cards. */
export const SVG_STAINED_ROSE = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32">
  <circle cx="16" cy="16" r="14.5" fill="#07070B"/>
  <circle cx="16" cy="16" r="12.5" fill="#1E5FD6"/>
  <polygon points="16,4 19.5,12.5 28,16 19.5,19.5 16,28 12.5,19.5 4,16 12.5,12.5" fill="#D92B3A" stroke="#07070B" stroke-width="1.8"/>
  <circle cx="16" cy="16" r="5" fill="#F2B830" stroke="#07070B" stroke-width="1.8"/>
  <circle cx="16" cy="16" r="1.8" fill="#1E9B5B"/>
</svg>`;

/** Leaded cathedral crown/chalice medallion for Stained Glass goal cards. */
export const SVG_STAINED_CROWN = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32">
  <circle cx="16" cy="16" r="14.5" fill="#07070B"/>
  <circle cx="16" cy="16" r="12.5" fill="#1E9B5B"/>
  <polygon points="8,21 10,11 16,15 22,11 24,21" fill="#F2B830" stroke="#07070B" stroke-width="1.8"/>
  <circle cx="16" cy="10" r="2.2" fill="#D92B3A" stroke="#07070B" stroke-width="1.4"/>
</svg>`;

/** Leaded jewel-diamond bullet for Stained Glass section headers. */
export const SVG_STAINED_GEM = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 20 20">
  <polygon points="10,1 19,10 10,19 1,10" fill="#F2B830" stroke="#07070B" stroke-width="2"/>
  <polygon points="10,5 15,10 10,15 5,10" fill="#D92B3A" stroke="#07070B" stroke-width="1.4"/>
</svg>`;

/** Leaded stained-glass mosaic rule for Stained Glass section headers. */
export const SVG_STAINED_DIVIDER = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 7">
  <rect x="0" y="0" width="120" height="7" fill="#07070B"/>
  <rect x="2" y="1.5" width="26" height="4" fill="#1E5FD6"/>
  <rect x="31" y="1.5" width="26" height="4" fill="#D92B3A"/>
  <rect x="60" y="1.5" width="28" height="4" fill="#F2B830"/>
  <rect x="91" y="1.5" width="27" height="4" fill="#1E9B5B"/>
</svg>`;
