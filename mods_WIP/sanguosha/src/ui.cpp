#include "ui.h"
#ifdef __DJGPP__
#include "dos/dos_pak.h"
#endif
#include <algorithm>
#include <cctype>
#include <cmath>
#include <cstdio>
#include <cstring>

namespace sgs {

static SDL_Color kingdomColor(Kingdom k) {
    switch (k) {
        case Kingdom::Wei: return SDL_Color{38, 76, 142, 255};
        case Kingdom::Shu: return SDL_Color{154, 40, 34, 255};
        case Kingdom::Wu:  return SDL_Color{34, 112, 68, 255};
        case Kingdom::Qun: return SDL_Color{136, 102, 42, 255};
    }
    return SDL_Color{90, 90, 90, 255};
}

static SDL_Color roleColor(Role r) {
    switch (r) {
        case Role::Lord:     return SDL_Color{194, 138, 28, 255};
        case Role::Loyalist: return SDL_Color{176, 84, 28, 255};
        case Role::Rebel:    return SDL_Color{36, 124, 72, 255};
        case Role::Renegade: return SDL_Color{108, 64, 152, 255};
    }
    return SDL_Color{110, 102, 92, 255};
}

static const char* compactRoleEn(Role r) {
    switch (r) {
        case Role::Lord:     return "Lord";
        case Role::Loyalist: return "Loyal";
        case Role::Rebel:    return "Rebel";
        case Role::Renegade: return "Reneg";
    }
    return "?";
}

SDL_Texture* GameUI::loadArtTexture(SDL_Renderer* renderer, const std::string& pakPath, const std::string& bmpRelPath) {
#ifdef __DJGPP__
    (void)bmpRelPath;
    std::vector<uint8_t> blob;
    if (!gd::DosPak::instance().readEntry(pakPath, blob)) return nullptr;
    if (blob.size() < 8 || std::memcmp(blob.data(), "G565", 4) != 0) return nullptr;
    uint16_t w = static_cast<uint16_t>(blob[4] | (blob[5] << 8));
    uint16_t h = static_cast<uint16_t>(blob[6] | (blob[7] << 8));
    if (blob.size() < 8u + static_cast<size_t>(w) * h * 2u) return nullptr;
    SDL_Texture* tex = SDL_CreateTexture(renderer, SDL_PIXELFORMAT_RGB565, SDL_TEXTUREACCESS_STATIC, w, h);
    if (!tex) return nullptr;
    SDL_UpdateTexture(tex, nullptr, blob.data() + 8, w * 2);
    return tex;
#else
    (void)pakPath;
    std::string path = assetRoot_ + "/art/" + bmpRelPath;
    SDL_Surface* surf = SDL_LoadBMP(path.c_str());
    if (!surf) return nullptr;
    SDL_Texture* tex = SDL_CreateTextureFromSurface(renderer, surf);
    SDL_FreeSurface(surf);
    return tex;
#endif
}

bool GameUI::init(SDL_Renderer* renderer, const std::string& assetRoot) {
    renderer_ = renderer;
    assetRoot_ = assetRoot;
#ifdef __DJGPP__
    gd::DosPak::instance().open("ASSETS.PAK");
    font_.init(renderer, "ASSETS.PAK", "ASSETS.PAK");
#else
    font_.init(renderer,
               assetRoot + "/fonts/DejaVuSans-Bold.ttf",
               assetRoot + "/fonts/DroidSansFallbackFull.ttf");
#endif
    bgTitle_ = loadArtTexture(renderer, "art/bg_title.gimg", "bg_title.bmp");
    bgTable_ = loadArtTexture(renderer, "art/bg_table.gimg", "bg_table.bmp");

    char bufPak[64], bufBmp[64];
    for (size_t i = 0; i < cardArt_.size(); ++i) {
        std::snprintf(bufPak, sizeof(bufPak), "cards/c%02u.gimg", static_cast<unsigned>(i));
        std::snprintf(bufBmp, sizeof(bufBmp), "cards/c%02u.bmp", static_cast<unsigned>(i));
        cardArt_[i] = loadArtTexture(renderer, bufPak, bufBmp);
    }
    for (size_t i = 0; i < genArt_.size(); ++i) {
        std::snprintf(bufPak, sizeof(bufPak), "gens/g%02u.gimg", static_cast<unsigned>(i));
        std::snprintf(bufBmp, sizeof(bufBmp), "portraits/g%02u.bmp", static_cast<unsigned>(i));
        genArt_[i] = loadArtTexture(renderer, bufPak, bufBmp);
    }

    texCardBack_ = loadArtTexture(renderer, "ui/card_back.gimg", "ui/card_back.bmp");
    texCrest_[0] = loadArtTexture(renderer, "ui/crest_wei.gimg", "ui/crest_wei.bmp");
    texCrest_[1] = loadArtTexture(renderer, "ui/crest_shu.gimg", "ui/crest_shu.bmp");
    texCrest_[2] = loadArtTexture(renderer, "ui/crest_wu.gimg",  "ui/crest_wu.bmp");
    texCrest_[3] = loadArtTexture(renderer, "ui/crest_qun.gimg", "ui/crest_qun.bmp");
    texDrum_     = loadArtTexture(renderer, "ui/drum.gimg",      "ui/drum.bmp");
    texSeal_     = loadArtTexture(renderer, "ui/seal.gimg",      "ui/seal.bmp");

    dirty_ = true;
    return true;
}

void GameUI::shutdown() {
    if (bgTitle_) { SDL_DestroyTexture(bgTitle_); bgTitle_ = nullptr; }
    if (bgTable_) { SDL_DestroyTexture(bgTable_); bgTable_ = nullptr; }
    for (auto& t : cardArt_) { if (t) { SDL_DestroyTexture(t); t = nullptr; } }
    for (auto& t : genArt_)  { if (t) { SDL_DestroyTexture(t); t = nullptr; } }
    if (texCardBack_) { SDL_DestroyTexture(texCardBack_); texCardBack_ = nullptr; }
    for (auto& t : texCrest_) { if (t) { SDL_DestroyTexture(t); t = nullptr; } }
    if (texDrum_) { SDL_DestroyTexture(texDrum_); texDrum_ = nullptr; }
    if (texSeal_) { SDL_DestroyTexture(texSeal_); texSeal_ = nullptr; }
    font_.shutdown();
}

void GameUI::clearSelection() {
    selectedHand_.clear();
    activeSkill_ = ActiveSkillId::None;
    selectedTarget_ = -1;
    selectedTarget2_ = -1;
}

void GameUI::resetMatchUiState() {
    clearSelection();
    paused_ = false;
    logExpanded_ = false;
    logScrollOffset_ = 0;
    popupHint_ = PopupHint{};
    hoveredPickIdx_ = -1;
    expandedAreaId_ = -1;
    userRoleMarks_.fill(0);
    cardPassAnim_ = CardPassAnim{};
    passQueue_.clear();
    seenPassSeq_ = 0;
    lastAiStepMs_ = 0;
    lastStepHadAction_ = false;
}

std::vector<std::string> GameUI::wrapTextLines(const std::string& utf8, int maxPx, int pixelSize, int maxLines) {
    std::vector<std::string> out;
    if (utf8.empty() || maxPx <= 0 || maxLines <= 0) return out;
    size_t pos = 0;
    while (pos < utf8.size() && static_cast<int>(out.size()) < maxLines) {
        while (pos < utf8.size() && utf8[pos] == ' ') ++pos;
        if (pos >= utf8.size()) break;
        size_t end = pos;
        size_t lastSpace = std::string::npos;
        size_t cur = pos;
        while (cur < utf8.size()) {
            unsigned char ch = static_cast<unsigned char>(utf8[cur]);
            size_t step = 1;
            if ((ch & 0xE0) == 0xC0) step = 2;
            else if ((ch & 0xF0) == 0xE0) step = 3;
            else if ((ch & 0xF8) == 0xF0) step = 4;
            if (cur + step > utf8.size()) break;
            if (utf8[cur] == ' ') lastSpace = cur;
            std::string cand = utf8.substr(pos, cur + step - pos);
            if (font_.measureText(cand, pixelSize) <= maxPx) {
                end = cur + step;
                cur += step;
            } else {
                break;
            }
        }
        if (end < utf8.size() && lang_ == Lang::EN && lastSpace != std::string::npos && lastSpace > pos) {
            end = lastSpace;
        }
        if (end == pos) {
            unsigned char ch = static_cast<unsigned char>(utf8[pos]);
            size_t step = ((ch & 0xE0) == 0xC0) ? 2 : ((ch & 0xF0) == 0xE0) ? 3 : ((ch & 0xF8) == 0xF0) ? 4 : 1;
            end = std::min(utf8.size(), pos + step);
        }
        std::string line = utf8.substr(pos, end - pos);
        while (!line.empty() && line.back() == ' ') line.pop_back();
        if (static_cast<int>(out.size()) == maxLines - 1 && end < utf8.size()) {
            line = truncateToWidth(line, maxPx, pixelSize);
        }
        out.push_back(line);
        pos = end;
    }
    return out;
}

std::string GameUI::truncateToWidth(const std::string& utf8, int maxPx, int pixelSize) {
    if (maxPx <= 0 || utf8.empty()) return "";
    if (font_.measureText(utf8, pixelSize) <= maxPx) return utf8;

    const std::string ellipsis = ".";
    size_t bestLen = 0;
    size_t i = 0;
    while (i < utf8.size()) {
        unsigned char ch = static_cast<unsigned char>(utf8[i]);
        size_t step = 1;
        if ((ch & 0xE0) == 0xC0) step = 2;
        else if ((ch & 0xF0) == 0xE0) step = 3;
        else if ((ch & 0xF8) == 0xF0) step = 4;
        if (i + step > utf8.size()) break;
        std::string cand = utf8.substr(0, i + step) + ellipsis;
        if (font_.measureText(cand, pixelSize) <= maxPx) {
            bestLen = i + step;
        } else {
            break;
        }
        i += step;
    }
    return utf8.substr(0, bestLen) + ellipsis;
}

// --- Retro DOS crisp opaque chrome primitives (zero alpha-blending for fast no-JIT rendering) ---

void GameUI::drawChamferedFill(SDL_Renderer* r, UiRect rc, int /*cut*/, SDL_Color fill) {
    if (rc.w <= 0 || rc.h <= 0) return;
    SDL_SetRenderDrawBlendMode(r, SDL_BLENDMODE_NONE);
    SDL_SetRenderDrawColor(r, fill.r, fill.g, fill.b, 255);
    SDL_Rect box{rc.x, rc.y, rc.w, rc.h};
    SDL_RenderFillRect(r, &box);
}

void GameUI::drawChamferedBorder(SDL_Renderer* r, UiRect rc, int /*cut*/, SDL_Color col) {
    if (rc.w <= 1 || rc.h <= 1) return;
    SDL_SetRenderDrawBlendMode(r, SDL_BLENDMODE_NONE);
    SDL_SetRenderDrawColor(r, col.r, col.g, col.b, 255);
    SDL_Rect box{rc.x, rc.y, rc.w, rc.h};
    SDL_RenderDrawRect(r, &box);
}

void GameUI::drawScrollPanel(SDL_Renderer* r, UiRect rc, SDL_Color fill, SDL_Color border, bool ornateCorners) {
    if (rc.w <= 2 || rc.h <= 2) return;
    SDL_SetRenderDrawBlendMode(r, SDL_BLENDMODE_NONE);

    // Crisp retro DOS solid drop shadow L-strip (right + bottom only: zero interior overdraw)
    SDL_SetRenderDrawColor(r, 10, 8, 6, 255);
    SDL_Rect shRight{rc.x + rc.w, rc.y + 3, 2, rc.h};
    SDL_Rect shBot{rc.x + 2, rc.y + rc.h, rc.w, 3};
    SDL_RenderFillRect(r, &shRight);
    SDL_RenderFillRect(r, &shBot);

    // Solid opaque body
    SDL_SetRenderDrawColor(r, fill.r, fill.g, fill.b, 255);
    SDL_Rect body{rc.x, rc.y, rc.w, rc.h};
    SDL_RenderFillRect(r, &body);

    // Classic DOS 3D bevel (bright top/left inner highlight, dark bottom/right inner edge)
    Uint8 hiR = static_cast<Uint8>(std::min(255, static_cast<int>(fill.r) + 26));
    Uint8 hiG = static_cast<Uint8>(std::min(255, static_cast<int>(fill.g) + 24));
    Uint8 hiB = static_cast<Uint8>(std::min(255, static_cast<int>(fill.b) + 18));
    Uint8 loR = static_cast<Uint8>(std::max(0, static_cast<int>(fill.r) - 16));
    Uint8 loG = static_cast<Uint8>(std::max(0, static_cast<int>(fill.g) - 14));
    Uint8 loB = static_cast<Uint8>(std::max(0, static_cast<int>(fill.b) - 12));
    SDL_SetRenderDrawColor(r, hiR, hiG, hiB, 255);
    SDL_RenderDrawLine(r, rc.x + 1, rc.y + 1, rc.x + rc.w - 2, rc.y + 1);
    SDL_RenderDrawLine(r, rc.x + 1, rc.y + 1, rc.x + 1, rc.y + rc.h - 2);
    SDL_SetRenderDrawColor(r, loR, loG, loB, 255);
    SDL_RenderDrawLine(r, rc.x + 1, rc.y + rc.h - 2, rc.x + rc.w - 2, rc.y + rc.h - 2);
    SDL_RenderDrawLine(r, rc.x + rc.w - 2, rc.y + 1, rc.x + rc.w - 2, rc.y + rc.h - 2);

    // Outer bronze-gold frame
    SDL_SetRenderDrawColor(r, border.r, border.g, border.b, 255);
    SDL_RenderDrawRect(r, &body);

    // Retro corner studs
    if (ornateCorners && rc.w >= 36 && rc.h >= 28) {
        SDL_SetRenderDrawColor(r, border.r, border.g, border.b, 255);
        int x0 = rc.x + 3, y0 = rc.y + 3, x1 = rc.x + rc.w - 4, y1 = rc.y + rc.h - 4;
        SDL_RenderDrawLine(r, x0, y0, x0 + 5, y0);
        SDL_RenderDrawLine(r, x0, y0, x0, y0 + 5);
        SDL_RenderDrawLine(r, x1 - 5, y0, x1, y0);
        SDL_RenderDrawLine(r, x1, y0, x1, y0 + 5);
        SDL_RenderDrawLine(r, x0, y1, x0 + 5, y1);
        SDL_RenderDrawLine(r, x0, y1 - 5, x0, y1);
        SDL_RenderDrawLine(r, x1 - 5, y1, x1, y1);
        SDL_RenderDrawLine(r, x1, y1 - 5, x1, y1);
    }
}

void GameUI::drawSealButton(SDL_Renderer* r, UiRect rc, const std::string& label, bool enabled, bool highlight, int fontSize) {
    SDL_Color fill = !enabled ? SDL_Color{38, 35, 31, 255}
                   : highlight ? SDL_Color{146, 36, 26, 255}
                               : SDL_Color{56, 42, 30, 255};
    SDL_Color hi = !enabled ? SDL_Color{56, 52, 46, 255}
                 : highlight ? SDL_Color{196, 72, 54, 255}
                             : SDL_Color{96, 74, 52, 255};
    SDL_Color lo = !enabled ? SDL_Color{24, 22, 19, 255}
                 : highlight ? SDL_Color{88, 18, 12, 255}
                             : SDL_Color{30, 22, 15, 255};
    SDL_Color border = !enabled ? SDL_Color{82, 76, 68, 255}
                     : highlight ? SDL_Color{246, 212, 114, 255}
                                 : SDL_Color{188, 152, 88, 255};
    SDL_Color textCol = enabled ? SDL_Color{252, 242, 214, 255} : SDL_Color{122, 116, 106, 255};

    SDL_SetRenderDrawBlendMode(r, SDL_BLENDMODE_NONE);

    // Solid 2px drop-shadow L-strip (no interior overdraw)
    SDL_SetRenderDrawColor(r, 10, 8, 6, 255);
    SDL_Rect shRight{rc.x + rc.w, rc.y + 2, 2, rc.h};
    SDL_Rect shBot{rc.x + 2, rc.y + rc.h, rc.w, 2};
    SDL_RenderFillRect(r, &shRight);
    SDL_RenderFillRect(r, &shBot);

    // Solid raised DOS button face
    SDL_Rect body{rc.x, rc.y, rc.w, rc.h};
    SDL_SetRenderDrawColor(r, fill.r, fill.g, fill.b, 255);
    SDL_RenderFillRect(r, &body);

    // Crisp 3D bevel highlight (top/left) & shadow (bottom/right)
    SDL_SetRenderDrawColor(r, hi.r, hi.g, hi.b, 255);
    SDL_RenderDrawLine(r, rc.x + 1, rc.y + 1, rc.x + rc.w - 2, rc.y + 1);
    SDL_RenderDrawLine(r, rc.x + 1, rc.y + 1, rc.x + 1, rc.y + rc.h - 2);
    SDL_SetRenderDrawColor(r, lo.r, lo.g, lo.b, 255);
    SDL_RenderDrawLine(r, rc.x + 1, rc.y + rc.h - 2, rc.x + rc.w - 2, rc.y + rc.h - 2);
    SDL_RenderDrawLine(r, rc.x + rc.w - 2, rc.y + 1, rc.x + rc.w - 2, rc.y + rc.h - 2);

    // Outer border
    SDL_SetRenderDrawColor(r, border.r, border.g, border.b, 255);
    SDL_RenderDrawRect(r, &body);

    if (!label.empty()) {
        font_.drawText(label, rc.x + rc.w / 2, rc.y + (rc.h - fontSize) / 2 - 1, fontSize, textCol, gd::TextAlign::Center);
    }
}

void GameUI::drawMagatamaHP(SDL_Renderer* r, int x, int y, int hp, int maxHp, bool compact) {
    SDL_Color gemCol = (hp <= 1) ? SDL_Color{224, 58, 48, 255}
                     : (hp == 2) ? SDL_Color{236, 168, 42, 255}
                                 : SDL_Color{62, 192, 104, 255};
    SDL_Color hiCol  = (hp <= 1) ? SDL_Color{255, 148, 132, 255}
                     : (hp == 2) ? SDL_Color{255, 224, 128, 255}
                                 : SDL_Color{164, 244, 184, 255};

    auto drawGem = [&](int gx, int gy, bool filled) {
        // Sculpted Gouyu / Jade Magatama bead (10x11)
        SDL_Rect bezel{gx + 1, gy, 8, 11};
        SDL_Rect bezelH{gx, gy + 1, 10, 9};
        SDL_SetRenderDrawColor(r, 24, 18, 14, 255);
        SDL_RenderFillRect(r, &bezel);
        SDL_RenderFillRect(r, &bezelH);

        SDL_Color body = filled ? gemCol : SDL_Color{52, 46, 40, 255};
        SDL_Rect core{gx + 2, gy + 1, 6, 9};
        SDL_Rect coreH{gx + 1, gy + 2, 8, 7};
        SDL_SetRenderDrawColor(r, body.r, body.g, body.b, 255);
        SDL_RenderFillRect(r, &core);
        SDL_RenderFillRect(r, &coreH);

        if (filled) {
            // Specular jade gleam + magatama dot
            SDL_SetRenderDrawColor(r, hiCol.r, hiCol.g, hiCol.b, 255);
            SDL_Rect gleam{gx + 2, gy + 2, 3, 2};
            SDL_RenderFillRect(r, &gleam);
            SDL_SetRenderDrawColor(r, 24, 18, 14, 255);
            SDL_Rect eye{gx + 5, gy + 6, 2, 2};
            SDL_RenderFillRect(r, &eye);
        } else {
            SDL_SetRenderDrawColor(r, 82, 74, 64, 255);
            SDL_RenderDrawPoint(r, gx + 3, gy + 3);
        }
    };

    if (compact || maxHp > 5) {
        drawGem(x, y, hp > 0);
        std::string txt = std::to_string(hp) + "/" + std::to_string(maxHp);
        font_.drawText(txt, x + 13, y - 1, 13, gemCol, gd::TextAlign::Left);
        return;
    }
    for (int i = 0; i < maxHp; ++i) {
        drawGem(x + i * 12, y, i < hp);
    }
}

void GameUI::drawCardFanIcon(SDL_Renderer* r, int x, int y) {
    // Two tiny fanned parchment cards (11x12)
    SDL_Rect c1{x, y + 2, 7, 10};
    SDL_SetRenderDrawColor(r, 152, 126, 84, 255);
    SDL_RenderFillRect(r, &c1);
    SDL_SetRenderDrawColor(r, 42, 30, 18, 255);
    SDL_RenderDrawRect(r, &c1);

    SDL_Rect c2{x + 3, y, 8, 11};
    SDL_SetRenderDrawColor(r, 242, 228, 196, 255);
    SDL_RenderFillRect(r, &c2);
    SDL_SetRenderDrawColor(r, 128, 86, 42, 255);
    SDL_RenderDrawRect(r, &c2);
    SDL_SetRenderDrawColor(r, 164, 42, 34, 255);
    SDL_Rect dot{x + 5, y + 3, 4, 4};
    SDL_RenderFillRect(r, &dot);
}

void GameUI::drawEquipIcon(SDL_Renderer* r, int x, int y, int kind) {
    static const char* const kSword[12] = {
        ".........##.",
        "........#W#.",
        ".......#WS#.",
        "......#WS#..",
        ".....#WS#...",
        "..##.#WS#...",
        "..#G##S#....",
        "...#GG#.....",
        "..#R#GG#....",
        ".#R#..##....",
        ".#G#........",
        "..#.........",
    };
    static const char* const kArmor[12] = {
        "..########..",
        ".#BBBBBBBB#.",
        ".#BGGGGGGB#.",
        ".#BGGLLGGB#.",
        ".#BGGLLGGB#.",
        ".#BGGGGGGB#.",
        ".#BGDGGDGB#.",
        "..#BGGGGB#..",
        "..#BGDGDB#..",
        "...#BGGB#...",
        "....#BB#....",
        ".....##.....",
    };
    static const char* const kHorseRed[12] = {
        ".....##.....",
        "....#MR#....",
        "...#MRRR#...",
        "..#MRRWRR#..",
        ".#MRRRRRRR#.",
        ".#MRRRGGRR#.",
        ".#MRRR####..",
        ".#MRRRR#....",
        "..#MRRR#....",
        "..#MRRRR#...",
        ".#MRRRRRR#..",
        ".#########..",
    };
    static const char* const kHorseWhite[12] = {
        ".....##.....",
        "....#BW#....",
        "...#BWWW#...",
        "..#BWWKWW#..",
        ".#BWWWWWWW#.",
        ".#BWWWGGWW#.",
        ".#BWWW####..",
        ".#BWWWW#....",
        "..#BWWW#....",
        "..#BWWWW#...",
        ".#BWWWWWW#..",
        ".#########..",
    };

    const char* const* sprite = kSword;
    if (kind == 1) sprite = kArmor;
    else if (kind == 2) sprite = kHorseRed;
    else if (kind == 3) sprite = kHorseWhite;

    auto colorFor = [&](char ch) -> SDL_Color {
        if (kind == 0) {
            switch (ch) {
                case '#': return {24, 18, 12, 255};
                case 'W': return {245, 250, 255, 255};
                case 'S': return {156, 178, 198, 255};
                case 'G': return {236, 192, 82, 255};
                default:  return {196, 48, 42, 255}; // 'R'
            }
        } else if (kind == 1) {
            switch (ch) {
                case '#': return {22, 18, 12, 255};
                case 'B': return {234, 192, 84, 255};
                case 'G': return {86, 152, 92, 255};
                case 'D': return {54, 102, 62, 255};
                default:  return {246, 224, 148, 255}; // 'L'
            }
        } else if (kind == 2) {
            switch (ch) {
                case '#': return {28, 16, 12, 255};
                case 'R': return {208, 62, 44, 255};
                case 'M': return {244, 154, 62, 255};
                case 'W': return {255, 236, 180, 255};
                default:  return {236, 194, 82, 255}; // 'G'
            }
        } else {
            switch (ch) {
                case '#': return {22, 24, 30, 255};
                case 'W': return {232, 238, 246, 255};
                case 'B': return {112, 168, 224, 255};
                case 'K': return {32, 40, 56, 255};
                default:  return {236, 194, 82, 255}; // 'G'
            }
        }
    };

    for (int py = 0; py < 12; ++py) {
        const char* row = sprite[py];
        int px = 0;
        while (px < 12) {
            char ch = row[px];
            if (ch == '.') {
                ++px;
                continue;
            }
            int runEnd = px;
            while (runEnd + 1 < 12 && row[runEnd + 1] == ch) ++runEnd;
            SDL_Color c = colorFor(ch);
            SDL_SetRenderDrawColor(r, c.r, c.g, c.b, 255);
            SDL_RenderDrawLine(r, x + px, y + py, x + runEnd, y + py);
            px = runEnd + 1;
        }
    }
}

void GameUI::drawSpeakerIcon(SDL_Renderer* r, int x, int y, bool muted, SDL_Color col) {
    SDL_SetRenderDrawColor(r, col.r, col.g, col.b, 255);
    SDL_Rect base{x, y + 3, 4, 6};
    SDL_RenderFillRect(r, &base);
    SDL_RenderDrawLine(r, x + 4, y + 3, x + 7, y);
    SDL_RenderDrawLine(r, x + 4, y + 8, x + 7, y + 11);
    SDL_RenderDrawLine(r, x + 7, y, x + 7, y + 11);
    if (muted) {
        SDL_SetRenderDrawColor(r, 236, 92, 78, 255);
        SDL_RenderDrawLine(r, x + 9, y + 2, x + 14, y + 9);
        SDL_RenderDrawLine(r, x + 14, y + 2, x + 9, y + 9);
    } else {
        SDL_RenderDrawLine(r, x + 10, y + 3, x + 10, y + 8);
        SDL_RenderDrawLine(r, x + 13, y + 1, x + 13, y + 10);
    }
}

// --- Real Illustrated Tabletop Cards ---

void GameUI::drawCardWidget(SDL_Renderer* r, UiRect rc, const Card& c, bool selected, bool usable, bool mini) {
    // Non-overlapping solid drop-shadow L-strip (right + bottom only: zero interior overdraw)
    int shDx = selected ? 4 : 2;
    int shDy = selected ? 5 : 3;
    SDL_SetRenderDrawBlendMode(r, SDL_BLENDMODE_NONE);
    SDL_SetRenderDrawColor(r, 10, 8, 6, 255);
    SDL_Rect shRight{rc.x + rc.w, rc.y + shDy, shDx, rc.h};
    SDL_Rect shBot{rc.x + shDx, rc.y + rc.h, rc.w, shDy};
    SDL_RenderFillRect(r, &shRight);
    SDL_RenderFillRect(r, &shBot);

    // Parchment card body (muted when unusable, zero alpha-blend!)
    bool dimmed = (!usable && !selected);
    SDL_Color parchment = dimmed ? SDL_Color{164, 154, 138, 255} : SDL_Color{242, 231, 204, 255};
    SDL_Color outerBorder = selected ? SDL_Color{255, 218, 72, 255}
                          : dimmed ? SDL_Color{82, 72, 58, 255}
                                   : SDL_Color{96, 70, 40, 255};
    drawChamferedFill(r, rc, 3, parchment);
    drawChamferedBorder(r, rc, 3, outerBorder);

    if (selected) {
        drawChamferedBorder(r, UiRect{rc.x - 1, rc.y - 1, rc.w + 2, rc.h + 2}, 4, SDL_Color{255, 224, 96, 255});
        drawChamferedBorder(r, UiRect{rc.x + 1, rc.y + 1, rc.w - 2, rc.h - 2}, 2, SDL_Color{255, 204, 56, 255});
    }

    // Category accent color
    CardCat cat = c.category();
    SDL_Color catCol{142, 42, 34, 255}; // Basic: Cinnabar
    if (cat == CardCat::Trick) catCol = SDL_Color{38, 78, 134, 255};      // Trick: Royal Indigo
    else if (cat == CardCat::DelayTrick) catCol = SDL_Color{104, 52, 118, 255}; // Delay: Plum
    else if (cat != CardCat::Basic) catCol = SDL_Color{38, 104, 64, 255}; // Equip: Jade

    // Bottom Gilded Name Cartouche metrics (tall enough for crisp 2-line complete names!)
    int banH = mini ? 24 : 28;
    int banY = rc.y + rc.h - banH - 3;

    // Painted Card Artwork Window (unique 1:1 illustration per CardKind, full-bleed hero focus)
    int artX = rc.x + 4;
    int artY = rc.y + 4;
    int artW = rc.w - 8;
    int artH = std::max(24, banY - artY - 3);
    SDL_Rect artRect{artX, artY, artW, artH};
    size_t kIdx = static_cast<size_t>(c.kind);
    if (kIdx < cardArt_.size() && cardArt_[kIdx]) {
        if (dimmed) SDL_SetTextureColorMod(cardArt_[kIdx], 150, 146, 140);
        SDL_RenderCopy(r, cardArt_[kIdx], nullptr, &artRect);
        if (dimmed) SDL_SetTextureColorMod(cardArt_[kIdx], 255, 255, 255);
    } else {
        SDL_SetRenderDrawColor(r, dimmed ? 156 : 224, dimmed ? 148 : 212, dimmed ? 132 : 184, 255);
        SDL_RenderFillRect(r, &artRect);
    }
    // Bronze hairline frame around artwork
    SDL_SetRenderDrawColor(r, 128, 98, 58, 255);
    SDL_RenderDrawRect(r, &artRect);

    // Compact opaque parchment corner pill for Suit + Rank (keeps artwork unobstructed!)
    std::string sr = std::string(suitSymbol(c.suit)) + rankLabel(c.rank);
    int srPx = mini ? 11 : 13;
    int pillW = std::max(mini ? 22 : 26, font_.measureText(sr, srPx) + 6);
    int pillH = mini ? 14 : 16;
    SDL_Rect pill{artX + 2, artY + 2, pillW, pillH};
    SDL_SetRenderDrawColor(r, 246, 238, 214, 255);
    SDL_RenderFillRect(r, &pill);
    SDL_SetRenderDrawColor(r, 148, 114, 62, 255);
    SDL_RenderDrawRect(r, &pill);
    SDL_Color suitCol = c.isRed() ? SDL_Color{192, 24, 24, 255} : SDL_Color{22, 20, 18, 255};
    font_.drawText(sr, pill.x + pill.w / 2, pill.y + (pill.h - srPx) / 2, srPx, suitCol, gd::TextAlign::Center);

    // Compact opaque jade weapon-range pill in top-right corner (Weapons only)
    if (cat == CardCat::Weapon && c.weaponRange() > 0) {
        SDL_Rect rBadge{artX + artW - 16, artY + 2, 14, 14};
        SDL_SetRenderDrawColor(r, 34, 96, 58, 255);
        SDL_RenderFillRect(r, &rBadge);
        SDL_SetRenderDrawColor(r, 228, 194, 112, 255);
        SDL_RenderDrawRect(r, &rBadge);
        font_.drawText(std::to_string(c.weaponRange()), rBadge.x + 7, rBadge.y + 1, 11,
                       SDL_Color{255, 248, 224, 255}, gd::TextAlign::Center);
    }

    // Bottom Gilded Name Cartouche (complete card name, auto-wraps to 2 lines if needed!)
    SDL_Rect ban{rc.x + 3, banY, rc.w - 6, banH};
    SDL_Color banCol = dimmed
        ? SDL_Color{static_cast<Uint8>(catCol.r * 2 / 3), static_cast<Uint8>(catCol.g * 2 / 3), static_cast<Uint8>(catCol.b * 2 / 3), 255}
        : catCol;
    SDL_SetRenderDrawColor(r, banCol.r, banCol.g, banCol.b, 255);
    SDL_RenderFillRect(r, &ban);
    // Antique gold top trim line on cartouche
    SDL_SetRenderDrawColor(r, 228, 192, 108, 255);
    SDL_RenderDrawLine(r, ban.x, ban.y, ban.x + ban.w - 1, ban.y);
    SDL_RenderDrawRect(r, &ban);

    const CardInfo& ci = cardInfo(c.kind);
    std::string fullTitle = (lang_ == Lang::ZH) ? ci.nameZh : ci.nameEn;
    int maxTextW = ban.w - 4;
    int singlePx = (lang_ == Lang::ZH) ? (mini ? 13 : 15) : (mini ? 11 : 13);
    if (font_.measureText(fullTitle, singlePx) <= maxTextW) {
        font_.drawText(fullTitle, ban.x + ban.w / 2, ban.y + (ban.h - singlePx) / 2, singlePx,
                       SDL_Color{252, 244, 218, 255}, gd::TextAlign::Center);
    } else if (lang_ == Lang::ZH && !mini && font_.measureText(fullTitle, 13) <= maxTextW) {
        font_.drawText(fullTitle, ban.x + ban.w / 2, ban.y + (ban.h - 13) / 2, 13,
                       SDL_Color{252, 244, 218, 255}, gd::TextAlign::Center);
    } else if (lang_ == Lang::EN && !mini && font_.measureText(fullTitle, 11) <= maxTextW) {
        font_.drawText(fullTitle, ban.x + ban.w / 2, ban.y + (ban.h - 11) / 2, 11,
                       SDL_Color{252, 244, 218, 255}, gd::TextAlign::Center);
    } else {
        // 2-line centered layout so complete card name is always shown
        std::string line1, line2;
        if (lang_ == Lang::EN) {
            size_t sp = fullTitle.find(' ');
            if (sp != std::string::npos) {
                line1 = fullTitle.substr(0, sp);
                line2 = fullTitle.substr(sp + 1);
            } else {
                size_t mid = fullTitle.size() / 2;
                line1 = fullTitle.substr(0, mid);
                line2 = fullTitle.substr(mid);
            }
        } else {
            // Split UTF-8 characters roughly in half
            std::vector<size_t> charStarts;
            for (size_t p = 0; p < fullTitle.size(); ) {
                charStarts.push_back(p);
                unsigned char ch = static_cast<unsigned char>(fullTitle[p]);
                p += ((ch & 0xE0) == 0xC0) ? 2 : ((ch & 0xF0) == 0xE0) ? 3 : ((ch & 0xF8) == 0xF0) ? 4 : 1;
            }
            size_t split = charStarts[charStarts.size() / 2];
            line1 = fullTitle.substr(0, split);
            line2 = fullTitle.substr(split);
        }
        int twoPx = 11;
        int y1 = ban.y + (mini ? 1 : 2);
        int y2 = ban.y + (mini ? 12 : 14);
        font_.drawText(truncateToWidth(line1, maxTextW, twoPx), ban.x + ban.w / 2, y1, twoPx,
                       SDL_Color{252, 244, 218, 255}, gd::TextAlign::Center);
        font_.drawText(truncateToWidth(line2, maxTextW, twoPx), ban.x + ban.w / 2, y2, twoPx,
                       SDL_Color{252, 244, 218, 255}, gd::TextAlign::Center);
    }
}

void GameUI::computeSeatRects(int numPlayers, std::vector<UiRect>& out) const {
    out.assign(numPlayers, UiRect{});
    // Seat 0 is human (bottom-left hero dashboard)
    out[0] = UiRect{8, 424, 178, 172};

    if (numPlayers == 5) {
        // 4-opponent arc: Left, Top-Left, Top-Right, Right
        out[1] = UiRect{10, 172, 166, 120};
        out[2] = UiRect{188, 46, 196, 110};
        out[3] = UiRect{416, 46, 196, 110};
        out[4] = UiRect{624, 172, 166, 120};
    } else {
        // 8-player: Left-Low, Left-High, Top-1, Top-2, Top-3, Right-High, Right-Low
        out[1] = UiRect{8, 258, 166, 104};
        out[2] = UiRect{8, 149, 166, 104};
        out[3] = UiRect{178, 45, 144, 100};
        out[4] = UiRect{328, 45, 144, 100};
        out[5] = UiRect{478, 45, 144, 100};
        out[6] = UiRect{626, 149, 166, 104};
        out[7] = UiRect{626, 258, 166, 104};
    }
}

void GameUI::computeGraceRects(int count, std::vector<UiRect>& out) const {
    out.clear();
    if (count <= 0) return;
    int centerY = 160;
    if (count <= 5) {
        int cw = 68, ch = 92, gap = 8;
        int sx = 400 - (count * cw + (count - 1) * gap) / 2;
        for (int i = 0; i < count; ++i) {
            out.push_back(UiRect{sx + i * (cw + gap), centerY + 46, cw, ch});
        }
    } else {
        int topN = (count + 1) / 2;
        int botN = count - topN;
        int cw = 68, ch = 74, gap = 8;
        int sx1 = 400 - (topN * cw + (topN - 1) * gap) / 2;
        for (int i = 0; i < topN; ++i) {
            out.push_back(UiRect{sx1 + i * (cw + gap), centerY + 34, cw, ch});
        }
        int sx2 = 400 - (botN * cw + (botN - 1) * gap) / 2;
        for (int i = 0; i < botN; ++i) {
            out.push_back(UiRect{sx2 + i * (cw + gap), centerY + 114, cw, ch});
        }
    }
}

void GameUI::computeHandRects(int count, std::vector<UiRect>& out) const {
    out.clear();
    if (count <= 0) return;
    int areaX = 194;
    int areaW = 596;
    int cardW = 84;
    int cardH = 118;
    int step = cardW + 6;
    if (count > 1 && (count - 1) * step + cardW > areaW) {
        step = std::max(34, (areaW - cardW) / (count - 1));
    }
    int totalW = (count - 1) * step + cardW;
    int startX = areaX + std::max(0, (areaW - totalW) / 2);
    for (int i = 0; i < count; ++i) {
        bool sel = std::find(selectedHand_.begin(), selectedHand_.end(), i) != selectedHand_.end();
        out.push_back(UiRect{startX + i * step, sel ? 440 : 458, cardW, cardH});
    }
}

UiRect GameUI::seatRoleBadgeRect(const GameEngine& eng, int seat, UiRect rc) const {
    const Player& p = eng.player(seat);
    bool showRole = p.roleRevealed || p.isHuman;
    int rW = !showRole ? 26 : (lang_ == Lang::ZH ? 28 : 38);
    return UiRect{rc.x + rc.w - rW - 5, rc.y + 10, rW, 18};
}

SeatTextRects GameUI::computeSeatTextRects(const GameEngine& eng, int seat, UiRect rc) {
    SeatTextRects out{};
    if (seat < 0 || seat >= eng.numPlayers()) return out;
    const Player& p = eng.player(seat);
    const GeneralDef& gdDef = generalDef(p.general);
    bool isHumanSeat = (seat == eng.humanSeat());
    int pSize = isHumanSeat ? 54 : (rc.w <= 148 ? 40 : 44);
    int infoX = rc.x + 6 + pSize + 6;
    UiRect rBox = seatRoleBadgeRect(eng, seat, rc);

    int nameMaxW = std::max(10, rBox.x - infoX - 3);
    std::string rawName = (lang_ == Lang::ZH) ? gdDef.nameZh : gdDef.nameEn;
    int namePx = (lang_ == Lang::ZH) ? (rc.w <= 148 ? 15 : 18) : 13;
    if (lang_ == Lang::EN && font_.measureText(rawName, namePx) > nameMaxW) {
        namePx = 11;
    }
    std::string name = truncateToWidth(rawName, nameMaxW, namePx);
    int nameY = rc.y + (namePx == 11 ? 12 : 10);
    out.nameRect = UiRect{infoX, nameY, font_.measureText(name, namePx), namePx + 2};

    if (!p.alive) return out;

    int statY = rc.y + 46;
    int subPx = (lang_ == Lang::ZH) ? 13 : 11;
    int innerW = rc.w - 14;
    std::vector<ExpandableArea> areas;
    buildSeatExpandableAreas(eng, seat, rc, areas);
    int curY = std::max(rc.y + 10 + pSize + 4, statY + 15);
    for (const auto& area : areas) {
        curY = area.rect.y + area.rect.h;
    }
    if (curY + 13 <= rc.y + rc.h - 2) {
        std::string sk = truncateToWidth((lang_ == Lang::ZH) ? gdDef.skillNameZh : gdDef.skillNameEn, innerW, subPx);
        out.skillRect = UiRect{rc.x + 7, rc.y + rc.h - 17, font_.measureText(sk, subPx), subPx + 2};
    }
    return out;
}

void GameUI::drawSeatPanel(SDL_Renderer* r, const GameEngine& eng, int seat, UiRect rc, bool validTarget, bool selectedTarget, bool selectedTarget2) {
    const Player& p = eng.player(seat);
    const GeneralDef& gdDef = generalDef(p.general);
    bool isTurn = (eng.currentSeat() == seat && eng.state() == GameState::Playing);
    bool isHumanSeat = (seat == eng.humanSeat());

    SDL_Color fill = !p.alive ? SDL_Color{28, 25, 24, 232}
                   : isTurn   ? SDL_Color{56, 44, 28, 246}
                              : SDL_Color{32, 27, 22, 238};
    SDL_Color border = selectedTarget  ? SDL_Color{255, 224, 72, 255}
                     : selectedTarget2 ? SDL_Color{96, 224, 255, 255}
                     : validTarget     ? SDL_Color{248, 174, 48, 255}
                     : isTurn          ? SDL_Color{242, 202, 98, 255}
                                       : SDL_Color{132, 106, 68, 255};

    drawScrollPanel(r, rc, fill, border, false);
    if (validTarget || selectedTarget || selectedTarget2 || isTurn) {
        drawChamferedBorder(r, UiRect{rc.x - 1, rc.y - 1, rc.w + 2, rc.h + 2}, 5, border);
    }

    // Faction top lacquer accent strip
    SDL_Color kc = kingdomColor(gdDef.kingdom);
    SDL_Rect fStrip{rc.x + 5, rc.y + 3, rc.w - 10, 4};
    SDL_SetRenderDrawColor(r, kc.r, kc.g, kc.b, 255);
    SDL_RenderFillRect(r, &fStrip);

    // Painted General Portrait medallion on left
    int pSize = isHumanSeat ? 54 : (rc.w <= 148 ? 40 : 44);
    SDL_Rect pRect{rc.x + 6, rc.y + 10, pSize, pSize};
    size_t gIdx = static_cast<size_t>(p.general);
    if (gIdx < genArt_.size() && genArt_[gIdx]) {
        SDL_RenderCopy(r, genArt_[gIdx], nullptr, &pRect);
    } else {
        SDL_SetRenderDrawColor(r, 48, 42, 34, 255);
        SDL_RenderFillRect(r, &pRect);
    }
    if (!p.alive) {
        // Opaque retro DOS death stamp across portrait center (zero alpha blend)
        SDL_Rect deadBar{pRect.x + 2, pRect.y + pRect.h / 2 - 8, pRect.w - 4, 16};
        SDL_SetRenderDrawColor(r, 82, 18, 16, 255);
        SDL_RenderFillRect(r, &deadBar);
        SDL_SetRenderDrawColor(r, 214, 146, 98, 255);
        SDL_RenderDrawRect(r, &deadBar);
        font_.drawText(tr(lang_, "阵亡", "KO"), deadBar.x + deadBar.w / 2, deadBar.y + 2, 11,
                       SDL_Color{252, 228, 206, 255}, gd::TextAlign::Center);
    }
    // Faction-tinted bronze portrait frame
    SDL_SetRenderDrawColor(r, kc.r, kc.g, kc.b, 255);
    SDL_RenderDrawRect(r, &pRect);
    SDL_Rect pOuter{pRect.x - 1, pRect.y - 1, pRect.w + 2, pRect.h + 2};
    SDL_SetRenderDrawColor(r, 206, 172, 102, 255);
    SDL_RenderDrawRect(r, &pOuter);

    // Tiny kingdom stamp at bottom-left of portrait
    SDL_Rect kTag{pRect.x, pRect.y + pRect.h - 13, (lang_ == Lang::ZH) ? 16 : 24, 13};
    SDL_SetRenderDrawColor(r, kc.r, kc.g, kc.b, 255);
    SDL_RenderFillRect(r, &kTag);
    font_.drawText((lang_ == Lang::ZH) ? kingdomNameZh(gdDef.kingdom) : kingdomNameEn(gdDef.kingdom),
                   kTag.x + kTag.w / 2, kTag.y + 1, 11, SDL_Color{255, 248, 228, 255}, gd::TextAlign::Center);

    // Right of portrait: Role Wax Seal (or clickable player suspicion mark) + Name + HP
    int infoX = pRect.x + pRect.w + 6;
    bool showRole = p.roleRevealed || p.isHuman;
    UiRect rBox = seatRoleBadgeRect(eng, seat, rc);
    if (showRole) {
        drawChamferedFill(r, rBox, 2, roleColor(p.role));
        drawChamferedBorder(r, rBox, 2, SDL_Color{228, 198, 132, 255});
        std::string roleStr = tr(lang_, roleNameZh(p.role), compactRoleEn(p.role));
        if (lang_ == Lang::ZH) {
            if (p.role == Role::Lord) roleStr = "主";
            else if (p.role == Role::Loyalist) roleStr = "忠";
            else if (p.role == Role::Rebel) roleStr = "反";
            else roleStr = "内";
        }
        font_.drawText(roleStr, rBox.x + rBox.w / 2, rBox.y + 3, (lang_ == Lang::ZH) ? 13 : 11,
                       SDL_Color{255, 248, 232, 255}, gd::TextAlign::Center);
    } else {
        uint8_t mark = (seat >= 0 && seat < 8) ? userRoleMarks_[seat] : 0;
        SDL_Color mFill{56, 50, 44, 255};
        SDL_Color mBorder{168, 148, 108, 255};
        std::string roleStr = "?";
        if (mark == 1) {
            mFill = SDL_Color{104, 54, 22, 235};
            mBorder = SDL_Color{232, 162, 92, 255};
            roleStr = (lang_ == Lang::ZH) ? "忠?" : "L?";
        } else if (mark == 2) {
            mFill = SDL_Color{26, 78, 48, 235};
            mBorder = SDL_Color{116, 214, 152, 255};
            roleStr = (lang_ == Lang::ZH) ? "反?" : "R?";
        } else if (mark == 3) {
            mFill = SDL_Color{68, 42, 96, 235};
            mBorder = SDL_Color{188, 146, 236, 255};
            roleStr = (lang_ == Lang::ZH) ? "内?" : "N?";
        }
        drawChamferedFill(r, rBox, 2, mFill);
        // Subtle dashed corner ticks so user guesses are visually distinct from confirmed roles
        SDL_SetRenderDrawColor(r, mBorder.r, mBorder.g, mBorder.b, 255);
        SDL_RenderDrawLine(r, rBox.x + 2, rBox.y, rBox.x + 7, rBox.y);
        SDL_RenderDrawLine(r, rBox.x + rBox.w - 8, rBox.y, rBox.x + rBox.w - 3, rBox.y);
        SDL_RenderDrawLine(r, rBox.x + 2, rBox.y + rBox.h - 1, rBox.x + 7, rBox.y + rBox.h - 1);
        SDL_RenderDrawLine(r, rBox.x + rBox.w - 8, rBox.y + rBox.h - 1, rBox.x + rBox.w - 3, rBox.y + rBox.h - 1);
        SDL_RenderDrawLine(r, rBox.x, rBox.y + 3, rBox.x, rBox.y + rBox.h - 4);
        SDL_RenderDrawLine(r, rBox.x + rBox.w - 1, rBox.y + 3, rBox.x + rBox.w - 1, rBox.y + rBox.h - 4);
        font_.drawText(roleStr, rBox.x + rBox.w / 2, rBox.y + 3, (mark == 0 || lang_ == Lang::EN) ? 11 : 11,
                       SDL_Color{242, 232, 204, 255}, gd::TextAlign::Center);
    }

    int nameMaxW = std::max(10, rBox.x - infoX - 3);
    std::string rawName = (lang_ == Lang::ZH) ? gdDef.nameZh : gdDef.nameEn;
    int namePx = (lang_ == Lang::ZH) ? (rc.w <= 148 ? 15 : 18) : 13;
    if (lang_ == Lang::EN && font_.measureText(rawName, namePx) > nameMaxW) {
        namePx = 11;
    }
    std::string name = truncateToWidth(rawName, nameMaxW, namePx);
    font_.drawText(name, infoX, rc.y + (namePx == 11 ? 12 : 10), namePx,
                   p.alive ? SDL_Color{250, 238, 206, 255} : SDL_Color{130, 122, 114, 255}, gd::TextAlign::Left);

    if (!p.alive) {
        // Crimson wax SLAIN stamp
        UiRect deadTag{infoX, rc.y + 34, rc.x + rc.w - infoX - 6, 22};
        drawChamferedFill(r, deadTag, 2, SDL_Color{116, 28, 24, 235});
        drawChamferedBorder(r, deadTag, 2, SDL_Color{224, 152, 92, 255});
        font_.drawText(tr(lang_, "阵 亡", "SLAIN"), deadTag.x + deadTag.w / 2, deadTag.y + 4, 13,
                       SDL_Color{255, 226, 198, 255}, gd::TextAlign::Center);
        return;
    }

    // Sculpted Jade Magatama HP Gems
    bool compactHp = (p.maxHp > 5) || (rc.w <= 148 && p.maxHp > 4);
    drawMagatamaHP(r, infoX, rc.y + 31, p.hp, p.maxHp, compactHp);

    // Card Fan icon + hand count (+ distance for opponents)
    int statY = rc.y + 46;
    drawCardFanIcon(r, infoX, statY);
    std::string hStr = std::to_string(p.hand.size());
    if (!p.isHuman) {
        hStr += std::string(tr(lang_, " 距", " D")) + std::to_string(eng.distance(eng.humanSeat(), seat));
    }
    font_.drawText(hStr, infoX + 14, statY, 13, SDL_Color{228, 214, 180, 255}, gd::TextAlign::Left);

    // Lower section: universal expandable Equipment & Status/Judge areas + Skill
    int subPx = (lang_ == Lang::ZH) ? 13 : 11;
    int innerW = rc.w - 14;
    std::vector<ExpandableArea> areas;
    buildSeatExpandableAreas(eng, seat, rc, areas);
    int curY = std::max(pRect.y + pRect.h + 4, statY + 15);
    for (const auto& area : areas) {
        drawExpandableArea(r, area);
        curY = area.rect.y + area.rect.h;
    }

    // Skill name at bottom of panel (if room)
    if (curY + 13 <= rc.y + rc.h - 2) {
        std::string sk = (lang_ == Lang::ZH) ? gdDef.skillNameZh : gdDef.skillNameEn;
        font_.drawText(truncateToWidth(sk, innerW, subPx), rc.x + 7, rc.y + rc.h - 17, subPx,
                       SDL_Color{206, 186, 146, 255}, gd::TextAlign::Left);
    }

    // Iron-Chain bronze shackle ticks along left/right edges
    if (p.chained) {
        SDL_SetRenderDrawColor(r, 232, 168, 64, 255);
        for (int cy = rc.y + 18; cy < rc.y + rc.h - 14; cy += 14) {
            SDL_Rect lkL{rc.x - 1, cy, 4, 6};
            SDL_Rect lkR{rc.x + rc.w - 3, cy, 4, 6};
            SDL_RenderFillRect(r, &lkL);
            SDL_RenderFillRect(r, &lkR);
        }
    }
}

void GameUI::renderTitle(SDL_Renderer* r) {
    if (bgTitle_) {
        SDL_RenderCopy(r, bgTitle_, nullptr, nullptr);
    } else {
        SDL_SetRenderDrawColor(r, 26, 22, 18, 255);
        SDL_RenderClear(r);
    }

    // Top-right carved plaques (Lang + Speaker icon Mute)
    drawSealButton(r, btnLang_, (lang_ == Lang::ZH) ? "EN" : "中文", true, false, 15);
    drawSealButton(r, btnMute_, "", true, muted_, 15);
    drawSpeakerIcon(r, btnMute_.x + (btnMute_.w - 14) / 2, btnMute_.y + (btnMute_.h - 12) / 2,
                    muted_, SDL_Color{250, 238, 206, 255});

    // Imperial Title Scroll Plaque flanked by War Drum & Imperial Jade Seal
    UiRect banner{104, 54, 592, 158};
    drawScrollPanel(r, banner, SDL_Color{26, 19, 14, 224}, SDL_Color{224, 182, 92, 255}, true);

    if (texDrum_) {
        SDL_Rect dr{banner.x + 18, banner.y + 26, 56, 56};
        SDL_RenderCopy(r, texDrum_, nullptr, &dr);
        SDL_SetRenderDrawColor(r, 202, 162, 84, 255);
        SDL_RenderDrawRect(r, &dr);
    }
    if (texSeal_) {
        SDL_Rect sl{banner.x + banner.w - 74, banner.y + 26, 56, 56};
        SDL_RenderCopy(r, texSeal_, nullptr, &sl);
        SDL_SetRenderDrawColor(r, 202, 162, 84, 255);
        SDL_RenderDrawRect(r, &sl);
    }

    font_.drawText(tr(lang_, "三国杀 · 风林火山", "SANGUOSHA CLASSIC"),
                   400, banner.y + 20, 32, SDL_Color{252, 222, 126, 255}, gd::TextAlign::Center);
    font_.drawText(tr(lang_, "标准 + 风 / 林 / 火 / 山 · 离线典藏版", "Standard + Wind / Forest / Fire / Mountain"),
                   400, banner.y + 66, (lang_ == Lang::ZH) ? 18 : 15, SDL_Color{232, 214, 178, 255}, gd::TextAlign::Center);

    // 4 Kingdom Heraldic Crests row
    int crestSz = 34, crestGap = 16;
    int cx0 = 400 - (4 * crestSz + 3 * crestGap) / 2;
    for (int i = 0; i < 4; ++i) {
        SDL_Rect cr{cx0 + i * (crestSz + crestGap), banner.y + 102, crestSz, crestSz};
        if (texCrest_[i]) SDL_RenderCopy(r, texCrest_[i], nullptr, &cr);
        SDL_SetRenderDrawColor(r, 216, 178, 96, 255);
        SDL_RenderDrawRect(r, &cr);
    }

    font_.drawText(std::string("v") + SANGUOSHA_VERSION + "  ·  57 " + tr(lang_, "将 · 全手绘卡牌 · 智能身份AI", "Generals · Illustrated Cards · Tactical AI"),
                   400, banner.y + 140, 13, SDL_Color{196, 178, 142, 255}, gd::TextAlign::Center);

    // Carved Mode Plaques
    drawSealButton(r, UiRect{224, 248, 352, 58}, tr(lang_, "五人身份局 (1主1忠2反1内)", "5-Player Identity Mode"), true, true, 22);
    drawSealButton(r, UiRect{224, 326, 352, 58}, tr(lang_, "八人身份局 (1主2忠4反1内)", "8-Player Identity Mode"), true, false, 22);
    drawSealButton(r, UiRect{310, 412, 180, 44}, tr(lang_, "退 出", "Quit"), true, false, 18);
}

void GameUI::computePickGeneralRects(int count, std::vector<UiRect>& out) const {
    out.clear();
    if (count <= 0) return;
    int cardW = 144, cardH = 382, gap = 12;
    int startX = (800 - (count * cardW + (count - 1) * gap)) / 2;
    for (int i = 0; i < count; ++i) {
        out.push_back(UiRect{startX + i * (cardW + gap), 104, cardW, cardH});
    }
}

void GameUI::ensurePickGeneralCache(const GameEngine& eng) {
    const auto& choices = eng.generalChoices();
    if (cachedPickLang_ == lang_ && cachedPickChoices_ == choices && cachedPickCards_.size() == choices.size()) {
        return;
    }
    cachedPickLang_ = lang_;
    cachedPickChoices_ = choices;
    cachedPickCards_.clear();
    std::vector<UiRect> cardRects;
    computePickGeneralRects(static_cast<int>(choices.size()), cardRects);
    int namePx = (lang_ == Lang::ZH) ? 22 : 15;
    int skPx = (lang_ == Lang::ZH) ? 18 : 13;
    cachedPickCards_.reserve(choices.size());
    for (size_t i = 0; i < choices.size(); ++i) {
        const GeneralDef& g = generalDef(choices[i]);
        UiRect rc = cardRects[i];
        CachedPickCard cc;
        cc.id = choices[i];
        cc.cardRect = rc;
        cc.nameText = truncateToWidth(tr(lang_, g.nameZh, g.nameEn), rc.w - 14, namePx);
        cc.skillText = truncateToWidth(tr(lang_, g.skillNameZh, g.skillNameEn), rc.w - 14, skPx);
        int skW = font_.measureText(cc.skillText, skPx);
        cc.skillRect = UiRect{rc.x + (rc.w - skW) / 2, rc.y + 182, skW, skPx + 2};
        cc.descLines = wrapTextLines(tr(lang_, g.skillDescZh, g.skillDescEn), rc.w - 16, 13, 8);
        collectKeywordsInWrappedText(cc.descLines, rc.x + 8, rc.y + 206, 17, 13, cc.kwHits);
        cachedPickCards_.push_back(std::move(cc));
    }
}

void GameUI::renderPickGeneral(SDL_Renderer* r, const GameEngine& eng) {
    if (bgTable_) SDL_RenderCopy(r, bgTable_, nullptr, nullptr);
    else { SDL_SetRenderDrawColor(r, 24, 28, 22, 255); SDL_RenderClear(r); }

    ensurePickGeneralCache(eng);

    const Player& hp = eng.player(eng.humanSeat());
    drawScrollPanel(r, UiRect{120, 18, 560, 74}, SDL_Color{28, 22, 16, 255}, SDL_Color{220, 178, 90, 255}, true);
    std::string hdr = std::string(tr(lang_, "点将台  —  你的身份：【", "Select General — Role: ["))
                    + tr(lang_, roleNameZh(hp.role), roleNameEn(hp.role))
                    + tr(lang_, "】", "]");
    font_.drawText(hdr, 400, 32, 22, roleColor(hp.role), gd::TextAlign::Center);
    font_.drawText(tr(lang_, "悬停关键词查看说明，点击武将出战", "Hover keywords for details, click a general to pick"),
                   400, 62, 15, SDL_Color{222, 208, 178, 255}, gd::TextAlign::Center);

    int namePx = (lang_ == Lang::ZH) ? 22 : 15;
    int skPx = (lang_ == Lang::ZH) ? 18 : 13;
    for (size_t i = 0; i < cachedPickCards_.size(); ++i) {
        const CachedPickCard& cc = cachedPickCards_[i];
        const GeneralDef& g = generalDef(cc.id);
        UiRect rc = cc.cardRect;
        int cardW = rc.w;
        SDL_Color kc = kingdomColor(g.kingdom);
        bool hovered = (static_cast<int>(i) == hoveredPickIdx_);
        SDL_Color borderCol = hovered ? SDL_Color{255, 228, 120, 255} : SDL_Color{206, 168, 92, 255};
        drawScrollPanel(r, rc, SDL_Color{34, 28, 21, 255}, borderCol, true);
        if (hovered) {
            drawChamferedBorder(r, UiRect{rc.x - 1, rc.y - 1, rc.w + 2, rc.h + 2}, 4, SDL_Color{255, 224, 104, 255});
        }

        // Kingdom silk banner at top
        UiRect kBan{rc.x + 6, rc.y + 6, rc.w - 12, 24};
        drawChamferedFill(r, kBan, 2, kc);
        drawChamferedBorder(r, kBan, 2, SDL_Color{236, 208, 140, 255});
        std::string badge = std::string(tr(lang_, kingdomNameZh(g.kingdom), kingdomNameEn(g.kingdom))) + " · " +
                            tr(lang_, expansionNameZh(g.exp), expansionNameEn(g.exp));
        font_.drawText(badge, kBan.x + kBan.w / 2, kBan.y + 5, 13, SDL_Color{255, 248, 228, 255}, gd::TextAlign::Center);

        // Large Painted General Portrait (88x88) in bronze frame
        SDL_Rect pRect{rc.x + (cardW - 88) / 2, rc.y + 36, 88, 88};
        size_t gIdx = static_cast<size_t>(cc.id);
        if (gIdx < genArt_.size() && genArt_[gIdx]) {
            SDL_RenderCopy(r, genArt_[gIdx], nullptr, &pRect);
        }
        SDL_SetRenderDrawColor(r, 220, 184, 102, 255);
        SDL_RenderDrawRect(r, &pRect);
        SDL_Rect pIn{pRect.x + 1, pRect.y + 1, pRect.w - 2, pRect.h - 2};
        SDL_SetRenderDrawColor(r, kc.r, kc.g, kc.b, 255);
        SDL_RenderDrawRect(r, &pIn);

        // Nameplate (cached)
        font_.drawText(cc.nameText, rc.x + rc.w / 2, rc.y + (lang_ == Lang::ZH ? 130 : 134), namePx,
                       SDL_Color{252, 238, 202, 255}, gd::TextAlign::Center);

        // Sculpted Jade Magatama HP Gems centered
        int effHp = g.maxHp + (hp.role == Role::Lord ? 1 : 0);
        int hpW = (effHp > 5) ? 42 : (effHp * 12 - 2);
        drawMagatamaHP(r, rc.x + (cardW - hpW) / 2, rc.y + 158, effHp, effHp, effHp > 5);

        // Gilded divider
        SDL_SetRenderDrawColor(r, 152, 122, 68, 255);
        SDL_RenderDrawLine(r, rc.x + 14, rc.y + 176, rc.x + rc.w - 14, rc.y + 176);

        // Skill name (cached)
        font_.drawText(cc.skillText, rc.x + rc.w / 2, rc.y + 182, skPx, SDL_Color{246, 200, 92, 255}, gd::TextAlign::Center);

        // Complete concise skill description (cached lines; keywords pre-indexed for zero-cost hover)
        int y = rc.y + 206;
        for (const auto& ln : cc.descLines) {
            font_.drawText(ln, rc.x + 8, y, 13, SDL_Color{224, 212, 186, 255}, gd::TextAlign::Left);
            y += 17;
        }

        drawSealButton(r, UiRect{rc.x + 16, rc.y + rc.h - 38, rc.w - 32, 30}, tr(lang_, "出 战", "Pick"), true, hovered, 15);
    }
}

void GameUI::renderPlaying(SDL_Renderer* r, const GameEngine& eng) {
    if (bgTable_) SDL_RenderCopy(r, bgTable_, nullptr, nullptr);
    else { SDL_SetRenderDrawColor(r, 22, 28, 22, 255); SDL_RenderClear(r); }

    // Top Carved Cedar & Bronze HUD Beam
    SDL_Rect topBar{0, 0, 800, 40};
    SDL_SetRenderDrawColor(r, 28, 22, 16, 255);
    SDL_RenderFillRect(r, &topBar);
    SDL_SetRenderDrawColor(r, 178, 142, 78, 255);
    SDL_RenderDrawLine(r, 0, 39, 799, 39);
    SDL_SetRenderDrawColor(r, 98, 76, 44, 255);
    SDL_RenderDrawLine(r, 0, 37, 799, 37);

    // Mini Card-Back Deck Icon in top-left
    int hudX = 10;
    if (texCardBack_) {
        SDL_Rect dk{10, 6, 20, 27};
        SDL_RenderCopy(r, texCardBack_, nullptr, &dk);
        SDL_SetRenderDrawColor(r, 218, 182, 102, 255);
        SDL_RenderDrawRect(r, &dk);
        hudX = 36;
    }

    std::string hud = std::to_string(eng.deckSize()) +
                      "  ·  " + tr(lang_, "回合", "T") + std::to_string(eng.turnCount()) +
                      "  ·  " + tr(lang_, generalDef(eng.player(eng.currentSeat()).general).nameZh,
                                          generalDef(eng.player(eng.currentSeat()).general).nameEn) +
                      " (" + tr(lang_, phaseNameZh(eng.phase()), phaseNameEn(eng.phase())) + ")";
    font_.drawText(truncateToWidth(hud, 476 - hudX, 18), hudX, 10, 18, SDL_Color{248, 232, 188, 255}, gd::TextAlign::Left);

    drawSealButton(r, btnPause_, paused_ ? tr(lang_, "继续", "Play") : tr(lang_, "暂停", "Pause"), true, paused_, 15);
    drawSealButton(r, btnSpeed_, fastMode_ ? ">>" : ">", true, fastMode_, 15);
    drawSealButton(r, btnLang_, (lang_ == Lang::ZH) ? "EN" : "中文", true, false, 15);
    drawSealButton(r, btnMute_, "", true, muted_, 15);
    drawSpeakerIcon(r, btnMute_.x + (btnMute_.w - 14) / 2, btnMute_.y + (btnMute_.h - 12) / 2,
                    muted_, SDL_Color{250, 238, 206, 255});
    drawSealButton(r, btnMenu_, tr(lang_, "菜单", "Menu"), true, false, 15);

    // Valid target highlighting (1:1 synced with engine rules)
    std::vector<int> validTargets;
    const Player& hp = eng.player(eng.humanSeat());
    if (eng.prompt().kind == PromptKind::PlayPhase && selectedHand_.size() == 1 && activeSkill_ == ActiveSkillId::None) {
        int idx = selectedHand_[0];
        if (idx >= 0 && idx < static_cast<int>(hp.hand.size()) && eng.canPlayCard(eng.humanSeat(), idx)) {
            if (hp.hand[idx].kind == CardKind::Collateral && selectedTarget_ >= 0) {
                for (int s = 0; s < eng.numPlayers(); ++s) {
                    if (s == selectedTarget_ || !eng.player(s).alive) continue;
                    if (eng.distance(selectedTarget_, s) <= eng.attackRange(selectedTarget_) &&
                        !(eng.player(s).hasGeneral(GeneralId::ZhugeLiang) && eng.player(s).hand.empty())) {
                        validTargets.push_back(s);
                    }
                }
            } else {
                validTargets = eng.validTargetsForCard(eng.humanSeat(), hp.hand[idx]);
            }
        }
    } else if (eng.prompt().kind == PromptKind::PlayPhase && activeSkill_ != ActiveSkillId::None) {
        if (activeSkill_ == ActiveSkillId::QuHu && selectedTarget_ >= 0) {
            for (int s = 0; s < eng.numPlayers(); ++s) {
                if (s != selectedTarget_ && eng.player(s).alive &&
                    eng.distance(selectedTarget_, s) <= eng.attackRange(selectedTarget_)) {
                    validTargets.push_back(s);
                }
            }
        } else {
            validTargets = eng.validTargetsForSkill(eng.humanSeat(), activeSkill_);
        }
    } else if (eng.prompt().kind == PromptKind::RespondLiuLi) {
        validTargets = eng.validLiuLiTargets(eng.humanSeat(), eng.prompt().sourceSeat);
    } else if (eng.prompt().kind == PromptKind::SkillChoice && eng.prompt().maxTargets > 0) {
        validTargets = eng.prompt().validTargets;
    }

    // Seat plaques
    std::vector<UiRect> seats;
    computeSeatRects(eng.numPlayers(), seats);
    for (int s = 0; s < eng.numPlayers(); ++s) {
        bool isValidT = std::find(validTargets.begin(), validTargets.end(), s) != validTargets.end();
        drawSeatPanel(r, eng, s, seats[s], isValidT, selectedTarget_ == s, selectedTarget2_ == s);
    }

    // Center Ink-Scroll Battlefield Mat
    UiRect center{184, 160, 432, 202};
    drawScrollPanel(r, center, SDL_Color{20, 18, 14, 186}, SDL_Color{146, 118, 72, 255}, true);

    if (eng.prompt().kind == PromptKind::PickGraceCard && !eng.gracePool().empty()) {
        font_.drawText(tr(lang_, "五谷丰登 — 点击挑选一张牌", "Amazing Grace — Click a card"),
                       400, center.y + 8, 15, SDL_Color{250, 218, 108, 255}, gd::TextAlign::Center);
        std::vector<UiRect> gRects;
        computeGraceRects(static_cast<int>(eng.gracePool().size()), gRects);
        for (size_t i = 0; i < gRects.size(); ++i) {
            drawCardWidget(r, gRects[i], eng.gracePool()[i], false, true, true);
        }
    } else {
        // Left compact stage: single Latest Played Card (hover for tooltip)
        font_.drawText(tr(lang_, "最近出牌", "Last Card"),
                       lastCardRect_.x + lastCardRect_.w / 2, center.y + 12, 13,
                       SDL_Color{228, 204, 150, 255}, gd::TextAlign::Center);
        const auto& recent = eng.recentTableCards();
        if (!recent.empty()) {
            drawCardWidget(r, lastCardRect_, recent.back(), false, true, true);
            font_.drawText(tr(lang_, "悬停看说明", "Hover info"),
                           lastCardRect_.x + lastCardRect_.w / 2, lastCardRect_.y + lastCardRect_.h + 8, 11,
                           SDL_Color{186, 170, 136, 255}, gd::TextAlign::Center);
        } else {
            drawChamferedFill(r, lastCardRect_, 3, SDL_Color{28, 24, 18, 190});
            drawChamferedBorder(r, lastCardRect_, 3, SDL_Color{96, 80, 52, 255});
            font_.drawText(tr(lang_, "暂无出牌", "No card"),
                           lastCardRect_.x + lastCardRect_.w / 2, lastCardRect_.y + lastCardRect_.h / 2 - 7, 13,
                           SDL_Color{138, 126, 104, 255}, gd::TextAlign::Center);
        }

        // Vertical bronze divider between Last Card and Battle Log
        SDL_SetRenderDrawColor(r, 118, 96, 60, 255);
        SDL_RenderDrawLine(r, 284, center.y + 10, 284, center.y + center.h - 10);

        // Right live Battle Chronicle (header + Expand button + 8 live lines)
        if (paused_) {
            font_.drawText(tr(lang_, "战报  【已暂停】", "Log  [PAUSED]"),
                           292, center.y + 11, 13, SDL_Color{252, 196, 84, 255}, gd::TextAlign::Left);
        } else {
            font_.drawText(tr(lang_, "战报记录 (点此展开)", "Battle Log (click to expand)"),
                           292, center.y + 11, 13, SDL_Color{228, 204, 150, 255}, gd::TextAlign::Left);
        }
        drawSealButton(r, btnExpandLog_, tr(lang_, "展 开", "More"), true, false, 13);

        SDL_SetRenderDrawColor(r, 112, 92, 58, 255);
        SDL_RenderDrawLine(r, 290, center.y + 33, center.x + center.w - 10, center.y + 33);

        const auto& log = eng.actionLog();
        int showN = std::min(8, static_cast<int>(log.size()));
        int ly = center.y + 38;
        int logPx = 13;
        for (int i = 0; i < showN; ++i) {
            const auto& entry = log[log.size() - showN + i];
            const std::string& raw = (lang_ == Lang::ZH) ? entry.zh : entry.en;
            std::string txt = truncateToWidth(raw, 314, logPx);
            SDL_Color lc = (i == showN - 1) ? SDL_Color{252, 236, 184, 255} : SDL_Color{198, 186, 158, 255};
            font_.drawText(txt, 292, ly + i * 19, logPx, lc, gd::TextAlign::Left);
        }
    }

    // Command & Action Strip (y=368..416)
    const PendingPrompt& pr = eng.prompt();
    drawScrollPanel(r, UiRect{184, 368, 608, 48}, SDL_Color{32, 24, 18, 238}, SDL_Color{182, 146, 84, 255}, false);
    int prMaxW = 382;
    int prPx = 15;
    std::string promptMsg = currentPromptText(eng, prMaxW, prPx);
    font_.drawText(truncateToWidth(promptMsg, prMaxW, prPx), 196, (lang_ == Lang::ZH) ? 383 : 385, prPx,
                   SDL_Color{250, 226, 158, 255}, gd::TextAlign::Left);

    if (pr.kind == PromptKind::PlayPhase) {
        bool canPlay = false;
        bool isIronChainRecast = false;
        if (activeSkill_ != ActiveSkillId::None) {
            canPlay = true;
        } else if (selectedHand_.size() == 1) {
            int idx = selectedHand_[0];
            if (idx >= 0 && idx < static_cast<int>(hp.hand.size()) && eng.canPlayCard(eng.humanSeat(), idx)) {
                CardKind ck = hp.hand[idx].kind;
                if (ck == CardKind::IronChain) {
                    canPlay = true;
                    isIronChainRecast = (selectedTarget_ < 0);
                } else {
                    canPlay = !eng.cardNeedsTarget(ck) || selectedTarget_ >= 0;
                }
            }
        }
        const char* playLbl = isIronChainRecast ? tr(lang_, "重 铸", "Recast") : tr(lang_, "出 牌", "Play");
        drawSealButton(r, UiRect{530, 376, 82, 32}, playLbl, canPlay, canPlay, 15);
        drawSealButton(r, UiRect{618, 376, 72, 32}, tr(lang_, "重 选", "Clear"), !selectedHand_.empty() || activeSkill_ != ActiveSkillId::None, false, 15);
        drawSealButton(r, UiRect{696, 376, 88, 32}, tr(lang_, "结束回合", "End Turn"), true, false, 15);

        // Active skill plaques above human hero dashboard
        auto skills = eng.availableSkills(eng.humanSeat());
        int sx = 10;
        for (size_t i = 0; i < skills.size() && i < 2; ++i) {
            bool act = (activeSkill_ == skills[i]);
            drawSealButton(r, UiRect{sx, 376, 80, 32}, tr(lang_, skillButtonNameZh(skills[i]), skillButtonNameEn(skills[i])), true, act, 15);
            sx += 86;
        }
    } else if (pr.kind == PromptKind::DiscardPhase) {
        bool ok = (static_cast<int>(selectedHand_.size()) == pr.neededCount);
        drawSealButton(r, UiRect{650, 376, 134, 32}, tr(lang_, "确认弃牌", "Discard"), ok, ok, 15);
    } else if (pr.kind == PromptKind::RespondDodge || pr.kind == PromptKind::RespondSlash ||
               pr.kind == PromptKind::RespondPeach || pr.kind == PromptKind::RespondNullify) {
        bool spearResp = (pr.kind == PromptKind::RespondSlash && hp.weapon && hp.weapon->kind == CardKind::Spear &&
                          selectedHand_.size() == 2 &&
                          selectedHand_[0] >= 0 && selectedHand_[0] < static_cast<int>(hp.hand.size()) &&
                          selectedHand_[1] >= 0 && selectedHand_[1] < static_cast<int>(hp.hand.size()));
        bool ok = (selectedHand_.size() == 1 && eng.canPlayCardAsResponse(eng.humanSeat(), selectedHand_[0], pr.kind)) || spearResp;
        drawSealButton(r, UiRect{584, 376, 94, 32}, tr(lang_, "打 出", "Play"), ok, ok, 15);
        const char* skipLbl = (pr.kind == PromptKind::RespondNullify)
            ? tr(lang_, "跳 过", "Skip")
            : tr(lang_, "取消/承受", "Skip");
        drawSealButton(r, UiRect{684, 376, 100, 32}, skipLbl, true, false, 15);
    } else if (pr.kind == PromptKind::RespondLiuLi) {
        auto vt = eng.validLiuLiTargets(eng.humanSeat(), pr.sourceSeat);
        bool tgtOk = std::find(vt.begin(), vt.end(), selectedTarget_) != vt.end();
        bool ok = (selectedHand_.size() == 1 && tgtOk);
        drawSealButton(r, UiRect{584, 376, 94, 32}, tr(lang_, "流 离", "Exile"), ok, ok, 15);
        drawSealButton(r, UiRect{684, 376, 100, 32}, tr(lang_, "跳 过", "Skip"), true, false, 15);
    } else if (pr.kind == PromptKind::SkillChoice) {
        if (pr.isSuitChoice) {
            const char* lblZh[4] = {"黑桃", "红桃", "梅花", "方块"};
            const char* lblEn[4] = {"Spade", "Heart", "Club", "Diam"};
            for (int si = 0; si < 4; ++si) {
                drawSealButton(r, UiRect{536 + si * 62, 376, 58, 32},
                               tr(lang_, lblZh[si], lblEn[si]), true, false, 14);
            }
        } else {
            int nCards = static_cast<int>(selectedHand_.size());
            bool cardsOk = (nCards >= pr.minCards && nCards <= pr.maxCards);
            if (cardsOk) {
                for (int idx : selectedHand_) {
                    if (!eng.canSelectCardForPrompt(idx)) { cardsOk = false; break; }
                }
            }
            auto inValid = [&](int t) {
                return std::find(pr.validTargets.begin(), pr.validTargets.end(), t) != pr.validTargets.end();
            };
            bool tgtOk = (pr.minTargets == 0) || inValid(selectedTarget_);
            if (tgtOk && selectedTarget2_ >= 0) {
                tgtOk = (pr.maxTargets >= 2 && selectedTarget2_ != selectedTarget_ && inValid(selectedTarget2_));
            }
            bool ok = cardsOk && tgtOk;
            const char* okLbl = (lang_ == Lang::ZH)
                ? (pr.okLabelZh.empty() ? "确 定" : pr.okLabelZh.c_str())
                : (pr.okLabelEn.empty() ? "Confirm" : pr.okLabelEn.c_str());
            if (!pr.altLabelZh.empty() && pr.canSkip) {
                const char* altLbl = (lang_ == Lang::ZH) ? pr.altLabelZh.c_str() : pr.altLabelEn.c_str();
                drawSealButton(r, UiRect{490, 376, 94, 32}, okLbl, ok, ok, 14);
                drawSealButton(r, UiRect{590, 376, 94, 32}, altLbl, ok, false, 14);
                drawSealButton(r, UiRect{690, 376, 94, 32}, tr(lang_, "跳 过", "Skip"), true, false, 14);
            } else if (!pr.altLabelZh.empty()) {
                const char* altLbl = (lang_ == Lang::ZH) ? pr.altLabelZh.c_str() : pr.altLabelEn.c_str();
                drawSealButton(r, UiRect{584, 376, 94, 32}, okLbl, ok, ok, 14);
                drawSealButton(r, UiRect{684, 376, 100, 32}, altLbl, ok, false, 14);
            } else if (pr.canSkip) {
                drawSealButton(r, UiRect{584, 376, 94, 32}, okLbl, ok, ok, 15);
                drawSealButton(r, UiRect{684, 376, 100, 32}, tr(lang_, "跳 过", "Skip"), true, false, 15);
            } else {
                drawSealButton(r, UiRect{650, 376, 134, 32}, okLbl, ok, ok, 15);
            }
        }
    }

    // Human hand cards (full painted illustrations!)
    std::vector<UiRect> handRects;
    computeHandRects(static_cast<int>(hp.hand.size()), handRects);
    for (int i = 0; i < static_cast<int>(hp.hand.size()); ++i) {
        bool sel = std::find(selectedHand_.begin(), selectedHand_.end(), i) != selectedHand_.end();
        bool usable = true;
        if (pr.kind == PromptKind::PlayPhase && activeSkill_ == ActiveSkillId::None) {
            usable = eng.canPlayCard(eng.humanSeat(), i);
        } else if (pr.kind == PromptKind::RespondDodge || pr.kind == PromptKind::RespondSlash ||
                   pr.kind == PromptKind::RespondPeach || pr.kind == PromptKind::RespondNullify) {
            bool hasSpear = (pr.kind == PromptKind::RespondSlash && hp.weapon && hp.weapon->kind == CardKind::Spear && hp.hand.size() >= 2);
            usable = hasSpear || eng.canPlayCardAsResponse(eng.humanSeat(), i, pr.kind);
        } else if (pr.kind == PromptKind::SkillChoice) {
            usable = (pr.maxCards > 0) && eng.canSelectCardForPrompt(i);
        }
        drawCardWidget(r, handRects[i], hp.hand[i], sel, usable, false);
    }

    // Lightweight flying card-pass animation (Player A -> Player B)
    if (cardPassAnim_.active) {
        drawCardPassAnim(r, eng, seats);
    }

    if (logExpanded_) {
        renderLogOverlay(r, eng);
    } else if (expandedAreaId_ >= 0) {
        ExpandableArea activeArea{};
        if (findExpandedAreaById(eng, seats, expandedAreaId_, activeArea)) {
            drawExpandedDrawer(r, activeArea);
        }
    }
}

void GameUI::drawCardPassAnim(SDL_Renderer* r, const GameEngine& eng, const std::vector<UiRect>& seats) {
    if (!cardPassAnim_.active) return;
    int from = cardPassAnim_.fromSeat;
    int to = cardPassAnim_.toSeat;
    if (from < 0 || from >= eng.numPlayers() || from >= static_cast<int>(seats.size())) {
        return;
    }
    bool toEquip = cardPassAnim_.toEquip;
    bool toDiscard = (!toEquip && to < 0);
    if (!toDiscard && !toEquip && (to >= eng.numPlayers() || to >= static_cast<int>(seats.size()))) {
        return;
    }

    uint32_t elapsed = (lastNowMs_ >= cardPassAnim_.startMs) ? (lastNowMs_ - cardPassAnim_.startMs) : 0u;
    float t = std::clamp(static_cast<float>(elapsed) / static_cast<float>(cardPassAnim_.durationMs), 0.0f, 1.0f);
    float e = 1.0f - (1.0f - t) * (1.0f - t); // Smooth ease-out

    UiRect destRect = toDiscard ? lastCardRect_
                    : (toEquip ? seatEquipRect(eng, from, seats[from]) : seats[to]);
    int x0 = seats[from].x + seats[from].w / 2;
    int y0 = seats[from].y + seats[from].h / 2;
    if (toEquip) {
        if (from == eng.humanSeat()) {
            x0 = 400;
            y0 = 492; // Glide from human hand bar into human equipment area
        } else {
            x0 = seats[from].x + seats[from].w / 2;
            y0 = seats[from].y + 20; // Glide from AI portrait down into their equipment area
        }
    }
    int x1 = destRect.x + destRect.w / 2;
    int y1 = destRect.y + destRect.h / 2;

    int arcLift = static_cast<int>(std::sin(3.1415926f * e) * (toEquip ? 16.0f : 22.0f));
    int cx = x0 + static_cast<int>((x1 - x0) * e);
    int cy = y0 + static_cast<int>((y1 - y0) * e) - arcLift;

    // Crisp opaque trajectory line (jade for equip, cyan-gold for Nullify, gold-green for discard, gold-cinnabar for A->B)
    bool isNullify = (!toEquip && cardPassAnim_.isNullify);
    SDL_SetRenderDrawBlendMode(r, SDL_BLENDMODE_NONE);
    if (toEquip) {
        SDL_SetRenderDrawColor(r, 126, 224, 152, 255);
        SDL_RenderDrawLine(r, x0, y0, cx, cy);
        SDL_SetRenderDrawColor(r, 244, 212, 118, 255);
        SDL_RenderDrawLine(r, x0 + 1, y0, cx + 1, cy);
    } else if (isNullify) {
        SDL_SetRenderDrawColor(r, 112, 220, 255, 255);
        SDL_RenderDrawLine(r, x0, y0, cx, cy);
        SDL_SetRenderDrawColor(r, 252, 226, 128, 255);
        SDL_RenderDrawLine(r, x0 + 1, y0, cx + 1, cy);
    } else if (toDiscard) {
        SDL_SetRenderDrawColor(r, 236, 206, 112, 255);
        SDL_RenderDrawLine(r, x0, y0, cx, cy);
        SDL_SetRenderDrawColor(r, 116, 188, 134, 255);
        SDL_RenderDrawLine(r, x0 + 1, y0, cx + 1, cy);
    } else {
        SDL_SetRenderDrawColor(r, 246, 198, 84, 255);
        SDL_RenderDrawLine(r, x0, y0, cx, cy);
        SDL_SetRenderDrawColor(r, 224, 92, 54, 255);
        SDL_RenderDrawLine(r, x0 + 1, y0, cx + 1, cy);
    }

    // Arrival highlight ring around destination during last third of flight
    if (e > 0.62f && (!toDiscard || eng.prompt().kind != PromptKind::PickGraceCard)) {
        SDL_Color ringCol = toEquip ? SDL_Color{126, 232, 156, 255}
                          : (isNullify ? SDL_Color{120, 228, 255, 255}
                                       : SDL_Color{255, 208, 72, 255});
        drawChamferedBorder(r, UiRect{destRect.x - 2, destRect.y - 2, destRect.w + 4, destRect.h + 4},
                            5, ringCol);
    }

    // Compact flying card (52x72) glides from actor to target seat or common discard area
    int cw = 52, ch = 72;
    UiRect cardRc{std::clamp(cx - cw / 2, 4, 800 - cw - 4),
                  std::clamp(cy - ch / 2, 42, 600 - ch - 4), cw, ch};
    if (cardPassAnim_.hasCard) {
        drawCardWidget(r, cardRc, cardPassAnim_.card, true, true, true);
    } else {
        SDL_SetRenderDrawColor(r, 10, 8, 6, 255);
        SDL_Rect shRight{cardRc.x + cardRc.w, cardRc.y + 3, 2, cardRc.h};
        SDL_Rect shBot{cardRc.x + 2, cardRc.y + cardRc.h, cardRc.w, 3};
        SDL_RenderFillRect(r, &shRight);
        SDL_RenderFillRect(r, &shBot);
        drawChamferedFill(r, cardRc, 3, SDL_Color{48, 34, 24, 255});
        if (texCardBack_) {
            SDL_Rect dst{cardRc.x + 3, cardRc.y + 3, cardRc.w - 6, cardRc.h - 6};
            SDL_RenderCopy(r, texCardBack_, nullptr, &dst);
        }
        drawChamferedBorder(r, cardRc, 3, SDL_Color{252, 212, 92, 255});
    }
}

void GameUI::drawPopupHint(SDL_Renderer* r, const GameEngine& eng) {
    if (popupHint_.kind == HintKind::None) return;
    if (eng.state() != GameState::Playing && eng.state() != GameState::PickGeneral) return;

    if (popupHint_.underline) {
        const UiRect& a = popupHint_.anchor;
        SDL_SetRenderDrawColor(r, 252, 220, 108, 255);
        SDL_RenderDrawLine(r, a.x, a.y + a.h - 1, a.x + a.w, a.y + a.h - 1);
    }

    std::string title, subtitle;
    std::vector<std::string> bodyLines;
    const UiRect anchor = popupHint_.anchor;
    bool preferAbove = (anchor.y > 240);

    constexpr int tipW = 336;
    constexpr int padX = 12;
    constexpr int innerW = tipW - padX * 2;
    constexpr int titlePx = 15;
    constexpr int subPx = 13;
    constexpr int bodyPx = 13;
    constexpr int lineH = 17;

    if (popupHint_.kind == HintKind::Card) {
        if (popupHint_.id < 0 || popupHint_.id >= static_cast<int>(CardKind::COUNT)) return;
        const CardKind ck = popupHint_.hasCard ? popupHint_.card.kind : static_cast<CardKind>(popupHint_.id);
        const CardInfo& ci = cardInfo(ck);
        std::string sr = popupHint_.hasCard
            ? (std::string(" ") + suitSymbol(popupHint_.card.suit) + rankLabel(popupHint_.card.rank))
            : std::string();
        title = (lang_ == Lang::ZH)
            ? (std::string("【") + ci.nameZh + "】" + sr)
            : (std::string("[") + ci.nameEn + "]" + sr);
        if (ci.cat == CardCat::Basic) subtitle = tr(lang_, "基本牌", "Basic Card");
        else if (ci.cat == CardCat::Trick) subtitle = tr(lang_, "锦囊牌", "Trick Card");
        else if (ci.cat == CardCat::DelayTrick) subtitle = tr(lang_, "延时锦囊", "Delay Trick");
        else if (ci.cat == CardCat::Weapon) subtitle = std::string(tr(lang_, "武器 · 攻击范围 ", "Weapon · Range ")) + std::to_string(ci.weaponRange);
        else if (ci.cat == CardCat::Armor) subtitle = tr(lang_, "防具", "Armor");
        else if (ci.cat == CardCat::HorseMinus) subtitle = tr(lang_, "进攻马 (-1 距离)", "Offensive Horse (-1 Dist)");
        else subtitle = tr(lang_, "防御马 (+1 距离)", "Defensive Horse (+1 Dist)");
        bodyLines = wrapTextLines((lang_ == Lang::ZH) ? ci.descZh : ci.descEn, innerW, bodyPx, 7);
    } else if (popupHint_.kind == HintKind::Skill) {
        if (popupHint_.isActiveSkill) {
            ActiveSkillId::Type sk = static_cast<ActiveSkillId::Type>(popupHint_.id);
            const Player& hp = eng.player(eng.humanSeat());
            title = std::string(tr(lang_, "【", "[")) + tr(lang_, skillButtonNameZh(sk), skillButtonNameEn(sk)) + tr(lang_, "】", "]");
            subtitle = tr(lang_, "主动技 · 点击切换发动", "Active Skill · Click to toggle");
            GeneralId skillGen = (hp.general == GeneralId::ZuoCi && hp.zuociMask != GeneralId::COUNT)
                               ? hp.zuociMask : hp.general;
            std::string desc = (sk == ActiveSkillId::SpearSlash)
                ? std::string(tr(lang_, "丈八蛇矛：将任意2张手牌当【杀】使用或打出。", "Serpent Spear: Use any 2 hand cards as a Slash."))
                : std::string(tr(lang_, generalDef(skillGen).skillDescZh, generalDef(skillGen).skillDescEn));
            bodyLines = wrapTextLines(desc, innerW, bodyPx, 7);
        } else {
            if (popupHint_.id < 0 || popupHint_.id >= static_cast<int>(GeneralId::COUNT)) return;
            const GeneralDef& gd = generalDef(static_cast<GeneralId>(popupHint_.id));
            title = std::string(tr(lang_, gd.nameZh, gd.nameEn)) + "  ·  " +
                    tr(lang_, kingdomNameZh(gd.kingdom), kingdomNameEn(gd.kingdom)) +
                    "  (" + std::to_string(gd.maxHp) + " HP)";
            subtitle = std::string(tr(lang_, "【", "[")) + tr(lang_, gd.skillNameZh, gd.skillNameEn) + tr(lang_, "】", "]");
            bodyLines = wrapTextLines(tr(lang_, gd.skillDescZh, gd.skillDescEn), innerW, bodyPx, 7);
        }
    } else if (popupHint_.kind == HintKind::Status) {
        title = tr(lang_, "【翻面】", "[Face-Down]");
        subtitle = tr(lang_, "武将状态", "Character Status");
        bodyLines = wrapTextLines(
            tr(lang_, "武将牌背面朝上，跳过该角色下个回合后翻回正面。",
               "Hero card is face-down; skip this character's next turn to flip back face-up."),
            innerW, bodyPx, 5);
    } else {
        return;
    }

    constexpr int titleBlockH = 19;
    constexpr int subBlockH = 17;
    int tipH = 10 + titleBlockH + subBlockH + 8 + static_cast<int>(bodyLines.size()) * lineH + 10;
    int tx = anchor.x + (anchor.w - tipW) / 2;
    int ty = preferAbove ? (anchor.y - tipH - 8) : (anchor.y + anchor.h + 8);

    // Keep popup beside an open expanded drawer rather than covering its rows
    if (eng.state() == GameState::Playing && !logExpanded_ && expandedAreaId_ >= 0) {
        std::vector<UiRect> seats;
        computeSeatRects(eng.numPlayers(), seats);
        ExpandableArea activeArea{};
        if (findExpandedAreaById(eng, seats, expandedAreaId_, activeArea)) {
            ExpandedDrawerLayout dl = layoutExpandedDrawer(activeArea);
            if (dl.drawerRect.contains(anchor.x + 2, anchor.y + 2)) {
                if (dl.drawerRect.x + dl.drawerRect.w + 8 + tipW <= 794) {
                    tx = dl.drawerRect.x + dl.drawerRect.w + 8;
                    ty = anchor.y - 12;
                } else if (dl.drawerRect.x - 8 - tipW >= 6) {
                    tx = dl.drawerRect.x - 8 - tipW;
                    ty = anchor.y - 12;
                }
            }
        }
    }

    int minY = (eng.state() == GameState::Playing) ? 44 : 8;
    if (ty < minY) ty = anchor.y + anchor.h + 8;
    if (ty + tipH > 594) ty = anchor.y - tipH - 8;
    tx = std::clamp(tx, 6, 800 - tipW - 6);
    ty = std::clamp(ty, minY, 600 - tipH - 6);

    UiRect box{tx, ty, tipW, tipH};
    drawScrollPanel(r, box, SDL_Color{24, 19, 14, 246}, SDL_Color{228, 188, 96, 255}, false);

    font_.drawText(truncateToWidth(title, innerW, titlePx), box.x + padX, box.y + 8, titlePx,
                   SDL_Color{254, 226, 126, 255}, gd::TextAlign::Left);
    font_.drawText(truncateToWidth(subtitle, innerW, subPx), box.x + padX, box.y + 8 + titleBlockH, subPx,
                   SDL_Color{174, 212, 168, 255}, gd::TextAlign::Left);

    int divY = box.y + 8 + titleBlockH + subBlockH + 2;
    SDL_SetRenderDrawColor(r, 126, 102, 62, 255);
    SDL_RenderDrawLine(r, box.x + padX, divY, box.x + box.w - padX, divY);

    int ly = divY + 6;
    for (const auto& ln : bodyLines) {
        font_.drawText(ln, box.x + padX, ly, bodyPx, SDL_Color{236, 224, 196, 255}, gd::TextAlign::Left);
        ly += lineH;
    }
}

UiRect GameUI::seatEquipRect(const GameEngine& eng, int seat, UiRect rc) const {
    bool isHumanSeat = (seat == eng.humanSeat());
    int pSize = isHumanSeat ? 54 : (rc.w <= 148 ? 40 : 44);
    int curY = std::max(rc.y + 10 + pSize + 4, rc.y + 46 + 15);
    return UiRect{rc.x + 7, curY, rc.w - 14, 16};
}

void GameUI::buildSeatExpandableAreas(const GameEngine& eng, int seat, UiRect rc, std::vector<ExpandableArea>& out) {
    out.clear();
    if (seat < 0 || seat >= eng.numPlayers()) return;
    const Player& p = eng.player(seat);
    if (!p.alive) return;

    const GeneralDef& gdDef = generalDef(p.general);
    UiRect eqBase = seatEquipRect(eng, seat, rc);
    int curY = eqBase.y;
    int subPx = (lang_ == Lang::ZH) ? 13 : 11;
    int innerW = eqBase.w;
    std::string gName = (lang_ == Lang::ZH) ? gdDef.nameZh : gdDef.nameEn;

    // 1. Equipment area (full card names + 12x12 icons + per-card hover tooltip)
    if (p.weapon || p.armor || p.horseMinus || p.horsePlus) {
        ExpandableArea eq;
        eq.id = seat * 4 + 0;
        eq.rect = eqBase;
        eq.fontSize = subPx;
        eq.title = gName + tr(lang_, " · 装备区", " · Equipment");
        auto addEq = [&](int iconKind, int eqIdx, const Card& c, SDL_Color col) {
            const CardInfo& ci = cardInfo(c.kind);
            InspectChip chip;
            chip.iconKind = iconKind;
            chip.equipCardIdx = (seat == eng.humanSeat()) ? eqIdx : -1;
            chip.label = (lang_ == Lang::ZH) ? ci.nameZh : ci.nameEn;
            chip.color = col;
            chip.hint = PopupHint::makeCardInstance(c, {}, true);
            eq.items.push_back(std::move(chip));
        };
        if (p.weapon) addEq(0, kEquipIdxWeapon, *p.weapon, SDL_Color{242, 218, 152, 255});
        if (p.armor) addEq(1, kEquipIdxArmor, *p.armor, SDL_Color{150, 224, 168, 255});
        if (p.horseMinus) addEq(2, kEquipIdxHorseMinus, *p.horseMinus, SDL_Color{248, 178, 128, 255});
        if (p.horsePlus) addEq(3, kEquipIdxHorsePlus, *p.horsePlus, SDL_Color{172, 212, 246, 255});
        out.push_back(std::move(eq));
        curY += 16;
    }

    // 2. Judge & Status area (full names + per-badge hover tooltip)
    bool hasSpecialState = !p.tianCards.empty() || !p.buquCards.empty() ||
                           (p.general == GeneralId::ZuoCi && !p.skillDisabled);
    if ((!p.judgeZone.empty() || p.chained || p.flipped || p.wineActive || hasSpecialState) && curY + 14 <= rc.y + rc.h - 4) {
        ExpandableArea st;
        st.id = seat * 4 + 1;
        st.rect = UiRect{rc.x + 7, curY, innerW, 16};
        st.fontSize = subPx;
        st.title = gName + tr(lang_, " · 判定与状态", " · Judge & Status");
        if (p.general == GeneralId::ZuoCi && !p.skillDisabled) {
            const GeneralDef& md = generalDef(p.zuociMask);
            InspectChip chip;
            chip.label = (lang_ == Lang::ZH)
                ? (std::string("化身:") + md.nameZh)
                : (std::string("Form:") + md.nameEn);
            chip.color = SDL_Color{176, 232, 255, 255};
            chip.hint = PopupHint::makeSkill(p.zuociMask, {}, true);
            st.items.push_back(std::move(chip));
        }
        if (!p.tianCards.empty()) {
            InspectChip chip;
            chip.label = (lang_ == Lang::ZH)
                ? ("田x" + std::to_string(p.tianCards.size()))
                : ("Field x" + std::to_string(p.tianCards.size()));
            chip.color = SDL_Color{198, 232, 134, 255};
            chip.hint = PopupHint::makeSkill(GeneralId::DengAi, {}, true);
            st.items.push_back(std::move(chip));
        }
        if (!p.buquCards.empty()) {
            std::string ranks;
            for (size_t bi = 0; bi < p.buquCards.size(); ++bi) {
                if (bi > 0) ranks += ",";
                ranks += rankLabel(p.buquCards[bi].rank);
            }
            InspectChip chip;
            chip.label = (lang_ == Lang::ZH)
                ? ("不屈(" + ranks + ")")
                : ("Buqu(" + ranks + ")");
            chip.color = SDL_Color{255, 166, 136, 255};
            chip.hint = PopupHint::makeSkill(GeneralId::ZhouTai, {}, true);
            st.items.push_back(std::move(chip));
        }
        for (const auto& jc : p.judgeZone) {
            const CardInfo& ci = cardInfo(jc.kind);
            InspectChip chip;
            chip.label = (lang_ == Lang::ZH)
                ? (std::string("【") + ci.nameZh + "】")
                : (std::string("[") + ci.nameEn + "]");
            chip.color = SDL_Color{248, 192, 84, 255};
            chip.hint = PopupHint::makeCardInstance(jc, {}, true);
            st.items.push_back(std::move(chip));
        }
        if (p.chained) {
            InspectChip chip;
            chip.label = tr(lang_, "【铁索连环】", "[Iron Chain]");
            chip.color = SDL_Color{216, 172, 124, 255};
            chip.hint = PopupHint::makeCardKeyword(CardKind::IronChain, {}, true);
            st.items.push_back(std::move(chip));
        }
        if (p.flipped) {
            InspectChip chip;
            chip.label = tr(lang_, "【翻面】", "[Face-Down]");
            chip.color = SDL_Color{214, 152, 238, 255};
            chip.hint = PopupHint::makeStatus(0, {}, true);
            st.items.push_back(std::move(chip));
        }
        if (p.wineActive) {
            InspectChip chip;
            chip.label = tr(lang_, "【酒】", "[Wine]");
            chip.color = SDL_Color{246, 126, 108, 255};
            chip.hint = PopupHint::makeCardKeyword(CardKind::Wine, {}, true);
            st.items.push_back(std::move(chip));
        }
        out.push_back(std::move(st));
    }
}

ExpandableLayout GameUI::layoutExpandableArea(const ExpandableArea& area) {
    ExpandableLayout lay;
    if (area.items.empty()) return lay;

    const int gap = 5;
    auto chipFullWidth = [&](const InspectChip& ch) -> int {
        int iconW = (ch.iconKind >= 0) ? 14 : 0;
        return iconW + font_.measureText(ch.label, area.fontSize);
    };

    // Fast path: check if all items fit in full without expanding
    int totalW = 0;
    for (size_t i = 0; i < area.items.size(); ++i) {
        if (i > 0) totalW += gap;
        totalW += chipFullWidth(area.items[i]);
    }
    if (totalW <= area.rect.w) {
        int x = area.rect.x;
        for (size_t i = 0; i < area.items.size(); ++i) {
            int w = chipFullWidth(area.items[i]);
            lay.inlineChips.push_back({i, UiRect{x, area.rect.y, w, area.rect.h}, area.items[i].label});
            x += w + gap;
        }
        return lay;
    }

    // Overflow path: reserve a compact gilded expand badge at the right edge
    lay.overflowed = true;
    int btnPx = 11;
    std::string probeBtn = "+" + std::to_string(area.items.size()) + "v";
    int btnW = std::max(24, font_.measureText(probeBtn, btnPx) + 8);
    int contentLimit = area.rect.x + std::max(0, area.rect.w - btnW - 3);

    int x = area.rect.x;
    size_t placedFull = 0;
    for (size_t i = 0; i < area.items.size(); ++i) {
        int w = chipFullWidth(area.items[i]);
        if (x + w <= contentLimit) {
            lay.inlineChips.push_back({i, UiRect{x, area.rect.y, w, area.rect.h}, area.items[i].label});
            x += w + gap;
            ++placedFull;
        } else {
            // Always show at least the first item (truncated cleanly) if nothing fit yet
            if (i == 0 && contentLimit > x + 16) {
                int iconW = (area.items[0].iconKind >= 0) ? 14 : 0;
                int avail = contentLimit - x - iconW;
                if (avail > 6) {
                    std::string trunc = truncateToWidth(area.items[0].label, avail, area.fontSize);
                    int tw = iconW + font_.measureText(trunc, area.fontSize);
                    lay.inlineChips.push_back({0, UiRect{x, area.rect.y, tw, area.rect.h}, trunc});
                }
            }
            break;
        }
    }

    int hidden = static_cast<int>(area.items.size()) - static_cast<int>(placedFull);
    lay.expandBtnLabel = (hidden > 0 && placedFull > 0)
        ? ("+" + std::to_string(hidden))
        : tr(lang_, "全", "All");
    int actualBtnW = std::max(22, font_.measureText(lay.expandBtnLabel, btnPx) + 8);
    lay.expandBtnRect = UiRect{area.rect.x + area.rect.w - actualBtnW, area.rect.y, actualBtnW, area.rect.h - 1};
    return lay;
}

ExpandedDrawerLayout GameUI::layoutExpandedDrawer(const ExpandableArea& area) {
    ExpandedDrawerLayout dl;
    int rowPx = 13;
    int titlePx = 13;
    int maxW = font_.measureText(area.title, titlePx) + 20;
    for (const auto& ch : area.items) {
        int iconW = (ch.iconKind >= 0) ? 16 : 0;
        int w = iconW + font_.measureText(ch.label, rowPx) + 22;
        if (w > maxW) maxW = w;
    }
    int drawerW = std::clamp(maxW, 168, 250);
    int rowH = 22;
    int headerH = 24;
    int drawerH = headerH + static_cast<int>(area.items.size()) * rowH + 8;

    int dx = std::clamp(area.rect.x, 6, 800 - drawerW - 6);
    int dy = area.rect.y + area.rect.h + 2;
    if (dy + drawerH > 594) {
        dy = area.rect.y - drawerH - 2;
    }
    dy = std::clamp(dy, 44, 600 - drawerH - 6);

    dl.drawerRect = UiRect{dx, dy, drawerW, drawerH};
    int ry = dy + headerH + 2;
    for (size_t i = 0; i < area.items.size(); ++i) {
        dl.rows.push_back({i, UiRect{dx + 6, ry, drawerW - 12, rowH - 2}});
        ry += rowH;
    }
    return dl;
}

void GameUI::drawExpandableArea(SDL_Renderer* r, const ExpandableArea& area) {
    ExpandableLayout lay = layoutExpandableArea(area);
    for (const auto& pc : lay.inlineChips) {
        const InspectChip& ch = area.items[pc.itemIdx];
        bool eqSelected = (ch.equipCardIdx >= 0 &&
            std::find(selectedHand_.begin(), selectedHand_.end(), ch.equipCardIdx) != selectedHand_.end());
        if (eqSelected) {
            SDL_Rect sr{pc.rect.x - 2, pc.rect.y - 1, pc.rect.w + 4, pc.rect.h + 1};
            SDL_SetRenderDrawColor(r, 122, 92, 28, 255);
            SDL_RenderFillRect(r, &sr);
            SDL_SetRenderDrawColor(r, 255, 224, 102, 255);
            SDL_RenderDrawRect(r, &sr);
        }
        int tx = pc.rect.x;
        if (ch.iconKind >= 0) {
            drawEquipIcon(r, tx, pc.rect.y + 1, ch.iconKind);
            tx += 14;
        }
        font_.drawText(pc.shownText, tx, pc.rect.y, area.fontSize,
                       eqSelected ? SDL_Color{255, 248, 192, 255} : ch.color, gd::TextAlign::Left);
    }
    if (lay.overflowed) {
        bool isOpen = (expandedAreaId_ == area.id);
        UiRect b = lay.expandBtnRect;
        SDL_Rect br{b.x, b.y, b.w, b.h};
        SDL_SetRenderDrawColor(r, isOpen ? 168 : 74, isOpen ? 118 : 54, isOpen ? 36 : 30, 255);
        SDL_RenderFillRect(r, &br);
        SDL_SetRenderDrawColor(r, isOpen ? 255 : 216, isOpen ? 228 : 176, isOpen ? 120 : 88, 255);
        SDL_RenderDrawRect(r, &br);
        font_.drawText(lay.expandBtnLabel, b.x + b.w / 2, b.y + 1, 11,
                       SDL_Color{255, 244, 212, 255}, gd::TextAlign::Center);
    }
}

void GameUI::drawExpandedDrawer(SDL_Renderer* r, const ExpandableArea& area) {
    ExpandedDrawerLayout dl = layoutExpandedDrawer(area);
    drawScrollPanel(r, dl.drawerRect, SDL_Color{26, 21, 15, 250}, SDL_Color{232, 192, 98, 255}, false);

    font_.drawText(truncateToWidth(area.title, dl.drawerRect.w - 16, 13),
                   dl.drawerRect.x + 8, dl.drawerRect.y + 5, 13,
                   SDL_Color{252, 224, 132, 255}, gd::TextAlign::Left);
    SDL_SetRenderDrawColor(r, 128, 102, 62, 255);
    SDL_RenderDrawLine(r, dl.drawerRect.x + 8, dl.drawerRect.y + 22,
                       dl.drawerRect.x + dl.drawerRect.w - 8, dl.drawerRect.y + 22);

    int rowPx = 13;
    for (const auto& [idx, rowRc] : dl.rows) {
        const InspectChip& ch = area.items[idx];
        bool hovered = (popupHint_.kind != HintKind::None && popupHint_.anchor == rowRc);
        bool eqSelected = (ch.equipCardIdx >= 0 &&
            std::find(selectedHand_.begin(), selectedHand_.end(), ch.equipCardIdx) != selectedHand_.end());
        if (eqSelected) {
            SDL_Rect hr{rowRc.x, rowRc.y, rowRc.w, rowRc.h};
            SDL_SetRenderDrawColor(r, 122, 92, 28, 255);
            SDL_RenderFillRect(r, &hr);
            SDL_SetRenderDrawColor(r, 255, 224, 102, 255);
            SDL_RenderDrawRect(r, &hr);
        } else if (hovered) {
            SDL_Rect hr{rowRc.x, rowRc.y, rowRc.w, rowRc.h};
            SDL_SetRenderDrawColor(r, 78, 60, 32, 255);
            SDL_RenderFillRect(r, &hr);
        }
        int tx = rowRc.x + 4;
        if (ch.iconKind >= 0) {
            drawEquipIcon(r, tx, rowRc.y + 4, ch.iconKind);
            tx += 16;
        }
        font_.drawText(truncateToWidth(ch.label, rowRc.x + rowRc.w - tx - 4, rowPx),
                       tx, rowRc.y + 2, rowPx, ch.color, gd::TextAlign::Left);
    }
}

bool GameUI::findExpandedAreaById(const GameEngine& eng, const std::vector<UiRect>& seats, int areaId, ExpandableArea& out) {
    if (areaId < 0) return false;
    int seat = areaId / 4;
    if (seat < 0 || seat >= eng.numPlayers() || seat >= static_cast<int>(seats.size())) return false;
    std::vector<ExpandableArea> areas;
    buildSeatExpandableAreas(eng, seat, seats[seat], areas);
    for (auto& a : areas) {
        if (a.id == areaId) {
            out = std::move(a);
            return true;
        }
    }
    return false;
}

void GameUI::scrollLog(int delta, int totalLines) {
    constexpr int kPageLines = 18;
    int maxOffset = std::max(0, totalLines - kPageLines);
    logScrollOffset_ = std::clamp(logScrollOffset_ + delta, 0, maxOffset);
    popupHint_ = PopupHint{};
    dirty_ = true;
}

void GameUI::renderLogOverlay(SDL_Renderer* r, const GameEngine& eng) {
    // Crisp opaque retro DOS modal frame (zero full-screen alpha-blend overdraw)
    drawChamferedBorder(r, UiRect{logPanelRect_.x - 3, logPanelRect_.y - 3, logPanelRect_.w + 6, logPanelRect_.h + 6},
                        0, SDL_Color{12, 10, 8, 255});
    drawScrollPanel(r, logPanelRect_, SDL_Color{26, 20, 15, 255}, SDL_Color{228, 188, 96, 255}, true);

    const auto& log = eng.actionLog();
    int total = static_cast<int>(log.size());
    constexpr int kPageLines = 18;
    int maxOffset = std::max(0, total - kPageLines);
    int offset = std::clamp(logScrollOffset_, 0, maxOffset);
    int endIdx = total - offset;
    int startIdx = std::max(0, endIdx - kPageLines);

    std::string title = std::string(tr(lang_, "完整战报", "Full Battle History"));
    if (total > 0) {
        title += "  (" + std::to_string(startIdx + 1) + "-" + std::to_string(endIdx) + "/" + std::to_string(total) + ")";
    }
    font_.drawText(title, logPanelRect_.x + 18, logPanelRect_.y + 15, 18,
                   SDL_Color{252, 224, 134, 255}, gd::TextAlign::Left);
    drawSealButton(r, btnLogClose_, tr(lang_, "关 闭", "Close"), true, true, 15);

    SDL_SetRenderDrawColor(r, 146, 118, 70, 255);
    SDL_RenderDrawLine(r, logPanelRect_.x + 14, logPanelRect_.y + 44,
                       logPanelRect_.x + logPanelRect_.w - 14, logPanelRect_.y + 44);

    if (total == 0) {
        font_.drawText(tr(lang_, "暂无战报记录", "No battle history yet"),
                       400, logPanelRect_.y + 220, 18, SDL_Color{184, 168, 138, 255}, gd::TextAlign::Center);
    } else {
        int linePx = (lang_ == Lang::ZH) ? 15 : 13;
        int ly = logPanelRect_.y + 52;
        for (int i = startIdx; i < endIdx; ++i) {
            const auto& entry = log[i];
            std::string prefix = "#" + std::to_string(i + 1) + "  ";
            const std::string& raw = (lang_ == Lang::ZH) ? entry.zh : entry.en;
            std::string txt = truncateToWidth(prefix + raw, logPanelRect_.w - 36, linePx);
            bool isLatest = (i == total - 1);
            SDL_Color lc = isLatest ? SDL_Color{252, 232, 162, 255}
                         : ((i % 2 == 0) ? SDL_Color{232, 220, 194, 255} : SDL_Color{202, 190, 164, 255});
            font_.drawText(txt, logPanelRect_.x + 18, ly + (i - startIdx) * 21, linePx, lc, gd::TextAlign::Left);
        }
    }

    SDL_SetRenderDrawColor(r, 112, 90, 56, 255);
    SDL_RenderDrawLine(r, logPanelRect_.x + 14, logPanelRect_.y + logPanelRect_.h - 56,
                       logPanelRect_.x + logPanelRect_.w - 14, logPanelRect_.y + logPanelRect_.h - 56);

    drawSealButton(r, btnLogUp_, tr(lang_, "▲ 上翻", "Up"), offset < maxOffset, false, 15);
    drawSealButton(r, btnLogDown_, tr(lang_, "▼ 下翻", "Down"), offset > 0, false, 15);
    drawSealButton(r, btnLogBottom_, tr(lang_, "最 新", "Latest"), offset > 0, false, 15);
}

void GameUI::renderGameOver(SDL_Renderer* r, const GameEngine& eng) {
    renderPlaying(r, eng);
    drawScrollPanel(r, UiRect{176, 146, 448, 258}, SDL_Color{24, 18, 13, 246}, SDL_Color{238, 198, 96, 255}, true);

    Role hr = eng.player(eng.humanSeat()).role;
    bool humanWon = (eng.winner() == WinnerSide::LordAndLoyalist && (hr == Role::Lord || hr == Role::Loyalist)) ||
                    (eng.winner() == WinnerSide::Rebels && hr == Role::Rebel) ||
                    (eng.winner() == WinnerSide::Renegade && hr == Role::Renegade);

    if (texSeal_) {
        SDL_Rect sl{372, 162, 56, 56};
        SDL_RenderCopy(r, texSeal_, nullptr, &sl);
        SDL_SetRenderDrawColor(r, 224, 186, 98, 255);
        SDL_RenderDrawRect(r, &sl);
    }

    font_.drawText(humanWon ? tr(lang_, "凯旋大捷！", "VICTORY!") : tr(lang_, "兵败身死", "DEFEAT"),
                   400, 226, 32, humanWon ? SDL_Color{252, 220, 96, 255} : SDL_Color{228, 76, 62, 255}, gd::TextAlign::Center);

    const char* winZh = (eng.winner() == WinnerSide::LordAndLoyalist) ? "主公与忠臣阵营获胜"
                      : (eng.winner() == WinnerSide::Rebels) ? "反贼阵营获胜" : "内奸获胜";
    const char* winEn = (eng.winner() == WinnerSide::LordAndLoyalist) ? "Lord & Loyalists Win"
                      : (eng.winner() == WinnerSide::Rebels) ? "Rebels Win" : "Renegade Wins";
    font_.drawText(tr(lang_, winZh, winEn), 400, 272, 22, SDL_Color{240, 226, 194, 255}, gd::TextAlign::Center);

    drawSealButton(r, UiRect{216, 326, 168, 46}, tr(lang_, "再来一局", "Play Again"), true, true, 18);
    drawSealButton(r, UiRect{416, 326, 168, 46}, tr(lang_, "返回主菜单", "Main Menu"), true, false, 18);
}

void GameUI::render(SDL_Renderer* renderer, const GameEngine& eng) {
    switch (eng.state()) {
        case GameState::Title:       renderTitle(renderer); break;
        case GameState::PickGeneral: renderPickGeneral(renderer, eng); break;
        case GameState::Playing:     renderPlaying(renderer, eng); break;
        case GameState::GameOver:    renderGameOver(renderer, eng); break;
    }
    if (popupHint_.kind != HintKind::None) {
        drawPopupHint(renderer, eng);
    }
    SDL_RenderPresent(renderer);
    dirty_ = false;
}

void GameUI::startCardPassAnim(uint32_t nowMs, const CardPassEvent& ev) {
    cardPassAnim_.active = true;
    cardPassAnim_.fromSeat = ev.fromSeat;
    cardPassAnim_.toSeat = ev.toSeat;
    cardPassAnim_.card = ev.card;
    cardPassAnim_.hasCard = ev.hasCard;
    cardPassAnim_.toEquip = ev.toEquip;
    cardPassAnim_.isNullify = ev.isNullify;
    cardPassAnim_.startMs = nowMs;
    cardPassAnim_.durationMs = 850;
    cardPassAnim_.lastFrameMs = nowMs;
    dirty_ = true;
}

void GameUI::syncCardPassAnim(uint32_t nowMs, const GameEngine& eng) {
    uint32_t latestSeq = eng.cardPassSeq();
    if (latestSeq == seenPassSeq_) return;
    if (fastMode_ || eng.state() != GameState::Playing) {
        seenPassSeq_ = latestSeq;
        passQueue_.clear();
        if (cardPassAnim_.active) {
            cardPassAnim_.active = false;
            dirty_ = true;
        }
        return;
    }
    for (const auto& ev : eng.cardPassQueue()) {
        if (ev.seq <= seenPassSeq_) continue;
        bool validPass = (!ev.toEquip && ev.fromSeat >= 0 && ev.toSeat >= 0 && ev.fromSeat != ev.toSeat);
        bool validSelfToDiscard = (!ev.toEquip && ev.fromSeat >= 0 && ev.toSeat == -1 && ev.hasCard);
        bool validEquip = (ev.toEquip && ev.fromSeat >= 0 && ev.hasCard);
        if (validPass || validSelfToDiscard || validEquip) {
            passQueue_.push_back(ev);
            if (passQueue_.size() > 8) {
                passQueue_.pop_front();
            }
        }
    }
    seenPassSeq_ = latestSeq;
    if (!cardPassAnim_.active && !passQueue_.empty()) {
        CardPassEvent next = passQueue_.front();
        passQueue_.pop_front();
        startCardPassAnim(nowMs, next);
    }
}

std::string GameUI::currentPromptText(const GameEngine& eng, int& outMaxW, int& outPx) const {
    const PendingPrompt& pr = eng.prompt();
    outMaxW = (pr.kind == PromptKind::PlayPhase) ? 328
            : (pr.kind == PromptKind::DiscardPhase) ? 446
            : (pr.kind == PromptKind::SkillChoice && pr.isSuitChoice) ? 334
            : (pr.kind == PromptKind::SkillChoice && !pr.altLabelZh.empty()) ? 288
            : (pr.kind == PromptKind::SkillChoice && !pr.canSkip) ? 446
            : 382;
    outPx = (lang_ == Lang::ZH) ? 15 : 13;
    std::string promptMsg = (pr.kind != PromptKind::None)
        ? ((lang_ == Lang::ZH) ? pr.msgZh : pr.msgEn)
        : (paused_ ? std::string(tr(lang_, "游戏已暂停 — 点顶部「继续」或按空格恢复", "Paused — click Play or press Space to resume"))
                   : std::string(tr(lang_, "等待其他武将行动...", "Waiting for other generals...")));
    if (pr.kind == PromptKind::PlayPhase && activeSkill_ != ActiveSkillId::None && eng.skillNeedsTwoTargets(activeSkill_)) {
        promptMsg = tr(lang_, "请选择2名目标武将，然后点出牌", "Pick 2 target generals, then Play");
    } else if (pr.kind == PromptKind::PlayPhase && activeSkill_ == ActiveSkillId::None && selectedHand_.size() == 1) {
        const Player& hp = eng.player(eng.humanSeat());
        int idx = selectedHand_[0];
        if (idx >= 0 && idx < static_cast<int>(hp.hand.size()) && hp.hand[idx].kind == CardKind::IronChain) {
            promptMsg = tr(lang_, "铁索连环：选1-2名目标点出牌，或直接点重铸", "Iron Chain: pick 1-2 targets & Play, or Recast");
        }
    }
    return promptMsg;
}

namespace {
struct KeywordEntry {
    std::string token;
    HintKind kind;
    int index;
};

const std::vector<KeywordEntry>& getKeywordTable(Lang lang) {
    static std::vector<KeywordEntry> zhTable;
    static std::vector<KeywordEntry> enTable;
    auto& tbl = (lang == Lang::ZH) ? zhTable : enTable;
    if (!tbl.empty()) return tbl;

    auto addToken = [&](const std::string& tok, HintKind kind, int idx) {
        if (tok.empty()) return;
        for (const auto& e : tbl) {
            if (e.token == tok) return;
        }
        tbl.push_back(KeywordEntry{tok, kind, idx});
    };

    for (int k = 0; k < static_cast<int>(CardKind::COUNT); ++k) {
        const CardInfo& ci = cardInfo(static_cast<CardKind>(k));
        addToken((lang == Lang::ZH) ? ci.nameZh : ci.nameEn, HintKind::Card, k);
    }
    for (int g = 0; g < static_cast<int>(GeneralId::COUNT); ++g) {
        const GeneralDef& gd = generalDef(static_cast<GeneralId>(g));
        const std::string sk = (lang == Lang::ZH) ? gd.skillNameZh : gd.skillNameEn;
        size_t pos = 0;
        while (pos < sk.size()) {
            size_t slash = sk.find('/', pos);
            std::string part = (slash == std::string::npos) ? sk.substr(pos) : sk.substr(pos, slash - pos);
            while (!part.empty() && part.front() == ' ') part.erase(part.begin());
            while (!part.empty() && part.back() == ' ') part.pop_back();
            addToken(part, HintKind::Skill, g);
            if (slash == std::string::npos) break;
            pos = slash + 1;
        }
        addToken((lang == Lang::ZH) ? gd.nameZh : gd.nameEn, HintKind::Skill, g);
    }
    addToken((lang == Lang::ZH) ? "翻面" : "Face-Down", HintKind::Status, 0);

    std::sort(tbl.begin(), tbl.end(), [](const KeywordEntry& a, const KeywordEntry& b) {
        if (a.token.size() != b.token.size()) return a.token.size() > b.token.size();
        return a.token < b.token;
    });
    return tbl;
}

bool matchTokenAt(const std::string& text, size_t pos, const std::string& tok, Lang lang) {
    if (pos + tok.size() > text.size()) return false;
    if (lang == Lang::EN) {
        if (pos > 0 && std::isalnum(static_cast<unsigned char>(text[pos - 1]))) return false;
        if (pos + tok.size() < text.size() && std::isalnum(static_cast<unsigned char>(text[pos + tok.size()]))) return false;
        for (size_t i = 0; i < tok.size(); ++i) {
            if (std::tolower(static_cast<unsigned char>(text[pos + i])) !=
                std::tolower(static_cast<unsigned char>(tok[i]))) {
                return false;
            }
        }
        return true;
    }
    if (text.compare(pos, tok.size(), tok) != 0) return false;
    // Avoid matching single-char "杀" inside "击杀"
    if (tok == "杀" && pos >= 3 && text.compare(pos - 3, 3, "击") == 0) return false;
    return true;
}
} // namespace

bool GameUI::findKeywordInWrappedText(const std::vector<std::string>& lines, int textX, int textY, int lineH, int fontSize, int mx, int my, PopupHint& out) {
    if (lines.empty() || mx < textX || my < textY) return false;
    int totalH = static_cast<int>(lines.size()) * lineH;
    if (my >= textY + totalH) return false;
    int hoverLine = (my - textY) / lineH;
    if (hoverLine < 0 || hoverLine >= static_cast<int>(lines.size())) return false;

    std::string full;
    struct LineSpan { size_t start; size_t end; };
    std::vector<LineSpan> spans;
    spans.reserve(lines.size());
    for (size_t i = 0; i < lines.size(); ++i) {
        if (i > 0 && lang_ == Lang::EN) full.push_back(' ');
        size_t s = full.size();
        full += lines[i];
        spans.push_back({s, full.size()});
    }

    const LineSpan& hSpan = spans[hoverLine];
    const auto& tbl = getKeywordTable(lang_);
    size_t pos = 0;
    while (pos < full.size()) {
        const KeywordEntry* matched = nullptr;
        for (const auto& entry : tbl) {
            if (matchTokenAt(full, pos, entry.token, lang_)) {
                matched = &entry;
                break;
            }
        }
        if (matched) {
            size_t tokStart = pos;
            size_t tokEnd = pos + matched->token.size();
            size_t ovStart = std::max(tokStart, hSpan.start);
            size_t ovEnd = std::min(tokEnd, hSpan.end);
            if (ovStart < ovEnd) {
                size_t localStart = ovStart - hSpan.start;
                size_t localLen = ovEnd - ovStart;
                const std::string& hLineStr = lines[hoverLine];
                int kx = textX + font_.measureText(hLineStr.substr(0, localStart), fontSize);
                int kw = font_.measureText(hLineStr.substr(localStart, localLen), fontSize);
                if (mx >= kx - 2 && mx < kx + kw + 2) {
                    UiRect anchor{kx, textY + hoverLine * lineH, kw, lineH};
                    if (matched->kind == HintKind::Card) {
                        out = PopupHint::makeCardKeyword(static_cast<CardKind>(matched->index), anchor, true);
                    } else if (matched->kind == HintKind::Skill) {
                        out = PopupHint::makeSkill(static_cast<GeneralId>(matched->index), anchor, true);
                    } else {
                        out = PopupHint::makeStatus(matched->index, anchor, true);
                    }
                    return true;
                }
            }
            pos = tokEnd;
        } else {
            unsigned char b = static_cast<unsigned char>(full[pos]);
            size_t step = 1;
            if ((b & 0x80) == 0) step = 1;
            else if ((b & 0xE0) == 0xC0) step = 2;
            else if ((b & 0xF0) == 0xE0) step = 3;
            else if ((b & 0xF8) == 0xF0) step = 4;
            pos += std::min(step, full.size() - pos);
        }
    }
    return false;
}

void GameUI::collectKeywordsInWrappedText(const std::vector<std::string>& lines, int textX, int textY, int lineH, int fontSize, std::vector<std::pair<UiRect, PopupHint>>& out) {
    out.clear();
    if (lines.empty()) return;

    std::string full;
    struct LineSpan { size_t start; size_t end; };
    std::vector<LineSpan> spans;
    spans.reserve(lines.size());
    for (size_t i = 0; i < lines.size(); ++i) {
        if (i > 0 && lang_ == Lang::EN) full.push_back(' ');
        size_t s = full.size();
        full += lines[i];
        spans.push_back({s, full.size()});
    }

    const auto& tbl = getKeywordTable(lang_);
    size_t pos = 0;
    while (pos < full.size()) {
        const KeywordEntry* matched = nullptr;
        for (const auto& entry : tbl) {
            if (matchTokenAt(full, pos, entry.token, lang_)) {
                matched = &entry;
                break;
            }
        }
        if (matched) {
            size_t tokStart = pos;
            size_t tokEnd = pos + matched->token.size();
            for (size_t li = 0; li < spans.size(); ++li) {
                size_t ovStart = std::max(tokStart, spans[li].start);
                size_t ovEnd = std::min(tokEnd, spans[li].end);
                if (ovStart < ovEnd) {
                    size_t localStart = ovStart - spans[li].start;
                    size_t localLen = ovEnd - ovStart;
                    const std::string& lineStr = lines[li];
                    int kx = textX + font_.measureText(lineStr.substr(0, localStart), fontSize);
                    int kw = font_.measureText(lineStr.substr(localStart, localLen), fontSize);
                    UiRect anchor{kx, textY + static_cast<int>(li) * lineH, kw, lineH};
                    UiRect hitRc{kx - 2, anchor.y, kw + 4, lineH};
                    PopupHint h{};
                    if (matched->kind == HintKind::Card) {
                        h = PopupHint::makeCardKeyword(static_cast<CardKind>(matched->index), anchor, true);
                    } else if (matched->kind == HintKind::Skill) {
                        h = PopupHint::makeSkill(static_cast<GeneralId>(matched->index), anchor, true);
                    } else {
                        h = PopupHint::makeStatus(matched->index, anchor, true);
                    }
                    out.push_back({hitRc, h});
                }
            }
            pos = tokEnd;
        } else {
            unsigned char b = static_cast<unsigned char>(full[pos]);
            size_t step = 1;
            if ((b & 0x80) == 0) step = 1;
            else if ((b & 0xE0) == 0xC0) step = 2;
            else if ((b & 0xF0) == 0xE0) step = 3;
            else if ((b & 0xF8) == 0xF0) step = 4;
            pos += std::min(step, full.size() - pos);
        }
    }
}

bool GameUI::findKeywordInText(const std::string& text, int textX, int textY, int lineH, int fontSize, int mx, int my, PopupHint& out) {
    if (text.empty()) return false;
    std::vector<std::string> single{text};
    return findKeywordInWrappedText(single, textX, textY, lineH, fontSize, mx, my, out);
}

void GameUI::updateHover(int mx, int my, const GameEngine& eng, bool allowAutoExpand) {
    lastMouseX_ = mx;
    lastMouseY_ = my;
    PopupHint next{};
    int nextPickIdx = -1;
    if (eng.state() == GameState::PickGeneral) {
        ensurePickGeneralCache(eng);
        for (size_t i = 0; i < cachedPickCards_.size(); ++i) {
            const CachedPickCard& cc = cachedPickCards_[i];
            if (!cc.cardRect.contains(mx, my)) continue;
            nextPickIdx = static_cast<int>(i);
            if (cc.skillRect.contains(mx, my)) {
                next = PopupHint::makeSkill(cc.id, cc.skillRect, true);
            } else {
                for (const auto& [hitRc, hint] : cc.kwHits) {
                    if (hitRc.contains(mx, my)) {
                        next = hint;
                        break;
                    }
                }
            }
            break;
        }
    } else if (eng.state() == GameState::Playing && logExpanded_) {
        const auto& log = eng.actionLog();
        int total = static_cast<int>(log.size());
        constexpr int kPageLines = 18;
        int maxOffset = std::max(0, total - kPageLines);
        int offset = std::clamp(logScrollOffset_, 0, maxOffset);
        int endIdx = total - offset;
        int startIdx = std::max(0, endIdx - kPageLines);
        int linePx = (lang_ == Lang::ZH) ? 15 : 13;
        int ly = logPanelRect_.y + 52;
        for (int i = startIdx; i < endIdx; ++i) {
            int rowY = ly + (i - startIdx) * 21;
            if (my >= rowY && my < rowY + 20) {
                const auto& entry = log[i];
                std::string prefix = "#" + std::to_string(i + 1) + "  ";
                const std::string& raw = (lang_ == Lang::ZH) ? entry.zh : entry.en;
                std::string txt = truncateToWidth(prefix + raw, logPanelRect_.w - 36, linePx);
                findKeywordInText(txt, logPanelRect_.x + 18, rowY, 20, linePx, mx, my, next);
                break;
            }
        }
    } else if (eng.state() == GameState::Playing) {
        const Player& hp = eng.player(eng.humanSeat());
        const PendingPrompt& pr = eng.prompt();
        std::vector<UiRect> seats;
        computeSeatRects(eng.numPlayers(), seats);

        // 0. Currently expanded inspectable drawer (highest priority above seats/cards)
        bool insideExpanded = false;
        bool insideDrawer = false;
        if (expandedAreaId_ >= 0) {
            ExpandableArea activeArea{};
            if (findExpandedAreaById(eng, seats, expandedAreaId_, activeArea)) {
                ExpandedDrawerLayout dl = layoutExpandedDrawer(activeArea);
                UiRect srcBridge{activeArea.rect.x - 4, activeArea.rect.y - 4,
                                 activeArea.rect.w + 8, activeArea.rect.h + 10};
                if (dl.drawerRect.contains(mx, my)) {
                    insideExpanded = true;
                    insideDrawer = true;
                    for (const auto& [idx, rowRc] : dl.rows) {
                        if (rowRc.contains(mx, my)) {
                            next = activeArea.items[idx].hint;
                            next.anchor = rowRc;
                            break;
                        }
                    }
                } else if (srcBridge.contains(mx, my)) {
                    insideExpanded = true;
                } else {
                    expandedAreaId_ = -1;
                    dirty_ = true;
                }
            } else {
                expandedAreaId_ = -1;
                dirty_ = true;
            }
        }

        // 1. Hand cards (topmost right-to-left)
        if (!insideExpanded) {
            std::vector<UiRect> handRects;
            computeHandRects(static_cast<int>(hp.hand.size()), handRects);
            for (int i = static_cast<int>(handRects.size()) - 1; i >= 0; --i) {
                if (handRects[i].contains(mx, my)) {
                    next = PopupHint::makeCardInstance(hp.hand[i], handRects[i], false);
                    break;
                }
            }
        }
        // 2. Amazing Grace pool cards
        if (!insideExpanded && next.kind == HintKind::None && pr.kind == PromptKind::PickGraceCard && !eng.gracePool().empty()) {
            std::vector<UiRect> gRects;
            computeGraceRects(static_cast<int>(eng.gracePool().size()), gRects);
            for (int i = 0; i < static_cast<int>(gRects.size()); ++i) {
                if (gRects[i].contains(mx, my)) {
                    next = PopupHint::makeCardInstance(eng.gracePool()[i], gRects[i], false);
                    break;
                }
            }
        }
        // 3. Last played card
        if (!insideExpanded && next.kind == HintKind::None && pr.kind != PromptKind::PickGraceCard &&
            !eng.recentTableCards().empty() && lastCardRect_.contains(mx, my)) {
            next = PopupHint::makeCardInstance(eng.recentTableCards().back(), lastCardRect_, false);
        }
        // 4. Active skill buttons
        if (!insideExpanded && next.kind == HintKind::None && pr.kind == PromptKind::PlayPhase) {
            auto skills = eng.availableSkills(eng.humanSeat());
            for (int i = 0; i < static_cast<int>(skills.size()) && i < 2; ++i) {
                UiRect btnRc{10 + i * 86, 376, 80, 32};
                if (btnRc.contains(mx, my)) {
                    next = PopupHint::makeActiveSkill(skills[i], btnRc);
                    break;
                }
            }
        }
        // 5. Seat panels: ONLY equipment/status cards & general/skill keywords (never whole-panel fallback)
        if (!insideDrawer && next.kind == HintKind::None) {
            for (int s = 0; s < eng.numPlayers(); ++s) {
                if (!seats[s].contains(mx, my)) continue;
                std::vector<ExpandableArea> areas;
                buildSeatExpandableAreas(eng, s, seats[s], areas);
                bool hitExpandBtn = false;
                for (const auto& area : areas) {
                    if (!area.rect.contains(mx, my)) continue;
                    ExpandableLayout lay = layoutExpandableArea(area);
                    if (lay.overflowed && lay.expandBtnRect.contains(mx, my)) {
                        if (allowAutoExpand && expandedAreaId_ != area.id) {
                            expandedAreaId_ = area.id;
                            dirty_ = true;
                        }
                        hitExpandBtn = true;
                        break;
                    }
                    for (const auto& pc : lay.inlineChips) {
                        if (pc.rect.contains(mx, my)) {
                            next = area.items[pc.itemIdx].hint;
                            next.anchor = pc.rect;
                            break;
                        }
                    }
                    if (next.kind != HintKind::None) break;
                }
                if (next.kind == HintKind::None && !hitExpandBtn && !insideExpanded) {
                    SeatTextRects st = computeSeatTextRects(eng, s, seats[s]);
                    if (st.nameRect.w > 0 && st.nameRect.contains(mx, my)) {
                        next = PopupHint::makeSkill(eng.player(s).general, st.nameRect, true);
                    } else if (st.skillRect.w > 0 && st.skillRect.contains(mx, my)) {
                        next = PopupHint::makeSkill(eng.player(s).general, st.skillRect, true);
                    }
                }
                break;
            }
        }
        // 6. Keywords in live Battle Log (8 visible lines)
        if (!insideExpanded && next.kind == HintKind::None && pr.kind != PromptKind::PickGraceCard && logAreaRect_.contains(mx, my)) {
            const auto& log = eng.actionLog();
            int showN = std::min(8, static_cast<int>(log.size()));
            int ly = 160 + 38;
            int logPx = 13;
            for (int i = 0; i < showN; ++i) {
                int rowY = ly + i * 19;
                if (my >= rowY && my < rowY + 18) {
                    const auto& entry = log[log.size() - showN + i];
                    const std::string& raw = (lang_ == Lang::ZH) ? entry.zh : entry.en;
                    std::string txt = truncateToWidth(raw, 314, logPx);
                    findKeywordInText(txt, 292, rowY, 18, logPx, mx, my, next);
                    break;
                }
            }
        }
        // 7. Keywords in Command / Prompt Message Strip
        if (!insideExpanded && next.kind == HintKind::None && UiRect{184, 368, 608, 48}.contains(mx, my)) {
            int prMaxW = 382;
            int prPx = 15;
            std::string promptMsg = truncateToWidth(currentPromptText(eng, prMaxW, prPx), prMaxW, prPx);
            int prY = (lang_ == Lang::ZH) ? 383 : 385;
            findKeywordInText(promptMsg, 196, prY, 18, prPx, mx, my, next);
        }
    }
    if (nextPickIdx != hoveredPickIdx_) {
        hoveredPickIdx_ = nextPickIdx;
        dirty_ = true;
    }
    if (next != popupHint_) {
        popupHint_ = next;
        dirty_ = true;
    }
}

void GameUI::update(uint32_t nowMs, GameEngine& eng, AudioEngine& audio) {
    lastNowMs_ = nowMs;
    if (eng.state() != GameState::Playing) {
        if (cardPassAnim_.active || !passQueue_.empty()) {
            cardPassAnim_.active = false;
            passQueue_.clear();
            dirty_ = true;
        }
        if (eng.state() != GameState::PickGeneral) {
            if (popupHint_.kind != HintKind::None) { popupHint_ = PopupHint{}; dirty_ = true; }
            if (hoveredPickIdx_ != -1) { hoveredPickIdx_ = -1; dirty_ = true; }
        }
        if (expandedAreaId_ >= 0) { expandedAreaId_ = -1; dirty_ = true; }
        return;
    }

    if (fastMode_ && (cardPassAnim_.active || !passQueue_.empty())) {
        cardPassAnim_.active = false;
        passQueue_.clear();
        dirty_ = true;
    }

    syncCardPassAnim(nowMs, eng);
    if (cardPassAnim_.active) {
        if (nowMs - cardPassAnim_.startMs >= cardPassAnim_.durationMs) {
            if (!passQueue_.empty() && !fastMode_) {
                CardPassEvent next = passQueue_.front();
                passQueue_.pop_front();
                startCardPassAnim(nowMs, next);
                lastAiStepMs_ = nowMs;
                lastStepHadAction_ = true;
            } else {
                cardPassAnim_.active = false;
                dirty_ = true;
            }
        } else if (nowMs - cardPassAnim_.lastFrameMs >= 40u) {
            cardPassAnim_.lastFrameMs = nowMs;
            dirty_ = true;
        }
    }

    if (paused_ || logExpanded_) return;
    if (eng.prompt().kind != PromptKind::None) {
        lastAiStepMs_ = nowMs;
        lastStepHadAction_ = true;
        return;
    }
    if (cardPassAnim_.active || !passQueue_.empty()) {
        return;
    }

    uint32_t delay = fastMode_
        ? (lastStepHadAction_ ? 280u : 60u)
        : (lastStepHadAction_ ? 1150u : 220u);
    if (nowMs - lastAiStepMs_ >= delay) {
        lastAiStepMs_ = nowMs;
        GameState prevState = eng.state();
        uint32_t prevLogSeq = eng.actionLogSeq();
        uint32_t prevPassSeq = eng.cardPassSeq();
        if (eng.stepAiOrPhase()) {
            lastStepHadAction_ = (eng.actionLogSeq() != prevLogSeq) ||
                                 (eng.cardPassSeq() != prevPassSeq);
            syncCardPassAnim(nowMs, eng);
            dirty_ = true;
            if (prevState == GameState::Playing && eng.state() == GameState::GameOver) {
                checkGameOverSfx(prevState, eng, audio);
            } else if (lastMouseX_ >= 0 && lastMouseY_ >= 0 &&
                       (popupHint_.kind != HintKind::None || expandedAreaId_ >= 0 || hoveredPickIdx_ != -1)) {
                updateHover(lastMouseX_, lastMouseY_, eng, false);
            }
        }
    }
}

void GameUI::checkGameOverSfx(GameState prevState, const GameEngine& eng, AudioEngine& audio) {
    if (prevState == GameState::Playing && eng.state() == GameState::GameOver) {
        popupHint_ = PopupHint{};
        hoveredPickIdx_ = -1;
        expandedAreaId_ = -1;
        Role hr = eng.player(eng.humanSeat()).role;
        bool won = (eng.winner() == WinnerSide::LordAndLoyalist && (hr == Role::Lord || hr == Role::Loyalist)) ||
                   (eng.winner() == WinnerSide::Rebels && hr == Role::Rebel) ||
                   (eng.winner() == WinnerSide::Renegade && hr == Role::Renegade);
        audio.playSfx(won ? SfxId::Victory : SfxId::Defeat);
        dirty_ = true;
    }
}

void GameUI::onClick(int mx, int my, GameEngine& eng, AudioEngine& audio) {
    // Global top-right buttons (only when visible; PickGeneral hides the top HUD bar)
    if (eng.state() != GameState::PickGeneral) {
        if (btnLang_.contains(mx, my)) {
            lang_ = (lang_ == Lang::ZH) ? Lang::EN : Lang::ZH;
            popupHint_ = PopupHint{};
            expandedAreaId_ = -1;
            audio.playSfx(SfxId::Click);
            dirty_ = true;
            return;
        }
        if (btnMute_.contains(mx, my)) {
            audio.toggleMute();
            muted_ = audio.isMuted();
            dirty_ = true;
            return;
        }
    }

    if (eng.state() == GameState::Title) {
        if (UiRect{224, 248, 352, 58}.contains(mx, my)) {
            audio.playSfx(SfxId::Skill);
            resetMatchUiState();
            eng.startNewGame(GameMode::Identity5);
            dirty_ = true;
        } else if (UiRect{224, 326, 352, 58}.contains(mx, my)) {
            audio.playSfx(SfxId::Skill);
            resetMatchUiState();
            eng.startNewGame(GameMode::Identity8);
            dirty_ = true;
        } else if (UiRect{310, 412, 180, 44}.contains(mx, my)) {
            quit_ = true;
        }
        return;
    }

    if (eng.state() == GameState::PickGeneral) {
        const auto& choices = eng.generalChoices();
        std::vector<UiRect> cardRects;
        computePickGeneralRects(static_cast<int>(choices.size()), cardRects);
        for (size_t i = 0; i < cardRects.size(); ++i) {
            if (cardRects[i].contains(mx, my)) {
                audio.playSfx(SfxId::Skill);
                popupHint_ = PopupHint{};
                hoveredPickIdx_ = -1;
                eng.selectHumanGeneral(choices[i]);
                dirty_ = true;
                return;
            }
        }
        return;
    }

    if (eng.state() == GameState::GameOver) {
        if (UiRect{216, 326, 168, 46}.contains(mx, my)) {
            audio.playSfx(SfxId::Skill);
            resetMatchUiState();
            eng.startNewGame(eng.mode());
            dirty_ = true;
        } else if (UiRect{416, 326, 168, 46}.contains(mx, my)) {
            audio.playSfx(SfxId::Click);
            resetMatchUiState();
            eng = GameEngine{};
            dirty_ = true;
        }
        return;
    }

    // Playing state: expanded history overlay captures clicks while open
    if (logExpanded_) {
        int total = static_cast<int>(eng.actionLog().size());
        if (btnLogClose_.contains(mx, my) || !logPanelRect_.contains(mx, my)) {
            logExpanded_ = false;
            popupHint_ = PopupHint{};
            audio.playSfx(SfxId::Click);
            dirty_ = true;
        } else if (btnLogUp_.contains(mx, my)) {
            scrollLog(6, total);
            audio.playSfx(SfxId::Click);
        } else if (btnLogDown_.contains(mx, my)) {
            scrollLog(-6, total);
            audio.playSfx(SfxId::Click);
        } else if (btnLogBottom_.contains(mx, my)) {
            logScrollOffset_ = 0;
            popupHint_ = PopupHint{};
            audio.playSfx(SfxId::Click);
            dirty_ = true;
        }
        return;
    }

    // Playing state top bar
    if (btnPause_.contains(mx, my)) {
        paused_ = !paused_;
        audio.playSfx(SfxId::Click);
        dirty_ = true;
        return;
    }
    if (btnSpeed_.contains(mx, my)) {
        fastMode_ = !fastMode_;
        if (fastMode_) cardPassAnim_.active = false;
        audio.playSfx(SfxId::Click);
        dirty_ = true;
        return;
    }
    if (btnMenu_.contains(mx, my)) {
        audio.playSfx(SfxId::Click);
        resetMatchUiState();
        eng = GameEngine{};
        dirty_ = true;
        return;
    }

    // Clickable expandable equipment/status overflow buttons, selectable human equip chips & opponent role-suspicion badge
    {
        const PendingPrompt& prCur = eng.prompt();
        auto tryToggleEquipChip = [&](int eqIdx) -> bool {
            if (eqIdx < 0 || prCur.kind == PromptKind::None) return false;
            bool allowed = false;
            if (prCur.kind == PromptKind::PlayPhase && activeSkill_ != ActiveSkillId::None) {
                allowed = (activeSkill_ == ActiveSkillId::ZhiHeng || activeSkill_ == ActiveSkillId::LiJian ||
                           activeSkill_ == ActiveSkillId::QiXi || activeSkill_ == ActiveSkillId::GuoSe ||
                           activeSkill_ == ActiveSkillId::DuanLiang || activeSkill_ == ActiveSkillId::WuSheng ||
                           activeSkill_ == ActiveSkillId::DiMeng ||
                           (activeSkill_ == ActiveSkillId::QiangXi && eqIdx == kEquipIdxWeapon));
            } else if (prCur.kind == PromptKind::RespondSlash || prCur.kind == PromptKind::RespondPeach) {
                allowed = eng.canPlayCardAsResponse(eng.humanSeat(), eqIdx, prCur.kind);
            } else if (prCur.kind == PromptKind::RespondLiuLi) {
                allowed = true;
            } else if (prCur.kind == PromptKind::SkillChoice) {
                allowed = (prCur.maxCards > 0 && eng.canSelectCardForPrompt(eqIdx));
            }
            if (!allowed) return false;
            auto it = std::find(selectedHand_.begin(), selectedHand_.end(), eqIdx);
            if (it != selectedHand_.end()) {
                selectedHand_.erase(it);
            } else {
                if (prCur.kind == PromptKind::RespondSlash || prCur.kind == PromptKind::RespondPeach ||
                    prCur.kind == PromptKind::RespondLiuLi) {
                    selectedHand_.clear();
                } else if (prCur.kind == PromptKind::SkillChoice) {
                    if (prCur.maxCards == 1) selectedHand_.clear();
                    else if (static_cast<int>(selectedHand_.size()) >= prCur.maxCards) selectedHand_.erase(selectedHand_.begin());
                }
                selectedHand_.push_back(eqIdx);
            }
            audio.playSfx(SfxId::CardSelect);
            dirty_ = true;
            return true;
        };

        std::vector<UiRect> seats;
        computeSeatRects(eng.numPlayers(), seats);
        if (expandedAreaId_ >= 0) {
            ExpandableArea activeArea{};
            if (findExpandedAreaById(eng, seats, expandedAreaId_, activeArea)) {
                ExpandedDrawerLayout dl = layoutExpandedDrawer(activeArea);
                if (dl.drawerRect.contains(mx, my)) {
                    for (const auto& [idx, rowRc] : dl.rows) {
                        if (rowRc.contains(mx, my) && tryToggleEquipChip(activeArea.items[idx].equipCardIdx)) {
                            return;
                        }
                    }
                    return;
                }
            }
        }
        for (int s = 0; s < eng.numPlayers(); ++s) {
            std::vector<ExpandableArea> areas;
            buildSeatExpandableAreas(eng, s, seats[s], areas);
            for (const auto& area : areas) {
                ExpandableLayout lay = layoutExpandableArea(area);
                if (lay.overflowed && lay.expandBtnRect.contains(mx, my)) {
                    expandedAreaId_ = (expandedAreaId_ == area.id) ? -1 : area.id;
                    audio.playSfx(SfxId::Click);
                    dirty_ = true;
                    return;
                }
                if (s == eng.humanSeat()) {
                    for (const auto& pc : lay.inlineChips) {
                        if (pc.rect.contains(mx, my) && tryToggleEquipChip(area.items[pc.itemIdx].equipCardIdx)) {
                            return;
                        }
                    }
                }
            }
            const Player& ps = eng.player(s);
            if (!ps.alive || ps.roleRevealed || ps.isHuman) continue;
            if (seatRoleBadgeRect(eng, s, seats[s]).contains(mx, my)) {
                userRoleMarks_[s] = static_cast<uint8_t>((userRoleMarks_[s] + 1) % 4);
                audio.playSfx(SfxId::Click);
                dirty_ = true;
                return;
            }
        }
        if (expandedAreaId_ >= 0) {
            expandedAreaId_ = -1;
            dirty_ = true;
        }
    }

    const PendingPrompt& pr = eng.prompt();

    // Click live Battle Log area to expand history (outside Amazing Grace picker)
    if (pr.kind != PromptKind::PickGraceCard) {
        if (btnExpandLog_.contains(mx, my) || logAreaRect_.contains(mx, my)) {
            logExpanded_ = true;
            logScrollOffset_ = 0;
            expandedAreaId_ = -1;
            popupHint_ = PopupHint{};
            audio.playSfx(SfxId::Click);
            dirty_ = true;
            return;
        }
    }

    if (pr.kind == PromptKind::None) return;

    // Amazing Grace picker
    if (pr.kind == PromptKind::PickGraceCard) {
        std::vector<UiRect> gRects;
        computeGraceRects(static_cast<int>(eng.gracePool().size()), gRects);
        for (size_t i = 0; i < gRects.size(); ++i) {
            if (gRects[i].contains(mx, my)) {
                audio.playSfx(SfxId::CardPlay);
                eng.humanPickGraceCard(static_cast<int>(i));
                dirty_ = true;
                return;
            }
        }
        return;
    }

    // Hand card clicks (check topmost / right-to-left)
    const Player& hp = eng.player(eng.humanSeat());
    std::vector<UiRect> handRects;
    computeHandRects(static_cast<int>(hp.hand.size()), handRects);
    for (int i = static_cast<int>(handRects.size()) - 1; i >= 0; --i) {
        if (handRects[i].contains(mx, my)) {
            if (pr.kind == PromptKind::SkillChoice) {
                if (pr.maxCards <= 0 || !eng.canSelectCardForPrompt(i)) return;
            }
            auto it = std::find(selectedHand_.begin(), selectedHand_.end(), i);
            if (it != selectedHand_.end()) {
                selectedHand_.erase(it);
            } else {
                if (pr.kind == PromptKind::PlayPhase && activeSkill_ == ActiveSkillId::None) {
                    selectedHand_.clear();
                } else if (pr.kind == PromptKind::RespondSlash &&
                           eng.player(eng.humanSeat()).weapon &&
                           eng.player(eng.humanSeat()).weapon->kind == CardKind::Spear) {
                    selectedHand_.erase(
                        std::remove_if(selectedHand_.begin(), selectedHand_.end(),
                                       [](int idx) { return idx >= kEquipIdxWeapon; }),
                        selectedHand_.end());
                    if (selectedHand_.size() >= 2) selectedHand_.erase(selectedHand_.begin());
                } else if (pr.kind == PromptKind::RespondDodge || pr.kind == PromptKind::RespondSlash ||
                           pr.kind == PromptKind::RespondPeach || pr.kind == PromptKind::RespondNullify ||
                           pr.kind == PromptKind::RespondLiuLi) {
                    selectedHand_.clear();
                } else if (pr.kind == PromptKind::SkillChoice) {
                    if (pr.maxCards == 1) {
                        selectedHand_.clear();
                    } else if (static_cast<int>(selectedHand_.size()) >= pr.maxCards) {
                        selectedHand_.erase(selectedHand_.begin());
                    }
                }
                selectedHand_.push_back(i);
            }
            if (activeSkill_ == ActiveSkillId::None && pr.kind != PromptKind::RespondLiuLi &&
                pr.kind != PromptKind::SkillChoice) {
                selectedTarget_ = -1;
                selectedTarget2_ = -1;
            }
            audio.playSfx(SfxId::CardSelect);
            dirty_ = true;
            return;
        }
    }

    // Active skill buttons
    if (pr.kind == PromptKind::PlayPhase) {
        auto skills = eng.availableSkills(eng.humanSeat());
        int sx = 10;
        for (size_t i = 0; i < skills.size() && i < 2; ++i) {
            if (UiRect{sx, 376, 80, 32}.contains(mx, my)) {
                if (activeSkill_ == skills[i]) activeSkill_ = ActiveSkillId::None;
                else activeSkill_ = skills[i];
                selectedHand_.clear();
                selectedTarget_ = -1;
                selectedTarget2_ = -1;
                audio.playSfx(SfxId::Click);
                dirty_ = true;
                return;
            }
            sx += 86;
        }

        // Seat click -> select target
        std::vector<UiRect> seats;
        computeSeatRects(eng.numPlayers(), seats);
        for (int s = 0; s < eng.numPlayers(); ++s) {
            if (!seats[s].contains(mx, my) || !eng.player(s).alive) continue;
            if (activeSkill_ != ActiveSkillId::None) {
                bool isQuHu = (activeSkill_ == ActiveSkillId::QuHu);
                bool multiTarget = eng.skillNeedsTwoTargets(activeSkill_) ||
                                   activeSkill_ == ActiveSkillId::LianHuan ||
                                   isQuHu ||
                                   (activeSkill_ == ActiveSkillId::SpearSlash && hp.tianyiWon);
                auto vt = eng.validTargetsForSkill(eng.humanSeat(), activeSkill_);
                bool inVt = (std::find(vt.begin(), vt.end(), s) != vt.end());
                if (isQuHu && selectedTarget_ >= 0 && s != selectedTarget_) {
                    // 2nd target for QuHu: any alive player in selectedTarget_'s attack range!
                    bool inRange = (eng.distance(selectedTarget_, s) <= eng.attackRange(selectedTarget_));
                    if (!inRange) {
                        if (!inVt) continue;
                        selectedTarget_ = s;
                        selectedTarget2_ = -1;
                    } else {
                        selectedTarget2_ = (selectedTarget2_ == s) ? -1 : s;
                    }
                    audio.playSfx(SfxId::Click);
                    dirty_ = true;
                    return;
                }
                if (!inVt) continue;
                if (multiTarget) {
                    if (selectedTarget_ == s) {
                        selectedTarget_ = selectedTarget2_;
                        selectedTarget2_ = -1;
                    } else if (selectedTarget2_ == s) {
                        selectedTarget2_ = -1;
                    } else if (selectedTarget_ < 0) {
                        selectedTarget_ = s;
                    } else {
                        selectedTarget2_ = s;
                    }
                } else {
                    selectedTarget_ = (selectedTarget_ == s) ? -1 : s;
                }
                audio.playSfx(SfxId::Click);
                dirty_ = true;
                return;
            } else {
                if (selectedHand_.size() == 1) {
                    int idx = selectedHand_[0];
                    if (idx >= 0 && idx < static_cast<int>(hp.hand.size())) {
                        CardKind ck = hp.hand[idx].kind;
                        if (ck == CardKind::Collateral) {
                            auto vt = eng.validTargetsForCard(eng.humanSeat(), hp.hand[idx]);
                            if (selectedTarget_ >= 0 && s != selectedTarget_ &&
                                eng.distance(selectedTarget_, s) <= eng.attackRange(selectedTarget_) &&
                                !(eng.player(s).hasGeneral(GeneralId::ZhugeLiang) && eng.player(s).hand.empty())) {
                                int t1 = selectedTarget_;
                                clearSelection();
                                eng.humanPlayCard(idx, t1, s);
                                audio.playSfx(SfxId::CardPlay);
                                dirty_ = true;
                                return;
                            }
                            if (std::find(vt.begin(), vt.end(), s) != vt.end()) {
                                selectedTarget_ = (selectedTarget_ == s) ? -1 : s;
                                selectedTarget2_ = -1;
                                audio.playSfx(SfxId::Click);
                                dirty_ = true;
                                return;
                            }
                            continue;
                        }
                        if (ck == CardKind::IronChain || (hp.hand[idx].isSlash() && hp.tianyiWon)) {
                            auto vt = eng.validTargetsForCard(eng.humanSeat(), hp.hand[idx]);
                            if (std::find(vt.begin(), vt.end(), s) == vt.end()) continue;
                            if (selectedTarget_ == s) {
                                selectedTarget_ = selectedTarget2_;
                                selectedTarget2_ = -1;
                            } else if (selectedTarget2_ == s) {
                                selectedTarget2_ = -1;
                            } else if (selectedTarget_ < 0) {
                                selectedTarget_ = s;
                            } else {
                                selectedTarget2_ = s;
                            }
                            audio.playSfx(SfxId::Click);
                            dirty_ = true;
                            return;
                        }
                        if (eng.canPlayCard(eng.humanSeat(), idx, s)) {
                            clearSelection();
                            eng.humanPlayCard(idx, s);
                            audio.playSfx((ck == CardKind::Slash || ck == CardKind::FireSlash || ck == CardKind::ThunderSlash) ? SfxId::Slash : SfxId::CardPlay);
                            dirty_ = true;
                            return;
                        }
                    }
                } else if (s != eng.humanSeat()) {
                    selectedTarget_ = s;
                    dirty_ = true;
                    return;
                }
                continue;
            }
        }

        // Play / Confirm button
        if (UiRect{530, 376, 82, 32}.contains(mx, my)) {
            if (activeSkill_ != ActiveSkillId::None) {
                if (eng.humanActivateSkill(activeSkill_, selectedHand_, selectedTarget_, selectedTarget2_)) {
                    audio.playSfx(SfxId::Skill);
                    clearSelection();
                    dirty_ = true;
                }
            } else if (selectedHand_.size() == 1) {
                int idx = selectedHand_[0];
                if (eng.canPlayCard(eng.humanSeat(), idx, selectedTarget_)) {
                    CardKind k = hp.hand[idx].kind;
                    int tgt = selectedTarget_;
                    int tgt2 = selectedTarget2_;
                    clearSelection();
                    eng.humanPlayCard(idx, tgt, tgt2);
                    audio.playSfx(k == CardKind::Peach ? SfxId::Peach : SfxId::CardPlay);
                    dirty_ = true;
                }
            }
            return;
        }
        if (UiRect{618, 376, 72, 32}.contains(mx, my)) {
            clearSelection();
            audio.playSfx(SfxId::Click);
            dirty_ = true;
            return;
        }
        if (UiRect{696, 376, 88, 32}.contains(mx, my)) {
            clearSelection();
            eng.humanEndPlayPhase();
            audio.playSfx(SfxId::Click);
            dirty_ = true;
            return;
        }
    } else if (pr.kind == PromptKind::DiscardPhase) {
        if (UiRect{650, 376, 134, 32}.contains(mx, my)) {
            if (eng.humanDiscardCards(selectedHand_)) {
                clearSelection();
                audio.playSfx(SfxId::CardPlay);
                dirty_ = true;
            }
        }
    } else if (pr.kind == PromptKind::RespondDodge || pr.kind == PromptKind::RespondSlash ||
               pr.kind == PromptKind::RespondPeach || pr.kind == PromptKind::RespondNullify) {
        if (UiRect{584, 376, 94, 32}.contains(mx, my)) {
            if (selectedHand_.size() == 1 && eng.humanRespondCard(selectedHand_[0])) {
                clearSelection();
                audio.playSfx(pr.kind == PromptKind::RespondPeach ? SfxId::Peach : SfxId::CardPlay);
                dirty_ = true;
            } else if (pr.kind == PromptKind::RespondSlash && selectedHand_.size() == 2 &&
                       eng.humanRespondSpearSlash(selectedHand_[0], selectedHand_[1])) {
                clearSelection();
                audio.playSfx(SfxId::CardPlay);
                dirty_ = true;
            }
        } else if (UiRect{684, 376, 100, 32}.contains(mx, my)) {
            clearSelection();
            eng.humanRespondCard(-1);
            audio.playSfx(pr.kind == PromptKind::RespondNullify ? SfxId::Click : SfxId::Damage);
            dirty_ = true;
        }
    } else if (pr.kind == PromptKind::RespondLiuLi) {
        // Click a valid target seat in Da Qiao's attack range
        std::vector<UiRect> seats;
        computeSeatRects(eng.numPlayers(), seats);
        auto vt = eng.validLiuLiTargets(eng.humanSeat(), pr.sourceSeat);
        for (int s = 0; s < eng.numPlayers(); ++s) {
            if (seats[s].contains(mx, my) && std::find(vt.begin(), vt.end(), s) != vt.end()) {
                selectedTarget_ = (selectedTarget_ == s) ? -1 : s;
                audio.playSfx(SfxId::Click);
                dirty_ = true;
                return;
            }
        }
        if (UiRect{584, 376, 94, 32}.contains(mx, my) && selectedHand_.size() == 1 && selectedTarget_ >= 0) {
            int idx = selectedHand_[0];
            int tgt = selectedTarget_;
            if (eng.humanRespondLiuLi(idx, tgt)) {
                clearSelection();
                audio.playSfx(SfxId::Skill);
                dirty_ = true;
            }
        } else if (UiRect{684, 376, 100, 32}.contains(mx, my)) {
            clearSelection();
            eng.humanRespondLiuLi(-1, -1);
            audio.playSfx(SfxId::Click);
            dirty_ = true;
        }
    } else if (pr.kind == PromptKind::SkillChoice) {
        if (pr.isSuitChoice) {
            for (int si = 0; si < 4; ++si) {
                if (UiRect{536 + si * 62, 376, 58, 32}.contains(mx, my)) {
                    clearSelection();
                    if (eng.humanRespondSkillChoice(si)) {
                        audio.playSfx(SfxId::Click);
                        dirty_ = true;
                    }
                    return;
                }
            }
            return;
        }
        if (pr.maxTargets > 0) {
            std::vector<UiRect> seats;
            computeSeatRects(eng.numPlayers(), seats);
            for (int s = 0; s < eng.numPlayers(); ++s) {
                if (!seats[s].contains(mx, my)) continue;
                if (std::find(pr.validTargets.begin(), pr.validTargets.end(), s) == pr.validTargets.end()) continue;
                if (pr.maxTargets >= 2) {
                    if (selectedTarget_ == s) {
                        selectedTarget_ = selectedTarget2_;
                        selectedTarget2_ = -1;
                    } else if (selectedTarget2_ == s) {
                        selectedTarget2_ = -1;
                    } else if (selectedTarget_ < 0) {
                        selectedTarget_ = s;
                    } else {
                        selectedTarget2_ = s;
                    }
                } else {
                    selectedTarget_ = (selectedTarget_ == s) ? -1 : s;
                }
                audio.playSfx(SfxId::Click);
                dirty_ = true;
                return;
            }
        }
        if (!pr.altLabelZh.empty() && pr.canSkip) {
            if (UiRect{490, 376, 94, 32}.contains(mx, my)) {
                auto h = selectedHand_;
                int t1 = selectedTarget_, t2 = selectedTarget2_;
                if (eng.humanRespondSkillChoice(0, h, t1, t2)) {
                    clearSelection();
                    audio.playSfx(SfxId::Skill);
                    dirty_ = true;
                }
            } else if (UiRect{590, 376, 94, 32}.contains(mx, my)) {
                auto h = selectedHand_;
                int t1 = selectedTarget_, t2 = selectedTarget2_;
                if (eng.humanRespondSkillChoice(1, h, t1, t2)) {
                    clearSelection();
                    audio.playSfx(SfxId::Skill);
                    dirty_ = true;
                }
            } else if (UiRect{690, 376, 94, 32}.contains(mx, my)) {
                clearSelection();
                eng.humanRespondSkillChoice(-1);
                audio.playSfx(SfxId::Click);
                dirty_ = true;
            }
        } else if (!pr.altLabelZh.empty()) {
            if (UiRect{584, 376, 94, 32}.contains(mx, my)) {
                auto h = selectedHand_;
                int t1 = selectedTarget_, t2 = selectedTarget2_;
                if (eng.humanRespondSkillChoice(0, h, t1, t2)) {
                    clearSelection();
                    audio.playSfx(SfxId::Skill);
                    dirty_ = true;
                }
            } else if (UiRect{684, 376, 100, 32}.contains(mx, my)) {
                auto h = selectedHand_;
                int t1 = selectedTarget_, t2 = selectedTarget2_;
                if (eng.humanRespondSkillChoice(1, h, t1, t2)) {
                    clearSelection();
                    audio.playSfx(SfxId::Skill);
                    dirty_ = true;
                }
            }
        } else if (pr.canSkip) {
            if (UiRect{584, 376, 94, 32}.contains(mx, my)) {
                auto h = selectedHand_;
                int t1 = selectedTarget_, t2 = selectedTarget2_;
                if (eng.humanRespondSkillChoice(0, h, t1, t2)) {
                    clearSelection();
                    audio.playSfx(SfxId::Skill);
                    dirty_ = true;
                }
            } else if (UiRect{684, 376, 100, 32}.contains(mx, my)) {
                clearSelection();
                eng.humanRespondSkillChoice(-1);
                audio.playSfx(SfxId::Click);
                dirty_ = true;
            }
        } else {
            if (UiRect{650, 376, 134, 32}.contains(mx, my)) {
                auto h = selectedHand_;
                int t1 = selectedTarget_, t2 = selectedTarget2_;
                if (eng.humanRespondSkillChoice(0, h, t1, t2)) {
                    clearSelection();
                    audio.playSfx(SfxId::CardPlay);
                    dirty_ = true;
                }
            }
        }
    }
}

void GameUI::handleMotion(int mx, int my, const GameEngine& eng) {
    updateHover(mx, my, eng, true);
}

void GameUI::handleEvent(const SDL_Event& ev, GameEngine& eng, AudioEngine& audio) {
    if (ev.type == SDL_QUIT) {
        quit_ = true;
    } else if (ev.type == SDL_KEYDOWN) {
        SDL_Keycode sym = ev.key.keysym.sym;
        if (sym == SDLK_ESCAPE) {
            if (expandedAreaId_ >= 0) {
                expandedAreaId_ = -1;
                popupHint_ = PopupHint{};
                audio.playSfx(SfxId::Click);
                dirty_ = true;
            } else if (logExpanded_) {
                logExpanded_ = false;
                popupHint_ = PopupHint{};
                audio.playSfx(SfxId::Click);
                dirty_ = true;
            } else if (eng.state() == GameState::Title) {
                quit_ = true;
            }
        } else if (eng.state() == GameState::Playing) {
            if (sym == SDLK_SPACE && !logExpanded_) {
                paused_ = !paused_;
                audio.playSfx(SfxId::Click);
                dirty_ = true;
            } else if (sym == SDLK_h) {
                logExpanded_ = !logExpanded_;
                if (logExpanded_) { logScrollOffset_ = 0; expandedAreaId_ = -1; }
                popupHint_ = PopupHint{};
                audio.playSfx(SfxId::Click);
                dirty_ = true;
            } else if (logExpanded_ && sym == SDLK_UP) {
                scrollLog(3, static_cast<int>(eng.actionLog().size()));
            } else if (logExpanded_ && sym == SDLK_DOWN) {
                scrollLog(-3, static_cast<int>(eng.actionLog().size()));
            }
        }
        if (lastMouseX_ >= 0 && lastMouseY_ >= 0) {
            updateHover(lastMouseX_, lastMouseY_, eng, false);
        }
#ifndef __DJGPP__
    } else if (ev.type == SDL_MOUSEWHEEL && eng.state() == GameState::Playing && logExpanded_) {
        scrollLog(ev.wheel.y * 3, static_cast<int>(eng.actionLog().size()));
        if (lastMouseX_ >= 0 && lastMouseY_ >= 0) {
            updateHover(lastMouseX_, lastMouseY_, eng, false);
        }
#endif
    } else if (ev.type == SDL_MOUSEMOTION) {
        updateHover(ev.motion.x, ev.motion.y, eng, true);
    } else if (ev.type == SDL_WINDOWEVENT && ev.window.event == SDL_WINDOWEVENT_LEAVE) {
        lastMouseX_ = -1;
        lastMouseY_ = -1;
        if (popupHint_.kind != HintKind::None || expandedAreaId_ >= 0 || hoveredPickIdx_ != -1) {
            popupHint_ = PopupHint{};
            hoveredPickIdx_ = -1;
            expandedAreaId_ = -1;
            dirty_ = true;
        }
    } else if (ev.type == SDL_MOUSEBUTTONDOWN && ev.button.button == SDL_BUTTON_LEFT) {
        GameState prevState = eng.state();
        onClick(ev.button.x, ev.button.y, eng, audio);
        checkGameOverSfx(prevState, eng, audio);
        updateHover(ev.button.x, ev.button.y, eng, false);
    }
}

} // namespace sgs
