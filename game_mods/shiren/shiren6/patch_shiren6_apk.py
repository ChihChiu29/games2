#!/usr/bin/env python3
"""
Shiren the Wanderer 6 Plus (Android APK, com.spikechunsoft.shirenthewanderer6plus.ww) Patcher
Patches lib/arm64-v8a/libil2cpp.so (Unity IL2CPP v31, ARM64) with:
  1. 3x Gold (Gitan) earn: inline in UserState::AddGitan (.bsf::plm @ 0x031F0528),
     replaces redundant duplicate static-init block at 0x031F0578..0x031F05A7 so
     positive Gitan deltas (w20 > 0) are multiplied by 3x while spending (w20 <= 0)
     is untouched.
  2. 3x Backpack Size (default 72 slots; vanilla 24):
     - ItemBag..ctor (0x033D151C): forces capacity w1 = 72 before branching to base ctor.
     - ItemBag::uoe Deserialize (0x033D1514): jumps to 28-byte helper at 0x031F0588
       that calls ItemContainer::Deserialize (0x0346B8C4) and upgrades [this+0x18]
       and [this+0x1C] to 72 so existing saves automatically expand.
     - ccz::tny (0x032AA1C8): forces w1 = 72 before ItemContainer::SetCount so
       dungeons with a bag-size limit rule never shrink the expanded backpack.
  3. Dialog Fast-Forward on X (buttonNorth) + Instant A Advance:
     - Rebinds MessageBoxSysText.TextSkip (0x8b) from buttonSouth to buttonNorth (Button_X)
       across all 5 gamepad input tables (0x02EB6390, 0x02F52330, 0x02FD9C74,
       0x03061598, 0x031705B0).
     - Rebinds Event.Event_Message_Next (0x94) hold-slot from buttonSouth to buttonNorth
       (Button_X) across all 5 gamepad input tables (0x02EB7B18, 0x02F53AB8, 0x02FDB400,
       0x03062D1C, 0x03171D38) so holding X fast-forwards ALL NPC/story/event dialogs too
       while A (buttonEast) still advances normally.
     - Patches MessageBoxSysText.TextSkip callback (0x038BCEF0 -> b #0x038BCF54) to
       remove the unseen/tutorial dialog skip lock so holding X fast-forwards all dialog.
     - Patches MessageBoxSysText.Enter callback (0x038BCEC8 -> b #0x038BCF54) so A
       also skips typing animation instead of ignoring presses while text is printing.
  4. Repacks 4KB-aligned APK and signs with APK Signature Scheme v2.
"""

import argparse
import os
import struct
import sys
import zipfile

sys.path.insert(0, "/home/chih/Workspace/git/games2/game_mods/common")
import apk_v2_sign

DIR = os.path.dirname(os.path.abspath(__file__))
SRC_APK = os.path.join(DIR, "com.spikechunsoft.shirenthewanderer6plus.ww.apk")
OUT_DIR = os.path.join(DIR, "release")
KEY_DIR = "/home/chih/Workspace/git/games2/game_mods/common"
IL2CPP_ENTRY = "lib/arm64-v8a/libil2cpp.so"
STUB_ENTRY = "lib/arm64-v8a/libstub.so"
VA_DELTA = 0x4000  # PT_LOAD[1]: va = file_off + 0x4000


def enc_b(src_va: int, dst_va: int, link: bool = False) -> int:
    rel = dst_va - src_va
    assert (rel & 3) == 0 and -(1 << 27) <= rel < (1 << 27), f"Branch out of range: {src_va:#x} -> {dst_va:#x}"
    imm26 = (rel >> 2) & 0x03FFFFFF
    return (0x94000000 if link else 0x14000000) | imm26


def patch_va(buf: bytearray, va: int, expected: bytes, replacement: bytes, desc: str):
    off = va - VA_DELTA
    actual = bytes(buf[off : off + len(expected)])
    if actual != expected:
        raise RuntimeError(f"{desc} @ VA {va:#x} (file {off:#x}): expected {expected.hex()}, got {actual.hex()}")
    buf[off : off + len(replacement)] = replacement
    print(f"  [OK] {desc} @ VA {va:#x}")


def patch_libil2cpp(so_bytes: bytes, gold_mult: int, bag_size: int) -> bytes:
    so = bytearray(so_bytes)

    # Expected redundant static-init block in .bsf::plm (0x031F0578..0x031F05A7, 48 bytes)
    orig_dead_block = bytes.fromhex(
        "f70602d0e8365439c800003560e70190006c46f9048ce89728008052e8361439a00240f908e440b9680000355d8ce897"
    )
    new_block = bytearray(48)

    # [1] 3x Gold inline at 0x031F0578..0x031F0587 (16 bytes)
    if gold_mult == 3:
        scale_insn = 0x0B140694  # add w20, w20, w20, lsl #1  (w20 * 3)
    elif gold_mult == 2:
        scale_insn = 0x0B140294  # add w20, w20, w20          (w20 * 2)
    elif gold_mult == 1:
        scale_insn = 0xD503201F  # nop
    else:
        raise ValueError("Shiren 6 --gold-mult supports 1, 2, or 3")

    struct.pack_into(
        "<4I",
        new_block,
        0,
        0x7100029F,                    # 031f0578: cmp  w20, #0
        0x5400004D,                    # 031f057c: b.le #0x031f0584
        scale_insn,                    # 031f0580: scale positive delta
        enc_b(0x031F0584, 0x031F05A8), # 031f0584: b    #0x031f05a8
    )

    # [2] ItemBag::uoe Deserialize auto-upgrade helper at 0x031F0588..0x031F05A3 (28 bytes)
    if bag_size > 24:
        mov_w8 = 0x52800008 | ((bag_size & 0xFFFF) << 5)
        struct.pack_into(
            "<7I",
            new_block,
            16,
            0xA9BF7BF3,                          # 031f0588: stp x19, x30, [sp, #-0x10]!
            0xAA0003F3,                          # 031f058c: mov x19, x0
            enc_b(0x031F0590, 0x0346B8C4, True), # 031f0590: bl  #0x0346b8c4 (ItemContainer::Deserialize)
            mov_w8,                              # 031f0594: mov w8, #bag_size
            0x29032268,                          # 031f0598: stp w8, w8, [x19, #0x18]
            0xA8C17BF3,                          # 031f059c: ldp x19, x30, [sp], #0x10
            0xD65F03C0,                          # 031f05a0: ret
        )
        struct.pack_into("<I", new_block, 44, 0xD503201F)  # 031f05a4: nop
    else:
        for o in range(16, 48, 4):
            struct.pack_into("<I", new_block, o, 0xD503201F)

    patch_va(
        so,
        0x031F0578,
        orig_dead_block,
        bytes(new_block),
        f"Install {gold_mult}x Gold inline + ItemBag Deserialize helper (bag={bag_size})",
    )

    if bag_size > 24:
        # ItemBag::uoe (0x033D1514): mov x2, xzr; b #0x031F0588
        patch_va(
            so,
            0x033D1514,
            bytes.fromhex("e2031faaeb680214"),  # mov x2, xzr; b #0x0346b8c4
            struct.pack("<2I", 0xAA1F03E2, enc_b(0x033D1518, 0x031F0588)),
            "Hook ItemBag::uoe (Deserialize) -> auto-upgrade capacity",
        )
        # ItemBag..ctor (0x033D151C): mov w1, #bag_size; b #0x032D5890 (base ctor sets x3=xzr)
        mov_w1 = 0x52800001 | ((bag_size & 0xFFFF) << 5)
        patch_va(
            so,
            0x033D151C,
            bytes.fromhex("e3031faa"),  # mov x3, xzr
            struct.pack("<I", mov_w1),  # mov w1, #bag_size
            f"Patch ItemBag..ctor capacity -> {bag_size}",
        )
        # ccz::tny (0x032AA1C8): prevent dungeon bag-size limit rule from shrinking ItemBag
        patch_va(
            so,
            0x032AA1C8,
            bytes.fromhex("e103142a"),  # mov w1, w20
            struct.pack("<I", mov_w1),  # mov w1, #bag_size
            f"Patch ccz::tny dungeon bag-size rule -> {bag_size}",
        )

    # [3] Dialog Fast-Forward on X (buttonNorth, Hold mode) + Instant A Advance
    # Rebind MessageBoxSysText.TextSkip (0x8b) from buttonSouth (0x03A6B144) -> buttonNorth (0x03A6B1EC)
    # and switch its trigger mode from #1 (On-Press) -> #3 (Hold) so holding X continuously fast-forwards.
    for idx, (mode_va, bl_va) in enumerate(
        (
            (0x02EB6304, 0x02EB6390),
            (0x02F522A0, 0x02F52330),
            (0x02FD9BE4, 0x02FD9C74),
            (0x03061508, 0x03061598),
            (0x03170520, 0x031705B0),
        ),
        1,
    ):
        patch_va(
            so,
            mode_va,
            bytes.fromhex("21008052"),  # mov w1, #1 (On-Press)
            bytes.fromhex("61008052"),  # mov w1, #3 (Hold)
            f"Set MessageBoxSysText.TextSkip table #{idx} trigger mode -> Hold (#3)",
        )
        patch_va(
            so,
            bl_va,
            struct.pack("<I", enc_b(bl_va, 0x03A6B144, link=True)),
            struct.pack("<I", enc_b(bl_va, 0x03A6B1EC, link=True)),
            f"Rebind MessageBoxSysText.TextSkip table #{idx} -> buttonNorth (X)",
        )
    # Rebind Event.Event_Message_Next (0x94) Slot 2 from buttonSouth -> buttonNorth (X)
    # and switch its trigger mode from #1 (On-Press) -> #3 (Hold) so holding X continuously
    # fast-forwards all NPC, town, and story/event dialogs (while Slot 1 A stays single-press).
    for idx, (mode_va, bl_va) in enumerate(
        (
            (0x02EB7A8C, 0x02EB7B18),
            (0x02F53A28, 0x02F53AB8),
            (0x02FDB370, 0x02FDB400),
            (0x03062C8C, 0x03062D1C),
            (0x03171CA8, 0x03171D38),
        ),
        1,
    ):
        patch_va(
            so,
            mode_va,
            bytes.fromhex("21008052"),  # mov w1, #1 (On-Press)
            bytes.fromhex("61008052"),  # mov w1, #3 (Hold)
            f"Set Event.Event_Message_Next Slot 2 table #{idx} trigger mode -> Hold (#3)",
        )
        patch_va(
            so,
            bl_va,
            struct.pack("<I", enc_b(bl_va, 0x03A6B144, link=True)),
            struct.pack("<I", enc_b(bl_va, 0x03A6B1EC, link=True)),
            f"Rebind Event.Event_Message_Next Slot 2 table #{idx} -> buttonNorth (X)",
        )
    # Unlock MessageBoxSysText.TextSkip in all dialogs (0x038BCEF0 -> 0x038BCF54)
    # Frees 0x038BCEF4..0x038BCF4F (92 bytes) for the ActScriptSystem 5x deltaTime helper below.
    patch_va(
        so,
        0x038BCEF0,
        bytes.fromhex("fe4fbfa9"),  # stp x30, x19, [sp, #-0x10]!
        struct.pack("<I", enc_b(0x038BCEF0, 0x038BCF54)),
        "Unlock MessageBoxSysText.TextSkip in all dialogs (0x038BCEF0 -> 0x038BCF54)",
    )
    # Allow Enter (A) to also skip text-typing animation (0x038BCEC8 -> 0x038BCF54)
    patch_va(
        so,
        0x038BCEC8,
        bytes.fromhex("080c40f9"),  # ldr x8, [x0, #0x18]
        struct.pack("<I", enc_b(0x038BCEC8, 0x038BCF54)),
        "Allow MessageBoxSysText.Enter (A) to skip typing (0x038BCEC8 -> 0x038BCF54)",
    )

    # [4] 5x Cutscene / Event Animation Fast-Forward while holding X (ActScriptSystem only)
    # Uses freed cave at 0x038BCEF4..0x038BCF3B (72 bytes) after 0x038BCEF0 -> b #0x038BCF54.
    # Calls UnityEngine.Time::get_deltaTime(), checks Event.Event_Message_Next (X held),
    # and multiplies deltaTime by 5.0f while X is held. Normal dungeon gameplay is untouched.
    cave_va = 0x038BCEF4
    orig_cave = bytes.fromhex(
        "f30300aa000c40f9a00200b497fbff97680e40f9c0000036280200b409554039"
        "89000035e0031f2a0b000014880100b4094140b9200080523f090071a0000054"
        "3f0d007181000054"
    )
    act_helper = struct.pack(
        "<18I",
        0xA9BE7BFD,                          # 038bcef4: stp  x29, x30, [sp, #-0x20]!
        0xFD000BE8,                          # 038bcef8: str  d8, [sp, #0x10]
        enc_b(0x038BCEFC, 0x067F5C3C, True), # 038bcefc: bl   #0x067f5c3c (Time::get_deltaTime)
        0x1E204008,                          # 038bcf00: fmov s8, s0
        0xAA1F03E0,                          # 038bcf04: mov  x0, xzr
        enc_b(0x038BCF08, 0x03A328A0, True), # 038bcf08: bl   #0x03a328a0 (InputManager.Instance)
        0xB4000120,                          # 038bcf0c: cbz  x0, #0x038bcf30
        0x52801081,                          # 038bcf10: mov  w1, #0x84 (Event)
        0x52801282,                          # 038bcf14: mov  w2, #0x94 (Event_Message_Next)
        0xAA1F03E3,                          # 038bcf18: mov  x3, xzr
        enc_b(0x038BCF1C, 0x031AA4EC, True), # 038bcf1c: bl   #0x031aa4ec (bng::oeb)
        0x34000080,                          # 038bcf20: cbz  w0, #0x038bcf30
        0x1E229001,                          # 038bcf24: fmov s1, #5.0
        0x1E210908,                          # 038bcf28: fmul s8, s8, s1
        0xD503201F,                          # 038bcf2c: nop
        0x1E204100,                          # 038bcf30: fmov s0, s8
        0xFD400BE8,                          # 038bcf34: ldr  d8, [sp, #0x10]
        0xA8C27BFD,                          # 038bcf38: ldp  x29, x30, [sp], #0x20
    )
    # Plus ret at 0x038bcf3c (replacing strb wzr, [x8, #0x13] = 1f4d0039)
    patch_va(
        so,
        cave_va,
        orig_cave + bytes.fromhex("1f4d0039"),
        act_helper + struct.pack("<I", 0xD65F03C0),
        "Install 5x ActScriptSystem deltaTime helper (while X held) at 0x038BCEF4",
    )

    act_dt_sites = (
        0x035DA95C, 0x035F4970, 0x035FAB10, 0x035FAC3C, 0x035FAD68,
        0x035FBC44, 0x035FC7D0, 0x035FF094, 0x0360CA70, 0x0360CCAC,
        0x0360ECC0, 0x0360EE9C, 0x0360F850, 0x03621E94, 0x0362231C,
        0x036223A8, 0x03624C10, 0x03625D40, 0x03626F0C, 0x0362DDF4,
        0x03632804, 0x036329E4, 0x03632B98,
    )
    for site in act_dt_sites:
        patch_va(
            so,
            site,
            struct.pack("<I", enc_b(site, 0x067F5C3C, link=True)),
            struct.pack("<I", enc_b(site, cave_va, link=True)),
            f"Hook ActScriptSystem Time.get_deltaTime -> 5x helper",
        )

    return bytes(so)


def patch_libstub(stub_bytes: bytes) -> bytes:
    """Disable ApkVision title/banner overlay and update-check dialog in libstub.so."""
    buf = bytearray(stub_bytes)
    ret_insn = bytes.fromhex("c0035fd6")  # ARM64: ret
    targets = (
        (0x5DFD4, "ff0305d1", "Disable ApkVision services::b()V"),
        (0x5F378, "ffc301d1", "Disable ApkVision services::run()V #1"),
        (0x5F8F8, "ffc301d1", "Disable ApkVision services::run()V #2"),
        (0x5FACC, "ffc301d1", "Disable ApkVision services::run()V #3"),
        (0x5FCA0, "ffc301d1", "Disable ApkVision services::run()V #4"),
        (0x67004, "fd7bbaa9", "Disable ApkVision services::o(Context, JSONObject)V (update dialog)"),
        (0x6A9DC, "ffc303d1", "Disable ApkVision services::p(Context, Throwable)V (error dialog)"),
        (0x75670, "ff4302d1", "Disable apkvision/sVMbOPAtE.krjUyALI(Activity)V (title/banner)"),
        (0x76844, "ff8303d1", "Disable apkvision/YnLbgyrEk.vPoUAvVoP(Context)V (promo/update)"),
    )
    for off, exp_hex, desc in targets:
        exp = bytes.fromhex(exp_hex)
        actual = bytes(buf[off : off + 4])
        if actual != exp:
            raise RuntimeError(f"{desc} @ libstub+0x{off:x}: expected {exp_hex}, got {actual.hex()}")
        buf[off : off + 4] = ret_insn
        print(f"  [OK] {desc} @ libstub+0x{off:x}")
    return bytes(buf)


def main():
    ap = argparse.ArgumentParser(description="Patch Shiren 6 Plus Android APK (3x Gold + 3x Backpack + X Fast-Forward + No ApkVision)")
    ap.add_argument("--gold-mult", type=int, default=3, help="Gold (Gitan) earn multiplier (1, 2, or 3; default: 3)")
    ap.add_argument("--bag-size", type=int, default=72, help="Backpack slots (default: 72 = 3x; 24 = vanilla)")
    args = ap.parse_args()
    assert 24 <= args.bag_size <= 200

    with open(os.path.join(DIR, "VERSION"), "r", encoding="utf-8") as f:
        version = f.read().strip()

    os.makedirs(OUT_DIR, exist_ok=True)
    print(f"Reading {IL2CPP_ENTRY} and {STUB_ENTRY} from {SRC_APK}...")
    with zipfile.ZipFile(SRC_APK, "r") as zin:
        so_bytes = zin.read(IL2CPP_ENTRY)
        stub_bytes = zin.read(STUB_ENTRY)

    patched_so = patch_libil2cpp(so_bytes, args.gold_mult, args.bag_size)
    patched_stub = patch_libstub(stub_bytes)

    unsigned_apk = os.path.join(OUT_DIR, f".tmp_shiren6_mod{version}.apk")
    signed_apk = os.path.join(OUT_DIR, f"Shiren6Plus_mod{version}.apk")

    print("Repacking 4KB-aligned Shiren 6 APK (1.4 GB — takes ~15-25s)...")
    apk_v2_sign.repack_apk_aligned(
        SRC_APK, unsigned_apk, {IL2CPP_ENTRY: patched_so, STUB_ENTRY: patched_stub}
    )
    print("Signing with APK Signature Scheme v2...")
    apk_v2_sign.sign_apk_v2(unsigned_apk, signed_apk, KEY_DIR)
    os.remove(unsigned_apk)
    print(f"Done! Wrote: {signed_apk} ({os.path.getsize(signed_apk):,} bytes)")


if __name__ == "__main__":
    main()
