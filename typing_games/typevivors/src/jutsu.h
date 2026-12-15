#ifndef JUTSU_H
#define JUTSU_H

#include "game.h"

/* Initialize Itachi Uchiha's fixed 3 starting typing skills */
void jutsu_init_itachi(Game *g);

/* Roll a randomized discoverable subweapon (unique trigger guaranteed in run) */
bool jutsu_roll_random_subweapon(Game *g, OwnedJutsu *out);

/* Upgrade an existing owned jutsu by 1 level */
void jutsu_level_up(OwnedJutsu *j);

/* Build 3 level-up draft choices */
void jutsu_build_draft(Game *g);

/* Apply chosen draft index (0..draft_count-1) */
void jutsu_apply_draft(Game *g, int idx);

#endif
