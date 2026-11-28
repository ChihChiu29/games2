#!/usr/bin/env python3
"""
Shiren the Wanderer 5 Plus (Nintendo Switch, TitleID 01001960101C6000, JP v1.0.0)
Standalone NSP Builder & QoL Patcher.

Reads the source XCI (`Shiren5Plus_Switch.xci`), decrypts the Program NCA
(`main` NSO Build ID 49376F1A3073E2CB971E83F0C9DCC1898314F873), applies all QoL
ARM64 patches, rebuilds the Program NCA + Meta CNMT NCA with valid SHA-256
hashes / AES-CTR / AES-XTS headers, and packages a standalone `.nsp` file.

Features (matching Shiren 5 NDS QoL mod):
  1. No Night Mode (ALL dungeons, INCLUDING night-only / story night floors)
  2. 3x Gold (Gitan) Earn (spending & bank withdrawals untouched)
  3. 3x Backpack Size (72 slots / 9 pages, auto-upgrading existing 24-slot saves)
  4. Instant Conversation (hold L/R/X/B), Cutscene WaitFrames (hold L/R/X
     outside dungeons), and Immediate Opening Movie Skip (any button)
"""

import argparse
import hashlib
import os
import struct
import lz4.block
from cryptography.hazmat.primitives.ciphers import Cipher, algorithms, modes

BUILD_ID = "49376F1A3073E2CB971E83F0C9DCC1898314F873"
TEXT_SIZE_EXPECTED = 0x429420

# ---- ARM64 Encoders ----

NOP = 0xD503201F
RET = 0xD65F03C0

COND_EQ = 0x0
COND_NE = 0x1
COND_HS = 0x2
COND_LE = 0xD


def enc_b(src: int, dst: int) -> int:
    rel = dst - src
    assert (rel & 3) == 0 and -(1 << 27) <= rel < (1 << 27)
    return 0x14000000 | ((rel >> 2) & 0x03FFFFFF)


def enc_bl(src: int, dst: int) -> int:
    rel = dst - src
    assert (rel & 3) == 0 and -(1 << 27) <= rel < (1 << 27)
    return 0x94000000 | ((rel >> 2) & 0x03FFFFFF)


def enc_bcond(src: int, dst: int, cond: int) -> int:
    rel = dst - src
    assert (rel & 3) == 0 and -(1 << 20) <= rel < (1 << 20)
    return 0x54000000 | (((rel >> 2) & 0x7FFFF) << 5) | (cond & 0xF)


def enc_cbz(src: int, dst: int, rt: int, is64: bool = True) -> int:
    rel = dst - src
    assert (rel & 3) == 0 and -(1 << 20) <= rel < (1 << 20)
    base = 0xB4000000 if is64 else 0x34000000
    return base | (((rel >> 2) & 0x7FFFF) << 5) | (rt & 31)


def enc_adrp(pc: int, target_page: int, rd: int) -> int:
    assert (target_page & 0xFFF) == 0
    delta_pages = (target_page - (pc & ~0xFFF)) >> 12
    assert -(1 << 20) <= delta_pages < (1 << 20)
    immlo = delta_pages & 3
    immhi = (delta_pages >> 2) & 0x7FFFF
    return 0x90000000 | (immlo << 29) | (immhi << 5) | (rd & 31)


def enc_movz_w(rd: int, imm16: int) -> int:
    assert 0 <= imm16 <= 0xFFFF
    return 0x52800000 | (imm16 << 5) | (rd & 31)


def enc_mov_w_wzr(rd: int) -> int:
    return 0x2A1F03E0 | (rd & 31)


def enc_add_x_imm(rd: int, rn: int, imm12: int) -> int:
    assert 0 <= imm12 <= 0xFFF
    return 0x91000000 | (imm12 << 10) | ((rn & 31) << 5) | (rd & 31)


def enc_ldr_x_imm(rt: int, rn: int, off: int) -> int:
    assert (off & 7) == 0 and 0 <= (off >> 3) <= 0xFFF
    return 0xF9400000 | ((off >> 3) << 10) | ((rn & 31) << 5) | (rt & 31)


def enc_ldr_w_imm(rt: int, rn: int, off: int) -> int:
    assert (off & 3) == 0 and 0 <= (off >> 2) <= 0xFFF
    return 0xB9400000 | ((off >> 2) << 10) | ((rn & 31) << 5) | (rt & 31)


def enc_ldrb_w_imm(rt: int, rn: int, off: int) -> int:
    assert 0 <= off <= 0xFFF
    return 0x39400000 | (off << 10) | ((rn & 31) << 5) | (rt & 31)


def enc_ldur_x(rt: int, rn: int, simm9: int) -> int:
    assert -256 <= simm9 <= 255
    return 0xF8400000 | ((simm9 & 0x1FF) << 12) | ((rn & 31) << 5) | (rt & 31)


def enc_csel_w(rd: int, rn: int, rm: int, cond: int) -> int:
    return 0x1A800000 | ((rm & 31) << 16) | ((cond & 0xF) << 12) | ((rn & 31) << 5) | (rd & 31)


def enc_str_w_imm(rt: int, rn: int, off: int) -> int:
    assert (off & 3) == 0 and 0 <= (off >> 2) <= 0xFFF
    return 0xB9000000 | ((off >> 2) << 10) | ((rn & 31) << 5) | (rt & 31)


def enc_cmp_w_imm(rn: int, imm12: int) -> int:
    assert 0 <= imm12 <= 0xFFF
    return 0x7100001F | (imm12 << 10) | ((rn & 31) << 5)


def enc_cmp_w_reg(rn: int, rm: int) -> int:
    return 0x6B00001F | ((rm & 31) << 16) | ((rn & 31) << 5)


def enc_add_w_reg(rd: int, rn: int, rm: int, lsl: int = 0) -> int:
    assert 0 <= lsl <= 31
    return 0x0B000000 | ((rm & 31) << 16) | (lsl << 10) | ((rn & 31) << 5) | (rd & 31)


def enc_tst_w_reg(rn: int, rm: int) -> int:
    return 0x6A00001F | ((rm & 31) << 16) | ((rn & 31) << 5)


def enc_cset_w(rd: int, cond: int) -> int:
    inv = cond ^ 1
    return 0x1A9F07E0 | (inv << 12) | (rd & 31)


def pack_insns(insns: list[int]) -> bytes:
    return b"".join(struct.pack("<I", i) for i in insns)


# ---- Switch Crypto & Container Helpers ----

def load_prod_keys(path: str) -> dict[str, bytes]:
    keys = {}
    with open(path, "r") as f:
        for line in f:
            line = line.strip()
            if not line or line.startswith("#") or "=" not in line:
                continue
            k, v = line.split("=", 1)
            keys[k.strip()] = bytes.fromhex(v.strip())
    return keys


def nca_xts_crypt(data: bytes, key: bytes, encrypt: bool) -> bytes:
    """Nintendo Switch NCA header AES-XTS (0x200-byte sectors, big-endian tweak)."""
    out = bytearray()
    k1, k2 = key[:16], key[16:32]
    for sec in range(len(data) // 0x200):
        tweak = sec.to_bytes(16, "big")
        t = bytearray(Cipher(algorithms.AES(k2), modes.ECB()).encryptor().update(tweak))
        chunk = data[sec * 0x200 : (sec + 1) * 0x200]
        aes_op = (
            Cipher(algorithms.AES(k1), modes.ECB()).encryptor()
            if encrypt
            else Cipher(algorithms.AES(k1), modes.ECB()).decryptor()
        )
        block_out = bytearray()
        for i in range(0, 0x200, 16):
            x = bytes(a ^ b for a, b in zip(chunk[i : i + 16], t))
            y = aes_op.update(x)
            block_out += bytes(a ^ b for a, b in zip(y, t))
            carry = 0
            for j in range(16):
                nc = (t[j] >> 7) & 1
                t[j] = ((t[j] << 1) | carry) & 0xFF
                carry = nc
            if carry:
                t[0] ^= 0x87
        out += block_out
    return bytes(out)


def aes_ecb_dec(data: bytes, key: bytes) -> bytes:
    return Cipher(algorithms.AES(key), modes.ECB()).decryptor().update(data)


def aes_ctr_crypt(data: bytes, key: bytes, ctr_upper: int, file_off: int) -> bytes:
    ctr = ctr_upper.to_bytes(8, "big") + (file_off >> 4).to_bytes(8, "big")
    return Cipher(algorithms.AES(key), modes.CTR(ctr)).decryptor().update(data)


def parse_pfs0(buf: bytes) -> list[tuple[str, bytes]]:
    magic, nfiles, str_sz, _ = struct.unpack_from("<4sIII", buf, 0)
    assert magic == b"PFS0", f"Bad PFS0 magic: {magic!r}"
    data_base = 16 + nfiles * 0x18 + str_sz
    files = []
    for i in range(nfiles):
        fo, fsz, fso, _ = struct.unpack_from("<QQII", buf, 16 + i * 0x18)
        name = buf[16 + nfiles * 0x18 + fso : data_base].split(b"\x00", 1)[0].decode()
        files.append((name, buf[data_base + fo : data_base + fo + fsz]))
    return files


def build_pfs0(files: list[tuple[str, bytes]], align: int = 0x20) -> bytes:
    str_table = bytearray()
    str_offs = []
    for name, _ in files:
        str_offs.append(len(str_table))
        str_table += name.encode("utf-8") + b"\x00"
    hdr_raw = 16 + len(files) * 0x18 + len(str_table)
    pad = (align - (hdr_raw % align)) % align
    str_table += b"\x00" * pad

    entries = bytearray()
    cur_off = 0
    for (_, content), s_off in zip(files, str_offs):
        entries += struct.pack("<QQII", cur_off, len(content), s_off, 0)
        cur_off += len(content)

    out = bytearray(struct.pack("<4sIII", b"PFS0", len(files), len(str_table), 0))
    out += entries
    out += str_table
    for _, content in files:
        out += content
    return bytes(out)


def build_pfs0_hash_table(pfs0_bytes: bytes, blk_sz: int) -> bytes:
    ht = bytearray()
    for off in range(0, len(pfs0_bytes), blk_sz):
        ht += hashlib.sha256(pfs0_bytes[off : off + blk_sz]).digest()
    return bytes(ht)


def read_xci_secure_ncas(xci_path: str) -> list[tuple[str, int, int]]:
    """Return [(name, file_offset, size), ...] from XCI secure HFS0."""
    with open(xci_path, "rb") as f:
        f.seek(0x130)
        hfs_off, _ = struct.unpack("<QQ", f.read(16))
        f.seek(hfs_off)
        magic, nfiles, str_sz, _ = struct.unpack("<4sIII", f.read(16))
        assert magic == b"HFS0"
        entries = [struct.unpack("<QQII8s32s", f.read(0x40)) for _ in range(nfiles)]
        strs = f.read(str_sz)
        data_base = hfs_off + 16 + nfiles * 0x40 + str_sz
        for off, sz, str_off, _, _, _ in entries:
            name = strs[str_off:].split(b"\x00", 1)[0].decode()
            if name == "secure":
                sec_base = data_base + off
                f.seek(sec_base)
                m2, nf2, ss2, _ = struct.unpack("<4sIII", f.read(16))
                assert m2 == b"HFS0"
                e2 = [struct.unpack("<QQII8s32s", f.read(0x40)) for _ in range(nf2)]
                s2 = f.read(ss2)
                db2 = sec_base + 16 + nf2 * 0x40 + ss2
                return [
                    (s2[so2:].split(b"\x00", 1)[0].decode(), db2 + o2, sz2)
                    for o2, sz2, so2, _, _, _ in e2
                ]
    raise RuntimeError("No secure partition found in XCI")


# ---- ARM64 Patching ----

def apply_arm64_patches(text_buf: bytearray, bag_size: int = 72) -> None:
    def patch(va: int, expected: bytes | None, replacement: bytes, desc: str):
        if expected is not None:
            actual = bytes(text_buf[va : va + len(expected)])
            if actual != expected:
                raise RuntimeError(
                    f"Mismatch for {desc} @ {va:#x}: expected {expected.hex()}, got {actual.hex()}"
                )
        assert va + len(replacement) <= len(text_buf), f"Patch {desc} exceeds .text!"
        text_buf[va : va + len(replacement)] = replacement
        print(f"  [OK] {desc} @ {va:#x} ({len(replacement)}B)")

    print("\n[1] No Night Mode (ALL dungeons forced Always Day)...")
    # Jump straight from 0x0913c0 -> 0x091408 (Case 0: Always Day), bypassing story-night,
    # night-only dungeon, and day_night_mode switch; frees 0x0913c4..0x091408 (68B) as dead cave.
    patch(0x0913C0, struct.pack("<I", 0x370003E0), struct.pack("<I", enc_b(0x0913C0, 0x091408)),
          "InitFloorDayNight: force Case 0 (Always Day, is_night=0, hide Sun/Moon HUD)")
    patch(0x091438, struct.pack("<I", 0x3607FC60), struct.pack("<I", enc_b(0x091438, 0x091408)),
          "InitFloorDayNight: suspended-save night-demo -> Case 0 (Always Day)")
    patch(0x09A440, struct.pack("<I", 0x394B500D), struct.pack("<I", enc_mov_w_wzr(13)),
          "UpdateDayNight: force floor mode 0 (Always Day)")

    print("\n[2] 3x Gold (Gitan) Earn...")
    cave_dun_gitan = 0x08989C
    patch(cave_dun_gitan, None, pack_insns([
        enc_cmp_w_imm(21, 0),
        enc_bcond(cave_dun_gitan + 4, cave_dun_gitan + 12, COND_LE),
        enc_add_w_reg(21, 21, 21, lsl=1),
        enc_add_w_reg(9, 10, 21),
        RET,
    ]), "Cave: DungeonCharacter::AddGitan 3x helper")
    patch(0x0FAB98, struct.pack("<I", 0x0B150149), struct.pack("<I", enc_bl(0x0FAB98, cave_dun_gitan)),
          "DungeonCharacter::AddGitan: hook add w9, w10, w21 -> 3x helper")

    cave_sd_gitan = 0x0898B0
    patch(cave_sd_gitan, None, pack_insns([
        enc_cmp_w_imm(1, 0),
        enc_bcond(cave_sd_gitan + 4, cave_sd_gitan + 12, COND_LE),
        enc_add_w_reg(1, 1, 1, lsl=1),
        enc_add_w_reg(8, 9, 1),
        RET,
    ]), "Cave: SaveData::AddCarriedGitan 3x helper")
    patch(0x148C68, struct.pack("<I", 0x0B010128), struct.pack("<I", enc_bl(0x148C68, cave_sd_gitan)),
          "SaveData::AddCarriedGitan: hook add w8, w9, w1 -> 3x helper")

    print(f"\n[3] Expanded Backpack ({bag_size} slots)...")
    alloc_size = 0xE8 + bag_size * 8
    for addr in (0x07C7F4, 0x07CEBC, 0x07CEDC):
        patch(addr, struct.pack("<I", 0x52801D00), struct.pack("<I", enc_movz_w(0, alloc_size)),
              f"new ItemBag @ {addr:#x}: alloc 0xE8 -> {alloc_size:#x}")
    patch(0x16A67C, struct.pack("<I", 0x91008001), struct.pack("<I", enc_add_x_imm(1, 0, 0xE8)),
          "ItemBag::ItemBag: ptr_array this+0x20 -> this+0xE8")
    patch(0x16A680, struct.pack("<I", 0x321D07E2), struct.pack("<I", enc_movz_w(2, bag_size)),
          f"ItemBag::ItemBag: capacity 24 -> {bag_size}")

    cave_bag_deser = 0x09143C  # 24B inside dead night-demo branch (0x09143c..0x09145c)
    patch(cave_bag_deser, None, pack_insns([
        0xA9BF7BFD,
        enc_bl(cave_bag_deser + 4, 0x187F70),
        enc_ldr_w_imm(8, 20, 0x10),
        enc_str_w_imm(8, 20, 0x14),
        0xA8C17BFD,
        RET,
    ]), "Cave: ItemBag::Deserialize auto-upgrade helper")
    patch(0x16D92C, struct.pack("<I", enc_bl(0x16D92C, 0x187F70)),
          struct.pack("<I", enc_bl(0x16D92C, cave_bag_deser)),
          "ItemBag::Deserialize: hook ItemContainer::Deserialize -> auto-upgrade helper")

    cave_bracelet = 0x0898C4
    patch(cave_bracelet, None, pack_insns([
        enc_ldr_w_imm(8, 20, 0x18),
        enc_cmp_w_reg(1, 8),
        RET,
    ]), "Cave: ItemBag bracelet index bounds-check helper")
    patch(0x16DA00, struct.pack("<II", 0x7100603F, 0x540001A0),
          pack_insns([enc_bl(0x16DA00, cave_bracelet), enc_bcond(0x16DA04, 0x16DA38, COND_HS)]),
          "ItemBag::Deserialize: bracelet 1 bounds check")
    patch(0x16DA3C, struct.pack("<II", 0x7100603F, 0x540001A0),
          pack_insns([enc_bl(0x16DA3C, cave_bracelet), enc_bcond(0x16DA40, 0x16DA74, COND_HS)]),
          "ItemBag::Deserialize: bracelet 2 bounds check")
    patch(0x16DBC4, struct.pack("<I", 0x321D07F6), struct.pack("<I", enc_movz_w(22, 0xFF)),
          "ItemBag::Serialize: bracelet 1 sentinel 0x18 -> 0xFF")
    patch(0x16DC00, struct.pack("<I", 0x321D07F5), struct.pack("<I", enc_movz_w(21, 0xFF)),
          "ItemBag::Serialize: bracelet 2 sentinel 0x18 -> 0xFF")

    print("\n[4] Instant Conversation, Cutscene & Opening Movie Skip...")
    patch(0x0785C0, struct.pack("<I", 0x54FFFC8B), struct.pack("<I", NOP),
          "Opening Movie: remove 500ms skip lock")
    patch(0x078600, struct.pack("<I", 0x370000A8), struct.pack("<I", enc_b(0x078600, 0x078614)),
          "Opening Movie: single button press immediately exits opening")
    patch(0x089898, struct.pack("<I", 0x350003CB), struct.pack("<I", enc_b(0x089898, 0x089910)),
          "IsMessageAdvance: always enable hold-to-fast-forward (path 1)")
    patch(0x08990C, struct.pack("<I", 0x34FFFC8B), struct.pack("<I", NOP),
          "IsMessageAdvance: always enable hold-to-fast-forward (path 2)")

    cave_msg_skip = 0x078604  # 16B dead after Opening Movie `0x078600: b #0x78614`
    patch(cave_msg_skip, None, pack_insns([
        enc_ldr_w_imm(8, 8, 0x110),                 # ldr w8, [x8, #0x110] (Pad->held)
        0x7216011F,                                 # tst w8, #0x400 (X key ONLY)
        enc_cset_w(20, COND_NE),                    # cset w20, ne
        RET,
    ]), "Cave: IsMessageAdvance X-only hold helper")
    patch(0x089970, struct.pack("<II", 0x39444108, 0x53010514),
          pack_insns([enc_bl(0x089970, cave_msg_skip), NOP]),
          "IsMessageAdvance: hook held-button check -> X-only fast-forward")

    # WaitFrames / WaitFramesSkippable: X key ONLY (0x400), and ONLY outside dungeons
    # (g_SceneManager at [0x7ed630], scene_id at +0x8c: dungeon scenes are 2 and 3, i.e. (id & ~1) == 2).
    cave_wf = 0x09146C  # 100B inside dead InitFloorDayNight cases (0x09146c..0x0914d8)
    patch(cave_wf, None, pack_insns([
        enc_cmp_w_imm(0, 1),                        # +00: cmp w0, #1
        enc_bcond(cave_wf + 0x04, cave_wf + 0x60, COND_LE),   # +04: b.le ret
        enc_adrp(cave_wf + 0x08, 0x7ED000, 8),      # +08: adrp x8, #0x7ed000 (GOT)
        enc_ldr_x_imm(9, 8, 0x630),                 # +0c: ldr x9, [x8, #0x630] (&g_SceneManager)
        enc_ldr_x_imm(9, 9, 0),                     # +10: ldr x9, [x9] (g_SceneManager)
        enc_cbz(cave_wf + 0x14, cave_wf + 0x28, 9), # +14: cbz x9, check_pad (NULL = boot/logo)
        enc_ldr_w_imm(9, 9, 0x8C),                  # +18: ldr w9, [x9, #0x8c] (scene_id)
        0x121F7929,                                 # +1c: and w9, w9, #0xfffffffe
        enc_cmp_w_imm(9, 2),                        # +20: cmp w9, #2 (dungeon scene 2 or 3?)
        enc_bcond(cave_wf + 0x24, cave_wf + 0x5C, COND_EQ),   # +24: b.eq restore_cmp (keep normal dungeon speed!)
        enc_ldr_x_imm(8, 8, 0x5B0),                 # +28: check_pad: ldr x8, [x8, #0x5b0] (&g_PadManager)
        enc_ldr_x_imm(8, 8, 0),                     # +2c: ldr x8, [x8] (g_PadManager)
        enc_cbz(cave_wf + 0x30, cave_wf + 0x5C, 8), # +30: cbz x8, restore_cmp
        enc_ldrb_w_imm(9, 8, 0x1A4),                # +34: ldrb w9, [x8, #0x1a4] (is_split?)
        enc_cbz(cave_wf + 0x38, cave_wf + 0x44, 9, is64=False),  # +38: cbz w9, unsplit
        enc_ldr_x_imm(8, 8, 0x188),                 # +3c: ldr x8, [x8, #0x188] (split Pad*)
        enc_b(cave_wf + 0x40, cave_wf + 0x48),      # +40: b read_pad
        enc_add_x_imm(8, 8, 8),                     # +44: unsplit: add x8, x8, #8
        enc_cbz(cave_wf + 0x48, cave_wf + 0x5C, 8), # +48: read_pad: cbz x8, restore_cmp
        enc_ldr_w_imm(8, 8, 0x110),                 # +4c: ldr w8, [x8, #0x110] (Pad->held)
        0x7216011F,                                 # +50: tst w8, #0x400 (X key ONLY)
        enc_bcond(cave_wf + 0x54, cave_wf + 0x5C, COND_EQ),   # +54: b.eq restore_cmp
        enc_movz_w(0, 1),                           # +58: mov w0, #1
        enc_cmp_w_imm(0, 1),                        # +5c: restore_cmp: cmp w0, #1
        RET,                                        # +60: ret
    ]), "Cave: WaitFrames / WaitFramesSkippable X-only non-dungeon skip helper")
    patch(0x08689C, struct.pack("<I", 0x7100041F), struct.pack("<I", enc_bl(0x08689C, cave_wf)),
          "WaitFrames (0x086890): hook cmp w0, #1 -> X-only cutscene/event skip helper")
    patch(0x086940, struct.pack("<I", 0x7100041F), struct.pack("<I", enc_bl(0x086940, cave_wf)),
          "WaitFramesSkippable (0x086930): hook cmp w0, #1 -> X-only cutscene/event skip helper")

    # 4d. Instant Dialogue Text Print (0 frames/char), Page Scroll (0 frames), and Inline [WAIT] (0 frames)
    #     when holding X ONLY (0x0400). Inside MessageBox, [x29, #-0x78] is already the active Pad*.
    cave_char_delay = 0x0913C4  # 24B inside freed InitFloorDayNight (0x0913c4..0x091408)
    patch(cave_char_delay, None, pack_insns([
        enc_ldur_x(9, 29, -0x78),                   # ldur x9, [x29, #-0x78] (Pad*)
        enc_ldr_w_imm(9, 9, 0x110),                 # ldr w9, [x9, #0x110] (Pad->held)
        enc_ldr_w_imm(8, 24, 0),                    # ldr w8, [x24] (normal frames_per_char)
        0x7216013F,                                 # tst w9, #0x400 (X key ONLY)
        enc_csel_w(8, 31, 8, COND_NE),              # csel w8, wzr, w8, ne (0 frames/char if held!)
        RET,
    ]), "Cave: MessageBox instant text print (0 frames/char when holding X)")
    patch(0x166968, struct.pack("<I", 0xB9400308), struct.pack("<I", enc_bl(0x166968, cave_char_delay)),
          "MessageBox: hook per-char delay -> instant text helper")

    cave_page_scroll = 0x0913DC  # 24B inside freed InitFloorDayNight (0x0913c4..0x091408)
    patch(cave_page_scroll, None, pack_insns([
        enc_ldur_x(10, 29, -0x78),                  # ldur x10, [x29, #-0x78] (Pad*)
        enc_ldr_w_imm(10, 10, 0x110),               # ldr w10, [x10, #0x110] (Pad->held)
        0x7216015F,                                 # tst w10, #0x400 (X key ONLY)
        enc_csel_w(9, 31, 9, COND_NE),              # csel w9, wzr, w9, ne (0-frame scroll if held!)
        enc_cmp_w_imm(9, 1),                        # cmp w9, #1 (original insn)
        RET,
    ]), "Cave: MessageBox instant page scroll (0 frames when holding X)")
    patch(0x166FF8, struct.pack("<I", 0x7100053F), struct.pack("<I", enc_bl(0x166FF8, cave_page_scroll)),
          "MessageBox: hook page scroll -> instant scroll helper")

    cave_inline_wait = 0x089944  # 24B inside dead IsMessageAdvance branch (0x089944..0x08995c)
    patch(cave_inline_wait, None, pack_insns([
        0x7840273A,                                 # ldrh w26, [x25], #2 (original insn)
        enc_ldur_x(9, 29, -0x78),                   # ldur x9, [x29, #-0x78] (Pad*)
        enc_ldr_w_imm(9, 9, 0x110),                 # ldr w9, [x9, #0x110] (Pad->held)
        0x7216013F,                                 # tst w9, #0x400 (X key ONLY)
        enc_csel_w(26, 31, 26, COND_NE),            # csel w26, wzr, w26, ne (0-frame wait if held!)
        RET,
    ]), "Cave: MessageBox instant inline [WAIT] (0 frames when holding X)")
    patch(0x166BA0, struct.pack("<I", 0x7840273A), struct.pack("<I", enc_bl(0x166BA0, cave_inline_wait)),
          "MessageBox: hook inline [WAIT] -> instant wait helper")


def patch_main_nso(orig_nso: bytes, bag_size: int = 72) -> bytes:
    assert orig_nso[:4] == b"NSO0", "Not an NSO0 binary"
    build_id = orig_nso[0x40:0x54].hex().upper()
    if build_id != BUILD_ID:
        raise RuntimeError(f"Unexpected NSO Build ID {build_id}, expected {BUILD_ID}")

    flags = struct.unpack_from("<I", orig_nso, 0x0C)[0]
    t_off, t_loc, t_sz = struct.unpack_from("<III", orig_nso, 0x10)
    r_off, r_loc, r_sz = struct.unpack_from("<III", orig_nso, 0x20)
    d_off, d_loc, d_sz = struct.unpack_from("<III", orig_nso, 0x30)
    t_csz, r_csz, d_csz = struct.unpack_from("<III", orig_nso, 0x60)
    assert t_sz == TEXT_SIZE_EXPECTED, f"Unexpected .text size {t_sz:#x}"

    raw_text = orig_nso[t_off : t_off + t_csz]
    text_uncomp = bytearray(lz4.block.decompress(raw_text, uncompressed_size=t_sz) if (flags & 1) else raw_text)
    if flags & 8:
        assert hashlib.sha256(text_uncomp).digest() == orig_nso[0xA0:0xC0], "Original .text SHA256 mismatch"

    apply_arm64_patches(text_uncomp, bag_size=bag_size)

    new_text_hash = hashlib.sha256(text_uncomp).digest()
    new_text_comp = lz4.block.compress(bytes(text_uncomp), store_size=False) if (flags & 1) else bytes(text_uncomp)
    delta = len(new_text_comp) - t_csz
    print(f"\n[NSO] Recompressed .text: {t_csz:#x} -> {len(new_text_comp):#x} (delta={delta:+d} bytes)")

    # Rebuild NSO0 header + prefix + compressed .text + untouched .rodata/.data
    hdr = bytearray(orig_nso[:0x100])
    struct.pack_into("<I", hdr, 0x20, r_off + delta)
    struct.pack_into("<I", hdr, 0x30, d_off + delta)
    struct.pack_into("<I", hdr, 0x60, len(new_text_comp))
    if flags & 8:
        hdr[0xA0:0xC0] = new_text_hash

    prefix = orig_nso[0x100:t_off]
    tail = orig_nso[r_off:]
    return bytes(hdr) + prefix + new_text_comp + tail


# ---- NCA & NSP Repacking ----

def get_nca_section0_key(hdr: bytes, keys: dict[str, bytes]) -> bytes:
    kgen = max(hdr[0x206], hdr[0x220])
    kek_idx = 0 if kgen == 0 else kgen - 1
    return aes_ecb_dec(hdr[0x320:0x330], keys[f"key_area_key_application_{kek_idx:02x}"])


def patch_program_nca_bytes(nca_bytes: bytearray, keys: dict[str, bytes], bag_size: int) -> tuple[bytes, bytes]:
    """Patch Program NCA in-place (ExeFS main NSO + dist=0). Returns (new_sha256, new_ncaid)."""
    hdr = bytearray(nca_xts_crypt(bytes(nca_bytes[:0xC00]), keys["header_key"], encrypt=False))
    assert hdr[0x200:0x204] == b"NCA3"
    dec_key = get_nca_section0_key(bytes(hdr), keys)

    s_start, s_end = struct.unpack_from("<II", hdr, 0x240)
    s_off, s_sz = s_start * 0x200, (s_end - s_start) * 0x200
    fsh = bytearray(hdr[0x400:0x600])
    ctr_upper = struct.unpack_from("<Q", fsh, 0x140)[0]
    blk_sz, _, h_off, h_sz, pfs_off, pfs_sz = struct.unpack_from("<IIQQQQ", fsh, 0x28)

    dec_sec0 = aes_ctr_crypt(bytes(nca_bytes[s_off : s_off + s_sz]), dec_key, ctr_upper, s_off)
    assert hashlib.sha256(dec_sec0[h_off : h_off + h_sz]).digest() == bytes(fsh[0x08:0x28])

    exefs_files = parse_pfs0(dec_sec0[pfs_off : pfs_off + pfs_sz])
    new_exefs_files = []
    for name, content in exefs_files:
        if name == "main":
            new_exefs_files.append((name, patch_main_nso(content, bag_size=bag_size)))
        else:
            new_exefs_files.append((name, content))

    new_pfs0 = build_pfs0(new_exefs_files, align=0x20)
    new_ht = build_pfs0_hash_table(new_pfs0, blk_sz)
    assert len(new_ht) <= pfs_off, "Hash table overflowed pfs_off"
    assert pfs_off + len(new_pfs0) <= s_sz, (
        f"Patched ExeFS ({pfs_off + len(new_pfs0):#x}) exceeds Section 0 ({s_sz:#x})"
    )

    new_sec0_plain = bytearray(s_sz)
    new_sec0_plain[h_off : h_off + len(new_ht)] = new_ht
    new_sec0_plain[pfs_off : pfs_off + len(new_pfs0)] = new_pfs0

    # Update fs_headers[0] + section_hashes[0] + dist=0
    fsh[0x08:0x28] = hashlib.sha256(new_ht).digest()
    struct.pack_into("<Q", fsh, 0x38, len(new_ht))
    struct.pack_into("<Q", fsh, 0x48, len(new_pfs0))
    hdr[0x400:0x600] = fsh
    hdr[0x280:0x2A0] = hashlib.sha256(bytes(fsh)).digest()
    hdr[0x204] = 0  # distribution_type = Download (NSP)

    nca_bytes[:0xC00] = nca_xts_crypt(bytes(hdr), keys["header_key"], encrypt=True)
    nca_bytes[s_off : s_off + s_sz] = aes_ctr_crypt(bytes(new_sec0_plain), dec_key, ctr_upper, s_off)

    sha = hashlib.sha256(nca_bytes).digest()
    return sha, sha[:16]


def set_nca_dist_zero(nca_bytes: bytearray, keys: dict[str, bytes]) -> tuple[bytes, bytes]:
    hdr = bytearray(nca_xts_crypt(bytes(nca_bytes[:0xC00]), keys["header_key"], encrypt=False))
    hdr[0x204] = 0
    nca_bytes[:0xC00] = nca_xts_crypt(bytes(hdr), keys["header_key"], encrypt=True)
    sha = hashlib.sha256(nca_bytes).digest()
    return sha, sha[:16]


def rebuild_cnmt_nca(
    orig_meta: bytes,
    keys: dict[str, bytes],
    old_to_new: dict[bytes, tuple[bytes, bytes, int]],
) -> tuple[bytes, bytes, bytes]:
    """Update .cnmt content entries with new (sha256, ncaid, size) and re-encrypt Meta NCA."""
    meta = bytearray(orig_meta)
    hdr = bytearray(nca_xts_crypt(bytes(meta[:0xC00]), keys["header_key"], encrypt=False))
    dec_key = get_nca_section0_key(bytes(hdr), keys)
    s_start, s_end = struct.unpack_from("<II", hdr, 0x240)
    s_off, s_sz = s_start * 0x200, (s_end - s_start) * 0x200
    fsh = bytearray(hdr[0x400:0x600])
    ctr_upper = struct.unpack_from("<Q", fsh, 0x140)[0]
    blk_sz, _, h_off, h_sz, pfs_off, pfs_sz = struct.unpack_from("<IIQQQQ", fsh, 0x28)

    dec_sec0 = aes_ctr_crypt(bytes(meta[s_off : s_off + s_sz]), dec_key, ctr_upper, s_off)
    files = parse_pfs0(dec_sec0[pfs_off : pfs_off + pfs_sz])
    new_files = []
    for name, content in files:
        if name.endswith(".cnmt"):
            cnmt = bytearray(content)
            ext_sz = struct.unpack_from("<H", cnmt, 0x0E)[0]
            cnt = struct.unpack_from("<H", cnmt, 0x10)[0]
            pos = 0x20 + ext_sz
            for _ in range(cnt):
                old_id = bytes(cnmt[pos + 32 : pos + 48])
                new_sha, new_id, new_sz = old_to_new[old_id]
                cnmt[pos : pos + 32] = new_sha
                cnmt[pos + 32 : pos + 48] = new_id
                cnmt[pos + 48 : pos + 54] = new_sz.to_bytes(6, "little")
                pos += 56
            new_files.append((name, bytes(cnmt)))
        else:
            new_files.append((name, content))

    new_pfs0 = build_pfs0(new_files, align=0x20)
    new_ht = build_pfs0_hash_table(new_pfs0, blk_sz)
    assert pfs_off + len(new_pfs0) <= s_sz

    new_sec0_plain = bytearray(s_sz)
    new_sec0_plain[h_off : h_off + len(new_ht)] = new_ht
    new_sec0_plain[pfs_off : pfs_off + len(new_pfs0)] = new_pfs0

    fsh[0x08:0x28] = hashlib.sha256(new_ht).digest()
    struct.pack_into("<Q", fsh, 0x38, len(new_ht))
    struct.pack_into("<Q", fsh, 0x48, len(new_pfs0))
    hdr[0x400:0x600] = fsh
    hdr[0x280:0x2A0] = hashlib.sha256(bytes(fsh)).digest()
    hdr[0x204] = 0

    meta[:0xC00] = nca_xts_crypt(bytes(hdr), keys["header_key"], encrypt=True)
    meta[s_off : s_off + s_sz] = aes_ctr_crypt(bytes(new_sec0_plain), dec_key, ctr_upper, s_off)

    sha = hashlib.sha256(meta).digest()
    return bytes(meta), sha, sha[:16]


def write_nsp(out_path: str, nca_items: list[tuple[str, bytes | bytearray]]) -> None:
    str_table = bytearray()
    str_offs = []
    for name, _ in nca_items:
        str_offs.append(len(str_table))
        str_table += name.encode("utf-8") + b"\x00"
    hdr_raw = 16 + len(nca_items) * 0x18 + len(str_table)
    pad = (0x20 - (hdr_raw % 0x20)) % 0x20
    str_table += b"\x00" * pad

    entries = bytearray()
    cur_off = 0
    for (_, data), s_off in zip(nca_items, str_offs):
        entries += struct.pack("<QQII", cur_off, len(data), s_off, 0)
        cur_off += len(data)

    os.makedirs(os.path.dirname(os.path.abspath(out_path)), exist_ok=True)
    with open(out_path, "wb") as f:
        f.write(struct.pack("<4sIII", b"PFS0", len(nca_items), len(str_table), 0))
        f.write(entries)
        f.write(str_table)
        for _, data in nca_items:
            f.write(data)


# ---- End-to-End Verification of Generated NSP ----

def verify_nsp(nsp_path: str, keys: dict[str, bytes]) -> None:
    print(f"\n[VERIFY] Reading back {nsp_path} ({os.path.getsize(nsp_path)} bytes)...")
    with open(nsp_path, "rb") as f:
        magic, nfiles, str_sz, _ = struct.unpack("<4sIII", f.read(16))
        assert magic == b"PFS0", f"NSP magic invalid: {magic!r}"
        entries = [struct.unpack("<QQII", f.read(0x18)) for _ in range(nfiles)]
        strs = f.read(str_sz)
        data_base = 16 + nfiles * 0x18 + str_sz
        file_map = {}
        for fo, fsz, fso, _ in entries:
            name = strs[fso:].split(b"\x00", 1)[0].decode()
            file_map[name] = (data_base + fo, fsz)
        print(f"  NSP PFS0 files ({nfiles}): {list(file_map.keys())}")

        # 1. Verify Meta CNMT NCA
        meta_names = [n for n in file_map if n.endswith(".cnmt.nca")]
        assert len(meta_names) == 1
        meta_name = meta_names[0]
        moff, msz = file_map[meta_name]
        f.seek(moff)
        meta_raw = f.read(msz)
        meta_sha = hashlib.sha256(meta_raw).digest()
        assert meta_name == f"{meta_sha[:16].hex()}.cnmt.nca", "Meta NCA filename/SHA256 mismatch"
        mhdr = nca_xts_crypt(meta_raw[:0xC00], keys["header_key"], False)
        assert mhdr[0x204] == 0, "Meta NCA dist != 0"
        assert hashlib.sha256(mhdr[0x400:0x600]).digest() == mhdr[0x280:0x2A0], "Meta section_hashes[0] mismatch"
        mkey = get_nca_section0_key(mhdr, keys)
        ms_start, ms_end = struct.unpack_from("<II", mhdr, 0x240)
        ms_off, ms_sz = ms_start * 0x200, (ms_end - ms_start) * 0x200
        mfsh = mhdr[0x400:0x600]
        m_ctr = struct.unpack_from("<Q", mfsh, 0x140)[0]
        m_blk, _, m_hoff, m_hsz, m_poff, m_psz = struct.unpack_from("<IIQQQQ", mfsh, 0x28)
        mdec = aes_ctr_crypt(meta_raw[ms_off : ms_off + ms_sz], mkey, m_ctr, ms_off)
        assert hashlib.sha256(mdec[m_hoff : m_hoff + m_hsz]).digest() == mfsh[0x08:0x28], "Meta MasterHash mismatch"
        mpfs_files = parse_pfs0(mdec[m_poff : m_poff + m_psz])
        cnmt = next(c for n, c in mpfs_files if n.endswith(".cnmt"))

        # 2. Verify all 4 NCAs listed in CNMT
        ext_sz = struct.unpack_from("<H", cnmt, 0x0E)[0]
        cnt = struct.unpack_from("<H", cnmt, 0x10)[0]
        pos = 0x20 + ext_sz
        prog_name = None
        for _ in range(cnt):
            exp_sha = cnmt[pos : pos + 32]
            exp_id = cnmt[pos + 32 : pos + 48]
            exp_sz = int.from_bytes(cnmt[pos + 48 : pos + 54], "little")
            ctype = cnmt[pos + 54]
            pos += 56
            fname = f"{exp_id.hex()}.nca"
            assert fname in file_map, f"Missing NCA {fname} in NSP"
            off, sz = file_map[fname]
            assert sz == exp_sz, f"Size mismatch for {fname}"
            f.seek(off)
            h = hashlib.sha256()
            rem = sz
            while rem > 0:
                chunk = f.read(min(rem, 4 * 1024 * 1024))
                h.update(chunk)
                rem -= len(chunk)
            assert h.digest() == exp_sha, f"SHA256 mismatch for {fname}"
            print(f"  [OK] CNMT Entry type={ctype}: {fname} ({sz:#x}B, SHA256 verified)")
            if ctype == 1:
                prog_name = fname

        # 3. Verify Program NCA ExeFS hashes + NSO0 SHA256 + Capstone ARM64 disassembly
        assert prog_name is not None
        poff, _ = file_map[prog_name]
        f.seek(poff)
        phdr = nca_xts_crypt(f.read(0xC00), keys["header_key"], False)
        assert phdr[0x204] == 0, "Program NCA dist != 0"
        assert hashlib.sha256(phdr[0x400:0x600]).digest() == phdr[0x280:0x2A0], "Program section_hashes[0] mismatch"
        pkey = get_nca_section0_key(phdr, keys)
        ps_start, ps_end = struct.unpack_from("<II", phdr, 0x240)
        ps_off, ps_sz = ps_start * 0x200, (ps_end - ps_start) * 0x200
        pfsh = phdr[0x400:0x600]
        p_ctr = struct.unpack_from("<Q", pfsh, 0x140)[0]
        p_blk, _, p_hoff, p_hsz, p_poff, p_psz = struct.unpack_from("<IIQQQQ", pfsh, 0x28)
        f.seek(poff + ps_off)
        pdec = aes_ctr_crypt(f.read(ps_sz), pkey, p_ctr, ps_off)
        assert hashlib.sha256(pdec[p_hoff : p_hoff + p_hsz]).digest() == pfsh[0x08:0x28], "Program MasterHash mismatch"
        pfs_bytes = pdec[p_poff : p_poff + p_psz]
        assert build_pfs0_hash_table(pfs_bytes, p_blk) == pdec[p_hoff : p_hoff + p_hsz], "Program ExeFS block hash mismatch"
        exefs = dict(parse_pfs0(pfs_bytes))
        main_nso = exefs["main"]
        flags = struct.unpack_from("<I", main_nso, 0x0C)[0]
        t_off, _, t_sz = struct.unpack_from("<III", main_nso, 0x10)
        r_off, _, r_sz = struct.unpack_from("<III", main_nso, 0x20)
        d_off, _, d_sz = struct.unpack_from("<III", main_nso, 0x30)
        t_csz, r_csz, d_csz = struct.unpack_from("<III", main_nso, 0x60)
        text_u = lz4.block.decompress(main_nso[t_off : t_off + t_csz], uncompressed_size=t_sz)
        ro_u = lz4.block.decompress(main_nso[r_off : r_off + r_csz], uncompressed_size=r_sz)
        da_u = lz4.block.decompress(main_nso[d_off : d_off + d_csz], uncompressed_size=d_sz)
        assert hashlib.sha256(text_u).digest() == main_nso[0xA0:0xC0], "NSO .text SHA256 mismatch"
        assert hashlib.sha256(ro_u).digest() == main_nso[0xC0:0xE0], "NSO .rodata SHA256 mismatch"
        assert hashlib.sha256(da_u).digest() == main_nso[0xE0:0x100], "NSO .data SHA256 mismatch"
        print("  [OK] Program NCA ExeFS MasterHash, all block hashes, and NSO0 .text/.rodata/.data SHA256 verified!")

        from capstone import Cs, CS_ARCH_ARM64, CS_MODE_ARM
        md = Cs(CS_ARCH_ARM64, CS_MODE_ARM)
        checks = [
            ("InitFloorDayNight", 0x0913C0, 0x0913E8),
            ("UpdateDayNight", 0x09A440, 0x09A448),
            ("DungeonAddGitan", 0x0FAB98, 0x0FAB9C),
            ("SaveDataAddGitan", 0x148C68, 0x148C6C),
            ("ItemBag::ItemBag", 0x16A67C, 0x16A684),
            ("WaitFrames hook", 0x08689C, 0x0868A4),
            ("WaitFramesSkippable", 0x086940, 0x086948),
            ("IsMessageAdvance", 0x089970, 0x089978),
            ("MsgBox char delay", 0x166968, 0x166970),
            ("MsgBox inline wait", 0x166BA0, 0x166BA8),
            ("MsgBox page scroll", 0x166FF8, 0x167000),
            ("Cave char_delay", 0x0913C4, 0x0913DC),
            ("Cave page_scroll", 0x0913DC, 0x0913F4),
            ("Cave inline_wait", 0x089944, 0x08995C),
            ("Cave msg_skip", 0x078604, 0x078614),
            ("Cave waitframes", 0x09146C, 0x0914D0),
        ]
        for label, s, e in checks:
            insns = "; ".join(f"{i.mnemonic} {i.op_str}" for i in md.disasm(text_u[s:e], s))
            print(f"  [OK] {label} @ {s:#x}: {insns}")


def main():
    parser = argparse.ArgumentParser(description="Build standalone patched Shiren 5 Plus (Switch) .nsp")
    parser.add_argument("input_xci", help="Path to source Shiren5Plus_Switch.xci")
    parser.add_argument("output_nsp", help="Path to output patched .nsp")
    parser.add_argument("--keys", default="/home/chih/.local/share/eden/keys/prod.keys", help="Path to prod.keys")
    parser.add_argument("--bag-size", type=int, default=72, help="Backpack slots (default: 72)")
    args = parser.parse_args()

    keys = load_prod_keys(args.keys)
    ncas = read_xci_secure_ncas(args.input_xci)
    print(f"Source XCI: {args.input_xci} ({len(ncas)} NCAs in secure partition)")

    old_to_new: dict[bytes, tuple[bytes, bytes, int]] = {}
    out_ncas: list[tuple[str, bytes | bytearray]] = []
    orig_meta_bytes = None

    with open(args.input_xci, "rb") as f:
        for name, off, sz in ncas:
            f.seek(off)
            raw = bytearray(f.read(sz))
            if name.endswith(".cnmt.nca"):
                orig_meta_bytes = bytes(raw)
                continue
            old_id = bytes.fromhex(name.split(".")[0])
            hdr_peek = nca_xts_crypt(bytes(raw[:0xC00]), keys["header_key"], False)
            ctype = hdr_peek[0x205]
            if ctype == 0:  # Program NCA
                print(f"\nPatching Program NCA ({name}, {sz / 1048576:.2f} MiB)...")
                new_sha, new_id = patch_program_nca_bytes(raw, keys, bag_size=args.bag_size)
            else:
                new_sha, new_id = set_nca_dist_zero(raw, keys)
            old_to_new[old_id] = (new_sha, new_id, len(raw))
            out_ncas.append((f"{new_id.hex()}.nca", raw))

    assert orig_meta_bytes is not None
    meta_bytes, _, meta_id = rebuild_cnmt_nca(orig_meta_bytes, keys, old_to_new)
    out_ncas.append((f"{meta_id.hex()}.cnmt.nca", meta_bytes))

    print(f"\nWriting standalone NSP: {args.output_nsp}...")
    write_nsp(args.output_nsp, out_ncas)
    verify_nsp(args.output_nsp, keys)


if __name__ == "__main__":
    main()
