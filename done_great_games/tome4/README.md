# Tales of Maj'Eyal 4 (T-Engine4 1.7.6) — Nintendo Switch Port

Nintendo Switch `.xci` port of **Tales of Maj'Eyal 1.7.6** (T-Engine4 core v17) with all 3 DLCs (`ashes-urhrok`, `orcs`, `cults`) + `tome-possessors` + `tome-items-vault` bundled in RomFS.

## Architecture & Shared `portlibs/`

- **LuaJIT 2.1 (`LJ_HASJIT=0`, `LUAJIT_USE_SYSMALLOC`)** — cross-compiled for `aarch64-none-elf` in [portlibs/switch/luajit/](file:///home/chih/Workspace/git/games2/portlibs/switch/luajit) via [build-luajit.sh](file:///home/chih/Workspace/git/games2/portlibs/switch/build-luajit.sh). Runs interpreter-only for Horizon OS W^X safety with full LuaJIT compatibility.
- **Desktop OpenGL 1.x/2.1 Compatibility Loader (`libglcompat.a` + minimal `GL/glu.h`)** — in [portlibs/switch/glcompat/](file:///home/chih/Workspace/git/games2/portlibs/switch/glcompat) via [build-glcompat.sh](file:///home/chih/Workspace/git/games2/portlibs/switch/build-glcompat.sh). Resolves Mesa Nouveau desktop OpenGL Compatibility Profile entrypoints through `eglGetProcAddress()`.
- **Shared `.xci` Packager** — [pack-switch-xci.py](file:///home/chih/Workspace/git/games2/portlibs/switch/pack-switch-xci.py) packs `t-engine.elf` + `romfs` directly into a 3-NCA Nintendo Switch `.xci` (Title ID `0x0100704E00176000`).

## Paths on Switch
- **Read-only game assets:** `romfs:/bootstrap/` and `romfs:/game/`
- **Saves, profiles & logs:** `sdmc:/switch/tome4/` (`te4_log.txt` / `te4_err.txt` written on boot)

## Switch Controls (`v0.2+`)
- **Left Stick:** Virtual mouse cursor with live on-hover tooltips (hold `L` or `ZL` for fine aim).
- **`X` / `Y`:** Left Click / Right Click at the virtual cursor.
- **Touch:** Normal Left Click (tap `[X]` or outside to close windows as usual).
- **`D-Pad Left` or `L` (L1) + Touch:** Right Click at touch position (cursor turns gold).
- **`D-Pad Right` or `ZL` (L2) + Touch:** Hover-only tooltip inspect without clicking (cursor turns cyan).
- **`B` (or `+`):** Close topmost / last-used foreground window (`ESC`).
- **`A`:** Confirm / Enter (`RETURN`).
- **`R` / `ZR` / `-`:** Rest (`r`) / Auto-explore (`z`) / Inventory (`i`).
- **Bottom Shortcut Bar (dedicated reserved strip below the game viewport, zero UI overlap):**
  - **`RCLK`** (one-shot gold toggle: next touch sends Right Click and auto-disarms), **`HOV`** (cyan toggle: screen touches/drags hover for tooltips without clicking), **`ESC`**, **`ENT`**, **`Z`** (auto-explore), **`R`** (rest), **`G`** (pick up), **`>`** (stairs down / enter zone), **`<`** (stairs up / world map), **`WAIT`** (wait 1 turn), and **`KB`** (expands the 4-row translucent QWERTY / `?123` keyboard directly above the bar; also toggled by `R3`).

## Build
```bash
# Nintendo Switch (.xci)
./game_mods/tome4/build.sh

# Android arm64-v8a (.apk)
./game_mods/tome4/build-android.sh

# Linux x86_64 portable (.AppImage)
./game_mods/tome4/build-linux.sh
```
Produces `release/tome4-1.7.6-mod<VERSION>-switch.xci` (packed into `release/EdenToME4-<VERSION>.zip`), `release/tome4-1.7.6-mod<VERSION>-android.apk`, and `release/tome4-1.7.6-mod<VERSION>-x86_64.AppImage`.

## Android Controls (`v0.21+`)
- **Game area (laptop-style touchpad, everywhere outside the shortcut bar & expanded `KB`):**
  - **1-finger drag:** Relative cursor movement (`1.35×` speed) with live on-hover tooltips (your finger never blocks what you're inspecting).
  - **1-finger quick tap:** Left Click at the virtual cursor.
  - **1-finger double-tap & hold/drag:** Left-Click Drag (for scrollbars and HUD panels).
  - **2-finger quick tap:** Right Click at the virtual cursor.
  - **2-finger vertical drag:** Mouse wheel scroll (`SDL_MOUSEWHEEL`).
- **Bottom shortcut bar** (dedicated reserved strip below the game viewport, zero overlap with ToME4 UI): `RCLK` (right click), `ESC`, `ENT`, `Z` (auto-explore), `R` (rest), `G` (pick up), `>` (stairs down / enter zone), `<` (stairs up / world map), `WAIT` (wait 1 turn), and `KB` (4-row translucent QWERTY / `?123` keyboard).
- **First launch:** Automatically extracts bundled vanilla game assets (`tome-1.7.6` and all 3 DLCs) to `/Android/data/org.te4.tome4/files/` once (logs written to `te4_log.txt` / `te4_err.txt`).

## Changelog
- **v0.49:**
  - **Defensive C Fixes (`Android` + `Switch` + `Linux`):** Used `surface->format` (with NULL guard) instead of `screen->format` in `display_sdl.c:display_put_char()`, and checked `PHYSFS_sint64 n <= 0` before casting to `size_t` in `te4_lj_load.c:reader_file()`.
  - **Switch Eden Bundle (`EdenToME4-0.49.zip`):** Placed `tome4-1.7.6-mod0.49-switch.xci` under `EdenToME4/ROM/` (keeping `VC_redist_2022.x64.ex` and `prod.keys`, stripping firmware/junk, zero host/game paths in `qt-config.ini`).
- **v0.48:**
  - **Linux (`AppImage`):** Extended `screen_zoom` scaling and framebuffer clamping in `core_lua.c:sdl_get_png_screenshot()` to `SELFEXE_LINUX` (`bar_y = 0`), fixing cropped/offset screenshots and save thumbnails when auto-zoom (`>100%`) is active.
- **v0.47:**
  - **Vanilla Gameplay Restored:** Removed the custom `tome-chaos-world` procedural overworld addon (`mods/tome-chaos-world/`) and `build-windows.sh` so all ports (Switch, Android, Linux AppImage) ship pure, unmodified vanilla Tales of Maj'Eyal 1.7.6 gameplay + official DLCs.
  - **Android Upgrade Cleanup:** `ToME4Activity.java` removes any leftover `game/addons/tome-chaos-world.teaa` when upgrading from `<= v0.46`.
- **v0.46:**
  - **Switch:** Suppressed SDL2's synthesized `SDL_TOUCH_MOUSEID` mouse events in `switch_input_filter_event()` (matching `android_input.c`), eliminating leaked left-clicks through `[HOV]`, `[RCLK]`, the bottom shortcut bar, and the on-screen keyboard as well as double left-clicks on normal touches.
- **v0.45:**
  - **Android & Switch (Final Audit Polish):**
    - Scaled `width` and `height` by `screen_zoom` (with framebuffer/`bar_h` clamping) in `core_lua.c:sdl_get_png_screenshot()` so zoomed screenshots & save thumbnails never crop or read out-of-bounds.
    - **Switch:** Detected initial docked mode (`appletGetOperationMode() == AppletOperationMode_Console`) in `main.c:do_resize()` so docked launches start at 1920×1080 instead of 1280×720.
    - **Android:** Added `android:enableOnBackInvokedCallback="false"` in `AndroidManifest.xml` so Android 13–15 predictive back never bypasses `onBackPressed()`, and removed redundant `android_input_reset()` on `FOCUS_GAINED` so late WMS focus events don't cancel active touch gestures.
    - **Audio (`music.c`):** Zero-initialized `Sound` userdata in `loadsoundLua()` (only setting `SOUND_STREAMING` after mutex/cond/thread creation succeeds) and locked `s->mutex` around `SDL_CondSignal(s->cond)` in `soundCollectLua()` on Android.
- **v0.44:**
  - **Android & Switch (Deep Cross-Platform Adversarial Audit Fixes):**
    - **Android:** Guarded `android_save_if_ingame()` against re-entrancy during `wait.c` / active save / level transitions (`is_waiting()`, `s_android_bg_saving`, `not savefile_pipe.saving and not coroutine.running()`); added `android_input_reset()` on focus loss/gain to prevent leaked finger slots or stuck buttons across pause/resume; deferred `SDL_WINDOWEVENT_RESIZED` while paused and added `android:resizeableActivity="false"`; mapped Android Back (`onBackPressed` / `SDLK_AC_BACK`) to `SDLK_ESCAPE`; cleared bar/keyboard button highlight on `SDL_FINGERUP`.
    - **Switch:** Fixed HOME → Close Software hang (`event_filter()` now lets `SDL_QUIT` exit cleanly through `romfsExit()`); fixed docked ↔ undocked (1080p ↔ 720p) resolution switching (dropped `SDL_WINDOW_FULLSCREEN_DESKTOP` on Switch and handled `SDL_WINDOWEVENT_SIZE_CHANGED` + cursor clamping + live `SDL_GetWindowSize` init); synced `core.mouse.get()`/`set()` and `SDL_MOUSEWHEEL` with Switch's virtual cursor; fixed on-screen keyboard `KMOD_LSHIFT`/`KMOD_LCTRL`, `<`/`>`, and `!@#$%^&*()` scancodes; fixed multi-touch / Gamepad `X` stuck LMB and `Y` overlay bleed; cleared sticky modifiers before gamepad inputs.
    - **Shared GLES 1.1 & Audio (`Android` + `Switch`):** Implemented `GL_RGB` → `GL_RGBA` fallback in `glReadPixels()` (fixes heap-garbage save thumbnails on GLES 1.1) + `bar_h` offset in `sdl_get_png_screenshot()` and `wait.c:glCopyTexSubImage2D()`; fixed `GL_UNPACK_ALIGNMENT` for 24-bit `GL_BGR` texture uploads (`width % 4 != 0`); restored `GL_MODELVIEW` after overlay drawing; locked `s->mutex` around `loaderShouldExit` and added 100ms `SDL_CondWaitTimeout` in `music.c` on Switch; updated `portlibs/switch/build-*.sh` devkitpro fallback path.
- **v0.43:**
  - **Android (7th Audit Fix):** Blocked `SDLThread` on `extractErrorLatch` (released on `"Exit"` or `onDestroy()`) and skipped `SDL_main` if first-run asset extraction fails, so the `"Setup Error"` dialog stays readable and native engine startup never runs against partial assets.
- **v0.42:**
  - **Android (6th Full-Surface Adversarial Audit Fixes):**
    - Synced `core.mouse.get()` and `core.mouse.set()` (`core_lua.c`) with Android's virtual touchpad cursor (`android_input_get_mouse` / `android_input_set_mouse`) so item context menus, inventory/store tooltips, and button hover/press checks use the virtual cursor instead of raw finger coordinates.
    - Fixed streaming music `static_source` leak + zombie playback in `music.c:soundCollectLua()` (now stops, detaches buffers, and deletes `s->static_source` before `alDeleteBuffers`).
    - Fixed `ov_raw_seek()` data race in `music.c:soundPlayLua()` by acquiring `s->sound->mutex` before stopping/seeking/unqueuing.
    - Fixed double-tap & hold drag (and rapid `RCLK`) being cancelled 2 frames later by a pending deferred tap release in `android_input.c`.
    - Fixed on-screen keyboard `SHF`/`CAPS` and shifted symbols (`<`, `>`, etc.) preserving `KMOD_LSHIFT` (and `KMOD_LCTRL`) on `SDL_KEYDOWN` so Shift+letter shortcuts (`Shift+C`, `Shift+G`, `Shift+L`, `<`, `>`) work.
    - Guarded first-run asset extraction `AlertDialog` against `BadTokenException` and surfaced extraction `IOException` errors cleanly in `ToME4Activity.java`.
- **v0.41:**
  - **Android (5th Adversarial Audit Fixes):**
    - Fixed permanent audio silence if `alcOpenDevice()` ran while paused (`portlibs/android/alcompat/alcompat.c` now always calls `SDL_PauseAudioDevice(s_dev, 0)` so `ANDROIDAUDIO_PauseDevices`/`ResumeDevices` own `device->paused` while `mix_callback` + `SDLAudioManager` park silence at 0% CPU).
    - Wrapped `AudioTrack.write()` calls in `SDLAudioManager` with `try/catch (Throwable)` so concurrent `audioShutdown()` releasing `AudioTrack` can never throw an uncaught JNI exception while `SDLThread` finishes `android_save_if_ingame()`.
- **v0.40:**
  - **Android (4th Adversarial Audit Fixes — Critical CPU Spin & ANR Deadlock):**
    - **Fixed 100% CPU background spin on SDL audio thread:** Removed `SDL_PauseAudioDevice(s_dev, p)` from `alcompat_set_paused()` (in SDL 2.0.7, pre-setting `device->paused = 1` caused `ANDROIDAUDIO_PauseDevices()` to skip locking `mixer_lock`, making `SDL_RunAudio` busy-spin against `audioWriteShortBuffer` in the background). Also added `sAudioLock` synchronization and `wait()`/`notifyAll()` parking in `SDLAudioManager` (`audioOpen`, `audioPause`, `audioResume`, `audioShutdown`, `audioWrite*`) so `AudioTrack` transitions are race-free and audio writes never spin at 0 µs when paused.
    - **Fixed AB-BA deadlock (ANR) between Java UI thread and SDL timer thread:** Released `renderingLock` / `realtimeLock` before calling `SDL_PushEvent()` in `redraw_timer()` / `realtime_timer()` so they never invert lock order with `SDL_event_watchers_lock` -> `event_filter()`.
    - **Fixed clean Android shutdown & direct `onDestroy()` auto-save:** Triggered `android_save_if_ingame()` on `case SDL_QUIT:` when `!s_android_bg_saved` (covers `nativeQuit()` flushing `FOCUS_LOST`), unregistered `SDL_SetEventFilter(NULL, NULL)` and nulled timer locks before `_exit(0)` on Android (preventing UAF, leaked threads, and dirty-global crashes on relaunch), and added `ToME4Activity.onDestroy()` -> `SDLAudioManager.audioShutdown()`.
- **v0.39:**
  - **Android (3rd Adversarial Audit Fixes):**
    - Fixed `onDestroy()` / Recents-kill ANR & UI-thread Lua race by letting `SDL_QUIT` pass through `event_filter()` directly to `SDLThread` on Android (never calling `game:onQuit()` on the Java UI thread or swallowing `SDL_QUIT`).
    - Made `SDL_APP_WILLENTERBACKGROUND` / `WILLENTERFOREGROUND` the sole authority for `s_android_bg` so stale queued `FOCUS_LOST` / `MINIMIZED` events after a rapid pause→resume never re-pause or trigger a duplicate save.
    - Guarded `music.c:soundPlayLua()`'s `SDL_CondWait` with `!alcompat_is_paused()` + `100 ms` timeout to prevent a mid-tick pause deadlock, and ordered `ToME4Activity.onWindowFocusChanged()` audio state updates before `super`.
- **v0.38:**
  - **Android (Final QA Sign-Off Fixes):** Added `s_android_bg_saving` guard to both `on_redraw()` and `redraw_now()` so `Savefile:saveGame()` / `saveWorld()` can never invoke GL/EGL calls during background auto-save, and synchronized `loaderShouldExit` checks/writes under `s_pause_mutex` (`alcompat_wait_if_paused_cb` / `alcompat_signal_under_pause_lock`) to eliminate any lost-wakeup race between `streamingLoader` and `soundCollectLua`.
- **v0.37:**
  - **Android (3rd Independent QA Sign-Off Fixes):** Resolved all 5 remaining edge-case bugs from sign-off audit:
    - Fixed `streamingLoader` / `soundCollectLua` GC/exit deadlock while paused (`alcompat_wait_if_paused(&loaderShouldExit)` + `alcompat_wake_waiters()` in `music.c` + unpause on `SDL_QUIT`).
    - Made background auto-save 100% headless (`on_redraw()` guarded by `!isActive || s_android_bg`, and `savefile_pipe.forceWait` overridden to drain `self.co` without `Dialog:simpleWaiter` or `core.display.forceRedraw()`).
    - Triggered `android_save_if_ingame()` on `SDLThread` inside `event_filter()` on `SDL_APP_WILLENTERBACKGROUND` (guarded by `SDL_ThreadID() == s_main_thread_id`) so the save writes to disk *before* SDL 2.0.7's `Android_PumpEvents()` blocks on `Android_ResumeSem`.
    - Fixed `SDLAudioManager.audioResume()` to resume from `PLAYSTATE_STOPPED` (`!= PLAYSTATE_PLAYING`) and synced `ToME4Activity` audio state across both `onResume()` and `onWindowFocusChanged()`.
- **v0.36:**
  - **Android (2nd Independent QA Audit Fixes):** Resolved all 6 remaining HIGH/MEDIUM findings:
    - Made `android_save_if_ingame()` write synchronously straight to disk (`config.settings.background_saves = false` during the save, restored via `pcall`), stubbed `takeScreenshot` so zero OpenGL/`glReadPixels` calls ever run against a destroyed EGL surface, and gated strictly on `player && !player.dead && !creating_player && level && zone && save_name ~= ''`.
    - Added `alcompat_wait_if_paused()` condvar sleep in `alcompat.c` + `music.c:streamingLoader` so Ogg streaming threads cause **0 wakeups/sec** while backgrounded.
    - Hardened `SDLAudioManager.java` (`audioOpen`, `audioWriteShortBuffer`, `audioWriteByteBuffer`) with local `AudioTrack` snapshots and in-loop `mAudioPaused` checks, and marked `isActive` `volatile` in `main.c`.
- **v0.35:**
  - **Android:** Added thread-safe automatic save (`android_save_if_ingame()` on `SDLThread`) whenever the app enters the background during an active character run (before sleeping in `SDL_WaitEvent`), so progress is preserved even if Android later reclaims the backgrounded process.
- **v0.34:**
  - **Android (Independent QA Audit Fixes):** Fixed 3 high-severity background-pause issues caught by independent QA audit:
    - Added `SDLAudioManager.audioPause()` (`AudioTrack.pause()` + `flush()`) and `audioResume()` (`AudioTrack.play()`), wired into `ToME4Activity.onPause()` and `onWindowFocusChanged()`, so Android releases `AudioFlinger` and the kernel `AudioMix` wakelock immediately in the background (allowing deep sleep/Doze).
    - Synchronized `android_enter_background()` / `android_enter_foreground()` under `renderingLock` and `realtimeLock` and reset `redraw_pending = 0` / `realtime_pending = 0` so resuming can never permanently freeze rendering or ticks.
    - Guarded `SDL_WINDOWEVENT_RESIZED` with `if (!isActive) break;` on Android and skipped `handleIdleTransition(1)` while backgrounded so `s_saved_display_fps` is preserved.
- **v0.33:**
  - **Android & Linux:** Increased first-run auto-detected UI zoom by ~10% across all resolution tiers (`720p` → `110%`, `1080p` → `135%`, `1440p` → `165%`, `1600p+` → `190%`, `4K` → `220%`).
- **v0.32:**
  - **Android:** Eliminated background battery drain by also removing both SDL timers (`display_timer_id` at 30 Hz and `realtime_timer_id`) when entering the background (`android_enter_background()`), and restoring them cleanly on return to foreground (`android_enter_foreground()`), so the app triggers zero render/timer/audio CPU wakeups while backgrounded.
- **v0.31:**
  - **Android:** Fully pause audio (`alcompat_set_paused(1)` -> `SDL_PauseAudioDevice` + silent mix guard) and suspend rendering/game loop (`isActive = FALSE`) whenever the app leaves the foreground (`SDL_APP_WILLENTERBACKGROUND` / `SDL_APP_DIDENTERBACKGROUND` / `SDL_WINDOWEVENT_FOCUS_LOST` / `MINIMIZED`), resuming cleanly on return to foreground.
- **v0.30:**
  - **Android:** Enabled smart first-run UI auto-zoom in `main.c` using the display short edge (landscape height: `720p` → `100%`, `1080p` → `125%`, `1440p` → `150%`, `1600p+` → `175%`, `4K` → `200%`, seeded into `screen_zoom.cfg` only when unset).
- **v0.29:**
  - **Linux (x86_64):** Enabled pixel-snapped map tile quads + UV inset (`map.c:do_quad()`), `GL_CLAMP_TO_EDGE` (`core_lua.c:make_texture_for_surface()`), and `screen_zoom`-scaled `glScissor()` (`core_lua.c:gl_scissor()`) on `SELFEXE_LINUX` to eliminate 1px grid-line seams and clipped lists at zoom > 100%; added smart first-run auto-zoom in `main.c` (`1080p` → `125%`, `1440p` → `150%`, `1600p/1800p` → `175%`, `4K` → `200%`, seeded into `~/.t-engine/4.0/settings/screen_zoom.cfg` only when unset).
- **v0.28:**
  - **Linux (x86_64):** Fixed white screen on real Linux desktops/compositors (Wayland/X11/Gamescope): stopped calling illegal `SDL_GetWindowSurface()` on an `SDL_WINDOW_OPENGL` window in `main.c` (using `SDL_GetWindowSize()` stub instead), set `SDL_GL_DOUBLEBUFFER=1` + opaque `ALPHA_SIZE=0` before `SDL_CreateWindow()`, used `SDL_SetWindowBordered()` instead of destroying/recreating the OpenGL context on resize, and defaulted `SDL_VIDEODRIVER=x11` in `AppRun` so GLX/GLEW always gets a clean X11/XWayland OpenGL context.
- **v0.27:**
  - **Linux (x86_64):** Fixed white screen on modern Mesa/OpenGL drivers after loading (`main.c` disables `fbo_active` / `shaders_active` on `SELFEXE_LINUX` to bypass ToME4's legacy GLSL 1.20 `full_fbo.frag` uninitialized `gl_FragColor.a` bug without triggering Safe Mode).
- **v0.26:**
  - **Linux (x86_64):** Switched `build-linux.sh` to package a single-file Type-2 **AppImage** (`release/tome4-1.7.6-mod0.26-x86_64.AppImage`) using shared `portlibs/linux/appimage-runtime-x86_64` + `mksquashfs`, custom `tome4.png` icon, `tome4.desktop`, `AppRun`, and full bundled `lib/` (including `libvorbisenc.so.2`).
- **v0.25:**
  - **Linux (x86_64):** Added reproducible portable Linux x86_64 build (`build-linux.sh` → `release/tome4-1.7.6-mod0.25-linux-x86_64.zip`) with native x86_64 LuaJIT 2.1 (JIT enabled), desktop OpenGL + `glew.c`, FreeType2 `sdl2_ttf.c` & SDL2-Audio `alcompat.c`, bundled non-core `.so` libraries in `lib/`, `run.sh` launcher, all 3 DLCs, and the latest `tome-chaos-world.teaa` addon.
  - **Windows:** Added reproducible `build-windows.sh` repacking the portable Windows ZIP with the latest hardened `tome-chaos-world.teaa`.
- **v0.24:**
  - **Switch:** Reserved the bottom shortcut bar strip (`game_h = win_h - bar_h`, `glViewport` + `screen->h` + `glScissor` offset — matching Android's zero-overlap layout) and replaced the lone `[KB]` pill with a full 11-button shortcut bar (`RCLK | HOV | ESC | ENT | Z | R | G | > | < | WAIT | KB`), where `RCLK` is a one-shot right-click touch modifier and `HOV` toggles hover-only tooltip inspection; updated `build.sh` to locate `devkitpro` under `game_mods/dcss/tools/devkitpro`.
- **v0.23:**
  - **Android:** Added custom dark-fantasy runic crest launcher icon (`mipmap-mdpi`..`xxxhdpi` + Android 8+/14 adaptive icon `mipmap-anydpi-v26/ic_launcher.xml` compiled via `aapt2`).
- **v0.22:**
  - **Android:** Fixed 1-finger tap-to-left-click and 2-finger tap-to-right-click by deferring `SDL_MOUSEBUTTONUP` by 2 frames in `android_input_update()` (ToME4's UI ignored same-frame down+up clicks), and routed `SDL_MOUSEWHEEL` coordinates in `main.c` through the virtual cursor `(mousex, mousey)` so 2-finger scrolling always scrolls the list/panel under the cursor.
- **v0.21:**
  - **Android:** Switched the game area to **laptop-style touchpad controls** (1-finger relative cursor glide with live hover, 1-finger tap = Left Click, double-tap & hold = Left-Click Drag, 2-finger tap = Right Click, 2-finger vertical drag = Mouse Wheel Scroll) and streamlined the bottom shortcut bar to `RCLK | ESC | ENT | Z | R | G | > | < | WAIT | KB` (removing `LCLK` and prioritizing the most frequently used non-UI ToME4 keys).
- **v0.20:**
  - **Android:** Reserved the bottom shortcut bar strip (`game_h = win_h - bar_h`) so ToME4's viewport, `screen->h`, `glOrtho`, `glScissor`, and cursor bounds all live strictly above the shortcut bar—eliminating all overlap with ToME4's bottom talent hotbar and UI panels.
- **v0.19:**
  - **Android:** Fixed `lua_open()` returning `NULL` (`SIGSEGV` in `luaL_openlibs`) on Android 14+ ARM64 devices with tagged `scudo` heap pointers (`PR_TAGGED_ADDR_ENABLE`) by removing `-DLUAJIT_USE_SYSMALLOC` from `portlibs/android/build-all.sh` so LuaJIT uses its native `mmap()` allocator (`lj_alloc.c`).
- **v0.18:**
  - **Android:** Fixed `dlopen` crash on startup (`__PHYSFS_Archive*_GRP/HOG/LZMA/MVL/QPAK/WAD` and `__emutls_get_address` undefined symbols in `libmain.so` caused by `-DPHYSFS_SUPPORTS_*=0` matching `#ifdef` in `physfs.c`), and added `-Wl,--no-undefined` to guarantee zero missing dynamic symbols at link time.
  - **Procedural World (`tome-chaos-world.teaa`):** Fixed 53-bit float overflow in `hash2()` and added a guaranteed walkable core fallback in `generate_continent()` so small islands (`Island of Rel`, `Charred Scar`) can never roll 0 walkable tiles on any random seed; added `fflush(stdout)` in `main.c:traceback()`.
- **v0.17:** Fixed two GLES 1.1 / zoom rendering bugs on **Switch & Android**:
  - Fixed missing Main Menu background image (and any 24-bit RGB textures) by matching `internalFormat == format` (`GL_RGB` vs `GL_RGBA`) in `core_lua.c:make_texture_for_surface()`.
  - Fixed cut-off icons/lists on the skill selection (`LevelupDialog`) and scrollable screens when `screen_zoom != 100%` by scaling `glScissor()` coordinates by `screen_zoom` to physical framebuffer pixels (`core_lua.c:gl_scissor()`), and synced `screen->w/h` dynamically with `SDL_GetWindowSize()` per frame for docked/undocked transitions.
- **v0.16:** Disabled all Lua debug-hook & debug-logging overhead on **Switch & Android** (`no_debug = TRUE` turns Lua `print()` into a no-op; completely removed `lua_sethook(LUA_MASKCOUNT)` in `wait.c` so the LuaJIT VM never enters debug-hook mode during loading or level generation).
- **v0.15:** Major level-generation & loading performance fixes for **Switch & Android**:
  - Throttled `wait.c` `LUA_MASKCOUNT` debug hook from `300` → `50000` instructions and throttled `SDL_PumpEvents()` + `redraw_now()` to `150 ms` (eliminates thousands of C-hook/IPC breaks per second during level generation on interpreter-only LuaJIT).
  - Skipped allocating & uploading the 64 MB zero-filled `largest_black` buffer for `4096×4096` tilesets in `core_lua.c:make_texture_for_surface()` (passes `NULL` to `glTexImage2D`, saving 64 MB RAM and 16.7M-pixel CPU byte-swaps per tileset).
  - Switched `te4_log.txt` from line-buffered (`_IOLBF`) to 8 KB block-buffered (`_IOFBF`) to avoid thousands of synchronous SD/storage writes during `Zone:newLevel()`.
- **v0.14:**
  - **Switch:** Added a bottom-right **`[KB]`** button (and `R3` shortcut) that expands a DCSS-style 4-row translucent on-screen QWERTY / `?123` keyboard rendered in GLES 1.1 with a crisp embedded bitmap font; works with both touch and Left-Stick virtual cursor + `X` and dispatches `SDL_KEYDOWN`/`SDL_TEXTINPUT`/`SDL_KEYUP` for character naming and hotkeys.
  - **Android (`arm64-v8a` APK):** Built full Android port (`tome4-1.7.6-mod0.14-android.apk`) with shared `portlibs/android/` (`LuaJIT 2.1`, `glcompat` GLES 1.1, `libogg`/`libvorbis`/`libvorbisfile`, `alcompat` OpenAL-over-SDL2-Audio, FreeType2-backed `SDL2_ttf`, `libpng`, `SDL2`/`SDL2_image`), Magic DOSBox-style touch controls (touch-to-hover, 2-finger scroll, bottom shortcut bar with `LCLK`/`RCLK`/`ESC`/`ENT`/`Z`/`R`/`I`/`C`/`KB` + expandable QWERTY keyboard), all 3 DLCs + `tome-chaos-world.teaa`, and first-run asset extractor.
- **v0.13:** Fixed black screen when clicking **New Game** (module reboot `boot` → `tome-1.7.6`): fixed Switch `PHYSFS_init()` failing silently when `argv[0]` is empty (`__PHYSFS_platformCalcBaseDir()` / `__PHYSFS_platformRealPath()` in `physfs/platform/unix.c`) and fixed `fsync()` returning `-1` on Switch `sdmc:`/`romfs:` (`__PHYSFS_platformFlush()` in `physfs/platform/posix.c`), so `PHYSFS_deinit()` cleanly unmounts `boot` and loads `tome-1.7.6` + all 3 DLCs + `tome-chaos-world.teaa` into Character Creation. Also fixed black grid-line seams between tiles when `screen_zoom != 100%` (pixel-snapped map tile quad vertices + UV inset in `map.c:do_quad()` and `GL_CLAMP_TO_EDGE` in `core_lua.c:make_texture_for_surface()`).
- **v0.12:** Disabled all online/connectivity features by default on Switch (`no_connectivity = TRUE`, pre-seeded `disable_all_connectivity.cfg` + `firstrun_gdpr.cfg` + `firstrun.profile` so the game boots straight to the Main Menu with zero online popups or DNS thread spam); fixed `core.game.reboot()` crash by stopping particle threads (`free_particles_thread()`) before `lua_close()` and `PHYSFS_deinit()` (required when transitioning from Main Menu into New Game).
- **v0.11:** Fixed root cause of blank screen on Switch! `screen` was `NULL` on Switch (causing `sdl_screen_size()` to report `0×0` to Lua and `glOrtho` to fail with `GL_INVALID_VALUE` `0x501`, leaving `GL_PROJECTION` as identity). Populated `screen` stub with live `SDL_GetWindowSize` (`1920×1080`) in `do_resize()` and enforced clean `glViewport` + `glOrtho` per frame in `on_redraw()`.
- **v0.10:** Switched Nintendo Switch OpenGL context from Mesa Desktop Compatibility Profile (which emitted Maxwell `Invalid insn` shaders in Eden) to native **OpenGL ES 1.1 (`GLESv1_CM`)** — the exact rendering stack proven in `dcss` Switch — with `glcompat` translating `glOrtho`→`glOrthof`, `GL_QUADS`→`GL_TRIANGLES` (`GL_UNSIGNED_SHORT`), `GL_BGRA`/`GL_BGR`→`GL_RGBA`/`GL_RGB`, and `glPushAttrib(GL_VIEWPORT_BIT)`.
- **v0.9:** Replaced client-side vertex array `glDrawArrays` with immediate-mode `glBegin(GL_TRIANGLES)` / `glColor4f` / `glTexCoord2f` / `glVertex2f` / `glEnd()` dispatch in `portlibs/switch/glcompat/switch_glcompat.c` so every T-Engine4 draw call uses the exact Switch Mesa Nouveau rendering path proven working by the virtual cursor.
- **v0.8:** Fixed blank screen on Switch Mesa Nouveau by converting `glDrawArrays(GL_QUADS, ...)` to indexed `GL_TRIANGLES` (`glDrawElements`) and normalizing legacy `glTexImage2D` internal formats (`3`/`4` → `GL_RGB`/`GL_RGBA`) in `portlibs/switch/glcompat/switch_glcompat.c`; matched initial `resizeWindow()` viewport to live Switch window dimensions (`1920×1080`).
- **v0.7:** Added T-Engine4's `table.sort(t, field)` key-sorting extension in `bootstrap/boot.lua` (fixing `ActorFOV.lua:86` Lua errors on standard LuaJIT 2.1).
- **v0.6:** Fixed Switch EGL/Nouveau display layer corruption when Lua calls `do_resize()` (`resizeNeedsNewWindow` now always returns `FALSE` and `SDL_SetWindowSize`/`SDL_SetWindowFullscreen` are skipped on an active Switch window).
- **v0.5:** Fixed PhysFS 2.0 `PHYSFS_BYTEORDER` defaulting to big-endian on `__aarch64__` (`physfs_internal.h`), which had caused all `.teae`/`.team`/`.teaa`/`.teaac` ZIP archives to fail signature verification on Switch; pre-created `sdmc:/switch/tome4/.t-engine/4.0` on startup.
- **v0.4:** Fixed Switch PhysFS `lstat()` (`ENOSYS` on libnx RomFS/SDMC) by using `stat()` in `__PHYSFS_platformExists()` and returning `0` in `__PHYSFS_platformIsSymLink()` (`physfs/platform/posix.c`) so `te4-1.7.6.teae` and all `.team`/`.teaa`/`.teaac` archives mount cleanly.
- **v0.3:** Moved project under `game_mods/tome4/`; fixed critical boot blocker where LuaJIT `luaL_loadfile` / `require` bypassed PhysFS (`te4_lj_load.c` + `te4_lib_package.c` now read via `PHYSFS_openRead`/`PHYSFS_exists`); disabled unwanted Switch `swkbd` popup on boot (`SDL_StartTextInput` guarded in `main.c` and `core_lua.c`); skipped desktop `SDL_SetWindowIcon` on Switch.
- **v0.2:** Added Switch virtual cursor & touch controls (`switch_input.{h,c}`: Left Stick hover cursor + `X`/`Y` clicks + `D-Pad Left`/`L` + touch right-click + `D-Pad Right`/`ZL` + touch hover-only + `B` close topmost window) and bundled the fully procedural, 100%-connected **Procedural World of Eyal** addon (`tome-chaos-world.teaa`) with radial dungeon level curves.
- **v0.1:** Initial Nintendo Switch port of T-Engine4 1.7.6 (`t-engine.elf` + LuaJIT 2.1 interpreter + Mesa GL 2.1 compat + PhysFS `romfs:/`/`sdmc:/` support + all 3 DLCs packed into `.xci`).
