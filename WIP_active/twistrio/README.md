# Cato & Fatty (Twistrio)

An original Android-first **Tactile Papercraft / Split-Pin Toybox** microgame anthology starring **Cato & Fatty**, built with **React + Vite + Phaser 3**.

## Quick Start (LAN Dev Server for Android)
```bash
./script/start_dev.sh
```
Serves on `0.0.0.0:43827` over auto-generated local **HTTPS** (required by Android Chrome for `DeviceOrientation` / `DeviceMotion` sensors) with `Cache-Control: no-store` edit-and-refresh HMR.

## Verification & APK Build
```bash
npm test
./build.sh
```
Outputs signed, zipaligned Android APK to `release/twistrio_v<VERSION>.apk`.

## Changelog
- **v0.3.15** — `Crack It!` Text-Free Treasure-Reveal Win Presentation:
  - Removed the floating `OPEN!` text in `crack_it.js` in favor of a pure visual payoff: rotating golden treasure rays bursting from the vault, 4-point cut-paper sparkles, a lively bobbing snack reveal, and a double victory hop from Fatty.
- **v0.3.14** — Style #1 Papercraft Start Menu `PLAY` Medallion:
  - Replaced the glossy metallic CSS radial-gradient `.play-medallion` button with a bespoke matte layered scalloped papercraft badge (`ui_play_medallion.png`) in `src/App.jsx` and `src/styles/papercraft.css`.
- **v0.3.13** — Minimal Hub UI Text & `AGENTS.md` Principle:
  - Removed redundant `CHAPTERS` subtitle under `STORY` and `SOUND` subtitle under `CONFIG` on the Play Mode hub (`src/App.jsx`).
  - Added **Minimal On-Screen Text** and **Always Deploy to Moto G** rules to `AGENTS.md`.
- **v0.3.12** — Chapter 2 (*Spooky Sunday Night*) & Chapter 3 (*After the Storm*) 4-Panel Story Manga & `DESIGN_ROADMAP.md`:
  - Added `DESIGN_ROADMAP.md` codifying the 3-chapter progression, multi-phase Boss Standard, and `Fence Repair!` (`Drag → Twist → Tap`) blueprint.
  - Generated 8 bespoke Style #1 tactile papercraft story manga panels (`ch2_p1..p4.jpg`, `ch3_p1..p4.jpg`) with full character continuity from Chapter 1 and wired `chapter_2` & `chapter_3` into `src/core/stories.js`.
- **v0.3.11** — `Crack It!` Full Style #1 Papercraft Bank Safe & Heist Floor Overhaul:
  - Replaced all procedural Canvas2D box/dial textures with 5 bespoke Style #1 papercraft sprites: riveted vintage bank safe cabinet with stubby feet, left brass barrel hinges & recessed vault cavity (`ci_safe_body.png`), armored safe door with right-edge locking bolts & brass handle (`ci_safe_door.png`), centered brushed-brass & cream combination dial (`ci_safe_dial.png`), inward-pointing coral target badge (`ci_target_notch.png`), and a warm honey-kraft wooden floor + woven rug (`ci_vault_floor.png`).
  - Removed outdoor green hills (`showHills: false`) and grounded the safe and Fatty cleanly on the indoor heist floor with contact shadows and a warm golden vault glow on open.
- **v0.3.10** — `Don't Wake Fatty!` Full Style #1 Papercraft Layout Overhaul & `minigame_status.md`:
  - Replaced code-drawn fulcrum triangle & seesaw planks with bespoke layered Style #1 papercraft sprites (`dw_fulcrum.png`, `dw_plank_wood.png`, `dw_plank_slippery.png`) and grounded the fulcrum pedestal firmly into the green papercraft hills with a soft contact shadow.
  - Added gently drifting stitched papercraft afternoon clouds (`dw_cloud.png`) to warm up the upper sky diorama.
  - Added concise `minigame_status.md` tracking polish status across all 11 microgames.
- **v0.3.9** — `Pour Tea!` Cozy Grounded Layout & Curved Pour Overhaul:
  - Grounded the teacup on a Style #1 papercraft wooden tabletop + coral gingham table runner (`swat_picnic_table.png`) with a soft saucer contact shadow.
  - Fixed inverted scale & framing: teapot enlarged (`244×185` at `CX + 54, 266`) and teacup proportioned naturally beneath it (`220×167` at `CX - 30, 488`).
  - Upgraded the hollow glass bowl with a soft frosted-glass backing, subtle left glass sheen, and crisp stitched dashed target lines instead of a flat cyan bar.
  - Replaced the rigid vertical pour bar with a curved quadratic pouring arc, specular highlight, and animated tea surface ripple/splash droplets.
- **v0.3.8** — `Pour Tea!` Pure Water-Level Timeout Win Condition:
  - Added optional `logic.evaluateTimeout()` hook to `MicrogameRunnerScene` (`src/runtime/phaser_host.js`).
  - Removed `holdSec` / `holdTimer` and the `!pouring` angle requirement from `Pour Tea!` (`src/packs/core_toybox/games/pour_tea.js`): winning now depends strictly on whether the tea level is inside the green target band when the timer runs out (while still failing immediately on overflow).
  - Tightened `Pour Tea!` round timers (`3.6s` / `3.4s` / `3.2s`) to keep the finish snappy.
- **v0.3.7** — Full Chapter 1 Microgame Papercraft Art Audit & Replacement (All 9 Procedural Microgames + Cozy Teacup):
  - **`Pour Tea!`:** Replaced the bare geometric teacup outline with a rich cozy Style #1 papercraft hollow-glass teacup & polka-dot scalloped saucer (`pour_teacup.png` with stitched coral rim, brass-brad C-handle, and scalloped base) matching the handmade teapot.
  - **All 8 Remaining Procedural Microgames Upgraded to Bespoke Style #1 Papercraft Sprites:**
    - `Slice Cake!` — scalloped paper doily plate + split top-down layered paper strawberry shortcake (`slice_plate.png`, `slice_cake_left.png`, `slice_cake_right.png`).
    - `Snip Yarn!` — corrugated kraft wall shelf with potted layered monstera plant (`yarn_shelf_plant.png`).
    - `Squish Bubble!` — translucent-look layered vellum/paper pastel soap bubble (`squish_bubble.png`).
    - `Boop Snoot!` — corrugated cardboard cat box with masking tape & paw stamp + woven yarn ball decoy (`boop_cardboard_box.png`, `boop_yarn_ball.png`).
    - `Swat Fly!` — kraft picnic tabletop with scalloped gingham placemat, crinkled-wing googly-eyed fly & retro woven fly swatter (`swat_picnic_table.png`, `swat_fly_bug.png`, `swat_fly_swatter.png`).
    - `Catch Sun!` — stitched terracotta flowerpot with brass brad & smiling button-eyed layered sunflower (`catch_sun_pot.png`, `catch_sun_flower.png`).
    - `Shake Off!` — scalloped wool/cat-fur cut-paper lint tufts (`shake_fuzz.png`).
    - `Boss: Pancake Tower!` — fluffy golden layered pancake, cast-iron skillet with kraft handle & brass brad, and melty butter pat (`boss_pancake.png`, `boss_skillet.png`, `boss_butter.png`).
- **v0.3.6** — `Pour Tea!` Hollow Clear-Glass Papercraft Teacup, Cozy Handmade Teapot & Real Quadratic Pouring Physics:
  - Replaced the opaque teacup + pasted meter box with a **hollow clear-glass Style #1 papercraft teacup** (`pour_teacup.png`) and geometry-masked bowl interior—amber tea and the green target band now fill the actual curved teacup seamlessly with **zero extra cap line, zero teal rim stripe, and zero side ticks**.
  - Upgraded the teapot (`pour_teapot.png`) to a warmer, chubbier handmade storybook papercraft design (coral/peach layered panels, cream polka dots, stitched flower, mustard lid, brass split-pin brad).
  - Replaced the flat linear pour with a **real quadratic tilt curve (`10° → 80°`)**: gentle tilt (`18°`) gives a slow delicate trickle (`3.5–5px` stream) for fine-tuning, while a steep tilt (`75–80°`) gushes ~40× faster (`21px` stream).
- **v0.3.5** — `Pour Tea!` Full Style #1 Papercraft Upgrade & Variable-Thickness Pour Stream:
  - Replaced procedural teapot & teacup textures with bespoke Style #1 layered construction-paper sprites (`src/assets/pour_teapot.png` with coral body, wavy cream band, mustard lid & brass brad; `src/assets/pour_teacup.png` with cream teacup, teal rim stripe, mustard scallop trim, left C-handle & layered saucer).
  - Tea pour stream now scales thickness dynamically with left-tilt angle (`5px` gentle trickle → `15px` full pour) from the exact rotated spout tip.
- **v0.3.4** — Proper Pinching Hand Icon: replaced the hand-coded SVG claw with a crisp generated 5-finger pinching-hand silhouette (`src/assets/icon_pinch.png`) with clean inward pinch arrows, matching the flat cut-paper look of Tap and Slice on the entry wheel and `PINCH` badge.
- **v0.3.3** — `Pour Tea!` Gameplay Fix: pouring now triggers **only on left tilt** (`smoothAngle < 0`) and immediately fails (`TOO MUCH!`) the instant tea crosses above the top target line instead of waiting for timeout.
- **v0.3.2** — Matching Cut-Paper Pinch Hand Icon, `Pour Tea!` Teacup Upgrade & Shorter `Don't Wake Fatty!` Tier 1–2 Timers:
  - **Pinch Hand Icon (`src/core/control_icons.jsx`):** Replaced the diagram-style arrows with a matching cut-paper side-view pinching hand (curved index + thumb closing on a bubble).
  - **`Pour Tea!` (`pour_tea.js`):** Replaced the floating circle with a proper curved papercraft C-handle tucked behind a textured cream paper teacup, plus accurate spout-tip stream tracking.
  - **`Don't Wake Fatty!` (`dont_wake.js`):** Shortened Tier 1 (`3.2s` / `3.7s`) and Tier 2 (`3.8s–4.6s`) survival timers so early rounds feel brisker and more approachable.
- **v0.3.1** — Entry Wheel Polish: dropped the thick off-center rotate arrow (the wheel naturally reacts to phone tilt), dead-centered the Tap, Slice, and Pinch icons inside their 3 color sectors (`r=72`, larger scale), and redrew the Pinch icon as two crisp opposing inward arrows squeezing a center bubble.
- **v0.3.0** — Mode Hub (`Story`, `Survival`, `Play Minigame`, `Config`), Gradual Unlock Progression, Bigger Cato & Fatty Title Diorama & Auto-Recenter:
  - **Title Screen Cleanup & Bigger Duo:** Removed the top-right `◎` recenter pin and bottom-right gear icon from the entry screen; expanded **Cato & Fatty** larger, wider, and higher across the lower diorama.
  - **Auto-Recenter per Microgame:** `MicrogameRunnerScene` now automatically recenters twist neutral right when each microgame's 3-2-1 prep begins (adapting to any holding angle while preserving pre-tilt during countdown).
  - **Tactile 2×2 Mode Hub (`src/App.jsx`):** Tapping `PLAY` now opens a papercraft scrapbook hub with **Story** (Chapter Select), **Survival** (endless mode unlocked on Chapter 1 clear), **Play Minigame** (3-column compact icon grid of unlocked games + Boss with control badges & personal bests), and **Config** (Settings dialog).
  - **Progression Store (`src/core/progress_store.js`) & Story Chapter Clear:** Encountering any microgame in Story immediately unlocks it in `Play Minigame`; defeating the Chapter 1 Boss triggers a celebratory **Chapter Clear!** victory screen and unlocks Survival Mode + Boss practice.
- **v0.2.1** — Fixed missing `PAPER_PALETTE` keys (`creamLight`, `kraftLight`, `kraftLightCss`, `sage`, `sageCss`) so all 9 new games & swipe trail render true Style #1 papercraft colors (no black fallbacks), added inline SVG favicon to eliminate `/favicon.ico` 404, auto-fit long ribbon prompt text, and cleared prep-countdown overlap in `Boss: Pancake Tower!` & `Boop Snoot!`.
- **v0.2.0** — Full Chapter 1 (*Drowsy Afternoon*) 10-Microgame + Boss Roster, Multi-Touch Gesture SDK, Minimalist Fatty Sketch Icon & Full-Screen Portrait Manga:
  - **Minimalist Fatty Sketch App Icon:** Simplified launcher icon to a clean charcoal-sepia ink sketch of Fatty's face (yellow headband, 3-leaf sprout, blush cheeks) on seamless warm kraft-cream (`#F4E4CD`) across all Android densities.
  - **Portrait Comic Polish:** Regenerated `ch1_p1.jpg` in 3:4 portrait matching Cato's exact Style #1 papercraft model (denim jeans, consistent proportions with `cato_happy.png` & `ch1_p3.jpg`) and expanded `StoryBookOverlay` to fill the portrait screen cleanly.
  - **Unified Multi-Touch Gesture SDK (`src/core/gesture_input.js`):** Single-owner Tap (ripple), Slice (cut-paper slash trail + segment intersection), and 2-finger Pinch recognizer wired into `PhaserMicrogameHost` (`activePointers: 3`).
  - **8 New Chapter 1 Microgames + Boss (`src/packs/core_toybox/games/`):**
    - *Slice:* `Slice Cake!` (`slice_cake.js`), `Snip Yarn!` (`snip_yarn.js`)
    - *Pinch:* `Squish Bubble!` (`squish_bubble.js`)
    - *Tap:* `Boop Snoot!` (`boop_snoot.js`), `Swat Fly!` (`swat_fly.js`)
    - *Twist/Tilt:* `Pour Tea!` (`pour_tea.js`), `Catch Sun!` (`catch_sun.js`), `Shake Off!` (`shake_off.js`)
    - *Chapter 1 Boss (Round 10, restores +1 heart):* `Boss: Pancake Tower!` (`boss_pancake_tower.js`)
- **v0.1.24** — Illustrated Style #1 Papercraft Comic-Book Intro (*Drowsy Afternoon*), True Side-View Papercraft Snacks & `Don't Wake Fatty!` Rename:
  - **Side-View Papercraft Snacks:** Regenerated `treat_pizza.png`, `treat_burger.png`, and `treat_cake.png` as authentic flat eye-level **side-view** Style #1 layered construction-paper cutouts matching Fatty and the safe diorama.
  - **Illustrated Cartoon-Book Reader (`StoryBookOverlay` + `stories.js`):** Upgraded to a full-bleed 4:3 illustrated papercraft picture-book page-turner (`1 / 4` → `4 / 4`, Back, Skip, tap-to-turn) with 4 bespoke comic-book illustrations (`src/assets/stories/ch1_p1..p4.jpg`) of Cato & Fatty negotiating their **Chapter 1: Drowsy Afternoon** plans.
  - **Renames:** Renamed Chapter 1 to **Drowsy Afternoon** and `Don't Wake!` to **`Don't Wake Fatty!`**.
- **v0.1.23** — Reusable Cartoon-Book Storytelling Engine (`StoryBookOverlay`) & Stage → Chapter Rename:
  - **Unified Comic Storytelling Component:** Created `src/core/story_book.jsx` (`StoryBookOverlay`) and declarative `src/core/stories.js` so any chapter intro/outro is pure data (reusable Style #1 papercraft multi-panel comic page with stop-motion actors, cut-paper speech bubbles, SFX stamps, tap-to-advance, and `SKIP ▸▸`).
  - **Chapter 1 Intro (*Drowsy Sunday*):** Added a 3-panel Sunday comic strip starring Cato & Fatty that plays when tapping Chapter 1 before launching the run.
  - **Stage → Chapter Rename:** Renamed `SELECT STAGE` / `STAGE 1` to `SELECT CHAPTER` / `CHAPTER 1` across `App.jsx`, `core_toybox/index.js`, and `papercraft.css`.
- **v0.1.22** — Added a gently floating, staggered `z Z z` sleep animation drifting up from sleeping Fatty on the start screen.
- **v0.1.21** — Switched start-screen Fatty to cozy sleeping (`fatty_sleep.png`) and stationary beside Cato.
- **v0.1.20** — Renamed to **Cato & Fatty** & Start Screen Duo Showcase:
  - **Official Branding:** Updated title ribbon (`CATO & FATTY`), Android launcher label (`Cato & Fatty`), web page title, and `README.md`.
  - **Start Screen Duo:** Added animated papercraft **Fatty** (`fatty_awake.png`) beside **Cato** (~30% larger) along the bottom hills, each with a tilted cut-paper brass-pinned name tag (`CATO` / `FATTY`) above their head; moved version mark cleanly to top-left.
- **v0.1.19** — Fixed `Crack It!` win-reveal snack scaling (aspect-preserving `treatBaseScale` so Pizza/Burger/Cake sits cleanly inside the open safe cavity) and hid tumbler pips on win so `OPEN!` never overlaps them.
- **v0.1.18** — Adaptive Full-Bleed APK Icon, `Crack It!` Overhaul (Fatty Back-View + Multi-Lock + Snack Safe Reveal) & `Don't Wake!` Heart Win Animation:
  - **Android Adaptive Launcher Icon:** Added `mipmap-anydpi-v26/ic_launcher.xml` & `ic_launcher_round.xml` with `@color/ic_launcher_background` (`#529B95`) and full-bleed `mipmap-*/ic_launcher_foreground.png` (`mdpi`–`xxxhdpi`), eliminating Android 8+'s ugly white-circle legacy shrinking.
  - **`Crack It!` Redesign (`crack_it.js`):** Added Style #1 papercraft **Fatty back-view** (`fatty_back.png`) gripping the safe dial, multi-lock sequential cracking (Lv.1–2: 1 lock, Lv.3–5: 2 locks, Lv.6+: 3 locks with alternating CW/CCW targets & brass tumbler pips + shorter timers), and an **"OPEN!" hinged safe-door reveal** unveiling a random papercraft snack (**Pizza**, **Burger**, or **Cake**).
  - **On-Success Animations (`phaser_host.js`, `dont_wake.js`, `AGENTS.md`):** Wired `onOutcome()` in `MicrogameRunnerScene._finalize()`, added Fatty's bouncy coral heart (`♥`) win animation in `Don't Wake!`, and codified the mandatory **"On Success" Animation** & **Art Consistency** rules in `AGENTS.md`.
- **v0.1.17** — Home Entry Wheel Polish, Stage Select (`Drowsy Sunday`), Persistent Top Hearts HUD, Control Hint Badges & Snappy Failure Clear:
  - **Restored Hero Wheel + Hand Icons:** Brought back the bold sweeping cream twist arrow on the tri-color gear wheel and added cut-paper **Tap**, **Slice**, and **Pinch** hand icons on the 3 outer sectors (`src/core/control_icons.jsx`).
  - **Peeking Cato Fix:** Anchored bottom-left Cato flush to the bottom corrugated cardboard frame (`overflow: hidden`) so she peeks up smoothly like a paper puppet instead of floating cut in half.
  - **Stage Select Page:** Clicking `PLAY` now opens a **Select Stage** board with Stage 1 (**Drowsy Sunday**) pinned on the top-left.
  - **Always-Visible Top Hearts HUD:** Moved the 4 hearts to a persistent top-left HUD bar visible across intermission, play, and result.
  - **Microgame Control Hint Badge:** Added a shared `ControlBadge` (matching icon + word, e.g., `TWIST`) in the intermission card and subtly above the fuse timer during play.
  - **Instant Failure Clear:** `Don't Wake!` now pops a crisp paper burst and immediately clears the fallen Fatty sprite (`sdk.lose(90)`), and `result` clears failed microgames right away.
- **v0.1.16** — Stacked the golden `LV.N` medallion cleanly above a single-line `white-space: nowrap` `LEVEL UP!` coral ribbon so it never wraps into two lines on `360px` mobile viewports.
- **v0.1.15** — **Made in Cato** Home Redesign, Big `LEVEL UP!`, Settings Dialog & New Papercraft App Icon:
  - **Game Branding:** Renamed display title & Android launcher label to **Made in Cato**.
  - **Multi-Tactile Hero Wheel:** Updated Home hero gear wheel wedges with cut-paper **Twist**, **Pinch**, and **Tap** icons.
  - **Cato & Settings Footer:** Replaced bottom practice medallions with an animated papercraft **Cato** mascot (bottom-left) and a **Gear Config Button** (bottom-right) opening a papercraft Settings dialog with persisted **Music & Sound** volume control (`0%–100%`).
  - **Bigger `LEVEL UP!` Banner:** Upgraded the level-up intermission to a bold full-stage takeover (`28px` ribbon, `68px` golden seal, 8 paper confetti shards, `1.75s` hold).
  - **New App Icon:** Replaced APK launcher icons across all `mipmap-*` densities with a handcrafted Style #1 papercraft **Cato & Fatty** gear-medallion icon.
- **v0.1.14** — Fixed `PhaserMicrogameHost.startMicrogame()` forwarding `level` (replacing leftover `tempo` parameter) so `MicrogameRunnerScene` and per-game `getDifficulty(level)` actually escalate across Level 1–2 (Tier 1), Level 3–5 (Tier 2 glossy teal plank), and Level 6+ (Tier 3 2-Fatty 350px lever).
- **v0.1.13** — Replaced global "Speed Up" (`tempo`) with **Level Up** (every 4 microgames) & **per-game `getDifficulty(level)` scaling**:
  - **High-Adrenaline `LEVEL UP!` Notification:** Bouncy coral folded ribbon + golden `LV.<N>` seal + bursting paper confetti pips + 5-note rising `levelup` fanfare + haptic double-pop on rounds 5, 9, 13, 17, 21+.
  - **Per-Game Difficulty Curves:** `phaser_host.js` now reads each microgame's `getDifficulty(level)` instead of globally dividing duration by tempo.
  - **`Don't Wake!` Scale & Longer 2-Cat Lever:** Level 1–2 → Difficulty 1 (`4.2s–4.8s`), Level 3–5 → Difficulty 2 (`4.8s–5.8s`, glossy teal plank), Level 6+ (round 21+) → Difficulty 3 (`5.6s+`, **longer `350px` lever** for fair 2-Fatty balance!).
- **v0.1.12** — Calibrated Matter.js friction sweet spot in `Don't Wake!` (`plankFriction` `0.003–0.008`, `cat.friction` `0.006–0.01`, `frictionAir` `0.007–0.011`) so Fatty settles smoothly when leveled while untouched rounds reliably slide off across all 3 tiers (fixing the `v0.1.11` stall).
- **v0.1.11** — Swapped `Don't Wake!` cat art to **Fatty** (Style #1 papercraft sleeping & startled sprites generated from `pet_source`, with 3 weight/size variants + Cato papercraft cutout prepared in `src/assets/sprites/`) and added tactile seesaw friction & air damping (`plankFriction` `0.018–0.045`, `frictionAir` `0.014–0.02`) so leveling the seesaw lets Fatty settle smoothly instead of ice-skating while untouched rounds still slide off reliably.
- **v0.1.10** — Fixed `3-2-1` prep recenter bug in `phaser_host.js`: sensors now recenter once at the *start* of the `3-2-1` countdown instead of at `GO!`, so players can physically pre-tilt / queue their opening move during `3-2-1` and have it take effect immediately when action begins.
- **v0.1.9** — Fixed Phaser's high Matter.js `restingThreshTangent` default (`6` → `0.1`, `restingThresh`: `4` → `0.5`) in `phaser_host.js` so sliding bodies below `6 px/frame` never falsely glue to tilted surfaces in `Don't Wake!`.
- **v0.1.8** — Fixed Matter.js `pause/resume` static-friction stall in `Don't Wake!`: disabled `frictionStatic` lock (`0`) on plank/cats and applied the initial downhill slide velocity on the first active frame after the `3-2-1` prep countdown so every tier smoothly glides off if untouched while preserving a fair catch window.
- **v0.1.7** — Added global `3, 2, 1` circular papercraft prep countdown & smoothed `Don't Wake!` difficulty curve:
  - **Read-the-Board Prep Countdown (`phaser_host.js`):** Every microgame now opens with a quick ~1s `3 → 2 → 1` circular papercraft countdown at top-center while displaying the live randomized setup (physics & timer paused until `GO!`, sensors auto-recentered on `GO!`).
  - **Smoothed `Don't Wake!` Curve (`dont_wake.js`):** Made Tier 1 brisker and more engaging, softened Tier 2/3 initial kick & 2-cat spacing for fair reaction time, and boosted counter-tilt authority (`1.15x`) for snappier saves.
- **v0.1.6** — Tuned Matter.js sliding friction & spawn offsets in `Don't Wake!` so cats glide smoothly down the pre-tilted seesaw (staying still now reliably drops the cat within ~1.4–2.2s across all breeds and tiers, while keeping a fair catch window).
- **v0.1.5** — Switched `Don't Wake!` to **Matter.js 2D physics** with unscripted sliding cats & tiered difficulty variants (`tier: 1 | 2 | 3`):
  - **Matter.js Per-Microgame Runtime:** Enabled Matter.js in `phaser_host.js` (auto-resumed only for `usesMatter: true` microgames) and wired `RunController` tier progression (`★ / ★★ / ★★★`, cycling 1→2→3 in Practice mode).
  - **Sliding Cats & Random Breeds/Weights:** Removed the ball — `Don't Wake!` now opens with a randomized pre-tilted seesaw (`±12°..±22°`) and 1–2 sleeping cats (`kitten`, `calico`, `chonky` tuxedo loaf — distinct art, sizes, masses, and friction) already sliding toward the cliff.
  - **3 Escalating Tiers:** Tier 1 (wide mustard plank, 1 random cat), Tier 2 (shorter glossy slippery plank, steeper tilt, 1 random cat), Tier 3 (2 random cats of different weights on the same seesaw).
- **v0.1.4** — Extracted reusable Style #1 papercraft & microgame building blocks for scaling up future microgames:
  - `paper_kit.js`: Added `PAPER_SHADOWS`, `withPaperShadow`, `drawPaperCutout`, `createPaperPlankTexture`, `createPivotedPaperSprite`, `drawRadialProgressArc`, and `spawnPaperConfetti`.
  - `microgame_helpers.js`: Added headless, unit-tested `createHoldZone` and `createTiltTrack` mechanic controllers.
  - `phaser_host.js`: Exposed shared `sdk.juice` (`pop`, `confetti`, `shake`).
  - `App.jsx` & microgames: Moved home medallion icons to data-driven `iconShapes` on each microgame module; refactored `Don't Wake!` and `Crack It!` onto the shared primitives.
- **v0.1.3** — Complete visual & sensor overhaul to match Style #1 (`demo/art/style_1_papercraft.jpg`):
  - **Boxless Home Screen:** Deleted all stacked officeware cards/status bars; replaced with one giant 60fps spinning tri-color papercraft gear wheel, arched folded coral ribbon, brass `PLAY` medallion, and die-cut toy medallions over Phaser's rolling teal paper hills.
  - **True Style #1 Papercraft Rendering:** Upgraded `PaperKit`, `Don't Wake!`, and `Crack It!` to 2x-DPR Canvas2D matte paper textures with organic fiber grain, soft directional `shadowBlur`, corrugated flute cardboard inner edges, arched folded ribbon banner, layered sleeping calico cat, and 3D metallic brass brads (zero black comic outlines).
  - **Silky-Smooth Moto G Sensors:** Added native 1-pole gravity LPF (`alpha=0.16`) + haptic-rumble suppression in `MainActivity.java` and frame-rate-independent `SensorInput.step(dt)` exponential smoothing; removed artificial seesaw wobble in `Don't Wake!` and tuned `Crack It!` hold to `0.25s`.
  - **Clean Root:** Removed `docs/art_concepts/index.html` and moved Vite's entry into `src/web/index.html`.
- **v0.1.2** — Enforced Top-Level Principles (`No Officeware` & `No Duplication`) in `AGENTS.md` and across the app: replaced SaaS-style Pack Shelf cards with a physical brass-pinned Twist Wheel, die-cut tabbed cardboard toybox folders, masking-tape strips, rubber stamps, and perforated paper ticket stubs; eliminated duplicated completion/timeout logic in `MicrogameRunnerScene`, shared `wrapDeltaDeg` between `SensorInput` and `crack_it`, injected version from `package.json`, and extracted shared `preparePlay` / `PaperLivesRow` helpers.
- **v0.1.1** — Added thin native Android WebView APK (`src/android/`, `build.sh`) with `TwistrioNative` accelerometer+gyro/geomag sensor bridge, haptic ticks, and Tactile Papercraft launcher icons (`ic_launcher` + `ic_launcher_round`). Fixed QA issues: reset ratchet haptics on early microgame exit (`×`), lowered microgame prompt banner to clear top-right `◎` button, and paused Pack Shelf gauge polling during active gameplay.
- **v0.1.0** — Phase 1 shell app: React papercraft shell UI, persistent Phaser 3 runtime, `SensorInput` (Android native bridge + mobile Web Gyro/Accel + ratchet haptics), `PaperKit` procedural papercraft renderer, `PackRegistry`, `RunController`, and 2 playable twist microgames (`DON'T WAKE!`, `CRACK IT!`).
