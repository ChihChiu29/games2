#define _POSIX_C_SOURCE 199309L
#include "platform.h"
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <unistd.h>
#include <termios.h>
#include <fcntl.h>
#include <signal.h>
#include <time.h>
#include <errno.h>

typedef struct {
    char ch;
    uint8_t fg;
    uint8_t bg;
} TermCell;

static TermCell term_buf[SCREEN_H][SCREEN_W];
static struct termios orig_termios;
static bool term_initialized = false;

static int arrow_hold[4]; /* 0:up, 1:down, 2:left, 3:right */

#define KEY_QUEUE_SIZE 64
static int key_queue[KEY_QUEUE_SIZE];
static int key_q_head = 0;
static int key_q_tail = 0;

static MouseState mouse_state;

static const int col_to_ansi_fg[16] = {
    30, 34, 32, 36, 31, 35, 33, 37,
    90, 94, 92, 96, 91, 95, 93, 97
};

static const int col_to_ansi_bg[16] = {
    40, 44, 42, 46, 41, 45, 43, 47,
    100, 104, 102, 106, 101, 105, 103, 107
};

static void push_key(int k)
{
    int next = (key_q_tail + 1) & (KEY_QUEUE_SIZE - 1);
    if (next != key_q_head) {
        key_queue[key_q_tail] = k;
        key_q_tail = next;
    }
}

void platform_shutdown(void)
{
    if (term_initialized) {
        /* Disable SGR mouse tracking, restore cursor & alt screen */
        const char *restore_seq = "\033[?1006l\033[?1000l\033[0m\033[?25h\033[?1049l";
        if (write(STDOUT_FILENO, restore_seq, strlen(restore_seq)) < 0) {
        }
        tcsetattr(STDIN_FILENO, TCSAFLUSH, &orig_termios);
        term_initialized = false;
    }
}

static void handle_sig(int sig)
{
    (void)sig;
    platform_shutdown();
    _exit(0);
}

void platform_init(void)
{
    if (tcgetattr(STDIN_FILENO, &orig_termios) == 0) {
        struct termios raw = orig_termios;
        raw.c_iflag &= ~(BRKINT | ICRNL | INPCK | ISTRIP | IXON);
        raw.c_oflag &= ~(OPOST);
        raw.c_cflag |= (CS8);
        raw.c_lflag &= ~(ECHO | ICANON | IEXTEN);
        raw.c_cc[VMIN] = 0;
        raw.c_cc[VTIME] = 0;
        tcsetattr(STDIN_FILENO, TCSAFLUSH, &raw);
        term_initialized = true;
    }

    int flags = fcntl(STDIN_FILENO, F_GETFL, 0);
    if (flags >= 0) {
        fcntl(STDIN_FILENO, F_SETFL, flags | O_NONBLOCK);
    }

    signal(SIGINT, handle_sig);
    signal(SIGTERM, handle_sig);
    atexit(platform_shutdown);

    memset(arrow_hold, 0, sizeof(arrow_hold));
    memset(&mouse_state, 0, sizeof(mouse_state));
    mouse_state.present = true;

    /* Alt screen, hide cursor, clear, enable basic + SGR mouse reporting */
    const char *init_seq = "\033[?1049h\033[?25l\033[2J\033[?1000h\033[?1006h";
    if (write(STDOUT_FILENO, init_seq, strlen(init_seq)) < 0) {
    }
}

void platform_poll_input(void)
{
    uint8_t buf[128];
    ssize_t n;
    int i;

    mouse_state.left_clicked = false;
    mouse_state.right_clicked = false;

    for (i = 0; i < 4; i++) {
        if (arrow_hold[i] > 0) arrow_hold[i]--;
    }

    while ((n = read(STDIN_FILENO, buf, sizeof(buf))) > 0) {
        ssize_t idx = 0;
        while (idx < n) {
            uint8_t c = buf[idx++];
            if (c == 0x1B) {
                if (idx < n && buf[idx] == '[') {
                    idx++;
                    if (idx < n && buf[idx] == '<') {
                        /* SGR mouse: ESC [ < btn ; col ; row M/m */
                        idx++;
                        int vals[3] = {0, 0, 0};
                        int vi = 0;
                        char term = 0;
                        while (idx < n) {
                            uint8_t mc = buf[idx++];
                            if (mc >= '0' && mc <= '9') {
                                vals[vi] = vals[vi] * 10 + (mc - '0');
                            } else if (mc == ';') {
                                if (vi < 2) vi++;
                            } else if (mc == 'M' || mc == 'm') {
                                term = (char)mc;
                                break;
                            } else {
                                break;
                            }
                        }
                        if (term == 'M' || term == 'm') {
                            int mx = vals[1] - 1;
                            int my = vals[2] - 1;
                            if (mx < 0) mx = 0;
                            if (mx >= SCREEN_W) mx = SCREEN_W - 1;
                            if (my < 0) my = 0;
                            if (my >= SCREEN_H) my = SCREEN_H - 1;
                            mouse_state.x = mx;
                            mouse_state.y = my;
                            mouse_state.moved = true;
                            int btn = vals[0] & 3;
                            if (term == 'M') {
                                if (btn == 0) {
                                    mouse_state.left_down = true;
                                    mouse_state.left_clicked = true;
                                } else if (btn == 2) {
                                    mouse_state.right_clicked = true;
                                }
                            } else {
                                if (btn == 0) mouse_state.left_down = false;
                            }
                        }
                    } else if (idx < n) {
                        uint8_t dir = buf[idx++];
                        if (dir == 'A') { arrow_hold[0] = 6; arrow_hold[1] = 0; push_key(KEY_UP); }
                        else if (dir == 'B') { arrow_hold[1] = 6; arrow_hold[0] = 0; push_key(KEY_DOWN); }
                        else if (dir == 'D') { arrow_hold[2] = 6; arrow_hold[3] = 0; push_key(KEY_LEFT); }
                        else if (dir == 'C') { arrow_hold[3] = 6; arrow_hold[2] = 0; push_key(KEY_RIGHT); }
                    }
                } else {
                    push_key(KEY_ESC);
                }
            } else if (c == 0x7F || c == 0x08) {
                push_key(KEY_BACKSPACE);
            } else if (c == '\r' || c == '\n') {
                push_key(KEY_ENTER);
            } else if (c >= 'A' && c <= 'Z') {
                push_key((int)(c - 'A' + 'a'));
            } else if ((c >= 'a' && c <= 'z') || (c >= '0' && c <= '9') || c == ' ') {
                push_key((int)c);
            } else if (c == 3) {
                /* Ctrl-C */
                platform_shutdown();
                exit(0);
            }
        }
    }
}

bool platform_arrow_up(void)    { return arrow_hold[0] > 0; }
bool platform_arrow_down(void)  { return arrow_hold[1] > 0; }
bool platform_arrow_left(void)  { return arrow_hold[2] > 0; }
bool platform_arrow_right(void) { return arrow_hold[3] > 0; }

int platform_pop_key(void)
{
    if (key_q_head == key_q_tail) return KEY_NONE;
    int k = key_queue[key_q_head];
    key_q_head = (key_q_head + 1) & (KEY_QUEUE_SIZE - 1);
    return k;
}

MouseState platform_mouse(void)
{
    return mouse_state;
}

void platform_clear(uint8_t fg, uint8_t bg)
{
    int x, y;
    for (y = 0; y < SCREEN_H; y++) {
        for (x = 0; x < SCREEN_W; x++) {
            term_buf[y][x].ch = ' ';
            term_buf[y][x].fg = fg;
            term_buf[y][x].bg = bg;
        }
    }
}

void platform_put(int x, int y, char ch, uint8_t fg, uint8_t bg)
{
    if (x < 0 || x >= SCREEN_W || y < 0 || y >= SCREEN_H) return;
    term_buf[y][x].ch = ch;
    term_buf[y][x].fg = fg & 0x0F;
    term_buf[y][x].bg = bg & 0x0F;
}

void platform_puts(int x, int y, const char *s, uint8_t fg, uint8_t bg)
{
    if (y < 0 || y >= SCREEN_H || !s) return;
    while (*s && x < SCREEN_W) {
        if (x >= 0) {
            platform_put(x, y, *s, fg, bg);
        }
        x++;
        s++;
    }
}

void platform_highlight_bg(int x, int y, uint8_t bg)
{
    if (x < 0 || x >= SCREEN_W || y < 0 || y >= SCREEN_H) return;
    term_buf[y][x].bg = bg & 0x0F;
}

void platform_present(void)
{
    static char out[131072];
    int len = 0;
    int x, y;
    uint8_t last_fg = 0xFF;
    uint8_t last_bg = 0xFF;

    len += snprintf(out + len, sizeof(out) - (size_t)len, "\033[H");

    for (y = 0; y < SCREEN_H; y++) {
        for (x = 0; x < SCREEN_W; x++) {
            TermCell c = term_buf[y][x];
            if (c.fg != last_fg || c.bg != last_bg) {
                len += snprintf(out + len, sizeof(out) - (size_t)len, "\033[%d;%dm",
                                col_to_ansi_fg[c.fg], col_to_ansi_bg[c.bg]);
                last_fg = c.fg;
                last_bg = c.bg;
            }
            if ((size_t)len + 2 < sizeof(out)) {
                out[len++] = (c.ch >= 32 && c.ch <= 126) ? c.ch : ' ';
            }
        }
        if (y < SCREEN_H - 1 && (size_t)len + 3 < sizeof(out)) {
            out[len++] = '\r';
            out[len++] = '\n';
        }
    }

    int written = 0;
    while (written < len) {
        ssize_t w = write(STDOUT_FILENO, out + written, (size_t)(len - written));
        if (w > 0) {
            written += (int)w;
        } else if (w < 0 && (errno == EINTR || errno == EAGAIN)) {
            continue;
        } else {
            break;
        }
    }
}

uint32_t platform_time_ms(void)
{
    struct timespec ts;
    clock_gettime(CLOCK_MONOTONIC, &ts);
    return (uint32_t)(ts.tv_sec * 1000UL + ts.tv_nsec / 1000000UL);
}

void platform_sleep_ms(uint32_t ms)
{
    struct timespec ts;
    ts.tv_sec = ms / 1000;
    ts.tv_nsec = (long)(ms % 1000) * 1000000L;
    nanosleep(&ts, NULL);
}
