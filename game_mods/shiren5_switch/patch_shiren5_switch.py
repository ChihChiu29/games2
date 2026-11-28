#!/usr/bin/env python3
"""
Shiren the Wanderer 5 Plus (Nintendo Switch, TitleID 01001960101C6000 / Update 01001960101C6800)
Standalone NSP Builder & QoL Patcher — supports BOTH:
  - Base Game v1.0.0 (.xci or .nsp, Build ID 49376F1A3073E2CB971E83F0C9DCC1898314F873)
  - Update v1.0.4    (.nsp,         Build ID FB19CF5B87C694185F8305793DA00C6C94122F3D)

Features (matching Shiren 5 NDS QoL mod):
  1. No Night Mode (ALL dungeons, INCLUDING night-only / story night floors)
  2. 3x Gold (Gitan) Earn (spending & bank withdrawals untouched)
  3. 3x Backpack Size (72 slots / 9 pages, auto-upgrading existing 24-slot saves)
  4. Instant Conversation (hold X: 0-frame char print, page scroll, inline wait),
     Cutscene WaitFrames (hold X outside dungeon scenes 2 & 3), and
     Immediate Opening Movie Skip (any button)
"""

import argparse
import hashlib
import os
import struct
import lz4.block
from cryptography.hazmat.primitives.ciphers import Cipher, algorithms, modes

# Per-BuildID offset tables (v1.0.4 shifts 0x078000..0x09B000 by +0x40 and 0x0FA000..0x188000 by +0x460)
PROFILES = {
    "49376F1A3073E2CB971E83F0C9DCC1898314F873": {
        "label": "JP v1.0.0 (Base)",
        "text_size": 0x429420,
        "d_lo": 0x0,
        "d_hi": 0x0,
        "got_page": 0x7ED000,
        "got_scene_mgr": 0x630,
        "got_pad_mgr": 0x5B0,
    },
    "FB19CF5B87C694185F8305793DA00C6C94122F3D": {
        "label": "JP v1.0.4 (Update)",
        "text_size": 0x429A00,
        "d_lo": 0x40,
        "d_hi": 0x460,
        "got_page": 0x7ED000,
        "got_scene_mgr": 0x630,
        "got_pad_mgr": 0x5B0,
    },
}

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


def decrypt_ticket_titlekey(tik_bytes: bytes, keys: dict[str, bytes]) -> tuple[bytes, bytes]:
    """Return (rights_id, decrypted_titlekey) from a Switch common ticket."""
    enc_tk = tik_bytes[0x180:0x190]
    kgen = tik_bytes[0x285]
    rid = tik_bytes[0x2A0:0x2B0]
    tk_kek = keys[f"titlekek_{(0 if kgen == 0 else kgen - 1):02x}"]
    return rid, aes_ecb_dec(enc_tk, tk_kek)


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


def read_container_entries(path: str) -> tuple[str, list[tuple[str, int, int]]]:
    """Read entries from either an .xci (secure HFS0) or .nsp (PFS0)."""
    with open(path, "rb") as f:
        head = f.read(4)
        if head == b"PFS0":
            f.seek(0)
            magic, nfiles, str_sz, _ = struct.unpack("<4sIII", f.read(16))
            entries = [struct.unpack("<QQII", f.read(0x18)) for _ in range(nfiles)]
            strs = f.read(str_sz)
            data_base = 16 + nfiles * 0x18 + str_sz
            return "nsp", [
                (strs[fso:].split(b"\x00", 1)[0].decode(), data_base + fo, fsz)
                for fo, fsz, fso, _ in entries
            ]
        f.seek(0x130)
        hfs_off, _ = struct.unpack("<QQ", f.read(16))
        f.seek(hfs_off)
        magic, nfiles, str_sz, _ = struct.unpack("<4sIII", f.read(16))
        assert magic == b"HFS0", f"Unsupported container: {path}"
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
                return "xci", [
                    (s2[so2:].split(b"\x00", 1)[0].decode(), db2 + o2, sz2)
                    for o2, sz2, so2, _, _, _ in e2
                ]
    raise RuntimeError(f"No secure partition found in {path}")


# ---- ARM64 Patching ----

def apply_arm64_patches(text_buf: bytearray, prof: dict, bag_size: int = 72) -> None:
    lo = lambda a: a + prof["d_lo"]  # 0x078000..0x09B000
    hi = lambda a: a + prof["d_hi"]  # 0x0FA000..0x188000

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

    print(f"\n[1] No Night Mode ({prof['label']}, ALL dungeons forced Always Day)...")
    patch(lo(0x0913C0), struct.pack("<I", 0x370003E0), struct.pack("<I", enc_b(lo(0x0913C0), lo(0x091408))),
          "InitFloorDayNight: force Case 0 (Always Day, is_night=0, hide Sun/Moon HUD)")
    patch(lo(0x091438), struct.pack("<I", 0x3607FC60), struct.pack("<I", enc_b(lo(0x091438), lo(0x091408))),
          "InitFloorDayNight: suspended-save night-demo -> Case 0 (Always Day)")
    patch(lo(0x09A440), struct.pack("<I", 0x394B500D), struct.pack("<I", enc_mov_w_wzr(13)),
          "UpdateDayNight: force floor mode 0 (Always Day)")

    print("\n[2] 3x Gold (Gitan) Earn...")
    cave_dun_gitan = lo(0x08989C)
    patch(cave_dun_gitan, None, pack_insns([
        enc_cmp_w_imm(21, 0),
        enc_bcond(cave_dun_gitan + 4, cave_dun_gitan + 12, COND_LE),
        enc_add_w_reg(21, 21, 21, lsl=1),
        enc_add_w_reg(9, 10, 21),
        RET,
    ]), "Cave: DungeonCharacter::AddGitan 3x helper")
    patch(hi(0x0FAB98), struct.pack("<I", 0x0B150149), struct.pack("<I", enc_bl(hi(0x0FAB98), cave_dun_gitan)),
          "DungeonCharacter::AddGitan: hook add w9, w10, w21 -> 3x helper")

    cave_sd_gitan = lo(0x0898B0)
    patch(cave_sd_gitan, None, pack_insns([
        enc_cmp_w_imm(1, 0),
        enc_bcond(cave_sd_gitan + 4, cave_sd_gitan + 12, COND_LE),
        enc_add_w_reg(1, 1, 1, lsl=1),
        enc_add_w_reg(8, 9, 1),
        RET,
    ]), "Cave: SaveData::AddCarriedGitan 3x helper")
    patch(hi(0x148C68), struct.pack("<I", 0x0B010128), struct.pack("<I", enc_bl(hi(0x148C68), cave_sd_gitan)),
          "SaveData::AddCarriedGitan: hook add w8, w9, w1 -> 3x helper")

    print(f"\n[3] Expanded Backpack ({bag_size} slots)...")
    alloc_size = 0xE8 + bag_size * 8
    for base_addr in (0x07C7F4, 0x07CEBC, 0x07CEDC):
        addr = lo(base_addr)
        patch(addr, struct.pack("<I", 0x52801D00), struct.pack("<I", enc_movz_w(0, alloc_size)),
              f"new ItemBag @ {addr:#x}: alloc 0xE8 -> {alloc_size:#x}")
    patch(hi(0x16A67C), struct.pack("<I", 0x91008001), struct.pack("<I", enc_add_x_imm(1, 0, 0xE8)),
          "ItemBag::ItemBag: ptr_array this+0x20 -> this+0xE8")
    patch(hi(0x16A680), struct.pack("<I", 0x321D07E2), struct.pack("<I", enc_movz_w(2, bag_size)),
          f"ItemBag::ItemBag: capacity 24 -> {bag_size}")

    cave_bag_deser = lo(0x09143C)
    patch(cave_bag_deser, None, pack_insns([
        0xA9BF7BFD,
        enc_bl(cave_bag_deser + 4, hi(0x187F70)),
        enc_ldr_w_imm(8, 20, 0x10),
        enc_str_w_imm(8, 20, 0x14),
        0xA8C17BFD,
        RET,
    ]), "Cave: ItemBag::Deserialize auto-upgrade helper")
    patch(hi(0x16D92C), struct.pack("<I", enc_bl(hi(0x16D92C), hi(0x187F70))),
          struct.pack("<I", enc_bl(hi(0x16D92C), cave_bag_deser)),
          "ItemBag::Deserialize: hook ItemContainer::Deserialize -> auto-upgrade helper")

    cave_bracelet = lo(0x0898C4)
    patch(cave_bracelet, None, pack_insns([
        enc_ldr_w_imm(8, 20, 0x18),
        enc_cmp_w_reg(1, 8),
        RET,
    ]), "Cave: ItemBag bracelet index bounds-check helper")
    patch(hi(0x16DA00), struct.pack("<II", 0x7100603F, 0x540001A0),
          pack_insns([enc_bl(hi(0x16DA00), cave_bracelet), enc_bcond(hi(0x16DA04), hi(0x16DA38), COND_HS)]),
          "ItemBag::Deserialize: bracelet 1 bounds check")
    patch(hi(0x16DA3C), struct.pack("<II", 0x7100603F, 0x540001A0),
          pack_insns([enc_bl(hi(0x16DA3C), cave_bracelet), enc_bcond(hi(0x16DA40), hi(0x16DA74), COND_HS)]),
          "ItemBag::Deserialize: bracelet 2 bounds check")
    patch(hi(0x16DBC4), struct.pack("<I", 0x321D07F6), struct.pack("<I", enc_movz_w(22, 0xFF)),
          "ItemBag::Serialize: bracelet 1 sentinel 0x18 -> 0xFF")
    patch(hi(0x16DC00), struct.pack("<I", 0x321D07F5), struct.pack("<I", enc_movz_w(21, 0xFF)),
          "ItemBag::Serialize: bracelet 2 sentinel 0x18 -> 0xFF")

    print("\n[4] Instant Conversation, Cutscene & Opening Movie Skip (X Key Only)...")
    patch(lo(0x0785C0), struct.pack("<I", 0x54FFFC8B), struct.pack("<I", NOP),
          "Opening Movie: remove 500ms skip lock")
    patch(lo(0x078600), struct.pack("<I", 0x370000A8), struct.pack("<I", enc_b(lo(0x078600), lo(0x078614))),
          "Opening Movie: single button press immediately exits opening")
    patch(lo(0x089898), struct.pack("<I", 0x350003CB), struct.pack("<I", enc_b(lo(0x089898), lo(0x089910))),
          "IsMessageAdvance: always enable hold-to-fast-forward (path 1)")
    patch(lo(0x08990C), struct.pack("<I", 0x34FFFC8B), struct.pack("<I", NOP),
          "IsMessageAdvance: always enable hold-to-fast-forward (path 2)")

    cave_msg_skip = lo(0x078604)
    patch(cave_msg_skip, None, pack_insns([
        enc_ldr_w_imm(8, 8, 0x110),
        0x7216011F,  # tst w8, #0x400 (X key ONLY)
        enc_cset_w(20, COND_NE),
        RET,
    ]), "Cave: IsMessageAdvance X-only hold helper")
    patch(lo(0x089970), struct.pack("<II", 0x39444108, 0x53010514),
          pack_insns([enc_bl(lo(0x089970), cave_msg_skip), NOP]),
          "IsMessageAdvance: hook held-button check -> X-only fast-forward")

    cave_wf = lo(0x09146C)
    patch(cave_wf, None, pack_insns([
        enc_cmp_w_imm(0, 1),
        enc_bcond(cave_wf + 0x04, cave_wf + 0x60, COND_LE),
        enc_adrp(cave_wf + 0x08, prof["got_page"], 8),
        enc_ldr_x_imm(9, 8, prof["got_scene_mgr"]),
        enc_ldr_x_imm(9, 9, 0),
        enc_cbz(cave_wf + 0x14, cave_wf + 0x28, 9),
        enc_ldr_w_imm(9, 9, 0x8C),
        0x121F7929,  # and w9, w9, #0xfffffffe
        enc_cmp_w_imm(9, 2),
        enc_bcond(cave_wf + 0x24, cave_wf + 0x5C, COND_EQ),
        enc_ldr_x_imm(8, 8, prof["got_pad_mgr"]),
        enc_ldr_x_imm(8, 8, 0),
        enc_cbz(cave_wf + 0x30, cave_wf + 0x5C, 8),
        enc_ldrb_w_imm(9, 8, 0x1A4),
        enc_cbz(cave_wf + 0x38, cave_wf + 0x44, 9, is64=False),
        enc_ldr_x_imm(8, 8, 0x188),
        enc_b(cave_wf + 0x40, cave_wf + 0x48),
        enc_add_x_imm(8, 8, 8),
        enc_cbz(cave_wf + 0x48, cave_wf + 0x5C, 8),
        enc_ldr_w_imm(8, 8, 0x110),
        0x7216011F,  # tst w8, #0x400 (X key ONLY)
        enc_bcond(cave_wf + 0x54, cave_wf + 0x5C, COND_EQ),
        enc_movz_w(0, 1),
        enc_cmp_w_imm(0, 1),
        RET,
    ]), "Cave: WaitFrames / WaitFramesSkippable X-only non-dungeon skip helper")
    patch(lo(0x08689C), struct.pack("<I", 0x7100041F), struct.pack("<I", enc_bl(lo(0x08689C), cave_wf)),
          "WaitFrames: hook cmp w0, #1 -> X-only cutscene/event skip helper")
    patch(lo(0x086940), struct.pack("<I", 0x7100041F), struct.pack("<I", enc_bl(lo(0x086940), cave_wf)),
          "WaitFramesSkippable: hook cmp w0, #1 -> X-only cutscene/event skip helper")

    cave_char_delay = lo(0x0913C4)
    patch(cave_char_delay, None, pack_insns([
        enc_ldur_x(9, 29, -0x78),
        enc_ldr_w_imm(9, 9, 0x110),
        enc_ldr_w_imm(8, 24, 0),
        0x7216013F,  # tst w9, #0x400 (X key ONLY)
        enc_csel_w(8, 31, 8, COND_NE),
        RET,
    ]), "Cave: MessageBox instant text print (0 frames/char when holding X)")
    patch(hi(0x166968), struct.pack("<I", 0xB9400308), struct.pack("<I", enc_bl(hi(0x166968), cave_char_delay)),
          "MessageBox: hook per-char delay -> instant text helper")

    cave_page_scroll = lo(0x0913DC)
    patch(cave_page_scroll, None, pack_insns([
        enc_ldur_x(10, 29, -0x78),
        enc_ldr_w_imm(10, 10, 0x110),
        0x7216015F,  # tst w10, #0x400 (X key ONLY)
        enc_csel_w(9, 31, 9, COND_NE),
        enc_cmp_w_imm(9, 1),
        RET,
    ]), "Cave: MessageBox instant page scroll (0 frames when holding X)")
    patch(hi(0x166FF8), struct.pack("<I", 0x7100053F), struct.pack("<I", enc_bl(hi(0x166FF8), cave_page_scroll)),
          "MessageBox: hook page scroll -> instant scroll helper")

    cave_inline_wait = lo(0x089944)
    patch(cave_inline_wait, None, pack_insns([
        0x7840273A,  # ldrh w26, [x25], #2
        enc_ldur_x(9, 29, -0x78),
        enc_ldr_w_imm(9, 9, 0x110),
        0x7216013F,  # tst w9, #0x400 (X key ONLY)
        enc_csel_w(26, 31, 26, COND_NE),
        RET,
    ]), "Cave: MessageBox instant inline [WAIT] (0 frames when holding X)")
    patch(hi(0x166BA0), struct.pack("<I", 0x7840273A), struct.pack("<I", enc_bl(hi(0x166BA0), cave_inline_wait)),
          "MessageBox: hook inline [WAIT] -> instant wait helper")


def patch_main_nso(orig_nso: bytes, bag_size: int = 72) -> tuple[bytes, dict]:
    assert orig_nso[:4] == b"NSO0", "Not an NSO0 binary"
    build_id = orig_nso[0x40:0x54].hex().upper()
    if build_id not in PROFILES:
        raise RuntimeError(f"Unsupported NSO Build ID {build_id}")
    prof = PROFILES[build_id]

    flags = struct.unpack_from("<I", orig_nso, 0x0C)[0]
    t_off, _, t_sz = struct.unpack_from("<III", orig_nso, 0x10)
    r_off, _, _ = struct.unpack_from("<III", orig_nso, 0x20)
    d_off, _, _ = struct.unpack_from("<III", orig_nso, 0x30)
    t_csz, _, _ = struct.unpack_from("<III", orig_nso, 0x60)
    assert t_sz == prof["text_size"], f"Unexpected .text size {t_sz:#x}"

    raw_text = orig_nso[t_off : t_off + t_csz]
    text_uncomp = bytearray(lz4.block.decompress(raw_text, uncompressed_size=t_sz) if (flags & 1) else raw_text)
    if flags & 8:
        assert hashlib.sha256(text_uncomp).digest() == orig_nso[0xA0:0xC0], "Original .text SHA256 mismatch"

    apply_arm64_patches(text_uncomp, prof, bag_size=bag_size)

    new_text_hash = hashlib.sha256(text_uncomp).digest()
    new_text_comp = lz4.block.compress(bytes(text_uncomp), store_size=False) if (flags & 1) else bytes(text_uncomp)
    delta = len(new_text_comp) - t_csz
    print(f"\n[NSO] Recompressed .text ({prof['label']}): {t_csz:#x} -> {len(new_text_comp):#x} (delta={delta:+d} bytes)")

    hdr = bytearray(orig_nso[:0x100])
    struct.pack_into("<I", hdr, 0x20, r_off + delta)
    struct.pack_into("<I", hdr, 0x30, d_off + delta)
    struct.pack_into("<I", hdr, 0x60, len(new_text_comp))
    if flags & 8:
        hdr[0xA0:0xC0] = new_text_hash

    return bytes(hdr) + orig_nso[0x100:t_off] + new_text_comp + orig_nso[r_off:], prof


# ---- NCA & NSP Repacking ----

def get_nca_section0_key(hdr: bytes, keys: dict[str, bytes], titlekeys: dict[bytes, bytes]) -> bytes:
    rid = hdr[0x230:0x240]
    if any(rid):
        if rid not in titlekeys:
            raise RuntimeError(f"Missing titlekey for rights_id {rid.hex()}")
        return titlekeys[rid]
    kgen = max(hdr[0x206], hdr[0x220])
    kek_idx = 0 if kgen == 0 else kgen - 1
    return aes_ecb_dec(hdr[0x320:0x330], keys[f"key_area_key_application_{kek_idx:02x}"])


def patch_program_nca_bytes(
    nca_bytes: bytearray,
    keys: dict[str, bytes],
    titlekeys: dict[bytes, bytes],
    bag_size: int,
) -> tuple[bytes, bytes, dict]:
    hdr = bytearray(nca_xts_crypt(bytes(nca_bytes[:0xC00]), keys["header_key"], encrypt=False))
    assert hdr[0x200:0x204] == b"NCA3"
    dec_key = get_nca_section0_key(bytes(hdr), keys, titlekeys)

    s_start, s_end = struct.unpack_from("<II", hdr, 0x240)
    s_off, s_sz = s_start * 0x200, (s_end - s_start) * 0x200
    fsh = bytearray(hdr[0x400:0x600])
    ctr_upper = struct.unpack_from("<Q", fsh, 0x140)[0]
    blk_sz, _, h_off, h_sz, pfs_off, pfs_sz = struct.unpack_from("<IIQQQQ", fsh, 0x28)

    dec_sec0 = aes_ctr_crypt(bytes(nca_bytes[s_off : s_off + s_sz]), dec_key, ctr_upper, s_off)
    assert hashlib.sha256(dec_sec0[h_off : h_off + h_sz]).digest() == bytes(fsh[0x08:0x28])

    exefs_files = parse_pfs0(dec_sec0[pfs_off : pfs_off + pfs_sz])
    new_exefs_files = []
    prof = None
    for name, content in exefs_files:
        if name == "main":
            patched_nso, prof = patch_main_nso(content, bag_size=bag_size)
            new_exefs_files.append((name, patched_nso))
        else:
            new_exefs_files.append((name, content))
    assert prof is not None

    new_pfs0 = build_pfs0(new_exefs_files, align=0x20)
    new_ht = build_pfs0_hash_table(new_pfs0, blk_sz)
    assert len(new_ht) <= pfs_off, "Hash table overflowed pfs_off"
    assert pfs_off + len(new_pfs0) <= s_sz, (
        f"Patched ExeFS ({pfs_off + len(new_pfs0):#x}) exceeds Section 0 ({s_sz:#x})"
    )

    new_sec0_plain = bytearray(s_sz)
    new_sec0_plain[h_off : h_off + len(new_ht)] = new_ht
    new_sec0_plain[pfs_off : pfs_off + len(new_pfs0)] = new_pfs0

    fsh[0x08:0x28] = hashlib.sha256(new_ht).digest()
    struct.pack_into("<Q", fsh, 0x38, len(new_ht))
    struct.pack_into("<Q", fsh, 0x48, len(new_pfs0))
    hdr[0x400:0x600] = fsh
    hdr[0x280:0x2A0] = hashlib.sha256(bytes(fsh)).digest()
    hdr[0x204] = 0  # distribution_type = Download (NSP)

    nca_bytes[:0xC00] = nca_xts_crypt(bytes(hdr), keys["header_key"], encrypt=True)
    nca_bytes[s_off : s_off + s_sz] = aes_ctr_crypt(bytes(new_sec0_plain), dec_key, ctr_upper, s_off)

    sha = hashlib.sha256(nca_bytes).digest()
    return sha, sha[:16], prof


def ensure_nca_dist_zero(nca_bytes: bytearray, keys: dict[str, bytes]) -> tuple[bytes, bytes]:
    hdr = bytearray(nca_xts_crypt(bytes(nca_bytes[:0xC00]), keys["header_key"], encrypt=False))
    if hdr[0x204] != 0:
        hdr[0x204] = 0
        nca_bytes[:0xC00] = nca_xts_crypt(bytes(hdr), keys["header_key"], encrypt=True)
    sha = hashlib.sha256(nca_bytes).digest()
    return sha, sha[:16]


def rebuild_cnmt_nca(
    orig_meta: bytes,
    keys: dict[str, bytes],
    titlekeys: dict[bytes, bytes],
    old_to_new: dict[bytes, tuple[bytes, bytes, int]],
) -> tuple[bytes, bytes, bytes]:
    meta = bytearray(orig_meta)
    hdr = bytearray(nca_xts_crypt(bytes(meta[:0xC00]), keys["header_key"], encrypt=False))
    dec_key = get_nca_section0_key(bytes(hdr), keys, titlekeys)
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
                if old_id in old_to_new:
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


def write_nsp(out_path: str, items: list[tuple[str, bytes | bytearray]]) -> None:
    str_table = bytearray()
    str_offs = []
    for name, _ in items:
        str_offs.append(len(str_table))
        str_table += name.encode("utf-8") + b"\x00"
    hdr_raw = 16 + len(items) * 0x18 + len(str_table)
    pad = (0x20 - (hdr_raw % 0x20)) % 0x20
    str_table += b"\x00" * pad

    entries = bytearray()
    cur_off = 0
    for (_, data), s_off in zip(items, str_offs):
        entries += struct.pack("<QQII", cur_off, len(data), s_off, 0)
        cur_off += len(data)

    os.makedirs(os.path.dirname(os.path.abspath(out_path)), exist_ok=True)
    with open(out_path, "wb") as f:
        f.write(struct.pack("<4sIII", b"PFS0", len(items), len(str_table), 0))
        f.write(entries)
        f.write(str_table)
        for _, data in items:
            f.write(data)


# ---- End-to-End Verification ----

def verify_nsp(nsp_path: str, keys: dict[str, bytes], prof: dict) -> None:
    lo = lambda a: a + prof["d_lo"]
    hi = lambda a: a + prof["d_hi"]
    print(f"\n[VERIFY] Reading back {nsp_path} ({os.path.getsize(nsp_path)} bytes)...")
    with open(nsp_path, "rb") as f:
        magic, nfiles, str_sz, _ = struct.unpack("<4sIII", f.read(16))
        assert magic == b"PFS0"
        entries = [struct.unpack("<QQII", f.read(0x18)) for _ in range(nfiles)]
        strs = f.read(str_sz)
        data_base = 16 + nfiles * 0x18 + str_sz
        file_map = {}
        titlekeys = {}
        for fo, fsz, fso, _ in entries:
            name = strs[fso:].split(b"\x00", 1)[0].decode()
            file_map[name] = (data_base + fo, fsz)
            if name.endswith(".tik"):
                f.seek(data_base + fo)
                rid, tk = decrypt_ticket_titlekey(f.read(fsz), keys)
                titlekeys[rid] = tk
        print(f"  NSP PFS0 files ({nfiles}): {list(file_map.keys())}")

        meta_names = [n for n in file_map if n.endswith(".cnmt.nca")]
        assert len(meta_names) == 1
        meta_name = meta_names[0]
        moff, msz = file_map[meta_name]
        f.seek(moff)
        meta_raw = f.read(msz)
        meta_sha = hashlib.sha256(meta_raw).digest()
        assert meta_name == f"{meta_sha[:16].hex()}.cnmt.nca", "Meta NCA filename/SHA256 mismatch"
        mhdr = nca_xts_crypt(meta_raw[:0xC00], keys["header_key"], False)
        assert mhdr[0x204] == 0
        assert hashlib.sha256(mhdr[0x400:0x600]).digest() == mhdr[0x280:0x2A0]
        mkey = get_nca_section0_key(mhdr, keys, titlekeys)
        ms_start, ms_end = struct.unpack_from("<II", mhdr, 0x240)
        ms_off, ms_sz = ms_start * 0x200, (ms_end - ms_start) * 0x200
        mfsh = mhdr[0x400:0x600]
        m_ctr = struct.unpack_from("<Q", mfsh, 0x140)[0]
        _, _, m_hoff, m_hsz, m_poff, m_psz = struct.unpack_from("<IIQQQQ", mfsh, 0x28)
        mdec = aes_ctr_crypt(meta_raw[ms_off : ms_off + ms_sz], mkey, m_ctr, ms_off)
        assert hashlib.sha256(mdec[m_hoff : m_hoff + m_hsz]).digest() == mfsh[0x08:0x28]
        mpfs_files = parse_pfs0(mdec[m_poff : m_poff + m_psz])
        cnmt = next(c for n, c in mpfs_files if n.endswith(".cnmt"))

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
            if ctype == 6:  # Optional DeltaFragment (not bundled in NSP)
                continue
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

        assert prog_name is not None
        poff, _ = file_map[prog_name]
        f.seek(poff)
        phdr = nca_xts_crypt(f.read(0xC00), keys["header_key"], False)
        assert phdr[0x204] == 0
        assert hashlib.sha256(phdr[0x400:0x600]).digest() == phdr[0x280:0x2A0]
        pkey = get_nca_section0_key(phdr, keys, titlekeys)
        ps_start, ps_end = struct.unpack_from("<II", phdr, 0x240)
        ps_off, ps_sz = ps_start * 0x200, (ps_end - ps_start) * 0x200
        pfsh = phdr[0x400:0x600]
        p_ctr = struct.unpack_from("<Q", pfsh, 0x140)[0]
        p_blk, _, p_hoff, p_hsz, p_poff, p_psz = struct.unpack_from("<IIQQQQ", pfsh, 0x28)
        f.seek(poff + ps_off)
        pdec = aes_ctr_crypt(f.read(ps_sz), pkey, p_ctr, ps_off)
        assert hashlib.sha256(pdec[p_hoff : p_hoff + p_hsz]).digest() == pfsh[0x08:0x28]
        pfs_bytes = pdec[p_poff : p_poff + p_psz]
        assert build_pfs0_hash_table(pfs_bytes, p_blk) == pdec[p_hoff : p_hoff + p_hsz]
        exefs = dict(parse_pfs0(pfs_bytes))
        main_nso = exefs["main"]
        t_off, _, t_sz = struct.unpack_from("<III", main_nso, 0x10)
        r_off, _, r_sz = struct.unpack_from("<III", main_nso, 0x20)
        d_off, _, d_sz = struct.unpack_from("<III", main_nso, 0x30)
        t_csz, r_csz, d_csz = struct.unpack_from("<III", main_nso, 0x60)
        text_u = lz4.block.decompress(main_nso[t_off : t_off + t_csz], uncompressed_size=t_sz)
        ro_u = lz4.block.decompress(main_nso[r_off : r_off + r_csz], uncompressed_size=r_sz)
        da_u = lz4.block.decompress(main_nso[d_off : d_off + d_csz], uncompressed_size=d_sz)
        assert hashlib.sha256(text_u).digest() == main_nso[0xA0:0xC0]
        assert hashlib.sha256(ro_u).digest() == main_nso[0xC0:0xE0]
        assert hashlib.sha256(da_u).digest() == main_nso[0xE0:0x100]
        print(f"  [OK] Program NCA ExeFS MasterHash, block hashes, and NSO0 SHA256 verified ({prof['label']})!")

        from capstone import Cs, CS_ARCH_ARM64, CS_MODE_ARM
        md = Cs(CS_ARCH_ARM64, CS_MODE_ARM)
        checks = [
            ("InitFloorDayNight", lo(0x0913C0), lo(0x0913C4)),
            ("UpdateDayNight", lo(0x09A440), lo(0x09A448)),
            ("DungeonAddGitan", hi(0x0FAB98), hi(0x0FAB9C)),
            ("SaveDataAddGitan", hi(0x148C68), hi(0x148C6C)),
            ("ItemBag::ItemBag", hi(0x16A67C), hi(0x16A684)),
            ("WaitFrames hook", lo(0x08689C), lo(0x0868A4)),
            ("WaitFramesSkippable", lo(0x086940), lo(0x086948)),
            ("IsMessageAdvance", lo(0x089970), lo(0x089978)),
            ("MsgBox char delay", hi(0x166968), hi(0x166970)),
            ("MsgBox inline wait", hi(0x166BA0), hi(0x166BA8)),
            ("MsgBox page scroll", hi(0x166FF8), hi(0x167000)),
        ]
        for label, s, e in checks:
            insns = "; ".join(f"{i.mnemonic} {i.op_str}" for i in md.disasm(text_u[s:e], s))
            print(f"  [OK] {label} @ {s:#x}: {insns}")


def main():
    parser = argparse.ArgumentParser(description="Build standalone patched Shiren 5 Plus (Switch) .nsp (Base or Update)")
    parser.add_argument("input_file", help="Path to source .xci (Base) or .nsp (Base / Update 1.0.4)")
    parser.add_argument("output_nsp", help="Path to output patched .nsp")
    parser.add_argument("--keys", default="/home/chih/.local/share/eden/keys/prod.keys", help="Path to prod.keys")
    parser.add_argument("--bag-size", type=int, default=72, help="Backpack slots (default: 72)")
    args = parser.parse_args()

    keys = load_prod_keys(args.keys)
    kind, entries = read_container_entries(args.input_file)
    print(f"Source {kind.upper()}: {args.input_file} ({len(entries)} entries)")

    titlekeys: dict[bytes, bytes] = {}
    passthrough: list[tuple[str, bytes]] = []
    orig_meta_bytes = None
    nca_entries: list[tuple[str, int, int]] = []

    with open(args.input_file, "rb") as f:
        for name, off, sz in entries:
            if name.endswith(".tik"):
                f.seek(off)
                raw_tik = f.read(sz)
                rid, tk = decrypt_ticket_titlekey(raw_tik, keys)
                titlekeys[rid] = tk
                passthrough.append((name, raw_tik))
            elif name.endswith(".cnmt.nca"):
                f.seek(off)
                orig_meta_bytes = f.read(sz)
            elif name.endswith(".nca"):
                nca_entries.append((name, off, sz))
            else:
                f.seek(off)
                passthrough.append((name, f.read(sz)))

        old_to_new: dict[bytes, tuple[bytes, bytes, int]] = {}
        out_items: list[tuple[str, bytes | bytearray]] = []
        prof = None

        for name, off, sz in nca_entries:
            f.seek(off)
            raw = bytearray(f.read(sz))
            old_id = bytes.fromhex(name.split(".")[0])
            hdr_peek = nca_xts_crypt(bytes(raw[:0xC00]), keys["header_key"], False)
            ctype = hdr_peek[0x205]
            if ctype == 0:  # Program NCA
                print(f"\nPatching Program NCA ({name}, {sz / 1048576:.2f} MiB)...")
                new_sha, new_id, prof = patch_program_nca_bytes(raw, keys, titlekeys, bag_size=args.bag_size)
            else:
                new_sha, new_id = ensure_nca_dist_zero(raw, keys)
            old_to_new[old_id] = (new_sha, new_id, len(raw))
            out_items.append((f"{new_id.hex()}.nca", raw))

    assert orig_meta_bytes is not None and prof is not None
    meta_bytes, _, meta_id = rebuild_cnmt_nca(orig_meta_bytes, keys, titlekeys, old_to_new)
    out_items.append((f"{meta_id.hex()}.cnmt.nca", meta_bytes))
    out_items.extend(passthrough)

    print(f"\nWriting standalone NSP: {args.output_nsp}...")
    write_nsp(args.output_nsp, out_items)
    verify_nsp(args.output_nsp, keys, prof)


if __name__ == "__main__":
    main()
