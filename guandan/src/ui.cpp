#include "ui.h"
#include "i18n.h"

#include <algorithm>
#include <cmath>
#include <cstdio>

namespace gd {

enum BtnId {
    BTN_START_EASY = 1,
    BTN_START_NORMAL,
    BTN_START_RL_ELITE,
    BTN_START_RL_MASTER,
    BTN_RESUME,
    BTN_TOGGLE_RULES,
    BTN_TOGGLE_LANG,
    BTN_PLAY,
    BTN_PASS,
    BTN_HINT,
    BTN_CLEAR,
    BTN_SORT,
    BTN_RETURN_TRIBUTE,
    BTN_NEXT_ROUND,
    BTN_NEW_MATCH,
    BTN_MENU
};

enum InputAction {
    ACT_LEFT = 1,
    ACT_RIGHT,
    ACT_UP,
    ACT_DOWN,
    ACT_SELECT,
    ACT_PLAY,
    ACT_PASS,
    ACT_HINT,
    ACT_SORT,
    ACT_CLEAR,
    ACT_MENU
};

static bool ptInRect(int x, int y, const SDL_Rect& r) {
    return x >= r.x && x < r.x + r.w && y >= r.y && y < r.y + r.h;
}

GuandanApp::GuandanApp() = default;
GuandanApp::~GuandanApp() { shutdown(); }

bool GuandanApp::init(const std::string& assetDir, const std::string& savePath) {
    savePath_ = savePath;
    // Prevent SDL2 from synthesizing mouse events from touch (avoids double taps on Android/Switch)
    SDL_SetHint("SDL_TOUCH_MOUSE_EVENTS", "0");
    SDL_SetHint("SDL_MOUSE_TOUCH_EVENTS", "0");
    SDL_SetHint(SDL_HINT_RENDER_SCALE_QUALITY, "1");

    if (SDL_Init(SDL_INIT_VIDEO | SDL_INIT_GAMECONTROLLER) != 0) {
        std::fprintf(stderr, "SDL_Init failed: %s\n", SDL_GetError());
        return false;
    }

    Uint32 winFlags = SDL_WINDOW_SHOWN;
#if defined(__SWITCH__) || defined(__ANDROID__)
    winFlags |= SDL_WINDOW_FULLSCREEN_DESKTOP;
#else
    winFlags |= SDL_WINDOW_RESIZABLE;
#endif

    window_ = SDL_CreateWindow(
        "掼蛋 Guandan",
        SDL_WINDOWPOS_CENTERED, SDL_WINDOWPOS_CENTERED,
        LOGICAL_W, LOGICAL_H, winFlags);
    if (!window_) {
        std::fprintf(stderr, "SDL_CreateWindow failed: %s\n", SDL_GetError());
        return false;
    }

    renderer_ = SDL_CreateRenderer(window_, -1, SDL_RENDERER_ACCELERATED | SDL_RENDERER_PRESENTVSYNC);
    if (!renderer_) {
        renderer_ = SDL_CreateRenderer(window_, -1, SDL_RENDERER_SOFTWARE);
    }
    if (!renderer_) {
        std::fprintf(stderr, "SDL_CreateRenderer failed: %s\n", SDL_GetError());
        return false;
    }

    SDL_SetRenderDrawBlendMode(renderer_, SDL_BLENDMODE_BLEND);
    SDL_RenderSetLogicalSize(renderer_, LOGICAL_W, LOGICAL_H);

    // Open first available game controller (Switch Joy-Con / Pro Controller / Android gamepad)
    for (int i = 0; i < SDL_NumJoysticks(); ++i) {
        if (SDL_IsGameController(i)) {
            controller_ = SDL_GameControllerOpen(i);
            if (controller_) break;
        }
    }

    std::string latinPath = assetDir + "/fonts/DejaVuSans-Bold.ttf";
    std::string cjkPath = assetDir + "/fonts/DroidSansFallbackFull.ttf";
    if (!font_.init(renderer_, latinPath, cjkPath)) {
        std::fprintf(stderr, "Warning: failed to load fonts from %s\n", assetDir.c_str());
    }

    // Load bundled DanLM V1 Q8 RL model (offline neural network for RL 精英 / RL 大师)
    std::string modelPath = assetDir + "/models/danlm_v1_q8.bin";
    if (!globalDanLM().isLoaded()) {
        if (!globalDanLM().load(modelPath)) {
            globalDanLM().load("assets/models/danlm_v1_q8.bin");
        }
    }

    refreshSaveAvailability();
    rebuildButtons();
    return true;
}

void GuandanApp::refreshSaveAvailability() {
    hasSave_ = !savePath_.empty() && GameEngine::hasValidSave(savePath_);
}

void GuandanApp::autoSave() {
    if (savePath_.empty()) return;
    Phase ph = engine_.phase();
    if (ph == Phase::Playing || ph == Phase::TributeReturn || ph == Phase::RoundOver) {
        if (engine_.saveToFile(savePath_)) {
            hasSave_ = true;
        }
    } else if (ph == Phase::MatchOver) {
        std::remove(savePath_.c_str());
        hasSave_ = false;
    }
}

void GuandanApp::shutdown() {
    font_.shutdown();
    if (controller_) {
        SDL_GameControllerClose(controller_);
        controller_ = nullptr;
    }
    if (renderer_) {
        SDL_DestroyRenderer(renderer_);
        renderer_ = nullptr;
    }
    if (window_) {
        SDL_DestroyWindow(window_);
        window_ = nullptr;
    }
    SDL_Quit();
}

void GuandanApp::showToast(const std::string& msg, float duration) {
    toastMsg_ = msg;
    toastTimer_ = duration;
}

void GuandanApp::syncSelectionWithHand() {
    const auto& h = engine_.hand(0);
    selectedIds_.erase(
        std::remove_if(selectedIds_.begin(), selectedIds_.end(), [&](int id) {
            return std::none_of(h.begin(), h.end(), [&](const Card& c) { return c.id == id; });
        }),
        selectedIds_.end());
    if (cursorIdx_ >= static_cast<int>(h.size())) {
        cursorIdx_ = std::max(0, static_cast<int>(h.size()) - 1);
    }
}

void GuandanApp::rebuildButtons() {
    buttons_.clear();
    Phase ph = engine_.phase();

    if (ph == Phase::Title) {
        SDL_Color selBd{ 255, 224, 96, 255 };
        SDL_Color normBd{ 156, 178, 162, 210 };
        bool rlOk = globalDanLM().isLoaded();
        buttons_.push_back({ { 1126, 40, 114, 38 }, isEn() ? "中文" : "English", { 36, 68, 56, 240 }, { 216, 184, 88, 255 }, { 255, 246, 210, 255 }, true, BTN_TOGGLE_LANG, "" });
        buttons_.push_back({ { 170, 326, 215, 76 }, tr("简单 AI", "Easy AI"), { 34, 108, 68, 255 }, titleDiffIdx_ == 0 ? selBd : normBd, { 255, 255, 255, 255 }, true, BTN_START_EASY, tr("规则入门", "Heuristic Casual") });
        buttons_.push_back({ { 410, 326, 215, 76 }, tr("普通 AI", "Normal AI"), { 28, 128, 78, 255 }, titleDiffIdx_ == 1 ? selBd : normBd, { 255, 255, 255, 255 }, true, BTN_START_NORMAL, tr("规则进阶", "Heuristic Club") });
        buttons_.push_back({ { 650, 326, 215, 76 }, tr("RL 精英", "RL Elite"), { 36, 84, 152, 255 }, titleDiffIdx_ == 2 ? selBd : normBd, { 255, 255, 255, 255 }, true, BTN_START_RL_ELITE, rlOk ? tr("DanLM 探索", "DanLM Explore") : tr("规则兜底", "Fallback") });
        buttons_.push_back({ { 890, 326, 220, 76 }, tr("RL 大师 ★", "RL Master ★"), { 164, 42, 38, 255 }, titleDiffIdx_ == 3 ? selBd : normBd, { 255, 236, 162, 255 }, true, BTN_START_RL_MASTER, rlOk ? tr("DanLM 最强", "DanLM Best") : tr("规则兜底", "Fallback") });

        // Row 2: Resume last game + Quick Rules popup button
        buttons_.push_back({ { 360, 428, 260, 52 }, tr("继续上次对局", "Resume Game"),
                             hasSave_ ? SDL_Color{ 24, 138, 86, 255 } : SDL_Color{ 44, 58, 52, 190 },
                             hasSave_ ? SDL_Color{ 248, 214, 96, 255 } : SDL_Color{ 118, 132, 124, 160 },
                             { 255, 255, 255, 255 }, hasSave_, BTN_RESUME, "" });
        buttons_.push_back({ { 660, 428, 260, 52 }, tr("规则速览", "Quick Rules"),
                             { 36, 62, 54, 255 }, { 160, 190, 175, 255 }, { 235, 245, 240, 255 }, true, BTN_TOGGLE_RULES, "" });
        if (showRulesModal_) {
            // Modal close button inside the centered Rules dialog
            buttons_.push_back({ { 540, 558, 200, 46 }, tr("我知道了", "Close"),
                                 { 28, 138, 82, 255 }, { 245, 208, 96, 255 }, { 255, 255, 255, 255 }, true, BTN_TOGGLE_RULES, "" });
        }
        return;
    }

    // Top-right language + menu buttons during gameplay
    buttons_.push_back({ { 1054, 10, 96, 36 }, isEn() ? "中文" : "EN", { 36, 62, 54, 235 }, { 180, 155, 90, 255 }, { 245, 240, 215, 255 }, true, BTN_TOGGLE_LANG, "" });
    buttons_.push_back({ { 1164, 10, 100, 36 }, tr("菜单", "Menu"), { 42, 56, 52, 235 }, { 180, 155, 90, 255 }, { 240, 240, 235, 255 }, true, BTN_MENU, "" });

    if (ph == Phase::TributeReturn) {
        bool canRet = (selectedIds_.size() == 1);
#ifdef __SWITCH__
        bool showPad = true;
#else
        bool showPad = useCursor_;
#endif
        buttons_.push_back({ { 520, 440, 220, 48 }, showPad ? tr("[X] 确认还贡", "[X] Return") : tr("确认还贡", "Return"), canRet ? SDL_Color{ 34, 148, 82, 255 } : SDL_Color{ 55, 70, 62, 220 },
                             { 240, 204, 96, 255 }, { 255, 255, 255, 255 }, canRet, BTN_RETURN_TRIBUTE, "" });
        buttons_.push_back({ { 760, 440, 130, 48 }, showPad ? tr("[L] 理牌", "[L] Sort") : tr("理牌", "Sort"), { 56, 72, 120, 255 }, { 170, 185, 230, 255 }, { 255, 255, 255, 255 }, true, BTN_SORT, "" });
        return;
    }

    if (ph == Phase::Playing) {
        bool myTurn = (engine_.currentTurn() == 0);
        bool canPass = myTurn && engine_.lastCombo().isValid();
        bool canPlay = false;
        if (myTurn && !selectedIds_.empty()) {
            std::vector<Card> sel;
            for (int id : selectedIds_) sel.push_back(Card{ id });
            canPlay = evaluateComboAgainst(sel, engine_.activeLevelRank(), engine_.lastCombo()).isValid();
        }
#ifdef __SWITCH__
        bool showPad = true;
#else
        bool showPad = useCursor_;
#endif
        buttons_.push_back({ { 276, 440, 132, 46 }, showPad ? tr("[Y] 提示", "[Y] Hint") : tr("提示", "Hint"), myTurn ? SDL_Color{ 186, 126, 28, 255 } : SDL_Color{ 62, 68, 64, 200 },
                             { 242, 204, 100, 255 }, { 255, 255, 255, 255 }, myTurn, BTN_HINT, "" });
        buttons_.push_back({ { 424, 440, 132, 46 }, showPad ? tr("[B] 不出", "[B] Pass") : tr("不出", "Pass"), canPass ? SDL_Color{ 82, 88, 98, 255 } : SDL_Color{ 52, 58, 56, 180 },
                             { 170, 178, 188, 255 }, { 255, 255, 255, 255 }, canPass, BTN_PASS, "" });
        buttons_.push_back({ { 572, 440, 156, 46 }, showPad ? tr("[X] 出牌", "[X] Play") : tr("出 牌", "Play"), canPlay ? SDL_Color{ 26, 152, 78, 255 } : SDL_Color{ 46, 72, 56, 190 },
                             { 248, 214, 104, 255 }, { 255, 255, 255, 255 }, canPlay, BTN_PLAY, "" });
        buttons_.push_back({ { 744, 440, 122, 46 }, showPad ? tr("[R] 重选", "[R] Clear") : tr("重选", "Clear"), !selectedIds_.empty() ? SDL_Color{ 72, 66, 62, 255 } : SDL_Color{ 48, 54, 52, 180 },
                             { 160, 156, 148, 255 }, { 245, 245, 245, 255 }, !selectedIds_.empty(), BTN_CLEAR, "" });
        std::string sortLbl = (sortMode_ == SortMode::ByStrength) ? tr("理牌:大小", "Sort:Rank") :
                              (sortMode_ == SortMode::BySuit) ? tr("理牌:花色", "Sort:Suit") : tr("理牌:炸弹", "Sort:Bomb");
        if (showPad) sortLbl = "[L] " + sortLbl;
        buttons_.push_back({ { 882, 440, 166, 46 }, sortLbl, { 48, 72, 126, 255 }, { 164, 188, 238, 255 }, { 255, 255, 255, 255 }, true, BTN_SORT, "" });
        return;
    }

    if (ph == Phase::RoundOver) {
        buttons_.push_back({ { 500, 448, 280, 56 }, tr("下一局 (进贡/发牌)", "Next Round"), { 28, 146, 80, 255 }, { 245, 208, 96, 255 }, { 255, 255, 255, 255 }, true, BTN_NEXT_ROUND, "" });
        return;
    }

    if (ph == Phase::MatchOver) {
        buttons_.push_back({ { 430, 448, 190, 56 }, tr("再来一场", "New Match"), { 28, 146, 80, 255 }, { 245, 208, 96, 255 }, { 255, 255, 255, 255 }, true, BTN_NEW_MATCH, "" });
        buttons_.push_back({ { 660, 448, 190, 56 }, tr("返回主菜单", "Main Menu"), { 66, 74, 86, 255 }, { 180, 188, 198, 255 }, { 255, 255, 255, 255 }, true, BTN_MENU, "" });
        return;
    }
}

void GuandanApp::onButtonClicked(int id) {
    switch (id) {
        case BTN_START_EASY:
            showRulesModal_ = false;
            engine_.startNewMatch(Difficulty::Easy);
            selectedIds_.clear();
            cachedHints_.clear();
            hintIndex_ = -1;
            cpuTimer_ = 0.7f;
            autoSave();
            break;
        case BTN_START_NORMAL:
            showRulesModal_ = false;
            engine_.startNewMatch(Difficulty::Normal);
            selectedIds_.clear();
            cachedHints_.clear();
            hintIndex_ = -1;
            cpuTimer_ = 0.7f;
            autoSave();
            break;
        case BTN_START_RL_ELITE:
            showRulesModal_ = false;
            engine_.startNewMatch(Difficulty::RlElite);
            selectedIds_.clear();
            cachedHints_.clear();
            hintIndex_ = -1;
            cpuTimer_ = 0.7f;
            autoSave();
            break;
        case BTN_START_RL_MASTER:
            showRulesModal_ = false;
            engine_.startNewMatch(Difficulty::RlMaster);
            selectedIds_.clear();
            cachedHints_.clear();
            hintIndex_ = -1;
            cpuTimer_ = 0.7f;
            autoSave();
            break;
        case BTN_RESUME:
            if (hasSave_ && engine_.loadFromFile(savePath_)) {
                showRulesModal_ = false;
                sortHand(engine_.mutableHand(0), engine_.activeLevelRank(), sortMode_);
                selectedIds_.clear();
                cachedHints_.clear();
                hintIndex_ = -1;
                cpuTimer_ = 0.75f;
                showToast(tr("已恢复上次对局", "Resumed saved game"), 1.5f);
            } else {
                refreshSaveAvailability();
                showToast(tr("没有可恢复的存档", "No saved game found"), 1.5f);
            }
            break;
        case BTN_TOGGLE_RULES:
            showRulesModal_ = !showRulesModal_;
            break;
        case BTN_TOGGLE_LANG:
            globalLang() = isEn() ? Lang::Zh : Lang::En;
            break;
        case BTN_PLAY: {
            std::vector<Card> sel;
            for (int cid : selectedIds_) sel.push_back(Card{ cid });
            std::string err;
            if (engine_.humanPlay(sel, err)) {
                if (engine_.lastPlayWasBomb()) {
                    bombFlashText_ = comboDisplayNameTr(engine_.lastCombo());
                    bombFlashTimer_ = 1.1f;
                }
                selectedIds_.clear();
                cachedHints_.clear();
                hintIndex_ = -1;
                cpuTimer_ = 0.75f;
                syncSelectionWithHand();
                autoSave();
            } else {
                showToast(err);
            }
            break;
        }
        case BTN_PASS: {
            std::string err;
            if (engine_.humanPass(err)) {
                selectedIds_.clear();
                cachedHints_.clear();
                hintIndex_ = -1;
                cpuTimer_ = 0.65f;
                autoSave();
            } else {
                showToast(err);
            }
            break;
        }
        case BTN_HINT: {
            if (cachedHints_.empty()) {
                cachedHints_ = engine_.getHumanHints();
                hintIndex_ = -1;
            }
            if (cachedHints_.empty()) {
                showToast(tr("没有能压过上家的牌，请点「不出」", "No legal move — tap Pass"));
            } else {
                hintIndex_ = (hintIndex_ + 1) % static_cast<int>(cachedHints_.size());
                selectedIds_.clear();
                for (const Card& c : cachedHints_[hintIndex_].cards) {
                    selectedIds_.push_back(c.id);
                }
                showToast(std::string(tr("提示: ", "Hint: ")) + comboDisplayNameTr(cachedHints_[hintIndex_]), 1.3f);
            }
            break;
        }
        case BTN_CLEAR:
            selectedIds_.clear();
            hintIndex_ = -1;
            break;
        case BTN_SORT:
            sortMode_ = static_cast<SortMode>((static_cast<int>(sortMode_) + 1) % 3);
            sortHand(engine_.mutableHand(0), engine_.activeLevelRank(), sortMode_);
            break;
        case BTN_RETURN_TRIBUTE:
            if (selectedIds_.size() == 1) {
                std::string err;
                if (engine_.humanReturnTribute(Card{ selectedIds_[0] }, err)) {
                    selectedIds_.clear();
                    cpuTimer_ = 0.8f;
                    autoSave();
                } else {
                    showToast(err);
                }
            }
            break;
        case BTN_NEXT_ROUND:
            engine_.startNextRound();
            sortHand(engine_.mutableHand(0), engine_.activeLevelRank(), sortMode_);
            selectedIds_.clear();
            cachedHints_.clear();
            hintIndex_ = -1;
            cpuTimer_ = 0.8f;
            autoSave();
            break;
        case BTN_NEW_MATCH:
            engine_.startNewMatch(engine_.difficulty());
            sortHand(engine_.mutableHand(0), engine_.activeLevelRank(), sortMode_);
            selectedIds_.clear();
            cachedHints_.clear();
            hintIndex_ = -1;
            cpuTimer_ = 0.8f;
            autoSave();
            break;
        case BTN_MENU:
            autoSave();
            engine_ = GameEngine{};
            selectedIds_.clear();
            cachedHints_.clear();
            hintIndex_ = -1;
            refreshSaveAvailability();
            break;
        default:
            break;
    }
    rebuildButtons();
}

std::vector<SDL_Rect> GuandanApp::computeHandCardRects() const {
    const auto& h = engine_.hand(0);
    int n = static_cast<int>(h.size());
    std::vector<SDL_Rect> rects;
    if (n == 0) return rects;
    rects.resize(n);

    if (n <= 14) {
        // Single spacious row of big cards
        constexpr int cardW = 96;
        constexpr int cardH = 134;
        int step = (n <= 1) ? 0 : std::min(82, (1200 - cardW) / (n - 1));
        int totalW = cardW + (n - 1) * step;
        int startX = (LOGICAL_W - totalW) / 2;
        int baseY = 564;
        for (int i = 0; i < n; ++i) {
            bool sel = std::find(selectedIds_.begin(), selectedIds_.end(), h[i].id) != selectedIds_.end();
            rects[i] = SDL_Rect{ startX + i * step, baseY - (sel ? 24 : 0), cardW, cardH };
        }
    } else {
        // Two spacious rows so every card has ~76px exposed width for easy touch selection
        constexpr int cardW = 92;
        constexpr int cardH = 122;
        int topCount = (n + 1) / 2;
        int botCount = n - topCount;

        int topStep = (topCount <= 1) ? 0 : std::min(78, (1210 - cardW) / (topCount - 1));
        int topW = cardW + (topCount - 1) * topStep;
        int topStartX = (LOGICAL_W - topW) / 2;
        int topY = 514;

        int botStep = (botCount <= 1) ? 0 : std::min(78, (1210 - cardW) / (botCount - 1));
        int botW = cardW + (botCount - 1) * botStep;
        int botStartX = (LOGICAL_W - botW) / 2;
        int botY = 582;

        for (int i = 0; i < topCount; ++i) {
            bool sel = std::find(selectedIds_.begin(), selectedIds_.end(), h[i].id) != selectedIds_.end();
            rects[i] = SDL_Rect{ topStartX + i * topStep, topY - (sel ? 22 : 0), cardW, cardH };
        }
        for (int j = 0; j < botCount; ++j) {
            int idx = topCount + j;
            bool sel = std::find(selectedIds_.begin(), selectedIds_.end(), h[idx].id) != selectedIds_.end();
            rects[idx] = SDL_Rect{ botStartX + j * botStep, botY - (sel ? 22 : 0), cardW, cardH };
        }
    }
    return rects;
}

int GuandanApp::hitTestHandCard(int x, int y) const {
    auto rects = computeHandCardRects();
    // Reverse painter's order (bottom row right-to-left, then top row right-to-left)
    for (int i = static_cast<int>(rects.size()) - 1; i >= 0; --i) {
        if (ptInRect(x, y, rects[i])) return i;
    }
    return -1;
}

void GuandanApp::handlePointerDown(int x, int y) {
    useCursor_ = false;
    rebuildButtons();

    // When Rules dialog popup is open on Title screen, intercept clicks modal-style
    if (engine_.phase() == Phase::Title && showRulesModal_) {
        SDL_Rect modal{ 150, 96, 980, 528 };
        SDL_Rect closeBtn{ 540, 558, 200, 46 };
        if (ptInRect(x, y, closeBtn) || !ptInRect(x, y, modal)) {
            showRulesModal_ = false;
            rebuildButtons();
        }
        return;
    }

    for (const auto& b : buttons_) {
        if (b.enabled && ptInRect(x, y, b.rect)) {
            onButtonClicked(b.id);
            return;
        }
    }

    if (engine_.phase() == Phase::Playing || engine_.phase() == Phase::TributeReturn) {
        int idx = hitTestHandCard(x, y);
        if (idx >= 0) {
            int cid = engine_.hand(0)[idx].id;
            auto it = std::find(selectedIds_.begin(), selectedIds_.end(), cid);
            if (engine_.phase() == Phase::TributeReturn) {
                selectedIds_.clear();
                if (it == selectedIds_.end()) selectedIds_.push_back(cid);
            } else {
                draggingCards_ = true;
                lastDragCardIdx_ = idx;
                if (it != selectedIds_.end()) {
                    selectedIds_.erase(it);
                    dragSelectValue_ = false;
                } else {
                    selectedIds_.push_back(cid);
                    dragSelectValue_ = true;
                }
            }
            rebuildButtons();
        }
    }
}

void GuandanApp::handlePointerMove(int x, int y) {
    if (!draggingCards_ || engine_.phase() != Phase::Playing) return;
    int idx = hitTestHandCard(x, y);
    if (idx >= 0 && idx != lastDragCardIdx_) {
        lastDragCardIdx_ = idx;
        int cid = engine_.hand(0)[idx].id;
        auto it = std::find(selectedIds_.begin(), selectedIds_.end(), cid);
        if (dragSelectValue_ && it == selectedIds_.end()) {
            selectedIds_.push_back(cid);
            rebuildButtons();
        } else if (!dragSelectValue_ && it != selectedIds_.end()) {
            selectedIds_.erase(it);
            rebuildButtons();
        }
    }
}

void GuandanApp::handlePointerUp(int /*x*/, int /*y*/) {
    draggingCards_ = false;
    lastDragCardIdx_ = -1;
}

void GuandanApp::handleKeyOrButton(int action) {
    Phase ph = engine_.phase();
    if (ph == Phase::Title) {
        if (showRulesModal_) {
            if (action == ACT_SELECT || action == ACT_PLAY || action == ACT_PASS || action == ACT_MENU) {
                showRulesModal_ = false;
                rebuildButtons();
            }
            return;
        }
        if (action == ACT_LEFT) {
            titleDiffIdx_ = (titleDiffIdx_ + 3) % 4;
            rebuildButtons();
        } else if (action == ACT_RIGHT) {
            titleDiffIdx_ = (titleDiffIdx_ + 1) % 4;
            rebuildButtons();
        } else if (action == ACT_SELECT || action == ACT_PLAY) {
            static const int kIds[4] = { BTN_START_EASY, BTN_START_NORMAL, BTN_START_RL_ELITE, BTN_START_RL_MASTER };
            onButtonClicked(kIds[titleDiffIdx_]);
        } else if (action == ACT_HINT) {
            onButtonClicked(BTN_TOGGLE_LANG);
        }
        return;
    }
    if (ph == Phase::RoundOver) {
        if (action == ACT_SELECT || action == ACT_PLAY) onButtonClicked(BTN_NEXT_ROUND);
        return;
    }
    if (ph == Phase::MatchOver) {
        if (action == ACT_SELECT || action == ACT_PLAY) onButtonClicked(BTN_NEW_MATCH);
        else if (action == ACT_MENU) onButtonClicked(BTN_MENU);
        return;
    }

    const auto& h = engine_.hand(0);
    int n = static_cast<int>(h.size());
    switch (action) {
        case ACT_LEFT:
            useCursor_ = true;
            if (n > 0) cursorIdx_ = (cursorIdx_ - 1 + n) % n;
            rebuildButtons();
            break;
        case ACT_RIGHT:
            useCursor_ = true;
            if (n > 0) cursorIdx_ = (cursorIdx_ + 1) % n;
            rebuildButtons();
            break;
        case ACT_UP:
        case ACT_DOWN:
            useCursor_ = true;
            if (n > 14) {
                int topCount = (n + 1) / 2;
                int botCount = n - topCount;
                if (cursorIdx_ < topCount) {
                    cursorIdx_ = topCount + std::min(cursorIdx_, botCount - 1);
                } else {
                    cursorIdx_ = std::min(cursorIdx_ - topCount, topCount - 1);
                }
            }
            rebuildButtons();
            break;
        case ACT_SELECT:
            useCursor_ = true;
            if (n > 0 && cursorIdx_ >= 0 && cursorIdx_ < n) {
                int cid = h[cursorIdx_].id;
                auto it = std::find(selectedIds_.begin(), selectedIds_.end(), cid);
                if (ph == Phase::TributeReturn) {
                    selectedIds_.clear();
                    if (it == selectedIds_.end()) selectedIds_.push_back(cid);
                } else {
                    if (it != selectedIds_.end()) selectedIds_.erase(it);
                    else selectedIds_.push_back(cid);
                }
                rebuildButtons();
            }
            break;
        case ACT_PLAY:
            onButtonClicked(ph == Phase::TributeReturn ? BTN_RETURN_TRIBUTE : BTN_PLAY);
            break;
        case ACT_PASS:
            onButtonClicked(BTN_PASS);
            break;
        case ACT_HINT:
            onButtonClicked(BTN_HINT);
            break;
        case ACT_SORT:
            onButtonClicked(BTN_SORT);
            break;
        case ACT_CLEAR:
            onButtonClicked(BTN_CLEAR);
            break;
        case ACT_MENU:
            onButtonClicked(BTN_MENU);
            break;
        default:
            break;
    }
}

void GuandanApp::handleEvent(const SDL_Event& ev) {
    switch (ev.type) {
        case SDL_QUIT:
            autoSave();
            running_ = false;
            break;
        case SDL_MOUSEBUTTONDOWN:
            if (ev.button.button == SDL_BUTTON_LEFT) {
                handlePointerDown(ev.button.x, ev.button.y);
            }
            break;
        case SDL_MOUSEMOTION:
            if (ev.motion.state & SDL_BUTTON_LMASK) {
                handlePointerMove(ev.motion.x, ev.motion.y);
            }
            break;
        case SDL_MOUSEBUTTONUP:
            if (ev.button.button == SDL_BUTTON_LEFT) {
                handlePointerUp(ev.button.x, ev.button.y);
            }
            break;
        case SDL_FINGERDOWN:
        case SDL_FINGERMOTION:
        case SDL_FINGERUP: {
            // SDL_RenderSetLogicalSize already transforms tfinger.x/y into [0..1] of the 1280x720 logical viewport
            int lx = static_cast<int>(ev.tfinger.x * (LOGICAL_W - 1) + 0.5f);
            int ly = static_cast<int>(ev.tfinger.y * (LOGICAL_H - 1) + 0.5f);
            if (ev.type == SDL_FINGERDOWN) handlePointerDown(lx, ly);
            else if (ev.type == SDL_FINGERMOTION) handlePointerMove(lx, ly);
            else handlePointerUp(lx, ly);
            break;
        }
        case SDL_KEYDOWN:
            switch (ev.key.keysym.sym) {
                case SDLK_LEFT:      handleKeyOrButton(ACT_LEFT); break;
                case SDLK_RIGHT:     handleKeyOrButton(ACT_RIGHT); break;
                case SDLK_UP:        handleKeyOrButton(ACT_UP); break;
                case SDLK_DOWN:      handleKeyOrButton(ACT_DOWN); break;
                case SDLK_SPACE:     handleKeyOrButton(ACT_SELECT); break;
                case SDLK_RETURN:    handleKeyOrButton(ACT_PLAY); break;
                case SDLK_BACKSPACE: handleKeyOrButton(ACT_PASS); break;
                case SDLK_h:         handleKeyOrButton(ACT_HINT); break;
                case SDLK_TAB:       handleKeyOrButton(ACT_SORT); break;
                case SDLK_c:         handleKeyOrButton(ACT_CLEAR); break;
                case SDLK_ESCAPE:    handleKeyOrButton(ACT_MENU); break;
                default: break;
            }
            break;
        case SDL_CONTROLLERBUTTONDOWN:
            switch (ev.cbutton.button) {
                case SDL_CONTROLLER_BUTTON_DPAD_LEFT:     handleKeyOrButton(ACT_LEFT); break;
                case SDL_CONTROLLER_BUTTON_DPAD_RIGHT:    handleKeyOrButton(ACT_RIGHT); break;
                case SDL_CONTROLLER_BUTTON_DPAD_UP:       handleKeyOrButton(ACT_UP); break;
                case SDL_CONTROLLER_BUTTON_DPAD_DOWN:     handleKeyOrButton(ACT_DOWN); break;
                case SDL_CONTROLLER_BUTTON_A:             handleKeyOrButton(ACT_SELECT); break;
                case SDL_CONTROLLER_BUTTON_X:             handleKeyOrButton(ACT_PLAY); break;
                case SDL_CONTROLLER_BUTTON_B:             handleKeyOrButton(ACT_PASS); break;
                case SDL_CONTROLLER_BUTTON_Y:             handleKeyOrButton(ACT_HINT); break;
                case SDL_CONTROLLER_BUTTON_LEFTSHOULDER:  handleKeyOrButton(ACT_SORT); break;
                case SDL_CONTROLLER_BUTTON_RIGHTSHOULDER: handleKeyOrButton(ACT_CLEAR); break;
                case SDL_CONTROLLER_BUTTON_START:         handleKeyOrButton(ACT_MENU); break;
                default: break;
            }
            break;
        case SDL_CONTROLLERAXISMOTION: {
            constexpr int DEADZONE = 16000;
            if (ev.caxis.axis == SDL_CONTROLLER_AXIS_LEFTX) {
                int newDir = (ev.caxis.value < -DEADZONE) ? -1 : (ev.caxis.value > DEADZONE ? 1 : 0);
                if (newDir != stickDirX_) {
                    stickDirX_ = newDir;
                    if (newDir != 0) {
                        handleKeyOrButton(newDir < 0 ? ACT_LEFT : ACT_RIGHT);
                        stickRepeatTimer_ = 0.28f;
                    }
                }
            } else if (ev.caxis.axis == SDL_CONTROLLER_AXIS_LEFTY) {
                int newDir = (ev.caxis.value < -DEADZONE) ? -1 : (ev.caxis.value > DEADZONE ? 1 : 0);
                if (newDir != stickDirY_) {
                    stickDirY_ = newDir;
                    if (newDir != 0) {
                        handleKeyOrButton(newDir < 0 ? ACT_UP : ACT_DOWN);
                        stickRepeatTimer_ = 0.28f;
                    }
                }
            }
            break;
        }
        default:
            break;
    }
}

void GuandanApp::update(float dt) {
    if (toastTimer_ > 0.0f) {
        toastTimer_ = std::max(0.0f, toastTimer_ - dt);
    }
    if (bombFlashTimer_ > 0.0f) {
        bombFlashTimer_ = std::max(0.0f, bombFlashTimer_ - dt);
    }

    // Left stick auto-repeat for Switch / gamepad navigation
    if (stickDirX_ != 0) {
        stickRepeatTimer_ -= dt;
        if (stickRepeatTimer_ <= 0.0f) {
            handleKeyOrButton(stickDirX_ < 0 ? ACT_LEFT : ACT_RIGHT);
            stickRepeatTimer_ = 0.12f;
        }
    }

    if (engine_.phase() == Phase::Playing && engine_.currentTurn() != 0) {
        cpuTimer_ -= dt;
        if (cpuTimer_ <= 0.0f) {
            engine_.stepCpuTurn();
            if (engine_.lastPlayWasBomb()) {
                bombFlashText_ = comboDisplayNameTr(engine_.lastCombo());
                bombFlashTimer_ = 1.1f;
            }
            cachedHints_.clear();
            hintIndex_ = -1;
            cpuTimer_ = 0.75f;
            autoSave();
            rebuildButtons();
        }
    }
}

void GuandanApp::drawRoundedBox(const SDL_Rect& r, SDL_Color fill, SDL_Color border, int borderW) {
    SDL_SetRenderDrawColor(renderer_, fill.r, fill.g, fill.b, fill.a);
    SDL_RenderFillRect(renderer_, &r);
    if (borderW > 0) {
        SDL_SetRenderDrawColor(renderer_, border.r, border.g, border.b, border.a);
        for (int i = 0; i < borderW; ++i) {
            SDL_Rect br{ r.x + i, r.y + i, r.w - i * 2, r.h - i * 2 };
            SDL_RenderDrawRect(renderer_, &br);
        }
    }
}

void GuandanApp::drawButton(const UiButton& b) {
    drawRoundedBox(b.rect, b.bg, b.border, 2);
    SDL_Color tc = b.enabled ? b.text : SDL_Color{ 155, 162, 158, 220 };
    if (b.sublabel.empty()) {
        font_.drawText(b.label, b.rect.x + b.rect.w / 2, b.rect.y + (b.rect.h - 22) / 2, 22, tc, TextAlign::Center);
    } else {
        font_.drawText(b.label, b.rect.x + b.rect.w / 2, b.rect.y + 13, 23, tc, TextAlign::Center);
        SDL_Color sc{ 220, 236, 224, 235 };
        font_.drawText(b.sublabel, b.rect.x + b.rect.w / 2, b.rect.y + 44, 15, sc, TextAlign::Center);
    }
}

void GuandanApp::renderCard(const Card& c, int x, int y, int w, int h, bool selected, bool focused, bool mini) {
    int lvl = engine_.activeLevelRank();
    bool wild = c.isWild(lvl);
    bool trump = (!wild && c.rank() == lvl);

    SDL_Color bg{ 252, 250, 244, 255 };
    if (wild) bg = { 255, 244, 206, 255 };
    else if (trump) bg = { 236, 246, 255, 255 };

    SDL_Color border{ 110, 118, 124, 255 };
    int bw = 2;
    if (selected) {
        border = { 248, 206, 62, 255 };
        bw = 3;
    } else if (focused) {
        border = { 96, 224, 255, 255 };
        bw = 3;
    } else if (wild) {
        border = { 218, 165, 32, 255 };
    }

    // Drop shadow
    SDL_Rect shadow{ x + 3, y + 4, w, h };
    SDL_SetRenderDrawColor(renderer_, 0, 0, 0, 75);
    SDL_RenderFillRect(renderer_, &shadow);

    SDL_Rect r{ x, y, w, h };
    drawRoundedBox(r, bg, border, bw);

    SDL_Color fg = c.isRed() ? SDL_Color{ 204, 28, 34, 255 } : SDL_Color{ 24, 28, 36, 255 };
    int rankSz = mini ? (c.rank() == RANK_10 ? 15 : 18) : (c.rank() == RANK_10 ? 22 : 27);
    int suitSz = mini ? 18 : 26;

    if (c.isJoker()) {
        if (isEn()) {
            const char* top = (c.rank() == RANK_BJ) ? "BJ" : "SJ";
            font_.drawText(top, x + 7, y + 6, mini ? 15 : 20, fg, TextAlign::Left);
        } else {
            const char* top = (c.rank() == RANK_BJ) ? "大" : "小";
            font_.drawText(top, x + 7, y + 5, mini ? 16 : 20, fg, TextAlign::Left);
            font_.drawText("王", x + 7, y + (mini ? 23 : 28), mini ? 16 : 20, fg, TextAlign::Left);
        }
        if (!mini) {
            font_.drawText("★", x + w / 2, y + h / 2 - 10, 34, fg, TextAlign::Center);
        }
    } else {
        font_.drawText(rankShort(c.rank()), x + 7, y + 5, rankSz, fg, TextAlign::Left);
        font_.drawText(suitSymbol(c.suit()), x + 7, y + (mini ? 24 : 31), suitSz, fg, TextAlign::Left);
        if (!mini) {
            font_.drawText(suitSymbol(c.suit()), x + w / 2 + 4, y + h / 2 - 4, 38, fg, TextAlign::Center);
        }
    }

    if (wild) {
        SDL_Rect badge{ x + w - (mini ? 20 : 26), y + 4, mini ? 17 : 22, mini ? 17 : 22 };
        drawRoundedBox(badge, { 214, 152, 22, 255 }, { 140, 92, 10, 255 }, 1);
        font_.drawText(tr("配", "W"), badge.x + badge.w / 2, badge.y + 1, mini ? 13 : 16, { 255, 255, 255, 255 }, TextAlign::Center);
    } else if (trump && !mini) {
        SDL_Rect badge{ x + w - 24, y + 4, 20, 20 };
        drawRoundedBox(badge, { 36, 112, 196, 255 }, { 24, 72, 134, 255 }, 1);
        font_.drawText(tr("主", "T"), badge.x + badge.w / 2, badge.y + 1, 14, { 255, 255, 255, 255 }, TextAlign::Center);
    }
}

void GuandanApp::renderTitleScreen() {
    // Rich emerald felt background
    SDL_SetRenderDrawColor(renderer_, 14, 68, 44, 255);
    SDL_RenderClear(renderer_);
    drawRoundedBox({ 24, 24, LOGICAL_W - 48, LOGICAL_H - 48 }, { 18, 82, 52, 255 }, { 216, 178, 76, 255 }, 3);

    font_.drawText(tr("掼 蛋", "GUANDAN"), LOGICAL_W / 2, 68, isEn() ? 66 : 74, { 248, 214, 104, 255 }, TextAlign::Center);
    font_.drawText(tr("GUANDAN  ·  两副牌 2v2 离线单机版", "2-Deck 2v2 Chinese Climbing Card Game · Offline"),
                   LOGICAL_W / 2, 158, 23, { 222, 238, 226, 255 }, TextAlign::Center);

    if (globalDanLM().isLoaded()) {
        drawRoundedBox({ 310, 204, 660, 32 }, { 14, 56, 38, 235 }, { 112, 214, 148, 220 }, 1);
        font_.drawText(tr("✓ DanLM V1 强化学习模型已就绪 (Botzone #1 · 纯离线本地推理)",
                          "✓ DanLM V1 RL Model Ready (Botzone #1 · 100% Offline Inference)"),
                       LOGICAL_W / 2, 211, 16, { 164, 246, 188, 255 }, TextAlign::Center);
    }

    font_.drawText(tr("选择 AI 难度开始新对局（右侧两档采用真实强化学习神经网络）",
                      "Select AI Difficulty to Start (Right two tiers run DanLM V1 RL)"),
                   LOGICAL_W / 2, 274, 20, { 246, 230, 178, 255 }, TextAlign::Center);

    for (const auto& b : buttons_) {
        if (showRulesModal_ && b.rect.y == 558) continue; // drawn inside modal
        drawButton(b);
    }

    font_.drawText("v2.4  ·  Switch / Android / Windows  ·  DanLM V1 RL  ·  Auto-Save", LOGICAL_W / 2, 646, 16, { 164, 198, 178, 255 }, TextAlign::Center);

    // Centered Quick-Rules Dialog Popup (zero overflow in both EN & ZH)
    if (showRulesModal_) {
        SDL_SetRenderDrawColor(renderer_, 0, 0, 0, 165);
        SDL_Rect full{ 0, 0, LOGICAL_W, LOGICAL_H };
        SDL_RenderFillRect(renderer_, &full);

        SDL_Rect modal{ 150, 96, 980, 528 };
        drawRoundedBox(modal, { 16, 52, 38, 250 }, { 232, 194, 84, 255 }, 3);

        font_.drawText(tr("掼蛋 · 快速规则指南", "Guandan · Quick Rules"),
                       LOGICAL_W / 2, 120, 30, { 252, 222, 108, 255 }, TextAlign::Center);

        int lx = 186;
        if (isEn()) {
            font_.drawText("1. Goal & Winning", lx, 174, 19, { 252, 222, 108, 255 });
            font_.drawText("   2v2 (You + North vs East + West), 2 decks (108 cards), counter-clockwise.", lx, 200, 16, { 236, 244, 238, 255 });
            font_.drawText("   1st player out wins the round: +3 Lv (1st&2nd), +2 Lv (1st&3rd), +1 Lv (1st&4th).", lx, 224, 16, { 236, 244, 238, 255 });
            font_.drawText("   Climb from 2 to A. Win while actively on Level A (partner not 4th) to win the match.", lx, 248, 16, { 236, 244, 238, 255 });

            font_.drawText("2. Combos, Bombs & Wild Cards", lx, 286, 19, { 252, 222, 108, 255 });
            font_.drawText("   Normal: Single, Pair, Triple, Full House, 5-Straight, 3-Pairs, Steel Plate (2 Triples).", lx, 312, 16, { 236, 244, 238, 255 });
            font_.drawText("   Bombs: 4-Joker > 6-to-8 Bomb > Straight Flush > 5-Bomb > 4-Bomb > Normal.", lx, 336, 16, { 236, 244, 238, 255 });
            font_.drawText("   Active level rank (T) beats Ace; its two Hearts (W) are Wild (cannot replace Jokers).", lx, 360, 16, { 236, 244, 238, 255 });

            font_.drawText("3. First Lead, Tribute & Controls", lx, 398, 19, { 252, 222, 108, 255 });
            font_.drawText("   Round 1 leads randomly. Round 2+: loser(s) tribute highest card & lead first.", lx, 424, 16, { 236, 244, 238, 255 });
            font_.drawText("   Losers holding both Big Jokers resist tribute (1st place leads). Free Lead on partner out.", lx, 448, 16, { 236, 244, 238, 255 });
            font_.drawText("   Touch/Mouse: tap or drag cards. Switch: D-Pad/Stick + A(Sel) X(Play) B(Pass) Y(Hint).", lx, 486, 16, { 188, 238, 202, 255 });
        } else {
            font_.drawText("1. 目标与胜负规则", lx, 174, 19, { 252, 222, 108, 255 });
            font_.drawText("   2v2 组队（你+北 vs 东+西），两副牌 108 张，逆时针轮流出牌。", lx, 200, 16, { 236, 244, 238, 255 });
            font_.drawText("   头游方赢单局：双下 +3 级、单下 +2 级、末游拖后 +1 级（从 2 打到 A）。", lx, 224, 16, { 236, 244, 238, 255 });
            font_.drawText("   打 A 局拿到头游且队友不是末游，即「过 A」赢得整场胜利。", lx, 248, 16, { 236, 244, 238, 255 });

            font_.drawText("2. 牌型、炸弹与逢人配", lx, 286, 19, { 252, 222, 108, 255 });
            font_.drawText("   普通牌型：单张、对子、三张、三带二、5 张顺子、三连对、钢板（二连三）。", lx, 312, 16, { 236, 244, 238, 255 });
            font_.drawText("   炸弹大小：天王炸(4王) > 6~8 炸 > 同花顺 > 5 炸 > 4 炸 > 普通牌型。", lx, 336, 16, { 236, 244, 238, 255 });
            font_.drawText("   当前级数为主牌(主，大于 A)，其中两张红桃级牌为「逢人配」(配，可任意配非王牌)。", lx, 360, 16, { 236, 244, 238, 255 });

            font_.drawText("3. 先出、进贡与操作", lx, 398, 19, { 252, 222, 108, 255 });
            font_.drawText("   第 1 局随机先出；第 2 局起败方进贡最大非配牌并由进贡方先出，赢家还 ≤10 牌。", lx, 424, 16, { 236, 244, 238, 255 });
            font_.drawText("   败方持有双大王可「抗贡」（头游先出）；队友出完且无人压牌时「借风」自由领出。", lx, 448, 16, { 236, 244, 238, 255 });
            font_.drawText("   触屏/鼠标点击或滑动选牌；Switch 手柄方向键/摇杆选牌，A选 X出 B过 Y提示 L理牌。", lx, 486, 16, { 188, 238, 202, 255 });
        }

        for (const auto& b : buttons_) {
            if (b.rect.y == 558) drawButton(b);
        }
    }
}

void GuandanApp::renderSeatPanel(int seat) {
    SDL_Rect box;
    if (seat == 2) box = { 515, 66, 250, 66 };       // North (Partner)
    else if (seat == 3) box = { 24, 248, 152, 118 }; // West (Opponent)
    else box = { LOGICAL_W - 176, 248, 152, 118 };   // East (Opponent)

    bool active = (engine_.phase() == Phase::Playing && engine_.currentTurn() == seat);
    bool isPartner = (seat == 2);
    SDL_Color bg = isPartner ? SDL_Color{ 22, 64, 92, 230 } : SDL_Color{ 64, 34, 38, 230 };
    SDL_Color bd = active ? SDL_Color{ 255, 218, 72, 255 } : SDL_Color{ 138, 158, 148, 200 };
    drawRoundedBox(box, bg, bd, active ? 3 : 2);

    int rem = static_cast<int>(engine_.hand(seat).size());
    int rank = engine_.finishRank(seat);

    if (seat == 2) {
        font_.drawText(seatNameTr(seat), box.x + 16, box.y + 10, 21, { 245, 248, 255, 255 });
        if (rank > 0) {
            font_.drawText(finishTitleTr(rank), box.x + box.w - 16, box.y + 10, 21, { 255, 218, 72, 255 }, TextAlign::Right);
        } else {
            SDL_Color cc = (rem <= 5) ? SDL_Color{ 255, 110, 90, 255 } : SDL_Color{ 210, 235, 220, 255 };
            std::string cnt = isEn()
                ? (std::to_string(rem) + " left" + (rem <= 5 ? "!" : ""))
                : ("余 " + std::to_string(rem) + " 张" + (rem <= 5 ? " 报牌!" : ""));
            font_.drawText(cnt, box.x + box.w - 16, box.y + 10, 19, cc, TextAlign::Right);
        }
        font_.drawText(active ? tr("思考出牌中...", "Thinking...") : tr("我方队友", "Teammate"), box.x + 16, box.y + 39, 16, { 184, 214, 238, 255 });
    } else {
        font_.drawText(seatNameTr(seat), box.x + box.w / 2, box.y + 12, 20, { 255, 240, 240, 255 }, TextAlign::Center);
        if (rank > 0) {
            font_.drawText(finishTitleTr(rank), box.x + box.w / 2, box.y + 46, 22, { 255, 218, 72, 255 }, TextAlign::Center);
        } else {
            SDL_Color cc = (rem <= 5) ? SDL_Color{ 255, 110, 90, 255 } : SDL_Color{ 238, 226, 210, 255 };
            std::string cnt = isEn() ? (std::to_string(rem) + " cards") : ("余 " + std::to_string(rem) + " 张");
            font_.drawText(cnt, box.x + box.w / 2, box.y + 46, 22, cc, TextAlign::Center);
            if (rem <= 5) {
                font_.drawText(tr("报牌!", "Low!"), box.x + box.w / 2, box.y + 78, 18, { 255, 96, 82, 255 }, TextAlign::Center);
            }
        }
        if (active) {
            font_.drawText(tr("出牌中...", "Playing..."), box.x + box.w / 2, box.y + 92, 16, { 255, 222, 92, 255 }, TextAlign::Center);
        }
    }
}

void GuandanApp::renderSeatPlay(int seat) {
    SeatAction act = engine_.seatAction(seat);
    if (act == SeatAction::None) return;

    int cx = 640, cy = 340;
    if (seat == 0) { cx = 640; cy = 374; }
    else if (seat == 2) { cx = 640; cy = 186; }
    else if (seat == 3) { cx = 290; cy = 286; }
    else if (seat == 1) { cx = 990; cy = 286; }

    if (act == SeatAction::Passed) {
        SDL_Rect pill{ cx - 48, cy - 18, 96, 36 };
        drawRoundedBox(pill, { 24, 44, 34, 210 }, { 145, 165, 155, 180 }, 1);
        font_.drawText(tr("不出", "Pass"), cx, cy - 11, 20, { 215, 225, 220, 255 }, TextAlign::Center);
        return;
    }

    const Combo& c = engine_.seatLastPlay(seat);
    int n = static_cast<int>(c.cards.size());
    if (n == 0) return;
    constexpr int cw = 56;
    constexpr int ch = 80;
    int step = std::min(30, n > 1 ? (240 - cw) / (n - 1) : 0);
    int totalW = cw + (n - 1) * step;
    int sx = cx - totalW / 2;
    int sy = cy - ch / 2;
    for (int i = 0; i < n; ++i) {
        renderCard(c.cards[i], sx + i * step, sy, cw, ch, false, false, true);
    }
    if (c.isBomb() || c.cardCount >= 5) {
        font_.drawText(comboDisplayNameTr(c), cx, sy + ch + 4, 17,
                       c.isBomb() ? SDL_Color{ 255, 212, 68, 255 } : SDL_Color{ 222, 242, 228, 255 },
                       TextAlign::Center);
    }
}

void GuandanApp::renderHumanHand() {
    const auto& h = engine_.hand(0);
    auto rects = computeHandCardRects();
    for (size_t i = 0; i < rects.size(); ++i) {
        bool sel = std::find(selectedIds_.begin(), selectedIds_.end(), h[i].id) != selectedIds_.end();
        bool foc = (useCursor_ && static_cast<int>(i) == cursorIdx_);
        renderCard(h[i], rects[i].x, rects[i].y, rects[i].w, rects[i].h, sel, foc, false);
    }
}

void GuandanApp::renderOverlay() {
    Phase ph = engine_.phase();
    if (ph != Phase::RoundOver && ph != Phase::MatchOver) return;

    SDL_SetRenderDrawColor(renderer_, 0, 0, 0, 145);
    SDL_Rect full{ 0, 0, LOGICAL_W, LOGICAL_H };
    SDL_RenderFillRect(renderer_, &full);

    SDL_Rect modal{ 270, 175, 740, 360 };
    drawRoundedBox(modal, { 18, 54, 38, 250 }, { 238, 198, 86, 255 }, 3);

    const auto& sum = engine_.lastSummary();
    font_.drawText(sum.headline, LOGICAL_W / 2, 206, 34, { 255, 222, 92, 255 }, TextAlign::Center);
    font_.drawText(sum.detail, LOGICAL_W / 2, 260, 21, { 232, 244, 236, 255 }, TextAlign::Center);

    for (int i = 0; i < 4; ++i) {
        int s = sum.finishOrder[i];
        std::string line = std::string(finishTitleTr(i + 1)) + " :  " + seatNameTr(s) +
                           (GameEngine::teamOf(s) == 0 ? tr("  [我方]", "  [Your Team]") : tr("  [对方]", "  [Opponents]"));
        SDL_Color col = (GameEngine::teamOf(s) == 0) ? SDL_Color{ 148, 232, 186, 255 } : SDL_Color{ 244, 178, 174, 255 };
        font_.drawText(line, LOGICAL_W / 2, 306 + i * 30, 20, col, TextAlign::Center);
    }

    for (const auto& b : buttons_) {
        if (b.id == BTN_NEXT_ROUND || b.id == BTN_NEW_MATCH || b.id == BTN_MENU) {
            drawButton(b);
        }
    }
}

void GuandanApp::renderTable() {
    // Felt table background
    SDL_SetRenderDrawColor(renderer_, 14, 70, 44, 255);
    SDL_RenderClear(renderer_);
    drawRoundedBox({ 12, 54, LOGICAL_W - 24, LOGICAL_H - 64 }, { 18, 86, 54, 255 }, { 172, 144, 68, 190 }, 2);

    // Top HUD bar
    drawRoundedBox({ 0, 0, LOGICAL_W, 54 }, { 12, 40, 28, 245 }, { 164, 136, 62, 220 }, 1);

    // Team level badges
    bool team0Atk = (engine_.attackingTeam() == 0);
    drawRoundedBox({ 16, 8, 172, 38 }, team0Atk ? SDL_Color{ 26, 98, 146, 255 } : SDL_Color{ 26, 56, 76, 220 },
                   team0Atk ? SDL_Color{ 250, 212, 82, 255 } : SDL_Color{ 110, 140, 160, 200 }, team0Atk ? 2 : 1);
    font_.drawText(std::string(tr("我方打 ", "Us: Lv ")) + rankNameTr(engine_.teamLevel(0)), 102, 16, 20, { 255, 255, 255, 255 }, TextAlign::Center);

    drawRoundedBox({ 200, 8, 172, 38 }, !team0Atk ? SDL_Color{ 148, 46, 46, 255 } : SDL_Color{ 76, 36, 40, 220 },
                   !team0Atk ? SDL_Color{ 250, 212, 82, 255 } : SDL_Color{ 160, 110, 116, 200 }, !team0Atk ? 2 : 1);
    font_.drawText(std::string(tr("对方打 ", "Opp: Lv ")) + rankNameTr(engine_.teamLevel(1)), 286, 16, 20, { 255, 255, 255, 255 }, TextAlign::Center);

    // Center info: Round + Wild card
    std::string mid = isEn()
        ? ("Round " + std::to_string(engine_.roundNumber()) + "  |  Wild: ♥" + rankNameTr(engine_.activeLevelRank()) + "  |  " + difficultyNameTr(engine_.difficulty()))
        : ("第 " + std::to_string(engine_.roundNumber()) + " 局   |   逢人配: ♥" + rankName(engine_.activeLevelRank()) + "   |   " + difficultyName(engine_.difficulty()));
    font_.drawText(mid, 640, 16, 20, { 250, 224, 124, 255 }, TextAlign::Center);

    // Status banner (dynamically sized so long tribute messages never overflow)
    if (!engine_.statusBanner().empty()) {
        int bw = std::clamp(font_.measureText(engine_.statusBanner(), 18) + 40, 360, 820);
        drawRoundedBox({ (LOGICAL_W - bw) / 2, 276, bw, 34 }, { 10, 44, 30, 185 }, { 126, 164, 138, 130 }, 1);
        font_.drawText(engine_.statusBanner(), 640, 283, 18, { 232, 246, 236, 255 }, TextAlign::Center);
    }

    // Other seats + played cards
    renderSeatPanel(2);
    renderSeatPanel(3);
    renderSeatPanel(1);
    for (int s = 0; s < 4; ++s) renderSeatPlay(s);

    // Human seat indicator on bottom-left
    bool myTurn = (engine_.phase() == Phase::Playing && engine_.currentTurn() == 0);
    drawRoundedBox({ 24, 440, 166, 46 }, myTurn ? SDL_Color{ 24, 108, 66, 245 } : SDL_Color{ 20, 52, 38, 220 },
                   myTurn ? SDL_Color{ 255, 218, 72, 255 } : SDL_Color{ 120, 150, 134, 180 }, myTurn ? 3 : 1);
    std::string meStr = isEn()
        ? ("You: " + std::to_string(engine_.hand(0).size()) + " left")
        : ("你: 余 " + std::to_string(engine_.hand(0).size()) + " 张");
    font_.drawText(meStr, 107, 452, 20, { 255, 255, 255, 255 }, TextAlign::Center);

    // Action buttons
    for (const auto& b : buttons_) {
        if (engine_.phase() != Phase::RoundOver && engine_.phase() != Phase::MatchOver) {
            drawButton(b);
        }
    }

    // Human hand
    renderHumanHand();

    // Bomb callout flash
    if (bombFlashTimer_ > 0.0f) {
        drawRoundedBox({ 480, 210, 320, 62 }, { 164, 32, 24, 235 }, { 255, 224, 88, 255 }, 3);
        font_.drawText(bombFlashText_, 640, 223, 36, { 255, 236, 128, 255 }, TextAlign::Center);
    }

    // Toast notification
    if (toastTimer_ > 0.0f && !toastMsg_.empty()) {
        drawRoundedBox({ 360, 392, 560, 40 }, { 24, 24, 28, 235 }, { 240, 194, 74, 255 }, 2);
        font_.drawText(toastMsg_, 640, 402, 20, { 255, 236, 178, 255 }, TextAlign::Center);
    }

    renderOverlay();
}

void GuandanApp::render() {
    if (engine_.phase() == Phase::Title) {
        renderTitleScreen();
    } else {
        renderTable();
    }
    SDL_RenderPresent(renderer_);
}

void GuandanApp::runMainLoop() {
    Uint64 lastTicks = SDL_GetPerformanceCounter();
    double freq = static_cast<double>(SDL_GetPerformanceFrequency());

    while (running_) {
        SDL_Event ev;
        while (SDL_PollEvent(&ev)) {
            handleEvent(ev);
        }
        Uint64 now = SDL_GetPerformanceCounter();
        float dt = static_cast<float>((now - lastTicks) / freq);
        lastTicks = now;
        if (dt > 0.1f) dt = 0.1f;

        update(dt);
        render();
        SDL_Delay(16);
    }
}

void GuandanApp::captureScreenshot(const std::string& bmpPath, bool startMatchFirst) {
    if (startMatchFirst) {
        engine_.seed(42);
        engine_.startNewMatch(Difficulty::Normal);
        // Step CPU turns until it's human's turn so the screenshot shows active table + cards
        int guard = 0;
        while (engine_.phase() == Phase::Playing && engine_.currentTurn() != 0 && guard++ < 10) {
            engine_.stepCpuTurn();
        }
        rebuildButtons();
    }
    render();
    SDL_Surface* surf = SDL_CreateRGBSurfaceWithFormat(0, LOGICAL_W, LOGICAL_H, 32, SDL_PIXELFORMAT_ARGB8888);
    if (surf) {
        SDL_RenderReadPixels(renderer_, nullptr, SDL_PIXELFORMAT_ARGB8888, surf->pixels, surf->pitch);
        SDL_SaveBMP(surf, bmpPath.c_str());
        SDL_FreeSurface(surf);
    }
}

} // namespace gd
