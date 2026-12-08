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
        "get_active_pad": 0x388FB0,
        "fn_task_update": 0x38EAB0,
        "got_page": 0x7ED000,
        "got_pad_mgr": 0x5B0,
        "got_talk_ref": 0x7C0,
        "got_talk_mgr": 0x7C8,
        "got_task_mgr": 0x990,
        "got_ev_page": 0x7EE000,
        "got_ev_engine_ref": 0xA08,
    },
    "FB19CF5B87C694185F8305793DA00C6C94122F3D": {
        "label": "JP v1.0.4 (Update)",
        "text_size": 0x429A00,
        "d_lo": 0x40,
        "d_hi": 0x460,
        "get_active_pad": 0x389560,
        "fn_task_update": 0x38F060,
        "got_page": 0x7ED000,
        "got_pad_mgr": 0x5B0,
        "got_talk_ref": 0x7C0,
        "got_talk_mgr": 0x7C8,
        "got_task_mgr": 0x990,
        "got_ev_page": 0x7EE000,
        "got_ev_engine_ref": 0xA08,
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


def enc_cbnz(src: int, dst: int, rt: int, is64: bool = True) -> int:
    rel = dst - src
    assert (rel & 3) == 0 and -(1 << 20) <= rel < (1 << 20)
    base = 0xB5000000 if is64 else 0x35000000
    return base | (((rel >> 2) & 0x7FFFF) << 5) | (rt & 31)


def enc_tbz(src: int, dst: int, rt: int, bit: int) -> int:
    rel = dst - src
    assert (rel & 3) == 0 and -(1 << 15) <= rel < (1 << 15) and 0 <= bit < 64
    return 0x36000000 | ((bit >> 5) << 31) | ((bit & 0x1F) << 19) | (((rel >> 2) & 0x3FFF) << 5) | (rt & 31)


def enc_tbnz(src: int, dst: int, rt: int, bit: int) -> int:
    rel = dst - src
    assert (rel & 3) == 0 and -(1 << 15) <= rel < (1 << 15) and 0 <= bit < 64
    return 0x37000000 | ((bit >> 5) << 31) | ((bit & 0x1F) << 19) | (((rel >> 2) & 0x3FFF) << 5) | (rt & 31)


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


def aes_ecb_enc(data: bytes, key: bytes) -> bytes:
    return Cipher(algorithms.AES(key), modes.ECB()).encryptor().update(data)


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
    # 0x091398: tbz w20, #0, #0x91420 -> tbz w20, #0, #0x91408 (preserves 0x09139c..0x0913b8 [x19+0x78]/[x19+0x7c] init!)
    # 0x0913bc: bl #0x158970          -> b   #0x91408          (frees 0x0913c0..0x091408 = 72B and 0x091420..0x0914dc = 188B!)
    patch(lo(0x091398), struct.pack("<I", 0x36000454),
          struct.pack("<I", enc_tbz(lo(0x091398), lo(0x091408), 20, 0)),
          "InitFloorDayNight: redirect w20==0 branch to Case 0 (0x091408)")
    patch(lo(0x0913BC), struct.pack("<I", enc_bl(lo(0x0913BC), hi(0x158970))),
          struct.pack("<I", enc_b(lo(0x0913BC), lo(0x091408))),
          "InitFloorDayNight: force Case 0 (Always Day, is_night=0, hide Sun/Moon HUD)")
    patch(lo(0x09A440), struct.pack("<I", 0x394B500D), struct.pack("<I", enc_mov_w_wzr(13)),
          "UpdateDayNight: force floor mode 0 (Always Day)")

    print("\n[2] 3x Gold (Gitan) Earn...")
    cave_dun_gitan = lo(0x0914CC)  # 16B @ 0x0914cc..0x0914dc
    patch(cave_dun_gitan, None, pack_insns([
        enc_tbnz(cave_dun_gitan + 0, cave_dun_gitan + 8, 21, 31),
        enc_add_w_reg(21, 21, 21, lsl=1),
        enc_add_w_reg(9, 10, 21),
        RET,
    ]), "Cave: DungeonCharacter::AddGitan 3x helper")
    patch(hi(0x0FAB98), struct.pack("<I", 0x0B150149), struct.pack("<I", enc_bl(hi(0x0FAB98), cave_dun_gitan)),
          "DungeonCharacter::AddGitan: hook add w9, w10, w21 -> 3x helper")

    cave_sd_gitan = lo(0x08989C)  # 16B @ 0x08989c..0x0898ac
    patch(cave_sd_gitan, None, pack_insns([
        enc_tbnz(cave_sd_gitan + 0, cave_sd_gitan + 8, 1, 31),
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

    cave_bag_deser = lo(0x089944)  # 24B @ 0x089944..0x08995c (100% dead branch in IsMessageAdvance)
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

    cave_bracelet = lo(0x0898AC)  # 12B @ 0x0898ac..0x0898b8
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

    print("\n[4] Instant Conversation, 6x Dialog & Dialog-Animation Speedup & Opening Skip (X Key Only)...")
    patch(lo(0x0785C0), struct.pack("<I", 0x54FFFC8B), struct.pack("<I", NOP),
          "Opening Movie: remove 500ms skip lock")
    # Jump straight from 0x0785f0 -> 0x078614 (frees 0x0785f4..0x078614 = 32B!)
    patch(lo(0x0785F0), struct.pack("<I", 0x529FBCE8), struct.pack("<I", enc_b(lo(0x0785F0), lo(0x078614))),
          "Opening Movie: single button press immediately exits opening")
    patch(lo(0x089898), struct.pack("<I", 0x350003CB), struct.pack("<I", enc_b(lo(0x089898), lo(0x089910))),
          "IsMessageAdvance: always enable hold-to-fast-forward (path 1)")
    patch(lo(0x08990C), struct.pack("<I", 0x34FFFC8B), struct.pack("<I", NOP),
          "IsMessageAdvance: always enable hold-to-fast-forward (path 2)")
    # Always zero g_TalkManager->active_window ([+0x08]) in TalkManager::CloseWindow (0x166348) even if bit 4 is set
    patch(hi(0x166348), struct.pack("<I", 0x372003A8), struct.pack("<I", NOP),
          "TalkManager::CloseWindow: always clear active_window (+0x08)")

    # Shared helper: is_dialog_x_held() -> w8 = 1 iff X key (0x0400) is held AND ANY of:
    #   1. g_TalkManager ([0x7ed7c8]) != NULL && active_window ([+0x08]) != NULL (any active dialog window), OR
    #   2. g_TalkManager_refcount (*[0x7ed7c0]) >= 2 (any active multi-step NPC/Facility/Shop/Event talk scope,
    #      including animations & WaitFrames between dialog boxes while the scene holds ref 1 and the talk holds ref 2+), OR
    #   3. g_EventScriptEngine_refcount (*[0x7eea08]) != 0 (any active story/NPC/boss cutscene script & its animations).
    # NEVER triggers during normal gameplay, menus, title screen, or floor transitions!
    # Uses the game's own GetActivePad (0x388FB0 / v1.0.4 0x389560) so split/multi-pad slots always match.
    # Preserves x0 (for WaitFrames), x11, and x19..x29; uses x12/x13 as leaf scratch.
    cave_is_x = lo(0x091420)  # 116B @ 0x091420..0x091494
    patch(cave_is_x, None, pack_insns([
        0xAA1E03ED,                                                   # +00: mov x13, x30 (save LR)
        0xAA0003EC,                                                   # +04: mov x12, x0  (save x0)
        enc_adrp(cave_is_x + 0x08, prof["got_page"], 8),              # +08: adrp x8, #0x7ed000
        enc_ldr_x_imm(0, 8, prof["got_pad_mgr"]),                     # +0c: ldr x0, [x8, #0x5b0] (&g_PadManager)
        enc_ldr_x_imm(0, 0, 0),                                       # +10: ldr x0, [x0]
        enc_cbz(cave_is_x + 0x14, cave_is_x + 0x60, 0),               # +14: cbz x0, ret_zero
        enc_bl(cave_is_x + 0x18, prof["get_active_pad"]),             # +18: bl GetActivePad (clobbers only x0,x8,x9)
        enc_cbz(cave_is_x + 0x1C, cave_is_x + 0x60, 0),               # +1c: cbz x0, ret_zero
        enc_ldr_w_imm(9, 0, 0x110),                                   # +20: ldr w9, [x0, #0x110] (Pad->held)
        enc_tbz(cave_is_x + 0x24, cave_is_x + 0x60, 9, 10),           # +24: tbz w9, #10, ret_zero (X = 0x400)
        enc_adrp(cave_is_x + 0x28, prof["got_page"], 8),              # +28: adrp x8, #0x7ed000
        enc_ldr_x_imm(9, 8, prof["got_talk_mgr"]),                    # +2c: ldr x9, [x8, #0x7c8] (&g_TalkManager)
        enc_ldr_x_imm(9, 9, 0),                                       # +30: ldr x9, [x9]
        enc_cbz(cave_is_x + 0x34, cave_is_x + 0x40, 9),               # +34: cbz x9, check_talk_ref
        enc_ldr_x_imm(9, 9, 8),                                       # +38: ldr x9, [x9, #8] (active_window*)
        enc_cbnz(cave_is_x + 0x3C, cave_is_x + 0x68, 9),              # +3c: cbnz x9, ret_one (Dialog window open!)
        enc_ldr_x_imm(9, 8, prof["got_talk_ref"]),                    # +40: check_talk_ref: ldr x9, [x8, #0x7c0]
        enc_ldr_w_imm(9, 9, 0),                                       # +44: ldr w9, [x9] (g_TalkManager refcount)
        enc_cmp_w_imm(9, 2),                                          # +48: cmp w9, #2 (active talk scope >= 2?)
        enc_bcond(cave_is_x + 0x4C, cave_is_x + 0x68, COND_HS),       # +4c: b.hs ret_one
        enc_adrp(cave_is_x + 0x50, prof["got_ev_page"], 8),           # +50: adrp x8, #0x7ee000
        enc_ldr_x_imm(9, 8, prof["got_ev_engine_ref"]),               # +54: ldr x9, [x8, #0xa08] (&g_EventScriptEngine_ref)
        enc_ldr_w_imm(9, 9, 0),                                       # +58: ldr w9, [x9]
        enc_cbnz(cave_is_x + 0x5C, cave_is_x + 0x68, 9, is64=False),  # +5c: cbnz w9, ret_one (Cutscene script active!)
        enc_mov_w_wzr(8),                                             # +60: ret_zero: mov w8, wzr
        enc_b(cave_is_x + 0x64, cave_is_x + 0x6C),                    # +64: b done
        enc_movz_w(8, 1),                                             # +68: ret_one: mov w8, #1
        0xAA0C03E0,                                                   # +6c: done: mov x0, x12 (restore x0)
        0xD65F01A0,                                                   # +70: ret x13
    ]), "Cave: shared is_dialog_x_held() helper (GetActivePad + Strict Dialog/Animation Gate)")

    # WaitFrames / WaitFramesSkippable helper (32B @ 0x0785f4..0x078614)
    cave_wf = lo(0x0785F4)
    patch(cave_wf, None, pack_insns([
        0xAA1E03EB,                                           # +00: mov x11, x30
        enc_cmp_w_imm(0, 1),                                  # +04: cmp w0, #1
        enc_bcond(cave_wf + 0x08, cave_wf + 0x18, COND_LE),   # +08: b.le done
        enc_bl(cave_wf + 0x0C, cave_is_x),                    # +0c: bl is_dialog_x_held
        enc_cbz(cave_wf + 0x10, cave_wf + 0x18, 8, is64=False),  # +10: cbz w8, done
        enc_movz_w(0, 1),                                     # +14: mov w0, #1
        enc_cmp_w_imm(0, 1),                                  # +18: done: cmp w0, #1
        0xD65F0160,                                           # +1c: ret x11
    ]), "Cave: WaitFrames / WaitFramesSkippable X-only Dialog skip helper")
    patch(lo(0x08689C), struct.pack("<I", 0x7100041F), struct.pack("<I", enc_bl(lo(0x08689C), cave_wf)),
          "WaitFrames: hook cmp w0, #1 -> X-only Dialog skip helper")
    patch(lo(0x086940), struct.pack("<I", 0x7100041F), struct.pack("<I", enc_bl(lo(0x086940), cave_wf)),
          "WaitFramesSkippable: hook cmp w0, #1 -> X-only Dialog skip helper")

    # 6x Zero-Flicker Dialog & Dialog-Animation Speedup (72B @ 0x0913c0..0x091408)
    # Hooked at MainLoop's `bl SwitchToFiber(0)` (0x15C340 in v1.0.0, 0x15C7A0 in v1.0.4).
    # Never skips RenderAndPresent / BeginRender / Reset2DDrawList (0% chance of 30Hz tilemap double-buffer flicker!).
    # When is_dialog_x_held() is true, runs 5 extra logic/animation ticks per rendered frame (6x total speed):
    #   1. Re-checks is_dialog_x_held() each iteration so releasing X or ending dialog stops immediately.
    #   2. Calls g_TaskManager->Update() (0x38EAB0 / v1.0.4 0x38F060) to advance all character/NPC/sprite/effect/event
    #      animations (CharacterAnimTask, ActorSpriteManager, EffectManager, EventManager, EventActorManager, EventFade).
    #   3. Calls SwitchToFiber(0) (0x0865D0 / v1.0.4 0x086610) to advance the game logic fiber.
    cave_fiber = lo(0x0913C0)
    patch(cave_fiber, None, pack_insns([
        0xA9BE7BFD,                                                   # +00: stp x29, x30, [sp, #-0x20]!
        0xF9000BF4,                                                   # +04: str x20, [sp, #0x10]
        enc_movz_w(20, 6),                                            # +08: mov w20, #6 (1 normal + 5 extra = 6x speed)
        enc_mov_w_wzr(0),                                             # +0c: loop_fiber: mov w0, wzr (x0 = 0)
        enc_bl(cave_fiber + 0x10, lo(0x0865D0)),                      # +10: bl SwitchToFiber(0)
        0x71000694,                                                   # +14: subs w20, w20, #1
        enc_bcond(cave_fiber + 0x18, cave_fiber + 0x3C, COND_EQ),     # +18: b.eq done
        enc_bl(cave_fiber + 0x1C, cave_is_x),                         # +1c: bl is_dialog_x_held
        enc_cbz(cave_fiber + 0x20, cave_fiber + 0x3C, 8, is64=False), # +20: cbz w8, done
        enc_adrp(cave_fiber + 0x24, prof["got_page"], 8),             # +24: adrp x8, #0x7ed000
        enc_ldr_x_imm(0, 8, prof["got_task_mgr"]),                    # +28: ldr x0, [x8, #0x990] (&g_TaskManager)
        enc_ldr_x_imm(0, 0, 0),                                       # +2c: ldr x0, [x0]
        enc_cbz(cave_fiber + 0x30, cave_fiber + 0x0C, 0),             # +30: cbz x0, loop_fiber (NULL-safe!)
        enc_bl(cave_fiber + 0x34, prof["fn_task_update"]),            # +34: bl TaskManager::Update
        enc_b(cave_fiber + 0x38, cave_fiber + 0x0C),                  # +38: b loop_fiber
        0xF9400BF4,                                                   # +3c: done: ldr x20, [sp, #0x10]
        0xA8C27BFD,                                                   # +40: ldp x29, x30, [sp], #0x20
        RET,                                                          # +44: ret (72B total @ 0x0913c0..0x091408!)
    ]), "Cave: 6x zero-flicker Dialog & Dialog-Animation speedup (TaskManager::Update + SwitchToFiber)")
    patch(hi(0x15C340), struct.pack("<I", enc_bl(hi(0x15C340), lo(0x0865D0))),
          struct.pack("<I", enc_bl(hi(0x15C340), cave_fiber)),
          "MainLoop: hook bl SwitchToFiber(0) -> 6x zero-flicker Dialog & Dialog-Animation speedup")

    # In-place X-only hold check in IsMessageAdvance (0x089970): byte [x8+0x111] bit 2 == 0x0400 (X key)
    patch(lo(0x089970), struct.pack("<II", 0x39444108, 0x53010514),
          pack_insns([enc_ldrb_w_imm(8, 8, 0x111), 0x53020914]),
          "IsMessageAdvance: in-place X-only (0x400) hold check")

    cave_char_delay = lo(0x091494)  # 28B @ 0x091494..0x0914b0 (NULL-safe Pad*)
    patch(cave_char_delay, None, pack_insns([
        enc_ldr_w_imm(8, 24, 0),
        enc_ldur_x(9, 29, -0x78),
        enc_cbz(cave_char_delay + 0x08, cave_char_delay + 0x18, 9),
        enc_ldr_w_imm(9, 9, 0x110),
        0x7216013F,  # tst w9, #0x400 (X key ONLY)
        enc_csel_w(8, 31, 8, COND_NE),
        RET,
    ]), "Cave: MessageBox instant text print (0 frames/char when holding X, NULL-safe)")
    patch(hi(0x166968), struct.pack("<I", 0xB9400308), struct.pack("<I", enc_bl(hi(0x166968), cave_char_delay)),
          "MessageBox: hook per-char delay -> instant text helper")

    cave_page_scroll = lo(0x0914B0)  # 28B @ 0x0914b0..0x0914cc (NULL-safe Pad*)
    patch(cave_page_scroll, None, pack_insns([
        enc_ldur_x(10, 29, -0x78),
        enc_cbz(cave_page_scroll + 0x04, cave_page_scroll + 0x14, 10),
        enc_ldr_w_imm(10, 10, 0x110),
        0x7216015F,  # tst w10, #0x400 (X key ONLY)
        enc_csel_w(9, 31, 9, COND_NE),
        enc_cmp_w_imm(9, 1),
        RET,
    ]), "Cave: MessageBox instant page scroll (0 frames when holding X, NULL-safe)")
    patch(hi(0x166FF8), struct.pack("<I", 0x7100053F), struct.pack("<I", enc_bl(hi(0x166FF8), cave_page_scroll)),
          "MessageBox: hook page scroll -> instant scroll helper")

    cave_inline_wait = lo(0x0898B8)  # 28B @ 0x0898b8..0x0898d4 (NULL-safe Pad*, stops strictly before live 0x0898d8!)
    patch(cave_inline_wait, None, pack_insns([
        0x7840273A,  # ldrh w26, [x25], #2
        enc_ldur_x(9, 29, -0x78),
        enc_cbz(cave_inline_wait + 0x08, cave_inline_wait + 0x18, 9),
        enc_ldr_w_imm(9, 9, 0x110),
        0x7216013F,  # tst w9, #0x400 (X key ONLY)
        enc_csel_w(26, 31, 26, COND_NE),
        RET,
    ]), "Cave: MessageBox instant inline [WAIT] (0 frames when holding X, NULL-safe)")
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
    r_off, _, r_sz = struct.unpack_from("<III", orig_nso, 0x20)
    d_off, _, _ = struct.unpack_from("<III", orig_nso, 0x30)
    t_csz, r_csz, _ = struct.unpack_from("<III", orig_nso, 0x60)
    assert t_sz == prof["text_size"], f"Unexpected .text size {t_sz:#x}"

    raw_text = orig_nso[t_off : t_off + t_csz]
    text_uncomp = bytearray(lz4.block.decompress(raw_text, uncompressed_size=t_sz) if (flags & 1) else raw_text)
    if flags & 8:
        assert hashlib.sha256(text_uncomp).digest() == orig_nso[0xA0:0xC0], "Original .text SHA256 mismatch"

    raw_ro = orig_nso[r_off : r_off + r_csz]
    ro_uncomp = bytearray(lz4.block.decompress(raw_ro, uncompressed_size=r_sz) if (flags & 2) else raw_ro)
    if flags & 0x10:
        assert hashlib.sha256(ro_uncomp).digest() == orig_nso[0xC0:0xE0], "Original .rodata SHA256 mismatch"

    apply_arm64_patches(text_uncomp, prof, bag_size=bag_size)

    # Update dungeon_info table in .rodata (0x1D3A64, VA 0x5FDA64, 77 entries x 0x58B, +0x47 = max_carry_items):
    # Raise max_carry_items from 24 -> bag_size (72) for all 17 carry-in dungeons while leaving no-carry (0) untouched.
    dinfo_base = 0x1D3A64
    dinfo_stride = 0x58
    dinfo_count = 77
    patched_dungeons = []
    for idx in range(dinfo_count):
        off = dinfo_base + idx * dinfo_stride + 0x47
        if ro_uncomp[off] == 24:
            ro_uncomp[off] = bag_size
            patched_dungeons.append(idx)
    assert len(patched_dungeons) == 17, f"Expected 17 carry-in dungeons, found {len(patched_dungeons)}: {patched_dungeons}"
    print(f"  [OK] dungeon_info max_carry_items (+0x47) 24 -> {bag_size} for {len(patched_dungeons)} carry-in dungeons: {patched_dungeons}")

    new_text_hash = hashlib.sha256(text_uncomp).digest()
    new_text_comp = lz4.block.compress(bytes(text_uncomp), store_size=False) if (flags & 1) else bytes(text_uncomp)
    delta_t = len(new_text_comp) - t_csz

    new_ro_hash = hashlib.sha256(ro_uncomp).digest()
    new_ro_comp = lz4.block.compress(bytes(ro_uncomp), store_size=False) if (flags & 2) else bytes(ro_uncomp)
    delta_r = len(new_ro_comp) - r_csz
    print(f"\n[NSO] Recompressed .text ({prof['label']}): {t_csz:#x} -> {len(new_text_comp):#x} (delta={delta_t:+d}B), .rodata: {r_csz:#x} -> {len(new_ro_comp):#x} (delta={delta_r:+d}B)")

    hdr = bytearray(orig_nso[:0x100])
    struct.pack_into("<I", hdr, 0x20, r_off + delta_t)
    struct.pack_into("<I", hdr, 0x30, d_off + delta_t + delta_r)
    struct.pack_into("<I", hdr, 0x60, len(new_text_comp))
    struct.pack_into("<I", hdr, 0x64, len(new_ro_comp))
    if flags & 8:
        hdr[0xA0:0xC0] = new_text_hash
    if flags & 0x10:
        hdr[0xC0:0xE0] = new_ro_hash

    return (
        bytes(hdr)
        + orig_nso[0x100:t_off]
        + new_text_comp
        + orig_nso[t_off + t_csz : r_off]
        + new_ro_comp
        + orig_nso[r_off + r_csz :]
    ), prof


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
    target_dist: int = 0,
    strip_rights_id: bool = False,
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
    hdr[0x204] = target_dist
    if strip_rights_id and any(hdr[0x230:0x240]):
        kgen = max(hdr[0x206], hdr[0x220])
        kek_idx = 0 if kgen == 0 else kgen - 1
        kek = keys[f"key_area_key_application_{kek_idx:02x}"]
        hdr[0x230:0x240] = b"\x00" * 16
        hdr[0x320:0x330] = aes_ecb_enc(dec_key, kek)

    nca_bytes[:0xC00] = nca_xts_crypt(bytes(hdr), keys["header_key"], encrypt=True)
    nca_bytes[s_off : s_off + s_sz] = aes_ctr_crypt(bytes(new_sec0_plain), dec_key, ctr_upper, s_off)

    sha = hashlib.sha256(nca_bytes).digest()
    return sha, sha[:16], prof


def convert_nca_header(
    nca_bytes: bytearray,
    keys: dict[str, bytes],
    titlekeys: dict[bytes, bytes],
    target_dist: int = 0,
    strip_rights_id: bool = False,
) -> tuple[bytes, bytes]:
    hdr = bytearray(nca_xts_crypt(bytes(nca_bytes[:0xC00]), keys["header_key"], encrypt=False))
    changed = False
    if hdr[0x204] != target_dist:
        hdr[0x204] = target_dist
        changed = True
    if strip_rights_id and any(hdr[0x230:0x240]):
        dec_key = get_nca_section0_key(bytes(hdr), keys, titlekeys)
        kgen = max(hdr[0x206], hdr[0x220])
        kek_idx = 0 if kgen == 0 else kgen - 1
        kek = keys[f"key_area_key_application_{kek_idx:02x}"]
        hdr[0x230:0x240] = b"\x00" * 16
        hdr[0x320:0x330] = aes_ecb_enc(dec_key, kek)
        changed = True
    if changed:
        nca_bytes[:0xC00] = nca_xts_crypt(bytes(hdr), keys["header_key"], encrypt=True)
    sha = hashlib.sha256(nca_bytes).digest()
    return sha, sha[:16]


def rebuild_cnmt_nca(
    orig_meta: bytes,
    keys: dict[str, bytes],
    titlekeys: dict[bytes, bytes],
    old_to_new: dict[bytes, tuple[bytes, bytes, int]],
    target_dist: int = 0,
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
    hdr[0x204] = target_dist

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
            ("InitFloorDayNight", lo(0x091398), lo(0x09139C)),
            ("InitFloorDayNight2", lo(0x0913BC), lo(0x0913C0)),
            ("UpdateDayNight", lo(0x09A440), lo(0x09A448)),
            ("DungeonAddGitan", hi(0x0FAB98), hi(0x0FAB9C)),
            ("SaveDataAddGitan", hi(0x148C68), hi(0x148C6C)),
            ("ItemBag::ItemBag", hi(0x16A67C), hi(0x16A684)),
            ("WaitFrames hook", lo(0x08689C), lo(0x0868A4)),
            ("WaitFramesSkippable", lo(0x086940), lo(0x086948)),
            ("MainLoop FiberLoop", hi(0x15C340), hi(0x15C344)),
            ("IsMessageAdvance", lo(0x089970), lo(0x089978)),
            ("TalkMgr CloseWindow", hi(0x166348), hi(0x16634C)),
            ("MsgBox char delay", hi(0x166968), hi(0x166970)),
            ("MsgBox inline wait", hi(0x166BA0), hi(0x166BA8)),
            ("MsgBox page scroll", hi(0x166FF8), hi(0x167000)),
        ]
        for label, s, e in checks:
            insns = "; ".join(f"{i.mnemonic} {i.op_str}" for i in md.disasm(text_u[s:e], s))
            print(f"  [OK] {label} @ {s:#x}: {insns}")


def build_hfs0_header(items: list[tuple[str, int, int, bytes]], align: int = 0x200) -> bytes:
    """Build an HFS0 header from [(name, size, hashed_size, sha256_of_hashed_prefix), ...]."""
    str_table = bytearray()
    str_offs = []
    for name, _, _, _ in items:
        str_offs.append(len(str_table))
        str_table += name.encode("utf-8") + b"\x00"
    hdr_raw = 16 + len(items) * 0x40 + len(str_table)
    pad = (align - (hdr_raw % align)) % align
    str_table += b"\x00" * pad

    entries = bytearray()
    cur_off = 0
    for (_, sz, hsz, sha), s_off in zip(items, str_offs):
        entries += struct.pack("<QQII8s32s", cur_off, sz, s_off, hsz, b"\x00" * 8, sha)
        cur_off += sz
    return struct.pack("<4sIII", b"HFS0", len(items), len(str_table), 0) + bytes(entries) + bytes(str_table)


def process_package_ncas(
    input_file: str,
    keys: dict[str, bytes],
    bag_size: int,
    target_dist: int,
    strip_rights_id: bool,
) -> tuple[list[tuple[str, bytes | bytearray]], list[tuple[str, bytes]], dict]:
    """Extract, patch Program NCA, convert headers, and rebuild Meta CNMT NCA."""
    kind, entries = read_container_entries(input_file)
    print(f"Source {kind.upper()}: {input_file} ({len(entries)} entries)")

    titlekeys: dict[bytes, bytes] = {}
    passthrough: list[tuple[str, bytes]] = []
    orig_meta_bytes = None
    nca_entries: list[tuple[str, int, int]] = []

    with open(input_file, "rb") as f:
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
        out_ncas: list[tuple[str, bytes | bytearray]] = []
        prof = None

        for name, off, sz in nca_entries:
            f.seek(off)
            raw = bytearray(f.read(sz))
            old_id = bytes.fromhex(name.split(".")[0])
            hdr_peek = nca_xts_crypt(bytes(raw[:0xC00]), keys["header_key"], False)
            ctype = hdr_peek[0x205]
            if ctype == 0:
                print(f"\nPatching Program NCA ({name}, {sz / 1048576:.2f} MiB)...")
                new_sha, new_id, prof = patch_program_nca_bytes(
                    raw, keys, titlekeys, bag_size=bag_size,
                    target_dist=target_dist, strip_rights_id=strip_rights_id,
                )
            else:
                new_sha, new_id = convert_nca_header(
                    raw, keys, titlekeys, target_dist=target_dist, strip_rights_id=strip_rights_id,
                )
            old_to_new[old_id] = (new_sha, new_id, len(raw))
            out_ncas.append((f"{new_id.hex()}.nca", raw))

    assert orig_meta_bytes is not None and prof is not None
    meta_bytes, _, meta_id = rebuild_cnmt_nca(
        orig_meta_bytes, keys, titlekeys, old_to_new, target_dist=target_dist,
    )
    out_ncas.append((f"{meta_id.hex()}.cnmt.nca", meta_bytes))
    return out_ncas, passthrough, prof


def write_super_xci(
    out_xci: str,
    orig_xci: str,
    secure_ncas: list[tuple[str, bytes | bytearray]],
) -> None:
    """Build a trimmed SuperXCI (Base + Update NCAs in secure HFS0, empty update partition)."""
    with open(orig_xci, "rb") as f:
        xci_hdr = bytearray(f.read(0x200))
        xci_pre = f.read(0xF000 - 0x200)  # gamecard cert & padding up to 0xF000
        # Read original logo & normal partitions verbatim
        f.seek(0x130)
        hfs_off, _ = struct.unpack("<QQ", f.read(16))
        f.seek(hfs_off)
        _, nf, ss, _ = struct.unpack("<4sIII", f.read(16))
        ent = [struct.unpack("<QQII8s32s", f.read(0x40)) for _ in range(nf)]
        strs = f.read(ss)
        db = hfs_off + 16 + nf * 0x40 + ss
        parts = {}
        for o, sz, so, hs, _, _ in ent:
            n = strs[so:].split(b"\x00", 1)[0].decode()
            if n in ("logo", "normal"):
                f.seek(db + o)
                parts[n] = (f.read(sz), hs)

    # Empty update HFS0 (0x200 bytes)
    upd_hfs0 = struct.pack("<4sIII", b"HFS0", 0, 0x1F0, 0) + b"\x00" * 0x1F0
    logo_data, logo_hsz = parts["logo"]
    norm_data, norm_hsz = parts["normal"]

    # Build secure HFS0 header
    sec_meta = []
    for name, data in secure_ncas:
        hsz = min(0x200, len(data))
        sec_meta.append((name, len(data), hsz, hashlib.sha256(bytes(data[:hsz])).digest()))
    sec_hdr = build_hfs0_header(sec_meta, align=0x200)
    sec_total_sz = len(sec_hdr) + sum(len(d) for _, d in secure_ncas)

    # Build root HFS0 header (4 partitions: update, logo, normal, secure)
    root_items = [
        ("update", len(upd_hfs0), len(upd_hfs0), hashlib.sha256(upd_hfs0).digest()),
        ("logo", len(logo_data), logo_hsz, hashlib.sha256(logo_data[:logo_hsz]).digest()),
        ("normal", len(norm_data), norm_hsz, hashlib.sha256(norm_data[:norm_hsz]).digest()),
        ("secure", sec_total_sz, len(sec_hdr), hashlib.sha256(sec_hdr).digest()),
    ]
    root_hdr = build_hfs0_header(root_items, align=0x200)
    assert len(root_hdr) == 0x200

    sec_file_off = 0xF000 + len(root_hdr) + len(upd_hfs0) + len(logo_data) + len(norm_data)
    total_sz = sec_file_off + sec_total_sz
    assert (sec_file_off & 0x1FF) == 0 and (total_sz & 0x1FF) == 0

    # Update XCI header
    struct.pack_into("<I", xci_hdr, 0x104, sec_file_off // 0x200)
    xci_hdr[0x10D] = 0xFA if total_sz <= (1 << 30) else 0xF8
    struct.pack_into("<I", xci_hdr, 0x118, (total_sz // 0x200) - 1)
    struct.pack_into("<QQ", xci_hdr, 0x130, 0xF000, len(root_hdr))
    xci_hdr[0x140:0x160] = hashlib.sha256(root_hdr).digest()

    os.makedirs(os.path.dirname(os.path.abspath(out_xci)), exist_ok=True)
    with open(out_xci, "wb") as out:
        out.write(xci_hdr)
        out.write(xci_pre)
        out.write(root_hdr)
        out.write(upd_hfs0)
        out.write(logo_data)
        out.write(norm_data)
        out.write(sec_hdr)
        for _, data in secure_ncas:
            out.write(data)
    assert os.path.getsize(out_xci) == total_sz


def verify_super_xci(xci_path: str, keys: dict[str, bytes], expected_profs: list[dict]) -> None:
    print(f"\n[VERIFY] Reading back SuperXCI {xci_path} ({os.path.getsize(xci_path)} bytes)...")
    with open(xci_path, "rb") as f:
        hdr = f.read(0x200)
        assert hdr[0x100:0x104] == b"HEAD"
        sec_start = struct.unpack_from("<I", hdr, 0x104)[0] * 0x200
        valid_end = (struct.unpack_from("<I", hdr, 0x118)[0] + 1) * 0x200
        assert valid_end == os.path.getsize(xci_path), "XCI valid_end mismatch"
        hfs_off, hfs_sz = struct.unpack_from("<QQ", hdr, 0x130)
        f.seek(hfs_off)
        rh = f.read(hfs_sz)
        assert hashlib.sha256(rh).digest() == hdr[0x140:0x160], "Root HFS0 hash mismatch"

        _, nf, ss, _ = struct.unpack_from("<4sIII", rh, 0)
        db = hfs_off + 16 + nf * 0x40 + ss
        sec_off = None
        for i in range(nf):
            o, sz, so, hs, _, sha = struct.unpack_from("<QQII8s32s", rh, 16 + i * 0x40)
            n = rh[16 + nf * 0x40 + so :].split(b"\x00", 1)[0].decode()
            f.seek(db + o)
            assert hashlib.sha256(f.read(hs)).digest() == sha, f"Root HFS0 hash mismatch for {n}"
            if n == "secure":
                sec_off = db + o
                assert sec_off == sec_start, "secure_area_start mismatch"

        assert sec_off is not None
        f.seek(sec_off)
        m2, nf2, ss2, _ = struct.unpack("<4sIII", f.read(16))
        assert m2 == b"HFS0"
        e2 = [struct.unpack("<QQII8s32s", f.read(0x40)) for _ in range(nf2)]
        s2 = f.read(ss2)
        db2 = sec_off + 16 + nf2 * 0x40 + ss2
        file_map = {}
        for o2, sz2, so2, hs2, _, sha2 in e2:
            n2 = s2[so2:].split(b"\x00", 1)[0].decode()
            f.seek(db2 + o2)
            assert hashlib.sha256(f.read(hs2)).digest() == sha2, f"Secure HFS0 prefix hash mismatch for {n2}"
            file_map[n2] = (db2 + o2, sz2)
        print(f"  [OK] XCI Header + Root HFS0 + Secure HFS0 ({nf2} NCAs) hashes verified!")

        meta_names = sorted(n for n in file_map if n.endswith(".cnmt.nca"))
        assert len(meta_names) == len(expected_profs), f"Expected {len(expected_profs)} CNMTs, got {meta_names}"

        from capstone import Cs, CS_ARCH_ARM64, CS_MODE_ARM
        md = Cs(CS_ARCH_ARM64, CS_MODE_ARM)

        for meta_name in meta_names:
            moff, msz = file_map[meta_name]
            f.seek(moff)
            meta_raw = f.read(msz)
            assert meta_name == f"{hashlib.sha256(meta_raw).digest()[:16].hex()}.cnmt.nca"
            mhdr = nca_xts_crypt(meta_raw[:0xC00], keys["header_key"], False)
            assert mhdr[0x204] == 1 and not any(mhdr[0x230:0x240])
            assert hashlib.sha256(mhdr[0x400:0x600]).digest() == mhdr[0x280:0x2A0]
            mkey = get_nca_section0_key(mhdr, keys, {})
            ms_start, ms_end = struct.unpack_from("<II", mhdr, 0x240)
            ms_off, ms_sz = ms_start * 0x200, (ms_end - ms_start) * 0x200
            mfsh = mhdr[0x400:0x600]
            m_ctr = struct.unpack_from("<Q", mfsh, 0x140)[0]
            _, _, m_hoff, m_hsz, m_poff, m_psz = struct.unpack_from("<IIQQQQ", mfsh, 0x28)
            mdec = aes_ctr_crypt(meta_raw[ms_off : ms_off + ms_sz], mkey, m_ctr, ms_off)
            assert hashlib.sha256(mdec[m_hoff : m_hoff + m_hsz]).digest() == mfsh[0x08:0x28]
            cnmt_name, cnmt = next((n, c) for n, c in parse_pfs0(mdec[m_poff : m_poff + m_psz]) if n.endswith(".cnmt"))
            print(f"  [OK] Verified Meta {meta_name} ({cnmt_name})")

            ext_sz = struct.unpack_from("<H", cnmt, 0x0E)[0]
            cnt = struct.unpack_from("<H", cnmt, 0x10)[0]
            pos = 0x20 + ext_sz
            for _ in range(cnt):
                exp_sha = cnmt[pos : pos + 32]
                exp_id = cnmt[pos + 32 : pos + 48]
                exp_sz = int.from_bytes(cnmt[pos + 48 : pos + 54], "little")
                ctype = cnmt[pos + 54]
                pos += 56
                if ctype == 6:
                    continue
                fname = f"{exp_id.hex()}.nca"
                off, sz = file_map[fname]
                assert sz == exp_sz
                f.seek(off)
                h = hashlib.sha256()
                rem = sz
                while rem > 0:
                    h.update(f.read(min(rem, 4 * 1024 * 1024)))
                    rem -= min(rem, 4 * 1024 * 1024)
                assert h.digest() == exp_sha, f"SHA256 mismatch for {fname}"
                f.seek(off)
                phdr = nca_xts_crypt(f.read(0xC00), keys["header_key"], False)
                assert phdr[0x204] == 1 and not any(phdr[0x230:0x240]), f"{fname} not standard Gamecard crypto"
                if ctype == 1:
                    assert hashlib.sha256(phdr[0x400:0x600]).digest() == phdr[0x280:0x2A0]
                    pkey = get_nca_section0_key(phdr, keys, {})
                    ps_start, ps_end = struct.unpack_from("<II", phdr, 0x240)
                    ps_off, ps_sz = ps_start * 0x200, (ps_end - ps_start) * 0x200
                    pfsh = phdr[0x400:0x600]
                    p_ctr = struct.unpack_from("<Q", pfsh, 0x140)[0]
                    p_blk, _, p_hoff, p_hsz, p_poff, p_psz = struct.unpack_from("<IIQQQQ", pfsh, 0x28)
                    f.seek(off + ps_off)
                    pdec = aes_ctr_crypt(f.read(ps_sz), pkey, p_ctr, ps_off)
                    assert hashlib.sha256(pdec[p_hoff : p_hoff + p_hsz]).digest() == pfsh[0x08:0x28]
                    pfs_bytes = pdec[p_poff : p_poff + p_psz]
                    assert build_pfs0_hash_table(pfs_bytes, p_blk) == pdec[p_hoff : p_hoff + p_hsz]
                    main_nso = dict(parse_pfs0(pfs_bytes))["main"]
                    bid = main_nso[0x40:0x54].hex().upper()
                    prof = PROFILES[bid]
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
                    carry72 = sum(1 for i in range(77) if ro_u[0x1D3A64 + i * 0x58 + 0x47] == 72)
                    assert carry72 == 17, f"Expected 17 carry-in dungeons with limit 72, got {carry72}"
                    lo = lambda a: a + prof["d_lo"]
                    hi = lambda a: a + prof["d_hi"]
                    fh = hi(0x15C340)
                    ins1 = next(md.disasm(text_u[lo(0x0913BC) : lo(0x0913C0)], lo(0x0913BC)))
                    ins2 = next(md.disasm(text_u[fh : fh + 4], fh))
                    print(f"    [OK] Program {fname} ({prof['label']}): ExeFS/NSO0 (.text/.rodata/.data) verified, Carry72={carry72}, InitNight={ins1.mnemonic} {ins1.op_str}, FiberHook={ins2.mnemonic} {ins2.op_str}")


def main():
    parser = argparse.ArgumentParser(description="Build patched Shiren 5 Plus (Switch) .nsp or merged SuperXCI .xci")
    parser.add_argument("input_file", help="Path to source Base .xci (or single .nsp)")
    parser.add_argument("output_file", help="Path to output patched .nsp or .xci")
    parser.add_argument("--update-nsp", help="Optional Update .nsp (e.g. v1.0.4) to merge into a single SuperXCI (.xci)")
    parser.add_argument("--keys", default="/home/chih/.local/share/eden/keys/prod.keys", help="Path to prod.keys")
    parser.add_argument("--bag-size", type=int, default=72, help="Backpack slots (default: 72)")
    args = parser.parse_args()

    keys = load_prod_keys(args.keys)

    if args.update_nsp or args.output_file.lower().endswith(".xci"):
        assert args.update_nsp, "--update-nsp is required when building a merged SuperXCI"
        base_ncas, _, base_prof = process_package_ncas(
            args.input_file, keys, bag_size=args.bag_size, target_dist=1, strip_rights_id=True,
        )
        upd_ncas, _, upd_prof = process_package_ncas(
            args.update_nsp, keys, bag_size=args.bag_size, target_dist=1, strip_rights_id=True,
        )
        print(f"\nWriting merged SuperXCI (Base + Update v1.0.4): {args.output_file}...")
        write_super_xci(args.output_file, args.input_file, base_ncas + upd_ncas)
        verify_super_xci(args.output_file, keys, [base_prof, upd_prof])
    else:
        ncas, passthrough, prof = process_package_ncas(
            args.input_file, keys, bag_size=args.bag_size, target_dist=0, strip_rights_id=False,
        )
        print(f"\nWriting standalone NSP: {args.output_file}...")
        write_nsp(args.output_file, ncas + passthrough)
        verify_nsp(args.output_file, keys, prof)


if __name__ == "__main__":
    main()
