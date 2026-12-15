#include "game.h"
#include "platform.h"
#include <stdlib.h>

int main(void)
{
    static Game game;
    const uint32_t frame_ms = 33; /* ~30 FPS */
    const float dt = 1.0f / 30.0f;

    platform_init();
    game_init(&game, platform_time_ms() ^ 0xA511E9B3U);

    for (;;) {
        uint32_t t0 = platform_time_ms();

        platform_poll_input();
        game_update(&game, dt);
        game_render(&game);

        uint32_t elapsed = platform_time_ms() - t0;
        if (elapsed < frame_ms) {
            platform_sleep_ms(frame_ms - elapsed);
        }
    }

    platform_shutdown();
    return 0;
}
