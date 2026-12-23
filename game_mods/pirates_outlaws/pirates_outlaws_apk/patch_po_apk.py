#!/usr/bin/env python3
"""
Pirates Outlaws (Android APK v4.13, arm64-v8a Unity IL2CPP v31) Mod Patcher.

Applies the same 5 gameplay patches as the Switch mod to `lib/arm64-v8a/libil2cpp.so`:
  1. 3x In-Run Coins (gains only; spending untouched):
       AdventureControl.ChangeCoin @ 0x0054E6C8 -> 16-byte cave @ 0x00571608
  2. +1 Card Draw per turn (cap raised 6 -> 7):
       AdventureData.get_HandCardNum @ 0x0057102C..0x00571044
  3. Always-On "Skip" button on Reward screens:
       RewardView.RefreshSkipButtonActive @ 0x005F4C54 (cbz w20 -> nop)
  4. +2 Relic Slots (vanilla 5 -> 7, native UI max):
       AdventureData.get_RelicsMax @ 0x005713F4..0x00571404
  5. No Sailing AP Drain:
       Sailing AP deduct @ 0x005C2CE8 (sub w8, w21, w22 -> mov w8, w21)

Repacks, aligns with `zipalign -p -f 4`, signs with official `apksigner` (v1+v2+v3),
verifies alignment + signature, and reads back & disassembles all patched sites from the final APK.
"""

import argparse
import os
import struct
import subprocess
import zipfile

DIR = os.path.dirname(os.path.abspath(__file__))
SRC_APK = os.path.join(DIR, "Pirates-Outlaws-v4.13-full-apkvision.apk")
OUT_DIR = os.path.join(DIR, "release")
KEY_DIR = "/home/chih/Workspace/git/games2/game_mods/common"

SDK_ROOT = "/home/chih/Android/Sdk"
BUILD_TOOLS = os.path.join(SDK_ROOT, "build-tools/36.1.0")
JAVA_HOME = "/home/chih/Tools/android-studio/jbr"

SO_NAME = "lib/arm64-v8a/libil2cpp.so"
STUB_SO_NAME = "lib/arm64-v8a/libstub.so"
CAVE_ADDR = 0x00571608       # 16 bytes: ChangeCoin 3x cave
SKIP_POS_CAVE = 0x00571618   # 76 bytes: shift SkipButton down 110px (idempotent via z=1.0f)
NOP = 0xD503201F
RET = 0xD65F03C0

# ApkVision promotional nag/redirect functions in libstub.so (Dex2C):
#   - apkvision/YnLbgyrEk.vPoUAvVoP(Context)V @ 0x00090684: startup browser redirect + toast
#   - apkvision/sVMbOPAtE.krjUyALI(Activity)V @ 0x0008f4b0: floating ApkVision promo banner
APKVISION_NAG_SITES = [
    ("YnLbgyrEk.vPoUAvVoP(Context)V", 0x00090684, bytes.fromhex("ff8303d1")),  # sub sp, sp, #0xe0
    ("sVMbOPAtE.krjUyALI(Activity)V", 0x0008F4B0, bytes.fromhex("ff4302d1")),  # sub sp, sp, #0x90
]


def enc_bl(src: int, dst: int) -> int:
    diff = (dst - src) >> 2
    assert -(1 << 25) <= diff < (1 << 25)
    return 0x94000000 | (diff & 0x3FFFFFF)


def enc_cbz_x(src: int, dst: int, rt: int) -> int:
    diff = (dst - src) >> 2
    assert -(1 << 18) <= diff < (1 << 18)
    return 0xB4000000 | ((diff & 0x7FFFF) << 5) | rt


def enc_bne(src: int, dst: int) -> int:
    diff = (dst - src) >> 2
    assert -(1 << 18) <= diff < (1 << 18)
    return 0x54000001 | ((diff & 0x7FFFF) << 5)


def build_skip_pos_cave(
    cave: int, ret_addr: int, fn_set_active: int, fn_get_tf: int, fn_get_lpos: int, fn_set_lpos: int
) -> bytes:
    done = cave + 18 * 4
    insns = [
        enc_bl(cave + 0, fn_set_active),     # bl   GameObject.SetActive(true)
        0xF9403A60,                          # ldr  x0, [x19, #0x70] (SkipButton)
        enc_cbz_x(cave + 8, done, 0),        # cbz  x0, done
        0xAA1F03E1,                          # mov  x1, xzr
        enc_bl(cave + 16, fn_get_tf),        # bl   Component.get_transform
        enc_cbz_x(cave + 20, done, 0),       # cbz  x0, done
        0xAA0003F4,                          # mov  x20, x0
        0xAA1F03E1,                          # mov  x1, xzr
        enc_bl(cave + 32, fn_get_lpos),      # bl   Transform.get_localPosition -> (s0, s1, s2)
        0x1E202048,                          # fcmp s2, #0.0
        enc_bne(cave + 40, done),            # b.ne done (already shifted)
        0x52A85B88,                          # movz w8, #0x42dc, lsl #16 (110.0f)
        0x1E270103,                          # fmov s3, w8
        0x1E233821,                          # fsub s1, s1, s3 (y -= 110.0f)
        0x1E2E1002,                          # fmov s2, #1.0 (idempotent sentinel)
        0xAA1403E0,                          # mov  x0, x20
        0xAA1F03E1,                          # mov  x1, xzr
        enc_bl(cave + 68, fn_set_lpos),      # bl   Transform.set_localPosition
        enc_b(done, ret_addr),               # b    ret_addr
    ]
    return pack_insns(insns)

APK_TUT_LAUNCH_OFF = 0x0055B3BC
APK_TUT_LAUNCH_ORIG = bytes.fromhex("a1010054")  # b.ne #0x55b3f0

APK_TUT_POPUP_OFFS = [
    ("ShopView.TutorialOnInit",                   0x00604B90),
    ("RandomView.TutorialOnInit",                 0x005ECDEC),
    ("ArenaShopView.TutorialOnInit",              0x0072B674),
    ("BattleDeckView.ShowPlayCardTutorial",       0x0072FAE8),
    ("BattleDeckView.ShowPlayMeleeCardTutorial",  0x0072FE7C),
    ("ModeView.Tutorial_FirstModePanel",          0x005DAA60),
    ("ModeView.Tutorial_FirstModePanel_Steam",    0x005DACB4),
]


def enc_b(src: int, dst: int) -> int:
    diff = (dst - src) >> 2
    assert -(1 << 25) <= diff < (1 << 25)
    return 0x14000000 | (diff & 0x3FFFFFF)


def pack_insns(insns: list[int]) -> bytes:
    return b"".join(struct.pack("<I", i) for i in insns)


def _java_env():
    env = os.environ.copy()
    env["JAVA_HOME"] = JAVA_HOME
    env["PATH"] = os.path.join(JAVA_HOME, "bin") + ":" + env.get("PATH", "")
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


def patch_libil2cpp(so: bytearray, mult: int = 3) -> None:
    # 1. 3x In-Run Coins (gains only; spending untouched)
    assert bytes(so[0x0054E6C8:0x0054E6CC]) == bytes.fromhex("f303012a")
    assert bytes(so[CAVE_ADDR : CAVE_ADDR + 16]) == b"\x00" * 16
    so[0x0054E6C8:0x0054E6CC] = struct.pack("<I", enc_b(0x0054E6C8, CAVE_ADDR))
    mult_add = {
        1: 0x2A0103F3,  # mov w19, w1
        2: 0x0B010033,  # add w19, w1, w1
        3: 0x0B010433,  # add w19, w1, w1, lsl #1
        5: 0x0B010833,  # add w19, w1, w1, lsl #2
    }[mult]
    so[CAVE_ADDR : CAVE_ADDR + 16] = pack_insns([
        0x7100003F,                         # cmp  w1, #0
        mult_add,                           # add  w19, w1, w1, lsl #1 (3x)
        0x1A81C273,                         # csel w19, w19, w1, gt
        enc_b(CAVE_ADDR + 12, 0x0054E6CC),  # b    0x0054E6CC
    ])

    # 2. +1 Card Draw per turn (cap raised 6 -> 7)
    orig_draw = bytes.fromhex("1f190071c9008052f37b41a908b1891a1f05007100c59f1a")
    assert bytes(so[0x0057102C:0x00571044]) == orig_draw
    so[0x0057102C:0x00571044] = pack_insns([
        0x11000508,  # add  w8, w8, #1
        0x528000E9,  # mov  w9, #7
        0xA9417BF3,  # ldp  x19, x30, [sp, #0x10]
        0x71001D1F,  # cmp  w8, #7
        0x1A89B100,  # csel w0, w8, w9, lt
        NOP,         # nop
    ])

    # 3. Always-On "Skip" button on Reward screens + shift down 110px below coin counter
    assert bytes(so[0x005F4C54:0x005F4C58]) == bytes.fromhex("14040034")
    so[0x005F4C54:0x005F4C58] = struct.pack("<I", NOP)
    # Hook SetActive(true) @ 0x005F4C60 (bl #0xdfcf3c) -> b SKIP_POS_CAVE
    assert bytes(so[0x005F4C60:0x005F4C64]) == bytes.fromhex("b7202094")
    assert bytes(so[SKIP_POS_CAVE : SKIP_POS_CAVE + 76]) == b"\x00" * 76
    so[0x005F4C60:0x005F4C64] = struct.pack("<I", enc_b(0x005F4C60, SKIP_POS_CAVE))
    so[SKIP_POS_CAVE : SKIP_POS_CAVE + 76] = build_skip_pos_cave(
        SKIP_POS_CAVE, 0x005F4C64, 0x00DFCF3C, 0x00E01DA0, 0x00E1E220, 0x00E1E2AC
    )

    # 4. +2 Relic Slots (vanilla 5 -> 7, native UI max)
    orig_relic = bytes.fromhex("1f1d0071e900805208b1891a007da80a")
    assert bytes(so[0x005713F4:0x00571404]) == orig_relic
    so[0x005713F4:0x00571404] = pack_insns([
        0x11000908,  # add  w8, w8, #2
        0x71001D1F,  # cmp  w8, #7
        0x528000E9,  # mov  w9, #7
        0x1A89B100,  # csel w0, w8, w9, lt
    ])

    # 5. No Sailing AP Drain
    assert bytes(so[0x005C2CE8:0x005C2CEC]) == bytes.fromhex("a802164b")
    so[0x005C2CE8:0x005C2CEC] = bytes.fromhex("e803152a")  # mov w8, w21

    # 6. Disable Tutorial (skip forced launch tutorial + silence all 7 in-game tutorial popups)
    assert bytes(so[APK_TUT_LAUNCH_OFF : APK_TUT_LAUNCH_OFF + 4]) == APK_TUT_LAUNCH_ORIG
    so[APK_TUT_LAUNCH_OFF : APK_TUT_LAUNCH_OFF + 4] = struct.pack("<I", NOP)
    for _, toff in APK_TUT_POPUP_OFFS:
        so[toff : toff + 4] = struct.pack("<I", RET)


def patch_libstub(stub: bytearray) -> None:
    for label, off, orig in APKVISION_NAG_SITES:
        assert bytes(stub[off : off + 4]) == orig, f"Unexpected bytes at {label} @ {off:#x}"
        stub[off : off + 4] = struct.pack("<I", RET)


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
    import capstone

    print("\n[VERIFY] Checking zipalign -c 4...")
    subprocess.run([os.path.join(BUILD_TOOLS, "zipalign"), "-c", "4", apk_path], check=True)

    print("[VERIFY] Checking apksigner verify --verbose...")
    subprocess.run(
        [os.path.join(BUILD_TOOLS, "apksigner"), "verify", "--verbose", apk_path],
        check=True,
        env=_java_env(),
    )

    print("[VERIFY] Reading back patched libil2cpp.so from final APK...")
    with zipfile.ZipFile(apk_path, "r") as z:
        so = z.read(SO_NAME)
    md = capstone.Cs(capstone.CS_ARCH_ARM64, capstone.CS_MODE_ARM)
    checks = [
        ("ChangeCoin hook",           0x0054E6C8, 0x0054E6CC),
        ("ChangeCoin 3x cave",        CAVE_ADDR,  CAVE_ADDR + 16),
        ("get_HandCardNum (+1 draw)", 0x0057102C, 0x00571044),
        ("RefreshSkipButtonActive",   0x005F4C54, 0x005F4C64),
        ("SkipButton shift cave",     SKIP_POS_CAVE, SKIP_POS_CAVE + 76),
        ("get_RelicsMax (+2 slots)",  0x005713F4, 0x00571404),
        ("No Sailing AP Drain",       0x005C2CE8, 0x005C2CEC),
        ("Skip Launch Tutorial",      APK_TUT_LAUNCH_OFF, APK_TUT_LAUNCH_OFF + 4),
    ]
    for lbl, s, e in checks:
        ins_str = "; ".join(f"{ins.mnemonic} {ins.op_str}" for ins in md.disasm(so[s:e], s))
        print(f"  [OK] {lbl:26s} @ {s:#010x}: {ins_str}")
    for tname, toff in APK_TUT_POPUP_OFFS:
        assert so[toff : toff + 4] == struct.pack("<I", RET), f"Popup {tname} not patched!"
    print(f"  [OK] Tutorial popups silenced: all {len(APK_TUT_POPUP_OFFS)} methods -> ret")

    print("[VERIFY] Reading back patched libstub.so from final APK...")
    with zipfile.ZipFile(apk_path, "r") as z:
        stub = z.read(STUB_SO_NAME)
    for label, off, _ in APKVISION_NAG_SITES:
        ins_str = "; ".join(f"{ins.mnemonic} {ins.op_str}" for ins in md.disasm(stub[off : off + 4], off))
        assert stub[off : off + 4] == struct.pack("<I", RET), f"ApkVision site {label} not patched!"
        print(f"  [OK] {label:32s} @ {off:#010x}: {ins_str}")
    print("[VERIFY] APK PASSED alignment, v1/v2/v3 signature, and ARM64 readback checks!")


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--mult", type=int, choices=[1, 2, 3, 5], default=3)
    args = ap.parse_args()

    version = open(os.path.join(DIR, "VERSION"), "r", encoding="utf-8").read().strip()
    os.makedirs(OUT_DIR, exist_ok=True)

    with zipfile.ZipFile(SRC_APK, "r") as z:
        so = bytearray(z.read(SO_NAME))
        stub = bytearray(z.read(STUB_SO_NAME))

    patch_libil2cpp(so, mult=args.mult)
    patch_libstub(stub)
    print(f"Patched {SO_NAME} + {STUB_SO_NAME} (v{version}): {args.mult}x coins, +1 card draw, always-on Skip, +2 relic slots, no sailing AP drain, no tutorials, no ApkVision redirect/banner")

    raw_apk = os.path.join(OUT_DIR, f".tmp_po_mod{version}_raw.apk")
    aligned_apk = os.path.join(OUT_DIR, f".tmp_po_mod{version}_aligned.apk")
    signed_apk = os.path.join(OUT_DIR, f"PiratesOutlaws_v4.13_mod{version}.apk")

    print("Repacking APK...")
    repack_apk_raw(SRC_APK, raw_apk, {SO_NAME: bytes(so), STUB_SO_NAME: bytes(stub)})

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
