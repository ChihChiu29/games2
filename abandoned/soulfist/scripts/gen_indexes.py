#!/usr/bin/env python3
"""Generate JSON index files for weapons, enemies, and skills from C sources."""
import json
import os
import re

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
DATA_C = os.path.join(ROOT, "src", "core", "data.c")
SOULFIST_H = os.path.join(ROOT, "src", "core", "soulfist.h")
OUT_DIR = os.path.join(ROOT, "data")


def parse_enum(text, enum_name):
    m = re.search(rf"typedef\s+enum\s*\{{([^{{}}]*)\}}\s*{enum_name}\s*;", text, re.S)
    if not m:
        return []
    body = re.sub(r"/\*.*?\*/", "", m.group(1), flags=re.S)
    items = []
    for line in body.splitlines():
        line = line.strip()
        if not line:
            continue
        name = line.split(",")[0].split("=")[0].strip()
        if name and not name.endswith("_COUNT"):
            items.append(name)
    return items


def parse_string_array(text, var_name):
    m = re.search(rf"const\s+char\s*\*{var_name}\s*\[[^\]]*\]\s*=\s*\{{(.*?)\}}\s*;", text, re.S)
    if not m:
        return []
    return re.findall(r'"([^"]*)"', m.group(1))


def parse_int_array(text, var_name):
    m = re.search(rf"const\s+int\s+{var_name}\s*\[[^\]]*\]\s*=\s*\{{(.*?)\}}\s*;", text, re.S)
    if not m:
        return []
    return [int(x) for x in re.findall(r"-?\d+", m.group(1))]


def parse_enemy_defs(text, var_name):
    m = re.search(rf"const\s+EnemyDef\s+{var_name}\s*\[[^\]]*\]\s*=\s*\{{(.*?)\}}\s*;", text, re.S)
    if not m:
        return []
    body = re.sub(r"/\*.*?\*/", "", m.group(1), flags=re.S)
    pattern = re.compile(
        r'\{\s*"([^"]+)"\s*,\s*(\d+)\s*,\s*(\d+)\s*,\s*(\w+)\s*,\s*(\w+)\s*,\s*(\w+)\s*,'
        r'\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)\s*,\s*([\d.]+)f?\s*\}'
    )
    out = []
    for idx, gm in enumerate(pattern.finditer(body)):
        out.append({
            "id": idx,
            "name": gm.group(1),
            "chassis": int(gm.group(2)),
            "headgear": int(gm.group(3)),
            "weapon": gm.group(4),
            "ai": gm.group(5),
            "skill": gm.group(6),
            "hp": int(gm.group(7)),
            "poise": int(gm.group(8)),
            "dmg": int(gm.group(9)),
            "souls": int(gm.group(10)),
            "speed": float(gm.group(11)),
        })
    return out


WEAPON_SPECS = {
    "WPN_NONE": {
        "family": "FAM_UNARMED",
        "r1": ["unarmed_jab_1", "unarmed_cross_2", "unarmed_uppercut"],
        "r2": "unarmed_kick_shove",
        "air": "unarmed_air_kick",
        "l2": "unarmed_l2_perseverance",
        "mod": {"startup": 75, "active": 85, "lock": 70, "cancel": 140, "vx": 110, "hitstop": 3},
    },
    "WPN_CLAWS": {
        "family": "FAM_UNARMED",
        "r1": ["unarmed_jab_1", "unarmed_cross_2", "unarmed_claw_flurry"],
        "r2": "unarmed_claw_xrend",
        "air": "unarmed_air_kick",
        "l2": "unarmed_l2_feral_flurry",
        "mod": {"startup": 45, "active": 65, "lock": 45, "cancel": 175, "vx": 165, "hitstop": 1},
    },
    "WPN_LONGSWORD": {
        "family": "FAM_1H_BLADE",
        "r1": ["1h_slash_1", "1h_slash_2", "1h_overhead_kd"],
        "r2": "1h_step_thrust",
        "air": "1h_air_slash",
        "l2": "1h_l2_square_off",
        "mod": {"startup": 100, "active": 100, "lock": 100, "cancel": 100, "vx": 100, "hitstop": 5},
    },
    "WPN_KATANA": {
        "family": "FAM_1H_BLADE",
        "r1": ["1h_slash_1", "1h_slash_2", "1h_pierce_push"],
        "r2": "1h_draw_chop",
        "air": "1h_air_slash",
        "l2": "1h_l2_unsheathe",
        "mod": {"startup": 55, "active": 65, "lock": 50, "cancel": 155, "vx": 185, "hitstop": 3},
    },
    "WPN_ODACHI": {
        "family": "FAM_1H_BLADE",
        "r1": ["1h_slash_1", "1h_slash_2", "1h_heavy_cleave"],
        "r2": "1h_draw_chop",
        "air": "1h_air_slash",
        "l2": "1h_l2_dragon_sever",
        "mod": {"startup": 210, "active": 60, "lock": 195, "cancel": 70, "vx": 135, "hitstop": 9},
    },
    "WPN_ESTOC": {
        "family": "FAM_1H_BLADE",
        "r1": ["1h_slash_1", "1h_slash_2", "1h_pierce_push"],
        "r2": "1h_step_thrust",
        "air": "1h_air_slash",
        "l2": "1h_l2_repeating_thrust",
        "mod": {"startup": 40, "active": 60, "lock": 40, "cancel": 175, "vx": 190, "hitstop": 1},
    },
    "WPN_CLAYMORE": {
        "family": "FAM_2H_HEAVY",
        "r1": ["2h_wide_sweep_1", "2h_backhand_2", "2h_overhead_crush"],
        "r2": "2h_skewer_thrust",
        "air": "2h_air_plunge",
        "l2": "2h_l2_lions_claw",
        "mod": {"startup": 180, "active": 65, "lock": 170, "cancel": 75, "vx": 145, "hitstop": 9},
    },
    "WPN_GREAT_AXE": {
        "family": "FAM_2H_HEAVY",
        "r1": ["2h_wide_sweep_1", "2h_overhead_crush"],
        "r2": "2h_hook_crack",
        "air": "2h_air_plunge",
        "l2": "2h_l2_warcry_guillotine",
        "mod": {"startup": 240, "active": 55, "lock": 225, "cancel": 60, "vx": 90, "hitstop": 12},
    },
    "WPN_WAR_HAMMER": {
        "family": "FAM_2H_HEAVY",
        "r1": ["2h_wide_sweep_1", "2h_backhand_2", "2h_overhead_crush"],
        "r2": "2h_seismic_pancake",
        "air": "2h_air_plunge",
        "l2": "2h_l2_earthshaker",
        "mod": {"startup": 300, "active": 50, "lock": 280, "cancel": 55, "vx": 55, "hitstop": 15},
    },
    "WPN_IRON_BO": {
        "family": "FAM_POLEARM",
        "r1": ["pole_poke_1", "pole_shaft_2", "pole_spin_finish"],
        "r2": "pole_whirlwind_360",
        "air": "pole_air_dive",
        "l2": "pole_l2_vault_slam",
        "mod": {"startup": 95, "active": 95, "lock": 95, "cancel": 115, "vx": 110, "hitstop": 4},
    },
    "WPN_HALBERD": {
        "family": "FAM_POLEARM",
        "r1": ["pole_poke_1", "pole_shaft_2", "pole_spin_finish"],
        "r2": "pole_wide_cleave",
        "air": "pole_air_dive",
        "l2": "pole_l2_phantom_glaive",
        "mod": {"startup": 200, "active": 65, "lock": 185, "cancel": 70, "vx": 100, "hitstop": 9},
    },
    "WPN_TWINBLADE": {
        "family": "FAM_POLEARM",
        "r1": ["pole_poke_1", "pole_spin_finish", "pole_spin_finish"],
        "r2": "pole_corkscrew",
        "air": "pole_air_dive",
        "l2": "pole_l2_tornado",
        "mod": {"startup": 50, "active": 75, "lock": 50, "cancel": 165, "vx": 155, "hitstop": 2},
    },
    "WPN_WHIP": {
        "family": "FAM_FLEXIBLE",
        "r1": ["flex_lash_1", "flex_snap_2", "flex_yank_pull"],
        "r2": "flex_overhead_snap",
        "air": "flex_air_lash",
        "l2": "flex_l2_chain_storm",
        "mod": {"startup": 135, "active": 85, "lock": 130, "cancel": 90, "vx": 75, "hitstop": 6},
    },
    "WPN_CHAKRAM": {
        "family": "FAM_FLEXIBLE",
        "r1": ["flex_lash_1", "flex_snap_2", "flex_yank_pull"],
        "r2": "flex_boomerang",
        "air": "flex_air_lash",
        "l2": "flex_l2_orbit_rings",
        "mod": {"startup": 50, "active": 70, "lock": 50, "cancel": 160, "vx": 150, "hitstop": 2},
    },
    "WPN_GOURD": {
        "family": "FAM_FLEXIBLE",
        "r1": ["flex_bomb_lob"],
        "r2": "flex_bomb_roll",
        "air": "flex_air_lash",
        "l2": "flex_l2_chaos_storm",
        "mod": {"startup": 190, "active": 90, "lock": 180, "cancel": 75, "vx": 60, "hitstop": 8},
    },
    "WPN_SHIELD": {
        "family": "FAM_SHIELD",
        "r1": ["shd_bash_1", "shd_rim_upper_2"],
        "r2": "shd_charge",
        "air": "shd_air_drop",
        "l2": "shd_l2_shield_crash",
        "mod": {"startup": 110, "active": 90, "lock": 105, "cancel": 105, "vx": 140, "hitstop": 7},
    },
}


def main():
    with open(SOULFIST_H, "r", encoding="utf-8") as f:
        h_text = f.read()
    with open(DATA_C, "r", encoding="utf-8") as f:
        c_text = f.read()

    os.makedirs(OUT_DIR, exist_ok=True)

    wpn_enums = parse_enum(h_text, "WeaponClass")
    wpn_names = parse_string_array(c_text, "WPN_NAMES")
    wpn_dmg = parse_int_array(c_text, "WPN_BASE_DMG")
    wpn_dur = parse_int_array(c_text, "WPN_BASE_DUR")
    weapons = []
    for i, name in enumerate(wpn_names):
        w_enum = wpn_enums[i] if i < len(wpn_enums) else f"WPN_{i}"
        entry = {
            "id": i,
            "enum": w_enum,
            "name": name,
            "base_dmg": wpn_dmg[i] if i < len(wpn_dmg) else 0,
            "base_dur": wpn_dur[i] if i < len(wpn_dur) else 0,
        }
        if w_enum in WEAPON_SPECS:
            entry.update(WEAPON_SPECS[w_enum])
        weapons.append(entry)

    enemies = parse_enemy_defs(c_text, "ENEMY_DEFS")
    bosses = parse_enemy_defs(c_text, "BOSS_DEFS")

    sk_enums = parse_enum(h_text, "SkillId")
    sk_names = parse_string_array(c_text, "SKILL_NAMES")
    skills = []
    for i, name in enumerate(sk_names):
        skills.append({
            "id": i,
            "enum": sk_enums[i] if i < len(sk_enums) else f"SK_{i}",
            "name": name,
        })

    for fname, payload in [
        ("weapons_index.json", {"count": len(weapons), "weapons": weapons}),
        ("enemies_index.json", {"count": len(enemies), "boss_count": len(bosses), "enemies": enemies, "bosses": bosses}),
        ("skills_index.json", {"count": len(skills), "skills": skills}),
    ]:
        out_path = os.path.join(OUT_DIR, fname)
        with open(out_path, "w", encoding="utf-8") as f:
            json.dump(payload, f, indent=2)
            f.write("\n")
        print(f"Wrote {out_path} ({payload['count']} entries)")


if __name__ == "__main__":
    main()
