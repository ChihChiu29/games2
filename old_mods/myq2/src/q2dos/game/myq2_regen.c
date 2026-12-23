/*
 * myq2_regen.c - Slow HP/Ammo Regen + Single Player Randomizer for Classic Quake 2 (baseq2)
 */

#include <time.h>
#include "g_local.h"

cvar_t *myq2_hpregen;
cvar_t *myq2_ammoregen;
cvar_t *myq2_sp_random;

static float classic_next_hp_time = 0.0f;
static float classic_next_ammo_time = 0.0f;
static unsigned int sp_rng_state = 0x2468ACE1u;

enum {
	SP_TWIST_CLASSIC = 0,
	SP_TWIST_VAMPIRE,
	SP_TWIST_LOW_GRAV,
	SP_TWIST_BONUS_WEAPON,
	SP_TWIST_OVERCHARGED,
	SP_TWIST_COUNT
};

static const char *sp_twist_names[SP_TWIST_COUNT] = {
	"Randomized Loot & Strogg",
	"Vampire (+8 HP / Kill)",
	"Low Gravity",
	"Bonus Starting Weapon",
	"Overcharged (125 Max HP)"
};

static int sp_active_twist = SP_TWIST_CLASSIC;
static qboolean sp_announced_level = false;

static unsigned int MYQ2_SPRand(void)
{
	sp_rng_state = sp_rng_state * 1664525u + 1013904223u;
	return (sp_rng_state >> 8);
}

static void MYQ2_SPSeedRng(void)
{
	unsigned int seed = (unsigned int)time(NULL);
	seed ^= (unsigned int)rand();
	seed ^= (unsigned int)(level.framenum * 2654435761u);
	if (seed == 0)
		seed = 0xDEADBEEFu;
	sp_rng_state ^= seed;
	(void)MYQ2_SPRand();
	(void)MYQ2_SPRand();
}

void MYQ2_ClassicInit(void)
{
	myq2_hpregen   = gi.cvar("myq2_hpregen", "1", CVAR_ARCHIVE);
	myq2_ammoregen = gi.cvar("myq2_ammoregen", "1", CVAR_ARCHIVE);
	myq2_sp_random = gi.cvar("myq2_sp_random", "1", CVAR_ARCHIVE);
	classic_next_hp_time = 0.0f;
	classic_next_ammo_time = 0.0f;
	MYQ2_SPSeedRng();
}

void MYQ2_SPOnLevelSpawn(void)
{
	MYQ2_SPSeedRng();
	sp_announced_level = false;
	sp_active_twist = SP_TWIST_CLASSIC;

	/* Always restore baseline gravity on level load */
	gi.cvar_set("sv_gravity", "800");

	if (!deathmatch->value && myq2_sp_random && myq2_sp_random->value)
	{
		sp_active_twist = (int)(MYQ2_SPRand() % SP_TWIST_COUNT);
		if (sp_active_twist == SP_TWIST_LOW_GRAV)
			gi.cvar_set("sv_gravity", "520");
	}
}

gitem_t *MYQ2_SPMaybeShuffleItem(gitem_t *item)
{
	static const char *sp_weapons[] = {
		"Shotgun",
		"Super Shotgun",
		"Machinegun",
		"Chaingun",
		"Grenade Launcher",
		"Rocket Launcher",
		"HyperBlaster",
		"Railgun"
	};
	static const char *sp_armors[] = {
		"Jacket Armor",
		"Combat Armor",
		"Body Armor",
		"Armor Shard",
		"Power Shield"
	};
	static const char *sp_powerups[] = {
		"Quad Damage",
		"Invulnerability",
		"Adrenaline",
		"Silencer",
		"Bandolier",
		"Ammo Pack"
	};
	gitem_t *rep = NULL;

	if (!item || deathmatch->value || !myq2_sp_random || !myq2_sp_random->value)
		return item;

	/* Never touch mission/key items so progression can never softlock */
	if (item->flags & IT_KEY)
		return item;

	if (item->flags & IT_WEAPON)
	{
		if (item->pickup_name && Q_stricmp(item->pickup_name, "Blaster") != 0)
		{
			if ((MYQ2_SPRand() % 100) < 5)
				rep = FindItem("BFG10K");
			else
				rep = FindItem((char *)sp_weapons[MYQ2_SPRand() % 8]);
		}
	}
	else if (item->flags & IT_ARMOR)
	{
		rep = FindItem((char *)sp_armors[MYQ2_SPRand() % 5]);
	}
	else if (item->flags & IT_POWERUP)
	{
		rep = FindItem((char *)sp_powerups[MYQ2_SPRand() % 6]);
	}

	if (rep)
	{
		PrecacheItem(rep);
		return rep;
	}
	return item;
}

void MYQ2_SPMaybeShuffleMonster(edict_t *ent)
{
	/* Tier 1: Small ground Strogg (all share [-16,-16,-24]..[16,16,32] hull -> never clip walls) */
	static const char *tier1[] = {
		"monster_soldier_light",
		"monster_soldier",
		"monster_soldier_ss",
		"monster_infantry",
		"monster_gunner",
		"monster_berserk",
		"monster_chick",
		"monster_parasite",
		"monster_brain"
	};
	/* Tier 2: Medium ground Strogg ([-32,-32,-24]..[32,32,64]) */
	static const char *tier2[] = {
		"monster_gladiator",
		"monster_medic",
		"monster_mutant"
	};
	/* Tier 3: Flying Strogg */
	static const char *tier3[] = {
		"monster_flyer",
		"monster_hover",
		"monster_floater"
	};
	int i;

	if (!ent || !ent->classname || deathmatch->value || !myq2_sp_random || !myq2_sp_random->value)
		return;

	/* Leave scripted/targetnamed monsters untouched so triggers/cutscenes never break */
	if (ent->targetname)
		return;

	for (i = 0; i < (int)(sizeof(tier1) / sizeof(tier1[0])); i++)
	{
		if (strcmp(ent->classname, tier1[i]) == 0)
		{
			ent->classname = (char *)tier1[MYQ2_SPRand() % (sizeof(tier1) / sizeof(tier1[0]))];
			return;
		}
	}

	for (i = 0; i < (int)(sizeof(tier2) / sizeof(tier2[0])); i++)
	{
		if (strcmp(ent->classname, tier2[i]) == 0)
		{
			ent->classname = (char *)tier2[MYQ2_SPRand() % (sizeof(tier2) / sizeof(tier2[0]))];
			return;
		}
	}

	for (i = 0; i < (int)(sizeof(tier3) / sizeof(tier3[0])); i++)
	{
		if (strcmp(ent->classname, tier3[i]) == 0)
		{
			ent->classname = (char *)tier3[MYQ2_SPRand() % (sizeof(tier3) / sizeof(tier3[0]))];
			return;
		}
	}
}

void MYQ2_SPOnClientBegin(edict_t *ent)
{
	static const struct {
		const char *weapon;
		const char *ammo;
		int count;
	} bonus_weapons[] = {
		{ "Shotgun",          "Shells",   16 },
		{ "Super Shotgun",    "Shells",   16 },
		{ "Machinegun",       "Bullets",  60 },
		{ "Chaingun",         "Bullets",  80 },
		{ "Grenade Launcher", "Grenades", 10 },
		{ "Rocket Launcher",  "Rockets",  10 },
		{ "HyperBlaster",     "Cells",    50 },
		{ "Railgun",          "Slugs",    10 }
	};

	if (!ent || !ent->client || deathmatch->value || !myq2_sp_random || !myq2_sp_random->value)
		return;

	if (sp_announced_level)
		return;
	sp_announced_level = true;

	if (sp_active_twist == SP_TWIST_OVERCHARGED)
	{
		if (ent->client->pers.max_health < 125)
			ent->client->pers.max_health = 125;
		if (ent->health < 125)
			ent->health = 125;
	}
	else if (sp_active_twist == SP_TWIST_BONUS_WEAPON)
	{
		int pick = (int)(MYQ2_SPRand() % (sizeof(bonus_weapons) / sizeof(bonus_weapons[0])));
		gitem_t *w = FindItem((char *)bonus_weapons[pick].weapon);
		gitem_t *a = FindItem((char *)bonus_weapons[pick].ammo);
		if (w)
		{
			if (ent->client->pers.inventory[ITEM_INDEX(w)] < 1)
				ent->client->pers.inventory[ITEM_INDEX(w)] = 1;
			if (a)
				ent->client->pers.inventory[ITEM_INDEX(a)] += bonus_weapons[pick].count;
			ent->client->newweapon = w;
			ChangeWeapon(ent);
		}
	}

	gi.centerprintf(ent,
		"\n====================================\n"
		"MYQ2 SINGLE PLAYER RANDOMIZER\n"
		"Twist: %s\n"
		"====================================\n",
		sp_twist_names[sp_active_twist]);
}

void MYQ2_SPOnMonsterKilled(edict_t *targ, edict_t *attacker)
{
	if (!targ || !attacker || !attacker->client || attacker->health <= 0)
		return;
	if (deathmatch->value || !myq2_sp_random || !myq2_sp_random->value)
		return;

	if (sp_active_twist == SP_TWIST_VAMPIRE)
	{
		int cap = attacker->client->pers.max_health + 25;
		attacker->health += 8;
		if (attacker->health > cap)
			attacker->health = cap;
	}
}

static void MYQ2_ClassicRegenAmmo(edict_t *ent, int mode)
{
	gclient_t *cl = ent->client;
	gitem_t *it;
	int cap_mult = (mode >= 2) ? 60 : 40;
	int i;

	struct {
		const char *weapon1;
		const char *weapon2;
		const char *ammo;
		int step;
		int max_ammo;
	} rules[] = {
		{ "Shotgun",          "Super Shotgun",  "Shells",   2, cl->pers.max_shells   },
		{ "Machinegun",       "Chaingun",       "Bullets",  6, cl->pers.max_bullets  },
		{ "Grenade Launcher", "Grenades",       "Grenades", 1, cl->pers.max_grenades },
		{ "Rocket Launcher",  NULL,             "Rockets",  1, cl->pers.max_rockets  },
		{ "HyperBlaster",     "BFG10K",         "Cells",    4, cl->pers.max_cells    },
		{ "Railgun",          NULL,             "Slugs",    1, cl->pers.max_slugs    }
	};

	for (i = 0; i < (int)(sizeof(rules) / sizeof(rules[0])); i++)
	{
		qboolean owns = false;
		int cap, cur, idx;

		it = FindItem((char *)rules[i].weapon1);
		if (it && cl->pers.inventory[ITEM_INDEX(it)] > 0)
			owns = true;
		if (!owns && rules[i].weapon2)
		{
			it = FindItem((char *)rules[i].weapon2);
			if (it && cl->pers.inventory[ITEM_INDEX(it)] > 0)
				owns = true;
		}
		if (!owns)
			continue;

		it = FindItem((char *)rules[i].ammo);
		if (!it)
			continue;
		idx = ITEM_INDEX(it);
		cap = (rules[i].max_ammo * cap_mult) / 100;
		if (cap < rules[i].step * 4)
			cap = rules[i].step * 4;
		if (cap > rules[i].max_ammo)
			cap = rules[i].max_ammo;

		cur = cl->pers.inventory[idx];
		if (cur < cap)
		{
			cur += rules[i].step;
			if (cur > cap)
				cur = cap;
			cl->pers.inventory[idx] = cur;
		}
	}
}

void MYQ2_ClassicRunFrame(void)
{
	int i;
	edict_t *ent;
	int hp_mode, ammo_mode;

	if (level.intermissiontime)
		return;

	if (level.time < 1.0f)
	{
		classic_next_hp_time = 2.0f;
		classic_next_ammo_time = 3.0f;
		return;
	}

	hp_mode = (int)myq2_hpregen->value;
	if (hp_mode > 0 && level.time >= classic_next_hp_time)
	{
		int gain = (hp_mode >= 2) ? 2 : 1;
		float interval = (hp_mode >= 2) ? 1.0f : 1.5f;
		classic_next_hp_time = level.time + interval;

		for (i = 0; i < maxclients->value; i++)
		{
			ent = g_edicts + 1 + i;
			if (!ent->inuse || !ent->client)
				continue;
			if (ent->deadflag != DEAD_NO || ent->health <= 0)
				continue;
			if (ent->health < ent->client->pers.max_health)
			{
				ent->health += gain;
				if (ent->health > ent->client->pers.max_health)
					ent->health = ent->client->pers.max_health;
			}
		}
	}

	ammo_mode = (int)myq2_ammoregen->value;
	if (ammo_mode > 0 && level.time >= classic_next_ammo_time)
	{
		float interval = (ammo_mode >= 2) ? 1.5f : 3.0f;
		classic_next_ammo_time = level.time + interval;

		for (i = 0; i < maxclients->value; i++)
		{
			ent = g_edicts + 1 + i;
			if (!ent->inuse || !ent->client)
				continue;
			if (ent->deadflag != DEAD_NO || ent->health <= 0)
				continue;
			MYQ2_ClassicRegenAmmo(ent, ammo_mode);
		}
	}
}
