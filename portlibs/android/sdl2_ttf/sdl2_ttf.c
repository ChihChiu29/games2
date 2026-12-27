/*
 * Lightweight FreeType2-backed SDL2_ttf implementation for Android.
 * Implements the exact subset used by T-Engine4 (UTF-8 blended rendering,
 * bold/italic/underline styles, metrics, RWops loading).
 */

#include <SDL_ttf.h>
#include <ft2build.h>
#include FT_FREETYPE_H
#include FT_OUTLINE_H
#include <stdlib.h>
#include <string.h>

struct _TTF_Font {
    FT_Face face;
    unsigned char *mem;
    int height;
    int ascent;
    int descent;
    int lineskip;
    int style;
    int ptsize;
};

static FT_Library s_ft_lib = NULL;

int TTF_Init(void)
{
    if (!s_ft_lib) {
        if (FT_Init_FreeType(&s_ft_lib) != 0) {
            s_ft_lib = NULL;
            return -1;
        }
    }
    return 0;
}

void TTF_Quit(void)
{
    if (s_ft_lib) {
        FT_Done_FreeType(s_ft_lib);
        s_ft_lib = NULL;
    }
}

static uint32_t utf8_next(const char **p)
{
    const unsigned char *s = (const unsigned char *)(*p);
    if (!*s) return 0;
    uint32_t c = *s++;
    if (c < 0x80) {
        *p = (const char *)s;
        return c;
    } else if ((c & 0xE0) == 0xC0 && s[0]) {
        uint32_t cp = ((c & 0x1F) << 6) | (s[0] & 0x3F);
        *p = (const char *)(s + 1);
        return cp;
    } else if ((c & 0xF0) == 0xE0 && s[0] && s[1]) {
        uint32_t cp = ((c & 0x0F) << 12) | ((s[0] & 0x3F) << 6) | (s[1] & 0x3F);
        *p = (const char *)(s + 2);
        return cp;
    } else if ((c & 0xF8) == 0xF0 && s[0] && s[1] && s[2]) {
        uint32_t cp = ((c & 0x07) << 18) | ((s[0] & 0x3F) << 12) | ((s[1] & 0x3F) << 6) | (s[2] & 0x3F);
        *p = (const char *)(s + 3);
        return cp;
    }
    *p = (const char *)s;
    return '?';
}

TTF_Font *TTF_OpenFontRW(SDL_RWops *src, int freesrc, int ptsize)
{
    if (!src) return NULL;
    if (!s_ft_lib && TTF_Init() != 0) {
        if (freesrc) SDL_RWclose(src);
        return NULL;
    }

    Sint64 sz = SDL_RWsize(src);
    if (sz <= 0) {
        /* Fallback: read in chunks */
        size_t cap = 65536, len = 0;
        unsigned char *buf = (unsigned char *)malloc(cap);
        if (!buf) { if (freesrc) SDL_RWclose(src); return NULL; }
        for (;;) {
            if (len + 16384 > cap) {
                cap *= 2;
                unsigned char *nb = (unsigned char *)realloc(buf, cap);
                if (!nb) { free(buf); if (freesrc) SDL_RWclose(src); return NULL; }
                buf = nb;
            }
            size_t r = SDL_RWread(src, buf + len, 1, 16384);
            if (r == 0) break;
            len += r;
        }
        if (freesrc) SDL_RWclose(src);
        sz = (Sint64)len;
        if (sz <= 0) { free(buf); return NULL; }

        TTF_Font *font = (TTF_Font *)calloc(1, sizeof(TTF_Font));
        if (!font) { free(buf); return NULL; }
        font->mem = buf;
        if (FT_New_Memory_Face(s_ft_lib, font->mem, (FT_Long)sz, 0, &font->face) != 0) {
            free(font->mem);
            free(font);
            return NULL;
        }
        FT_Set_Char_Size(font->face, 0, (FT_F26Dot6)ptsize * 64, 72, 72);
        FT_Size_Metrics *m = &font->face->size->metrics;
        font->ascent = (int)((m->ascender + 32) >> 6);
        font->descent = (int)((m->descender - 32) >> 6);
        font->height = font->ascent - font->descent + 1;
        if (font->height < ptsize) font->height = ptsize;
        font->lineskip = (int)((m->height + 32) >> 6);
        if (font->lineskip < font->height) font->lineskip = font->height;
        font->ptsize = ptsize;
        return font;
    }

    unsigned char *buf = (unsigned char *)malloc((size_t)sz);
    if (!buf) {
        if (freesrc) SDL_RWclose(src);
        return NULL;
    }
    size_t got = SDL_RWread(src, buf, 1, (size_t)sz);
    if (freesrc) SDL_RWclose(src);
    if (got == 0) {
        free(buf);
        return NULL;
    }

    TTF_Font *font = (TTF_Font *)calloc(1, sizeof(TTF_Font));
    if (!font) { free(buf); return NULL; }
    font->mem = buf;
    if (FT_New_Memory_Face(s_ft_lib, font->mem, (FT_Long)got, 0, &font->face) != 0) {
        free(font->mem);
        free(font);
        return NULL;
    }
    FT_Set_Char_Size(font->face, 0, (FT_F26Dot6)ptsize * 64, 72, 72);
    FT_Size_Metrics *m = &font->face->size->metrics;
    font->ascent = (int)((m->ascender + 32) >> 6);
    font->descent = (int)((m->descender - 32) >> 6);
    font->height = font->ascent - font->descent + 1;
    if (font->height < ptsize) font->height = ptsize;
    font->lineskip = (int)((m->height + 32) >> 6);
    if (font->lineskip < font->height) font->lineskip = font->height;
    font->ptsize = ptsize;
    return font;
}

void TTF_CloseFont(TTF_Font *font)
{
    if (!font) return;
    if (font->face) FT_Done_Face(font->face);
    free(font->mem);
    free(font);
}

int TTF_FontHeight(const TTF_Font *font)
{
    return font ? font->height : 0;
}

int TTF_FontLineSkip(const TTF_Font *font)
{
    return font ? font->lineskip : 0;
}

int TTF_GetFontStyle(const TTF_Font *font)
{
    return font ? font->style : 0;
}

void TTF_SetFontStyle(TTF_Font *font, int style)
{
    if (font) font->style = style;
}

static int load_glyph(TTF_Font *font, uint32_t cp, int render)
{
    FT_UInt gidx = FT_Get_Char_Index(font->face, cp);
    if (FT_Load_Glyph(font->face, gidx, FT_LOAD_DEFAULT) != 0) return -1;
    FT_GlyphSlot slot = font->face->glyph;
    if (slot->format == FT_GLYPH_FORMAT_OUTLINE) {
        if (font->style & TTF_STYLE_ITALIC) {
            FT_Matrix mat = { 0x10000L, (FT_Fixed)(0.207f * 0x10000L), 0, 0x10000L };
            FT_Outline_Transform(&slot->outline, &mat);
        }
        if (font->style & TTF_STYLE_BOLD) {
            FT_Outline_Embolden(&slot->outline, 1 << 6);
        }
    }
    if (render) {
        if (FT_Render_Glyph(slot, FT_RENDER_MODE_NORMAL) != 0) return -1;
    }
    return 0;
}

int TTF_SizeUTF8(TTF_Font *font, const char *text, int *w, int *h)
{
    if (!font || !text) {
        if (w) *w = 0;
        if (h) *h = 0;
        return -1;
    }
    int pen_x = 0;
    int max_x = 0;
    const char *p = text;
    while (*p) {
        uint32_t cp = utf8_next(&p);
        if (!cp) break;
        if (load_glyph(font, cp, 0) != 0) continue;
        FT_GlyphSlot slot = font->face->glyph;
        int adv = (int)((slot->advance.x + 32) >> 6);
        int right = pen_x + (int)(slot->metrics.horiBearingX >> 6) + (int)((slot->metrics.width + 63) >> 6);
        if (right > max_x) max_x = right;
        pen_x += adv;
        if (pen_x > max_x) max_x = pen_x;
    }
    if (w) *w = max_x > 0 ? max_x : 1;
    if (h) *h = font->height > 0 ? font->height : 1;
    return 0;
}

SDL_Surface *TTF_RenderUTF8_Blended(TTF_Font *font, const char *text, SDL_Color fg)
{
    if (!font || !text || !*text) return NULL;
    int width = 0, height = 0;
    TTF_SizeUTF8(font, text, &width, &height);
    if (width <= 0) width = 1;
    if (height <= 0) height = 1;

    /* Match SDL2_ttf's ARGB8888 / ABGR8888 32-bit surface expected by T-Engine4 */
    SDL_Surface *surf = SDL_CreateRGBSurface(0, width, height, 32,
        0x00FF0000, 0x0000FF00, 0x000000FF, 0xFF000000);
    if (!surf) return NULL;
    memset(surf->pixels, 0, (size_t)surf->h * (size_t)surf->pitch);

    uint32_t rgb = ((uint32_t)fg.r << 16) | ((uint32_t)fg.g << 8) | (uint32_t)fg.b;
    int pen_x = 0;
    const char *p = text;
    while (*p) {
        uint32_t cp = utf8_next(&p);
        if (!cp) break;
        if (load_glyph(font, cp, 1) != 0) continue;
        FT_GlyphSlot slot = font->face->glyph;
        FT_Bitmap *bmp = &slot->bitmap;
        int gx = pen_x + slot->bitmap_left;
        int gy = font->ascent - slot->bitmap_top;

        for (unsigned int row = 0; row < bmp->rows; row++) {
            int dy = gy + (int)row;
            if (dy < 0 || dy >= height) continue;
            uint32_t *dst = (uint32_t *)((unsigned char *)surf->pixels + dy * surf->pitch);
            const unsigned char *src = bmp->buffer + row * (unsigned int)abs(bmp->pitch);
            for (unsigned int col = 0; col < bmp->width; col++) {
                int dx = gx + (int)col;
                if (dx < 0 || dx >= width) continue;
                unsigned char alpha = src[col];
                if (!alpha) continue;
                uint32_t cur_a = dst[dx] >> 24;
                uint32_t new_a = cur_a + alpha;
                if (new_a > 255) new_a = 255;
                dst[dx] = (new_a << 24) | rgb;
            }
        }
        pen_x += (int)((slot->advance.x + 32) >> 6);
    }

    if (font->style & TTF_STYLE_UNDERLINE) {
        int uy = font->ascent + 1;
        if (uy >= 0 && uy < height) {
            uint32_t *dst = (uint32_t *)((unsigned char *)surf->pixels + uy * surf->pitch);
            for (int x = 0; x < width; x++) dst[x] = 0xFF000000u | rgb;
        }
    }

    return surf;
}
