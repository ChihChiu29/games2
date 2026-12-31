#include "ddrage.h"
#include "music_data.h"
#include <SDL.h>
#include <math.h>
#include <string.h>

/* Unified SDL2 Platform Backend — builds natively for Linux, Windows, and Android! */
static SDL_Window   *g_win = NULL;
static SDL_Renderer *g_ren = NULL;
static SDL_Texture  *g_tex = NULL;
static SDL_GameController *g_pad = NULL;
static uint32_t g_rgba[SCREEN_W * SCREEN_H];
static uint32_t g_pal32[256];
static int g_quit = 0;
static uint16_t g_touch_mask = 0;

/* ==================== Video ==================== */
void plat_vga_init(void) {
    if (SDL_Init(SDL_INIT_VIDEO | SDL_INIT_AUDIO | SDL_INIT_GAMECONTROLLER) != 0) {
        SDL_Init(SDL_INIT_VIDEO);
    }
    SDL_SetHint(SDL_HINT_RENDER_SCALE_QUALITY, "0"); /* Crisp nearest-neighbor GB pixels! */
    uint32_t flags = SDL_WINDOW_RESIZABLE;
#ifdef __ANDROID__
    flags |= SDL_WINDOW_FULLSCREEN_DESKTOP;
#endif
    g_win = SDL_CreateWindow("DOUBLE DRAGON X RAGE (GB)",
                             SDL_WINDOWPOS_CENTERED, SDL_WINDOWPOS_CENTERED,
                             SCREEN_W * 3, SCREEN_H * 3, flags);
    if (g_win) {
        g_ren = SDL_CreateRenderer(g_win, -1, SDL_RENDERER_ACCELERATED | SDL_RENDERER_PRESENTVSYNC);
        if (!g_ren) g_ren = SDL_CreateRenderer(g_win, -1, SDL_RENDERER_SOFTWARE);
    }
    if (g_ren) {
        SDL_RenderSetLogicalSize(g_ren, SCREEN_W, SCREEN_H);
        g_tex = SDL_CreateTexture(g_ren, SDL_PIXELFORMAT_ARGB8888,
                                  SDL_TEXTUREACCESS_STREAMING, SCREEN_W, SCREEN_H);
    }
}

void plat_vga_upload_palette(const uint8_t pal[256][3]) {
    for (int i = 0; i < 256; i++) {
        g_pal32[i] = 0xFF000000u | ((uint32_t)pal[i][0] << 16) |
                     ((uint32_t)pal[i][1] << 8) | (uint32_t)pal[i][2];
    }
}

void plat_vga_flip(void) {
    if (!g_ren || !g_tex) return;
    for (int i = 0; i < SCREEN_W * SCREEN_H; i++) {
        g_rgba[i] = g_pal32[g_fb[i]];
    }
    SDL_UpdateTexture(g_tex, NULL, g_rgba, SCREEN_W * (int)sizeof(uint32_t));
    SDL_SetRenderDrawColor(g_ren, 15, 56, 15, 255);
    SDL_RenderClear(g_ren);
    SDL_RenderCopy(g_ren, g_tex, NULL, NULL);
    SDL_RenderPresent(g_ren);
}

void plat_vga_shutdown(void) {
    if (g_tex) { SDL_DestroyTexture(g_tex); g_tex = NULL; }
    if (g_ren) { SDL_DestroyRenderer(g_ren); g_ren = NULL; }
    if (g_win) { SDL_DestroyWindow(g_win); g_win = NULL; }
    SDL_Quit();
}

/* ==================== Input (Keyboard + Gamepad + Touch) ==================== */
void input_init(void) {
    input_buf_reset();
    for (int i = 0; i < SDL_NumJoysticks(); i++) {
        if (SDL_IsGameController(i)) {
            g_pad = SDL_GameControllerOpen(i);
            if (g_pad) break;
        }
    }
}

void input_shutdown(void) {
    if (g_pad) { SDL_GameControllerClose(g_pad); g_pad = NULL; }
}

static uint16_t map_touch_zone(float fx, float fy) {
    /* Left half = virtual D-pad, Right half = J/K/I/L action buttons */
    if (fx < 0.45f && fy > 0.45f) {
        uint16_t m = 0;
        if (fx < 0.14f) m |= IN_LEFT;
        else if (fx > 0.24f) m |= IN_RIGHT;
        if (fy < 0.68f) m |= IN_UP;
        else if (fy > 0.80f) m |= IN_DOWN;
        return m;
    }
    if (fx > 0.55f && fy > 0.45f) {
        if (fx < 0.76f && fy > 0.72f) return IN_ATK;   /* J */
        if (fx >= 0.76f && fy > 0.72f) return IN_JMP;  /* K */
        if (fx < 0.76f && fy <= 0.72f) return IN_QSPEC;/* I */
        return IN_STAR;                                /* L */
    }
    return 0;
}

uint16_t input_poll(void) {
    SDL_Event ev;
    while (SDL_PollEvent(&ev)) {
        if (ev.type == SDL_QUIT) g_quit = 1;
        else if (ev.type == SDL_FINGERDOWN || ev.type == SDL_FINGERMOTION) {
            g_touch_mask |= map_touch_zone(ev.tfinger.x, ev.tfinger.y);
        } else if (ev.type == SDL_FINGERUP) {
            g_touch_mask = 0;
        }
    }

    const uint8_t *k = SDL_GetKeyboardState(NULL);
    uint16_t m = g_touch_mask;
    if (k[SDL_SCANCODE_A] || k[SDL_SCANCODE_LEFT])   m |= IN_LEFT;
    if (k[SDL_SCANCODE_D] || k[SDL_SCANCODE_RIGHT])  m |= IN_RIGHT;
    if (k[SDL_SCANCODE_W] || k[SDL_SCANCODE_UP])     m |= IN_UP;
    if (k[SDL_SCANCODE_S] || k[SDL_SCANCODE_DOWN])   m |= IN_DOWN;
    if (k[SDL_SCANCODE_J] || k[SDL_SCANCODE_Z])      m |= IN_ATK;
    if (k[SDL_SCANCODE_K] || k[SDL_SCANCODE_X] || k[SDL_SCANCODE_SPACE]) m |= IN_JMP;
    if (k[SDL_SCANCODE_L] || k[SDL_SCANCODE_C])      m |= IN_STAR;
    if (k[SDL_SCANCODE_I])                           m |= IN_QSPEC;
    if (k[SDL_SCANCODE_RETURN])                      m |= IN_START;
    if (k[SDL_SCANCODE_ESCAPE])                      m |= IN_ESC;

    if (g_pad) {
        int ax = SDL_GameControllerGetAxis(g_pad, SDL_CONTROLLER_AXIS_LEFTX);
        int ay = SDL_GameControllerGetAxis(g_pad, SDL_CONTROLLER_AXIS_LEFTY);
        if (ax < -10000 || SDL_GameControllerGetButton(g_pad, SDL_CONTROLLER_BUTTON_DPAD_LEFT))  m |= IN_LEFT;
        if (ax >  10000 || SDL_GameControllerGetButton(g_pad, SDL_CONTROLLER_BUTTON_DPAD_RIGHT)) m |= IN_RIGHT;
        if (ay < -10000 || SDL_GameControllerGetButton(g_pad, SDL_CONTROLLER_BUTTON_DPAD_UP))    m |= IN_UP;
        if (ay >  10000 || SDL_GameControllerGetButton(g_pad, SDL_CONTROLLER_BUTTON_DPAD_DOWN))  m |= IN_DOWN;
        if (SDL_GameControllerGetButton(g_pad, SDL_CONTROLLER_BUTTON_X) ||
            SDL_GameControllerGetButton(g_pad, SDL_CONTROLLER_BUTTON_A)) m |= IN_ATK;
        if (SDL_GameControllerGetButton(g_pad, SDL_CONTROLLER_BUTTON_B)) m |= IN_JMP;
        if (SDL_GameControllerGetButton(g_pad, SDL_CONTROLLER_BUTTON_Y)) m |= IN_QSPEC;
        if (SDL_GameControllerGetButton(g_pad, SDL_CONTROLLER_BUTTON_RIGHTSHOULDER)) m |= IN_STAR;
        if (SDL_GameControllerGetButton(g_pad, SDL_CONTROLLER_BUTTON_START)) m |= IN_START;
    }
    return m;
}

/* ==================== Game Boy 4-Ch Pulse/Triangle/Noise PCM Synth ==================== */
#define AUDIO_RATE 22050
typedef struct {
    float freq;
    float phase;
    float vol;
    int   wave; /* 0=square50, 1=square25, 2=triangle, 3=noise */
    int   ttl;  /* samples remaining (0=off, -1=continuous BGM) */
} Voice;

static SDL_AudioDeviceID g_audio_dev = 0;
static Voice g_voices[7]; /* 0..3 BGM, 4..6 rotating SFX */
static int g_bgm_tick = 0;
static int g_last_mode = 0;
static int g_sfx_rr = 0;
static uint32_t g_noise_lfsr = 0x7FFFu;

static float note_to_hz(int semi, int base_oct) {
    /* A2 = 110 Hz, semi=0 is C of base_oct */
    int midi = (base_oct + 1) * 12 + semi;
    return 440.0f * powf(2.0f, (midi - 69) / 12.0f);
}

static void audio_cb(void *userdata, uint8_t *stream, int len) {
    (void)userdata;
    int16_t *out = (int16_t *)stream;
    int samples = len / (int)sizeof(int16_t);
    for (int i = 0; i < samples; i++) {
        float mix = 0.0f;
        for (int v = 0; v < 7; v++) {
            Voice *vc = &g_voices[v];
            if (vc->ttl == 0 || vc->vol <= 0.001f) continue;
            float s = 0.0f;
            if (vc->wave == 3) {
                g_noise_lfsr ^= g_noise_lfsr << 13;
                g_noise_lfsr ^= g_noise_lfsr >> 17;
                g_noise_lfsr ^= g_noise_lfsr << 5;
                s = (g_noise_lfsr & 1) ? 1.0f : -1.0f;
            } else {
                vc->phase += vc->freq / (float)AUDIO_RATE;
                if (vc->phase >= 1.0f) vc->phase -= 1.0f;
                if (vc->wave == 0)      s = (vc->phase < 0.5f) ? 1.0f : -1.0f;
                else if (vc->wave == 1) s = (vc->phase < 0.25f) ? 1.0f : -1.0f;
                else                    s = (vc->phase < 0.5f) ? (4.0f * vc->phase - 1.0f) : (3.0f - 4.0f * vc->phase);
            }
            mix += s * vc->vol;
            if (vc->ttl > 0) {
                vc->ttl--;
                vc->vol *= 0.9992f;
            }
        }
        if (mix > 1.0f) mix = 1.0f;
        if (mix < -1.0f) mix = -1.0f;
        out[i] = (int16_t)(mix * 14000.0f);
    }
}

void sound_init(void) {
    memset(g_voices, 0, sizeof(g_voices));
    SDL_AudioSpec want, have;
    memset(&want, 0, sizeof(want));
    want.freq = AUDIO_RATE;
    want.format = AUDIO_S16SYS;
    want.channels = 1;
    want.samples = 512;
    want.callback = audio_cb;
    g_audio_dev = SDL_OpenAudioDevice(NULL, 0, &want, &have, 0);
    if (g_audio_dev) SDL_PauseAudioDevice(g_audio_dev, 0);
}

void sound_shutdown(void) {
    if (g_audio_dev) { SDL_CloseAudioDevice(g_audio_dev); g_audio_dev = 0; }
}

void sound_play(SfxId id) {
    if (!g_audio_dev) return;
    SDL_LockAudioDevice(g_audio_dev);
    int slot = g_sfx_rr;
    for (int k = 0; k < 3; k++) {
        int idx = (g_sfx_rr + k) % 3;
        if (g_voices[4 + idx].ttl == 0) { slot = idx; break; }
    }
    g_sfx_rr = (slot + 1) % 3;
    Voice *vc = &g_voices[4 + slot];
    vc->phase = 0.0f;
    switch (id) {
        case SFX_PUNCH:   vc->freq = 180; vc->vol = 0.28f; vc->wave = 3; vc->ttl = 1800; break;
        case SFX_HEAVY:   vc->freq = 110; vc->vol = 0.36f; vc->wave = 3; vc->ttl = 3200; break;
        case SFX_WHOOSH:  vc->freq = 520; vc->vol = 0.16f; vc->wave = 3; vc->ttl = 1400; break;
        case SFX_SPECIAL: vc->freq = 660; vc->vol = 0.26f; vc->wave = 1; vc->ttl = 4400; break;
        case SFX_WAVE:    vc->freq = 440; vc->vol = 0.24f; vc->wave = 0; vc->ttl = 3800; break;
        case SFX_STAR:    vc->freq = 880; vc->vol = 0.30f; vc->wave = 1; vc->ttl = 7000; break;
        case SFX_PICKUP:  vc->freq = 784; vc->vol = 0.22f; vc->wave = 0; vc->ttl = 2400; break;
        case SFX_PERK:    vc->freq = 988; vc->vol = 0.28f; vc->wave = 1; vc->ttl = 5500; break;
        case SFX_CRATE:
        case SFX_EXPLODE: vc->freq =  90; vc->vol = 0.38f; vc->wave = 3; vc->ttl = 4800; break;
        case SFX_HURT:    vc->freq = 150; vc->vol = 0.28f; vc->wave = 0; vc->ttl = 2800; break;
        case SFX_BOSS:    vc->freq = 130; vc->vol = 0.34f; vc->wave = 1; vc->ttl = 7200; break;
    }
    SDL_UnlockAudioDevice(g_audio_dev);
}

void sound_tick(int mode) {
    if (!g_audio_dev) return;
    SDL_LockAudioDevice(g_audio_dev);
    if (mode <= 0) {
        for (int i = 0; i < 4; i++) g_voices[i].ttl = 0;
        g_last_mode = 0;
        SDL_UnlockAudioDevice(g_audio_dev);
        return;
    }
    if (mode != g_last_mode) { g_bgm_tick = 0; g_last_mode = mode; }
    int tempo = (mode == 2) ? 7 : 9;
    if ((g_bgm_tick % tempo) == 0) {
        int step = (g_bgm_tick / tempo) & 63;
        const int8_t *bass = (mode == 2) ? BOSS_BASS : STAGE_BASS;
        const int8_t *lead = (mode == 2) ? BOSS_LEAD : STAGE_LEAD;
        const uint8_t *drum = (mode == 2) ? BOSS_DRUM : STAGE_DRUM;

        int8_t bn = bass[step];
        g_voices[0].ttl = (bn >= 0) ? 2800 : 0;
        if (bn >= 0) { g_voices[0].freq = note_to_hz(bn, 2); g_voices[0].vol = 0.20f; g_voices[0].wave = 2; }

        int8_t ln = lead[step];
        g_voices[1].ttl = (ln >= 0) ? 2600 : 0;
        if (ln >= 0) { g_voices[1].freq = note_to_hz(ln, 3); g_voices[1].vol = 0.16f; g_voices[1].wave = 1; }

        int8_t an = STAGE_ARP[step];
        g_voices[2].freq = note_to_hz(an, 4);
        g_voices[2].vol = 0.08f; g_voices[2].wave = 0; g_voices[2].ttl = 1800;

        uint8_t dr = drum[step & 15];
        g_voices[3].wave = (dr == 1) ? 2 : 3;
        g_voices[3].freq = (dr == 1) ? 70.0f : 320.0f;
        g_voices[3].vol  = (dr == 1) ? 0.22f : (dr == 2 ? 0.16f : 0.07f);
        g_voices[3].ttl  = (dr == 3) ? 600 : 1400;
    }
    g_bgm_tick++;
    SDL_UnlockAudioDevice(g_audio_dev);
}

/* ==================== Unified 60 Hz SDL2 Main Loop ==================== */
int main(int argc, char **argv) {
    (void)argc; (void)argv;
    Game g;
    vga_init();
    game_init(&g);
    input_init();
    sound_init();

    uint16_t prev = 0;
    uint32_t next_frame = SDL_GetTicks();
    while (!g_quit) {
        uint16_t inp = input_poll();
        if (inp & IN_ESC) break;
        game_update(&g, inp, prev);
        game_render(&g);
        vga_flip();
        prev = inp;

        next_frame += 16; /* ~60 Hz fixed pacing */
        uint32_t now = SDL_GetTicks();
        if (next_frame > now) SDL_Delay(next_frame - now);
        else next_frame = now;
    }

    sound_shutdown();
    input_shutdown();
    vga_shutdown();
    return 0;
}
