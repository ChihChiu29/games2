#ifndef TOME4_ANDROID_INPUT_H
#define TOME4_ANDROID_INPUT_H

#ifdef __ANDROID__

#include <SDL.h>

void android_input_init(int win_w, int win_h);
void android_input_update(SDL_Window *window);
int  android_input_filter_event(SDL_Window *window, SDL_Event *event);
void android_input_draw_overlay(SDL_Window *window);
int  android_input_bar_height(int win_h);
void android_input_get_mouse(int *x, int *y, int *buttons);
void android_input_set_mouse(SDL_Window *window, int x, int y);
void android_input_reset(void);

#endif /* __ANDROID__ */
#endif /* TOME4_ANDROID_INPUT_H */
