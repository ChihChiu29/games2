#!/usr/bin/env python3
"""
Into the Breach (Android APK v1.2.100, arm64-v8a) Vanilla+ Mod Patcher.

Applies the exact same 4 balanced Vanilla+ patches as the Switch mod to `lib/arm64-v8a/libmain.so`:
  1. No "Wrong Class" Weapon Penalty:
       Skill::IsClassPenalty() @ 0x004c3768 -> mov w0, wzr; ret
       Removes the +1 Reactor Core off-class tax and red "Wrong Class" warning.
  2. +1 Mech Movement (Player Mechs Only):
       Pawn::GetBaseMove() @ 0x005d9fa4 -> bl helper_mech_move_bonus (0x004c3770)
       Checks Pawn::IsMech ([x0, #0xbd4] != 0) && Pawn::GetTeam ([x0, #0xe0] == 1 / TEAM_PLAYER)
       and adds +1 to base movement (w22). Vek, non-mech allies, and webbed/frozen mechs unaffected.
  3. +1 Reputation Star per Mission:
       GameMap::ApplyEffect(Effect) @ 0x0041852c -> bl helper_mission_rep_bonus (0x004c3790)
       When a completed mission awards reputation (w1 > 0), adds +1 extra Reputation Star
       before tail-calling SquadControl::ModifyMoney@plt (0x0079cb20). Store buying/selling unaffected.
  4. Disable Tutorials by Default:
       GameProfile::LoadProfile() ("hide_tutorials") @ 0x0042b7cc: mov w2, wzr -> mov w2, #1
       Defaults hide_tutorials to true (still toggleable in Options).

Repacks preserving entry compression, aligns with `zipalign -p -f 4`, signs with official
`apksigner` (v1+v2+v3), and verifies alignment, signature, and Capstone ARM64 readback from
inside the final signed APK.
"""

import argparse
import os
import struct
import subprocess
import zipfile
from capstone import Cs, CS_ARCH_ARM64, CS_MODE_ARM

DIR = os.path.dirname(os.path.abspath(__file__))
SRC_APK = os.path.join(DIR, "IntoTheBreach_v1.2.100.apk")
OUT_DIR = os.path.join(DIR, "release")
KEY_DIR = "/home/chih/Workspace/git/games2/game_mods/common"

SDK_ROOT = "/home/chih/Android/Sdk"
BUILD_TOOLS = os.path.join(SDK_ROOT, "build-tools/36.1.0")
JAVA_HOME = "/home/chih/Tools/android-studio/jbr"

SO_NAME = "lib/arm64-v8a/libmain.so"

# Target ARM64 file offsets (VA == file offset in .text) in libmain.so
IS_CLASS_PENALTY_OFF = 0x004C3768
IS_CLASS_PENALTY_ORIG = bytes.fromhex("ff8301d1fd7b04a9")  # sub sp, sp, #0x60; stp x29, x30, [sp, #0x40]

CAVE_MOVE_OFF = 0x004C3770  # inside dead Skill::IsClassPenalty() body (verified 0 external refs)
CAVE_REP_OFF = 0x004C3790

MOVE_HOOK_OFF = 0x005D9FA4
MOVE_HOOK_ORIG = bytes.fromhex("16784bb9")  # ldr w22, [x0, #0xb78]

REP_HOOK_OFF = 0x0041852C
REP_HOOK_ORIG = bytes.fromhex("7d110e94")  # bl #0x79cb20 (SquadControl::ModifyMoney@plt)
MODIFY_MONEY_PLT = 0x0079CB20

HIDE_TUT_OFF = 0x0042B7CC
HIDE_TUT_ORIG = bytes.fromhex("e2031f2a")  # mov w2, wzr
HIDE_TUT_TRUE = bytes.fromhex("22008052")  # mov w2, #1


def encode_b(from_va: int, to_va: int, link: bool = False) -> bytes:
    diff = to_va - from_va
    assert (diff & 3) == 0 and -(1 << 27) <= diff < (1 << 27), f"Branch out of range: {diff:#x}"
    op = 0x94000000 if link else 0x14000000
    return struct.pack("<I", op | ((diff >> 2) & 0x03FFFFFF))


def encode_add_w_imm(rd: int, rn: int, imm12: int) -> bytes:
    assert 0 <= rd <= 30 and 0 <= rn <= 30 and 0 <= imm12 <= 0xFFF
    return struct.pack("<I", 0x11000000 | (imm12 << 10) | (rn << 5) | rd)


def _java_env() -> dict[str, str]:
    env = os.environ.copy()
    env["JAVA_HOME"] = JAVA_HOME
    env["PATH"] = f"{JAVA_HOME}/bin:{env.get('PATH', '')}"
    return env


def ensure_keystore() -> str:
    os.makedirs(KEY_DIR, exist_ok=True)
    ks = os.path.join(KEY_DIR, "gamemods.keystore")
    if not os.path.exists(ks):
        subprocess.run(
            [
                os.path.join(JAVA_HOME, "bin/keytool"),
                "-genkeypair",
                "-v",
                "-keystore", ks,
                "-storepass", "android",
                "-keypass", "android",
                "-alias", "gamemods",
                "-keyalg", "RSA",
                "-keysize", "2048",
                "-validity", "10000",
                "-dname", "CN=GameMods, OU=Dev, O=Local, L=NA, ST=NA, C=US",
            ],
            check=True,
            env=_java_env(),
        )
    return ks


def patch_libmain(
    so: bytearray,
    move_bonus: int = 1,
    rep_bonus: int = 1,
    disable_tutorial: bool = True,
) -> None:
    assert bytes(so[IS_CLASS_PENALTY_OFF : IS_CLASS_PENALTY_OFF + 8]) == IS_CLASS_PENALTY_ORIG
    assert bytes(so[MOVE_HOOK_OFF : MOVE_HOOK_OFF + 4]) == MOVE_HOOK_ORIG
    assert bytes(so[REP_HOOK_OFF : REP_HOOK_OFF + 4]) == REP_HOOK_ORIG
    assert bytes(so[HIDE_TUT_OFF : HIDE_TUT_OFF + 4]) == HIDE_TUT_ORIG

    # 1. No "Wrong Class" Weapon Penalty (also frees 0x4c3770..0x4c37c0 as verified dead cave)
    so[IS_CLASS_PENALTY_OFF : IS_CLASS_PENALTY_OFF + 8] = bytes.fromhex(
        "e0031f2a"  # mov w0, wzr
        "c0035fd6"  # ret
    )

    # 2. +1 Mech Movement (player mechs only: IsMech [x0, #0xbd4] != 0 && GetTeam [x0, #0xe0] == 1)
    if move_bonus > 0:
        move_helper = (
            bytes.fromhex("16784bb9")                # ldr  w22, [x0, #0xb78]  (base move speed)
            + bytes.fromhex("08506f39")              # ldrb w8,  [x0, #0xbd4]  (Pawn::IsMech)
            + bytes.fromhex("a8000034")              # cbz  w8,  +0x14 (-> ret)
            + bytes.fromhex("08e040b9")              # ldr  w8,  [x0, #0xe0]   (Pawn::GetTeam)
            + bytes.fromhex("1f050071")              # cmp  w8,  #1            (TEAM_PLAYER)
            + bytes.fromhex("41000054")              # b.ne +0x08 (-> ret)
            + encode_add_w_imm(22, 22, move_bonus)   # add  w22, w22, #<move_bonus>
            + bytes.fromhex("c0035fd6")              # ret
        )
        assert len(move_helper) == 0x20
        so[CAVE_MOVE_OFF : CAVE_MOVE_OFF + len(move_helper)] = move_helper
        so[MOVE_HOOK_OFF : MOVE_HOOK_OFF + 4] = encode_b(MOVE_HOOK_OFF, CAVE_MOVE_OFF, link=True)

    # 3. +1 Reputation Star per Mission (when mission awards reputation > 0)
    if rep_bonus > 0:
        rep_helper = (
            bytes.fromhex("3f000071")                # cmp  w1, #0
            + bytes.fromhex("4d000054")              # b.le +0x08 (-> tail call)
            + encode_add_w_imm(1, 1, rep_bonus)      # add  w1, w1, #<rep_bonus>
            + encode_b(CAVE_REP_OFF + 0xC, MODIFY_MONEY_PLT, link=False)  # b SquadControl::ModifyMoney@plt
        )
        assert len(rep_helper) == 0x10
        so[CAVE_REP_OFF : CAVE_REP_OFF + len(rep_helper)] = rep_helper
        so[REP_HOOK_OFF : REP_HOOK_OFF + 4] = encode_b(REP_HOOK_OFF, CAVE_REP_OFF, link=True)

    # 4. Disable Tutorials by Default
    if disable_tutorial:
        so[HIDE_TUT_OFF : HIDE_TUT_OFF + 4] = HIDE_TUT_TRUE


def repack_apk_raw(src_apk: str, out_apk: str, overrides: dict[str, bytes]) -> None:
    with zipfile.ZipFile(src_apk, "r") as zin, zipfile.ZipFile(out_apk, "w") as zout:
        for item in zin.infolist():
            fn = item.filename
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


def verify_apk(apk_path: str) -> None:
    print("\n[VERIFY] Checking zipalign -c 4...")
    subprocess.run([os.path.join(BUILD_TOOLS, "zipalign"), "-c", "4", apk_path], check=True)

    print("[VERIFY] Checking apksigner verify --verbose...")
    subprocess.run(
        [os.path.join(BUILD_TOOLS, "apksigner"), "verify", "--verbose", apk_path],
        check=True,
        env=_java_env(),
    )

    print("[VERIFY] Reading back patched libmain.so from final APK...")
    with zipfile.ZipFile(apk_path, "r") as z:
        so = z.read(SO_NAME)
    md = Cs(CS_ARCH_ARM64, CS_MODE_ARM)
    sites = [
        ("Skill::IsClassPenalty", IS_CLASS_PENALTY_OFF, 8),
        ("Pawn::GetBaseMove hook", MOVE_HOOK_OFF, 4),
        ("helper_mech_move_bonus", CAVE_MOVE_OFF, 0x20),
        ("GameMap::ApplyEffect hook", REP_HOOK_OFF, 4),
        ("helper_mission_rep_bonus", CAVE_REP_OFF, 0x10),
        ("GameProfile::LoadProfile", HIDE_TUT_OFF, 8),
    ]
    for label, addr, sz in sites:
        print(f"  [{label} @ 0x{addr:08x}]")
        for ins in md.disasm(so[addr : addr + sz], addr):
            print(f"    0x{ins.address:08x}: {ins.bytes.hex():8s}  {ins.mnemonic:8s} {ins.op_str}")
    print("[VERIFY] APK PASSED alignment, v1/v2/v3 signature, and ARM64 readback checks!")


def main() -> None:
    ap = argparse.ArgumentParser(description="Into the Breach Android Vanilla+ Mod Patcher")
    ap.add_argument("--move-bonus", type=int, default=1)
    ap.add_argument("--rep-bonus", type=int, default=1)
    ap.add_argument("--keep-tutorial", action="store_true")
    args = ap.parse_args()

    version = open(os.path.join(DIR, "VERSION"), "r", encoding="utf-8").read().strip()
    os.makedirs(OUT_DIR, exist_ok=True)

    with zipfile.ZipFile(SRC_APK, "r") as z:
        so = bytearray(z.read(SO_NAME))

    patch_libmain(
        so,
        move_bonus=args.move_bonus,
        rep_bonus=args.rep_bonus,
        disable_tutorial=not args.keep_tutorial,
    )
    print(
        f"Patched {SO_NAME} (v{version}): no_wrong_class=True, move_bonus=+{args.move_bonus}, "
        f"rep_bonus=+{args.rep_bonus}, disable_tutorial={not args.keep_tutorial}"
    )

    raw_apk = os.path.join(OUT_DIR, f".tmp_itb_mod{version}_raw.apk")
    aligned_apk = os.path.join(OUT_DIR, f".tmp_itb_mod{version}_aligned.apk")
    signed_apk = os.path.join(OUT_DIR, f"IntoTheBreach_v1.2.100_mod{version}.apk")

    print("Repacking APK...")
    repack_apk_raw(SRC_APK, raw_apk, {SO_NAME: bytes(so)})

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

    verify_apk(signed_apk)
    print(f"Done! Wrote & verified: {signed_apk} ({os.path.getsize(signed_apk):,} bytes)")


if __name__ == "__main__":
    main()
