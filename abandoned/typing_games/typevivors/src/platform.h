#ifndef PLATFORM_H
#define PLATFORM_H

#include <stdint.h>
#include <stdbool.h>

#define SCREEN_W 80
#define SCREEN_H 50

/* Standard 16-color VGA / CGA text palette */
enum {
    COL_BLACK        = 0,
    COL_BLUE         = 1,
    COL_GREEN        = 2,
    COL_CYAN         = 3,
    COL_RED          = 4,
    COL_MAGENTA      = 5,
    COL_BROWN        = 6,
    COL_LIGHT_GRAY   = 7,
    COL_DARK_GRAY    = 8,
    COL_LIGHT_BLUE   = 9,
    COL_LIGHT_GREEN  = 10,
    COL_LIGHT_CYAN   = 11,
    COL_LIGHT_RED    = 12,
    COL_LIGHT_MAGENTA= 13,
    COL_YELLOW       = 14,
    COL_WHITE        = 15
};

/* Special key event codes returned by platform_pop_key() */
enum {
    KEY_NONE      = 0,
    KEY_BACKSPACE = 8,
    KEY_ENTER     = 13,
    KEY_ESC       = 27,
    KEY_UP        = 256,
    KEY_DOWN      = 257,
    KEY_LEFT      = 258,
    KEY_RIGHT     = 259
};

typedef struct {
    int x;          /* 0..79 */
    int y;          /* 0..49 */
    bool present;
    bool moved;     /* True once mouse has actually moved or clicked */
    bool left_down;
    bool left_clicked;
    bool right_clicked;
} MouseState;

void platform_init(void);
void platform_shutdown(void);

void platform_poll_input(void);

/* Continuous arrow-key hold states for smooth real-time movement */
bool platform_arrow_up(void);
bool platform_arrow_down(void);
bool platform_arrow_left(void);
bool platform_arrow_right(void);

/* Ordered keystroke queue (ASCII 'a'-'z', '0'-'9', ' ', KEY_ENTER, KEY_BACKSPACE, KEY_ESC, arrows) */
int  platform_pop_key(void);

/* Mouse state (cell coordinates 0..79, 0..49) */
MouseState platform_mouse(void);

/* 80x50 color text framebuffer */
void platform_clear(uint8_t fg, uint8_t bg);
void platform_put(int x, int y, char ch, uint8_t fg, uint8_t bg);
void platform_puts(int x, int y, const char *s, uint8_t fg, uint8_t bg);
void platform_highlight_bg(int x, int y, uint8_t bg);
void platform_present(void);

/* Timing (milliseconds) */
uint32_t platform_time_ms(void);
void     platform_sleep_ms(uint32_t ms);

#endif
