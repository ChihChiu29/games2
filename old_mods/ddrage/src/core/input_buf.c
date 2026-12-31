#include "ddrage.h"
#include <string.h>

/* 18-frame directional history ring buffer for classic arcade special motions */
#define HIST_LEN 18
typedef struct {
    uint8_t dir;       /* IN_LEFT | IN_RIGHT | IN_UP | IN_DOWN */
    uint8_t tap;       /* freshly pressed direction this frame */
} DirSample;

static DirSample g_hist[HIST_LEN];
static int g_hist_pos = 0;

void input_buf_reset(void) {
    memset(g_hist, 0, sizeof(g_hist));
    g_hist_pos = 0;
}

void input_record_frame(uint16_t cur, uint16_t prev, int facing) {
    (void)facing;
    uint8_t d = (uint8_t)(cur & (IN_LEFT | IN_RIGHT | IN_UP | IN_DOWN));
    uint8_t p = (uint8_t)(prev & (IN_LEFT | IN_RIGHT | IN_UP | IN_DOWN));
    g_hist[g_hist_pos].dir = d;
    g_hist[g_hist_pos].tap = (uint8_t)(d & ~p);
    g_hist_pos = (g_hist_pos + 1) % HIST_LEN;
}

SpecialType input_detect_special(int facing, int *out_dir) {
    (void)facing;
    int saw_down_up = -1;
    int saw_down_wave = -1;
    int saw_up_after_down = 0;
    int saw_horiz_after_down = 0;
    int wave_dir = 0;
    int last_horiz_tap = 0;
    int last_horiz_frame = -100;
    int blitz_ready = 0;
    int blitz_dir = 0;

    for (int i = 0; i < HIST_LEN; i++) {
        int idx = (g_hist_pos + i) % HIST_LEN;
        uint8_t dir = g_hist[idx].dir;
        uint8_t tap = g_hist[idx].tap;

        if (i >= HIST_LEN - 12 && (dir & IN_DOWN)) {
            saw_down_up = i;
        } else if (saw_down_up >= 0 && i >= HIST_LEN - 6) {
            if ((tap & IN_UP) || ((dir & IN_UP) && i >= HIST_LEN - 3)) {
                saw_up_after_down = 1;
            }
        }

        if (i >= HIST_LEN - 10 && (dir & IN_DOWN) && !(dir & (IN_LEFT | IN_RIGHT))) {
            saw_down_wave = i;
        } else if (saw_down_wave >= 0 && i >= HIST_LEN - 6) {
            if ((tap & IN_RIGHT) && !(tap & IN_LEFT)) {
                saw_horiz_after_down = 1;
                wave_dir = 1;
            } else if ((tap & IN_LEFT) && !(tap & IN_RIGHT)) {
                saw_horiz_after_down = 1;
                wave_dir = -1;
            }
        }

        if (i >= HIST_LEN - 12) {
            if ((tap & IN_LEFT) && !(tap & IN_RIGHT)) {
                if ((last_horiz_tap == IN_LEFT || last_horiz_tap == IN_RIGHT) &&
                    (i - last_horiz_frame) <= 11 && i >= HIST_LEN - 7) {
                    blitz_ready = 1;
                    blitz_dir = -1;
                }
                last_horiz_tap = IN_LEFT;
                last_horiz_frame = i;
            } else if ((tap & IN_RIGHT) && !(tap & IN_LEFT)) {
                if ((last_horiz_tap == IN_LEFT || last_horiz_tap == IN_RIGHT) &&
                    (i - last_horiz_frame) <= 11 && i >= HIST_LEN - 7) {
                    blitz_ready = 1;
                    blitz_dir = 1;
                }
                last_horiz_tap = IN_RIGHT;
                last_horiz_frame = i;
            }
        }
    }

    if (saw_up_after_down) {
        memset(g_hist, 0, sizeof(g_hist));
        if (out_dir) *out_dir = 0;
        return SPEC_UPPERCUT;
    }
    if (blitz_ready) {
        memset(g_hist, 0, sizeof(g_hist));
        if (out_dir) *out_dir = blitz_dir;
        return SPEC_BLITZ;
    }
    if (saw_horiz_after_down) {
        memset(g_hist, 0, sizeof(g_hist));
        if (out_dir) *out_dir = wave_dir;
        return SPEC_WAVE;
    }
    if (out_dir) *out_dir = 0;
    return SPEC_NONE;
}
