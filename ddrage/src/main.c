#include "ddrage.h"
#include <stdio.h>

#ifndef HEADLESS_TEST

int main(void) {
    Game g;
    game_init(&g);
    vga_init();
    input_init();
    sound_init();

    uint16_t prev = 0;
    while (1) {
        uint16_t inp = input_poll();
        if (inp & IN_ESC) break;
        game_update(&g, inp, prev);
        game_render(&g);
        vga_flip();
        prev = inp;
    }

    sound_shutdown();
    input_shutdown();
    vga_shutdown();
    return 0;
}

#else

/* Headless test runner for automated verification & screenshot rendering */
static void step_frames(Game *g, uint16_t mask, int n, uint16_t *prev) {
    for (int i = 0; i < n; i++) {
        input_set_virtual(mask);
        uint16_t cur = input_poll();
        game_update(g, cur, *prev);
        *prev = cur;
    }
}

int main(int argc, char **argv) {
    const char *out_dir = (argc > 1) ? argv[1] : "/tmp/ddrage_test";
    Game g;
    game_init(&g);
    vga_init();
    input_init();
    uint16_t prev = 0;
    char path[256];

    /* 1. Title screen */
    game_render(&g);
    snprintf(path, sizeof(path), "%s/01_title.ppm", out_dir);
    vga_save_ppm(path);

    /* 2. Start game & wait for free starter 3-TV perk drop */
    step_frames(&g, IN_START, 2, &prev);
    step_frames(&g, 0, 50, &prev);
    game_render(&g);
    snprintf(path, sizeof(path), "%s/02_starter_tvs.ppm", out_dir);
    vga_save_ppm(path);

    /* 3. Walk to center TV and smash it to pick a perk! */
    step_frames(&g, IN_RIGHT, 38, &prev);
    step_frames(&g, IN_ATK, 2, &prev);
    step_frames(&g, 0, 20, &prev);
    int total_perks = 0;
    for (int i = 0; i < PERK_COUNT; i++) total_perks += g.perks[i];
    printf("After smashing starter TV: perks=%d (banner=%s)\n", total_perks, g.banner_text);

    /* 4. Test all 3 FREE directional specials (verify zero HP lost!) */
    int hp_before = g.player.hp;
    /* 4a. Blitz: Right -> Right + Atk */
    step_frames(&g, IN_RIGHT, 2, &prev);
    step_frames(&g, 0, 2, &prev);
    step_frames(&g, IN_RIGHT | IN_ATK, 2, &prev);
    int saw_blitz = (g.player.state == ST_BLITZ);
    step_frames(&g, 0, 30, &prev);

    /* 4b. Uppercut: Down -> Up + Atk */
    step_frames(&g, IN_DOWN, 3, &prev);
    step_frames(&g, IN_UP | IN_ATK, 2, &prev);
    int saw_up = (g.player.state == ST_UPPERCUT);
    step_frames(&g, 0, 45, &prev);

    /* 4c. Dragon Wave: Down -> Right + Atk */
    step_frames(&g, IN_DOWN, 3, &prev);
    step_frames(&g, IN_RIGHT | IN_ATK, 2, &prev);
    int saw_wave = (g.player.state == ST_WAVE);
    step_frames(&g, 0, 12, &prev);
    game_render(&g);
    snprintf(path, sizeof(path), "%s/03_wave_special.ppm", out_dir);
    vga_save_ppm(path);
    step_frames(&g, 0, 25, &prev);

    int hp_after = g.player.hp;
    printf("Specials: blitz=%d uppercut=%d wave=%d hp_before=%d hp_after=%d\n",
           saw_blitz, saw_up, saw_wave, hp_before, hp_after);

    /* 5. Walk right to trigger Wave 1 brawl and capture combat screenshot */
    step_frames(&g, IN_RIGHT, 85, &prev);
    step_frames(&g, 0, 25, &prev);
    game_render(&g);
    snprintf(path, sizeof(path), "%s/04_wave1_brawl.ppm", out_dir);
    vga_save_ppm(path);

    if (total_perks < 1 || !saw_blitz || !saw_up || !saw_wave || hp_after != hp_before) {
        fprintf(stderr, "FAILED assertions!\n");
        return 1;
    }
    printf("ALL HEADLESS TESTS PASSED!\n");
    return 0;
}
#endif
