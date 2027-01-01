# Twistrio — Game Design Document

> **Target Platform:** Android (Primary — thin WebView APK/AAB; mobile browser for LAN dev testing; no PC keyboard/wheel fallback)  
> **Genre:** Gyroscopic Microgame Anthology (4-second tactile twist microgames)  
> **Art Direction:** Tactile Papercraft / Split-Pin Toybox ([style_1_papercraft.jpg](file:///home/chih/Workspace/git/games2/mods_WIP/twistrio/demo/art/style_1_papercraft.jpg))  
> **IP Policy:** 100% original theme, art, audio, and microgame designs.

---

## 1. High Concept & Design Pillars

**Twistrio** turns your Android phone into a physical **cardboard-and-paper split-pin toybox**. Players spin, tilt, and snap-twist the phone to clear rapid-fire 4-second microgames that escalate in speed and culminate in multi-stage Boss toys.

### Pillars
1. **0.3-Second Readability:** No tutorials or paragraphs. A 2-word imperative prompt (`DON'T WAKE!`, `CRACK IT!`, `POUR!`) plus unmistakable paper silhouettes communicate the goal instantly.
2. **Physical Toy Feel:** Every ~15° of rotation triggers a subtle mechanical haptic tick and dry paper/ratchet click so twisting the phone feels like turning a real brass dial.
3. **One Pure Control Grammar:** **Twist/Tilt** is always primary, with an optional **Single Tap** only when clearly marked — players never have to guess obscure multi-finger combos under a 4-second timer.
4. **Sustainable Modular Content:** Each microgame is a tiny, self-contained `Phaser.Scene` module inside a versioned Pack, making it fast to ship new microgames in batches and unlockable DLC packs.

---

## 2. Core Gameplay Loop

```
[PACK SELECT / TITLE]
        │
        ▼
[INTERMISSION STAMP CARD]  (1.2s — shows Lives, Round #, Tempo)
        │
        ▼
[2-WORD VERB FLASH]        (0.5s — e.g. "DON'T WAKE!" + Twist icon)
        │
        ▼
[MICROGAME ACTIVE]         (4.0s base, scales down with Tempo)
        │
   ┌────┴────┐
   ▼         ▼
 [WIN]     [LOSE]          (Lose 1 of 4 Paper-Heart Lives)
   └────┬────┘
        │
        ▼
Every 4–5 rounds: "SPEED UP!" (+15% tempo)
Every 10 rounds:  "BOSS TOY!" (15–20s multi-step twist microgame; clearing restores 1 Life)
0 Lives:          "RUN COMPLETE" (Score, Best, New Microgames unlocked in Practice Mode)
```

### Modes
- **Toybox Run (Arcade):** Endless escalating run through a Pack's microgames + Bosses.
- **Practice Shelf:** Replay any previously encountered microgame individually to chase speed/score medals.
- **Pack Shelf (DLC Store):** Browse installed Core Packs and unlockable DLC Packs as physical cardboard toyboxes.

---

## 3. Controls, Sensors & Haptics

All microgames read from one unified **`SensorInput`** owner (no microgame reads raw browser/Android APIs directly):

| Signal | Meaning | Android APK (Native) | Android Mobile Web (Dev) |
| :--- | :--- | :--- | :--- |
| `angle` | Relative twist angle (deg, continuous, unwrapped) | Gyroscope Z integration + Accel gravity fusion | `DeviceOrientationEvent` (`alpha`/`gamma`/`beta`) |
| `angularVel` | Spin speed (deg/s) | Native Gyroscope Z | `DeviceMotionEvent.rotationRate` / derived delta |
| `tiltX`, `tiltY` | Gravity vector (`-1..1`) | Native Accelerometer | `DeviceMotionEvent.accelerationIncludingGravity` |
| `flick` | Sharp wrist snap trigger | Linear acceleration spike | `DeviceMotionEvent.acceleration` spike |
| `tap` | Optional 1-tap action | Touch event | Touch / Pointer event |
| `hapticTick(strength)` | Mechanical click feedback | Android `VibrationEffect.createPredefined(EFFECT_TICK)` | `navigator.vibrate(8)` |

- **Android-Only Input Policy:** No PC keyboard or mouse-wheel fallback controls. All gameplay tuning is designed exclusively for holding and twisting a real Android phone. (Mobile Chrome requires HTTPS or `adb reverse` on `localhost` for motion sensors; the thin Android APK shell provides native sensors with zero browser restrictions.)

- **Zero-Drift Calibration:** Each microgame optionally calls `sensors.recenter()` at round start so playing lying down, sitting, or standing feels natural.
- **Click-Wheel Ratchet:** When enabled by a microgame (dials, safes, wind-up keys), `SensorInput` emits a `hapticTick('light')` + click SFX every `15°` of rotation.

---

## 4. Art Direction: Tactile Papercraft / Split-Pin Toybox (Style #1)

Reference: [style_1_papercraft.jpg](file:///home/chih/Workspace/git/games2/mods_WIP/twistrio/demo/art/style_1_papercraft.jpg)

### Visual Grammar
- **Cardboard Toy Frame:** Corrugated warm-kraft border framing the 9:16 portrait playfield.
- **Layered Construction Paper:** Flat, tactile cardstock shapes with a subtle procedural paper-fiber overlay and crisp offset drop shadows (`+4px X, +6px Y`, soft dark sepia) so foreground pieces pop off the backdrop.
- **Brass Split-Pins (Brads):** Any rotating pivot (seesaw fulcrum, safe dial, clock hand, spinning wheel) features a metallic brass split-pin right on the pivot axis.
- **Core Palette:**
  - Backdrop Paper: Warm Cream `#F4EBD9`
  - Kraft Cardboard Frame: `#C99C68` / `#8F6239`
  - Primary Accents: Coral Red `#D95341`, Mustard Yellow `#E5B33D`, Deep Teal `#2F7E79`
  - Ink / Shadow: Charcoal Sepia `#25211E`
  - Brass Pin: `#D4A23A` / `#7D5618`

### Procedural `PaperKit` Pipeline (Consistency by Construction)
To build 50+ microgames fast without visual drift:
- **~80% Procedural:** Seesaws, dials, gears, ramps, walls, marbles, timers (burning paper fuse / spinning dial), banners, and brass split-pins are generated by one shared `PaperKit` module (uniform shadow angle, paper grain texture, crisp cut edges).
- **~20% Cutout Hero Sprites:** Expressive subjects (sleeping cat, toast, fish, plant) are small transparent sprites rendered with the same `PaperKit` drop-shadow & paper-grain pass.
- **No Officeware UI:** All shell menus, pack boxes, lives, and transitions use physical paper/cardboard/rubber-stamp motifs — never generic flat cards or SaaS modals.

---

## 5. Tech Stack & Architecture

### Stack
- **Shell UI:** **React + Vite** — Title screen, Pack Shelf (DLC store), Practice Mode, Settings, Sensor Calibration, and crisp Paper-Card transitions.
- **Microgame Engine:** Single persistent **Phaser 3** instance mounted inside the portrait toybox viewport.
  - ~80% of microgames use lightweight arcade math + Phaser Tweens/Particles/Camera juice (zero physics overhead).
  - ~20% of microgames opt into Phaser's built-in **Matter.js** physics for stacking, rolling piles, ragdolls, or seesaw torque.
- **Audio:** Lightweight WebAudio synthesizer + short crisp foley clips (paper rustle, ratchet tick, brass ding, kazoo/stinger fail).
- **Android Packaging:** Thin Android WebView APK/AAB shell exposing a small `window.TwistrioNative` bridge (native Gyro/Accel stream, `VibrationEffect` haptics, and Google Play Billing).

### Single-Owner Architecture
- **`RunController` (1 owner):** Owns run state (`idle`, `intermission`, `prompt`, `playing`, `result`, `gameover`), lives, tempo multiplier, score, and microgame deck shuffling (no repeats until deck exhausted).
- **`SensorInput` (1 owner):** Normalizes native/web/PC inputs, handles recentering, and fires ratchet haptic ticks.
- **`PackRegistry` (1 owner):** Discovers packs from `src/packs/<packId>/manifest.json` and checks entitlements via `EntitlementStore` (`isPackUnlocked(packId)`).
- **`PaperKit` (1 owner):** Shared procedural papercraft drawing helpers (cardstock shapes, drop shadows, brass split-pins, cardboard frame, bold paper prompt banners).

### Standard Microgame Contract
Every microgame lives in its own file under `src/packs/<packId>/games/<gameId>.js`:
```js
export default {
  id: 'dont_wake',
  title: "Don't Wake!",
  prompt: "DON'T WAKE!",
  control: 'twist',         // 'twist' | 'twist_tap'
  durationSec: 4.0,
  usesMatter: false,        // opt-in Matter.js physics
  winOnTimeout: true,       // true = survive until timer ends; false = must trigger win()
  createScene(Phaser, sdk) {
    // returns a Phaser.Scene subclass using sdk.sensors, sdk.paper, sdk.sfx, sdk.win(), sdk.lose()
  },
};
```

---

## 6. Release, Content Packs & DLC Monetization

- **Primary Release Model:** **Google Play batch updates + Non-Consumable DLC Unlocks (Google Play Billing)**.
  - **$0 backend cost & 100% offline-ready:** Packs ship inside the app bundle (or via **Google Play Asset Delivery** if asset size grows).
  - **Clean Monetization:** Base app includes **Core Pack 1** (free or paid base); themed expansion packs (e.g., *Kitchen Chaos*, *Workshop Gadgets*, *Night Shift*) unlock via standard Google Play IAP (`isPackUnlocked(packId)`).
  - **Future-Proof:** Because every pack is isolated behind `PackRegistry` + `manifest.json`, remote OTA packs (e.g., Cloudflare R2) can be added later without changing any microgame code.

---

## 7. Seed Microgame Ideas (Core Pack 1)

| # | Prompt | Control | Mechanic | Physics |
| :--- | :--- | :--- | :--- | :--- |
| 1 | **`DON'T WAKE!`** | Twist | Keep a rolling marble balanced on a seesaw without bonking a sleeping paper cat. | Arcade math |
| 2 | **`CRACK IT!`** | Twist | Spin a brass safe dial; feel haptic clicks and stop inside the sweet-spot notch. | Arcade math |
| 3 | **`POUR!`** | Twist | Tilt a paper kettle to fill a teacup to the line without overflowing. | Arcade / particles |
| 4 | **`PEEL!`** | Twist (360°) | Spin the phone smoothly to peel a spiral apple skin without snapping it. | Arcade math |
| 5 | **`UNTANGLE!`** | Twist | Spin a knotted paper spool to unwind a tangled cord before time runs out. | Arcade math |
| 6 | **`CATCH SUN!`** | Twist | Rotate a tiny potted paper sunflower toward a moving sunbeam to make it bloom. | Arcade math |
| 7 | **`SHAKE OFF!`** | Twist / Flick | Rapidly wiggle the phone to shake sticky paper bugs off a sandwich. | Arcade math |
| 8 | **`STACK IT!`** | Twist | Tilt a tray to catch and balance 3 falling paper blocks without toppling. | Matter.js |
| 9 | **`AIM & POP!`** | Twist + Tap | Rotate a paper party cannon to line up with a drifting balloon and tap to pop. | Arcade math |
| 10 | **`BOSS: PANCAKE FLIP`** | Twist + Flick | 18s Boss: tilt to catch 4 falling pancakes on a paper skillet, then flick upward to flip the whole stack cleanly onto the plate. | Matter.js |

---

## 8. Phased Implementation Plan

1. **Phase 1 — Shell App & Core Runtime (`v0.1.0`)**
   - Scaffold React + Vite + Phaser 3 project in `mods_WIP/twistrio/` + LAN edit-and-refresh `script/start_dev.sh`.
   - Build `RunController`, `SensorInput` (native Android bridge + mobile web gyro/accel), `PaperKit` procedural renderer, `PackRegistry`, and tactile audio/haptics.
   - Ship **2 playable vertical-slice microgames** (`DON'T WAKE!` and `CRACK IT!`) to validate feel, tempo ramp, and paper craft presentation.
2. **Phase 2 — Core Pack 1 & Practice Shelf (`v0.2.0`)**
   - Add 8 more original microgames + Boss microgame (`PANCAKE FLIP`), Practice Shelf, and local high-score persistence.
3. **Phase 3 — Thin Android APK Shell (`v0.3.0`)**
   - Wrap in Android WebView APK with custom launcher icon, native Gyroscope/Accelerometer stream, crisp `VibrationEffect` haptic ticks, and Google Play Billing integration stub.
4. **Phase 4 — DLC Pack 2 & Play Store Polish (`v0.4.0+`)**
   - Add second themed pack behind `EntitlementStore`, store assets, and full device QA.
