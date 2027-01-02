#pragma once

#include "audio.h"
#include "engine.h"
#include "font.h"
#include "i18n.h"
#include <SDL.h>
#include <array>
#include <deque>
#include <string>
#include <vector>

namespace sgs {

struct UiRect {
    int x = 0, y = 0, w = 0, h = 0;
    bool contains(int px, int py) const {
        return px >= x && px < x + w && py >= y && py < y + h;
    }
    bool operator==(const UiRect& o) const {
        return x == o.x && y == o.y && w == o.w && h == o.h;
    }
};

enum class HintKind : uint8_t {
    None = 0,
    Card,    // Concrete card instance (hand, last played, grace, equip, judge) or card-kind keyword
    Skill,   // General/skill keyword (seat name/skill, active skill button, text keyword)
    Status   // Status/rule keyword (e.g. 【翻面】 / Face-Down)
};

struct PopupHint {
    HintKind kind = HintKind::None;
    int id = -1;                // CardKind (Card), GeneralId or ActiveSkillId (Skill), status id (Status)
    bool hasCard = false;       // true when inspecting a concrete card instance (shows suit + rank)
    bool isActiveSkill = false; // true when Skill id is ActiveSkillId rather than GeneralId
    bool underline = false;     // true for inline text/chip keywords, false for full physical cards
    Card card{};
    UiRect anchor{};

    static PopupHint makeCardInstance(const Card& c, UiRect a, bool ul = false) {
        PopupHint h;
        h.kind = HintKind::Card;
        h.id = static_cast<int>(c.kind);
        h.hasCard = true;
        h.underline = ul;
        h.card = c;
        h.anchor = a;
        return h;
    }
    static PopupHint makeCardKeyword(CardKind k, UiRect a, bool ul = true) {
        PopupHint h;
        h.kind = HintKind::Card;
        h.id = static_cast<int>(k);
        h.underline = ul;
        h.anchor = a;
        return h;
    }
    static PopupHint makeSkill(GeneralId g, UiRect a, bool ul = true) {
        PopupHint h;
        h.kind = HintKind::Skill;
        h.id = static_cast<int>(g);
        h.underline = ul;
        h.anchor = a;
        return h;
    }
    static PopupHint makeActiveSkill(ActiveSkillId::Type sk, UiRect a) {
        PopupHint h;
        h.kind = HintKind::Skill;
        h.id = static_cast<int>(sk);
        h.isActiveSkill = true;
        h.anchor = a;
        return h;
    }
    static PopupHint makeStatus(int statusId, UiRect a, bool ul = true) {
        PopupHint h;
        h.kind = HintKind::Status;
        h.id = statusId;
        h.underline = ul;
        h.anchor = a;
        return h;
    }

    bool operator==(const PopupHint& o) const {
        if (kind != o.kind || id != o.id || hasCard != o.hasCard ||
            isActiveSkill != o.isActiveSkill || underline != o.underline ||
            !(anchor == o.anchor)) {
            return false;
        }
        if (hasCard) {
            return card.id == o.card.id && card.kind == o.card.kind &&
                   card.suit == o.card.suit && card.rank == o.card.rank;
        }
        return true;
    }
    bool operator!=(const PopupHint& o) const { return !(*this == o); }
};

struct SeatTextRects {
    UiRect nameRect{};
    UiRect skillRect{};
};

struct InspectChip {
    int iconKind = -1; // -1=none, 0=weapon, 1=armor, 2=-1horse, 3=+1horse
    int equipCardIdx = -1; // kEquipIdx* for selectable human equip chips
    std::string label;
    SDL_Color color{236, 224, 196, 255};
    PopupHint hint{};
};

struct ExpandableArea {
    int id = -1; // seat * 4 + slot (0=equip, 1=status)
    UiRect rect{};
    int fontSize = 13;
    std::string title;
    std::vector<InspectChip> items;
};

struct ExpandableLayout {
    struct PlacedChip {
        size_t itemIdx = 0;
        UiRect rect{};
        std::string shownText;
    };
    std::vector<PlacedChip> inlineChips;
    bool overflowed = false;
    UiRect expandBtnRect{};
    std::string expandBtnLabel;
};

struct ExpandedDrawerLayout {
    UiRect drawerRect{};
    std::vector<std::pair<size_t, UiRect>> rows;
};

struct CardPassAnim {
    bool active = false;
    int fromSeat = -1;
    int toSeat = -1; // >= 0 && !toEquip: target seat (A -> B); toEquip: self equipment area; -1: common discard area
    Card card{};
    bool hasCard = false;
    bool toEquip = false;
    bool isNullify = false;
    uint32_t startMs = 0;
    uint32_t durationMs = 850;
    uint32_t lastFrameMs = 0;
};

struct CachedPickCard {
    GeneralId id = GeneralId::LiuBei;
    UiRect cardRect{};
    UiRect skillRect{};
    std::string nameText;
    std::string skillText;
    std::vector<std::string> descLines;
    std::vector<std::pair<UiRect, PopupHint>> kwHits;
};

class GameUI {
public:
    bool init(SDL_Renderer* renderer, const std::string& assetRoot);
    void shutdown();

    void handleEvent(const SDL_Event& ev, GameEngine& eng, AudioEngine& audio);
    void handleMotion(int mx, int my, const GameEngine& eng);
    void update(uint32_t nowMs, GameEngine& eng, AudioEngine& audio);
    void render(SDL_Renderer* renderer, const GameEngine& eng);

    bool needsRedraw() const { return dirty_; }
    void markDirty() { dirty_ = true; }
    bool wantsQuit() const { return quit_; }

private:
    SDL_Texture* loadArtTexture(SDL_Renderer* renderer, const std::string& pakPath, const std::string& bmpRelPath);

    // Classical Three Kingdoms non-officeware chrome primitives
    void drawChamferedFill(SDL_Renderer* r, UiRect rc, int cut, SDL_Color fill);
    void drawChamferedBorder(SDL_Renderer* r, UiRect rc, int cut, SDL_Color col);
    void drawScrollPanel(SDL_Renderer* r, UiRect rc, SDL_Color fill, SDL_Color border, bool ornateCorners = true);
    void drawSealButton(SDL_Renderer* r, UiRect rc, const std::string& label, bool enabled, bool highlight, int fontSize = 18);
    void drawMagatamaHP(SDL_Renderer* r, int x, int y, int hp, int maxHp, bool compact);
    void drawCardFanIcon(SDL_Renderer* r, int x, int y);
    void drawEquipIcon(SDL_Renderer* r, int x, int y, int kind); // 0=weapon, 1=armor, 2=-1horse, 3=+1horse
    void drawSpeakerIcon(SDL_Renderer* r, int x, int y, bool muted, SDL_Color col);

    // Universal expandable inspectable text/chip area (inline + auto-overflow drawer + per-item hover)
    void buildSeatExpandableAreas(const GameEngine& eng, int seat, UiRect rc, std::vector<ExpandableArea>& out);
    ExpandableLayout layoutExpandableArea(const ExpandableArea& area);
    ExpandedDrawerLayout layoutExpandedDrawer(const ExpandableArea& area);
    void drawExpandableArea(SDL_Renderer* r, const ExpandableArea& area);
    void drawExpandedDrawer(SDL_Renderer* r, const ExpandableArea& area);
    bool findExpandedAreaById(const GameEngine& eng, const std::vector<UiRect>& seats, int areaId, ExpandableArea& out);

    void drawCardWidget(SDL_Renderer* r, UiRect rc, const Card& c, bool selected, bool usable, bool mini = false);
    void drawSeatPanel(SDL_Renderer* r, const GameEngine& eng, int seat, UiRect rc, bool validTarget, bool selectedTarget, bool selectedTarget2 = false);
    void drawCardPassAnim(SDL_Renderer* r, const GameEngine& eng, const std::vector<UiRect>& seats);
    void drawPopupHint(SDL_Renderer* r, const GameEngine& eng);
    std::string truncateToWidth(const std::string& utf8, int maxPx, int pixelSize);
    std::vector<std::string> wrapTextLines(const std::string& utf8, int maxPx, int pixelSize, int maxLines);
    std::string currentPromptText(const GameEngine& eng, int& outMaxW, int& outPx) const;
    bool findKeywordInText(const std::string& text, int textX, int textY, int lineH, int fontSize, int mx, int my, PopupHint& out);
    bool findKeywordInWrappedText(const std::vector<std::string>& lines, int textX, int textY, int lineH, int fontSize, int mx, int my, PopupHint& out);
    void collectKeywordsInWrappedText(const std::vector<std::string>& lines, int textX, int textY, int lineH, int fontSize, std::vector<std::pair<UiRect, PopupHint>>& out);
    void ensurePickGeneralCache(const GameEngine& eng);

    void renderTitle(SDL_Renderer* r);
    void renderPickGeneral(SDL_Renderer* r, const GameEngine& eng);
    void renderPlaying(SDL_Renderer* r, const GameEngine& eng);
    void renderLogOverlay(SDL_Renderer* r, const GameEngine& eng);
    void renderGameOver(SDL_Renderer* r, const GameEngine& eng);

    void computeSeatRects(int numPlayers, std::vector<UiRect>& out) const;
    UiRect seatRoleBadgeRect(const GameEngine& eng, int seat, UiRect rc) const;
    UiRect seatEquipRect(const GameEngine& eng, int seat, UiRect rc) const;
    SeatTextRects computeSeatTextRects(const GameEngine& eng, int seat, UiRect rc);
    void computePickGeneralRects(int count, std::vector<UiRect>& out) const;
    void computeHandRects(int count, std::vector<UiRect>& out) const;
    void computeGraceRects(int count, std::vector<UiRect>& out) const;
    void updateHover(int mx, int my, const GameEngine& eng, bool allowAutoExpand = true);
    void startCardPassAnim(uint32_t nowMs, const CardPassEvent& ev);
    void syncCardPassAnim(uint32_t nowMs, const GameEngine& eng);
    void scrollLog(int delta, int totalLines);
    void onClick(int mx, int my, GameEngine& eng, AudioEngine& audio);
    void checkGameOverSfx(GameState prevState, const GameEngine& eng, AudioEngine& audio);
    void clearSelection();
    void resetMatchUiState();

    SDL_Renderer* renderer_ = nullptr;
    std::string assetRoot_ = "assets";
    gd::FontRenderer font_;

    SDL_Texture* bgTitle_ = nullptr;
    SDL_Texture* bgTable_ = nullptr;
    std::array<SDL_Texture*, static_cast<size_t>(CardKind::COUNT)> cardArt_{};
    std::array<SDL_Texture*, static_cast<size_t>(GeneralId::COUNT)> genArt_{};
    SDL_Texture* texCardBack_ = nullptr;
    std::array<SDL_Texture*, 4> texCrest_{};
    SDL_Texture* texDrum_ = nullptr;
    SDL_Texture* texSeal_ = nullptr;

    Lang lang_ = Lang::ZH;
    bool fastMode_ = false;
    bool paused_ = false;
    bool logExpanded_ = false;
    int logScrollOffset_ = 0; // lines scrolled up from newest entry (0 = bottom/latest)
    bool muted_ = false;
    bool dirty_ = true;
    bool quit_ = false;
    uint32_t lastAiStepMs_ = 0;
    uint32_t lastNowMs_ = 0;
    uint32_t seenPassSeq_ = 0;
    bool lastStepHadAction_ = false;

    // Interactive selection, unified popup hint, role marks & card-pass animation
    std::vector<int> selectedHand_;
    ActiveSkillId::Type activeSkill_ = ActiveSkillId::None;
    int selectedTarget_ = -1;
    int selectedTarget2_ = -1;
    PopupHint popupHint_{};
    int hoveredPickIdx_ = -1;
    int expandedAreaId_ = -1;
    int lastMouseX_ = -1;
    int lastMouseY_ = -1;
    std::array<uint8_t, 8> userRoleMarks_{}; // 0=?, 1=Loyalist, 2=Rebel, 3=Renegade
    CardPassAnim cardPassAnim_{};
    std::deque<CardPassEvent> passQueue_;
    std::vector<GeneralId> cachedPickChoices_;
    Lang cachedPickLang_ = Lang::ZH;
    std::vector<CachedPickCard> cachedPickCards_;

    // Top bar button rects
    UiRect btnPause_{484, 6, 58, 28};
    UiRect btnSpeed_{548, 6, 52, 28};
    UiRect btnLang_{606, 6, 54, 28};
    UiRect btnMute_{666, 6, 52, 28};
    UiRect btnMenu_{724, 6, 68, 28};

    // Center mat & expanded history overlay rects
    UiRect lastCardRect_{198, 196, 76, 108};
    UiRect logAreaRect_{288, 166, 322, 190};
    UiRect btnExpandLog_{546, 168, 60, 22};
    UiRect logPanelRect_{92, 50, 616, 500};
    UiRect btnLogClose_{624, 60, 70, 28};
    UiRect btnLogUp_{180, 504, 120, 32};
    UiRect btnLogDown_{320, 504, 120, 32};
    UiRect btnLogBottom_{460, 504, 120, 32};
};

} // namespace sgs
