#include "ui.h"
#include "i18n.h"

#include <algorithm>
#include <cmath>
#include <cstdint>
#include <cstdio>
#include <fstream>
#include <zlib.h>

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

    // Load v3.1 dark hand-drawn art & illustrated deck textures (.gimg RGBA)
    auto loadArt = [&](const char* name) -> SDL_Texture* {
        SDL_Texture* t = loadArtTex(assetDir + "/art/" + name);
        if (!t) t = loadArtTex(std::string("assets/art/") + name);
        return t;
    };
    texBgTitle_    = loadArt("bg_title.gimg");
    texBgTable_    = loadArt("bg_table.gimg");
    texPanelDark_  = loadArt("panel_dark.gimg");
    texCardNormal_ = loadArt("card_normal.gimg");
    texCardWild_   = loadArt("card_wild.gimg");
    texCardTrump_  = loadArt("card_trump.gimg");
    texCardJoker_  = loadArt("card_joker.gimg");
    texCardBack_   = loadArt("card_back.gimg");

    texArtKing_    = loadArt("art_king.gimg");
    texArtQueen_   = loadArt("art_queen.gimg");
    texArtJack_    = loadArt("art_jack.gimg");
    texArtAce_     = loadArt("art_ace.gimg");
    texArtJoker_   = loadArt("art_joker.gimg");

    texBtnIron_    = loadArt("btn_iron.gimg");
    texBtnEmerald_ = loadArt("btn_emerald.gimg");
    texBtnIndigo_  = loadArt("btn_indigo.gimg");
    texBtnAmber_   = loadArt("btn_amber.gimg");
    texBtnCrimson_ = loadArt("btn_crimson.gimg");

    texAvatarAlly_ = loadArt("avatar_ally.gimg");
    texAvatarWest_ = loadArt("avatar_west.gimg");
    texAvatarEast_ = loadArt("avatar_east.gimg");

    refreshSaveAvailability();
    rebuildButtons();
    return true;
}

SDL_Texture* GuandanApp::loadArtTex(const std::string& path) {
    std::ifstream in(path, std::ios::binary | std::ios::ate);
    if (!in) return nullptr;
    std::streamsize sz = in.tellg();
    if (sz < 8) return nullptr;
    in.seekg(0, std::ios::beg);
    std::vector<uint8_t> buf(static_cast<size_t>(sz));
    if (!in.read(reinterpret_cast<char*>(buf.data()), sz)) return nullptr;
    if (buf[0] != 'G' || buf[1] != 'I' || buf[2] != 'M' || buf[3] != 'G') return nullptr;

    uint16_t w = static_cast<uint16_t>(buf[4] | (buf[5] << 8));
    uint16_t h = static_cast<uint16_t>(buf[6] | (buf[7] << 8));
    if (w == 0 || h == 0 || w > 4096 || h > 4096) return nullptr;

    uLongf rawLen = static_cast<uLongf>(w) * static_cast<uLongf>(h) * 4u;
    std::vector<uint8_t> rgba(rawLen);
    if (uncompress(rgba.data(), &rawLen, buf.data() + 8, static_cast<uLong>(buf.size() - 8)) != Z_OK) {
        return nullptr;
    }

    SDL_Surface* surf = SDL_CreateRGBSurfaceWithFormatFrom(
        rgba.data(), w, h, 32, w * 4, SDL_PIXELFORMAT_ABGR8888);
    if (!surf) return nullptr;
    SDL_Texture* tex = SDL_CreateTextureFromSurface(renderer_, surf);
    SDL_FreeSurface(surf);
    if (tex) {
        SDL_SetTextureBlendMode(tex, SDL_BLENDMODE_BLEND);
    }
    return tex;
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
    auto destroyTex = [](SDL_Texture*& t) {
        if (t) { SDL_DestroyTexture(t); t = nullptr; }
    };
    destroyTex(texBgTitle_);
    destroyTex(texBgTable_);
    destroyTex(texPanelDark_);
    destroyTex(texCardNormal_);
    destroyTex(texCardWild_);
    destroyTex(texCardTrump_);
    destroyTex(texCardJoker_);
    destroyTex(texCardBack_);
    destroyTex(texArtKing_);
    destroyTex(texArtQueen_);
    destroyTex(texArtJack_);
    destroyTex(texArtAce_);
    destroyTex(texArtJoker_);
    destroyTex(texBtnIron_);
    destroyTex(texBtnEmerald_);
    destroyTex(texBtnIndigo_);
    destroyTex(texBtnAmber_);
    destroyTex(texBtnCrimson_);
    destroyTex(texAvatarAlly_);
    destroyTex(texAvatarWest_);
    destroyTex(texAvatarEast_);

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
        bool rlOk = globalDanLM().isLoaded();
        buttons_.push_back({ { 1110, 36, 134, 44 }, isEn() ? "中文" : "English", BtnStyle::Iron, false, { 246, 232, 194, 255 }, true, BTN_TOGGLE_LANG, "" });
        buttons_.push_back({ { 154, 322, 228, 82 }, tr("简单 AI", "Easy AI"), BtnStyle::Emerald, titleDiffIdx_ == 0, { 248, 240, 218, 255 }, true, BTN_START_EASY, tr("规则入门", "Heuristic Casual") });
        buttons_.push_back({ { 398, 322, 228, 82 }, tr("普通 AI", "Normal AI"), BtnStyle::Emerald, titleDiffIdx_ == 1, { 248, 240, 218, 255 }, true, BTN_START_NORMAL, tr("规则进阶", "Heuristic Club") });
        buttons_.push_back({ { 642, 322, 228, 82 }, tr("RL 精英", "RL Elite"), BtnStyle::Indigo, titleDiffIdx_ == 2, { 244, 238, 226, 255 }, true, BTN_START_RL_ELITE, rlOk ? tr("DanLM 探索", "DanLM Explore") : tr("规则兜底", "Fallback") });
        buttons_.push_back({ { 886, 322, 240, 82 }, tr("RL 大师 ★", "RL Master ★"), BtnStyle::Crimson, titleDiffIdx_ == 3, { 255, 232, 152, 255 }, true, BTN_START_RL_MASTER, rlOk ? tr("DanLM 最强", "DanLM Best") : tr("规则兜底", "Fallback") });

        // Row 2: Resume last game + Quick Rules popup button
        buttons_.push_back({ { 346, 430, 276, 62 }, tr("继续上次对局", "Resume Game"),
                             hasSave_ ? BtnStyle::Emerald : BtnStyle::Iron, hasSave_,
                             { 250, 242, 218, 255 }, hasSave_, BTN_RESUME, "" });
        buttons_.push_back({ { 658, 430, 276, 62 }, tr("规则速览", "Quick Rules"),
                             BtnStyle::Iron, false, { 244, 232, 204, 255 }, true, BTN_TOGGLE_RULES, "" });
        if (showRulesModal_) {
            buttons_.push_back({ { 530, 554, 220, 52 }, tr("我知道了", "Close"),
                                 BtnStyle::Crimson, true, { 255, 242, 210, 255 }, true, BTN_TOGGLE_RULES, "" });
        }
        return;
    }

    // Top-right language + menu buttons during gameplay
    buttons_.push_back({ { 1038, 8, 108, 40 }, isEn() ? "中文" : "EN", BtnStyle::Iron, false, { 244, 232, 198, 255 }, true, BTN_TOGGLE_LANG, "" });
    buttons_.push_back({ { 1154, 8, 114, 40 }, tr("菜单", "Menu"), BtnStyle::Iron, false, { 244, 234, 210, 255 }, true, BTN_MENU, "" });

    if (ph == Phase::TributeReturn) {
        bool canRet = (selectedIds_.size() == 1);
#ifdef __SWITCH__
        bool showPad = true;
#else
        bool showPad = useCursor_;
#endif
        buttons_.push_back({ { 504, 418, 236, 52 }, showPad ? tr("[X] 确认还贡", "[X] Return") : tr("确认还贡", "Return"),
                             canRet ? BtnStyle::Crimson : BtnStyle::Iron, canRet, { 255, 242, 212, 255 }, canRet, BTN_RETURN_TRIBUTE, "" });
        buttons_.push_back({ { 754, 418, 148, 52 }, showPad ? tr("[L] 理牌", "[L] Sort") : tr("理牌", "Sort"),
                             BtnStyle::Indigo, false, { 244, 238, 224, 255 }, true, BTN_SORT, "" });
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
        buttons_.push_back({ { 246, 418, 144, 50 }, showPad ? tr("[Y] 提示", "[Y] Hint") : tr("提示", "Hint"),
                             myTurn ? BtnStyle::Amber : BtnStyle::Iron, false, { 255, 246, 218, 255 }, myTurn, BTN_HINT, "" });
        buttons_.push_back({ { 400, 418, 142, 50 }, showPad ? tr("[B] 不出", "[B] Pass") : tr("不出", "Pass"),
                             BtnStyle::Iron, false, { 242, 236, 224, 255 }, canPass, BTN_PASS, "" });
        buttons_.push_back({ { 552, 416, 178, 54 }, showPad ? tr("[X] 出牌", "[X] Play") : tr("出 牌", "Play"),
                             canPlay ? BtnStyle::Crimson : BtnStyle::Iron, canPlay, { 255, 246, 216, 255 }, canPlay, BTN_PLAY, "" });
        buttons_.push_back({ { 740, 418, 134, 50 }, showPad ? tr("[R] 重选", "[R] Clear") : tr("重选", "Clear"),
                             BtnStyle::Iron, false, { 242, 234, 218, 255 }, !selectedIds_.empty(), BTN_CLEAR, "" });
        std::string sortLbl = (sortMode_ == SortMode::ByStrength) ? tr("理牌:大小", "Sort:Rank") :
                              (sortMode_ == SortMode::BySuit) ? tr("理牌:花色", "Sort:Suit") : tr("理牌:炸弹", "Sort:Bomb");
        if (showPad) sortLbl = "[L] " + sortLbl;
        buttons_.push_back({ { 884, 418, 180, 50 }, sortLbl, BtnStyle::Indigo, false, { 244, 238, 224, 255 }, true, BTN_SORT, "" });
        return;
    }

    if (ph == Phase::RoundOver) {
        buttons_.push_back({ { 490, 444, 300, 62 }, tr("下一局 (进贡/发牌)", "Next Round"), BtnStyle::Crimson, true, { 255, 244, 214, 255 }, true, BTN_NEXT_ROUND, "" });
        return;
    }

    if (ph == Phase::MatchOver) {
        buttons_.push_back({ { 418, 444, 210, 62 }, tr("再来一场", "New Match"), BtnStyle::Crimson, true, { 255, 244, 214, 255 }, true, BTN_NEW_MATCH, "" });
        buttons_.push_back({ { 652, 444, 210, 62 }, tr("返回主菜单", "Main Menu"), BtnStyle::Iron, false, { 244, 236, 220, 255 }, true, BTN_MENU, "" });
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
        // Single spacious row of big, chunky squarish cards (MTG-Arena / Hearthstone feel)
        constexpr int cardW = 114;
        constexpr int cardH = 138;
        int step = (n <= 1) ? 0 : std::min(90, (1236 - cardW) / (n - 1));
        int totalW = cardW + (n - 1) * step;
        int startX = (LOGICAL_W - totalW) / 2;
        int baseY = 556;
        for (int i = 0; i < n; ++i) {
            bool sel = std::find(selectedIds_.begin(), selectedIds_.end(), h[i].id) != selectedIds_.end();
            rects[i] = SDL_Rect{ startX + i * step, baseY - (sel ? 24 : 0), cardW, cardH };
        }
    } else {
        // Two spacious rows of big squarish cards (~84px exposed per card for effortless touch & rich art)
        constexpr int cardW = 108;
        constexpr int cardH = 128;
        int topCount = (n + 1) / 2;
        int botCount = n - topCount;

        int topStep = (topCount <= 1) ? 0 : std::min(84, (1244 - cardW) / (topCount - 1));
        int topW = cardW + (topCount - 1) * topStep;
        int topStartX = (LOGICAL_W - topW) / 2;
        int topY = 486;

        int botStep = (botCount <= 1) ? 0 : std::min(84, (1244 - cardW) / (botCount - 1));
        int botW = cardW + (botCount - 1) * botStep;
        int botStartX = (LOGICAL_W - botW) / 2;
        int botY = 574;

        for (int i = 0; i < topCount; ++i) {
            bool sel = std::find(selectedIds_.begin(), selectedIds_.end(), h[i].id) != selectedIds_.end();
            rects[i] = SDL_Rect{ topStartX + i * topStep, topY - (sel ? 20 : 0), cardW, cardH };
        }
        for (int j = 0; j < botCount; ++j) {
            int idx = topCount + j;
            bool sel = std::find(selectedIds_.begin(), selectedIds_.end(), h[idx].id) != selectedIds_.end();
            rects[idx] = SDL_Rect{ botStartX + j * botStep, botY - (sel ? 20 : 0), cardW, cardH };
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
        SDL_Rect closeBtn{ 530, 554, 220, 52 };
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

void GuandanApp::drawTexturedPanel(const SDL_Rect& r, SDL_Color tint, SDL_Color border, int borderW) {
    // Soft ink drop shadow
    SDL_Rect sh{ r.x + 3, r.y + 4, r.w, r.h };
    SDL_SetRenderDrawColor(renderer_, 0, 0, 0, 130);
    SDL_RenderFillRect(renderer_, &sh);

    if (texPanelDark_) {
        SDL_SetTextureAlphaMod(texPanelDark_, tint.a);
        SDL_RenderCopy(renderer_, texPanelDark_, nullptr, &r);
        SDL_SetTextureAlphaMod(texPanelDark_, 255);
        // Subtle watercolor glaze to differentiate button / team semantic colors
        SDL_SetRenderDrawColor(renderer_, tint.r, tint.g, tint.b, static_cast<Uint8>(tint.a * 115 / 255));
        SDL_RenderFillRect(renderer_, &r);
    } else {
        SDL_SetRenderDrawColor(renderer_, tint.r, tint.g, tint.b, tint.a);
        SDL_RenderFillRect(renderer_, &r);
    }

    // Dark hand-inked outer hairline
    SDL_SetRenderDrawColor(renderer_, 10, 8, 6, 235);
    SDL_Rect outer{ r.x - 1, r.y - 1, r.w + 2, r.h + 2 };
    SDL_RenderDrawRect(renderer_, &outer);

    // Tarnished brass / gold inner frame
    if (borderW > 0) {
        SDL_SetRenderDrawColor(renderer_, border.r, border.g, border.b, border.a);
        for (int i = 0; i < borderW; ++i) {
            SDL_Rect br{ r.x + i, r.y + i, r.w - i * 2, r.h - i * 2 };
            SDL_RenderDrawRect(renderer_, &br);
        }
    }
}

void GuandanApp::drawSculptedPlate(const SDL_Rect& r, BtnStyle style, bool enabled, bool highlighted) {
    SDL_Texture* tex = texBtnIron_;
    switch (style) {
        case BtnStyle::Emerald: if (texBtnEmerald_) tex = texBtnEmerald_; break;
        case BtnStyle::Indigo:  if (texBtnIndigo_)  tex = texBtnIndigo_;  break;
        case BtnStyle::Amber:   if (texBtnAmber_)   tex = texBtnAmber_;   break;
        case BtnStyle::Crimson: if (texBtnCrimson_) tex = texBtnCrimson_; break;
        case BtnStyle::Iron:
        default:                tex = texBtnIron_; break;
    }

    if (!tex) {
        SDL_Color bg{ 42, 38, 34, 235 };
        SDL_Color bd = highlighted ? SDL_Color{ 246, 204, 88, 255 } : SDL_Color{ 158, 134, 88, 235 };
        drawTexturedPanel(r, bg, bd, highlighted ? 3 : 2);
        return;
    }

    // Silhouette-matched soft drop shadow
    SDL_Rect sh{ r.x + 3, r.y + 4, r.w, r.h };
    SDL_SetTextureColorMod(tex, 0, 0, 0);
    SDL_SetTextureAlphaMod(tex, enabled ? 145 : 90);
    SDL_RenderCopy(renderer_, tex, nullptr, &sh);

    // Warm golden aura around highlighted / active primary game buttons
    if (highlighted && enabled) {
        SDL_Rect glow{ r.x - 4, r.y - 3, r.w + 8, r.h + 6 };
        SDL_SetTextureColorMod(tex, 255, 214, 96);
        SDL_SetTextureAlphaMod(tex, 125);
        SDL_RenderCopy(renderer_, tex, nullptr, &glow);
    }

    if (enabled) {
        SDL_SetTextureColorMod(tex, 255, 255, 255);
        SDL_SetTextureAlphaMod(tex, 255);
    } else {
        SDL_SetTextureColorMod(tex, 128, 124, 120);
        SDL_SetTextureAlphaMod(tex, 200);
    }
    SDL_RenderCopy(renderer_, tex, nullptr, &r);
    SDL_SetTextureColorMod(tex, 255, 255, 255);
    SDL_SetTextureAlphaMod(tex, 255);
}

void GuandanApp::drawButton(const UiButton& b) {
    drawSculptedPlate(b.rect, b.style, b.enabled, b.highlighted);
    SDL_Color tc = b.enabled ? b.text : SDL_Color{ 140, 134, 126, 205 };
    SDL_Color shCol{ 10, 8, 6, 225 };
    if (b.sublabel.empty()) {
        int fsz = (b.rect.h <= 42) ? 19 : 21;
        int ty = b.rect.y + (b.rect.h - fsz) / 2 - 1;
        font_.drawText(b.label, b.rect.x + b.rect.w / 2 + 1, ty + 1, fsz, shCol, TextAlign::Center);
        font_.drawText(b.label, b.rect.x + b.rect.w / 2, ty, fsz, tc, TextAlign::Center);
    } else {
        font_.drawText(b.label, b.rect.x + b.rect.w / 2 + 1, b.rect.y + 16, 22, shCol, TextAlign::Center);
        font_.drawText(b.label, b.rect.x + b.rect.w / 2, b.rect.y + 15, 22, tc, TextAlign::Center);
        SDL_Color sc{ 220, 208, 182, 230 };
        font_.drawText(b.sublabel, b.rect.x + b.rect.w / 2, b.rect.y + 44, 14, sc, TextAlign::Center);
    }
}

void GuandanApp::renderCard(const Card& c, int x, int y, int w, int h, bool selected, bool focused, bool mini) {
    int lvl = engine_.activeLevelRank();
    bool wild = c.isWild(lvl);
    bool trump = (!wild && c.rank() == lvl);
    bool joker = c.isJoker();

    SDL_Rect r{ x, y, w, h };

    // Choose hand-drawn rounded-corner card parchment base
    SDL_Texture* cardTex = texCardNormal_;
    if (joker && texCardJoker_) cardTex = texCardJoker_;
    else if (wild && texCardWild_) cardTex = texCardWild_;
    else if (trump && texCardTrump_) cardTex = texCardTrump_;

    if (cardTex) {
        // Rounded silhouette drop shadow
        SDL_Rect shadow{ x + 4, y + 5, w, h };
        SDL_SetTextureColorMod(cardTex, 0, 0, 0);
        SDL_SetTextureAlphaMod(cardTex, 130);
        SDL_RenderCopy(renderer_, cardTex, nullptr, &shadow);

        // Rounded candlelit gold halo when selected, or spectral cyan when gamepad-focused
        if (selected || focused) {
            SDL_Rect glow{ x - 4, y - 4, w + 8, h + 8 };
            if (selected) SDL_SetTextureColorMod(cardTex, 255, 210, 72);
            else          SDL_SetTextureColorMod(cardTex, 112, 224, 255);
            SDL_SetTextureAlphaMod(cardTex, 235);
            SDL_RenderCopy(renderer_, cardTex, nullptr, &glow);
        }

        SDL_SetTextureColorMod(cardTex, 255, 255, 255);
        SDL_SetTextureAlphaMod(cardTex, 255);
        SDL_RenderCopy(renderer_, cardTex, nullptr, &r);
    } else {
        SDL_Color bg{ 238, 228, 206, 255 };
        if (wild) bg = { 246, 224, 168, 255 };
        else if (trump) bg = { 216, 224, 236, 255 };
        else if (joker) bg = { 62, 24, 26, 255 };
        SDL_Color border = selected ? SDL_Color{ 248, 206, 62, 255 } :
                           focused ? SDL_Color{ 96, 224, 255, 255 } :
                           wild ? SDL_Color{ 204, 152, 38, 255 } : SDL_Color{ 72, 62, 52, 255 };
        drawRoundedBox(r, bg, border, (selected || focused) ? 3 : 2);
    }

    // Subtle designer playing-card inner hairline border (inspired by vintage illustrated poker decks)
    if (!mini && !joker) {
        SDL_Color lineCol = c.isRed() ? SDL_Color{ 148, 34, 34, 115 } : SDL_Color{ 52, 44, 36, 105 };
        SDL_SetRenderDrawColor(renderer_, lineCol.r, lineCol.g, lineCol.b, lineCol.a);
        SDL_Rect inner{ x + 7, y + 7, w - 14, h - 14 };
        SDL_RenderDrawRect(renderer_, &inner);
    }

    // Draw bespoke hand-inked centerpiece illustration for A, K, Q, J, and Jokers!
    SDL_Texture* artTex = nullptr;
    if (joker) artTex = texArtJoker_;
    else if (c.rank() == RANK_K) artTex = texArtKing_;
    else if (c.rank() == RANK_Q) artTex = texArtQueen_;
    else if (c.rank() == RANK_J) artTex = texArtJack_;
    else if (c.rank() == RANK_A) artTex = texArtAce_;

    if (artTex) {
        int tw = 0, th = 0;
        SDL_QueryTexture(artTex, nullptr, nullptr, &tw, &th);
        if (tw > 0 && th > 0) {
            // Leave top-left corner clean for rank/suit; showcase art prominently in center-right!
            int maxW = mini ? (w - 18) : (w - 28);
            int maxH = mini ? (h - 16) : (h - 20);
            float sc = std::min(static_cast<float>(maxW) / tw, static_cast<float>(maxH) / th);
            int dw = static_cast<int>(tw * sc);
            int dh = static_cast<int>(th * sc);
            int dx = x + (w - dw) / 2 + (mini ? 5 : 9);
            int dy = y + (h - dh) / 2 + (mini ? 2 : 2);
            SDL_Rect dst{ dx, dy, dw, dh };

            if (joker && c.rank() == RANK_SJ) {
                // Cool moonlit silver tint for Small Joker vs rich crimson-gold for Big Joker
                SDL_SetTextureColorMod(artTex, 188, 206, 232);
            } else if (c.rank() == RANK_A && c.isRed()) {
                SDL_SetTextureColorMod(artTex, 245, 196, 178);
            } else {
                SDL_SetTextureColorMod(artTex, 255, 255, 255);
            }
            SDL_RenderCopy(renderer_, artTex, nullptr, &dst);
            SDL_SetTextureColorMod(artTex, 255, 255, 255);
        }
    }

    // Rich vintage ink colors: oxblood crimson for red suits, warm charcoal-sepia for black suits
    SDL_Color fg = c.isRed() ? SDL_Color{ 158, 22, 24, 255 } : SDL_Color{ 26, 22, 18, 255 };
    int rankSz = mini ? (c.rank() == RANK_10 ? 15 : 19) : (c.rank() == RANK_10 ? 22 : 28);
    int suitSz = mini ? 18 : 26;

    if (joker) {
        bool isBig = (c.rank() == RANK_BJ);
        SDL_Rect tag{ x + 6, y + 6, mini ? 24 : 28, mini ? (isEn() ? 22 : 38) : (isEn() ? 28 : 48) };
        SDL_Color tagBg = isBig ? SDL_Color{ 104, 18, 18, 232 } : SDL_Color{ 28, 32, 42, 232 };
        SDL_Color tagBd = isBig ? SDL_Color{ 244, 198, 90, 245 } : SDL_Color{ 188, 202, 224, 245 };
        drawRoundedBox(tag, tagBg, tagBd, 1);

        SDL_Color jCol = isBig ? SDL_Color{ 255, 224, 118, 255 } : SDL_Color{ 238, 244, 255, 255 };
        if (isEn()) {
            const char* top = isBig ? "BJ" : "SJ";
            font_.drawText(top, tag.x + tag.w / 2, tag.y + 3, mini ? 14 : 18, jCol, TextAlign::Center);
        } else {
            const char* top = isBig ? "大" : "小";
            font_.drawText(top, tag.x + tag.w / 2, tag.y + 1, mini ? 15 : 19, jCol, TextAlign::Center);
            font_.drawText("王", tag.x + tag.w / 2, tag.y + (mini ? 18 : 23), mini ? 15 : 19, jCol, TextAlign::Center);
        }
    } else {
        font_.drawText(rankShort(c.rank()), x + 9, y + 7, rankSz, fg, TextAlign::Left);
        font_.drawText(suitSymbol(c.suit()), x + 9, y + (mini ? 26 : 34), suitSz, fg, TextAlign::Left);
        if (!mini && !artTex) {
            // Bold vintage center suit pip for number cards 2..10
            font_.drawText(suitSymbol(c.suit()), x + w / 2 + 8, y + h / 2 - 4, 46, { 255, 248, 230, 125 }, TextAlign::Center);
            font_.drawText(suitSymbol(c.suit()), x + w / 2 + 7, y + h / 2 - 5, 46, fg, TextAlign::Center);
        }
    }

    // Wax-seal style badges for Wild (逢人配) and Trump (主)
    if (wild) {
        SDL_Rect badge{ x + w - (mini ? 23 : 29), y + 6, mini ? 18 : 23, mini ? 18 : 23 };
        drawRoundedBox(badge, { 168, 34, 28, 255 }, { 244, 202, 92, 255 }, 1);
        font_.drawText(tr("配", "W"), badge.x + badge.w / 2, badge.y + 1, mini ? 13 : 16, { 255, 244, 204, 255 }, TextAlign::Center);
    } else if (trump && !mini) {
        SDL_Rect badge{ x + w - 27, y + 6, 21, 21 };
        drawRoundedBox(badge, { 36, 62, 118, 255 }, { 196, 210, 238, 255 }, 1);
        font_.drawText(tr("主", "T"), badge.x + badge.w / 2, badge.y + 1, 14, { 246, 248, 255, 255 }, TextAlign::Center);
    }
}

void GuandanApp::renderTitleScreen() {
    // Dark candlelit hand-drawn tavern background
    SDL_SetRenderDrawColor(renderer_, 14, 16, 15, 255);
    SDL_RenderClear(renderer_);
    if (texBgTitle_) {
        SDL_Rect full{ 0, 0, LOGICAL_W, LOGICAL_H };
        SDL_RenderCopy(renderer_, texBgTitle_, nullptr, &full);
        SDL_SetRenderDrawColor(renderer_, 10, 12, 11, 78);
        SDL_Rect scrim{ 110, 188, LOGICAL_W - 220, 326 };
        SDL_RenderFillRect(renderer_, &scrim);
    } else {
        drawRoundedBox({ 24, 24, LOGICAL_W - 48, LOGICAL_H - 48 }, { 20, 26, 24, 255 }, { 184, 148, 72, 255 }, 3);
    }

    // Title with warm ink drop shadow beneath the hanging lantern
    const char* titleStr = tr("掼 蛋", "GUANDAN");
    int titleSz = isEn() ? 66 : 74;
    font_.drawText(titleStr, LOGICAL_W / 2 + 3, 71, titleSz, { 12, 8, 4, 230 }, TextAlign::Center);
    font_.drawText(titleStr, LOGICAL_W / 2, 68, titleSz, { 246, 208, 108, 255 }, TextAlign::Center);

    const char* subStr = tr("GUANDAN  ·  两副牌 2v2 离线单机版", "2-Deck 2v2 Chinese Climbing Card Game · Offline");
    font_.drawText(subStr, LOGICAL_W / 2 + 2, 160, 23, { 10, 8, 6, 220 }, TextAlign::Center);
    font_.drawText(subStr, LOGICAL_W / 2, 158, 23, { 226, 218, 194, 255 }, TextAlign::Center);

    if (globalDanLM().isLoaded()) {
        drawSculptedPlate({ 290, 198, 700, 42 }, BtnStyle::Emerald, true, false);
        font_.drawText(tr("✓ DanLM V1 强化学习模型已就绪 (Botzone #1 · 纯离线本地推理)",
                          "✓ DanLM V1 RL Model Ready (Botzone #1 · 100% Offline Inference)"),
                       LOGICAL_W / 2, 210, 16, { 214, 246, 212, 255 }, TextAlign::Center);
    }

    const char* pickStr = tr("选择 AI 难度开始新对局（右侧两档采用真实强化学习神经网络）",
                             "Select AI Difficulty to Start (Right two tiers run DanLM V1 RL)");
    font_.drawText(pickStr, LOGICAL_W / 2 + 1, 275, 20, { 10, 8, 6, 220 }, TextAlign::Center);
    font_.drawText(pickStr, LOGICAL_W / 2, 274, 20, { 240, 218, 162, 255 }, TextAlign::Center);

    for (const auto& b : buttons_) {
        if (showRulesModal_ && b.rect.y == 554) continue; // drawn inside modal
        drawButton(b);
    }

    font_.drawText("v3.1  ·  Switch / Android / Windows  ·  DanLM V1 RL  ·  Auto-Save", LOGICAL_W / 2 + 1, 647, 16, { 8, 6, 4, 210 }, TextAlign::Center);
    font_.drawText("v3.1  ·  Switch / Android / Windows  ·  DanLM V1 RL  ·  Auto-Save", LOGICAL_W / 2, 646, 16, { 188, 178, 154, 255 }, TextAlign::Center);

    // Centered Quick-Rules Dialog Popup (dark hand-drawn weathered panel, zero overflow in EN & ZH)
    if (showRulesModal_) {
        SDL_SetRenderDrawColor(renderer_, 6, 5, 4, 185);
        SDL_Rect full{ 0, 0, LOGICAL_W, LOGICAL_H };
        SDL_RenderFillRect(renderer_, &full);

        SDL_Rect modal{ 150, 96, 980, 528 };
        drawTexturedPanel(modal, { 22, 20, 18, 250 }, { 216, 174, 82, 255 }, 3);

        font_.drawText(tr("掼蛋 · 快速规则指南", "Guandan · Quick Rules"),
                       LOGICAL_W / 2 + 2, 122, 30, { 10, 8, 4, 230 }, TextAlign::Center);
        font_.drawText(tr("掼蛋 · 快速规则指南", "Guandan · Quick Rules"),
                       LOGICAL_W / 2, 120, 30, { 246, 210, 108, 255 }, TextAlign::Center);

        int lx = 186;
        SDL_Color hdrCol{ 244, 204, 102, 255 };
        SDL_Color bodyCol{ 232, 224, 206, 255 };
        SDL_Color tipCol{ 178, 222, 186, 255 };
        if (isEn()) {
            font_.drawText("1. Goal & Winning", lx, 174, 19, hdrCol);
            font_.drawText("   2v2 (You + North vs East + West), 2 decks (108 cards), counter-clockwise.", lx, 200, 16, bodyCol);
            font_.drawText("   1st player out wins the round: +3 Lv (1st&2nd), +2 Lv (1st&3rd), +1 Lv (1st&4th).", lx, 224, 16, bodyCol);
            font_.drawText("   Climb from 2 to A. Win while actively on Level A (partner not 4th) to win the match.", lx, 248, 16, bodyCol);

            font_.drawText("2. Combos, Bombs & Wild Cards", lx, 286, 19, hdrCol);
            font_.drawText("   Normal: Single, Pair, Triple, Full House, 5-Straight, 3-Pairs, Steel Plate (2 Triples).", lx, 312, 16, bodyCol);
            font_.drawText("   Bombs: 4-Joker > 6-to-8 Bomb > Straight Flush > 5-Bomb > 4-Bomb > Normal.", lx, 336, 16, bodyCol);
            font_.drawText("   Active level rank (T) beats Ace; its two Hearts (W) are Wild (cannot replace Jokers).", lx, 360, 16, bodyCol);

            font_.drawText("3. First Lead, Tribute & Controls", lx, 398, 19, hdrCol);
            font_.drawText("   Round 1 leads randomly. Round 2+: loser(s) tribute highest card & lead first.", lx, 424, 16, bodyCol);
            font_.drawText("   Losers holding both Big Jokers resist tribute (1st place leads). Free Lead on partner out.", lx, 448, 16, bodyCol);
            font_.drawText("   Touch/Mouse: tap or drag cards. Switch: D-Pad/Stick + A(Sel) X(Play) B(Pass) Y(Hint).", lx, 486, 16, tipCol);
        } else {
            font_.drawText("1. 目标与胜负规则", lx, 174, 19, hdrCol);
            font_.drawText("   2v2 组队（你+北 vs 东+西），两副牌 108 张，逆时针轮流出牌。", lx, 200, 16, bodyCol);
            font_.drawText("   头游方赢单局：双下 +3 级、单下 +2 级、末游拖后 +1 级（从 2 打到 A）。", lx, 224, 16, bodyCol);
            font_.drawText("   打 A 局拿到头游且队友不是末游，即「过 A」赢得整场胜利。", lx, 248, 16, bodyCol);

            font_.drawText("2. 牌型、炸弹与逢人配", lx, 286, 19, hdrCol);
            font_.drawText("   普通牌型：单张、对子、三张、三带二、5 张顺子、三连对、钢板（二连三）。", lx, 312, 16, bodyCol);
            font_.drawText("   炸弹大小：天王炸(4王) > 6~8 炸 > 同花顺 > 5 炸 > 4 炸 > 普通牌型。", lx, 336, 16, bodyCol);
            font_.drawText("   当前级数为主牌(主，大于 A)，其中两张红桃级牌为「逢人配」(配，可任意配非王牌)。", lx, 360, 16, bodyCol);

            font_.drawText("3. 先出、进贡与操作", lx, 398, 19, hdrCol);
            font_.drawText("   第 1 局随机先出；第 2 局起败方进贡最大非配牌并由进贡方先出，赢家还 ≤10 牌。", lx, 424, 16, bodyCol);
            font_.drawText("   败方持有双大王可「抗贡」（头游先出）；队友出完且无人压牌时「借风」自由领出。", lx, 448, 16, bodyCol);
            font_.drawText("   触屏/鼠标点击或滑动选牌；Switch 手柄方向键/摇杆选牌，A选 X出 B过 Y提示 L理牌。", lx, 486, 16, tipCol);
        }

        for (const auto& b : buttons_) {
            if (b.rect.y == 554) drawButton(b);
        }
    }
}

void GuandanApp::renderSeatPanel(int seat) {
    bool active = (engine_.phase() == Phase::Playing && engine_.currentTurn() == seat);
    int rem = static_cast<int>(engine_.hand(seat).size());
    int rank = engine_.finishRank(seat);

    auto drawAvatar = [&](SDL_Texture* av, int ax, int ay, int sz) {
        if (!av) return;
        SDL_Rect sh{ ax + 3, ay + 4, sz, sz };
        SDL_SetTextureColorMod(av, 0, 0, 0);
        SDL_SetTextureAlphaMod(av, 140);
        SDL_RenderCopy(renderer_, av, nullptr, &sh);
        if (active) {
            SDL_Rect glow{ ax - 5, ay - 5, sz + 10, sz + 10 };
            SDL_SetTextureColorMod(av, 255, 212, 82);
            SDL_SetTextureAlphaMod(av, 210);
            SDL_RenderCopy(renderer_, av, nullptr, &glow);
        }
        SDL_SetTextureColorMod(av, 255, 255, 255);
        SDL_SetTextureAlphaMod(av, 255);
        SDL_Rect dst{ ax, ay, sz, sz };
        SDL_RenderCopy(renderer_, av, nullptr, &dst);
    };

    auto drawMiniDeck = [&](int dx, int dy, int count) {
        if (!texCardBack_ || count <= 0) return;
        int show = std::min(3, count);
        for (int i = 0; i < show; ++i) {
            SDL_Rect cr{ dx + i * 5, dy + i * 2, 30, 38 };
            SDL_RenderCopy(renderer_, texCardBack_, nullptr, &cr);
        }
    };

    if (seat == 2) {
        // North (Ally): sculpted sapphire nameplate + circular brass-sapphire portrait medallion + mini card fan
        SDL_Rect plate{ 534, 62, 252, 66 };
        drawSculptedPlate(plate, BtnStyle::Indigo, true, active);
        drawAvatar(texAvatarAlly_, 486, 58, 74);
        if (rank == 0) drawMiniDeck(792, 74, rem);

        font_.drawText(seatNameTr(seat), 572, 72, 19, { 246, 240, 224, 255 });
        if (rank > 0) {
            font_.drawText(finishTitleTr(rank), 764, 72, 19, { 252, 214, 88, 255 }, TextAlign::Right);
        } else {
            SDL_Color cc = (rem <= 5) ? SDL_Color{ 255, 114, 92, 255 } : SDL_Color{ 226, 222, 202, 255 };
            std::string cnt = isEn() ? (std::to_string(rem) + " left") : ("余 " + std::to_string(rem) + " 张");
            font_.drawText(cnt, 764, 72, 18, cc, TextAlign::Right);
        }
        font_.drawText(active ? tr("思考出牌中...", "Thinking...") : tr("我方队友", "Teammate"), 572, 99, 15, { 184, 210, 236, 255 });
    } else {
        // West (seat 3) & East (seat 1): circular pirate/duchess medallion above sculpted nameplate + card-back stack
        bool isWest = (seat == 3);
        int cx = isWest ? 96 : (LOGICAL_W - 96);
        drawAvatar(isWest ? texAvatarWest_ : texAvatarEast_, cx - 44, 188, 88);

        SDL_Rect plate{ cx - 80, 274, 160, 74 };
        drawSculptedPlate(plate, active ? BtnStyle::Crimson : BtnStyle::Iron, true, active);

        if (rank == 0) {
            drawMiniDeck(isWest ? (cx - 18) : (cx - 22), 352, rem);
        }

        font_.drawText(seatNameTr(seat), cx, 286, 18, { 248, 236, 220, 255 }, TextAlign::Center);
        if (rank > 0) {
            font_.drawText(finishTitleTr(rank), cx, 314, 20, { 252, 214, 88, 255 }, TextAlign::Center);
        } else {
            SDL_Color cc = (rem <= 5) ? SDL_Color{ 255, 110, 88, 255 } : SDL_Color{ 238, 222, 192, 255 };
            std::string cnt = isEn()
                ? (std::to_string(rem) + (rem <= 5 ? " LOW!" : " cards"))
                : ("余 " + std::to_string(rem) + " 张" + (rem <= 5 ? "!" : ""));
            font_.drawText(cnt, cx, 314, 19, cc, TextAlign::Center);
        }
    }
}

void GuandanApp::renderSeatPlay(int seat) {
    SeatAction act = engine_.seatAction(seat);
    if (act == SeatAction::None) return;

    int cx = 640, cy = 326;
    if (seat == 0) { cx = 640; cy = 356; }
    else if (seat == 2) { cx = 640; cy = 186; }
    else if (seat == 3) { cx = 304; cy = 278; }
    else if (seat == 1) { cx = 976; cy = 278; }

    if (act == SeatAction::Passed) {
        SDL_Rect pill{ cx - 58, cy - 21, 116, 42 };
        drawSculptedPlate(pill, BtnStyle::Iron, true, false);
        font_.drawText(tr("不出", "Pass"), cx, cy - 11, 19, { 222, 214, 196, 255 }, TextAlign::Center);
        return;
    }

    const Combo& c = engine_.seatLastPlay(seat);
    int n = static_cast<int>(c.cards.size());
    if (n == 0) return;
    constexpr int cw = 68;
    constexpr int ch = 84;
    int step = std::min(34, n > 1 ? (260 - cw) / (n - 1) : 0);
    int totalW = cw + (n - 1) * step;
    int sx = cx - totalW / 2;
    int sy = cy - ch / 2;
    for (int i = 0; i < n; ++i) {
        renderCard(c.cards[i], sx + i * step, sy, cw, ch, false, false, true);
    }
    if (c.isBomb() || c.cardCount >= 5) {
        font_.drawText(comboDisplayNameTr(c), cx + 1, sy + ch + 5, 17, { 10, 8, 6, 225 }, TextAlign::Center);
        font_.drawText(comboDisplayNameTr(c), cx, sy + ch + 4, 17,
                       c.isBomb() ? SDL_Color{ 252, 208, 76, 255 } : SDL_Color{ 232, 224, 198, 255 },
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

    SDL_SetRenderDrawColor(renderer_, 6, 5, 4, 175);
    SDL_Rect full{ 0, 0, LOGICAL_W, LOGICAL_H };
    SDL_RenderFillRect(renderer_, &full);

    SDL_Rect modal{ 270, 175, 740, 360 };
    drawTexturedPanel(modal, { 24, 22, 18, 250 }, { 226, 184, 86, 255 }, 3);

    const auto& sum = engine_.lastSummary();
    font_.drawText(sum.headline, LOGICAL_W / 2 + 2, 208, 34, { 10, 8, 4, 230 }, TextAlign::Center);
    font_.drawText(sum.headline, LOGICAL_W / 2, 206, 34, { 250, 214, 102, 255 }, TextAlign::Center);
    font_.drawText(sum.detail, LOGICAL_W / 2, 260, 21, { 234, 226, 208, 255 }, TextAlign::Center);

    for (int i = 0; i < 4; ++i) {
        int s = sum.finishOrder[i];
        std::string line = std::string(finishTitleTr(i + 1)) + " :  " + seatNameTr(s) +
                           (GameEngine::teamOf(s) == 0 ? tr("  [我方]", "  [Your Team]") : tr("  [对方]", "  [Opponents]"));
        SDL_Color col = (GameEngine::teamOf(s) == 0) ? SDL_Color{ 164, 228, 184, 255 } : SDL_Color{ 242, 166, 158, 255 };
        font_.drawText(line, LOGICAL_W / 2, 306 + i * 30, 20, col, TextAlign::Center);
    }

    for (const auto& b : buttons_) {
        if (b.id == BTN_NEXT_ROUND || b.id == BTN_NEW_MATCH || b.id == BTN_MENU) {
            drawButton(b);
        }
    }
}

void GuandanApp::renderTable() {
    // Dark hand-drawn stitched walnut & charcoal-slate tabletop
    SDL_SetRenderDrawColor(renderer_, 16, 18, 18, 255);
    SDL_RenderClear(renderer_);
    if (texBgTable_) {
        SDL_Rect full{ 0, 0, LOGICAL_W, LOGICAL_H };
        SDL_RenderCopy(renderer_, texBgTable_, nullptr, &full);
    } else {
        drawRoundedBox({ 12, 54, LOGICAL_W - 24, LOGICAL_H - 64 }, { 22, 28, 26, 255 }, { 154, 128, 72, 200 }, 2);
    }

    // Translucent obsidian top HUD bar with tarnished brass hairline
    SDL_SetRenderDrawColor(renderer_, 12, 11, 10, 225);
    SDL_Rect hudBar{ 0, 0, LOGICAL_W, 54 };
    SDL_RenderFillRect(renderer_, &hudBar);
    SDL_SetRenderDrawColor(renderer_, 172, 138, 74, 225);
    SDL_RenderDrawLine(renderer_, 0, 53, LOGICAL_W, 53);

    // Sculpted team level crests
    bool team0Atk = (engine_.attackingTeam() == 0);
    drawSculptedPlate({ 12, 6, 182, 42 }, team0Atk ? BtnStyle::Indigo : BtnStyle::Iron, true, team0Atk);
    font_.drawText(std::string(tr("我方打 ", "Us: Lv ")) + rankNameTr(engine_.teamLevel(0)), 103, 16, 19, { 250, 244, 226, 255 }, TextAlign::Center);

    drawSculptedPlate({ 198, 6, 182, 42 }, !team0Atk ? BtnStyle::Crimson : BtnStyle::Iron, true, !team0Atk);
    font_.drawText(std::string(tr("对方打 ", "Opp: Lv ")) + rankNameTr(engine_.teamLevel(1)), 289, 16, 19, { 250, 244, 226, 255 }, TextAlign::Center);

    // Center info: Round + Wild card
    std::string mid = isEn()
        ? ("Round " + std::to_string(engine_.roundNumber()) + "  |  Wild: ♥" + rankNameTr(engine_.activeLevelRank()) + "  |  " + difficultyNameTr(engine_.difficulty()))
        : ("第 " + std::to_string(engine_.roundNumber()) + " 局   |   逢人配: ♥" + rankName(engine_.activeLevelRank()) + "   |   " + difficultyName(engine_.difficulty()));
    font_.drawText(mid, 641, 17, 20, { 8, 6, 4, 225 }, TextAlign::Center);
    font_.drawText(mid, 640, 16, 20, { 244, 212, 118, 255 }, TextAlign::Center);

    // Status banner (sculpted iron ribbon)
    if (!engine_.statusBanner().empty()) {
        int bw = std::clamp(font_.measureText(engine_.statusBanner(), 17) + 64, 380, 760);
        drawSculptedPlate({ (LOGICAL_W - bw) / 2, 268, bw, 40 }, BtnStyle::Iron, true, false);
        font_.drawText(engine_.statusBanner(), 640, 279, 17, { 238, 230, 208, 255 }, TextAlign::Center);
    }

    // Other seats + played cards
    renderSeatPanel(2);
    renderSeatPanel(3);
    renderSeatPanel(1);
    for (int s = 0; s < 4; ++s) renderSeatPlay(s);

    // Human seat indicator on bottom-left (sculpted emerald/iron plaque)
    bool myTurn = (engine_.phase() == Phase::Playing && engine_.currentTurn() == 0);
    drawSculptedPlate({ 20, 418, 196, 50 }, myTurn ? BtnStyle::Emerald : BtnStyle::Iron, true, myTurn);
    std::string meStr = isEn()
        ? ("You: " + std::to_string(engine_.hand(0).size()) + " left")
        : ("你: 余 " + std::to_string(engine_.hand(0).size()) + " 张");
    font_.drawText(meStr, 118, 433, 19, { 250, 244, 224, 255 }, TextAlign::Center);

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
        drawSculptedPlate({ 460, 204, 360, 72 }, BtnStyle::Crimson, true, true);
        font_.drawText(bombFlashText_, 642, 223, 34, { 16, 6, 4, 235 }, TextAlign::Center);
        font_.drawText(bombFlashText_, 640, 221, 34, { 255, 228, 124, 255 }, TextAlign::Center);
    }

    // Toast notification
    if (toastTimer_ > 0.0f && !toastMsg_.empty()) {
        drawSculptedPlate({ 350, 368, 580, 44 }, BtnStyle::Iron, true, true);
        font_.drawText(toastMsg_, 640, 380, 19, { 250, 232, 180, 255 }, TextAlign::Center);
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
