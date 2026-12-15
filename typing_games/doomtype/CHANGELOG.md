# DoomType — Iteration Changelog

Tracks every version bump and independent subagent browser-playtesting iteration (up to 20 rounds, stopping only when an independent subagent reports nothing left to fix or improve).

## v0.1.0 (Initial Build)
- Built HTML5 Canvas + JS pixel-art DOOM/Quake center-defense typing survivor.
- Generated 10 transparent pixel-art PNG sprites via ComfyUI (`slayer`, `imp`, `pinky`, `shield_trooper`, `cacodemon`, `revenant`, `mancubus`, `shambler`, `cyberdemon`, `medkit`).
- Implemented heated non-stop word-stream typing engine (`typing.js`), 13 DOOM/Quake weapons (`weapons.js`), escalating enemy waves + recharging shield + medkits + manual `[TAB]` Level-Up (`game.js`), 1280×720 pixel-art renderer (`render.js`), and 3 DOOM MP3 tracks (`audio.js`).

## v0.1.1 (Independent QA Round 1 Fixes + Authentic DOOM II SFX)
- Extracted 11 authentic DOOM II WAV SFX from `UZDoomPB4/UZDoom64/DOOM2.WAD` (`pistol`, `shotgun`, `ssg`, `plasma`, `rocket`, `boom`, `bfg`, `flame`, `rail`, `medkit`, `hurt`).
- Fixed all 11 defects reported by Round 1 Independent QA (`7ee510f7`): 3 distinct stat cards at 12-gun cap, `dirty` flag for kept partials, clipped + auto-scrolling typing chips, modal click-zone isolation, persistent Level-Up draft preventing `Esc`+`Tab` reroll, Thunderbolt beams + chain-lightning arcs, GREEN highlight for completed multi-word phrases, clean `TypingStream.clear()`, full-HP medkit shield overflow, safe `audio.js` fallback, and `rollUniquePhrase` fallback collision guard.

## v0.1.2 (Browser Playtest Iteration 1 — Major Visual, Juice & Bug Polish)
- **Sprites:** Regenerated & cleaned `slayer.png` (removed grey halo & blue shadow) and hand-crafted an authentic retro pixel-art `cacodemon.png`.
- **Visuals & Juice:** Cached crisp white-silhouette offscreen hit-flash per sprite (zero ugly white boxes!), pre-rendered hellstone tiled floor with cracks + glowing crimson center rune pad + vignette, elliptical ground shadows, persistent blood splatters & blast scorch decals, enemy walk/hover bob + horizontal facing flip + soft separation, Slayer facing flip + recoil kick + jagged muzzle flash cone, distinct glowing projectile streaks/halos, pulsing target-lock reticle, outlined damage numbers on ALL hits, red hurt / cyan shield edge-vignette flashes, typing WPM & Streak HUD + volley green border flash, and polished Title screen.
- **Bugs Fixed:** `completedDirty` flag preventing 60Hz pause-starvation on 4+ kept partial words, duplicate unneeded partial words colored RED in `classifyTokens()`, `Tight Choke` preserving 0-spread on Railgun/BFG, `Enter` setting `dirty=true`, persistent BGM controls (never covered by blinking Level-Up), early WAV `ArrayBuffer` prefetch on load, `case "rocket":` synth fallback, updated typing bar legend, and cache-busted fresh Chromium profile in `tools/browser_test.mjs`.

## v0.1.3 (Browser Playtest Iteration 2 — Collision, Splash, Backspace & Visual Polish)
- **Collision & Balance Fixes:** Upgraded projectile collision to exact segment-to-circle (`distPointToSegment`) so Railgun/Thunderbolt never tunnel past Imps at low FPS; tracked `splashHitIds` + `boomPlayed` so piercing+splash weapons never multi-detonate on the same enemy or stack boom SFX; fixed `TypingStream.backspace()` so editing an in-progress word doesn't set `completedDirty`.
- **Polish Improvements:** Added bespoke flickering fire-jet visuals for `flame` and hyper-velocity violet lance streaks for `rail`, switched HUD WPM to a responsive rolling 15-second window (`-- WPM` before 1s, `averageWpm()` on Game Over), added steel-grey vs. violet armor-pierce damage number color coding, renamed `"Grenade Launch"` → `"Grenade Launcher"`, and added `shield_trooper` to the Title screen bottom-right for 4-corner symmetry.

## v0.3.2 (Universal Floating Text De-Overlap)
- Added automatic collision-aware vertical de-overlap in `DoomTypeGame.spawnFloat()` so simultaneous `RELOAD`, `FULL HP` / `+HP` / `+SHD` medkit, and combat floats never overlap each other.

## v0.3.1 (Independent QA v0.3.0 Fixes)
- Vertically staggered simultaneous `RELOAD <GUN>!` floating labels (`-18px` per simultaneous reload, playing one clean reload SFX per volley) so multi-gun reloads never overlap.
- Ignored Space key cleanly in `DoomTypeGame.handleKey` (no spurious `charsTyped`/WPM inflation or keystroke SFX) and rebuilt `release/doomtype_0.3.1_web.zip` cleanly.

## v0.3.0 (Auto-Fire Survivor Loop + Spaceless Typing Reload)
- **Auto-Fire + Magazine System (`weapons.js`, `game.js`):** All 13 DOOM/Quake guns now have magazine capacities (`maxAmmo`) and auto-fire cadences (`fireInterval`)—loaded guns automatically fire at enemies survivor-style!
- **Spaceless Typing = Reloading (`game.js`, `audio.js`, `render.js`):** Matching a gun's spaceless trigger reloads its magazine to full (`RELOAD!` cyan float + authentic DOOM II `DSSGCOCK` pump SFX + immediate ready-to-fire reset).
- **Arsenal Ammo UI & New Upgrades (`render.js`, `weapons.js`):** Added live `ammo/maxAmmo` counters, blinking red `EMPTY!` alerts, and slim bottom ammo gauge bars on every gun card; added `Extended Mag` & `Rapid Cycle` gun modifiers and the `Auto-Loader (+20% Fire Rate & +25% Mag Size)` player upgrade.

## v0.2.0 (Spaceless Stream Typing + 9,275-Word Hunspell Dictionary + Randomized Starters)
- **Spaceless Typing Engine (`typing.js`):** Removed spaces from all gun triggers and switched to a greedy longest-word spaceless stream scanner (`segmentSpaceless`)—just type continuous letters (`a-z`) non-stop! Order-independent multi-word matching, auto junk purging, and partial-match preservation all work seamlessly without spaces (pressing Space is harmlessly ignored).
- **Real English Dictionary (`web/assets/dictionary.txt`):** Replaced the hardcoded word list with **9,275 real 3–6 letter English words** extracted from Hunspell `en_US.dic` (the same dictionary engine Chrome uses) intersected with `/usr/share/dict/american-english`, loaded dynamically via `fetch("assets/dictionary.txt")`.
- **Per-Run Randomized Starters (`weapons.js`):** Every new game now rolls brand-new random dictionary words for ALL guns—including all 3 starter guns (Pistol, Combat Shotgun, Plasma Rifle)—with strict substring-free collision checks so spaceless segmentation is always unambiguous.

## v0.1.5 (LAN Server Launcher Script)
- Added `scripts/serve.sh` to start the DoomType web server bound to `0.0.0.0` (LAN-accessible, default port `8080`, overrideable via `./scripts/serve.sh <port>`) and print both local and LAN URLs.

## v0.1.4 (Browser Playtest Iteration 3 — Splash Origin, Game Over Lockout & Card Stats)
- **Splash Hit Fix:** Anchored splash blast FX & radius check at the hit enemy `(e.x, e.y)` and guaranteed the directly hit enemy always receives splash damage (fixes fast Thunderbolt/Volatile Railgun overshoot).
- **Game Over Lockout:** Added a `0.75s` retry lockout (`gameOverLock`) on entering `GAMEOVER` so typing `Space`/`r` mid-death never accidentally dismisses the run summary.
- **Level-Up Card Clarity:** Surfaced active `Prc`, `Spl`, `Burn`, and `AP` mutated stats directly on Level-Up weapon cards and cleaned hardcoded numeric counts out of static weapon `desc` text.

*(Next: Browser Playtester Iter 4 verification!)*
