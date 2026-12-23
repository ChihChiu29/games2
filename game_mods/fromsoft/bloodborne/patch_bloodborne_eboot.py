#!/usr/bin/env python3
"""Patch Bloodborne (CUSA03173 v1.09) eboot.bin with:
  - Natural HP Regen (~2% MaxHP/sec @ 60fps)
  - 2x Blood Echoes from enemies & bosses
  - +100 Discovery (ItemLot drops + Status screen)

Usage:
    python patch_bloodborne_eboot.py /path/to/eboot.bin
    python patch_bloodborne_eboot.py --restore /path/to/eboot.bin
"""
import os
import shutil
import sys

SEG1_OFF = 0x28eb0

PATCHES = [
    ("HP Regen",        0x18ca33f, bytes.fromhex("e89ccf1800"), bytes.fromhex("e8ac8c8efe"), 0x1b2ff0, bytes.fromhex("53e8ea428a01488b057bb838054885c00f8482000000488b58604885db74794939de7574488b8bb00300004885c97468488b49204885c9745f8b81f800000085c07e554c8d05022b2305458b0841ffc14183f914723f4531c94589088b91fc00000039d07d324189c24189d389d099b996000000f7f985c07f05b8010000004401d04439d8410f4fc34889df89c6e8bd9c7001eb034589085bc3")),
    ("2x Blood Echoes", 0x18fc66b, bytes.fromhex("c5fa1155ec"), bytes.fromhex("e8506a8bfe"), 0x1b30c0, bytes.fromhex("c5ea58d2c5fa1155ecc3")),
    ("+100 Disc Drop",  0x158191b, bytes.fromhex("c5f258c0c5f057c9c5fa5fc1c3"), bytes.fromhex("e9c017c3fe9090909090909090"), 0x1b30e0, bytes.fromhex("c5f258c0c5fa5805d4397704c5f057c9c5fa5fc1c3")),
    ("+100 Disc UI",    0x1581a1b, bytes.fromhex("c5f258c0c5fa590de9503a03"), bytes.fromhex("e9f016c3fe90909090909090"), 0x1b3110, bytes.fromhex("c5f258c0c5fa5805a4397704c5fa590dec397704e9fee83c01")),
]


def main():
    args = sys.argv[1:]
    restore = False
    if args and args[0] == "--restore":
        restore = True
        args = args[1:]
    if len(args) != 1:
        print("Usage: python patch_bloodborne_eboot.py [--restore] <path_to_eboot.bin>")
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
        already = 0
        orig_cnt = 0
        for name, hook_va, orig_h, new_h, _, _ in PATCHES:
            f.seek(SEG1_OFF + hook_va)
            cur = f.read(len(orig_h))
            if cur == new_h:
                already += 1
            elif cur == orig_h:
                orig_cnt += 1
            else:
                print(f"ERROR: Unexpected bytes at {name} hook {hook_va:#x}: {cur.hex()} (expected {orig_h.hex()})")
                sys.exit(1)

        if already == len(PATCHES):
            caves_match = True
            for _, _, _, _, cave_va, cave_data in PATCHES:
                f.seek(SEG1_OFF + cave_va)
                if f.read(len(cave_data)) != cave_data:
                    caves_match = False
                    break
            if caves_match:
                print("Already patched!")
                return
            for _, _, _, _, cave_va, cave_data in PATCHES:
                f.seek(SEG1_OFF + cave_va)
                f.write(cave_data)
            print("Updated cave instructions in already-hooked eboot.bin!")
            return

        if orig_cnt != len(PATCHES):
            print("ERROR: Partially patched eboot.bin detected! Run --restore first before re-patching.")
            sys.exit(1)

        if not os.path.exists(bak):
            shutil.copy2(path, bak)
            print(f"Created backup: {bak}")

        for name, hook_va, _, new_h, cave_va, cave_data in PATCHES:
            f.seek(SEG1_OFF + cave_va)
            f.write(cave_data)
            f.seek(SEG1_OFF + hook_va)
            f.write(new_h)

    print(f"Successfully patched {path} with Natural HP Regen + 2x Blood Echoes + +100 Discovery!")


if __name__ == "__main__":
    main()
