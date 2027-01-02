#!/usr/bin/env python3
"""
Dead Cells (PC) No-Timer Mod Patcher
Patches embedded HashLink v4 bytecode (HLBOOT.DAT) in deadcells.exe and deadcells_gl.exe
so all timed doors, timed items, and speedrun blueprint unlocks succeed regardless of
elapsed run time, while keeping achievements, skill cooldowns, traps, elevators,
Malaise, and Daily Challenge completely intact.
"""

import argparse
import os
import sys
import zipfile
from pathlib import Path

TOOLS_DIR = Path(__file__).resolve().parent / "tools"
sys.path.insert(0, str(TOOLS_DIR))
from hl_disasm import load_hl_from_exe, HLCode, HF64

OP_JNOTLT = 54   # JNotLt  rA, rB -> off
OP_JNOTGTE = 55  # JNotGte rA, rB -> off
OP_JEQ = 56      # JEq     rA, rB -> off
OP_JNOTEQ = 57   # JNotEq  rA, rB -> off
OP_JSLTE = 51    # JSLte   rA, rB -> off
OP_JSGT = 50     # JSGt    rA, rB -> off


def encode_index(v: int) -> bytes:
    """Encode a HashLink signed/unsigned varint index."""
    if 0 <= v < 128:
        return bytes([v])
    neg = v < 0
    av = -v if neg else v
    if av < 0x2000:
        b0 = 0x80 | (0x20 if neg else 0) | ((av >> 8) & 0x1F)
        b1 = av & 0xFF
        return bytes([b0, b1])
    b0 = 0xC0 | (0x20 if neg else 0) | ((av >> 24) & 0x1F)
    return bytes([b0, (av >> 16) & 0xFF, (av >> 8) & 0xFF, av & 0xFF])


def make_jump_patch(hl: HLCode, fn: dict, op_idx: int, new_opcode: int, reason: str):
    """Build an in-place same-length jump patch turning Jcc rA, rB -> off into new_opcode rA, rA -> off."""
    op_pos, op_len, op_code, op_name, args = fn["ops"][op_idx]
    rA, rB, off = args
    assert fn["regs"][rA] < len(hl.types) and hl.types[fn["regs"][rA]]["kind"] == HF64, (
        f"Expected F64 register for r{rA} in {hl.func_name(fn['findex'])}[{op_idx}]"
    )
    orig_bytes = hl.data[op_pos:op_pos + op_len]
    new_bytes = bytes([new_opcode]) + encode_index(rA) + encode_index(rA) + encode_index(off)
    assert len(new_bytes) == op_len, (
        f"Byte length mismatch at {hl.func_name(fn['findex'])}[{op_idx}]: {len(new_bytes)} != {op_len}"
    )
    assert orig_bytes != new_bytes, f"No-op patch at {hl.func_name(fn['findex'])}[{op_idx}]"
    return {
        "func": hl.func_name(fn["findex"]),
        "op_idx": op_idx,
        "hl_offset": op_pos,
        "file_offset": hl.base_file_offset + op_pos,
        "orig": orig_bytes,
        "new": new_bytes,
        "orig_desc": f"{op_name} r{rA}, r{rB} -> [{op_idx + 1 + off}]",
        "new_desc": f"{'JEq' if new_opcode == OP_JEQ else 'JNotEq'} r{rA}, r{rA} -> [{op_idx + 1 + off}]",
        "reason": reason,
    }


def find_patches(hl: HLCode):
    """Locate all timer-unlock check sites dynamically by class/method and bytecode pattern."""
    by_name = {hl.func_name(fn["findex"]): fn for fn in hl.functions}
    patches = []

    # 1. Passage Timed Doors (2:00 / 8:00 / 15:00 etc.) -> ChallengeZDoor.checkChallengeCondition
    fn = by_name["en.inter.zdoor.ChallengeZDoor.checkChallengeCondition"]
    ops = fn["ops"]
    found = 0
    for i, (_, _, opc, opn, args) in enumerate(ops):
        if opc == OP_JNOTGTE and i >= 2:
            # Preceded by Float r17 = 0.0 (after clamping remaining = max(0, limit - gameTimeS))
            prev_op = ops[i - 1]
            if prev_op[3] == "Float" and hl.floats[prev_op[4][1]] == 0.0 and prev_op[4][0] == args[0]:
                # Verify target block increments timedDoorChallSucceeded
                target = i + 1 + args[2]
                window = ops[target:target + 15]
                if any(
                    o[3] == "Field" and hl._field_name(o[4][1], o[4][2], fn) == "timedDoorChallSucceeded"
                    for o in window
                ):
                    patches.append(make_jump_patch(
                        hl, fn, i, OP_JEQ,
                        "Passage Timed Door (ChallengeZDoor): always succeed & permaOpen + achievement"
                    ))
                    found += 1
    assert found == 1, f"Expected 1 patch in ChallengeZDoor.checkChallengeCondition, found {found}"

    # 2. Lighthouse / Servants Speedrun Outfit Blueprint -> en.AmazonManager.checkSanicAchievement
    fn = by_name["en.AmazonManager.checkSanicAchievement"]
    ops = fn["ops"]
    found = 0
    for i, (_, _, opc, opn, args) in enumerate(ops):
        if opc == OP_JSLTE and i + 4 < len(ops):
            # JSLte r3, r14 -> +2 (Bool r2 = True; SetThis shouldDropSanicBlueprint = r2)
            if (
                args[2] == 2
                and ops[i + 1][3] == "Bool" and ops[i + 1][4][1] == 0
                and ops[i + 3][3] == "Bool" and ops[i + 3][4][1] == 1
                and ops[i + 4][3] == "SetThis"
                and hl._field_name(0, ops[i + 4][4][0], fn) == "shouldDropSanicBlueprint"
            ):
                patches.append(make_jump_patch(
                    hl, fn, i, OP_JEQ,
                    "Lighthouse/Servants speedrun blueprint: always set shouldDropSanicBlueprint = true"
                ))
                found += 1
    assert found == 1, f"Expected 1 patch in en.AmazonManager.checkSanicAchievement, found {found}"

    # 3. In-biome TimedDoor (en.inter.door.TimedDoor.*)
    # 3a. TimedDoor.onActivate: skip "too late" branch
    fn = by_name["en.inter.door.TimedDoor.onActivate"]
    ops = fn["ops"]
    found = 0
    for i, (_, _, opc, opn, args) in enumerate(ops):
        if (
            opc == OP_JNOTGTE and i >= 8
            and ops[i - 1][3] == "Float" and hl.floats[ops[i - 1][4][1]] == 0.0
            and ops[i - 7][3] == "Sub"
            and ops[i - 8][3] == "Field" and hl._field_name(ops[i - 8][4][1], ops[i - 8][4][2], fn) == "gameTimeS"
        ):
            patches.append(make_jump_patch(
                hl, fn, i, OP_JEQ,
                "TimedDoor.onActivate: always treat remaining time > 0 (never show 'too late')"
            ))
            found += 1
    assert found == 1, f"Expected 1 patch in TimedDoor.onActivate, found {found}"

    # 3b. TimedDoor.postUpdate: always show open door glow
    fn = by_name["en.inter.door.TimedDoor.postUpdate"]
    ops = fn["ops"]
    found = 0
    for i, (_, _, opc, opn, args) in enumerate(ops):
        if (
            opc == OP_JNOTLT and i >= 8
            and ops[i - 1][3] == "Float" and hl.floats[ops[i - 1][4][1]] == 0.0
            and ops[i - 7][3] == "Sub"
            and ops[i - 8][3] == "Field" and hl._field_name(ops[i - 8][4][1], ops[i - 8][4][2], fn) == "gameTimeS"
        ):
            patches.append(make_jump_patch(
                hl, fn, i, OP_JNOTEQ,
                "TimedDoor.postUpdate: always render open door glow"
            ))
            found += 1
    assert found == 1, f"Expected 1 patch in TimedDoor.postUpdate, found {found}"

    # 3c. TimedDoor.updateDoorLights: always show open (green) lights
    fn = by_name["en.inter.door.TimedDoor.updateDoorLights"]
    ops = fn["ops"]
    found = 0
    for i, (_, _, opc, opn, args) in enumerate(ops):
        if (
            opc == OP_JNOTLT and i >= 8
            and ops[i - 1][3] == "Float" and hl.floats[ops[i - 1][4][1]] == 0.0
            and ops[i - 7][3] == "Sub"
            and ops[i - 8][3] == "Field" and hl._field_name(ops[i - 8][4][1], ops[i - 8][4][2], fn) == "gameTimeS"
        ):
            patches.append(make_jump_patch(
                hl, fn, i, OP_JNOTEQ,
                "TimedDoor.updateDoorLights: always render open door lights"
            ))
            found += 1
    assert found == 1, f"Expected 1 patch in TimedDoor.updateDoorLights, found {found}"

    # 3d. TimedDoor.fixedUpdate: never condemn door + always open on approach
    fn = by_name["en.inter.door.TimedDoor.fixedUpdate"]
    ops = fn["ops"]
    found_condemn = 0
    found_open = 0
    for i, (_, _, opc, opn, args) in enumerate(ops):
        if opc == OP_JNOTGTE and i >= 2:
            if (
                ops[i - 1][3] == "GetThis" and hl._field_name(0, ops[i - 1][4][1], fn) == "limitS"
                and ops[i - 2][3] == "Field" and hl._field_name(ops[i - 2][4][1], ops[i - 2][4][2], fn) == "gameTimeS"
            ):
                patches.append(make_jump_patch(
                    hl, fn, i, OP_JEQ,
                    "TimedDoor.fixedUpdate: never condemn/lock door when gameTimeS >= limitS"
                ))
                found_condemn += 1
        elif opc == OP_JSGT and i >= 8 and i + 3 < len(ops):
            if (
                ops[i - 1][3] == "Float" and hl.floats[ops[i - 1][4][1]] == 0.0
                and ops[i + 1][3] == "Bool" and ops[i + 1][4][1] == 0
                and ops[i + 3][3] == "Bool" and ops[i + 3][4][1] == 1
                and ops[i - 7][3] == "Sub"
            ):
                patches.append(make_jump_patch(
                    hl, fn, i, OP_JEQ,
                    "TimedDoor.fixedUpdate: always allow opening door on hero approach"
                ))
                found_open += 1
    assert found_condemn == 1 and found_open == 1, (
        f"Expected 1 condemn + 1 open patch in TimedDoor.fixedUpdate, got {found_condemn}/{found_open}"
    )

    # 4. In-biome TimedItem (en.inter.TimedItem.*)
    timed_item_jsgt_funcs = [
        ("en.inter.TimedItem.updateRender", 3),
        ("en.inter.TimedItem.minimapTracking", 1),
        ("en.inter.TimedItem.onFocus", 1),
        ("en.inter.TimedItem.onActivate", 1),
        ("en.inter.TimedItem.postUpdate", 1),
        ("en.inter.TimedItem.fixedUpdate", 1),
    ]
    for fname, expected in timed_item_jsgt_funcs:
        fn = by_name[fname]
        ops = fn["ops"]
        found = 0
        for i, (_, _, opc, opn, args) in enumerate(ops):
            if opc == OP_JSGT and i >= 8 and i + 3 < len(ops):
                if (
                    ops[i - 1][3] == "Float" and hl.floats[ops[i - 1][4][1]] == 0.0
                    and ops[i + 1][3] == "Bool" and ops[i + 1][4][1] == 0
                    and ops[i + 3][3] == "Bool" and ops[i + 3][4][1] == 1
                    and ops[i - 7][3] == "Sub"
                ):
                    patches.append(make_jump_patch(
                        hl, fn, i, OP_JEQ,
                        f"{fname}: always treat TimedItem as available"
                    ))
                    found += 1
        assert found == expected, f"Expected {expected} JSGt patches in {fname}, found {found}"

    # TimedItem.fixedUpdate: never miss/lock item when gameTimeS >= limitS
    fn = by_name["en.inter.TimedItem.fixedUpdate"]
    ops = fn["ops"]
    found = 0
    for i, (_, _, opc, opn, args) in enumerate(ops):
        if opc == OP_JNOTGTE and i >= 2:
            if (
                ops[i - 1][3] == "GetThis" and hl._field_name(0, ops[i - 1][4][1], fn) == "limitS"
                and ops[i - 2][3] == "Field" and hl._field_name(ops[i - 2][4][1], ops[i - 2][4][2], fn) == "gameTimeS"
            ):
                patches.append(make_jump_patch(
                    hl, fn, i, OP_JEQ,
                    "TimedItem.fixedUpdate: never lock/miss TimedItem when gameTimeS >= limitS"
                ))
                found += 1
    assert found == 1, f"Expected 1 JNotGte patch in TimedItem.fixedUpdate, found {found}"

    return patches


def patch_exe(src_path: Path, dst_path: Path):
    print(f"\n=== Patching {src_path.name} ===")
    hl = load_hl_from_exe(str(src_path))
    patches = find_patches(hl)
    print(f"Located {len(patches)} patch sites in {src_path.name}:")

    raw = bytearray(src_path.read_bytes())
    for p in patches:
        fo = p["file_offset"]
        actual = bytes(raw[fo:fo + len(p["orig"])])
        assert actual == p["orig"], (
            f"Byte mismatch at {hex(fo)} in {src_path.name}: expected {p['orig'].hex()}, got {actual.hex()}"
        )
        raw[fo:fo + len(p["new"])] = p["new"]
        print(f"  {p['func']}[{p['op_idx']}] @ file {fo:#x}: {p['orig_desc']} -> {p['new_desc']}")

    dst_path.parent.mkdir(parents=True, exist_ok=True)
    dst_path.write_bytes(raw)
    assert len(raw) == src_path.stat().st_size, "Output EXE size changed unexpectedly!"

    # Verify by re-parsing the patched EXE's HLBOOT.DAT from scratch!
    hl_check = load_hl_from_exe(str(dst_path))
    by_name_check = {hl_check.func_name(fn["findex"]): fn for fn in hl_check.functions}
    for p in patches:
        fn_c = by_name_check[p["func"]]
        op_pos, op_len, opc, opn, args = fn_c["ops"][p["op_idx"]]
        assert hl_check.data[op_pos:op_pos + op_len] == p["new"], f"Verification failed at {p['func']}[{p['op_idx']}]"
        assert opn in ("JEq", "JNotEq") and args[0] == args[1], f"Unexpected verified op: {opn} {args}"
    print(f"Verified {dst_path.name}: re-parsed all {len(hl_check.functions)} HL functions cleanly, all {len(patches)} sites confirmed!")
    return patches


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--orig-dir", required=True)
    ap.add_argument("--output-zip", required=True)
    ap.add_argument("--version", required=True)
    args = ap.parse_args()

    orig_dir = Path(args.orig_dir)
    out_zip = Path(args.output_zip)
    tmp_dir = out_zip.parent / "_tmp_stage"
    tmp_dir.mkdir(parents=True, exist_ok=True)

    dx_out = tmp_dir / "deadcells.exe"
    gl_out = tmp_dir / "deadcells_gl.exe"
    patch_exe(orig_dir / "deadcells.exe", dx_out)
    patch_exe(orig_dir / "deadcells_gl.exe", gl_out)

    readme_txt = (
        f"Dead Cells (PC v2026.06.19) - No-Timer Mod v{args.version}\n"
        f"====================================================\n\n"
        f"What this mod does:\n"
        f"- Passage Timed Doors (2:00 / 8:00 / 15:00 etc.) ALWAYS open regardless of run time,\n"
        f"  granting full Cells, Gold, Gear, Blueprints, and the Timed Door achievement.\n"
        f"- In-biome Timed Doors and Timed Items NEVER expire or lock.\n"
        f"- Lighthouse / Servants speedrun outfit blueprint ALWAYS drops on defeat.\n"
        f"- Achievements remain 100% enabled (no Custom Mode or Workshop mod flag).\n"
        f"- Skill cooldowns, traps, elevators, Malaise, Kill-Streak doors, and Daily Challenge\n"
        f"  are completely untouched.\n\n"
        f"Installation:\n"
        f"1. Back up your original deadcells.exe and deadcells_gl.exe in your Dead Cells game folder.\n"
        f"2. Copy deadcells.exe and deadcells_gl.exe from this zip into your Dead Cells game folder,\n"
        f"   replacing the originals.\n"
        f"3. Launch the game normally (DirectX or OpenGL).\n"
    )

    out_zip.parent.mkdir(parents=True, exist_ok=True)
    with zipfile.ZipFile(out_zip, "w", compression=zipfile.ZIP_DEFLATED, compresslevel=6) as zf:
        zf.write(dx_out, "deadcells.exe")
        zf.write(gl_out, "deadcells_gl.exe")
        zf.writestr("README.txt", readme_txt)

    # Clean up staging files so release/ contains ONLY the .zip
    dx_out.unlink()
    gl_out.unlink()
    tmp_dir.rmdir()
    print(f"\nPackaged {out_zip} ({out_zip.stat().st_size:,} bytes)")


if __name__ == "__main__":
    main()
