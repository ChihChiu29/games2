#include "soulfist.h"
#include "music_data.h"
#include <SDL.h>
#include <math.h>
#include <string.h>
#ifdef __EMSCRIPTEN__
#include <emscripten.h>
#endif

static SDL_Window   *g_win = NULL;
static SDL_Renderer *g_ren = NULL;
static SDL_Texture  *g_tex = NULL;
static SDL_GameController *g_pad = NULL;
static uint32_t g_rgba[SCREEN_W * SCREEN_H];
static uint32_t g_pal32[256];
static int g_quit = 0;
#ifdef __ANDROID__
static int g_touch_seen = 1;
#else
static int g_touch_seen = 0;
#endif

#define MAX_TOUCH_FINGERS 8
typedef struct {
    int active;
    SDL_FingerID id;
    uint16_t mask;
} TouchFinger;
static TouchFinger g_fingers[MAX_TOUCH_FINGERS];

void plat_vga_init(void) {
    if (SDL_Init(SDL_INIT_VIDEO | SDL_INIT_AUDIO | SDL_INIT_GAMECONTROLLER) != 0) {
        SDL_Init(SDL_INIT_VIDEO);
    }
    SDL_SetHint(SDL_HINT_RENDER_SCALE_QUALITY, "0");
    uint32_t flags = SDL_WINDOW_RESIZABLE;
#ifdef __ANDROID__
    flags |= SDL_WINDOW_FULLSCREEN_DESKTOP;
#endif
    g_win = SDL_CreateWindow("SOUL FIST — GB Double Dragon x Soulslike",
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

static void draw_touch_overlay(void) {
    if (!g_ren || !g_touch_seen) return;
    SDL_SetRenderDrawBlendMode(g_ren, SDL_BLENDMODE_BLEND);
    /* Authentic 1990 Game Boy Cross D-Pad + Bevelled Arcade Action Buttons (no grey wireframe boxes!) */
    SDL_Rect dpad_h = { 14, 136, 90, 22 };
    SDL_Rect dpad_v = { 45, 112, 28, 68 };
    SDL_Rect dpad_c = { 51, 141, 16, 12 };
    SDL_SetRenderDrawColor(g_ren, 51, 104, 86, 86);
    SDL_RenderFillRect(g_ren, &dpad_h);
    SDL_RenderFillRect(g_ren, &dpad_v);
    SDL_SetRenderDrawColor(g_ren, 225, 248, 208, 120);
    SDL_RenderDrawRect(g_ren, &dpad_h);
    SDL_RenderDrawRect(g_ren, &dpad_v);
    SDL_SetRenderDrawColor(g_ren, 7, 24, 32, 95);
    SDL_RenderFillRect(g_ren, &dpad_c);

    /* Bevelled 3-button arcade cluster (J/K bottom, L Jump top) */
    SDL_Rect btns[3] = {
        { 196, 150, 42, 34 }, { 252, 150, 42, 34 },
        { 224, 108, 46, 34 }
    };
    for (int i = 0; i < 3; i++) {
        SDL_Rect inner = { btns[i].x + 3, btns[i].y + 3, btns[i].w - 6, btns[i].h - 6 };
        SDL_SetRenderDrawColor(g_ren, 51, 104, 86, 82);
        SDL_RenderFillRect(g_ren, &btns[i]);
        SDL_SetRenderDrawColor(g_ren, 136, 193, 112, 72);
        SDL_RenderFillRect(g_ren, &inner);
        SDL_SetRenderDrawColor(g_ren, 225, 248, 208, 125);
        SDL_RenderDrawRect(g_ren, &btns[i]);
    }
    /* Top Game Boy SELECT / START pill strip */
    SDL_Rect top_pills[4] = { { 8, 6, 48, 16 }, { 112, 6, 42, 16 }, { 164, 6, 42, 16 }, { 264, 6, 48, 16 } };
    for (int i = 0; i < 4; i++) {
        SDL_SetRenderDrawColor(g_ren, 51, 104, 86, 76);
        SDL_RenderFillRect(g_ren, &top_pills[i]);
        SDL_SetRenderDrawColor(g_ren, 225, 248, 208, 115);
        SDL_RenderDrawRect(g_ren, &top_pills[i]);
    }
    SDL_SetRenderDrawBlendMode(g_ren, SDL_BLENDMODE_NONE);
}

void plat_vga_flip(void) {
    if (!g_ren || !g_tex) return;
    for (int i = 0; i < SCREEN_W * SCREEN_H; i++) g_rgba[i] = g_pal32[g_fb[i]];
    SDL_UpdateTexture(g_tex, NULL, g_rgba, SCREEN_W * (int)sizeof(uint32_t));
    SDL_SetRenderDrawColor(g_ren, 7, 24, 32, 255);
    SDL_RenderClear(g_ren);
    SDL_RenderCopy(g_ren, g_tex, NULL, NULL);
    draw_touch_overlay();
    SDL_RenderPresent(g_ren);
}

void plat_vga_shutdown(void) {
    if (g_tex) { SDL_DestroyTexture(g_tex); g_tex = NULL; }
    if (g_ren) { SDL_DestroyRenderer(g_ren); g_ren = NULL; }
    if (g_win) { SDL_DestroyWindow(g_win); g_win = NULL; }
    SDL_Quit();
}

void input_init(void) {
    input_buf_reset();
    for (int i = 0; i < SDL_NumJoysticks(); i++) {
        if (SDL_IsGameController(i)) { g_pad = SDL_GameControllerOpen(i); if (g_pad) break; }
    }
}
void input_shutdown(void) {
    if (g_pad) { SDL_GameControllerClose(g_pad); g_pad = NULL; }
}

static uint16_t map_touch(float fx, float fy) {
    /* Top utility strip: Pause, Prev/Next Weapon, Start */
    if (fy < 0.16f) {
        if (fx < 0.20f) return IN_ESC;
        if (fx >= 0.34f && fx < 0.49f) return IN_WPN_PREV;
        if (fx >= 0.51f && fx < 0.66f) return IN_WPN_NEXT;
        if (fx > 0.80f) return IN_START;
        return 0;
    }
    /* Bottom-left virtual D-pad */
    if (fx < 0.45f && fy > 0.45f) {
        uint16_t m = 0;
        if (fx < 0.14f) m |= IN_LEFT; else if (fx > 0.24f) m |= IN_RIGHT;
        if (fy < 0.68f) m |= IN_UP;   else if (fy > 0.80f) m |= IN_DOWN;
        return m;
    }
    /* Bottom-right action cluster (Bottom: J=Punch, K=Kick; Top: L=Jump) */
    if (fx > 0.55f && fy > 0.45f) {
        if (fx < 0.76f && fy > 0.72f)  return IN_PUNCH;
        if (fx >= 0.76f && fy > 0.72f) return IN_KICK;
        return IN_JMP;
    }
    return 0;
}

static void touch_set(SDL_FingerID id, uint16_t mask) {
    int free_idx = -1;
    for (int i = 0; i < MAX_TOUCH_FINGERS; i++) {
        if (g_fingers[i].active && g_fingers[i].id == id) {
            g_fingers[i].mask = mask;
            return;
        }
        if (!g_fingers[i].active && free_idx < 0) free_idx = i;
    }
    if (free_idx >= 0) {
        g_fingers[free_idx].active = 1;
        g_fingers[free_idx].id = id;
        g_fingers[free_idx].mask = mask;
    }
}

static void touch_clear(SDL_FingerID id) {
    for (int i = 0; i < MAX_TOUCH_FINGERS; i++) {
        if (g_fingers[i].active && g_fingers[i].id == id) {
            g_fingers[i].active = 0;
            g_fingers[i].mask = 0;
            return;
        }
    }
}

uint16_t input_poll(void) {
    SDL_Event ev;
    while (SDL_PollEvent(&ev)) {
        if (ev.type == SDL_QUIT) g_quit = 1;
        else if (ev.type == SDL_FINGERDOWN || ev.type == SDL_FINGERMOTION) {
            g_touch_seen = 1;
            touch_set(ev.tfinger.fingerId, map_touch(ev.tfinger.x, ev.tfinger.y));
        } else if (ev.type == SDL_FINGERUP) {
            touch_clear(ev.tfinger.fingerId);
        } else if (ev.type == SDL_CONTROLLERDEVICEADDED && !g_pad) {
            if (SDL_IsGameController(ev.cdevice.which)) {
                g_pad = SDL_GameControllerOpen(ev.cdevice.which);
            }
        } else if (ev.type == SDL_CONTROLLERDEVICEREMOVED && g_pad) {
            if (SDL_JoystickInstanceID(SDL_GameControllerGetJoystick(g_pad)) == ev.cdevice.which) {
                SDL_GameControllerClose(g_pad);
                g_pad = NULL;
            }
        }
    }
    uint16_t m = 0;
    for (int i = 0; i < MAX_TOUCH_FINGERS; i++) {
        if (g_fingers[i].active) m |= g_fingers[i].mask;
    }
    if (g_pad) {
        if (SDL_GameControllerGetButton(g_pad, SDL_CONTROLLER_BUTTON_DPAD_LEFT))  m |= IN_LEFT;
        if (SDL_GameControllerGetButton(g_pad, SDL_CONTROLLER_BUTTON_DPAD_RIGHT)) m |= IN_RIGHT;
        if (SDL_GameControllerGetButton(g_pad, SDL_CONTROLLER_BUTTON_DPAD_UP))    m |= IN_UP;
        if (SDL_GameControllerGetButton(g_pad, SDL_CONTROLLER_BUTTON_DPAD_DOWN))  m |= IN_DOWN;
        int16_t lx = SDL_GameControllerGetAxis(g_pad, SDL_CONTROLLER_AXIS_LEFTX);
        int16_t ly = SDL_GameControllerGetAxis(g_pad, SDL_CONTROLLER_AXIS_LEFTY);
        if (lx < -10000) m |= IN_LEFT;
        else if (lx > 10000) m |= IN_RIGHT;
        if (ly < -10000) m |= IN_UP;
        else if (ly > 10000) m |= IN_DOWN;
        if (SDL_GameControllerGetButton(g_pad, SDL_CONTROLLER_BUTTON_X))             m |= IN_PUNCH;
        if (SDL_GameControllerGetButton(g_pad, SDL_CONTROLLER_BUTTON_Y))             m |= IN_KICK;
        if (SDL_GameControllerGetButton(g_pad, SDL_CONTROLLER_BUTTON_A))             m |= IN_JMP;
        if (SDL_GameControllerGetButton(g_pad, SDL_CONTROLLER_BUTTON_LEFTSHOULDER))  m |= IN_WPN_PREV;
        if (SDL_GameControllerGetButton(g_pad, SDL_CONTROLLER_BUTTON_RIGHTSHOULDER)) m |= IN_WPN_NEXT;
        if (SDL_GameControllerGetAxis(g_pad, SDL_CONTROLLER_AXIS_TRIGGERLEFT) > 10000) m |= IN_ART;
        if (SDL_GameControllerGetButton(g_pad, SDL_CONTROLLER_BUTTON_START))         m |= IN_START;
        if (SDL_GameControllerGetButton(g_pad, SDL_CONTROLLER_BUTTON_BACK))          m |= IN_ESC;
    }
    const uint8_t *k = SDL_GetKeyboardState(NULL);
    if (k[SDL_SCANCODE_A] || k[SDL_SCANCODE_LEFT])   m |= IN_LEFT;
    if (k[SDL_SCANCODE_D] || k[SDL_SCANCODE_RIGHT])  m |= IN_RIGHT;
    if (k[SDL_SCANCODE_W] || k[SDL_SCANCODE_UP])     m |= IN_UP;
    if (k[SDL_SCANCODE_S] || k[SDL_SCANCODE_DOWN])   m |= IN_DOWN;
    if (k[SDL_SCANCODE_J] || k[SDL_SCANCODE_Z])      m |= IN_PUNCH;
    if (k[SDL_SCANCODE_K] || k[SDL_SCANCODE_X])      m |= IN_KICK;
    if (k[SDL_SCANCODE_L] || k[SDL_SCANCODE_SPACE])  m |= IN_JMP;
    if (k[SDL_SCANCODE_I])                           m |= IN_ART;
    if (k[SDL_SCANCODE_Q] || k[SDL_SCANCODE_U])      m |= IN_WPN_PREV;
    if (k[SDL_SCANCODE_E] || k[SDL_SCANCODE_O])      m |= IN_WPN_NEXT;
    if (k[SDL_SCANCODE_RETURN])                      m |= IN_START;
    if (k[SDL_SCANCODE_ESCAPE])                      m |= IN_ESC;
    if (k[SDL_SCANCODE_TAB] || k[SDL_SCANCODE_M])    m |= IN_MENU;
    return m;
}

#define AUDIO_RATE 22050
typedef struct { float freq, phase, vol; int wave, ttl; } Voice;
static SDL_AudioDeviceID g_audio_dev = 0;
static Voice g_voices[7];
static int g_bgm_tick = 0, g_last_mode = 0, g_sfx_rr = 0;
static uint32_t g_lfsr = 0x7FFFu;

static float note_hz(int semi, int oct) {
    return 440.0f * powf(2.0f, ((oct + 1) * 12 + semi - 69) / 12.0f);
}

static void audio_cb(void *u, uint8_t *stream, int len) {
    (void)u;
    int16_t *out = (int16_t *)stream;
    int n = len / (int)sizeof(int16_t);
    for (int i = 0; i < n; i++) {
        float mix = 0.0f;
        for (int v = 0; v < 7; v++) {
            Voice *vc = &g_voices[v];
            if (vc->ttl == 0 || vc->vol <= 0.001f) continue;
            float s = 0.0f;
            if (vc->wave == 3) {
                g_lfsr ^= g_lfsr << 13; g_lfsr ^= g_lfsr >> 17; g_lfsr ^= g_lfsr << 5;
                s = (g_lfsr & 1) ? 1.0f : -1.0f;
            } else {
                vc->phase += vc->freq / (float)AUDIO_RATE;
                if (vc->phase >= 1.0f) vc->phase -= 1.0f;
                if (vc->wave == 0) s = (vc->phase < 0.5f) ? 1.0f : -1.0f;
                else if (vc->wave == 1) s = (vc->phase < 0.25f) ? 1.0f : -1.0f;
                else s = (vc->phase < 0.5f) ? (4.0f * vc->phase - 1.0f) : (3.0f - 4.0f * vc->phase);
            }
            mix += s * vc->vol;
            if (vc->ttl > 0) { vc->ttl--; vc->vol *= 0.9992f; }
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
    want.freq = AUDIO_RATE; want.format = AUDIO_S16SYS; want.channels = 1;
    want.samples = 512; want.callback = audio_cb;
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
    for (int k = 0; k < 3; k++) { int i = (g_sfx_rr + k) % 3; if (g_voices[4 + i].ttl == 0) { slot = i; break; } }
    g_sfx_rr = (slot + 1) % 3;
    Voice *vc = &g_voices[4 + slot]; vc->phase = 0.0f;
    switch (id) {
        case SFX_PUNCH:   vc->freq = 180; vc->vol = 0.28f; vc->wave = 3; vc->ttl = 1800; break;
        case SFX_KICK:    vc->freq = 140; vc->vol = 0.30f; vc->wave = 3; vc->ttl = 2200; break;
        case SFX_HEAVY:   vc->freq = 100; vc->vol = 0.36f; vc->wave = 3; vc->ttl = 3400; break;
        case SFX_PARRY:   vc->freq = 988; vc->vol = 0.30f; vc->wave = 1; vc->ttl = 3800; break;
        case SFX_BLOCK:   vc->freq = 320; vc->vol = 0.24f; vc->wave = 0; vc->ttl = 1600; break;
        case SFX_SKILL:   vc->freq = 660; vc->vol = 0.26f; vc->wave = 1; vc->ttl = 4200; break;
        case SFX_WAVE:    vc->freq = 440; vc->vol = 0.24f; vc->wave = 0; vc->ttl = 3600; break;
        case SFX_SHRINE:  vc->freq = 784; vc->vol = 0.26f; vc->wave = 1; vc->ttl = 5500; break;
        case SFX_PICKUP:  vc->freq = 880; vc->vol = 0.22f; vc->wave = 0; vc->ttl = 2400; break;
        case SFX_HURT:    vc->freq = 150; vc->vol = 0.28f; vc->wave = 0; vc->ttl = 2800; break;
        case SFX_LEVELUP: vc->freq = 1046;vc->vol = 0.30f; vc->wave = 1; vc->ttl = 6400; break;
        case SFX_BOSS:    vc->freq = 120; vc->vol = 0.34f; vc->wave = 1; vc->ttl = 6800; break;
        case SFX_WHOOSH_LIGHT: vc->freq = 360; vc->vol = 0.16f; vc->wave = 3; vc->ttl = 1100; break;
        case SFX_WHOOSH_BLADE: vc->freq = 540; vc->vol = 0.18f; vc->wave = 3; vc->ttl = 1400; break;
        case SFX_WHOOSH_POLE:  vc->freq = 280; vc->vol = 0.18f; vc->wave = 3; vc->ttl = 1600; break;
        case SFX_WHOOSH_HEAVY: vc->freq = 160; vc->vol = 0.22f; vc->wave = 3; vc->ttl = 2100; break;
        case SFX_WHIP_CRACK:   vc->freq = 780; vc->vol = 0.28f; vc->wave = 3; vc->ttl = 1400; break;
        case SFX_HIT_FLESH:    vc->freq = 180; vc->vol = 0.30f; vc->wave = 3; vc->ttl = 1800; break;
        case SFX_HIT_SLASH:    vc->freq = 720; vc->vol = 0.26f; vc->wave = 1; vc->ttl = 1900; break;
        case SFX_HIT_POLE:     vc->freq = 240; vc->vol = 0.28f; vc->wave = 0; vc->ttl = 2000; break;
        case SFX_HIT_CRUSH:    vc->freq = 95;  vc->vol = 0.38f; vc->wave = 3; vc->ttl = 3200; break;
        case SFX_HIT_SNAP:     vc->freq = 860; vc->vol = 0.26f; vc->wave = 3; vc->ttl = 1500; break;
        case SFX_HIT_CLANK:    vc->freq = 420; vc->vol = 0.26f; vc->wave = 0; vc->ttl = 1800; break;
        case SFX_WPN_BREAK:    vc->freq = 210; vc->vol = 0.34f; vc->wave = 3; vc->ttl = 3600; break;
    }
    SDL_UnlockAudioDevice(g_audio_dev);
}
void sound_tick(int mode) {
    if (!g_audio_dev) return;
    SDL_LockAudioDevice(g_audio_dev);
    if (mode <= 0) { for (int i = 0; i < 4; i++) g_voices[i].ttl = 0; g_last_mode = 0; SDL_UnlockAudioDevice(g_audio_dev); return; }
    if (mode != g_last_mode) { g_bgm_tick = 0; g_last_mode = mode; }
    int tempo = (mode == 2) ? 7 : 9;
    if ((g_bgm_tick % tempo) == 0) {
        int step = (g_bgm_tick / tempo) & 63;
        const int8_t *bass = (mode == 2) ? BOSS_BASS : EXPLORE_BASS;
        const int8_t *lead = (mode == 2) ? BOSS_LEAD : EXPLORE_LEAD;
        const uint8_t *drum = (mode == 2) ? BOSS_DRUM : EXPLORE_DRUM;
        int8_t bn = bass[step]; g_voices[0].ttl = (bn >= 0) ? 2800 : 0;
        if (bn >= 0) { g_voices[0].freq = note_hz(bn, 2); g_voices[0].vol = 0.20f; g_voices[0].wave = 2; }
        int8_t ln = lead[step]; g_voices[1].ttl = (ln >= 0) ? 2600 : 0;
        if (ln >= 0) { g_voices[1].freq = note_hz(ln, 3); g_voices[1].vol = 0.16f; g_voices[1].wave = 1; }
        const int8_t *arp = (mode == 2) ? BOSS_ARP : EXPLORE_ARP;
        int8_t an = arp[step];
        g_voices[2].freq = note_hz(an, 4); g_voices[2].vol = 0.08f; g_voices[2].wave = 0; g_voices[2].ttl = 1800;
        uint8_t dr = drum[step & 15];
        g_voices[3].wave = (dr == 1) ? 2 : 3;
        g_voices[3].freq = (dr == 1) ? 70.0f : 320.0f;
        g_voices[3].vol  = (dr == 1) ? 0.22f : (dr == 2 ? 0.16f : 0.07f);
        g_voices[3].ttl  = (dr == 3) ? 600 : 1400;
    }
    g_bgm_tick++;
    SDL_UnlockAudioDevice(g_audio_dev);
}

typedef struct {
    Game     *g;
    uint16_t  prev;
    uint64_t  freq;
    uint64_t  last_tick;
    double    accum;
} LoopCtx;

#ifdef __EMSCRIPTEN__
static Game *g_web_game = NULL;
static int   g_web_audio_unlocked = 0;

EMSCRIPTEN_KEEPALIVE void web_on_saves_ready(void) {
    if (g_web_game && g_web_game->screen == GS_TITLE) {
        save_refresh_slots(g_web_game);
    }
}

EMSCRIPTEN_KEEPALIVE void web_set_weapon(int wpn_id) {
    if (g_web_game) {
        game_test_set_weapon(g_web_game, wpn_id);
    }
}

EMSCRIPTEN_KEEPALIVE void web_spawn_enemy(int enemy_id) {
    if (g_web_game) {
        game_test_spawn_enemy(g_web_game, enemy_id);
    }
}

static void web_init_idbfs(Game *g) {
    g_web_game = g;
    save_set_path("/saves/soulfist.sav");
    EM_ASM({
        try {
            FS.mkdir('/saves');
        } catch (e) {}
        try {
            FS.mount(IDBFS, {}, '/saves');
            FS.syncfs(true, function (err) {
                if (!err && typeof Module !== 'undefined' && Module._web_on_saves_ready) {
                    Module._web_on_saves_ready();
                }
            });
        } catch (e) {}
    });
}

static void web_sync_idbfs(void) {
    EM_ASM({
        try {
            FS.syncfs(false, function (err) {});
        } catch (e) {}
    });
}

static void main_loop_step(void *arg) {
    LoopCtx *ctx = (LoopCtx *)arg;
    uint64_t now = SDL_GetPerformanceCounter();
    double dt = (double)(now - ctx->last_tick) / (double)ctx->freq;
    ctx->last_tick = now;
    if (dt > 0.1) dt = 0.1;
    if (dt < 0.0) dt = 0.0;
    ctx->accum += dt;

    const double step_sec = 1.0 / 60.0;
    int steps = 0;
    int did_step = 0;
    while (ctx->accum >= step_sec && steps < 4) {
        uint16_t inp = input_poll();
        if (!g_web_audio_unlocked && inp != 0 && g_audio_dev) {
            SDL_PauseAudioDevice(g_audio_dev, 0);
            g_web_audio_unlocked = 1;
        }
        game_update(ctx->g, inp, ctx->prev);
        ctx->prev = inp;
        ctx->accum -= step_sec;
        steps++;
        did_step = 1;
    }
    if (did_step) {
        static int sync_tick = 0;
        game_render(ctx->g);
        fb_flip();
        if (++sync_tick >= 180) {
            sync_tick = 0;
            web_sync_idbfs();
        }
    }
}
#endif

int main(int argc, char **argv) {
    Game g;
    fb_init();
#ifdef __EMSCRIPTEN__
    web_init_idbfs(&g);
#endif
    int start_test = 0;
#ifdef __EMSCRIPTEN__
    start_test = EM_ASM_INT({
        if (window.SOULFIST_TEST_ARENA) return window.SOULFIST_TEST_ARENA | 0;
        if (typeof location !== 'undefined') {
            var p = location.pathname || '';
            var s = location.search || '';
            if (p.indexOf('test_weapon.html') >= 0 || s.indexOf('test=2') >= 0) return 2;
            if (p.indexOf('test_enemy.html') >= 0 || s.indexOf('test=3') >= 0) return 3;
            if (p.indexOf('test_1v1.html') >= 0 || s.indexOf('test=1') >= 0) return 1;
        }
        return 0;
    });
#else
    for (int i = 1; i < argc; i++) {
        if (strcmp(argv[i], "--test") == 0) start_test = 1;
        else if (strcmp(argv[i], "--test-weapon") == 0) start_test = 2;
        else if (strcmp(argv[i], "--test-enemy") == 0) start_test = 3;
    }
#endif
    (void)argc; (void)argv;
    if (start_test == 2) game_start_test_weapon_arena(&g);
    else if (start_test == 3) game_start_test_enemy_arena(&g);
    else if (start_test == 1) game_start_test_arena(&g);
    else game_init(&g);
    input_init();
    sound_init();
#ifdef __EMSCRIPTEN__
    static LoopCtx ctx;
    ctx.g = &g;
    ctx.prev = 0;
    ctx.freq = SDL_GetPerformanceFrequency();
    ctx.last_tick = SDL_GetPerformanceCounter();
    ctx.accum = 0.0;
    emscripten_set_main_loop_arg(main_loop_step, &ctx, 0, 1);
    return 0;
#else
    uint16_t prev = 0;
    uint64_t freq = SDL_GetPerformanceFrequency();
    uint64_t step = freq / 60; /* Exact 60 Hz fixed-step pacing! */
    uint64_t next_tick = SDL_GetPerformanceCounter();
    while (!g_quit) {
        uint16_t inp = input_poll();
        if ((inp & IN_ESC) && !(prev & IN_ESC) && g.screen == GS_TITLE && !g.menu_confirm) break;
        game_update(&g, inp, prev);
        game_render(&g);
        fb_flip();
        prev = inp;
        next_tick += step;
        uint64_t now = SDL_GetPerformanceCounter();
        if (next_tick > now) {
            uint32_t ms = (uint32_t)(((next_tick - now) * 1000) / freq);
            if (ms > 0) SDL_Delay(ms);
        } else {
            next_tick = now;
        }
    }
    sound_shutdown();
    input_shutdown();
    fb_shutdown();
    return 0;
#endif
}
