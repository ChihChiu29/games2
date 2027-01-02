# The Typing of the Dead — Nintendo Switch (.xci)

Standalone Nintendo Switch `.xci` packaging **The Typing of the Dead (USA, Sega Dreamcast)** running on a customized **Flycast** Switch (`libnx`) build, designed for **Eden** (and Switch CFW).

## Release Output
- `release/TypingOfTheDead-v1.9-switch.xci` (~1.15 GiB)
- **Title ID:** `0x0100707D000DC000`
- **Version:** `1.9`

## What's Pre-Configured
- **Auto-boot:** Launches `romfs:/game/Typing of the Dead, The (USA).gdi` directly on startup using the bundled Dreamcast BIOS (`romfs:/data/dc_boot.bin` and `dc_flash.bin`).
- **Dreamcast Keyboard Ready:** Automatically configures **Port A = Dreamcast Keyboard** (`MDT_Keyboard`) and **Port C = Sega Controller + VMU** (`MDT_SegaController` + `MDT_SegaVMU`, matching the game's on-screen prompt) so typing works immediately and high scores / drill progress can be saved.
- **Persistent Saves:** Saves config, `dc_flash.bin`, and VMU data to `sdmc:/switch/totd/`.
- **Eden-Safe Memory & JIT:**
  - Uses standard heap RAM instead of `hbmenu`-only `envGetOwnProcessHandle()` / `svcMapProcessCodeMemory` fastmem and disables hardware page-fault VRAM traps (`libnx_vmem.cpp`).
  - Probes `libnx` `jitCreate` (`JitType_CodeMemory`) at startup for the SH4 ARM64 dynarec and automatically falls back to the SH4 interpreter if unavailable. ARM7 and AICA DSP run in interpreter mode (`FEAT_AREC = DYNAREC_NONE`, `FEAT_DSPREC = DYNAREC_NONE`).

## Eden Setup Notes
- Open `release/TypingOfTheDead-v1.9-switch.xci` in Eden.
- Make sure **USB Keyboard** emulation is enabled in Eden's input settings (`Controls → Advanced → Enable Keyboard`) so your PC keyboard is forwarded to Switch `hid:sys` / SDL2.

## Building
```bash
./old_mods/totd/build.sh
```
Requires `game_mods/dcss/tools/devkitpro` (`devkitA64`, `libnx`, `switch-mesa`, `switch-sdl2`, `hactool`) and Switch `prod.keys` at `/home/chih/.switch/prod.keys`. All Flycast Switch/Eden modifications are saved in [patches/flycast-switch-totd.patch](patches/flycast-switch-totd.patch).

## Changelog
- **v1.9**: Fixed stretched polygon lines across the screen (`core/rend/gles/gles.cpp`): disabled `GL_PRIMITIVE_RESTART_FIXED_INDEX` on `__SWITCH__` so Flycast emits standard degenerate stitching triangles instead of `0xFFFFFFFF` restart indices (which Switch Mesa Nouveau / Eden fetched as out-of-bounds `(0,0)` vertices).
- **v1.8**: Moved default Controller + VMU from Port B to **Port C** (`device3` + `device3.1 = MDT_SegaVMU`) to match *The Typing of the Dead*'s on-screen `Controller with memory card -> Port C or D` requirement.
- **v1.7**: Fixed black screen after the SEGA license screen in Eden (`CreateGraphicsPipeline: Instruction IMAD (reg) is not implemented`): disabled GLSL 4×4 `ditherTable` integer indexing (`DITHERING = 0` in `gles.cpp` / `postprocess.cpp`) and replaced integer `color_idx % 32` / `texelFetch` in `getPaletteEntry` with float UV `texture(palette, c)` so Switch Mesa Nouveau never emits Maxwell `IMAD (reg)`.
- **v1.6**: Defaulted `UseReios = true` (Flycast HLE BIOS) and `FastGDRomLoad = true` on Switch (`core/cfg/option.cpp`) to bypass the `dc_boot.bin` post-spiral stall and boot directly into *The Typing of the Dead* (`1ST_READ.BIN`).
- **v1.5**: Reverted `-DUSE_GLES2=ON` back to **OpenGL ES 3.2 (`-DUSE_GLES=ON`)** — GLES 2.0 rendered solid gray on Switch Mesa's GLES 3.2 context whereas GLES 3.2 renders geometry properly; retained the `SDLAudioBackend::push()` bounded 20 ms `read_wait.Wait(20)` deadlock fix.
- **v1.4**: Fixed post-SEGA-chime hang & black screen in Eden:
  - Fixed infinite `read_wait.Wait()` deadlock in `SDLAudioBackend::push()` (`audiobackend_sdl2.cpp`) by using a bounded 20 ms timeout so Switch/Eden `audout` stalls never freeze the SH4 emulation thread.
  - Switched Flycast Switch rendering from Desktop OpenGL 4.3 Core Profile to OpenGL ES 2.0 (`-DUSE_GLES=ON -DUSE_GLES2=ON`) for clean Mesa Nouveau rendering in Eden.
- **v1.3**: Fixed `vramNotifyWriteRange()` wrap-around edge case (`size > VRAM_SIZE - PAGE_SIZE`) and guarded `release_jit_block()` against null `Jit` slot matching.
- **v1.2**: Hardened software VRAM invalidation (routed SH4 ARM64 dynarec immediate VRAM stores through slow path in `rdv_writeMemImmediate`, added `ReadRTTBuffer` invalidation, handled `size >= VRAM_SIZE` wrap-around, and made `vramPageLocked` `std::atomic<u8>`).
- **v1.1**: Fixed 3 bugs found during independent audit:
  - Persisted Port A Dreamcast Keyboard + Port B Controller/VMU as compiled Switch defaults (`core/cfg/option.cpp`) and used `config::setTransient("config", "Dynarec.Enabled", "no")` when `jitCreate` is unavailable so `Emulator::loadGame()`'s `Settings::reset()` never wipes them.
  - Enabled `__SWITCH__` code-integrity checks in `RuntimeBlockInfo::SetProtectedFlags()` (`blockmanager.cpp`) so SH4 dynarec never runs stale overlaid code without page-fault traps.
  - Added low-overhead software VRAM texture-cache invalidation (`vramPageLocked` + `vramNotifyWrite*`) across `pvr_mem.cpp`, `addrspace.cpp`, and `sh4_mem.cpp`.
- **v1.0**: Initial standalone Switch `.xci` build bundling Flycast (`libnx`) + *The Typing of the Dead (USA)* Dreamcast GDI + Dreamcast BIOS with auto-boot, Port A Dreamcast Keyboard, Port B Controller+VMU, and Eden-safe `jitCreate`/interpreter fallback.
