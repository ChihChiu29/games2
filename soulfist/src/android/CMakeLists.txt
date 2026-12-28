cmake_minimum_required(VERSION 3.18)
project(soulfist C)

set(SDL2_INCLUDE_DIR "" CACHE PATH "Path to SDL2 headers")
set(SDL2_LIB "" CACHE FILEPATH "Path to prebuilt libSDL2.so")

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
if(SDL2_INCLUDE_DIR)
    target_include_directories(main PRIVATE "${SDL2_INCLUDE_DIR}")
endif()

target_compile_options(main PRIVATE -std=gnu99 -O2 -Wall -Wextra)

if(SDL2_LIB)
    add_library(SDL2_prebuilt SHARED IMPORTED)
    set_target_properties(SDL2_prebuilt PROPERTIES IMPORTED_LOCATION "${SDL2_LIB}")
    target_link_libraries(main SDL2_prebuilt m log)
else()
    target_link_libraries(main SDL2 m log)
endif()
