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

# 16-byte .bss state inside LOAD 04 RW segment (formally covered by +0x100 p_memsz/.bss extension):
# [+0]=uses_left, [+4]=uses_done, [+8]=pending_reopen, [+12]=last_deck_size
CAMPFIRE_STATE_VA = 0x03F5F400

# Ascension Climb mode cave inside 100% unreferenced `stb_vorbis_decode_frame_pushdata`
# (VA 0x03AD0F20..0x03AD17EC, 2,252 bytes: verified 0 branch xrefs, 0 relocs, 0 live pointers!)
CLIMB_CAVE_BASE_VA = 0x03AD0F20
CLIMB_CAVE_END_VA = 0x03AD17EC
CLIMB_CAVE_ORIG = bytes.fromhex("ff4301d1fe0b00f9")  # sub sp, sp, #0x50; str x30, [sp, #0x10]
CLIMB_STATE_VA = 0x03F5F420  # +0:inSelect, +4:diverse, +8:colorless, +12:divHov, +16:colHov, +24..+56: 5 cached String*

# Ascension Climb & Unlock hooks (Android libSpire_ANDROID.so)
UNLOCK_CHAR_HOOK_VA = 0x02BBA990         # UnlockTracker::isCharacterLocked (post-$Cctor)
UNLOCK_CHAR_ORIG = bytes.fromhex("130400b4")  # cbz x19, #0x2bbaa10
MENU_DAILY_UNLOCK_VA = 0x02AA0F5C        # MenuPanelScreen::initializePanels Daily lock check
MENU_DAILY_UNLOCK_ORIG = bytes.fromhex("e0090036")  # tbz w0, #0, #0x2aa1098
MENU_CUSTOM_UNLOCK_VA = 0x02AA110C       # MenuPanelScreen::initializePanels Custom lock check
MENU_CUSTOM_UNLOCK_ORIG = bytes.fromhex("8b090054")  # b.lt #0x2aa123c
MENU_PLAY_FINISH_VA = 0x02AA113C         # MenuPanelScreen::initializePanels PLAY branch (exclusively PLAY)
MENU_PLAY_FINISH_ORIG = bytes.fromhex("a10240bd")  # ldr s1, [x21]
PANEL_BTN_CLICK_VA = 0x02A93AD4          # MainMenuPanelButton::buttonEffect (post-$Cctor)
PANEL_BTN_CLICK_ORIG = bytes.fromhex("681a40b9")  # ldr w8, [x19, #0x18]
CHAR_UPD_ASC1_VA = 0x02A3BADC            # CharacterSelectScreen::update call #1 to updateAscensionToggle@plt
CHAR_UPD_ASC1_ORIG = bytes.fromhex("3d884894")  # bl #0x3c5dbd0
CHAR_UPD_ASC2_VA = 0x02A3BB5C            # CharacterSelectScreen::update call #2 to updateAscensionToggle@plt
CHAR_UPD_ASC2_ORIG = bytes.fromhex("1d884894")  # bl #0x3c5dbd0
CHAR_RENDER_TAIL_VA = 0x02A3D628         # CharacterSelectScreen::render epilogue (x20=screen, x19=sb)
CHAR_RENDER_TAIL_ORIG = bytes.fromhex("f44f45a9")  # ldp x20, x19, [sp, #0x50]
CHAR_CONFIRM_VA = 0x02A3CC8C             # CharacterSelectScreen::updateButtons confirm merge
CHAR_CONFIRM_ORIG = bytes.fromhex("680e40f9")  # ldr x8, [x19, #0x18]
PROCEED_ENDLESS_VA = 0x02B790A8          # ProceedButton::update Settings::isEndless load
PROCEED_ENDLESS_ORIG = bytes.fromhex("08014039")  # ldrb w8, [x8]
PROCEED_BEYOND_BR_VA = 0x02B790AC        # ProceedButton::update cbnz w8, #0x2b790b8
PROCEED_BEYOND_BR_ORIG = bytes.fromhex("68000035")  # cbnz w8, #0x2b790b8
PROCEED_GO_TREASURE_VA = 0x02B791E4      # ProceedButton::update mov x0, x19; bl goToTreasureRoom; b end
ROOM_ENDLESS_SFX_VA = 0x02A0499C         # AbstractRoom::update VICTORY sfx Settings::isEndless load
ROOM_ENDLESS_REWARD_VA = 0x02A04E38      # AbstractRoom::update Act 3 boss COMBAT_REWARD Settings::isEndless load
ROOM_ENDLESS_ORIG = bytes.fromhex("48034039")  # ldrb w8, [x26]
AND_IS_THE_BEYOND_PLT = 0x03C5CF20       # instanceof TheBeyond@plt
TREASURE_ENDLESS_VA = 0x02A134D0         # TreasureRoomBoss::getNextDungeonName Settings::isEndless load
TREASURE_ENDLESS_ORIG = bytes.fromhex("08014039")  # ldrb w8, [x8]
GET_DUNGEON_EXORDIUM_VA = 0x0276552C     # CardCrawlGame::getDungeon Exordium tail-call
GET_DUNGEON_EXORDIUM_ORIG = bytes.fromhex("31c25314")  # b #0x3c55df0 (Exordium::$Ctor@plt)
LOAD_SAVE_TAIL_VA = 0x027621D4           # CardCrawlGame::loadPlayerSave epilogue
LOAD_SAVE_TAIL_ORIG = bytes.fromhex("fa6748a9")  # ldp x26, x25, [sp, #0x80]

# Resolved Android direct VAs for Ascension Climb
AND_ALLOC_CONST_STR = 0x0227A594         # BRUTE_AllocConstString(const char16_t*, int)
AND_PANEL_BTN_CTOR = 0x02A92318          # MainMenuPanelButton::$Ctor
AND_LIST_BTN_ADD = 0x02AA1618            # List<MainMenuPanelButton>::Add
AND_LIST_BTN_GET = 0x0333501C            # List<MainMenuPanelButton>::get_Item
AND_HITBOX_MOVE = 0x02855298             # Hitbox::move(Hitbox*, float, float)
AND_LIST_STR_CTOR = 0x02270B90           # List<String>::$Ctor
AND_LIST_STR_ADD = 0x02270F68            # List<String>::Add
AND_LIST_STR_CONTAINS = 0x03280728       # List<String>::Contains
AND_LIST_STR_REMOVE = 0x03280780         # List<String>::Remove
AND_MOD_SET_MODS = 0x02870060            # ModHelper::set_Mods
AND_MOD_CLEAR_NULLS = 0x02871B34         # ModHelper::clearNulls
AND_CHAR_UPD_ASC_TOGGLE = 0x02A3C1DC     # CharacterSelectScreen::updateAscensionToggle
AND_SOUND_PLAY = 0x026774C4              # SoundMaster::play(SoundMaster*, String*)
AND_SB_SET_COLOR = 0x0257DF20            # SpriteBatch::setColor(sb, r, g, b, a)
AND_SB_DRAW_4F = 0x0257F03C              # SpriteBatch::draw(sb, tex, x, y, w, h)
AND_FONT_CENTERED = 0x0284AE60           # FontHelper::renderFontCentered(..., Color*)
AND_FONT_LEFT = 0x0284B0F0               # FontHelper::renderFontLeft(..., Color*)
AND_TOP_PANEL_SETUP_ASC = 0x02BA5848     # TopPanel::setupAscensionMode
AND_EXORDIUM_CTOR_PLT = 0x03C55DF0       # Exordium::$Ctor@plt

# Resolved Android static .bss VAs
AND_CUSTOM_MODS_VA = 0x03E87C70          # AbstractPlayer::customMods
AND_FLOOR_NUM_VA = 0x03E88F28            # AbstractDungeon::floorNum
AND_TOP_PANEL_VA = 0x03E89128            # AbstractDungeon::topPanel
AND_IS_ASC_MODE_VA = 0x03E89234          # AbstractDungeon::isAscensionMode
AND_ASC_LEVEL_VA = 0x03E89238            # AbstractDungeon::ascensionLevel
AND_IS_DAILY_VA = 0x03E88390             # Settings::isDailyRun
AND_IS_ENDLESS_VA = 0x03E883AC           # Settings::isEndless
AND_IS_TRIAL_VA = 0x03E883AD             # Settings::isTrial
AND_WIDTH_VA = 0x03E883E0                # Settings::WIDTH (int)
AND_HEIGHT_VA = 0x03E883E4               # Settings::HEIGHT (int)
AND_SCALE_VA = 0x03E88404                # Settings::scale (float)
AND_GOLD_COLOR_VA = 0x03E88530           # Settings::GOLD_COLOR (Color*)
AND_CREAM_COLOR_VA = 0x03E88508          # Settings::CREAM_COLOR (Color*)
AND_SOUND_VA = 0x03E88038                # CardCrawlGame::sound (SoundMaster*)
AND_P_LOOP_VA = 0x03E8BF20               # ImageMaster::P_LOOP (Texture*)
AND_PANEL_BG_RED_VA = 0x03E8BF80         # ImageMaster::MENU_PANEL_BG_RED (Texture*)
AND_OPT_TOGGLE_VA = 0x03E8C0C0           # ImageMaster::OPTION_TOGGLE (Texture*)
AND_OPT_TOGGLE_ON_VA = 0x03E8C0C8        # ImageMaster::OPTION_TOGGLE_ON (Texture*)
AND_FONT_TITLE_VA = 0x03E8B188           # FontHelper::cardTitleFont (BitmapFont*)
AND_INPUT_MX_VA = 0x03E8CBC0             # InputHelper::mX (int)
AND_INPUT_MY_VA = 0x03E8CBC4             # InputHelper::mY (int)
AND_INPUT_CLICK_VA = 0x03E8CBCC          # InputHelper::justClickedLeft (bool)
AND_STR_DIVERSE_VA = 0x03E77C40          # __String_EF6368F3_Diverse
AND_STR_COLORLESS_VA = 0x03E76BA0        # __String_22C41372_Colorless_Cards
AND_STR_UI_CLICK_VA = 0x03E817B0         # __String_3ABA7F10_UI_CLICK_1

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


def encode_add_x_imm(rd: int, rn: int, imm12: int) -> bytes:
    assert 0 <= imm12 <= 0xFFF
    return struct.pack("<I", 0x91000000 | (imm12 << 10) | (rn << 5) | rd)


def encode_str_x_uoff(rt: int, rn: int, uoff: int) -> bytes:
    assert (uoff & 7) == 0 and 0 <= uoff <= 0x7FF8
    return struct.pack("<I", 0xF9000000 | ((uoff >> 3) << 10) | (rn << 5) | rt)


def encode_ldr_s_uoff(rt: int, rn: int, uoff: int) -> bytes:
    assert (uoff & 3) == 0 and 0 <= uoff <= 0x3FFC
    return struct.pack("<I", 0xBD400000 | ((uoff >> 2) << 10) | (rn << 5) | rt)


def encode_fmov_s_hi16(sd: int, wtmp: int, val: float) -> list:
    fbits = struct.unpack("<I", struct.pack("<f", val))[0]
    assert (fbits & 0xFFFF) == 0, f"float {val} ({fbits:#x}) has non-zero low 16 bits"
    return [
        struct.pack("<I", 0x52A00000 | ((fbits >> 16) << 5) | wtmp),  # movz wtmp, #hi16, lsl #16
        struct.pack("<I", 0x1E270000 | (wtmp << 5) | sd),             # fmov sd, wtmp
    ]


def encode_scvtf_s_w(sd: int, wn: int) -> bytes:
    return struct.pack("<I", 0x1E220000 | (wn << 5) | sd)


def encode_fmul_s(sd: int, sn: int, sm: int) -> bytes:
    return struct.pack("<I", 0x1E200800 | (sm << 16) | (sn << 5) | sd)


def encode_fadd_s(sd: int, sn: int, sm: int) -> bytes:
    return struct.pack("<I", 0x1E202800 | (sm << 16) | (sn << 5) | sd)


def encode_fsub_s(sd: int, sn: int, sm: int) -> bytes:
    return struct.pack("<I", 0x1E203800 | (sm << 16) | (sn << 5) | sd)


def encode_fcmp_s(sn: int, sm: int) -> bytes:
    return struct.pack("<I", 0x1E202000 | (sm << 16) | (sn << 5))


def encode_fmov_s_s(sd: int, sn: int) -> bytes:
    return struct.pack("<I", 0x1E204000 | (sn << 5) | sd)


def encode_eor_w_imm1(rd: int, rn: int) -> bytes:
    return struct.pack("<I", 0x52000000 | (rn << 5) | rd)  # eor wd, wn, #1


def load_static_addr(reg: int, target_va: int) -> list:
    return [
        lambda pc, _, r=reg, t=target_va: encode_adrp(pc, t, r),
        encode_add_x_imm(reg, reg, target_va & 0xFFF),
    ]


def load_static_x(reg: int, target_va: int) -> list:
    return [
        lambda pc, _, r=reg, t=target_va: encode_adrp(pc, t, r),
        encode_ldr_x_uoff(reg, reg, target_va & 0xFFF),
    ]


def load_static_w(reg: int, target_va: int) -> list:
    return [
        lambda pc, _, r=reg, t=target_va: encode_adrp(pc, t, r),
        encode_ldr_w_uoff(reg, reg, target_va & 0xFFF),
    ]


def load_static_b(reg: int, target_va: int) -> list:
    return [
        lambda pc, _, r=reg, t=target_va: encode_adrp(pc, t, r),
        encode_ldrb_uoff(reg, reg, target_va & 0xFFF),
    ]


def load_static_s(sreg: int, xtmp: int, target_va: int) -> list:
    return [
        lambda pc, _, r=xtmp, t=target_va: encode_adrp(pc, t, r),
        encode_ldr_s_uoff(sreg, xtmp, target_va & 0xFFF),
    ]


def build_climb_cave() -> tuple[dict[str, int], bytes, int, bytes]:
    """Assemble all Ascension Climb helpers into CLIMB_CAVE_BASE_VA..CLIMB_CAVE_END_VA,
    and UTF-16LE string literals into jsmn_parse trailing free space (0x03AE4700..0x03AE47FC)."""
    strs = [
        ("id", "AscensionClimb"),
        ("hdr", "Ascension Climb"),
        ("desc", "Ascension 0 to 20, nonstop."),
        ("banner", "Ascension Climb (A0 -> A20)"),
        ("div", "Diverse (All Cards)"),
    ]
    # Pack UTF-16LE literals in jsmn_parse tail (0x03AE4700..0x03AE47FC, 252 bytes free after CAVE_SLEEP_CUT_VA)
    str_blob = bytearray()
    str_vas: dict[str, tuple[int, int]] = {}
    str_base_va = 0x03AE4700
    for key, text in strs:
        va = str_base_va + len(str_blob)
        enc = (text + "\x00").encode("utf-16le")
        str_blob += enc
        while len(str_blob) & 3:
            str_blob += b"\x00"
        str_vas[key] = (va, len(text))
    assert str_base_va + len(str_blob) <= CAVE_BASE_VA + CAVE_TOTAL_MAX, f"String blob overflow: {str_base_va + len(str_blob):#x}"

    cs = CLIMB_STATE_VA
    st_sel = cs + 0x00
    st_div = cs + 0x04
    st_col = cs + 0x08
    st_dhv = cs + 0x0C
    st_chv = cs + 0x10
    st_s_id = cs + 0x18
    st_s_hdr = cs + 0x20
    st_s_desc = cs + 0x28
    st_s_ban = cs + 0x30
    st_s_div = cs + 0x38

    def alloc_str_to_bss(key: str, bss_va: int) -> list:
        va, ln = str_vas[key]
        return [
            *load_static_addr(0, va),
            encode_movz_w(1, ln),
            lambda pc, _: encode_b(pc, AND_ALLOC_CONST_STR, link=True),
            lambda pc, _, b=bss_va: encode_adrp(pc, b, 9),
            encode_str_x_uoff(0, 9, bss_va & 0xFFF),
        ]

    # Build all helpers sequentially in one assembly unit so internal BL/B labels resolve automatically!
    items: list = []

    # 1) helper_ensure_climb_strings: lazily creates 5 immortal BRUTE const strings
    items += [
        "H_ensure_strings:",
        *load_static_x(8, st_s_id),
        lambda pc, L: encode_cbz(pc, L["L_es_done"], 8, True, True),
        "fd7bbfa9",  # stp x29, x30, [sp, #-0x10]!
        *alloc_str_to_bss("id", st_s_id),
        *alloc_str_to_bss("hdr", st_s_hdr),
        *alloc_str_to_bss("desc", st_s_desc),
        *alloc_str_to_bss("banner", st_s_ban),
        *alloc_str_to_bss("div", st_s_div),
        "fd7bc1a8",  # ldp x29, x30, [sp], #0x10
        "L_es_done:",
        "c0035fd6",  # ret
    ]

    # 2) helper_is_climb_active -> w0 = 1 if !isDailyRun && !isTrial && customMods.Contains("AscensionClimb")
    items += [
        "H_is_climb_active:",
        "fd7bbfa9",  # stp x29, x30, [sp, #-0x10]!
        *load_static_b(8, AND_IS_DAILY_VA),
        lambda pc, L: encode_cbz(pc, L["L_ica_0"], 8, False, True),
        *load_static_b(8, AND_IS_TRIAL_VA),
        lambda pc, L: encode_cbz(pc, L["L_ica_0"], 8, False, True),
        *load_static_x(0, AND_CUSTOM_MODS_VA),
        lambda pc, L: encode_cbz(pc, L["L_ica_0"], 0, True, False),
        *load_static_x(1, st_s_id),
        lambda pc, L: encode_cbz(pc, L["L_ica_0"], 1, True, False),
        lambda pc, _: encode_b(pc, AND_LIST_STR_CONTAINS, link=True),
        "00000012",  # and w0, w0, #1
        "fd7bc1a8",  # ldp x29, x30, [sp], #0x10
        "c0035fd6",  # ret
        "L_ica_0:",
        "e0031f2a",  # mov w0, wzr
        "fd7bc1a8",  # ldp x29, x30, [sp], #0x10
        "c0035fd6",  # ret
    ]

    # 3) helper_is_endless_or_climb_w8: replaces `ldrb w8, [x8]` (Settings::isEndless) -> returns w8 (0/1), preserves x0..x7, x9..x15!
    items += [
        "H_endless_or_climb_w8:",
        "08014039",  # ldrb w8, [x8]
        lambda pc, L: encode_cbz(pc, L["L_eoc_ret"], 8, False, True),
        "fd7bbca9",  # stp x29, x30, [sp, #-0x40]!
        "e00701a9",  # stp x0, x1, [sp, #0x10]
        "e20f02a9",  # stp x2, x3, [sp, #0x20]
        "e92b03a9",  # stp x9, x10, [sp, #0x30]
        lambda pc, L: encode_b(pc, L["H_is_climb_active"], link=True),
        "e803002a",  # mov w8, w0
        lambda pc, L: encode_cbz(pc, L["L_eoc_pop"], 8, False, False),
        *load_static_w(9, AND_ASC_LEVEL_VA),
        encode_cmp_w_imm(9, 20),
        "e8a79f1a",  # cset w8, lt  (1 if asc < 20 else 0)
        "L_eoc_pop:",
        "e92b43a9",  # ldp x9, x10, [sp, #0x30]
        "e20f42a9",  # ldp x2, x3, [sp, #0x20]
        "e00741a9",  # ldp x0, x1, [sp, #0x10]
        "fd7bc4a8",  # ldp x29, x30, [sp], #0x40
        "L_eoc_ret:",
        "c0035fd6",  # ret
    ]

    # 3b) helper_room_endless_x26: replaces `ldrb w8, [x26]` in AbstractRoom::update (0x02A0499C & 0x02A04E38)
    # Spoofs Settings::isEndless=1 for TheBeyond (NOT TheEnding) when Ascension Climb is active & asc < 20,
    # so Act 3 boss drops rewards & opens COMBAT_REWARD just like Act 1/2 bosses.
    items += [
        "H_room_endless_x26:",
        "48034039",  # ldrb w8, [x26]
        lambda pc, L: encode_cbz(pc, L["L_re_ret"], 8, False, True),
        "fd7bbfa9",  # stp x29, x30, [sp, #-0x10]!
        "600340f9",  # ldr x0, [x27] (CardCrawlGame::dungeon)
        lambda pc, _: encode_b(pc, AND_IS_THE_BEYOND_PLT, link=True),
        lambda pc, L: encode_cbz(pc, L["L_re_zero"], 0, True, False),
        "e8031aaa",  # mov x8, x26
        lambda pc, L: encode_b(pc, L["H_endless_or_climb_w8"], link=True),
        lambda pc, L: encode_b(pc, L["L_re_pop"], link=False),
        "L_re_zero:",
        "e8031f2a",  # mov w8, wzr
        "L_re_pop:",
        "fd7bc1a8",  # ldp x29, x30, [sp], #0x10
        "L_re_ret:",
        "c0035fd6",  # ret
    ]

    # 3c) helper_proceed_beyond_branch: replaces `cbnz w8, #0x2b790b8` at 0x02B790AC in ProceedButton::update
    # When endless/climb loop is active (w8 != 0) and screen != COMBAT_REWARD (e.g. existing post-Boss-3 save),
    # jump directly to goToTreasureRoom() (0x02B791E4) so tapping Continue always enters the Boss Relic chest.
    items += [
        "H_proceed_beyond_branch:",
        lambda pc, L: encode_cbz(pc, L["L_pbb_vic"], 8, False, False),
        "a90240b9",  # ldr w9, [x21] (AbstractDungeon::screen)
        encode_cmp_w_imm(9, 10),  # CurrentScreen.COMBAT_REWARD == 10
        lambda pc, L: encode_b_cond(pc, L["L_pbb_norm"], 0x0),  # b.eq -> 0x02B790B8
        lambda pc, _: encode_b(pc, PROCEED_GO_TREASURE_VA, link=False),
        "L_pbb_norm:",
        lambda pc, _: encode_b(pc, PROCEED_BEYOND_BR_VA + 12, link=False),  # 0x02B790B8
        "L_pbb_vic:",
        lambda pc, _: encode_b(pc, PROCEED_BEYOND_BR_VA + 4, link=False),   # 0x02B790B0
    ]

    # 4) helper_play_panels_finish: hooked at 0x02AA113C (exclusively in PLAY branch; x19=panels, x21=&PANEL_Y, x22=&scale, x23=&WIDTH)
    # Note: s8 is saved in initializePanels prologue; we also save d9..d11 on stack if needed.
    items += [
        "H_play_panels_finish:",
        "ea27be6d",  # stp d10, d9, [sp, #-0x20]!
        "eb0b00fd",  # str d11, [sp, #0x10]
        # d9 = W * 0.5f, d10 = scale, d11 = PANEL_Y
        "e80240b9",  # ldr w8, [x23]
        encode_scvtf_s_w(9, 8),
        *encode_fmov_s_hi16(0, 8, 0.5),
        encode_fmul_s(9, 9, 0),
        "ca0240bd",  # ldr s10, [x22]
        "ab0240bd",  # ldr s11, [x21]
        # Create Panel 2 (Custom: result=2, pColor=0/RED) at cx + 220*s
        *encode_fmov_s_hi16(0, 8, 220.0),
        encode_fmul_s(0, 0, 10),
        encode_fadd_s(0, 9, 0),
        encode_fmov_s_s(1, 11),
        "e0031faa",  # mov x0, xzr
        encode_movz_w(1, 2),
        "e2031f2a",  # mov w2, wzr
        lambda pc, _: encode_b(pc, AND_PANEL_BTN_CTOR, link=True),
        "e10300aa",  # mov x1, x0
        "e00313aa",  # mov x0, x19
        lambda pc, _: encode_b(pc, AND_LIST_BTN_ADD, link=True),
        # Move Panel 0 -> cx - 660*s
        "e00313aa",  # mov x0, x19
        "e1031f2a",  # mov w1, wzr
        lambda pc, _: encode_b(pc, AND_LIST_BTN_GET, link=True),
        encode_ldr_x_uoff(0, 0, 0x10),  # btn0->hb
        *encode_fmov_s_hi16(1, 8, 660.0),
        encode_fmul_s(1, 1, 10),
        encode_fsub_s(0, 9, 1),
        encode_fmov_s_s(1, 11),
        lambda pc, _: encode_b(pc, AND_HITBOX_MOVE, link=True),
        # Move Panel 1 -> cx - 220*s
        "e00313aa",  # mov x0, x19
        encode_movz_w(1, 1),
        lambda pc, _: encode_b(pc, AND_LIST_BTN_GET, link=True),
        encode_ldr_x_uoff(0, 0, 0x10),  # btn1->hb
        *encode_fmov_s_hi16(1, 8, 220.0),
        encode_fmul_s(1, 1, 10),
        encode_fsub_s(0, 9, 1),
        encode_fmov_s_s(1, 11),
        lambda pc, _: encode_b(pc, AND_HITBOX_MOVE, link=True),
        # Ensure strings & create Panel 3 (Ascension Climb: result=0/PLAY_NORMAL, pColor=0/RED) at cx + 660*s
        lambda pc, L: encode_b(pc, L["H_ensure_strings"], link=True),
        *encode_fmov_s_hi16(0, 8, 660.0),
        encode_fmul_s(0, 0, 10),
        encode_fadd_s(0, 9, 0),
        encode_fmov_s_s(1, 11),
        "e0031faa",  # mov x0, xzr
        "e1031f2a",  # mov w1, wzr (PLAY_NORMAL)
        "e2031f2a",  # mov w2, wzr (RED)
        lambda pc, _: encode_b(pc, AND_PANEL_BTN_CTOR, link=True),
        "f40300aa",  # mov x20, x0 (save panel3)
        *load_static_x(8, st_s_hdr),
        encode_str_x_uoff(8, 20, 0x50),  # header = "Ascension Climb"
        *load_static_x(8, st_s_desc),
        encode_str_x_uoff(8, 20, 0x58),  # description = "Ascension 0 to 20, nonstop."
        *load_static_x(8, AND_P_LOOP_VA),
        encode_str_x_uoff(8, 20, 0x40),  # portraitImg = P_LOOP
        *load_static_x(8, AND_PANEL_BG_RED_VA),
        encode_str_x_uoff(8, 20, 0x48),  # panelImg = MENU_PANEL_BG_RED
        "e00313aa",  # mov x0, x19
        "e10314aa",  # mov x1, x20
        lambda pc, _: encode_b(pc, AND_LIST_BTN_ADD, link=True),
        # Pop our d9..d11 + execute initializePanels epilogue
        "eb0b40fd",  # ldr d11, [sp, #0x10]
        "ea27c26c",  # ldp d10, d9, [sp], #0x20
        "f44f43a9",  # ldp x20, x19, [sp, #0x30]
        "f65742a9",  # ldp x22, x21, [sp, #0x20]
        "fe5f41a9",  # ldp x30, x23, [sp, #0x10]
        "e80744fc",  # ldr d8, [sp], #0x40
        "c0035fd6",  # ret
    ]

    # 5) helper_panel_btn_click: hooked at 0x02A93AD4 (x19 = MainMenuPanelButton* this)
    items += [
        "H_panel_btn_click:",
        "fd7bbfa9",  # stp x29, x30, [sp, #-0x10]!
        lambda pc, L: encode_b(pc, L["H_ensure_strings"], link=True),
        encode_ldr_x_uoff(8, 19, 0x50),  # btn->header
        *load_static_x(9, st_s_hdr),
        "1f0109eb",  # cmp x8, x9
        lambda pc, L: encode_b_cond(pc, L["L_pbc_other"], 0x1),  # b.ne
        # Clicked Ascension Climb panel
        lambda pc, _: encode_adrp(pc, st_sel, 9),
        encode_movz_w(10, 1),
        encode_str_w_uoff(10, 9, st_sel & 0xFFF),
        encode_str_w_uoff(10, 9, st_div & 0xFFF),
        encode_str_w_uoff(10, 9, st_col & 0xFFF),
        lambda pc, L: encode_b(pc, L["L_pbc_done"], link=False),
        "L_pbc_other:",
        lambda pc, _: encode_adrp(pc, st_sel, 9),
        encode_str_w_uoff(31, 9, st_sel & 0xFFF),
        *load_static_x(0, AND_CUSTOM_MODS_VA),
        lambda pc, L: encode_cbz(pc, L["L_pbc_done"], 0, True, False),
        *load_static_x(1, st_s_id),
        lambda pc, _: encode_b(pc, AND_LIST_STR_REMOVE, link=True),
        "L_pbc_done:",
        "fd7bc1a8",  # ldp x29, x30, [sp], #0x10
        "681a40b9",  # ldr w8, [x19, #0x18] (displaced insn)
        "c0035fd6",  # ret
    ]

    # 6) helper_update_asc_or_climb: replaces bl updateAscensionToggle@plt (x0 = CharacterSelectScreen*)
    items += [
        "H_update_asc_or_climb:",
        *load_static_w(8, st_sel),
        lambda pc, L: encode_cbz(pc, L["L_uac_climb"], 8, False, True),
        lambda pc, _: encode_b(pc, AND_CHAR_UPD_ASC_TOGGLE, link=False),
        "L_uac_climb:",
        encode_strb_uoff(31, 0, 0x4D),   # isAscensionModeUnlocked = false
        encode_strb_uoff(31, 0, 0x4C),   # isAscensionMode = false
        encode_str_w_uoff(31, 0, 0x70),  # ascensionLevel = 0
        encode_ldrb_uoff(8, 0, 0x30),    # anySelected
        lambda pc, L: encode_cbz(pc, L["L_uac_ret0"], 8, False, False),
        "fd7bbfa9",  # stp x29, x30, [sp, #-0x10]!
        # s0 = cx = W*0.5, s1 = scale, s2 = (float)mX, s3 = (float)mY
        *load_static_w(8, AND_WIDTH_VA),
        encode_scvtf_s_w(0, 8),
        *encode_fmov_s_hi16(4, 8, 0.5),
        encode_fmul_s(0, 0, 4),
        *load_static_s(1, 8, AND_SCALE_VA),
        *load_static_w(8, AND_INPUT_MX_VA),
        encode_scvtf_s_w(2, 8),
        *load_static_w(8, AND_INPUT_MY_VA),
        encode_scvtf_s_w(3, 8),
        # Check Y in [46*s, 94*s]
        *encode_fmov_s_hi16(4, 8, 46.0),
        encode_fmul_s(4, 4, 1),
        *encode_fmov_s_hi16(5, 8, 94.0),
        encode_fmul_s(5, 5, 1),
        encode_fcmp_s(3, 4),
        lambda pc, L: encode_b_cond(pc, L["L_uac_nohov"], 0xB),  # b.lt
        encode_fcmp_s(3, 5),
        lambda pc, L: encode_b_cond(pc, L["L_uac_nohov"], 0xC),  # b.gt
        # Diverse X in [cx - 350*s, cx - 30*s] -> w10
        *encode_fmov_s_hi16(4, 8, 350.0),
        encode_fmul_s(4, 4, 1),
        encode_fsub_s(4, 0, 4),
        *encode_fmov_s_hi16(5, 8, 30.0),
        encode_fmul_s(5, 5, 1),
        encode_fsub_s(5, 0, 5),
        "ea031f2a",  # mov w10, wzr
        encode_fcmp_s(2, 4),
        lambda pc, L: encode_b_cond(pc, L["L_uac_chk_col"], 0xB),
        encode_fcmp_s(2, 5),
        lambda pc, L: encode_b_cond(pc, L["L_uac_chk_col"], 0xC),
        encode_movz_w(10, 1),
        "L_uac_chk_col:",
        # Colorless X in [cx + 50*s, cx + 370*s] -> w11
        *encode_fmov_s_hi16(4, 8, 50.0),
        encode_fmul_s(4, 4, 1),
        encode_fadd_s(4, 0, 4),
        *encode_fmov_s_hi16(5, 8, 370.0),
        encode_fmul_s(5, 5, 1),
        encode_fadd_s(5, 0, 5),
        "eb031f2a",  # mov w11, wzr
        encode_fcmp_s(2, 4),
        lambda pc, L: encode_b_cond(pc, L["L_uac_store_hov"], 0xB),
        encode_fcmp_s(2, 5),
        lambda pc, L: encode_b_cond(pc, L["L_uac_store_hov"], 0xC),
        encode_movz_w(11, 1),
        lambda pc, L: encode_b(pc, L["L_uac_store_hov"], link=False),
        "L_uac_nohov:",
        "ea031f2a",  # mov w10, wzr
        "eb031f2a",  # mov w11, wzr
        "L_uac_store_hov:",
        lambda pc, _: encode_adrp(pc, st_dhv, 9),
        encode_str_w_uoff(10, 9, st_dhv & 0xFFF),
        encode_str_w_uoff(11, 9, st_chv & 0xFFF),
        # Check InputHelper::justClickedLeft
        *load_static_b(8, AND_INPUT_CLICK_VA),
        lambda pc, L: encode_cbz(pc, L["L_uac_pop"], 8, False, False),
        lambda pc, L: encode_cbz(pc, L["L_uac_click_col"], 10, False, False),
        encode_ldr_w_uoff(12, 9, st_div & 0xFFF),
        encode_eor_w_imm1(12, 12),
        encode_str_w_uoff(12, 9, st_div & 0xFFF),
        lambda pc, L: encode_b(pc, L["L_uac_play_sfx"], link=False),
        "L_uac_click_col:",
        lambda pc, L: encode_cbz(pc, L["L_uac_pop"], 11, False, False),
        encode_ldr_w_uoff(12, 9, st_col & 0xFFF),
        encode_eor_w_imm1(12, 12),
        encode_str_w_uoff(12, 9, st_col & 0xFFF),
        "L_uac_play_sfx:",
        *load_static_x(0, AND_SOUND_VA),
        lambda pc, L: encode_cbz(pc, L["L_uac_pop"], 0, True, False),
        *load_static_x(1, AND_STR_UI_CLICK_VA),
        lambda pc, _: encode_b(pc, AND_SOUND_PLAY, link=True),
        "L_uac_pop:",
        "fd7bc1a8",  # ldp x29, x30, [sp], #0x10
        "L_uac_ret0:",
        "c0035fd6",  # ret
    ]

    # 7) helper_char_select_render_tail: hooked at 0x02A3D628 (x20 = screen, x19 = SpriteBatch* sb)
    items += [
        "H_char_render_tail:",
        *load_static_w(8, st_sel),
        lambda pc, L: encode_cbz(pc, L["L_crt_epi"], 8, False, False),
        "ea27be6d",  # stp d10, d9, [sp, #-0x20]!
        "ec2f016d",  # stp d12, d11, [sp, #0x10]
        lambda pc, L: encode_b(pc, L["H_ensure_strings"], link=True),
        # d9 = cx = W*0.5, d10 = scale, d11 = H
        *load_static_w(8, AND_WIDTH_VA),
        encode_scvtf_s_w(9, 8),
        *encode_fmov_s_hi16(0, 8, 0.5),
        encode_fmul_s(9, 9, 0),
        *load_static_s(10, 8, AND_SCALE_VA),
        *load_static_w(8, AND_HEIGHT_VA),
        encode_scvtf_s_w(11, 8),
        encode_ldrb_uoff(8, 20, 0x30),  # anySelected
        lambda pc, L: encode_cbz(pc, L["L_crt_sel"], 8, False, True),
        # Not selected: draw banner at (cx, H - 70*s)
        "e00313aa",  # mov x0, x19 (sb)
        *load_static_x(1, AND_FONT_TITLE_VA),
        *load_static_x(2, st_s_ban),
        encode_fmov_s_s(0, 9),
        *encode_fmov_s_hi16(1, 8, 70.0),
        encode_fmul_s(1, 1, 10),
        encode_fsub_s(1, 11, 1),
        *load_static_x(3, AND_GOLD_COLOR_VA),
        lambda pc, _: encode_b(pc, AND_FONT_CENTERED, link=True),
        lambda pc, L: encode_b(pc, L["L_crt_pop"], link=False),
        "L_crt_sel:",
        # Selected: draw banner at (cx, 118*s)
        "e00313aa",  # mov x0, x19 (sb)
        *load_static_x(1, AND_FONT_TITLE_VA),
        *load_static_x(2, st_s_ban),
        encode_fmov_s_s(0, 9),
        *encode_fmov_s_hi16(1, 8, 118.0),
        encode_fmul_s(1, 1, 10),
        *load_static_x(3, AND_GOLD_COLOR_VA),
        lambda pc, _: encode_b(pc, AND_FONT_CENTERED, link=True),
        # sb.setColor(1,1,1,1)
        "e00313aa",
        *encode_fmov_s_hi16(0, 8, 1.0),
        encode_fmov_s_s(1, 0),
        encode_fmov_s_s(2, 0),
        encode_fmov_s_s(3, 0),
        lambda pc, _: encode_b(pc, AND_SB_SET_COLOR, link=True),
        # Diverse box: x = cx - 350*s, y = 54*s, w = 32*s, h = 32*s (d12 = 32*s)
        *encode_fmov_s_hi16(12, 8, 32.0),
        encode_fmul_s(12, 12, 10),
        "e00313aa",
        *load_static_x(1, AND_OPT_TOGGLE_VA),
        *encode_fmov_s_hi16(0, 8, 350.0),
        encode_fmul_s(0, 0, 10),
        encode_fsub_s(0, 9, 0),
        *encode_fmov_s_hi16(1, 8, 54.0),
        encode_fmul_s(1, 1, 10),
        encode_fmov_s_s(2, 12),
        encode_fmov_s_s(3, 12),
        lambda pc, _: encode_b(pc, AND_SB_DRAW_4F, link=True),
        *load_static_w(8, st_div),
        lambda pc, L: encode_cbz(pc, L["L_crt_div_lbl"], 8, False, False),
        "e00313aa",
        *load_static_x(1, AND_OPT_TOGGLE_ON_VA),
        *encode_fmov_s_hi16(0, 8, 350.0),
        encode_fmul_s(0, 0, 10),
        encode_fsub_s(0, 9, 0),
        *encode_fmov_s_hi16(1, 8, 54.0),
        encode_fmul_s(1, 1, 10),
        encode_fmov_s_s(2, 12),
        encode_fmov_s_s(3, 12),
        lambda pc, _: encode_b(pc, AND_SB_DRAW_4F, link=True),
        "L_crt_div_lbl:",
        "e00313aa",
        *load_static_x(1, AND_FONT_TITLE_VA),
        *load_static_x(2, st_s_div),
        *encode_fmov_s_hi16(0, 8, 310.0),
        encode_fmul_s(0, 0, 10),
        encode_fsub_s(0, 9, 0),
        *encode_fmov_s_hi16(1, 8, 70.0),
        encode_fmul_s(1, 1, 10),
        *load_static_x(3, AND_CREAM_COLOR_VA),
        *load_static_w(8, st_dhv),
        lambda pc, L: encode_cbz(pc, L["L_crt_div_draw"], 8, False, False),
        *load_static_x(3, AND_GOLD_COLOR_VA),
        "L_crt_div_draw:",
        lambda pc, _: encode_b(pc, AND_FONT_LEFT, link=True),
        # Colorless box: x = cx + 50*s, y = 54*s, w = 32*s, h = 32*s
        "e00313aa",
        *encode_fmov_s_hi16(0, 8, 1.0),
        encode_fmov_s_s(1, 0),
        encode_fmov_s_s(2, 0),
        encode_fmov_s_s(3, 0),
        lambda pc, _: encode_b(pc, AND_SB_SET_COLOR, link=True),
        "e00313aa",
        *load_static_x(1, AND_OPT_TOGGLE_VA),
        *encode_fmov_s_hi16(0, 8, 50.0),
        encode_fmul_s(0, 0, 10),
        encode_fadd_s(0, 9, 0),
        *encode_fmov_s_hi16(1, 8, 54.0),
        encode_fmul_s(1, 1, 10),
        encode_fmov_s_s(2, 12),
        encode_fmov_s_s(3, 12),
        lambda pc, _: encode_b(pc, AND_SB_DRAW_4F, link=True),
        *load_static_w(8, st_col),
        lambda pc, L: encode_cbz(pc, L["L_crt_col_lbl"], 8, False, False),
        "e00313aa",
        *load_static_x(1, AND_OPT_TOGGLE_ON_VA),
        *encode_fmov_s_hi16(0, 8, 50.0),
        encode_fmul_s(0, 0, 10),
        encode_fadd_s(0, 9, 0),
        *encode_fmov_s_hi16(1, 8, 54.0),
        encode_fmul_s(1, 1, 10),
        encode_fmov_s_s(2, 12),
        encode_fmov_s_s(3, 12),
        lambda pc, _: encode_b(pc, AND_SB_DRAW_4F, link=True),
        "L_crt_col_lbl:",
        "e00313aa",
        *load_static_x(1, AND_FONT_TITLE_VA),
        *load_static_x(2, AND_STR_COLORLESS_VA),
        *encode_fmov_s_hi16(0, 8, 90.0),
        encode_fmul_s(0, 0, 10),
        encode_fadd_s(0, 9, 0),
        *encode_fmov_s_hi16(1, 8, 70.0),
        encode_fmul_s(1, 1, 10),
        *load_static_x(3, AND_CREAM_COLOR_VA),
        *load_static_w(8, st_chv),
        lambda pc, L: encode_cbz(pc, L["L_crt_col_draw"], 8, False, False),
        *load_static_x(3, AND_GOLD_COLOR_VA),
        "L_crt_col_draw:",
        lambda pc, _: encode_b(pc, AND_FONT_LEFT, link=True),
        "L_crt_pop:",
        "ec2f416d",  # ldp d12, d11, [sp, #0x10]
        "ea27c26c",  # ldp d10, d9, [sp], #0x20
        "L_crt_epi:",
        "f44f45a9",  # ldp x20, x19, [sp, #0x50]
        "e81340fd",  # ldr d8, [sp, #0x20]
        "f65744a9",  # ldp x22, x21, [sp, #0x40]
        "fe5f43a9",  # ldp x30, x23, [sp, #0x30]
        "ff830191",  # add sp, sp, #0x60
        "c0035fd6",  # ret
    ]

    # 8) helper_char_select_confirm: hooked at 0x02A3CC8C (x19 = CharacterSelectScreen*)
    items += [
        "H_char_confirm:",
        "fd7bbea9",  # stp x29, x30, [sp, #-0x20]!
        "f44f01a9",  # stp x20, x19, [sp, #0x10]
        lambda pc, L: encode_b(pc, L["H_ensure_strings"], link=True),
        *load_static_w(8, st_sel),
        lambda pc, L: encode_cbz(pc, L["L_cc_normal"], 8, False, False),
        # Ascension Climb confirm: force A0, isEndless=0, build customMods + ModHelper
        lambda pc, _: encode_adrp(pc, AND_IS_ASC_MODE_VA, 8),
        encode_strb_uoff(31, 8, AND_IS_ASC_MODE_VA & 0xFFF),
        lambda pc, _: encode_adrp(pc, AND_ASC_LEVEL_VA, 8),
        encode_str_w_uoff(31, 8, AND_ASC_LEVEL_VA & 0xFFF),
        lambda pc, _: encode_adrp(pc, AND_IS_ENDLESS_VA, 8),
        encode_strb_uoff(31, 8, AND_IS_ENDLESS_VA & 0xFFF),
        "e0031faa",  # mov x0, xzr
        lambda pc, _: encode_b(pc, AND_LIST_STR_CTOR, link=True),
        "f40300aa",  # mov x20, x0 (custom List<String>*)
        *load_static_x(1, st_s_id),
        lambda pc, _: encode_b(pc, AND_LIST_STR_ADD, link=True),
        *load_static_w(8, st_div),
        lambda pc, L: encode_cbz(pc, L["L_cc_chk_col"], 8, False, False),
        "e00314aa",  # mov x0, x20
        *load_static_x(1, AND_STR_DIVERSE_VA),
        lambda pc, _: encode_b(pc, AND_LIST_STR_ADD, link=True),
        "L_cc_chk_col:",
        *load_static_w(8, st_col),
        lambda pc, L: encode_cbz(pc, L["L_cc_apply"], 8, False, False),
        "e00314aa",  # mov x0, x20
        *load_static_x(1, AND_STR_COLORLESS_VA),
        lambda pc, _: encode_b(pc, AND_LIST_STR_ADD, link=True),
        "L_cc_apply:",
        lambda pc, _: encode_adrp(pc, AND_CUSTOM_MODS_VA, 8),
        encode_str_x_uoff(20, 8, AND_CUSTOM_MODS_VA & 0xFFF),
        "e00314aa",  # mov x0, x20
        lambda pc, _: encode_b(pc, AND_MOD_SET_MODS, link=True),
        lambda pc, _: encode_b(pc, AND_MOD_CLEAR_NULLS, link=True),
        lambda pc, L: encode_b(pc, L["L_cc_done"], link=False),
        "L_cc_normal:",
        *load_static_x(0, AND_CUSTOM_MODS_VA),
        lambda pc, L: encode_cbz(pc, L["L_cc_done"], 0, True, False),
        *load_static_x(1, st_s_id),
        lambda pc, _: encode_b(pc, AND_LIST_STR_REMOVE, link=True),
        "L_cc_done:",
        "f44f41a9",  # ldp x20, x19, [sp, #0x10]
        "fd7bc2a8",  # ldp x29, x30, [sp], #0x20
        "680e40f9",  # ldr x8, [x19, #0x18] (displaced insn)
        "c0035fd6",  # ret
    ]

    # 9) helper_get_dungeon_exordium: hooked at 0x0276552C (tail-call to Exordium::$Ctor@plt; x0=0, x1=player, x2=emptyList)
    items += [
        "H_get_dungeon_exordium:",
        "fd7bbda9",  # stp x29, x30, [sp, #-0x30]!
        "e00701a9",  # stp x0, x1, [sp, #0x10]
        encode_str_x_uoff(2, 31, 0x20),  # str x2, [sp, #0x20]
        lambda pc, L: encode_b(pc, L["H_is_climb_active"], link=True),
        lambda pc, L: encode_cbz(pc, L["L_gde_go"], 0, False, False),
        *load_static_w(8, AND_FLOOR_NUM_VA),
        encode_cmp_w_imm(8, 1),
        lambda pc, L: encode_b_cond(pc, L["L_gde_newrun"], 0xB),  # b.lt (floorNum < 1 -> initial A0 start)
        lambda pc, _: encode_adrp(pc, AND_ASC_LEVEL_VA, 9),
        encode_ldr_w_uoff(8, 9, AND_ASC_LEVEL_VA & 0xFFF),
        encode_cmp_w_imm(8, 20),
        lambda pc, L: encode_b_cond(pc, L["L_gde_go"], 0xA),  # b.ge (>= 20)
        encode_add_w_imm(8, 8, 1),
        encode_str_w_uoff(8, 9, AND_ASC_LEVEL_VA & 0xFFF),
        lambda pc, _: encode_adrp(pc, AND_IS_ASC_MODE_VA, 9),
        encode_movz_w(10, 1),
        encode_strb_uoff(10, 9, AND_IS_ASC_MODE_VA & 0xFFF),
        *load_static_x(0, AND_TOP_PANEL_VA),
        lambda pc, L: encode_cbz(pc, L["L_gde_go"], 0, True, False),
        lambda pc, _: encode_b(pc, AND_TOP_PANEL_SETUP_ASC, link=True),
        lambda pc, L: encode_b(pc, L["L_gde_go"], link=False),
        "L_gde_newrun:",
        # Initial A0 start: if Diverse is enabled and player->masterMaxOrbs == 0, grant 1 orb slot
        *load_static_w(8, st_div),
        lambda pc, L: encode_cbz(pc, L["L_gde_go"], 8, False, False),
        encode_ldr_x_uoff(9, 31, 0x18),  # x9 = saved x1 (AbstractPlayer* player)
        lambda pc, L: encode_cbz(pc, L["L_gde_go"], 9, True, False),
        encode_ldr_w_uoff(8, 9, 0x208),  # player->masterMaxOrbs
        lambda pc, L: encode_cbz(pc, L["L_gde_go"], 8, False, True),
        encode_movz_w(8, 1),
        encode_str_w_uoff(8, 9, 0x208),
        "L_gde_go:",
        encode_ldr_x_uoff(2, 31, 0x20),  # ldr x2, [sp, #0x20]
        "e00741a9",  # ldp x0, x1, [sp, #0x10]
        "fd7bc3a8",  # ldp x29, x30, [sp], #0x30
        lambda pc, _: encode_b(pc, AND_EXORDIUM_CTOR_PLT, link=False),
    ]

    # 10) helper_load_player_save_tail: hooked at 0x027621D4 (CardCrawlGame::loadPlayerSave epilogue)
    items += [
        "H_load_save_tail:",
        lambda pc, L: encode_b(pc, L["H_ensure_strings"], link=True),
        lambda pc, L: encode_b(pc, L["H_is_climb_active"], link=True),
        lambda pc, L: encode_cbz(pc, L["L_lst_epi"], 0, False, False),
        *load_static_x(0, AND_CUSTOM_MODS_VA),
        lambda pc, L: encode_cbz(pc, L["L_lst_epi"], 0, True, False),
        lambda pc, _: encode_b(pc, AND_MOD_SET_MODS, link=True),
        lambda pc, _: encode_b(pc, AND_MOD_CLEAR_NULLS, link=True),
        "L_lst_epi:",
        "fa6748a9",  # ldp x26, x25, [sp, #0x80]
        "fc6f47a9",  # ldp x28, x27, [sp, #0x70]
        "fd7b46a9",  # ldp x29, x30, [sp, #0x60]
        "ff030391",  # add sp, sp, #0xc0
        "c0035fd6",  # ret
    ]

    # Resolve labels and assemble
    labels: dict[str, int] = {}
    pc = CLIMB_CAVE_BASE_VA
    for it in items:
        if isinstance(it, str) and it.endswith(":"):
            labels[it[:-1]] = pc
        else:
            pc += 4
    assert pc <= CLIMB_CAVE_END_VA, f"Ascension Climb cave code overflow: {pc:#x} > {CLIMB_CAVE_END_VA:#x}"
    code = assemble_arm64(CLIMB_CAVE_BASE_VA, items)
    return labels, code, str_base_va, bytes(str_blob)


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

    # Extend ELF PT_LOAD[4].p_memsz and .bss sh_size to formally include CAMPFIRE_STATE_VA + CLIMB_STATE_VA (0x03F5F400..0x03F5F47F)
    extend_elf_bss_bounds(so, 0x03F5F480)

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

    # 7. Unlock all 4 characters (leaves card/relic unlocks untouched), unlock all Play modes, and add Ascension Climb mode
    fo_cc = CLIMB_CAVE_BASE_VA + VA_TO_FOFF
    assert bytes(so[fo_cc : fo_cc + 8]) == CLIMB_CAVE_ORIG, f"Climb cave orig mismatch @ {CLIMB_CAVE_BASE_VA:#x}"
    climb_labels, climb_code, str_base_va, str_blob = build_climb_cave()
    so[fo_cc : fo_cc + len(climb_code)] = climb_code
    fo_str = str_base_va + VA_TO_FOFF
    so[fo_str : fo_str + len(str_blob)] = str_blob

    # UnlockTracker::isCharacterLocked (post-$Cctor): mov w0, #0; ldp x20, x19, [sp, #0x10]; ldr x30, [sp], #0x20; ret
    fo_uc = UNLOCK_CHAR_HOOK_VA + VA_TO_FOFF
    assert bytes(so[fo_uc : fo_uc + 4]) == UNLOCK_CHAR_ORIG
    so[fo_uc : fo_uc + 16] = bytes.fromhex("00008052f44f41a9fe0742f8c0035fd6")

    # Unlock Daily Climb & Custom Mode panels on Play menu
    NOP = bytes.fromhex("1f2003d5")
    hook_insn(MENU_DAILY_UNLOCK_VA, MENU_DAILY_UNLOCK_ORIG, NOP)
    hook_insn(MENU_CUSTOM_UNLOCK_VA, MENU_CUSTOM_UNLOCK_ORIG, NOP)
    hook_insn(MENU_PLAY_FINISH_VA, MENU_PLAY_FINISH_ORIG, encode_b(MENU_PLAY_FINISH_VA, climb_labels["H_play_panels_finish"], link=False))
    hook_insn(PANEL_BTN_CLICK_VA, PANEL_BTN_CLICK_ORIG, encode_b(PANEL_BTN_CLICK_VA, climb_labels["H_panel_btn_click"], link=True))
    hook_insn(CHAR_UPD_ASC1_VA, CHAR_UPD_ASC1_ORIG, encode_b(CHAR_UPD_ASC1_VA, climb_labels["H_update_asc_or_climb"], link=True))
    hook_insn(CHAR_UPD_ASC2_VA, CHAR_UPD_ASC2_ORIG, encode_b(CHAR_UPD_ASC2_VA, climb_labels["H_update_asc_or_climb"], link=True))
    hook_insn(CHAR_RENDER_TAIL_VA, CHAR_RENDER_TAIL_ORIG, encode_b(CHAR_RENDER_TAIL_VA, climb_labels["H_char_render_tail"], link=False))
    hook_insn(CHAR_CONFIRM_VA, CHAR_CONFIRM_ORIG, encode_b(CHAR_CONFIRM_VA, climb_labels["H_char_confirm"], link=True))
    hook_insn(PROCEED_ENDLESS_VA, PROCEED_ENDLESS_ORIG, encode_b(PROCEED_ENDLESS_VA, climb_labels["H_endless_or_climb_w8"], link=True))
    hook_insn(PROCEED_BEYOND_BR_VA, PROCEED_BEYOND_BR_ORIG, encode_b(PROCEED_BEYOND_BR_VA, climb_labels["H_proceed_beyond_branch"], link=False))
    hook_insn(ROOM_ENDLESS_SFX_VA, ROOM_ENDLESS_ORIG, encode_b(ROOM_ENDLESS_SFX_VA, climb_labels["H_room_endless_x26"], link=True))
    hook_insn(ROOM_ENDLESS_REWARD_VA, ROOM_ENDLESS_ORIG, encode_b(ROOM_ENDLESS_REWARD_VA, climb_labels["H_room_endless_x26"], link=True))
    hook_insn(TREASURE_ENDLESS_VA, TREASURE_ENDLESS_ORIG, encode_b(TREASURE_ENDLESS_VA, climb_labels["H_endless_or_climb_w8"], link=True))
    hook_insn(GET_DUNGEON_EXORDIUM_VA, GET_DUNGEON_EXORDIUM_ORIG, encode_b(GET_DUNGEON_EXORDIUM_VA, climb_labels["H_get_dungeon_exordium"], link=False))
    hook_insn(LOAD_SAVE_TAIL_VA, LOAD_SAVE_TAIL_ORIG, encode_b(LOAD_SAVE_TAIL_VA, climb_labels["H_load_save_tail"], link=False))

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
