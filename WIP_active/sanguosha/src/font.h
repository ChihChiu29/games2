#pragma once

#include <SDL.h>
#include <cstdint>
#include <string>
#include <unordered_map>

namespace gd {

enum class TextAlign {
    Left = 0,
    Center,
    Right
};

struct GlyphEntry {
    SDL_Texture* tex = nullptr;
    int w = 0;
    int h = 0;
    int bearingX = 0;
    int bearingY = 0;
    int advance = 0;
    int bakedSize = 0;
};

class FontRenderer {
public:
    FontRenderer() = default;
    ~FontRenderer();

    FontRenderer(const FontRenderer&) = delete;
    FontRenderer& operator=(const FontRenderer&) = delete;

    bool init(SDL_Renderer* renderer, const std::string& latinFontPath, const std::string& cjkFontPath);
    void clearCache();
    void shutdown();

    int measureText(const std::string& utf8, int pixelSize);
    void drawText(const std::string& utf8, int x, int y, int pixelSize, SDL_Color color, TextAlign align = TextAlign::Left);

private:
    const GlyphEntry* getGlyph(uint32_t cp, int pixelSize);

    SDL_Renderer* renderer_ = nullptr;
    void* ftLib_ = nullptr;
    void* faceLatin_ = nullptr;
    void* faceCjk_ = nullptr;
    std::unordered_map<uint64_t, GlyphEntry> cache_;
};

} // namespace gd
