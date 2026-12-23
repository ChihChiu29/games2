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

    with open(eboot_out, "wb") as f:
        f.write(data)
    print(f"[BOOT] Enabled Samurai Shodown V Special (sho5s, gid=11) in Slot 0 -> {eboot_out}")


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
def repack_pod4(orig_pod, out_pod, replacements):
    """
    replacements: dict of lowercase internal path -> bytes (uncompressed).
    All untouched entries are copied verbatim (preserving original compression & offsets);
    replaced entries are appended uncompressed (comp=0) with updated directory + string table.
    """
    hdr, entries = read_pod4_index(orig_pod)
    dirofs_orig = struct.unpack_from("<I", hdr, 264)[0]

    with open(orig_pod, "rb") as f:
        orig_data_region = f.read(dirofs_orig)
        f.seek(dirofs_orig + len(entries) * 28)
        orig_strings = f.read()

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
    boot_in = os.path.join(work_dir, "BOOT.BIN")
    shorom_out = os.path.join(work_dir, "SHOROM_mod.POD")
    eboot_out = os.path.join(work_dir, "EBOOT_mod.BIN")

    # 1. Patch BOOT.BIN -> EBOOT_mod.BIN (enable SSV Special)
    patch_boot_bin(boot_in, eboot_out)

    # 2. Extract and patch SamSho II 68000 ROM
    sho2_ppr_path = os.path.join(work_dir, "sho2.ppr")
    raw_le = extract_file(shorom_in, r"roms\sho2\sho2.ppr", sho2_ppr_path)
    be = bytearray(len(raw_le))
    be[0::2] = raw_le[1::2]
    be[1::2] = raw_le[0::2]

    patch_samsho2_difficulty(be)
    patch_samsho2_specials(be)
    assemble_samsho2_random_and_survival(be)
    verify_68k_code(be)

    # Byte-swap back to 16-bit little-endian PPR format
    mod_le = bytearray(len(be))
    mod_le[0::2] = be[1::2]
    mod_le[1::2] = be[0::2]

    # 3. Repack SHOROM_mod.POD
    repack_pod4(shorom_in, shorom_out, {r"roms\sho2\sho2.ppr": bytes(mod_le)})

    # 4. Read back sho2.ppr from SHOROM_mod.POD to verify integrity
    rb_path = os.path.join(work_dir, "sho2_readback.ppr")
    rb = extract_file(shorom_out, r"roms\sho2\sho2.ppr", rb_path)
    assert rb == bytes(mod_le), "Readback mismatch on SHOROM_mod.POD!"
    print("[VERIFY] SHOROM_mod.POD readback matches 100% byte-for-byte!")


if __name__ == "__main__":
    main()
