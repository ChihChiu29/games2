#!/usr/bin/env python3
"""
Slay the Spire (Nintendo Switch, Base 010026300BA4A000 v0 + Update 010026300BA4A800 v524288)
Mod Patcher & SuperXCI Merger.

Patches the Update Program NCA's `main` NSO0 (BuildID C7FF904FC4340565D3DCEA804576F5148282C3DC):
  1. Gold multiplier (default 5x):   AbstractPlayer::gainGold        @ 0x00829848
  2. Starting potion slots (def 5):  AbstractPlayer::<init>          @ 0x00822DA0
  3. Cards drawn per turn (def 6):   AbstractPlayer::initializeClass @ 0x00824DA8
  4. All 11 FTUE tutorial popups disabled on fresh installs, existing saves, and after Reset Tutorials:
       TipTracker::refresh()         @ 11 sites (`and w2, w0, #1` -> `mov w2, #1`)
       TipTracker::reset()           @ 0x0098B0E4 (`ret` -> `b TipTracker::refresh`)
  5. Unlimited flat-price (75g base) Card Removal at Shop:
       Clamps pre-mod saves to 75g on Shop entry (`ShopScreen::init`), preserves Smiling Mask /
       Courier / Membership Card discounts, and auto-flips to SOLD OUT when 0 removable cards remain.
  6. 3x Rest/Smith mix per Rest Site:
       Refreshes SmithOption usability bidirectionally (including Dream Catcher / FastCardObtainEffect),
       defers CampfireUI::reopen while Dream Catcher's CardRewardScreen is open (preventing controller
       focus overlap), prevents Coffee Dripper + 0-upgradable softlocks, prevents Smith-cancel <0.49s
       quick-click race & premature fire audio cutoff on both Rest and Smith, supports early Proceed exit,
       and hides ProceedButton whenever ConfirmButton or option fade-out is active.

Merges Base + Patched Update into a single trimmed SuperXCI (all NCAs converted to
distribution_type=1, CNMT meta NCAs rebuilt with updated SHA-256 hashes & sizes),
then reads back and cryptographically verifies the entire output SuperXCI.
"""

import argparse
import hashlib
import os
import struct
import lz4.block
from cryptography.hazmat.primitives.ciphers import Cipher, algorithms, modes

UPD_BUILD_ID = "C7FF904FC4340565D3DCEA804576F5148282C3DC000000000000000000000000"

GOLD_OFF = 0x00829848
GOLD_ORIG = bytes.fromhex("f403012a")  # mov w20, w1
MULT_INSNS = {
    1: bytes.fromhex("f403012a"),  # mov w20, w1 (1x)
    2: bytes.fromhex("3400010b"),  # add w20, w1, w1 (2x)
    3: bytes.fromhex("3404010b"),  # add w20, w1, w1, lsl #1 (3x)
    5: bytes.fromhex("3408010b"),  # add w20, w1, w1, lsl #2 (5x)
}

POTION_OFF = 0x00822DA0
POTION_ORIG = bytes.fromhex("77008052")  # mov w23, #3

TOP_PANEL_FLOOR_X_OFF = 0x00C74CC4
TOP_PANEL_FLOOR_X_ORIG = bytes.fromhex("6873a852")  # mov w8, #0x439b0000 (310.0f)

DRAW_OFF = 0x00824DA8
DRAW_ORIG = bytes.fromhex("883a40b9")  # ldr w8, [x20, #0x38]

# TipTracker::refresh() & TipTracker::reset() — force all 11 FTUE tutorial flags to true,
# leaving NEOW_SKIP & NEOW_INTRO untouched (works on fresh installs, existing saves, and after Reset Tutorials).
SW_TIP_REFRESH_OFF = 0x00989A20
TIP_RESET_RET_OFF = 0x0098B0E4
TIP_RESET_RET_ORIG = bytes.fromhex("c0035fd6")  # ret -> b TipTracker::refresh
FTUE_TIP_OFFS = [
    0x00989B50,  # NO_FTUE
    0x00989BA4,  # COMBAT_TIP
    0x00989BF8,  # BLOCK_TIP ("BLOCK TIP")
    0x00989C4C,  # POWER_TIP
    0x00989CA0,  # M_POWER_TIP
    0x00989CF4,  # ENERGY_USE_TIP
    0x00989D70,  # SHUFFLE_TIP
    0x00989DE0,  # POTION_TIP
    0x00989E34,  # CARD_REWARD_TIP
    0x00989E88,  # INTENT_TIP
    0x00989EE8,  # RELIC_TIP
]
FTUE_ORIG = bytes.fromhex("02000012")  # and w2, w0, #1
FTUE_TRUE = bytes.fromhex("22008052")  # mov w2, #1

# Unlimited flat-price card removal at Shop (pre-mod save clamp + auto SOLD OUT when 0 removable cards remain)
SHOP_INIT_POT_OFF = 0x00C27DA4
SHOP_INIT_POT_ORIG = bytes.fromhex("5f040094")    # bl #0xc28f20 (ShopScreen::initPotions)
SHOP_INIT_TAIL_OFF = 0x00C27F58
SHOP_INIT_TAIL_ORIG = bytes.fromhex("f44f45a9")   # ldp x20, x19, [sp, #0x50]
SHOP_PURGE_RAMP_OFF = 0x00C29DBC
SHOP_PURGE_RAMP_ORIG = bytes.fromhex("08650011")  # add w8, w8, #0x19
SHOP_PURGE_AVAIL_OFF = 0x00C2A350
SHOP_PURGE_AVAIL_ORIG = bytes.fromhex("1f810139") # strb wzr, [x8, #0x60]

# 3x Rest/Smith mix per Rest Site
CAMPFIRE_CTOR_HOOK_OFF = 0x00AF0010
CAMPFIRE_CTOR_HOOK_ORIG = bytes.fromhex("1f010039")    # strb wzr, [x8]
CAMPFIRE_UI_UPD_HOOK_OFF = 0x00AF13DC
CAMPFIRE_UI_UPD_HOOK_ORIG = bytes.fromhex("e81340fd")  # ldr d8, [sp, #0x20]
CAMPFIRE_SLEEP_CUT_OFF = 0x00C9C58C
CAMPFIRE_SLEEP_CUT_ORIG = bytes.fromhex("20013fd6")    # blr x9 (RestRoom::cutFireSound in CampfireSleepEffect::<init>)
CAMPFIRE_SLEEP_HOOK_OFF = 0x00C9CCD0
CAMPFIRE_SLEEP_HOOK_ORIG = bytes.fromhex("083800b9")   # str w8, [x0, #0x38]
CAMPFIRE_SMITH_HOOK_OFF = 0x00C9E944
CAMPFIRE_SMITH_HOOK_ORIG = bytes.fromhex("083800b9")   # str w8, [x0, #0x38]
CAMPFIRE_SMITH_MARK_OFF = 0x00C9EC34
CAMPFIRE_SMITH_MARK_ORIG = bytes.fromhex("d5feff17")   # b #0xc9e788
CAMPFIRE_SMITH_CONT_OFF = 0x00C9E788
CAMPFIRE_SMITH_CUT_OFF = 0x00C9E948
CAMPFIRE_SMITH_EPI_OFF = 0x00C9E9AC

# Resolved Switch Update `main` NSO VAs & GOT slots
CAMPFIRE_REOPEN_OFF = 0x00AF2D40
SW_SHOP_INIT_POTIONS = 0x00C28F20
SW_SMITH_UPD_USABILITY = 0x00C557E0
SW_PROCEED_HIDE_INST = 0x00C4C870
SW_GET_CURR_ROOM = 0x0088DB80
SW_MOD_IS_ENABLED = 0x009685E0
SW_CG_GET_UPGRADABLE = 0x007B0D70
SW_CG_GET_PURGEABLE = 0x007B0F90
SW_CG_WITHOUT_BOTTLED = 0x007BF260
SW_MIDAS_STR_GOT_VA = 0x04BBD050     # GOT slot holding &Midas_ConstString
SW_PLAYER_GOT_VA = 0x04BC3A10        # GOT slot holding &AbstractDungeon::player
SW_OVERLAY_MENU_GOT_VA = 0x04BC3D08  # GOT slot holding &AbstractDungeon::overlayMenu
SW_IS_SCREEN_UP_GOT_VA = 0x04BC4800  # GOT slot holding &AbstractDungeon::isScreenUp
SW_PURGE_COST_GOT_VA = 0x04BCC438    # GOT slot holding &ShopScreen::purgeCost

# Code cave in trailing .text page slack (0x02c98230..0x02c99000, r_moff == 0x02c99000)
SW_CAVE_INIT_VA = 0x02C98240
SW_CAVE_REFRESH_SMITH_VA = 0x02C98270
SW_CAVE_COMPLETE_VA = 0x02C98430
SW_CAVE_UI_UPD_VA = 0x02C984F0
SW_CAVE_PURGE_DONE_VA = 0x02C98630
SW_CAVE_SMITH_MARK_VA = 0x02C986A0
SW_CAVE_SMITH_DONE_VA = 0x02C986B0
SW_CAVE_SHOP_INIT_POT_VA = 0x02C986E0
SW_CAVE_SHOP_INIT_TAIL_VA = 0x02C98720
SW_CAVE_SLEEP_CUT_VA = 0x02C98750
SW_TEXT_EXT_SIZE = 0x02C98780

# 16-byte state ([+0]=uses_left, [+4]=uses_done, [+8]=pending_reopen, [+12]=last_deck_size) inside mapped .bss slack
# (MOD0 bss_end = 0x0559ec18, NSO .bss end = 0x0559f000 -> bss_sz stays 100% untouched!)
SW_CAMPFIRE_STATE_VA = 0x0559EE00


# ---- ARM64 Mini-Assembler Helpers ----

def encode_movz_w(rd: int, imm16: int) -> bytes:
    assert 0 <= rd <= 30 and 0 <= imm16 <= 0xFFFF
    return struct.pack("<I", 0x52800000 | (imm16 << 5) | rd)


def encode_movn_w(rd: int, imm16: int) -> bytes:
    assert 0 <= rd <= 30 and 0 <= imm16 <= 0xFFFF
    return struct.pack("<I", 0x12800000 | (imm16 << 5) | rd)


def encode_b(from_va: int, to_va: int, link: bool = False) -> bytes:
    diff = to_va - from_va
    assert (diff & 3) == 0 and -(1 << 27) <= diff < (1 << 27)
    op = 0x94000000 if link else 0x14000000
    return struct.pack("<I", op | ((diff >> 2) & 0x03FFFFFF))


def encode_adrp(pc_va: int, target_va: int, rd: int) -> bytes:
    page_diff = ((target_va & ~0xFFF) - (pc_va & ~0xFFF)) >> 12
    assert -(1 << 20) <= page_diff < (1 << 20)
    immlo = page_diff & 3
    immhi = (page_diff >> 2) & 0x7FFFF
    return struct.pack("<I", 0x90000000 | (immlo << 29) | (immhi << 5) | rd)


def encode_ldr_x_uoff(rt: int, rn: int, byte_off: int) -> bytes:
    assert (byte_off & 7) == 0 and 0 <= (byte_off >> 3) <= 0xFFF
    return struct.pack("<I", 0xF9400000 | ((byte_off >> 3) << 10) | (rn << 5) | rt)


def encode_ldr_w_uoff(rt: int, rn: int, byte_off: int) -> bytes:
    assert (byte_off & 3) == 0 and 0 <= (byte_off >> 2) <= 0xFFF
    return struct.pack("<I", 0xB9400000 | ((byte_off >> 2) << 10) | (rn << 5) | rt)


def encode_str_w_uoff(rt: int, rn: int, byte_off: int) -> bytes:
    assert (byte_off & 3) == 0 and 0 <= (byte_off >> 2) <= 0xFFF
    return struct.pack("<I", 0xB9000000 | ((byte_off >> 2) << 10) | (rn << 5) | rt)


def encode_ldrb_uoff(rt: int, rn: int, byte_off: int) -> bytes:
    assert 0 <= byte_off <= 0xFFF
    return struct.pack("<I", 0x39400000 | (byte_off << 10) | (rn << 5) | rt)


def encode_strb_uoff(rt: int, rn: int, byte_off: int) -> bytes:
    assert 0 <= byte_off <= 0xFFF
    return struct.pack("<I", 0x39000000 | (byte_off << 10) | (rn << 5) | rt)


def encode_ldr_x_widx(rt: int, rn: int, rm: int) -> bytes:
    """ldr x<rt>, [x<rn>, w<rm>, uxtw #3]"""
    return struct.pack("<I", 0xF8605800 | (rm << 16) | (rn << 5) | rt)


def encode_add_w_imm(rd: int, rn: int, imm12: int) -> bytes:
    assert 0 <= imm12 <= 0xFFF
    return struct.pack("<I", 0x11000000 | (imm12 << 10) | (rn << 5) | rd)


def encode_cmp_w_imm(rn: int, imm12: int) -> bytes:
    assert 0 <= imm12 <= 0xFFF
    return struct.pack("<I", 0x7100001F | (imm12 << 10) | (rn << 5))


def encode_cmp_w_reg(rn: int, rm: int) -> bytes:
    return struct.pack("<I", 0x6B00001F | (rm << 16) | (rn << 5))


def encode_cbz(pc_va: int, target_va: int, rt: int, is_64: bool = True, nz: bool = False) -> bytes:
    diff = (target_va - pc_va) >> 2
    assert ((target_va - pc_va) & 3) == 0 and -(1 << 18) <= diff < (1 << 18)
    base = (0xB4000000 if is_64 else 0x34000000) | (0x01000000 if nz else 0)
    return struct.pack("<I", base | ((diff & 0x7FFFF) << 5) | rt)


def encode_b_cond(pc_va: int, target_va: int, cond: int) -> bytes:
    diff = (target_va - pc_va) >> 2
    assert ((target_va - pc_va) & 3) == 0 and -(1 << 18) <= diff < (1 << 18)
    return struct.pack("<I", 0x54000000 | ((diff & 0x7FFFF) << 5) | cond)


def assemble_arm64(base_va: int, items: list) -> bytes:
    """Two-pass mini-assembler supporting string labels ('L_foo:') and callables `fn(pc, labels) -> 4B`."""
    labels: dict[str, int] = {}
    pc = base_va
    for it in items:
        if isinstance(it, str) and it.endswith(":"):
            labels[it[:-1]] = pc
        else:
            pc += 4
    out = bytearray()
    pc = base_va
    for it in items:
        if isinstance(it, str) and it.endswith(":"):
            continue
        raw = bytes.fromhex(it) if isinstance(it, str) else (it(pc, labels) if callable(it) else bytes(it))
        assert len(raw) == 4, f"Bad insn size at {pc:#x}: {len(raw)}"
        out += raw
        pc += 4
    return bytes(out)


def build_switch_cave_helpers(uses: int) -> dict[int, tuple[str, bytes]]:
    st_off = SW_CAMPFIRE_STATE_VA & 0xFFF     # 0xE00
    pl_off = SW_PLAYER_GOT_VA & 0xFFF         # 0xA10
    su_off = SW_IS_SCREEN_UP_GOT_VA & 0xFFF   # 0x800
    om_off = SW_OVERLAY_MENU_GOT_VA & 0xFFF   # 0xD08
    mi_off = SW_MIDAS_STR_GOT_VA & 0xFFF      # 0x050
    pc_off = SW_PURGE_COST_GOT_VA & 0xFFF     # 0x438

    # 1. helper_campfire_init @ SW_CAVE_INIT_VA (preserves x0 = this for initializeButtons!)
    init_code = assemble_arm64(SW_CAVE_INIT_VA, [
        "1f010039",                                                         # strb wzr, [x8] (CampfireUI.hidden = false)
        lambda pc, _: encode_adrp(pc, SW_CAMPFIRE_STATE_VA, 9),             # adrp x9, SW_CAMPFIRE_STATE_VA
        encode_movz_w(10, uses),                                            # mov  w10, #uses
        encode_movn_w(11, 0),                                               # mov  w11, #-1
        encode_str_w_uoff(10, 9, st_off),                                   # str  w10, [x9, #0xe00] (uses_left = uses)
        encode_str_w_uoff(31, 9, st_off + 4),                               # str  wzr, [x9, #0xe04] (uses_done = 0)
        encode_str_w_uoff(31, 9, st_off + 8),                               # str  wzr, [x9, #0xe08] (pending_reopen = 0)
        encode_str_w_uoff(11, 9, st_off + 12),                              # str  w11, [x9, #0xe0c] (last_deck_size = -1)
        "c0035fd6",                                                         # ret
    ])

    # 2. helper_campfire_refresh_smith @ SW_CAVE_REFRESH_SMITH_VA
    # Entry: x0 = CampfireUI* ui -> Returns w0 = 1 if >=1 usable button, 0 if 0 usable buttons
    refresh_code = assemble_arm64(SW_CAVE_REFRESH_SMITH_VA, [
        "fd7bbca9",                                                         # stp  x29, x30, [sp, #-0x40]!
        "f35301a9",                                                         # stp  x19, x20, [sp, #0x10]
        "f55b02a9",                                                         # stp  x21, x22, [sp, #0x20]
        "f76303a9",                                                         # stp  x23, x24, [sp, #0x30]
        "f40300aa",                                                         # mov  x20, x0 (campfireUI)
        lambda pc, L: encode_cbz(pc, L["L_ret_zero"], 20, True, False),     # cbz  x20, L_ret_zero

        lambda pc, _: encode_adrp(pc, SW_PLAYER_GOT_VA, 9),                 # adrp x9, SW_PLAYER_GOT_VA
        encode_ldr_x_uoff(9, 9, pl_off),                                    # ldr  x9, [x9, #0xa10] (&player)
        encode_ldr_x_uoff(22, 9, 0),                                        # ldr  x22, [x9] (player)
        lambda pc, L: encode_cbz(pc, L["L_check_btns"], 22, True, False),   # cbz  x22, L_check_btns
        encode_ldr_x_uoff(0, 22, 0x188),                                    # ldr  x0, [x22, #0x188] (masterDeck)
        lambda pc, L: encode_cbz(pc, L["L_check_btns"], 0, True, False),    # cbz  x0, L_check_btns
        encode_ldr_x_uoff(9, 0, 0x10),                                      # ldr  x9, [x0, #0x10] (masterDeck.group)
        lambda pc, L: encode_cbz(pc, L["L_skip_dsz"], 9, True, False),      # cbz  x9, L_skip_dsz
        encode_ldr_w_uoff(10, 9, 0x18),                                     # ldr  w10, [x9, #0x18] (masterDeck._size)
        lambda pc, _: encode_adrp(pc, SW_CAMPFIRE_STATE_VA, 11),            # adrp x11, SW_CAMPFIRE_STATE_VA
        encode_str_w_uoff(10, 11, st_off + 12),                             # str  w10, [x11, #0xe0c] (last_deck_size)
        "L_skip_dsz:",
        lambda pc, _: encode_b(pc, SW_CG_GET_UPGRADABLE, link=True),        # bl   CardGroup::getUpgradableCards
        lambda pc, L: encode_cbz(pc, L["L_check_btns"], 0, True, False),    # cbz  x0, L_check_btns
        encode_ldr_x_uoff(9, 0, 0x10),                                      # ldr  x9, [x0, #0x10] (upg.group)
        lambda pc, L: encode_cbz(pc, L["L_check_btns"], 9, True, False),    # cbz  x9, L_check_btns
        encode_ldr_w_uoff(23, 9, 0x18),                                     # ldr  w23, [x9, #0x18] (upg_count)

        encode_ldr_x_uoff(9, 20, 0x20),                                     # ldr  x9, [x20, #0x20] (campfireUI.buttons)
        lambda pc, L: encode_cbz(pc, L["L_ret_zero"], 9, True, False),      # cbz  x9, L_ret_zero
        encode_ldr_w_uoff(10, 9, 0x18),                                     # ldr  w10, [x9, #0x18] (buttons._size)
        encode_cmp_w_imm(10, 2),                                            # cmp  w10, #2
        lambda pc, L: encode_b_cond(pc, L["L_check_btns"], 0xB),            # b.lt L_check_btns
        encode_ldr_x_uoff(9, 9, 0x10),                                      # ldr  x9, [x9, #0x10] (_items)
        lambda pc, L: encode_cbz(pc, L["L_check_btns"], 9, True, False),    # cbz  x9, L_check_btns
        encode_ldr_x_uoff(9, 9, 0x10),                                      # ldr  x9, [x9, #0x10] (data)
        lambda pc, L: encode_cbz(pc, L["L_check_btns"], 9, True, False),    # cbz  x9, L_check_btns
        encode_ldr_x_uoff(21, 9, 8),                                        # ldr  x21, [x9, #8] (buttons[1] = SmithOption)
        lambda pc, L: encode_cbz(pc, L["L_check_btns"], 21, True, False),   # cbz  x21, L_check_btns
        encode_ldrb_uoff(10, 21, 0x48),                                     # ldrb w10, [x21, #0x48] (smithOpt.usable)

        lambda pc, L: encode_cbz(pc, L["L_has_upg"], 23, False, True),      # cbnz w23, L_has_upg
        # Case A: 0 upgradable cards -> disable if currently usable
        lambda pc, L: encode_cbz(pc, L["L_check_btns"], 10, False, False),  # cbz  w10, L_check_btns
        encode_strb_uoff(31, 21, 0x48),                                     # strb wzr, [x21, #0x48]
        "e00315aa",                                                         # mov  x0, x21
        "e1031f2a",                                                         # mov  w1, wzr
        lambda pc, _: encode_b(pc, SW_SMITH_UPD_USABILITY, link=True),      # bl   SmithOption::updateUsability(false)
        lambda pc, L: encode_b(pc, L["L_check_btns"], link=False),          # b    L_check_btns

        # Case B: >= 1 upgradable cards -> enable if currently disabled and allowed by Midas & player.relics
        "L_has_upg:",
        lambda pc, L: encode_cbz(pc, L["L_check_btns"], 10, False, True),   # cbnz w10, L_check_btns
        lambda pc, _: encode_adrp(pc, SW_MIDAS_STR_GOT_VA, 8),              # adrp x8, SW_MIDAS_STR_GOT_VA
        encode_ldr_x_uoff(8, 8, mi_off),                                    # ldr  x8, [x8, #0x50]
        lambda pc, L: encode_cbz(pc, L["L_rel_chk"], 8, True, False),       # cbz  x8, L_rel_chk
        encode_ldr_x_uoff(0, 8, 0),                                         # ldr  x0, [x8] ("Midas")
        lambda pc, L: encode_cbz(pc, L["L_rel_chk"], 0, True, False),       # cbz  x0, L_rel_chk
        lambda pc, _: encode_b(pc, SW_MOD_IS_ENABLED, link=True),           # bl   ModHelper::isModEnabled
        "1f000072",                                                         # tst  w0, #1
        lambda pc, L: encode_b_cond(pc, L["L_check_btns"], 0x1),            # b.ne L_check_btns (Midas active)

        "L_rel_chk:",
        encode_ldr_x_uoff(8, 22, 0x1B8),                                    # ldr  x8, [x22, #0x1b8] (player.relics)
        lambda pc, L: encode_cbz(pc, L["L_enable_smith"], 8, True, False),  # cbz  x8, L_enable_smith
        encode_ldr_w_uoff(23, 8, 0x18),                                     # ldr  w23, [x8, #0x18] (relics._size)
        encode_cmp_w_imm(23, 1),                                            # cmp  w23, #1
        lambda pc, L: encode_b_cond(pc, L["L_enable_smith"], 0xB),          # b.lt L_enable_smith
        encode_ldr_x_uoff(8, 8, 0x10),                                      # ldr  x8, [x8, #0x10] (_items)
        lambda pc, L: encode_cbz(pc, L["L_enable_smith"], 8, True, False),  # cbz  x8, L_enable_smith
        encode_ldr_x_uoff(22, 8, 0x10),                                     # ldr  x22, [x8, #0x10] (data)
        lambda pc, L: encode_cbz(pc, L["L_enable_smith"], 22, True, False), # cbz  x22, L_enable_smith
        "f8031f2a",                                                         # mov  w24, wzr (i = 0)
        "L_rel_loop:",
        encode_ldr_x_widx(8, 22, 24),                                       # ldr  x8, [x22, w24, uxtw #3]
        lambda pc, L: encode_cbz(pc, L["L_rel_next"], 8, True, False),      # cbz  x8, L_rel_next
        encode_ldr_x_uoff(9, 8, 0),                                         # ldr  x9, [x8]
        encode_ldr_x_uoff(9, 9, 8),                                         # ldr  x9, [x9, #8]
        encode_ldr_x_uoff(9, 9, 0x188),                                     # ldr  x9, [x9, #0x188] (packed canUseCampfireOption)
        "2af94092",                                                         # and  x10, x9, #0x7fffffffffffffff
        "29fd7bd3",                                                         # lsr  x9, x9, #0x3b
        "29017c92",                                                         # and  x9, x9, #0x10
        "0001098b",                                                         # add  x0, x8, x9
        "e10315aa",                                                         # mov  x1, x21 (smithOpt)
        "40013fd6",                                                         # blr  x10
        "1f000072",                                                         # tst  w0, #1
        lambda pc, L: encode_b_cond(pc, L["L_check_btns"], 0x0),            # b.eq L_check_btns (Fusion Hammer vetoed)
        "L_rel_next:",
        encode_add_w_imm(24, 24, 1),                                        # add  w24, w24, #1
        encode_cmp_w_reg(24, 23),                                           # cmp  w24, w23
        lambda pc, L: encode_b_cond(pc, L["L_rel_loop"], 0xB),              # b.lt L_rel_loop

        "L_enable_smith:",
        encode_movz_w(1, 1),                                                # mov  w1, #1
        encode_strb_uoff(1, 21, 0x48),                                      # strb w1, [x21, #0x48]
        "e00315aa",                                                         # mov  x0, x21
        lambda pc, _: encode_b(pc, SW_SMITH_UPD_USABILITY, link=True),      # bl   SmithOption::updateUsability(true)

        "L_check_btns:",
        encode_ldr_x_uoff(9, 20, 0x20),                                     # ldr  x9, [x20, #0x20] (buttons)
        lambda pc, L: encode_cbz(pc, L["L_ret_zero"], 9, True, False),      # cbz  x9, L_ret_zero
        encode_ldr_w_uoff(10, 9, 0x18),                                     # ldr  w10, [x9, #0x18] (_size)
        encode_cmp_w_imm(10, 1),                                            # cmp  w10, #1
        lambda pc, L: encode_b_cond(pc, L["L_ret_zero"], 0xB),              # b.lt L_ret_zero
        encode_ldr_x_uoff(9, 9, 0x10),                                      # ldr  x9, [x9, #0x10] (_items)
        lambda pc, L: encode_cbz(pc, L["L_ret_zero"], 9, True, False),      # cbz  x9, L_ret_zero
        encode_ldr_x_uoff(9, 9, 0x10),                                      # ldr  x9, [x9, #0x10] (data)
        lambda pc, L: encode_cbz(pc, L["L_ret_zero"], 9, True, False),      # cbz  x9, L_ret_zero
        "eb031f2a",                                                         # mov  w11, wzr (i = 0)
        "L_loop:",
        encode_ldr_x_widx(12, 9, 11),                                       # ldr  x12, [x9, w11, uxtw #3]
        lambda pc, L: encode_cbz(pc, L["L_next"], 12, True, False),         # cbz  x12, L_next
        encode_ldrb_uoff(13, 12, 0x48),                                     # ldrb w13, [x12, #0x48] (opt.usable)
        lambda pc, L: encode_cbz(pc, L["L_ret_one"], 13, False, True),      # cbnz w13, L_ret_one
        "L_next:",
        encode_add_w_imm(11, 11, 1),                                        # add  w11, w11, #1
        encode_cmp_w_reg(11, 10),                                           # cmp  w11, w10
        lambda pc, L: encode_b_cond(pc, L["L_loop"], 0xB),                  # b.lt L_loop

        "L_ret_zero:",
        "e0031f2a",                                                         # mov  w0, wzr
        lambda pc, L: encode_b(pc, L["L_ret"], link=False),                 # b    L_ret
        "L_ret_one:",
        encode_movz_w(0, 1),                                                # mov  w0, #1
        "L_ret:",
        "f76343a9",                                                         # ldp  x23, x24, [sp, #0x30]
        "f55b42a9",                                                         # ldp  x21, x22, [sp, #0x20]
        "f35341a9",                                                         # ldp  x19, x20, [sp, #0x10]
        "fd7bc4a8",                                                         # ldp  x29, x30, [sp], #0x40
        "c0035fd6",                                                         # ret
    ])

    # 3. helper_campfire_complete @ SW_CAVE_COMPLETE_VA
    done_code = assemble_arm64(SW_CAVE_COMPLETE_VA, [
        "fd7bbea9",                                                         # stp  x29, x30, [sp, #-0x20]!
        "f35301a9",                                                         # stp  x19, x20, [sp, #0x10]
        "f30300aa",                                                         # mov  x19, x0 (room)
        "744e40f9",                                                         # ldr  x20, [x19, #0x98] (campfireUI)
        lambda pc, L: encode_cbz(pc, L["L_finish_zero"], 20, True, False),  # cbz  x20, L_finish_zero
        lambda pc, _: encode_adrp(pc, SW_CAMPFIRE_STATE_VA, 9),             # adrp x9, SW_CAMPFIRE_STATE_VA
        encode_ldr_w_uoff(10, 9, st_off),                                   # ldr  w10, [x9, #0xe00] (uses_left)
        "4a050071",                                                         # subs w10, w10, #1
        lambda pc, L: encode_b_cond(pc, L["L_finish_zero"], 0xD),           # b.le L_finish_zero

        # Uses remain (>= 1): check if Dream Catcher opened CardRewardScreen (isScreenUp != 0)
        encode_movz_w(11, 1),                                               # mov  w11, #1
        encode_str_w_uoff(10, 9, st_off),                                   # str  w10, [x9, #0xe00] (uses_left)
        encode_str_w_uoff(11, 9, st_off + 4),                               # str  w11, [x9, #0xe04] (uses_done = 1)
        lambda pc, _: encode_adrp(pc, SW_IS_SCREEN_UP_GOT_VA, 12),          # adrp x12, SW_IS_SCREEN_UP_GOT_VA
        encode_ldr_x_uoff(12, 12, su_off),                                  # ldr  x12, [x12, #0x800]
        encode_ldrb_uoff(12, 12, 0),                                        # ldrb w12, [x12]
        lambda pc, L: encode_cbz(pc, L["L_reopen_now"], 12, False, False),  # cbz  w12, L_reopen_now

        # Deferred reopen while CardRewardScreen is open (prevents controller cursor tug-of-war!)
        encode_str_w_uoff(11, 9, st_off + 8),                               # str  w11, [x9, #0xe08] (pending_reopen = 1)
        encode_movz_w(8, 3),                                                # mov  w8, #3 (INCOMPLETE)
        encode_str_w_uoff(8, 19, 0x38),                                     # str  w8, [x19, #0x38]
        lambda pc, L: encode_b(pc, L["L_ret"], link=False),                 # b    L_ret

        "L_reopen_now:",
        encode_str_w_uoff(31, 9, st_off + 8),                               # str  wzr, [x9, #0xe08] (pending_reopen = 0)
        "e00314aa",                                                         # mov  x0, x20
        lambda pc, _: encode_b(pc, SW_CAVE_REFRESH_SMITH_VA, link=True),    # bl   helper_campfire_refresh_smith
        lambda pc, L: encode_cbz(pc, L["L_finish_zero"], 0, False, False),  # cbz  w0, L_finish_zero
        encode_movz_w(8, 2),                                                # mov  w8, #2 (COMPLETE)
        encode_str_w_uoff(8, 19, 0x38),                                     # str  w8, [x19, #0x38]
        "e00314aa",                                                         # mov  x0, x20
        lambda pc, _: encode_b(pc, CAMPFIRE_REOPEN_OFF, link=True),         # bl   CampfireUI::reopen
        lambda pc, L: encode_b(pc, L["L_ret"], link=False),                 # b    L_ret

        "L_finish_zero:",
        "e00314aa",                                                         # mov  x0, x20
        lambda pc, L: encode_cbz(pc, L["L_no_ui"], 20, True, False),        # cbz  x20, L_no_ui
        lambda pc, _: encode_b(pc, SW_CAVE_REFRESH_SMITH_VA, link=True),    # bl   helper_campfire_refresh_smith
        "L_no_ui:",
        encode_movz_w(8, 2),                                                # mov  w8, #2 (COMPLETE)
        encode_str_w_uoff(8, 19, 0x38),                                     # str  w8, [x19, #0x38]
        lambda pc, _: encode_adrp(pc, SW_CAMPFIRE_STATE_VA, 9),             # adrp x9, SW_CAMPFIRE_STATE_VA
        encode_str_w_uoff(31, 9, st_off),                                   # str  wzr, [x9, #0xe00]
        encode_str_w_uoff(31, 9, st_off + 4),                               # str  wzr, [x9, #0xe04]
        encode_str_w_uoff(31, 9, st_off + 8),                               # str  wzr, [x9, #0xe08]

        "L_ret:",
        "f35341a9",                                                         # ldp  x19, x20, [sp, #0x10]
        "fd7bc2a8",                                                         # ldp  x29, x30, [sp], #0x20
        "c0035fd6",                                                         # ret
    ])

    # 4. helper_campfire_ui_update_tail @ SW_CAVE_UI_UPD_VA
    ui_upd_code = assemble_arm64(SW_CAVE_UI_UPD_VA, [
        lambda pc, _: encode_adrp(pc, SW_CAMPFIRE_STATE_VA, 8),             # adrp x8, SW_CAMPFIRE_STATE_VA
        encode_ldr_w_uoff(9, 8, st_off),                                    # ldr  w9, [x8, #0xe00] (uses_left)
        encode_ldr_w_uoff(10, 8, st_off + 4),                               # ldr  w10, [x8, #0xe04] (uses_done)
        encode_cmp_w_imm(9, 1),                                             # cmp  w9, #1
        lambda pc, L: encode_b_cond(pc, L["L_epi"], 0xB),                   # b.lt L_epi
        lambda pc, L: encode_cbz(pc, L["L_epi"], 10, False, False),         # cbz  w10, L_epi

        # Check deferred Dream Catcher reopen
        encode_ldr_w_uoff(11, 8, st_off + 8),                               # ldr  w11, [x8, #0xe08] (pending_reopen)
        lambda pc, L: encode_cbz(pc, L["L_normal"], 11, False, False),      # cbz  w11, L_normal
        lambda pc, _: encode_adrp(pc, SW_IS_SCREEN_UP_GOT_VA, 12),          # adrp x12, SW_IS_SCREEN_UP_GOT_VA
        encode_ldr_x_uoff(12, 12, su_off),                                  # ldr  x12, [x12, #0x800]
        encode_ldrb_uoff(12, 12, 0),                                        # ldrb w12, [x12]
        lambda pc, L: encode_cbz(pc, L["L_incomplete"], 12, False, True),   # cbnz w12, L_incomplete
        encode_str_w_uoff(31, 8, st_off + 8),                               # str  wzr, [x8, #0xe08] (pending_reopen = 0)
        "e00313aa",                                                         # mov  x0, x19 (campfireUI)
        lambda pc, _: encode_b(pc, SW_CAVE_REFRESH_SMITH_VA, link=True),    # bl   helper_campfire_refresh_smith
        lambda pc, L: encode_cbz(pc, L["L_pend_done"], 0, False, False),    # cbz  w0, L_pend_done
        "e00313aa",                                                         # mov  x0, x19
        lambda pc, _: encode_b(pc, CAMPFIRE_REOPEN_OFF, link=True),         # bl   CampfireUI::reopen
        lambda pc, L: encode_b(pc, L["L_set_complete"], link=False),        # b    L_set_complete
        "L_pend_done:",
        lambda pc, _: encode_adrp(pc, SW_CAMPFIRE_STATE_VA, 8),             # adrp x8, SW_CAMPFIRE_STATE_VA
        encode_str_w_uoff(31, 8, st_off),                                   # str  wzr, [x8, #0xe00]
        encode_str_w_uoff(31, 8, st_off + 4),                               # str  wzr, [x8, #0xe04]
        lambda pc, L: encode_b(pc, L["L_set_complete"], link=False),        # b    L_set_complete

        "L_normal:",
        encode_ldr_x_uoff(11, 19, 0x80),                                    # ldr  x11, [x19, #0x80] (touchOption)
        lambda pc, L: encode_cbz(pc, L["L_incomplete"], 11, True, True),    # cbnz x11, L_incomplete
        "a8024039",                                                         # ldrb w8, [x21] (CampfireUI.hidden)
        lambda pc, L: encode_cbz(pc, L["L_epi"], 8, False, True),           # cbnz w8, L_epi
        "69464039",                                                         # ldrb w9, [x19, #0x11] (somethingSelected)
        lambda pc, L: encode_cbz(pc, L["L_incomplete"], 9, False, True),    # cbnz w9, L_incomplete

        # O(1) masterDeck._size check (catches FastCardObtainEffect adding Dream Catcher card 1 frame after close)
        lambda pc, _: encode_adrp(pc, SW_PLAYER_GOT_VA, 8),                 # adrp x8, SW_PLAYER_GOT_VA
        encode_ldr_x_uoff(8, 8, pl_off),                                    # ldr  x8, [x8, #0xa10]
        encode_ldr_x_uoff(8, 8, 0),                                         # ldr  x8, [x8]
        lambda pc, L: encode_cbz(pc, L["L_set_complete"], 8, True, False),  # cbz  x8, L_set_complete
        encode_ldr_x_uoff(8, 8, 0x188),                                     # ldr  x8, [x8, #0x188] (masterDeck)
        lambda pc, L: encode_cbz(pc, L["L_set_complete"], 8, True, False),  # cbz  x8, L_set_complete
        encode_ldr_x_uoff(8, 8, 0x10),                                      # ldr  x8, [x8, #0x10] (group)
        lambda pc, L: encode_cbz(pc, L["L_set_complete"], 8, True, False),  # cbz  x8, L_set_complete
        encode_ldr_w_uoff(8, 8, 0x18),                                      # ldr  w8, [x8, #0x18] (_size)
        lambda pc, _: encode_adrp(pc, SW_CAMPFIRE_STATE_VA, 9),             # adrp x9, SW_CAMPFIRE_STATE_VA
        encode_ldr_w_uoff(10, 9, st_off + 12),                              # ldr  w10, [x9, #0xe0c] (last_deck_size)
        encode_cmp_w_reg(8, 10),                                            # cmp  w8, w10
        lambda pc, L: encode_b_cond(pc, L["L_set_complete"], 0x0),          # b.eq L_set_complete
        "e00313aa",                                                         # mov  x0, x19 (campfireUI)
        lambda pc, _: encode_b(pc, SW_CAVE_REFRESH_SMITH_VA, link=True),    # bl   helper_campfire_refresh_smith

        "L_set_complete:",
        lambda pc, _: encode_b(pc, SW_GET_CURR_ROOM, link=True),            # bl   AbstractDungeon::getCurrRoom
        lambda pc, L: encode_cbz(pc, L["L_epi"], 0, True, False),           # cbz  x0, L_epi
        encode_movz_w(8, 2),                                                # mov  w8, #2 (COMPLETE)
        "083800b9",                                                         # str  w8, [x0, #0x38]
        lambda pc, L: encode_b(pc, L["L_epi"], link=False),                 # b    L_epi

        "L_incomplete:",
        lambda pc, _: encode_b(pc, SW_GET_CURR_ROOM, link=True),            # bl   AbstractDungeon::getCurrRoom
        lambda pc, L: encode_cbz(pc, L["L_hide_p"], 0, True, False),        # cbz  x0, L_hide_p
        encode_movz_w(8, 3),                                                # mov  w8, #3 (INCOMPLETE)
        "083800b9",                                                         # str  w8, [x0, #0x38]
        "L_hide_p:",
        lambda pc, _: encode_adrp(pc, SW_OVERLAY_MENU_GOT_VA, 8),           # adrp x8, SW_OVERLAY_MENU_GOT_VA
        encode_ldr_x_uoff(8, 8, om_off),                                    # ldr  x8, [x8, #0xd08] (&overlayMenu)
        encode_ldr_x_uoff(8, 8, 0),                                         # ldr  x8, [x8] (overlayMenu)
        lambda pc, L: encode_cbz(pc, L["L_epi"], 8, True, False),           # cbz  x8, L_epi
        encode_ldr_x_uoff(0, 8, 0x70),                                      # ldr  x0, [x8, #0x70] (proceedButton)
        lambda pc, L: encode_cbz(pc, L["L_epi"], 0, True, False),           # cbz  x0, L_epi
        lambda pc, _: encode_b(pc, SW_PROCEED_HIDE_INST, link=True),        # bl   ProceedButton::hideInstantly

        "L_epi:",
        "e81340fd",                                                         # ldr  d8, [sp, #0x20]
        "f44f45a9",                                                         # ldp  x20, x19, [sp, #0x50]
        "f65744a9",                                                         # ldp  x22, x21, [sp, #0x40]
        "fd7b43a9",                                                         # ldp  x29, x30, [sp, #0x30]
        "ff830191",                                                         # add  sp, sp, #0x60
        "c0035fd6",                                                         # ret
    ])

    # 5. helper_shop_purge_done @ SW_CAVE_PURGE_DONE_VA (x8 = shopScreen)
    purge_code = assemble_arm64(SW_CAVE_PURGE_DONE_VA, [
        "fd7bbea9",                                                         # stp  x29, x30, [sp, #-0x20]!
        "f30b00f9",                                                         # str  x19, [sp, #0x10]
        "f30308aa",                                                         # mov  x19, x8 (shopScreen)
        encode_movz_w(10, 1),                                               # mov  w10, #1 (default true)
        lambda pc, _: encode_adrp(pc, SW_PLAYER_GOT_VA, 9),                 # adrp x9, SW_PLAYER_GOT_VA
        encode_ldr_x_uoff(9, 9, pl_off),                                    # ldr  x9, [x9, #0xa10] (&player)
        encode_ldr_x_uoff(9, 9, 0),                                         # ldr  x9, [x9] (player)
        lambda pc, L: encode_cbz(pc, L["L_store"], 9, True, False),         # cbz  x9, L_store
        encode_ldr_x_uoff(0, 9, 0x188),                                     # ldr  x0, [x9, #0x188] (masterDeck)
        lambda pc, L: encode_cbz(pc, L["L_store"], 0, True, False),         # cbz  x0, L_store
        lambda pc, _: encode_b(pc, SW_CG_GET_PURGEABLE, link=True),         # bl   CardGroup::getPurgeableCards
        lambda pc, L: encode_cbz(pc, L["L_zero"], 0, True, False),          # cbz  x0, L_zero
        lambda pc, _: encode_b(pc, SW_CG_WITHOUT_BOTTLED, link=True),       # bl   CardGroup::getGroupWithoutBottledCards
        lambda pc, L: encode_cbz(pc, L["L_zero"], 0, True, False),          # cbz  x0, L_zero
        encode_ldr_x_uoff(9, 0, 0x10),                                      # ldr  x9, [x0, #0x10] (group)
        lambda pc, L: encode_cbz(pc, L["L_zero"], 9, True, False),          # cbz  x9, L_zero
        encode_ldr_w_uoff(9, 9, 0x18),                                      # ldr  w9, [x9, #0x18] (_size)
        "3f010071",                                                         # cmp  w9, #0
        "ead79f1a",                                                         # cset w10, gt
        lambda pc, L: encode_b(pc, L["L_store"], link=False),               # b    L_store
        "L_zero:",
        "ea031f2a",                                                         # mov  w10, wzr
        "L_store:",
        "6a820139",                                                         # strb w10, [x19, #0x60] (purgeAvailable)
        "f30b40f9",                                                         # ldr  x19, [sp, #0x10]
        "fd7bc2a8",                                                         # ldp  x29, x30, [sp], #0x20
        "c0035fd6",                                                         # ret
    ])

    # 6. helper_smith_mark @ SW_CAVE_SMITH_MARK_VA
    smith_mark_code = assemble_arm64(SW_CAVE_SMITH_MARK_VA, [
        encode_movz_w(8, 2),                                                # mov  w8, #2
        "68b60039",                                                         # strb w8, [x19, #0x2d] (openedScreen = 2)
        lambda pc, _: encode_b(pc, CAMPFIRE_SMITH_CONT_OFF, link=False),    # b    #0x00c9e788
    ])

    # 7. helper_smith_complete @ SW_CAVE_SMITH_DONE_VA
    smith_done_code = assemble_arm64(SW_CAVE_SMITH_DONE_VA, [
        "69b64039",                                                         # ldrb w9, [x19, #0x2d] (openedScreen)
        "3f090071",                                                         # cmp  w9, #2
        lambda pc, L: encode_b_cond(pc, L["L_do"], 0x0),                    # b.eq L_do
        lambda pc, _: encode_b(pc, CAMPFIRE_SMITH_EPI_OFF, link=False),     # b    #0x00c9e9ac (cancelled -> no-op!)
        "L_do:",
        lambda pc, _: encode_b(pc, SW_CAVE_COMPLETE_VA, link=True),         # bl   helper_campfire_complete
        lambda pc, _: encode_adrp(pc, SW_CAMPFIRE_STATE_VA, 8),             # adrp x8, SW_CAMPFIRE_STATE_VA
        encode_ldr_w_uoff(8, 8, st_off),                                    # ldr  w8, [x8, #0xe00] (uses_left)
        lambda pc, L: encode_cbz(pc, L["L_keep_fire"], 8, False, True),     # cbnz w8, L_keep_fire
        lambda pc, _: encode_b(pc, CAMPFIRE_SMITH_CUT_OFF, link=False),     # b    #0x00c9e948 (cutFireSound on last use)
        "L_keep_fire:",
        lambda pc, _: encode_b(pc, CAMPFIRE_SMITH_EPI_OFF, link=False),     # b    #0x00c9e9ac (keep fire audio on Use #1/#2)
    ])

    # 8. helper_shop_init_potions @ SW_CAVE_SHOP_INIT_POT_VA
    shop_pot_code = assemble_arm64(SW_CAVE_SHOP_INIT_POT_VA, [
        "fd7bbfa9",                                                         # stp  x29, x30, [sp, #-0x10]!
        lambda pc, _: encode_b(pc, SW_SHOP_INIT_POTIONS, link=True),        # bl   ShopScreen::initPotions
        lambda pc, _: encode_adrp(pc, SW_PURGE_COST_GOT_VA, 8),             # adrp x8, SW_PURGE_COST_GOT_VA
        encode_ldr_x_uoff(8, 8, pc_off),                                    # ldr  x8, [x8, #0x438] (&purgeCost)
        "090140b9",                                                         # ldr  w9, [x8]
        "3f2d0171",                                                         # cmp  w9, #75
        lambda pc, L: encode_b_cond(pc, L["L_ok"], 0xD),                    # b.le L_ok
        encode_movz_w(9, 75),                                               # mov  w9, #75
        "090100b9",                                                         # str  w9, [x8]
        "L_ok:",
        "fd7bc1a8",                                                         # ldp  x29, x30, [sp], #0x10
        "c0035fd6",                                                         # ret
    ])

    # 9. helper_shop_init_tail @ SW_CAVE_SHOP_INIT_TAIL_VA
    shop_tail_code = assemble_arm64(SW_CAVE_SHOP_INIT_TAIL_VA, [
        "e80313aa",                                                         # mov  x8, x19 (shopScreen)
        lambda pc, _: encode_b(pc, SW_CAVE_PURGE_DONE_VA, link=True),       # bl   helper_shop_purge_done
        "f44f45a9",                                                         # ldp  x20, x19, [sp, #0x50]
        "fb0b40f9",                                                         # ldr  x27, [sp, #0x10]
        "f65744a9",                                                         # ldp  x22, x21, [sp, #0x40]
        "f85f43a9",                                                         # ldp  x24, x23, [sp, #0x30]
        "fa6742a9",                                                         # ldp  x26, x25, [sp, #0x20]
        "fd7bc6a8",                                                         # ldp  x29, x30, [sp], #0x60
        "c0035fd6",                                                         # ret
    ])

    # 10. helper_sleep_cut_fire @ SW_CAVE_SLEEP_CUT_VA
    sleep_cut_code = assemble_arm64(SW_CAVE_SLEEP_CUT_VA, [
        lambda pc, _: encode_adrp(pc, SW_CAMPFIRE_STATE_VA, 10),            # adrp x10, SW_CAMPFIRE_STATE_VA
        encode_ldr_w_uoff(10, 10, st_off),                                  # ldr  w10, [x10, #0xe00] (uses_left)
        encode_cmp_w_imm(10, 1),                                            # cmp  w10, #1
        lambda pc, L: encode_b_cond(pc, L["L_cut"], 0xD),                   # b.le L_cut
        "c0035fd6",                                                         # ret  (keep fire crackling on Rest #1/#2)
        "L_cut:",
        "20011fd6",                                                         # br   x9 (tail-call RestRoom::cutFireSound)
    ])

    blocks = [
        (SW_CAVE_INIT_VA, "helper_campfire_init", init_code),
        (SW_CAVE_REFRESH_SMITH_VA, "helper_campfire_refresh_smith", refresh_code),
        (SW_CAVE_COMPLETE_VA, "helper_campfire_complete", done_code),
        (SW_CAVE_UI_UPD_VA, "helper_campfire_ui_update_tail", ui_upd_code),
        (SW_CAVE_PURGE_DONE_VA, "helper_shop_purge_done", purge_code),
        (SW_CAVE_SMITH_MARK_VA, "helper_smith_mark", smith_mark_code),
        (SW_CAVE_SMITH_DONE_VA, "helper_smith_complete", smith_done_code),
        (SW_CAVE_SHOP_INIT_POT_VA, "helper_shop_init_potions", shop_pot_code),
        (SW_CAVE_SHOP_INIT_TAIL_VA, "helper_shop_init_tail", shop_tail_code),
        (SW_CAVE_SLEEP_CUT_VA, "helper_sleep_cut_fire", sleep_cut_code),
    ]
    for i, (va, name, code) in enumerate(blocks):
        end_va = va + len(code)
        limit = blocks[i + 1][0] if i + 1 < len(blocks) else SW_TEXT_EXT_SIZE
        assert end_va <= limit, f"{name} ({va:#x}..{end_va:#x}) overlaps {limit:#x}"
    return {va: (name, code) for va, name, code in blocks}


# ---- Switch Crypto & Container Helpers ----

def load_prod_keys(path: str) -> dict[str, bytes]:
    keys: dict[str, bytes] = {}
    with open(path, "r", encoding="utf-8") as f:
        for line in f:
            line = line.strip()
            if not line or line.startswith("#") or "=" not in line:
                continue
            k, v = [p.strip() for p in line.split("=", 1)]
            keys[k.lower()] = bytes.fromhex(v)
    return keys


def nca_xts_crypt(data: bytes, key: bytes, encrypt: bool) -> bytes:
    k1, k2 = key[:16], key[16:32]
    ecb1 = Cipher(algorithms.AES(k1), modes.ECB())
    ecb2 = Cipher(algorithms.AES(k2), modes.ECB())
    out = bytearray(len(data))
    for sector in range(len(data) // 0x200):
        tweak_in = sector.to_bytes(16, "big")
        e2 = ecb2.encryptor()
        t = int.from_bytes(e2.update(tweak_in) + e2.finalize(), "little")
        blk_c = ecb1.encryptor() if encrypt else ecb1.decryptor()
        base = sector * 0x200
        for b in range(0, 0x200, 16):
            tb = t.to_bytes(16, "little")
            x = bytes(a ^ c for a, c in zip(data[base + b : base + b + 16], tb))
            y = blk_c.update(x)
            out[base + b : base + b + 16] = bytes(a ^ c for a, c in zip(y, tb))
            carry = t >> 127
            t = ((t << 1) & ((1 << 128) - 1)) ^ (0x87 if carry else 0)
        blk_c.finalize()
    return bytes(out)


def aes_ecb_dec(data: bytes, key: bytes) -> bytes:
    d = Cipher(algorithms.AES(key), modes.ECB()).decryptor()
    return d.update(data) + d.finalize()


def aes_ecb_enc(data: bytes, key: bytes) -> bytes:
    e = Cipher(algorithms.AES(key), modes.ECB()).encryptor()
    return e.update(data) + e.finalize()


def aes_ctr_crypt(data: bytes, key: bytes, ctr_upper: int, file_off: int) -> bytes:
    iv = struct.pack(">QQ", ctr_upper, file_off >> 4)
    c = Cipher(algorithms.AES(key), modes.CTR(iv)).encryptor()
    return c.update(data) + c.finalize()


def decrypt_ticket_titlekey(tik_bytes: bytes, keys: dict[str, bytes]) -> tuple[bytes, bytes]:
    sig_type = struct.unpack_from("<I", tik_bytes, 0)[0]
    sig_sizes = {0x10000: 0x240, 0x10001: 0x140, 0x10002: 0x80, 0x10003: 0x240, 0x10004: 0x140, 0x10005: 0x80}
    off = sig_sizes[sig_type]
    enc_tk = tik_bytes[off + 0x40 : off + 0x50]
    kgen = tik_bytes[off + 0x145]
    rid = tik_bytes[off + 0x160 : off + 0x170]
    tk_idx = 0 if kgen == 0 else kgen - 1
    return rid, aes_ecb_dec(enc_tk, keys[f"titlekek_{tk_idx:02x}"])


def parse_pfs0(buf: bytes) -> list[tuple[str, bytes]]:
    magic, nfiles, str_sz, _ = struct.unpack_from("<4sIII", buf, 0)
    assert magic == b"PFS0", f"Bad PFS0 magic: {magic!r}"
    str_base = 16 + nfiles * 24
    data_base = str_base + str_sz
    out = []
    for i in range(nfiles):
        foff, fsz, soff, _ = struct.unpack_from("<QQII", buf, 16 + i * 24)
        name = buf[str_base + soff :].split(b"\x00", 1)[0].decode("utf-8")
        out.append((name, buf[data_base + foff : data_base + foff + fsz]))
    return out


def build_pfs0(files: list[tuple[str, bytes]], align: int = 0x20) -> bytes:
    str_table = bytearray()
    str_offs = []
    for name, _ in files:
        str_offs.append(len(str_table))
        str_table += name.encode("utf-8") + b"\x00"
    raw_hdr_sz = 16 + len(files) * 24 + len(str_table)
    pad = (align - (raw_hdr_sz % align)) % align
    str_table += b"\x00" * pad

    entries = bytearray()
    cur_off = 0
    for (_, data), s_off in zip(files, str_offs):
        entries += struct.pack("<QQII", cur_off, len(data), s_off, 0)
        cur_off += len(data)

    out = bytearray(struct.pack("<4sIII", b"PFS0", len(files), len(str_table), 0))
    out += entries
    out += str_table
    for _, data in files:
        out += data
    return bytes(out)


def build_pfs0_hash_table(pfs0_bytes: bytes, blk_sz: int) -> bytes:
    ht = bytearray()
    for off in range(0, len(pfs0_bytes), blk_sz):
        ht += hashlib.sha256(pfs0_bytes[off : off + blk_sz]).digest()
    return bytes(ht)


def read_nsp_entries(path: str) -> list[tuple[str, int, int]]:
    with open(path, "rb") as f:
        magic, nfiles, str_sz, _ = struct.unpack("<4sIII", f.read(16))
        assert magic == b"PFS0", f"Not an NSP (PFS0): {path}"
        ent = [struct.unpack("<QQII", f.read(24)) for _ in range(nfiles)]
        strs = f.read(str_sz)
        db = 16 + nfiles * 24 + str_sz
        return [(strs[so:].split(b"\x00", 1)[0].decode(), db + o, sz) for o, sz, so, _ in ent]


def get_nca_section0_key(hdr: bytes, keys: dict[str, bytes], titlekeys: dict[bytes, bytes]) -> bytes:
    rid = hdr[0x230:0x240]
    if any(rid):
        if rid not in titlekeys:
            raise RuntimeError(f"Missing titlekey for rights_id {rid.hex()}")
        return titlekeys[rid]
    kgen = max(hdr[0x206], hdr[0x220])
    kek_idx = 0 if kgen == 0 else kgen - 1
    return aes_ecb_dec(hdr[0x320:0x330], keys[f"key_area_key_application_{kek_idx:02x}"])


def patch_main_nso(
    orig_nso: bytes,
    mult: int,
    potions: int,
    draw: int,
    disable_tutorial: bool = True,
    campfire_uses: int = 3,
    unlimited_flat_purge: bool = True,
) -> bytes:
    assert orig_nso[:4] == b"NSO0"
    bid = orig_nso[0x40:0x60].hex().upper()
    assert bid == UPD_BUILD_ID, f"Unexpected main NSO BuildID: {bid}"

    flags = struct.unpack_from("<I", orig_nso, 0x0C)[0]
    t_foff, t_moff, t_msz = struct.unpack_from("<III", orig_nso, 0x10)
    r_foff, r_moff, r_msz = struct.unpack_from("<III", orig_nso, 0x20)
    d_foff, d_moff, d_msz = struct.unpack_from("<III", orig_nso, 0x30)
    bss_sz = struct.unpack_from("<I", orig_nso, 0x3C)[0]
    t_csz, r_csz, d_csz = struct.unpack_from("<III", orig_nso, 0x60)

    assert d_moff + d_msz <= SW_CAMPFIRE_STATE_VA and SW_CAMPFIRE_STATE_VA + 16 <= d_moff + d_msz + bss_sz

    text_raw = orig_nso[t_foff : t_foff + t_csz]
    ro_raw = orig_nso[r_foff : r_foff + r_csz]
    data_raw = orig_nso[d_foff : d_foff + d_csz]

    text_buf = bytearray(lz4.block.decompress(text_raw, uncompressed_size=t_msz) if (flags & 1) else text_raw)

    def hook_insn(off: int, orig: bytes, repl: bytes):
        cur = bytes(text_buf[off : off + 4])
        assert cur == orig, f"Hook mismatch @ {off:#x}: {cur.hex()} != {orig.hex()}"
        text_buf[off : off + 4] = repl

    # 1. Gold multiplier
    hook_insn(GOLD_OFF, GOLD_ORIG, MULT_INSNS[mult])

    # 2. Starting potion slots + TopPanel floorX shift so 7 potion slots (+Potion Belt) never overlap the floor/stair icon
    hook_insn(POTION_OFF, POTION_ORIG, encode_movz_w(23, potions))
    if potions > 3:
        floor_off = float(min(510, 310 + (potions - 3) * 68))
        fbits = struct.unpack("<I", struct.pack("<f", floor_off))[0]
        assert (fbits & 0xFFFF) == 0, f"Floor offset {floor_off} does not fit in single MOVZ LSL #16"
        hook_insn(TOP_PANEL_FLOOR_X_OFF, TOP_PANEL_FLOOR_X_ORIG, struct.pack("<I", 0x52A00000 | ((fbits >> 16) << 5) | 8))

    # 3. Cards drawn per turn
    hook_insn(DRAW_OFF, DRAW_ORIG, encode_movz_w(8, draw))

    # 4. Disable all 11 FTUE tutorial tips (including after Settings -> Reset Tutorials)
    if disable_tutorial:
        for off in FTUE_TIP_OFFS:
            hook_insn(off, FTUE_ORIG, FTUE_TRUE)
        hook_insn(TIP_RESET_RET_OFF, TIP_RESET_RET_ORIG, encode_b(TIP_RESET_RET_OFF, SW_TIP_REFRESH_OFF, link=False))

    cave_map = build_switch_cave_helpers(campfire_uses)
    if unlimited_flat_purge or campfire_uses > 1:
        assert len(text_buf) <= SW_CAVE_INIT_VA and SW_TEXT_EXT_SIZE <= r_moff
        text_buf.extend(b"\x00" * (SW_TEXT_EXT_SIZE - len(text_buf)))

    def write_cave(va: int):
        _, code = cave_map[va]
        text_buf[va : va + len(code)] = code

    # 5. Unlimited flat-price card removal at Shop
    if unlimited_flat_purge:
        for cva in (SW_CAVE_PURGE_DONE_VA, SW_CAVE_SHOP_INIT_POT_VA, SW_CAVE_SHOP_INIT_TAIL_VA):
            write_cave(cva)
        hook_insn(SHOP_INIT_POT_OFF, SHOP_INIT_POT_ORIG, encode_b(SHOP_INIT_POT_OFF, SW_CAVE_SHOP_INIT_POT_VA, link=True))
        hook_insn(SHOP_INIT_TAIL_OFF, SHOP_INIT_TAIL_ORIG, encode_b(SHOP_INIT_TAIL_OFF, SW_CAVE_SHOP_INIT_TAIL_VA, link=False))
        hook_insn(SHOP_PURGE_RAMP_OFF, SHOP_PURGE_RAMP_ORIG, encode_movz_w(8, 75))
        hook_insn(SHOP_PURGE_AVAIL_OFF, SHOP_PURGE_AVAIL_ORIG, encode_b(SHOP_PURGE_AVAIL_OFF, SW_CAVE_PURGE_DONE_VA, link=True))

    # 6. Multi-use Rest/Smith at Rest Site
    if campfire_uses > 1:
        for cva in (
            SW_CAVE_INIT_VA,
            SW_CAVE_REFRESH_SMITH_VA,
            SW_CAVE_COMPLETE_VA,
            SW_CAVE_UI_UPD_VA,
            SW_CAVE_SMITH_MARK_VA,
            SW_CAVE_SMITH_DONE_VA,
            SW_CAVE_SLEEP_CUT_VA,
        ):
            write_cave(cva)
        hook_insn(CAMPFIRE_CTOR_HOOK_OFF, CAMPFIRE_CTOR_HOOK_ORIG, encode_b(CAMPFIRE_CTOR_HOOK_OFF, SW_CAVE_INIT_VA, link=True))
        hook_insn(CAMPFIRE_UI_UPD_HOOK_OFF, CAMPFIRE_UI_UPD_HOOK_ORIG, encode_b(CAMPFIRE_UI_UPD_HOOK_OFF, SW_CAVE_UI_UPD_VA, link=False))
        hook_insn(CAMPFIRE_SLEEP_CUT_OFF, CAMPFIRE_SLEEP_CUT_ORIG, encode_b(CAMPFIRE_SLEEP_CUT_OFF, SW_CAVE_SLEEP_CUT_VA, link=True))
        hook_insn(CAMPFIRE_SLEEP_HOOK_OFF, CAMPFIRE_SLEEP_HOOK_ORIG, encode_b(CAMPFIRE_SLEEP_HOOK_OFF, SW_CAVE_COMPLETE_VA, link=True))
        hook_insn(CAMPFIRE_SMITH_HOOK_OFF, CAMPFIRE_SMITH_HOOK_ORIG, encode_b(CAMPFIRE_SMITH_HOOK_OFF, SW_CAVE_SMITH_DONE_VA, link=False))
        hook_insn(CAMPFIRE_SMITH_MARK_OFF, CAMPFIRE_SMITH_MARK_ORIG, encode_b(CAMPFIRE_SMITH_MARK_OFF, SW_CAVE_SMITH_MARK_VA, link=False))

    new_text_comp = lz4.block.compress(bytes(text_buf), mode="high_compression", store_size=False) if (flags & 1) else bytes(text_buf)

    hdr = bytearray(orig_nso[:0x100])
    new_t_foff = 0x100
    new_r_foff = new_t_foff + len(new_text_comp)
    new_d_foff = new_r_foff + len(ro_raw)
    struct.pack_into("<I", hdr, 0x10, new_t_foff)
    struct.pack_into("<I", hdr, 0x18, len(text_buf))
    struct.pack_into("<I", hdr, 0x1C, 0)  # module_name_offset = 0
    struct.pack_into("<I", hdr, 0x20, new_r_foff)
    struct.pack_into("<I", hdr, 0x2C, 0)  # module_name_size = 0
    struct.pack_into("<I", hdr, 0x30, new_d_foff)
    struct.pack_into("<I", hdr, 0x60, len(new_text_comp))
    hdr[0xA0:0xC0] = hashlib.sha256(text_buf).digest()
    print(f"  Patched Update main NSO: {mult}x gold, {potions} potion slots, {draw} cards/turn, "
          f"campfire_uses={campfire_uses}, unlimited_flat_purge={unlimited_flat_purge}, "
          f"disable_tutorial={disable_tutorial} (.text comp {t_csz:,} -> {len(new_text_comp):,} bytes, bss_sz untouched)")
    return bytes(hdr) + new_text_comp + ro_raw + data_raw


def patch_program_nca_bytes(
    nca_bytes: bytearray,
    keys: dict[str, bytes],
    titlekeys: dict[bytes, bytes],
    mult: int,
    potions: int,
    draw: int,
    campfire_uses: int = 3,
    unlimited_flat_purge: bool = True,
    disable_tutorial: bool = True,
    target_dist: int = 1,
) -> tuple[bytes, bytes]:
    hdr = bytearray(nca_xts_crypt(bytes(nca_bytes[:0xC00]), keys["header_key"], encrypt=False))
    assert hdr[0x200:0x204] == b"NCA3"
    dec_key = get_nca_section0_key(bytes(hdr), keys, titlekeys)

    s_start, s_end = struct.unpack_from("<II", hdr, 0x240)
    s_off, s_sz = s_start * 0x200, (s_end - s_start) * 0x200
    fsh = bytearray(hdr[0x400:0x600])
    ctr_upper = struct.unpack_from("<Q", fsh, 0x140)[0]
    blk_sz, _, h_off, h_sz, pfs_off, pfs_sz = struct.unpack_from("<IIQQQQ", fsh, 0x28)

    dec_sec0 = aes_ctr_crypt(bytes(nca_bytes[s_off : s_off + s_sz]), dec_key, ctr_upper, s_off)
    assert hashlib.sha256(dec_sec0[h_off : h_off + h_sz]).digest() == bytes(fsh[0x08:0x28])

    exefs_files = parse_pfs0(dec_sec0[pfs_off : pfs_off + pfs_sz])
    new_exefs_files = []
    patched = False
    for name, content in exefs_files:
        if name == "main":
            new_exefs_files.append((
                name,
                patch_main_nso(
                    content,
                    mult=mult,
                    potions=potions,
                    draw=draw,
                    disable_tutorial=disable_tutorial,
                    campfire_uses=campfire_uses,
                    unlimited_flat_purge=unlimited_flat_purge,
                ),
            ))
            patched = True
        else:
            new_exefs_files.append((name, content))
    assert patched

    new_pfs0 = build_pfs0(new_exefs_files, align=0x20)
    new_ht = build_pfs0_hash_table(new_pfs0, blk_sz)
    assert len(new_ht) <= pfs_off, "Hash table overflowed pfs_off"
    assert pfs_off + len(new_pfs0) <= s_sz, f"Patched ExeFS ({pfs_off + len(new_pfs0):#x}) exceeds Section 0 ({s_sz:#x})"

    new_sec0_plain = bytearray(s_sz)
    new_sec0_plain[h_off : h_off + len(new_ht)] = new_ht
    new_sec0_plain[pfs_off : pfs_off + len(new_pfs0)] = new_pfs0

    fsh[0x08:0x28] = hashlib.sha256(new_ht).digest()
    struct.pack_into("<Q", fsh, 0x38, len(new_ht))
    struct.pack_into("<Q", fsh, 0x48, len(new_pfs0))
    hdr[0x400:0x600] = fsh
    hdr[0x280:0x2A0] = hashlib.sha256(bytes(fsh)).digest()
    hdr[0x204] = target_dist

    nca_bytes[:0xC00] = nca_xts_crypt(bytes(hdr), keys["header_key"], encrypt=True)
    nca_bytes[s_off : s_off + s_sz] = aes_ctr_crypt(bytes(new_sec0_plain), dec_key, ctr_upper, s_off)

    new_sha = hashlib.sha256(nca_bytes).digest()
    return new_sha, new_sha[:16]


def convert_nca_header(nca_bytes: bytearray, keys: dict[str, bytes], target_dist: int = 1) -> tuple[bytes, bytes]:
    hdr = bytearray(nca_xts_crypt(bytes(nca_bytes[:0xC00]), keys["header_key"], encrypt=False))
    assert hdr[0x200:0x204] == b"NCA3"
    if hdr[0x204] != target_dist:
        hdr[0x204] = target_dist
        nca_bytes[:0xC00] = nca_xts_crypt(bytes(hdr), keys["header_key"], encrypt=True)
    new_sha = hashlib.sha256(nca_bytes).digest()
    return new_sha, new_sha[:16]


def rebuild_cnmt_nca(
    orig_meta_bytes: bytes,
    keys: dict[str, bytes],
    titlekeys: dict[bytes, bytes],
    old_to_new: dict[bytes, tuple[bytes, bytes, int]],
    target_dist: int = 1,
) -> tuple[bytes, bytes, bytes]:
    meta_nca = bytearray(orig_meta_bytes)
    hdr = bytearray(nca_xts_crypt(bytes(meta_nca[:0xC00]), keys["header_key"], encrypt=False))
    assert hdr[0x200:0x204] == b"NCA3" and hdr[0x205] == 1
    dec_key = get_nca_section0_key(bytes(hdr), keys, titlekeys)

    s_start, s_end = struct.unpack_from("<II", hdr, 0x240)
    s_off, s_sz = s_start * 0x200, (s_end - s_start) * 0x200
    fsh = bytearray(hdr[0x400:0x600])
    ctr_upper = struct.unpack_from("<Q", fsh, 0x140)[0]
    blk_sz, _, h_off, h_sz, pfs_off, pfs_sz = struct.unpack_from("<IIQQQQ", fsh, 0x28)

    dec_sec0 = aes_ctr_crypt(bytes(meta_nca[s_off : s_off + s_sz]), dec_key, ctr_upper, s_off)
    assert hashlib.sha256(dec_sec0[h_off : h_off + h_sz]).digest() == bytes(fsh[0x08:0x28])

    meta_files = parse_pfs0(dec_sec0[pfs_off : pfs_off + pfs_sz])
    new_meta_files = []
    for name, content in meta_files:
        if name.endswith(".cnmt"):
            cnmt = bytearray(content)
            ext_hdr_sz, content_cnt = struct.unpack_from("<HH", cnmt, 0x0E)
            entries_off = 0x20 + ext_hdr_sz
            updated = 0
            for i in range(content_cnt):
                eo = entries_off + i * 0x38
                old_id = bytes(cnmt[eo + 0x20 : eo + 0x30])
                if old_id in old_to_new:
                    n_sha, n_id, n_sz = old_to_new[old_id]
                    cnmt[eo : eo + 0x20] = n_sha
                    cnmt[eo + 0x20 : eo + 0x30] = n_id
                    cnmt[eo + 0x30 : eo + 0x36] = n_sz.to_bytes(6, "little")
                    updated += 1
            print(f"  Updated {name}: {updated}/{content_cnt} content records")
            new_meta_files.append((name, bytes(cnmt)))
        else:
            new_meta_files.append((name, content))

    new_pfs0 = build_pfs0(new_meta_files, align=0x20)
    new_ht = build_pfs0_hash_table(new_pfs0, blk_sz)
    new_sec0_plain = bytearray(s_sz)
    new_sec0_plain[h_off : h_off + len(new_ht)] = new_ht
    new_sec0_plain[pfs_off : pfs_off + len(new_pfs0)] = new_pfs0

    fsh[0x08:0x28] = hashlib.sha256(new_ht).digest()
    struct.pack_into("<Q", fsh, 0x38, len(new_ht))
    struct.pack_into("<Q", fsh, 0x48, len(new_pfs0))
    hdr[0x400:0x600] = fsh
    hdr[0x280:0x2A0] = hashlib.sha256(bytes(fsh)).digest()
    hdr[0x204] = target_dist

    meta_nca[:0xC00] = nca_xts_crypt(bytes(hdr), keys["header_key"], encrypt=True)
    meta_nca[s_off : s_off + s_sz] = aes_ctr_crypt(bytes(new_sec0_plain), dec_key, ctr_upper, s_off)
    meta_sha = hashlib.sha256(meta_nca).digest()
    return bytes(meta_nca), meta_sha, meta_sha[:16]


def process_nsp_for_xci(
    nsp_path: str,
    keys: dict[str, bytes],
    patch_program: bool,
    mult: int,
    potions: int,
    draw: int,
    campfire_uses: int = 3,
    unlimited_flat_purge: bool = True,
    disable_tutorial: bool = True,
) -> list[tuple[str, bytes | bytearray]]:
    entries = read_nsp_entries(nsp_path)
    print(f"Processing NSP: {os.path.basename(nsp_path)} ({len(entries)} entries, patch_program={patch_program})")
    titlekeys: dict[bytes, bytes] = {}
    orig_meta_bytes = None
    nca_entries: list[tuple[str, int, int]] = []

    with open(nsp_path, "rb") as f:
        for name, off, sz in entries:
            if name.endswith(".tik"):
                f.seek(off)
                rid, tk = decrypt_ticket_titlekey(f.read(sz), keys)
                titlekeys[rid] = tk
            elif name.endswith(".cnmt.nca"):
                f.seek(off)
                orig_meta_bytes = f.read(sz)
            elif name.endswith(".nca"):
                nca_entries.append((name, off, sz))

        old_to_new: dict[bytes, tuple[bytes, bytes, int]] = {}
        out_ncas: list[tuple[str, bytes | bytearray]] = []
        for name, off, sz in nca_entries:
            f.seek(off)
            raw = bytearray(f.read(sz))
            old_id = bytes.fromhex(name.split(".")[0])
            hdr_peek = nca_xts_crypt(bytes(raw[:0xC00]), keys["header_key"], encrypt=False)
            ctype = hdr_peek[0x205]
            if ctype == 0 and patch_program:
                print(f"  Patching Program NCA {name} ({sz / 1048576:.2f} MiB)...")
                new_sha, new_id = patch_program_nca_bytes(
                    raw,
                    keys,
                    titlekeys,
                    mult,
                    potions,
                    draw,
                    campfire_uses=campfire_uses,
                    unlimited_flat_purge=unlimited_flat_purge,
                    disable_tutorial=disable_tutorial,
                    target_dist=1,
                )
            else:
                new_sha, new_id = convert_nca_header(raw, keys, target_dist=1)
            old_to_new[old_id] = (new_sha, new_id, len(raw))
            out_ncas.append((f"{new_id.hex()}.nca", raw))

    assert orig_meta_bytes is not None
    meta_bytes, _, meta_id = rebuild_cnmt_nca(orig_meta_bytes, keys, titlekeys, old_to_new, target_dist=1)
    out_ncas.append((f"{meta_id.hex()}.cnmt.nca", meta_bytes))
    return out_ncas


def build_hfs0_header(items: list[tuple[str, int, int, bytes]], align: int = 0x200) -> bytes:
    str_table = bytearray()
    str_offs = []
    for name, _, _, _ in items:
        str_offs.append(len(str_table))
        str_table += name.encode("utf-8") + b"\x00"
    hdr_raw = 16 + len(items) * 0x40 + len(str_table)
    pad = (align - (hdr_raw % align)) % align
    str_table += b"\x00" * pad

    entries = bytearray()
    cur_off = 0
    for (_, sz, hsz, sha), s_off in zip(items, str_offs):
        entries += struct.pack("<QQII8s32s", cur_off, sz, s_off, hsz, b"\x00" * 8, sha)
        cur_off += sz
    return struct.pack("<4sIII", b"HFS0", len(items), len(str_table), 0) + bytes(entries) + bytes(str_table)


def write_super_xci(out_xci: str, secure_ncas: list[tuple[str, bytes | bytearray]]) -> None:
    """Build a clean trimmed SuperXCI from scratch (Base + Patched Update NCAs in secure HFS0)."""
    empty_hfs0 = struct.pack("<4sIII", b"HFS0", 0, 0x1F0, 0) + b"\x00" * 0x1F0
    empty_sha = hashlib.sha256(empty_hfs0).digest()

    sec_meta = []
    for name, data in secure_ncas:
        hsz = min(0x200, len(data))
        sec_meta.append((name, len(data), hsz, hashlib.sha256(bytes(data[:hsz])).digest()))
    sec_hdr = build_hfs0_header(sec_meta, align=0x200)
    sec_total_sz = len(sec_hdr) + sum(len(d) for _, d in secure_ncas)

    root_items = [
        ("update", len(empty_hfs0), len(empty_hfs0), empty_sha),
        ("normal", len(empty_hfs0), len(empty_hfs0), empty_sha),
        ("secure", sec_total_sz, len(sec_hdr), hashlib.sha256(sec_hdr).digest()),
    ]
    root_hdr = build_hfs0_header(root_items, align=0x200)
    assert len(root_hdr) == 0x200

    sec_file_off = 0xF000 + len(root_hdr) + len(empty_hfs0) + len(empty_hfs0)
    total_sz = sec_file_off + sec_total_sz
    assert (sec_file_off & 0x1FF) == 0 and (total_sz & 0x1FF) == 0

    xci_hdr = bytearray(0x200)
    xci_hdr[0x100:0x104] = b"HEAD"
    struct.pack_into("<I", xci_hdr, 0x104, sec_file_off // 0x200)
    struct.pack_into("<I", xci_hdr, 0x108, 0xFFFFFFFF)
    xci_hdr[0x10C] = 0x00  # kek_index
    xci_hdr[0x10D] = 0xFA if total_sz <= (1 << 30) else 0xF8  # 1GB / 2GB cart
    xci_hdr[0x10E] = 0x00  # header_version
    xci_hdr[0x10F] = 0x00  # flags
    struct.pack_into("<Q", xci_hdr, 0x110, 0x010026300BA4A000)  # package_id
    struct.pack_into("<I", xci_hdr, 0x118, (total_sz // 0x200) - 1)  # valid_data_end_page
    struct.pack_into("<QQ", xci_hdr, 0x130, 0xF000, len(root_hdr))
    xci_hdr[0x140:0x160] = hashlib.sha256(root_hdr).digest()
    struct.pack_into("<I", xci_hdr, 0x180, 1)  # sel_sec (T1)
    struct.pack_into("<I", xci_hdr, 0x184, 2)  # sel_t1_key

    os.makedirs(os.path.dirname(os.path.abspath(out_xci)), exist_ok=True)
    with open(out_xci, "wb") as out:
        out.write(xci_hdr)
        out.write(b"\x00" * (0xF000 - 0x200))
        out.write(root_hdr)
        out.write(empty_hfs0)
        out.write(empty_hfs0)
        out.write(sec_hdr)
        for _, data in secure_ncas:
            out.write(data)
    assert os.path.getsize(out_xci) == total_sz
    print(f"Wrote SuperXCI: {out_xci} ({total_sz / 1048576:.2f} MiB)")


def verify_super_xci(
    xci_path: str,
    keys: dict[str, bytes],
    mult: int,
    potions: int,
    draw: int,
    campfire_uses: int = 3,
    unlimited_flat_purge: bool = True,
    disable_tutorial: bool = True,
) -> None:
    import capstone

    cave_map = build_switch_cave_helpers(campfire_uses)
    print(f"\n[VERIFY] Reading back SuperXCI {xci_path} ({os.path.getsize(xci_path):,} bytes)...")
    with open(xci_path, "rb") as f:
        hdr = f.read(0x200)
        assert hdr[0x100:0x104] == b"HEAD"
        sec_start = struct.unpack_from("<I", hdr, 0x104)[0] * 0x200
        valid_end = (struct.unpack_from("<I", hdr, 0x118)[0] + 1) * 0x200
        assert valid_end == os.path.getsize(xci_path), "XCI valid_end mismatch"
        hfs_off, hfs_sz = struct.unpack_from("<QQ", hdr, 0x130)
        f.seek(hfs_off)
        rh = f.read(hfs_sz)
        assert hashlib.sha256(rh).digest() == hdr[0x140:0x160], "Root HFS0 hash mismatch"

        _, nf, ss, _ = struct.unpack_from("<4sIII", rh, 0)
        db = hfs_off + 16 + nf * 0x40 + ss
        sec_off = None
        for i in range(nf):
            o, sz, so, hs, _, sha = struct.unpack_from("<QQII8s32s", rh, 16 + i * 0x40)
            name = rh[16 + nf * 0x40 + so :].split(b"\x00", 1)[0].decode()
            f.seek(db + o)
            assert hashlib.sha256(f.read(hs)).digest() == sha, f"Partition {name} hash mismatch"
            if name == "secure":
                sec_off = db + o
        assert sec_off == sec_start, f"Secure offset mismatch: {sec_off:#x} != {sec_start:#x}"

        f.seek(sec_off)
        sh_head = f.read(16)
        _, snf, sss, _ = struct.unpack("<4sIII", sh_head)
        sh_rest = f.read(snf * 0x40 + sss)
        sec_db = sec_off + 16 + snf * 0x40 + sss

        nca_map: dict[bytes, tuple[bytes, int, int]] = {}
        cnmt_list = []
        upd_main_verified = False
        base_prog_verified = False

        for i in range(snf):
            o, sz, so, hs, _, sha = struct.unpack_from("<QQII8s32s", sh_rest, i * 0x40)
            name = sh_rest[snf * 0x40 + so :].split(b"\x00", 1)[0].decode()
            f.seek(sec_db + o)
            raw = f.read(sz)
            assert hashlib.sha256(raw[:hs]).digest() == sha, f"HFS0 prefix hash mismatch: {name}"
            full_sha = hashlib.sha256(raw).digest()
            nca_id = bytes.fromhex(name.split(".")[0])
            assert full_sha[:16] == nca_id, f"NCA ID mismatch: {name} != {full_sha[:16].hex()}"
            nca_hdr = nca_xts_crypt(raw[:0xC00], keys["header_key"], encrypt=False)
            assert nca_hdr[0x200:0x204] == b"NCA3" and nca_hdr[0x204] == 1, f"Bad NCA header/dist in {name}"
            ctype = nca_hdr[0x205]
            nca_map[nca_id] = (full_sha, sz, ctype)

            if ctype == 1:
                cnmt_list.append((name, raw, nca_hdr))
            elif ctype == 0:
                dec_key = get_nca_section0_key(nca_hdr, keys, {})
                s_start, s_end = struct.unpack_from("<II", nca_hdr, 0x240)
                s_off, s_sz = s_start * 0x200, (s_end - s_start) * 0x200
                fsh = nca_hdr[0x400:0x600]
                assert hashlib.sha256(fsh).digest() == nca_hdr[0x280:0x2A0], f"Section 0 FS header hash mismatch: {name}"
                ctr_upper = struct.unpack_from("<Q", fsh, 0x140)[0]
                blk_sz, _, h_off, h_sz, pfs_off, pfs_sz = struct.unpack_from("<IIQQQQ", fsh, 0x28)
                dec_sec0 = aes_ctr_crypt(raw[s_off : s_off + s_sz], dec_key, ctr_upper, s_off)
                assert hashlib.sha256(dec_sec0[h_off : h_off + h_sz]).digest() == fsh[0x08:0x28], f"MasterHash mismatch: {name}"
                pfs_bytes = dec_sec0[pfs_off : pfs_off + pfs_sz]
                assert build_pfs0_hash_table(pfs_bytes, blk_sz) == dec_sec0[h_off : h_off + h_sz], f"Block hashes mismatch: {name}"
                exefs = dict(parse_pfs0(pfs_bytes))
                nso = exefs["main"]
                bid = nso[0x40:0x60].hex().upper()
                flags = struct.unpack_from("<I", nso, 0x0C)[0]
                t_foff, _, t_msz = struct.unpack_from("<III", nso, 0x10)
                r_foff, _, r_msz = struct.unpack_from("<III", nso, 0x20)
                d_foff, _, d_msz = struct.unpack_from("<III", nso, 0x30)
                t_csz, r_csz, d_csz = struct.unpack_from("<III", nso, 0x60)
                text_u = lz4.block.decompress(nso[t_foff : t_foff + t_csz], uncompressed_size=t_msz) if (flags & 1) else nso[t_foff : t_foff + t_csz]
                ro_u = lz4.block.decompress(nso[r_foff : r_foff + r_csz], uncompressed_size=r_msz) if (flags & 2) else nso[r_foff : r_foff + r_csz]
                data_u = lz4.block.decompress(nso[d_foff : d_foff + d_csz], uncompressed_size=d_msz) if (flags & 4) else nso[d_foff : d_foff + d_csz]
                assert hashlib.sha256(text_u).digest() == nso[0xA0:0xC0], f"NSO .text SHA-256 mismatch: {name}"
                assert hashlib.sha256(ro_u).digest() == nso[0xC0:0xE0], f"NSO .rodata SHA-256 mismatch: {name}"
                assert hashlib.sha256(data_u).digest() == nso[0xE0:0x100], f"NSO .data SHA-256 mismatch: {name}"
                if bid == UPD_BUILD_ID:
                    assert struct.unpack_from("<I", nso, 0x1C)[0] == 0 and struct.unpack_from("<I", nso, 0x2C)[0] == 0, "NSO0 module_name_offset/size non-zero!"
                    md = capstone.Cs(capstone.CS_ARCH_ARM64, capstone.CS_MODE_ARM)
                    assert text_u[GOLD_OFF : GOLD_OFF + 4] == MULT_INSNS[mult]
                    assert text_u[POTION_OFF : POTION_OFF + 4] == encode_movz_w(23, potions)
                    assert text_u[DRAW_OFF : DRAW_OFF + 4] == encode_movz_w(8, draw)
                    hook_checks = [
                        ("AbstractPlayer::gainGold", GOLD_OFF),
                        ("AbstractPlayer::<init> potions", POTION_OFF),
                        ("AbstractPlayer::initializeClass draw", DRAW_OFF),
                    ]
                    if potions > 3:
                        floor_off = float(min(510, 310 + (potions - 3) * 68))
                        fbits = struct.unpack("<I", struct.pack("<f", floor_off))[0]
                        assert text_u[TOP_PANEL_FLOOR_X_OFF : TOP_PANEL_FLOOR_X_OFF + 4] == struct.pack("<I", 0x52A00000 | ((fbits >> 16) << 5) | 8)
                        hook_checks.append(("TopPanel::setPlayerName floorX", TOP_PANEL_FLOOR_X_OFF))
                    if unlimited_flat_purge:
                        hook_checks += [
                            ("ShopScreen::init potions/clamp", SHOP_INIT_POT_OFF),
                            ("ShopScreen::init SOLD OUT tail", SHOP_INIT_TAIL_OFF),
                            ("ShopScreen::purgeCard flat 75", SHOP_PURGE_RAMP_OFF),
                            ("ShopScreen::updatePurge avail hook", SHOP_PURGE_AVAIL_OFF),
                        ]
                    if campfire_uses > 1:
                        hook_checks += [
                            ("CampfireUI::$Ctor hook", CAMPFIRE_CTOR_HOOK_OFF),
                            ("CampfireUI::update tail hook", CAMPFIRE_UI_UPD_HOOK_OFF),
                            ("CampfireSleepEffect::$Ctor sfx hook", CAMPFIRE_SLEEP_CUT_OFF),
                            ("CampfireSleepEffect::update hook", CAMPFIRE_SLEEP_HOOK_OFF),
                            ("CampfireSmithEffect::update done hook", CAMPFIRE_SMITH_HOOK_OFF),
                            ("CampfireSmithEffect::update mark hook", CAMPFIRE_SMITH_MARK_OFF),
                        ]
                    for lbl, off in hook_checks:
                        ins = next(md.disasm(text_u[off : off + 4], off))
                        print(f"  [OK] {lbl:38s} @ {off:#010x}: {ins.mnemonic} {ins.op_str}")
                    for va, (lbl, code) in cave_map.items():
                        sz = len(code)
                        ins_list = list(md.disasm(text_u[va : va + sz], va))
                        assert len(ins_list) == sz // 4, f"Disasm count mismatch in {lbl}"
                        ins_s = "; ".join(f"{i.mnemonic} {i.op_str}" for i in ins_list[:6])
                        if len(ins_list) > 6:
                            ins_s += f" ... ({len(ins_list)} insns)"
                        print(f"  [OK] {lbl:38s} @ {va:#010x}: {ins_s}")
                    if disable_tutorial:
                        for off in FTUE_TIP_OFFS:
                            assert text_u[off : off + 4] == FTUE_TRUE, f"FTUE tip @ {off:#x} not patched!"
                        ins_rst = next(md.disasm(text_u[TIP_RESET_RET_OFF : TIP_RESET_RET_OFF + 4], TIP_RESET_RET_OFF))
                        print(f"  [OK] TipTracker::refresh FTUEs         : all {len(FTUE_TIP_OFFS)} tutorial tips -> mov w2, #1 (NEOW_SKIP/NEOW_INTRO untouched)")
                        print(f"  [OK] TipTracker::reset tail-call       : {ins_rst.mnemonic} {ins_rst.op_str}")
                    upd_main_verified = True
                else:
                    print(f"  [OK] Base Program NCA verified untouched ({name}, BuildID={bid[:16]}...)")
                    base_prog_verified = True

        assert upd_main_verified and base_prog_verified, "Expected both Base and Update Program NCAs"
        assert len(cnmt_list) == 2, f"Expected 2 CNMT NCAs, got {len(cnmt_list)}"

        for cname, craw, chdr in cnmt_list:
            dec_key = get_nca_section0_key(chdr, keys, {})
            s_start, s_end = struct.unpack_from("<II", chdr, 0x240)
            s_off, s_sz = s_start * 0x200, (s_end - s_start) * 0x200
            fsh = chdr[0x400:0x600]
            ctr_upper = struct.unpack_from("<Q", fsh, 0x140)[0]
            _, _, h_off, h_sz, pfs_off, pfs_sz = struct.unpack_from("<IIQQQQ", fsh, 0x28)
            dec_sec0 = aes_ctr_crypt(craw[s_off : s_off + s_sz], dec_key, ctr_upper, s_off)
            assert hashlib.sha256(dec_sec0[h_off : h_off + h_sz]).digest() == fsh[0x08:0x28]
            for fn, cnmt in parse_pfs0(dec_sec0[pfs_off : pfs_off + pfs_sz]):
                if fn.endswith(".cnmt"):
                    ext_hdr_sz, content_cnt = struct.unpack_from("<HH", cnmt, 0x0E)
                    entries_off = 0x20 + ext_hdr_sz
                    verified_cnt = 0
                    skipped_deltas = 0
                    for i in range(content_cnt):
                        eo = entries_off + i * 0x38
                        c_sha = cnmt[eo : eo + 0x20]
                        c_id = cnmt[eo + 0x20 : eo + 0x30]
                        c_sz = int.from_bytes(cnmt[eo + 0x30 : eo + 0x36], "little")
                        c_type = cnmt[eo + 0x36]
                        if c_type == 6 and c_id not in nca_map:
                            skipped_deltas += 1
                            continue
                        assert c_id in nca_map, f"CNMT {fn} references missing NCA {c_id.hex()} (type={c_type})"
                        assert nca_map[c_id][0] == c_sha and nca_map[c_id][1] == c_sz, f"CNMT hash/size mismatch for {c_id.hex()}"
                        verified_cnt += 1
                    extra = f" ({skipped_deltas} unused DeltaFragment records)" if skipped_deltas else ""
                    print(f"  [OK] CNMT {fn}: all {verified_cnt} present content NCA hashes & sizes match{extra}")

    print("[VERIFY] SuperXCI PASSED all cryptographic, container, and ARM64 checks!")


def main():
    here = os.path.dirname(os.path.abspath(__file__))
    ap = argparse.ArgumentParser()
    ap.add_argument("--base", default=os.path.join(here, "Slay_the_Spire_Base_v0.nsp"))
    ap.add_argument("--update", default=os.path.join(here, "Slay_the_Spire_Update_v524288.nsp"))
    ap.add_argument("--keys", default="/home/chih/.local/share/eden/keys/prod.keys")
    ap.add_argument("--mult", type=int, choices=[1, 2, 3, 5], default=5)
    ap.add_argument("--potions", type=int, default=5)
    ap.add_argument("--draw", type=int, default=6)
    ap.add_argument("--campfire-uses", type=int, default=3)
    ap.add_argument("--no-unlimited-purge", action="store_true")
    ap.add_argument("--keep-tutorial", action="store_true", help="Keep vanilla tutorial popups enabled by default")
    ap.add_argument("--out", default=None)
    args = ap.parse_args()
    assert 1 <= args.potions <= 12 and 1 <= args.draw <= 10 and 1 <= args.campfire_uses <= 10
    disable_tutorial = not args.keep_tutorial
    unlimited_flat_purge = not args.no_unlimited_purge

    version = open(os.path.join(here, "VERSION"), "r", encoding="utf-8").read().strip()
    out_xci = args.out or os.path.join(here, "release", f"SlayTheSpire_Switch_v524288_mod{version}.xci")

    keys = load_prod_keys(args.keys)
    base_ncas = process_nsp_for_xci(
        args.base,
        keys,
        patch_program=False,
        mult=args.mult,
        potions=args.potions,
        draw=args.draw,
        campfire_uses=args.campfire_uses,
        unlimited_flat_purge=unlimited_flat_purge,
        disable_tutorial=disable_tutorial,
    )
    upd_ncas = process_nsp_for_xci(
        args.update,
        keys,
        patch_program=True,
        mult=args.mult,
        potions=args.potions,
        draw=args.draw,
        campfire_uses=args.campfire_uses,
        unlimited_flat_purge=unlimited_flat_purge,
        disable_tutorial=disable_tutorial,
    )

    write_super_xci(out_xci, base_ncas + upd_ncas)
    verify_super_xci(
        out_xci,
        keys,
        mult=args.mult,
        potions=args.potions,
        draw=args.draw,
        campfire_uses=args.campfire_uses,
        unlimited_flat_purge=unlimited_flat_purge,
        disable_tutorial=disable_tutorial,
    )


if __name__ == "__main__":
    main()
