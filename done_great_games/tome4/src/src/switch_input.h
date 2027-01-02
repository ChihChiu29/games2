#ifndef SWITCH_INPUT_H
#define SWITCH_INPUT_H

#ifdef __SWITCH__
#include "tSDL.h"

void switch_input_init(int win_w, int win_h);
void switch_input_update(SDL_Window *window);
/* Returns 1 if the event was translated/consumed, 0 to let main.c process it normally. */
int switch_input_filter_event(SDL_Window *window, SDL_Event *event);
void switch_input_draw_cursor(SDL_Window *window);
int switch_input_bar_height(int win_h);
void switch_input_get_mouse(int *x, int *y, int *buttons);
void switch_input_set_mouse(SDL_Window *window, int x, int y);
void switch_input_clamp_cursor(int win_w, int win_h);

#endif /* __SWITCH__ */
#endif /* SWITCH_INPUT_H */
