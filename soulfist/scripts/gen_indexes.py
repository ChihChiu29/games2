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
        weapons.append({
            "id": i,
            "enum": wpn_enums[i] if i < len(wpn_enums) else f"WPN_{i}",
            "name": name,
            "base_dmg": wpn_dmg[i] if i < len(wpn_dmg) else 0,
            "base_dur": wpn_dur[i] if i < len(wpn_dur) else 0,
        })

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
