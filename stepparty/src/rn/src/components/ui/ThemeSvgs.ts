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

/** Full-width esoteric astronomy engraving backdrop (ringed Saturn, radiant sun-moon, hexagram, constellations). */
export const SVG_CELESTIAL_SKY = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 360 260">
  <!-- Upper-left radiant woodcut sun & lunar-phase ring -->
  <g stroke="#F5E9CE" fill="none" opacity="0.56">
    <circle cx="58" cy="58" r="22" stroke-width="1.2"/>
    <circle cx="58" cy="58" r="16" stroke-width="0.7" stroke-dasharray="2 2"/>
    <circle cx="58" cy="58" r="34" stroke-width="0.7" stroke-dasharray="1.5 3"/>
    <!-- 16 alternating woodcut sun rays -->
    <line x1="58" y1="10" x2="58" y2="26" stroke-width="1.1"/>
    <line x1="58" y1="90" x2="58" y2="106" stroke-width="1.1"/>
    <line x1="10" y1="58" x2="26" y2="58" stroke-width="1.1"/>
    <line x1="90" y1="58" x2="106" y2="58" stroke-width="1.1"/>
    <line x1="24" y1="24" x2="36" y2="36" stroke-width="1"/>
    <line x1="80" y1="80" x2="92" y2="92" stroke-width="1"/>
    <line x1="92" y1="24" x2="80" y2="36" stroke-width="1"/>
    <line x1="36" y1="80" x2="24" y2="92" stroke-width="1"/>
    <line x1="40" y1="15" x2="46" y2="28" stroke-width="0.7"/>
    <line x1="76" y1="15" x2="70" y2="28" stroke-width="0.7"/>
    <line x1="40" y1="101" x2="46" y2="88" stroke-width="0.7"/>
    <line x1="76" y1="101" x2="70" y2="88" stroke-width="0.7"/>
    <!-- Orbiting lunar phase discs -->
    <circle cx="58" cy="24" r="4.2" fill="#F5E9CE" fill-opacity="0.55"/>
    <circle cx="92" cy="58" r="4.2" fill="#050507" stroke-width="1.1"/>
    <path d="M92,53.8 A4.2,4.2 0 0,1 92,62.2 Z" fill="#F5E9CE" fill-opacity="0.65"/>
    <circle cx="58" cy="92" r="4.2" fill="#050507" stroke-width="1.1"/>
    <circle cx="24" cy="58" r="4.2" fill="#050507" stroke-width="1.1"/>
    <path d="M24,53.8 A4.2,4.2 0 0,0 24,62.2 Z" fill="#F5E9CE" fill-opacity="0.65"/>
  </g>
  <!-- Center-right ringed Saturn with woodcut hatching -->
  <g transform="translate(268 124) rotate(-22)" stroke="#F5E9CE" fill="none" opacity="0.54">
    <ellipse cx="0" cy="0" rx="58" ry="13" stroke-width="1.3"/>
    <ellipse cx="0" cy="0" rx="50" ry="9.5" stroke-width="0.8" stroke-dasharray="4 2"/>
    <ellipse cx="0" cy="0" rx="42" ry="6.5" stroke-width="0.6"/>
    <circle cx="0" cy="0" r="23" fill="#050507" stroke-width="1.3"/>
    <path d="M-21,-10 Q0,-5 21,-10" stroke-width="0.8"/>
    <path d="M-23,-2 Q0,3 23,-2" stroke-width="0.9"/>
    <path d="M-22,6 Q0,11 22,6" stroke-width="0.8"/>
    <path d="M-16,14 Q0,17 16,14" stroke-width="0.7"/>
    <path d="M-58,0 A58,13 0 0,0 58,0" stroke-width="1.4"/>
  </g>
  <!-- Sacred geometry hexagram & circle in lower-left -->
  <g stroke="#E5CF9A" fill="none" opacity="0.46">
    <circle cx="68" cy="198" r="32" stroke-width="1"/>
    <circle cx="68" cy="198" r="27" stroke-width="0.6" stroke-dasharray="2 2"/>
    <polygon points="68,162 99,216 37,216" stroke-width="1"/>
    <polygon points="68,234 99,180 37,180" stroke-width="1"/>
    <circle cx="68" cy="198" r="11" stroke-width="1"/>
    <circle cx="68" cy="198" r="2.6" fill="#F5E9CE"/>
  </g>
  <!-- All-seeing alchemical eye at top-center -->
  <g stroke="#F5E9CE" fill="none" opacity="0.52">
    <path d="M160,34 Q180,20 200,34 Q180,48 160,34 Z" stroke-width="1.2"/>
    <circle cx="180" cy="34" r="5" stroke-width="1"/>
    <circle cx="180" cy="34" r="2.2" fill="#F5E9CE"/>
    <line x1="180" y1="12" x2="180" y2="19" stroke-width="1"/>
    <line x1="168" y1="15" x2="172" y2="22" stroke-width="0.8"/>
    <line x1="192" y1="15" x2="188" y2="22" stroke-width="0.8"/>
    <line x1="159" y1="22" x2="164" y2="26" stroke-width="0.7"/>
    <line x1="201" y1="22" x2="196" y2="26" stroke-width="0.7"/>
  </g>
  <!-- Constellation wireframes -->
  <path d="M126,76 L168,58 L206,86 L246,50 L296,64 L336,40" fill="none" stroke="#F5E9CE" stroke-width="0.8" stroke-opacity="0.44" stroke-dasharray="2.5 2.5"/>
  <path d="M124,192 L162,164 L204,182 L248,208 L306,184 L340,214" fill="none" stroke="#E5CF9A" stroke-width="0.8" stroke-opacity="0.42" stroke-dasharray="2.5 2.5"/>
  <!-- Shooting comets with engraved tails -->
  <g stroke="#F5E9CE" opacity="0.58">
    <line x1="214" y1="38" x2="254" y2="14" stroke-width="1.4" stroke-linecap="round"/>
    <line x1="219" y1="40" x2="246" y2="24" stroke-width="0.8"/>
    <circle cx="213" cy="39" r="2.4" fill="#F5E9CE"/>
    <line x1="138" y1="132" x2="174" y2="110" stroke-width="1.2" stroke-linecap="round"/>
    <line x1="143" y1="134" x2="166" y2="120" stroke-width="0.7"/>
    <circle cx="137" cy="133" r="2" fill="#F5E9CE"/>
  </g>
  <!-- Engraved 4-point tarot stars & stippled starlight dust -->
  <path d="M168,50 L170,56 L176,58 L170,60 L168,66 L166,60 L160,58 L166,56 Z" fill="#F5E9CE" opacity="0.76"/>
  <path d="M324,32 L326,38 L332,40 L326,42 L324,48 L322,42 L316,40 L322,38 Z" fill="#F5E9CE" opacity="0.72"/>
  <path d="M204,174 L206,180 L212,182 L206,184 L204,190 L202,184 L196,182 L202,180 Z" fill="#E5CF9A" opacity="0.68"/>
  <path d="M26,134 L27.5,138.5 L32,140 L27.5,141.5 L26,146 L24.5,141.5 L20,140 L24.5,138.5 Z" fill="#F5E9CE" opacity="0.65"/>
  <path d="M334,154 L335.5,158.5 L340,160 L335.5,161.5 L334,166 L332.5,161.5 L328,160 L332.5,158.5 Z" fill="#E5CF9A" opacity="0.65"/>
  <g fill="#F5E9CE" opacity="0.65">
    <circle cx="126" cy="76" r="1.6"/>
    <circle cx="206" cy="86" r="1.5"/>
    <circle cx="246" cy="50" r="1.7"/>
    <circle cx="296" cy="64" r="1.4"/>
    <circle cx="116" cy="146" r="1.3"/>
    <circle cx="306" cy="184" r="1.6"/>
    <circle cx="248" cy="208" r="1.4"/>
    <circle cx="162" cy="164" r="1.4"/>
    <circle cx="18" cy="222" r="1.3"/>
    <circle cx="344" cy="228" r="1.4"/>
    <circle cx="14" cy="18" r="1.2"/>
    <circle cx="112" cy="24" r="1.3"/>
    <circle cx="282" cy="22" r="1.4"/>
    <circle cx="348" cy="88" r="1.3"/>
    <circle cx="12" cy="176" r="1.2"/>
    <circle cx="186" cy="242" r="1.4"/>
    <circle cx="288" cy="244" r="1.3"/>
    <circle cx="96" cy="120" r="1.2"/>
  </g>
</svg>`;

/** Engraved tarot-plate interior watermark rendered inside Celestial cards. */
export const SVG_CELESTIAL_CARD_PLATE = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 320 140" preserveAspectRatio="none">
  <!-- Subtle inner tarot double-hairline frame -->
  <rect x="6" y="6" width="308" height="128" rx="4" fill="none" stroke="#EFE6CE" stroke-width="0.7" stroke-opacity="0.22"/>
  <!-- Faint etched celestial compass & ringed orbit on right side -->
  <g stroke="#EFE6CE" fill="none" opacity="0.14">
    <circle cx="268" cy="72" r="36" stroke-width="0.9"/>
    <circle cx="268" cy="72" r="28" stroke-width="0.6" stroke-dasharray="2 3"/>
    <ellipse cx="268" cy="72" rx="50" ry="13" transform="rotate(-18 268 72)" stroke-width="0.8"/>
    <line x1="268" y1="28" x2="268" y2="116" stroke-width="0.6"/>
    <line x1="224" y1="72" x2="312" y2="72" stroke-width="0.6"/>
    <polygon points="268,48 286,84 250,84" stroke-width="0.7"/>
    <polygon points="268,96 286,60 250,60" stroke-width="0.7"/>
  </g>
  <!-- Top-center tiny lunar-phase dots -->
  <g fill="#EFE6CE" opacity="0.28">
    <circle cx="146" cy="6" r="1.4"/>
    <circle cx="160" cy="6" r="2.1"/>
    <circle cx="174" cy="6" r="1.4"/>
  </g>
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
 * 2. UKIYO-E WOODBLOCK ('ukiyoe') — Edo Nishiki-e (Great Wave & Mount Fuji)
 * ========================================================================== */

/** Upper Edo washi sky: vermilion sun disc, golden suyarigasumi mist clouds & cranes. */
export const SVG_UKIYOE_BG_TOP = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 360 220">
  <!-- Vermilion Edo sun disc with subtle woodblock halo ring -->
  <circle cx="292" cy="74" r="36" fill="#C83E2B" fill-opacity="0.82"/>
  <circle cx="292" cy="74" r="42" fill="none" stroke="#C83E2B" stroke-width="1" stroke-opacity="0.30"/>
  <!-- Stylized golden-ochre suyarigasumi mist clouds (left) -->
  <path d="M-8,34 L128,34 C140,34 140,48 128,48 L78,48 C68,48 68,60 78,60 L152,60 C164,60 164,74 152,74 L-8,74 Z" fill="#E3C483" fill-opacity="0.46" stroke="#1A2636" stroke-width="1" stroke-opacity="0.34"/>
  <!-- Mist cloud band (right, gently crossing sun base) -->
  <path d="M214,96 L368,96 L368,128 L236,128 C224,128 224,114 236,114 L274,114 C284,114 284,104 274,104 L214,104 C204,104 204,96 214,96 Z" fill="#E3C483" fill-opacity="0.44" stroke="#1A2636" stroke-width="1" stroke-opacity="0.30"/>
  <!-- Subtle distant sumi-ink cranes in flight -->
  <g fill="none" stroke="#1A2636" stroke-width="1.35" stroke-linecap="round" stroke-opacity="0.48">
    <path d="M174,56 Q180,49 186,55 Q192,49 198,54"/>
    <path d="M206,42 Q211,37 216,41 Q221,37 226,41"/>
    <path d="M150,74 Q154,70 158,73 Q162,70 166,73"/>
  </g>
</svg>`;

/** Lower Edo woodblock panorama: snow-capped Mount Fuji & Hokusai Great Wave. */
export const SVG_UKIYOE_BG_WAVE = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 360 280">
  <!-- Soft golden horizon mist -->
  <rect x="0" y="76" width="360" height="44" fill="#E6CA8E" fill-opacity="0.28"/>
  <!-- Iconic snow-capped Mount Fuji in Prussian indigo -->
  <path d="M126,184 Q174,148 202,94 L220,94 Q248,148 298,184 Z" fill="#1C446E" fill-opacity="0.72" stroke="#1A2636" stroke-width="1.5" stroke-opacity="0.65"/>
  <!-- Fuji jagged woodblock snow cap -->
  <path d="M202,94 L220,94 L234,122 L224,117 L218,128 L211,116 L204,127 L197,118 L188,123 Z" fill="#FAF3E3" fill-opacity="0.92" stroke="#1A2636" stroke-width="1.1" stroke-opacity="0.55"/>
  <!-- Mid-ground rolling Prussian indigo swell -->
  <path d="M0,174 Q74,146 146,182 T304,174 Q334,166 360,178 L360,280 L0,280 Z" fill="#2B5D8C" fill-opacity="0.56" stroke="#1A2636" stroke-width="1.4" stroke-opacity="0.55"/>
  <!-- Sweeping Hokusai Great Wave body (left-to-center curl) -->
  <path d="M-10,280 L-10,136 C28,108 86,98 134,122 C164,136 184,162 174,186 C164,206 138,202 126,184 C118,172 126,158 140,160 C128,144 96,144 74,164 C52,184 56,222 96,236 C144,252 214,226 276,204 C314,190 342,192 368,204 L368,280 Z" fill="#163A5F" fill-opacity="0.78" stroke="#1A2636" stroke-width="1.8" stroke-opacity="0.75"/>
  <!-- Curved internal woodblock flow striations inside wave -->
  <g fill="none" stroke="#6FA0C7" stroke-width="1.4" stroke-opacity="0.52">
    <path d="M4,158 C46,124 102,118 144,142"/>
    <path d="M6,178 C42,148 92,142 128,162"/>
    <path d="M12,202 C48,174 74,186 88,214"/>
    <path d="M128,256 C188,258 248,230 356,222"/>
    <path d="M168,272 C230,268 286,246 358,242"/>
  </g>
  <!-- Iconic Hokusai white seafoam crest & claw spray -->
  <path d="M72,114 C96,102 126,106 146,120 C166,134 186,156 182,178 C178,192 164,196 156,186 C164,176 164,162 152,152 C142,144 128,142 118,146 C126,134 114,126 98,126 C86,126 78,122 72,114 Z" fill="#FAF3E3" fill-opacity="0.92" stroke="#1A2636" stroke-width="1.4" stroke-opacity="0.75"/>
  <!-- Stylized seafoam droplets -->
  <g fill="#FAF3E3" fill-opacity="0.92" stroke="#1A2636" stroke-width="0.9" stroke-opacity="0.65">
    <circle cx="158" cy="112" r="3.2"/>
    <circle cx="174" cy="126" r="2.6"/>
    <circle cx="188" cy="144" r="3"/>
    <circle cx="192" cy="166" r="2.2"/>
    <circle cx="144" cy="102" r="2"/>
  </g>
  <!-- Right foreground wave curl in deep pine-teal & indigo -->
  <path d="M224,280 C248,242 292,220 338,224 C350,225 360,228 368,234 L368,280 Z" fill="#235B59" fill-opacity="0.76" stroke="#1A2636" stroke-width="1.5" stroke-opacity="0.70"/>
  <path d="M238,266 C264,238 302,226 346,232" fill="none" stroke="#FAF3E3" stroke-width="2.2" stroke-linecap="round" stroke-opacity="0.82"/>
</svg>`;

/** Traditional Seigaiha (青海波) interlocking indigo wave trim for GlobalHeader. */
export const SVG_UKIYOE_HEADER_TRIM = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 360 12">
  <rect x="0" y="0" width="360" height="2" fill="#C83E2B"/>
  <g fill="#FAF2E1" stroke="#1A3B5D" stroke-width="1.3">
    <path d="M0,12 A15,10 0 0,1 30,12 M30,12 A15,10 0 0,1 60,12 M60,12 A15,10 0 0,1 90,12 M90,12 A15,10 0 0,1 120,12 M120,12 A15,10 0 0,1 150,12 M150,12 A15,10 0 0,1 180,12 M180,12 A15,10 0 0,1 210,12 M210,12 A15,10 0 0,1 240,12 M240,12 A15,10 0 0,1 270,12 M270,12 A15,10 0 0,1 300,12 M300,12 A15,10 0 0,1 330,12 M330,12 A15,10 0 0,1 360,12"/>
  </g>
  <g fill="none" stroke="#2F6494" stroke-width="1" stroke-opacity="0.75">
    <path d="M5,12 A10,6.5 0 0,1 25,12 M35,12 A10,6.5 0 0,1 55,12 M65,12 A10,6.5 0 0,1 85,12 M95,12 A10,6.5 0 0,1 115,12 M125,12 A10,6.5 0 0,1 145,12 M155,12 A10,6.5 0 0,1 175,12 M185,12 A10,6.5 0 0,1 205,12 M215,12 A10,6.5 0 0,1 235,12 M245,12 A10,6.5 0 0,1 265,12 M275,12 A10,6.5 0 0,1 295,12 M305,12 A10,6.5 0 0,1 325,12 M335,12 A10,6.5 0 0,1 355,12"/>
  </g>
</svg>`;

/** Fine woodblock print inner frame (版画枠) with subtle gold-ochre corner ticks. */
export const SVG_UKIYOE_CARD_FRAME = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 320 200" preserveAspectRatio="none">
  <rect x="4" y="4" width="312" height="192" fill="none" stroke="#1A3B5D" stroke-width="0.9" stroke-opacity="0.24"/>
  <rect x="7" y="7" width="306" height="186" fill="none" stroke="#C7932E" stroke-width="0.6" stroke-opacity="0.22"/>
</svg>`;

/** Edo woodblock corner fretwork (雷文 / Raimon, top-left). */
export const SVG_UKIYOE_CORNER_TL = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24">
  <path d="M2,18 L2,2 L18,2 M2,8 L8,8 L8,2" fill="none" stroke="#1A2636" stroke-width="1.8" stroke-linecap="square"/>
  <rect x="4" y="4" width="2.5" height="2.5" fill="#C83E2B"/>
</svg>`;

/** Edo woodblock corner fretwork (雷文 / Raimon, bottom-right). */
export const SVG_UKIYOE_CORNER_BR = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24">
  <path d="M22,6 L22,22 L6,22 M22,16 L16,16 L16,22" fill="none" stroke="#1A2636" stroke-width="1.8" stroke-linecap="square"/>
  <rect x="17.5" y="17.5" width="2.5" height="2.5" fill="#C83E2B"/>
</svg>`;

/** Authentic carved vermilion Hanko artist seal (落款印) for featured/self cards. */
export const SVG_UKIYOE_SEAL = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24">
  <rect x="2" y="2" width="20" height="20" rx="2.5" fill="#C83E2B" stroke="#8E2618" stroke-width="1.2"/>
  <rect x="4.5" y="4.5" width="15" height="15" rx="1" fill="none" stroke="#FAF3E3" stroke-width="1.1"/>
  <!-- Stylized seal-script strokes -->
  <path d="M8,8 L16,8 M12,8 L12,16.5 M8.5,12 L15.5,12 M8.5,16 L15.5,16" stroke="#FAF3E3" stroke-width="1.4" stroke-linecap="square"/>
</svg>`;

/** Edo gold-leaf folding fan (扇子) with vermilion sun dot for goal cards. */
export const SVG_UKIYOE_FAN = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24">
  <path d="M12,20 L2.5,9.5 A13.5,13.5 0 0,1 21.5,9.5 Z" fill="#E3B34C" stroke="#1A2636" stroke-width="1.4" stroke-linejoin="round"/>
  <circle cx="12" cy="10.5" r="3" fill="#C83E2B"/>
  <line x1="12" y1="20" x2="7.5" y2="7" stroke="#1A2636" stroke-width="0.8" stroke-opacity="0.45"/>
  <line x1="12" y1="20" x2="12" y2="5.5" stroke="#1A2636" stroke-width="0.8" stroke-opacity="0.45"/>
  <line x1="12" y1="20" x2="16.5" y2="7" stroke="#1A2636" stroke-width="0.8" stroke-opacity="0.45"/>
  <circle cx="12" cy="19.5" r="1.5" fill="#1A2636"/>
</svg>`;

/** Edo plum-blossom / vermilion crest emblem for SectionHeader. */
export const SVG_UKIYOE_CREST = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 16 16">
  <circle cx="8" cy="3.6" r="2.4" fill="#C83E2B" stroke="#1A2636" stroke-width="0.8"/>
  <circle cx="12.2" cy="6.7" r="2.4" fill="#C83E2B" stroke="#1A2636" stroke-width="0.8"/>
  <circle cx="10.6" cy="11.6" r="2.4" fill="#C83E2B" stroke="#1A2636" stroke-width="0.8"/>
  <circle cx="5.4" cy="11.6" r="2.4" fill="#C83E2B" stroke="#1A2636" stroke-width="0.8"/>
  <circle cx="3.8" cy="6.7" r="2.4" fill="#C83E2B" stroke="#1A2636" stroke-width="0.8"/>
  <circle cx="8" cy="8" r="2.2" fill="#E3B34C" stroke="#1A2636" stroke-width="0.8"/>
</svg>`;

/** Flowing Prussian-indigo sumi-ink wave rule with vermilion sun dot. */
export const SVG_UKIYOE_WAVE_DIVIDER = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 7">
  <path d="M2,4.5 Q16,1 30,4.5 T54,4.5" fill="none" stroke="#1A3B5D" stroke-width="1.4" stroke-linecap="round"/>
  <circle cx="60" cy="3.8" r="2.4" fill="#C83E2B"/>
  <path d="M66,4.5 Q80,1 94,4.5 T118,4.5" fill="none" stroke="#1A3B5D" stroke-width="1.4" stroke-linecap="round"/>
</svg>`;

/* ============================================================================
 * 3. CATHEDRAL STAINED GLASS ('stained') — Gothic Lead-Came & Jewel Tones
 * ========================================================================== */

/** Sunlit cathedral stained-glass rose-window & geometric mosaic backdrop. */
export const SVG_STAINED_BG = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 360 260">
  <!-- Soft backlit pastel-jewel geometric cathedral panes across entire sky -->
  <g stroke="#181B2C" stroke-width="2" stroke-opacity="0.35">
    <polygon points="0,0 120,0 90,70 0,54" fill="#3B82F6" fill-opacity="0.22"/>
    <polygon points="120,0 240,0 215,62 90,70" fill="#F59E0B" fill-opacity="0.22"/>
    <polygon points="240,0 360,0 360,56 215,62" fill="#EF4444" fill-opacity="0.20"/>
    <polygon points="0,54 90,70 68,148 0,132" fill="#EF4444" fill-opacity="0.20"/>
    <polygon points="90,70 215,62 242,144 68,148" fill="#FEF3C7" fill-opacity="0.32"/>
    <polygon points="215,62 360,56 360,138 242,144" fill="#10B981" fill-opacity="0.20"/>
    <polygon points="0,132 68,148 92,226 0,218" fill="#10B981" fill-opacity="0.22"/>
    <polygon points="68,148 242,144 218,224 92,226" fill="#60A5FA" fill-opacity="0.18"/>
    <polygon points="242,144 360,138 360,222 218,224" fill="#F59E0B" fill-opacity="0.22"/>
    <polygon points="0,218 92,226 112,260 0,260" fill="#F59E0B" fill-opacity="0.22"/>
    <polygon points="92,226 218,224 246,260 112,260" fill="#EF4444" fill-opacity="0.18"/>
    <polygon points="218,224 360,222 360,260 246,260" fill="#3B82F6" fill-opacity="0.22"/>
  </g>
  <!-- Radiant backlit cathedral rose window centered behind upper area -->
  <g opacity="0.38">
    <circle cx="180" cy="78" r="64" fill="#DBEAFE" stroke="#181B2C" stroke-width="3"/>
    <polygon points="180,78 166,18 194,18" fill="#E11D48" stroke="#181B2C" stroke-width="2"/>
    <polygon points="180,78 166,138 194,138" fill="#E11D48" stroke="#181B2C" stroke-width="2"/>
    <polygon points="180,78 120,64 120,92" fill="#2563EB" stroke="#181B2C" stroke-width="2"/>
    <polygon points="180,78 240,64 240,92" fill="#2563EB" stroke="#181B2C" stroke-width="2"/>
    <polygon points="180,78 132,32 154,22" fill="#F59E0B" stroke="#181B2C" stroke-width="2"/>
    <polygon points="180,78 228,32 206,22" fill="#F59E0B" stroke="#181B2C" stroke-width="2"/>
    <polygon points="180,78 132,124 154,134" fill="#10B981" stroke="#181B2C" stroke-width="2"/>
    <polygon points="180,78 228,124 206,134" fill="#10B981" stroke="#181B2C" stroke-width="2"/>
    <circle cx="180" cy="78" r="18" fill="#FBBF24" stroke="#181B2C" stroke-width="2.5"/>
    <circle cx="180" cy="78" r="8" fill="#E11D48" stroke="#181B2C" stroke-width="1.8"/>
  </g>
  <!-- Left & right leaded jewel lancet borders -->
  <g opacity="0.46" stroke="#181B2C" stroke-width="2">
    <rect x="0" y="0" width="14" height="44" fill="#2563EB"/>
    <rect x="0" y="44" width="14" height="44" fill="#E11D48"/>
    <rect x="0" y="88" width="14" height="44" fill="#F59E0B"/>
    <rect x="0" y="132" width="14" height="44" fill="#10B981"/>
    <rect x="0" y="176" width="14" height="44" fill="#2563EB"/>
    <rect x="0" y="220" width="14" height="40" fill="#E11D48"/>
    <rect x="346" y="0" width="14" height="44" fill="#E11D48"/>
    <rect x="346" y="44" width="14" height="44" fill="#2563EB"/>
    <rect x="346" y="88" width="14" height="44" fill="#10B981"/>
    <rect x="346" y="132" width="14" height="44" fill="#F59E0B"/>
    <rect x="346" y="176" width="14" height="44" fill="#E11D48"/>
    <rect x="346" y="220" width="14" height="40" fill="#2563EB"/>
  </g>
</svg>`;

/** Low-alpha sunlit leaded stained-glass facet texture rendered inside every Stained Glass card. */
export const SVG_STAINED_CARD_GLASS = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 320 160" preserveAspectRatio="none">
  <!-- Delicate pastel stained-glass polygonal panes with low alpha so text stays effortlessly crisp -->
  <g stroke="#181B2C" stroke-width="1.2" stroke-opacity="0.16">
    <polygon points="0,0 88,0 64,62 0,48" fill="#3B82F6" fill-opacity="0.13"/>
    <polygon points="88,0 184,0 164,54 64,62" fill="#F59E0B" fill-opacity="0.12"/>
    <polygon points="184,0 264,0 248,58 164,54" fill="#E11D48" fill-opacity="0.11"/>
    <polygon points="264,0 320,0 320,66 248,58" fill="#10B981" fill-opacity="0.13"/>
    <polygon points="0,48 64,62 84,116 0,108" fill="#E11D48" fill-opacity="0.10"/>
    <polygon points="64,62 164,54 192,112 84,116" fill="#FEF3C7" fill-opacity="0.18"/>
    <polygon points="164,54 248,58 232,118 192,112" fill="#60A5FA" fill-opacity="0.11"/>
    <polygon points="248,58 320,66 320,122 232,118" fill="#F59E0B" fill-opacity="0.12"/>
    <polygon points="0,108 84,116 68,160 0,160" fill="#10B981" fill-opacity="0.12"/>
    <polygon points="84,116 192,112 204,160 68,160" fill="#3B82F6" fill-opacity="0.10"/>
    <polygon points="192,112 232,118 258,160 204,160" fill="#E11D48" fill-opacity="0.10"/>
    <polygon points="232,118 320,122 320,160 258,160" fill="#10B981" fill-opacity="0.13"/>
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
