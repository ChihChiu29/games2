#pragma once

#include "audio.h"
#include "engine.h"
#include "font.h"

#include <SDL.h>
#include <string>
#include <vector>

namespace gd {

constexpr int LOGICAL_W = 1280;
constexpr int LOGICAL_H = 720;

enum class BtnStyle {
    Iron = 0,
    Emerald,
    Indigo,
    Amber,
    Crimson
};

struct UiButton {
    SDL_Rect rect{ 0, 0, 0, 0 };
    std::string label;
    BtnStyle style = BtnStyle::Iron;
    bool highlighted = false;
    SDL_Color text{ 248, 240, 218, 255 };
    bool enabled = true;
    int id = 0;
    std::string sublabel;
    bool isCircle = true;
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
    void updateViewportMetrics();
    void drawCoverBackground(SDL_Texture* tex);

    void renderTitleScreen();
    void renderTable();
    void renderSeatPanel(int seat);
    void renderSeatPlay(int seat);
    void renderHumanHand();
    void renderOverlay();
    void renderCard(const Card& c, int x, int y, int w, int h, bool selected, bool focused, bool mini = false);
    void drawRoundedBox(const SDL_Rect& r, SDL_Color fill, SDL_Color border, int borderW = 2);
    void drawTexturedPanel(const SDL_Rect& r, SDL_Color tint, SDL_Color border, int borderW = 2);
    void drawCoinToken(const SDL_Rect& r, BtnStyle style, bool enabled = true, bool highlighted = false, bool pressed = false);
    void drawButton(const UiButton& b);
    SDL_Texture* loadArtTex(const std::string& path, bool setAsWindowIcon = false);
    void loadSkinTextures();
    void freeSkinTextures();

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
    int viewW_ = LOGICAL_W;
    int viewH_ = LOGICAL_H;
    float viewScale_ = 1.0f;
    FontRenderer font_;
    AudioEngine audio_;
    GameEngine engine_;

    // Vintage hand-crafted woodcut art textures (v3.5)
    SDL_Texture* texBgTitle_ = nullptr;
    SDL_Texture* texBgTable_ = nullptr;
    SDL_Texture* texPanelDark_ = nullptr;
    SDL_Texture* texCardNormal_ = nullptr;
    SDL_Texture* texCardWild_ = nullptr;
    SDL_Texture* texCardTrump_ = nullptr;
    SDL_Texture* texCardJoker_ = nullptr;
    SDL_Texture* texCardBack_ = nullptr;

    // Abstract woodcut card icons
    SDL_Texture* texArtKing_ = nullptr;
    SDL_Texture* texArtQueen_ = nullptr;
    SDL_Texture* texArtJack_ = nullptr;
    SDL_Texture* texArtAce_ = nullptr;
    SDL_Texture* texArtJoker_ = nullptr;

    // Circular hand-crafted wood & wax-seal game tokens
    SDL_Texture* texCoinIron_ = nullptr;
    SDL_Texture* texCoinEmerald_ = nullptr;
    SDL_Texture* texCoinIndigo_ = nullptr;
    SDL_Texture* texCoinAmber_ = nullptr;
    SDL_Texture* texCoinCrimson_ = nullptr;
    SDL_Texture* texCoinGrey_ = nullptr;

    // Abstract woodcut AI portrait stamps & bespoke title logos
    SDL_Texture* texAvatarAlly_ = nullptr;
    SDL_Texture* texAvatarWest_ = nullptr;
    SDL_Texture* texAvatarEast_ = nullptr;
    SDL_Texture* texTitleZh_ = nullptr;
    SDL_Texture* texTitleEn_ = nullptr;

    std::string assetDir_;
    std::string savePath_;
    bool hasSave_ = false;
    bool running_ = true;
    bool showRulesModal_ = false;
    int titleDiffIdx_ = 3; // 0=Easy, 1=Normal, 2=RL Elite, 3=RL Master
    int titleFocusRow_ = 1; // 0=Difficulty row, 1=Primary action row (New/Resume/Rules)
    int titleActionIdx_ = 0; // 0=New Game, 1=Resume, 2=Rules
    int modalFocusIdx_ = 0; // 0=Next/Again, 1=Menu on RoundOver/MatchOver
    int pressedBtnId_ = 0;
    bool hasActiveFinger_ = false;
    SDL_FingerID activeFingerId_ = 0;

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
