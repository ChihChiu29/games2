#!/usr/bin/env python3
"""
Streets of Rage 4 (Nintendo Switch)
Base (0100EC9010258000) + Mr. X Nightmare DLC (0100EC9010259001) + Update v458752 (v1.0.8)
SuperXCI Merger & Story Mode Roguelike Upgrades Mod Patcher.

Patches Update v458752 `main` NSO0 (BuildID 8817441976E32E94909A95F64405A99A):
  1. ActivableInstance.on_activate @ 0x006CC024 -> cave_on_activate:
       In Story Mode (non-Survival), picking a Bonus TV decrements pending_upgrades,
       clears active_tv_flag, sets a 45-frame (0.75s) respawn cooldown for chained
       multi-upgrades, and runs the vanilla despawn-other-TVs + cleanup loop @ 0x6CC04C.
       Survival Mode behavior is 100% untouched.
  2. GameState.update @ 0x0078ECE4 -> bl cave_story_tick:
       Calls LevelState.update(levelState), then in Story Mode (ChallengeOrCampaign,
       mode == 0):
         - Tracks team score across players; every SCORE_STEP (10,000) points queues +1
           pending upgrade (supports queuing multiple upgrades before "GO!").
         - Defeating a boss (GameState.bossHasBeenKilled) queues +1 pending upgrade
           carried cleanly into the start of the next stage.
         - When pending_upgrades > 0 and either "GO!" triggers (displayGoTimer > 0),
           a multi-upgrade chain is active, or a new stage starts with carryover
           upgrades (framesElapsed in 60..90), drops 3 distinct Survival Bonus TVs
           around the player on verified walkable ground.
         - Filters out Revive (resuscitatePlayers), Ally (buff == 0x12, Survival-only),
           and perks that reached their maxOccurrences cap on Player 1.
         - Breaking a Bonus TV applies the perk natively via ActivableInstance and
           despawns the other 2 TVs; if more upgrades remain pending, the next set of
           3 Bonus TVs drops 0.75s later until all pending upgrades are spent.
         - Perks persist across Stages 1-12 via vanilla PlayerState_s.bonusIdArray.

Merges Base + DLC (from source XCI) + Patched v458752 Update (from NSP, rights_id stripped)
into a single trimmed SuperXCI, then cryptographically & statically verifies the entire output.
"""

import argparse
import hashlib
import os
import struct
import lz4.block
from cryptography.hazmat.primitives.ciphers import Cipher, algorithms, modes

# ---- Target Binary Constants (v458752 / v1.0.8) ----
UPD_BUILD_ID = "8817441976E32E94909A95F64405A99A092B43DC000000000000000000000000"
ORIG_TEXT_SZ = 0x0345A650
RODATA_MOFF  = 0x0345B000
DATA_MOFF    = 0x05329000
DATA_MSZ     = 0x003EAE90
ORIG_BSS_SZ  = 0x01B24170

CAVE_BASE    = ORIG_TEXT_SZ                     # 0x0345A650 (0x9B0 bytes slack before .rodata)
BSS_STATE    = DATA_MOFF + DATA_MSZ + ORIG_BSS_SZ  # 0x07238000 (extended .bss +0x100)
BSS_EXT_SZ   = 0x100

# Hook sites & verified original instructions
HOOK_ON_ACTIVATE      = 0x006CC024
HOOK_ON_ACTIVATE_ORIG = bytes.fromhex("40f20736")  # tbz w0, #0, #0x6cbe6c
ON_ACTIVATE_SURVIVAL  = 0x006CC028
ON_ACTIVATE_DESPAWN   = 0x006CC04C

HOOK_GAMESTATE_UPDATE      = 0x0078ECE4
HOOK_GAMESTATE_UPDATE_ORIG = bytes.fromhex("ef720094")  # bl #0x7ab8a0

HOOK_SPAWN_PICKUP      = 0x0079E3A4
HOOK_SPAWN_PICKUP_ORIG = bytes.fromhex("a3f0ff97")  # bl #0x79a630

HOOK_CRATE_DROP      = 0x0074B4B4
HOOK_CRATE_DROP_ORIG = bytes.fromhex("8b4b0194")  # bl #0x79e2e0

HOOK_SPAWN_NPC      = 0x0079A424
HOOK_SPAWN_NPC_ORIG = bytes.fromhex("447f4092")  # and x4, x26, #0xffffffff

HOOK_ELITE_BOUNTY      = 0x007B36E4
HOOK_ELITE_BOUNTY_ORIG = bytes.fromhex("20013fd6")  # blr x9 (virtual on_die)

HOOK_COMBO_REWARD      = 0x00790B7C
HOOK_COMBO_REWARD_ORIG = bytes.fromhex("c58eff97")  # bl #0x774690 (game.get_Config)

# Inline Arcade unlock, fast-cutscene, & elemental-stacking patches
HOOK_ARCADE_UNLOCK      = 0x0084C4B0
HOOK_ARCADE_UNLOCK_ORIG = bytes.fromhex("f30f1ef8fd7b01a9")  # str x19,[sp,#-0x20]!; stp x29,x30,[sp,#0x10]
HOOK_ARCADE_UNLOCK_NEW  = bytes.fromhex("20008052c0035fd6")  # mov w0, #1; ret

HOOK_STORY_UNLOCK      = 0x0084D190
HOOK_STORY_UNLOCK_ORIG = bytes.fromhex("f90f1bf8f85f01a9")  # str x25,[sp,#-0x50]!; stp x24,x23,[sp,#0x10]
HOOK_STORY_UNLOCK_NEW  = bytes.fromhex("20008052c0035fd6")  # mov w0, #1; ret

HOOK_ARCADE_SKIP_START      = 0x008504F4
HOOK_ARCADE_SKIP_START_ORIG = bytes.fromhex("08e0403968000035")  # ldrb w8,[x0,#0x38]; cbnz w8,#0x850504
HOOK_ARCADE_SKIP_START_NEW  = bytes.fromhex("682240b968000837")  # ldr w8,[x19,#0x20]; tbnz w8,#1,#0x850504

HOOK_ARCADE_SKIP_END      = 0x00850A0C
HOOK_ARCADE_SKIP_END_ORIG = bytes.fromhex("08e04039e8070034")  # ldrb w8,[x0,#0x38]; cbz w8,#0x850b0c
HOOK_ARCADE_SKIP_END_NEW  = bytes.fromhex("682240b9e8070836")  # ldr w8,[x19,#0x20]; tbz w8,#1,#0x850b0c

HOOK_ELEM_STACK      = 0x006CCD28
HOOK_ELEM_STACK_ORIG = bytes.fromhex("1ea20294")  # bl #0x7755a0 (get_SurvivalGameMode)
HOOK_ELEM_STACK_NEW  = bytes.fromhex("08000014")  # b #0x6ccd48 (always stack elemental perks!)

HOOK_CHAR_UNLOCK      = 0x00837590
HOOK_CHAR_UNLOCK_ORIG = bytes.fromhex("ffc301d1fc6f01a9")  # sub sp,sp,#0x70; stp x28,x27,[sp,#0x10]
HOOK_CHAR_UNLOCK_NEW  = bytes.fromhex("20008052c0035fd6")  # mov w0, #1; ret

HOOK_STORY_LOCK      = 0x0087CE20
HOOK_STORY_LOCK_ORIG = bytes.fromhex("f30f1ef8fd7b01a9")  # str x19,[sp,#-0x20]!; stp x29,x30,[sp,#0x10]
HOOK_STORY_LOCK_NEW  = bytes.fromhex("00008052c0035fd6")  # mov w0, #0; ret

HOOK_SCALE_MAXLIFE      = 0x006F1408
HOOK_SCALE_MAXLIFE_ORIG = bytes.fromhex("e003142a")  # mov w0, w20
HOOK_SCALE_DMG          = 0x00701D00
HOOK_SCALE_DMG_ORIG     = bytes.fromhex("e003132a")  # mov w0, w19
HOOK_SCALE_DMG_SKIP     = 0x00701B90
HOOK_SCALE_DMG_SKIP_ORIG = bytes.fromhex("800b0054") # b.eq #0x701d00 (!IsPlayer)
HOOK_SCALE_DMG_SKIP_NEW  = bytes.fromhex("a00b0054") # b.eq #0x701d04 (skip hook, w0==1.0)
HOOK_SKIP_INTRO_VID       = 0x0084F7D8
HOOK_SKIP_STAGE_START_1   = 0x0084F9E0
HOOK_SKIP_STAGE_START_2   = 0x0084FA20
HOOK_TIER_ID_ORIG         = bytes.fromhex("681240b9")  # ldr w8, [x19, #0x10] (this.tierId)
HOOK_PRESERVE_BONUS        = 0x0087F2FC
HOOK_PRESERVE_BONUS_ORIG   = bytes.fromhex("1f2900f9") # str xzr, [x8, #0x50] (playerArray[i].bonusIdArray = null)

# Secondary code cave in dead unreachable body of CharacterSelectionScreen.is_character_unlocked
# (prologue @ 0x00837590 is patched to `mov w0, #1; ret`, leaving 0x00837598..0x0083779C = 516 bytes dead!)
CAVE2_BASE         = 0x00837598
CAVE2_MAX_SZ       = 0x0083779C - CAVE2_BASE  # 516 bytes
CAVE2_ENEMY_PROMO  = CAVE2_BASE + 0x00
CAVE2_MINION_DROP  = CAVE2_BASE + 0x04
CAVE2_BOSS_KILLED  = CAVE2_BASE + 0x08
CAVE2_ADV_THRESH   = CAVE2_BASE + 0x0C
CAVE2_SPAWNER_CHK  = CAVE2_BASE + 0x10

# Tertiary code cave in dead unreachable body of StoryStageFinished.internal_evaluate
# (prologue @ 0x0084D190 is patched to `mov w0, #1; ret`, leaving 0x0084D198..0x0084D394 = 508 bytes dead!)
CAVE3_BASE         = 0x0084D198
CAVE3_MAX_SZ       = 0x0084D394 - CAVE3_BASE  # 508 bytes
CAVE3_SCALE_HP     = CAVE3_BASE + 0x00
CAVE3_SCALE_DMG    = CAVE3_BASE + 0x04
CAVE3_EXTRA_SPAWN  = CAVE3_BASE + 0x08

# Quaternary code cave in dead unreachable body of CampaignAllStagesFinished.internal_evaluate
# (prologue @ 0x0084C4B0 is patched to `mov w0, #1; ret`, leaving 0x0084C4B8..0x0084C5E4 = 300 bytes dead!)
CAVE4_BASE         = 0x0084C4B8
CAVE4_MAX_SZ       = 0x0084C5E4 - CAVE4_BASE  # 300 bytes
CAVE4_CAM_CENTER   = CAVE4_BASE + 0x00
CAVE4_SPAWNER_CHK  = CAVE4_BASE + 0x04
CAVE4_CHECK_SLOT   = CAVE4_BASE + 0x08
CAVE4_KEEP_BONUS   = CAVE4_BASE + 0x0C

# Quinary code cave in dead unreachable body of PlayableCharacter.get_IsStoryLocked
# (prologue @ 0x0087CE20 is patched to `mov w0, #0; ret`, leaving 0x0087CE28..0x0087CE98 = 112 bytes dead!)
CAVE5_BASE         = 0x0087CE28
CAVE5_MAX_SZ       = 0x0087CE98 - CAVE5_BASE  # 112 bytes
CAVE5_CHK_WEAPON   = CAVE5_BASE + 0x00

FN_GET_CAMERAS_BOUNDS = 0x00775A00
FN_GET_LEVELDATA      = 0x00774FE0
FN_SPAWNER_AT         = 0x006F16D0

# Game functions, globals & vtables (all verified in v458752 main NSO)
FN_LEVELSTATE_UPDATE        = 0x007AB8A0
FN_GET_CONFIG               = 0x00774690
FN_GET_LEVELSTATE           = 0x00774780
FN_GET_GAMEMODE             = 0x00777030
FN_GET_CHAR_BY_PLAYER_ID    = 0x00777600
FN_GET_POSITION             = 0x007B2590
FN_GET_LEVEL_SPACE_POS      = 0x007B2740
FN_GET_SURVIVAL_CONFIG      = 0x0082FAE0
FN_IS_WALKABLE_NO_HOLE      = 0x0077C670
FN_LEVEL_TO_WORLD_POS       = 0x00777B10
FN_SPAWN_ACTIVABLE          = 0x0079D6C0
FN_CREATE_PICKUP            = 0x0079A630
FN_SPAWN_PICKUP             = 0x0079E2E0
FN_LOAD_PICKUP_DATA         = 0x006DBB50
FN_LOAD_CHAR_DATA           = 0x00702F60
FN_CHAR_GET_DATA            = 0x006ED750
VTABLE_CHALLENGE_CAMPAIGN   = 0x055AB910
VTABLE_CHARACTER            = 0x055975B0
GLOBAL_GAME_STATE_PTR       = 0x05669CA0

# Mod tuning defaults (matches vanilla Survival Bonus TV spacing: 4.0 level-space units!)
DEFAULT_SCORE_STEP   = 10000
RESPAWN_COOLDOWN     = 45
TV_SPACING_UNITS     = 2
MAX_CRATE_UPGRADES   = 2          # max bonus crate TV drops per stage (12.5% per crate)
NORMAL_ENEMY_MAX_HP  = 140 << 16  # >= 140 HP or super-armor or isBoss = elite/boss
STORY_ENEMY_HP_SLACK = 25 << 16   # Story Mode normal enemy swap stays within +25 HP of original
COMBO_STAR_MIN_HITS  = 40         # 40+ hit cashed-in combo drops a bonus Star!


# ---- Minimal ARM64 Symbolic Assembler ----

class Asm64:
    def __init__(self, base_va: int):
        self.base = base_va
        self.insns: list[int] = []
        self.labels: dict[str, int] = {}
        self.fixups: list[tuple[int, str, object]] = []

    @property
    def pc(self) -> int:
        return self.base + len(self.insns) * 4

    def label(self, name: str) -> None:
        assert name not in self.labels, f"Duplicate label: {name}"
        self.labels[name] = self.pc

    def emit(self, word: int) -> None:
        self.insns.append(word & 0xFFFFFFFF)

    def _branch(self, kind: str, target, extra=None) -> None:
        idx = len(self.insns)
        self.insns.append(0)
        self.fixups.append((idx, kind, (target, extra)))

    def b(self, target) -> None:
        self._branch("b", target)

    def bl(self, target) -> None:
        self._branch("bl", target)

    def b_cond(self, cond: str, target) -> None:
        conds = {
            "eq": 0, "ne": 1, "hs": 2, "lo": 3, "mi": 4, "pl": 5,
            "vs": 6, "vc": 7, "hi": 8, "ls": 9, "ge": 10, "lt": 11,
            "gt": 12, "le": 13,
        }
        self._branch("bcond", target, conds[cond])

    def cbz(self, rt: int, target, is64: bool = False) -> None:
        self._branch("cbz", target, (rt, is64, False))

    def cbnz(self, rt: int, target, is64: bool = False) -> None:
        self._branch("cbz", target, (rt, is64, True))

    def tbz(self, rt: int, bit: int, target) -> None:
        self._branch("tbz", target, (rt, bit, False))

    def tbnz(self, rt: int, bit: int, target) -> None:
        self._branch("tbz", target, (rt, bit, True))

    def adrp_add(self, rd: int, target_va: int) -> None:
        pc_page = self.pc & ~0xFFF
        tgt_page = target_va & ~0xFFF
        imm = (tgt_page - pc_page) >> 12
        assert -(1 << 20) <= imm < (1 << 20), f"ADRP out of range: {target_va:#x} from {self.pc:#x}"
        immlo = imm & 3
        immhi = (imm >> 2) & 0x7FFFF
        self.emit(0x90000000 | (immlo << 29) | (immhi << 5) | rd)
        off = target_va & 0xFFF
        if off:
            self.emit(0x91000000 | (off << 10) | (rd << 5) | rd)

    # Data processing / load-store helpers
    def mov_x(self, rd: int, rm: int) -> None:
        self.emit(0xAA0003E0 | (rm << 16) | rd)

    def mov_w(self, rd: int, rm: int) -> None:
        self.emit(0x2A0003E0 | (rm << 16) | rd)

    def movz_w(self, rd: int, imm16: int, shift: int = 0) -> None:
        hw = shift // 16
        self.emit(0x52800000 | (hw << 21) | ((imm16 & 0xFFFF) << 5) | rd)

    def movk_w(self, rd: int, imm16: int, shift: int = 0) -> None:
        hw = shift // 16
        self.emit(0x72800000 | (hw << 21) | ((imm16 & 0xFFFF) << 5) | rd)

    def movn_w(self, rd: int, imm16: int, shift: int = 0) -> None:
        hw = shift // 16
        self.emit(0x12800000 | (hw << 21) | ((imm16 & 0xFFFF) << 5) | rd)

    def mov_w_imm32(self, rd: int, val: int) -> None:
        val &= 0xFFFFFFFF
        if val == 0xFFFFFFFF:
            self.movn_w(rd, 0)
        elif val <= 0xFFFF:
            self.movz_w(rd, val, 0)
        elif (val & 0xFFFF) == 0:
            self.movz_w(rd, (val >> 16) & 0xFFFF, 16)
        else:
            self.movz_w(rd, val & 0xFFFF, 0)
            self.movk_w(rd, (val >> 16) & 0xFFFF, 16)

    def add_x_imm(self, rd: int, rn: int, imm12: int) -> None:
        self.emit(0x91000000 | ((imm12 & 0xFFF) << 10) | (rn << 5) | rd)

    def sub_x_imm(self, rd: int, rn: int, imm12: int) -> None:
        self.emit(0xD1000000 | ((imm12 & 0xFFF) << 10) | (rn << 5) | rd)

    def add_w_imm(self, rd: int, rn: int, imm12: int) -> None:
        self.emit(0x11000000 | ((imm12 & 0xFFF) << 10) | (rn << 5) | rd)

    def sub_w_imm(self, rd: int, rn: int, imm12: int) -> None:
        self.emit(0x51000000 | ((imm12 & 0xFFF) << 10) | (rn << 5) | rd)

    def add_w(self, rd: int, rn: int, rm: int) -> None:
        self.emit(0x0B000000 | (rm << 16) | (rn << 5) | rd)

    def sub_w(self, rd: int, rn: int, rm: int) -> None:
        self.emit(0x4B000000 | (rm << 16) | (rn << 5) | rd)

    def cmp_x(self, rn: int, rm: int) -> None:
        self.emit(0xEB00001F | (rm << 16) | (rn << 5))

    def cmp_w(self, rn: int, rm: int) -> None:
        self.emit(0x6B00001F | (rm << 16) | (rn << 5))

    def cmp_w_imm(self, rn: int, imm12: int) -> None:
        self.emit(0x7100001F | ((imm12 & 0xFFF) << 10) | (rn << 5))

    def eor_w(self, rd: int, rn: int, rm: int, shift_type: int = 0, amount: int = 0) -> None:
        # shift_type: 0=LSL, 1=LSR
        self.emit(0x4A000000 | (shift_type << 22) | (rm << 16) | (amount << 10) | (rn << 5) | rd)

    def orr_x(self, rd: int, rn: int, rm: int) -> None:
        self.emit(0xAA000000 | (rm << 16) | (rn << 5) | rd)

    def and_x_lo32(self, rd: int, rn: int) -> None:
        # UXTW via ORR Wd, WZR, Wn (zero-extends low 32 bits into Xd!)
        self.mov_w(rd, rn)

    def lsr_x_32(self, rd: int, rn: int) -> None:
        # UBFM Xd, Xn, #32, #63
        self.emit(0xD360FC00 | (rn << 5) | rd)

    def lsl_x_32(self, rd: int, rn: int) -> None:
        # UBFM Xd, Xn, #32, #31
        self.emit(0xD3607C00 | (rn << 5) | rd)

    def udiv_w(self, rd: int, rn: int, rm: int) -> None:
        self.emit(0x1AC00800 | (rm << 16) | (rn << 5) | rd)

    def msub_w(self, rd: int, rn: int, rm: int, ra: int) -> None:
        self.emit(0x1B008000 | (rm << 16) | (ra << 10) | (rn << 5) | rd)

    def ldr_x(self, rt: int, rn: int, off: int = 0) -> None:
        assert off % 8 == 0
        self.emit(0xF9400000 | ((off // 8) << 10) | (rn << 5) | rt)

    def str_x(self, rt: int, rn: int, off: int = 0) -> None:
        assert off % 8 == 0
        self.emit(0xF9000000 | ((off // 8) << 10) | (rn << 5) | rt)

    def ldr_w(self, rt: int, rn: int, off: int = 0) -> None:
        assert off % 4 == 0
        self.emit(0xB9400000 | ((off // 4) << 10) | (rn << 5) | rt)

    def str_w(self, rt: int, rn: int, off: int = 0) -> None:
        assert off % 4 == 0
        self.emit(0xB9000000 | ((off // 4) << 10) | (rn << 5) | rt)

    def ldrb(self, rt: int, rn: int, off: int = 0) -> None:
        self.emit(0x39400000 | (off << 10) | (rn << 5) | rt)

    def ldr_x_reg_lsl3(self, rt: int, rn: int, rm_w: int) -> None:
        # LDR Xt, [Xn, Wm, UXTW #3]
        self.emit(0xF8605800 | (rm_w << 16) | (rn << 5) | rt)

    def ldr_w_reg_lsl2(self, rt: int, rn: int, rm_w: int) -> None:
        # LDR Wt, [Xn, Wm, UXTW #2]
        self.emit(0xB8605800 | (rm_w << 16) | (rn << 5) | rt)

    def stp_x(self, r1: int, r2: int, rn: int, off: int) -> None:
        assert off % 8 == 0
        imm7 = (off // 8) & 0x7F
        self.emit(0xA9000000 | (imm7 << 15) | (r2 << 10) | (rn << 5) | r1)

    def ldp_x(self, r1: int, r2: int, rn: int, off: int) -> None:
        assert off % 8 == 0
        imm7 = (off // 8) & 0x7F
        self.emit(0xA9400000 | (imm7 << 15) | (r2 << 10) | (rn << 5) | r1)

    def ret(self) -> None:
        self.emit(0xD65F03C0)

    def blr(self, rn: int) -> None:
        self.emit(0xD63F0000 | (rn << 5))

    def finalize(self) -> bytes:
        for idx, kind, (target, extra) in self.fixups:
            pc = self.base + idx * 4
            dst = self.labels[target] if isinstance(target, str) else target
            diff = (dst - pc) >> 2
            if kind == "b":
                assert -(1 << 25) <= diff < (1 << 25), f"B out of range: {pc:#x} -> {dst:#x}"
                self.insns[idx] = 0x14000000 | (diff & 0x3FFFFFF)
            elif kind == "bl":
                assert -(1 << 25) <= diff < (1 << 25), f"BL out of range: {pc:#x} -> {dst:#x}"
                self.insns[idx] = 0x94000000 | (diff & 0x3FFFFFF)
            elif kind == "bcond":
                assert -(1 << 18) <= diff < (1 << 18), f"B.cond out of range: {pc:#x} -> {dst:#x}"
                self.insns[idx] = 0x54000000 | ((diff & 0x7FFFF) << 5) | extra
            elif kind == "cbz":
                rt, is64, nz = extra
                assert -(1 << 18) <= diff < (1 << 18), f"CBZ out of range: {pc:#x} -> {dst:#x}"
                op = (0xB4000000 if is64 else 0x34000000) | (0x01000000 if nz else 0)
                self.insns[idx] = op | ((diff & 0x7FFFF) << 5) | rt
            elif kind == "tbz":
                rt, bit, nz = extra
                assert -(1 << 13) <= diff < (1 << 13), f"TBZ out of range: {pc:#x} -> {dst:#x}"
                b5 = (bit >> 5) & 1
                b40 = bit & 0x1F
                op = 0x36000000 | (b5 << 31) | ((1 if nz else 0) << 24) | (b40 << 19)
                self.insns[idx] = op | ((diff & 0x3FFF) << 5) | rt
            else:
                raise ValueError(kind)
        return b"".join(struct.pack("<I", w) for w in self.insns)


def build_caves(score_step: int = DEFAULT_SCORE_STEP) -> tuple[bytes, dict[str, int]]:
    """
    Build both ARM64 code caves in .text slack @ CAVE_BASE (0x0345A650):
      - cave_on_activate: handles Story Mode Bonus TV pickup & multi-upgrade chain.
      - cave_story_tick:  tracks Story Mode score/bosses and drops 3 Bonus TVs on GO!/carryover.
    """
    a = Asm64(CAVE_BASE)

    # =========================================================================
    # CAVE 1: cave_on_activate (hooked @ ActivableInstance.on_activate 0x6CC024)
    # Entry: w0 = game.get_IsSurvival()
    # Scratch regs safe to clobber: x8, x9
    # =========================================================================
    a.label("cave_on_activate")
    a.tbz(0, 0, "on_act_story")            # non-Survival -> Story Mode handler
    a.b(ON_ACTIVATE_SURVIVAL)              # Survival mode -> 100% vanilla path

    a.label("on_act_story")
    a.adrp_add(8, BSS_STATE)               # x8 = &BSS_STATE
    a.ldr_w(9, 8, 0x08)                    # w9 = active_tv_flag
    a.cbz(9, "on_act_despawn")             # not our TV -> just run despawn/cleanup

    a.ldr_w(9, 8, 0x04)                    # w9 = pending_upgrades
    a.cbz(9, "on_act_no_dec")
    a.sub_w_imm(9, 9, 1)
    a.str_w(9, 8, 0x04)
    a.label("on_act_no_dec")
    a.str_w(31, 8, 0x08)                   # active_tv_flag = 0
    a.movz_w(9, RESPAWN_COOLDOWN)          # respawn_cooldown = 45 frames (0.75s)
    a.str_w(9, 8, 0x0C)
    a.label("on_act_despawn")
    a.b(ON_ACTIVATE_DESPAWN)               # despawn other 2 TVs & finish activation

    # =========================================================================
    # CAVE 2: cave_story_tick (hooked @ GameState.update 0x78ECE4)
    # Entry: x0 = LevelState*, x19 = GameState* (from GameState.update)
    # Stack frame (0x90 bytes):
    #   [sp+0x00..0x1F]: locals:
    #       [sp+0x00]: chosen[0] (u32), [sp+0x04]: chosen[1] (u32), [sp+0x08]: chosen[2] (u32)
    #       [sp+0x0C]: bonusArray len N (u32)
    #       [sp+0x10]: bonusArray data ptr (u64)
    #       [sp+0x18]: player0 bonusIdArray ptr (u64, may be NULL)
    #   [sp+0x20..0x7F]: saved x19..x28, x29, x30
    # =========================================================================
    a.label("cave_story_tick")
    a.sub_x_imm(31, 31, 0x90)
    a.stp_x(19, 20, 31, 0x20)
    a.stp_x(21, 22, 31, 0x30)
    a.stp_x(23, 24, 31, 0x40)
    a.stp_x(25, 26, 31, 0x50)
    a.stp_x(27, 28, 31, 0x60)
    a.stp_x(29, 30, 31, 0x70)

    a.mov_x(20, 0)                         # x20 = LevelState*
    a.mov_x(21, 19)                        # x21 = GameState*
    a.bl(FN_LEVELSTATE_UPDATE)             # Run vanilla LevelState.update(levelState)

    # Check GameState: gameplay mode (0), !endSession
    a.ldr_w(8, 21, 0x48)                   # GameState.mode
    a.cbnz(8, "tick_ret")
    a.ldr_w(8, 21, 0xD0)                   # GameState.endSession
    a.cbnz(8, "tick_ret")

    # Check GameMode == ChallengeOrCampaign && mode in {0 (Story), 2 (Arcade)}
    a.bl("fn_get_story_or_arcade_mode")
    a.tbnz(0, 31, "tick_ret")
    a.mov_x(22, 1)                         # x22 = ChallengeOrCampaign*

    a.adrp_add(23, BSS_STATE)              # x23 = &BSS_STATE

    # Game Over -> reset run state
    a.ldrb(8, 21, 0xE5)                    # GameState.isGameOver
    a.cbz(8, "not_gameover")
    a.mov_w_imm32(9, score_step)
    a.str_w(9, 23, 0x00)                   # next_score_thresh = SCORE_STEP
    a.str_w(9, 23, 0x2C)                   # current_score_step = SCORE_STEP
    a.str_w(31, 23, 0x04)                  # pending_upgrades = 0
    a.stp_x(31, 31, 23, 0x08)              # active_tv_flag=0, respawn_cooldown=0, boss_reward_given=0, last_frames=0
    a.str_x(31, 23, 0x20)                  # spawning_chain=0, crate_upgrades_this_stage=0
    a.b("tick_ret")

    a.label("not_gameover")
    # One-time init of BSS_STATE
    a.ldr_w(8, 23, 0x1C)                   # initialized
    a.cbnz(8, "already_init")
    a.movz_w(8, 1)
    a.str_w(8, 23, 0x1C)
    a.mov_w_imm32(8, score_step)
    a.str_w(8, 23, 0x00)                   # next_score_thresh = SCORE_STEP
    a.str_w(8, 23, 0x2C)                   # current_score_step = SCORE_STEP

    a.label("already_init")
    # Detect level/stage start: framesElapsed <= 2 or framesElapsed < last_frames
    a.ldr_w(24, 21, 0x18)                  # w24 = framesElapsed
    a.ldr_w(8, 23, 0x14)                   # w8  = last_frames
    a.str_w(24, 23, 0x14)                  # last_frames = framesElapsed
    a.cmp_w_imm(24, 2)
    a.b_cond("le", "on_new_level")
    a.cmp_w(24, 8)
    a.b_cond("hs", "after_new_level")

    a.label("on_new_level")
    a.str_w(31, 23, 0x08)                  # active_tv_flag = 0
    a.movz_w(8, 60)                        # 1.0s settle cooldown before stage-start drop
    a.str_w(8, 23, 0x0C)                   # respawn_cooldown = 60
    a.str_w(31, 23, 0x10)                  # boss_reward_given = 0
    a.str_w(31, 23, 0x24)                  # crate_upgrades_this_stage = 0
    # Stage 1 Level 0 (stageId == 0 && levelId == 0): fresh Arcade run -> FREE STARTER PERK!
    a.ldr_w(8, 22, 0x14)                   # stageId
    a.cbnz(8, "set_start_chain")
    a.ldr_w(8, 22, 0x18)                   # levelId
    a.cbnz(8, "set_start_chain")
    a.mov_w_imm32(8, score_step)
    a.str_w(8, 23, 0x00)                   # next_score_thresh = SCORE_STEP
    a.str_w(8, 23, 0x2C)                   # current_score_step = SCORE_STEP
    a.movz_w(8, 1)
    a.str_w(8, 23, 0x04)                   # pending_upgrades = 1 (free starter perk!)
    a.label("set_start_chain")
    # If pending_upgrades > 0 (starter perk OR boss-clear carryover), arm spawning_chain
    # so it triggers reliably 1.0s after gameplay control begins (even after long intros)!
    a.ldr_w(8, 23, 0x04)
    a.str_w(8, 23, 0x20)                   # spawning_chain = (pending_upgrades != 0)

    a.label("after_new_level")
    # Boss kill check: GameState.bossHasBeenKilled (+0x154)
    a.ldrb(8, 21, 0x154)
    a.cbz(8, "after_boss_chk")
    a.ldr_w(9, 23, 0x10)                   # boss_reward_given
    a.cbnz(9, "after_boss_chk")
    a.movz_w(9, 1)
    a.str_w(9, 23, 0x10)                   # boss_reward_given = 1
    a.ldr_w(9, 23, 0x04)                   # pending_upgrades++
    a.add_w_imm(9, 9, 1)
    a.str_w(9, 23, 0x04)

    a.label("after_boss_chk")
    # Sum score across all PlayerState_s slots (GameState.playerStateArray @ +0x38, stride 0x88, score @ +0x24)
    a.movz_w(25, 0)                        # w25 = total_score
    a.ldr_x(8, 21, 0x38)                   # x8 = playerStateArray
    a.cbz(8, "after_score", is64=True)
    a.ldr_x(9, 8, 0x20)                    # dims ptr
    a.ldr_w(9, 9, 0x00)                    # w9 = player slot count
    a.cbz(9, "after_score")
    a.ldr_x(10, 8, 0x10)                   # x10 = &playerStateArray[0]
    a.movz_w(11, 0)                        # idx = 0
    a.label("score_loop")
    a.ldr_w(12, 10, 0x24)                  # slot.score
    a.add_w(25, 25, 12)
    a.add_x_imm(10, 10, 0x88)
    a.add_w_imm(11, 11, 1)
    a.cmp_w(11, 9)
    a.b_cond("lt", "score_loop")

    # Queue +1 pending upgrade for EVERY score threshold crossed (step ramps 10k -> 25k, +2.5k/upgrade)
    a.bl(CAVE2_ADV_THRESH)

    a.label("after_score")
    # If pending_upgrades == 0, clear spawning_chain and return
    a.ldr_w(8, 23, 0x04)
    a.cbnz(8, "has_pending")
    a.str_w(31, 23, 0x20)                  # spawning_chain = 0
    a.b("tick_ret")

    a.label("has_pending")
    # Decrement respawn_cooldown if > 0
    a.ldr_w(8, 23, 0x0C)
    a.cbz(8, "no_cooldown")
    a.sub_w_imm(8, 8, 1)
    a.str_w(8, 23, 0x0C)
    a.b("tick_ret")

    a.label("no_cooldown")
    # Must not already have active TVs and must not be in post-boss ending
    a.ldr_w(8, 23, 0x08)                   # active_tv_flag
    a.cbnz(8, "tick_ret")
    a.ldr_w(8, 23, 0x10)                   # boss_reward_given (wait for next stage)
    a.cbnz(8, "tick_ret")

    # Trigger if:
    #   (a) spawning_chain != 0 (consecutive multi-upgrade drop OR stage-start/boss carryover), OR
    #   (b) GameState.displayGoTimer > 0 ("GO!" wave clear)
    a.ldr_w(8, 23, 0x20)                   # spawning_chain
    a.cbnz(8, "do_spawn")
    a.ldr_w(8, 21, 0x11C)                  # displayGoTimer
    a.cbz(8, "tick_ret")

    # =========================================================================
    # SPAWN 3 DISTINCT BONUS TVs AROUND FIRST ALIVE PLAYER
    # =========================================================================
    a.label("do_spawn")
    # Find first alive player character (playerId 0..3)
    a.movz_w(26, 0)
    a.label("find_player_loop")
    a.mov_w(0, 26)
    a.bl(FN_GET_CHAR_BY_PLAYER_ID)
    a.cbnz(0, "found_player", is64=True)
    a.add_w_imm(26, 26, 1)
    a.cmp_w_imm(26, 4)
    a.b_cond("lt", "find_player_loop")
    a.b("tick_ret")

    a.label("found_player")
    # x0 = Player Character* -> get_LevelSpacePosition -> x26 = {x_fp (lo32), y_fp (hi32)}
    a.bl(FN_GET_LEVEL_SPACE_POS)
    a.mov_x(26, 0)
    a.bl(CAVE4_CAM_CENTER)                 # verify playerPos walkable (w0=0 -> defer!) & recenter x26 toward screen center
    a.cbz(0, "tick_ret")

    # Fetch SurvivalConfigData* -> x27
    a.bl(FN_GET_SURVIVAL_CONFIG)
    a.cbz(0, "tick_ret", is64=True)
    a.mov_x(27, 0)

    # bonusArray = [x27 + 0x28]; data = [arr + 0x10], N = *([arr + 0x20])
    a.ldr_x(8, 27, 0x28)
    a.cbz(8, "tick_ret", is64=True)
    a.ldr_x(9, 8, 0x20)                    # dims ptr
    a.ldr_w(9, 9, 0x00)                    # w9 = N
    a.cmp_w_imm(9, 2)
    a.b_cond("lt", "tick_ret")
    a.str_w(9, 31, 0x0C)                   # [sp+0x0C] = N
    a.ldr_x(10, 8, 0x10)                   # x10 = bonusArray data ptr
    a.str_x(10, 31, 0x10)                  # [sp+0x10] = bonusArray data

    # Cache player0.bonusIdArray at [sp+0x18] (may be NULL)
    a.str_x(31, 31, 0x18)
    a.ldr_x(8, 21, 0x38)                   # GameState.playerStateArray
    a.cbz(8, "p0_bonuses_done", is64=True)
    a.ldr_x(8, 8, 0x10)                    # &playerStateArray[0]
    a.cbz(8, "p0_bonuses_done", is64=True)
    a.ldr_x(8, 8, 0x50)                    # player0.bonusIdArray
    a.str_x(8, 31, 0x18)
    a.label("p0_bonuses_done")

    # Init chosen[0..2] = -1
    a.movn_w(8, 0)                         # w8 = -1
    a.str_w(8, 31, 0x00)
    a.str_w(8, 31, 0x04)
    a.str_w(8, 31, 0x08)

    # Mix framesElapsed ^ totalScore into rng_state (fn_next_rng guards 0)
    a.ldr_w(8, 23, 0x18)
    a.eor_w(8, 8, 24)
    a.eor_w(8, 8, 25)
    a.str_w(8, 23, 0x18)

    # Loop slot w28 = 0, 1, 2
    a.movz_w(28, 0)
    a.label("tv_slot_loop")
    a.movz_w(19, 32)                       # w19 = retries remaining (32)
    a.movn_w(25, 0)                        # w25 = picked bonusId (-1 = none)

    a.label("pick_try")
    a.bl("fn_next_rng")
    a.mov_w(8, 0)                          # w8 = rng

    # cand = rng % N
    a.ldr_w(9, 31, 0x0C)                   # N
    a.udiv_w(10, 8, 9)
    a.msub_w(11, 10, 9, 8)                 # w11 = cand (0..N-1)

    # Reject if cand == chosen[0] or cand == chosen[1]
    a.ldr_w(12, 31, 0x00)
    a.cmp_w(11, 12)
    a.b_cond("eq", "pick_reject")
    a.ldr_w(12, 31, 0x04)
    a.cmp_w(11, 12)
    a.b_cond("eq", "pick_reject")

    # Load SurvivalBonus* = bonusArrayData[cand]
    a.ldr_x(12, 31, 0x10)
    a.ldr_x_reg_lsl3(12, 12, 11)           # x12 = SurvivalBonus*
    a.cbz(12, "pick_reject", is64=True)

    # Reject resuscitatePlayers (+0x60 != 0)
    a.ldrb(13, 12, 0x60)
    a.cbnz(13, "pick_reject")

    # Reject ally buff (+0x18 == 0x12, Survival-only)
    a.ldr_w(13, 12, 0x18)
    a.cmp_w_imm(13, 0x12)
    a.b_cond("eq", "pick_reject")

    # Check maxOccurrences (+0x64 > 0) against player0.bonusIdArray
    a.ldr_w(13, 12, 0x64)                  # w13 = maxOccurrences
    a.cmp_w_imm(13, 0)
    a.b_cond("le", "pick_accept")
    a.ldr_x(14, 31, 0x18)                  # x14 = player0.bonusIdArray
    a.cbz(14, "pick_accept", is64=True)
    a.ldr_x(15, 14, 0x20)                  # dims ptr
    a.ldr_w(15, 15, 0x00)                  # w15 = owned count
    a.cbz(15, "pick_accept")
    a.ldr_x(14, 14, 0x10)                  # x14 = owned int[] data
    a.movz_w(16, 0)                        # idx = 0
    a.movz_w(17, 0)                        # occurrences = 0
    a.label("occ_loop")
    a.ldr_w_reg_lsl2(0, 14, 16)            # w0 = owned[idx]
    a.cmp_w(0, 11)
    a.b_cond("ne", "occ_next")
    a.add_w_imm(17, 17, 1)
    a.label("occ_next")
    a.add_w_imm(16, 16, 1)
    a.cmp_w(16, 15)
    a.b_cond("lt", "occ_loop")
    a.cmp_w(17, 13)
    a.b_cond("ge", "pick_reject")

    a.label("pick_accept")
    a.mov_w(25, 11)                        # w25 = accepted bonusId
    a.b("pick_done")

    a.label("pick_reject")
    a.sub_w_imm(19, 19, 1)
    a.cbnz(19, "pick_try")

    a.label("pick_done")
    # If failed all 32 tries, skip this TV slot
    a.tbnz(25, 31, "tv_slot_next")

    # Store chosen[slot] = w25 and pick primary (w8) + wall-fallback (w11) X offsets in level-space units
    a.cmp_w_imm(28, 0)
    a.b_cond("ne", "chk_slot1")
    a.str_w(25, 31, 0x00)
    a.mov_w_imm32(8, (-TV_SPACING_UNITS) & 0xFFFFFFFF)     # primary: -4.0 units
    a.movz_w(11, TV_SPACING_UNITS // 2)                    # wall fallback: +2.0 units
    a.b("have_dx")
    a.label("chk_slot1")
    a.cmp_w_imm(28, 1)
    a.b_cond("ne", "is_slot2")
    a.str_w(25, 31, 0x04)
    a.movz_w(8, 0)                                         # primary: 0.0 units
    a.movz_w(11, 0)
    a.b("have_dx")
    a.label("is_slot2")
    a.str_w(25, 31, 0x08)
    a.movz_w(8, TV_SPACING_UNITS)                          # primary: +4.0 units
    a.mov_w_imm32(11, (-(TV_SPACING_UNITS // 2)) & 0xFFFFFFFF)  # wall fallback: -2.0 units

    a.label("have_dx")
    # Compact 2-try walkable check: primary dx in w8, secondary wall-fallback dx in w22
    a.mov_w(22, 11)
    a.label("dx_try")
    a.emit(0x53103D08)                     # lsl w8, w8, #16
    a.add_w(9, 26, 8)
    a.and_x_lo32(9, 9)
    a.lsr_x_32(10, 26)
    a.lsl_x_32(10, 10)
    a.orr_x(19, 10, 9)
    a.mov_x(0, 19)
    a.bl(CAVE4_CHECK_SLOT)
    a.cbnz(0, "pos_ok")
    a.cbz(22, "pos_fallback")
    a.mov_w(8, 22)
    a.movz_w(22, 0)
    a.b("dx_try")
    a.label("pos_fallback")
    a.mov_x(19, 26)
    a.label("pos_ok")

    # Convert levelPos -> worldPos (x0 = worldXY, w1 = worldZ)
    a.mov_x(0, 19)
    a.mov_x(1, 31)                         # z_fp = 0
    a.bl(FN_LEVEL_TO_WORLD_POS)

    # LevelState.spawn_activable(levelState, &survivalCfg.bonus, worldXY, worldZ, 30, -1)
    a.mov_x(2, 0)                          # x2 = worldXY
    a.and_x_lo32(3, 1)                     # x3 = worldZ
    a.mov_x(0, 20)                         # x0 = LevelState*
    a.add_x_imm(1, 27, 0x68)               # x1 = &SurvivalConfigData.bonus
    a.movz_w(4, 0x1E)                      # w4 = spawnTimer (30 frames)
    a.movn_w(5, 0)                         # w5 = spawnerId (-1)
    a.bl(FN_SPAWN_ACTIVABLE)
    a.cbz(0, "tv_slot_next", is64=True)
    a.str_w(25, 0, 0x9C)                   # activable->bonusId = w25

    a.label("tv_slot_next")
    a.add_w_imm(28, 28, 1)
    a.cmp_w_imm(28, 3)
    a.b_cond("lt", "tv_slot_loop")

    # Mark active_tv_flag = 1 and spawning_chain = 1
    a.movz_w(8, 1)
    a.str_w(8, 23, 0x08)
    a.str_w(8, 23, 0x20)

    a.label("tick_ret")
    a.ldp_x(29, 30, 31, 0x70)
    a.ldp_x(27, 28, 31, 0x60)
    a.ldp_x(25, 26, 31, 0x50)
    a.ldp_x(23, 24, 31, 0x40)
    a.ldp_x(21, 22, 31, 0x30)
    a.ldp_x(19, 20, 31, 0x20)
    a.add_x_imm(31, 31, 0x90)
    a.ret()

    # =========================================================================
    # SHARED HELPER 1: fn_next_rng() -> w0 (xorshift32 on BSS_STATE+0x18)
    # Clobbers: x8, w0
    # =========================================================================
    a.label("fn_next_rng")
    a.adrp_add(8, BSS_STATE)
    a.ldr_w(0, 8, 0x18)
    a.cbnz(0, "rng_ok")
    a.mov_w_imm32(0, 0x9E3779B9)
    a.label("rng_ok")
    a.eor_w(0, 0, 0, 0, 13)
    a.eor_w(0, 0, 0, 1, 17)
    a.eor_w(0, 0, 0, 0, 5)
    a.str_w(0, 8, 0x18)
    a.ret()

    # =========================================================================
    # SHARED HELPER 2: fn_get_story_or_arcade_mode() -> w0 = mode (0 or 2, else -1), x1 = GameMode*
    # =========================================================================
    a.label("fn_get_story_or_arcade_mode")
    a.sub_x_imm(31, 31, 0x10)
    a.stp_x(29, 30, 31, 0x00)
    a.bl(FN_GET_GAMEMODE)
    a.cbz(0, "gm_nope", is64=True)
    a.ldr_x(8, 0, 0x00)
    a.adrp_add(9, VTABLE_CHALLENGE_CAMPAIGN)
    a.cmp_x(8, 9)
    a.b_cond("ne", "gm_nope")
    a.mov_x(1, 0)                          # x1 = ChallengeOrCampaign*
    a.ldr_w(0, 1, 0x20)                    # w0 = mode (0=story, 1=challenge, 2=arcade)
    a.cmp_w_imm(0, 2)                      # Arcade Mode ONLY! Story Mode stays 100% vanilla!
    a.b_cond("eq", "gm_ret")
    a.label("gm_nope")
    a.movn_w(0, 0)                         # -1
    a.label("gm_ret")
    a.ldp_x(29, 30, 31, 0x00)
    a.add_x_imm(31, 31, 0x10)
    a.ret()

    # =========================================================================
    # CAVE 3: cave_maybe_swap_weapon (hooked @ LevelState.spawn_pickup(2) 0x79E3A4)
    # Entry: x0 = PickupDataRef*
    # Replaces: bl #0x79a630 (LevelState.create_pickup)
    # Swaps weapon pickups with random weapon from SurvivalConfigData.weaponDataRefArray (+0x138)
    # =========================================================================
    a.label("cave_maybe_swap_weapon")
    a.sub_x_imm(31, 31, 0x20)
    a.stp_x(19, 20, 31, 0x00)
    a.stp_x(29, 30, 31, 0x10)
    a.mov_x(19, 0)                         # x19 = PickupDataRef*

    a.bl("fn_get_story_or_arcade_mode")
    a.tbnz(0, 31, "wpn_call_orig")

    # Load PickupData* from PickupDataRef->path ([x19])
    a.ldr_x(0, 19, 0x00)
    a.cbz(0, "wpn_call_orig", is64=True)
    a.bl(FN_LOAD_PICKUP_DATA)
    a.cbz(0, "wpn_call_orig", is64=True)
    a.ldr_x(8, 0, 0x40)                    # PickupData.weapon (non-null iff weapon!)
    a.cbz(8, "wpn_call_orig", is64=True)
    a.bl(CAVE5_CHK_WEAPON)                 # preserve Tasers, Golden Weapons, forcePickup, & function pickups!
    a.cbz(0, "wpn_call_orig")

    # Fetch SurvivalConfigData.weaponDataRefArray (+0x138), stride 24 bytes
    a.bl(FN_GET_SURVIVAL_CONFIG)
    a.cbz(0, "wpn_call_orig", is64=True)
    a.ldr_x(20, 0, 0x138)                  # weaponDataRefArray
    a.cbz(20, "wpn_call_orig", is64=True)
    a.ldr_x(8, 20, 0x20)                   # dims ptr
    a.ldr_w(9, 8, 0x00)                    # W = weapon count
    a.cbz(9, "wpn_call_orig")
    a.ldr_x(10, 20, 0x10)                  # data ptr

    a.bl("fn_next_rng")                    # w0 = rng (clobbers x8, w0; x9/x10 intact)
    a.udiv_w(8, 0, 9)
    a.msub_w(8, 8, 9, 0)                   # w8 = idx = rng % W
    # x19 = data + idx * 24 = data + (idx + idx*2) * 8
    a.and_x_lo32(8, 8)
    a.emit(0x8B080508)                     # add x8, x8, x8, lsl #1  (idx * 3)
    a.emit(0x8B080D48)                     # add x8, x10, x8, lsl #3 (data + idx * 24)
    a.ldr_x(11, 8, 0x00)                   # sanity-check non-null path string
    a.cbz(11, "wpn_call_orig", is64=True)
    a.mov_x(19, 8)

    a.label("wpn_call_orig")
    a.mov_x(0, 19)
    a.bl(FN_CREATE_PICKUP)
    a.ldp_x(29, 30, 31, 0x10)
    a.ldp_x(19, 20, 31, 0x00)
    a.add_x_imm(31, 31, 0x20)
    a.ret()

    # =========================================================================
    # SHARED HELPER 3: fn_spawn_single_bonus_tv(x0=LevelState*, x1=worldXY, x2=worldZ) -> w0 (1 if spawned)
    # Picks 1 valid Survival bonus (excluding Revive & Ally) and spawns 1 Bonus TV at (worldXY, worldZ).
    # =========================================================================
    a.label("fn_spawn_single_bonus_tv")
    a.sub_x_imm(31, 31, 0x50)
    a.stp_x(19, 20, 31, 0x00)
    a.stp_x(21, 22, 31, 0x10)
    a.stp_x(23, 24, 31, 0x20)
    a.stp_x(25, 26, 31, 0x30)
    a.stp_x(29, 30, 31, 0x40)

    a.mov_x(19, 0)                         # LevelState*
    a.mov_x(20, 1)                         # worldXY
    a.mov_x(21, 2)                         # worldZ
    a.movz_w(22, 0)                        # return 0 by default

    a.bl(FN_GET_SURVIVAL_CONFIG)
    a.cbz(0, "sbtv_ret", is64=True)
    a.mov_x(24, 0)                         # SurvivalConfigData*
    a.ldr_x(8, 24, 0x28)                   # bonusArray
    a.cbz(8, "sbtv_ret", is64=True)
    a.ldr_x(9, 8, 0x20)
    a.ldr_w(25, 9, 0x00)                   # N
    a.cmp_w_imm(25, 2)
    a.b_cond("lt", "sbtv_ret")
    a.ldr_x(26, 8, 0x10)                   # bonusArray.data

    a.movz_w(10, 16)
    a.label("sbtv_pick_loop")
    a.bl("fn_next_rng")
    a.udiv_w(8, 0, 25)
    a.msub_w(11, 8, 25, 0)                 # w11 = cand
    a.ldr_x_reg_lsl3(12, 26, 11)
    a.cbz(12, "sbtv_pick_next", is64=True)
    a.ldrb(13, 12, 0x60)                   # resuscitatePlayers
    a.cbnz(13, "sbtv_pick_next")
    a.ldr_w(13, 12, 0x18)                  # buff == 0x12 (ally)
    a.cmp_w_imm(13, 0x12)
    a.b_cond("ne", "sbtv_do_spawn")
    a.label("sbtv_pick_next")
    a.sub_w_imm(10, 10, 1)
    a.cbnz(10, "sbtv_pick_loop")
    a.b("sbtv_ret")

    a.label("sbtv_do_spawn")
    a.mov_w(25, 11)
    a.mov_x(0, 19)
    a.add_x_imm(1, 24, 0x68)               # &SurvivalConfigData.bonus
    a.mov_x(2, 20)
    a.and_x_lo32(3, 21)
    a.movz_w(4, 0x0F)                      # spawnTimer = 15 frames
    a.movn_w(5, 0)                         # spawnerId = -1
    a.bl(FN_SPAWN_ACTIVABLE)
    a.cbz(0, "sbtv_ret", is64=True)
    a.str_w(25, 0, 0x9C)
    a.movz_w(22, 1)

    a.label("sbtv_ret")
    a.mov_w(0, 22)
    a.ldp_x(29, 30, 31, 0x40)
    a.ldp_x(25, 26, 31, 0x30)
    a.ldp_x(23, 24, 31, 0x20)
    a.ldp_x(21, 22, 31, 0x10)
    a.ldp_x(19, 20, 31, 0x00)
    a.add_x_imm(31, 31, 0x50)
    a.ret()

    # =========================================================================
    # CAVE 4: cave_crate_drop (hooked @ DestroyableObjectInstance 0x74B4B4)
    # Entry: x0 = LevelState*, x1 = PickupDataRef*, x2 = worldXY, x3 = worldZ, w4 = 0
    # Replaces: bl #0x79e2e0 (LevelState.spawn_pickup)
    # Runs normal crate drop, then 12.5% chance (max 2/stage, only if no 3-TV drop active)
    # to pop 1 random eligible Survival Bonus TV right out of the broken crate!
    # =========================================================================
    a.label("cave_crate_drop")
    a.sub_x_imm(31, 31, 0x40)
    a.stp_x(19, 20, 31, 0x00)
    a.stp_x(21, 22, 31, 0x10)
    a.stp_x(23, 24, 31, 0x20)
    a.stp_x(29, 30, 31, 0x30)

    a.mov_x(19, 0)                         # LevelState*
    a.mov_x(20, 2)                         # worldXY
    a.mov_x(21, 3)                         # worldZ
    a.bl(FN_SPAWN_PICKUP)
    a.mov_x(22, 0)                         # saved PickupInstance* return value

    a.bl("fn_get_story_or_arcade_mode")
    a.tbnz(0, 31, "crate_ret")

    a.adrp_add(23, BSS_STATE)
    a.ldr_w(8, 23, 0x08)                   # active_tv_flag
    a.cbnz(8, "crate_ret")
    a.ldr_w(8, 23, 0x24)                   # crate_upgrades_this_stage
    a.cmp_w_imm(8, MAX_CRATE_UPGRADES)
    a.b_cond("ge", "crate_ret")

    # 12.5% chance: (rng & 7) == 0
    a.bl("fn_next_rng")
    a.emit(0x12000808)                     # and w8, w0, #7
    a.cbnz(8, "crate_ret")

    a.mov_x(0, 19)
    a.mov_x(1, 20)
    a.mov_x(2, 21)
    a.bl("fn_spawn_single_bonus_tv")
    a.cbz(0, "crate_ret")
    a.ldr_w(8, 23, 0x24)
    a.add_w_imm(8, 8, 1)
    a.str_w(8, 23, 0x24)

    a.label("crate_ret")
    a.mov_x(0, 22)
    a.ldp_x(29, 30, 31, 0x30)
    a.ldp_x(23, 24, 31, 0x20)
    a.ldp_x(21, 22, 31, 0x10)
    a.ldp_x(19, 20, 31, 0x00)
    a.add_x_imm(31, 31, 0x40)
    a.ret()

    # =========================================================================
    # CAVE 5: cave_maybe_swap_enemy (hooked @ LevelState.spawn_npc(1) 0x79A424)
    # Entry: x21 = CharacterDataRef*, w23 = teamId, x26 = worldZ
    # Replaces: and x4, x26, #0xffffffff
    #   - Bosses (isBoss == 1, Stages 1-11 only; Stage 12 final boss untouched):
    #       Randomly swapped with another Survival-ready arena boss (isBoss == 1)!
    #   - Existing Elites (alwaysSuperArmor or maxLife >= 140): untouched!
    #   - Normal enemies:
    #       * Story Mode (0): 12.5% chance to promote to Chaos/Elite enemy, else tier-matched normal!
    #       * Arcade Chaos Mode (2): full chaos across all non-boss enemies!
    # =========================================================================
    a.label("cave_maybe_swap_enemy")
    a.sub_x_imm(31, 31, 0x40)
    a.stp_x(19, 20, 31, 0x00)
    a.stp_x(22, 24, 31, 0x10)
    a.stp_x(25, 27, 31, 0x20)
    a.stp_x(28, 30, 31, 0x30)

    # Two safe wave-enemy paths at HOOK_SPAWN_NPC:
    #   w23 = spawnerId, w19 = timelineId, x22 = btStartAssetPath, w20 = startStanceId,
    #   [x29+0x10] = forceTeamId, w24 = overrideMaxLife
    #   Path A (spawn_reinforcements): spawnerId < 0 && timelineId >= 0 (362 standard wave spawns!)
    #   Path B (non-Timeline CharacterSpawner): spawnerId >= 0 && timelineId < 0 && btStartAssetPath == null
    a.cbnz(20, "npc_done")                 # startStanceId != 0 -> posed/scripted NPC, skip!
    a.tbz(24, 31, "npc_done")              # overrideMaxLife >= 0 -> custom HP, skip!
    a.tbnz(23, 31, "npc_chk_reinf")        # spawnerId < 0 -> check Path A (spawn_reinforcements)
    a.tbz(19, 31, "npc_done")              # Path B: timelineId >= 0 -> scripted timeline spawner, skip!
    a.cbnz(22, "npc_done", is64=True)      # Path B: btStartAssetPath != null -> scripted AI, skip!
    a.b("npc_chk_team")
    a.label("npc_chk_reinf")
    a.tbnz(19, 31, "npc_done")             # Path A: timelineId < 0 -> summon/ally/training, skip!
    a.label("npc_chk_team")
    a.ldr_w(8, 29, 0x10)                   # forceTeamId from spawn_npc's stack frame
    a.tbnz(8, 31, "npc_team_ok")           # -1 (default enemy) -> OK
    a.cmp_w_imm(8, 1)                      # 1 (explicit enemy) -> OK
    a.b_cond("ne", "npc_done")
    a.label("npc_team_ok")

    a.bl("fn_get_story_or_arcade_mode")
    a.tbnz(0, 31, "npc_done")
    a.movz_w(19, 0)                        # w19 = 0 (normal tier-matched unless promoted by c2_enemy_promo!)
    a.ldr_w(25, 1, 0x14)                   # w25 = stageId (0..11)

    # Load orig CharacterData* from [x21]
    a.cbz(21, "npc_done", is64=True)
    a.ldr_x(0, 21, 0x00)
    a.cbz(0, "npc_done", is64=True)
    a.bl(FN_LOAD_CHAR_DATA)
    a.cbz(0, "npc_done", is64=True)

    # Never touch invincible, no-damage, non-enemy-faction, or stage boss NPCs
    a.ldrb(8, 0, 0x293)                    # alwaysInvincible
    a.cbnz(8, "npc_done")
    a.ldrb(8, 0, 0x2A4)                    # takesNoDamage
    a.cbnz(8, "npc_done")
    a.ldr_w(8, 0, 0x1B0)                   # orig.forceTeamId: skip if >= 0 && != 1
    a.tbnz(8, 31, "npc_orig_team_ok")
    a.cmp_w_imm(8, 1)
    a.b_cond("ne", "npc_done")
    a.label("npc_orig_team_ok")

    # Keep stage bosses vanilla so boss-phase scripts (check_enemy_life / select_character / chr_force_move) never softlock!
    a.ldrb(8, 0, 0x158)                    # isBoss
    a.cbnz(8, "npc_done")

    a.label("npc_not_boss")
    # Phase #a: Feed native GameState.reinforcementsCounter (multiplyOffset-only, capped at 2)
    # & enforce full CharacterSpawner safety guards (w1 != 0 -> skip swap!)
    a.bl(CAVE3_EXTRA_SPAWN)
    a.cbnz(1, "npc_done")
    # Existing elites (super-armor or >= 140 HP) stay untouched
    a.ldrb(8, 0, 0x28B)
    a.cbnz(8, "npc_done")
    a.ldr_w(20, 0, 0x0A8)                  # w20 = orig maxLife (Q16.16)
    a.mov_w_imm32(8, NORMAL_ENEMY_MAX_HP)
    a.cmp_w(20, 8)
    a.b_cond("ge", "npc_done")

    # Precompute Story Mode max HP cap = orig maxLife + STORY_ENEMY_HP_SLACK
    a.mov_w_imm32(8, STORY_ENEMY_HP_SLACK)
    a.add_w(20, 20, 8)

    # Delegate Surprise Mini-Boss (0% Stage 5 -> 5% Stage 12) + Ramping Story Elite (2% -> 46%) to cave2
    a.bl(CAVE2_ENEMY_PROMO)

    a.label("npc_fetch_cfg")
    a.bl(FN_GET_SURVIVAL_CONFIG)
    a.cbz(0, "npc_done", is64=True)
    a.ldr_x(8, 0, 0x18)                    # enemyCategoryArray
    a.cbz(8, "npc_done", is64=True)
    a.ldr_x(9, 8, 0x20)
    a.ldr_w(22, 9, 0x00)                   # catCount
    a.cbz(22, "npc_done")
    a.ldr_x(24, 8, 0x10)                   # catArray.data

    a.label("npc_try_loop")
    a.bl("fn_next_rng")
    a.udiv_w(8, 0, 22)
    a.msub_w(8, 8, 22, 0)
    a.ldr_x_reg_lsl3(8, 24, 8)
    a.cbz(8, "npc_try_next", is64=True)
    a.ldr_x(9, 8, 0x18)                    # enemyArray
    a.cbz(9, "npc_try_next", is64=True)
    a.ldr_x(10, 9, 0x20)
    a.ldr_w(27, 10, 0x00)                  # enemyCount
    a.cbz(27, "npc_try_next")
    a.ldr_x(28, 9, 0x10)                   # enemyArray.data

    a.bl("fn_next_rng")
    a.udiv_w(8, 0, 27)
    a.msub_w(8, 8, 27, 0)
    a.ldr_x_reg_lsl3(27, 28, 8)            # x27 = SurvivalEnemy*
    a.cbz(27, "npc_try_next", is64=True)
    a.ldr_x(0, 27, 0x10)                   # se->characterDataRef.path
    a.cbz(0, "npc_try_next", is64=True)
    a.bl(FN_LOAD_CHAR_DATA)
    a.cbz(0, "npc_try_next", is64=True)

    # Always reject invincible/no-damage NPCs
    a.ldrb(8, 0, 0x293)
    a.cbnz(8, "npc_try_next")
    a.ldrb(8, 0, 0x2A4)
    a.cbnz(8, "npc_try_next")

    a.ldrb(8, 0, 0x158)                    # cand isBoss
    a.cmp_w_imm(19, 3)
    a.b_cond("ne", "npc_cand_normal")
    # Boss Randomizer: require cand isBoss != 0!
    a.cbz(8, "npc_try_next")
    a.b("npc_accept")

    a.label("npc_cand_normal")
    # Non-boss enemy swap: reject bosses
    a.cbnz(8, "npc_try_next")
    # In Arcade Chaos / Promoted Elite (w19 == 2), accept ANY non-boss enemy!
    a.cbnz(19, "npc_accept")
    # In Story Mode normal (w19 == 0), keep tier-appropriate normal enemies
    a.ldrb(8, 0, 0x28B)
    a.cbnz(8, "npc_try_next")
    a.ldr_w(8, 0, 0x0A8)
    a.cmp_w(8, 20)
    a.b_cond("gt", "npc_try_next")

    a.label("npc_accept")
    a.add_x_imm(21, 27, 0x10)
    a.b("npc_done")

    a.label("npc_try_next")
    a.sub_w_imm(25, 25, 1)
    a.cbnz(25, "npc_try_loop")

    a.label("npc_done")
    a.ldp_x(28, 30, 31, 0x30)
    a.ldp_x(25, 27, 31, 0x20)
    a.ldp_x(22, 24, 31, 0x10)
    a.ldp_x(19, 20, 31, 0x00)
    a.add_x_imm(31, 31, 0x40)
    a.and_x_lo32(4, 26)
    a.ret()

    # =========================================================================
    # CAVE 6: cave_elite_bounty (hooked @ PhysicalObjectBase.life_substract 0x7B36E4)
    # Entry: x0 = this, x9 = virtual on_die fn, x20 = PhysicalObjectBase*
    # Replaces: blr x9
    # When a non-boss elite enemy (alwaysSuperArmor or maxLife >= 140) dies in Story/Arcade:
    #   - Guaranteed random Survival weapon drop at its position!
    #   - 33% bonus chance (if active_tv_flag == 0) to also drop 1 Survival Bonus TV!
    # =========================================================================
    a.label("cave_elite_bounty")
    a.sub_x_imm(31, 31, 0x40)
    a.stp_x(19, 21, 31, 0x00)
    a.stp_x(22, 23, 31, 0x10)
    a.stp_x(24, 25, 31, 0x20)
    a.stp_x(29, 30, 31, 0x30)

    a.blr(9)                               # run vanilla virtual on_die(x0)

    # Verify x20 is a Character (vtable == VTABLE_CHARACTER) on enemy team (teamId == 1)
    a.ldr_x(8, 20, 0x00)
    a.adrp_add(9, VTABLE_CHARACTER)
    a.cmp_x(8, 9)
    a.b_cond("ne", "bounty_ret")
    a.ldr_w(8, 20, 0x38)                   # teamId
    a.cmp_w_imm(8, 1)
    a.b_cond("ne", "bounty_ret")

    a.bl("fn_get_story_or_arcade_mode")
    a.tbnz(0, 31, "bounty_ret")

    a.mov_x(0, 20)
    a.bl(FN_CHAR_GET_DATA)
    a.cbz(0, "bounty_ret", is64=True)
    a.ldrb(8, 0, 0x158)                    # isBoss: skip stage-end boss (bossHasBeenKilled != 0), reward mini-boss!
    a.cbz(8, "bounty_not_boss")
    a.bl(CAVE2_BOSS_KILLED)                # returns w0 = bossHasBeenKilled (0 or 1)
    a.cbnz(0, "bounty_ret")
    a.b("bounty_is_elite")

    a.label("bounty_not_boss")
    a.ldrb(8, 0, 0x28B)                    # alwaysSuperArmor -> elite!
    a.cbnz(8, "bounty_is_elite")
    a.ldr_w(8, 0, 0x0A8)                   # maxLife >= 140<<16 -> elite!
    a.mov_w_imm32(9, NORMAL_ENEMY_MAX_HP)
    a.cmp_w(8, 9)
    a.b_cond("ge", "bounty_is_elite")
    a.bl(CAVE2_MINION_DROP)                # normal minion: 6% Apple + 10% +500 score
    a.b("bounty_ret")

    a.label("bounty_is_elite")
    a.mov_x(0, 20)
    a.bl(FN_GET_POSITION)                  # x0 = worldXY, w1 = worldZ
    a.mov_x(19, 0)
    a.and_x_lo32(21, 1)
    a.bl(FN_GET_LEVELSTATE)
    a.cbz(0, "bounty_ret", is64=True)
    a.mov_x(22, 0)                         # LevelState*

    # Drop guaranteed random Survival weapon (pass weaponDataRefArray[0]; Hook 3 randomizes it!)
    a.bl(FN_GET_SURVIVAL_CONFIG)
    a.cbz(0, "bounty_ret", is64=True)
    a.ldr_x(8, 0, 0x138)                   # weaponDataRefArray
    a.cbz(8, "bounty_chk_tv", is64=True)
    a.ldr_x(9, 8, 0x20)                    # dims ptr
    a.ldr_w(9, 9, 0x00)                    # length
    a.cbz(9, "bounty_chk_tv")
    a.ldr_x(1, 8, 0x10)                    # &weaponDataRefArray[0]
    a.cbz(1, "bounty_chk_tv", is64=True)
    a.mov_x(0, 22)                         # LevelState*
    a.mov_x(2, 19)                         # worldXY
    a.mov_x(3, 21)                         # worldZ
    a.movz_w(4, 0)                         # flipX = false
    a.bl(FN_SPAWN_PICKUP)

    a.label("bounty_chk_tv")
    # 20% chance (rng % 5 == 0) to also drop 1 Bonus TV if no 3-TV level-up choice is active
    a.adrp_add(23, BSS_STATE)
    a.ldr_w(8, 23, 0x08)
    a.cbnz(8, "bounty_ret")
    a.bl("fn_next_rng")
    a.movz_w(9, 5)
    a.udiv_w(8, 0, 9)
    a.msub_w(8, 8, 9, 0)
    a.cbnz(8, "bounty_ret")
    a.mov_x(0, 22)
    a.mov_x(1, 19)
    a.mov_x(2, 21)
    a.bl("fn_spawn_single_bonus_tv")

    a.label("bounty_ret")
    a.ldp_x(29, 30, 31, 0x30)
    a.ldp_x(24, 25, 31, 0x20)
    a.ldp_x(22, 23, 31, 0x10)
    a.ldp_x(19, 21, 31, 0x00)
    a.add_x_imm(31, 31, 0x40)
    a.ret()

    # =========================================================================
    # CAVE 7: cave_combo_reward (hooked @ GameState.combo_validate 0x790B7C)
    # Replaces: bl #0x774690 (game.get_Config)
    # When a 40+ hit combo is cashed in during Story/Arcade, drops a bonus Star at Player 1!
    # =========================================================================
    a.label("cave_combo_reward")
    a.sub_x_imm(31, 31, 0x30)
    a.stp_x(19, 20, 31, 0x00)
    a.stp_x(21, 22, 31, 0x10)
    a.stp_x(29, 30, 31, 0x20)

    a.bl(FN_GET_CONFIG)
    a.mov_x(19, 0)                         # preserve GameplayConfigData* return value

    a.bl("fn_get_story_or_arcade_mode")
    a.tbnz(0, 31, "combo_ret")

    # Load game.state -> check comboHitCount (+0xCC) >= 40
    a.adrp_add(8, GLOBAL_GAME_STATE_PTR)
    a.ldr_x(8, 8, 0x00)
    a.cbz(8, "combo_ret", is64=True)
    a.ldr_x(8, 8, 0x00)
    a.cbz(8, "combo_ret", is64=True)
    a.ldr_w(8, 8, 0xCC)                    # GameState.comboHitCount
    a.cmp_w_imm(8, COMBO_STAR_MIN_HITS)
    a.b_cond("lt", "combo_ret")

    # Find Player 1 (or first alive player) and drop a Star pickup at their feet
    a.movz_w(0, 0)
    a.bl(FN_GET_CHAR_BY_PLAYER_ID)
    a.cbz(0, "combo_ret", is64=True)
    a.bl(FN_GET_POSITION)                  # x0 = worldXY, w1 = worldZ
    a.mov_x(20, 0)
    a.and_x_lo32(21, 1)
    a.bl(FN_GET_LEVELSTATE)
    a.cbz(0, "combo_ret", is64=True)
    a.mov_x(22, 0)
    a.bl(FN_GET_SURVIVAL_CONFIG)
    a.cbz(0, "combo_ret", is64=True)
    a.add_x_imm(1, 0, 0x0F0)               # &SurvivalConfigData.starPickupRef
    a.mov_x(0, 22)
    a.mov_x(2, 20)
    a.mov_x(3, 21)
    a.movz_w(4, 1)
    a.bl(FN_SPAWN_PICKUP)

    a.label("combo_ret")
    a.mov_x(0, 19)
    a.ldp_x(29, 30, 31, 0x20)
    a.ldp_x(21, 22, 31, 0x10)
    a.ldp_x(19, 20, 31, 0x00)
    a.add_x_imm(31, 31, 0x30)
    a.ret()

    code = a.finalize()
    assert CAVE_BASE + len(code) <= RODATA_MOFF, f"Cave overflow: {len(code):#x} > {RODATA_MOFF - CAVE_BASE:#x}"
    return code, a.labels


def build_arm64_cave2(main_labels: dict[str, int]) -> tuple[bytes, dict[str, int]]:
    """Secondary ARM64 cave in dead body of CharacterSelectionScreen.is_character_unlocked (0x837598..0x83779C)."""
    a = Asm64(CAVE2_BASE)
    fn_rng = main_labels["fn_next_rng"]

    # 5-entry fixed dispatch jump table at CAVE2_BASE (+0x00..+0x10)
    a.b("c2_enemy_promo")
    a.b("c2_minion_drop")
    a.b("c2_boss_killed")
    a.b("c2_adv_thresh")
    a.b("c2_spawner_chk")

    # =========================================================================
    # 1. c2_enemy_promo: 4-Phase Arcade Mode Elite & Surprise Mini-Boss Promotion
    #    - Mini-Boss (per-mille): Stages 1-5=0, Stage 6=10, 7=20, 8=30, 9=35, 10=40, 11=45, 12=50
    #    - Elite (%):             2, 5, 8, 12, 18, 24, 30, 36, 40, 44, 48, 55
    # In/Out: w19 = 0 -> (0=normal, 2=Elite/Chaos, 3=MiniBoss), w25 = stageId -> retries (48 or 16)
    # =========================================================================
    a.label("c2_enemy_promo")
    a.sub_x_imm(31, 31, 0x10)
    a.stp_x(29, 30, 31, 0x00)

    # Phase #b: Surprise Mini-Boss (stageId 5..10 ONLY, NEVER Stage 12 or during bossMode!)
    a.cmp_w_imm(25, 4)
    a.b_cond("lt", "c2_chk_elite")         # Stages 1-4: 0% mini-boss
    a.cmp_w_imm(25, 11)
    a.b_cond("ge", "c2_chk_elite")         # never on Stage 12 (protects Mech PhaseId!)
    a.adrp_add(8, GLOBAL_GAME_STATE_PTR)
    a.ldr_x(8, 8, 0x00)
    a.cbz(8, "c2_mb_roll", is64=True)
    a.ldr_x(8, 8, 0x00)
    a.cbz(8, "c2_mb_roll", is64=True)
    a.ldrb(8, 8, 0xE4)                     # GameState.bossMode
    a.cbnz(8, "c2_chk_elite")              # never during boss fight!
    a.label("c2_mb_roll")
    a.bl(fn_rng)
    a.movz_w(9, 1000)
    a.udiv_w(8, 0, 9)
    a.msub_w(8, 8, 9, 0)                   # w8 = rng % 1000
    # stageId 4..10 (Stages 5-11): 15 + (stageId - 4) * 10 (1.5% -> 7.5%)
    a.sub_w_imm(9, 25, 4)
    a.movz_w(10, 10)
    a.emit(0x1B0A7D29)                     # mul w9, w9, w10
    a.add_w_imm(9, 9, 15)
    a.cmp_w(8, 9)
    a.b_cond("ge", "c2_chk_elite")
    a.movz_w(19, 3)                        # promote to Surprise Mini-Boss!
    a.movz_w(25, 48)
    a.b("c2_promo_ret")

    a.label("c2_chk_elite")
    # Steeper Elite promotion %: 10 + stageId * 6 (10, 16, 22, 28, 34, 40, 46, 52, 58, 64, 70, 76%)
    a.bl(fn_rng)
    a.movz_w(9, 100)
    a.udiv_w(8, 0, 9)
    a.msub_w(8, 8, 9, 0)                   # w8 = rng % 100
    a.movz_w(10, 6)
    a.emit(0x1B0A7F29)                     # mul w9, w25, w10 (stageId * 6)
    a.add_w_imm(9, 9, 10)                  # 10..76%
    a.cmp_w(8, 9)
    a.b_cond("ge", "c2_promo_16")
    a.movz_w(19, 2)                        # promote to Elite/Chaos!

    a.label("c2_promo_16")
    a.movz_w(25, 16)

    a.label("c2_promo_ret")
    a.ldp_x(29, 30, 31, 0x00)
    a.add_x_imm(31, 31, 0x10)
    a.ret()

    # =========================================================================
    # 2. c2_minion_drop: Generous 8% small HP Apple drop on normal minion kills
    # Entry: x20 = dead Character* (enemy in Arcade Mode)
    # =========================================================================
    a.label("c2_minion_drop")
    a.sub_x_imm(31, 31, 0x30)
    a.stp_x(19, 21, 31, 0x00)
    a.stp_x(22, 23, 31, 0x10)
    a.stp_x(29, 30, 31, 0x20)

    a.bl(fn_rng)
    a.movz_w(9, 100)
    a.udiv_w(8, 0, 9)
    a.msub_w(8, 8, 9, 0)
    a.cmp_w_imm(8, 8)                      # 8% chance for small HP Apple
    a.b_cond("ge", "c2_minion_ret")

    a.mov_x(0, 20)
    a.bl(FN_GET_POSITION)
    a.mov_x(19, 0)                         # worldXY
    a.and_x_lo32(21, 1)                    # worldZ
    a.bl(FN_GET_LEVELSTATE)
    a.cbz(0, "c2_minion_ret", is64=True)
    a.mov_x(22, 0)
    a.bl(FN_GET_SURVIVAL_CONFIG)
    a.cbz(0, "c2_minion_ret", is64=True)
    a.add_x_imm(1, 0, 0x0D8)               # &SurvivalConfigData.healingItemRef
    a.mov_x(0, 22)
    a.mov_x(2, 19)
    a.mov_x(3, 21)
    a.movz_w(4, 0)                         # flipX = false
    a.bl(FN_SPAWN_PICKUP)

    a.label("c2_minion_ret")
    a.ldp_x(29, 30, 31, 0x20)
    a.ldp_x(22, 23, 31, 0x10)
    a.ldp_x(19, 21, 31, 0x00)
    a.add_x_imm(31, 31, 0x30)
    a.ret()

    # =========================================================================
    # 3. c2_boss_killed: returns w0 = GameState.bossHasBeenKilled (0 if null)
    # =========================================================================
    a.label("c2_boss_killed")
    a.movz_w(0, 0)
    a.adrp_add(8, GLOBAL_GAME_STATE_PTR)
    a.ldr_x(8, 8, 0x00)
    a.cbz(8, "c2_bk_ret", is64=True)
    a.ldr_x(8, 8, 0x00)
    a.cbz(8, "c2_bk_ret", is64=True)
    a.ldrb(0, 8, 0x154)
    a.label("c2_bk_ret")
    a.ret()

    # =========================================================================
    # 4. c2_adv_thresh: Advance score threshold (10k -> 25k, +2.5k/upgrade)
    # Entry: x23 = &BSS_STATE, w25 = total_score (leaf)
    # =========================================================================
    a.label("c2_adv_thresh")
    a.ldr_w(8, 23, 0x00)                   # next_score_thresh
    a.ldr_w(9, 23, 0x04)                   # pending_upgrades
    a.ldr_w(10, 23, 0x2C)                  # current_score_step
    a.movz_w(11, 25000)                    # SCORE_STEP_MAX
    a.label("c2_th_loop")
    a.cmp_w(25, 8)
    a.b_cond("lt", "c2_th_done")
    a.add_w_imm(9, 9, 1)
    a.add_w(8, 8, 10)
    a.add_w_imm(10, 10, 2500)
    a.cmp_w(10, 11)
    a.b_cond("le", "c2_th_loop")
    a.mov_w(10, 11)
    a.b("c2_th_loop")
    a.label("c2_th_done")
    a.str_w(8, 23, 0x00)
    a.str_w(9, 23, 0x04)
    a.str_w(10, 23, 0x2C)
    a.ret()

    # =========================================================================
    # 5. c2_spawner_chk: Full CharacterSpawner guards (leaf! x0 = spawner -> w1 = 1 skip, 0 ok)
    # =========================================================================
    a.label("c2_spawner_chk")
    a.movz_w(1, 1)                         # default: skip
    a.ldr_x(8, 0, 0x50)                    # spawnAction
    a.cbnz(8, "c2_sp_ret", is64=True)
    a.ldrb(8, 0, 0x90)                     # trainingDummy
    a.cbnz(8, "c2_sp_ret")
    a.ldr_w(8, 0, 0x94)                    # spawnHeight
    a.cbnz(8, "c2_sp_ret")
    a.ldr_w(8, 0, 0x98)                    # spawnSpeed.x
    a.ldr_w(9, 0, 0x9C)                    # spawnSpeed.y
    a.emit(0x2A090108)                     # orr w8, w8, w9
    a.ldr_w(9, 0, 0xA0)                    # spawnSpeed.z
    a.emit(0x2A090108)                     # orr w8, w8, w9
    a.cbnz(8, "c2_sp_ret")
    a.ldr_w(8, 0, 0xE4)                    # overrideMaxLife > 0
    a.cmp_w_imm(8, 0)
    a.b_cond("gt", "c2_sp_ret")
    a.ldr_w(8, 0, 0xE8)                    # startStance
    a.cbnz(8, "c2_sp_ret")
    a.ldr_w(8, 0, 0xEC)                    # minimumLife != Fix.MinValue (0x80000000)
    a.mov_w_imm32(9, 0x80000000)
    a.cmp_w(8, 9)
    a.b_cond("ne", "c2_sp_ret")
    a.movz_w(1, 0)                         # ALL checks passed -> safe to swap!
    a.label("c2_sp_ret")
    a.ret()

    code2 = a.finalize()
    assert len(code2) <= CAVE2_MAX_SZ, f"Cave2 overflow: {len(code2)} > {CAVE2_MAX_SZ}"
    return code2, a.labels


def build_arm64_cave3(main_labels: dict[str, int]) -> tuple[bytes, dict[str, int]]:
    """Tertiary ARM64 cave in dead body of StoryStageFinished.internal_evaluate (0x84D198..0x84D394)."""
    a = Asm64(CAVE3_BASE)
    fn_mode = main_labels["fn_get_story_or_arcade_mode"]
    fn_rng = main_labels["fn_next_rng"]

    # 3-entry fixed dispatch jump table at CAVE3_BASE (+0x00, +0x04, +0x08)
    a.b("c3_scale_hp")
    a.b("c3_scale_dmg")
    a.b("c3_extra_spawn")

    # =========================================================================
    # 1. c3_scale_hp: Character.get_MaxLife hook @ 0x006F1408 (replaces `mov w0, w20`)
    #    Phase #c: Stages 1-8 unscaled; Stages 9-11 +10/20/30% normal (+15/30/45% boss);
    #              Stage 12 +45% normal (+60% boss)
    # =========================================================================
    a.label("c3_scale_hp")
    a.sub_x_imm(31, 31, 0x10)
    a.stp_x(29, 30, 31, 0x00)

    a.ldr_w(8, 19, 0x38)                   # teamId
    a.cbz(8, "c3_hp_unscaled")
    a.ldr_w(8, 19, 0x3C)                   # playerId
    a.tbz(8, 31, "c3_hp_unscaled")

    a.bl(fn_mode)
    a.tbnz(0, 31, "c3_hp_unscaled")
    a.ldr_w(8, 1, 0x14)                    # stageId (0..11)
    a.cmp_w_imm(8, 2)
    a.b_cond("lt", "c3_hp_unscaled")       # Stages 1-2: vanilla HP!
    a.sub_w_imm(8, 8, 1)                   # 1..10 (Stages 3..12)
    a.ldr_x(10, 19, 0x88)                  # cached CharacterData*
    a.movz_w(9, 10)                        # normal: +10%/stage (S3-11: 110..190%; S12: 220%)
    a.cbz(10, "c3_hp_calc", is64=True)
    a.ldrb(10, 10, 0x158)                  # isBoss
    a.cbz(10, "c3_hp_calc")
    a.movz_w(9, 15)                        # boss: +15%/stage (S3-11: 115..235%; S12: 260%)
    a.cmp_w_imm(8, 10)
    a.b_cond("lt", "c3_hp_mul")
    a.movz_w(9, 260)                       # Stage 12 boss: 260%
    a.b("c3_hp_apply")
    a.label("c3_hp_calc")
    a.cmp_w_imm(8, 10)
    a.b_cond("lt", "c3_hp_mul")
    a.movz_w(9, 220)                       # Stage 12 normal: 220%
    a.b("c3_hp_apply")
    a.label("c3_hp_mul")
    a.emit(0x1B097D09)                     # mul w9, w8, w9
    a.add_w_imm(9, 9, 100)
    a.label("c3_hp_apply")
    a.emit(0x9B297E88)                     # smull x8, w20, w9
    a.movz_w(10, 100)
    a.emit(0x9ACA0D08)                     # sdiv x8, x8, x10
    a.mov_w(0, 8)
    a.b("c3_hp_ret")

    a.label("c3_hp_unscaled")
    a.mov_w(0, 20)
    a.label("c3_hp_ret")
    a.ldp_x(29, 30, 31, 0x00)
    a.add_x_imm(31, 31, 0x10)
    a.ret()

    # =========================================================================
    # 2. c3_scale_dmg: Character.get_player_damage_taken_multiplier @ 0x00701D00
    #    Stages 1-3 unscaled; Stages 4-12: 106, 112, 118, 124, 130, 136, 142, 148, 154%
    # =========================================================================
    a.label("c3_scale_dmg")
    a.sub_x_imm(31, 31, 0x10)
    a.stp_x(29, 30, 31, 0x00)

    a.bl(fn_mode)
    a.tbnz(0, 31, "c3_dmg_unscaled")
    a.ldr_w(8, 1, 0x14)                    # stageId (0..11)
    a.cmp_w_imm(8, 3)
    a.b_cond("lt", "c3_dmg_unscaled")      # Stages 1-3: vanilla DMG!
    a.sub_w_imm(8, 8, 2)                   # 1..9 (Stages 4..12)
    a.movz_w(9, 6)
    a.emit(0x1B097D09)                     # mul w9, w8, w9 (6..54)
    a.add_w_imm(9, 9, 100)                 # 106..154%
    a.emit(0x9B297E68)                     # smull x8, w19, w9
    a.movz_w(10, 100)
    a.emit(0x9ACA0D08)                     # sdiv x8, x8, x10
    a.mov_w(0, 8)
    a.b("c3_dmg_ret")

    a.label("c3_dmg_unscaled")
    a.mov_w(0, 19)
    a.label("c3_dmg_ret")
    a.ldp_x(29, 30, 31, 0x00)
    a.add_x_imm(31, 31, 0x10)
    a.ret()

    # =========================================================================
    # 3. c3_extra_spawn: Phase #a Native Reinforcements (multiplyOffset-only, capped at 2,
    #    rescaled p/(1+p) to eliminate geometric feedback) + Full CharacterSpawner Safety Guards
    #    Returns w1 = 1 to skip enemy swap, 0 if safe to swap; preserves x0 (orig CharacterData*)!
    # =========================================================================
    a.label("c3_extra_spawn")
    a.sub_x_imm(31, 31, 0x20)
    a.str_x(0, 31, 0x00)                   # preserve x0 (orig CharacterData*)
    a.stp_x(29, 30, 31, 0x10)

    # Path A (spawn_reinforcements, w23 < 0): skip CharacterSpawner lookup, boost reinforcementsCounter, allow swap!
    a.tbnz(23, 31, "c3_ex_boost")

    # Path B (CharacterSpawner, w23 >= 0): fetch CharacterSpawner* & check multiplyOffset (+0xF4, +0xF8)
    a.bl(FN_GET_LEVELDATA)
    a.cbz(0, "c3_ex_skip", is64=True)
    a.ldr_x(0, 0, 0xA0)                    # LevelData._characterSpawnerArray
    a.cbz(0, "c3_ex_skip", is64=True)
    a.mov_w(1, 23)                         # spawnerId
    a.bl(FN_SPAWNER_AT)
    a.cbz(0, "c3_ex_skip", is64=True)
    # x0 = CharacterSpawner* -> check multiplyOffset (+0xF4, +0xF8)
    a.ldr_w(8, 0, 0xF4)                    # sp.multiplyOffset.x
    a.ldr_w(9, 0, 0xF8)                    # sp.multiplyOffset.y
    a.emit(0x2A090108)                     # orr w8, w8, w9
    a.cbz(8, "c3_chk_spawner")

    a.label("c3_ex_boost")

    # Compute rescaled extraPct p/(1+p) for stageId (w25):
    #   S1-4: 13, 20, 27, 34 (~15/25/35/50% net)
    #   S5-8: 17, 20, 23, 26 (~20/25/30/35% net)
    #   S9-11: 29 (~40% net); S12: 38 (~60% net)
    a.cmp_w_imm(25, 4)
    a.b_cond("ge", "c3_ex_act2")
    a.movz_w(10, 7)
    a.emit(0x1B0A7F29)                     # stageId * 7
    a.add_w_imm(9, 9, 13)                  # 13, 20, 27, 34
    a.b("c3_ex_add")
    a.label("c3_ex_act2")
    a.cmp_w_imm(25, 8)
    a.b_cond("ge", "c3_ex_act3")
    a.sub_w_imm(9, 25, 4)
    a.movz_w(10, 3)
    a.emit(0x1B0A7D29)                     # (stageId - 4) * 3
    a.add_w_imm(9, 9, 17)                  # 17, 20, 23, 26
    a.b("c3_ex_add")
    a.label("c3_ex_act3")
    a.movz_w(9, 29)                        # Stages 9-11: ~40% net
    a.cmp_w_imm(25, 11)
    a.b_cond("lt", "c3_ex_add")
    a.movz_w(9, 38)                        # Stage 12: ~60% net

    a.label("c3_ex_add")
    # Convert extraPct -> Q16.16 Fix: (extraPct << 16) / 100, add to reinforcementsCounter (+0xC0), cap at 2.0 (0x20000)
    a.emit(0x53103D29)                     # lsl w9, w9, #16
    a.movz_w(10, 100)
    a.udiv_w(9, 9, 10)
    a.adrp_add(8, GLOBAL_GAME_STATE_PTR)
    a.ldr_x(8, 8, 0x00)
    a.cbz(8, "c3_chk_spawner", is64=True)
    a.ldr_x(8, 8, 0x00)
    a.cbz(8, "c3_chk_spawner", is64=True)
    a.ldr_w(10, 8, 0x0C0)
    a.add_w(10, 10, 9)
    a.mov_w_imm32(9, 0x20000)              # cap = Fix(2)
    a.cmp_w(10, 9)
    a.b_cond("le", "c3_ex_st")
    a.mov_w(10, 9)
    a.label("c3_ex_st")
    a.str_w(10, 8, 0x0C0)

    a.label("c3_chk_spawner")
    # Path A (spawn_reinforcements, w23 < 0) is always safe to swap!
    a.tbnz(23, 31, "c3_ex_ok")
    # Path B: check btStartRootRef (+0x70/+0x80) and visualDataRef (+0xD0) before delegating remaining guards to cave4
    a.ldr_x(8, 0, 0x70)                    # btStartRootRef.assetRef
    a.cbnz(8, "c3_ex_skip", is64=True)
    a.ldr_x(8, 0, 0x80)                    # btStartRootRef.inlineValue (DoorBreak/WeaponWait)
    a.cbnz(8, "c3_ex_skip", is64=True)
    a.ldr_x(8, 0, 0xD0)                    # visualDataRef (manhole/door prop)
    a.cbnz(8, "c3_ex_skip", is64=True)
    a.bl(CAVE4_SPAWNER_CHK)
    a.b("c3_ex_ret")

    a.label("c3_ex_ok")
    a.movz_w(1, 0)
    a.b("c3_ex_ret")

    a.label("c3_ex_skip")
    a.movz_w(1, 1)

    a.label("c3_ex_ret")
    a.ldr_x(0, 31, 0x00)                   # restore x0 (orig CharacterData*)
    a.ldp_x(29, 30, 31, 0x10)
    a.add_x_imm(31, 31, 0x20)
    a.ret()

    code3 = a.finalize()
    assert len(code3) <= CAVE3_MAX_SZ, f"Cave3 overflow: {len(code3)} > {CAVE3_MAX_SZ}"
    return code3, a.labels


def build_arm64_cave4(main_labels: dict[str, int]) -> tuple[bytes, dict[str, int]]:
    """Quaternary ARM64 cave in dead body of CampaignAllStagesFinished.internal_evaluate (0x84C4B8..0x84C5E4)."""
    a = Asm64(CAVE4_BASE)
    fn_mode = main_labels["fn_get_story_or_arcade_mode"]

    # 4-entry dispatch jump table at CAVE4_BASE (+0x00..+0x0C)
    a.b("c4_cam_center")
    a.b("c4_spawner_chk")
    a.b("c4_check_slot")
    a.b("c4_keep_bonus")

    # =========================================================================
    # 1. c4_cam_center: Walk-step x26.x from player toward horizontal center of CamerasBounds
    #    in 4 continuous steps (1/4, 2/4, 3/4, 1), stopping immediately before any wall/hole/pit
    #    so the 3-TV anchor is ALWAYS continuously reachable from the player!
    # In/Out: x26 = {x_fp (lo32), y_fp (hi32)}
    # =========================================================================
    a.label("c4_cam_center")
    a.sub_x_imm(31, 31, 0x30)
    a.stp_x(19, 20, 31, 0x00)
    a.stp_x(21, 22, 31, 0x10)
    a.stp_x(29, 30, 31, 0x20)

    # First verify playerPos (x26) is on solid floor (not mid-air over a pit!); return w0 = 0 to defer!
    a.mov_x(0, 26)
    a.bl(FN_IS_WALKABLE_NO_HOLE)
    a.cbz(0, "c4_cc_done")

    a.bl(FN_GET_CAMERAS_BOUNDS)            # x0 = min.{x,y}, x1 = max.{x,y}
    a.mov_w_imm32(10, 0x10000)             # 1.0 unit screen-edge margin
    a.add_w(8, 0, 10)                      # camMinX + 1.0
    a.sub_w(9, 1, 10)                      # camMaxX - 1.0
    a.str_w(8, 23, 0x30)                   # cache camSafeMinX in BSS_STATE+0x30 (x23 = &BSS_STATE)
    a.str_w(9, 23, 0x34)                   # cache camSafeMaxX in BSS_STATE+0x34
    a.cmp_w(0, 1)
    a.b_cond("ge", "c4_cc_ok")             # invalid bounds -> keep player pos
    a.emit(0x93407C08)                     # sxtw x8, w0 (min.x)
    a.emit(0x93407C29)                     # sxtw x9, w1 (max.x)
    a.emit(0x8B090108)                     # add x8, x8, x9
    a.emit(0x9341FD08)                     # asr x8, x8, #1 (center.x)
    a.emit(0x93407F49)                     # sxtw x9, w26 (player.x)
    a.emit(0xCB090108)                     # sub x8, x8, x9 (center.x - player.x)
    a.emit(0x9342FD13)                     # asr x19, x8, #2 (step dx = delta / 4)
    a.movz_w(20, 4)                        # 4 walk steps from player -> center

    a.label("c4_cc_loop")
    a.add_w(8, 26, 19)                     # cand.x = cur.x + dx
    a.and_x_lo32(8, 8)
    a.lsr_x_32(9, 26)
    a.lsl_x_32(9, 9)
    a.orr_x(21, 9, 8)                      # x21 = {cand.x, player.y}
    a.mov_x(0, 21)
    a.bl(FN_IS_WALKABLE_NO_HOLE)
    a.cbz(0, "c4_cc_ok")
    a.mov_x(26, 21)                        # advance cur = cand!
    a.sub_w_imm(20, 20, 1)
    a.cbnz(20, "c4_cc_loop")

    a.label("c4_cc_ok")
    a.movz_w(0, 1)                         # w0 = 1 (solid floor, proceed with 3-TV spawn!)
    a.label("c4_cc_done")
    a.ldp_x(29, 30, 31, 0x20)
    a.ldp_x(21, 22, 31, 0x10)
    a.ldp_x(19, 20, 31, 0x00)
    a.add_x_imm(31, 31, 0x30)
    a.ret()

    # 2. c4_spawner_chk: tail-branch to c2_spawner_chk in cave2
    a.label("c4_spawner_chk")
    a.b(CAVE2_SPAWNER_CHK)

    # =========================================================================
    # 3. c4_check_slot: Verify TV slot candidate x0 = {cand.x, player.y} is strictly
    #    inside cached [camSafeMinX, camSafeMaxX] (BSS_STATE+0x30/0x34) AND walkable/no-hole!
    #    Entry: x0 = cand, x23 = &BSS_STATE -> returns w0 = 1 (ok) or 0 (reject) via tail-call!
    # =========================================================================
    a.label("c4_check_slot")
    a.ldr_w(8, 23, 0x30)                   # camSafeMinX
    a.ldr_w(9, 23, 0x34)                   # camSafeMaxX
    a.cmp_w(8, 9)
    a.b_cond("ge", "c4_cs_walk")           # invalid/narrow bounds -> skip cam check
    a.cmp_w(0, 8)
    a.b_cond("lt", "c4_cs_fail")
    a.cmp_w(0, 9)
    a.b_cond("gt", "c4_cs_fail")
    a.label("c4_cs_walk")
    a.b(FN_IS_WALKABLE_NO_HOLE)            # tail-call!
    a.label("c4_cs_fail")
    a.movz_w(0, 0)
    a.ret()

    # =========================================================================
    # 4. c4_keep_bonus: Hook @ MetaGameGlobalState.reset_for_stage_start 0x0087F2FC
    #    Replaces `str xzr, [x8, #0x50]` (playerArray[i].bonusIdArray = null).
    #    Preserves bonusIdArray across Arcade stages (stageId > 0); clears on Stage 1 & Story!
    # =========================================================================
    a.label("c4_keep_bonus")
    a.sub_x_imm(31, 31, 0x20)
    a.str_x(8, 31, 0x00)                   # preserve x8 (&playerArray[i])
    a.stp_x(29, 30, 31, 0x10)
    a.bl(fn_mode)
    a.tbnz(0, 31, "c4_kb_clear")
    a.ldr_w(9, 1, 0x14)                    # stageId
    a.cbnz(9, "c4_kb_ret")                 # Arcade stageId > 0 -> KEEP bonusIdArray!
    a.label("c4_kb_clear")
    a.ldr_x(8, 31, 0x00)
    a.str_x(31, 8, 0x50)                   # str xzr, [x8, #0x50]
    a.label("c4_kb_ret")
    a.ldp_x(29, 30, 31, 0x10)
    a.add_x_imm(31, 31, 0x20)
    a.ret()

    code4 = a.finalize()
    assert len(code4) <= CAVE4_MAX_SZ, f"Cave4 overflow: {len(code4)} > {CAVE4_MAX_SZ}"
    return code4, a.labels


def build_arm64_cave5() -> tuple[bytes, dict[str, int]]:
    """Quinary ARM64 cave in dead body of PlayableCharacter.get_IsStoryLocked (0x87CE28..0x87CE98, 112B)."""
    a = Asm64(CAVE5_BASE)

    # c5_chk_weapon(x0 = PickupData*, x8 = WeaponData*, x19 = &AssetRef_s<PickupData>) -> w0 (1=ok, 0=preserve)
    # Preserves: WeaponTypeEnum.taser (6), PickupData.function (+0x60), PickupData.forcePickup (+0x71),
    #            and Golden Weapons (UTF-16LE "gold" in path string [x19, #0x00])!
    a.label("c5_chk_weapon")
    a.movz_w(13, 0)                        # default return = 0 (preserve)
    a.ldr_w(9, 8, 0x10)                    # WeaponData.type
    a.cmp_w_imm(9, 6)                      # WeaponTypeEnum.taser == 6
    a.b_cond("eq", "c5_ret")
    a.ldr_x(8, 0, 0x60)                    # PickupData.function
    a.cbnz(8, "c5_ret", is64=True)
    a.ldrb(8, 0, 0x71)                     # PickupData.forcePickup
    a.cbnz(8, "c5_ret")
    a.ldr_x(8, 19, 0x00)                   # System.String* path (non-null guaranteed by caller!)
    a.ldr_w(9, 8, 0x10)                    # length
    a.emit(0x71000D29)                     # subs w9, w9, #3
    a.b_cond("le", "c5_ok")
    a.add_x_imm(8, 8, 0x14)                # &chars[0]
    a.mov_w_imm32(11, 0x006F0067)          # UTF-16LE "go"
    a.mov_w_imm32(12, 0x0064006C)          # UTF-16LE "ld"
    a.label("c5_g_loop")
    a.emit(0xB840250A)                     # ldr w10, [x8], #2 (chars[i..i+1], post-inc x8 += 2)
    a.cmp_w(10, 11)
    a.b_cond("ne", "c5_g_next")
    a.emit(0xB840210A)                     # ldur w10, [x8, #2] (chars[i+2..i+3])
    a.cmp_w(10, 12)
    a.b_cond("eq", "c5_ret")               # found "gold" -> preserve!
    a.label("c5_g_next")
    a.sub_w_imm(9, 9, 1)
    a.cbnz(9, "c5_g_loop")
    a.label("c5_ok")
    a.movz_w(13, 1)
    a.label("c5_ret")
    a.mov_w(0, 13)
    a.ret()

    code5 = a.finalize()
    assert len(code5) <= CAVE5_MAX_SZ, f"Cave5 overflow: {len(code5)} > {CAVE5_MAX_SZ}"
    return code5, a.labels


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


def read_xci_secure_entries(path: str) -> list[tuple[str, int, int]]:
    with open(path, "rb") as f:
        hdr = f.read(0x200)
        assert hdr[0x100:0x104] == b"HEAD"
        hfs_off, hfs_sz = struct.unpack_from("<QQ", hdr, 0x130)
        f.seek(hfs_off)
        rh = f.read(hfs_sz)
        _, nf, ss, _ = struct.unpack_from("<4sIII", rh, 0)
        db = hfs_off + 16 + nf * 0x40 + ss
        sec_off = None
        for i in range(nf):
            o, sz, so, _, _, _ = struct.unpack_from("<QQII8s32s", rh, 16 + i * 0x40)
            name = rh[16 + nf * 0x40 + so :].split(b"\x00", 1)[0].decode()
            if name == "secure":
                sec_off = db + o
        assert sec_off is not None
        f.seek(sec_off)
        _, snf, sss, _ = struct.unpack("<4sIII", f.read(16))
        sh_rest = f.read(snf * 0x40 + sss)
        sec_db = sec_off + 16 + snf * 0x40 + sss
        out = []
        for i in range(snf):
            o, sz, so, _, _, _ = struct.unpack_from("<QQII8s32s", sh_rest, i * 0x40)
            name = sh_rest[snf * 0x40 + so :].split(b"\x00", 1)[0].decode()
            out.append((name, sec_db + o, sz))
        return out


def get_nca_section0_key(hdr: bytes, keys: dict[str, bytes], titlekeys: dict[bytes, bytes]) -> bytes:
    rid = hdr[0x230:0x240]
    if any(rid):
        assert rid in titlekeys, f"Missing titlekey for rights_id {rid.hex()}"
        return titlekeys[rid]
    kgen = max(hdr[0x206], hdr[0x220])
    kek_idx = 0 if kgen == 0 else kgen - 1
    return aes_ecb_dec(hdr[0x320:0x330], keys[f"key_area_key_application_{kek_idx:02x}"])


def strip_rights_id_in_hdr(hdr: bytearray, keys: dict[str, bytes], titlekeys: dict[bytes, bytes]) -> None:
    rid = bytes(hdr[0x230:0x240])
    if any(rid):
        assert rid in titlekeys, f"Missing titlekey for {rid.hex()}"
        tk = titlekeys[rid]
        kgen = max(hdr[0x206], hdr[0x220])
        kek_idx = 0 if kgen == 0 else kgen - 1
        kek = keys[f"key_area_key_application_{kek_idx:02x}"]
        hdr[0x230:0x240] = b"\x00" * 16
        hdr[0x300:0x340] = b"\x00" * 0x40
        hdr[0x320:0x330] = aes_ecb_enc(tk, kek)


# ---- NSO0 Patching ----

def enc_b(src: int, dst: int) -> int:
    diff = (dst - src) >> 2
    assert -(1 << 25) <= diff < (1 << 25)
    return 0x14000000 | (diff & 0x3FFFFFF)


def enc_bl(src: int, dst: int) -> int:
    diff = (dst - src) >> 2
    assert -(1 << 25) <= diff < (1 << 25)
    return 0x94000000 | (diff & 0x3FFFFFF)


def patch_main_nso(orig_nso: bytes, score_step: int = DEFAULT_SCORE_STEP) -> tuple[bytes, dict[str, int]]:
    assert orig_nso[:4] == b"NSO0"
    bid = orig_nso[0x40:0x60].hex().upper()
    assert bid == UPD_BUILD_ID, f"Unexpected main NSO BuildID: {bid}"

    flags = struct.unpack_from("<I", orig_nso, 0x0C)[0]
    t_foff, t_moff, t_msz = struct.unpack_from("<III", orig_nso, 0x10)
    r_foff, r_moff, r_msz = struct.unpack_from("<III", orig_nso, 0x20)
    d_foff, d_moff, d_msz = struct.unpack_from("<III", orig_nso, 0x30)
    bss_sz = struct.unpack_from("<I", orig_nso, 0x3C)[0]
    t_csz, r_csz, d_csz = struct.unpack_from("<III", orig_nso, 0x60)

    assert t_msz == ORIG_TEXT_SZ, f"Unexpected .text size: {t_msz:#x}"
    assert r_moff == RODATA_MOFF
    assert d_moff == DATA_MOFF and d_msz == DATA_MSZ
    assert bss_sz == ORIG_BSS_SZ

    text_raw = orig_nso[t_foff : t_foff + t_csz]
    ro_raw = orig_nso[r_foff : r_foff + r_csz]
    data_raw = orig_nso[d_foff : d_foff + d_csz]

    text_buf = bytearray(
        lz4.block.decompress(text_raw, uncompressed_size=t_msz) if (flags & 1) else text_raw
    )

    cave_bytes, labels = build_caves(score_step=score_step)
    print(
        f"  Built ARM64 caves @ {CAVE_BASE:#x} ({len(cave_bytes)} bytes; "
        f"on_activate={labels['cave_on_activate']:#x}, story_tick={labels['cave_story_tick']:#x})"
    )
    text_buf += cave_bytes
    assert len(text_buf) <= RODATA_MOFF

    # Apply Hook 1: ActivableInstance.on_activate @ 0x006CC024
    assert bytes(text_buf[HOOK_ON_ACTIVATE : HOOK_ON_ACTIVATE + 4]) == HOOK_ON_ACTIVATE_ORIG
    text_buf[HOOK_ON_ACTIVATE : HOOK_ON_ACTIVATE + 4] = struct.pack(
        "<I", enc_b(HOOK_ON_ACTIVATE, labels["cave_on_activate"])
    )

    # Apply Hook 2: GameState.update @ 0x0078ECE4
    assert bytes(text_buf[HOOK_GAMESTATE_UPDATE : HOOK_GAMESTATE_UPDATE + 4]) == HOOK_GAMESTATE_UPDATE_ORIG
    text_buf[HOOK_GAMESTATE_UPDATE : HOOK_GAMESTATE_UPDATE + 4] = struct.pack(
        "<I", enc_bl(HOOK_GAMESTATE_UPDATE, labels["cave_story_tick"])
    )

    # Apply Hook 3: LevelState.spawn_pickup(2) @ 0x0079E3A4 (random Survival weapons)
    assert bytes(text_buf[HOOK_SPAWN_PICKUP : HOOK_SPAWN_PICKUP + 4]) == HOOK_SPAWN_PICKUP_ORIG
    text_buf[HOOK_SPAWN_PICKUP : HOOK_SPAWN_PICKUP + 4] = struct.pack(
        "<I", enc_bl(HOOK_SPAWN_PICKUP, labels["cave_maybe_swap_weapon"])
    )

    # Apply Hook 4: DestroyableObjectInstance @ 0x0074B4B4 (12.5% crate Bonus TV, max 2/stage)
    assert bytes(text_buf[HOOK_CRATE_DROP : HOOK_CRATE_DROP + 4]) == HOOK_CRATE_DROP_ORIG
    text_buf[HOOK_CRATE_DROP : HOOK_CRATE_DROP + 4] = struct.pack(
        "<I", enc_bl(HOOK_CRATE_DROP, labels["cave_crate_drop"])
    )

    # Apply Hook 5: LevelState.spawn_npc(1) @ 0x0079A424 (enemies + elites + bosses)
    assert bytes(text_buf[HOOK_SPAWN_NPC : HOOK_SPAWN_NPC + 4]) == HOOK_SPAWN_NPC_ORIG
    text_buf[HOOK_SPAWN_NPC : HOOK_SPAWN_NPC + 4] = struct.pack(
        "<I", enc_bl(HOOK_SPAWN_NPC, labels["cave_maybe_swap_enemy"])
    )

    # Apply Hook 6: PhysicalObjectBase.life_substract @ 0x007B36E4 (Elite Bounties on kill)
    assert bytes(text_buf[HOOK_ELITE_BOUNTY : HOOK_ELITE_BOUNTY + 4]) == HOOK_ELITE_BOUNTY_ORIG
    text_buf[HOOK_ELITE_BOUNTY : HOOK_ELITE_BOUNTY + 4] = struct.pack(
        "<I", enc_bl(HOOK_ELITE_BOUNTY, labels["cave_elite_bounty"])
    )

    # Apply Hook 7: GameState.combo_validate @ 0x00790B7C (40+ hit combo Star reward)
    assert bytes(text_buf[HOOK_COMBO_REWARD : HOOK_COMBO_REWARD + 4]) == HOOK_COMBO_REWARD_ORIG
    text_buf[HOOK_COMBO_REWARD : HOOK_COMBO_REWARD + 4] = struct.pack(
        "<I", enc_bl(HOOK_COMBO_REWARD, labels["cave_combo_reward"])
    )

    # Apply Inline 6a & 6b: Unlock Arcade Mode (CampaignAllStagesFinished & StoryStageFinished -> true)
    assert bytes(text_buf[HOOK_ARCADE_UNLOCK : HOOK_ARCADE_UNLOCK + 8]) == HOOK_ARCADE_UNLOCK_ORIG
    text_buf[HOOK_ARCADE_UNLOCK : HOOK_ARCADE_UNLOCK + 8] = HOOK_ARCADE_UNLOCK_NEW
    assert bytes(text_buf[HOOK_STORY_UNLOCK : HOOK_STORY_UNLOCK + 8]) == HOOK_STORY_UNLOCK_ORIG
    text_buf[HOOK_STORY_UNLOCK : HOOK_STORY_UNLOCK + 8] = HOOK_STORY_UNLOCK_NEW

    # Apply Inline 10a & 10b: Unlock all hidden characters (Adam, Roo, SoR1/2/3 retro)
    assert bytes(text_buf[HOOK_CHAR_UNLOCK : HOOK_CHAR_UNLOCK + 8]) == HOOK_CHAR_UNLOCK_ORIG
    text_buf[HOOK_CHAR_UNLOCK : HOOK_CHAR_UNLOCK + 8] = HOOK_CHAR_UNLOCK_NEW
    assert bytes(text_buf[HOOK_STORY_LOCK : HOOK_STORY_LOCK + 8]) == HOOK_STORY_LOCK_ORIG
    text_buf[HOOK_STORY_LOCK : HOOK_STORY_LOCK + 8] = HOOK_STORY_LOCK_NEW

    # Write Secondary Cave (dead body of is_character_unlocked @ 0x00837598..0x0083779C)
    cave2, _ = build_arm64_cave2(labels)
    print(f"  Built ARM64 cave2 @ {CAVE2_BASE:#x} ({len(cave2)} / {CAVE2_MAX_SZ} bytes)")
    text_buf[CAVE2_BASE : CAVE2_BASE + len(cave2)] = cave2

    # Write Tertiary Cave (dead body of StoryStageFinished @ 0x0084D198..0x0084D394)
    cave3, _ = build_arm64_cave3(labels)
    print(f"  Built ARM64 cave3 @ {CAVE3_BASE:#x} ({len(cave3)} / {CAVE3_MAX_SZ} bytes)")
    text_buf[CAVE3_BASE : CAVE3_BASE + len(cave3)] = cave3

    # Write Quaternary Cave (dead body of CampaignAllStagesFinished @ 0x0084C4B8..0x0084C5E4)
    cave4, _ = build_arm64_cave4(labels)
    print(f"  Built ARM64 cave4 @ {CAVE4_BASE:#x} ({len(cave4)} / {CAVE4_MAX_SZ} bytes)")
    text_buf[CAVE4_BASE : CAVE4_BASE + len(cave4)] = cave4

    cave5, _ = build_arm64_cave5()
    print(f"  Built ARM64 cave5 @ {CAVE5_BASE:#x} ({len(cave5)} / {CAVE5_MAX_SZ} bytes)")
    text_buf[CAVE5_BASE : CAVE5_BASE + len(cave5)] = cave5

    # Apply Hook 11: Preserve bonusIdArray across Arcade stages (reset_for_stage_start @ 0x0087F2FC)
    assert bytes(text_buf[HOOK_PRESERVE_BONUS : HOOK_PRESERVE_BONUS + 4]) == HOOK_PRESERVE_BONUS_ORIG
    text_buf[HOOK_PRESERVE_BONUS : HOOK_PRESERVE_BONUS + 4] = struct.pack(
        "<I", enc_bl(HOOK_PRESERVE_BONUS, CAVE4_KEEP_BONUS)
    )

    # Apply Hook 8 & 9: Gentle stage scaling (Enemy HP +6%/+10%, Enemy Damage +3%/stage)
    assert bytes(text_buf[HOOK_SCALE_MAXLIFE : HOOK_SCALE_MAXLIFE + 4]) == HOOK_SCALE_MAXLIFE_ORIG
    text_buf[HOOK_SCALE_MAXLIFE : HOOK_SCALE_MAXLIFE + 4] = struct.pack(
        "<I", enc_bl(HOOK_SCALE_MAXLIFE, CAVE3_SCALE_HP)
    )
    assert bytes(text_buf[HOOK_SCALE_DMG_SKIP : HOOK_SCALE_DMG_SKIP + 4]) == HOOK_SCALE_DMG_SKIP_ORIG
    text_buf[HOOK_SCALE_DMG_SKIP : HOOK_SCALE_DMG_SKIP + 4] = HOOK_SCALE_DMG_SKIP_NEW
    assert bytes(text_buf[HOOK_SCALE_DMG : HOOK_SCALE_DMG + 4]) == HOOK_SCALE_DMG_ORIG
    text_buf[HOOK_SCALE_DMG : HOOK_SCALE_DMG + 4] = struct.pack(
        "<I", enc_bl(HOOK_SCALE_DMG, CAVE3_SCALE_DMG)
    )

    new_text_comp = (
        lz4.block.compress(bytes(text_buf), mode="high_compression", store_size=False)
        if (flags & 1)
        else bytes(text_buf)
    )

    hdr = bytearray(orig_nso[:0x100])
    new_t_foff = 0x100
    new_r_foff = new_t_foff + len(new_text_comp)
    new_d_foff = new_r_foff + len(ro_raw)
    struct.pack_into("<I", hdr, 0x10, new_t_foff)
    struct.pack_into("<I", hdr, 0x18, len(text_buf))
    struct.pack_into("<I", hdr, 0x20, new_r_foff)
    struct.pack_into("<I", hdr, 0x30, new_d_foff)
    struct.pack_into("<I", hdr, 0x3C, ORIG_BSS_SZ + BSS_EXT_SZ)
    struct.pack_into("<I", hdr, 0x60, len(new_text_comp))
    hdr[0xA0:0xC0] = hashlib.sha256(text_buf).digest()

    new_nso = bytes(hdr) + new_text_comp + ro_raw + data_raw
    print(f"  Patched main NSO: {len(orig_nso):,} -> {len(new_nso):,} bytes (delta {len(new_nso)-len(orig_nso):+,})")
    return new_nso, labels


# ---- NCA / CNMT / Streaming SuperXCI Builder ----

def rebuild_pfs0_nca_section0(
    raw_nca: bytearray,
    hdr: bytearray,
    sec0_key: bytes,
    new_pfs0: bytes,
    sec0_at_end: bool,
) -> bytearray:
    s0_start, s0_end = struct.unpack_from("<II", hdr, 0x240)
    s0_off = s0_start * 0x200
    s0_sz = (s0_end - s0_start) * 0x200
    fsh = bytearray(hdr[0x400:0x600])
    ctr_upper = struct.unpack_from("<Q", fsh, 0x140)[0]
    blk_sz, _, h_off, _, pfs_off, _ = struct.unpack_from("<IIQQQQ", fsh, 0x28)

    new_ht = build_pfs0_hash_table(new_pfs0, blk_sz)
    assert h_off + len(new_ht) <= pfs_off, f"Hash table overflow: {h_off+len(new_ht):#x} > {pfs_off:#x}"

    need_sz = pfs_off + len(new_pfs0)
    if need_sz > s0_sz:
        assert sec0_at_end, "Section 0 grew but is not at end of NCA"
        new_s0_sz = ((need_sz + 0x1FF) // 0x200) * 0x200
        new_s0_end = s0_start + (new_s0_sz // 0x200)
        struct.pack_into("<I", hdr, 0x244, new_s0_end)
        struct.pack_into("<Q", hdr, 0x208, s0_off + new_s0_sz)
        s0_sz = new_s0_sz
        raw_nca = raw_nca[:s0_off] + bytearray(s0_sz)
    else:
        # keep original s0_sz
        pass

    dec_sec0 = bytearray(s0_sz)
    dec_sec0[h_off : h_off + len(new_ht)] = new_ht
    dec_sec0[pfs_off : pfs_off + len(new_pfs0)] = new_pfs0

    fsh[0x08:0x28] = hashlib.sha256(new_ht).digest()
    struct.pack_into("<Q", fsh, 0x38, len(new_ht))
    struct.pack_into("<Q", fsh, 0x48, len(new_pfs0))
    hdr[0x400:0x600] = fsh
    hdr[0x280:0x2A0] = hashlib.sha256(fsh).digest()

    raw_nca[s0_off : s0_off + s0_sz] = aes_ctr_crypt(bytes(dec_sec0), sec0_key, ctr_upper, s0_off)
    return raw_nca


def process_update_nsp(
    nsp_path: str,
    keys: dict[str, bytes],
    patch_program: bool,
    score_step: int,
    work_dir: str,
) -> tuple[list[tuple[str, str, int, bytes]], dict[str, int]]:
    """
    Process v458752 Update NSP -> returns list of (nca_name, file_path, size, prefix_sha256_0x200)
    for Program, Control, Manual, and rebuilt CNMT (skipping DeltaFragments).
    """
    os.makedirs(work_dir, exist_ok=True)
    ents = read_nsp_entries(nsp_path)
    titlekeys: dict[bytes, bytes] = {}
    with open(nsp_path, "rb") as f:
        for name, off, sz in ents:
            if name.endswith(".tik"):
                f.seek(off)
                rid, tk = decrypt_ticket_titlekey(f.read(sz), keys)
                titlekeys[rid] = tk

    id_remap: dict[bytes, tuple[bytes, bytes, int]] = {}  # old_id -> (new_id, new_sha, new_sz)
    out_ncas: list[tuple[str, str, int, bytes]] = []
    cnmt_entry = None
    labels: dict[str, int] = {}

    with open(nsp_path, "rb") as f:
        for name, off, sz in ents:
            if not name.endswith(".nca"):
                continue
            f.seek(off)
            enc_hdr = f.read(0xC00)
            hdr = bytearray(nca_xts_crypt(enc_hdr, keys["header_key"], encrypt=False))
            ctype = hdr[0x205]
            if ctype == 4:
                # Skip DeltaFragment Data NCAs
                continue
            if ctype == 1:
                cnmt_entry = (name, off, sz)
                continue

            old_id = bytes.fromhex(name.split(".")[0])
            f.seek(off)
            raw = bytearray(f.read(sz))

            sec0_key = get_nca_section0_key(bytes(hdr), keys, titlekeys)
            strip_rights_id_in_hdr(hdr, keys, titlekeys)
            hdr[0x204] = 0  # match source XCI's dist=0 convention (clean eShop-in-XCI)

            if ctype == 0 and patch_program:
                print(f"Patching Update Program NCA {name} ({sz:,} bytes)...")
                s0_start, s0_end = struct.unpack_from("<II", hdr, 0x240)
                s0_off, s0_sz = s0_start * 0x200, (s0_end - s0_start) * 0x200
                fsh = hdr[0x400:0x600]
                ctr_upper = struct.unpack_from("<Q", fsh, 0x140)[0]
                _, _, _, _, pfs_off, pfs_sz = struct.unpack_from("<IIQQQQ", fsh, 0x28)
                dec_sec0 = aes_ctr_crypt(bytes(raw[s0_off : s0_off + s0_sz]), sec0_key, ctr_upper, s0_off)
                exefs_files = parse_pfs0(dec_sec0[pfs_off : pfs_off + pfs_sz])
                new_exefs = []
                for fn, fdata in exefs_files:
                    if fn == "main":
                        fdata, labels = patch_main_nso(fdata, score_step=score_step)
                    new_exefs.append((fn, fdata))
                new_pfs0 = build_pfs0(new_exefs, align=0x20)
                sec0_at_end = (s0_off + s0_sz) == len(raw)
                raw = rebuild_pfs0_nca_section0(raw, hdr, sec0_key, new_pfs0, sec0_at_end=sec0_at_end)

            raw[:0xC00] = nca_xts_crypt(bytes(hdr), keys["header_key"], encrypt=True)
            new_sha = hashlib.sha256(raw).digest()
            new_id = new_sha[:16]
            new_name = f"{new_id.hex()}.nca"
            out_path = os.path.join(work_dir, new_name)
            with open(out_path, "wb") as wf:
                wf.write(raw)
            id_remap[old_id] = (new_id, new_sha, len(raw))
            out_ncas.append((new_name, out_path, len(raw), hashlib.sha256(raw[:0x200]).digest()))
            print(f"  Update NCA {name} -> {new_name} ({len(raw):,} bytes)")

        # Rebuild Update CNMT NCA with updated Program/Control/Manual hashes & sizes
        assert cnmt_entry is not None
        cname, coff, csz = cnmt_entry
        f.seek(coff)
        craw = bytearray(f.read(csz))
        chdr = bytearray(nca_xts_crypt(bytes(craw[:0xC00]), keys["header_key"], encrypt=False))
        ckey = get_nca_section0_key(bytes(chdr), keys, titlekeys)
        strip_rights_id_in_hdr(chdr, keys, titlekeys)
        chdr[0x204] = 0

        s0_start, s0_end = struct.unpack_from("<II", chdr, 0x240)
        s0_off, s0_sz = s0_start * 0x200, (s0_end - s0_start) * 0x200
        cfsh = chdr[0x400:0x600]
        c_ctr_upper = struct.unpack_from("<Q", cfsh, 0x140)[0]
        _, _, _, _, c_pfs_off, c_pfs_sz = struct.unpack_from("<IIQQQQ", cfsh, 0x28)
        c_dec = aes_ctr_crypt(bytes(craw[s0_off : s0_off + s0_sz]), ckey, c_ctr_upper, s0_off)
        c_files = []
        for fn, fdata in parse_pfs0(c_dec[c_pfs_off : c_pfs_off + c_pfs_sz]):
            if fn.endswith(".cnmt"):
                cb = bytearray(fdata)
                ehs, ccnt = struct.unpack_from("<HH", cb, 0x0E)
                eo0 = 0x20 + ehs
                for i in range(ccnt):
                    eo = eo0 + i * 0x38
                    old_cid = bytes(cb[eo + 0x20 : eo + 0x30])
                    if old_cid in id_remap:
                        nid, nsha, nsz = id_remap[old_cid]
                        cb[eo : eo + 0x20] = nsha
                        cb[eo + 0x20 : eo + 0x30] = nid
                        cb[eo + 0x30 : eo + 0x36] = nsz.to_bytes(6, "little")
                fdata = bytes(cb)
            c_files.append((fn, fdata))
        new_cpfs0 = build_pfs0(c_files, align=0x20)
        craw = rebuild_pfs0_nca_section0(craw, chdr, ckey, new_cpfs0, sec0_at_end=True)
        craw[:0xC00] = nca_xts_crypt(bytes(craw[:0xC00]) if False else bytes(chdr), keys["header_key"], encrypt=True)
        c_sha = hashlib.sha256(craw).digest()
        c_new_name = f"{c_sha[:16].hex()}.cnmt.nca"
        c_out_path = os.path.join(work_dir, c_new_name)
        with open(c_out_path, "wb") as wf:
            wf.write(craw)
        out_ncas.append((c_new_name, c_out_path, len(craw), hashlib.sha256(craw[:0x200]).digest()))
        print(f"  Update CNMT {cname} -> {c_new_name} ({len(craw):,} bytes)")

    return out_ncas, labels


def build_hfs0_header(entries: list[tuple[str, int, int, bytes]], align: int = 0x200) -> bytes:
    """entries: list of (name, data_size, hash_size, sha256_prefix)"""
    str_tab = bytearray()
    str_offs = []
    for name, _, _, _ in entries:
        str_offs.append(len(str_tab))
        str_tab += name.encode("utf-8") + b"\x00"
    raw_sz = 16 + len(entries) * 0x40 + len(str_tab)
    pad = (align - (raw_sz % align)) % align
    str_tab += b"\x00" * pad

    ent_buf = bytearray()
    cur = 0
    for (_, sz, hsz, sha), so in zip(entries, str_offs):
        ent_buf += struct.pack("<QQII8s32s", cur, sz, so, hsz, b"\x00" * 8, sha)
        cur += sz
    return struct.pack("<4sIII", b"HFS0", len(entries), len(str_tab), 0) + bytes(ent_buf) + bytes(str_tab)


def write_streaming_super_xci(
    out_xci: str,
    src_xci: str,
    keep_xci_ncas: list[tuple[str, int, int, bytes]],
    upd_ncas: list[tuple[str, str, int, bytes]],
) -> None:
    """Stream Base+DLC NCAs from src_xci and patched Update NCAs from disk into out_xci."""
    # Order: Base NCAs, Update NCAs, DLC NCAs
    sec_entries = []
    sources = []  # ("xci", off, sz) or ("file", path, sz)
    for name, off, sz, psha in keep_xci_ncas:
        sec_entries.append((name, sz, min(0x200, sz), psha))
        sources.append(("xci", off, sz))
    for name, path, sz, psha in upd_ncas:
        sec_entries.append((name, sz, min(0x200, sz), psha))
        sources.append(("file", path, sz))

    sec_hdr = build_hfs0_header(sec_entries, align=0x200)
    sec_total = len(sec_hdr) + sum(e[1] for e in sec_entries)

    empty_hfs0 = struct.pack("<4sIII", b"HFS0", 0, 0x1F0, 0) + b"\x00" * 0x1F0
    empty_sha = hashlib.sha256(empty_hfs0).digest()
    sec_hdr_sha = hashlib.sha256(sec_hdr).digest()

    root_entries = [
        ("update", len(empty_hfs0), len(empty_hfs0), empty_sha),
        ("normal", len(empty_hfs0), len(empty_hfs0), empty_sha),
        ("secure", sec_total, len(sec_hdr), sec_hdr_sha),
    ]
    root_hdr = build_hfs0_header(root_entries, align=0x200)
    root_off = 0xF000
    sec_off = root_off + len(root_hdr) + len(empty_hfs0) * 2
    total_sz = sec_off + sec_total
    # Pad total_sz to 0x200 boundary
    tail_pad = (0x200 - (total_sz % 0x200)) % 0x200
    total_sz += tail_pad

    # Copy XCI header template from src_xci and update fields
    with open(src_xci, "rb") as sf:
        xci_hdr = bytearray(sf.read(0x200))
    # Cart size byte: 0xF8 = 8GB (>4GB), 0xF0 = 4GB
    xci_hdr[0x10D] = 0xF8 if total_sz > 0xE8000000 else 0xF0
    struct.pack_into("<I", xci_hdr, 0x104, sec_off // 0x200)
    struct.pack_into("<I", xci_hdr, 0x118, (total_sz // 0x200) - 1)
    struct.pack_into("<QQ", xci_hdr, 0x130, root_off, len(root_hdr))
    xci_hdr[0x140:0x160] = hashlib.sha256(root_hdr).digest()

    os.makedirs(os.path.dirname(os.path.abspath(out_xci)), exist_ok=True)
    CHUNK = 8 * 1024 * 1024
    with open(src_xci, "rb") as sf, open(out_xci, "wb") as out:
        out.write(xci_hdr)
        out.write(b"\x00" * (root_off - 0x200))
        out.write(root_hdr)
        out.write(empty_hfs0)
        out.write(empty_hfs0)
        out.write(sec_hdr)
        for kind, loc, sz in sources:
            if kind == "xci":
                sf.seek(loc)
                rem = sz
                while rem > 0:
                    buf = sf.read(min(CHUNK, rem))
                    out.write(buf)
                    rem -= len(buf)
            else:
                with open(loc, "rb") as uf:
                    rem = sz
                    while rem > 0:
                        buf = uf.read(min(CHUNK, rem))
                        out.write(buf)
                        rem -= len(buf)
        if tail_pad:
            out.write(b"\x00" * tail_pad)

    assert os.path.getsize(out_xci) == total_sz
    print(f"Wrote SuperXCI: {out_xci} ({total_sz / 1048576:.2f} MiB)")


def verify_super_xci(xci_path: str, keys: dict[str, bytes], patched: bool, labels: dict[str, int]) -> None:
    import capstone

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
        assert sec_off == sec_start

        f.seek(sec_off)
        _, snf, sss, _ = struct.unpack("<4sIII", f.read(16))
        sh_rest = f.read(snf * 0x40 + sss)
        sec_db = sec_off + 16 + snf * 0x40 + sss

        nca_map: dict[bytes, tuple[bytes, int, int]] = {}
        cnmt_list = []
        upd_verified = False
        base_verified = False
        dlc_verified = False
        CHUNK = 8 * 1024 * 1024

        for i in range(snf):
            o, sz, so, hs, _, sha = struct.unpack_from("<QQII8s32s", sh_rest, i * 0x40)
            name = sh_rest[snf * 0x40 + so :].split(b"\x00", 1)[0].decode()
            f.seek(sec_db + o)
            prefix = f.read(hs)
            assert hashlib.sha256(prefix).digest() == sha, f"HFS0 prefix hash mismatch: {name}"

            # Streaming SHA-256 over full NCA
            h = hashlib.sha256()
            f.seek(sec_db + o)
            enc_hdr = f.read(0xC00)
            h.update(enc_hdr)
            rem = sz - 0xC00
            while rem > 0:
                buf = f.read(min(CHUNK, rem))
                h.update(buf)
                rem -= len(buf)
            full_sha = h.digest()
            nca_id = bytes.fromhex(name.split(".")[0])
            assert full_sha[:16] == nca_id, f"NCA ID mismatch: {name}"

            nca_hdr = nca_xts_crypt(enc_hdr, keys["header_key"], encrypt=False)
            assert nca_hdr[0x200:0x204] == b"NCA3"
            assert not any(nca_hdr[0x230:0x240]), f"rights_id not stripped in {name}!"
            ctype = nca_hdr[0x205]
            tid = struct.unpack_from("<Q", nca_hdr, 0x210)[0]
            nca_map[nca_id] = (full_sha, sz, ctype)

            if ctype == 1:
                f.seek(sec_db + o)
                cnmt_list.append((name, f.read(sz), nca_hdr))
            elif ctype == 5 and tid == 0x0100EC9010259001:
                print(f"  [OK] DLC PublicData NCA verified ({name}, tid={tid:016x}, {sz:,} bytes)")
                dlc_verified = True
            elif ctype == 0:
                dec_key = get_nca_section0_key(nca_hdr, keys, {})
                s_start, s_end = struct.unpack_from("<II", nca_hdr, 0x240)
                s_off, s_sz = s_start * 0x200, (s_end - s_start) * 0x200
                fsh = nca_hdr[0x400:0x600]
                assert hashlib.sha256(fsh).digest() == nca_hdr[0x280:0x2A0]
                ctr_upper = struct.unpack_from("<Q", fsh, 0x140)[0]
                blk_sz, _, h_off, h_sz, pfs_off, pfs_sz = struct.unpack_from("<IIQQQQ", fsh, 0x28)
                f.seek(sec_db + o + s_off)
                dec_sec0 = aes_ctr_crypt(f.read(s_sz), dec_key, ctr_upper, s_off)
                assert hashlib.sha256(dec_sec0[h_off : h_off + h_sz]).digest() == fsh[0x08:0x28]
                pfs_bytes = dec_sec0[pfs_off : pfs_off + pfs_sz]
                assert build_pfs0_hash_table(pfs_bytes, blk_sz) == dec_sec0[h_off : h_off + h_sz]
                exefs = dict(parse_pfs0(pfs_bytes))
                nso = exefs["main"]
                bid = nso[0x40:0x60].hex().upper()
                flags = struct.unpack_from("<I", nso, 0x0C)[0]
                t_foff, _, t_msz = struct.unpack_from("<III", nso, 0x10)
                t_csz = struct.unpack_from("<I", nso, 0x60)[0]
                text_u = (
                    lz4.block.decompress(nso[t_foff : t_foff + t_csz], uncompressed_size=t_msz)
                    if (flags & 1)
                    else nso[t_foff : t_foff + t_csz]
                )
                assert hashlib.sha256(text_u).digest() == nso[0xA0:0xC0]

                if bid == UPD_BUILD_ID:
                    if patched:
                        bss_sz = struct.unpack_from("<I", nso, 0x3C)[0]
                        assert bss_sz == ORIG_BSS_SZ + BSS_EXT_SZ
                        md = capstone.Cs(capstone.CS_ARCH_ARM64, capstone.CS_MODE_ARM)
                        for lbl, s, e in [
                            ("Hook 1: on_activate", HOOK_ON_ACTIVATE, HOOK_ON_ACTIVATE + 4),
                            ("Hook 2: GameState.update", HOOK_GAMESTATE_UPDATE, HOOK_GAMESTATE_UPDATE + 4),
                            ("Hook 3: spawn_pickup (weapon)", HOOK_SPAWN_PICKUP, HOOK_SPAWN_PICKUP + 4),
                            ("Hook 4: crate drop (Bonus TV)", HOOK_CRATE_DROP, HOOK_CRATE_DROP + 4),
                            ("Hook 5: spawn_npc (enemies)", HOOK_SPAWN_NPC, HOOK_SPAWN_NPC + 4),
                            ("Hook 6: life_sub (elite bounty)", HOOK_ELITE_BOUNTY, HOOK_ELITE_BOUNTY + 4),
                            ("Hook 7: combo_validate (star)", HOOK_COMBO_REWARD, HOOK_COMBO_REWARD + 4),
                            ("Inline 6a: CampaignAllStages", HOOK_ARCADE_UNLOCK, HOOK_ARCADE_UNLOCK + 8),
                            ("Inline 6b: StoryStageFinished", HOOK_STORY_UNLOCK, HOOK_STORY_UNLOCK + 8),
                            ("Inline 10a: Char unlock", HOOK_CHAR_UNLOCK, HOOK_CHAR_UNLOCK + 8),
                            ("Inline 10b: StoryLock=false", HOOK_STORY_LOCK, HOOK_STORY_LOCK + 8),
                            ("Hook 8: Enemy HP scaling", HOOK_SCALE_MAXLIFE, HOOK_SCALE_MAXLIFE + 4),
                            ("Hook 9a: Non-player dmg bypass", HOOK_SCALE_DMG_SKIP, HOOK_SCALE_DMG_SKIP + 4),
                            ("Hook 9b: Enemy dmg scaling", HOOK_SCALE_DMG, HOOK_SCALE_DMG + 4),
                            ("Hook 11: Keep Arcade perks", HOOK_PRESERVE_BONUS, HOOK_PRESERVE_BONUS + 4),
                        ]:
                            ins_str = "; ".join(f"{ins.mnemonic} {ins.op_str}" for ins in md.disasm(text_u[s:e], s))
                            print(f"  [OK] {lbl:32s} @ {s:#010x}: {ins_str}")
                        # Verify zero invalid instructions in entire cave
                        cave_u = text_u[CAVE_BASE:]
                        dis = list(md.disasm(cave_u, CAVE_BASE))
                        assert len(dis) * 4 == len(cave_u), f"Invalid ARM64 insn in cave ({len(dis)*4} != {len(cave_u)})"
                        print(f"  [OK] Entire ARM64 cave decoded cleanly: {len(dis)} instructions ({len(cave_u)} bytes)")
                    else:
                        print(f"  [OK] Clean v458752 Update Program NCA verified ({name}, BuildID={bid[:16]}...)")
                    upd_verified = True
                else:
                    print(f"  [OK] Base Program NCA verified untouched ({name}, BuildID={bid[:16]}...)")
                    base_verified = True

        assert upd_verified and base_verified and dlc_verified and len(cnmt_list) == 3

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
                    ctid, cver = struct.unpack_from("<QI", cnmt, 0)
                    ehs, ccnt = struct.unpack_from("<HH", cnmt, 0x0E)
                    eo0 = 0x20 + ehs
                    verified_cnt = 0
                    skipped_deltas = 0
                    for i in range(ccnt):
                        eo = eo0 + i * 0x38
                        c_sha = cnmt[eo : eo + 0x20]
                        c_id = cnmt[eo + 0x20 : eo + 0x30]
                        c_sz = int.from_bytes(cnmt[eo + 0x30 : eo + 0x36], "little")
                        c_type = cnmt[eo + 0x36]
                        if c_type == 6 and c_id not in nca_map:
                            skipped_deltas += 1
                            continue
                        assert c_id in nca_map, f"CNMT {fn} missing NCA {c_id.hex()} (type={c_type})"
                        assert nca_map[c_id][0] == c_sha and nca_map[c_id][1] == c_sz
                        verified_cnt += 1
                    extra = f" ({skipped_deltas} unused DeltaFragments omitted)" if skipped_deltas else ""
                    print(f"  [OK] CNMT {fn} (ver={cver}): all {verified_cnt} content NCA hashes & sizes match{extra}")

    print("[VERIFY] SuperXCI PASSED all cryptographic, container, and ARM64 checks!")


def main():
    here = os.path.dirname(os.path.abspath(__file__))
    ap = argparse.ArgumentParser()
    ap.add_argument("--src-xci", default=os.path.join(here, "original", "SoR4_Base_v107_DLC.xci"))
    ap.add_argument("--update-nsp", default=os.path.join(here, "original", "SoR4_Update_v458752.nsp"))
    ap.add_argument("--keys", default=os.path.expanduser("~/.switch/prod.keys"))
    ap.add_argument("--score-step", type=int, default=DEFAULT_SCORE_STEP)
    ap.add_argument("--clean-only", action="store_true", help="Merge Base+DLC+v458752 without mod patches")
    ap.add_argument("--out", default=None)
    args = ap.parse_args()

    version = open(os.path.join(here, "VERSION"), "r", encoding="utf-8").read().strip()
    if args.out:
        out_xci = args.out
    elif args.clean_only:
        out_xci = os.path.join(here, "release", "StreetsOfRage4_Switch_v458752_DLC_clean.xci")
    else:
        out_xci = os.path.join(here, "release", f"StreetsOfRage4_Switch_v458752_DLC_mod{version}.xci")

    keys = load_prod_keys(args.keys)

    # Identify Base (0100ec9010258000 v0) and DLC (0100ec9010259001) NCAs in source XCI.
    # Skip old v327680 update NCAs, and normalize any in-place-stripped Base/DLC NCAs so
    # every NCA filename and CNMT record in the output SuperXCI has a 100% valid SHA-256.
    xci_ents = read_xci_secure_entries(args.src_xci)
    old_upd_ids = {
        "b1765a7bf7a4fde2e5f00ec452e17075.nca",
        "d0e76f513f7eae3e0d7e8d72da489083.nca",
        "b8115e75fb3e1d4fb93fecce50d1eb3a.nca",
        "897e0c594daac045d123ee6f7a5c04b0.cnmt.nca",
    }
    work_ncas = os.path.join(here, "work", "upd_ncas")
    os.makedirs(work_ncas, exist_ok=True)

    keep_xci_ncas = []
    fixed_cnmts = []
    xci_id_remap: dict[bytes, tuple[bytes, bytes, int]] = {}
    xci_cnmt_ents = []
    CHUNK = 8 * 1024 * 1024

    with open(args.src_xci, "rb") as sf:
        for name, off, sz in xci_ents:
            if name in old_upd_ids:
                print(f"  Dropping old v1.0.7 update NCA: {name}")
                continue
            if name.endswith(".cnmt.nca"):
                xci_cnmt_ents.append((name, off, sz))
                continue
            sf.seek(off)
            h = hashlib.sha256()
            prefix = sf.read(min(0x200, sz))
            psha = hashlib.sha256(prefix).digest()
            h.update(prefix)
            rem = sz - len(prefix)
            while rem > 0:
                buf = sf.read(min(CHUNK, rem))
                h.update(buf)
                rem -= len(buf)
            full_sha = h.digest()
            old_id = bytes.fromhex(name.split(".")[0])
            new_id = full_sha[:16]
            new_name = f"{new_id.hex()}.nca"
            if new_id != old_id:
                xci_id_remap[old_id] = (new_id, full_sha, sz)
                print(f"  Normalizing Base/DLC NCA {name} -> {new_name} ({sz:,} bytes)")
            else:
                print(f"  Keeping Base/DLC NCA: {name} ({sz:,} bytes)")
            keep_xci_ncas.append((new_name, off, sz, psha))

        # Rebuild Base & DLC CNMT NCAs if any of their content NCAs were normalized
        for cname, coff, csz in xci_cnmt_ents:
            sf.seek(coff)
            craw = bytearray(sf.read(csz))
            chdr = bytearray(nca_xts_crypt(bytes(craw[:0xC00]), keys["header_key"], encrypt=False))
            ckey = get_nca_section0_key(bytes(chdr), keys, {})
            s0_start, s0_end = struct.unpack_from("<II", chdr, 0x240)
            s0_off, s0_sz = s0_start * 0x200, (s0_end - s0_start) * 0x200
            cfsh = chdr[0x400:0x600]
            c_ctr_upper = struct.unpack_from("<Q", cfsh, 0x140)[0]
            _, _, _, _, c_pfs_off, c_pfs_sz = struct.unpack_from("<IIQQQQ", cfsh, 0x28)
            c_dec = aes_ctr_crypt(bytes(craw[s0_off : s0_off + s0_sz]), ckey, c_ctr_upper, s0_off)
            changed = False
            c_files = []
            for fn, fdata in parse_pfs0(c_dec[c_pfs_off : c_pfs_off + c_pfs_sz]):
                if fn.endswith(".cnmt"):
                    cb = bytearray(fdata)
                    ehs, ccnt = struct.unpack_from("<HH", cb, 0x0E)
                    eo0 = 0x20 + ehs
                    for i in range(ccnt):
                        eo = eo0 + i * 0x38
                        old_cid = bytes(cb[eo + 0x20 : eo + 0x30])
                        if old_cid in xci_id_remap:
                            nid, nsha, nsz = xci_id_remap[old_cid]
                            cb[eo : eo + 0x20] = nsha
                            cb[eo + 0x20 : eo + 0x30] = nid
                            cb[eo + 0x30 : eo + 0x36] = nsz.to_bytes(6, "little")
                            changed = True
                    fdata = bytes(cb)
                c_files.append((fn, fdata))
            if changed:
                new_cpfs0 = build_pfs0(c_files, align=0x20)
                craw = rebuild_pfs0_nca_section0(craw, chdr, ckey, new_cpfs0, sec0_at_end=True)
                craw[:0xC00] = nca_xts_crypt(bytes(chdr), keys["header_key"], encrypt=True)
                c_sha = hashlib.sha256(craw).digest()
                c_new_name = f"{c_sha[:16].hex()}.cnmt.nca"
                c_out_path = os.path.join(work_ncas, c_new_name)
                with open(c_out_path, "wb") as wf:
                    wf.write(craw)
                fixed_cnmts.append((c_new_name, c_out_path, len(craw), hashlib.sha256(craw[:0x200]).digest()))
                print(f"  Normalized CNMT {cname} -> {c_new_name} ({len(craw):,} bytes)")
            else:
                keep_xci_ncas.append((cname, coff, csz, hashlib.sha256(craw[:0x200]).digest()))

    upd_ncas, labels = process_update_nsp(
        args.update_nsp,
        keys,
        patch_program=not args.clean_only,
        score_step=args.score_step,
        work_dir=work_ncas,
    )

    write_streaming_super_xci(out_xci, args.src_xci, keep_xci_ncas, fixed_cnmts + upd_ncas)
    verify_super_xci(out_xci, keys, patched=not args.clean_only, labels=labels)


if __name__ == "__main__":
    main()
