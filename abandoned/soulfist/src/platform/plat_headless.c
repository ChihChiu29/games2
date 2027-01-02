#include "soulfist.h"

static uint16_t g_virt_inp = 0;

void plat_vga_init(void) {}
void plat_vga_upload_palette(const uint8_t pal[256][3]) { (void)pal; }
void plat_vga_flip(void) {}
void plat_vga_shutdown(void) {}

void input_init(void) { input_buf_reset(); g_virt_inp = 0; }
void input_shutdown(void) {}
uint16_t input_poll(void) { return g_virt_inp; }
void input_set_virtual(uint16_t mask) { g_virt_inp = mask; }

void sound_init(void) {}
void sound_shutdown(void) {}
void sound_play(SfxId id) { (void)id; }
void sound_tick(int mode) { (void)mode; }
