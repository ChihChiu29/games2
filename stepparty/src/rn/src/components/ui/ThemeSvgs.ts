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

/** Upper Edo Bokashi sky: giant vermilion sun, golden suyarigasumi mist, pine branch & cranes. */
export const SVG_UKIYOE_BG_TOP = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 360 290">
  <!-- Giant glowing Vermilion Edo Sun with concentric woodblock halo rings -->
  <circle cx="286" cy="96" r="68" fill="#C83E2B" fill-opacity="0.14"/>
  <circle cx="286" cy="96" r="54" fill="#C83E2B" fill-opacity="0.88"/>
  <circle cx="286" cy="96" r="58" fill="none" stroke="#F4D37A" stroke-width="1.3" stroke-opacity="0.55"/>
  <!-- Stylized gold-leaf suyarigasumi mist bars (upper left) -->
  <path d="M-10,22 L156,22 C172,22 172,40 156,40 L94,40 C80,40 80,56 94,56 L194,56 C210,56 210,74 194,74 L-10,74 Z" fill="#F0D28C" fill-opacity="0.58" stroke="#142030" stroke-width="1.2" stroke-opacity="0.45"/>
  <!-- Gold-leaf mist band crossing the lower sun disc -->
  <path d="M188,124 L370,124 L370,164 L216,164 C200,164 200,148 216,148 L268,148 C280,148 280,136 268,136 L188,136 C174,136 174,124 188,124 Z" fill="#EFC97A" fill-opacity="0.62" stroke="#142030" stroke-width="1.2" stroke-opacity="0.42"/>
  <!-- Lower-left soft apricot-gold mist finger -->
  <path d="M-10,188 L128,188 C142,188 142,204 128,204 L68,204 C56,204 56,218 68,218 L148,218 C160,218 160,232 148,232 L-10,232 Z" fill="#F2D79B" fill-opacity="0.46" stroke="#142030" stroke-width="1" stroke-opacity="0.30"/>
  <!-- Gnarled Japanese Black Pine branch sweeping from top-left -->
  <path d="M-6,12 C28,26 56,36 86,62 C62,48 34,42 -6,34 Z" fill="#1C2B3A" fill-opacity="0.72"/>
  <g fill="#1F594C" fill-opacity="0.76" stroke="#142030" stroke-width="0.9" stroke-opacity="0.65">
    <path d="M18,22 Q30,6 44,18 Q32,20 18,22 Z"/>
    <path d="M46,34 Q62,16 78,30 Q62,32 46,34 Z"/>
    <path d="M68,54 Q88,40 100,56 Q84,58 68,54 Z"/>
    <path d="M24,42 Q40,34 52,48 Q38,48 24,42 Z"/>
  </g>
  <!-- Soaring Japanese red-crowned cranes (丹頂鶴) -->
  <g fill="none" stroke="#142030" stroke-width="1.6" stroke-linecap="round" stroke-opacity="0.68">
    <path d="M162,92 Q170,82 178,90 Q186,82 194,89"/>
    <path d="M198,64 Q205,56 212,62 Q219,56 226,62"/>
    <path d="M132,116 Q138,110 144,115 Q150,110 156,115"/>
    <path d="M226,184 Q233,176 240,182 Q247,176 254,182"/>
  </g>
  <!-- Subtle red crown accents on lead cranes -->
  <circle cx="178" cy="89" r="1.4" fill="#C83E2B"/>
  <circle cx="212" cy="61" r="1.2" fill="#C83E2B"/>
</svg>`;

/** Lower Edo woodblock panorama: Red-tinted Mount Fuji & dramatic multi-layered Hokusai Great Wave. */
export const SVG_UKIYOE_BG_WAVE = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 360 360">
  <!-- Warm sunset horizon mist band -->
  <rect x="0" y="96" width="360" height="58" fill="#E8B878" fill-opacity="0.34"/>
  <!-- Iconic Mount Fuji in deep Prussian indigo with warm red-Fuji sunlit flank -->
  <path d="M98,236 Q162,188 200,114 L224,114 Q262,188 328,236 Z" fill="#183F68" fill-opacity="0.86" stroke="#142030" stroke-width="1.8"/>
  <path d="M212,114 L224,114 Q262,188 328,236 L254,236 Q230,178 212,114 Z" fill="#B84434" fill-opacity="0.36"/>
  <!-- Fuji dramatic jagged woodblock snow cap -->
  <path d="M200,114 L224,114 L242,150 L230,143 L222,158 L212,142 L202,157 L194,144 L182,151 Z" fill="#FAF3E3" fill-opacity="0.96" stroke="#142030" stroke-width="1.3"/>
  <!-- Distant indigo wave trough -->
  <path d="M0,218 Q76,184 156,226 T316,214 Q342,206 360,218 L360,360 L0,360 Z" fill="#2A5E8C" fill-opacity="0.74" stroke="#142030" stroke-width="1.5"/>
  <!-- Sweeping Hokusai Great Wave climbing high up the left edge -->
  <path d="M-12,360 L-12,96 C18,62 66,54 112,74 C146,88 172,118 164,146 C156,168 128,166 116,148 C108,136 116,120 132,122 C118,104 82,102 58,126 C32,150 38,198 84,218 C138,242 214,216 282,188 C318,174 344,174 372,188 L372,360 Z" fill="#123458" fill-opacity="0.90" stroke="#142030" stroke-width="2"/>
  <!-- Woodblock curved wave striations -->
  <g fill="none" stroke="#76A8CF" stroke-width="1.6" stroke-opacity="0.62">
    <path d="M-4,126 C38,84 96,76 140,104"/>
    <path d="M-4,152 C34,114 86,108 122,130"/>
    <path d="M4,182 C42,148 70,162 84,196"/>
    <path d="M116,256 C184,258 252,226 362,216"/>
    <path d="M148,284 C218,278 282,254 364,248"/>
    <path d="M188,314 C252,306 306,288 364,284"/>
  </g>
  <!-- Sculpted Hokusai white seafoam claws & curling crest -->
  <path d="M44,68 C74,52 110,56 134,72 C158,88 180,116 174,142 C168,158 152,162 144,150 C154,138 152,122 138,110 C126,100 110,98 98,104 C108,90 94,80 76,80 C62,80 52,76 44,68 Z" fill="#FAF3E3" fill-opacity="0.96" stroke="#142030" stroke-width="1.5"/>
  <!-- Flying seafoam spray droplets -->
  <g fill="#FAF3E3" fill-opacity="0.95" stroke="#142030" stroke-width="1">
    <circle cx="152" cy="64" r="3.8"/>
    <circle cx="170" cy="80" r="3.2"/>
    <circle cx="186" cy="100" r="3.6"/>
    <circle cx="192" cy="126" r="2.6"/>
    <circle cx="132" cy="52" r="2.5"/>
    <circle cx="176" cy="148" r="2.4"/>
  </g>
  <!-- Right foreground wave curl in deep pine-teal & indigo with white foam crest -->
  <path d="M204,360 C236,306 286,274 342,278 C354,279 364,282 372,288 L372,360 Z" fill="#1D5654" fill-opacity="0.88" stroke="#142030" stroke-width="1.8"/>
  <path d="M222,340 C254,302 296,284 352,290" fill="none" stroke="#FAF3E3" stroke-width="2.8" stroke-linecap="round" stroke-opacity="0.90"/>
  <path d="M248,354 C280,324 314,310 358,314" fill="none" stroke="#85B8B4" stroke-width="1.6" stroke-linecap="round" stroke-opacity="0.65"/>
</svg>`;

/** Rich double-layered Seigaiha (青海波) Prussian-indigo & Edo-gold wave frieze for GlobalHeader. */
export const SVG_UKIYOE_HEADER_TRIM = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 360 14">
  <rect x="0" y="0" width="360" height="2.5" fill="#C83E2B"/>
  <rect x="0" y="2.5" width="360" height="1.2" fill="#D49A2A"/>
  <g fill="#FAF2E1" stroke="#143559" stroke-width="1.4">
    <path d="M0,14 A15,10 0 0,1 30,14 M30,14 A15,10 0 0,1 60,14 M60,14 A15,10 0 0,1 90,14 M90,14 A15,10 0 0,1 120,14 M120,14 A15,10 0 0,1 150,14 M150,14 A15,10 0 0,1 180,14 M180,14 A15,10 0 0,1 210,14 M210,14 A15,10 0 0,1 240,14 M240,14 A15,10 0 0,1 270,14 M270,14 A15,10 0 0,1 300,14 M300,14 A15,10 0 0,1 330,14 M330,14 A15,10 0 0,1 360,14"/>
  </g>
  <g fill="none" stroke="#2D6699" stroke-width="1.1" stroke-opacity="0.82">
    <path d="M4.5,14 A10.5,6.8 0 0,1 25.5,14 M34.5,14 A10.5,6.8 0 0,1 55.5,14 M64.5,14 A10.5,6.8 0 0,1 85.5,14 M94.5,14 A10.5,6.8 0 0,1 115.5,14 M124.5,14 A10.5,6.8 0 0,1 145.5,14 M154.5,14 A10.5,6.8 0 0,1 175.5,14 M184.5,14 A10.5,6.8 0 0,1 205.5,14 M214.5,14 A10.5,6.8 0 0,1 235.5,14 M244.5,14 A10.5,6.8 0 0,1 265.5,14 M274.5,14 A10.5,6.8 0 0,1 295.5,14 M304.5,14 A10.5,6.8 0 0,1 325.5,14 M334.5,14 A10.5,6.8 0 0,1 355.5,14"/>
  </g>
  <g fill="none" stroke="#D49A2A" stroke-width="0.9" stroke-opacity="0.85">
    <path d="M9.5,14 A5.5,3.5 0 0,1 20.5,14 M39.5,14 A5.5,3.5 0 0,1 50.5,14 M69.5,14 A5.5,3.5 0 0,1 80.5,14 M99.5,14 A5.5,3.5 0 0,1 110.5,14 M129.5,14 A5.5,3.5 0 0,1 140.5,14 M159.5,14 A5.5,3.5 0 0,1 170.5,14 M189.5,14 A5.5,3.5 0 0,1 200.5,14 M219.5,14 A5.5,3.5 0 0,1 230.5,14 M249.5,14 A5.5,3.5 0 0,1 260.5,14 M279.5,14 A5.5,3.5 0 0,1 290.5,14 M309.5,14 A5.5,3.5 0 0,1 320.5,14 M339.5,14 A5.5,3.5 0 0,1 350.5,14"/>
  </g>
</svg>`;

/** Surging Hokusai ocean-wave dock silhouette for Ukiyo-e bottom navigation bar. */
export const SVG_UKIYOE_BRIDGE_NAV = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 360 76">
  <!-- Rolling twin-crest Prussian-indigo ocean wave hull -->
  <path d="M-2,24 C28,4 78,4 118,18 C154,30 198,8 248,14 C290,18 326,2 362,18 L362,76 L-2,76 Z" fill="#132D4A" fill-opacity="0.97" stroke="#142030" stroke-width="2"/>
  <!-- Mid-tone Hiroshige blue wave swell -->
  <path d="M-2,36 C46,16 96,22 146,34 C196,46 254,22 362,32 L362,76 L-2,76 Z" fill="#1E4B78" fill-opacity="0.62"/>
  <!-- Sculpted white Hokusai seafoam crest lining the top wave ridge -->
  <path d="M-2,22 C28,2 78,2 118,16 C154,28 198,6 248,12 C290,16 326,0 362,16 L362,22 C326,8 290,22 248,18 C198,12 154,34 118,22 C78,8 28,8 -2,28 Z" fill="#FAF3E3" stroke="#142030" stroke-width="1.2"/>
  <!-- Flying seafoam spray dots -->
  <circle cx="96" cy="7" r="2.2" fill="#FFFFFF" stroke="#142030" stroke-width="0.8"/>
  <circle cx="272" cy="7" r="2.4" fill="#FFFFFF" stroke="#142030" stroke-width="0.8"/>
</svg>`;

/** Organic curling seafoam speech-wave bubble for CyclingSpeechBubble in Ukiyo-e theme. */
export const SVG_UKIYOE_SPEECH_WAVE = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 280 34">
  <path d="M12,18 C4,10 14,2 38,5 Q96,1 146,7 Q204,1 254,6 C272,8 278,15 272,23 C266,31 240,32 204,28 Q144,34 86,28 Q32,33 14,26 C8,23 8,21 12,18 Z" fill="#F2E9D5" fill-opacity="0.94" stroke="#1E5280" stroke-width="1.4"/>
  <path d="M22,9 Q56,4 86,8" fill="none" stroke="#FFFFFF" stroke-width="1.6" stroke-linecap="round" stroke-opacity="0.9"/>
</svg>`;

/** Sweeping Prussian-indigo ink-wave ribbon behind SectionHeader titles in Ukiyo-e theme. */
export const SVG_UKIYOE_TITLE_WAVE = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 220 32">
  <path d="M4,20 C8,6 28,2 56,5 Q116,1 174,6 C198,8 214,3 218,14 C214,26 196,29 164,27 Q108,32 48,27 C20,29 2,26 4,20 Z" fill="#143559" stroke="#142030" stroke-width="1.6"/>
  <path d="M12,9 Q44,3 74,8" fill="none" stroke="#FAF3E3" stroke-width="1.6" stroke-linecap="round" stroke-opacity="0.88"/>
  <path d="M150,25 Q182,28 206,20" fill="none" stroke="#D49A2A" stroke-width="1.3" stroke-linecap="round" stroke-opacity="0.85"/>
</svg>`;

/** Curved starlight scroll-arc speech bubble for CyclingSpeechBubble in Celestial theme. */
export const SVG_CELESTIAL_SPEECH_ARC = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 280 34">
  <path d="M14,17 Q12,4 42,5 Q140,0 238,5 Q268,4 266,17 Q268,30 238,29 Q140,34 42,29 Q12,30 14,17 Z" fill="#120E24" fill-opacity="0.90" stroke="#E8D39B" stroke-width="1.3" stroke-opacity="0.72"/>
  <path d="M8,17 L10,14.5 L12.5,17 L10,19.5 Z" fill="#F4D582"/>
  <path d="M267.5,17 L270,14.5 L272.5,17 L270,19.5 Z" fill="#F4D582"/>
</svg>`;

/** Arched night-sky zodiac horizon dome for Celestial bottom navigation bar. */
export const SVG_CELESTIAL_NAV_DOME = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 360 76">
  <path d="M-2,22 Q180,-2 362,22 L362,76 L-2,76 Z" fill="#0B0917" fill-opacity="0.96" stroke="#E8D39B" stroke-width="1.6" stroke-opacity="0.82"/>
  <path d="M14,27 Q180,6 346,27" fill="none" stroke="#E8D39B" stroke-width="0.9" stroke-opacity="0.45" stroke-dasharray="6,5"/>
  <path d="M180,5 L182,10 L187,12 L182,14 L180,19 L178,14 L173,12 L178,10 Z" fill="#F4D582"/>
  <circle cx="24" cy="20" r="2.1" fill="#F4D582" fill-opacity="0.85"/>
  <circle cx="336" cy="20" r="2.1" fill="#F4D582" fill-opacity="0.85"/>
</svg>`;

/** Delicate ivory Seigaiha wave-crest texture overlaid inside Ukiyo-e progress bar fills. */
export const SVG_UKIYOE_BAR_WAVES = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 240 16" preserveAspectRatio="none">
  <g fill="none" stroke="#FAF3E3" stroke-width="1.15" stroke-opacity="0.44">
    <path d="M0,15 Q10,6 20,15 T40,15 T60,15 T80,15 T100,15 T120,15 T140,15 T160,15 T180,15 T200,15 T220,15 T240,15"/>
    <path d="M10,11 Q20,2 30,11 T50,11 T70,11 T90,11 T110,11 T130,11 T150,11 T170,11 T190,11 T210,11 T230,11"/>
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

/** Pointed Gothic mandorla / vesica-piscis leaded-glass speech scroll for Stained Glass. */
export const SVG_STAINED_SPEECH_LANCET = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 240 34">
  <path d="M 3,17 L 18,4 Q 120,1 222,4 L 237,17 L 222,30 Q 120,33 18,30 Z" fill="#FFFDF7" fill-opacity="0.92" stroke="#1E1A28" stroke-width="1.8"/>
  <polygon points="3,17 18,4 22,17 18,30" fill="#2E75B8" fill-opacity="0.34" stroke="#1E1A28" stroke-width="1.1"/>
  <polygon points="237,17 222,4 218,17 222,30" fill="#C94262" fill-opacity="0.34" stroke="#1E1A28" stroke-width="1.1"/>
  <circle cx="13" cy="17" r="2" fill="#E6A635" stroke="#1E1A28" stroke-width="0.9"/>
  <circle cx="227" cy="17" r="2" fill="#E6A635" stroke="#1E1A28" stroke-width="0.9"/>
</svg>`;

/** Cathedral Triforium 5-Arch Gothic Arcade for Stained Glass bottom navigation bar. */
export const SVG_STAINED_NAV_ARCADE = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 360 78">
  <!-- Five pointed Gothic lancet arches spanning the 5 bottom nav tabs -->
  <path d="M 0,78 L 0,20 Q 18,6 36,3 Q 54,6 72,20 Q 90,6 108,3 Q 126,6 144,20 Q 162,6 180,2 Q 198,6 216,20 Q 234,6 252,3 Q 270,6 288,20 Q 306,6 324,3 Q 342,6 360,20 L 360,78 Z" fill="#FCF8F0" fill-opacity="0.96" stroke="#1E1A28" stroke-width="2.2"/>
  <!-- Translucent jewel stained-glass spandrels between the Gothic arches -->
  <polygon points="72,20 62,11 72,6 82,11" fill="#2E75B8" fill-opacity="0.48" stroke="#1E1A28" stroke-width="1.1"/>
  <polygon points="144,20 134,11 144,6 154,11" fill="#C94262" fill-opacity="0.48" stroke="#1E1A28" stroke-width="1.1"/>
  <polygon points="216,20 206,11 216,6 226,11" fill="#2D8F6F" fill-opacity="0.48" stroke="#1E1A28" stroke-width="1.1"/>
  <polygon points="288,20 278,11 288,6 298,11" fill="#E6A635" fill-opacity="0.56" stroke="#1E1A28" stroke-width="1.1"/>
  <!-- Tiny glowing jewel keystones crowning each of the 5 arches -->
  <circle cx="36" cy="9" r="2.6" fill="#2E75B8" stroke="#1E1A28" stroke-width="1"/>
  <circle cx="108" cy="9" r="2.6" fill="#C94262" stroke="#1E1A28" stroke-width="1"/>
  <circle cx="180" cy="8.5" r="3.4" fill="#E6A635" stroke="#1E1A28" stroke-width="1.1"/>
  <circle cx="252" cy="9" r="2.6" fill="#2D8F6F" stroke="#1E1A28" stroke-width="1"/>
  <circle cx="324" cy="9" r="2.6" fill="#2E75B8" stroke="#1E1A28" stroke-width="1"/>
  <!-- Subtle leaded mullion vertical ticks -->
  <g stroke="#1E1A28" stroke-width="1" stroke-opacity="0.22">
    <line x1="72" y1="20" x2="72" y2="74"/>
    <line x1="144" y1="20" x2="144" y2="74"/>
    <line x1="216" y1="20" x2="216" y2="74"/>
    <line x1="288" y1="20" x2="288" y2="74"/>
  </g>
</svg>`;

/* ============================================================================
 * 5. PAPER JOURNAL ('sketch') — Hand-Drawn Cloud Speech & 5-Tab Index Nav Bar
 * ========================================================================== */

/** Hand-drawn scalloped doodle thought-cloud speech bubble for Paper Journal. */
export const SVG_SKETCH_SPEECH_CLOUD = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 240 34">
  <path d="M 14,26 Q 4,26 4,17 Q 4,8 16,7 Q 42,2 72,6 Q 108,1 146,6 Q 186,2 222,7 Q 236,8 236,17 Q 236,27 222,27 Q 186,32 146,28 Q 108,33 72,28 Q 40,32 14,26 Z" fill="#FFFDF8" stroke="#483D6B" stroke-width="1.8" stroke-linejoin="round"/>
  <circle cx="9.5" cy="17" r="2.2" fill="#FFB5C8"/>
  <circle cx="230.5" cy="17" r="2.2" fill="#FDE97A"/>
</svg>`;

/** 5 Pastel Scalloped Notebook Index-Divider Tabs for Paper Journal bottom nav bar. */
export const SVG_SKETCH_NAV_TABS = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 360 78">
  <!-- 5 rounded pastel notebook index tabs rising across the top edge -->
  <path d="M 3,24 C 5,9 12,5 24,5 L 48,5 C 60,5 67,9 69,24 Z" fill="#FFB5C8" fill-opacity="0.88" stroke="#483D6B" stroke-width="1.8" stroke-linejoin="round"/>
  <path d="M 75,24 C 77,9 84,5 96,5 L 120,5 C 132,5 139,9 141,24 Z" fill="#FDE97A" fill-opacity="0.90" stroke="#483D6B" stroke-width="1.8" stroke-linejoin="round"/>
  <path d="M 147,24 C 149,8 156,4 168,4 L 192,4 C 204,4 211,8 213,24 Z" fill="#8FE8C8" fill-opacity="0.88" stroke="#483D6B" stroke-width="1.8" stroke-linejoin="round"/>
  <path d="M 219,24 C 221,9 228,5 240,5 L 264,5 C 276,5 283,9 285,24 Z" fill="#BBD8FF" fill-opacity="0.90" stroke="#483D6B" stroke-width="1.8" stroke-linejoin="round"/>
  <path d="M 291,24 C 293,9 300,5 312,5 L 336,5 C 348,5 355,9 357,24 Z" fill="#E3C7FF" fill-opacity="0.90" stroke="#483D6B" stroke-width="1.8" stroke-linejoin="round"/>
  <!-- Cream notebook page body overlapping the tab bases -->
  <path d="M 0,78 L 0,22 Q 90,18 180,21 Q 270,24 360,21 L 360,78 Z" fill="#FFFDF8" stroke="#483D6B" stroke-width="2"/>
  <!-- Cute dashed fountain-pen stitch rule below the tabs -->
  <path d="M 10,27 Q 90,23 180,26 Q 270,29 350,26" fill="none" stroke="#FF9EBB" stroke-width="1.4" stroke-dasharray="5,4" stroke-linecap="round"/>
</svg>`;

/* ============================================================================
 * 6. CARVED RELIEF ('relief') — 阳刻 Sculpted Curvy White Plaster UI Ornaments
 * ========================================================================== */

/** 阳刻 curvy sculpted white plaster cloud-ribbon speech bubble with directional shadow. */
export const SVG_RELIEF_SPEECH_WAVE = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 260 36">
  <defs>
    <linearGradient id="rlSpFace" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="#FFFFFF"/>
      <stop offset="55%" stop-color="#F7F4EE"/>
      <stop offset="100%" stop-color="#E4DED4"/>
    </linearGradient>
  </defs>
  <!-- Layered directional drop shadow -->
  <path d="M 14,19 C 8,10 18,4 46,6 C 102,10 162,2 218,6 C 244,8 254,13 250,21 C 246,29 224,31 190,28 C 138,34 86,27 42,30 C 16,32 8,27 14,19 Z" fill="#8C8377" fill-opacity="0.24" transform="translate(2.6,3.4)"/>
  <path d="M 14,19 C 8,10 18,4 46,6 C 102,10 162,2 218,6 C 244,8 254,13 250,21 C 246,29 224,31 190,28 C 138,34 86,27 42,30 C 16,32 8,27 14,19 Z" fill="#9A9185" fill-opacity="0.34" transform="translate(1.2,1.8)"/>
  <!-- Raised sculpted plaster bubble -->
  <path d="M 14,19 C 8,10 18,4 46,6 C 102,10 162,2 218,6 C 244,8 254,13 250,21 C 246,29 224,31 190,28 C 138,34 86,27 42,30 C 16,32 8,27 14,19 Z" fill="url(#rlSpFace)" stroke="#C6BEB2" stroke-width="1.0"/>
  <!-- Sunlit upper-left specular white ridge -->
  <path d="M 18,12 C 26,6 54,6 98,9 C 148,12 192,4 234,8" fill="none" stroke="#FFFFFF" stroke-width="2.0" stroke-linecap="round" stroke-opacity="0.96"/>
  <circle cx="11" cy="18" r="2.1" fill="#F9F7F3" stroke="#BEB6A9" stroke-width="0.6"/>
</svg>`;

/** 阳刻 curvy sculpted plaster ribbon plaque behind SectionHeader titles. */
export const SVG_RELIEF_TITLE_RIBBON = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 220 34">
  <defs>
    <linearGradient id="rlTitFace" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="#FFFFFF"/>
      <stop offset="50%" stop-color="#F7F4EE"/>
      <stop offset="100%" stop-color="#E5DFD5"/>
    </linearGradient>
  </defs>
  <path d="M 8,19 C 4,8 22,3 54,6 C 108,10 156,2 196,6 C 212,8 216,15 212,22 C 208,29 190,30 162,27 C 110,32 62,26 26,29 C 10,30 4,26 8,19 Z" fill="#8C8377" fill-opacity="0.24" transform="translate(2.6,3.4)"/>
  <path d="M 8,19 C 4,8 22,3 54,6 C 108,10 156,2 196,6 C 212,8 216,15 212,22 C 208,29 190,30 162,27 C 110,32 62,26 26,29 C 10,30 4,26 8,19 Z" fill="#9A9185" fill-opacity="0.34" transform="translate(1.2,1.7)"/>
  <path d="M 8,19 C 4,8 22,3 54,6 C 108,10 156,2 196,6 C 212,8 216,15 212,22 C 208,29 190,30 162,27 C 110,32 62,26 26,29 C 10,30 4,26 8,19 Z" fill="url(#rlTitFace)" stroke="#C5BDB0" stroke-width="1.0"/>
  <path d="M 14,10 C 34,4 78,10 132,6 C 166,4 192,6 206,10" fill="none" stroke="#FFFFFF" stroke-width="2.0" stroke-linecap="round"/>
  <circle cx="206" cy="17" r="2.2" fill="#946240" fill-opacity="0.72"/>
</svg>`;

/** Tiny 3D sculpted plaster swirl & bronze-pearl crest emblem for Relief headers. */
export const SVG_RELIEF_CREST = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 18 18">
  <circle cx="10.2" cy="10.6" r="5.6" fill="#8C8377" fill-opacity="0.32"/>
  <circle cx="9" cy="9" r="5.6" fill="#FAF8F4" stroke="#BEB6A8" stroke-width="1"/>
  <path d="M 5.6,9 C 5.6,6.4 8.2,5.2 10.6,6.4 C 12.2,7.2 12.4,9.6 10.8,11 C 9.4,12.2 7.4,11.6 7.4,9.8" fill="none" stroke="#946240" stroke-width="1.35" stroke-linecap="round"/>
  <circle cx="7.4" cy="7.0" r="1.4" fill="#FFFFFF"/>
</svg>`;

/** Sculpted 阳刻 plaster wave divider rule. */
export const SVG_RELIEF_DIVIDER = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 140 9">
  <path d="M 3,5 C 24,1.5 46,8.5 70,5 C 94,1.5 116,8.5 137,5" fill="none" stroke="#9A9184" stroke-opacity="0.38" stroke-width="3.2" stroke-linecap="round" transform="translate(1,1.6)"/>
  <path d="M 3,5 C 24,1.5 46,8.5 70,5 C 94,1.5 116,8.5 137,5" fill="none" stroke="#F8F5F0" stroke-width="2.4" stroke-linecap="round"/>
  <path d="M 3,5 C 24,1.5 46,8.5 70,5 C 94,1.5 116,8.5 137,5" fill="none" stroke="#FFFFFF" stroke-width="1.0" stroke-linecap="round" transform="translate(-0.5,-0.8)"/>
  <circle cx="70" cy="4.8" r="2.2" fill="#946240" fill-opacity="0.72"/>
</svg>`;

/** Sweeping sculpted 阳刻 undulating white plaster wave dock for Relief bottom nav bar. */
export const SVG_RELIEF_NAV_WAVE = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 360 80">
  <defs>
    <linearGradient id="rlNavFace" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="#FFFFFF"/>
      <stop offset="45%" stop-color="#F7F4EE"/>
      <stop offset="100%" stop-color="#E6E0D6"/>
    </linearGradient>
  </defs>
  <!-- Deep upward cast shadow separating the sculpted wave dock from the gallery wall -->
  <path d="M -4,26 C 48,6 106,24 180,10 C 254,-2 312,24 364,12 L 364,80 L -4,80 Z" fill="#8A8175" fill-opacity="0.22" transform="translate(0,-3.5)"/>
  <path d="M -4,26 C 48,6 106,24 180,10 C 254,-2 312,24 364,12 L 364,80 L -4,80 Z" fill="url(#rlNavFace)" stroke="#C8C0B4" stroke-width="1.2"/>
  <!-- Sculpted raised plaster wave crest riding the top edge -->
  <path d="M 4,24 C 54,7 110,24 180,11 C 250,-1 308,24 356,13" fill="none" stroke="#9B9285" stroke-opacity="0.32" stroke-width="6.5" stroke-linecap="round" transform="translate(1.5,2.6)"/>
  <path d="M 4,24 C 54,7 110,24 180,11 C 250,-1 308,24 356,13" fill="none" stroke="#FAF8F4" stroke-width="5.2" stroke-linecap="round"/>
  <path d="M 4,24 C 54,7 110,24 180,11 C 250,-1 308,24 356,13" fill="none" stroke="#FFFFFF" stroke-width="2.1" stroke-linecap="round" transform="translate(-0.8,-1.3)"/>
  <!-- Tiny sculpted 阳刻 plaster pearls along the wave crest -->
  <circle cx="180" cy="11" r="2.6" fill="#FAF8F4" stroke="#B8AFA2" stroke-width="0.7"/>
  <circle cx="179.2" cy="10.2" r="0.9" fill="#FFFFFF"/>
</svg>`;

/** Delicate sculpted 阳刻 plaster wave lip riding the bottom of GlobalHeader. */
export const SVG_RELIEF_HEADER_WAVE = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 360 14">
  <path d="M 0,4 C 64,11 124,1 184,7 C 244,13 304,2 360,7" fill="none" stroke="#8C8377" stroke-opacity="0.30" stroke-width="4.2" stroke-linecap="round" transform="translate(0,2.2)"/>
  <path d="M 0,4 C 64,11 124,1 184,7 C 244,13 304,2 360,7" fill="none" stroke="#F8F5F0" stroke-width="3.2" stroke-linecap="round"/>
  <path d="M 0,4 C 64,11 124,1 184,7 C 244,13 304,2 360,7" fill="none" stroke="#FFFFFF" stroke-width="1.3" stroke-linecap="round" transform="translate(0,-1.0)"/>
</svg>`;

/** Bold curvy organic 阳刻 alabaster pill/ribbon plaque (status pills, action chips, sub-tabs). */
export const SVG_RELIEF_PILL = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 128 38">
  <defs>
    <linearGradient id="rlPillFace" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="#FFFFFF"/>
      <stop offset="50%" stop-color="#F7F4EE"/>
      <stop offset="100%" stop-color="#E3DCD2"/>
    </linearGradient>
  </defs>
  <path d="M 12,18 C 7,7 22,2 48,7 C 72,11 98,1 116,8 C 126,12 124,26 111,30 C 88,37 60,26 32,32 C 15,35 7,28 12,18 Z" fill="#82796D" fill-opacity="0.26" transform="translate(2.5,3.2)"/>
  <path d="M 12,18 C 7,7 22,2 48,7 C 72,11 98,1 116,8 C 126,12 124,26 111,30 C 88,37 60,26 32,32 C 15,35 7,28 12,18 Z" fill="#988F83" fill-opacity="0.34" transform="translate(1.2,1.6)"/>
  <path d="M 12,18 C 7,7 22,2 48,7 C 72,11 98,1 116,8 C 126,12 124,26 111,30 C 88,37 60,26 32,32 C 15,35 7,28 12,18 Z" fill="url(#rlPillFace)" stroke="#C0B7AA" stroke-width="1.15"/>
  <path d="M 16,11 C 28,4 48,9 72,7 C 90,5 106,5 115,10" fill="none" stroke="#FFFFFF" stroke-width="2.1" stroke-linecap="round"/>
</svg>`;

/** Bold curvy organic 阳刻 warm bronze-alabaster pill plaque (claimed/active/featured pills). */
export const SVG_RELIEF_PILL_BRONZE = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 128 38">
  <defs>
    <linearGradient id="rlPillBrFace" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="#FDFBF7"/>
      <stop offset="48%" stop-color="#F1E5D5"/>
      <stop offset="100%" stop-color="#DBC6AD"/>
    </linearGradient>
  </defs>
  <path d="M 12,18 C 7,7 22,2 48,7 C 72,11 98,1 116,8 C 126,12 124,26 111,30 C 88,37 60,26 32,32 C 15,35 7,28 12,18 Z" fill="#7A6856" fill-opacity="0.28" transform="translate(2.5,3.2)"/>
  <path d="M 12,18 C 7,7 22,2 48,7 C 72,11 98,1 116,8 C 126,12 124,26 111,30 C 88,37 60,26 32,32 C 15,35 7,28 12,18 Z" fill="#907B67" fill-opacity="0.34" transform="translate(1.2,1.6)"/>
  <path d="M 12,18 C 7,7 22,2 48,7 C 72,11 98,1 116,8 C 126,12 124,26 111,30 C 88,37 60,26 32,32 C 15,35 7,28 12,18 Z" fill="url(#rlPillBrFace)" stroke="#B09070" stroke-width="1.2"/>
  <path d="M 16,11 C 28,4 48,9 72,7 C 90,5 106,5 115,10" fill="none" stroke="#FFFFFF" stroke-width="2.1" stroke-linecap="round"/>
</svg>`;

/** Bold curvy organic 阳刻 obsidian-bronze pill plaque (primary CTAs, active range chip). */
export const SVG_RELIEF_PILL_DARK = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 128 38">
  <defs>
    <linearGradient id="rlPillDarkFace" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="#453B35"/>
      <stop offset="52%" stop-color="#2D2724"/>
      <stop offset="100%" stop-color="#1B1715"/>
    </linearGradient>
  </defs>
  <path d="M 12,18 C 7,7 22,2 48,7 C 72,11 98,1 116,8 C 126,12 124,26 111,30 C 88,37 60,26 32,32 C 15,35 7,28 12,18 Z" fill="#1A1512" fill-opacity="0.34" transform="translate(2.5,3.2)"/>
  <path d="M 12,18 C 7,7 22,2 48,7 C 72,11 98,1 116,8 C 126,12 124,26 111,30 C 88,37 60,26 32,32 C 15,35 7,28 12,18 Z" fill="url(#rlPillDarkFace)" stroke="#8F6A4C" stroke-width="1.25"/>
  <path d="M 16,11 C 28,4 48,9 72,7 C 90,5 106,5 115,10" fill="none" stroke="#D2B08F" stroke-opacity="0.62" stroke-width="1.7" stroke-linecap="round"/>
</svg>`;

/** Expressive curvy sculpted pebble-wave badge for compact controls (#2, 🔥5d, 中文, 7天, reactions). */
export const SVG_RELIEF_BADGE_CURVY = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 84 36">
  <defs>
    <linearGradient id="rlBadgeFace" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="#FFFFFF"/>
      <stop offset="50%" stop-color="#F7F4EE"/>
      <stop offset="100%" stop-color="#E2DBD0"/>
    </linearGradient>
  </defs>
  <path d="M 10,18 C 4,7 18,1 36,6 C 52,10 66,1 76,9 C 83,15 80,27 69,30 C 54,35 38,25 22,31 C 10,35 4,27 10,18 Z" fill="#82796D" fill-opacity="0.28" transform="translate(2.4,3.0)"/>
  <path d="M 10,18 C 4,7 18,1 36,6 C 52,10 66,1 76,9 C 83,15 80,27 69,30 C 54,35 38,25 22,31 C 10,35 4,27 10,18 Z" fill="#988F83" fill-opacity="0.34" transform="translate(1.1,1.5)"/>
  <path d="M 10,18 C 4,7 18,1 36,6 C 52,10 66,1 76,9 C 83,15 80,27 69,30 C 54,35 38,25 22,31 C 10,35 4,27 10,18 Z" fill="url(#rlBadgeFace)" stroke="#BEB5A8" stroke-width="1.2"/>
  <path d="M 13,11 C 21,4 32,7 45,7 C 57,7 66,4 73,9" fill="none" stroke="#FFFFFF" stroke-width="2.1" stroke-linecap="round"/>
</svg>`;

/** Expressive curvy warm bronze-alabaster sculpted badge (#1 rank, +24% boost, ☀️ steps, active reactions). */
export const SVG_RELIEF_BADGE_BRONZE = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 84 36">
  <defs>
    <linearGradient id="rlBadgeBrFace" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="#FFFDF9"/>
      <stop offset="48%" stop-color="#F2E4D2"/>
      <stop offset="100%" stop-color="#D9C1A4"/>
    </linearGradient>
  </defs>
  <path d="M 10,18 C 4,7 18,1 36,6 C 52,10 66,1 76,9 C 83,15 80,27 69,30 C 54,35 38,25 22,31 C 10,35 4,27 10,18 Z" fill="#7A6653" fill-opacity="0.30" transform="translate(2.4,3.0)"/>
  <path d="M 10,18 C 4,7 18,1 36,6 C 52,10 66,1 76,9 C 83,15 80,27 69,30 C 54,35 38,25 22,31 C 10,35 4,27 10,18 Z" fill="#927B66" fill-opacity="0.35" transform="translate(1.1,1.5)"/>
  <path d="M 10,18 C 4,7 18,1 36,6 C 52,10 66,1 76,9 C 83,15 80,27 69,30 C 54,35 38,25 22,31 C 10,35 4,27 10,18 Z" fill="url(#rlBadgeBrFace)" stroke="#AC8A68" stroke-width="1.25"/>
  <path d="M 13,11 C 21,4 32,7 45,7 C 57,7 66,4 73,9" fill="none" stroke="#FFFFFF" stroke-width="2.2" stroke-linecap="round"/>
</svg>`;

/** Organic asymmetric sculpted pebble/petal medallion for icon buttons & around pet avatars. */
export const SVG_RELIEF_PEBBLE_ICON = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 52 52">
  <defs>
    <linearGradient id="rlPebFace" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="#FFFFFF"/>
      <stop offset="50%" stop-color="#F7F4EE"/>
      <stop offset="100%" stop-color="#E1D9CE"/>
    </linearGradient>
  </defs>
  <path d="M 15,8 C 26,2 40,5 45,15 C 50,25 46,39 36,45 C 26,50 11,47 6,36 C 1,25 5,13 15,8 Z" fill="#82796D" fill-opacity="0.28" transform="translate(2.4,3.0)"/>
  <path d="M 15,8 C 26,2 40,5 45,15 C 50,25 46,39 36,45 C 26,50 11,47 6,36 C 1,25 5,13 15,8 Z" fill="#988F83" fill-opacity="0.34" transform="translate(1.1,1.5)"/>
  <path d="M 15,8 C 26,2 40,5 45,15 C 50,25 46,39 36,45 C 26,50 11,47 6,36 C 1,25 5,13 15,8 Z" fill="url(#rlPebFace)" stroke="#BEB5A8" stroke-width="1.2"/>
  <path d="M 9,26 C 8,16 14,9 24,7 C 31,6 37,8 41,12" fill="none" stroke="#FFFFFF" stroke-width="2.2" stroke-linecap="round"/>
  <path d="M 16,40 C 24,44 35,42 40,34" fill="none" stroke="#C8C0B4" stroke-opacity="0.55" stroke-width="1.2" stroke-linecap="round"/>
</svg>`;

/** Bold curvy organic 阳刻 alabaster plaque for stat boxes & active bottom nav pillow. */
export const SVG_RELIEF_STAT_PLAQUE = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 116 76">
  <defs>
    <linearGradient id="rlStatFace" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="#FFFFFF"/>
      <stop offset="50%" stop-color="#F7F4EE"/>
      <stop offset="100%" stop-color="#E3DCD2"/>
    </linearGradient>
  </defs>
  <path d="M 14,12 C 34,3 62,15 88,7 C 105,2 112,16 109,38 C 106,58 111,67 94,70 C 70,74 44,63 18,69 C 4,72 2,56 5,36 C 8,18 3,17 14,12 Z" fill="#82796D" fill-opacity="0.24" transform="translate(2.6,3.4)"/>
  <path d="M 14,12 C 34,3 62,15 88,7 C 105,2 112,16 109,38 C 106,58 111,67 94,70 C 70,74 44,63 18,69 C 4,72 2,56 5,36 C 8,18 3,17 14,12 Z" fill="#988F83" fill-opacity="0.32" transform="translate(1.2,1.7)"/>
  <path d="M 14,12 C 34,3 62,15 88,7 C 105,2 112,16 109,38 C 106,58 111,67 94,70 C 70,74 44,63 18,69 C 4,72 2,56 5,36 C 8,18 3,17 14,12 Z" fill="url(#rlStatFace)" stroke="#C0B7AA" stroke-width="1.2"/>
  <path d="M 10,36 C 10,20 12,14 22,11 C 42,6 64,14 90,9 C 98,7 104,9 107,14" fill="none" stroke="#FFFFFF" stroke-width="2.2" stroke-linecap="round"/>
</svg>`;

/** Dramatically curvy organic 阳刻 sculpted alabaster plaque + curved inner halo around PetTile & Snack icons. */
export const SVG_RELIEF_PET_TILE = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 104 122">
  <defs>
    <linearGradient id="rlPetFace" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="#FFFFFF"/>
      <stop offset="48%" stop-color="#F8F5F0"/>
      <stop offset="100%" stop-color="#E3DCD2"/>
    </linearGradient>
    <linearGradient id="rlPetHalo" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="#EDE7DE"/>
      <stop offset="55%" stop-color="#F9F7F3"/>
      <stop offset="100%" stop-color="#FFFFFF"/>
    </linearGradient>
  </defs>
  <!-- Soft layered directional cast shadow -->
  <path d="M 16,12 C 34,2 58,15 84,7 C 98,3 102,20 97,54 C 92,84 100,104 84,113 C 64,123 38,108 18,115 C 4,119 2,98 7,66 C 12,34 2,19 16,12 Z" fill="#7D7468" fill-opacity="0.24" transform="translate(3.0,3.8)"/>
  <path d="M 16,12 C 34,2 58,15 84,7 C 98,3 102,20 97,54 C 92,84 100,104 84,113 C 64,123 38,108 18,115 C 4,119 2,98 7,66 C 12,34 2,19 16,12 Z" fill="#958C80" fill-opacity="0.32" transform="translate(1.4,1.9)"/>
  <!-- Raised curvy sculpted plaster tile body -->
  <path d="M 16,12 C 34,2 58,15 84,7 C 98,3 102,20 97,54 C 92,84 100,104 84,113 C 64,123 38,108 18,115 C 4,119 2,98 7,66 C 12,34 2,19 16,12 Z" fill="url(#rlPetFace)" stroke="#C2B9AC" stroke-width="1.2"/>
  <!-- Sunlit upper-left specular white wave ridge -->
  <path d="M 10,54 C 12,32 8,18 19,13 C 36,6 58,16 84,9" fill="none" stroke="#FFFFFF" stroke-width="2.4" stroke-linecap="round"/>
  <!-- Sculpted curvy cloud-pebble halo cradling the pet icon -->
  <path d="M 24,23 C 38,13 66,15 79,25 C 89,33 87,56 73,65 C 58,74 34,72 22,61 C 12,52 13,31 24,23 Z" fill="url(#rlPetHalo)" stroke="#CFC7BA" stroke-opacity="0.72" stroke-width="1.15"/>
  <path d="M 23,58 C 36,68 59,70 74,61" fill="none" stroke="#FFFFFF" stroke-width="1.8" stroke-linecap="round"/>
</svg>`;

/** Dramatically curvy organic 阳刻 sculpted bronze-rimmed alabaster plaque + curved halo for active Walk Squad PetTiles. */
export const SVG_RELIEF_PET_TILE_ACTIVE = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 104 122">
  <defs>
    <linearGradient id="rlPetActFace" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="#FFFFFF"/>
      <stop offset="46%" stop-color="#F6EDE1"/>
      <stop offset="100%" stop-color="#E0CEB8"/>
    </linearGradient>
    <linearGradient id="rlPetActHalo" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="#E6D5C0"/>
      <stop offset="55%" stop-color="#FBF7F1"/>
      <stop offset="100%" stop-color="#FFFFFF"/>
    </linearGradient>
  </defs>
  <path d="M 16,12 C 34,2 58,15 84,7 C 98,3 102,20 97,54 C 92,84 100,104 84,113 C 64,123 38,108 18,115 C 4,119 2,98 7,66 C 12,34 2,19 16,12 Z" fill="#6F5E4E" fill-opacity="0.30" transform="translate(3.2,4.0)"/>
  <path d="M 16,12 C 34,2 58,15 84,7 C 98,3 102,20 97,54 C 92,84 100,104 84,113 C 64,123 38,108 18,115 C 4,119 2,98 7,66 C 12,34 2,19 16,12 Z" fill="#8C7762" fill-opacity="0.36" transform="translate(1.5,2.0)"/>
  <path d="M 16,12 C 34,2 58,15 84,7 C 98,3 102,20 97,54 C 92,84 100,104 84,113 C 64,123 38,108 18,115 C 4,119 2,98 7,66 C 12,34 2,19 16,12 Z" fill="url(#rlPetActFace)" stroke="#9A6B47" stroke-width="1.65"/>
  <path d="M 10,54 C 12,32 8,18 19,13 C 36,6 58,16 84,9" fill="none" stroke="#FFFFFF" stroke-width="2.5" stroke-linecap="round"/>
  <!-- Sculpted curvy warm bronze-tinted halo cradling the pet icon -->
  <path d="M 24,23 C 38,13 66,15 79,25 C 89,33 87,56 73,65 C 58,74 34,72 22,61 C 12,52 13,31 24,23 Z" fill="url(#rlPetActHalo)" stroke="#B9926E" stroke-opacity="0.78" stroke-width="1.25"/>
  <path d="M 23,58 C 36,68 59,70 74,61" fill="none" stroke="#FFFFFF" stroke-width="1.9" stroke-linecap="round"/>
  <circle cx="85" cy="103" r="2.8" fill="#FAF6F0" stroke="#9A6B47" stroke-width="0.95"/>
</svg>`;

/** Curvy 阳刻 sculpted plaster board enclosing all PartyTab running pets. */
export const SVG_RELIEF_PET_PEDESTAL = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 144 68">
  <defs>
    <linearGradient id="rlPedFace" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="#FFFFFF"/>
      <stop offset="52%" stop-color="#F6F2EA"/>
      <stop offset="100%" stop-color="#DFD7CB"/>
    </linearGradient>
    <linearGradient id="rlPedWell" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="#ECE6DC"/>
      <stop offset="55%" stop-color="#F5F1E9"/>
      <stop offset="100%" stop-color="#FFFFFF"/>
    </linearGradient>
  </defs>
  <path d="M 18,16 C 36,4 64,12 92,6 C 114,2 134,9 136,24 C 139,38 134,54 118,59 C 96,65 68,57 42,61 C 22,64 7,56 7,41 C 6,28 9,21 18,16 Z" fill="#786F63" fill-opacity="0.22" transform="translate(3.0,4.0)"/>
  <path d="M 18,16 C 36,4 64,12 92,6 C 114,2 134,9 136,24 C 139,38 134,54 118,59 C 96,65 68,57 42,61 C 22,64 7,56 7,41 C 6,28 9,21 18,16 Z" fill="#8F8579" fill-opacity="0.30" transform="translate(1.4,1.9)"/>
  <path d="M 18,16 C 36,4 64,12 92,6 C 114,2 134,9 136,24 C 139,38 134,54 118,59 C 96,65 68,57 42,61 C 22,64 7,56 7,41 C 6,28 9,21 18,16 Z" fill="url(#rlPedFace)" stroke="#BDB4A6" stroke-width="1.25"/>
  <path d="M 22,16 C 39,7 64,14 91,8 C 109,5 124,9 130,17" fill="none" stroke="#FFFFFF" stroke-width="2.1" stroke-linecap="round"/>
  <path d="M 23,21 C 40,12 65,18 90,13 C 109,10 126,15 128,27 C 130,38 126,49 113,53 C 94,58 68,52 44,55 C 27,57 15,51 15,39 C 15,30 17,24 23,21 Z" fill="url(#rlPedWell)" stroke="#CFC7BB" stroke-opacity="0.82" stroke-width="0.95"/>
  <path d="M 24,51 C 42,56 72,53 111,51" fill="none" stroke="#FFFFFF" stroke-width="1.6" stroke-linecap="round"/>
  <circle cx="123" cy="51" r="2.2" fill="#FAF6F0" stroke="#B6AB9C" stroke-width="0.85"/>
</svg>`;

/** Curvy 阳刻 sculpted white-plaster ribbon for floating tip banners. */
export const SVG_RELIEF_TIP_RIBBON = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 340 42">
  <defs>
    <linearGradient id="rlTipFace" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="#FFFFFF"/>
      <stop offset="50%" stop-color="#F7F4EE"/>
      <stop offset="100%" stop-color="#E5DFD5"/>
    </linearGradient>
  </defs>
  <path d="M 16,21 C 10,9 26,4 74,6 C 148,10 226,2 296,6 C 324,8 334,15 330,24 C 326,33 302,35 256,33 C 186,38 112,31 46,35 C 20,36 10,30 16,21 Z" fill="#7D7468" fill-opacity="0.26" transform="translate(2.8,3.6)"/>
  <path d="M 16,21 C 10,9 26,4 74,6 C 148,10 226,2 296,6 C 324,8 334,15 330,24 C 326,33 302,35 256,33 C 186,38 112,31 46,35 C 20,36 10,30 16,21 Z" fill="#958C80" fill-opacity="0.34" transform="translate(1.3,1.8)"/>
  <path d="M 16,21 C 10,9 26,4 74,6 C 148,10 226,2 296,6 C 324,8 334,15 330,24 C 326,33 302,35 256,33 C 186,38 112,31 46,35 C 20,36 10,30 16,21 Z" fill="url(#rlTipFace)" stroke="#C2B9AC" stroke-width="1.1"/>
  <path d="M 22,12 C 56,5 128,11 206,6 C 258,4 298,6 320,11" fill="none" stroke="#FFFFFF" stroke-width="2.1" stroke-linecap="round"/>
</svg>`;

/** Soft velvety radial-gradient midnight aurora backdrop for Dark Glass (zero hard circular edges). */
export const SVG_DARKGLASS_BACKDROP = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 360 800" preserveAspectRatio="none">
  <defs>
    <radialGradient id="dgOrb1" cx="14%" cy="10%" r="48%">
      <stop offset="0%" stop-color="#6C63FF" stop-opacity="0.46"/>
      <stop offset="45%" stop-color="#4F46E5" stop-opacity="0.18"/>
      <stop offset="100%" stop-color="#4F46E5" stop-opacity="0"/>
    </radialGradient>
    <radialGradient id="dgOrb2" cx="92%" cy="22%" r="46%">
      <stop offset="0%" stop-color="#22D3EE" stop-opacity="0.34"/>
      <stop offset="48%" stop-color="#0EA5E9" stop-opacity="0.13"/>
      <stop offset="100%" stop-color="#0EA5E9" stop-opacity="0"/>
    </radialGradient>
    <radialGradient id="dgOrb3" cx="8%" cy="52%" r="44%">
      <stop offset="0%" stop-color="#EC4899" stop-opacity="0.24"/>
      <stop offset="50%" stop-color="#A855F7" stop-opacity="0.10"/>
      <stop offset="100%" stop-color="#A855F7" stop-opacity="0"/>
    </radialGradient>
    <radialGradient id="dgOrb4" cx="88%" cy="74%" r="46%">
      <stop offset="0%" stop-color="#2DD4BF" stop-opacity="0.28"/>
      <stop offset="50%" stop-color="#0D9488" stop-opacity="0.10"/>
      <stop offset="100%" stop-color="#0D9488" stop-opacity="0"/>
    </radialGradient>
    <radialGradient id="dgOrb5" cx="46%" cy="96%" r="48%">
      <stop offset="0%" stop-color="#6366F1" stop-opacity="0.36"/>
      <stop offset="52%" stop-color="#3B82F6" stop-opacity="0.12"/>
      <stop offset="100%" stop-color="#3B82F6" stop-opacity="0"/>
    </radialGradient>
  </defs>
  <rect x="0" y="0" width="360" height="800" fill="url(#dgOrb1)"/>
  <rect x="0" y="0" width="360" height="800" fill="url(#dgOrb2)"/>
  <rect x="0" y="0" width="360" height="800" fill="url(#dgOrb3)"/>
  <rect x="0" y="0" width="360" height="800" fill="url(#dgOrb4)"/>
  <rect x="0" y="0" width="360" height="800" fill="url(#dgOrb5)"/>
</svg>`;

/** Polished crystalline specular glass refraction overlay for Dark Glass SurfaceCards. */
export const SVG_DARKGLASS_CARD_GLASS = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 320 180" preserveAspectRatio="none">
  <defs>
    <linearGradient id="dgGlassDepth" x1="0%" y1="0%" x2="0%" y2="100%">
      <stop offset="0%" stop-color="#E6F2FF" stop-opacity="0.12"/>
      <stop offset="28%" stop-color="#BFD9FF" stop-opacity="0.03"/>
      <stop offset="72%" stop-color="#071024" stop-opacity="0.04"/>
      <stop offset="100%" stop-color="#030712" stop-opacity="0.22"/>
    </linearGradient>
    <linearGradient id="dgDiagSheen" x1="0%" y1="0%" x2="80%" y2="100%">
      <stop offset="0%" stop-color="#FFFFFF" stop-opacity="0.20"/>
      <stop offset="24%" stop-color="#E0F2FE" stop-opacity="0.07"/>
      <stop offset="46%" stop-color="#FFFFFF" stop-opacity="0"/>
      <stop offset="100%" stop-color="#FFFFFF" stop-opacity="0"/>
    </linearGradient>
    <linearGradient id="dgStreak" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="#FFFFFF" stop-opacity="0"/>
      <stop offset="45%" stop-color="#E0F2FE" stop-opacity="0.07"/>
      <stop offset="55%" stop-color="#FFFFFF" stop-opacity="0.10"/>
      <stop offset="65%" stop-color="#FFFFFF" stop-opacity="0"/>
    </linearGradient>
    <linearGradient id="dgTopRim" x1="0%" y1="0%" x2="100%" y2="0%">
      <stop offset="0%" stop-color="#FFFFFF" stop-opacity="0.16"/>
      <stop offset="22%" stop-color="#FFFFFF" stop-opacity="0.62"/>
      <stop offset="58%" stop-color="#BAE6FD" stop-opacity="0.34"/>
      <stop offset="100%" stop-color="#FFFFFF" stop-opacity="0.08"/>
    </linearGradient>
    <linearGradient id="dgBotRim" x1="0%" y1="0%" x2="100%" y2="0%">
      <stop offset="0%" stop-color="#7DD3FC" stop-opacity="0.04"/>
      <stop offset="65%" stop-color="#7DD3FC" stop-opacity="0.18"/>
      <stop offset="100%" stop-color="#A5B4FC" stop-opacity="0.24"/>
    </linearGradient>
  </defs>
  <rect x="0" y="0" width="320" height="180" fill="url(#dgGlassDepth)"/>
  <path d="M 0,0 L 210,0 L 96,180 L 0,180 Z" fill="url(#dgDiagSheen)"/>
  <path d="M 185,0 L 245,0 L 130,180 L 82,180 Z" fill="url(#dgStreak)"/>
  <rect x="10" y="0.5" width="300" height="1.5" rx="0.75" fill="url(#dgTopRim)"/>
  <rect x="14" y="178" width="292" height="1.2" rx="0.6" fill="url(#dgBotRim)"/>
</svg>`;

/** Compact crystalline specular glass sheen for Dark Glass PetTiles. */
export const SVG_DARKGLASS_TILE_GLASS = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 120" preserveAspectRatio="none">
  <defs>
    <linearGradient id="dgTileSheen" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="#FFFFFF" stop-opacity="0.24"/>
      <stop offset="38%" stop-color="#E0F2FE" stop-opacity="0.06"/>
      <stop offset="60%" stop-color="#FFFFFF" stop-opacity="0"/>
      <stop offset="100%" stop-color="#020617" stop-opacity="0.18"/>
    </linearGradient>
  </defs>
  <rect x="0" y="0" width="100" height="120" fill="url(#dgTileSheen)"/>
  <rect x="8" y="0.5" width="84" height="1.5" rx="0.75" fill="#FFFFFF" fill-opacity="0.52"/>
</svg>`;
