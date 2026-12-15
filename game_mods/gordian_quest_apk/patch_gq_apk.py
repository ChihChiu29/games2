#!/usr/bin/env python3
"""Patch Gordian Quest Android APK (v1.0.1 b72, Unity IL2CPP v31 ARM64):
  1. 5x Gold (GameData::AddItem(3) when ItemId == 1, positive gains only, int32-clamped)
  2. 3x Campaign Renown (GameTables::GetCampaignRenownMultiplier)
  3. +1 Extra Card Draw per turn (UnitCardsData::DrawToMaxHand; player heroes only)
  4. Consumables Not Consumed on Use (UnitItemsData::GQ_ItemEffect_OnConsumableUse)
  5. Free Camp Card Draws & +10 Supply Capacity (CampView::ButtonEvent_Draw,
     CampView::GetNextRefreshCost, UnitStatsData::get_SupplyCapacity)
  6. Free Skill Grid Fate Rerolls & +5 Fate Capacity (UpgradeSkillGridModal::PayRerollFateCost,
     UnitStatsData::get_FateCapacity)
  7. Disable Tutorial Popups (TutorialListener::WillTriggerFlag, TutorialController::ShowPopup,
     TutorialManager::ShowOneOff / ShowStartingTutorial / ShowMapTutorial / ShowBattleTutorial /
     ShowCampTutorial / ShowHeroSelectTutorial)

Uses streaming 4 MB I/O (low RAM, never loads the 1.4 GB APK into memory),
aligns with official `zipalign -p -f 4`, signs with official `apksigner` (v1/v2/v3),
and verifies alignment, signature, and read-back patched ARM64 instructions.

Usage:
    python3 patch_gq_apk.py [--gold-mult 5] [--renown-mult 3] [--extra-draw 1]
                            [--extra-supply 10] [--extra-fate 5]
"""
import argparse
import hashlib
import os
import shutil
import struct
import subprocess
import tempfile
import zipfile

DIR = os.path.dirname(os.path.abspath(__file__))
SRC_APK = os.path.join(DIR, "Gordian-Quest-v1-0-1-b72-patched.apk")
OUT_DIR = os.path.join(DIR, "release")
KEY_DIR = "/home/chih/Workspace/git/games2/game_mods/common"

BUILD_TOOLS = "/home/chih/Android/Sdk/build-tools/36.1.0"
JAVA_HOME = "/home/chih/Tools/android-studio/jbr"

LIB_IL2CPP = "lib/arm64-v8a/libil2cpp.so"
LIB_PDALIFE = "lib/arm64-v8a/libPDALIFE.so"
STRIP_ASSETS = {"assets/PDALIFE.conf", "assets/PDALIFE.bin"}
BUF_SIZE = 4 * 1024 * 1024

# ARM64 constants
INSN_NOP = 0xD503201F
INSN_RET = 0xD65F03C0

# Code cave inside dead body of TutorialManager::ShowHeroSelectTutorial (0x01d22c24 -> ret)
# Verified: 0 relocs and 0 external B/BL instructions target 0x01d22c28..0x01d22cd0 (168 bytes)
CAVE_START = 0x01D22C28
CAVE_END = 0x01D22CD0


def _java_env():
    env = os.environ.copy()
    env["JAVA_HOME"] = JAVA_HOME
    env["PATH"] = f"{JAVA_HOME}/bin:{env.get('PATH', '')}"
    return env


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


# --- ARM64 encoders ---
def asm_b(pc: int, target: int) -> int:
    diff = target - pc
    assert diff % 4 == 0 and -(1 << 27) <= diff < (1 << 27), f"B out of range: {pc:#x} -> {target:#x}"
    return 0x14000000 | ((diff >> 2) & 0x03FFFFFF)


def asm_cbz_x(pc: int, target: int, rt: int) -> int:
    diff = target - pc
    assert diff % 4 == 0 and -(1 << 20) <= diff < (1 << 20)
    return 0xB4000000 | (((diff >> 2) & 0x7FFFF) << 5) | (rt & 0x1F)


def asm_b_cond(pc: int, target: int, cond: int) -> int:
    diff = target - pc
    assert diff % 4 == 0 and -(1 << 20) <= diff < (1 << 20)
    return 0x54000000 | (((diff >> 2) & 0x7FFFF) << 5) | (cond & 0xF)


def asm_adrp(pc: int, target_page: int, rd: int) -> int:
    assert (target_page & 0xFFF) == 0
    delta_pages = (target_page - (pc & ~0xFFF)) >> 12
    assert -(1 << 20) <= delta_pages < (1 << 20), f"ADRP out of range: {pc:#x} -> {target_page:#x}"
    imm = delta_pages & 0x1FFFFF
    immlo = imm & 0x3
    immhi = (imm >> 2) & 0x7FFFF
    return 0x90000000 | (immlo << 29) | (immhi << 5) | (rd & 0x1F)


def asm_movz_w(rd: int, imm16: int) -> int:
    assert 0 <= imm16 <= 0xFFFF
    return 0x52800000 | (imm16 << 5) | (rd & 0x1F)


def asm_add_w_imm(rd: int, rn: int, imm12: int) -> int:
    assert 0 <= imm12 <= 0xFFF
    return 0x11000000 | (imm12 << 10) | ((rn & 0x1F) << 5) | (rd & 0x1F)


def asm_ldr_w_uoff(rt: int, rn: int, byte_off: int) -> int:
    assert byte_off % 4 == 0 and 0 <= byte_off < 16384
    return 0xB9400000 | ((byte_off >> 2) << 10) | ((rn & 0x1F) << 5) | (rt & 0x1F)


def asm_str_w_uoff(rt: int, rn: int, byte_off: int) -> int:
    assert byte_off % 4 == 0 and 0 <= byte_off < 16384
    return 0xB9000000 | ((byte_off >> 2) << 10) | ((rn & 0x1F) << 5) | (rt & 0x1F)


def asm_cmp_w_imm(rn: int, imm12: int) -> int:
    assert 0 <= imm12 <= 0xFFF
    return 0x7100001F | (imm12 << 10) | ((rn & 0x1F) << 5)


def parse_elf64_segs(buf: bytearray):
    assert buf[:4] == b"\x7fELF" and buf[4] == 2
    e_phoff = struct.unpack_from("<Q", buf, 32)[0]
    e_phentsize, e_phnum = struct.unpack_from("<HH", buf, 54)
    segs = []
    for i in range(e_phnum):
        p_type, p_flags, p_off, p_va, _, p_filesz, p_memsz, _ = struct.unpack_from(
            "<IIQQQQQQ", buf, e_phoff + i * e_phentsize
        )
        if p_type == 1:
            segs.append((p_va, p_off, p_filesz, p_memsz, p_flags))
    return segs


def va_to_off(segs, va: int) -> int:
    for p_va, p_off, p_filesz, _, _ in segs:
        if p_va <= va < p_va + p_filesz:
            return p_off + (va - p_va)
    raise ValueError(f"VA {va:#x} not in any PT_LOAD segment")


def patch_libil2cpp(src_path: str, dst_path: str, args) -> dict:
    with open(src_path, "rb") as f:
        buf = bytearray(f.read())
    segs = parse_elf64_segs(buf)

    def read_u32(va: int) -> int:
        return struct.unpack_from("<I", buf, va_to_off(segs, va))[0]

    def write_u32(va: int, word: int, expected: int = None):
        off = va_to_off(segs, va)
        if expected is not None:
            actual = struct.unpack_from("<I", buf, off)[0]
            assert actual == expected, f"Opcode mismatch at {va:#x}: got {actual:#010x}, expected {expected:#010x}"
        struct.pack_into("<I", buf, off, word)

    cave_pc = CAVE_START
    helpers = {}

    def emit(word: int):
        nonlocal cave_pc
        assert cave_pc + 4 <= CAVE_END, f"Code cave overflow at {cave_pc:#x} (limit {CAVE_END:#x})"
        write_u32(cave_pc, word)
        cave_pc += 4

    # ------------------------------------------------------------------
    # 7. Disable Tutorial Popups (first, because ShowHeroSelectTutorial hosts our cave)
    # ------------------------------------------------------------------
    # TutorialListener::WillTriggerFlag(1): still sets flag=1, returns false (0)
    write_u32(0x01D210B8, asm_movz_w(0, 0), expected=0x1A9F17E0)
    # TutorialController::ShowPopup(1) -> ret
    write_u32(0x01DCF6A4, INSN_RET, expected=0xF81F0FFE)
    # TutorialManager::ShowOneOff / ShowStartingTutorial / ShowMap / ShowBattle / ShowCamp / ShowHeroSelect -> ret
    write_u32(0x01D22598, INSN_RET, expected=0xF81E0FFE)
    write_u32(0x01D22698, INSN_RET, expected=0xA9BE57FE)
    write_u32(0x01D229DC, INSN_RET, expected=0xA9BE57FE)
    write_u32(0x01D22ABC, INSN_RET, expected=0xA9BE57FE)
    write_u32(0x01D22B70, INSN_RET, expected=0xA9BE57FE)
    write_u32(0x01D22C24, INSN_RET, expected=0xA9BE57FE)
    print("  [7] Tutorials disabled (WillTriggerFlag=false, ShowPopup & 6 TutorialManager::Show* -> ret)")

    # ------------------------------------------------------------------
    # 1. Gold Multiplier (GameData::AddItem(3) @ 0x0250da10)
    # ------------------------------------------------------------------
    if args.gold_mult > 1:
        h_gold = cave_pc
        helpers["helper_gold_mult"] = h_gold
        done_pc = h_gold + 13 * 4
        emit(asm_cbz_x(cave_pc, done_pc, 19))         # cbz x19, done
        emit(asm_ldr_w_uoff(8, 19, 0x24))             # ldr w8, [x19, #0x24] (itemId)
        emit(asm_cmp_w_imm(8, 1))                     # cmp w8, #1 (ItemId.Gold)
        emit(asm_b_cond(cave_pc, done_pc, 1))         # b.ne done
        emit(asm_ldr_w_uoff(8, 19, 0x70))             # ldr w8, [x19, #0x70] (stackSize)
        emit(asm_cmp_w_imm(8, 0))                     # cmp w8, #0
        emit(asm_b_cond(cave_pc, done_pc, 13))        # b.le done
        emit(asm_movz_w(9, args.gold_mult))           # mov w9, #gold_mult
        emit(0x9B297D09)                              # smull x9, w8, w9
        emit(0xB2407BEA)                              # mov x10, #0x7fffffff (orr x10, xzr, #0x7fffffff)
        emit(0xEB0A013F)                              # cmp x9, x10
        emit(0x9A89C149)                              # csel x9, x10, x9, gt
        emit(asm_str_w_uoff(9, 19, 0x70))             # str w9, [x19, #0x70]
        assert cave_pc == done_pc
        emit(asm_adrp(cave_pc, 0x04705000, 8))        # displaced adrp x8, #0x4705000
        emit(asm_b(cave_pc, 0x0250DA14))              # b 0x0250da14
        write_u32(0x0250DA10, asm_b(0x0250DA10, h_gold), expected=0x90010FC8)
        print(f"  [1] GameData::AddItem(3): {args.gold_mult}x Gold (ItemId==1, positive gains, clamped)")

    # ------------------------------------------------------------------
    # 2. Campaign Renown Multiplier (GameTables::GetCampaignRenownMultiplier @ 0x02512eb8)
    # ------------------------------------------------------------------
    if args.renown_mult > 1:
        h_renown = cave_pc
        helpers["helper_renown_mult"] = h_renown
        emit(asm_movz_w(8, args.renown_mult))         # mov w8, #renown_mult
        emit(0x1E220101)                              # scvtf s1, w8
        emit(0x1E210800)                              # fmul s0, s0, s1
        emit(0xF94007FE)                              # displaced ldr x30, [sp, #8]
        emit(asm_b(cave_pc, 0x02512EBC))              # b 0x02512ebc
        write_u32(0x02512EB8, asm_b(0x02512EB8, h_renown), expected=0xF94007FE)
        print(f"  [2] GameTables::GetCampaignRenownMultiplier: {args.renown_mult}x Campaign Renown")

    # ------------------------------------------------------------------
    # 3. Extra Card Draw per Turn (UnitCardsData::DrawToMaxHand @ 0x023bf3fc)
    # ------------------------------------------------------------------
    if args.extra_draw > 0:
        h_draw = cave_pc
        helpers["helper_extra_draw"] = h_draw
        emit(0x0B140116)                              # displaced add w22, w8, w20
        emit(asm_cmp_w_imm(22, 0))                    # cmp w22, #0 (don't draw if reduced to <= 0)
        emit(asm_b_cond(cave_pc, cave_pc + 8, 13))    # b.le skip
        emit(asm_add_w_imm(22, 22, args.extra_draw))  # add w22, w22, #extra_draw
        emit(asm_b(cave_pc, 0x023BF400))              # b 0x023bf400
        write_u32(0x023BF3FC, asm_b(0x023BF3FC, h_draw), expected=0x0B140116)
        print(f"  [3] UnitCardsData::DrawToMaxHand: +{args.extra_draw} extra card(s) drawn/turn (player only, guarded >0)")

    # ------------------------------------------------------------------
    # 4. Consumables Not Consumed on Use (in-battle & out-of-battle)
    # ------------------------------------------------------------------
    write_u32(0x0249EF30, asm_movz_w(0, 0), expected=0x394033E0)  # UnitItemsData::GQ_ItemEffect_OnConsumableUse -> false
    write_u32(0x01D5CDF0, INSN_NOP, expected=0x941EC068)          # HeroEquipView::UseConsumableOutOfBattle: skip ConsumeItem
    print("  [4] Consumables: not consumed on use (in-battle & out-of-battle)")

    # ------------------------------------------------------------------
    # 5. Free Camp Card Draws & +Extra Supply/Fate Capacity (CampaignEntity::RefreshResourceCaps)
    # ------------------------------------------------------------------
    write_u32(0x01E4EB40, INSN_NOP, expected=0x36000480)          # skip HasItemStackSize(Supplies, 1) failure
    write_u32(0x01E4EB50, INSN_NOP, expected=0x941AF95B)          # skip ConsumeItem(Supplies, 1)
    write_u32(0x01E4EBA0, asm_movz_w(8, 0), expected=0x52800028)  # ButtonEvent_Draw: keep refresh cost label "0"
    write_u32(0x01E4EBE0, asm_movz_w(0, 0), expected=0x52800020)  # GetNextRefreshCost -> 0
    if args.extra_supply > 0 or args.extra_fate > 0:
        h_caps = cave_pc
        helpers["helper_resource_caps"] = h_caps
        if args.extra_supply > 0:
            emit(asm_ldr_w_uoff(9, 19, 0xAC))                   # ldr w9, [x19, #0xac] (supplyCap)
            emit(asm_add_w_imm(9, 9, args.extra_supply))        # add w9, w9, #extra_supply
            emit(asm_str_w_uoff(9, 19, 0xAC))                   # str w9, [x19, #0xac]
        emit(0xB940AA69)                                        # displaced ldr w9, [x19, #0xa8] (baseFateCap)
        if args.extra_fate > 0:
            emit(asm_add_w_imm(9, 9, args.extra_fate))          # add w9, w9, #extra_fate
        emit(asm_b(cave_pc, 0x021523C8))                        # b 0x021523c8 (str w9, [x19, #0xb0])
        write_u32(0x021523C4, asm_b(0x021523C4, h_caps), expected=0xB940AA69)
    print(f"  [5] Camp & Caps: free camp card draws (0 Supply), +{args.extra_supply} Supply Cap, +{args.extra_fate} Fate Cap")

    # ------------------------------------------------------------------
    # 6. Free Skill Grid Fate Rerolls (works even at 0 Fate)
    # ------------------------------------------------------------------
    write_u32(0x01D21B58, INSN_RET, expected=0xF81F0FFE)       # PayRerollFateCost -> ret
    write_u32(0x01D218A0, INSN_NOP, expected=0x540000CB)       # keep Reroll button visible at 0 Fate
    print("  [6] Fate: free Skill Grid rerolls (0 Fate, button stays active at 0 Fate)")

    print(f"  Code cave used: {cave_pc - CAVE_START} / {CAVE_END - CAVE_START} bytes ({CAVE_START:#x}..{cave_pc:#x})")

    with open(dst_path, "wb") as f:
        f.write(buf)
    return {
        "sha256": hashlib.sha256(buf).hexdigest(),
        "size": len(buf),
        "helpers": helpers,
        "cave_end_used": cave_pc,
    }


def patch_libpdalife(src_path: str, dst_path: str) -> dict:
    """Disable PDALIFE's startup logo/redirect (`https://msu2.me/78c4790c`) & integrity-check loader
    (init_913dc -> thr_8e940 and its 10s waiter init_82a1c -> thr_828ec) while preserving
    init_8287c (PDALIFE's 4 runtime unlock patches)."""
    with open(src_path, "rb") as f:
        buf = bytearray(f.read())
    segs = parse_elf64_segs(buf)
    patches = [
        (0x000913DC, 0xD100C3FF, INSN_RET, "init_913dc (PDALIFE.conf DexClassLoader / logo / redirect)"),
        (0x00082A1C, 0xD100C3FF, INSN_RET, "init_82a1c (10s waiter thread for thr_8e940)"),
    ]
    for va, expected, repl, desc in patches:
        off = va_to_off(segs, va)
        actual = struct.unpack_from("<I", buf, off)[0]
        assert actual == expected, f"libPDALIFE mismatch at {va:#x}: got {actual:#010x}, expected {expected:#010x}"
        struct.pack_into("<I", buf, off, repl)
        print(f"  [PDALIFE] {va:#010x} -> ret ({desc})")
    with open(dst_path, "wb") as f:
        f.write(buf)
    return {"sha256": hashlib.sha256(buf).hexdigest(), "size": len(buf)}


def is_sig_file(name: str) -> bool:
    if not name.startswith("META-INF/"):
        return False
    base = name[len("META-INF/"):]
    if "/" in base:
        return False
    return base == "MANIFEST.MF" or base.endswith((".SF", ".RSA", ".DSA", ".EC"))


def repack_apk_streaming(src_apk: str, out_apk: str, override_paths: dict, strip_names: set = None):
    """Stream-repack APK in 4 MB chunks without loading large resources into RAM."""
    strip_names = strip_names or set()
    with zipfile.ZipFile(src_apk, "r") as zin, zipfile.ZipFile(out_apk, "w") as zout:
        for item in zin.infolist():
            if is_sig_file(item.filename) or item.filename in strip_names:
                continue
            zi = zipfile.ZipInfo(item.filename, date_time=item.date_time)
            zi.compress_type = item.compress_type
            zi.external_attr = item.external_attr
            override_path = override_paths.get(item.filename)
            if override_path is not None:
                with open(override_path, "rb") as src_f, zout.open(zi, "w") as dst_f:
                    shutil.copyfileobj(src_f, dst_f, BUF_SIZE)
            else:
                with zin.open(item, "r") as src_f, zout.open(zi, "w") as dst_f:
                    shutil.copyfileobj(src_f, dst_f, BUF_SIZE)


def verify_readback_disasm(signed_apk: str, info: dict, pda_info: dict):
    from capstone import Cs, CS_ARCH_ARM64, CS_MODE_ARM

    md = Cs(CS_ARCH_ARM64, CS_MODE_ARM)
    with zipfile.ZipFile(signed_apk, "r") as z:
        names = set(z.namelist())
        for stripped in STRIP_ASSETS:
            assert stripped not in names, f"Expected {stripped} to be stripped!"
        with z.open(LIB_IL2CPP, "r") as f:
            data = bytearray(f.read())
        with z.open(LIB_PDALIFE, "r") as f:
            pda_data = bytearray(f.read())
    rb_sha = hashlib.sha256(data).hexdigest()
    assert rb_sha == info["sha256"], f"Read-back SHA-256 mismatch: {rb_sha} != {info['sha256']}"
    print(f"Verified read-back {LIB_IL2CPP} SHA-256: {rb_sha} ({len(data):,} bytes)")

    pda_sha = hashlib.sha256(pda_data).hexdigest()
    assert pda_sha == pda_info["sha256"], f"Read-back libPDALIFE SHA-256 mismatch: {pda_sha} != {pda_info['sha256']}"
    pda_segs = parse_elf64_segs(pda_data)
    for va in (0x000913DC, 0x00082A1C):
        ins = next(md.disasm(bytes(pda_data[va_to_off(pda_segs, va):va_to_off(pda_segs, va) + 4]), va))
        assert ins.mnemonic == "ret", f"Expected ret at libPDALIFE {va:#x}, got {ins.mnemonic}"
        print(f"Verified read-back {LIB_PDALIFE} @ {va:#010x}: {ins.mnemonic} {ins.op_str}")
    print(f"Verified stripped PDALIFE ad/redirect assets: {sorted(STRIP_ASSETS)}")

    segs = parse_elf64_segs(data)
    print("Disassembling code cave from final APK:")
    off = va_to_off(segs, CAVE_START)
    cave_bytes = bytes(data[off:off + (info["cave_end_used"] - CAVE_START)])
    rev = {v: k for k, v in info["helpers"].items()}
    for ins in md.disasm(cave_bytes, CAVE_START):
        if ins.address in rev:
            print(f"  <{rev[ins.address]}>:")
        print(f"    {ins.address:#010x}: {ins.mnemonic:8s} {ins.op_str}")


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--gold-mult", type=int, default=5)
    ap.add_argument("--renown-mult", type=int, default=3)
    ap.add_argument("--extra-draw", type=int, default=1)
    ap.add_argument("--extra-supply", type=int, default=10)
    ap.add_argument("--extra-fate", type=int, default=5)
    args = ap.parse_args()
    assert 1 <= args.gold_mult <= 127
    assert 1 <= args.renown_mult <= 127
    assert 0 <= args.extra_draw <= 5
    assert 0 <= args.extra_supply <= 50
    assert 0 <= args.extra_fate <= 50

    with open(os.path.join(DIR, "VERSION"), "r", encoding="utf-8") as f:
        version = f.read().strip()

    os.makedirs(OUT_DIR, exist_ok=True)
    signed_apk = os.path.join(OUT_DIR, f"GordianQuest_v1.0.1_mod{version}.apk")

    with tempfile.TemporaryDirectory(prefix="gq_build_") as tmp_dir:
        orig_so = os.path.join(tmp_dir, "libil2cpp_orig.so")
        patched_so = os.path.join(tmp_dir, "libil2cpp_patched.so")
        orig_pda = os.path.join(tmp_dir, "libPDALIFE_orig.so")
        patched_pda = os.path.join(tmp_dir, "libPDALIFE_patched.so")

        print(f"Extracting {LIB_IL2CPP} and {LIB_PDALIFE} from source APK...")
        with zipfile.ZipFile(SRC_APK, "r") as zin:
            with zin.open(LIB_IL2CPP, "r") as src_f, open(orig_so, "wb") as dst_f:
                shutil.copyfileobj(src_f, dst_f, BUF_SIZE)
            with zin.open(LIB_PDALIFE, "r") as src_f, open(orig_pda, "wb") as dst_f:
                shutil.copyfileobj(src_f, dst_f, BUF_SIZE)

        print("Patching libil2cpp.so...")
        info = patch_libil2cpp(orig_so, patched_so, args)
        os.remove(orig_so)

        print("Patching libPDALIFE.so (removing PDALIFE startup logo/redirect & integrity-check thread)...")
        pda_info = patch_libpdalife(orig_pda, patched_pda)
        os.remove(orig_pda)

        raw_apk = os.path.join(tmp_dir, "raw.apk")
        aligned_apk = os.path.join(tmp_dir, "aligned.apk")

        print("Streaming raw APK repack...")
        repack_apk_streaming(
            SRC_APK,
            raw_apk,
            {LIB_IL2CPP: patched_so, LIB_PDALIFE: patched_pda},
            strip_names=STRIP_ASSETS,
        )
        os.remove(patched_so)
        os.remove(patched_pda)

        print("Running official zipalign -p -f 4...")
        subprocess.run(
            [os.path.join(BUILD_TOOLS, "zipalign"), "-p", "-f", "4", raw_apk, aligned_apk],
            check=True,
        )
        os.remove(raw_apk)

        print("Signing with official apksigner (v1 + v2 + v3)...")
        ks = ensure_keystore()
        subprocess.run(
            [
                os.path.join(BUILD_TOOLS, "apksigner"),
                "-JXmx512M",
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
            [os.path.join(BUILD_TOOLS, "apksigner"), "-JXmx512M", "verify", "--verbose", signed_apk],
            check=True,
            env=_java_env(),
        )

        verify_readback_disasm(signed_apk, info, pda_info)
        print(f"Done! Wrote: {signed_apk} ({os.path.getsize(signed_apk):,} bytes)")


if __name__ == "__main__":
    main()
