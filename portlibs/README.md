# `portlibs/`

Shared third-party libraries, cross-compiled portlibs, and their build scripts required to build and run game mods/ports in this repository.

## HTML5 / Android WebView (`portlibs/brick_lcd/`, `portlibs/react-layout-editor/`)

- **`brick_lcd/`** ([README.md](file:///home/chih/Workspace/git/games2/portlibs/brick_lcd/README.md)) — Zero-dependency ES-module Retro Brick-Game LCD presentation library: discrete-refresh (`14 Hz`) reflective sage-olive LCD brick matrix with passive-matrix 残影, responsive desktop/mobile handheld bezel & data-driven readout panel, and 1-bit WebAudio chiptune SFX synthesizer.
- **`react-layout-editor/`** ([README.md](file:///home/chih/Workspace/git/games2/portlibs/react-layout-editor/README.md)) — Generic, dev-only (`?edit=1` / `Alt+E`) React + Vite visual layout editor for dragging, scaling, and rotating top-level screen elements and saving overrides directly to `layout.json` with zero production bloat.

## Nintendo Switch (`portlibs/switch/`)

- **`luajit/`** ([build-luajit.sh](file:///home/chih/Workspace/git/games2/portlibs/switch/build-luajit.sh)) — LuaJIT 2.1 cross-compiled for `aarch64-none-elf` (`devkitA64`) in interpreter-only mode (`LJ_HASJIT=0`, `LUAJIT_USE_SYSMALLOC`, `LUAJIT_SECURITY_PRNG=0`) for Horizon OS W^X compatibility. Produces `luajit/lib/libluajit.a` and headers.
- **`glcompat/`** ([build-glcompat.sh](file:///home/chih/Workspace/git/games2/portlibs/switch/build-glcompat.sh)) — Desktop OpenGL 1.x/2.1 Compatibility Profile entrypoint loader (`eglGetProcAddress` dispatch for `switch-mesa` Nouveau) + minimal `GL/glu.h`. Produces `glcompat/lib/libglcompat.a`.
- **[pack-switch-xci.py](file:///home/chih/Workspace/git/games2/portlibs/switch/pack-switch-xci.py)** — Standalone 3-NCA Nintendo Switch `.xci` packager and `hactool` verifier (no `.nro` intermediates).
