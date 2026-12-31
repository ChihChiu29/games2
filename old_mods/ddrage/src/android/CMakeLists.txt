cmake_minimum_required(VERSION 3.18)
project(ddrage C)

# Native Android NDK shared library (links against SDL2)
# All portable game core + unified SDL2 backend live cleanly under ../core and ../platform.
add_library(main SHARED
    ../core/fb.c
    ../core/input_buf.c
    ../core/sprites.c
    ../core/game.c
    ../core/assets_data.c
    ../platform/plat_sdl.c
)

target_include_directories(main PRIVATE ../core)
target_compile_options(main PRIVATE -std=gnu99 -O2 -Wall -Wextra)
target_link_libraries(main SDL2 m log)
