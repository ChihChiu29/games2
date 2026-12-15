#!/usr/bin/env python3
"""Patch Slay the Spire Android APK (v2.6.1) with:
  - 5x Gold multiplier (configurable via --mult)
  - 5 starting potion slots (vanilla 3; A11+ = 4)
  - 6 cards drawn per turn (vanilla 5)
  - Unlimited flat-price (75g base) Card Removal at Shop (clamps pre-mod saves to 75g on Shop entry,
    preserves Smiling Mask / Courier / Membership Card discounts, and auto-flips to SOLD OUT when 0 removable cards remain)
  - 3x Rest/Smith mix per Rest Site (refreshes SmithOption bidirectionally including Dream Catcher / FastCardObtainEffect,
    defers CampfireUI::reopen while Dream Catcher CardRewardScreen is open, prevents Coffee Dripper + 0-upgradable
    softlocks, prevents Smith-cancel <0.49s quick-click race & premature fire audio cutoff on both Rest and Smith,
    supports early Proceed exit, and hides ProceedButton whenever ConfirmButton or option fade is active)
  - All 11 FTUE tutorial popups disabled on fresh installs, existing saves, and after Settings -> Reset Tutorials

Also strips unpatched 32-bit `lib/armeabi-v7a/libSpire_ANDROID.so` + ApkVision `libAPKVISION.so`/`libapkvisionorg.so`,
strips all 47 dead ApkVision LGL Mod Menu `Lcom/android/support/*` classes from `classes3.dex` via `d8`,
replaces the ApkVision Dex2C wrapper in `classes4.dex` with a clean `MyLoaderActivity` + `SpireLicensingServiceCallback`,
extends ELF `PT_LOAD[4].p_memsz` / `.bss` `sh_size` (`+0xA0`) to formally cover `0x03F5F400..0x03F5F40F`,
aligns with official `zipalign -p -f 4`, and signs with official `apksigner` (v1 + v2 + v3).

Usage:
    python3 patch_sts_apk.py [--mult 1|2|3|5] [--potions 5] [--draw 6] [--campfire-uses 3]
"""
import argparse
import glob
import hashlib
import os
import struct
import subprocess
import tempfile
import zipfile
import zlib

DIR = os.path.dirname(os.path.abspath(__file__))
SRC_APK = os.path.join(DIR, "Slay-the-Spire-v2.6.1-full-apkvision.apk")
OUT_DIR = os.path.join(DIR, "release")
KEY_DIR = "/home/chih/Workspace/git/games2/game_mods/common"

SDK_ROOT = "/home/chih/Android/Sdk"
BUILD_TOOLS = os.path.join(SDK_ROOT, "build-tools/36.1.0")
ANDROID_JAR = os.path.join(SDK_ROOT, "platforms/android-35/android.jar")
JAVA_HOME = "/home/chih/Tools/android-studio/jbr"

SO_NAME = "lib/arm64-v8a/libSpire_ANDROID.so"
GOLD_OFF = 0x27248D0
GOLD_ORIG = bytes.fromhex("f403012a")  # mov w20, w1

MULT_INSNS = {
    1: bytes.fromhex("f403012a"),  # mov w20, w1 (1x)
    2: bytes.fromhex("3400010b"),  # add w20, w1, w1 (2x)
    3: bytes.fromhex("3404010b"),  # add w20, w1, w1, lsl #1 (3x)
    5: bytes.fromhex("3408010b"),  # add w20, w1, w1, lsl #2 (5x)
}

POTION_OFF = 0x271F230
POTION_ORIG = bytes.fromhex("77008052")  # mov w23, #3

# TopPanel::setPlayerName() floorX offset from potionX (310.0f -> 446.0f for 5+2=7 potions with Potion Belt)
TOP_PANEL_FLOOR_X_VA = 0x02BA5068
TOP_PANEL_FLOOR_X_ORIG = bytes.fromhex("6873a852")  # mov w8, #0x439b0000 (310.0f)

DRAW_OFF = 0x2720088
DRAW_ORIG = bytes.fromhex("883a40b9")  # ldr w8, [x20, #0x38]

# ELF .text VA - file_offset == 0x4000 in libSpire_ANDROID.so
VA_TO_FOFF = -0x4000

# Shop unlimited card removal (flat 75g base price + pre-mod save clamp + auto SOLD OUT when 0 removable cards remain)
SHOP_INIT_POT_VA = 0x02B5493C
SHOP_INIT_POT_ORIG = bytes.fromhex("49314494")    # bl #0x3c60e60 (ShopScreen::initPotions@plt)
SHOP_INIT_TAIL_VA = 0x02B54ABC
SHOP_INIT_TAIL_ORIG = bytes.fromhex("f44f44a9")   # ldp x20, x19, [sp, #0x40]
SHOP_PURGE_RAMP_VA = 0x02B56C60
SHOP_PURGE_RAMP_ORIG = bytes.fromhex("29650011")  # add w9, w9, #0x19
SHOP_PURGE_AVAIL_VA = 0x02B57214
SHOP_PURGE_AVAIL_ORIG = bytes.fromhex("1f810139") # strb wzr, [x8, #0x60]

# Rest site multi-use hooks
CAMPFIRE_CTOR_HOOK_VA = 0x02A0AA38
CAMPFIRE_CTOR_HOOK_ORIG = bytes.fromhex("1f010039")     # strb wzr, [x8]
CAMPFIRE_UI_UPD_HOOK_VA = 0x02A0BC88
CAMPFIRE_UI_UPD_HOOK_ORIG = bytes.fromhex("f44f44a9")   # ldp x20, x19, [sp, #0x40]
CAMPFIRE_SLEEP_CUT_VA = 0x02BCCEDC
CAMPFIRE_SLEEP_CUT_ORIG = bytes.fromhex("20013fd6")     # blr x9 (RestRoom::cutFireSound in CampfireSleepEffect::<init>)
CAMPFIRE_SLEEP_HOOK_VA = 0x02BCD4F4
CAMPFIRE_SLEEP_HOOK_ORIG = bytes.fromhex("083800b9")    # str w8, [x0, #0x38]
CAMPFIRE_SMITH_HOOK_VA = 0x02BCF2BC
CAMPFIRE_SMITH_HOOK_ORIG = bytes.fromhex("083800b9")    # str w8, [x0, #0x38]
CAMPFIRE_SMITH_MARK_VA = 0x02BCF524
CAMPFIRE_SMITH_MARK_ORIG = bytes.fromhex("fdfeff17")    # b #0x2bcf118
CAMPFIRE_SMITH_CONT_VA = 0x02BCF118
CAMPFIRE_SMITH_CUT_VA = 0x02BCF2C0
CAMPFIRE_SMITH_EPI_VA = 0x02BCF2F4

# Code cave in 100% unreferenced C function `jsmn_parse` (VA 0x03AE41AC..0x03AE47FC, 1,616 bytes:
# verified 0 branch xrefs, 0 .rela.plt entries, 0 .rela.dyn entries, 0 raw pointer literals anywhere in ELF!)
CAVE_BASE_VA = 0x03AE41B0
CAVE_TOTAL_MAX = 0x64C
CAVE_INIT_ORIG = bytes.fromhex("f44f01a9e80300aa")
CAVE_INIT_VA = 0x03AE41B0
CAVE_REFRESH_SMITH_VA = 0x03AE41E0
CAVE_COMPLETE_VA = 0x03AE4390
CAVE_UI_UPD_VA = 0x03AE4450
CAVE_PURGE_DONE_VA = 0x03AE4580
CAVE_SMITH_MARK_VA = 0x03AE45F0
CAVE_SMITH_DONE_VA = 0x03AE4600
CAVE_SHOP_INIT_POT_VA = 0x03AE4630
CAVE_SHOP_INIT_TAIL_VA = 0x03AE4670
CAVE_SLEEP_CUT_VA = 0x03AE46A0

# 16-byte .bss state inside LOAD 04 RW segment (formally covered by +0xA0 p_memsz/.bss extension):
# [+0]=uses_left, [+4]=uses_done, [+8]=pending_reopen, [+12]=last_deck_size
CAMPFIRE_STATE_VA = 0x03F5F400

# Resolved direct VAs, PLTs & GOTs in libSpire_ANDROID.so
PLAYER_STATIC_VA = 0x03E88F30               # AbstractDungeon::player
IS_SCREEN_UP_STATIC_VA = 0x03E891C8         # AbstractDungeon::isScreenUp (bool)
OVERLAY_MENU_STATIC_VA = 0x03E891D0         # AbstractDungeon::overlayMenu
MIDAS_STR_GOT_VA = 0x03CEA240               # GOT slot holding &__String_4E99284D_Midas
PURGE_COST_GOT_VA = 0x03D004E8              # GOT slot holding &ShopScreen::purgeCost
SHOP_INIT_POTIONS_PLT_VA = 0x03C60E60       # ShopScreen$_initPotions_Void@plt
GET_CURR_ROOM_PLT_VA = 0x03C4FF70           # AbstractDungeon$_$S_getCurrRoom@plt
MOD_IS_ENABLED_VA = 0x028715B0              # ModHelper$_$S_isModEnabled
CAMPFIRE_REOPEN_VA = 0x02A0D7EC             # CampfireUI$_reopen_Void
SMITH_UPD_USABILITY_VA = 0x02B846B4         # SmithOption$_updateUsability_Void
PROCEED_HIDE_INST_VA = 0x02B7B040           # ProceedButton$_hideInstantly_Void
CG_GET_UPGRADABLE_VA = 0x026C315C           # CardGroup$_get_UpgradableCards_CardGroup
CG_GET_PURGEABLE_VA = 0x026C346C            # CardGroup$_get_PurgeableCards_CardGroup
CG_WITHOUT_BOTTLED_VA = 0x026C49A4          # CardGroup$_$S_getGroupWithoutBottledCards

# TipTracker::refresh() & TipTracker::reset() — all 11 FTUE tutorial flags (leaving NEOW_SKIP & NEOW_INTRO untouched)
TIP_REFRESH_VA = 0x02892950
TIP_RESET_RET_VA = 0x02894364
TIP_RESET_RET_ORIG = bytes.fromhex("c0035fd6")  # ret (tail-branches to TipTracker::refresh)
FTUE_TIP_VAS = [
    0x02892A60,  # NO_FTUE
    0x02892AAC,  # COMBAT_TIP
    0x02892AF8,  # BLOCK_TIP ("BLOCK TIP")
    0x02892B44,  # POWER_TIP
    0x02892B90,  # M_POWER_TIP
    0x02892BDC,  # ENERGY_USE_TIP
    0x02892C50,  # SHUFFLE_TIP
    0x02892CB8,  # POTION_TIP
    0x02892D04,  # CARD_REWARD_TIP
    0x02892D50,  # INTENT_TIP
    0x02892DA8,  # RELIC_TIP
]
FTUE_ORIG = bytes.fromhex("02000012")  # and w2, w0, #1
FTUE_TRUE = bytes.fromhex("22008052")  # mov w2, #1

STUB_INTERFACE_JAVA = """\
package com.google.licensingservicehelper;
import android.app.PendingIntent;
public interface LicensingServiceCallback {
    void allow(String s);
    void dontAllow(PendingIntent pi);
    void applicationError(String s);
}
"""

MY_LOADER_ACTIVITY_JAVA = """\
package com.humble.SlayTheSpire;
import android.app.NativeActivity;
import android.os.Bundle;
public class MyLoaderActivity extends NativeActivity {
    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
    }
}
"""

LICENSING_CALLBACK_JAVA = """\
package com.humble.SlayTheSpire;
import android.app.NativeActivity;
import android.app.PendingIntent;
import com.google.licensingservicehelper.LicensingServiceCallback;

class SpireLicensingServiceCallback implements LicensingServiceCallback {
    public static String CACHE_LIC_DATE = "SPIRE_LIC_DATE_CHECKED";
    public static String CACHE_LIC_VAL = "SPIRE_LIC_VALUE";
    private NativeActivity nActivity;

    public SpireLicensingServiceCallback(NativeActivity activity) {
        this.nActivity = activity;
    }

    @Override
    public void allow(String s) {}

    @Override
    public void dontAllow(PendingIntent pi) {}

    @Override
    public void applicationError(String s) {}

    public static void onDestroy() {}
}
"""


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


def extend_elf_bss_bounds(so: bytearray, min_end_va: int = 0x03F5F420) -> None:
    """Extend PT_LOAD[4].p_memsz and .bss sh_size so CAMPFIRE_STATE_VA is strictly inside ELF segment bounds."""
    e_phoff, e_shoff = struct.unpack_from("<QQ", so, 0x20)
    e_phentsize, e_phnum, e_shentsize, e_shnum, e_shstrndx = struct.unpack_from("<HHHHH", so, 0x36)

    po4 = e_phoff + 4 * e_phentsize
    p_type, _, _, p_vaddr, _, _, p_memsz, _ = struct.unpack_from("<IIQQQQQQ", so, po4)
    assert p_type == 1 and p_vaddr == 0x03D98430 and p_vaddr + p_memsz == 0x03F5F380
    new_memsz = min_end_va - p_vaddr
    struct.pack_into("<Q", so, po4 + 0x28, new_memsz)

    shstr_off, shstr_sz = struct.unpack_from("<QQ", so, e_shoff + e_shstrndx * e_shentsize + 0x18)
    shstr = bytes(so[shstr_off : shstr_off + shstr_sz])
    patched_sh = False
    for idx in range(e_shnum):
        sho = e_shoff + idx * e_shentsize
        sh_name, sh_type, _, sh_addr, _, sh_size = struct.unpack_from("<IIQQQQ", so, sho)
        nm = shstr[sh_name : shstr.find(0, sh_name)].decode("utf-8", errors="replace")
        if nm == ".bss" and sh_type == 8:
            assert sh_addr + sh_size == 0x03F5F380
            struct.pack_into("<Q", so, sho + 0x20, min_end_va - sh_addr)
            patched_sh = True
    assert patched_sh, "Failed to locate .bss section header"


def build_cave_helpers(uses: int) -> dict[int, tuple[str, bytes]]:
    st_off = CAMPFIRE_STATE_VA & 0xFFF        # 0x400
    pl_off = PLAYER_STATIC_VA & 0xFFF         # 0xF30
    su_off = IS_SCREEN_UP_STATIC_VA & 0xFFF   # 0x1C8
    om_off = OVERLAY_MENU_STATIC_VA & 0xFFF   # 0x1D0
    mi_off = MIDAS_STR_GOT_VA & 0xFFF         # 0x240
    pc_off = PURGE_COST_GOT_VA & 0xFFF        # 0x4E8

    # 1. helper_campfire_init @ CAVE_INIT_VA (preserves x0 = this!)
    init_code = assemble_arm64(CAVE_INIT_VA, [
        "1f010039",                                                         # strb wzr, [x8] (CampfireUI.hidden = false)
        lambda pc, _: encode_adrp(pc, CAMPFIRE_STATE_VA, 9),                # adrp x9, CAMPFIRE_STATE_VA
        encode_movz_w(10, uses),                                            # mov  w10, #uses
        encode_movn_w(11, 0),                                               # mov  w11, #-1
        encode_str_w_uoff(10, 9, st_off),                                   # str  w10, [x9, #0x400] (uses_left = uses)
        encode_str_w_uoff(31, 9, st_off + 4),                               # str  wzr, [x9, #0x404] (uses_done = 0)
        encode_str_w_uoff(31, 9, st_off + 8),                               # str  wzr, [x9, #0x408] (pending_reopen = 0)
        encode_str_w_uoff(11, 9, st_off + 12),                              # str  w11, [x9, #0x40c] (last_deck_size = -1)
        "c0035fd6",                                                         # ret
    ])

    # 2. helper_campfire_refresh_smith @ CAVE_REFRESH_SMITH_VA
    # Entry: x0 = CampfireUI* ui -> Returns w0 = 1 if >=1 usable button, 0 if 0 usable buttons
    refresh_code = assemble_arm64(CAVE_REFRESH_SMITH_VA, [
        "fd7bbca9",                                                         # stp  x29, x30, [sp, #-0x40]!
        "f35301a9",                                                         # stp  x19, x20, [sp, #0x10]
        "f55b02a9",                                                         # stp  x21, x22, [sp, #0x20]
        "f76303a9",                                                         # stp  x23, x24, [sp, #0x30]
        "f40300aa",                                                         # mov  x20, x0 (campfireUI)
        lambda pc, L: encode_cbz(pc, L["L_ret_zero"], 20, True, False),     # cbz  x20, L_ret_zero

        # Load player (x22) and masterDeck
        lambda pc, _: encode_adrp(pc, PLAYER_STATIC_VA, 9),                 # adrp x9, AbstractDungeon::player
        encode_ldr_x_uoff(22, 9, pl_off),                                   # ldr  x22, [x9, #0xf30]
        lambda pc, L: encode_cbz(pc, L["L_check_btns"], 22, True, False),   # cbz  x22, L_check_btns
        encode_ldr_x_uoff(0, 22, 0x188),                                    # ldr  x0, [x22, #0x188] (masterDeck)
        lambda pc, L: encode_cbz(pc, L["L_check_btns"], 0, True, False),    # cbz  x0, L_check_btns
        encode_ldr_x_uoff(9, 0, 0x10),                                      # ldr  x9, [x0, #0x10] (masterDeck.group)
        lambda pc, L: encode_cbz(pc, L["L_skip_dsz"], 9, True, False),      # cbz  x9, L_skip_dsz
        encode_ldr_w_uoff(10, 9, 0x18),                                     # ldr  w10, [x9, #0x18] (masterDeck._size)
        lambda pc, _: encode_adrp(pc, CAMPFIRE_STATE_VA, 11),               # adrp x11, CAMPFIRE_STATE_VA
        encode_str_w_uoff(10, 11, st_off + 12),                             # str  w10, [x11, #0x40c] (last_deck_size)
        "L_skip_dsz:",
        lambda pc, _: encode_b(pc, CG_GET_UPGRADABLE_VA, link=True),        # bl   CardGroup::getUpgradableCards
        lambda pc, L: encode_cbz(pc, L["L_check_btns"], 0, True, False),    # cbz  x0, L_check_btns
        encode_ldr_x_uoff(9, 0, 0x10),                                      # ldr  x9, [x0, #0x10] (upg.group)
        lambda pc, L: encode_cbz(pc, L["L_check_btns"], 9, True, False),    # cbz  x9, L_check_btns
        encode_ldr_w_uoff(23, 9, 0x18),                                     # ldr  w23, [x9, #0x18] (upg_count)

        # Fetch buttons[1] (SmithOption -> x21)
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
        encode_strb_uoff(31, 21, 0x48),                                     # strb wzr, [x21, #0x48] (usable = false)
        "e00315aa",                                                         # mov  x0, x21
        "e1031f2a",                                                         # mov  w1, wzr
        lambda pc, _: encode_b(pc, SMITH_UPD_USABILITY_VA, link=True),      # bl   SmithOption::updateUsability(false)
        lambda pc, L: encode_b(pc, L["L_check_btns"], link=False),          # b    L_check_btns

        # Case B: >= 1 upgradable cards -> enable if currently disabled and allowed by Midas & player.relics
        "L_has_upg:",
        lambda pc, L: encode_cbz(pc, L["L_check_btns"], 10, False, True),   # cbnz w10, L_check_btns
        lambda pc, _: encode_adrp(pc, MIDAS_STR_GOT_VA, 8),                 # adrp x8, MIDAS_STR_GOT_VA
        encode_ldr_x_uoff(8, 8, mi_off),                                    # ldr  x8, [x8, #0x240]
        lambda pc, L: encode_cbz(pc, L["L_rel_chk"], 8, True, False),       # cbz  x8, L_rel_chk
        encode_ldr_x_uoff(0, 8, 0),                                         # ldr  x0, [x8] ("Midas")
        lambda pc, L: encode_cbz(pc, L["L_rel_chk"], 0, True, False),       # cbz  x0, L_rel_chk
        lambda pc, _: encode_b(pc, MOD_IS_ENABLED_VA, link=True),           # bl   ModHelper::isModEnabled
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
        encode_ldr_x_uoff(10, 9, 0x310),                                    # ldr  x10, [x9, #0x310] (canUseCampfireOption)
        encode_ldrb_uoff(9, 9, 0x318),                                      # ldrb w9, [x9, #0x318]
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
        encode_strb_uoff(1, 21, 0x48),                                      # strb w1, [x21, #0x48] (usable = true)
        "e00315aa",                                                         # mov  x0, x21
        lambda pc, _: encode_b(pc, SMITH_UPD_USABILITY_VA, link=True),      # bl   SmithOption::updateUsability(true)

        # Scan buttons[0..size-1] for any opt.usable != 0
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

    # 3. helper_campfire_complete @ CAVE_COMPLETE_VA (Entry: x0 = RestRoom* room, w8 = 2)
    done_code = assemble_arm64(CAVE_COMPLETE_VA, [
        "fd7bbea9",                                                         # stp  x29, x30, [sp, #-0x20]!
        "f35301a9",                                                         # stp  x19, x20, [sp, #0x10]
        "f30300aa",                                                         # mov  x19, x0 (room)
        "744e40f9",                                                         # ldr  x20, [x19, #0x98] (campfireUI)
        lambda pc, L: encode_cbz(pc, L["L_finish_zero"], 20, True, False),  # cbz  x20, L_finish_zero
        lambda pc, _: encode_adrp(pc, CAMPFIRE_STATE_VA, 9),                # adrp x9, CAMPFIRE_STATE_VA
        encode_ldr_w_uoff(10, 9, st_off),                                   # ldr  w10, [x9, #0x400] (uses_left)
        "4a050071",                                                         # subs w10, w10, #1
        lambda pc, L: encode_b_cond(pc, L["L_finish_zero"], 0xD),           # b.le L_finish_zero

        # Uses remain (>= 1): check if Dream Catcher opened CardRewardScreen (isScreenUp != 0)
        encode_movz_w(11, 1),                                               # mov  w11, #1
        encode_str_w_uoff(10, 9, st_off),                                   # str  w10, [x9, #0x400] (uses_left)
        encode_str_w_uoff(11, 9, st_off + 4),                               # str  w11, [x9, #0x404] (uses_done = 1)
        lambda pc, _: encode_adrp(pc, IS_SCREEN_UP_STATIC_VA, 12),          # adrp x12, AbstractDungeon::isScreenUp
        encode_ldrb_uoff(12, 12, su_off),                                   # ldrb w12, [x12, #0x1c8]
        lambda pc, L: encode_cbz(pc, L["L_reopen_now"], 12, False, False),  # cbz  w12, L_reopen_now

        # Deferred reopen while CardRewardScreen is up
        encode_str_w_uoff(11, 9, st_off + 8),                               # str  w11, [x9, #0x408] (pending_reopen = 1)
        encode_movz_w(8, 3),                                                # mov  w8, #3 (INCOMPLETE)
        encode_str_w_uoff(8, 19, 0x38),                                     # str  w8, [x19, #0x38]
        lambda pc, L: encode_b(pc, L["L_ret"], link=False),                 # b    L_ret

        "L_reopen_now:",
        encode_str_w_uoff(31, 9, st_off + 8),                               # str  wzr, [x9, #0x408] (pending_reopen = 0)
        "e00314aa",                                                         # mov  x0, x20 (campfireUI)
        lambda pc, _: encode_b(pc, CAVE_REFRESH_SMITH_VA, link=True),       # bl   helper_campfire_refresh_smith
        lambda pc, L: encode_cbz(pc, L["L_finish_zero"], 0, False, False),  # cbz  w0, L_finish_zero (0 usable options)
        encode_movz_w(8, 2),                                                # mov  w8, #2 (COMPLETE)
        encode_str_w_uoff(8, 19, 0x38),                                     # str  w8, [x19, #0x38]
        "e00314aa",                                                         # mov  x0, x20
        lambda pc, _: encode_b(pc, CAMPFIRE_REOPEN_VA, link=True),          # bl   CampfireUI::reopen
        lambda pc, L: encode_b(pc, L["L_ret"], link=False),                 # b    L_ret

        "L_finish_zero:",
        "e00314aa",                                                         # mov  x0, x20
        lambda pc, L: encode_cbz(pc, L["L_no_ui"], 20, True, False),        # cbz  x20, L_no_ui
        lambda pc, _: encode_b(pc, CAVE_REFRESH_SMITH_VA, link=True),       # bl   helper_campfire_refresh_smith
        "L_no_ui:",
        encode_movz_w(8, 2),                                                # mov  w8, #2 (COMPLETE)
        encode_str_w_uoff(8, 19, 0x38),                                     # str  w8, [x19, #0x38]
        lambda pc, _: encode_adrp(pc, CAMPFIRE_STATE_VA, 9),                # adrp x9, CAMPFIRE_STATE_VA
        encode_str_w_uoff(31, 9, st_off),                                   # str  wzr, [x9, #0x400]
        encode_str_w_uoff(31, 9, st_off + 4),                               # str  wzr, [x9, #0x404]
        encode_str_w_uoff(31, 9, st_off + 8),                               # str  wzr, [x9, #0x408]

        "L_ret:",
        "f35341a9",                                                         # ldp  x19, x20, [sp, #0x10]
        "fd7bc2a8",                                                         # ldp  x29, x30, [sp], #0x20
        "c0035fd6",                                                         # ret
    ])

    # 4. helper_campfire_ui_update_tail @ CAVE_UI_UPD_VA (x19 = CampfireUI*, x21 = &CampfireUI.hidden)
    ui_upd_code = assemble_arm64(CAVE_UI_UPD_VA, [
        lambda pc, _: encode_adrp(pc, CAMPFIRE_STATE_VA, 8),                # adrp x8, CAMPFIRE_STATE_VA
        encode_ldr_w_uoff(9, 8, st_off),                                    # ldr  w9, [x8, #0x400] (uses_left)
        encode_ldr_w_uoff(10, 8, st_off + 4),                               # ldr  w10, [x8, #0x404] (uses_done)
        encode_cmp_w_imm(9, 1),                                             # cmp  w9, #1
        lambda pc, L: encode_b_cond(pc, L["L_epi"], 0xB),                   # b.lt L_epi
        lambda pc, L: encode_cbz(pc, L["L_epi"], 10, False, False),         # cbz  w10, L_epi

        # Check deferred Dream Catcher reopen
        encode_ldr_w_uoff(11, 8, st_off + 8),                               # ldr  w11, [x8, #0x408] (pending_reopen)
        lambda pc, L: encode_cbz(pc, L["L_normal"], 11, False, False),      # cbz  w11, L_normal
        lambda pc, _: encode_adrp(pc, IS_SCREEN_UP_STATIC_VA, 12),          # adrp x12, AbstractDungeon::isScreenUp
        encode_ldrb_uoff(12, 12, su_off),                                   # ldrb w12, [x12, #0x1c8]
        lambda pc, L: encode_cbz(pc, L["L_incomplete"], 12, False, True),   # cbnz w12, L_incomplete
        encode_str_w_uoff(31, 8, st_off + 8),                               # str  wzr, [x8, #0x408] (pending_reopen = 0)
        "e00313aa",                                                         # mov  x0, x19 (campfireUI)
        lambda pc, _: encode_b(pc, CAVE_REFRESH_SMITH_VA, link=True),       # bl   helper_campfire_refresh_smith
        lambda pc, L: encode_cbz(pc, L["L_pend_done"], 0, False, False),    # cbz  w0, L_pend_done
        "e00313aa",                                                         # mov  x0, x19
        lambda pc, _: encode_b(pc, CAMPFIRE_REOPEN_VA, link=True),          # bl   CampfireUI::reopen
        lambda pc, L: encode_b(pc, L["L_set_complete"], link=False),        # b    L_set_complete
        "L_pend_done:",
        lambda pc, _: encode_adrp(pc, CAMPFIRE_STATE_VA, 8),                # adrp x8, CAMPFIRE_STATE_VA
        encode_str_w_uoff(31, 8, st_off),                                   # str  wzr, [x8, #0x400]
        encode_str_w_uoff(31, 8, st_off + 4),                               # str  wzr, [x8, #0x404]
        lambda pc, L: encode_b(pc, L["L_set_complete"], link=False),        # b    L_set_complete

        "L_normal:",
        encode_ldr_x_uoff(11, 19, 0x80),                                    # ldr  x11, [x19, #0x80] (touchOption)
        lambda pc, L: encode_cbz(pc, L["L_incomplete"], 11, True, True),    # cbnz x11, L_incomplete
        "a8024039",                                                         # ldrb w8, [x21] (CampfireUI.hidden)
        lambda pc, L: encode_cbz(pc, L["L_epi"], 8, False, True),           # cbnz w8, L_epi
        "69464039",                                                         # ldrb w9, [x19, #0x11] (somethingSelected)
        lambda pc, L: encode_cbz(pc, L["L_incomplete"], 9, False, True),    # cbnz w9, L_incomplete

        # O(1) masterDeck._size check (catches FastCardObtainEffect adding Dream Catcher card 1 frame after close)
        lambda pc, _: encode_adrp(pc, PLAYER_STATIC_VA, 8),                 # adrp x8, AbstractDungeon::player
        encode_ldr_x_uoff(8, 8, pl_off),                                    # ldr  x8, [x8, #0xf30]
        lambda pc, L: encode_cbz(pc, L["L_set_complete"], 8, True, False),  # cbz  x8, L_set_complete
        encode_ldr_x_uoff(8, 8, 0x188),                                     # ldr  x8, [x8, #0x188] (masterDeck)
        lambda pc, L: encode_cbz(pc, L["L_set_complete"], 8, True, False),  # cbz  x8, L_set_complete
        encode_ldr_x_uoff(8, 8, 0x10),                                      # ldr  x8, [x8, #0x10] (group)
        lambda pc, L: encode_cbz(pc, L["L_set_complete"], 8, True, False),  # cbz  x8, L_set_complete
        encode_ldr_w_uoff(8, 8, 0x18),                                      # ldr  w8, [x8, #0x18] (_size)
        lambda pc, _: encode_adrp(pc, CAMPFIRE_STATE_VA, 9),                # adrp x9, CAMPFIRE_STATE_VA
        encode_ldr_w_uoff(10, 9, st_off + 12),                              # ldr  w10, [x9, #0x40c] (last_deck_size)
        encode_cmp_w_reg(8, 10),                                            # cmp  w8, w10
        lambda pc, L: encode_b_cond(pc, L["L_set_complete"], 0x0),          # b.eq L_set_complete
        "e00313aa",                                                         # mov  x0, x19 (campfireUI)
        lambda pc, _: encode_b(pc, CAVE_REFRESH_SMITH_VA, link=True),       # bl   helper_campfire_refresh_smith

        "L_set_complete:",
        lambda pc, _: encode_b(pc, GET_CURR_ROOM_PLT_VA, link=True),        # bl   AbstractDungeon::getCurrRoom
        lambda pc, L: encode_cbz(pc, L["L_epi"], 0, True, False),           # cbz  x0, L_epi
        encode_movz_w(8, 2),                                                # mov  w8, #2 (COMPLETE)
        "083800b9",                                                         # str  w8, [x0, #0x38]
        lambda pc, L: encode_b(pc, L["L_epi"], link=False),                 # b    L_epi

        "L_incomplete:",
        lambda pc, _: encode_b(pc, GET_CURR_ROOM_PLT_VA, link=True),        # bl   AbstractDungeon::getCurrRoom
        lambda pc, L: encode_cbz(pc, L["L_hide_p"], 0, True, False),        # cbz  x0, L_hide_p
        encode_movz_w(8, 3),                                                # mov  w8, #3 (INCOMPLETE)
        "083800b9",                                                         # str  w8, [x0, #0x38]
        "L_hide_p:",
        lambda pc, _: encode_adrp(pc, OVERLAY_MENU_STATIC_VA, 8),           # adrp x8, AbstractDungeon::overlayMenu
        encode_ldr_x_uoff(8, 8, om_off),                                    # ldr  x8, [x8, #0x1d0]
        lambda pc, L: encode_cbz(pc, L["L_epi"], 8, True, False),           # cbz  x8, L_epi
        encode_ldr_x_uoff(0, 8, 0x70),                                      # ldr  x0, [x8, #0x70] (proceedButton)
        lambda pc, L: encode_cbz(pc, L["L_epi"], 0, True, False),           # cbz  x0, L_epi
        lambda pc, _: encode_b(pc, PROCEED_HIDE_INST_VA, link=True),        # bl   ProceedButton::hideInstantly

        "L_epi:",
        "f44f44a9",                                                         # ldp  x20, x19, [sp, #0x40]
        "fe1740f9",                                                         # ldr  x30, [sp, #0x28]
        "f65743a9",                                                         # ldp  x22, x21, [sp, #0x30]
        "e81340fd",                                                         # ldr  d8, [sp, #0x20]
        "ff430191",                                                         # add  sp, sp, #0x50
        "c0035fd6",                                                         # ret
    ])

    # 5. helper_shop_purge_done @ CAVE_PURGE_DONE_VA (x8 = shopScreen)
    purge_code = assemble_arm64(CAVE_PURGE_DONE_VA, [
        "fd7bbea9",                                                         # stp  x29, x30, [sp, #-0x20]!
        "f30b00f9",                                                         # str  x19, [sp, #0x10]
        "f30308aa",                                                         # mov  x19, x8 (shopScreen)
        encode_movz_w(10, 1),                                               # mov  w10, #1 (default true)
        lambda pc, _: encode_adrp(pc, PLAYER_STATIC_VA, 9),                 # adrp x9, AbstractDungeon::player
        encode_ldr_x_uoff(9, 9, pl_off),                                    # ldr  x9, [x9, #0xf30]
        lambda pc, L: encode_cbz(pc, L["L_store"], 9, True, False),         # cbz  x9, L_store
        encode_ldr_x_uoff(0, 9, 0x188),                                     # ldr  x0, [x9, #0x188] (masterDeck)
        lambda pc, L: encode_cbz(pc, L["L_store"], 0, True, False),         # cbz  x0, L_store
        lambda pc, _: encode_b(pc, CG_GET_PURGEABLE_VA, link=True),         # bl   CardGroup::getPurgeableCards
        lambda pc, L: encode_cbz(pc, L["L_zero"], 0, True, False),          # cbz  x0, L_zero
        lambda pc, _: encode_b(pc, CG_WITHOUT_BOTTLED_VA, link=True),       # bl   CardGroup::getGroupWithoutBottledCards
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

    # 6. helper_smith_mark @ CAVE_SMITH_MARK_VA (marks this->openedScreen = 2 when a card was actually upgraded)
    smith_mark_code = assemble_arm64(CAVE_SMITH_MARK_VA, [
        encode_movz_w(8, 2),                                                # mov  w8, #2
        "68b60039",                                                         # strb w8, [x19, #0x2d] (openedScreen = 2)
        lambda pc, _: encode_b(pc, CAMPFIRE_SMITH_CONT_VA, link=False),     # b    #0x2bcf118
    ])

    # 7. helper_smith_complete @ CAVE_SMITH_DONE_VA (ignores cancelled Smith; skips cutFireSound if uses remain)
    smith_done_code = assemble_arm64(CAVE_SMITH_DONE_VA, [
        "69b64039",                                                         # ldrb w9, [x19, #0x2d] (openedScreen)
        "3f090071",                                                         # cmp  w9, #2
        lambda pc, L: encode_b_cond(pc, L["L_do"], 0x0),                    # b.eq L_do
        lambda pc, _: encode_b(pc, CAMPFIRE_SMITH_EPI_VA, link=False),      # b    #0x2bcf2f4 (cancelled -> no-op!)
        "L_do:",
        lambda pc, _: encode_b(pc, CAVE_COMPLETE_VA, link=True),            # bl   helper_campfire_complete
        lambda pc, _: encode_adrp(pc, CAMPFIRE_STATE_VA, 8),                # adrp x8, CAMPFIRE_STATE_VA
        encode_ldr_w_uoff(8, 8, st_off),                                    # ldr  w8, [x8, #0x400] (uses_left)
        lambda pc, L: encode_cbz(pc, L["L_keep_fire"], 8, False, True),     # cbnz w8, L_keep_fire
        lambda pc, _: encode_b(pc, CAMPFIRE_SMITH_CUT_VA, link=False),      # b    #0x2bcf2c0 (cutFireSound on last use)
        "L_keep_fire:",
        lambda pc, _: encode_b(pc, CAMPFIRE_SMITH_EPI_VA, link=False),      # b    #0x2bcf2f4 (keep fire audio on Use #1/#2)
    ])

    # 8. helper_shop_init_potions @ CAVE_SHOP_INIT_POT_VA (clamps pre-mod save purgeCost <= 75 before discount math)
    shop_pot_code = assemble_arm64(CAVE_SHOP_INIT_POT_VA, [
        "fd7bbfa9",                                                         # stp  x29, x30, [sp, #-0x10]!
        lambda pc, _: encode_b(pc, SHOP_INIT_POTIONS_PLT_VA, link=True),    # bl   ShopScreen::initPotions
        lambda pc, _: encode_adrp(pc, PURGE_COST_GOT_VA, 8),                # adrp x8, PURGE_COST_GOT_VA
        encode_ldr_x_uoff(8, 8, pc_off),                                    # ldr  x8, [x8, #0x4e8] (&purgeCost)
        "090140b9",                                                         # ldr  w9, [x8]
        "3f2d0171",                                                         # cmp  w9, #75
        lambda pc, L: encode_b_cond(pc, L["L_ok"], 0xD),                    # b.le L_ok
        encode_movz_w(9, 75),                                               # mov  w9, #75
        "090100b9",                                                         # str  w9, [x8]
        "L_ok:",
        "fd7bc1a8",                                                         # ldp  x29, x30, [sp], #0x10
        "c0035fd6",                                                         # ret
    ])

    # 9. helper_shop_init_tail @ CAVE_SHOP_INIT_TAIL_VA (sets SOLD OUT immediately on Shop entry if 0 purgeable cards)
    shop_tail_code = assemble_arm64(CAVE_SHOP_INIT_TAIL_VA, [
        "e80313aa",                                                         # mov  x8, x19 (shopScreen)
        lambda pc, _: encode_b(pc, CAVE_PURGE_DONE_VA, link=True),          # bl   helper_shop_purge_done
        "f44f44a9",                                                         # ldp  x20, x19, [sp, #0x40]
        "f65743a9",                                                         # ldp  x22, x21, [sp, #0x30]
        "f85f42a9",                                                         # ldp  x24, x23, [sp, #0x20]
        "fa6741a9",                                                         # ldp  x26, x25, [sp, #0x10]
        "fe6fc5a8",                                                         # ldp  x30, x27, [sp], #0x50
        "c0035fd6",                                                         # ret
    ])

    # 10. helper_sleep_cut_fire @ CAVE_SLEEP_CUT_VA (only calls RestRoom::cutFireSound on final campfire use)
    sleep_cut_code = assemble_arm64(CAVE_SLEEP_CUT_VA, [
        lambda pc, _: encode_adrp(pc, CAMPFIRE_STATE_VA, 10),               # adrp x10, CAMPFIRE_STATE_VA
        encode_ldr_w_uoff(10, 10, st_off),                                  # ldr  w10, [x10, #0x400] (uses_left)
        encode_cmp_w_imm(10, 1),                                            # cmp  w10, #1
        lambda pc, L: encode_b_cond(pc, L["L_cut"], 0xD),                   # b.le L_cut
        "c0035fd6",                                                         # ret  (keep fire crackling on Rest #1/#2)
        "L_cut:",
        "20011fd6",                                                         # br   x9 (tail-call RestRoom::cutFireSound)
    ])

    blocks = [
        (CAVE_INIT_VA, "helper_campfire_init", init_code),
        (CAVE_REFRESH_SMITH_VA, "helper_campfire_refresh_smith", refresh_code),
        (CAVE_COMPLETE_VA, "helper_campfire_complete", done_code),
        (CAVE_UI_UPD_VA, "helper_campfire_ui_update_tail", ui_upd_code),
        (CAVE_PURGE_DONE_VA, "helper_shop_purge_done", purge_code),
        (CAVE_SMITH_MARK_VA, "helper_smith_mark", smith_mark_code),
        (CAVE_SMITH_DONE_VA, "helper_smith_complete", smith_done_code),
        (CAVE_SHOP_INIT_POT_VA, "helper_shop_init_potions", shop_pot_code),
        (CAVE_SHOP_INIT_TAIL_VA, "helper_shop_init_tail", shop_tail_code),
        (CAVE_SLEEP_CUT_VA, "helper_sleep_cut_fire", sleep_cut_code),
    ]
    for i, (va, name, code) in enumerate(blocks):
        end_va = va + len(code)
        limit = blocks[i + 1][0] if i + 1 < len(blocks) else (CAVE_BASE_VA + CAVE_TOTAL_MAX)
        assert end_va <= limit, f"{name} ({va:#x}..{end_va:#x}) overlaps {limit:#x}"
    return {va: (name, code) for va, name, code in blocks}


def _java_env():
    env = os.environ.copy()
    env["JAVA_HOME"] = JAVA_HOME
    env["PATH"] = os.path.join(JAVA_HOME, "bin") + ":" + env.get("PATH", "")
    return env


def build_clean_classes3_dex(orig_dex3: bytes) -> bytes:
    """Strip all 47 dead ApkVision LGL Mod Menu `Lcom/android/support/*` classes from classes3.dex via d8."""
    dex = bytearray(orig_dex3)
    moff = struct.unpack_from("<I", dex, 0x34)[0]
    _, sids_off, _, tids_off = struct.unpack_from("<IIII", dex, 0x38)
    cdefs_sz, cdefs_off = struct.unpack_from("<II", dex, 0x60)

    def type_name(t_idx: int) -> str:
        s_idx = struct.unpack_from("<I", dex, tids_off + t_idx * 4)[0]
        s_off = struct.unpack_from("<I", dex, sids_off + s_idx * 4)[0]
        p = s_off
        while dex[p] & 0x80:
            p += 1
        p += 1
        return dex[p : dex.find(0, p)].decode("utf-8", errors="replace")

    kept = []
    for i in range(cdefs_sz):
        ent = bytes(dex[cdefs_off + i * 32 : cdefs_off + (i + 1) * 32])
        if not type_name(struct.unpack_from("<I", ent, 0)[0]).startswith("Lcom/android/support/"):
            kept.append(ent)

    dex[cdefs_off : cdefs_off + cdefs_sz * 32] = b"\x00" * (cdefs_sz * 32)
    blob = b"".join(kept)
    dex[cdefs_off : cdefs_off + len(blob)] = blob
    struct.pack_into("<I", dex, 0x60, len(kept))
    map_cnt = struct.unpack_from("<I", dex, moff)[0]
    for i in range(map_cnt):
        eo = moff + 4 + i * 12
        if struct.unpack_from("<H", dex, eo)[0] == 0x0006:
            struct.pack_into("<I", dex, eo + 4, len(kept))
    dex[12:32] = hashlib.sha1(dex[32:]).digest()
    struct.pack_into("<I", dex, 8, zlib.adler32(dex[12:]) & 0xFFFFFFFF)

    env = _java_env()
    with tempfile.TemporaryDirectory() as td:
        in_dex = os.path.join(td, "in.dex")
        open(in_dex, "wb").write(dex)
        subprocess.run(
            [os.path.join(BUILD_TOOLS, "d8"), "--min-api", "21", "--lib", ANDROID_JAR, "--output", td, in_dex],
            check=True,
            env=env,
        )
        out_dex = os.path.join(td, "classes.dex")
        subprocess.run([os.path.join(BUILD_TOOLS, "dexdump"), "-f", out_dex], check=True, stdout=subprocess.DEVNULL)
        clean = open(out_dex, "rb").read()
        assert b"Lcom/android/support/" not in clean and b"apkvision" not in clean.lower()
        return clean


def build_clean_classes4_dex() -> bytes:
    """Compile clean MyLoaderActivity + SpireLicensingServiceCallback into classes4.dex."""
    env = _java_env()
    with tempfile.TemporaryDirectory() as td:
        src_dir = os.path.join(td, "src")
        cls_dir = os.path.join(td, "cls")
        dex_dir = os.path.join(td, "dex")
        os.makedirs(os.path.join(src_dir, "com/google/licensingservicehelper"), exist_ok=True)
        os.makedirs(os.path.join(src_dir, "com/humble/SlayTheSpire"), exist_ok=True)
        os.makedirs(cls_dir, exist_ok=True)
        os.makedirs(dex_dir, exist_ok=True)

        f_iface = os.path.join(src_dir, "com/google/licensingservicehelper/LicensingServiceCallback.java")
        f_act = os.path.join(src_dir, "com/humble/SlayTheSpire/MyLoaderActivity.java")
        f_cb = os.path.join(src_dir, "com/humble/SlayTheSpire/SpireLicensingServiceCallback.java")
        open(f_iface, "w").write(STUB_INTERFACE_JAVA)
        open(f_act, "w").write(MY_LOADER_ACTIVITY_JAVA)
        open(f_cb, "w").write(LICENSING_CALLBACK_JAVA)

        subprocess.run(
            [
                os.path.join(JAVA_HOME, "bin/javac"),
                "--release", "8",
                "-cp", ANDROID_JAR,
                "-d", cls_dir,
                f_iface, f_act, f_cb,
            ],
            check=True,
            env=env,
        )

        sts_classes = glob.glob(os.path.join(cls_dir, "com/humble/SlayTheSpire/*.class"))
        subprocess.run(
            [
                os.path.join(BUILD_TOOLS, "d8"),
                "--min-api", "21",
                "--lib", ANDROID_JAR,
                "--output", dex_dir,
                *sts_classes,
            ],
            check=True,
            env=env,
        )
        return open(os.path.join(dex_dir, "classes.dex"), "rb").read()


def ensure_keystore() -> str:
    ks = os.path.join(KEY_DIR, "mod_debug.keystore")
    if not os.path.exists(ks):
        os.makedirs(KEY_DIR, exist_ok=True)
        subprocess.run(
            [
                os.path.join(JAVA_HOME, "bin/keytool"),
                "-genkeypair", "-v",
                "-keystore", ks,
                "-storepass", "android",
                "-keypass", "android",
                "-alias", "gamemods",
                "-keyalg", "RSA",
                "-keysize", "2048",
                "-validity", "10000",
                "-dname", "CN=GameMods Debug, O=GameMods, C=US",
            ],
            check=True,
            env=_java_env(),
        )
    return ks


def repack_apk_raw(src_apk: str, out_apk: str, overrides: dict, remove_files: set):
    with zipfile.ZipFile(src_apk, "r") as zin, zipfile.ZipFile(out_apk, "w") as zout:
        for item in zin.infolist():
            fn = item.filename
            if fn in remove_files:
                continue
            if fn.startswith("META-INF/") and (
                fn == "META-INF/MANIFEST.MF" or fn.endswith((".SF", ".RSA", ".DSA", ".EC"))
            ):
                continue
            data = overrides[fn] if fn in overrides else zin.read(fn)
            zi = zipfile.ZipInfo(fn, date_time=item.date_time)
            zi.compress_type = item.compress_type
            zi.external_attr = item.external_attr
            zi.flag_bits = item.flag_bits & ~0x08
            zout.writestr(zi, data, compress_type=zi.compress_type)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--mult", type=int, choices=[1, 2, 3, 5], default=5)
    ap.add_argument("--potions", type=int, default=5)
    ap.add_argument("--draw", type=int, default=6)
    ap.add_argument("--campfire-uses", type=int, default=3)
    ap.add_argument("--no-unlimited-purge", action="store_true")
    ap.add_argument("--keep-tutorial", action="store_true")
    args = ap.parse_args()
    assert 1 <= args.potions <= 12 and 1 <= args.draw <= 10 and 1 <= args.campfire_uses <= 10

    with open(os.path.join(DIR, "VERSION"), "r", encoding="utf-8") as f:
        version = f.read().strip()

    os.makedirs(OUT_DIR, exist_ok=True)
    with zipfile.ZipFile(SRC_APK, "r") as z:
        so = bytearray(z.read(SO_NAME))
        orig_dex3 = z.read("classes3.dex")

    # 1. Gold multiplier
    assert bytes(so[GOLD_OFF : GOLD_OFF + 4]) == GOLD_ORIG
    so[GOLD_OFF : GOLD_OFF + 4] = MULT_INSNS[args.mult]

    # 2. Starting potion slots + TopPanel.floorX shift so 7 potions (5 + Potion Belt) don't overlap stair/floor UI
    assert bytes(so[POTION_OFF : POTION_OFF + 4]) == POTION_ORIG
    so[POTION_OFF : POTION_OFF + 4] = encode_movz_w(23, args.potions)
    if args.potions > 3:
        floor_off = float(min(510, 310 + (args.potions - 3) * 68))
        fbits = struct.unpack("<I", struct.pack("<f", floor_off))[0]
        assert (fbits & 0xFFFF) == 0, f"floor_off {floor_off} ({fbits:#x}) needs lower 16 bits == 0"
        fo_fx = TOP_PANEL_FLOOR_X_VA + VA_TO_FOFF
        assert bytes(so[fo_fx : fo_fx + 4]) == TOP_PANEL_FLOOR_X_ORIG
        so[fo_fx : fo_fx + 4] = struct.pack("<I", 0x52A00000 | ((fbits >> 16) << 5) | 8)

    # 3. Cards drawn per turn
    assert bytes(so[DRAW_OFF : DRAW_OFF + 4]) == DRAW_ORIG
    so[DRAW_OFF : DRAW_OFF + 4] = encode_movz_w(8, args.draw)

    cave_map = build_cave_helpers(args.campfire_uses)
    fo_cave_init = CAVE_INIT_VA + VA_TO_FOFF
    assert bytes(so[fo_cave_init : fo_cave_init + 8]) == CAVE_INIT_ORIG

    # Extend ELF PT_LOAD[4].p_memsz and .bss sh_size to formally include CAMPFIRE_STATE_VA (0x03F5F400..0x03F5F40F)
    if args.campfire_uses > 1:
        extend_elf_bss_bounds(so, 0x03F5F420)

    def write_cave(va: int):
        _, code = cave_map[va]
        fo = va + VA_TO_FOFF
        so[fo : fo + len(code)] = code

    def hook_insn(va: int, orig: bytes, repl: bytes):
        fo = va + VA_TO_FOFF
        assert bytes(so[fo : fo + 4]) == orig, f"Hook mismatch @ {va:#x}: {so[fo:fo+4].hex()} != {orig.hex()}"
        so[fo : fo + 4] = repl

    # 4. Unlimited card removal at shop (flat 75g base price + pre-mod save clamp + auto SOLD OUT on 0 removable cards)
    if not args.no_unlimited_purge:
        for cva in (CAVE_PURGE_DONE_VA, CAVE_SHOP_INIT_POT_VA, CAVE_SHOP_INIT_TAIL_VA):
            write_cave(cva)
        hook_insn(SHOP_INIT_POT_VA, SHOP_INIT_POT_ORIG, encode_b(SHOP_INIT_POT_VA, CAVE_SHOP_INIT_POT_VA, link=True))
        hook_insn(SHOP_INIT_TAIL_VA, SHOP_INIT_TAIL_ORIG, encode_b(SHOP_INIT_TAIL_VA, CAVE_SHOP_INIT_TAIL_VA, link=False))
        hook_insn(SHOP_PURGE_RAMP_VA, SHOP_PURGE_RAMP_ORIG, encode_movz_w(9, 75))
        hook_insn(SHOP_PURGE_AVAIL_VA, SHOP_PURGE_AVAIL_ORIG, encode_b(SHOP_PURGE_AVAIL_VA, CAVE_PURGE_DONE_VA, link=True))

    # 5. Multi-use Rest/Smith at rest site (default 3x)
    if args.campfire_uses > 1:
        for cva in (
            CAVE_INIT_VA,
            CAVE_REFRESH_SMITH_VA,
            CAVE_COMPLETE_VA,
            CAVE_UI_UPD_VA,
            CAVE_SMITH_MARK_VA,
            CAVE_SMITH_DONE_VA,
            CAVE_SLEEP_CUT_VA,
        ):
            write_cave(cva)
        hook_insn(CAMPFIRE_CTOR_HOOK_VA, CAMPFIRE_CTOR_HOOK_ORIG, encode_b(CAMPFIRE_CTOR_HOOK_VA, CAVE_INIT_VA, link=True))
        hook_insn(CAMPFIRE_UI_UPD_HOOK_VA, CAMPFIRE_UI_UPD_HOOK_ORIG, encode_b(CAMPFIRE_UI_UPD_HOOK_VA, CAVE_UI_UPD_VA, link=False))
        hook_insn(CAMPFIRE_SLEEP_CUT_VA, CAMPFIRE_SLEEP_CUT_ORIG, encode_b(CAMPFIRE_SLEEP_CUT_VA, CAVE_SLEEP_CUT_VA, link=True))
        hook_insn(CAMPFIRE_SLEEP_HOOK_VA, CAMPFIRE_SLEEP_HOOK_ORIG, encode_b(CAMPFIRE_SLEEP_HOOK_VA, CAVE_COMPLETE_VA, link=True))
        hook_insn(CAMPFIRE_SMITH_HOOK_VA, CAMPFIRE_SMITH_HOOK_ORIG, encode_b(CAMPFIRE_SMITH_HOOK_VA, CAVE_SMITH_DONE_VA, link=False))
        hook_insn(CAMPFIRE_SMITH_MARK_VA, CAMPFIRE_SMITH_MARK_ORIG, encode_b(CAMPFIRE_SMITH_MARK_VA, CAVE_SMITH_MARK_VA, link=False))

    # 6. Disable all 11 FTUE tutorial tips (works on fresh installs, existing saves, and after Reset Tutorials)
    if not args.keep_tutorial:
        for va in FTUE_TIP_VAS:
            hook_insn(va, FTUE_ORIG, FTUE_TRUE)
        hook_insn(TIP_RESET_RET_VA, TIP_RESET_RET_ORIG, encode_b(TIP_RESET_RET_VA, TIP_REFRESH_VA, link=False))

    print(
        f"Patched {SO_NAME} (v{version}): {args.mult}x gold, {args.potions} potion slots, "
        f"{args.draw} cards/turn, campfire_uses={args.campfire_uses}, "
        f"unlimited_flat_purge={not args.no_unlimited_purge}, "
        f"disable_tutorial={not args.keep_tutorial}"
    )

    print("Stripping 47 dead ApkVision LGL Mod Menu classes from classes3.dex...")
    clean_dex3 = build_clean_classes3_dex(orig_dex3)
    print(f"  Built clean classes3.dex ({len(clean_dex3):,} bytes)")

    print("Building clean classes4.dex (removing ApkVision Dex2C anti-tamper wrapper)...")
    clean_dex4 = build_clean_classes4_dex()
    print(f"  Built clean classes4.dex ({len(clean_dex4):,} bytes)")

    raw_apk = os.path.join(OUT_DIR, f".tmp_sts1_mod{version}_raw.apk")
    aligned_apk = os.path.join(OUT_DIR, f".tmp_sts1_mod{version}_aligned.apk")
    signed_apk = os.path.join(OUT_DIR, f"SlayTheSpire_v2.6.1_mod{version}.apk")

    remove_files = {
        "lib/arm64-v8a/libAPKVISION.so",
        "lib/arm64-v8a/libapkvisionorg.so",
        "lib/armeabi-v7a/libAPKVISION.so",
        "lib/armeabi-v7a/libapkvisionorg.so",
        "lib/armeabi-v7a/libSpire_ANDROID.so",
    }
    print("Repacking APK...")
    repack_apk_raw(
        SRC_APK,
        raw_apk,
        {SO_NAME: bytes(so), "classes3.dex": clean_dex3, "classes4.dex": clean_dex4},
        remove_files,
    )

    print("Running official zipalign -p -f 4...")
    subprocess.run([os.path.join(BUILD_TOOLS, "zipalign"), "-p", "-f", "4", raw_apk, aligned_apk], check=True)
    os.remove(raw_apk)

    print("Signing with official apksigner (v1 + v2 + v3)...")
    ks = ensure_keystore()
    subprocess.run(
        [
            os.path.join(BUILD_TOOLS, "apksigner"),
            "sign",
            "--ks", ks,
            "--ks-pass", "pass:android",
            "--key-pass", "pass:android",
            "--ks-key-alias", "gamemods",
            "--v1-signing-enabled", "true",
            "--v2-signing-enabled", "true",
            "--v3-signing-enabled", "true",
            "--v4-signing-enabled", "false",
            "--out", signed_apk,
            aligned_apk,
        ],
        check=True,
        env=_java_env(),
    )
    os.remove(aligned_apk)

    print("Verifying zipalign -c 4...")
    subprocess.run([os.path.join(BUILD_TOOLS, "zipalign"), "-c", "4", signed_apk], check=True)

    print("Verifying with apksigner verify --verbose...")
    subprocess.run(
        [os.path.join(BUILD_TOOLS, "apksigner"), "verify", "--verbose", signed_apk],
        check=True,
        env=_java_env(),
    )

    print("Reading back patched libSpire_ANDROID.so & DEX files from final APK...")
    import capstone
    md = capstone.Cs(capstone.CS_ARCH_ARM64, capstone.CS_MODE_ARM)
    with zipfile.ZipFile(signed_apk, "r") as z:
        names = set(z.namelist())
        assert "lib/armeabi-v7a/libSpire_ANDROID.so" not in names, "32-bit libSpire_ANDROID.so still present!"
        assert not any("APKVISION" in n.upper() for n in names), "ApkVision lib still present!"
        assert b"Lcom/android/support/" not in z.read("classes3.dex"), "LGL Mod Menu classes still in classes3.dex!"
        so_rb = z.read(SO_NAME)
    # Confirm nativePs4_GetLeaderboard @ 0x03AE1B10 is 100% untouched!
    assert so_rb[0x03AE1B10 + VA_TO_FOFF : 0x03AE1B18 + VA_TO_FOFF] == bytes.fromhex("ff0303d1fe4300f9")
    checks = [
        ("AbstractPlayer::gainGold",        GOLD_OFF - VA_TO_FOFF,   4),
        ("AbstractPlayer::<init> potions",  POTION_OFF - VA_TO_FOFF, 4),
        ("TopPanel::setPlayerName floorX",  TOP_PANEL_FLOOR_X_VA,    4),
        ("AbstractPlayer::initClass draw",  DRAW_OFF - VA_TO_FOFF,   4),
        ("ShopScreen::init potions/clamp",  SHOP_INIT_POT_VA,        4),
        ("ShopScreen::init SOLD OUT tail",  SHOP_INIT_TAIL_VA,       4),
        ("ShopScreen purgeCost flat 75",    SHOP_PURGE_RAMP_VA,      4),
        ("ShopScreen purgeAvailable hook",  SHOP_PURGE_AVAIL_VA,     4),
        ("CampfireUI ctor hook",            CAMPFIRE_CTOR_HOOK_VA,   4),
        ("CampfireUI update tail hook",     CAMPFIRE_UI_UPD_HOOK_VA, 4),
        ("CampfireSleepEffect sfx hook",    CAMPFIRE_SLEEP_CUT_VA,   4),
        ("CampfireSleepEffect done hook",   CAMPFIRE_SLEEP_HOOK_VA,  4),
        ("CampfireSmithEffect done hook",   CAMPFIRE_SMITH_HOOK_VA,  4),
        ("CampfireSmithEffect mark hook",   CAMPFIRE_SMITH_MARK_VA,  4),
        *[(name, va, len(code)) for va, (name, code) in cave_map.items()],
    ]
    for lbl, va, sz in checks:
        fo = va + VA_TO_FOFF
        ins_list = list(md.disasm(so_rb[fo : fo + sz], va))
        assert len(ins_list) == sz // 4, f"Disassembly count mismatch in {lbl}"
        ins_str = "; ".join(f"{i.mnemonic} {i.op_str}" for i in ins_list[:6])
        if len(ins_list) > 6:
            ins_str += f" ... ({len(ins_list)} insns)"
        print(f"  [OK] {lbl:32s} @ VA {va:#010x}: {ins_str}")
    if not args.keep_tutorial:
        for va in FTUE_TIP_VAS:
            fo = va + VA_TO_FOFF
            assert so_rb[fo : fo + 4] == FTUE_TRUE, f"FTUE tip at VA {va:#x} not patched!"
        ins_rst = next(md.disasm(so_rb[TIP_RESET_RET_VA + VA_TO_FOFF : TIP_RESET_RET_VA + VA_TO_FOFF + 4], TIP_RESET_RET_VA))
        print(f"  [OK] TipTracker::refresh() FTUEs   : all {len(FTUE_TIP_VAS)} tutorial tips forced -> mov w2, #1")
        print(f"  [OK] TipTracker::reset() tail-call : {ins_rst.mnemonic} {ins_rst.op_str}")
    print(f"Done! Wrote & verified: {signed_apk} ({os.path.getsize(signed_apk):,} bytes)")


if __name__ == "__main__":
    main()
