# Shiren the Wanderer 5 Plus (Nintendo Switch) — QoL Mod

Standalone patched `.nsp` builder for *Shiren the Wanderer: The Tower of Fortune and the Dice of Fate* (Nintendo Switch, Title ID `01001960101C6000`, JP v1.0.0, `main` NSO Build ID `49376F1A3073E2CB971E83F0C9DCC1898314F873`).

Matches the QoL improvements from the [NDS Shiren 5 mod](../shiren5/README.md), plus **forcing Always Day even in night-only / story night dungeons**.

## Features

1. **No Night Mode (ALL Dungeons, Including Night-Only Dungeons)**
   - **`InitFloorDayNight` (`0x091360`):** Disables the story/event night branch (`0x0913C0`), the night-only dungeon branch (`0x0913E0`), and the suspended-save night-demo branch (`0x091438`), and forces `0x0913E4` straight to Case 0 (`Always Day`, `is_night = 0`, daytime lighting, Sun/Moon HUD cleanly hidden). Every dungeon—including dungeons normally intended to be played at night—stays daytime.
   - **`UpdateDayNight` (`0x09A420`):** Forces floor mode `0` (`0x09A440: mov w13, wzr`) so daytime never ticks toward Dusk/Night. Existing saves saved mid-Night will naturally tick down to Dawn, switch back to Day, and remain Day permanently.

2. **3x Gold (Gitan) Earn**
   - **`DungeonCharacter::AddGitan` (`0x0FAB98`):** Hooks positive Gitan deltas (`w21 > 0`) via helper `0x08989C` to multiply earned Gitan by **3x** (floor pickups, selling items, Gitan bags). Spending (`w21 < 0`) is untouched.
   - **`SaveData::AddCarriedGitan` (`0x148C68`):** Hooks positive Gitan deltas (`w1 > 0`) via helper `0x0898B0` (**3x**). Bank withdrawals are untouched.

3. **3x Backpack Size (72 Slots / 9 Pages)**
   - Expands `ItemBag` from `24` slots (3 pages) to **`72` slots (9 pages)** (within `ItemMenu`'s native `80`-slot pagination).
   - Expands all 3 `new ItemBag` heap allocations (`0x07C7F4`, `0x07CEBC`, `0x07CEDC`) from `0xE8` → `0x328` (`0xE8 + 72 * 8`).
   - Updates `ItemBag::ItemBag` (`0x16A67C` / `0x16A680`) to point `ptr_array` to `this + 0xE8` with capacity `72`, keeping `this + 0xE0` intact.
   - Auto-upgrades existing 24-slot saves on load (`0x16D92C` → `0x0914B4`), bounds-checks equipped bracelet indices against `item_count` (`0x16DA00`, `0x16DA3C` → `0x0898C4`), and uses `0xFF` as the "no bracelet" serialize sentinel (`0x16DBC4`, `0x16DC00`).

4. **Instant Conversation, Cutscene & Opening Movie Skip (`X` Key Only)**
   - **Opening Movie (`0x0785C0`, `0x078600`):** Removes the 500 ms lock and 2-stage skip requirement so pressing any button immediately skips the opening movie.
   - **Instant Conversations (`0x089840` `IsMessageAdvance`, `0x166968`, `0x166BA0`, `0x166FF8`):** Holding **`X`** (`0x0400`) prints entire text boxes in **0 frames** (instant, no character-by-character delay), skips inline `[WAIT]` pauses and pixel-by-pixel page scrolling in **0 frames**, and auto-advances every box while stopping cleanly at Yes/No choices.
   - **Dialog / Event / Cutscene Animations (`0x00A914` NVN Present/VSync 8x Frame-Skip + `0x086890` `WaitFrames` / `0x086930` `WaitFramesSkippable`):** Holding **`X`** (`0x0400`) uses the engine's built-in skip-Present path on 7 of every 8 frames (running **all** task/sprite/NPC/portrait/fade/camera/fiber updates at **8x real-time speed / 480 logic Hz / 60 render Hz**, even under a 60fps emulator limiter) and collapses scripted waits to **1 frame** whenever a **conversation/event HUD hide (`DungeonManager->hud->hide_cnt != 0`)**, an **event script (`g_EventManager` `[0x7ED920] != NULL`)**, a **modal dialog window (`g_TalkManager` `[0x7ED7C8]->[+8] != NULL`)**, or a **non-gameplay cutscene (`g_DungeonManagerHolder` inactive)** is active—in **both Towns AND Dungeons**! Normal gameplay animations (moving, attacking, spells, traps, enemy turns) remain **100% untouched at 1x speed**.

## Building

Place `Shiren5Plus_Switch.xci` (Base v1.0.0) and `Shiren5Plus_Update_1.0.4.nsp` (Update v1.0.4) in `game_mods/shiren5_switch/`, then run:

```bash
cd game_mods/shiren5_switch
./build.sh
```

Output is written directly to a **single all-in-one SuperXCI** in `release/`:
- `release/shiren5_switch_v1.0.4_mod<VERSION>.xci` (~548 MB) — Base Game + Patched v1.0.4 Update merged into one standalone `.xci` (standard Gamecard crypto, trimmed of the unused 386 MB Switch OS firmware partition). Just open/load this single file in Eden / Yuzu / Ryujinx / Switch CFW—no separate update install needed!

## Changelog

- **1.11** — Fixed 3 bugs + 1 edge-case risk caught by independent adversarial audit of v1.10:
  1. Moved the parity skip counter out of `0x4E0234F4` (which collided with the engine's non-render `w0 == 0` path at `0x37C878` and could induce 30Hz flicker even without pressing `X`) to verified-unreferenced tail `.bss` (`0x4E324FF0` in v1.0.0, `0x4E87CFF0` in v1.0.4).
  2. Removed the over-broad `hide_hud_count != 0` trigger from `is_dialog_event_x_held` so holding `X` in the Dungeon Command Menu, Item Bag, or Status menus never triggers unintended 7x frame-skip (`g_EventManager != NULL`, `g_TalkManager->active_window != NULL`, and inactive `g_DungeonManagerHolder` still speed up all dialogs/NPC events/cutscenes).
  3. Zeroed `[batch+0x20]` (`vert_cnt`) and `[batch+0x28]` (`quad_cnt`) on the 3 2D text/sprite batches (`[0x7F10B0]`, `[0x7F10B8]`, `[0x7F10C0]`) on skipped frames so quads never stack 7x across skipped frames.
  4. Added `Pad* != NULL` guards to `cave_char_delay`, `cave_page_scroll`, and `cave_inline_wait`.
- **1.10** — Fixed 30Hz post-skip screen flicker during normal gameplay: skipping an odd number of frames (7) desynchronized `BeginRender`/`Reset2DDrawList` double-buffer toggles (`0x3DEBAC`, `0x3D7204`, `0x3D7218`, `0x3E0704`) from `0x3E2A50`'s double-buffer toggles (`0x3DE39C`, `0x3DD99C`, `0x3E8010`) by 1 (`mod 2`). Added a parity lock using unused `.bss` word `0x4E0234F4` so frames are **always** skipped in even pairs (6 skipped + 1 rendered = 7x speed, plus automatic 1-frame parity heal if `X` is released mid-pair).
- **1.9** — Fixed GPU draw-queue accumulation bug caught on second audit: skipping `0x0095C0` *after* `0x3E2A50` ran would have piled up 7 frames of draw commands in `gfx_ctx->sub + 0x41D0`. Moved the 8x frame-skip hook cleanly up to `0x37C870` (v1.0.4 `0x37CE20`, right before `0x3E2A50`): skipped frames bypass `0x3E2A50` completely (zero GPU draw commands, zero NVN Present/VSync), call `0x3D7150` / `0x3D7700` to reset the CPU 2D draw list, and call `0x3E8420` + `0x3E20A0` (timer + audio/system tick).
- **1.8** — Critical fix caught during deep PLT/symbol audit: `0x00A920` (`0x4283B0`) was `nn::os::SwitchToFiber(NULL)` (exit-app path), NOT `SleepThread(0)`! Moved the 8x NVN Present/VSync frame-skip hook to `0x00A928` (v1.0.4 `0x00A938`, jumping cleanly to `0x00A960` / `0x00A970` to skip `nvnQueuePresentTexture` and `WaitSystemEvent` without touching `SwitchToFiber`), and switched `is_dialog_event_x_held` to call the game's own `GetActivePad` (`0x388FB0` / v1.0.4 `0x389560`) so split/multi-pad controller slots always work.
- **1.7** — Fixed why NPC/event animations were still running at 1x speed: replaced the `Fiber::Yield`-only loop (which didn't tick the `[0x7ED990]` sprite/actor/portrait/fade update managers) with an **8x NVN Present/VSync frame-skip hook** (`0x00A914` / v1.0.4 `0x00A924`) using the engine's own skip-Present path on 7/8 frames, and added **`DungeonManager->hud->hide_cnt != 0`** (`[DungeonManager+0x168]->[+0x3C]`) to `is_dialog_event_x_held` so animations between/after dialog boxes in both Towns and Dungeons are sped up 8x while normal gameplay stays 100% 1x speed.
- **1.6** — Replaced the Town-vs-Dungeon check with a true **active Dialog / Event / Cutscene gate** (`g_EventManager [0x7ED920] != NULL` OR `g_TalkManager [0x7ED7C8]->[+8] != NULL` OR `g_DungeonManagerHolder` inactive). Holding **`X`** now speeds up NPC/event animations (5x fiber ticks + 1-frame `WaitFrames`) during dialogs and events in **both Towns AND Dungeons** (e.g. dungeon NPC encounters & boss cutscenes), while preserving normal gameplay (moving, attacking, spells, enemy turns) at 100% vanilla 1x speed everywhere.
- **1.5** — Fixed Town vs Dungeon detection (`[DungeonManager+0x100]->[+0xA0] == 2` for Dungeon, `1` for Town) so `WaitFrames` works in Towns/Villages, and added **5x NPC / Cutscene Fiber animation speedup** (`0x15C340` / `0x15C7A0`) while holding **`X`** outside Dungeons (NPC walking, turning, jumping, emoting, and fades during chat run 5x faster; Dungeon animations stay 100% normal 1x speed).
- **1.4** — Merged Base Game + Patched v1.0.4 Update into a **single standalone SuperXCI** (`release/shiren5_switch_v1.0.4_mod1.4.xci`, ~548 MB, standard Gamecard crypto with ticket stripped into `key_area[2]`, empty OS update partition).
- **1.3** — Added full **v1.0.4 Update** support (`Build ID FB19CF5B87C694185F8305793DA00C6C94122F3D`), outputting both `shiren5_switch_base_mod1.3.nsp` and `shiren5_switch_update1.0.4_mod1.3.nsp` (preserving ticket/cert encryption & Patch `.cnmt` hashes).
- **1.2** — Restricted all dialogue & cutscene skip hooks to **`X` key only** (`0x0400`), and gated `WaitFrames` / `WaitFramesSkippable` on `g_SceneManager->scene_id` (`[0x7ED630] + 0x8C`, skipping dungeon scenes `2` & `3`) so normal dungeon move/attack animations are 100% untouched.
- **1.1** — Truly instant dialogue while holding **X / L / R** (0 frames/char text print, 0-frame page scroll, 0-frame inline `[WAIT]`) + fixed `WaitFrames` / `WaitFramesSkippable` event animation skip (split-pad safe, no false scene_id filter).
- **1.0** — Initial standalone `.nsp` release: No Night Mode (all dungeons including night-only), 3x Gold earn, 72-slot Backpack (auto-upgrading saves), and L/R/X/B conversation + cutscene + immediate opening skip.
