#!/usr/bin/env python3
r"""
patch_samsho.py - Patch Samurai Shodown Anthology (PSP):
  1. Enable Samurai Shodown V Special (sho5s) in BOOT.BIN/EBOOT.BIN (replaces Slot 0 sho1)
  2. Patch SamSho II (roms\sho2\sho2.ppr) 68000 ROM:
     - True Fisher-Yates randomized opponents across all 15 playable fighters
     - Flat-ish CPU difficulty curve across all 8 selectable Difficulty levels
     - Endless Survival mode (hold D button when confirming character)
     - Keyboard-friendly simplified special & super/weapon-break motions (all 18 chars)
  3. Repack SHOROM.POD (POD4) with patched sho2.ppr (comp=0) and run full static verification.
"""

import os
import struct
import sys
import zlib

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from pod4_tool import extract_file, read_pod4_index
from patch_sho345 import patch_sho3, patch_sho4, patch_sho5, patch_sho5s


# ---------------------------------------------------------------------------
# 1. BOOT.BIN -> EBOOT.BIN patch (enable Samurai Shodown V Special in Slot 0)
# ---------------------------------------------------------------------------
def patch_boot_bin(boot_in, eboot_out):
    with open(boot_in, "rb") as f:
        data = bytearray(f.read())

    seg0_off = 0xc0
    # Verify original Slot 0 entry at seg0:0x1a0d4c
    entry0_off = seg0_off + 0x1a0d4c
    gid, title_va, u1, u2, u3, rom_va = struct.unpack_from("<6I", data, entry0_off)
    assert gid == 6, f"Expected Slot 0 gid=6 (sho1), got {gid}"
    assert data[seg0_off + title_va : seg0_off + title_va + 17] == b"SAMURAI SHODOWN I"
    assert data[seg0_off + rom_va : seg0_off + rom_va + 5] == b"sho1\x00"

    # Patch gid 6 -> 11 (sho5s)
    struct.pack_into("<I", data, entry0_off, 11)
    # Patch title in-place (20-byte slot): "SAMURAI SHODOWN VS\0\0"
    new_title = b"SAMURAI SHODOWN VS\x00\x00"
    assert len(new_title) == 20
    data[seg0_off + title_va : seg0_off + title_va + 20] = new_title
    # Patch romid in-place (8-byte slot): "sho5s\0\0\0"
    new_rom = b"sho5s\x00\x00\x00"
    assert len(new_rom) == 8
    data[seg0_off + rom_va : seg0_off + rom_va + 8] = new_rom

    # Patch Default PSP Controls (0x136418..0x136540) for SamSho II-V & V Special:
    #   Main 4 buttons (U,I,J,K = L, Tri, Sq, X):
    #     Square (0xf)   -> Neo A (2)  [Light Slash]
    #     Cross  (0xe)   -> Neo B (3)  [Mid Slash]
    #     L      (0x8)   -> Neo C (4)  [Light Kick in II / Heavy Slash in III-V]
    #     Tri    (0xc)   -> Neo D (5)  [Mid Kick in II / Kick in III-V]
    #   Special combo buttons (O,L = R, Circle):
    #     SamSho II:      R (0x9) -> C+D (0x11, Heavy Kick), Circle (0xd) -> A+B (0x0c, Heavy Slash)
    #     SamSho III-V/VS: R (0x9) -> game macro 1,           Circle (0xd) -> game macro 2
    def patch_addiu_imm(vaddr, expected_imm, new_imm):
        foff = seg0_off + vaddr
        w = struct.unpack_from("<I", data, foff)[0]
        assert (w >> 26) == 9, f"Expected addiu at {vaddr:#x}, got {w:#010x}"
        cur_imm = w & 0xffff
        assert cur_imm == expected_imm, f"At {vaddr:#x}: expected imm {expected_imm:#x}, got {cur_imm:#x}"
        struct.pack_into("<I", data, foff, (w & 0xffff0000) | (new_imm & 0xffff))

    # Base 4 buttons — BOTH copies of the base initializer (0x13643c/0x13644c AND 0x136690/0x1366a8!):
    #   Triangle(0xc)->L(0x8) for Neo C, Circle(0xd)->Triangle(0xc) for Neo D
    patch_addiu_imm(0x13643c, 0x000c, 0x0008)  # Copy 1: Neo C (4) -> PSP L (8)
    patch_addiu_imm(0x13644c, 0x000d, 0x000c)  # Copy 1: Neo D (5) -> PSP Triangle (12)
    patch_addiu_imm(0x136690, 0x000c, 0x0008)  # Copy 2: Neo C (4) -> PSP L (8)
    patch_addiu_imm(0x1366a8, 0x000d, 0x000c)  # Copy 2: Neo D (5) -> PSP Triangle (12)

    # SamSho II (0x1364ac): R(9) -> C+D(0x11, Heavy Kick), Circle(0xd) -> A+B(0x0c, Heavy Slash)
    patch_addiu_imm(0x1364b8, 0x000c, 0x0011)  # R -> C+D (Heavy Kick)
    patch_addiu_imm(0x1364c0, 0x0008, 0x000d)  # L -> Circle
    patch_addiu_imm(0x1364c4, 0x0011, 0x000c)  # Circle -> A+B (Heavy Slash)

    # SamSho III/IV/V/VS:
    #   Make J/K/L (Square/Cross/Circle) = Light/Mid/Heavy Slash and U/I/O (L/Triangle/R) = Kick & Specials
    #   across ALL of SS2, SS3, SS4, SS5, and SS5 Special!
    #   - SS V & V Special (0x136514): Circle(0xd) -> A+B Heavy Slash (0x0c), R(9) -> A+B+C Rage (0x12)
    #     (L=C Kick and Tri=D Special come from base initializer).
    #   - SS III (0x1364e0) & SS IV (0x136504): branch (PC-relative `b`, zero new relocs!) to the shared
    #     helper at 0x136524 (formerly unused gid=31) which binds L(8) -> B+C(0x0f)/B+C+D(0x15),
    #     Circle(0xd) -> C Heavy Slash (4), and jumps via the existing relocated `j` at 0x13653c -> 0x1364ec
    #     to also bind R(9) -> A+B+C Rage (0x12) (Tri=D Kick stays from base initializer).
    def patch_word(vaddr, expected_w, new_w):
        foff = seg0_off + vaddr
        cur = struct.unpack_from("<I", data, foff)[0]
        assert cur == expected_w, f"At {vaddr:#x}: expected {expected_w:#010x}, got {cur:#010x}"
        struct.pack_into("<I", data, foff, new_w)

    def encode_b(src_va, dst_va):
        rel = (dst_va - (src_va + 4)) >> 2
        return 0x10000000 | (rel & 0xffff)  # beq $zero, $zero, rel (PC-relative, no PRX reloc!)

    # Shared III/IV/V/VS tail (0x1364f8): L(8) -> R(9 = O) for A+B+C (0x12)
    patch_addiu_imm(0x1364f8, 0x0008, 0x0009)
    # SamSho V & V Special (0x136518): R(9) -> Circle(0xd = L) for A+B Heavy Slash (0x0c)
    patch_addiu_imm(0x136518, 0x0009, 0x000d)
    # SamSho III (0x1364e0): b 0x136524; delay slot: addiu $a2, $zero, 0x0f (B+C)
    patch_word(0x1364e0, 0x02002021, encode_b(0x1364e0, 0x136524))  # move $a0, $s0 -> b 0x136524
    patch_word(0x1364e4, 0x24050009, 0x2406000f)                    # addiu $a1, $zero, 9 -> addiu $a2, $zero, 0x0f
    # SamSho IV (0x136504): b 0x136524; delay slot: addiu $a2, $zero, 0x15 (B+C+D)
    patch_word(0x136504, 0x02002021, encode_b(0x136504, 0x136524))  # move $a0, $s0 -> b 0x136524
    patch_word(0x136508, 0x24050009, 0x24060015)                    # addiu $a1, $zero, 9 -> addiu $a2, $zero, 0x15
    # Shared SS3/SS4 helper at 0x136524..0x136540 (reuses existing relocated jal@0x13652c & j@0x13653c!):
    patch_addiu_imm(0x136524, 0x0009, 0x0008)                       # R(9) -> L(8 = U) for macro 1 (0x0f/0x15)
    patch_word(0x136528, 0x2406000b, 0x00000000)                    # addiu $a2, $zero, 0xb -> nop (preserve $a2!)
    patch_addiu_imm(0x136538, 0x0008, 0x000d)                       # L(8) -> Circle(0xd = L) for Heavy Slash C (4)
    patch_word(0x13653c, 0x0804d932, 0x0804d93b)                    # j 0x1364c8 -> j 0x1364ec (relocated R_MIPS_26!)
    patch_addiu_imm(0x136540, 0x000f, 0x0004)                       # 0x0f -> Neo C (4 = Heavy Slash)

    # Fix SSV Special (gid=11) music & SFX:
    #   CSoundEmulator's game-name table (0x1b3604, entry 11 @ 0x1b3630 -> 0x199820) is used EXCLUSIVELY
    #   to format "%s_bgm_%2x.at3" (SHOMUSIC.POD) and "%s_sfx_%4x" (PSPSOUND.POD).
    #   The disc has 53 sho5_bgm_*.at3 and 1,380 sho5_sfx_*.vag files (0 sho5s_* files), so changing
    #   0x199820 "sho5s\0" -> "sho5\0\0" enables full music & SFX in SSV Special without touching ROM/save paths!
    snd_name_off = seg0_off + 0x199820
    assert data[snd_name_off : snd_name_off + 6] == b"sho5s\x00", (
        f"Expected 'sho5s\\0' at 0x199820, got {data[snd_name_off:snd_name_off+6]!r}"
    )
    data[snd_name_off : snd_name_off + 6] = b"sho5\x00\x00"

    # Wire gid=11 (sho5s) in ALL switch(game_id) jump tables to match sho5 (gid=10):
    #   - Only modify existing relocated jump table slots (NEVER write an unrelocated padding slot!)
    for jname, joff_va, exp_old, new_tgt in (
        ("0x135ca8_game",   0x1a02d4 + 5 * 4,  0x135dd0, 0x136004),
        ("0x136478_ctrl",   0x1a04b4 + 5 * 4,  0x1364d0, 0x136514),
        ("0x142390_moves",  0x1a1d1c + 5 * 4,  0x142404, 0x1423f8),
        ("0x0e90f0_tcache", 0x19829c + 11 * 4, 0x0e9124, 0x0e9c10),
        ("0x0e9140_tbuf",   0x198314 + 3 * 4,  0x0e9194, 0x0e9170),
        ("0x0ea4b0_pkg",    0x198478 + 4 * 4,  0x0ea53c, 0x0ea4e0),
        ("0x0f1a80_frame",  0x199af8 + 5 * 4,  0x0f1b74, 0x0f1ae4),
        ("0x0fde00_rom",    0x19b7cc + 5 * 4,  0x0fde34, 0x0fde40),
    ):
        joff = seg0_off + joff_va
        cur_j = struct.unpack_from("<I", data, joff)[0]
        assert cur_j == exp_old, f"{jname}: expected {exp_old:#x}, got {cur_j:#x}"
        struct.pack_into("<I", data, joff, new_tgt)

    # Patch 0x136d34 (sho_events.cpp): beqz $a2, 0x136f88 ("No support for your game") -> beqz $a2, 0x136f80 (sho5!)
    # PC-relative branch, so no PRX relocation needed!
    ev_off = seg0_off + 0x136d34
    ev_w = struct.unpack_from("<I", data, ev_off)[0]
    exp_ev_rel = (0x136f88 - (0x136d34 + 4)) >> 2
    new_ev_rel = (0x136f80 - (0x136d34 + 4)) >> 2
    assert (ev_w >> 26) == 0x04 and (ev_w & 0xffff) == exp_ev_rel, f"Unexpected beqz at 0x136d34: {ev_w:#010x}"
    struct.pack_into("<I", data, ev_off, (ev_w & 0xffff0000) | new_ev_rel)

    # Update CoreMenu (0x131658) & LoadingScreen (0x132290) sprite checks: xori $r, $gid, 6 -> 11 (sho5s)
    for va in (0x131658, 0x132290):
        cm_off = seg0_off + va
        cm_w = struct.unpack_from("<I", data, cm_off)[0]
        assert (cm_w >> 26) == 0x0e and (cm_w & 0xffff) == 6, f"Unexpected instr at {va:#x}: {cm_w:#010x}"
        struct.pack_into("<I", data, cm_off, (cm_w & 0xffff0000) | 11)

    # Disable RAM-embedded copies of CoreMenu.ui, loadingui.ui, MainMenu.ui registered at 0x1424bc..0x1425b4
    # by renaming ".ui" -> ".xx" in their registration strings so the engine loads our patched UIs from COMMON.POD!
    for va, expected in (
        (0x1a1d8c, b"data\\psp\\CoreMenu.ui\x00"),
        (0x1a1dec, b"data\\psp\\loadingui.ui\x00"),
        (0x1a1e04, b"data\\psp\\MainMenu.ui\x00"),
    ):
        foff = seg0_off + va
        assert data[foff : foff + len(expected)] == expected, f"Embedded UI string mismatch at {va:#x}"
        renamed = expected.replace(b".ui\x00", b".xx\x00")
        data[foff : foff + len(renamed)] = renamed

    # Disassemble patched MIPS control sites to verify!
    from capstone import Cs, CS_ARCH_MIPS, CS_MODE_MIPS32, CS_MODE_LITTLE_ENDIAN
    md = Cs(CS_ARCH_MIPS, CS_MODE_MIPS32 | CS_MODE_LITTLE_ENDIAN)
    print("\n=== [VERIFY] Patched MIPS default controls @ 0x136418..0x136544 ===")
    for ins in md.disasm(data[seg0_off + 0x136418 : seg0_off + 0x136544], 0x136418):
        if ins.address in (0x13641c, 0x136424, 0x13642c, 0x136434, 0x13643c, 0x136444, 0x13644c, 0x136454,
                           0x1364b0, 0x1364b8, 0x1364c0, 0x1364c4, 0x1364e0, 0x1364e4, 0x1364f8, 0x136500,
                           0x136504, 0x136508, 0x136518, 0x136520, 0x136524, 0x136528, 0x13652c, 0x136538, 0x13653c, 0x136540):
            print(f"  {ins.address:#08x}: {ins.mnemonic:8s} {ins.op_str}")

    with open(eboot_out, "wb") as f:
        f.write(data)
    print(f"[BOOT] Enabled SSV Special (sho5s, gid=11) + custom default controls -> {eboot_out}")


def patch_main_menu_ui(common_in, common_out, work_dir):
    """Replace Slot 1 (Sho1) menu logo in MainMenu.ui with gold-tinted SS5_logo.tga."""
    ui_path = os.path.join(work_dir, "MainMenu.ui")
    ui = bytearray(extract_file(common_in, r"data\psp\MainMenu.ui", ui_path))

    # Locate Sho1 block and Sho5 block
    sho1_idx = ui.find(b"Sho1\x00")
    sho5_idx = ui.find(b"Sho5\x00")
    assert sho1_idx >= 0 and sho5_idx >= 0, "Could not find Sho1/Sho5 in MainMenu.ui"

    # Extract Sho1's property slice from tag 0x04 through the end of SS1_SS2_logos.tga\0
    old_tex = b"\x0d\x00\x00\x00\x12SS1_SS2_logos.tga\x00"
    new_tex = b"\x0d\x00\x00\x00\x0dSS5_logo.tga\x00"
    t1 = ui.find(old_tex, sho1_idx, sho1_idx + 160)
    assert t1 >= 0, "Could not find SS1_SS2_logos.tga in Sho1 entry"

    # Replace width (230->256), height (115->135), UV (0..0.5 -> 0..0.52734375), tint (white -> warm gold)
    old_props = bytes.fromhex(
        "0400000000006643"
        "050000000000e642"
        "0600000000000000000000000000803f0000003f"
        "09000000ffffffff"
    )
    new_props = bytes.fromhex(
        "0400000000008043"
        "0500000000000743"
        "0600000000000000000000000000803f0000073f"
        "09000000ffd26eff"
    )
    p1 = ui.find(old_props, sho1_idx, t1)
    assert p1 >= 0, "Could not find Sho1 rect/UV/tint properties"
    ui[p1 : p1 + len(old_props)] = new_props
    ui[t1 : t1 + len(old_tex)] = new_tex

    # Also patch CoreMenu.ui: Sho1 character art -> final2\char_ss5_start.tga (same 26-byte length!)
    cm_path = os.path.join(work_dir, "CoreMenu.ui")
    cm = bytearray(extract_file(common_in, r"data\psp\CoreMenu.ui", cm_path))
    old_cm = b"final2\\char_ss1_start.tga\x00"
    new_cm = b"final2\\char_ss5_start.tga\x00"
    cidx = cm.find(old_cm)
    assert cidx >= 0, "Could not find char_ss1_start.tga in CoreMenu.ui"
    cm[cidx : cidx + len(old_cm)] = new_cm

    # Also patch loadingui.ui: Sho1 small logo -> gold-tinted Sho5 UV in logos_small.tga (same length!)
    lui_path = os.path.join(work_dir, "loadingui.ui")
    lui = bytearray(extract_file(common_in, r"data\psp\loadingui.ui", lui_path))
    ls1 = lui.find(b"Sho1\x00")
    assert ls1 >= 0, "Could not find Sho1 in loadingui.ui"
    old_lprops = bytes.fromhex(
        "0400000000000043"
        "0500000000008042"
        "0600000000000000000000000000003f0000803e"
        "09000000ffffffff"
    )
    new_lprops = bytes.fromhex(
        "040000000000f242"
        "0500000000008042"
        "06000000000000000000003f0000003f0000403f"
        "09000000ffd26eff"
    )
    lp1 = lui.find(old_lprops, ls1, ls1 + 120)
    assert lp1 >= 0, "Could not find Sho1 rect/UV/tint in loadingui.ui"
    lui[lp1 : lp1 + len(old_lprops)] = new_lprops

    repack_pod4(common_in, common_out, {
        r"data\psp\mainmenu.ui": bytes(ui),
        r"data\psp\coremenu.ui": bytes(cm),
        r"data\psp\loadingui.ui": bytes(lui),
    })
    # Read back to verify
    rb = extract_file(common_out, r"data\psp\MainMenu.ui", os.path.join(work_dir, "MainMenu_rb.ui"))
    assert rb == bytes(ui), "MainMenu.ui readback mismatch!"
    rb2 = extract_file(common_out, r"data\psp\CoreMenu.ui", os.path.join(work_dir, "CoreMenu_rb.ui"))
    assert rb2 == bytes(cm), "CoreMenu.ui readback mismatch!"
    rb3 = extract_file(common_out, r"data\psp\loadingui.ui", os.path.join(work_dir, "loadingui_rb.ui"))
    assert rb3 == bytes(lui), "loadingui.ui readback mismatch!"
    print("[UI] Updated Slot 1 (Sho1) in MainMenu.ui, CoreMenu.ui & loadingui.ui (gold SS5 logo)")


# ---------------------------------------------------------------------------
# 2. SamSho II 68000 ROM patches
# ---------------------------------------------------------------------------
def patch_samsho2_difficulty(be):
    """Flatten the 8-level x 15-stage AI hesitation table at 0x2fe938..0x2feb77 (foff 0x1fe938)."""
    # Higher value = more passive/forgiving (0..127); 0 = frame-1 SNK terminator.
    # For each level (1..8), start right at a fun value on Stage 1 and gently tighten by ~1/stage.
    level_curves = [
        (96, 84),  # Level 1 (Very Easy)
        (76, 66),  # Level 2 (Easy)
        (58, 48),  # Level 3 (Medium-Easy)
        (42, 32),  # Level 4 (Normal) - smart from Stage 1, never drops to 0 cheese!
        (30, 22),  # Level 5 (Medium-Hard)
        (20, 14),  # Level 6 (Hard)
        (12,  6),  # Level 7 (Very Hard)
        ( 6,  0),  # Level 8 (Master)
    ]
    ptrs = struct.unpack_from(">8I", be, 0x34538)
    patched_bytes = 0
    for lvl, p in enumerate(ptrs):
        foff = p - 0x100000 if p >= 0x200000 else p
        hi, lo = level_curves[lvl]
        for stage in range(12):
            # Linear interpolation across stages 0..11
            base = round(hi - (hi - lo) * (stage / 11.0))
            # 4 round-score states: [0-0, 0-1, 1-0, 1-1] — slight natural tension (+0, +2, -2, -3)
            vals = [
                max(0, min(126, base)),
                max(0, min(126, base + 2)),
                max(0, min(126, base - 2)),
                max(0, min(126, base - 3)),
            ]
            be[foff + stage * 4 : foff + stage * 4 + 4] = bytes(vals)
            patched_bytes += 4
        # Stages 12..14 (Mizuki / Kuroko / extra): fair +1 tier (lo - 2, clamped >= 0)
        boss_v = max(0, lo - 2)
        for stage in range(12, 15):
            be[foff + stage * 4 : foff + stage * 4 + 4] = bytes([boss_v, boss_v, max(0, boss_v - 1), max(0, boss_v - 1)])
            patched_bytes += 4
    print(f"[SHO2] Flattened CPU difficulty table ({patched_bytes} bytes across Levels 1-8)")


def patch_samsho2_specials(be):
    """
    Simplify special & super move command sequences in-place for all 18 characters (0x6c9ea):
      - Quarter-circles (D -> DR -> R) -> D -> R (both D->R and D->DR->R work!)
      - Dragon Punches (R -> D -> DR) -> R -> D -> R (and L -> D -> L)
      - Half-circles & Supers (pretzels) -> drop all diagonals (DR/DL/UR/UL), deduplicate consecutive dirs
      - Keep charge moves (flg & 1) untouched on step 0, widen tight windows (+4f, min 14f)
    """
    DIAGS = {5, 6, 9, 10}  # UL, DL, UR, DR
    visited_ptrs = set()
    simplified_count = 0

    for cid in range(18):
        tbl = struct.unpack_from(">I", be, 0x6c9ea + cid * 4)[0]
        off = tbl
        for _ in range(32):
            ptr, flg, mid, face, prio = struct.unpack_from(">IBBbB", be, off)
            off += 8
            if ptr == 0:
                break
            if ptr in visited_ptrs:
                continue
            visited_ptrs.add(ptr)

            # Read steps until mask == 0
            steps = []
            s = ptr
            while True:
                m, e, t = struct.unpack_from(">BBH", be, s)
                if m == 0:
                    break
                steps.append((m, e, t))
                s += 4
            if len(steps) < 3:
                continue

            is_charge = bool(flg & 1)
            # Separate leading direction steps and final button/action step(s)
            new_steps = []
            for idx, (m, e, t) in enumerate(steps):
                is_dir_only = (m & 0xf0) == 0 and (m & 0x0f) != 0
                d = e & 0x0f
                if is_charge and idx == 0:
                    # Keep charge step intact (slightly shorten charge time by ~20% for snappier feel)
                    new_steps.append((m, e, max(12, (t * 4) // 5) if t > 15 else t))
                    continue

                if is_dir_only and d in DIAGS:
                    # Check if this is the final step of a Dragon Punch: [R/L, D, DR/DL, btn]
                    if (
                        len(steps) == 4
                        and idx == 2
                        and (steps[0][0] & 0xf0) == 0
                        and (steps[1][0] & 0xf0) == 0
                        and (steps[1][1] & 0x0f) == 2  # D
                    ):
                        first_d = steps[0][1] & 0x0f
                        if (first_d == 8 and d == 10) or (first_d == 4 and d == 6):
                            # R -> D -> DR becomes R -> D -> R (and L -> D -> DL becomes L -> D -> L)
                            nt = max(t + 4, 14) if t > 0 else 0
                            new_steps.append((m, first_d, nt))
                            continue
                    # Otherwise drop the diagonal!
                    continue

                # Non-diagonal step: deduplicate identical consecutive dir-only steps
                if is_dir_only and new_steps:
                    pm, pe, pt = new_steps[-1]
                    if (pm & 0xf0) == 0 and (pe & 0x0f) == d:
                        continue

                nt = t
                if t > 0 and t < 20:
                    nt = min(22, max(t + 4, 14))
                new_steps.append((m, e, nt))

            # Ensure step 0 timer stays 0 (unless charge move)
            if new_steps and not is_charge:
                m0, e0, _ = new_steps[0]
                new_steps[0] = (m0, e0, 0)

            # Safety: must keep at least 2 steps (at least 1 dir + button) and <= original length
            if len(new_steps) >= 2 and len(new_steps) <= len(steps):
                if new_steps != steps:
                    w = ptr
                    for m, e, t in new_steps:
                        struct.pack_into(">BBH", be, w, m, e, t)
                        w += 4
                    # Zero-terminate remaining slots
                    while w < ptr + (len(steps) + 1) * 4:
                        struct.pack_into(">I", be, w, 0)
                        w += 4
                    simplified_count += 1

    print(f"[SHO2] Simplified {simplified_count} special/super command sequences across all 18 characters")


def assemble_samsho2_random_and_survival(be):
    """
    Patch 0x13f96 (opponent shuffler) & 0x23ae (arcade match-end check) in SamSho II:
      - At 0x13f96:
          1. Check if P1 is holding D button (-$75cb(a5) bit 7) -> store 1 or 0 in -$71fd(a5) (Survival flag).
          2. Set -$7518(a5) = 1 (world map init).
          3. Copy all 15 valid playable fighter IDs [0..9, 11..15] onto stack/temp buffer.
          4. Run Fisher-Yates shuffle using $a84e.l (RNG) mixed with -$752e(a5) (frame entropy).
          5. Copy first 12 shuffled fighters into -$75e2(a5)[0..11], then 0x10 (Mizuki) & 0x11 (Kuroko).
      - At 0x23ae (after `addq.b #1, -$7512(a5)`):
          Replace `cmpi.b #$d, -$7512(a5); bne.w $23ce` with `jsr $14050.l` (10 bytes -> 6 bytes + 4 NOPs):
          In $14050:
            if -$7512(a5) != 0x0d: return to $23ce (pop return addr? cleaner: jmp $23ce!)
            if -$71fd(a5) != 0 (Survival Mode):
                clr.b -$7512(a5)         ; reset match counter to 0
                bsr.w $13fa8             ; re-shuffle roster (skipping D-button re-check!)
                jmp   $23ce.l            ; continue seamlessly into next shuffled match!
            else:
                jmp   $23b8.l            ; normal Arcade ending!
    """
    # Verify original bytes at 0x13f96 and 0x23ae before patching
    assert be[0x13f96:0x13f9c] == bytes.fromhex("70074eb90000"), "Unexpected bytes at 0x13f96"
    assert be[0x23ae:0x23b8] == bytes.fromhex("0c2d000d8aee66000018"), "Unexpected bytes at 0x23ae"

    # Build 68000 machine code for 0x13f96..0x14080 (we have 0x13f96..0x140a3 = 270 bytes!)
    # 15 valid playable character IDs table at 0x14084 (16 bytes, 15 valid + pad)
    ROSTER_ADDR = 0x14084
    SURV_HOOK_ADDR = 0x14050

    code = bytearray()

    def emit(*words):
        for w in words:
            code.extend(struct.pack(">H", w & 0xffff))

    # --- Entry 0x13f96: Check D button for Endless Survival flag ---
    # clr.b -$71fd(a5)             ; 422d 8e03
    emit(0x422d, 0x8e03)
    # btst.b #7, -$75cb(a5)        ; 082d 0007 8a35
    emit(0x082d, 0x0007, 0x8a35)
    # beq.s +6 (to 0x13fa8)        ; 6706
    emit(0x6706)
    # move.b #1, -$71fd(a5)        ; 1b7c 0001 8e03
    emit(0x1b7c, 0x0001, 0x8e03)

    # --- Re-entry point 0x13fa8 (shuffle_only, preserves Survival flag) ---
    shuffle_entry = 0x13f96 + len(code)
    assert shuffle_entry == 0x13fa8, f"shuffle_entry={hex(shuffle_entry)}"

    # movem.l d0-d3/a0-a2, -(a7)   ; 48e7 f0e0 (save d0,d1,d2,d3,a0,a1,a2 -> bits 15..12=d0..d3, 7..5=a0..a2 -> f0e0)
    emit(0x48e7, 0xf0e0)
    # move.b #1, -$7518(a5)        ; 1b7c 0001 8ae8
    emit(0x1b7c, 0x0001, 0x8ae8)
    # suba.w #16, a7               ; 9efc 0010  (16-byte temp roster buffer on stack)
    emit(0x9efc, 0x0010)
    # lea.l ROSTER_ADDR.l, a0      ; 41f9 0001 4084
    emit(0x41f9, (ROSTER_ADDR >> 16) & 0xffff, ROSTER_ADDR & 0xffff)
    # movea.l a7, a1               ; 224f
    emit(0x224f)
    # moveq #14, d2                ; 740e  (copy 15 bytes: d2 = 14 down to 0)
    emit(0x740e)
    # copy_loop:
    # move.b (a0)+, (a1)+          ; 12d8
    # dbra d2, copy_loop (-4)      ; 51ca fffc
    emit(0x12d8)
    emit(0x51ca, 0xfffc)

    # Fisher-Yates shuffle on stack buffer (a7[0..14]):
    # for d2 = 14 down to 1:
    #   jsr $a84e.l                ; d0 = rand(0..255)
    #   add.b -$752e(a5), d0       ; mix extra entropy
    #   addq.b #5, -$752e(a5)
    #   andi.w #$ff, d0
    #   move.w d2, d1
    #   addq.w #1, d1              ; d1 = d2 + 1 (2..15)
    #   divu.w d1, d0              ; high word of d0 = remainder (0..d2)
    #   swap d0                    ; d0.w = j (0..d2)
    #   swap a7[d2] and a7[d0.w]
    # moveq #14, d2                ; 740e
    emit(0x740e)
    # movea.l a7, a0               ; 204f
    emit(0x204f)
    fy_loop_addr = 0x13f96 + len(code)
    # jsr $a84e.l                  ; 4eb9 0000 a84e
    emit(0x4eb9, 0x0000, 0xa84e)
    # Mix live 60Hz Neo Geo VBlank frame counter ($10fd0f.l = low byte of BIOS_FRAME_COUNTER!)
    # so booting from sho2_lvl0.ngs savestate produces truly different shuffles every run!
    # add.b $0010fd0f.l, d0        ; d039 0010 fd0f
    emit(0xd039, 0x0010, 0xfd0f)
    # add.b -$752e(a5), d0         ; d02d 8ad2
    emit(0xd02d, 0x8ad2)
    # addq.b #5, -$752e(a5)        ; 5a2d 8ad2
    emit(0x5a2d, 0x8ad2)
    # andi.l #$000000ff, d0        ; 0280 0000 00ff (CRITICAL: clear upper 16 bits before divu.w!)
    emit(0x0280, 0x0000, 0x00ff)
    # move.w d2, d1                ; 3202
    emit(0x3202)
    # addq.w #1, d1                ; 5241
    emit(0x5241)
    # divu.w d1, d0                ; 80c1
    emit(0x80c1)
    # swap d0                      ; 4840
    emit(0x4840)
    # move.b (a0, d2.w), d3        ; 1630 2000
    emit(0x1630, 0x2000)
    # move.b (a0, d0.w), (a0, d2.w); 11b0 0000 2000
    emit(0x11b0, 0x0000, 0x2000)
    # move.b d3, (a0, d0.w)        ; 1183 0000
    emit(0x1183, 0x0000)
    # subq.w #1, d2                ; 5342
    emit(0x5342)
    # bne.s fy_loop                ; 66xx
    disp = fy_loop_addr - (0x13f96 + len(code) + 2)
    assert -128 <= disp < 0, f"fy_loop disp out of range: {disp}"
    emit(0x6600 | (disp & 0xff))

    # Copy first 12 shuffled fighters into -$75e2(a5)[0..11], then 0x10 (Mizuki) & 0x11 (Kuroko)
    # lea.l -$75e2(a5), a2         ; 45ed 8a1e
    emit(0x45ed, 0x8a1e)
    # moveq #11, d2                ; 740b
    emit(0x740b)
    # move.b (a0)+, (a2)+          ; 14d8
    emit(0x14d8)
    # dbra d2, -4                  ; 51ca fffc
    emit(0x51ca, 0xfffc)
    # move.b #$10, (a2)+           ; 14fc 0010
    emit(0x14fc, 0x0010)
    # move.b #$11, (a2)            ; 14bc 0011
    emit(0x14bc, 0x0011)

    # adda.w #16, a7               ; defc 0010
    emit(0xdefc, 0x0010)
    # movem.l (a7)+, d0-d3/a0-a2   ; 4cdf 070f (pop order: d0..d3 = bits 0..3, a0..a2 = bits 8..10 -> 070f)
    emit(0x4cdf, 0x070f)
    # rts                          ; 4e75
    emit(0x4e75)

    end_shuffle = 0x13f96 + len(code)
    assert end_shuffle <= SURV_HOOK_ADDR, f"Shuffle code overflowed into SURV_HOOK_ADDR: {hex(end_shuffle)}"

    # Pad up to SURV_HOOK_ADDR (0x14050) with NOPs
    while 0x13f96 + len(code) < SURV_HOOK_ADDR:
        emit(0x4e71)

    # --- Survival Mode match-end hook at 0x14050 (jumped to from 0x23ae) ---
    # cmpi.b #$0d, -$7512(a5)      ; 0c2d 000d 8aee
    emit(0x0c2d, 0x000d, 0x8aee)
    # bne.s to_next_match          ; 66xx (filled below)
    bne_pos = len(code)
    emit(0x6600)
    # tst.b -$71fd(a5)             ; 4a2d 8e03
    emit(0x4a2d, 0x8e03)
    # beq.s to_ending              ; 67xx (filled below)
    beq_pos = len(code)
    emit(0x6700)
    # Survival mode: reset match counter to 0, re-shuffle roster, continue!
    # clr.b -$7512(a5)             ; 422d 8aee
    emit(0x422d, 0x8aee)
    # bsr.w shuffle_entry          ; 6100 xxxx
    bsr_disp = shuffle_entry - (0x13f96 + len(code) + 2)
    emit(0x6100, bsr_disp & 0xffff)
    # to_next_match:
    next_match_off = len(code)
    # jmp $000023ce.l              ; 4ef9 0000 23ce
    emit(0x4ef9, 0x0000, 0x23ce)
    # to_ending:
    ending_off = len(code)
    # jmp $000023b8.l              ; 4ef9 0000 23b8
    emit(0x4ef9, 0x0000, 0x23b8)

    # Patch short branch displacements
    code[bne_pos + 1] = (next_match_off - (bne_pos + 2)) & 0xff
    code[beq_pos + 1] = (ending_off - (beq_pos + 2)) & 0xff

    assert 0x13f96 + len(code) <= ROSTER_ADDR, f"Code overflowed into ROSTER_ADDR: {hex(0x13f96 + len(code))}"
    while 0x13f96 + len(code) < ROSTER_ADDR:
        emit(0x4e71)

    # Emit 15 valid playable fighter IDs + 0 pad at ROSTER_ADDR (0x14084)
    roster = bytes([0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 11, 12, 13, 14, 15, 0])
    code.extend(roster)
    assert 0x13f96 + len(code) <= 0x140a4, f"Exceeded 0x140a4: {hex(0x13f96 + len(code))}"

    # Write code into ROM at 0x13f96
    be[0x13f96 : 0x13f96 + len(code)] = code

    # Patch 0x23ae..0x23b7: jmp $00014050.l + 2 NOPs (10 bytes exact!)
    hook = struct.pack(">HIHH", 0x4ef9, SURV_HOOK_ADDR, 0x4e71, 0x4e71)
    assert len(hook) == 10
    be[0x23ae : 0x23b8] = hook

    print(f"[SHO2] Installed Fisher-Yates Opponent Shuffler (0x13f96..{hex(end_shuffle)}) & Survival Hook (0x14050)")


def verify_68k_code(be):
    """Disassemble our patched 68000 sites with Capstone to verify exact instruction decoding."""
    from capstone import Cs, CS_ARCH_M68K, CS_MODE_M68K_000
    md = Cs(CS_ARCH_M68K, CS_MODE_M68K_000)
    print("\n=== [VERIFY] Patched 68000 disassembly @ 0x23aa..0x23be ===")
    for ins in md.disasm(be[0x23aa:0x23be], 0x23aa):
        print(f"  {ins.address:#06x}: {ins.mnemonic:10s} {ins.op_str}")
    print("=== [VERIFY] Patched 68000 disassembly @ 0x13f96..0x14084 ===")
    for ins in md.disasm(be[0x13f96:0x14084], 0x13f96):
        if ins.mnemonic == "nop":
            continue
        print(f"  {ins.address:#06x}: {ins.mnemonic:10s} {ins.op_str}")


# ---------------------------------------------------------------------------
# 3. Repack SHOROM.POD (POD4) replacing sho2.ppr as comp=0 (uncompressed)
# ---------------------------------------------------------------------------
def repack_pod4(orig_pod, out_pod, replacements, rename_strings=None):
    """
    replacements: dict of lowercase internal path -> bytes (uncompressed).
    rename_strings: optional dict of bytes -> bytes (same length!) to patch in the POD4 string table
                    (e.g. disabling an incompatible savestate).
    """
    hdr, entries = read_pod4_index(orig_pod)
    dirofs_orig = struct.unpack_from("<I", hdr, 264)[0]

    with open(orig_pod, "rb") as f:
        orig_data_region = f.read(dirofs_orig)
        f.seek(dirofs_orig + len(entries) * 28)
        orig_strings = bytearray(f.read())

    if rename_strings:
        for old_s, new_s in rename_strings.items():
            assert len(old_s) == len(new_s)
            idx = orig_strings.find(old_s)
            assert idx >= 0, f"String {old_s!r} not found in POD4 string table"
            orig_strings[idx : idx + len(old_s)] = new_s
            print(f"[POD4] Renamed string {old_s!r} -> {new_s!r}")

    out_buf = bytearray(orig_data_region)
    # Pad to 32-byte alignment before appending replaced entries
    while len(out_buf) % 32 != 0:
        out_buf.append(0)

    new_entries = []
    for e in entries:
        key = e["name"].lower()
        if key in replacements:
            new_bytes = replacements[key]
            new_ofs = len(out_buf)
            out_buf.extend(new_bytes)
            while len(out_buf) % 32 != 0:
                out_buf.append(0)
            new_crc = zlib.crc32(new_bytes) & 0xffffffff
            new_entries.append({
                **e,
                "csize": len(new_bytes),
                "usize": len(new_bytes),
                "ofs": new_ofs,
                "clevel": 0,
                "crc": new_crc,
            })
            print(f"[POD4] Replaced {e['name']} -> comp=0, size={len(new_bytes)}, ofs={new_ofs:#x}")
        else:
            new_entries.append(e)

    new_dirofs = len(out_buf)
    for e in new_entries:
        out_buf.extend(struct.pack(
            "<7I",
            e["name_ofs"], e["csize"], e["ofs"], e["usize"], e["clevel"], e["ts"], e["crc"]
        ))
    out_buf.extend(orig_strings)

    # Update header directory offset at 264 (0x108)
    struct.pack_into("<I", out_buf, 264, new_dirofs)

    with open(out_pod, "wb") as f:
        f.write(out_buf)
    print(f"[POD4] Repacked {out_pod} ({len(out_buf)} bytes, {len(new_entries)} entries, dirofs={new_dirofs:#x})")


def main():
    work_dir = sys.argv[1]
    shorom_in = os.path.join(work_dir, "SHOROM.POD")
    common_in = os.path.join(work_dir, "COMMON.POD")
    boot_in = os.path.join(work_dir, "BOOT.BIN")
    shorom_out = os.path.join(work_dir, "SHOROM_mod.POD")
    common_out = os.path.join(work_dir, "COMMON_mod.POD")
    eboot_out = os.path.join(work_dir, "EBOOT_mod.BIN")

    # 1. Patch BOOT.BIN -> EBOOT_mod.BIN (enable SSV Special + custom default controls)
    patch_boot_bin(boot_in, eboot_out)

    # 1b. Patch MainMenu.ui in COMMON.POD (gold-tinted SS5_logo.tga for Slot 1 SSV Special!)
    patch_main_menu_ui(common_in, common_out, work_dir)

    # 2. Extract and patch SamSho II 68000 ROM
    sho2_ppr_path = os.path.join(work_dir, "sho2.ppr")
    raw_le = extract_file(shorom_in, r"roms\sho2\sho2.ppr", sho2_ppr_path)
    be = bytearray(len(raw_le))
    be[0::2] = raw_le[1::2]
    be[1::2] = raw_le[0::2]

    patch_samsho2_difficulty(be)
    patch_samsho2_specials(be)
    assemble_samsho2_random_and_survival(be)
    # Skip Neo Geo BIOS eyecatcher animation ("MAX 330 MEGA PRO-GEAR SPEC"):
    # Neo Geo header byte 0x114: 0x00 = BIOS animation, 0x02 = skip eyecatcher!
    assert be[0x114] == 0x00, f"Expected sho2 eyecatcher flag 0x00, got {be[0x114]:#x}"
    be[0x114] = 0x02
    print("[SHO2] Disabled Neo Geo BIOS eyecatcher animation (0x114: 0x00 -> 0x02)")
    verify_68k_code(be)

    # Byte-swap SamSho II back to 16-bit little-endian PPR format
    mod_le = bytearray(len(be))
    mod_le[0::2] = be[1::2]
    mod_le[1::2] = be[0::2]
    replacements = {r"roms\sho2\sho2.ppr": bytes(mod_le)}

    # 2b. Extract and patch SamSho III, IV, V, and V Special 68000 ROMs
    for rom_id, patch_fn in (
        ("sho3",  patch_sho3),
        ("sho4",  patch_sho4),
        ("sho5",  patch_sho5),
        ("sho5s", patch_sho5s),
    ):
        key = f"roms\\{rom_id}\\{rom_id}.ppr"
        ppr_path = os.path.join(work_dir, f"{rom_id}.ppr")
        r_le = extract_file(shorom_in, key, ppr_path)
        r_be = bytearray(len(r_le))
        r_be[0::2] = r_le[1::2]
        r_be[1::2] = r_le[0::2]
        patch_fn(r_be)
        m_le = bytearray(len(r_be))
        m_le[0::2] = r_be[1::2]
        m_le[1::2] = r_be[0::2]
        replacements[key] = bytes(m_le)

    # 3. Repack SHOROM_mod.POD with all 5 patched ROMs (II, III, IV, V, V Special)
    repack_pod4(shorom_in, shorom_out, replacements)

    # 4. Read back all 5 patched ROMs from SHOROM_mod.POD to verify byte-for-byte integrity
    for key, expected in replacements.items():
        rom_id = key.split("\\")[1]
        rb_path = os.path.join(work_dir, f"{rom_id}_readback.ppr")
        rb = extract_file(shorom_out, key, rb_path)
        assert rb == expected, f"Readback mismatch on {key} in SHOROM_mod.POD!"
    print(f"[VERIFY] SHOROM_mod.POD readback matches 100% byte-for-byte across all {len(replacements)} ROMs!")


if __name__ == "__main__":
    main()
