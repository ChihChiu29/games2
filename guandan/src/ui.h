#pragma once

#include "engine.h"
#include "font.h"

#include <SDL.h>
#include <string>
#include <vector>

namespace gd {

constexpr int LOGICAL_W = 1280;
constexpr int LOGICAL_H = 720;

struct UiButton {
    SDL_Rect rect{ 0, 0, 0, 0 };
    std::string label;
    SDL_Color bg{ 40, 60, 50, 255 };
    SDL_Color border{ 210, 180, 90, 255 };
    SDL_Color text{ 255, 255, 255, 255 };
    bool enabled = true;
    int id = 0;
    std::string sublabel;
};

class GuandanApp {
public:
    GuandanApp();
    ~GuandanApp();

    bool init(const std::string& assetDir, const std::string& savePath);
    void shutdown();

    void runMainLoop();
    void captureScreenshot(const std::string& bmpPath, bool startMatchFirst);

private:
    void handleEvent(const SDL_Event& ev);
    void handlePointerDown(int x, int y);
    void handlePointerMove(int x, int y);
    void handlePointerUp(int x, int y);
    void handleKeyOrButton(int action);
    void update(float dt);
    void render();

    void renderTitleScreen();
    void renderTable();
    void renderSeatPanel(int seat);
    void renderSeatPlay(int seat);
    void renderHumanHand();
    void renderActionButtons();
    void renderOverlay();
    void renderCard(const Card& c, int x, int y, int w, int h, bool selected, bool focused, bool mini = false);
    void drawRoundedBox(const SDL_Rect& r, SDL_Color fill, SDL_Color border, int borderW = 2);
    void drawButton(const UiButton& b);

    void rebuildButtons();
    std::vector<SDL_Rect> computeHandCardRects() const;
    int hitTestHandCard(int x, int y) const;
    void onButtonClicked(int id);
    void showToast(const std::string& msg, float duration = 2.2f);
    void syncSelectionWithHand();
    void autoSave();
    void refreshSaveAvailability();

    SDL_Window* window_ = nullptr;
    SDL_Renderer* renderer_ = nullptr;
    SDL_GameController* controller_ = nullptr;
    FontRenderer font_;
    GameEngine engine_;

    std::string savePath_;
    bool hasSave_ = false;
    bool running_ = true;
    bool showRulesModal_ = false;
    int titleDiffIdx_ = 3; // 0=Easy, 1=Normal, 2=RL Elite, 3=RL Master

    SortMode sortMode_ = SortMode::ByStrength;
    std::vector<int> selectedIds_;
    int cursorIdx_ = 0;
    bool useCursor_ = false;

    // Drag-to-select state
    bool draggingCards_ = false;
    bool dragSelectValue_ = true;
    int lastDragCardIdx_ = -1;

    // Analog stick repeat state (Switch / Gamepad)
    int stickDirX_ = 0;
    int stickDirY_ = 0;
    float stickRepeatTimer_ = 0.0f;

    // Hint cycling
    std::vector<Combo> cachedHints_;
    int hintIndex_ = -1;

    // Timers
    float cpuTimer_ = 0.0f;
    float toastTimer_ = 0.0f;
    std::string toastMsg_;
    float bombFlashTimer_ = 0.0f;
    std::string bombFlashText_;

    std::vector<UiButton> buttons_;
};

} // namespace gd
