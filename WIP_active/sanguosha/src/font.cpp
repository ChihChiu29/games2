#include "font.h"

#ifdef __DJGPP__
#include "dos/dos_pak.h"
#include <algorithm>
#include <cmath>
#else
#include <ft2build.h>
#include FT_FREETYPE_H
#endif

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

#ifdef __DJGPP__

struct DosFontGlyph {
    uint32_t cp;
    uint16_t size;
    uint16_t w;
    uint16_t h;
    int16_t bearingX;
    int16_t bearingY;
    int16_t advance;
    uint32_t dataOffset;
};

struct DosFontData {
    std::vector<uint16_t> sizes;
    std::unordered_map<uint64_t, DosFontGlyph> glyphs;
    std::vector<uint8_t> blob;
};

bool FontRenderer::init(SDL_Renderer* renderer, const std::string&, const std::string&) {
    shutdown();
    renderer_ = renderer;
    std::vector<uint8_t> raw;
    if (!DosPak::instance().readEntry("fonts/dos_font.bin", raw)) return false;
    if (raw.size() < 16 || std::memcmp(raw.data(), "GDFNT001", 8) != 0) return false;

    uint32_t sizeCount = 0, glyphCount = 0;
    std::memcpy(&sizeCount, raw.data() + 8, 4);
    std::memcpy(&glyphCount, raw.data() + 12, 4);
    if (sizeCount == 0 || sizeCount > 64 || glyphCount > 65536) return false;

    size_t pos = 16;
    uint64_t tableEnd = 16ULL + static_cast<uint64_t>(sizeCount) * 2ULL +
                        static_cast<uint64_t>(glyphCount) * 20ULL;
    if (tableEnd > static_cast<uint64_t>(raw.size())) return false;

    auto* data = new DosFontData();
    data->sizes.resize(sizeCount);
    for (uint32_t i = 0; i < sizeCount; ++i) {
        std::memcpy(&data->sizes[i], raw.data() + pos, 2);
        pos += 2;
    }

    data->glyphs.reserve(glyphCount * 2);
    for (uint32_t i = 0; i < glyphCount; ++i) {
        DosFontGlyph g{};
        std::memcpy(&g.cp, raw.data() + pos + 0, 4);
        std::memcpy(&g.size, raw.data() + pos + 4, 2);
        std::memcpy(&g.w, raw.data() + pos + 6, 2);
        std::memcpy(&g.h, raw.data() + pos + 8, 2);
        std::memcpy(&g.bearingX, raw.data() + pos + 10, 2);
        std::memcpy(&g.bearingY, raw.data() + pos + 12, 2);
        std::memcpy(&g.advance, raw.data() + pos + 14, 2);
        std::memcpy(&g.dataOffset, raw.data() + pos + 16, 4);
        pos += 20;
        uint64_t key = (static_cast<uint64_t>(g.size) << 32) | g.cp;
        data->glyphs[key] = g;
    }

    data->blob.assign(raw.begin() + pos, raw.end());
    ftLib_ = data;
    faceLatin_ = data;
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
    if (ftLib_) {
        delete static_cast<DosFontData*>(ftLib_);
        ftLib_ = nullptr;
    }
    faceLatin_ = nullptr;
    faceCjk_ = nullptr;
    renderer_ = nullptr;
}

const GlyphEntry* FontRenderer::getGlyph(uint32_t cp, int pixelSize) {
    auto* data = static_cast<DosFontData*>(ftLib_);
    if (!data || data->sizes.empty()) return nullptr;

    // Pick closest baked size that contains this codepoint
    uint16_t bestSize = data->sizes[0];
    int bestDiff = 100000;
    bool found = false;
    for (uint16_t sz : data->sizes) {
        uint64_t probe = (static_cast<uint64_t>(sz) << 32) | cp;
        if (data->glyphs.find(probe) != data->glyphs.end()) {
            int d = std::abs(static_cast<int>(sz) - pixelSize);
            if (!found || d < bestDiff) {
                bestDiff = d;
                bestSize = sz;
                found = true;
            }
        }
    }
    if (!found) {
        cp = '?';
        for (uint16_t sz : data->sizes) {
            int d = std::abs(static_cast<int>(sz) - pixelSize);
            if (d < bestDiff) {
                bestDiff = d;
                bestSize = sz;
            }
        }
    }

    uint64_t cacheKey = (static_cast<uint64_t>(bestSize) << 32) | cp;
    auto it = cache_.find(cacheKey);
    if (it != cache_.end()) return &it->second;

    GlyphEntry entry;
    entry.bakedSize = static_cast<int>(bestSize);
    auto git = data->glyphs.find(cacheKey);
    if (git != data->glyphs.end()) {
        const DosFontGlyph& g = git->second;
        entry.w = g.w;
        entry.h = g.h;
        entry.bearingX = g.bearingX;
        entry.bearingY = g.bearingY;
        entry.advance = g.advance;

        if (g.w > 0 && g.h > 0 && renderer_ &&
            static_cast<uint64_t>(g.dataOffset) +
                static_cast<uint64_t>(g.w) * static_cast<uint64_t>(g.h) <=
                static_cast<uint64_t>(data->blob.size())) {
            std::vector<uint32_t> pixels(static_cast<size_t>(g.w) * g.h);
            const uint8_t* src = data->blob.data() + g.dataOffset;
            for (size_t i = 0; i < pixels.size(); ++i) {
                pixels[i] = (static_cast<uint32_t>(src[i]) << 24) | 0x00FFFFFFu;
            }
            SDL_Texture* tex = SDL_CreateTexture(
                renderer_, SDL_PIXELFORMAT_ABGR8888, SDL_TEXTUREACCESS_STATIC, g.w, g.h);
            if (tex) {
                SDL_SetTextureBlendMode(tex, SDL_BLENDMODE_BLEND);
                SDL_UpdateTexture(tex, nullptr, pixels.data(), g.w * 4);
                entry.tex = tex;
            }
        }
    } else {
        entry.advance = bestSize / 2;
    }

    auto res = cache_.emplace(cacheKey, entry);
    return &res.first->second;
}

static inline float dosScaleFromBaked(int bakedSize, int physSize) {
    if (bakedSize <= 0) return 1.0f;
    // Snap to exact 1:1 physical pixels when within +/-1 px to avoid nearest-neighbor stroke distortion
    if (std::abs(physSize - bakedSize) <= 1) return 1.0f;
    return static_cast<float>(physSize) / static_cast<float>(bakedSize);
}

int FontRenderer::measureText(const std::string& utf8, int pixelSize) {
    auto* data = static_cast<DosFontData*>(ftLib_);
    if (!data) return 0;
    float sx = 1.0f, sy = 1.0f;
    if (renderer_) SDL_RenderGetScale(renderer_, &sx, &sy);
    if (sx <= 0.0f) sx = 1.0f;
    if (sy <= 0.0f) sy = 1.0f;
    int physSize = std::max(10, static_cast<int>(std::lround(pixelSize * sy)));

    float totalPhys = 0.0f;
    size_t i = 0;
    while (i < utf8.size()) {
        uint32_t cp = nextUtf8(utf8, i);
        const GlyphEntry* g = getGlyph(cp, physSize);
        if (g) totalPhys += g->advance * dosScaleFromBaked(g->bakedSize, physSize);
    }
    return static_cast<int>(std::lround(totalPhys / sx));
}

void FontRenderer::drawText(const std::string& utf8, int x, int y, int pixelSize, SDL_Color color, TextAlign align) {
    auto* data = static_cast<DosFontData*>(ftLib_);
    if (!renderer_ || !data || utf8.empty()) return;

    float sx = 1.0f, sy = 1.0f;
    SDL_RenderGetScale(renderer_, &sx, &sy);
    if (sx <= 0.0f) sx = 1.0f;
    if (sy <= 0.0f) sy = 1.0f;
    int physSize = std::max(10, static_cast<int>(std::lround(pixelSize * sy)));

    float drawX = static_cast<float>(x) * sx;
    if (align != TextAlign::Left) {
        float totalPhys = 0.0f;
        size_t m = 0;
        while (m < utf8.size()) {
            uint32_t cp = nextUtf8(utf8, m);
            const GlyphEntry* g = getGlyph(cp, physSize);
            if (g) totalPhys += g->advance * dosScaleFromBaked(g->bakedSize, physSize);
        }
        if (align == TextAlign::Center) drawX -= totalPhys * 0.5f;
        else if (align == TextAlign::Right) drawX -= totalPhys;
    }

    int baselinePhys = static_cast<int>(std::lround((y + pixelSize * 0.82f) * sy));
    SDL_RenderSetScale(renderer_, 1.0f, 1.0f);

    size_t i = 0;
    while (i < utf8.size()) {
        uint32_t cp = nextUtf8(utf8, i);
        const GlyphEntry* g = getGlyph(cp, physSize);
        if (!g) continue;
        float sc = dosScaleFromBaked(g->bakedSize, physSize);
        if (g->tex) {
            SDL_SetTextureColorMod(g->tex, color.r, color.g, color.b);
            SDL_SetTextureAlphaMod(g->tex, color.a);
            int dw = (sc == 1.0f) ? g->w : std::max(1, static_cast<int>(std::lround(g->w * sc)));
            int dh = (sc == 1.0f) ? g->h : std::max(1, static_cast<int>(std::lround(g->h * sc)));
            int bx = (sc == 1.0f) ? g->bearingX : static_cast<int>(std::lround(g->bearingX * sc));
            int by = (sc == 1.0f) ? g->bearingY : static_cast<int>(std::lround(g->bearingY * sc));
            SDL_Rect dst{
                static_cast<int>(std::lround(drawX)) + bx,
                baselinePhys - by,
                dw,
                dh
            };
            SDL_RenderCopy(renderer_, g->tex, nullptr, &dst);
        }
        drawX += g->advance * sc;
    }

    SDL_RenderSetScale(renderer_, sx, sy);
}

#else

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

#endif

} // namespace gd
