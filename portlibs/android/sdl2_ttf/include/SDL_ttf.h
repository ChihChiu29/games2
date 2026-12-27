#ifndef SDL_TTF_H_
#define SDL_TTF_H_

#include <SDL.h>

#ifdef __cplusplus
extern "C" {
#endif

#define TTF_STYLE_NORMAL        0x00
#define TTF_STYLE_BOLD          0x01
#define TTF_STYLE_ITALIC        0x02
#define TTF_STYLE_UNDERLINE     0x04
#define TTF_STYLE_STRIKETHROUGH 0x08

typedef struct _TTF_Font TTF_Font;

int TTF_Init(void);
void TTF_Quit(void);
TTF_Font *TTF_OpenFontRW(SDL_RWops *src, int freesrc, int ptsize);
void TTF_CloseFont(TTF_Font *font);
int TTF_FontHeight(const TTF_Font *font);
int TTF_FontLineSkip(const TTF_Font *font);
int TTF_GetFontStyle(const TTF_Font *font);
void TTF_SetFontStyle(TTF_Font *font, int style);
int TTF_SizeUTF8(TTF_Font *font, const char *text, int *w, int *h);
SDL_Surface *TTF_RenderUTF8_Blended(TTF_Font *font, const char *text, SDL_Color fg);

#ifdef __cplusplus
}
#endif
#endif
