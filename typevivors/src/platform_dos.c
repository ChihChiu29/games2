#include "platform.h"
#include <dos.h>
#include <dpmi.h>
#include <go32.h>
#include <pc.h>
#include <sys/movedata.h>
#include <time.h>
#include <stdlib.h>
#include <string.h>

static uint16_t screen_buf[SCREEN_H][SCREEN_W];

/* Hardware keyboard ISR state (must be locked in DPMI memory) */
static volatile uint8_t raw_arrow_down[4]; /* 0:up, 1:down, 2:left, 3:right */
static volatile uint8_t ext_prefix = 0;

#define KEY_QUEUE_SIZE 64
static volatile int key_queue[KEY_QUEUE_SIZE];
static volatile int key_q_head = 0;
static volatile int key_q_tail = 0;

static const uint8_t sc_to_ascii[128] = {
    /* 0x00 */ 0,   27,  '1', '2', '3', '4', '5', '6', '7', '8', '9', '0', '-', '=', 8,   9,
    /* 0x10 */ 'q', 'w', 'e', 'r', 't', 'y', 'u', 'i', 'o', 'p', '[', ']', 13,  0,   'a', 's',
    /* 0x20 */ 'd', 'f', 'g', 'h', 'j', 'k', 'l', ';', '\'','`', 0,   '\\','z', 'x', 'c', 'v',
    /* 0x30 */ 'b', 'n', 'm', ',', '.', '/', 0,   '*', 0,   ' ', 0,   0,   0,   0,   0,   0,
    /* 0x40..0x7F */
    0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,
    0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,
    0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,
    0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0
};

static _go32_dpmi_seginfo old_kbd_isr;
static _go32_dpmi_seginfo new_kbd_isr;
static bool kbd_installed = false;

static MouseState mouse_state;
static bool prev_left_down = false;
static bool prev_right_down = false;
static int init_mouse_x = -1;
static int init_mouse_y = -1;

#define KBD_PUSH_ISR(k) do { \
    int _next = (key_q_tail + 1) & (KEY_QUEUE_SIZE - 1); \
    if (_next != key_q_head) { \
        key_queue[key_q_tail] = (k); \
        key_q_tail = _next; \
    } \
} while (0)

static void kbd_isr(void)
{
    uint8_t sc = inportb(0x60);

    if (sc == 0xE0) {
        ext_prefix = 1;
    } else if (sc == 0xE1) {
        /* Pause key prefix, ignore */
    } else {
        uint8_t code = sc & 0x7F;
        uint8_t released = (sc & 0x80) ? 1 : 0;

        if (ext_prefix) {
            ext_prefix = 0;
            if (code == 0x48) {
                raw_arrow_down[0] = !released;
                if (!released) KBD_PUSH_ISR(KEY_UP);
            } else if (code == 0x50) {
                raw_arrow_down[1] = !released;
                if (!released) KBD_PUSH_ISR(KEY_DOWN);
            } else if (code == 0x4B) {
                raw_arrow_down[2] = !released;
                if (!released) KBD_PUSH_ISR(KEY_LEFT);
            } else if (code == 0x4D) {
                raw_arrow_down[3] = !released;
                if (!released) KBD_PUSH_ISR(KEY_RIGHT);
            } else if (code == 0x1C && !released) {
                KBD_PUSH_ISR(KEY_ENTER);
            }
        } else {
            if (code == 0x48) {
                raw_arrow_down[0] = !released;
                if (!released) KBD_PUSH_ISR(KEY_UP);
            } else if (code == 0x50) {
                raw_arrow_down[1] = !released;
                if (!released) KBD_PUSH_ISR(KEY_DOWN);
            } else if (code == 0x4B) {
                raw_arrow_down[2] = !released;
                if (!released) KBD_PUSH_ISR(KEY_LEFT);
            } else if (code == 0x4D) {
                raw_arrow_down[3] = !released;
                if (!released) KBD_PUSH_ISR(KEY_RIGHT);
            } else if (!released) {
                uint8_t ch = sc_to_ascii[code];
                if (ch != 0) {
                    KBD_PUSH_ISR((int)ch);
                }
            }
        }
    }

    uint8_t ctrl = inportb(0x61);
    outportb(0x61, ctrl | 0x80);
    outportb(0x61, ctrl);
    outportb(0x20, 0x20);
}
static void kbd_isr_end(void) {}

void platform_shutdown(void)
{
    if (kbd_installed) {
        _go32_dpmi_set_protected_mode_interrupt_vector(9, &old_kbd_isr);
        _go32_dpmi_free_iret_wrapper(&new_kbd_isr);
        kbd_installed = false;
    }

    /* Restore standard 80x25 color text mode */
    union REGS r;
    memset(&r, 0, sizeof(r));
    r.w.ax = 0x0003;
    int86(0x10, &r, &r);
}

void platform_init(void)
{
    union REGS r;

    /* 1. Enter 80x25 color text mode first */
    memset(&r, 0, sizeof(r));
    r.w.ax = 0x0003;
    int86(0x10, &r, &r);

    /* 2. Load 8x8 ROM font -> switches VGA to 80x50 color text mode */
    memset(&r, 0, sizeof(r));
    r.w.ax = 0x1112;
    r.h.bl = 0x00;
    int86(0x10, &r, &r);

    /* 3. Disable blink -> enables bright background colors (all 16 bg colors) */
    memset(&r, 0, sizeof(r));
    r.w.ax = 0x1003;
    r.h.bl = 0x00;
    int86(0x10, &r, &r);

    /* 4. Hide hardware blinking text cursor */
    memset(&r, 0, sizeof(r));
    r.h.ah = 0x01;
    r.w.cx = 0x2607;
    int86(0x10, &r, &r);

    /* 5. Initialize INT 33h mouse driver if present */
    memset(&mouse_state, 0, sizeof(mouse_state));
    memset(&r, 0, sizeof(r));
    r.w.ax = 0x0000;
    int86(0x33, &r, &r);
    if (r.w.ax != 0) {
        mouse_state.present = true;
        /* Horizontal range: 0..639 (8 units per column) */
        memset(&r, 0, sizeof(r));
        r.w.ax = 0x0007;
        r.w.cx = 0;
        r.w.dx = (SCREEN_W * 8) - 1;
        int86(0x33, &r, &r);

        /* Vertical range: 0..399 (8 units per row) */
        memset(&r, 0, sizeof(r));
        r.w.ax = 0x0008;
        r.w.cx = 0;
        r.w.dx = (SCREEN_H * 8) - 1;
        int86(0x33, &r, &r);

        /* Keep software mouse cursor hidden; we draw our own clean highlight */
        memset(&r, 0, sizeof(r));
        r.w.ax = 0x0002;
        int86(0x33, &r, &r);
    }

    /* 6. Lock ISR memory and hook INT 9 */
    memset((void *)raw_arrow_down, 0, sizeof(raw_arrow_down));
    memset((void *)key_queue, 0, sizeof(key_queue));
    key_q_head = 0;
    key_q_tail = 0;
    ext_prefix = 0;

    _go32_dpmi_lock_data((void *)raw_arrow_down, sizeof(raw_arrow_down));
    _go32_dpmi_lock_data((void *)&ext_prefix, sizeof(ext_prefix));
    _go32_dpmi_lock_data((void *)key_queue, sizeof(key_queue));
    _go32_dpmi_lock_data((void *)&key_q_head, sizeof(key_q_head));
    _go32_dpmi_lock_data((void *)&key_q_tail, sizeof(key_q_tail));
    _go32_dpmi_lock_data((void *)sc_to_ascii, sizeof(sc_to_ascii));
    _go32_dpmi_lock_code(kbd_isr, (unsigned long)((char *)kbd_isr_end - (char *)kbd_isr));

    _go32_dpmi_get_protected_mode_interrupt_vector(9, &old_kbd_isr);
    new_kbd_isr.pm_offset = (unsigned long)kbd_isr;
    new_kbd_isr.pm_selector = _go32_my_cs();
    _go32_dpmi_allocate_iret_wrapper(&new_kbd_isr);
    _go32_dpmi_set_protected_mode_interrupt_vector(9, &new_kbd_isr);
    kbd_installed = true;

    atexit(platform_shutdown);
}

void platform_poll_input(void)
{
    mouse_state.left_clicked = false;
    mouse_state.right_clicked = false;

    if (mouse_state.present) {
        union REGS r;
        memset(&r, 0, sizeof(r));
        r.w.ax = 0x0003;
        int86(0x33, &r, &r);

        int mx = (int)r.w.cx / 8;
        int my = (int)r.w.dx / 8;
        if (mx < 0) mx = 0;
        if (mx >= SCREEN_W) mx = SCREEN_W - 1;
        if (my < 0) my = 0;
        if (my >= SCREEN_H) my = SCREEN_H - 1;

        if (init_mouse_x < 0) {
            init_mouse_x = mx;
            init_mouse_y = my;
        } else if (mx != init_mouse_x || my != init_mouse_y) {
            mouse_state.moved = true;
        }

        mouse_state.x = mx;
        mouse_state.y = my;

        bool ldown = (r.w.bx & 1) != 0;
        bool rdown = (r.w.bx & 2) != 0;

        /* Also query INT 33h AX=0x0005 (latched left-button press count) so fast clicks between frames are never missed */
        union REGS r5;
        memset(&r5, 0, sizeof(r5));
        r5.w.ax = 0x0005;
        r5.w.bx = 0; /* Left button */
        int86(0x33, &r5, &r5);
        bool latched_lclick = (r5.w.bx > 0);

        if (ldown || rdown || latched_lclick) mouse_state.moved = true;
        mouse_state.left_down = ldown;
        mouse_state.left_clicked = (ldown && !prev_left_down) || latched_lclick;
        mouse_state.right_clicked = (rdown && !prev_right_down);
        prev_left_down = ldown;
        prev_right_down = rdown;
    }
}

bool platform_arrow_up(void)    { return raw_arrow_down[0] != 0; }
bool platform_arrow_down(void)  { return raw_arrow_down[1] != 0; }
bool platform_arrow_left(void)  { return raw_arrow_down[2] != 0; }
bool platform_arrow_right(void) { return raw_arrow_down[3] != 0; }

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
    uint16_t cell = (uint16_t)(((bg & 0x0F) << 12) | ((fg & 0x0F) << 8) | ' ');
    int x, y;
    for (y = 0; y < SCREEN_H; y++) {
        for (x = 0; x < SCREEN_W; x++) {
            screen_buf[y][x] = cell;
        }
    }
}

void platform_put(int x, int y, char ch, uint8_t fg, uint8_t bg)
{
    if (x < 0 || x >= SCREEN_W || y < 0 || y >= SCREEN_H) return;
    screen_buf[y][x] = (uint16_t)(((bg & 0x0F) << 12) | ((fg & 0x0F) << 8) | (uint8_t)ch);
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
    uint16_t cur = screen_buf[y][x];
    screen_buf[y][x] = (uint16_t)((cur & 0x0FFF) | ((bg & 0x0F) << 12));
}

void platform_present(void)
{
    dosmemput(screen_buf, sizeof(screen_buf), 0xB8000);
}

uint32_t platform_time_ms(void)
{
    uclock_t t = uclock();
    return (uint32_t)((t * 1000LL) / UCLOCKS_PER_SEC);
}

void platform_sleep_ms(uint32_t ms)
{
    if (ms > 0) {
        delay((unsigned)ms);
    }
}
