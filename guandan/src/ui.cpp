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
    BTN_SELECT_EASY = 1,
    BTN_SELECT_NORMAL,
    BTN_SELECT_RL_ELITE,
    BTN_SELECT_RL_MASTER,
    BTN_NEW_GAME,
    BTN_RESUME,
    BTN_TOGGLE_RULES,
    BTN_TOGGLE_LANG,
    BTN_TOGGLE_MUTE,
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
    assetDir_ = assetDir;
    savePath_ = savePath;
    // Prevent SDL2 (including SDL 2.0.7 on Android) from synthesizing mouse events from touch
    SDL_SetHint("SDL_ANDROID_SEPARATE_MOUSE_AND_TOUCH", "1");
    SDL_SetHint("SDL_TOUCH_MOUSE_EVENTS", "0");
    SDL_SetHint("SDL_MOUSE_TOUCH_EVENTS", "0");
    SDL_SetHint(SDL_HINT_RENDER_SCALE_QUALITY, "1");

    if (SDL_Init(SDL_INIT_VIDEO | SDL_INIT_AUDIO | SDL_INIT_GAMECONTROLLER) != 0) {
        if (SDL_Init(SDL_INIT_VIDEO | SDL_INIT_GAMECONTROLLER) != 0) {
            std::fprintf(stderr, "SDL_Init failed: %s\n", SDL_GetError());
            return false;
        }
    }

    Uint32 winFlags = SDL_WINDOW_SHOWN;
#if defined(__SWITCH__)
    winFlags |= SDL_WINDOW_FULLSCREEN_DESKTOP;
#elif defined(__ANDROID__)
    winFlags |= SDL_WINDOW_FULLSCREEN_DESKTOP | SDL_WINDOW_RESIZABLE;
#else
    winFlags |= SDL_WINDOW_RESIZABLE;
#endif

    int initW = LOGICAL_W, initH = LOGICAL_H;
    if (const char* sz = std::getenv("GUANDAN_WIN_SIZE"); sz && sz[0]) {
        int w = 0, h = 0;
        if (std::sscanf(sz, "%dx%d", &w, &h) == 2 && w >= 640 && h >= 480) {
            initW = w;
            initH = h;
        }
    }

    window_ = SDL_CreateWindow(
        "掼蛋 Guandan",
        SDL_WINDOWPOS_CENTERED, SDL_WINDOWPOS_CENTERED,
        initW, initH, winFlags);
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
    updateViewportMetrics();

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
        if (!font_.init(renderer_, "assets/fonts/DejaVuSans-Bold.ttf", "assets/fonts/DroidSansFallbackFull.ttf")) {
            std::fprintf(stderr, "Warning: failed to load fonts from %s or assets/fonts\n", assetDir.c_str());
        }
    }

    // Load bundled DanLM V1 Q8 RL model (offline neural network for RL 精英 / RL 大师)
    std::string modelPath = assetDir + "/models/danlm_v1_q8.bin";
    if (!globalDanLM().isLoaded()) {
        if (!globalDanLM().load(modelPath)) {
            globalDanLM().load("assets/models/danlm_v1_q8.bin");
        }
    }

    // Load v3.5 vintage hand-crafted woodcut art textures
    loadSkinTextures();

    // Start cozy vintage acoustic BGM & tactile SFX engine (silently optional if headless)
    audio_.init();

    refreshSaveAvailability();
    rebuildButtons();
    return true;
}

void GuandanApp::freeSkinTextures() {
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
    destroyTex(texCoinIron_);
    destroyTex(texCoinEmerald_);
    destroyTex(texCoinIndigo_);
    destroyTex(texCoinAmber_);
    destroyTex(texCoinCrimson_);
    destroyTex(texCoinGrey_);
    destroyTex(texAvatarAlly_);
    destroyTex(texAvatarWest_);
    destroyTex(texAvatarEast_);
    destroyTex(texTitleZh_);
    destroyTex(texTitleEn_);
}

void GuandanApp::loadSkinTextures() {
    freeSkinTextures();
    const std::string sub = "/art/vintage/";
    auto loadArt = [&](const char* name, bool setAsIcon = false) -> SDL_Texture* {
        SDL_Texture* t = loadArtTex(assetDir_ + sub + name, setAsIcon);
        if (!t) t = loadArtTex(std::string("assets") + sub + name, setAsIcon);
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

    texArtKing_    = loadArt("art_king.gimg", true);
    texArtQueen_   = loadArt("art_queen.gimg");
    texArtJack_    = loadArt("art_jack.gimg");
    texArtAce_     = loadArt("art_ace.gimg");
    texArtJoker_   = loadArt("art_joker.gimg");

    texCoinIron_    = loadArt("coin_iron.gimg");
    texCoinEmerald_ = loadArt("coin_emerald.gimg");
    texCoinIndigo_  = loadArt("coin_indigo.gimg");
    texCoinAmber_   = loadArt("coin_amber.gimg");
    texCoinCrimson_ = loadArt("coin_crimson.gimg");
    texCoinGrey_    = loadArt("coin_grey.gimg");

    texAvatarAlly_ = loadArt("avatar_ally.gimg");
    texAvatarWest_ = loadArt("avatar_west.gimg");
    texAvatarEast_ = loadArt("avatar_east.gimg");
    texTitleZh_    = loadArt("title_zh.gimg");
    texTitleEn_    = loadArt("title_en.gimg");
}

SDL_Texture* GuandanApp::loadArtTex(const std::string& path, bool setAsWindowIcon) {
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
#if !defined(__ANDROID__) && !defined(__SWITCH__)
    if (setAsWindowIcon && window_) {
        SDL_SetWindowIcon(window_, surf);
    }
#else
    (void)setAsWindowIcon;
#endif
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
    audio_.shutdown();
    freeSkinTextures();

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
    int ox = (viewW_ - LOGICAL_W) / 2;
    int oy = (viewH_ - LOGICAL_H) / 2;
    int extraY = viewH_ - LOGICAL_H;
    float tallT = std::clamp(extraY / 300.0f, 0.0f, 1.0f);
    // On tall/tablet/foldable screens (e.g. Z Fold 5), lift action & count coins higher above the enlarged hand
    int actionShiftY = extraY - static_cast<int>(std::lround(96.0f * tallT));

    if (ph == Phase::Title) {
        // Top-right: Mute coin (♪) + Language coin (EN/中)
        bool muted = audio_.isMuted();
        buttons_.push_back({ { viewW_ - 166, 26, 52, 52 }, "♪", muted ? BtnStyle::Iron : BtnStyle::Amber, false,
                             muted ? SDL_Color{ 138, 132, 126, 200 } : SDL_Color{ 255, 244, 212, 255 }, true, BTN_TOGGLE_MUTE, "", true });
        buttons_.push_back({ { viewW_ - 102, 26, 52, 52 }, isEn() ? "中" : "EN", BtnStyle::Iron, false, { 248, 232, 188, 255 }, true, BTN_TOGGLE_LANG, "", true });

        // Row 1: 4 EQUAL-SIZE circular difficulty medallions (104x104 each), centered on screen
        buttons_.push_back({ { ox + 294, oy + 224, 104, 104 }, tr("简单", "Easy"), BtnStyle::Emerald, titleDiffIdx_ == 0, { 250, 242, 218, 255 }, true, BTN_SELECT_EASY, "I", true });
        buttons_.push_back({ { ox + 484, oy + 224, 104, 104 }, tr("普通", "Club"), BtnStyle::Emerald, titleDiffIdx_ == 1, { 250, 242, 218, 255 }, true, BTN_SELECT_NORMAL, "II", true });
        buttons_.push_back({ { ox + 674, oy + 224, 104, 104 }, tr("精英", "Elite"), BtnStyle::Indigo, titleDiffIdx_ == 2, { 246, 240, 228, 255 }, true, BTN_SELECT_RL_ELITE, "RL", true });
        buttons_.push_back({ { ox + 864, oy + 224, 104, 104 }, tr("大师", "Master"), BtnStyle::Crimson, titleDiffIdx_ == 3, { 255, 232, 148, 255 }, true, BTN_SELECT_RL_MASTER, "★", true });

        // Row 2: 2 BIGGER EQUAL-SIZE circular primary wax-seal/wood medallions (128x128 each)
        bool focusNew    = !useCursor_ || (titleFocusRow_ == 1 && titleActionIdx_ == 0);
        bool focusResume = hasSave_ && (!useCursor_ || (titleFocusRow_ == 1 && titleActionIdx_ == 1));
        bool focusRules  = useCursor_ && (titleFocusRow_ == 1 && titleActionIdx_ == 2);
        buttons_.push_back({ { ox + 460, oy + 390, 128, 128 }, "▶", BtnStyle::Crimson, focusNew, { 255, 244, 212, 255 }, true, BTN_NEW_GAME, tr("新对局", "New"), true });
        buttons_.push_back({ { ox + 692, oy + 390, 128, 128 }, "↻", hasSave_ ? BtnStyle::Emerald : BtnStyle::Iron, focusResume, { 250, 242, 218, 255 }, hasSave_, BTN_RESUME, tr("继续", "Resume"), true });

        // Row 3: Compact circular ? Rules medallion
        buttons_.push_back({ { ox + 611, oy + 546, 58, 58 }, "?", BtnStyle::Iron, focusRules, { 246, 234, 202, 255 }, true, BTN_TOGGLE_RULES, "", true });

        if (showRulesModal_) {
            buttons_.push_back({ { ox + 606, oy + 550, 68, 68 }, "✕", BtnStyle::Crimson, true, { 255, 242, 210, 255 }, true, BTN_TOGGLE_RULES, "", true });
        }
        return;
    }

    // Minimalist In-Game UI: Top-right Mute (♪) + Menu (≡) coins (hidden & disabled under RoundOver/MatchOver modals)
    if (ph != Phase::RoundOver && ph != Phase::MatchOver) {
        bool muted = audio_.isMuted();
        buttons_.push_back({ { viewW_ - 120, 12, 46, 46 }, "♪", muted ? BtnStyle::Iron : BtnStyle::Amber, false,
                             muted ? SDL_Color{ 138, 132, 126, 200 } : SDL_Color{ 255, 244, 212, 255 }, true, BTN_TOGGLE_MUTE, "", true });
        buttons_.push_back({ { viewW_ - 66, 12, 46, 46 }, "≡", BtnStyle::Iron, false, { 246, 234, 208, 255 }, true, BTN_MENU, "", true });
    }

    // Bottom-Left: Merged Hand-Count + Sort coin (anchored above bottom hand; lifted higher on tablets/foldables)
    if (ph == Phase::Playing || ph == Phase::TributeReturn) {
        bool myTurn = (ph == Phase::Playing && engine_.currentTurn() == 0);
        std::string myCnt = std::to_string(engine_.hand(0).size());
        buttons_.push_back({ { 24, 394 + actionShiftY, 62, 62 }, myCnt, myTurn ? BtnStyle::Emerald : BtnStyle::Iron, myTurn,
                             { 252, 244, 220, 255 }, true, BTN_SORT, "↕", true });
    }

    if (ph == Phase::TributeReturn) {
        bool canRet = (selectedIds_.size() == 1);
        buttons_.push_back({ { ox + 603, 384 + actionShiftY, 74, 74 }, tr("还", "↩"), canRet ? BtnStyle::Crimson : BtnStyle::Iron, canRet, { 255, 244, 212, 255 }, canRet, BTN_RETURN_TRIBUTE, "", true });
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
        // Fixed 3-coin layout (✕ Pass greyed out when leading so ▶ and ? never jump!)
        buttons_.push_back({ { ox + 502, 396 + actionShiftY, 60, 60 }, "✕", BtnStyle::Iron, false, { 242, 234, 218, 255 }, canPass, BTN_PASS, "", true });
        buttons_.push_back({ { ox + 604, 388 + actionShiftY, 72, 72 }, "▶", canPlay ? BtnStyle::Crimson : BtnStyle::Iron, canPlay, { 255, 246, 214, 255 }, canPlay, BTN_PLAY, "", true });
        buttons_.push_back({ { ox + 718, 396 + actionShiftY, 60, 60 }, "?", myTurn ? BtnStyle::Amber : BtnStyle::Iron, false, { 255, 246, 218, 255 }, myTurn, BTN_HINT, "", true });
        return;
    }

    if (ph == Phase::RoundOver) {
        buttons_.push_back({ { ox + 520, oy + 434, 88, 88 }, "▶", BtnStyle::Crimson, modalFocusIdx_ == 0, { 255, 244, 212, 255 }, true, BTN_NEXT_ROUND, tr("下局", "Next"), true });
        buttons_.push_back({ { ox + 672, oy + 434, 88, 88 }, "≡", BtnStyle::Iron, modalFocusIdx_ == 1, { 244, 236, 220, 255 }, true, BTN_MENU, tr("菜单", "Menu"), true });
        return;
    }

    if (ph == Phase::MatchOver) {
        buttons_.push_back({ { ox + 520, oy + 434, 88, 88 }, "▶", BtnStyle::Crimson, modalFocusIdx_ == 0, { 255, 244, 212, 255 }, true, BTN_NEW_MATCH, tr("再战", "Again"), true });
        buttons_.push_back({ { ox + 672, oy + 434, 88, 88 }, "≡", BtnStyle::Iron, modalFocusIdx_ == 1, { 244, 236, 220, 255 }, true, BTN_MENU, tr("菜单", "Menu"), true });
        return;
    }
}

void GuandanApp::onButtonClicked(int id) {
    switch (id) {
        case BTN_SELECT_EASY:
            audio_.playSfx(SfxId::ButtonClick);
            titleDiffIdx_ = 0;
            break;
        case BTN_SELECT_NORMAL:
            audio_.playSfx(SfxId::ButtonClick);
            titleDiffIdx_ = 1;
            break;
        case BTN_SELECT_RL_ELITE:
            audio_.playSfx(SfxId::ButtonClick);
            titleDiffIdx_ = 2;
            break;
        case BTN_SELECT_RL_MASTER:
            audio_.playSfx(SfxId::ButtonClick);
            titleDiffIdx_ = 3;
            break;
        case BTN_NEW_GAME: {
            audio_.playSfx(SfxId::ButtonClick);
            static const Difficulty kDiffs[4] = { Difficulty::Easy, Difficulty::Normal, Difficulty::RlElite, Difficulty::RlMaster };
            showRulesModal_ = false;
            engine_.startNewMatch(kDiffs[titleDiffIdx_]);
            sortHand(engine_.mutableHand(0), engine_.activeLevelRank(), sortMode_);
            selectedIds_.clear();
            cachedHints_.clear();
            hintIndex_ = -1;
            cursorIdx_ = 0;
            bombFlashTimer_ = 0.0f;
            toastTimer_ = 0.0f;
            cpuTimer_ = 0.7f;
            autoSave();
            break;
        }
        case BTN_RESUME:
            audio_.playSfx(SfxId::ButtonClick);
            if (hasSave_ && engine_.loadFromFile(savePath_)) {
                showRulesModal_ = false;
                modalFocusIdx_ = 0;
                bombFlashTimer_ = 0.0f;
                sortHand(engine_.mutableHand(0), engine_.activeLevelRank(), sortMode_);
                selectedIds_.clear();
                cachedHints_.clear();
                hintIndex_ = -1;
                syncSelectionWithHand();
                cpuTimer_ = 0.75f;
                showToast(tr("已恢复上次对局", "Resumed saved game"), 1.5f);
            } else {
                refreshSaveAvailability();
                showToast(tr("没有可恢复的存档", "No saved game found"), 1.5f);
            }
            break;
        case BTN_TOGGLE_RULES:
            audio_.playSfx(SfxId::ButtonClick);
            showRulesModal_ = !showRulesModal_;
            break;
        case BTN_TOGGLE_LANG:
            audio_.playSfx(SfxId::ButtonClick);
            globalLang() = isEn() ? Lang::Zh : Lang::En;
            engine_.refreshLocalizedTexts();
            break;
        case BTN_TOGGLE_MUTE:
            audio_.toggleMute();
            if (!audio_.isMuted()) audio_.playSfx(SfxId::ButtonClick);
            showToast(audio_.isMuted() ? tr("声音：关", "Audio: Off") : tr("声音：开", "Audio: On"), 1.2f);
            break;
        case BTN_PLAY: {
            std::vector<Card> sel;
            for (int cid : selectedIds_) sel.push_back(Card{ cid });
            std::string err;
            Phase prevPh = engine_.phase();
            if (engine_.humanPlay(sel, err)) {
                if (engine_.lastPlayWasBomb()) {
                    audio_.playSfx(SfxId::Bomb);
                    bombFlashText_ = comboDisplayNameTr(engine_.lastCombo());
                    bombFlashTimer_ = 1.1f;
                } else {
                    audio_.playSfx(SfxId::CardPlay);
                }
                if (prevPh != engine_.phase() && (engine_.phase() == Phase::RoundOver || engine_.phase() == Phase::MatchOver)) {
                    modalFocusIdx_ = 0;
                    audio_.playSfx(engine_.lastSummary().winningTeam == 0 ? SfxId::RoundWin : SfxId::RoundLose);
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
                audio_.playSfx(SfxId::Pass);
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
                audio_.playSfx(SfxId::Pass);
                showToast(tr("没有能压过上家的牌，请点「不出」", "No legal move — tap Pass"));
            } else {
                audio_.playSfx(SfxId::Hint);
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
            if (!selectedIds_.empty()) {
                audio_.playSfx(SfxId::CardDeselect);
                selectedIds_.clear();
                hintIndex_ = -1;
            }
            break;
        case BTN_SORT:
            audio_.playSfx(SfxId::ButtonClick);
            sortMode_ = static_cast<SortMode>((static_cast<int>(sortMode_) + 1) % 3);
            sortHand(engine_.mutableHand(0), engine_.activeLevelRank(), sortMode_);
            showToast(sortMode_ == SortMode::ByStrength ? tr("理牌：按大小", "Sort: By Rank") :
                      sortMode_ == SortMode::BySuit ? tr("理牌：按花色", "Sort: By Suit") :
                                                      tr("理牌：按炸弹", "Sort: By Bomb"), 1.2f);
            break;
        case BTN_RETURN_TRIBUTE:
            if (selectedIds_.size() == 1) {
                std::string err;
                if (engine_.humanReturnTribute(Card{ selectedIds_[0] }, err)) {
                    audio_.playSfx(SfxId::CardPlay);
                    sortHand(engine_.mutableHand(0), engine_.activeLevelRank(), sortMode_);
                    selectedIds_.clear();
                    syncSelectionWithHand();
                    cpuTimer_ = 0.8f;
                    autoSave();
                } else {
                    showToast(err);
                }
            } else {
                showToast(tr("请选择 1 张 ≤10 的牌还贡", "Select 1 card <= 10 to return"));
            }
            break;
        case BTN_NEXT_ROUND:
            audio_.playSfx(SfxId::ButtonClick);
            engine_.startNextRound();
            sortHand(engine_.mutableHand(0), engine_.activeLevelRank(), sortMode_);
            selectedIds_.clear();
            cachedHints_.clear();
            hintIndex_ = -1;
            cursorIdx_ = 0;
            bombFlashTimer_ = 0.0f;
            toastTimer_ = 0.0f;
            cpuTimer_ = 0.8f;
            autoSave();
            break;
        case BTN_NEW_MATCH:
            audio_.playSfx(SfxId::ButtonClick);
            engine_.startNewMatch(engine_.difficulty());
            sortHand(engine_.mutableHand(0), engine_.activeLevelRank(), sortMode_);
            selectedIds_.clear();
            cachedHints_.clear();
            hintIndex_ = -1;
            cursorIdx_ = 0;
            bombFlashTimer_ = 0.0f;
            toastTimer_ = 0.0f;
            cpuTimer_ = 0.8f;
            autoSave();
            break;
        case BTN_MENU:
            audio_.playSfx(SfxId::ButtonClick);
            autoSave();
            engine_ = GameEngine{};
            selectedIds_.clear();
            cachedHints_.clear();
            hintIndex_ = -1;
            cursorIdx_ = 0;
            modalFocusIdx_ = 0;
            bombFlashTimer_ = 0.0f;
            toastTimer_ = 0.0f;
            draggingCards_ = false;
            lastDragCardIdx_ = -1;
            pressedBtnId_ = 0;
            hasActiveFinger_ = false;
            stickDirX_ = 0;
            stickDirY_ = 0;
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

    int extraY = viewH_ - LOGICAL_H;
    float tallT = std::clamp(extraY / 300.0f, 0.0f, 1.0f);
    int availW = std::min(viewW_ - 32, 1520);

    if (n <= 14) {
        // Single spacious row of chunky cards — smoothly larger on tall/tablet/foldable screens, unchanged on long phones
        int cardW = 114 + static_cast<int>(std::lround(22.0f * tallT));
        int cardH = 136 + static_cast<int>(std::lround(30.0f * tallT));
        int step = (n <= 1) ? 0 : std::min(96, (availW - cardW) / (n - 1));
        int totalW = cardW + (n - 1) * step;
        int startX = (viewW_ - totalW) / 2;
        int baseY = viewH_ - cardH - 22;
        int lift = 22 + static_cast<int>(std::lround(4.0f * tallT));
        for (int i = 0; i < n; ++i) {
            bool sel = std::find(selectedIds_.begin(), selectedIds_.end(), h[i].id) != selectedIds_.end();
            rects[i] = SDL_Rect{ startX + i * step, baseY - (sel ? lift : 0), cardW, cardH };
        }
    } else {
        // Two spacious rows — smoothly larger & taller-spaced on tablets/foldables, unchanged on long phones (tallT=0)
        int cardW = 108 + static_cast<int>(std::lround(18.0f * tallT));
        int cardH = 126 + static_cast<int>(std::lround(26.0f * tallT));
        int rowGap = 88 + static_cast<int>(std::lround(28.0f * tallT));
        int topCount = (n + 1) / 2;
        int botCount = n - topCount;

        int topStep = (topCount <= 1) ? 0 : std::min(92, (availW - cardW) / (topCount - 1));
        int topW = cardW + (topCount - 1) * topStep;
        int topStartX = (viewW_ - topW) / 2;

        int botStep = (botCount <= 1) ? 0 : std::min(92, (availW - cardW) / (botCount - 1));
        int botW = cardW + (botCount - 1) * botStep;
        int botStartX = (viewW_ - botW) / 2;

        int botY = viewH_ - cardH - 14;
        int topY = botY - rowGap;

        for (int i = 0; i < topCount; ++i) {
            bool sel = std::find(selectedIds_.begin(), selectedIds_.end(), h[i].id) != selectedIds_.end();
            rects[i] = SDL_Rect{ topStartX + i * topStep, topY - (sel ? 18 : 0), cardW, cardH };
        }
        for (int j = 0; j < botCount; ++j) {
            int idx = topCount + j;
            bool sel = std::find(selectedIds_.begin(), selectedIds_.end(), h[idx].id) != selectedIds_.end();
            rects[idx] = SDL_Rect{ botStartX + j * botStep, botY - (sel ? 18 : 0), cardW, cardH };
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
        int ox = (viewW_ - LOGICAL_W) / 2;
        int oy = (viewH_ - LOGICAL_H) / 2;
        SDL_Rect modal{ ox + 150, oy + 96, 980, 528 };
        SDL_Rect closeBtn{ ox + 606, oy + 550, 68, 68 };
        if (ptInRect(x, y, closeBtn) || !ptInRect(x, y, modal)) {
            audio_.playSfx(SfxId::ButtonClick);
            showRulesModal_ = false;
            rebuildButtons();
        }
        return;
    }

    for (const auto& b : buttons_) {
        if (b.enabled && ptInRect(x, y, b.rect)) {
            pressedBtnId_ = b.id;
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
                if (it == selectedIds_.end()) {
                    selectedIds_.push_back(cid);
                    audio_.playSfx(SfxId::CardSelect);
                } else {
                    audio_.playSfx(SfxId::CardDeselect);
                }
            } else {
                draggingCards_ = true;
                lastDragCardIdx_ = idx;
                if (it != selectedIds_.end()) {
                    selectedIds_.erase(it);
                    dragSelectValue_ = false;
                    audio_.playSfx(SfxId::CardDeselect);
                } else {
                    selectedIds_.push_back(cid);
                    dragSelectValue_ = true;
                    audio_.playSfx(SfxId::CardSelect);
                }
            }
            rebuildButtons();
        } else if (!selectedIds_.empty()) {
            // Tapping empty table space cleanly deselects all cards (replaces dedicated Clear button)
            audio_.playSfx(SfxId::CardDeselect);
            selectedIds_.clear();
            hintIndex_ = -1;
            rebuildButtons();
        }
    }
}

void GuandanApp::handlePointerMove(int x, int y) {
    if (pressedBtnId_ != 0) {
        bool stillOver = false;
        for (const auto& b : buttons_) {
            if (b.id == pressedBtnId_ && ptInRect(x, y, b.rect)) {
                stillOver = true;
                break;
            }
        }
        if (!stillOver) pressedBtnId_ = 0;
    }
    if (!draggingCards_ || engine_.phase() != Phase::Playing) return;
    int idx = hitTestHandCard(x, y);
    if (idx >= 0 && idx != lastDragCardIdx_) {
        lastDragCardIdx_ = idx;
        int cid = engine_.hand(0)[idx].id;
        auto it = std::find(selectedIds_.begin(), selectedIds_.end(), cid);
        if (dragSelectValue_ && it == selectedIds_.end()) {
            selectedIds_.push_back(cid);
            audio_.playSfx(SfxId::CardSelect);
            rebuildButtons();
        } else if (!dragSelectValue_ && it != selectedIds_.end()) {
            selectedIds_.erase(it);
            audio_.playSfx(SfxId::CardDeselect);
            rebuildButtons();
        }
    }
}

void GuandanApp::handlePointerUp(int x, int y) {
    int firedId = pressedBtnId_;
    pressedBtnId_ = 0;
    draggingCards_ = false;
    lastDragCardIdx_ = -1;
    if (firedId != 0) {
        for (const auto& b : buttons_) {
            if (b.id == firedId && b.enabled && ptInRect(x, y, b.rect)) {
                onButtonClicked(firedId);
                break;
            }
        }
    }
}

void GuandanApp::handleKeyOrButton(int action) {
    Phase ph = engine_.phase();
    if (ph == Phase::Title) {
        useCursor_ = true;
        if (showRulesModal_) {
            if (action == ACT_SELECT || action == ACT_PLAY || action == ACT_PASS || action == ACT_MENU) {
                audio_.playSfx(SfxId::ButtonClick);
                showRulesModal_ = false;
                rebuildButtons();
            }
            return;
        }
        if (!hasSave_ && titleActionIdx_ == 1) titleActionIdx_ = 0;
        if (action == ACT_UP || action == ACT_DOWN) {
            titleFocusRow_ = (titleFocusRow_ == 0) ? 1 : 0;
            audio_.playSfx(SfxId::CardSelect);
            rebuildButtons();
        } else if (action == ACT_LEFT || action == ACT_RIGHT) {
            int dir = (action == ACT_LEFT) ? -1 : 1;
            if (titleFocusRow_ == 0) {
                titleDiffIdx_ = (titleDiffIdx_ + 4 + dir) % 4;
            } else {
                // Cycle across enabled primary actions: 0=New, 1=Resume (if hasSave_), 2=Rules
                for (int step = 0; step < 3; ++step) {
                    titleActionIdx_ = (titleActionIdx_ + 3 + dir) % 3;
                    if (titleActionIdx_ != 1 || hasSave_) break;
                }
            }
            audio_.playSfx(SfxId::CardSelect);
            rebuildButtons();
        } else if (action == ACT_SELECT || action == ACT_PLAY) {
            if (titleFocusRow_ == 0 && action == ACT_SELECT) {
                titleFocusRow_ = 1;
                audio_.playSfx(SfxId::ButtonClick);
                rebuildButtons();
            } else if (titleActionIdx_ == 1 && hasSave_) {
                onButtonClicked(BTN_RESUME);
            } else if (titleActionIdx_ == 2) {
                onButtonClicked(BTN_TOGGLE_RULES);
            } else {
                onButtonClicked(BTN_NEW_GAME);
            }
        } else if (action == ACT_HINT) {
            onButtonClicked(BTN_TOGGLE_LANG);
        } else if (action == ACT_SORT) {
            onButtonClicked(BTN_TOGGLE_MUTE);
        } else if (action == ACT_MENU) {
            onButtonClicked(BTN_TOGGLE_RULES);
        }
        return;
    }
    if (ph == Phase::RoundOver || ph == Phase::MatchOver) {
        if (action == ACT_LEFT || action == ACT_RIGHT) {
            modalFocusIdx_ = 1 - modalFocusIdx_;
            audio_.playSfx(SfxId::CardSelect);
            rebuildButtons();
        } else if (action == ACT_SELECT || action == ACT_PLAY) {
            if (modalFocusIdx_ == 1) onButtonClicked(BTN_MENU);
            else onButtonClicked(ph == Phase::RoundOver ? BTN_NEXT_ROUND : BTN_NEW_MATCH);
        } else if (action == ACT_MENU) {
            onButtonClicked(BTN_MENU);
        }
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
                    if (it == selectedIds_.end()) {
                        selectedIds_.push_back(cid);
                        audio_.playSfx(SfxId::CardSelect);
                    } else {
                        audio_.playSfx(SfxId::CardDeselect);
                    }
                } else {
                    if (it != selectedIds_.end()) {
                        selectedIds_.erase(it);
                        audio_.playSfx(SfxId::CardDeselect);
                    } else {
                        selectedIds_.push_back(cid);
                        audio_.playSfx(SfxId::CardSelect);
                    }
                }
                rebuildButtons();
            }
            break;
        case ACT_PLAY:
            if (ph == Phase::TributeReturn) onButtonClicked(BTN_RETURN_TRIBUTE);
            else if (ph == Phase::Playing && engine_.currentTurn() == 0) onButtonClicked(BTN_PLAY);
            break;
        case ACT_PASS:
            if (ph == Phase::Playing && engine_.currentTurn() == 0) onButtonClicked(BTN_PASS);
            break;
        case ACT_HINT:
            if (ph == Phase::Playing && engine_.currentTurn() == 0) onButtonClicked(BTN_HINT);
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
        case SDL_APP_WILLENTERBACKGROUND:
        case SDL_APP_TERMINATING:
            draggingCards_ = false;
            lastDragCardIdx_ = -1;
            pressedBtnId_ = 0;
            hasActiveFinger_ = false;
            stickDirX_ = 0;
            stickDirY_ = 0;
            autoSave();
            audio_.setPaused(true);
            break;
        case SDL_APP_DIDENTERFOREGROUND:
            audio_.setPaused(false);
            break;
        case SDL_RENDER_DEVICE_RESET:
        case SDL_RENDER_TARGETS_RESET:
            loadSkinTextures();
            font_.clearCache();
            updateViewportMetrics();
            break;
        case SDL_WINDOWEVENT:
            if (ev.window.event == SDL_WINDOWEVENT_FOCUS_LOST) {
                pressedBtnId_ = 0;
                draggingCards_ = false;
                lastDragCardIdx_ = -1;
                hasActiveFinger_ = false;
                stickDirX_ = 0;
                stickDirY_ = 0;
            } else if (ev.window.event == SDL_WINDOWEVENT_LEAVE) {
                pressedBtnId_ = 0;
            }
            break;
        case SDL_MOUSEBUTTONDOWN:
            if (ev.button.which == SDL_TOUCH_MOUSEID) break;
            if (ev.button.button == SDL_BUTTON_LEFT) {
                int winW = viewW_, winH = viewH_;
                SDL_GetWindowSize(window_, &winW, &winH);
                int lx = (winW > 0) ? (ev.button.x * viewW_ / winW) : ev.button.x;
                int ly = (winH > 0) ? (ev.button.y * viewH_ / winH) : ev.button.y;
                handlePointerDown(lx, ly);
            }
            break;
        case SDL_MOUSEMOTION:
            if (ev.motion.which == SDL_TOUCH_MOUSEID) break;
            if (ev.motion.state & SDL_BUTTON_LMASK) {
                int winW = viewW_, winH = viewH_;
                SDL_GetWindowSize(window_, &winW, &winH);
                int lx = (winW > 0) ? (ev.motion.x * viewW_ / winW) : ev.motion.x;
                int ly = (winH > 0) ? (ev.motion.y * viewH_ / winH) : ev.motion.y;
                handlePointerMove(lx, ly);
            }
            break;
        case SDL_MOUSEBUTTONUP:
            if (ev.button.which == SDL_TOUCH_MOUSEID) break;
            if (ev.button.button == SDL_BUTTON_LEFT) {
                int winW = viewW_, winH = viewH_;
                SDL_GetWindowSize(window_, &winW, &winH);
                int lx = (winW > 0) ? (ev.button.x * viewW_ / winW) : ev.button.x;
                int ly = (winH > 0) ? (ev.button.y * viewH_ / winH) : ev.button.y;
                handlePointerUp(lx, ly);
            }
            break;
        case SDL_FINGERDOWN:
        case SDL_FINGERMOTION:
        case SDL_FINGERUP: {
            // Track a single active finger so secondary palm/finger touches cannot cancel drags or clicks
            if (ev.type == SDL_FINGERDOWN) {
                if (hasActiveFinger_) break;
                hasActiveFinger_ = true;
                activeFingerId_ = ev.tfinger.fingerId;
            } else {
                if (!hasActiveFinger_ || ev.tfinger.fingerId != activeFingerId_) break;
                if (ev.type == SDL_FINGERUP) hasActiveFinger_ = false;
            }
            // Uniform-scale responsive canvas: tfinger.x/y in [0..1] map directly onto viewW_ x viewH_
            int lx = static_cast<int>(ev.tfinger.x * (viewW_ - 1) + 0.5f);
            int ly = static_cast<int>(ev.tfinger.y * (viewH_ - 1) + 0.5f);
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
                case SDLK_AC_BACK:
                    if (engine_.phase() == Phase::Title) {
                        if (showRulesModal_) {
                            audio_.playSfx(SfxId::ButtonClick);
                            showRulesModal_ = false;
                            rebuildButtons();
                        } else {
                            autoSave();
                            running_ = false;
                        }
                    } else {
                        onButtonClicked(BTN_MENU);
                    }
                    break;
                default: break;
            }
            break;
        case SDL_CONTROLLERBUTTONDOWN:
            switch (ev.cbutton.button) {
                case SDL_CONTROLLER_BUTTON_DPAD_LEFT:     handleKeyOrButton(ACT_LEFT); break;
                case SDL_CONTROLLER_BUTTON_DPAD_RIGHT:    handleKeyOrButton(ACT_RIGHT); break;
                case SDL_CONTROLLER_BUTTON_DPAD_UP:       handleKeyOrButton(ACT_UP); break;
                case SDL_CONTROLLER_BUTTON_DPAD_DOWN:     handleKeyOrButton(ACT_DOWN); break;
#ifdef __SWITCH__
                // devkitPro Switch SDL2 maps libnx b0(A)->BUTTON_B, b1(B)->BUTTON_A, b2(X)->BUTTON_Y, b3(Y)->BUTTON_X
                case SDL_CONTROLLER_BUTTON_B:             handleKeyOrButton(ACT_SELECT); break;
                case SDL_CONTROLLER_BUTTON_Y:             handleKeyOrButton(ACT_PLAY); break;
                case SDL_CONTROLLER_BUTTON_A:             handleKeyOrButton(ACT_PASS); break;
                case SDL_CONTROLLER_BUTTON_X:             handleKeyOrButton(ACT_HINT); break;
#else
                case SDL_CONTROLLER_BUTTON_A:             handleKeyOrButton(ACT_SELECT); break;
                case SDL_CONTROLLER_BUTTON_X:             handleKeyOrButton(ACT_PLAY); break;
                case SDL_CONTROLLER_BUTTON_B:             handleKeyOrButton(ACT_PASS); break;
                case SDL_CONTROLLER_BUTTON_Y:             handleKeyOrButton(ACT_HINT); break;
#endif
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
                    }
                }
            }
            break;
        }
        case SDL_CONTROLLERDEVICEADDED:
            if (!controller_ && SDL_IsGameController(ev.cdevice.which)) {
                controller_ = SDL_GameControllerOpen(ev.cdevice.which);
            }
            break;
        case SDL_CONTROLLERDEVICEREMOVED:
            if (controller_ && SDL_JoystickInstanceID(SDL_GameControllerGetJoystick(controller_)) == ev.cdevice.which) {
                SDL_GameControllerClose(controller_);
                controller_ = nullptr;
                stickDirX_ = 0;
                stickDirY_ = 0;
                for (int i = 0; i < SDL_NumJoysticks(); ++i) {
                    if (SDL_IsGameController(i)) {
                        controller_ = SDL_GameControllerOpen(i);
                        if (controller_) break;
                    }
                }
            }
            break;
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
            Phase prevPh = engine_.phase();
            int actingSeat = engine_.currentTurn();
            engine_.stepCpuTurn();
            if (engine_.lastPlayWasBomb()) {
                audio_.playSfx(SfxId::Bomb);
                bombFlashText_ = comboDisplayNameTr(engine_.lastCombo());
                bombFlashTimer_ = 1.1f;
            } else if (engine_.seatAction(actingSeat) == SeatAction::Played) {
                audio_.playSfx(SfxId::CardPlay);
            } else if (engine_.seatAction(actingSeat) == SeatAction::Passed) {
                audio_.playSfx(SfxId::Pass);
            }
            if (prevPh != engine_.phase() && (engine_.phase() == Phase::RoundOver || engine_.phase() == Phase::MatchOver)) {
                modalFocusIdx_ = 0;
                audio_.playSfx(engine_.lastSummary().winningTeam == 0 ? SfxId::RoundWin : SfxId::RoundLose);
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

void GuandanApp::drawCoinToken(const SDL_Rect& r, BtnStyle style, bool enabled, bool highlighted, bool pressed) {
    SDL_Texture* tex = (!enabled && texCoinGrey_) ? texCoinGrey_ : texCoinIron_;
    if (enabled) {
        switch (style) {
            case BtnStyle::Emerald: if (texCoinEmerald_) tex = texCoinEmerald_; break;
            case BtnStyle::Indigo:  if (texCoinIndigo_)  tex = texCoinIndigo_;  break;
            case BtnStyle::Amber:   if (texCoinAmber_)   tex = texCoinAmber_;   break;
            case BtnStyle::Crimson: if (texCoinCrimson_) tex = texCoinCrimson_; break;
            case BtnStyle::Iron:
            default:                tex = texCoinIron_; break;
        }
    }
    if (!tex) {
        SDL_Color bg{ 42, 38, 34, 235 };
        SDL_Color bd = highlighted ? SDL_Color{ 246, 204, 88, 255 } : SDL_Color{ 158, 134, 88, 235 };
        drawTexturedPanel(r, bg, bd, highlighted ? 3 : 2);
        return;
    }

    int py = pressed ? 2 : 0;
    SDL_Rect dst{ r.x, r.y + py, r.w, r.h };

    // Soft circular shadow (tighter when pressed)
    SDL_Rect sh{ r.x + (pressed ? 1 : 3), r.y + (pressed ? 2 : 4), r.w, r.h };
    SDL_SetTextureColorMod(tex, 0, 0, 0);
    SDL_SetTextureAlphaMod(tex, enabled ? 145 : 85);
    SDL_RenderCopy(renderer_, tex, nullptr, &sh);

    // Warm golden halo ring when highlighted/selected
    if (highlighted && enabled) {
        SDL_Rect glow{ dst.x - 5, dst.y - 5, dst.w + 10, dst.h + 10 };
        SDL_SetTextureColorMod(tex, 255, 214, 92);
        SDL_SetTextureAlphaMod(tex, 195);
        SDL_RenderCopy(renderer_, tex, nullptr, &glow);
    }

    if (enabled) {
        Uint8 mod = pressed ? 215 : 255;
        SDL_SetTextureColorMod(tex, mod, mod, mod);
        SDL_SetTextureAlphaMod(tex, 255);
    } else {
        SDL_SetTextureColorMod(tex, 185, 185, 185);
        SDL_SetTextureAlphaMod(tex, 215);
    }
    SDL_RenderCopy(renderer_, tex, nullptr, &dst);
    SDL_SetTextureColorMod(tex, 255, 255, 255);
    SDL_SetTextureAlphaMod(tex, 255);
}

void GuandanApp::drawButton(const UiButton& b) {
    bool pressed = (b.enabled && pressedBtnId_ != 0 && pressedBtnId_ == b.id);
    drawCoinToken(b.rect, b.style, b.enabled, b.highlighted, pressed);
    SDL_Color tc = b.enabled ? b.text : SDL_Color{ 140, 134, 126, 200 };
    SDL_Color shCol{ 10, 8, 6, 225 };
    int py = pressed ? 2 : 0;
    int cx = b.rect.x + b.rect.w / 2;
    if (b.sublabel.empty()) {
        int fsz = (b.rect.h <= 50) ? 22 : (b.rect.h <= 66 ? 26 : 30);
        int ty = b.rect.y + py + (b.rect.h - fsz) / 2 - 1;
        font_.drawText(b.label, cx + 1, ty + 1, fsz, shCol, TextAlign::Center);
        font_.drawText(b.label, cx, ty, fsz, tc, TextAlign::Center);
    } else {
        int mainSz = (b.rect.h >= 120) ? 34 : (b.rect.h >= 100 ? 22 : (b.rect.h >= 72 ? 26 : 21));
        int maxLabelW = std::max(36, b.rect.w - 24);
        while (mainSz > 14 && font_.measureText(b.label, mainSz) > maxLabelW) --mainSz;
        int subSz  = (b.rect.h >= 120) ? 19 : (b.rect.h >= 72 ? 15 : 13);
        int topY   = b.rect.y + py + b.rect.h / 2 - mainSz + (b.rect.h >= 120 ? 4 : (b.rect.h < 72 ? 3 : 0));
        int botY   = b.rect.y + py + b.rect.h / 2 + (b.rect.h >= 120 ? 10 : (b.rect.h < 72 ? 8 : 6));
        font_.drawText(b.label, cx + 1, topY + 1, mainSz, shCol, TextAlign::Center);
        font_.drawText(b.label, cx, topY, mainSz, tc, TextAlign::Center);
        SDL_Color sc = b.enabled ? SDL_Color{ 236, 224, 194, 240 } : SDL_Color{ 138, 132, 124, 195 };
        font_.drawText(b.sublabel, cx + 1, botY + 1, subSz, shCol, TextAlign::Center);
        font_.drawText(b.sublabel, cx, botY, subSz, sc, TextAlign::Center);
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

    // Vintage card base already has its own distressed letterpress border (no extra inner rect needed)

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

    // Wax-seal style badges for Wild (逢人配) and Trump (主) placed on visible left strip below rank+suit
    if (wild) {
        int bsz = mini ? 18 : 22;
        SDL_Rect badge{ x + 7, y + (mini ? 46 : 64), bsz, bsz };
        drawRoundedBox(badge, { 168, 34, 28, 255 }, { 244, 202, 92, 255 }, 1);
        font_.drawText(tr("配", "W"), badge.x + badge.w / 2, badge.y + 1, mini ? 12 : 15, { 255, 244, 204, 255 }, TextAlign::Center);
    } else if (trump && !mini) {
        SDL_Rect badge{ x + 7, y + 64, 21, 21 };
        drawRoundedBox(badge, { 36, 62, 118, 255 }, { 196, 210, 238, 255 }, 1);
        font_.drawText(tr("主", "T"), badge.x + badge.w / 2, badge.y + 1, 14, { 246, 248, 255, 255 }, TextAlign::Center);
    }
}

void GuandanApp::updateViewportMetrics() {
    if (!renderer_) return;
    int outW = LOGICAL_W, outH = LOGICAL_H;
    SDL_GetRendererOutputSize(renderer_, &outW, &outH);
    if (outW <= 0 || outH <= 0) return;

    float scale = std::min(static_cast<float>(outW) / LOGICAL_W, static_cast<float>(outH) / LOGICAL_H);
    if (scale <= 0.0f) scale = 1.0f;
    int newW = std::max(LOGICAL_W, static_cast<int>(std::lround(outW / scale)));
    int newH = std::max(LOGICAL_H, static_cast<int>(std::lround(outH / scale)));

    viewScale_ = scale;
    SDL_RenderSetViewport(renderer_, nullptr);
    SDL_RenderSetScale(renderer_, scale, scale);
    if (newW != viewW_ || newH != viewH_) {
        viewW_ = newW;
        viewH_ = newH;
        rebuildButtons();
    }
}

void GuandanApp::drawCoverBackground(SDL_Texture* tex) {
    if (!tex) return;
    int tw = 0, th = 0;
    SDL_QueryTexture(tex, nullptr, nullptr, &tw, &th);
    if (tw <= 0 || th <= 0) return;
    float s = std::max(static_cast<float>(viewW_) / tw, static_cast<float>(viewH_) / th);
    int dw = static_cast<int>(std::ceil(tw * s));
    int dh = static_cast<int>(std::ceil(th * s));
    SDL_Rect dst{ (viewW_ - dw) / 2, (viewH_ - dh) / 2, dw, dh };
    SDL_RenderCopy(renderer_, tex, nullptr, &dst);
}

void GuandanApp::renderTitleScreen() {
    int ox = (viewW_ - LOGICAL_W) / 2;
    int oy = (viewH_ - LOGICAL_H) / 2;
    int cx = viewW_ / 2;

    // Dark candlelit hand-drawn tavern background (aspect-cover fill, zero distortion/black bars)
    SDL_SetRenderDrawColor(renderer_, 14, 16, 15, 255);
    SDL_RenderClear(renderer_);
    if (texBgTitle_) {
        drawCoverBackground(texBgTitle_);
    } else {
        drawRoundedBox({ 24, 24, viewW_ - 48, viewH_ - 48 }, { 20, 26, 24, 255 }, { 184, 148, 72, 255 }, 3);
    }

    // Bespoke brushed-ink (ZH) or carved-woodblock (EN) title logo
    SDL_Texture* titleTex = isEn() ? texTitleEn_ : texTitleZh_;
    if (titleTex) {
        int tw = 0, th = 0;
        SDL_QueryTexture(titleTex, nullptr, nullptr, &tw, &th);
        if (tw > 0 && th > 0) {
            int dstH = isEn() ? 88 : 118;
            int dstW = static_cast<int>(tw * (static_cast<float>(dstH) / th));
            int dstX = (viewW_ - dstW) / 2;
            int dstY = oy + (isEn() ? 66 : 48);
            SDL_Rect sh{ dstX + 4, dstY + 5, dstW, dstH };
            SDL_SetTextureColorMod(titleTex, 0, 0, 0);
            SDL_SetTextureAlphaMod(titleTex, 165);
            SDL_RenderCopy(renderer_, titleTex, nullptr, &sh);
            SDL_SetTextureColorMod(titleTex, 255, 255, 255);
            SDL_SetTextureAlphaMod(titleTex, 255);
            SDL_Rect dst{ dstX, dstY, dstW, dstH };
            SDL_RenderCopy(renderer_, titleTex, nullptr, &dst);
        }
    } else {
        const char* titleStr = tr("掼 蛋", "GUANDAN");
        int titleSz = isEn() ? 66 : 74;
        font_.drawText(titleStr, cx + 3, oy + 55, titleSz, { 12, 8, 4, 230 }, TextAlign::Center);
        font_.drawText(titleStr, cx, oy + 52, titleSz, { 246, 208, 108, 255 }, TextAlign::Center);
    }

    const char* subStr = globalDanLM().isLoaded()
        ? tr("两副牌 2v2 离线单机  ·  DanLM V1 强化学习已就绪", "2-Deck 2v2 Offline  ·  DanLM V1 RL Ready")
        : tr("两副牌 2v2 离线单机版", "2-Deck 2v2 Offline Card Game");
    font_.drawText(subStr, cx + 2, oy + 179, 19, { 10, 8, 6, 225 }, TextAlign::Center);
    font_.drawText(subStr, cx, oy + 178, 19, { 226, 218, 194, 255 }, TextAlign::Center);

    // Dynamic 1-line description of the selected difficulty right below Row 1
    bool rlOk = globalDanLM().isLoaded();
    const char* diffDesc = "";
    switch (titleDiffIdx_) {
        case 0: diffDesc = tr("简单 AI：基础规则出牌，节奏轻松，适合新手熟悉掼蛋玩法。",
                              "Easy AI: Casual heuristic play — relaxed pace for learning Guandan."); break;
        case 1: diffDesc = tr("普通 AI：进阶拆牌与队友配合，懂得保留炸弹与控制牌权。",
                              "Normal AI: Club-level heuristics with teamwork and bomb control."); break;
        case 2: diffDesc = rlOk
            ? tr("RL 精英：离线 DanLM V1 强化学习神经网络（Top-3 采样），牌风多变强劲。",
                 "RL Elite: Offline DanLM V1 neural RL (top-3 sampling) — strong & varied.")
            : tr("RL 精英：当前未加载模型，使用进阶规则兜底。",
                 "RL Elite: Model not loaded — using heuristic fallback."); break;
        case 3:
        default: diffDesc = rlOk
            ? tr("RL 大师 ★：离线 DanLM V1 最强贪心策略（Botzone #1 实力），全力对弈。",
                 "RL Master ★: Offline DanLM V1 greedy argmax (Botzone #1 strength).")
            : tr("RL 大师 ★：当前未加载模型，使用进阶规则兜底。",
                 "RL Master ★: Model not loaded — using heuristic fallback."); break;
    }
    font_.drawText(diffDesc, cx + 1, oy + 349, 18, { 10, 8, 6, 225 }, TextAlign::Center);
    font_.drawText(diffDesc, cx, oy + 348, 18, { 244, 224, 168, 255 }, TextAlign::Center);

    for (const auto& b : buttons_) {
        if (showRulesModal_ && b.rect.y == oy + 550) continue; // drawn inside modal
        drawButton(b);
    }

#ifndef GUANDAN_VERSION
#define GUANDAN_VERSION "3.22"
#endif
    static const char* const kFooterVer = "v" GUANDAN_VERSION "  ·  Switch / Android / Windows / Linux  ·  DanLM V1 RL";
    font_.drawText(kFooterVer, cx + 1, oy + 647, 16, { 8, 6, 4, 210 }, TextAlign::Center);
    font_.drawText(kFooterVer, cx, oy + 646, 16, { 188, 178, 154, 255 }, TextAlign::Center);

    // Centered Quick-Rules Dialog Popup (dark hand-drawn weathered panel, zero overflow in EN & ZH)
    if (showRulesModal_) {
        SDL_SetRenderDrawColor(renderer_, 6, 5, 4, 185);
        SDL_Rect full{ 0, 0, viewW_, viewH_ };
        SDL_RenderFillRect(renderer_, &full);

        SDL_Rect modal{ ox + 150, oy + 96, 980, 528 };
        drawTexturedPanel(modal, { 22, 20, 18, 250 }, { 216, 174, 82, 255 }, 3);

        font_.drawText(tr("掼蛋 · 快速规则指南", "Guandan · Quick Rules"),
                       cx + 2, oy + 122, 30, { 10, 8, 4, 230 }, TextAlign::Center);
        font_.drawText(tr("掼蛋 · 快速规则指南", "Guandan · Quick Rules"),
                       cx, oy + 120, 30, { 246, 210, 108, 255 }, TextAlign::Center);

        int lx = ox + 186;
        SDL_Color hdrCol{ 244, 204, 102, 255 };
        SDL_Color bodyCol{ 232, 224, 206, 255 };
        SDL_Color tipCol{ 178, 222, 186, 255 };
        if (isEn()) {
            font_.drawText("1. Goal & Winning", lx, oy + 174, 19, hdrCol);
            font_.drawText("   2v2 (You + North vs East + West), 2 decks (108 cards), counter-clockwise.", lx, oy + 200, 16, bodyCol);
            font_.drawText("   1st player out wins the round: +3 Lv (1st&2nd), +2 Lv (1st&3rd), +1 Lv (1st&4th).", lx, oy + 224, 16, bodyCol);
            font_.drawText("   Climb from 2 to A. Win while actively on Level A (partner not 4th) to win the match.", lx, oy + 248, 16, bodyCol);

            font_.drawText("2. Combos, Bombs & Wild Cards", lx, oy + 286, 19, hdrCol);
            font_.drawText("   Normal: Single, Pair, Triple, Full House, 5-Straight, 3-Pairs, Steel Plate (2 Triples).", lx, oy + 312, 16, bodyCol);
            font_.drawText("   Bombs: 4-Joker > 6-to-10 Bomb > Straight Flush > 5-Bomb > 4-Bomb > Normal.", lx, oy + 336, 16, bodyCol);
            font_.drawText("   Active level rank (T) beats Ace; its two Hearts (W) are Wild (cannot replace Jokers).", lx, oy + 360, 16, bodyCol);

            font_.drawText("3. First Lead, Tribute & Controls", lx, oy + 398, 19, hdrCol);
            font_.drawText("   Round 1 leads randomly. Round 2+: loser(s) tribute highest card & lead first.", lx, oy + 424, 16, bodyCol);
            font_.drawText("   Losers holding both Big Jokers resist tribute (1st place leads). Free Lead on partner out.", lx, oy + 448, 16, bodyCol);
            font_.drawText("   Touch/Mouse: tap or drag cards. Switch: D-Pad/Stick + A(Sel) X(Play) B(Pass) Y(Hint).", lx, oy + 486, 16, tipCol);
        } else {
            font_.drawText("1. 目标与胜负规则", lx, oy + 174, 19, hdrCol);
            font_.drawText("   2v2 组队（你+北 vs 东+西），两副牌 108 张，逆时针轮流出牌。", lx, oy + 200, 16, bodyCol);
            font_.drawText("   头游方赢单局：双下 +3 级、单下 +2 级、末游拖后 +1 级（从 2 打到 A）。", lx, oy + 224, 16, bodyCol);
            font_.drawText("   打 A 局拿到头游且队友不是末游，即「过 A」赢得整场胜利。", lx, oy + 248, 16, bodyCol);

            font_.drawText("2. 牌型、炸弹与逢人配", lx, oy + 286, 19, hdrCol);
            font_.drawText("   普通牌型：单张、对子、三张、三带二、5 张顺子、三连对、钢板（二连三）。", lx, oy + 312, 16, bodyCol);
            font_.drawText("   炸弹大小：天王炸(4王) > 6~10 炸 > 同花顺 > 5 炸 > 4 炸 > 普通牌型。", lx, oy + 336, 16, bodyCol);
            font_.drawText("   当前级数为主牌(主，大于 A)，其中两张红桃级牌为「逢人配」(配，可任意配非王牌)。", lx, oy + 360, 16, bodyCol);

            font_.drawText("3. 先出、进贡与操作", lx, oy + 398, 19, hdrCol);
            font_.drawText("   第 1 局随机先出；第 2 局起败方进贡最大非配牌并由进贡方先出，赢家还 ≤10 牌。", lx, oy + 424, 16, bodyCol);
            font_.drawText("   败方持有双大王可「抗贡」（头游先出）；队友出完且无人压牌时「借风」自由领出。", lx, oy + 448, 16, bodyCol);
            font_.drawText("   触屏/鼠标点击或滑动选牌；Switch 手柄方向键/摇杆选牌，A选 X出 B过 Y提示 L理牌。", lx, oy + 486, 16, tipCol);
        }

        for (const auto& b : buttons_) {
            if (b.rect.y == oy + 550) drawButton(b);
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
            SDL_SetTextureAlphaMod(av, 220);
            SDL_RenderCopy(renderer_, av, nullptr, &glow);
        }
        SDL_SetTextureColorMod(av, 255, 255, 255);
        SDL_SetTextureAlphaMod(av, 255);
        SDL_Rect dst{ ax, ay, sz, sz };
        SDL_RenderCopy(renderer_, av, nullptr, &dst);
    };

    auto drawCountCoin = [&](int cx, int cy) {
        SDL_Rect cr{ cx - 19, cy - 19, 38, 38 };
        BtnStyle st = (rank > 0) ? BtnStyle::Amber : (rem <= 5 ? BtnStyle::Crimson : BtnStyle::Iron);
        drawCoinToken(cr, st, true, active || rem <= 5);
        std::string txt = (rank > 0) ? ("#" + std::to_string(rank)) : std::to_string(rem);
        font_.drawText(txt, cx + 1, cy - 9, 17, { 10, 8, 6, 225 }, TextAlign::Center);
        font_.drawText(txt, cx, cy - 10, 17, { 255, 244, 212, 255 }, TextAlign::Center);
    };

    auto drawMiniDeck = [&](int dx, int dy, int count) {
        if (!texCardBack_ || count <= 0) return;
        int show = std::min(3, count);
        for (int i = 0; i < show; ++i) {
            SDL_Rect cr{ dx + i * 5, dy + i * 2, 28, 36 };
            SDL_RenderCopy(renderer_, texCardBack_, nullptr, &cr);
        }
    };

    int ox = (viewW_ - LOGICAL_W) / 2;
    int extraY = viewH_ - LOGICAL_H;

    if (seat == 2) {
        // North (Ally): centered top
        drawAvatar(texAvatarAlly_, ox + 548, 12, 66);
        drawCountCoin(ox + 612, 68);
        font_.drawText(seatNameTr(seat), ox + 634, 21, 19, { 10, 8, 6, 225 });
        font_.drawText(seatNameTr(seat), ox + 633, 20, 19, { 248, 240, 218, 255 });
        const char* sub = (rank > 0) ? finishTitleTr(rank) : (active ? tr("出牌中...", "Thinking...") : tr("队友", "Ally"));
        font_.drawText(sub, ox + 634, 46, 15, { 10, 8, 6, 220 });
        font_.drawText(sub, ox + 633, 45, 15, active ? SDL_Color{ 252, 218, 102, 255 } : SDL_Color{ 188, 214, 236, 255 });
        if (rank == 0) {
            int nameW = font_.measureText(seatNameTr(seat), 19);
            drawMiniDeck(ox + 633 + std::max(104, nameW + 14), 20, rem);
        }
    } else {
        // West (seat 3) & East (seat 1): pinned to left/right edges, centered in upper-middle table
        bool isWest = (seat == 3);
        int cx = isWest ? 84 : (viewW_ - 84);
        int py = 180 + extraY / 3;
        drawAvatar(isWest ? texAvatarWest_ : texAvatarEast_, cx - 40, py, 80);
        drawCountCoin(isWest ? (cx + 32) : (cx - 32), py + 72);

        font_.drawText(seatNameTr(seat), cx + 1, py + 91, 18, { 10, 8, 6, 225 }, TextAlign::Center);
        font_.drawText(seatNameTr(seat), cx, py + 90, 18, active ? SDL_Color{ 252, 218, 102, 255 } : SDL_Color{ 246, 236, 214, 255 }, TextAlign::Center);
        if (rank > 0) {
            font_.drawText(finishTitleTr(rank), cx, py + 114, 17, { 252, 214, 88, 255 }, TextAlign::Center);
        } else {
            drawMiniDeck(cx - 18, py + 118, rem);
        }
    }
}

void GuandanApp::renderSeatPlay(int seat) {
    SeatAction act = engine_.seatAction(seat);
    if (act == SeatAction::None) return;

    int ox = (viewW_ - LOGICAL_W) / 2;
    int extraY = viewH_ - LOGICAL_H;
    int cx = viewW_ / 2, cy = 288 + extraY / 2;
    if (seat == 0) { cx = viewW_ / 2; cy = 304 + static_cast<int>(std::lround(extraY * 0.50f)); }
    else if (seat == 2) { cx = viewW_ / 2; cy = 136 + extraY / 6; }
    else if (seat == 3) { cx = 296 + ox / 2; cy = 232 + extraY / 3; }
    else if (seat == 1) { cx = viewW_ - 296 - ox / 2; cy = 232 + extraY / 3; }

    if (act == SeatAction::Passed) {
        // Hand-stamped circular Pass coin (NO rectangle!)
        SDL_Rect cr{ cx - 26, cy - 26, 52, 52 };
        drawCoinToken(cr, BtnStyle::Iron, true, false);
        font_.drawText(tr("过", "✕"), cx + 1, cy - 11, 21, { 10, 8, 6, 225 }, TextAlign::Center);
        font_.drawText(tr("过", "✕"), cx, cy - 12, 21, { 226, 216, 196, 255 }, TextAlign::Center);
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

    int ox = (viewW_ - LOGICAL_W) / 2;
    int oy = (viewH_ - LOGICAL_H) / 2;
    int cx = viewW_ / 2;

    SDL_SetRenderDrawColor(renderer_, 6, 5, 4, 175);
    SDL_Rect full{ 0, 0, viewW_, viewH_ };
    SDL_RenderFillRect(renderer_, &full);

    SDL_Rect modal{ ox + 270, oy + 175, 740, 360 };
    drawTexturedPanel(modal, { 24, 22, 18, 250 }, { 226, 184, 86, 255 }, 3);

    const auto& sum = engine_.lastSummary();
    int maxTxtW = modal.w - 48;
    int hdrSz = 34;
    while (hdrSz > 18 && font_.measureText(sum.headline, hdrSz) > maxTxtW) hdrSz -= 2;
    int detSz = 21;
    while (detSz > 14 && font_.measureText(sum.detail, detSz) > maxTxtW) detSz -= 1;
    font_.drawText(sum.headline, cx + 2, oy + 208 + (34 - hdrSz) / 2, hdrSz, { 10, 8, 4, 230 }, TextAlign::Center);
    font_.drawText(sum.headline, cx, oy + 206 + (34 - hdrSz) / 2, hdrSz, { 250, 214, 102, 255 }, TextAlign::Center);
    font_.drawText(sum.detail, cx, oy + 260, detSz, { 234, 226, 208, 255 }, TextAlign::Center);

    for (int i = 0; i < 4; ++i) {
        int s = sum.finishOrder[i];
        std::string line = std::string(finishTitleTr(i + 1)) + " :  " + seatNameTr(s) +
                           (GameEngine::teamOf(s) == 0 ? tr("  [我方]", "  [Your Team]") : tr("  [对方]", "  [Opponents]"));
        SDL_Color col = (GameEngine::teamOf(s) == 0) ? SDL_Color{ 164, 228, 184, 255 } : SDL_Color{ 242, 166, 158, 255 };
        font_.drawText(line, cx, oy + 306 + i * 30, 20, col, TextAlign::Center);
    }

    for (const auto& b : buttons_) {
        if (b.id == BTN_NEXT_ROUND || b.id == BTN_NEW_MATCH || b.id == BTN_MENU) {
            drawButton(b);
        }
    }
}

void GuandanApp::renderTable() {
    int cx = viewW_ / 2;
    int extraY = viewH_ - LOGICAL_H;

    // Fullscreen hand-drawn tabletop (aspect-cover fill, zero distortion/black bars)
    SDL_SetRenderDrawColor(renderer_, 16, 18, 18, 255);
    SDL_RenderClear(renderer_);
    if (texBgTable_) {
        drawCoverBackground(texBgTable_);
    } else {
        drawRoundedBox({ 12, 12, viewW_ - 24, viewH_ - 24 }, { 22, 28, 26, 255 }, { 154, 128, 72, 200 }, 2);
    }

    // Top-Left: 2 circular Team Level coins + subtle floating round/wild indicator (NO rectangles!)
    bool team0Atk = (engine_.attackingTeam() == 0);
    drawCoinToken({ 18, 10, 52, 52 }, team0Atk ? BtnStyle::Indigo : BtnStyle::Iron, true, team0Atk);
    font_.drawText(rankNameTr(engine_.teamLevel(0)), 44, 20, 22, { 252, 244, 222, 255 }, TextAlign::Center);
    font_.drawText(tr("我", "US"), 44, 44, 11, { 216, 226, 242, 235 }, TextAlign::Center);

    drawCoinToken({ 78, 10, 52, 52 }, !team0Atk ? BtnStyle::Crimson : BtnStyle::Iron, true, !team0Atk);
    font_.drawText(rankNameTr(engine_.teamLevel(1)), 104, 20, 22, { 252, 244, 222, 255 }, TextAlign::Center);
    font_.drawText(tr("敌", "OPP"), 104, 44, 11, { 244, 212, 208, 235 }, TextAlign::Center);

    std::string meta = isEn()
        ? ("R" + std::to_string(engine_.roundNumber()) + " · ♥" + rankNameTr(engine_.activeLevelRank()))
        : ("第" + std::to_string(engine_.roundNumber()) + "局 · ♥" + rankName(engine_.activeLevelRank()));
    font_.drawText(meta, 145, 27, 19, { 10, 8, 6, 230 });
    font_.drawText(meta, 144, 26, 19, { 248, 222, 134, 255 });

    // Floating status text directly on the felt (NO rectangular box; hidden while bomb splash is shown)
    if (!engine_.statusBanner().empty() && bombFlashTimer_ <= 0.0f) {
        font_.drawText(engine_.statusBanner(), cx + 1, 217 + extraY / 3, 18, { 10, 8, 6, 230 }, TextAlign::Center);
        font_.drawText(engine_.statusBanner(), cx, 216 + extraY / 3, 18, { 242, 234, 208, 255 }, TextAlign::Center);
    }

    // Other seats + played cards
    renderSeatPanel(2);
    renderSeatPanel(3);
    renderSeatPanel(1);
    for (int s = 0; s < 4; ++s) renderSeatPlay(s);

    // Circular action & merged count/sort coins (all rendered via buttons_!)
    for (const auto& b : buttons_) {
        if (engine_.phase() != Phase::RoundOver && engine_.phase() != Phase::MatchOver) {
            drawButton(b);
        }
    }

    // Human hand
    renderHumanHand();

    // Bomb callout flash (floating crimson wax-seal emblem, NO rectangle!)
    if (bombFlashTimer_ > 0.0f) {
        int by = 186 + extraY / 3;
        drawCoinToken({ cx - 60, by, 120, 120 }, BtnStyle::Crimson, true, true);
        int bsz = 28;
        while (bsz > 13 && font_.measureText(bombFlashText_, bsz) > 96) --bsz;
        int bty = by + (120 - bsz) / 2 - 2;
        font_.drawText(bombFlashText_, cx + 2, bty + 2, bsz, { 16, 6, 4, 235 }, TextAlign::Center);
        font_.drawText(bombFlashText_, cx, bty, bsz, { 255, 232, 128, 255 }, TextAlign::Center);
    }

    // Toast notification (subtle floating text with dark shadow, cleanly offset below bomb flash when active)
    if (toastTimer_ > 0.0f && !toastMsg_.empty()) {
        int toastY = (bombFlashTimer_ > 0.0f) ? (316 + extraY / 3) : (242 + extraY / 3);
        font_.drawText(toastMsg_, cx + 2, toastY + 1, 19, { 10, 8, 6, 240 }, TextAlign::Center);
        font_.drawText(toastMsg_, cx, toastY, 19, { 255, 228, 134, 255 }, TextAlign::Center);
    }

    renderOverlay();
}

void GuandanApp::render() {
    updateViewportMetrics();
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
    int capW = LOGICAL_W, capH = LOGICAL_H;
    SDL_GetRendererOutputSize(renderer_, &capW, &capH);
    SDL_Surface* surf = SDL_CreateRGBSurfaceWithFormat(0, capW, capH, 32, SDL_PIXELFORMAT_ARGB8888);
    if (surf) {
        SDL_RenderReadPixels(renderer_, nullptr, SDL_PIXELFORMAT_ARGB8888, surf->pixels, surf->pitch);
        SDL_SaveBMP(surf, bmpPath.c_str());
        SDL_FreeSurface(surf);
    }
}

} // namespace gd
