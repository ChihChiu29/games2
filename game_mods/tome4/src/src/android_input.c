#ifdef __ANDROID__

#include "android_input.h"
#include "glew.h"
#include "tgl.h"
#include <math.h>
#include <string.h>

/* Shortcut bar actions */
enum {
    BAR_ACT_RCLK        = -2002,
    BAR_ACT_KB          = -2003,
    BAR_ACT_STAIRS_DOWN = -2004,
    BAR_ACT_STAIRS_UP   = -2005,
    BAR_ACT_WAIT        = -2006
};

/* On-screen keyboard special actions */
enum {
    KBD_ACT_SHIFT = -1001,
    KBD_ACT_CTRL  = -1002,
    KBD_ACT_HIDE  = -1003,
    KBD_ACT_SYM   = -1004
};

typedef struct {
    const char *label;
    int         action; /* positive = SDL_Keycode, negative = BAR_ACT_* */
    float       r, g, b;
    float       tr, tg, tb;
    float       weight;
} BarButton;

/* Bottom shortcut bar: RCLK + most common non-UI ToME4 keys + KB */
static const BarButton kBarButtons[] = {
    { "RCLK", BAR_ACT_RCLK,        0.52f, 0.36f, 0.12f, 1.00f, 0.92f, 0.55f, 1.25f },
    { "ESC",  SDLK_ESCAPE,         0.48f, 0.14f, 0.14f, 1.00f, 0.85f, 0.85f, 1.00f },
    { "ENT",  SDLK_RETURN,         0.14f, 0.36f, 0.22f, 0.90f, 1.00f, 0.90f, 1.00f },
    { "Z",    'z',                 0.16f, 0.34f, 0.46f, 0.75f, 0.96f, 1.00f, 0.90f },
    { "R",    'r',                 0.20f, 0.36f, 0.26f, 0.80f, 1.00f, 0.80f, 0.90f },
    { "G",    'g',                 0.30f, 0.34f, 0.18f, 0.95f, 1.00f, 0.75f, 0.90f },
    { ">",    BAR_ACT_STAIRS_DOWN, 0.24f, 0.28f, 0.44f, 0.82f, 0.92f, 1.00f, 0.85f },
    { "<",    BAR_ACT_STAIRS_UP,   0.24f, 0.28f, 0.44f, 0.82f, 0.92f, 1.00f, 0.85f },
    { "WAIT", BAR_ACT_WAIT,        0.28f, 0.26f, 0.32f, 0.90f, 0.90f, 0.98f, 1.05f },
    { "KB",   BAR_ACT_KB,          0.09f, 0.38f, 0.48f, 0.75f, 0.98f, 1.00f, 1.10f },
};
#define NUM_BAR_BUTTONS ((int)(sizeof(kBarButtons) / sizeof(kBarButtons[0])))

typedef struct {
    const char *label;
    const char *shift_label;
    int         key;
    int         shift_key;
    float       weight;
} KbdKey;

typedef struct {
    const KbdKey *keys;
    int           count;
} KbdRow;

static const KbdKey kAlphaRow0[] = {
    { "q", "Q", 'q', 'Q', 1.0f }, { "w", "W", 'w', 'W', 1.0f },
    { "e", "E", 'e', 'E', 1.0f }, { "r", "R", 'r', 'R', 1.0f },
    { "t", "T", 't', 'T', 1.0f }, { "y", "Y", 'y', 'Y', 1.0f },
    { "u", "U", 'u', 'U', 1.0f }, { "i", "I", 'i', 'I', 1.0f },
    { "o", "O", 'o', 'O', 1.0f }, { "p", "P", 'p', 'P', 1.0f },
};
static const KbdKey kAlphaRow1[] = {
    { "a", "A", 'a', 'A', 1.0f }, { "s", "S", 's', 'S', 1.0f },
    { "d", "D", 'd', 'D', 1.0f }, { "f", "F", 'f', 'F', 1.0f },
    { "g", "G", 'g', 'G', 1.0f }, { "h", "H", 'h', 'H', 1.0f },
    { "j", "J", 'j', 'J', 1.0f }, { "k", "K", 'k', 'K', 1.0f },
    { "l", "L", 'l', 'L', 1.0f }, { "BS", "BS", SDLK_BACKSPACE, SDLK_BACKSPACE, 1.5f },
};
static const KbdKey kAlphaRow2[] = {
    { "SHF", "CAPS", KBD_ACT_SHIFT, KBD_ACT_SHIFT, 1.5f },
    { "z", "Z", 'z', 'Z', 1.0f }, { "x", "X", 'x', 'X', 1.0f },
    { "c", "C", 'c', 'C', 1.0f }, { "v", "V", 'v', 'V', 1.0f },
    { "b", "B", 'b', 'B', 1.0f }, { "n", "N", 'n', 'N', 1.0f },
    { "m", "M", 'm', 'M', 1.0f }, { ",", ",", ',', ',', 1.0f },
    { ".", ".", '.', '.', 1.0f }, { "ENT", "ENT", SDLK_RETURN, SDLK_RETURN, 1.6f },
};
static const KbdKey kAlphaRow3[] = {
    { "?123",  "?123",  KBD_ACT_SYM,  KBD_ACT_SYM,  1.6f },
    { "CTRL",  "CTRL",  KBD_ACT_CTRL, KBD_ACT_CTRL, 1.4f },
    { "TAB",   "TAB",   SDLK_TAB,     SDLK_TAB,     1.3f },
    { "SPACE", "SPACE", ' ',          ' ',          4.4f },
    { "ESC",   "ESC",   SDLK_ESCAPE,  SDLK_ESCAPE,  1.3f },
    { "HIDE",  "HIDE",  KBD_ACT_HIDE, KBD_ACT_HIDE, 1.5f },
};

static const KbdKey kSymRow0[] = {
    { "1", "1", '1', '1', 1.0f }, { "2", "2", '2', '2', 1.0f },
    { "3", "3", '3', '3', 1.0f }, { "4", "4", '4', '4', 1.0f },
    { "5", "5", '5', '5', 1.0f }, { "6", "6", '6', '6', 1.0f },
    { "7", "7", '7', '7', 1.0f }, { "8", "8", '8', '8', 1.0f },
    { "9", "9", '9', '9', 1.0f }, { "0", "0", '0', '0', 1.0f },
};
static const KbdKey kSymRow1[] = {
    { "!", "!", '!', '!', 1.0f }, { "@", "@", '@', '@', 1.0f },
    { "#", "#", '#', '#', 1.0f }, { "$", "$", '$', '$', 1.0f },
    { "%", "%", '%', '%', 1.0f }, { "^", "^", '^', '^', 1.0f },
    { "&", "&", '&', '&', 1.0f }, { "*", "*", '*', '*', 1.0f },
    { "(", "(", '(', '(', 1.0f }, { ")", ")", ')', ')', 1.0f },
};
static const KbdKey kSymRow2[] = {
    { "-", "-", '-', '-', 1.0f }, { "_", "_", '_', '_', 1.0f },
    { "=", "=", '=', '=', 1.0f }, { "+", "+", '+', '+', 1.0f },
    { "[", "[", '[', '[', 1.0f }, { "]", "]", ']', ']', 1.0f },
    { "{", "{", '{', '{', 1.0f }, { "}", "}", '}', '}', 1.0f },
    { "\\", "\\", '\\', '\\', 1.0f }, { "|", "|", '|', '|', 1.0f },
    { "BS", "BS", SDLK_BACKSPACE, SDLK_BACKSPACE, 1.5f },
};
static const KbdKey kSymRow3[] = {
    { "ABC",  "ABC",  KBD_ACT_SYM,  KBD_ACT_SYM,  1.6f },
    { ";", ";", ';', ';', 1.0f }, { ":", ":", ':', ':', 1.0f },
    { "'", "'", '\'', '\'', 1.0f }, { "\"", "\"", '"', '"', 1.0f },
    { "<", "<", '<', '<', 1.0f }, { ">", ">", '>', '>', 1.0f },
    { "/", "/", '/', '/', 1.0f }, { "?", "?", '?', '?', 1.0f },
    { "~", "~", '~', '~', 1.0f },
    { "ENT",  "ENT",  SDLK_RETURN,  SDLK_RETURN,  1.5f },
    { "HIDE", "HIDE", KBD_ACT_HIDE, KBD_ACT_HIDE, 1.4f },
};

static const KbdRow kAlphaRows[4] = {
    { kAlphaRow0, (int)(sizeof(kAlphaRow0) / sizeof(kAlphaRow0[0])) },
    { kAlphaRow1, (int)(sizeof(kAlphaRow1) / sizeof(kAlphaRow1[0])) },
    { kAlphaRow2, (int)(sizeof(kAlphaRow2) / sizeof(kAlphaRow2[0])) },
    { kAlphaRow3, (int)(sizeof(kAlphaRow3) / sizeof(kAlphaRow3[0])) },
};
static const KbdRow kSymRows[4] = {
    { kSymRow0, (int)(sizeof(kSymRow0) / sizeof(kSymRow0[0])) },
    { kSymRow1, (int)(sizeof(kSymRow1) / sizeof(kSymRow1[0])) },
    { kSymRow2, (int)(sizeof(kSymRow2) / sizeof(kSymRow2[0])) },
    { kSymRow3, (int)(sizeof(kSymRow3) / sizeof(kSymRow3[0])) },
};

/* Compact 5x7 ASCII bitmap font (32..126) */
static const unsigned char s_font5x7[95][7] = {
    {0x00,0x00,0x00,0x00,0x00,0x00,0x00},{0x04,0x04,0x04,0x04,0x04,0x00,0x04},
    {0x0A,0x0A,0x0A,0x00,0x00,0x00,0x00},{0x0A,0x0A,0x1F,0x0A,0x1F,0x0A,0x0A},
    {0x04,0x0F,0x14,0x0E,0x05,0x1E,0x04},{0x18,0x19,0x02,0x04,0x08,0x13,0x03},
    {0x0C,0x12,0x14,0x08,0x15,0x12,0x0D},{0x04,0x04,0x08,0x00,0x00,0x00,0x00},
    {0x02,0x04,0x08,0x08,0x08,0x04,0x02},{0x08,0x04,0x02,0x02,0x02,0x04,0x08},
    {0x00,0x04,0x15,0x0E,0x15,0x04,0x00},{0x00,0x04,0x04,0x1F,0x04,0x04,0x00},
    {0x00,0x00,0x00,0x00,0x04,0x04,0x08},{0x00,0x00,0x00,0x1F,0x00,0x00,0x00},
    {0x00,0x00,0x00,0x00,0x00,0x0C,0x0C},{0x01,0x01,0x02,0x04,0x08,0x10,0x10},
    {0x0E,0x11,0x13,0x15,0x19,0x11,0x0E},{0x04,0x0C,0x04,0x04,0x04,0x04,0x0E},
    {0x0E,0x11,0x01,0x02,0x04,0x08,0x1F},{0x1F,0x02,0x04,0x02,0x01,0x11,0x0E},
    {0x02,0x06,0x0A,0x12,0x1F,0x02,0x02},{0x1F,0x10,0x1E,0x01,0x01,0x11,0x0E},
    {0x06,0x08,0x10,0x1E,0x11,0x11,0x0E},{0x1F,0x01,0x02,0x04,0x08,0x08,0x08},
    {0x0E,0x11,0x11,0x0E,0x11,0x11,0x0E},{0x0E,0x11,0x11,0x0F,0x01,0x02,0x0C},
    {0x00,0x0C,0x0C,0x00,0x0C,0x0C,0x00},{0x00,0x0C,0x0C,0x00,0x0C,0x04,0x08},
    {0x02,0x04,0x08,0x10,0x08,0x04,0x02},{0x00,0x00,0x1F,0x00,0x1F,0x00,0x00},
    {0x08,0x04,0x02,0x01,0x02,0x04,0x08},{0x0E,0x11,0x01,0x02,0x04,0x00,0x04},
    {0x0E,0x11,0x01,0x0D,0x15,0x15,0x0E},{0x0E,0x11,0x11,0x11,0x1F,0x11,0x11},
    {0x1E,0x11,0x11,0x1E,0x11,0x11,0x1E},{0x0E,0x11,0x10,0x10,0x10,0x11,0x0E},
    {0x1C,0x12,0x11,0x11,0x11,0x12,0x1C},{0x1F,0x10,0x10,0x1E,0x10,0x10,0x1F},
    {0x1F,0x10,0x10,0x1E,0x10,0x10,0x10},{0x0E,0x11,0x10,0x17,0x11,0x11,0x0F},
    {0x11,0x11,0x11,0x1F,0x11,0x11,0x11},{0x0E,0x04,0x04,0x04,0x04,0x04,0x0E},
    {0x07,0x02,0x02,0x02,0x02,0x12,0x0C},{0x11,0x12,0x14,0x18,0x14,0x12,0x11},
    {0x10,0x10,0x10,0x10,0x10,0x10,0x1F},{0x11,0x1B,0x15,0x15,0x11,0x11,0x11},
    {0x11,0x11,0x19,0x15,0x13,0x11,0x11},{0x0E,0x11,0x11,0x11,0x11,0x11,0x0E},
    {0x1E,0x11,0x11,0x1E,0x10,0x10,0x10},{0x0E,0x11,0x11,0x11,0x15,0x12,0x0D},
    {0x1E,0x11,0x11,0x1E,0x14,0x12,0x11},{0x0F,0x10,0x10,0x0E,0x01,0x01,0x1E},
    {0x1F,0x04,0x04,0x04,0x04,0x04,0x04},{0x11,0x11,0x11,0x11,0x11,0x11,0x0E},
    {0x11,0x11,0x11,0x11,0x11,0x0A,0x04},{0x11,0x11,0x11,0x15,0x15,0x1B,0x11},
    {0x11,0x11,0x0A,0x04,0x0A,0x11,0x11},{0x11,0x11,0x11,0x0A,0x04,0x04,0x04},
    {0x1F,0x01,0x02,0x04,0x08,0x10,0x1F},{0x0E,0x08,0x08,0x08,0x08,0x08,0x0E},
    {0x10,0x10,0x08,0x04,0x02,0x01,0x01},{0x0E,0x02,0x02,0x02,0x02,0x02,0x0E},
    {0x04,0x0A,0x11,0x00,0x00,0x00,0x00},{0x00,0x00,0x00,0x00,0x00,0x00,0x1F},
    {0x08,0x04,0x02,0x00,0x00,0x00,0x00},{0x00,0x00,0x0E,0x01,0x0F,0x11,0x0F},
    {0x10,0x10,0x16,0x19,0x11,0x11,0x1E},{0x00,0x00,0x0E,0x10,0x10,0x11,0x0E},
    {0x01,0x01,0x0D,0x13,0x11,0x11,0x0F},{0x00,0x00,0x0E,0x11,0x1F,0x10,0x0E},
    {0x06,0x09,0x08,0x1C,0x08,0x08,0x08},{0x00,0x0F,0x11,0x11,0x0F,0x01,0x0E},
    {0x10,0x10,0x16,0x19,0x11,0x11,0x11},{0x04,0x00,0x0C,0x04,0x04,0x04,0x0E},
    {0x02,0x00,0x06,0x02,0x02,0x12,0x0C},{0x10,0x10,0x12,0x14,0x18,0x14,0x12},
    {0x0C,0x04,0x04,0x04,0x04,0x04,0x0E},{0x00,0x00,0x1A,0x15,0x15,0x11,0x11},
    {0x00,0x00,0x16,0x19,0x11,0x11,0x11},{0x00,0x00,0x0E,0x11,0x11,0x11,0x0E},
    {0x00,0x00,0x1E,0x11,0x1E,0x10,0x10},{0x00,0x00,0x0D,0x13,0x0F,0x01,0x01},
    {0x00,0x00,0x16,0x19,0x10,0x10,0x10},{0x00,0x00,0x0E,0x10,0x0E,0x01,0x1E},
    {0x08,0x08,0x1C,0x08,0x08,0x09,0x06},{0x00,0x00,0x11,0x11,0x11,0x13,0x0D},
    {0x00,0x00,0x11,0x11,0x11,0x0A,0x04},{0x00,0x00,0x11,0x11,0x15,0x15,0x0A},
    {0x00,0x00,0x11,0x0A,0x04,0x0A,0x11},{0x00,0x00,0x11,0x11,0x0F,0x01,0x0E},
    {0x00,0x00,0x1F,0x02,0x04,0x08,0x1F},{0x02,0x04,0x04,0x08,0x04,0x04,0x02},
    {0x04,0x04,0x04,0x04,0x04,0x04,0x04},{0x08,0x04,0x04,0x02,0x04,0x04,0x08},
    {0x00,0x00,0x08,0x15,0x02,0x00,0x00},
};

/* Virtual mouse cursor state */
static float s_cursor_x = 640.0f;
static float s_cursor_y = 360.0f;
static int s_left_down = 0;
static int s_right_down = 0;
static int s_injecting = 0;

/* Multi-touch tracking (game area vs shortcut bar / keyboard) */
typedef struct {
    int active;
    SDL_FingerID id;
    int role;      /* 0=game-cursor, 1=lclk, 2=rclk, 3=overlay-other */
    float x, y;
} FingerSlot;

#define MAX_FINGERS 6
static FingerSlot s_fingers[MAX_FINGERS];
static float s_scroll_accum = 0.0f;

/* Laptop-style touchpad gesture state */
static int    s_tp_max_fingers = 0;
static Uint32 s_tp_down_ticks = 0;
static float  s_tp_moved = 0.0f;
static int    s_tp_scrolled = 0;
static int    s_tp_dragging = 0;
static Uint32 s_tp_last_tap_ticks = 0;
static Uint8  s_pending_release_btn = 0;
static int    s_pending_release_ticks = 0;
static const float kTouchpadGain = 1.35f;

/* Keyboard & bar state */
static int s_kbd_open = 0;
static int s_sym_mode = 0;
static int s_shift_mode = 0;
static int s_ctrl_active = 0;
static int s_clear_mod_ticks = 0;
static int s_last_kbd_row = -1;
static int s_last_kbd_col = -1;
static int s_last_bar_idx = -1;

void android_input_init(int win_w, int win_h)
{
    int bh = android_input_bar_height(win_h);
    int game_h = (win_h > bh) ? (win_h - bh) : win_h;
    s_cursor_x = (float)(win_w / 2);
    s_cursor_y = (float)(game_h / 2);
    memset(s_fingers, 0, sizeof(s_fingers));
}

static Uint32 current_mouse_mask(void)
{
    Uint32 mask = 0;
    if (s_left_down) mask |= SDL_BUTTON_LMASK;
    if (s_right_down) mask |= SDL_BUTTON_RMASK;
    return mask;
}

void android_input_get_mouse(int *x, int *y, int *buttons)
{
    if (x) *x = (int)s_cursor_x;
    if (y) *y = (int)s_cursor_y;
    if (buttons) *buttons = (int)current_mouse_mask();
}

static void push_mouse_motion(int x, int y, int xrel, int yrel);

void android_input_set_mouse(SDL_Window *window, int x, int y)
{
    int win_w = 1280, win_h = 720;
    if (window) SDL_GetWindowSize(window, &win_w, &win_h);
    if (win_w <= 0) win_w = 1280;
    if (win_h <= 0) win_h = 720;
    int max_y = win_h - android_input_bar_height(win_h) - 1;
    if (max_y < 0) max_y = 0;
    if (x < 0) x = 0;
    if (x >= win_w) x = win_w - 1;
    if (y < 0) y = 0;
    if (y > max_y) y = max_y;
    int old_x = (int)s_cursor_x;
    int old_y = (int)s_cursor_y;
    s_cursor_x = (float)x;
    s_cursor_y = (float)y;
    push_mouse_motion(x, y, x - old_x, y - old_y);
}

static void push_mouse_button(Uint8 button, int down, int x, int y);

void android_input_reset(void)
{
    if (s_pending_release_btn != 0) {
        Uint8 btn = s_pending_release_btn;
        s_pending_release_btn = 0;
        s_pending_release_ticks = 0;
        push_mouse_button(btn, 0, (int)s_cursor_x, (int)s_cursor_y);
    }
    if (s_left_down) {
        push_mouse_button(SDL_BUTTON_LEFT, 0, (int)s_cursor_x, (int)s_cursor_y);
    }
    if (s_right_down) {
        push_mouse_button(SDL_BUTTON_RIGHT, 0, (int)s_cursor_x, (int)s_cursor_y);
    }
    memset(s_fingers, 0, sizeof(s_fingers));
    s_tp_max_fingers = 0;
    s_tp_moved = 0.0f;
    s_tp_scrolled = 0;
    s_tp_dragging = 0;
    s_tp_last_tap_ticks = 0;
    s_scroll_accum = 0.0f;
    s_ctrl_active = 0;
    s_shift_mode = 0;
    s_clear_mod_ticks = 0;
    s_last_bar_idx = -1;
    s_last_kbd_row = -1;
    s_last_kbd_col = -1;
    SDL_SetModState(KMOD_NONE);
}

static void push_mouse_motion(int x, int y, int xrel, int yrel)
{
    SDL_Event ev;
    memset(&ev, 0, sizeof(ev));
    ev.type = SDL_MOUSEMOTION;
    ev.motion.x = x;
    ev.motion.y = y;
    ev.motion.xrel = xrel;
    ev.motion.yrel = yrel;
    ev.motion.state = current_mouse_mask();
    s_injecting = 1;
    SDL_PushEvent(&ev);
    s_injecting = 0;
}

static void push_mouse_button(Uint8 button, int down, int x, int y)
{
    SDL_Event ev;
    memset(&ev, 0, sizeof(ev));
    ev.type = down ? SDL_MOUSEBUTTONDOWN : SDL_MOUSEBUTTONUP;
    ev.button.button = button;
    ev.button.state = down ? SDL_PRESSED : SDL_RELEASED;
    ev.button.clicks = 1;
    ev.button.x = x;
    ev.button.y = y;
    if (button == SDL_BUTTON_LEFT) s_left_down = down;
    if (button == SDL_BUTTON_RIGHT) s_right_down = down;
    s_injecting = 1;
    SDL_PushEvent(&ev);
    s_injecting = 0;
}

static void push_mouse_wheel(int dy)
{
    SDL_Event ev;
    memset(&ev, 0, sizeof(ev));
    ev.type = SDL_MOUSEWHEEL;
    ev.wheel.y = dy;
    s_injecting = 1;
    SDL_PushEvent(&ev);
    s_injecting = 0;
}

static void push_key(SDL_Keycode sym, SDL_Scancode scancode, int down)
{
    SDL_Event ev;
    memset(&ev, 0, sizeof(ev));
    ev.type = down ? SDL_KEYDOWN : SDL_KEYUP;
    ev.key.state = down ? SDL_PRESSED : SDL_RELEASED;
    ev.key.repeat = 0;
    ev.key.keysym.sym = sym;
    ev.key.keysym.scancode = scancode;
    ev.key.keysym.mod = SDL_GetModState();
    s_injecting = 1;
    SDL_PushEvent(&ev);
    s_injecting = 0;
}

static void push_text_char(char ch)
{
    SDL_Event ev;
    memset(&ev, 0, sizeof(ev));
    ev.type = SDL_TEXTINPUT;
    ev.text.timestamp = SDL_GetTicks();
    ev.text.text[0] = ch;
    ev.text.text[1] = '\0';
    s_injecting = 1;
    SDL_PushEvent(&ev);
    s_injecting = 0;
}

static SDL_Scancode ascii_to_scancode(int key)
{
    if (key >= 'a' && key <= 'z') return (SDL_Scancode)(SDL_SCANCODE_A + (key - 'a'));
    if (key >= 'A' && key <= 'Z') return (SDL_Scancode)(SDL_SCANCODE_A + (key - 'A'));
    if (key >= '1' && key <= '9') return (SDL_Scancode)(SDL_SCANCODE_1 + (key - '1'));
    switch (key) {
    case '0': case ')': return SDL_SCANCODE_0;
    case '!': return SDL_SCANCODE_1;
    case '@': return SDL_SCANCODE_2;
    case '#': return SDL_SCANCODE_3;
    case '$': return SDL_SCANCODE_4;
    case '%': return SDL_SCANCODE_5;
    case '^': return SDL_SCANCODE_6;
    case '&': return SDL_SCANCODE_7;
    case '*': return SDL_SCANCODE_8;
    case '(': return SDL_SCANCODE_9;
    case ' ': return SDL_SCANCODE_SPACE;
    case SDLK_RETURN: return SDL_SCANCODE_RETURN;
    case SDLK_BACKSPACE: return SDL_SCANCODE_BACKSPACE;
    case SDLK_ESCAPE: return SDL_SCANCODE_ESCAPE;
    case SDLK_TAB: return SDL_SCANCODE_TAB;
    case '-': case '_': return SDL_SCANCODE_MINUS;
    case '=': case '+': return SDL_SCANCODE_EQUALS;
    case '[': case '{': return SDL_SCANCODE_LEFTBRACKET;
    case ']': case '}': return SDL_SCANCODE_RIGHTBRACKET;
    case '\\': case '|': return SDL_SCANCODE_BACKSLASH;
    case ';': case ':': return SDL_SCANCODE_SEMICOLON;
    case '\'': case '"': return SDL_SCANCODE_APOSTROPHE;
    case ',': case '<': return SDL_SCANCODE_COMMA;
    case '.': case '>': return SDL_SCANCODE_PERIOD;
    case '/': case '?': return SDL_SCANCODE_SLASH;
    case '~': return SDL_SCANCODE_GRAVE;
    default: return SDL_SCANCODE_UNKNOWN;
    }
}

/* ---- Geometry helpers ---- */
int android_input_bar_height(int win_h)
{
    int h = (int)((float)win_h * 0.068f + 0.5f);
    if (h < 48) h = 48;
    if (h > 105) h = 105;
    if (win_h > 0 && h > win_h / 4) h = win_h / 4;
    return h;
}

static float bar_height(int win_h)
{
    return (float)android_input_bar_height(win_h);
}

static float kbd_height(int win_h)
{
    float h = (float)win_h * 0.30f;
    if (h < 200.0f) h = 200.0f;
    if (h > 420.0f) h = 420.0f;
    return h;
}

static float bar_total_weight(void)
{
    float s = 0.0f;
    for (int i = 0; i < NUM_BAR_BUTTONS; i++) s += kBarButtons[i].weight;
    return s;
}

static float row_total_weight(const KbdRow *row)
{
    float s = 0.0f;
    for (int c = 0; c < row->count; c++) s += row->keys[c].weight;
    return s;
}

static void set_kbd_open(int open)
{
    s_kbd_open = open;
    s_last_kbd_row = -1;
    s_last_kbd_col = -1;
    if (!s_kbd_open) {
        s_shift_mode = 0;
        s_ctrl_active = 0;
        s_sym_mode = 0;
    }
}

static void trigger_kbd_key(const KbdKey *k)
{
    if (k->key == KBD_ACT_SHIFT) { s_shift_mode = (s_shift_mode + 1) % 3; return; }
    if (k->key == KBD_ACT_SYM)   { s_sym_mode = !s_sym_mode; s_last_kbd_row = -1; s_last_kbd_col = -1; return; }
    if (k->key == KBD_ACT_CTRL)  { s_ctrl_active = !s_ctrl_active; return; }
    if (k->key == KBD_ACT_HIDE)  { set_kbd_open(0); return; }

    int shifted = (s_shift_mode > 0);
    int code = shifted ? k->shift_key : k->key;
    SDL_Scancode sc = ascii_to_scancode(code);
    SDL_Keycode sym;
    if (code >= 'A' && code <= 'Z') sym = (SDL_Keycode)(code + 32);
    else if (code == '<') sym = SDLK_COMMA;
    else if (code == '>') sym = SDLK_PERIOD;
    else sym = (SDL_Keycode)code;

    int needs_shift = shifted || (code >= 'A' && code <= 'Z') ||
        (code == '<' || code == '>' || code == '?' || code == '!' || code == '@' ||
         code == '#' || code == '$' || code == '%' || code == '^' || code == '&' ||
         code == '*' || code == '(' || code == ')' || code == '_' || code == '+' ||
         code == '{' || code == '}' || code == '|' || code == ':' || code == '"' ||
         code == '~');

    SDL_Keymod mod = KMOD_NONE;
    if (s_ctrl_active) mod = (SDL_Keymod)(mod | KMOD_LCTRL);
    if (needs_shift)   mod = (SDL_Keymod)(mod | KMOD_LSHIFT);

    SDL_SetModState(mod);
    if (s_ctrl_active) {
        push_key(sym, sc, 1);
        push_key(sym, sc, 0);
        s_ctrl_active = 0;
        s_clear_mod_ticks = 2;
    } else if (code >= 32 && code <= 126) {
        push_key(sym, sc, 1);
        push_text_char((char)code);
        push_key(sym, sc, 0);
        if (mod != KMOD_NONE) s_clear_mod_ticks = 2;
    } else {
        push_key(sym, sc, 1);
        push_key(sym, sc, 0);
        if (mod != KMOD_NONE) s_clear_mod_ticks = 2;
    }
    if (s_shift_mode == 1) s_shift_mode = 0;
}

static int count_game_fingers(void)
{
    int n = 0;
    for (int i = 0; i < MAX_FINGERS; i++) {
        if (s_fingers[i].active && s_fingers[i].role == 0) n++;
    }
    return n;
}

static FingerSlot *find_finger(SDL_FingerID id)
{
    for (int i = 0; i < MAX_FINGERS; i++) {
        if (s_fingers[i].active && s_fingers[i].id == id) return &s_fingers[i];
    }
    return NULL;
}

static FingerSlot *alloc_finger(SDL_FingerID id)
{
    for (int i = 0; i < MAX_FINGERS; i++) {
        if (!s_fingers[i].active) {
            s_fingers[i].active = 1;
            s_fingers[i].id = id;
            return &s_fingers[i];
        }
    }
    return NULL;
}

void android_input_update(SDL_Window *window)
{
    (void)window;
    if (s_clear_mod_ticks > 0) {
        s_clear_mod_ticks--;
        if (s_clear_mod_ticks == 0) SDL_SetModState(KMOD_NONE);
    }
    if (s_pending_release_ticks > 0) {
        s_pending_release_ticks--;
        if (s_pending_release_ticks == 0 && s_pending_release_btn != 0) {
            Uint8 btn = s_pending_release_btn;
            s_pending_release_btn = 0;
            push_mouse_button(btn, 0, (int)s_cursor_x, (int)s_cursor_y);
        }
    }
}

int android_input_filter_event(SDL_Window *window, SDL_Event *event)
{
    if (s_injecting || !event) return 0;

    int win_w = 1280, win_h = 720;
    if (window) SDL_GetWindowSize(window, &win_w, &win_h);
    if (win_w <= 0) win_w = 1280;
    if (win_h <= 0) win_h = 720;

    /* Suppress SDL's synthesized mouse events from touch so only our Magic DOSBox controls drive the mouse */
    if (event->type == SDL_MOUSEMOTION && event->motion.which == SDL_TOUCH_MOUSEID) return 1;
    if ((event->type == SDL_MOUSEBUTTONDOWN || event->type == SDL_MOUSEBUTTONUP) &&
        event->button.which == SDL_TOUCH_MOUSEID) return 1;

    switch (event->type) {
    case SDL_FINGERDOWN: {
        float px = event->tfinger.x * (float)win_w;
        float py = event->tfinger.y * (float)win_h;
        if (px < 0) px = 0; if (px >= (float)win_w) px = (float)(win_w - 1);
        if (py < 0) py = 0; if (py >= (float)win_h) py = (float)(win_h - 1);

        FingerSlot *slot = alloc_finger(event->tfinger.fingerId);
        if (!slot) return 1;
        slot->x = px;
        slot->y = py;

        float bh = bar_height(win_h);
        float bar_top = (float)win_h - bh;

        /* 1. Bottom shortcut bar */
        if (py >= bar_top) {
            float tot = bar_total_weight();
            float cur_x = 0.0f;
            slot->role = 3;
            for (int i = 0; i < NUM_BAR_BUTTONS; i++) {
                float bw = (float)win_w * (kBarButtons[i].weight / tot);
                if (px >= cur_x && px <= cur_x + bw) {
                    s_last_bar_idx = i;
                    int act = kBarButtons[i].action;
                    if (act == BAR_ACT_RCLK) {
                        slot->role = 2;
                        if (s_pending_release_btn == SDL_BUTTON_RIGHT) {
                            push_mouse_button(SDL_BUTTON_RIGHT, 0, (int)s_cursor_x, (int)s_cursor_y);
                            s_pending_release_btn = 0;
                            s_pending_release_ticks = 0;
                        }
                        push_mouse_motion((int)s_cursor_x, (int)s_cursor_y, 0, 0);
                        push_mouse_button(SDL_BUTTON_RIGHT, 1, (int)s_cursor_x, (int)s_cursor_y);
                    } else if (act == BAR_ACT_KB) {
                        set_kbd_open(!s_kbd_open);
                    } else if (act == BAR_ACT_STAIRS_DOWN) {
                        SDL_SetModState(KMOD_LSHIFT);
                        push_key(SDLK_PERIOD, SDL_SCANCODE_PERIOD, 1);
                        push_text_char('>');
                        push_key(SDLK_PERIOD, SDL_SCANCODE_PERIOD, 0);
                        s_clear_mod_ticks = 2;
                    } else if (act == BAR_ACT_STAIRS_UP) {
                        SDL_SetModState(KMOD_LSHIFT);
                        push_key(SDLK_COMMA, SDL_SCANCODE_COMMA, 1);
                        push_text_char('<');
                        push_key(SDLK_COMMA, SDL_SCANCODE_COMMA, 0);
                        s_clear_mod_ticks = 2;
                    } else if (act == BAR_ACT_WAIT) {
                        SDL_SetModState(KMOD_NONE);
                        push_key(SDLK_KP_5, SDL_SCANCODE_KP_5, 1);
                        push_key(SDLK_KP_5, SDL_SCANCODE_KP_5, 0);
                    } else {
                        SDL_SetModState(KMOD_NONE);
                        SDL_Scancode sc = ascii_to_scancode(act);
                        push_key((SDL_Keycode)act, sc, 1);
                        if (act >= 32 && act <= 126) push_text_char((char)act);
                        push_key((SDL_Keycode)act, sc, 0);
                    }
                    break;
                }
                cur_x += bw;
            }
            return 1;
        }

        /* 2. Expanded on-screen keyboard directly above shortcut bar */
        if (s_kbd_open) {
            float kh = kbd_height(win_h);
            float kbd_top = bar_top - kh;
            if (py >= kbd_top && py < bar_top) {
                slot->role = 3;
                float row_h = (kh - 12.0f) / 4.0f;
                float pad_x = 14.0f;
                float inner_w = (float)win_w - pad_x * 2.0f;
                int r = (int)((py - (kbd_top + 6.0f)) / row_h);
                if (r < 0) r = 0; if (r > 3) r = 3;
                const KbdRow *rows = s_sym_mode ? kSymRows : kAlphaRows;
                const KbdRow *row = &rows[r];
                float tot = row_total_weight(row);
                float cur_x = pad_x;
                for (int c = 0; c < row->count; c++) {
                    float kw = inner_w * (row->keys[c].weight / tot);
                    if (px >= cur_x && px <= cur_x + kw) {
                        s_last_kbd_row = r;
                        s_last_kbd_col = c;
                        trigger_kbd_key(&row->keys[c]);
                        break;
                    }
                    cur_x += kw;
                }
                return 1;
            }
        }

        /* 3. Outside shortcut bar & keyboard: laptop-style touchpad */
        slot->role = 0;
        {
            int gf = count_game_fingers();
            Uint32 now = SDL_GetTicks();
            if (gf == 1) {
                s_tp_max_fingers = 1;
                s_tp_down_ticks = now;
                s_tp_moved = 0.0f;
                s_tp_scrolled = 0;
                s_scroll_accum = 0.0f;
                /* Double-tap & hold: left-click drag */
                if (s_tp_last_tap_ticks != 0 && (now - s_tp_last_tap_ticks) <= 300) {
                    if (s_pending_release_btn == SDL_BUTTON_LEFT) {
                        push_mouse_button(SDL_BUTTON_LEFT, 0, (int)s_cursor_x, (int)s_cursor_y);
                        s_pending_release_btn = 0;
                        s_pending_release_ticks = 0;
                    }
                    s_tp_dragging = 1;
                    s_tp_last_tap_ticks = 0;
                    push_mouse_motion((int)s_cursor_x, (int)s_cursor_y, 0, 0);
                    push_mouse_button(SDL_BUTTON_LEFT, 1, (int)s_cursor_x, (int)s_cursor_y);
                }
            } else {
                if (s_tp_dragging) {
                    push_mouse_button(SDL_BUTTON_LEFT, 0, (int)s_cursor_x, (int)s_cursor_y);
                    s_tp_dragging = 0;
                }
                if (gf > s_tp_max_fingers) s_tp_max_fingers = gf;
                s_scroll_accum = 0.0f;
            }
        }
        return 1;
    }

    case SDL_FINGERMOTION: {
        FingerSlot *slot = find_finger(event->tfinger.fingerId);
        if (!slot) return 1;
        float px = event->tfinger.x * (float)win_w;
        float py = event->tfinger.y * (float)win_h;
        if (px < 0) px = 0; if (px >= (float)win_w) px = (float)(win_w - 1);
        if (py < 0) py = 0; if (py >= (float)win_h) py = (float)(win_h - 1);

        float dx = px - slot->x;
        float dy = py - slot->y;
        slot->x = px;
        slot->y = py;

        if (slot->role == 0) {
            s_tp_moved += fabsf(dx) + fabsf(dy);
            int gf = count_game_fingers();
            if (gf == 1 && s_tp_max_fingers == 1) {
                /* 1-finger relative touchpad glide (moves cursor + live hover tooltips) */
                int old_x = (int)s_cursor_x;
                int old_y = (int)s_cursor_y;
                float max_y = (float)win_h - bar_height(win_h) - 1.0f;
                if (max_y < 0.0f) max_y = 0.0f;
                s_cursor_x += dx * kTouchpadGain;
                s_cursor_y += dy * kTouchpadGain;
                if (s_cursor_x < 0.0f) s_cursor_x = 0.0f;
                if (s_cursor_x >= (float)win_w) s_cursor_x = (float)(win_w - 1);
                if (s_cursor_y < 0.0f) s_cursor_y = 0.0f;
                if (s_cursor_y > max_y) s_cursor_y = max_y;
                if ((int)s_cursor_x != old_x || (int)s_cursor_y != old_y) {
                    push_mouse_motion((int)s_cursor_x, (int)s_cursor_y,
                                      (int)s_cursor_x - old_x, (int)s_cursor_y - old_y);
                }
            } else if (gf >= 2) {
                /* 2-finger vertical drag: mouse wheel scroll */
                s_scroll_accum += dy;
                float step = (float)win_h * 0.045f;
                if (step < 26.0f) step = 26.0f;
                while (s_scroll_accum >= step) {
                    push_mouse_wheel(1);
                    s_tp_scrolled = 1;
                    s_scroll_accum -= step;
                }
                while (s_scroll_accum <= -step) {
                    push_mouse_wheel(-1);
                    s_tp_scrolled = 1;
                    s_scroll_accum += step;
                }
            }
        }
        return 1;
    }

    case SDL_FINGERUP: {
        FingerSlot *slot = find_finger(event->tfinger.fingerId);
        if (!slot) return 1;
        int role = slot->role;
        slot->active = 0;

        if (role == 2) {
            push_mouse_button(SDL_BUTTON_RIGHT, 0, (int)s_cursor_x, (int)s_cursor_y);
            s_last_bar_idx = -1;
        } else if (role == 3) {
            s_last_bar_idx = -1;
            s_last_kbd_row = -1;
            s_last_kbd_col = -1;
        } else if (role == 0) {
            int remaining = count_game_fingers();
            if (remaining < 2) s_scroll_accum = 0.0f;
            if (remaining == 0) {
                Uint32 dt = SDL_GetTicks() - s_tp_down_ticks;
                if (s_tp_dragging) {
                    push_mouse_button(SDL_BUTTON_LEFT, 0, (int)s_cursor_x, (int)s_cursor_y);
                    s_tp_dragging = 0;
                } else if (s_tp_max_fingers == 1 && dt <= 280 && s_tp_moved <= 18.0f) {
                    /* 1-finger quick tap -> Left Click (release after 2 frames so ToME4 registers it cleanly) */
                    if (s_pending_release_btn != 0) {
                        push_mouse_button(s_pending_release_btn, 0, (int)s_cursor_x, (int)s_cursor_y);
                        s_pending_release_btn = 0;
                        s_pending_release_ticks = 0;
                    }
                    push_mouse_motion((int)s_cursor_x, (int)s_cursor_y, 0, 0);
                    push_mouse_button(SDL_BUTTON_LEFT, 1, (int)s_cursor_x, (int)s_cursor_y);
                    s_pending_release_btn = SDL_BUTTON_LEFT;
                    s_pending_release_ticks = 2;
                    s_tp_last_tap_ticks = SDL_GetTicks();
                } else if (s_tp_max_fingers >= 2 && !s_tp_scrolled && dt <= 320 && s_tp_moved <= 52.0f) {
                    /* 2-finger quick tap -> Right Click (release after 2 frames) */
                    if (s_pending_release_btn != 0) {
                        push_mouse_button(s_pending_release_btn, 0, (int)s_cursor_x, (int)s_cursor_y);
                        s_pending_release_btn = 0;
                        s_pending_release_ticks = 0;
                    }
                    push_mouse_motion((int)s_cursor_x, (int)s_cursor_y, 0, 0);
                    push_mouse_button(SDL_BUTTON_RIGHT, 1, (int)s_cursor_x, (int)s_cursor_y);
                    s_pending_release_btn = SDL_BUTTON_RIGHT;
                    s_pending_release_ticks = 2;
                }
                s_tp_max_fingers = 0;
                s_tp_moved = 0.0f;
                s_tp_scrolled = 0;
            }
        }
        return 1;
    }

    default:
        return 0;
    }
}

/* ---- GLES 1.1 Overlay Drawing ---- */
static void draw_rect_solid(float x0, float y0, float x1, float y1,
                            float r, float g, float b, float a)
{
    GLfloat verts[12] = {
        x0, y0,  x1, y0,  x1, y1,
        x0, y0,  x1, y1,  x0, y1
    };
    glColor4f(r, g, b, a);
    gl_c_vertices_ptr = NULL;
    glVertexPointer(2, GL_FLOAT, 0, verts);
    glDrawArrays(GL_TRIANGLES, 0, 6);
}

static void draw_rect_border(float x0, float y0, float x1, float y1, float bw,
                             float r, float g, float b, float a)
{
    draw_rect_solid(x0 - bw, y0 - bw, x1 + bw, y0, r, g, b, a);
    draw_rect_solid(x0 - bw, y1, x1 + bw, y1 + bw, r, g, b, a);
    draw_rect_solid(x0 - bw, y0, x0, y1, r, g, b, a);
    draw_rect_solid(x1, y0, x1 + bw, y1, r, g, b, a);
}

static void draw_bitmap_text_centered(const char *str, float cx, float cy, float scale,
                                      float r, float g, float b, float a)
{
    if (!str || !*str) return;
    int len = (int)strlen(str);
    float char_w = 5.0f * scale;
    float gap = 1.5f * scale;
    float total_w = (float)len * char_w + (float)(len - 1) * gap;
    float total_h = 7.0f * scale;
    float start_x = floorf(cx - total_w * 0.5f);
    float start_y = floorf(cy - total_h * 0.5f);

    GLfloat verts[512 * 12];
    int nverts = 0;

    for (int i = 0; i < len; i++) {
        unsigned char c = (unsigned char)str[i];
        if (c < 32 || c > 126) c = '?';
        const unsigned char *glyph = s_font5x7[c - 32];
        float gx = start_x + (float)i * (char_w + gap);

        for (int row = 0; row < 7; row++) {
            unsigned char bits = glyph[row];
            if (!bits) continue;
            float py0 = start_y + (float)row * scale;
            float py1 = py0 + scale;
            for (int col = 0; col < 5; col++) {
                if (bits & (1 << (4 - col))) {
                    if (nverts + 6 > 512 * 6) break;
                    float px0 = gx + (float)col * scale;
                    float px1 = px0 + scale;
                    int idx = nverts * 2;
                    verts[idx + 0] = px0; verts[idx + 1] = py0;
                    verts[idx + 2] = px1; verts[idx + 3] = py0;
                    verts[idx + 4] = px1; verts[idx + 5] = py1;
                    verts[idx + 6] = px0; verts[idx + 7] = py0;
                    verts[idx + 8] = px1; verts[idx + 9] = py1;
                    verts[idx +10] = px0; verts[idx +11] = py1;
                    nverts += 6;
                }
            }
        }
    }

    if (nverts > 0) {
        glColor4f(r, g, b, a);
        gl_c_vertices_ptr = NULL;
        glVertexPointer(2, GL_FLOAT, 0, verts);
        glDrawArrays(GL_TRIANGLES, 0, nverts);
    }
}

void android_input_draw_overlay(SDL_Window *window)
{
    if (!window) return;
    int win_w = 1280, win_h = 720;
    SDL_GetWindowSize(window, &win_w, &win_h);
    if (win_w <= 0 || win_h <= 0) return;

    GLboolean was_tex = glIsEnabled(GL_TEXTURE_2D);
    GLboolean was_depth = glIsEnabled(GL_DEPTH_TEST);
    GLboolean was_scissor = glIsEnabled(GL_SCISSOR_TEST);
    GLboolean was_blend = glIsEnabled(GL_BLEND);

    glDisable(GL_TEXTURE_2D);
    glDisable(GL_DEPTH_TEST);
    glDisable(GL_SCISSOR_TEST);
    glEnable(GL_BLEND);
    glBlendFunc(GL_SRC_ALPHA, GL_ONE_MINUS_SRC_ALPHA);
    glDisableClientState(GL_TEXTURE_COORD_ARRAY);
    glDisableClientState(GL_COLOR_ARRAY);
    glEnableClientState(GL_VERTEX_ARRAY);

    glViewport(0, 0, win_w, win_h);
    glMatrixMode(GL_PROJECTION);
    glPushMatrix();
    glLoadIdentity();
    glOrtho(0, win_w, win_h, 0, -1, 1);

    glMatrixMode(GL_MODELVIEW);
    glPushMatrix();
    glLoadIdentity();

    float scale = (float)win_h / 1080.0f;
    if (scale < 0.65f) scale = 0.65f;

    float bh = bar_height(win_h);
    float bar_top = (float)win_h - bh;

    /* 1. Draw expanded keyboard above shortcut bar */
    if (s_kbd_open) {
        float kh = kbd_height(win_h);
        float kbd_top = bar_top - kh;
        draw_rect_solid(0.0f, kbd_top, (float)win_w, bar_top, 0.04f, 0.055f, 0.09f, 0.80f);
        draw_rect_solid(0.0f, kbd_top, (float)win_w, kbd_top + 2.0f, 0.31f, 0.69f, 0.82f, 0.90f);

        float row_h = (kh - 12.0f) / 4.0f;
        float pad_x = 14.0f;
        float inner_w = (float)win_w - pad_x * 2.0f;
        const KbdRow *rows = s_sym_mode ? kSymRows : kAlphaRows;
        int shifted = (s_shift_mode > 0);

        for (int r = 0; r < 4; r++) {
            const KbdRow *row = &rows[r];
            float tot_w = row_total_weight(row);
            float y0 = kbd_top + 6.0f + (float)r * row_h + 3.0f;
            float y1 = kbd_top + 6.0f + (float)(r + 1) * row_h - 3.0f;

            float cur_x = pad_x;
            for (int c = 0; c < row->count; c++) {
                const KbdKey *k = &row->keys[c];
                float kw = inner_w * (k->weight / tot_w);
                float x0 = cur_x + 3.0f;
                float x1 = cur_x + kw - 3.0f;
                cur_x += kw;

                float fr = 0.12f, fg = 0.16f, fb = 0.24f, fa = 0.84f;
                float tr = 1.0f,  tg = 1.0f,  tb = 1.0f;
                if (k->key == KBD_ACT_SHIFT) {
                    if (s_shift_mode == 2)      { fr = 0.65f; fg = 0.46f; fb = 0.09f; tr = 1.0f; tg = 0.95f; tb = 0.4f; }
                    else if (s_shift_mode == 1) { fr = 0.19f; fg = 0.49f; fb = 0.62f; tr = 1.0f; tg = 0.95f; tb = 0.4f; }
                    else                        { fr = 0.16f; fg = 0.21f; fb = 0.28f; }
                } else if (k->key == KBD_ACT_SYM) {
                    fr = 0.14f; fg = 0.34f; fb = 0.46f; tr = 0.65f; tg = 0.95f; tb = 1.0f;
                } else if (k->key == KBD_ACT_CTRL) {
                    if (s_ctrl_active) { fr = 0.58f; fg = 0.20f; fb = 0.66f; tr = 1.0f; tg = 0.7f; tb = 1.0f; }
                    else               { fr = 0.16f; fg = 0.21f; fb = 0.28f; }
                } else if (k->key == KBD_ACT_HIDE) {
                    fr = 0.45f; fg = 0.15f; fb = 0.15f; tr = 1.0f; tg = 0.65f; tb = 0.65f;
                } else if (k->key == SDLK_RETURN) {
                    fr = 0.12f; fg = 0.38f; fb = 0.20f;
                } else if (k->key == SDLK_ESCAPE) {
                    fr = 0.48f; fg = 0.13f; fb = 0.13f;
                } else if (k->key == SDLK_BACKSPACE) {
                    fr = 0.36f; fg = 0.20f; fb = 0.16f;
                }

                draw_rect_solid(x0, y0, x1, y1, fr, fg, fb, fa);
                if (r == s_last_kbd_row && c == s_last_kbd_col)
                    draw_rect_border(x0, y0, x1, y1, 2.0f, 0.96f, 0.86f, 0.45f, 0.98f);
                else
                    draw_rect_border(x0, y0, x1, y1, 1.2f, 0.47f, 0.57f, 0.69f, 0.72f);

                const char *lbl = (k->key == KBD_ACT_SHIFT)
                    ? (s_shift_mode == 2 ? "CAPS" : "SHF")
                    : (shifted ? k->shift_label : k->label);
                float tscale = (strlen(lbl) > 2 ? 2.6f : 3.2f) * scale;
                draw_bitmap_text_centered(lbl, (x0 + x1) * 0.5f, (y0 + y1) * 0.5f,
                                          tscale, tr, tg, tb, 1.0f);
            }
        }
    }

    /* 2. Draw bottom shortcut bar */
    draw_rect_solid(0.0f, bar_top, (float)win_w, (float)win_h, 0.04f, 0.05f, 0.08f, 0.88f);
    draw_rect_solid(0.0f, bar_top, (float)win_w, bar_top + 2.0f, 0.32f, 0.50f, 0.65f, 0.85f);

    float tot_bw = bar_total_weight();
    float cur_x = 0.0f;
    for (int i = 0; i < NUM_BAR_BUTTONS; i++) {
        const BarButton *b = &kBarButtons[i];
        float bw = (float)win_w * (b->weight / tot_bw);
        float x0 = cur_x + 4.0f;
        float x1 = cur_x + bw - 4.0f;
        float y0 = bar_top + 5.0f;
        float y1 = (float)win_h - 5.0f;
        cur_x += bw;

        float br = b->r, bg = b->g, bb = b->b;
        int active = (b->action == BAR_ACT_RCLK && s_right_down) ||
                     (b->action == BAR_ACT_KB && s_kbd_open);
        if (active) { br += 0.20f; bg += 0.20f; bb += 0.20f; }

        draw_rect_solid(x0, y0, x1, y1, br, bg, bb, 0.90f);
        if (active || i == s_last_bar_idx)
            draw_rect_border(x0, y0, x1, y1, 2.0f, 0.95f, 0.88f, 0.45f, 0.98f);
        else
            draw_rect_border(x0, y0, x1, y1, 1.2f, 0.48f, 0.60f, 0.72f, 0.75f);

        float tscale = (strlen(b->label) > 2 ? 2.8f : 3.4f) * scale;
        draw_bitmap_text_centered(b->label, (x0 + x1) * 0.5f, (y0 + y1) * 0.5f,
                                  tscale, b->tr, b->tg, b->tb, 1.0f);
    }

    /* 3. Draw virtual mouse cursor (green when LCLK held, gold when RCLK held, white normal) */
    float cx = s_cursor_x, cy = s_cursor_y;
    float cr = 1.0f, cg = 1.0f, cb = 1.0f;
    if (s_right_down)     { cr = 1.0f; cg = 0.82f; cb = 0.15f; }
    else if (s_left_down) { cr = 0.35f; cg = 1.0f; cb = 0.45f; }

    float cs = 1.25f * scale;
    GLfloat outline[6] = {
        cx - 1.5f, cy - 1.5f,
        cx - 1.5f, cy + 22.0f * cs,
        cx + 16.0f * cs, cy + 14.5f * cs,
    };
    glColor4f(0.0f, 0.0f, 0.0f, 0.95f);
    gl_c_vertices_ptr = NULL;
    glVertexPointer(2, GL_FLOAT, 0, outline);
    glDrawArrays(GL_TRIANGLES, 0, 3);

    GLfloat inner[6] = {
        cx, cy,
        cx, cy + 18.0f * cs,
        cx + 12.5f * cs, cy + 12.0f * cs,
    };
    glColor4f(cr, cg, cb, 0.98f);
    gl_c_vertices_ptr = NULL;
    glVertexPointer(2, GL_FLOAT, 0, inner);
    glDrawArrays(GL_TRIANGLES, 0, 3);

    /* Restore T-Engine4's expected GL state */
    glColor4f(1.0f, 1.0f, 1.0f, 1.0f);
    gl_c_r = -1.0f;
    gl_c_vertices_ptr = NULL;
    glEnableClientState(GL_TEXTURE_COORD_ARRAY);
    glEnableClientState(GL_COLOR_ARRAY);

    glViewport(0, (GLint)bh, win_w, win_h - (GLint)bh);
    glMatrixMode(GL_MODELVIEW);
    glPopMatrix();
    glMatrixMode(GL_PROJECTION);
    glPopMatrix();
    glMatrixMode(GL_MODELVIEW);

    if (was_tex) glEnable(GL_TEXTURE_2D);
    if (was_depth) glEnable(GL_DEPTH_TEST);
    if (was_scissor) glEnable(GL_SCISSOR_TEST);
    if (!was_blend) glDisable(GL_BLEND);
}

#endif /* __ANDROID__ */
