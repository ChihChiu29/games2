cmake_minimum_required(VERSION 3.18)
project(soulfist C)

add_library(main SHARED
    ../core/fb.c
    ../core/input_buf.c
    ../core/data.c
    ../core/assets_data.c
    ../core/tilemap.c
    ../core/sprites.c
    ../core/save.c
    ../core/game.c
    ../platform/plat_sdl.c
)

target_include_directories(main PRIVATE ../core)
target_compile_options(main PRIVATE -std=gnu99 -O2 -Wall -Wextra)
target_link_libraries(main SDL2 m log)
