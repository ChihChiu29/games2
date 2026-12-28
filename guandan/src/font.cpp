#include "font.h"

#include <ft2build.h>
#include FT_FREETYPE_H

#include <cstring>
#include <vector>

namespace gd {

static uint32_t nextUtf8(const std::string& s, size_t& i) {
    unsigned char c = static_cast<unsigned char>(s[i]);
    if (c < 0x80) {
        i += 1;
        return c;
    }
    if ((c & 0xE0) == 0xC0 && i + 1 < s.size()) {
        uint32_t cp = ((c & 0x1F) << 6) | (static_cast<unsigned char>(s[i + 1]) & 0x3F);
        i += 2;
        return cp;
    }
    if ((c & 0xF0) == 0xE0 && i + 2 < s.size()) {
        uint32_t cp = ((c & 0x0F) << 12) |
                      ((static_cast<unsigned char>(s[i + 1]) & 0x3F) << 6) |
                      (static_cast<unsigned char>(s[i + 2]) & 0x3F);
        i += 3;
        return cp;
    }
    if ((c & 0xF8) == 0xF0 && i + 3 < s.size()) {
        uint32_t cp = ((c & 0x07) << 18) |
                      ((static_cast<unsigned char>(s[i + 1]) & 0x3F) << 12) |
                      ((static_cast<unsigned char>(s[i + 2]) & 0x3F) << 6) |
                      (static_cast<unsigned char>(s[i + 3]) & 0x3F);
        i += 4;
        return cp;
    }
    i += 1;
    return '?';
}

FontRenderer::~FontRenderer() {
    shutdown();
}

bool FontRenderer::init(SDL_Renderer* renderer, const std::string& latinFontPath, const std::string& cjkFontPath) {
    shutdown();
    renderer_ = renderer;
    FT_Library lib = nullptr;
    if (FT_Init_FreeType(&lib) != 0) return false;
    ftLib_ = lib;

    FT_Face fLatin = nullptr;
    if (!latinFontPath.empty() && FT_New_Face(lib, latinFontPath.c_str(), 0, &fLatin) == 0) {
        faceLatin_ = fLatin;
    }
    FT_Face fCjk = nullptr;
    if (!cjkFontPath.empty() && FT_New_Face(lib, cjkFontPath.c_str(), 0, &fCjk) == 0) {
        faceCjk_ = fCjk;
    }
    if (!faceLatin_ && !faceCjk_) {
        shutdown();
        return false;
    }
    return true;
}

void FontRenderer::clearCache() {
    for (auto& kv : cache_) {
        if (kv.second.tex) SDL_DestroyTexture(kv.second.tex);
    }
    cache_.clear();
}

void FontRenderer::shutdown() {
    clearCache();
    if (faceLatin_) {
        FT_Done_Face(static_cast<FT_Face>(faceLatin_));
        faceLatin_ = nullptr;
    }
    if (faceCjk_) {
        FT_Done_Face(static_cast<FT_Face>(faceCjk_));
        faceCjk_ = nullptr;
    }
    if (ftLib_) {
        FT_Done_FreeType(static_cast<FT_Library>(ftLib_));
        ftLib_ = nullptr;
    }
    renderer_ = nullptr;
}

const GlyphEntry* FontRenderer::getGlyph(uint32_t cp, int pixelSize) {
    uint64_t key = (static_cast<uint64_t>(pixelSize) << 32) | cp;
    auto it = cache_.find(key);
    if (it != cache_.end()) return &it->second;

    FT_Face face = nullptr;
    FT_UInt gIdx = 0;

    // Prefer Latin/Symbol font for ASCII & card suits, CJK font for Chinese
    if (faceLatin_) {
        FT_UInt idx = FT_Get_Char_Index(static_cast<FT_Face>(faceLatin_), cp);
        if (idx != 0) {
            face = static_cast<FT_Face>(faceLatin_);
            gIdx = idx;
        }
    }
    if (!face && faceCjk_) {
        FT_UInt idx = FT_Get_Char_Index(static_cast<FT_Face>(faceCjk_), cp);
        if (idx != 0) {
            face = static_cast<FT_Face>(faceCjk_);
            gIdx = idx;
        }
    }
    if (!face) {
        face = static_cast<FT_Face>(faceCjk_ ? faceCjk_ : faceLatin_);
        gIdx = 0;
    }

    FT_Set_Pixel_Sizes(face, 0, static_cast<FT_UInt>(pixelSize));
    if (FT_Load_Glyph(face, gIdx, FT_LOAD_RENDER) != 0) {
        GlyphEntry empty;
        empty.advance = pixelSize / 2;
        auto res = cache_.emplace(key, empty);
        return &res.first->second;
    }

    FT_GlyphSlot slot = face->glyph;
    GlyphEntry entry;
    entry.w = static_cast<int>(slot->bitmap.width);
    entry.h = static_cast<int>(slot->bitmap.rows);
    entry.bearingX = slot->bitmap_left;
    entry.bearingY = slot->bitmap_top;
    entry.advance = static_cast<int>(slot->advance.x >> 6);

    if (entry.w > 0 && entry.h > 0 && renderer_) {
        std::vector<uint32_t> pixels(static_cast<size_t>(entry.w) * entry.h);
        for (int row = 0; row < entry.h; ++row) {
            const unsigned char* src = slot->bitmap.buffer + row * slot->bitmap.pitch;
            for (int col = 0; col < entry.w; ++col) {
                uint8_t a = src[col];
                // RGBA8888 little-endian ABGR -> use SDL_PIXELFORMAT_ABGR8888: R=255, G=255, B=255, A=a
                pixels[static_cast<size_t>(row) * entry.w + col] =
                    (static_cast<uint32_t>(a) << 24) | 0x00FFFFFFu;
            }
        }
        SDL_Texture* tex = SDL_CreateTexture(
            renderer_, SDL_PIXELFORMAT_ABGR8888, SDL_TEXTUREACCESS_STATIC, entry.w, entry.h);
        if (tex) {
            SDL_SetTextureBlendMode(tex, SDL_BLENDMODE_BLEND);
            SDL_UpdateTexture(tex, nullptr, pixels.data(), entry.w * 4);
            entry.tex = tex;
        }
    }

    auto res = cache_.emplace(key, entry);
    return &res.first->second;
}

int FontRenderer::measureText(const std::string& utf8, int pixelSize) {
    if (!faceLatin_ && !faceCjk_) return 0;
    int total = 0;
    size_t i = 0;
    while (i < utf8.size()) {
        uint32_t cp = nextUtf8(utf8, i);
        const GlyphEntry* g = getGlyph(cp, pixelSize);
        if (g) total += g->advance;
    }
    return total;
}

void FontRenderer::drawText(const std::string& utf8, int x, int y, int pixelSize, SDL_Color color, TextAlign align) {
    if (!renderer_ || (!faceLatin_ && !faceCjk_) || utf8.empty()) return;

    int drawX = x;
    if (align != TextAlign::Left) {
        int w = measureText(utf8, pixelSize);
        if (align == TextAlign::Center) drawX -= w / 2;
        else if (align == TextAlign::Right) drawX -= w;
    }

    int baseline = y + static_cast<int>(pixelSize * 0.82f);
    size_t i = 0;
    while (i < utf8.size()) {
        uint32_t cp = nextUtf8(utf8, i);
        const GlyphEntry* g = getGlyph(cp, pixelSize);
        if (!g) continue;
        if (g->tex) {
            SDL_SetTextureColorMod(g->tex, color.r, color.g, color.b);
            SDL_SetTextureAlphaMod(g->tex, color.a);
            SDL_Rect dst{ drawX + g->bearingX, baseline - g->bearingY, g->w, g->h };
            SDL_RenderCopy(renderer_, g->tex, nullptr, &dst);
        }
        drawX += g->advance;
    }
}

} // namespace gd
