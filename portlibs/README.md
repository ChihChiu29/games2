# `portlibs/`

Shared third-party libraries, cross-compiled portlibs, and their build scripts required to build and run game mods/ports in this repository (e.g., Nintendo Switch / `devkitA64` libraries such as LuaJIT, GL4ES, etc.).

## Layout

Each library lives in its own subdirectory (e.g., `portlibs/switch/<lib>/` or `portlibs/<lib>/`) with its build script and/or prebuilt headers and static archives so individual game projects (`dcss/`, `tome4/`, `game_mods/*`) can link against them without duplicating builds.
