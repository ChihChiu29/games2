# `portlibs/`

Shared third-party libraries, cross-compiled portlibs, and their build scripts required to build and run game mods/ports in this repository.

## Nintendo Switch (`portlibs/switch/`)

- **`luajit/`** ([build-luajit.sh](file:///home/chih/Workspace/git/games2/portlibs/switch/build-luajit.sh)) — LuaJIT 2.1 cross-compiled for `aarch64-none-elf` (`devkitA64`) in interpreter-only mode (`LJ_HASJIT=0`, `LUAJIT_USE_SYSMALLOC`, `LUAJIT_SECURITY_PRNG=0`) for Horizon OS W^X compatibility. Produces `luajit/lib/libluajit.a` and headers.
- **`glcompat/`** ([build-glcompat.sh](file:///home/chih/Workspace/git/games2/portlibs/switch/build-glcompat.sh)) — Desktop OpenGL 1.x/2.1 Compatibility Profile entrypoint loader (`eglGetProcAddress` dispatch for `switch-mesa` Nouveau) + minimal `GL/glu.h`. Produces `glcompat/lib/libglcompat.a`.
- **[pack-switch-xci.py](file:///home/chih/Workspace/git/games2/portlibs/switch/pack-switch-xci.py)** — Standalone 3-NCA Nintendo Switch `.xci` packager and `hactool` verifier (no `.nro` intermediates).
