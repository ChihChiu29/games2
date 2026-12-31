#ifdef __SWITCH__

#include "switch_input.h"
#include "glew.h"
#include "tgl.h"
#include <math.h>
#include <string.h>

/* Standard libnx SDL2 Joy-Con / Pro Controller button indices */
enum {
    SW_BTN_A      = 0,
    SW_BTN_B      = 1,
    SW_BTN_X      = 2,
    SW_BTN_Y      = 3,
    SW_BTN_LSTICK = 4,
    SW_BTN_RSTICK = 5,
    SW_BTN_L      = 6,
    SW_BTN_R      = 7,
    SW_BTN_ZL     = 8,
    SW_BTN_ZR     = 9,
    SW_BTN_PLUS   = 10,
    SW_BTN_MINUS  = 11,
    SW_BTN_DLEFT  = 12,
    SW_BTN_DUP    = 13,
    SW_BTN_DRIGHT = 14,
    SW_BTN_DDOWN  = 15
};

enum {
    TOUCH_MODE_LEFT  = 0,
    TOUCH_MODE_RIGHT = 1,
    TOUCH_MODE_HOVER = 2
};

/* Shortcut bar actions */
enum {
    BAR_ACT_RCLK        = -2002,
    BAR_ACT_HOV         = -2007,
    BAR_ACT_KB          = -2003,
    BAR_ACT_STAIRS_DOWN = -2004,
    BAR_ACT_STAIRS_UP   = -2005,
    BAR_ACT_WAIT        = -2006
};

typedef struct {
    const char *label;
    int         action; /* positive = SDL_Keycode, negative = BAR_ACT_* */
    float       r, g, b;
    float       tr, tg, tb;
    float       weight;
} BarButton;

/* Bottom shortcut bar: RCLK (one-shot) + HOV (toggle) + common non-UI ToME4 keys + KB */
static const BarButton kBarButtons[] = {
    { "RCLK", BAR_ACT_RCLK,        0.52f, 0.36f, 0.12f, 1.00f, 0.92f, 0.55f, 1.25f },
    { "HOV",  BAR_ACT_HOV,         0.10f, 0.38f, 0.46f, 0.72f, 0.96f, 1.00f, 1.15f },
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

/* Special on-screen keyboard actions */
enum {
    KBD_ACT_SHIFT = -1001,
    KBD_ACT_CTRL  = -1002,
    KBD_ACT_HIDE  = -1003,
    KBD_ACT_SYM   = -1004
};

typedef struct {
    const char *label;
    const char *shift_label;
    int         key;        /* ASCII or negative KBD_ACT_* or SDLK_* */
    int         shift_key;
    float       weight;
} KbdKey;

typedef struct {
    const KbdKey *keys;
    int           count;
} KbdRow;

/* --- Page 0: Clean DCSS-style Letters Keyboard (4 roomy rows) --- */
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

/* --- Page 1: Numbers & Symbols Keyboard (4 roomy rows) --- */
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

/* Compact 5x7 ASCII bitmap font (32..126), 7 rows of 5 bits (MSB=bit4..LSB=bit0) */
static const unsigned char s_font5x7[95][7] = {
    {0x00,0x00,0x00,0x00,0x00,0x00,0x00}, /* 32 ' ' */
    {0x04,0x04,0x04,0x04,0x04,0x00,0x04}, /* 33 '!' */
    {0x0A,0x0A,0x0A,0x00,0x00,0x00,0x00}, /* 34 '"' */
    {0x0A,0x0A,0x1F,0x0A,0x1F,0x0A,0x0A}, /* 35 '#' */
    {0x04,0x0F,0x14,0x0E,0x05,0x1E,0x04}, /* 36 '$' */
    {0x18,0x19,0x02,0x04,0x08,0x13,0x03}, /* 37 '%' */
    {0x0C,0x12,0x14,0x08,0x15,0x12,0x0D}, /* 38 '&' */
    {0x04,0x04,0x08,0x00,0x00,0x00,0x00}, /* 39 ''' */
    {0x02,0x04,0x08,0x08,0x08,0x04,0x02}, /* 40 '(' */
    {0x08,0x04,0x02,0x02,0x02,0x04,0x08}, /* 41 ')' */
    {0x00,0x04,0x15,0x0E,0x15,0x04,0x00}, /* 42 '*' */
    {0x00,0x04,0x04,0x1F,0x04,0x04,0x00}, /* 43 '+' */
    {0x00,0x00,0x00,0x00,0x04,0x04,0x08}, /* 44 ',' */
    {0x00,0x00,0x00,0x1F,0x00,0x00,0x00}, /* 45 '-' */
    {0x00,0x00,0x00,0x00,0x00,0x0C,0x0C}, /* 46 '.' */
    {0x01,0x01,0x02,0x04,0x08,0x10,0x10}, /* 47 '/' */
    {0x0E,0x11,0x13,0x15,0x19,0x11,0x0E}, /* 48 '0' */
    {0x04,0x0C,0x04,0x04,0x04,0x04,0x0E}, /* 49 '1' */
    {0x0E,0x11,0x01,0x02,0x04,0x08,0x1F}, /* 50 '2' */
    {0x1F,0x02,0x04,0x02,0x01,0x11,0x0E}, /* 51 '3' */
    {0x02,0x06,0x0A,0x12,0x1F,0x02,0x02}, /* 52 '4' */
    {0x1F,0x10,0x1E,0x01,0x01,0x11,0x0E}, /* 53 '5' */
    {0x06,0x08,0x10,0x1E,0x11,0x11,0x0E}, /* 54 '6' */
    {0x1F,0x01,0x02,0x04,0x08,0x08,0x08}, /* 55 '7' */
    {0x0E,0x11,0x11,0x0E,0x11,0x11,0x0E}, /* 56 '8' */
    {0x0E,0x11,0x11,0x0F,0x01,0x02,0x0C}, /* 57 '9' */
    {0x00,0x0C,0x0C,0x00,0x0C,0x0C,0x00}, /* 58 ':' */
    {0x00,0x0C,0x0C,0x00,0x0C,0x04,0x08}, /* 59 ';' */
    {0x02,0x04,0x08,0x10,0x08,0x04,0x02}, /* 60 '<' */
    {0x00,0x00,0x1F,0x00,0x1F,0x00,0x00}, /* 61 '=' */
    {0x08,0x04,0x02,0x01,0x02,0x04,0x08}, /* 62 '>' */
    {0x0E,0x11,0x01,0x02,0x04,0x00,0x04}, /* 63 '?' */
    {0x0E,0x11,0x01,0x0D,0x15,0x15,0x0E}, /* 64 '@' */
    {0x0E,0x11,0x11,0x11,0x1F,0x11,0x11}, /* 65 'A' */
    {0x1E,0x11,0x11,0x1E,0x11,0x11,0x1E}, /* 66 'B' */
    {0x0E,0x11,0x10,0x10,0x10,0x11,0x0E}, /* 67 'C' */
    {0x1C,0x12,0x11,0x11,0x11,0x12,0x1C}, /* 68 'D' */
    {0x1F,0x10,0x10,0x1E,0x10,0x10,0x1F}, /* 69 'E' */
    {0x1F,0x10,0x10,0x1E,0x10,0x10,0x10}, /* 70 'F' */
    {0x0E,0x11,0x10,0x17,0x11,0x11,0x0F}, /* 71 'G' */
    {0x11,0x11,0x11,0x1F,0x11,0x11,0x11}, /* 72 'H' */
    {0x0E,0x04,0x04,0x04,0x04,0x04,0x0E}, /* 73 'I' */
    {0x07,0x02,0x02,0x02,0x02,0x12,0x0C}, /* 74 'J' */
    {0x11,0x12,0x14,0x18,0x14,0x12,0x11}, /* 75 'K' */
    {0x10,0x10,0x10,0x10,0x10,0x10,0x1F}, /* 76 'L' */
    {0x11,0x1B,0x15,0x15,0x11,0x11,0x11}, /* 77 'M' */
    {0x11,0x11,0x19,0x15,0x13,0x11,0x11}, /* 78 'N' */
    {0x0E,0x11,0x11,0x11,0x11,0x11,0x0E}, /* 79 'O' */
    {0x1E,0x11,0x11,0x1E,0x10,0x10,0x10}, /* 80 'P' */
    {0x0E,0x11,0x11,0x11,0x15,0x12,0x0D}, /* 81 'Q' */
    {0x1E,0x11,0x11,0x1E,0x14,0x12,0x11}, /* 82 'R' */
    {0x0F,0x10,0x10,0x0E,0x01,0x01,0x1E}, /* 83 'S' */
    {0x1F,0x04,0x04,0x04,0x04,0x04,0x04}, /* 84 'T' */
    {0x11,0x11,0x11,0x11,0x11,0x11,0x0E}, /* 85 'U' */
    {0x11,0x11,0x11,0x11,0x11,0x0A,0x04}, /* 86 'V' */
    {0x11,0x11,0x11,0x15,0x15,0x1B,0x11}, /* 87 'W' */
    {0x11,0x11,0x0A,0x04,0x0A,0x11,0x11}, /* 88 'X' */
    {0x11,0x11,0x11,0x0A,0x04,0x04,0x04}, /* 89 'Y' */
    {0x1F,0x01,0x02,0x04,0x08,0x10,0x1F}, /* 90 'Z' */
    {0x0E,0x08,0x08,0x08,0x08,0x08,0x0E}, /* 91 '[' */
    {0x10,0x10,0x08,0x04,0x02,0x01,0x01}, /* 92 '\' */
    {0x0E,0x02,0x02,0x02,0x02,0x02,0x0E}, /* 93 ']' */
    {0x04,0x0A,0x11,0x00,0x00,0x00,0x00}, /* 94 '^' */
    {0x00,0x00,0x00,0x00,0x00,0x00,0x1F}, /* 95 '_' */
    {0x08,0x04,0x02,0x00,0x00,0x00,0x00}, /* 96 '`' */
    {0x00,0x00,0x0E,0x01,0x0F,0x11,0x0F}, /* 97 'a' */
    {0x10,0x10,0x16,0x19,0x11,0x11,0x1E}, /* 98 'b' */
    {0x00,0x00,0x0E,0x10,0x10,0x11,0x0E}, /* 99 'c' */
    {0x01,0x01,0x0D,0x13,0x11,0x11,0x0F}, /* 100 'd' */
    {0x00,0x00,0x0E,0x11,0x1F,0x10,0x0E}, /* 101 'e' */
    {0x06,0x09,0x08,0x1C,0x08,0x08,0x08}, /* 102 'f' */
    {0x00,0x0F,0x11,0x11,0x0F,0x01,0x0E}, /* 103 'g' */
    {0x10,0x10,0x16,0x19,0x11,0x11,0x11}, /* 104 'h' */
    {0x04,0x00,0x0C,0x04,0x04,0x04,0x0E}, /* 105 'i' */
    {0x02,0x00,0x06,0x02,0x02,0x12,0x0C}, /* 106 'j' */
    {0x10,0x10,0x12,0x14,0x18,0x14,0x12}, /* 107 'k' */
    {0x0C,0x04,0x04,0x04,0x04,0x04,0x0E}, /* 108 'l' */
    {0x00,0x00,0x1A,0x15,0x15,0x11,0x11}, /* 109 'm' */
    {0x00,0x00,0x16,0x19,0x11,0x11,0x11}, /* 110 'n' */
    {0x00,0x00,0x0E,0x11,0x11,0x11,0x0E}, /* 111 'o' */
    {0x00,0x00,0x1E,0x11,0x1E,0x10,0x10}, /* 112 'p' */
    {0x00,0x00,0x0D,0x13,0x0F,0x01,0x01}, /* 113 'q' */
    {0x00,0x00,0x16,0x19,0x10,0x10,0x10}, /* 114 'r' */
    {0x00,0x00,0x0E,0x10,0x0E,0x01,0x1E}, /* 115 's' */
    {0x08,0x08,0x1C,0x08,0x08,0x09,0x06}, /* 116 't' */
    {0x00,0x00,0x11,0x11,0x11,0x13,0x0D}, /* 117 'u' */
    {0x00,0x00,0x11,0x11,0x11,0x0A,0x04}, /* 118 'v' */
    {0x00,0x00,0x11,0x11,0x15,0x15,0x0A}, /* 119 'w' */
    {0x00,0x00,0x11,0x0A,0x04,0x0A,0x11}, /* 120 'x' */
    {0x00,0x00,0x11,0x11,0x0F,0x01,0x0E}, /* 121 'y' */
    {0x00,0x00,0x1F,0x02,0x04,0x08,0x1F}, /* 122 'z' */
    {0x02,0x04,0x04,0x08,0x04,0x04,0x02}, /* 123 '{' */
    {0x04,0x04,0x04,0x04,0x04,0x04,0x04}, /* 124 '|' */
    {0x08,0x04,0x04,0x02,0x04,0x04,0x08}, /* 125 '}' */
    {0x00,0x00,0x08,0x15,0x02,0x00,0x00}, /* 126 '~' */
};

static float s_cursor_x = 640.0f;
static float s_cursor_y = 360.0f;
static float s_lstick_x = 0.0f;
static float s_lstick_y = 0.0f;
static Uint32 s_last_tick = 0;

static int s_dpad_left = 0;
static int s_dpad_right = 0;
static int s_l1 = 0;
static int s_zl = 0;
static int s_left_down = 0;
static int s_right_down = 0;
static int s_touch_active = 0;
static int s_touch_in_overlay = 0;
static int s_touch_mode = TOUCH_MODE_LEFT;
static int s_cursor_visible = 1;

/* On-screen shortcut bar & keyboard state */
static int s_bar_rclk_armed = 0; /* one-shot: next game touch sends right-click */
static int s_bar_hov_active = 0; /* toggle: game touches hover only without clicking */
static int s_last_bar_idx = -1;
static int s_kbd_open = 0;
static int s_sym_mode = 0;      /* 0 = ABC, 1 = ?123 */
static int s_shift_mode = 0;    /* 0 = off, 1 = one-shot Shift, 2 = Caps Lock */
static int s_ctrl_active = 0;   /* one-shot Ctrl */
static int s_clear_mod_ticks = 0;
static int s_last_kbd_row = -1;
static int s_last_kbd_col = -1;
static SDL_FingerID s_touch_finger_id = 0;

/* Synthetic event tag so our own pushed events pass straight through */
static int s_injecting = 0;

int switch_input_bar_height(int win_h)
{
    int h = (int)((float)win_h * 0.056f + 0.5f);
    if (h < 44) h = 44;
    if (h > 76) h = 76;
    if (win_h > 0 && h > win_h / 4) h = win_h / 4;
    return h;
}

void switch_input_init(int win_w, int win_h)
{
    int bh = switch_input_bar_height(win_h);
    int game_h = (win_h > bh) ? (win_h - bh) : win_h;
    s_cursor_x = (float)(win_w / 2);
    s_cursor_y = (float)(game_h / 2);
    s_last_tick = SDL_GetTicks();
    s_cursor_visible = 1;
}

static Uint32 current_mouse_mask(void)
{
    Uint32 mask = 0;
    if (s_left_down) mask |= SDL_BUTTON_LMASK;
    if (s_right_down) mask |= SDL_BUTTON_RMASK;
    return mask;
}

void switch_input_get_mouse(int *x, int *y, int *buttons)
{
    if (x) *x = (int)s_cursor_x;
    if (y) *y = (int)s_cursor_y;
    if (buttons) *buttons = (int)current_mouse_mask();
}

static void push_mouse_motion(int x, int y, int xrel, int yrel);

void switch_input_clamp_cursor(int win_w, int win_h)
{
    if (win_w <= 0) win_w = 1280;
    if (win_h <= 0) win_h = 720;
    if (s_cursor_x < 0.0f) s_cursor_x = 0.0f;
    if (s_cursor_x >= (float)win_w) s_cursor_x = (float)(win_w - 1);
    if (s_cursor_y < 0.0f) s_cursor_y = 0.0f;
    if (s_cursor_y >= (float)win_h) s_cursor_y = (float)(win_h - 1);
}

void switch_input_set_mouse(SDL_Window *window, int x, int y)
{
    int win_w = 1280, win_h = 720;
    if (window) SDL_GetWindowSize(window, &win_w, &win_h);
    if (win_w <= 0) win_w = 1280;
    if (win_h <= 0) win_h = 720;
    int max_y = win_h - switch_input_bar_height(win_h) - 1;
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

/* ---- On-screen shortcut bar & keyboard geometry helpers ---- */
static float bar_total_weight(void)
{
    float sum = 0.0f;
    for (int i = 0; i < NUM_BAR_BUTTONS; i++) sum += kBarButtons[i].weight;
    return sum;
}

static void get_kbd_panel_rect(int win_w, int win_h, float *x0, float *y0, float *x1, float *y1)
{
    float bh = (float)switch_input_bar_height(win_h);
    float bar_top = (float)win_h - bh;
    float kbd_h = (float)win_h * 0.30f;
    if (kbd_h < 210.0f) kbd_h = 210.0f;
    if (kbd_h > 360.0f) kbd_h = 360.0f;
    *x0 = 0.0f;
    *x1 = (float)win_w;
    *y1 = bar_top;
    *y0 = bar_top - kbd_h;
}

static float row_total_weight(const KbdRow *row)
{
    float sum = 0.0f;
    for (int c = 0; c < row->count; c++) sum += row->keys[c].weight;
    return sum;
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

static int point_in_overlay(int px, int py, int win_w, int win_h)
{
    float bh = (float)switch_input_bar_height(win_h);
    float bar_top = (float)win_h - bh;
    if ((float)py >= bar_top) return 1;
    if (s_kbd_open) {
        float x0, y0, x1, y1;
        get_kbd_panel_rect(win_w, win_h, &x0, &y0, &x1, &y1);
        if ((float)px >= x0 && (float)px <= x1 && (float)py >= y0 && (float)py <= y1)
            return 1;
    }
    return 0;
}

static void trigger_kbd_key(const KbdKey *k)
{
    if (k->key == KBD_ACT_SHIFT) {
        s_shift_mode = (s_shift_mode + 1) % 3; /* off -> shift -> caps -> off */
        return;
    }
    if (k->key == KBD_ACT_SYM) {
        s_sym_mode = !s_sym_mode;
        s_last_kbd_row = -1;
        s_last_kbd_col = -1;
        return;
    }
    if (k->key == KBD_ACT_CTRL) {
        s_ctrl_active = !s_ctrl_active;
        return;
    }
    if (k->key == KBD_ACT_HIDE) {
        set_kbd_open(0);
        return;
    }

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

    /* One-shot shift resets after typing one character */
    if (s_shift_mode == 1) s_shift_mode = 0;
}

/* Handle a press at (px, py). Returns 1 if consumed by the shortcut bar or keyboard panel. */
static int handle_overlay_press(int px, int py, int win_w, int win_h)
{
    float bh = (float)switch_input_bar_height(win_h);
    float bar_top = (float)win_h - bh;

    /* 1. Bottom shortcut bar */
    if ((float)py >= bar_top) {
        float tot = bar_total_weight();
        float cur_x = 0.0f;
        for (int i = 0; i < NUM_BAR_BUTTONS; i++) {
            float bw = (float)win_w * (kBarButtons[i].weight / tot);
            if ((float)px >= cur_x && (float)px <= cur_x + bw) {
                s_last_bar_idx = i;
                int act = kBarButtons[i].action;
                if (act == BAR_ACT_RCLK) {
                    s_bar_rclk_armed = !s_bar_rclk_armed;
                    if (s_bar_rclk_armed) s_bar_hov_active = 0;
                } else if (act == BAR_ACT_HOV) {
                    s_bar_hov_active = !s_bar_hov_active;
                    if (s_bar_hov_active) s_bar_rclk_armed = 0;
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

    /* 2. Expanded keyboard directly above shortcut bar */
    if (!s_kbd_open) return 0;

    float x0, y0, x1, y1;
    get_kbd_panel_rect(win_w, win_h, &x0, &y0, &x1, &y1);
    if ((float)px < x0 || (float)px > x1 || (float)py < y0 || (float)py > y1)
        return 0;

    float kbd_top = y0;
    float kbd_h = y1 - y0;
    float row_h = (kbd_h - 14.0f) / 4.0f;
    float pad_x = 18.0f;
    float inner_w = (float)win_w - pad_x * 2.0f;

    int r = (int)(((float)py - (kbd_top + 7.0f)) / row_h);
    if (r < 0) r = 0;
    if (r > 3) r = 3;

    const KbdRow *rows = s_sym_mode ? kSymRows : kAlphaRows;
    const KbdRow *row = &rows[r];
    float tot_w = row_total_weight(row);

    float cur_x = pad_x;
    for (int c = 0; c < row->count; c++) {
        float kw = inner_w * (row->keys[c].weight / tot_w);
        if ((float)px >= cur_x && (float)px <= cur_x + kw) {
            s_last_kbd_row = r;
            s_last_kbd_col = c;
            trigger_kbd_key(&row->keys[c]);
            return 1;
        }
        cur_x += kw;
    }
    return 1;
}

void switch_input_update(SDL_Window *window)
{
    if (s_clear_mod_ticks > 0) {
        s_clear_mod_ticks--;
        if (s_clear_mod_ticks == 0) SDL_SetModState(KMOD_NONE);
    }

    Uint32 now = SDL_GetTicks();
    if (s_last_tick == 0) s_last_tick = now;
    Uint32 dt_ms = now - s_last_tick;
    if (dt_ms < 8) return;
    if (dt_ms > 50) dt_ms = 50;
    s_last_tick = now;

    float r = sqrtf(s_lstick_x * s_lstick_x + s_lstick_y * s_lstick_y);
    const float deadzone = 0.18f;
    if (r <= deadzone) return;

    float norm = (r - deadzone) / (1.0f - deadzone);
    if (norm > 1.0f) norm = 1.0f;
    /* Quadratic curve for precise hover + fast traversal */
    float speed = (s_l1 || s_zl) ? 340.0f : 900.0f;
    float mag = (norm * norm) * speed * ((float)dt_ms / 1000.0f);
    float dx = (s_lstick_x / r) * mag;
    float dy = (s_lstick_y / r) * mag;

    int win_w = 1920, win_h = 1080;
    if (window) SDL_GetWindowSize(window, &win_w, &win_h);
    if (win_w <= 0) win_w = 1920;
    if (win_h <= 0) win_h = 1080;

    int old_x = (int)s_cursor_x;
    int old_y = (int)s_cursor_y;

    s_cursor_x += dx;
    s_cursor_y += dy;
    if (s_cursor_x < 0.0f) s_cursor_x = 0.0f;
    if (s_cursor_y < 0.0f) s_cursor_y = 0.0f;
    if (s_cursor_x > (float)(win_w - 1)) s_cursor_x = (float)(win_w - 1);
    if (s_cursor_y > (float)(win_h - 1)) s_cursor_y = (float)(win_h - 1);

    int new_x = (int)s_cursor_x;
    int new_y = (int)s_cursor_y;
    s_cursor_visible = 1;

    if (new_x != old_x || new_y != old_y) {
        if (!point_in_overlay(new_x, new_y, win_w, win_h)) {
            push_mouse_motion(new_x, new_y, new_x - old_x, new_y - old_y);
        }
    }
}

int switch_input_filter_event(SDL_Window *window, SDL_Event *event)
{
    if (s_injecting || !event) return 0;

    int win_w = 1920, win_h = 1080;
    if (window) SDL_GetWindowSize(window, &win_w, &win_h);
    if (win_w <= 0) win_w = 1920;
    if (win_h <= 0) win_h = 1080;

    /* Suppress SDL2's synthesized mouse events from touch so [HOV], [RCLK],
     * bottom bar, and on-screen keyboard never leak raw left-clicks into the game. */
    if (event->type == SDL_MOUSEMOTION && event->motion.which == SDL_TOUCH_MOUSEID) return 1;
    if ((event->type == SDL_MOUSEBUTTONDOWN || event->type == SDL_MOUSEBUTTONUP) &&
        event->button.which == SDL_TOUCH_MOUSEID) return 1;

    switch (event->type) {
    case SDL_JOYAXISMOTION:
        if (event->jaxis.axis == 0) {
            s_lstick_x = (float)event->jaxis.value / 32768.0f;
            return 1;
        }
        if (event->jaxis.axis == 1) {
            s_lstick_y = (float)event->jaxis.value / 32768.0f;
            return 1;
        }
        return 0;

    case SDL_JOYBUTTONDOWN:
    case SDL_JOYBUTTONUP: {
        int down = (event->type == SDL_JOYBUTTONDOWN) ? 1 : 0;
        int cx = (int)s_cursor_x;
        int cy = (int)s_cursor_y;

        switch (event->jbutton.button) {
        case SW_BTN_X:
            /* X = Left Click at virtual cursor (or click on-screen [KB] / keyboard key) */
            if (!down && s_left_down) {
                SDL_SetModState(KMOD_NONE);
                push_mouse_motion(cx, cy, 0, 0);
                push_mouse_button(SDL_BUTTON_LEFT, 0, cx, cy);
                return 1;
            }
            if (point_in_overlay(cx, cy, win_w, win_h)) {
                if (down) handle_overlay_press(cx, cy, win_w, win_h);
                else { s_last_bar_idx = -1; s_last_kbd_row = -1; s_last_kbd_col = -1; }
                return 1;
            }
            SDL_SetModState(KMOD_NONE);
            push_mouse_motion(cx, cy, 0, 0);
            push_mouse_button(SDL_BUTTON_LEFT, down, cx, cy);
            return 1;
        case SW_BTN_Y:
            /* Y = Right Click at virtual cursor (ignored over overlay unless releasing) */
            if (!down && s_right_down) {
                SDL_SetModState(KMOD_NONE);
                push_mouse_motion(cx, cy, 0, 0);
                push_mouse_button(SDL_BUTTON_RIGHT, 0, cx, cy);
                return 1;
            }
            if (point_in_overlay(cx, cy, win_w, win_h)) return 1;
            SDL_SetModState(KMOD_NONE);
            push_mouse_motion(cx, cy, 0, 0);
            push_mouse_button(SDL_BUTTON_RIGHT, down, cx, cy);
            return 1;
        case SW_BTN_RSTICK:
            /* R3 = Toggle on-screen keyboard */
            if (down) set_kbd_open(!s_kbd_open);
            return 1;
        case SW_BTN_B:
            /* B = Close on-screen keyboard first if open, otherwise ESC */
            if (s_kbd_open) {
                if (down) set_kbd_open(0);
                return 1;
            }
            SDL_SetModState(KMOD_NONE);
            push_key(SDLK_ESCAPE, SDL_SCANCODE_ESCAPE, down);
            return 1;
        case SW_BTN_A:
            /* A = Confirm / Enter */
            SDL_SetModState(KMOD_NONE);
            push_key(SDLK_RETURN, SDL_SCANCODE_RETURN, down);
            return 1;
        case SW_BTN_L:
            s_l1 = down;
            return 1;
        case SW_BTN_ZL:
            s_zl = down;
            return 1;
        case SW_BTN_DLEFT:
            s_dpad_left = down;
            return 1;
        case SW_BTN_DRIGHT:
            s_dpad_right = down;
            return 1;
        case SW_BTN_DUP:
            SDL_SetModState(KMOD_NONE);
            push_key(SDLK_UP, SDL_SCANCODE_UP, down);
            return 1;
        case SW_BTN_DDOWN:
            SDL_SetModState(KMOD_NONE);
            push_key(SDLK_DOWN, SDL_SCANCODE_DOWN, down);
            return 1;
        case SW_BTN_R:
            /* R = Rest */
            SDL_SetModState(KMOD_NONE);
            push_key(SDLK_r, SDL_SCANCODE_R, down);
            return 1;
        case SW_BTN_ZR:
            /* ZR = Auto-explore */
            SDL_SetModState(KMOD_NONE);
            push_key(SDLK_z, SDL_SCANCODE_Z, down);
            return 1;
        case SW_BTN_PLUS:
            SDL_SetModState(KMOD_NONE);
            push_key(SDLK_ESCAPE, SDL_SCANCODE_ESCAPE, down);
            return 1;
        case SW_BTN_MINUS:
            /* Minus = Inventory / Equipment */
            SDL_SetModState(KMOD_NONE);
            push_key(SDLK_i, SDL_SCANCODE_I, down);
            return 1;
        default:
            return 0;
        }
    }

    case SDL_FINGERDOWN: {
        if (s_touch_active) return 1; /* ignore secondary fingers so LMB/RCLK never get stuck */
        int px = (int)(event->tfinger.x * (float)win_w);
        int py = (int)(event->tfinger.y * (float)win_h);
        if (px < 0) px = 0;
        if (py < 0) py = 0;
        if (px >= win_w) px = win_w - 1;
        if (py >= win_h) py = win_h - 1;

        int old_x = (int)s_cursor_x;
        int old_y = (int)s_cursor_y;
        s_cursor_x = (float)px;
        s_cursor_y = (float)py;
        s_cursor_visible = 1;
        s_touch_active = 1;
        s_touch_finger_id = event->tfinger.fingerId;

        if (handle_overlay_press(px, py, win_w, win_h)) {
            s_touch_in_overlay = 1;
            return 1;
        }
        s_touch_in_overlay = 0;

        /* Modifier priority:
         *  - [HOV] toggle OR D-Pad Right OR ZL (L2) + touch => Hover only (tooltip inspect)
         *  - [RCLK] one-shot OR D-Pad Left OR L (L1) + touch => Right click
         *  - Plain touch                                    => Left click
         */
        if (s_bar_hov_active || s_dpad_right || s_zl) {
            s_touch_mode = TOUCH_MODE_HOVER;
            push_mouse_motion(px, py, px - old_x, py - old_y);
        } else if (s_bar_rclk_armed || s_dpad_left || s_l1) {
            s_touch_mode = TOUCH_MODE_RIGHT;
            SDL_SetModState(KMOD_NONE);
            push_mouse_motion(px, py, px - old_x, py - old_y);
            push_mouse_button(SDL_BUTTON_RIGHT, 1, px, py);
        } else {
            s_touch_mode = TOUCH_MODE_LEFT;
            SDL_SetModState(KMOD_NONE);
            push_mouse_motion(px, py, px - old_x, py - old_y);
            push_mouse_button(SDL_BUTTON_LEFT, 1, px, py);
        }
        return 1;
    }

    case SDL_FINGERMOTION: {
        if (!s_touch_active || event->tfinger.fingerId != s_touch_finger_id) return 1;
        int px = (int)(event->tfinger.x * (float)win_w);
        int py = (int)(event->tfinger.y * (float)win_h);
        if (px < 0) px = 0;
        if (py < 0) py = 0;
        if (px >= win_w) px = win_w - 1;
        if (py >= win_h) py = win_h - 1;

        int old_x = (int)s_cursor_x;
        int old_y = (int)s_cursor_y;
        s_cursor_x = (float)px;
        s_cursor_y = (float)py;
        if (!s_touch_in_overlay) {
            push_mouse_motion(px, py, px - old_x, py - old_y);
        }
        return 1;
    }

    case SDL_FINGERUP: {
        if (!s_touch_active || event->tfinger.fingerId != s_touch_finger_id) return 1;
        int px = (int)(event->tfinger.x * (float)win_w);
        int py = (int)(event->tfinger.y * (float)win_h);
        if (px < 0) px = 0;
        if (py < 0) py = 0;
        if (px >= win_w) px = win_w - 1;
        if (py >= win_h) py = win_h - 1;

        s_cursor_x = (float)px;
        s_cursor_y = (float)py;
        if (!s_touch_in_overlay) {
            if (s_touch_mode == TOUCH_MODE_LEFT) {
                push_mouse_button(SDL_BUTTON_LEFT, 0, px, py);
            } else if (s_touch_mode == TOUCH_MODE_RIGHT) {
                push_mouse_button(SDL_BUTTON_RIGHT, 0, px, py);
                s_bar_rclk_armed = 0; /* one-shot RCLK disarms after right-click */
            }
        } else {
            s_last_bar_idx = -1;
            s_last_kbd_row = -1;
            s_last_kbd_col = -1;
        }
        s_touch_active = 0;
        s_touch_in_overlay = 0;
        s_touch_mode = TOUCH_MODE_LEFT;
        return 1;
    }

    default:
        return 0;
    }
}

/* ---- Minimal GLES 1.1 UI drawing helpers ---- */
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

    /* Batch all pixel quads for this label into a small stack buffer */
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

static void draw_kb_overlay(int win_w, int win_h)
{
    float scale = (float)win_h / 1080.0f;
    if (scale < 0.65f) scale = 0.65f;

    float bh = (float)switch_input_bar_height(win_h);
    float bar_top = (float)win_h - bh;

    /* 1. Always draw the dedicated bottom shortcut bar */
    draw_rect_solid(0.0f, bar_top, (float)win_w, (float)win_h, 0.04f, 0.05f, 0.08f, 0.92f);
    draw_rect_solid(0.0f, bar_top, (float)win_w, bar_top + 2.0f, 0.32f, 0.50f, 0.65f, 0.85f);

    float tot_bw = bar_total_weight();
    float cur_bx = 0.0f;
    for (int i = 0; i < NUM_BAR_BUTTONS; i++) {
        const BarButton *b = &kBarButtons[i];
        float bw = (float)win_w * (b->weight / tot_bw);
        float bx0 = cur_bx + 4.0f;
        float bx1 = cur_bx + bw - 4.0f;
        float by0 = bar_top + 5.0f;
        float by1 = (float)win_h - 5.0f;
        cur_bx += bw;

        float br = b->r, bg = b->g, bb = b->b;
        int active = (b->action == BAR_ACT_RCLK && (s_bar_rclk_armed || s_dpad_left || s_l1)) ||
                     (b->action == BAR_ACT_HOV  && (s_bar_hov_active || s_dpad_right || s_zl)) ||
                     (b->action == BAR_ACT_KB   && s_kbd_open);
        if (active) { br += 0.22f; bg += 0.22f; bb += 0.22f; }

        draw_rect_solid(bx0, by0, bx1, by1, br, bg, bb, 0.92f);
        if (active)
            draw_rect_border(bx0, by0, bx1, by1, 2.2f, 0.98f, 0.90f, 0.42f, 1.0f);
        else if (i == s_last_bar_idx)
            draw_rect_border(bx0, by0, bx1, by1, 1.8f, 0.82f, 0.88f, 0.95f, 0.90f);
        else
            draw_rect_border(bx0, by0, bx1, by1, 1.2f, 0.48f, 0.60f, 0.72f, 0.75f);

        float tscale = (strlen(b->label) > 2 ? 2.6f : 3.2f) * scale;
        draw_bitmap_text_centered(b->label, (bx0 + bx1) * 0.5f, (by0 + by1) * 0.5f,
                                  tscale, b->tr, b->tg, b->tb, 1.0f);
    }

    if (!s_kbd_open) return;

    /* 2. Expanded DCSS-style 4-row translucent QWERTY / Symbols keyboard directly above shortcut bar */
    float px0, py0, px1, py1;
    get_kbd_panel_rect(win_w, win_h, &px0, &py0, &px1, &py1);

    draw_rect_solid(px0, py0, px1, py1, 0.04f, 0.055f, 0.09f, 0.82f);
    draw_rect_solid(px0, py0, px1, py0 + 2.5f, 0.31f, 0.69f, 0.82f, 0.90f);

    float kbd_top = py0;
    float kbd_h = py1 - py0;
    float row_h = (kbd_h - 14.0f) / 4.0f;
    float pad_x = 18.0f;
    float inner_w = (float)win_w - pad_x * 2.0f;
    const KbdRow *rows = s_sym_mode ? kSymRows : kAlphaRows;
    int shifted = (s_shift_mode > 0);

    for (int r = 0; r < 4; r++) {
        const KbdRow *row = &rows[r];
        float tot_w = row_total_weight(row);
        float y0 = kbd_top + 7.0f + (float)r * row_h + 4.0f;
        float y1 = kbd_top + 7.0f + (float)(r + 1) * row_h - 4.0f;

        float cur_x = pad_x;
        for (int c = 0; c < row->count; c++) {
            const KbdKey *k = &row->keys[c];
            float kw = inner_w * (k->weight / tot_w);
            float x0 = cur_x + 4.0f;
            float x1 = cur_x + kw - 4.0f;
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
            } else if (k->key == SDLK_TAB) {
                fr = 0.17f; fg = 0.22f; fb = 0.30f;
            }

            draw_rect_solid(x0, y0, x1, y1, fr, fg, fb, fa);

            int is_last = (r == s_last_kbd_row && c == s_last_kbd_col);
            if (is_last) {
                draw_rect_border(x0, y0, x1, y1, 2.0f, 0.96f, 0.86f, 0.45f, 0.98f);
            } else {
                draw_rect_border(x0, y0, x1, y1, 1.2f, 0.47f, 0.57f, 0.69f, 0.72f);
            }

            const char *lbl = (k->key == KBD_ACT_SHIFT)
                ? (s_shift_mode == 2 ? "CAPS" : "SHF")
                : (shifted ? k->shift_label : k->label);

            float tscale = (strlen(lbl) > 2 ? 2.8f : 3.4f) * scale;
            draw_bitmap_text_centered(lbl, (x0 + x1) * 0.5f, (y0 + y1) * 0.5f,
                                      tscale, tr, tg, tb, 1.0f);
        }
    }
}

void switch_input_draw_cursor(SDL_Window *window)
{
    if (!window) return;

    int win_w = 1920, win_h = 1080;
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

    /* Draw [KB] pill or expanded on-screen keyboard underneath the virtual mouse cursor */
    draw_kb_overlay(win_w, win_h);

    if (s_cursor_visible) {
        float x = s_cursor_x;
        float y = s_cursor_y;

        /* Cursor fill color indicates active touch modifier:
         * Gold = Right-Click (RCLK / L / D-Left), Cyan = Hover-Only (HOV / ZL / D-Right), White = Normal
         */
        float cr = 1.0f, cg = 1.0f, cb = 1.0f;
        if (s_bar_hov_active || s_dpad_right || s_zl) {
            cr = 0.25f; cg = 0.90f; cb = 1.0f;
        } else if (s_bar_rclk_armed || s_dpad_left || s_l1) {
            cr = 1.0f; cg = 0.82f; cb = 0.15f;
        }

        GLfloat outline[6] = {
            x - 1.5f, y - 1.5f,
            x - 1.5f, y + 22.0f,
            x + 16.0f, y + 14.5f,
        };
        glColor4f(0.0f, 0.0f, 0.0f, 0.95f);
        gl_c_vertices_ptr = NULL;
        glVertexPointer(2, GL_FLOAT, 0, outline);
        glDrawArrays(GL_TRIANGLES, 0, 3);

        GLfloat inner[6] = {
            x, y,
            x, y + 18.0f,
            x + 12.5f, y + 12.0f,
        };
        glColor4f(cr, cg, cb, 0.98f);
        gl_c_vertices_ptr = NULL;
        glVertexPointer(2, GL_FLOAT, 0, inner);
        glDrawArrays(GL_TRIANGLES, 0, 3);
    }

    /* Restore T-Engine4's expected GL state */
    glColor4f(1.0f, 1.0f, 1.0f, 1.0f);
    gl_c_r = -1.0f;
    gl_c_vertices_ptr = NULL;
    glEnableClientState(GL_TEXTURE_COORD_ARRAY);
    glEnableClientState(GL_COLOR_ARRAY);

    {
        int bh = switch_input_bar_height(win_h);
        glViewport(0, bh, win_w, win_h - bh);
    }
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

#endif /* __SWITCH__ */
