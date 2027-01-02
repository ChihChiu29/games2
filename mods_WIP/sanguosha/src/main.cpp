#include "audio.h"
#include "engine.h"
#include "ui.h"
#include <SDL.h>
#include <cstdio>
#include <cstring>
#include <string>

int main(int argc, char** argv) {
    for (int i = 1; i < argc; ++i) {
        if (std::strcmp(argv[i], "--selftest") == 0) {
            return sgs::GameEngine::runSelftest(40) ? 0 : 1;
        }
        if (std::strcmp(argv[i], "--version") == 0) {
            std::printf("Sanguosha Classic v%s\n", SANGUOSHA_VERSION);
            return 0;
        }
    }

    if (SDL_Init(SDL_INIT_VIDEO | SDL_INIT_AUDIO) != 0) {
        std::fprintf(stderr, "SDL_Init failed: %s\n", SDL_GetError());
        return 1;
    }

    SDL_Window* win = SDL_CreateWindow(
        "Sanguosha Classic v" SANGUOSHA_VERSION,
        SDL_WINDOWPOS_CENTERED, SDL_WINDOWPOS_CENTERED,
        800, 600, SDL_WINDOW_SHOWN
    );
    if (!win) {
        std::fprintf(stderr, "SDL_CreateWindow failed: %s\n", SDL_GetError());
        SDL_Quit();
        return 1;
    }

    SDL_Renderer* renderer = SDL_CreateRenderer(win, -1, SDL_RENDERER_ACCELERATED | SDL_RENDERER_PRESENTVSYNC);
    if (!renderer) {
        renderer = SDL_CreateRenderer(win, -1, SDL_RENDERER_SOFTWARE);
    }
    if (!renderer) {
        SDL_DestroyWindow(win);
        SDL_Quit();
        return 1;
    }

    sgs::AudioEngine audio;
    audio.init();

    sgs::GameEngine engine;
    sgs::GameUI ui;
    std::string assetRoot = "assets";
#ifndef __DJGPP__
    auto hasAssets = [](const std::string& dir) {
        std::string probe = dir + "/fonts/DejaVuSans-Bold.ttf";
        if (FILE* f = std::fopen(probe.c_str(), "rb")) {
            std::fclose(f);
            return true;
        }
        return false;
    };
    if (!hasAssets(assetRoot)) {
        if (char* bp = SDL_GetBasePath()) {
            std::string base(bp);
            SDL_free(bp);
            if (hasAssets(base + "assets")) assetRoot = base + "assets";
            else if (hasAssets(base + "../../assets")) assetRoot = base + "../../assets";
        }
        if (!hasAssets(assetRoot) && hasAssets("mods_WIP/sanguosha/assets")) {
            assetRoot = "mods_WIP/sanguosha/assets";
        }
    }
#endif
    ui.init(renderer, assetRoot);

    const Uint64 perfFreq = SDL_GetPerformanceFrequency();
    bool running = true;
    while (running && !ui.wantsQuit()) {
        SDL_Event ev;
        bool hasMotion = false;
        int motionX = 0, motionY = 0;
        while (SDL_PollEvent(&ev)) {
            if (ev.type == SDL_MOUSEMOTION) {
                hasMotion = true;
                motionX = ev.motion.x;
                motionY = ev.motion.y;
                continue;
            }
            if (hasMotion) {
                ui.handleMotion(motionX, motionY, engine);
                hasMotion = false;
            }
            ui.handleEvent(ev, engine, audio);
        }
        if (hasMotion) {
            ui.handleMotion(motionX, motionY, engine);
        }
        uint32_t nowMs = perfFreq ? static_cast<uint32_t>((SDL_GetPerformanceCounter() * 1000ULL) / perfFreq) : 0u;
        ui.update(nowMs, engine, audio);
        if (ui.needsRedraw()) {
            ui.render(renderer, engine);
        }
        SDL_Delay(16);
    }

    ui.shutdown();
    audio.shutdown();
    SDL_DestroyRenderer(renderer);
    SDL_DestroyWindow(win);
    SDL_Quit();
    return 0;
}
