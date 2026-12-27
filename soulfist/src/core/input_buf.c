#include "soulfist.h"
#include <string.h>

#define HIST_LEN 18
typedef struct {
    uint8_t dir;
    uint8_t tap;
} DirSample;

static DirSample g_hist[HIST_LEN];
static int g_hist_pos = 0;

void input_buf_reset(void) {
    memset(g_hist, 0, sizeof(g_hist));
    g_hist_pos = 0;
}

void input_record_frame(uint16_t cur, uint16_t prev) {
    uint8_t d = (uint8_t)(cur & (IN_LEFT | IN_RIGHT | IN_UP | IN_DOWN));
    uint8_t p = (uint8_t)(prev & (IN_LEFT | IN_RIGHT | IN_UP | IN_DOWN));
    g_hist[g_hist_pos].dir = d;
    g_hist[g_hist_pos].tap = (uint8_t)(d & ~p);
    g_hist_pos = (g_hist_pos + 1) % HIST_LEN;
}

/* Returns SkillSlot (0..2 for Punch J, 3..5 for Kick I) or -1 if normal attack.
 * NO quick-use key: players trigger all 6 farmed Skill Slots with classic arcade motions! */
int input_detect_combo(int is_kick, int *out_dir) {
    int saw_down_up = -1;
    int saw_down_fwd = -1;
    int saw_up_after_down = 0;
    int saw_horiz_after_down = 0;
    int fwd_dir = 0;
    int last_horiz_tap = 0;
    int last_horiz_frame = -100;
    int dash_ready = 0;
    int dash_dir = 0;

    for (int i = 0; i < HIST_LEN; i++) {
        int idx = (g_hist_pos + i) % HIST_LEN;
        uint8_t dir = g_hist[idx].dir;
        uint8_t tap = g_hist[idx].tap;

        /* Down -> Up */
        if (i >= HIST_LEN - 12 && (dir & IN_DOWN)) {
            saw_down_up = i;
        } else if (saw_down_up >= 0 && i >= HIST_LEN - 6) {
            if ((tap & IN_UP) || ((dir & IN_UP) && i >= HIST_LEN - 3)) {
                saw_up_after_down = 1;
            }
        }

        /* Down -> Left/Right */
        if (i >= HIST_LEN - 10 && (dir & IN_DOWN) && !(dir & (IN_LEFT | IN_RIGHT))) {
            saw_down_fwd = i;
        } else if (saw_down_fwd >= 0 && i >= HIST_LEN - 6) {
            if ((tap & IN_RIGHT) && !(tap & IN_LEFT)) { saw_horiz_after_down = 1; fwd_dir = 1; }
            else if ((tap & IN_LEFT) && !(tap & IN_RIGHT)) { saw_horiz_after_down = 1; fwd_dir = -1; }
        }

        /* <- ->, -> <-, -> ->, <- <- */
        if (i >= HIST_LEN - 12) {
            if ((tap & IN_LEFT) && !(tap & IN_RIGHT)) {
                if ((last_horiz_tap == IN_LEFT || last_horiz_tap == IN_RIGHT) &&
                    (i - last_horiz_frame) <= 11 && i >= HIST_LEN - 7) {
                    dash_ready = 1;
                    dash_dir = -1;
                }
                last_horiz_tap = IN_LEFT;
                last_horiz_frame = i;
            } else if ((tap & IN_RIGHT) && !(tap & IN_LEFT)) {
                if ((last_horiz_tap == IN_LEFT || last_horiz_tap == IN_RIGHT) &&
                    (i - last_horiz_frame) <= 11 && i >= HIST_LEN - 7) {
                    dash_ready = 1;
                    dash_dir = 1;
                }
                last_horiz_tap = IN_RIGHT;
                last_horiz_frame = i;
            }
        }
    }

    int base = is_kick ? 3 : 0;
    if (saw_up_after_down) {
        memset(g_hist, 0, sizeof(g_hist));
        if (out_dir) *out_dir = 0;
        return base + 1; /* SLOT_P_UP or SLOT_K_UP */
    }
    if (dash_ready) {
        memset(g_hist, 0, sizeof(g_hist));
        if (out_dir) *out_dir = dash_dir;
        return base + 0; /* SLOT_P_FWD or SLOT_K_FWD */
    }
    if (saw_horiz_after_down) {
        memset(g_hist, 0, sizeof(g_hist));
        if (out_dir) *out_dir = fwd_dir;
        return base + 2; /* SLOT_P_CHI or SLOT_K_GND */
    }
    if (out_dir) *out_dir = 0;
    return -1;
}
