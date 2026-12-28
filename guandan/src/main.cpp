#include "engine.h"
#include "ui.h"

#include <SDL.h>
#include <cstdlib>
#include <cstring>
#include <iostream>
#include <string>

#ifdef __SWITCH__
#include <switch.h>
#endif

static std::string resolveAssetDir() {
#ifdef __SWITCH__
    return "romfs:";
#elif defined(__ANDROID__)
    const char* env = std::getenv("GUANDAN_DATA_DIR");
    if (env && env[0]) return std::string(env);
    return ".";
#else
    char* base = SDL_GetBasePath();
    std::string dir = base ? std::string(base) : "./";
    if (base) SDL_free(base);
    return dir + "assets";
#endif
}

static std::string resolveSavePath() {
#ifdef __SWITCH__
    return "sdmc:/guandan_save.dat";
#elif defined(__ANDROID__)
    const char* env = std::getenv("GUANDAN_DATA_DIR");
    if (env && env[0]) return std::string(env) + "/guandan_save.dat";
    return "guandan_save.dat";
#else
    if (const char* appimg = std::getenv("APPIMAGE"); appimg && appimg[0]) {
        char* pref = SDL_GetPrefPath("games2", "Guandan");
        if (pref) {
            std::string dir(pref);
            SDL_free(pref);
            return dir + "guandan_save.dat";
        }
    }
    char* base = SDL_GetBasePath();
    std::string dir = base ? std::string(base) : "./";
    if (base) SDL_free(base);
    return dir + "guandan_save.dat";
#endif
}

int main(int argc, char* argv[]) {
#ifdef __SWITCH__
    romfsInit();
#endif

    bool selfTest = false;
    std::string screenshotPath;
    bool screenshotInGame = false;

    for (int i = 1; i < argc; ++i) {
        if (std::strcmp(argv[i], "--selftest") == 0) {
            selfTest = true;
        } else if (std::strcmp(argv[i], "--screenshot-title") == 0 && i + 1 < argc) {
            screenshotPath = argv[++i];
            screenshotInGame = false;
        } else if (std::strcmp(argv[i], "--screenshot-game") == 0 && i + 1 < argc) {
            screenshotPath = argv[++i];
            screenshotInGame = true;
        }
    }

    if (selfTest) {
        std::string assetDir = resolveAssetDir();
        if (!gd::globalDanLM().load(assetDir + "/models/danlm_v1_q8.bin")) {
            gd::globalDanLM().load("assets/models/danlm_v1_q8.bin");
        }
        bool ok = gd::runEngineSelfTests();
#ifdef __SWITCH__
        romfsExit();
#endif
        return ok ? 0 : 1;
    }

    gd::GuandanApp app;
    std::string assetDir = resolveAssetDir();
    std::string savePath = resolveSavePath();
    if (!app.init(assetDir, savePath)) {
        app.shutdown();
        // Fallback to local ./assets when running from repo root
        if (!app.init("assets", savePath)) {
            app.shutdown();
#ifdef __SWITCH__
            romfsExit();
#endif
            return 1;
        }
    }

    if (!screenshotPath.empty()) {
        app.captureScreenshot(screenshotPath, screenshotInGame);
    } else {
        app.runMainLoop();
    }

    app.shutdown();
#ifdef __SWITCH__
    romfsExit();
#endif
    return 0;
}
