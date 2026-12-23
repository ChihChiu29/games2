#!/usr/bin/env python3
"""Patch Demon's Souls (PS5 Remake / KytyPS5) eboot.bin with:
  - Natural HP & MP Regen (~2%/sec @ 60fps)
  - 2x Soul Drops from enemies & bosses
  - +100 Item Discovery (~2x drop rate)

Usage:
    python patch_demonsouls_eboot.py /path/to/eboot.bin
    python patch_demonsouls_eboot.py --restore /path/to/eboot.bin
"""
import os
import shutil
import sys

SEG1_OFF       = 0xfe50
HOOK_VA        = 0x374ee6
ORIG_HOOK      = bytes.fromhex("e80511fbff")
NEW_HOOK       = bytes.fromhex("e8d573d6ff")
CAVE_VA        = 0xdc2c0
CAVE_DATA      = bytes.fromhex("53e82a9d2400488b05ab306f024885c00f84b5000000483b98580200000f85a80000008b831007000085c00f8e9a0000004c8d0558f36a02458b0841ffc14183f9140f82800000004531c94589088b931807000039d07d2d4189c24189d389d099b996000000f7f985c07f05b8010000004401d04439d8410f4fc34889df89c6e84b9524008b831c0700008b932007000085d27e3639d07d324189c24189d389d099b996000000f7f985c07f05b8010000004401d04439d8410f4fc34889df89c6e85a962400eb034589085bc3")

SOUL_HOOK_VA   = 0x37a8cb
SOUL_ORIG_HOOK = bytes.fromhex("e870310600")
SOUL_NEW_HOOK  = bytes.fromhex("e8c01ad6ff")
SOUL_CAVE_VA   = 0xdc390
SOUL_CAVE_DATA = bytes.fromhex("4883ec08e8a7163000c5fa58c04883c408c3")

DROP_HOOK_VA   = 0x301926
DROP_ORIG_HOOK = bytes.fromhex("4883c4085b5dc3")
DROP_NEW_HOOK  = bytes.fromhex("e985aaddff9090")
DROP_CAVE_VA   = 0xdc3b0
DROP_CAVE_DATA = bytes.fromhex("c5fa58056c1d2a024883c4085b5dc3")


def main():
    args = sys.argv[1:]
    restore = False
    if args and args[0] == "--restore":
        restore = True
        args = args[1:]
    if len(args) != 1:
        print("Usage: python patch_demonsouls_eboot.py [--restore] <path_to_eboot.bin>")
        sys.exit(1)

    path = args[0]
    bak = path + ".bak"

    if restore:
        if not os.path.exists(bak):
            print(f"Backup not found: {bak}")
            sys.exit(1)
        shutil.copy2(bak, path)
        print(f"Restored {path} from {bak}")
        return

    with open(path, "r+b") as f:
        f.seek(SEG1_OFF + HOOK_VA)
        cur1 = f.read(len(ORIG_HOOK))
        f.seek(SEG1_OFF + SOUL_HOOK_VA)
        cur2 = f.read(len(SOUL_ORIG_HOOK))
        f.seek(SEG1_OFF + DROP_HOOK_VA)
        cur3 = f.read(len(DROP_ORIG_HOOK))

        if cur1 == NEW_HOOK and cur2 == SOUL_NEW_HOOK and cur3 == DROP_NEW_HOOK:
            f.seek(SEG1_OFF + CAVE_VA)
            c1 = f.read(len(CAVE_DATA))
            f.seek(SEG1_OFF + SOUL_CAVE_VA)
            c2 = f.read(len(SOUL_CAVE_DATA))
            f.seek(SEG1_OFF + DROP_CAVE_VA)
            c3 = f.read(len(DROP_CAVE_DATA))
            if c1 == CAVE_DATA and c2 == SOUL_CAVE_DATA and c3 == DROP_CAVE_DATA:
                print("Already patched!")
                return
            f.seek(SEG1_OFF + CAVE_VA)
            f.write(CAVE_DATA)
            f.seek(SEG1_OFF + SOUL_CAVE_VA)
            f.write(SOUL_CAVE_DATA)
            f.seek(SEG1_OFF + DROP_CAVE_VA)
            f.write(DROP_CAVE_DATA)
            print("Updated cave instructions in already-hooked eboot.bin!")
            return
        if cur1 != ORIG_HOOK:
            print(f"ERROR: Unexpected bytes at hook 1 {HOOK_VA:#x}: {cur1.hex()} (expected {ORIG_HOOK.hex()})")
            sys.exit(1)
        if cur2 != SOUL_ORIG_HOOK:
            print(f"ERROR: Unexpected bytes at hook 2 {SOUL_HOOK_VA:#x}: {cur2.hex()} (expected {SOUL_ORIG_HOOK.hex()})")
            sys.exit(1)
        if cur3 != DROP_ORIG_HOOK:
            print(f"ERROR: Unexpected bytes at hook 3 {DROP_HOOK_VA:#x}: {cur3.hex()} (expected {DROP_ORIG_HOOK.hex()})")
            sys.exit(1)

        if not os.path.exists(bak):
            shutil.copy2(path, bak)
            print(f"Created backup: {bak}")

        f.seek(SEG1_OFF + CAVE_VA)
        f.write(CAVE_DATA)
        f.seek(SEG1_OFF + HOOK_VA)
        f.write(NEW_HOOK)

        f.seek(SEG1_OFF + SOUL_CAVE_VA)
        f.write(SOUL_CAVE_DATA)
        f.seek(SEG1_OFF + SOUL_HOOK_VA)
        f.write(SOUL_NEW_HOOK)

        f.seek(SEG1_OFF + DROP_CAVE_VA)
        f.write(DROP_CAVE_DATA)
        f.seek(SEG1_OFF + DROP_HOOK_VA)
        f.write(DROP_NEW_HOOK)

    print(f"Successfully patched {path} with Natural HP & MP Regen + 2x Soul Drops + +100 Item Discovery!")


if __name__ == "__main__":
    main()
