#include "ddrage.h"

#ifdef __DJGPP__
#include <pc.h>

/* Native AdLib / OPL2 FM Synth (ports 0x388/0x389 — works out-of-the-box in DOSBox-Pure!)
 * Channels 0..3: 64-step 4-channel BGM (Bass, Lead, Arp, Percussion) + separate Boss theme!
 * Channels 4..6: 3 rotating SFX voices so rapid punches never cut off explosions/jingles! */
static void opl_write(uint8_t reg, uint8_t val) {
    outportb(0x388, reg);
    for (int i = 0; i < 6; i++) inportb(0x388);
    outportb(0x389, val);
    for (int i = 0; i < 35; i++) inportb(0x388);
}

static const uint8_t CH_MOD[9] = {0x00, 0x01, 0x02, 0x08, 0x09, 0x0A, 0x10, 0x11, 0x12};
static const uint8_t CH_CAR[9] = {0x03, 0x04, 0x05, 0x0B, 0x0C, 0x0D, 0x13, 0x14, 0x15};

static void opl_setup_voice(int ch, uint8_t m20, uint8_t c20, uint8_t m40, uint8_t c40,
                            uint8_t m60, uint8_t c60, uint8_t m80, uint8_t c80, uint8_t fb) {
    uint8_t m = CH_MOD[ch], c = CH_CAR[ch];
    opl_write(0x20 + m, m20); opl_write(0x20 + c, c20);
    opl_write(0x40 + m, m40); opl_write(0x40 + c, c40);
    opl_write(0x60 + m, m60); opl_write(0x60 + c, c60);
    opl_write(0x80 + m, m80); opl_write(0x80 + c, c80);
    opl_write(0xC0 + ch, fb);
}

static void opl_note(int ch, uint16_t fnum, int block, int on) {
    opl_write(0xA0 + ch, fnum & 0xFF);
    opl_write(0xB0 + ch, (uint8_t)((on ? 0x20 : 0) | ((block & 7) << 2) | ((fnum >> 8) & 3)));
}

/* F-numbers for C..B */
static const uint16_t NOTE_FNUM[12] = {
    0x157, 0x16B, 0x181, 0x198, 0x1B0, 0x1CA, 0x1E5, 0x202, 0x220, 0x241, 0x263, 0x287
};

static int g_bgm_tick = 0;
static int g_last_mode = 0;
static int g_sfx_timer[3] = {0, 0, 0};
static int g_sfx_rr = 0;

/* 64-step (~9.6s) Double Dragon x SoR4 Main Stage Theme (A-minor / F / G / E7 progression) */
static const int8_t STAGE_BASS[64] = {
     0, 0,12, 0,  3, 3, 5, 7,   0, 0,12, 7,  5, 3, 7,10,
     8, 8,20, 8,  8, 8,10,12,  10,10,22,10, 10, 7, 5, 3,
     0, 0,12, 0,  7, 7,10,12,   5, 5,17, 5,  3, 3, 7, 5,
     8, 8,15, 8, 10,10,17,10,   7, 7,19, 7,  7, 5, 3, 2
};
static const int8_t STAGE_LEAD[64] = {
    12,-1,15,17, 19,-1,17,15,  12,-1,10,12, 15,17,15,-1,
    17,-1,20,22, 24,-1,22,20,  19,-1,17,15, 17,-1,15,12,
    12,15,19,-1, 22,19,17,15,  17,-1,15,12, 10,12,15,-1,
    20,-1,19,17, 19,-1,22,24,  19,-1,17,15, 14,-1,12,-1
};
static const int8_t STAGE_ARP[64] = {
    12,15,19,24, 12,15,19,24,  12,15,19,24, 10,14,19,22,
     8,12,17,20,  8,12,17,20,  10,14,19,22, 10,14,17,22,
    12,15,19,24,  7,10,14,19,   5, 8,12,17,  3, 7,10,15,
     8,12,15,20, 10,14,17,22,   7,11,14,19,  7,11,14,19
};
/* Percussion: 0=rest, 1=kick, 2=snare, 3=hihat */
static const uint8_t STAGE_DRUM[16] = {
    1, 3, 3, 3,  2, 3, 1, 3,  1, 3, 1, 3,  2, 3, 3, 2
};

/* 64-step Boss Abobo Theme (faster, aggressive chromatic/phrygian dark FM groove) */
static const int8_t BOSS_BASS[64] = {
     0, 0, 1, 0,  0, 0, 3, 1,   0, 0, 6, 5,  3, 1, 0, 1,
     0, 0, 1, 0,  5, 5, 6, 5,   3, 3, 5, 3,  1, 1, 0,-1,
     0,12, 1,13,  0,12, 3,15,   6, 6, 5, 5,  3, 3, 1, 0,
     7, 7, 6, 5,  3, 3, 1, 0,   7, 6, 5, 3,  1, 0, 1, 3
};
static const int8_t BOSS_LEAD[64] = {
    12,13,12,-1, 15,13,12,-1,  18,17,15,13, 12,-1,-1,-1,
    12,15,18,-1, 17,15,13,-1,  15,13,12,10, 12,-1,13,-1,
    24,-1,25,24, 22,20,18,17,  18,-1,17,15, 13,12,13,15,
    19,-1,18,17, 15,13,12,13,  15,17,18,19, 24,-1,-1,-1
};
static const uint8_t BOSS_DRUM[16] = {
    1, 1, 3, 1,  2, 3, 1, 3,  1, 1, 2, 1,  2, 1, 2, 3
};

void sound_init(void) {
    for (int r = 1; r <= 0xF5; r++) opl_write((uint8_t)r, 0);
    opl_write(0x01, 0x20); /* Enable waveform select */
    /* Ch 0: Punchy GBC FM bass */
    opl_setup_voice(0, 0x21, 0x21, 0x14, 0x06, 0xF4, 0xF4, 0x24, 0x26, 0x08);
    /* Ch 1: Bright GBC lead synth */
    opl_setup_voice(1, 0x22, 0x21, 0x18, 0x0A, 0xF2, 0xF2, 0x35, 0x36, 0x06);
    /* Ch 2: Crisp sparkling chiptune arpeggio */
    opl_setup_voice(2, 0x01, 0x02, 0x24, 0x14, 0xF6, 0xF6, 0x48, 0x48, 0x04);
    /* Ch 3: FM Percussion channel */
    opl_setup_voice(3, 0x01, 0x01, 0x06, 0x08, 0xF9, 0xF9, 0x1F, 0x1F, 0x0E);
    /* Ch 4..6: 3 Rotating SFX voices */
    for (int s = 4; s <= 6; s++) {
        opl_setup_voice(s, 0x01, 0x01, 0x08, 0x02, 0xF8, 0xF8, 0x0F, 0x0F, 0x0E);
    }
}

void sound_shutdown(void) {
    for (int ch = 0; ch < 9; ch++) opl_note(ch, 0, 0, 0);
}

static int alloc_sfx_slot(void) {
    for (int k = 0; k < 3; k++) {
        int idx = (g_sfx_rr + k) % 3;
        if (g_sfx_timer[idx] <= 0) {
            g_sfx_rr = (idx + 1) % 3;
            return idx;
        }
    }
    int idx = g_sfx_rr;
    g_sfx_rr = (g_sfx_rr + 1) % 3;
    return idx;
}

void sound_play(SfxId id) {
    int slot = alloc_sfx_slot();
    int ch = 4 + slot;
    opl_note(ch, 0, 0, 0);
    switch (id) {
        case SFX_PUNCH:
            opl_setup_voice(ch, 0x01, 0x01, 0x04, 0x02, 0xFA, 0xFA, 0x1F, 0x1F, 0x0E);
            opl_note(ch, 0x180, 2, 1); g_sfx_timer[slot] = 6; break;
        case SFX_HEAVY:
            opl_setup_voice(ch, 0x01, 0x01, 0x00, 0x00, 0xF8, 0xF8, 0x1A, 0x1A, 0x0E);
            opl_note(ch, 0x140, 1, 1); g_sfx_timer[slot] = 10; break;
        case SFX_WHOOSH:
            opl_setup_voice(ch, 0x03, 0x01, 0x10, 0x08, 0xD8, 0xD8, 0x2F, 0x2F, 0x0C);
            opl_note(ch, 0x240, 4, 1); g_sfx_timer[slot] = 5; break;
        case SFX_SPECIAL:
            opl_setup_voice(ch, 0x22, 0x21, 0x06, 0x00, 0xF4, 0xF4, 0x28, 0x28, 0x0A);
            opl_note(ch, 0x260, 5, 1); g_sfx_timer[slot] = 14; break;
        case SFX_WAVE:
            opl_setup_voice(ch, 0x24, 0x21, 0x0A, 0x02, 0xE5, 0xE5, 0x26, 0x26, 0x0C);
            opl_note(ch, 0x200, 4, 1); g_sfx_timer[slot] = 12; break;
        case SFX_STAR:
            opl_setup_voice(ch, 0x21, 0x22, 0x02, 0x00, 0xF2, 0xF2, 0x14, 0x14, 0x0E);
            opl_note(ch, 0x280, 6, 1); g_sfx_timer[slot] = 22; break;
        case SFX_PICKUP:
            opl_setup_voice(ch, 0x01, 0x01, 0x18, 0x04, 0xF6, 0xF6, 0x28, 0x28, 0x04);
            opl_note(ch, 0x263, 5, 1); g_sfx_timer[slot] = 8; break;
        case SFX_PERK:
            opl_setup_voice(ch, 0x21, 0x22, 0x10, 0x02, 0xF4, 0xF4, 0x25, 0x25, 0x06);
            opl_note(ch, 0x287, 5, 1); g_sfx_timer[slot] = 18; break;
        case SFX_CRATE:
        case SFX_EXPLODE:
            opl_setup_voice(ch, 0x07, 0x01, 0x00, 0x00, 0xF5, 0xF5, 0x16, 0x16, 0x0E);
            opl_note(ch, 0x120, 1, 1); g_sfx_timer[slot] = 14; break;
        case SFX_HURT:
            opl_setup_voice(ch, 0x01, 0x01, 0x04, 0x02, 0xF7, 0xF7, 0x2A, 0x2A, 0x0C);
            opl_note(ch, 0x16B, 2, 1); g_sfx_timer[slot] = 9; break;
        case SFX_BOSS:
            opl_setup_voice(ch, 0x21, 0x21, 0x04, 0x00, 0xF3, 0xF3, 0x14, 0x14, 0x0A);
            opl_note(ch, 0x157, 3, 1); g_sfx_timer[slot] = 24; break;
    }
}

void sound_tick(int mode) {
    for (int s = 0; s < 3; s++) {
        if (g_sfx_timer[s] > 0) {
            g_sfx_timer[s]--;
            if (g_sfx_timer[s] == 0) opl_note(4 + s, 0, 0, 0);
        }
    }
    if (mode <= 0) {
        for (int ch = 0; ch < 4; ch++) opl_note(ch, 0, 0, 0);
        g_last_mode = 0;
        return;
    }
    if (mode != g_last_mode) {
        g_bgm_tick = 0;
        g_last_mode = mode;
    }
    int tempo = (mode == 2) ? 7 : 9; /* Boss theme plays faster! */
    if ((g_bgm_tick % tempo) == 0) {
        int step = (g_bgm_tick / tempo) & 63;
        const int8_t *bass = (mode == 2) ? BOSS_BASS : STAGE_BASS;
        const int8_t *lead = (mode == 2) ? BOSS_LEAD : STAGE_LEAD;
        const uint8_t *drum = (mode == 2) ? BOSS_DRUM : STAGE_DRUM;

        int8_t bn = bass[step];
        opl_note(0, 0, 0, 0);
        if (bn >= 0) opl_note(0, NOTE_FNUM[bn % 12], 2 + bn / 12, 1);

        int8_t ln = lead[step];
        opl_note(1, 0, 0, 0);
        if (ln >= 0) opl_note(1, NOTE_FNUM[ln % 12], 3 + ln / 12, 1);

        int8_t an = STAGE_ARP[step];
        opl_note(2, 0, 0, 0);
        opl_note(2, NOTE_FNUM[an % 12], 4 + an / 12, 1);

        uint8_t dr = drum[step & 15];
        opl_note(3, 0, 0, 0);
        if (dr == 1) {
            /* Punchy FM Kick */
            opl_setup_voice(3, 0x01, 0x01, 0x08, 0x04, 0xFA, 0xFA, 0x1F, 0x1F, 0x0C);
            opl_note(3, 0x130, 1, 1);
        } else if (dr == 2) {
            /* Snappy FM Snare */
            opl_setup_voice(3, 0x07, 0x03, 0x02, 0x06, 0xFA, 0xFA, 0x2F, 0x2F, 0x0E);
            opl_note(3, 0x220, 4, 1);
        } else if (dr == 3) {
            /* Crisp Hi-Hat */
            opl_setup_voice(3, 0x0F, 0x07, 0x12, 0x14, 0xFA, 0xFA, 0x4F, 0x4F, 0x0E);
            opl_note(3, 0x280, 6, 1);
        }
    }
    g_bgm_tick++;
}

#else
void sound_init(void) {}
void sound_shutdown(void) {}
void sound_play(SfxId id) { (void)id; }
void sound_tick(int mode) { (void)mode; }
#endif
