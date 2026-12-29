#!/usr/bin/env python3
"""
Pack authentic 1990 Game Boy Double Dragon 4-shade mint-teal pixel art into
soulfist/src/core/assets_data.h and soulfist/src/core/assets_data.c.

Exact 4-shade palette indices (matching soulfist.h):
  0 = SH_TRANSP
  1 = SH_INK  (#071820)
  2 = SH_TEAL (#336856)
  3 = SH_MINT (#88C170)
  4 = SH_PALE (#E1F8D0)
"""
import glob
import json
import os
from collections import deque
from PIL import Image

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
REPO_ROOT = os.path.dirname(ROOT)
SRC_DIR = os.path.join(REPO_ROOT, "ddrage", "assets_src")
LOCAL_SRC_DIR = os.path.join(ROOT, "assets_src")
OUT_H = os.path.join(ROOT, "src", "core", "assets_data.h")
OUT_C = os.path.join(ROOT, "src", "core", "assets_data.c")

INTRO_W = 296
INTRO_H = 124

CHAR_TO_SH = {
    '.': 0,   # Transparent
    'K': 1,   # Ink Outline / SH_INK
    'T': 2,   # Legacy SH_TEAL
    'D': 2,   # Outfit Dark
    'B': 3,   # Outfit Mid
    'L': 4,   # Outfit Light
    'S': 5,   # Skin Shadow
    's': 6,   # Skin Mid/Lit
    'H': 7,   # Hair/Boots
    'W': 8,   # Weapon/Steel Dark
    'M': 3,   # Legacy SH_MINT (for 4-color sprites; 16c uses parse_ascii_16)
    'P': 4,   # Legacy SH_PALE (for 4-color sprites; 16c uses parse_ascii_16)
    'R': 11,  # Accent Crimson Dark
    'r': 12,  # Accent Crimson Bright
    'O': 13,  # Leather/Wood
    'G': 14,  # Gold/VFX Outer
    'Y': 15,  # VFX Bright Core
}

CHAR_TO_16 = {
    '.': 0, 'K': 1, 'D': 2, 'B': 3, 'L': 4, 'S': 5, 's': 6, 'H': 7,
    'W': 8, 'M': 9, 'P': 10, 'R': 11, 'r': 12, 'O': 13, 'G': 14, 'Y': 15,
    'T': 3,
}

def parse_ascii(rows):
    h = len(rows)
    w = len(rows[0])
    is_16c = any(ch in "DBLSsHWRrOGY" for r in rows for ch in r)
    lut = CHAR_TO_16 if is_16c else CHAR_TO_SH
    out = []
    for r in rows:
        assert len(r) == w, f"Row width mismatch: {len(r)} != {w}"
        for ch in r:
            out.append(lut[ch])
    return (w, h, out)

# 1:1 Hand-crafted 4-shade Game Boy pixel-art sprites (ZERO primitive rectangles!)
HAND_SPRITES = {
    # 2-frame Crescent Chi Wave (facing RIGHT, 20x22)
    "WAVE_0": parse_ascii([
        "......KKKKK.........",
        "....KKTMMPPK........",
        ".....KKTMPPPK.......",
        ".......KTMPPPK......",
        "....KK..KTMPPPK.....",
        "....KMK..KTMPPPK....",
        ".....KK...KTMPPPK...",
        "..KK.......KTMPPPK..",
        "..KMK......KTMPPPK..",
        "...KK.......KTMPPPK.",
        ".....KK.....KTMPPPK.",
        ".....KMK....KTMPPPK.",
        "...KK.......KTMPPPK.",
        "..KMK......KTMPPPK..",
        "..KK.......KTMPPPK..",
        ".....KK...KTMPPPK...",
        "....KMK..KTMPPPK....",
        "....KK..KTMPPPK.....",
        ".......KTMPPPK......",
        ".....KKTMPPPK.......",
        "....KKTMMPPK........",
        "......KKKKK.........",
    ]),
    "WAVE_1": parse_ascii([
        ".......KKKKK........",
        ".....KKTMMPPK.......",
        "......KKTMPPPK......",
        "..KK....KTMPPPK.....",
        "..KMK....KTMPPPK....",
        "...KK.....KTMPPPK...",
        "......KK...KTMPPPK..",
        "......KMK..KTMPPPK..",
        ".KK....KK..KTMPPPK..",
        ".KMK........KTMPPPK.",
        "..KK........KTMPPPK.",
        "..KK........KTMPPPK.",
        ".KMK........KTMPPPK.",
        ".KK....KK..KTMPPPK..",
        "......KMK..KTMPPPK..",
        "......KK...KTMPPPK..",
        "...KK.....KTMPPPK...",
        "..KMK....KTMPPPK....",
        "..KK....KTMPPPK.....",
        "......KKTMPPPK......",
        ".....KKTMMPPK.......",
        ".......KKKKK........",
    ]),
    "SLASH_ARC": parse_ascii([
        "..KKKK........",
        ".KPPPKK.......",
        "..KKPPMK......",
        "....KPPMK.....",
        ".....KPPMK....",
        "......KPPMK...",
        ".......KPPMK..",
        "........KPPMK.",
        "........KPPMK.",
        ".........KPPMK",
        ".........KPPMK",
        ".........KPPMK",
        ".........KPPMK",
        "........KPPMK.",
        "........KPPMK.",
        ".......KPPMK..",
        "......KPPMK...",
        ".....KPPMK....",
        "....KPPMK.....",
        "..KKPPMK......",
        ".KPPPKK.......",
        "..KKKK........",
    ]),
    "SHOCKWAVE": parse_ascii([
        "......KKKKKK......",
        "....KKMPPPPMKK....",
        "...KMPPPPPPPMMK...",
        "..KMPPPMMMMPPMTK..",
        ".KMPPMMTTTTMPPMTK.",
        "KMPPMTTKKKKTTMPMTK",
        "KMMMTKK....KKTMMTK",
        "KTTKK........KKTTK",
        "KKK............KKK",
    ]),
    # 10 Crisp 4-Shade Weapons (matching GB Double Dragon pixel density!)
    "WPN_DAO": parse_ascii([
        "..........KKKK..",
        "........KKPPPMK.",
        ".......KPPPMMTK.",
        "......KPPPMTK...",
        ".....KPPPMTK....",
        "....KPPPMTK.....",
        "...KPPPMTK......",
        "..KKKMTK........",
        ".KTTKK..........",
        "KTTK............",
        "KKK.............",
    ]),
    "WPN_KATANA": parse_ascii([
        ".............KKK",
        "............KPPK",
        "...........KPPMK",
        "..........KPPMK.",
        ".........KPPMK..",
        "........KPPMK...",
        ".......KPPMK....",
        "......KPPMK.....",
        ".....KPPMK......",
        "....KKKMK.......",
        "...KTTKK........",
        "..KTTK..........",
        ".KTTK...........",
        ".KKK............",
    ]),
    "WPN_STAFF": parse_ascii([
        "..............KK",
        ".............KPK",
        "............KPMK",
        "...........KPMK.",
        "..........KPMK..",
        ".........KPMK...",
        "........KPMK....",
        ".......KPMK.....",
        "......KPMK......",
        ".....KPMK.......",
        "....KPMK........",
        "...KPMK.........",
        "..KPMK..........",
        ".KPMK...........",
        "KPMK............",
        "KKK.............",
    ]),
    "WPN_HALBERD": parse_ascii([
        "...........KKKK.",
        "..........KPPPMK",
        ".........KPPPMTK",
        "........KPPKMMTK",
        ".......KPMK.KKK.",
        "......KPMK......",
        ".....KPMK.......",
        "....KPMK........",
        "...KPMK.........",
        "..KPMK..........",
        ".KPMK...........",
        "KPMK............",
        "KKK.............",
    ]),
    "WPN_WHIP": parse_ascii([
        "........KKKKKK..",
        "......KKMMMPPPK.",
        ".....KMMKK..KKPK",
        "....KMK......KK.",
        "....KMK.........",
        ".....KMMKK......",
        ".......KKMMK....",
        ".........KMK....",
        ".......KKMK.....",
        "....KKTTKK......",
        "...KTTKK........",
        "..KTTK..........",
        "..KKK...........",
    ]),
    "WPN_CLAWS": parse_ascii([
        "......KKKK......",
        ".....KPPPK.KKKK.",
        "....KPPMKKKPPPK.",
        "...KPMKK..KPPMK.",
        "..KTTKK..KPMKK..",
        ".KTTTTKKKTTKK...",
        "KTTMMTTTTTTK....",
        "KTTTTTTTTKK.....",
        ".KKKKKKKK.......",
    ]),
    "WPN_HAMMER": parse_ascii([
        ".......KKKKKK...",
        "......KPPPMMMK..",
        ".....KPPPMMTTTK.",
        ".....KPMMMTTTTK.",
        "......KMMTTTTK..",
        ".....KPMKKKKK...",
        "....KPMK........",
        "...KPMK.........",
        "..KPMK..........",
        ".KPMK...........",
        "KPMK............",
        "KKK.............",
    ]),
    "WPN_SAI": parse_ascii([
        "..........KKK...",
        ".........KPPK...",
        "........KPPMK...",
        ".....KKKPPMK....",
        "....KPPKMMK.....",
        "....KKKMMK.KKK..",
        "......KMK.KPPK..",
        ".....KTTKKMMK...",
        "....KTTKKK......",
        "...KTTK.........",
        "...KKK..........",
    ]),
    "WPN_BOMB": parse_ascii([
        ".......KKP...",
        "......KPPM...",
        ".....KKK.....",
        "...KKTTTKK...",
        "..KTTPPTTTK..",
        ".KTTPPTTTTTK.",
        ".KTTPMTTTTTK.",
        ".KTTTTTTTTTK.",
        "..KTTTTTTTK..",
        "...KKKKKKK...",
    ]),
    "WPN_SHIELD": parse_ascii([
        "..KKKKKKKK..",
        ".KPPPPPPPPK.",
        "KPPPMMMMPPPK",
        "KPPMTTTTMPPK",
        "KPPMTPPTMPPK",
        "KPPMTPPTMPPK",
        "KPPMTTTTMPPK",
        "KPPPMMMMPPPK",
        ".KPPMMMMPPK.",
        "..KPPMMPPK..",
        "...KPPPPK...",
        "....KKKK....",
    ]),
    "WPN_CLAYMORE": parse_ascii([
        "..............KKKK",
        ".............KPPPK",
        "............KPPMMK",
        "...........KPPMMK.",
        "..........KPPMMK..",
        ".........KPPMMK...",
        "........KPPMMK....",
        ".......KPPMMK.....",
        "......KPPMMK......",
        "...KKKPPMMK.......",
        "...KTTPMMK........",
        "....KKTTKK........",
        "...KTTK.KK........",
        "..KTTK............",
        ".KTTK.............",
        ".KKK..............",
    ]),
    "WPN_ESTOC": parse_ascii([
        ".............KKK",
        "............KPPK",
        "...........KPPK.",
        "..........KPPK..",
        ".........KPPK...",
        "........KPPK....",
        ".......KPPK.....",
        "....KKKPPK......",
        "...KTTKPK.......",
        "..KTTKTK........",
        ".KTTKKK.........",
        "KTTK............",
        "KKK.............",
    ]),
    "WPN_TWINBLADE": parse_ascii([
        ".............KKKK.",
        "............KPPPMK",
        "...........KPPMTK.",
        "..........KPPMTK..",
        ".........KPPMTK...",
        "........KKPMKK....",
        ".......KTTKK......",
        "......KTTK........",
        ".....KKTTK........",
        "....KKMPKK........",
        "...KTMPPK.........",
        "..KTMPPK..........",
        ".KTMPPK...........",
        "KTMPPK............",
        "KKKK..............",
    ]),
    "WPN_GREAT_AXE": parse_ascii([
        ".......KKKKKK....",
        ".....KKPPPPPPMK..",
        "....KPPMMMMMMMTK.",
        "....KPPMMMTTTTTTK",
        ".....KPMMTTTTTTTK",
        "......KKKTTTTTTK.",
        ".......KPMKKKKK..",
        "......KPMK.......",
        ".....KPMK........",
        "....KPMK.........",
        "...KPMK..........",
        "..KPMK...........",
        ".KPMK............",
        "KPMK.............",
        "KKK..............",
    ]),
    "WPN_CHAKRAM": parse_ascii([
        "...KKKKKKK...",
        "..KPPPPPPPK..",
        ".KPPPMMMPPPK.",
        "KPPMKKKKKMPPK",
        "KPPK.....KPPK",
        "KPMK.....KMPK",
        "KPMK.....KMPK",
        "KPMK.....KMPK",
        "KPPK.....KPPK",
        "KPPMKKKKKMPPK",
        ".KPPPMMMPPPK.",
        "..KPPPPPPPK..",
        "...KKKKKKK...",
    ]),
    # Soul Shrine Brazier (24x22) + 2-frame Flame (14x14)
    "SHRINE_BASE": parse_ascii([
        "KKKKKKKKKKKKKKKKKKKKKKKK",
        "KPPPPPPPPPPPPPPPPPPPPPPK",
        "KPMMMMMMMMMMMMMMMMMMMMPK",
        ".KTTTTTTTTTTTTTTTTTTTTK.",
        "..KKKKKKKKKKKKKKKKKKKK..",
        "....KPPPPPMMMMMMTTTTK...",
        "....KPMMMKPPKKTTKTTTK...",
        "....KPMMMKTTKKPPKTTTK...",
        "....KPMMMKKKKKKKKTTTK...",
        "....KPMMMMMMMMMMTTTTK...",
        "....KTTTTTTTTTTTTTTTK...",
        "...KKKKKKKKKKKKKKKKKK...",
        "..KPPPPPPPPPPPPPPPPPPK..",
        ".KPMMMMMMMMMMMMMMMMMMPK.",
        "KPMMMMMMTTTTTTTTMMMMMMPK",
        "KTTTTTTTTTTTTTTTTTTTTTTK",
        "KKKKKKKKKKKKKKKKKKKKKKKK",
    ]),
    "SHRINE_FLAME0": parse_ascii([
        "......KK......",
        ".....KPPK.....",
        "....KPPPK.....",
        "....KPMPPK....",
        "...KPPMPPK....",
        "..KPPPMMPPK...",
        "..KPMMPPPPK...",
        ".KPPMPPPPPPK..",
        ".KPMMPPPPMMK..",
        ".KTMMMPPMMTK..",
        "..KTTMMMMTK...",
        "...KKKKKKK....",
    ]),
    "SHRINE_FLAME1": parse_ascii([
        ".......KK.....",
        "......KPPK....",
        ".....KPPPK....",
        "....KPPMPK....",
        "...KPPMPPK....",
        "...KPMMPPPK...",
        "..KPPMPPPPK...",
        ".KPMMPPPPPPK..",
        ".KPPMPPPPMMK..",
        ".KTMMMPPMMTK..",
        "..KTTMMMMTK...",
        "...KKKKKKK....",
    ]),
    "LANTERN": parse_ascii([
        "....KKKK....",
        "...KTTTTK...",
        "..KKKKKKKK..",
        ".KPPMPPPMPK.",
        ".KPMMPPPMPK.",
        ".KPPMPPPMPK.",
        ".KPMMPPPMPK.",
        ".KPPMPPPMPK.",
        "..KKKKKKKK..",
        "...KMMMMK...",
        "....KKKK....",
    ]),
    "DROP_SCROLL": parse_ascii([
        "..KKKKKKKKKK..",
        ".KPPPPPPPPPPK.",
        "KPPTTTTTTTTPPK",
        ".KKPPPPPPPPKK.",
        "..KPPKKKKPPK..",
        "..KPPPPPPPPK..",
        "..KPPKKKKPPK..",
        "..KPPPPPPPPK..",
        ".KKPPPPPPPPKK.",
        "KPPTTTTTTTTPPK",
        ".KPPPPPPPPPPK.",
        "..KKKKKKKKKK..",
    ]),
    "DROP_RELIC": parse_ascii([
        "....KKKKKKKK....",
        "..KKPPPPPPPPKK..",
        ".KPPTTTTTTTTPPK.",
        "KPPTTPPPPPPTTPPK",
        "KPPTPPKKKKPPTPPK",
        "KPPTPKPPPPKPTPPK",
        "KPPTPKPMMPKPTPPK",
        "KPPTPPKKKKPPTPPK",
        "KPPTTPPPPPPTTPPK",
        ".KPPTTTTTTTTPPK.",
        "..KKPPPPPPPPKK..",
        "....KKKKKKKK....",
    ]),
    # Modular 4-shade Headgear Overlays (drawn crisply atop enemies for 24+ unique silhouettes!)
    "HAT_STRAW": parse_ascii([
        "........KKKKKK........",
        ".....KKKPPPPPPMKK.....",
        "..KKKPPPPPMMMMMMMKKK..",
        "KKPPPPPMMMMMMMMMMTTTKK",
        "KTTTTTTKKKKKKKKTTTTTTK",
        ".KKKKKK........KKKKKK.",
    ]),
    "HAT_HELM": parse_ascii([
        "....KKKKKK....",
        "..KKPPPMMMKK..",
        ".KPPPMMMMMTTK.",
        "KPPTTTTTTTTTTK",
        "KTKKKTTTTKKKTK",
        "KK..KKKKKK..KK",
    ]),
    "HAT_HOOD": parse_ascii([
        "....KKKKKK....",
        "..KKTTTTTTKK..",
        ".KTTMMMMTTTTK.",
        "KTTKKKKKKKKTTK",
        "KTKK......KKTK",
        "KK..........KK",
    ]),
    "HAT_CROWN": parse_ascii([
        "K...KK...K",
        "KP.KPPK.PK",
        "KPKPPPPKPK",
        "KPPPPPPPPK",
        "KMMMMMMMMK",
        "KKKKKKKKKK",
    ]),
    # Showcase Weapon: ODACHI (Great Warblade) — 5 crisp poses per weapon_design.md!
    # WPOSE_HOLD: Diagonal over-shoulder / ready stance (grip near bottom-left: x=4, y=20, tip: x=22, y=2)
    "WPN_ODACHI_HOLD": parse_ascii([
        ".....................KKK",
        "....................KPPK",
        "...................KPPMK",
        "..................KPPMK.",
        ".................KPPMK..",
        "................KPPMK...",
        "...............KPPMK....",
        "..............KPPMK.....",
        ".............KPPMK......",
        "............KPPMK.......",
        "...........KPPMK........",
        "..........KPPMK.........",
        ".........KPPMK..........",
        "........KPPMK...........",
        ".......KPPMK............",
        "......KPPMK.............",
        ".....KKKKKK.............",
        ".....KTTTTK.............",
        "....KTTKKK..............",
        "...KTTK.................",
        "..KTTK..................",
        ".KTTK...................",
        "KTTK....................",
        "KKK.....................",
    ]),
    # WPOSE_WINDUP: Cocked back behind shoulder (grip near bottom-right: x=17, y=16, tip: x=2, y=2)
    "WPN_ODACHI_WINDUP": parse_ascii([
        "KKK...................",
        "KPPK..................",
        ".KPPMK................",
        "..KPPMK...............",
        "...KPPMK..............",
        "....KPPMK.............",
        ".....KPPMK............",
        "......KPPMK...........",
        ".......KPPMK..........",
        "........KPPMK.........",
        ".........KPPMK........",
        "..........KPPMK.......",
        "...........KPPMK......",
        "............KKKKKK....",
        "............KTTTTK....",
        ".............KKKTTK...",
        "................KTTK..",
        ".................KTTK.",
        "..................KTTK",
        "...................KKK",
    ]),
    # WPOSE_STRIKE_H: Long horizontal extended warblade (grip: x=4, y=4, tip: x=30, y=3)
    "WPN_ODACHI_STRIKE_H": parse_ascii([
        "......KKKKKKKKKKKKKKKKKKKKKKKK..",
        ".....KPPPPPPPPPPPPPPPPPPPPPPPPKK",
        "KKKKKKMMMMMMMMMMMMMMMMMMMMMMMMMK",
        "KTTTTKTTTTTTTTTTTTTTTTTTTTTTKKK.",
        "KKKKKKKKKKKKKKKKKKKKKKKKKKKK....",
    ]),
    # WPOSE_STRIKE_V: Steep downward overhead cleave (grip: x=4, y=4, tip: x=22, y=22)
    "WPN_ODACHI_STRIKE_V": parse_ascii([
        "KKK.....................",
        "KTTK....................",
        ".KTTK...................",
        "..KTTK..................",
        "...KTTKKK...............",
        "....KTTTTK..............",
        "....KKKKKK..............",
        "......KPPMK.............",
        ".......KPPMK............",
        "........KPPMK...........",
        ".........KPPMK..........",
        "..........KPPMK.........",
        "...........KPPMK........",
        "............KPPMK.......",
        ".............KPPMK......",
        "..............KPPMK.....",
        "...............KPPMK....",
        "................KPPMK...",
        ".................KPPMK..",
        "..................KPPMK.",
        "...................KPPMK",
        "....................KPPK",
        ".....................KKK",
    ]),
    # WPOSE_FOLLOW: Settled low across front hip (grip: x=4, y=3, tip: x=22, y=13)
    "WPN_ODACHI_FOLLOW": parse_ascii([
        "KKK....................",
        "KTTK...................",
        ".KTTKKK................",
        "..KTTTTK...............",
        "..KKKKKKK..............",
        ".....KPPPMKK...........",
        ".......KPPPMKK.........",
        ".........KPPPMKK.......",
        "...........KPPPMKK.....",
        ".............KPPPMKK...",
        "...............KPPPMKK.",
        ".................KPPPMK",
        "...................KPPK",
        "....................KKK",
    ]),
    # 6 Canonical 24x28 Hero Combat & Skill Poses (per design/poses.md §7)
    # HERO_COIL: Head (9,6,6,6), Lead Hand (6,17), Rear Socket (6,18)/(5,19), Feet y=27
    "HERO_COIL": parse_ascii([
        "........................",
        "........................",
        "........................",
        "........................",
        "........................",
        "........................",
        ".........KKKKKK.........",
        "....KKKK.KKKKKK.........",
        "...KPPPKKKTTTTKK........",
        "....KKKKKKMMPPPK........",
        ".........KMPPMPK........",
        ".........KKKKKK.........",
        "........KKTTTTKK........",
        ".......KTTTMMTTKK.......",
        ".....KKTTMMMMMTTK.......",
        "....KMMKTTMMTTTTKK......",
        "...KPPPKTTTMMKKPPPK.....",
        "...KPMPKTTMMK.KPPK......",
        "....KKKKTTTTKK.KK.......",
        ".....KKTTTTTTK..........",
        "......KKTTKKTTK.........",
        "......KTTK..KTTK........",
        ".....KTTK....KTTK.......",
        ".....KTTK....KTTK.......",
        "....KTTK......KTTK......",
        "....KTTK......KTTK......",
        "....KMMK......KMMK......",
        "....KKKK......KKKK......",
    ]),
    # HERO_DASH: Head (13,7,6,6), Headband x=3..12, Lead Hand (15,17), Rear (6,18)/(4,19), Feet y=27
    "HERO_DASH": parse_ascii([
        "........................",
        "........................",
        "........................",
        "........................",
        "........................",
        "........................",
        "........................",
        ".............KKKKKK.....",
        "...KKKKKKKKKKKTTTTK.....",
        "..KPPPPPPPPPPKKMPPPK....",
        "...KKKKKKKKKKKMPPMMK....",
        ".............KMPPPPK....",
        ".............KKKKKK.....",
        "..........KKKKTTTKK.....",
        "........KKTTTTMMTTK.....",
        "......KKTTTTMMMMTTKK....",
        ".....KTTTMMTTMMKKPPPK...",
        "....KMMKTTTMMKMPPPPK....",
        "...KPPPKTTTTTKKKKKK.....",
        "...KMMKTTTTTTTTK........",
        "....KKKKTTKKKTTK........",
        "......KTTK...KTTK.......",
        ".....KTTK.....KTTK......",
        "....KTTK.......KTTK.....",
        "...KTTK.........KTTK....",
        "...KTTK.........KTTK....",
        "..KMMK...........KMMK...",
        "..KKKK...........KKKK...",
    ]),
    # HERO_SLAM: Head (11,9,6,6), Lead Hand (16,21), Rear (6,19)/(5,20), Feet y=27
    "HERO_SLAM": parse_ascii([
        "........................",
        "........................",
        "........................",
        "........................",
        "........................",
        "........................",
        "........................",
        "........................",
        "........................",
        "...........KKKKKK.......",
        "....KKKKKK..KKKKKK......",
        "...KPPPPPKKKTTTTKK......",
        "....KKKKKKKKMMPPPK......",
        "...........KMPPMPK......",
        "...........KKKKKK.......",
        "........KKKKTTTTKK......",
        "......KKTTTTMMMMTTK.....",
        ".....KTTTTTMMMMMMTK.....",
        "....KMMKTTTTMMTTMTK.....",
        "...KPPPKTTTTTKKMMTK.....",
        "...KMMKTTTTTTKKPPPK.....",
        "....KKKKTTKTTKMPPPK.....",
        "......KTTK.KTTKKKK......",
        ".....KTTK...KTTK........",
        "....KTTK.....KTTK.......",
        "...KTTK......KTTK.......",
        "...KMMK......KMMK.......",
        "...KKKK......KKKK.......",
    ]),
    # HERO_SPIN: Head (9,4,6,6), Leg x=14..22 y=18, Lead Hand (16,16), Rear (8,16)/(6,17), Foot y=27
    "HERO_SPIN": parse_ascii([
        "........................",
        "........................",
        "........................",
        "........................",
        ".........KKKKKK.........",
        "...KKKKKK.KKKKKK........",
        "..KPPPPPKKKTTTTK........",
        "...KKKKKKKKMMPPPK.......",
        ".........KMPPPMPK.......",
        ".........KKKKKKK........",
        "........KKTTTTKK........",
        ".......KTTTMMTTKK.......",
        "......KTTTMMMMTTKK......",
        ".....KTTTTMMMMTTTKK.....",
        "....KMMKTTTMMTTTMMTK....",
        "...KPPPKTTMMMMKPPPK.....",
        "...KMMKTTTMMMMKPPPK.....",
        "....KKKKTTTTTTTKKKK.....",
        ".......KTTTTTTTTKKKKKK..",
        ".......KTTTTKTTTTTTTTPK.",
        ".......KTTTK.KKKKKKKKKK.",
        ".......KTTK.............",
        ".......KTTK.............",
        ".......KTTK.............",
        ".......KTTK.............",
        ".......KTTK.............",
        ".......KMMK.............",
        ".......KKKK.............",
    ]),
    # HERO_SWEEP: Head (6,14,6,6) y>=14, Lead Hand (15,23), Rear (6,22)/(4,23), Slide y=25..27
    "HERO_SWEEP": parse_ascii([
        "........................",
        "........................",
        "........................",
        "........................",
        "........................",
        "........................",
        "........................",
        "........................",
        "........................",
        "........................",
        "........................",
        "........................",
        "........................",
        "........................",
        "......KKKKKK............",
        ".KKKKKKKKTTKK...........",
        "KPPPPPPKKTTTMK..........",
        ".KKKKKKKMPPPPK..........",
        "......KMPPPMPK..........",
        "......KKKKKKK...........",
        ".....KKTTTTKKK..........",
        "....KTTTMMMMTTKK........",
        "...KTTTMMMMMMTTKK.......",
        "..KMMKTTTTMMTKPPPK......",
        "..KPPKTTTTTTTTKKKK......",
        "...KKKTTTTTTKKKKKKKKKKK.",
        "...KKKMMMMTTTTTTTTTTMPPK",
        "...KKKKKKKKKKKKKKKKKKKKK",
    ]),
    # HERO_RECOVER: Head (10,5,6,6), Lead Hand (13,20), Rear (7,18)/(6,19), Feet y=27
    "HERO_RECOVER": parse_ascii([
        "........................",
        "........................",
        "........................",
        "........................",
        "........................",
        "..........KKKKKK........",
        "....KKKKK.KKKKKK........",
        "...KPPPPKKKTTTTK........",
        "....KKKKKKMMPPPK........",
        ".........KMPPMPK........",
        ".........KKKKKKK........",
        "........KKTTTTKK........",
        ".......KTTTMMTTKK.......",
        "......KTTTMMMMTTK.......",
        ".....KTTTTMMMMTTTK......",
        "....KMMKTTTMMTTMTK......",
        "...KPPPKTTTTMMKMTK......",
        "....KKKKTTTTKKMTK.......",
        ".....KKTTTTKKMMTK.......",
        "......KTTTTKPPPK........",
        "......KTTKKKMPPK........",
        ".....KTTK..KKKK.........",
        ".....KTTK..KTTK.........",
        "....KTTK....KTTK........",
        "....KTTK....KTTK........",
        "....KTTK....KTTK........",
        "....KMMK....KMMK........",
        "....KKKK....KKKK........",
    ]),
}

def is_magenta(r, g, b):
    return (r > 155 and b > 155 and g < 125 and (min(r, b) - g) > 55 and abs(r - b) < 42)

def extract_cell_rgba(sheet_img, col, row, cols=4, rows=2, target_h=38, max_w=54, crop_head_portrait=False):
    sw, sh = sheet_img.size
    cw, ch = sw // cols, sh // rows
    pad = 4
    cell = sheet_img.crop((col * cw + pad, row * ch + pad, (col + 1) * cw - pad, (row + 1) * ch - pad)).convert("RGB")
    w, h = cell.size
    px = list(cell.getdata())
    alpha = [255] * (w * h)

    q = deque()
    for x in range(w):
        for y in (0, h - 1):
            idx = y * w + x
            if is_magenta(*px[idx]):
                alpha[idx] = 0
                q.append((x, y))
    for y in range(h):
        for x in (0, w - 1):
            idx = y * w + x
            if alpha[idx] and is_magenta(*px[idx]):
                alpha[idx] = 0
                q.append((x, y))
    while q:
        cx, cy = q.popleft()
        for dx, dy in ((-1, 0), (1, 0), (0, -1), (0, 1)):
            nx, ny = cx + dx, cy + dy
            if 0 <= nx < w and 0 <= ny < h:
                nidx = ny * w + nx
                if alpha[nidx] and is_magenta(*px[nidx]):
                    alpha[nidx] = 0
                    q.append((nx, ny))

    for i, (r, g, b) in enumerate(px):
        if alpha[i] and r > 235 and b > 235 and g < 35 and abs(r - b) < 18:
            alpha[i] = 0

    px_mut = list(px)
    to_erase, to_ink = [], []
    for y in range(h):
        row_off = y * w
        for x in range(w):
            idx = row_off + x
            if alpha[idx] == 0:
                continue
            if ((x > 0 and alpha[idx - 1] == 0) or
                (x + 1 < w and alpha[idx + 1] == 0) or
                (y > 0 and alpha[idx - w] == 0) or
                (y + 1 < h and alpha[idx + w] == 0)):
                r, g, b = px_mut[idx]
                if (min(r, b) - g) > 45 and abs(r - b) < 35:
                    if r > 170 and b > 170 and g < 95:
                        to_erase.append(idx)
                    elif r < 110 and b < 110:
                        to_ink.append(idx)
    for idx in to_erase:
        alpha[idx] = 0
    for idx in to_ink:
        px_mut[idx] = (7, 24, 32)

    xs = [i % w for i, a in enumerate(alpha) if a > 0]
    ys = [i // w for i, a in enumerate(alpha) if a > 0]
    if not xs:
        raise RuntimeError(f"Empty sprite cell ({col},{row})")
    x0, x1, y0, y1 = min(xs), max(xs), min(ys), max(ys)

    rgba_im = Image.new("RGBA", (w, h))
    rgba_im.putdata([(r, g, b, a) for (r, g, b), a in zip(px_mut, alpha)])
    crop_im = rgba_im.crop((x0, y0, x1 + 1, y1 + 1))

    if crop_head_portrait:
        cw2, ch2 = crop_im.size
        side = int(ch2 * 0.46)
        hx0 = max(0, (cw2 - side) // 2 + 2)
        hy0 = 0
        head = crop_im.crop((hx0, hy0, min(cw2, hx0 + side), min(ch2, hy0 + side)))
        bg = Image.new("RGBA", head.size, (7, 24, 32, 255))
        bg.alpha_composite(head)
        return bg.resize((20, 20), Image.Resampling.NEAREST)

    cw2, ch2 = crop_im.size
    scale = target_h / float(ch2)
    new_w = max(4, int(round(cw2 * scale)))
    new_h = target_h
    if new_w > max_w:
        scale = max_w / float(cw2)
        new_w = max_w
        new_h = max(4, int(round(ch2 * scale)))

    resized = crop_im.resize((new_w, new_h), Image.Resampling.NEAREST)
    rdata = list(resized.getdata())
    clean = [(0, 0, 0, 0) if a < 128 else (r, g, b, 255) for (r, g, b, a) in rdata]
    resized.putdata(clean)
    return resized

def quantize_4shade_rgba(im_rgba, add_ink_outline=True):
    """Map RGBA sprite to exact 1990 GB Double Dragon 4-shade indices (0=transp, 1..4=SH_INK..SH_PALE)."""
    w, h = im_rgba.size
    data = list(im_rgba.getdata())
    out = [0] * (w * h)
    for i, (r, g, b, a) in enumerate(data):
        if a < 128:
            out[i] = 0
        else:
            lum = 0.299 * r + 0.587 * g + 0.114 * b
            if lum < 64:
                out[i] = 1   # SH_INK
            elif lum < 124:
                out[i] = 2   # SH_TEAL
            elif lum < 182:
                out[i] = 3   # SH_MINT
            else:
                out[i] = 4   # SH_PALE

    # Ensure crisp 1990 GB 1px SH_INK outer silhouette on every opaque sprite!
    if add_ink_outline:
        padded_w, padded_h = w + 2, h + 2
        res = [0] * (padded_w * padded_h)
        for y in range(h):
            for x in range(w):
                res[(y + 1) * padded_w + (x + 1)] = out[y * w + x]
        outline_pts = []
        for y in range(padded_h):
            for x in range(padded_w):
                if res[y * padded_w + x] != 0:
                    continue
                for dx, dy in ((-1, 0), (1, 0), (0, -1), (0, 1)):
                    nx, ny = x + dx, y + dy
                    if 0 <= nx < padded_w and 0 <= ny < padded_h:
                        nv = res[ny * padded_w + nx]
                        if nv >= 2:  # Only outline non-ink boundary pixels
                            outline_pts.append((x, y))
                            break
        for x, y in outline_pts:
            res[y * padded_w + x] = 1  # SH_INK
        return (padded_w, padded_h, res)

    return (w, h, out)

def quantize_4shade_rgb(im_rgb):
    """Quantize opaque RGB image (e.g. Title screen) to 4-shade GB mint-teal (1..4)."""
    w, h = im_rgb.size
    data = list(im_rgb.getdata())
    out = [1] * (w * h)
    for y in range(h):
        for x in range(w):
            r, g, b = data[y * w + x]
            lum = 0.299 * r + 0.587 * g + 0.114 * b
            # Subtle 2x2 Bayer ordered dither for classic 1990 GB title art!
            bayer = ((x & 1) * 2 + (y & 1) * 3) & 3
            lum += (bayer - 1.5) * 9.0
            if lum < 64:
                out[y * w + x] = 1
            elif lum < 126:
                out[y * w + x] = 2
            elif lum < 188:
                out[y * w + x] = 3
            else:
                out[y * w + x] = 4
    return out

def main():
    billy_sh = Image.open(os.path.join(SRC_DIR, "billy_sheet_raw.jpg")).convert("RGB")
    enemy_sh = Image.open(os.path.join(SRC_DIR, "enemies_sheet_raw.jpg")).convert("RGB")
    title_im = Image.open(os.path.join(SRC_DIR, "title_raw.jpg")).convert("RGB")

    # Fit title art to 320x200
    tw, th = title_im.size
    target_ratio = 320.0 / 200.0
    if (tw / float(th)) > target_ratio:
        new_tw = int(round(th * target_ratio))
        left = (tw - new_tw) // 2
        title_crop = title_im.crop((left, 0, left + new_tw, th))
    else:
        title_crop = title_im
    title_320 = title_crop.resize((320, 200), Image.Resampling.NEAREST)
    # Paint clean 4-shade GB sky across the full top band (y=0..76) with zero stair-step cut
    # and solid deep ink over the bottom menu strip (y=150..199).
    tpx = title_320.load()
    for y in range(0, 77):
        lum = 88 if y < 4 else (88 + int(((y - 4) / 73.0) * 102))
        for x in range(0, 320):
            tpx[x, y] = (lum, lum, lum)
    for y in range(150, 200):
        for x in range(0, 320):
            tpx[x, y] = (7, 24, 32)
    title_idx = quantize_4shade_rgb(title_320)

    # Pack 4 widescreen NES cinema intro panels (296x124) in 4-shade indexed palette!
    def pack_cinema_panel(path, w=INTRO_W, h=INTRO_H):
        im = Image.open(path).convert("RGB")
        iw, ih = im.size
        target_ratio = w / float(h)
        if (iw / float(ih)) > target_ratio:
            nw = int(round(ih * target_ratio))
            left = (iw - nw) // 2
            im = im.crop((left, 0, left + nw, ih))
        else:
            nh = int(round(iw / target_ratio))
            top = (ih - nh) // 2
            im = im.crop((0, top, iw, top + nh))
        im = im.resize((w, h), Image.Resampling.LANCZOS)
        # Preserve crisp dark pixel outlines & high-contrast 4-shade GB tones
        data = list(im.getdata())
        lums = [0.299 * r + 0.587 * g + 0.114 * b for (r, g, b) in data]
        # Auto-stretch luminance softly (2nd..98th percentile) so all 4 shades pop cleanly
        sl = sorted(lums)
        lo = sl[int(len(sl) * 0.02)]
        hi = sl[int(len(sl) * 0.98)]
        span = max(1.0, hi - lo)
        out = [1] * (w * h)
        for y in range(h):
            for x in range(w):
                lum = (lums[y * w + x] - lo) * 255.0 / span
                bayer = ((x & 1) * 2 + (y & 1) * 3) & 3
                lum += (bayer - 1.5) * 7.0
                if lum < 58:
                    out[y * w + x] = 1
                elif lum < 124:
                    out[y * w + x] = 2
                elif lum < 192:
                    out[y * w + x] = 3
                else:
                    out[y * w + x] = 4
        return out

    intro_files = ["intro_0.jpg", "intro_1.jpg", "intro_2.jpg", "intro_map.jpg"]
    intro_panels = [pack_cinema_panel(os.path.join(LOCAL_SRC_DIR, fn)) for fn in intro_files]

    def make_down_sprite(im_rgba, thickness_scale=0.72):
        rot = im_rgba.transpose(Image.Transpose.ROTATE_90)
        rw, rh = rot.size
        nh = max(16, int(round(rh * thickness_scale)))
        return rot.resize((rw, nh), Image.Resampling.NEAREST)

    raw_sprs = {}
    raw_sprs["HERO_IDLE"]     = extract_cell_rgba(billy_sh, 0, 0, target_h=38, max_w=42)
    raw_sprs["HERO_WALK"]     = extract_cell_rgba(billy_sh, 1, 0, target_h=38, max_w=42)
    raw_sprs["HERO_PUNCH"]    = extract_cell_rgba(billy_sh, 2, 0, target_h=38, max_w=50)
    raw_sprs["HERO_KICK"]     = extract_cell_rgba(billy_sh, 3, 0, target_h=38, max_w=52)
    raw_sprs["HERO_JUMPKICK"] = extract_cell_rgba(billy_sh, 0, 1, target_h=36, max_w=52)
    raw_sprs["HERO_BLITZ"]    = extract_cell_rgba(billy_sh, 1, 1, target_h=38, max_w=54)
    raw_sprs["HERO_UPPERCUT"] = extract_cell_rgba(billy_sh, 2, 1, target_h=44, max_w=42)
    raw_sprs["HERO_HURT"]     = extract_cell_rgba(billy_sh, 3, 1, target_h=38, max_w=44)
    raw_sprs["HERO_DOWN"]     = make_down_sprite(raw_sprs["HERO_HURT"], 0.72)
    raw_sprs["HERO_PORTRAIT"] = extract_cell_rgba(billy_sh, 0, 0, crop_head_portrait=True)

    raw_sprs["WILLIAMS_IDLE"] = extract_cell_rgba(enemy_sh, 0, 0, target_h=38, max_w=40)
    raw_sprs["WILLIAMS_ATK"]  = extract_cell_rgba(enemy_sh, 0, 1, target_h=38, max_w=50)
    raw_sprs["WILLIAMS_DOWN"] = make_down_sprite(raw_sprs["WILLIAMS_IDLE"], 0.75)

    raw_sprs["ROPER_IDLE"]    = extract_cell_rgba(enemy_sh, 1, 0, target_h=39, max_w=42)
    raw_sprs["ROPER_ATK"]     = extract_cell_rgba(enemy_sh, 1, 1, target_h=39, max_w=52)
    raw_sprs["ROPER_DOWN"]    = make_down_sprite(raw_sprs["ROPER_IDLE"], 0.75)

    raw_sprs["LINDA_IDLE"]    = extract_cell_rgba(enemy_sh, 2, 0, target_h=36, max_w=38)
    raw_sprs["LINDA_ATK"]     = extract_cell_rgba(enemy_sh, 2, 1, target_h=36, max_w=50)
    raw_sprs["LINDA_DOWN"]    = make_down_sprite(raw_sprs["LINDA_IDLE"], 0.75)

    raw_sprs["ABOBO_IDLE"]    = extract_cell_rgba(enemy_sh, 3, 0, target_h=46, max_w=50)
    raw_sprs["ABOBO_ATK"]     = extract_cell_rgba(enemy_sh, 3, 1, target_h=48, max_w=52)
    raw_sprs["ABOBO_DOWN"]    = make_down_sprite(raw_sprs["ABOBO_IDLE"], 0.72)

    # Showcase Enemy: IRON RONIN — Full 7-pose silhouette set per enemy_design.md!
    def shear_pose(im_rgba, top_dx, mid_dx, bot_dx, squish_y=0):
        w, h = im_rgba.size
        pad = 8
        nw = w + pad * 2
        nh = h
        out = Image.new("RGBA", (nw, nh), (0, 0, 0, 0))
        sp = im_rgba.load()
        dp = out.load()
        for y in range(h):
            t = y / float(max(1, h - 1))
            if t < 0.35:
                dx = top_dx
            elif t < 0.70:
                dx = mid_dx
            else:
                dx = bot_dx
            dy = int(round(squish_y * (1.0 - t)))
            ny = y + dy
            if 0 <= ny < nh:
                for x in range(w):
                    px = sp[x, y]
                    if px[3] > 0:
                        nx = x + pad + dx
                        if 0 <= nx < nw:
                            dp[nx, ny] = px
        bbox = out.getbbox()
        return out.crop(bbox) if bbox else out

    ronin_base = raw_sprs["WILLIAMS_IDLE"]
    raw_sprs["RONIN_IDLE"]    = ronin_base
    raw_sprs["RONIN_WALK"]    = shear_pose(ronin_base, 1, 1, -1, 0)
    raw_sprs["RONIN_WINDUP"]  = shear_pose(ronin_base, -4, -3, 1, 1)    # Coiled back telegraph!
    raw_sprs["RONIN_ATK"]     = raw_sprs["WILLIAMS_ATK"]
    raw_sprs["RONIN_HURT_HI"] = shear_pose(ronin_base, -6, -3, 0, 0)    # Head snapped back!
    raw_sprs["RONIN_HURT_LO"] = shear_pose(ronin_base, 4, 2, -1, 5)     # Doubled over clutching gut!
    raw_sprs["RONIN_DOWN"]    = make_down_sprite(ronin_base, 0.74)

    spr_idx = {}
    for name, im in raw_sprs.items():
        add_out = (name != "HERO_PORTRAIT")
        spr_idx[name] = quantize_4shade_rgba(im, add_ink_outline=add_out)

    for name, tup in HAND_SPRITES.items():
        spr_idx[name] = tup

    # Auto-discover baked 40px skill/weapon-family animations from assets_src/anims/*.json
    anims_dir = os.path.join(LOCAL_SRC_DIR, "anims")
    if os.path.isdir(anims_dir):
        for anim_path in sorted(glob.glob(os.path.join(anims_dir, "*.json"))):
            with open(anim_path, "r", encoding="utf-8") as af:
                adata = json.load(af)
            anim_id = adata.get("anim_id", os.path.splitext(os.path.basename(anim_path))[0])
            for fidx, fr in enumerate(adata.get("frames", [])):
                sid = fr.get("sprite_id") or f"ANIM_{anim_id.upper()}_F{fidx}"
                spr_idx[sid] = parse_ascii(fr["rows"])

    spr_names = list(spr_idx.keys())
    with open(OUT_H, "w") as f:
        f.write("#ifndef SOULFIST_ASSETS_DATA_H\n#define SOULFIST_ASSETS_DATA_H\n\n")
        f.write("#include <stdint.h>\n\n")
        f.write("typedef enum {\n")
        for i, name in enumerate(spr_names):
            f.write(f"    SPR_{name} = {i},\n")
        f.write(f"    SPR_COUNT = {len(spr_names)}\n")
        f.write("} SpriteId;\n\n")
        f.write("typedef struct {\n    int w;\n    int h;\n    const uint8_t *px;\n} SpriteDef;\n\n")
        f.write("#define ASSET_INTRO_W 296\n")
        f.write("#define ASSET_INTRO_H 124\n")
        f.write("#define ASSET_INTRO_COUNT 4\n\n")
        f.write("extern const uint8_t ASSET_TITLE_PX[320 * 200];\n")
        f.write("extern const uint8_t ASSET_INTRO_PX[ASSET_INTRO_COUNT][ASSET_INTRO_W * ASSET_INTRO_H];\n")
        f.write("extern const SpriteDef ASSET_SPRITES[SPR_COUNT];\n\n")
        f.write("#endif /* SOULFIST_ASSETS_DATA_H */\n")

    def write_bytes(f, vals):
        for i in range(0, len(vals), 28):
            f.write("    " + ",".join(str(v) for v in vals[i:i + 28]) + ",\n")

    with open(OUT_C, "w") as f:
        f.write('#include "assets_data.h"\n\n')
        f.write("const uint8_t ASSET_TITLE_PX[320 * 200] = {\n")
        write_bytes(f, title_idx)
        f.write("};\n\n")
        f.write("const uint8_t ASSET_INTRO_PX[ASSET_INTRO_COUNT][ASSET_INTRO_W * ASSET_INTRO_H] = {\n")
        for p in intro_panels:
            f.write("    {\n")
            write_bytes(f, p)
            f.write("    },\n")
        f.write("};\n\n")
        for name in spr_names:
            sw, sh, data = spr_idx[name]
            f.write(f"static const uint8_t SPR_PX_{name}[{sw * sh}] = {{\n")
            write_bytes(f, data)
            f.write("};\n\n")
        f.write("const SpriteDef ASSET_SPRITES[SPR_COUNT] = {\n")
        for name in spr_names:
            sw, sh, _ = spr_idx[name]
            f.write(f"    {{ {sw}, {sh}, SPR_PX_{name} }},\n")
        f.write("};\n")

    print(f"Packed {len(spr_names)} 4-shade GB mint-teal sprites + 320x200 Title art into assets_data.[ch]!")

if __name__ == "__main__":
    main()
