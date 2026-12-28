# 掼蛋 (Guandan) — Offline Switch, Android & Windows Edition

Standalone cross-platform **Guandan (掼蛋)** card game built in C++17 + SDL2 + FreeType2, targeting **Nintendo Switch**, **Android**, and **Windows** from a single codebase.

## Features

- **Complete Official 2-Deck Guandan Rules (108 cards, 2v2 teams):**
  - All legal combos: Single (单张), Pair (对子), Triple (三张), Full House (三带二), Straight (顺子), Tube (三连对), Steel Plate (钢板), 4–10 Card Bombs (炸弹), **Straight Flush (同花顺, beats 5-card bomb)**, and **Four-Joker Bomb (天王炸)**.
  - **逢人配 (Heart Level Wild Cards):** Both Heart cards of the active team level act as wild cards that can complete any combo or bomb (cannot substitute for Jokers).
  - **Level Progression (`2 → A`) & Scoring:** Double Win (双下 +3), 1st & 3rd (+2), 1st & 4th (+1); clear `A` with 1st+2nd or 1st+3rd to win the match.
  - **Tribute System (进贡 / 还贡 / 抗贡):** Automatic highest-card tribute, interactive ≤10 return-card selection for the player, and double-Big-Joker tribute resistance (抗贡).
  - **Partner Free Lead (借风):** When a player goes out and nobody beats their last play, their partner automatically gets the free lead.
- **4-Tier Offline AI (Heuristic + Real DanLM V1 RL Neural Network):**
  - **简单 AI (`规则入门`)** & **普通 AI (`规则进阶`)** — fast heuristic AI for casual play.
  - **RL 精英 (`DanLM 探索`)** — real **DanLM V1** Transformer RL model (Q8 quantized, 4.1 MiB) with Boltzmann top-3 sampling for strong RL card counting & 2v2 strategy with human-like variety.
  - **RL 大师 ★ (`DanLM 最强`)** — real **DanLM V1** greedy argmax (#1 Botzone GuanDan leaderboard model, 100% offline pure-C++ inference on Switch, Android, and Windows).
  - **RL-Powered Hints (`提示`):** Automatically ranks your legal moves by DanLM V1 Q-value.
- **Multi-Input Controls:**
  - **Touch / Mouse:** Tap or drag across cards to select; on-screen buttons for `出牌`, `不出`, `提示` (Hint cycling), `重选`, `理牌` (Sort by Strength / Suit / Bomb).
  - **Switch Gamepad / Keyboard:** D-Pad / `← →` moves cursor, `A` / `Space` selects card, `X` / `Enter` plays, `B` / `Backspace` passes, `Y` / `H` hints, `L` / `Tab` sorts, `R` / `C` clears, `+` / `Esc` menu.

## Build

```bash
chmod +x build.sh
./build.sh --all        # Linux AppImage + Windows + Android + Switch
./build.sh --linux      # release/Guandan-v<VERSION>-x86_64.AppImage
./build.sh --windows    # release/Guandan-v<VERSION>-win64.zip
./build.sh --android    # release/guandan-v<VERSION>-android.apk
./build.sh --switch     # release/EdenGuandan<VERSION>.zip
```

## Changelog

- **v3.17**: Full independent QA hardening pass across all 4 platforms:
  - **Android:** Version-keyed asset extraction stamp (`PackageInfo` `versionName` + `versionCode`) so upgrading APKs automatically refreshes updated `art/`, `fonts/`, and `models/` instead of keeping stale v1.0 files.
  - **Switch / Gamepad:** Added full Title-screen controller/keyboard navigation (D-Pad/Stick Up/Down switches Difficulty vs. New/Resume/Rules row, Left/Right cycles selection, A/X confirms, L toggles Mute, Start opens Rules) and `SDL_CONTROLLERDEVICEADDED`/`REMOVED` hot-plug handling for Joy-Con dock/undock and Bluetooth controllers.
  - **Save Safety:** Added strict bounds validation across `GameEngine::loadFromFile()`, `readCombo()`, and `DanTokenizer::readFrom()` so corrupted/truncated saves cleanly fail instead of crashing.
  - **UI Polish:** Moved `配`/`主` card badges to the visible top-left strip so overlapping 14-card rows never clip them; suppressed center status text while the bomb/straight-flush splash medallion is active; disabled invisible top-right Mute/Menu hitboxes during `RoundOver`/`MatchOver`; applied active `sortMode_` when starting a New Game.
- **v3.16**: Refined tall/tablet/foldable layout (e.g., Galaxy Z Fold 5 inner screen): smoothly enlarges hand cards up to `126×152` (2-row) / `136×166` (1-row) and raises the Play/Pass/Hint & Count/Sort coins higher into the thumb zone via `tallT = clamp((viewH - 720) / 300, 0, 1)`, while leaving 16:9 / 20:9 long phones pixel-for-pixel unchanged.
- **v3.15**: Implemented true responsive uniform-scale layout (`viewW_ × viewH_` expanding dynamically with uniform `min(outW/1280, outH/720)` scale + aspect-cover backgrounds) so tablets (4:3, 3:2, 16:10), wide phones (20:9), and resized desktop windows fill edge-to-edge with **zero distortion** (circles stay circular, cards keep exact proportions) and edge-anchored HUD, opponents, action coins, and hand cards.
- **v3.14**: Added `android:resizeableActivity="true"`, `<supports-screens>`, `android.max_aspect=3.0`, and `LAYOUT_IN_DISPLAY_CUTOUT_MODE_SHORT_EDGES` for full tablet & notch/cutout support.
- **v3.13**: Added multi-density square and round Android launcher icons (`mipmap-{mdpi,hdpi,xhdpi,xxhdpi,xxxhdpi}/ic_launcher{,_round}.png` wired via `android:icon` / `android:roundIcon`) generated from `assets/icon.jpg`.
- **v3.12**: Replaced the Linux ZIP with a truly distro-agnostic single-file **AppImage** (`Guandan-v3.12-x86_64.AppImage`, using official `AppImage/type2-runtime` + SquashFS) — statically links portable `libSDL2.a` (with runtime `dlopen` for X11/Wayland/ALSA/PulseAudio/PipeWire), `libfreetype.a`, `libbz2.a`, `libpng16.a`, `libbrotli*.a`, `libz.a`, `libstdc++`, and `libgcc` so the binary has **zero** external non-glibc `.so` dependencies (fixing `libbz2.so.1` missing errors on non-Debian distros), and persists AppImage saves cleanly to `~/.local/share/games2/Guandan/guandan_save.dat`.
- **v3.10**: Eliminated GPU bilinear texture-edge hairlines across all platforms (Windows D3D9, Linux, Android, Switch) by adding 3-pass RGB color bleeding into transparent fringe pixels + 2px transparent safety margins in `tools/pack_art.py`; added portable **Linux x86_64 `.zip`** release target (`Guandan-v3.10-linux-x64.zip`, statically linked `libstdc++`/`libgcc` + bundled `libSDL2`/`libfreetype` via `$ORIGIN/lib` RPATH).
- **v3.9**: Replaced plain Title text with bespoke hand-crafted logos — expressive brushed **墨笔 calligraphy (`掼 蛋`)** with a vermilion chop seal for Chinese, and weathered **carved-woodblock (`GUANDAN`)** display lettering for English — and rebalanced Title screen button spacing underneath.
- **v3.8**: Audited and completed 100% bilingual EN/ZH localization across the codebase — translated remaining error prompts in `engine.cpp` and added `GameEngine::refreshLocalizedTexts()` so Tribute Return instructions, status banners, and Round/Match summaries automatically re-localize when switching language or resuming a saved game.
- **v3.7**: Added pure-C++17 SDL2 vintage acoustic audio engine (`src/audio.{h,cpp}`) with zero extra dependencies across Switch, Android, Windows, and Linux — features a cozy Karplus-Strong plucked-string pentatonic tavern BGM loop, tactile cardstock/felt/wood-knock/wax-seal/marimba/bomb/win/lose sound effects, and a circular **`♪`** Mute toggle coin on the Title screen and top-right HUD.
- **v3.6**: Fixed vertical spacing so your played cards (`cy = 304`) and combo labels sit well above the center action coins (`y = 388..460`) with zero overlap, and kept the **Pass (`✕`)** coin always visible in its fixed slot (greyed out when leading) so `▶` and `?` never jump horizontally.
- **v3.5**: Made the **Vintage Hand-Crafted** woodcut & weathered-cardstock style the sole unified art direction (removing the duplicate Gothic skin and unused rectangular plates to trim ~5.5 MB from all packages); replaced the 3 AI portraits with matching abstract woodcut emblem stamps (Owl & Lantern ally, Bowler & Anchor west, Fan & Crescent east) and refreshed the Switch icon; minimized in-game UI to just 3–4 circular tokens (moved `EN/中` to Title only, removed Skin & Clear buttons — tap empty table to deselect cards, hide Pass when leading, merged Sort into the bottom-left card-count coin, and added pressed-coin tactile feedback).
- **v3.4**: Added true desaturated grey coin token (`coin_grey.gimg`) so disabled circular buttons — especially **Resume Game (`继续`)** when no previous save exists — render unmistakably greyed out.
- **v3.3**: Abstract woodcut card art & zero-rectangle icon-first UI redesign — replaced literal court portraits in the Vintage skin with minimalist hand-carved woodcut symbols (**K** crown & scepter, **Q** crescent & lotus, **J** plume & shield, **A** sunburst compass, **Joker** two-tone bell-cap mask); removed all rectangular HUD bars, banners, and button boxes in favor of tactile hand-pressed circular wax-seal & wooden game tokens, minimal 3-token action controls (**Pass / Play / Hint**) plus unobtrusive **Sort / Clear** coins, circular team-level crests, circular Title medallions (4 equal difficulty coins + 1-line description + 2 bigger New/Resume seals + Rules), and widened card-to-button separation so lifted/hinted top-row cards never overlap controls.
- **v3.2**: Added live **Skin Switching** (toggleable on Title & in-game HUD) featuring a brand-new **Vintage Hand-Crafted (`复古手绘`)** *Bang!*-inspired weathered letterpress & loose pen-and-watercolor skin (`assets/art/vintage/`) alongside the **Dark Gothic (`暗黑哥特`)** skin (`assets/art/gothic/`); redesigned Title screen with 4 equal-size difficulty selector buttons + dynamic 1-line difficulty description, 2 larger equal-size **New Game / Resume Game** buttons, and a centered **Quick Rules** button.
- **v3.1**: Full illustrated playing-card deck & sculpted game UI overhaul — hand-inked double-headed pirate/dark-tavern court illustrations for **K, Q, J**, compass-and-skull **Ace** emblem, grinning court-jester **Jokers**, ornate gothic **card backs** fanned beside opponents, bigger & more squarish MTG-Arena-style hand cards (`108×128` 2-row / `114×138` 1-row) with rounded corners, sculpted non-rectangular wrought-iron/crimson-gold/emerald/sapphire/amber game UI buttons, circular hand-drawn character portrait medallions for Ally & Rivals, and zlib-compressed RGBA `.gimg` art assets.
- **v3.0**: Complete dark hand-drawn art reskin — custom hand-inked candlelit tavern tabletop & title backgrounds, weathered wood-and-iron UI panels, antique parchment playing cards (normal ivory, gilded gold `逢人配` wild, moonlit silver-indigo `主` trump, crimson-and-gold jester-crown Jokers), deep ink typography, and refreshed hand-drawn Switch icon.
- **v2.4**: Converted Quick Rules into a centered bilingual modal dialog popup (`980×528`) with clean multi-line sections, zero text overflow in both EN & ZH, and Close/tap-outside dismissal.
- **v2.3**: Widened Title Quick-Rules box (`1168px`) and adjusted English text size (`14px`) so all 5 English/Chinese lines fit cleanly with generous padding.
- **v2.2**: Added automatic Quick-Save & **Resume Game (`继续对局`)** on the Title menu (preserves full match/round state, hands, tribute, and DanLM RL history across restarts on Switch, Android, and Windows), live **English / 中文** language switch, and toggleable concise bilingual **Rules (`规则速览`)**.
- **v2.1**: Added live **English / 中文** UI language toggle (Title menu & in-game HUD) and an always-visible concise Quick-Rules card on the Title screen in both languages.
- **v2.0**: Integrated real offline **DanLM V1** Transformer RL AI (`danlm_v1_q8.bin`, Q8 per-row quantized, 4.14 MiB, pure-C++17 inference) powering two clearly labeled RL difficulty tiers (**RL 精英 · DanLM 探索** and **RL 大师 ★ · DanLM 最强**) alongside **简单/普通** heuristic tiers, plus DanLM Q-value-ranked `提示` hints.
- **v1.3**: Added Switch / gamepad 2-row hand navigation (`D-Pad Up/Down` + `Left Stick` with auto-repeat) and on-screen Switch button prompts (`[Y] 提示`, `[B] 不出`, `[X] 出牌`, `[R] 重选`, `[L] 理牌`) alongside the enlarged 2-row cards and fixed touch mapping.
- **v1.2**: Fixed double-applied logical-viewport touch coordinate offset on non-16:9 Android screens (`SDL_FINGER*` now maps directly from SDL's logical `[0..1]` space), and enlarged hand cards into a spacious 2-row layout (`92×122` px with ~`78px` exposed width per card when >14 cards; `96×134` px single row when ≤14 cards) for effortless touch selection.
- **v1.1**: Fixed 过A match-win check to require being the active attacking team on level A, prevented 2-wild + triple from being downgraded from 5-Bomb to FullHouse in move generation/hints, dynamically sized status banner for long tribute messages, added Title screen gamepad/keyboard difficulty selection, and cleaned stale `recentFiles` in Switch Eden `qt-config.ini`.
- **v1.0**: Initial release — complete 2-deck Guandan rules engine, 3-tier team-aware offline AI, 1280×720 SDL2/FreeType UI, and reproducible builds for Windows (`.zip`), Android (`.apk`), and Nintendo Switch (portable Eden `.zip`, Handheld mode default).
