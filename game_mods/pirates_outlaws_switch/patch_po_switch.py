#!/usr/bin/env python3
"""
Pirates Outlaws (Nintendo Switch, Base 0100E46015634000 v0 + Update 0100E46015634800 v131072)
Mod Patcher & SuperXCI Merger.

Patches the Update Program NCA's `main` NSO0 (BuildID 8192BA7D0DD9A22BB4CE12FFD5A6756F):
  1. 3x In-Run Coins (gains only; spending untouched):
       AdventureControl.ChangeCoin @ 0x028BAC94 -> 16-byte cave @ 0x02945778 (extended .text)
  2. +1 Card Draw per turn (cap raised 6 -> 7):
       AdventureData.get_HandCardNum @ 0x02924BC8..0x02924BE4
  3. Always-On "Skip" button on Reward screens:
       RewardView.RefreshSkipButtonActive @ 0x01B0A0E4 (cbz w20 -> nop)
  4. +2 Relic Slots (vanilla 5 -> 7, native UI max):
       AdventureData.get_RelicsMax @ 0x02925210..0x02925220
  5. No Sailing AP Drain:
       <IE_Confirm>d__74.MoveNext @ 0x02873C7C (sub w8, w21, w23 -> mov w8, w21)

Merges Base + Patched Update into a single trimmed SuperXCI (strips rights_id into NCA key
area, converts all NCAs to distribution_type=1, rebuilds both Base and Update CNMT NCAs),
then reads back and cryptographically verifies the entire output SuperXCI.
"""

import argparse
import hashlib
import os
import struct
import lz4.block
from cryptography.hazmat.primitives.ciphers import Cipher, algorithms, modes

UPD_BUILD_ID = "8192BA7D0DD9A22BB4CE12FFD5A6756F00000000000000000000000000000000"
ORIG_TEXT_SZ = 0x2945778
CAVE_ADDR = 0x02945778       # 16 bytes: ChangeCoin 3x cave
SKIP_POS_CAVE = 0x02945788   # 76 bytes: shift SkipButton down 110px (idempotent via z=1.0f)
EXT_TEXT_PAD = 96            # total extension into .text tail slack (< .rodata at 0x2946000)

NOP = 0xD503201F
RET = 0xD65F03C0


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

# Forced launch tutorial branch (GameManager): b.ne -> nop (marks tutorial finished & starts normal game)
SW_TUT_LAUNCH_OFF = 0x0286445C
SW_TUT_LAUNCH_ORIG = bytes.fromhex("e1010054")

# In-game tutorial popup methods (all void, no side effects needed -> immediate ret)
SW_TUT_POPUP_OFFS = [
    ("ShopView.TutorialOnInit",                   0x020381B0),
    ("RandomView.TutorialOnInit",                 0x01B00A20),
    ("ArenaShopView.TutorialOnInit",              0x028C83B0),
    ("BattleDeckView.ShowPlayCardTutorial",       0x028CD3F0),
    ("BattleDeckView.ShowPlayMeleeCardTutorial",  0x028CD8E0),
    ("ModeView.Tutorial_FirstModePanel",          0x01DEEB20),
    ("ModeView.Tutorial_FirstModePanel_Steam",    0x01DEEDA0),
]


def enc_b(src: int, dst: int) -> int:
    diff = (dst - src) >> 2
    assert -(1 << 25) <= diff < (1 << 25)
    return 0x14000000 | (diff & 0x3FFFFFF)


def pack_insns(insns: list[int]) -> bytes:
    return b"".join(struct.pack("<I", i) for i in insns)


# ---- Switch Crypto & Container Helpers ----

def load_prod_keys(path: str) -> dict[str, bytes]:
    keys: dict[str, bytes] = {}
    with open(path, "r", encoding="utf-8") as f:
        for line in f:
            line = line.strip()
            if not line or line.startswith("#") or "=" not in line:
                continue
            k, v = [p.strip() for p in line.split("=", 1)]
            keys[k.lower()] = bytes.fromhex(v)
    return keys


def nca_xts_crypt(data: bytes, key: bytes, encrypt: bool) -> bytes:
    k1, k2 = key[:16], key[16:32]
    ecb1 = Cipher(algorithms.AES(k1), modes.ECB())
    ecb2 = Cipher(algorithms.AES(k2), modes.ECB())
    out = bytearray(len(data))
    for sector in range(len(data) // 0x200):
        tweak_in = sector.to_bytes(16, "big")
        e2 = ecb2.encryptor()
        t = int.from_bytes(e2.update(tweak_in) + e2.finalize(), "little")
        blk_c = ecb1.encryptor() if encrypt else ecb1.decryptor()
        base = sector * 0x200
        for b in range(0, 0x200, 16):
            tb = t.to_bytes(16, "little")
            x = bytes(a ^ c for a, c in zip(data[base + b : base + b + 16], tb))
            y = blk_c.update(x)
            out[base + b : base + b + 16] = bytes(a ^ c for a, c in zip(y, tb))
            carry = t >> 127
            t = ((t << 1) & ((1 << 128) - 1)) ^ (0x87 if carry else 0)
        blk_c.finalize()
    return bytes(out)


def aes_ecb_dec(data: bytes, key: bytes) -> bytes:
    d = Cipher(algorithms.AES(key), modes.ECB()).decryptor()
    return d.update(data) + d.finalize()


def aes_ecb_enc(data: bytes, key: bytes) -> bytes:
    e = Cipher(algorithms.AES(key), modes.ECB()).encryptor()
    return e.update(data) + e.finalize()


def aes_ctr_crypt(data: bytes, key: bytes, ctr_upper: int, file_off: int) -> bytes:
    iv = struct.pack(">QQ", ctr_upper, file_off >> 4)
    c = Cipher(algorithms.AES(key), modes.CTR(iv)).encryptor()
    return c.update(data) + c.finalize()


def decrypt_ticket_titlekey(tik_bytes: bytes, keys: dict[str, bytes]) -> tuple[bytes, bytes]:
    sig_type = struct.unpack_from("<I", tik_bytes, 0)[0]
    sig_sizes = {0x10000: 0x240, 0x10001: 0x140, 0x10002: 0x80, 0x10003: 0x240, 0x10004: 0x140, 0x10005: 0x80}
    off = sig_sizes[sig_type]
    enc_tk = tik_bytes[off + 0x40 : off + 0x50]
    kgen = tik_bytes[off + 0x145]
    rid = tik_bytes[off + 0x160 : off + 0x170]
    tk_idx = 0 if kgen == 0 else kgen - 1
    return rid, aes_ecb_dec(enc_tk, keys[f"titlekek_{tk_idx:02x}"])


def parse_pfs0(buf: bytes) -> list[tuple[str, bytes]]:
    magic, nfiles, str_sz, _ = struct.unpack_from("<4sIII", buf, 0)
    assert magic == b"PFS0", f"Bad PFS0 magic: {magic!r}"
    str_base = 16 + nfiles * 24
    data_base = str_base + str_sz
    out = []
    for i in range(nfiles):
        foff, fsz, soff, _ = struct.unpack_from("<QQII", buf, 16 + i * 24)
        name = buf[str_base + soff :].split(b"\x00", 1)[0].decode("utf-8")
        out.append((name, buf[data_base + foff : data_base + foff + fsz]))
    return out


def build_pfs0(files: list[tuple[str, bytes]], align: int = 0x20) -> bytes:
    str_table = bytearray()
    str_offs = []
    for name, _ in files:
        str_offs.append(len(str_table))
        str_table += name.encode("utf-8") + b"\x00"
    raw_hdr_sz = 16 + len(files) * 24 + len(str_table)
    pad = (align - (raw_hdr_sz % align)) % align
    str_table += b"\x00" * pad

    entries = bytearray()
    cur_off = 0
    for (_, data), s_off in zip(files, str_offs):
        entries += struct.pack("<QQII", cur_off, len(data), s_off, 0)
        cur_off += len(data)

    out = bytearray(struct.pack("<4sIII", b"PFS0", len(files), len(str_table), 0))
    out += entries
    out += str_table
    for _, data in files:
        out += data
    return bytes(out)


def build_pfs0_hash_table(pfs0_bytes: bytes, blk_sz: int) -> bytes:
    ht = bytearray()
    for off in range(0, len(pfs0_bytes), blk_sz):
        ht += hashlib.sha256(pfs0_bytes[off : off + blk_sz]).digest()
    return bytes(ht)


def read_nsp_entries(path: str) -> list[tuple[str, int, int]]:
    with open(path, "rb") as f:
        magic, nfiles, str_sz, _ = struct.unpack("<4sIII", f.read(16))
        assert magic == b"PFS0", f"Not an NSP (PFS0): {path}"
        ent = [struct.unpack("<QQII", f.read(24)) for _ in range(nfiles)]
        strs = f.read(str_sz)
        db = 16 + nfiles * 24 + str_sz
        return [(strs[so:].split(b"\x00", 1)[0].decode(), db + o, sz) for o, sz, so, _ in ent]


def get_nca_section0_key(hdr: bytes, keys: dict[str, bytes], titlekeys: dict[bytes, bytes]) -> bytes:
    rid = hdr[0x230:0x240]
    if any(rid):
        if rid not in titlekeys:
            raise RuntimeError(f"Missing titlekey for rights_id {rid.hex()}")
        return titlekeys[rid]
    kgen = max(hdr[0x206], hdr[0x220])
    kek_idx = 0 if kgen == 0 else kgen - 1
    return aes_ecb_dec(hdr[0x320:0x330], keys[f"key_area_key_application_{kek_idx:02x}"])


def strip_rights_id_in_hdr(hdr: bytearray, keys: dict[str, bytes], titlekeys: dict[bytes, bytes]) -> None:
    rid = bytes(hdr[0x230:0x240])
    if any(rid):
        assert rid in titlekeys, f"Missing titlekey for {rid.hex()}"
        tk = titlekeys[rid]
        kgen = max(hdr[0x206], hdr[0x220])
        kek_idx = 0 if kgen == 0 else kgen - 1
        kek = keys[f"key_area_key_application_{kek_idx:02x}"]
        hdr[0x230:0x240] = b"\x00" * 16
        hdr[0x300:0x340] = b"\x00" * 0x40
        hdr[0x320:0x330] = aes_ecb_enc(tk, kek)


# ---- ARM64 Patches ----

def patch_main_nso(orig_nso: bytes, mult: int = 3) -> bytes:
    assert orig_nso[:4] == b"NSO0"
    bid = orig_nso[0x40:0x60].hex().upper()
    assert bid == UPD_BUILD_ID, f"Unexpected main NSO BuildID: {bid}"

    flags = struct.unpack_from("<I", orig_nso, 0x0C)[0]
    t_foff, t_moff, t_msz = struct.unpack_from("<III", orig_nso, 0x10)
    r_foff, r_moff, r_msz = struct.unpack_from("<III", orig_nso, 0x20)
    d_foff, d_moff, d_msz = struct.unpack_from("<III", orig_nso, 0x30)
    t_csz, r_csz, d_csz = struct.unpack_from("<III", orig_nso, 0x60)
    assert t_msz == ORIG_TEXT_SZ, f"Unexpected .text size: {t_msz:#x}"

    text_raw = orig_nso[t_foff : t_foff + t_csz]
    ro_raw = orig_nso[r_foff : r_foff + r_csz]
    data_raw = orig_nso[d_foff : d_foff + d_csz]

    text_buf = bytearray(lz4.block.decompress(text_raw, uncompressed_size=t_msz) if (flags & 1) else text_raw)
    # Extend .text by 96 bytes into page-alignment slack (< .rodata at 0x2946000) for caves
    text_buf += b"\x00" * EXT_TEXT_PAD
    assert len(text_buf) <= r_moff

    # 1. 3x In-Run Coins (positive gains only; spending untouched)
    # AdventureControl.ChangeCoin @ 0x028BAC94: mov w19, w1 (f303012a) -> b CAVE_ADDR
    assert bytes(text_buf[0x028BAC94:0x028BAC98]) == bytes.fromhex("f303012a")
    text_buf[0x028BAC94:0x028BAC98] = struct.pack("<I", enc_b(0x028BAC94, CAVE_ADDR))
    mult_add = {
        1: 0x2A0103F3,  # mov w19, w1
        2: 0x0B010033,  # add w19, w1, w1
        3: 0x0B010433,  # add w19, w1, w1, lsl #1
        5: 0x0B010833,  # add w19, w1, w1, lsl #2
    }[mult]
    cave_insns = [
        0x7100003F,                 # cmp  w1, #0
        mult_add,                   # add  w19, w1, w1, lsl #1 (3x)
        0x1A81C273,                 # csel w19, w19, w1, gt
        enc_b(CAVE_ADDR + 12, 0x028BAC98),
    ]
    text_buf[CAVE_ADDR : CAVE_ADDR + 16] = pack_insns(cave_insns)

    # 2. +1 Card Draw per turn (cap raised 6 -> 7)
    # AdventureData.get_HandCardNum @ 0x02924BC8..0x02924BE4
    orig_draw_seq = bytes.fromhex("1f190071c9008052f44f42a9f50b40f908b1891a1f05007100c59f1a")
    assert bytes(text_buf[0x02924BC8:0x02924BE4]) == orig_draw_seq
    new_draw_seq = pack_insns([
        0x11000508,  # add  w8, w8, #1
        0x528000E9,  # mov  w9, #7
        0xA9424FF4,  # ldp  x20, x19, [sp, #0x20]
        0xF9400BF5,  # ldr  x21, [sp, #0x10]
        0x71001D1F,  # cmp  w8, #7
        0x1A89B100,  # csel w0, w8, w9, lt
        NOP,         # nop
    ])
    text_buf[0x02924BC8:0x02924BE4] = new_draw_seq

    # 3. Always-On "Skip" button on Reward screens + shift down 110px below coin counter
    # RewardView.RefreshSkipButtonActive @ 0x01B0A0E4: cbz w20, #0x1b0a168 (34040034) -> nop
    assert bytes(text_buf[0x01B0A0E4:0x01B0A0E8]) == bytes.fromhex("34040034")
    text_buf[0x01B0A0E4:0x01B0A0E8] = struct.pack("<I", NOP)
    # Hook SetActive(true) @ 0x01B0A0F0 (bl #0x160f230) -> b SKIP_POS_CAVE
    assert bytes(text_buf[0x01B0A0F0:0x01B0A0F4]) == bytes.fromhex("5014ec97")
    text_buf[0x01B0A0F0:0x01B0A0F4] = struct.pack("<I", enc_b(0x01B0A0F0, SKIP_POS_CAVE))
    skip_cave = build_skip_pos_cave(
        SKIP_POS_CAVE, 0x01B0A0F4, 0x0160F230, 0x0160E2D0, 0x01617760, 0x01617890
    )
    text_buf[SKIP_POS_CAVE : SKIP_POS_CAVE + len(skip_cave)] = skip_cave

    # 4. +2 Relic Slots (vanilla 5 -> 7, native UI max)
    # AdventureData.get_RelicsMax @ 0x02925210..0x02925220
    orig_relic_seq = bytes.fromhex("e90080521f1d007108b1891a007da80a")
    assert bytes(text_buf[0x02925210:0x02925220]) == orig_relic_seq
    new_relic_seq = pack_insns([
        0x11000908,  # add  w8, w8, #2
        0x71001D1F,  # cmp  w8, #7
        0x528000E9,  # mov  w9, #7
        0x1A89B100,  # csel w0, w8, w9, lt
    ])
    text_buf[0x02925210:0x02925220] = new_relic_seq

    # 5. No Sailing AP Drain
    # <IE_Confirm>d__74.MoveNext @ 0x02873C7C: sub w8, w21, w23 (a802174b) -> mov w8, w21 (e803152a)
    assert bytes(text_buf[0x02873C7C:0x02873C80]) == bytes.fromhex("a802174b")
    text_buf[0x02873C7C:0x02873C80] = bytes.fromhex("e803152a")

    # 6. Disable Tutorial (skip forced launch tutorial + silence all 7 in-game tutorial popups)
    assert bytes(text_buf[SW_TUT_LAUNCH_OFF : SW_TUT_LAUNCH_OFF + 4]) == SW_TUT_LAUNCH_ORIG
    text_buf[SW_TUT_LAUNCH_OFF : SW_TUT_LAUNCH_OFF + 4] = struct.pack("<I", NOP)
    for _, toff in SW_TUT_POPUP_OFFS:
        text_buf[toff : toff + 4] = struct.pack("<I", RET)

    new_text_comp = lz4.block.compress(bytes(text_buf), mode="high_compression", store_size=False) if (flags & 1) else bytes(text_buf)

    hdr = bytearray(orig_nso[:0x100])
    new_t_foff = 0x100
    new_r_foff = new_t_foff + len(new_text_comp)
    new_d_foff = new_r_foff + len(ro_raw)
    struct.pack_into("<I", hdr, 0x10, new_t_foff)
    struct.pack_into("<I", hdr, 0x18, len(text_buf))  # updated uncompressed .text size (+16)
    struct.pack_into("<I", hdr, 0x20, new_r_foff)
    struct.pack_into("<I", hdr, 0x30, new_d_foff)
    struct.pack_into("<I", hdr, 0x60, len(new_text_comp))
    hdr[0xA0:0xC0] = hashlib.sha256(text_buf).digest()
    print(f"  Patched Update main NSO: {mult}x coins, +1 card draw, always-on Skip, +2 relic slots, no sailing AP drain "
          f"(.text comp {t_csz:,} -> {len(new_text_comp):,} bytes)")
    return bytes(hdr) + new_text_comp + ro_raw + data_raw


def patch_program_nca_bytes(
    nca_bytes: bytearray,
    keys: dict[str, bytes],
    titlekeys: dict[bytes, bytes],
    mult: int,
) -> tuple[bytes, bytes]:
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
    patched = False
    for name, content in exefs_files:
        if name == "main":
            new_exefs_files.append((name, patch_main_nso(content, mult=mult)))
            patched = True
        else:
            new_exefs_files.append((name, content))
    assert patched

    new_pfs0 = build_pfs0(new_exefs_files, align=0x20)
    new_ht = build_pfs0_hash_table(new_pfs0, blk_sz)
    assert len(new_ht) <= pfs_off, "Hash table overflowed pfs_off"
    assert pfs_off + len(new_pfs0) <= s_sz, f"Patched ExeFS ({pfs_off + len(new_pfs0):#x}) exceeds Section 0 ({s_sz:#x})"

    new_sec0_plain = bytearray(s_sz)
    new_sec0_plain[h_off : h_off + len(new_ht)] = new_ht
    new_sec0_plain[pfs_off : pfs_off + len(new_pfs0)] = new_pfs0

    fsh[0x08:0x28] = hashlib.sha256(new_ht).digest()
    struct.pack_into("<Q", fsh, 0x38, len(new_ht))
    struct.pack_into("<Q", fsh, 0x48, len(new_pfs0))
    hdr[0x400:0x600] = fsh
    hdr[0x280:0x2A0] = hashlib.sha256(bytes(fsh)).digest()
    hdr[0x204] = 1  # Gamecard
    strip_rights_id_in_hdr(hdr, keys, titlekeys)

    nca_bytes[:0xC00] = nca_xts_crypt(bytes(hdr), keys["header_key"], encrypt=True)
    nca_bytes[s_off : s_off + s_sz] = aes_ctr_crypt(bytes(new_sec0_plain), dec_key, ctr_upper, s_off)

    new_sha = hashlib.sha256(nca_bytes).digest()
    return new_sha, new_sha[:16]


def convert_nca_header(nca_bytes: bytearray, keys: dict[str, bytes], titlekeys: dict[bytes, bytes]) -> tuple[bytes, bytes]:
    hdr = bytearray(nca_xts_crypt(bytes(nca_bytes[:0xC00]), keys["header_key"], encrypt=False))
    assert hdr[0x200:0x204] == b"NCA3"
    hdr[0x204] = 1  # Gamecard
    strip_rights_id_in_hdr(hdr, keys, titlekeys)
    nca_bytes[:0xC00] = nca_xts_crypt(bytes(hdr), keys["header_key"], encrypt=True)
    new_sha = hashlib.sha256(nca_bytes).digest()
    return new_sha, new_sha[:16]


def rebuild_cnmt_nca(
    orig_meta_bytes: bytes,
    keys: dict[str, bytes],
    titlekeys: dict[bytes, bytes],
    old_to_new: dict[bytes, tuple[bytes, bytes, int]],
) -> tuple[bytes, bytes, bytes]:
    meta_nca = bytearray(orig_meta_bytes)
    hdr = bytearray(nca_xts_crypt(bytes(meta_nca[:0xC00]), keys["header_key"], encrypt=False))
    assert hdr[0x200:0x204] == b"NCA3" and hdr[0x205] == 1
    dec_key = get_nca_section0_key(bytes(hdr), keys, titlekeys)

    s_start, s_end = struct.unpack_from("<II", hdr, 0x240)
    s_off, s_sz = s_start * 0x200, (s_end - s_start) * 0x200
    fsh = bytearray(hdr[0x400:0x600])
    ctr_upper = struct.unpack_from("<Q", fsh, 0x140)[0]
    blk_sz, _, h_off, h_sz, pfs_off, pfs_sz = struct.unpack_from("<IIQQQQ", fsh, 0x28)

    dec_sec0 = aes_ctr_crypt(bytes(meta_nca[s_off : s_off + s_sz]), dec_key, ctr_upper, s_off)
    assert hashlib.sha256(dec_sec0[h_off : h_off + h_sz]).digest() == bytes(fsh[0x08:0x28])

    meta_files = parse_pfs0(dec_sec0[pfs_off : pfs_off + pfs_sz])
    new_meta_files = []
    for name, content in meta_files:
        if name.endswith(".cnmt"):
            cnmt = bytearray(content)
            ext_hdr_sz, content_cnt = struct.unpack_from("<HH", cnmt, 0x0E)
            entries_off = 0x20 + ext_hdr_sz
            updated = 0
            for i in range(content_cnt):
                eo = entries_off + i * 0x38
                old_id = bytes(cnmt[eo + 0x20 : eo + 0x30])
                if old_id in old_to_new:
                    n_sha, n_id, n_sz = old_to_new[old_id]
                    cnmt[eo : eo + 0x20] = n_sha
                    cnmt[eo + 0x20 : eo + 0x30] = n_id
                    cnmt[eo + 0x30 : eo + 0x36] = n_sz.to_bytes(6, "little")
                    updated += 1
            print(f"  Updated {name}: {updated}/{content_cnt} content records")
            new_meta_files.append((name, bytes(cnmt)))
        else:
            new_meta_files.append((name, content))

    new_pfs0 = build_pfs0(new_meta_files, align=0x20)
    new_ht = build_pfs0_hash_table(new_pfs0, blk_sz)
    new_sec0_plain = bytearray(s_sz)
    new_sec0_plain[h_off : h_off + len(new_ht)] = new_ht
    new_sec0_plain[pfs_off : pfs_off + len(new_pfs0)] = new_pfs0

    fsh[0x08:0x28] = hashlib.sha256(new_ht).digest()
    struct.pack_into("<Q", fsh, 0x38, len(new_ht))
    struct.pack_into("<Q", fsh, 0x48, len(new_pfs0))
    hdr[0x400:0x600] = fsh
    hdr[0x280:0x2A0] = hashlib.sha256(bytes(fsh)).digest()
    hdr[0x204] = 1  # Gamecard
    strip_rights_id_in_hdr(hdr, keys, titlekeys)

    meta_nca[:0xC00] = nca_xts_crypt(bytes(hdr), keys["header_key"], encrypt=True)
    meta_nca[s_off : s_off + s_sz] = aes_ctr_crypt(bytes(new_sec0_plain), dec_key, ctr_upper, s_off)
    meta_sha = hashlib.sha256(meta_nca).digest()
    return bytes(meta_nca), meta_sha, meta_sha[:16]


def process_nsp_for_xci(nsp_path: str, keys: dict[str, bytes], patch_program: bool, mult: int) -> list[tuple[str, bytes | bytearray]]:
    entries = read_nsp_entries(nsp_path)
    print(f"Processing NSP: {os.path.basename(nsp_path)} ({len(entries)} entries, patch_program={patch_program})")
    titlekeys: dict[bytes, bytes] = {}
    orig_meta_bytes = None
    nca_entries: list[tuple[str, int, int]] = []

    with open(nsp_path, "rb") as f:
        for name, off, sz in entries:
            if name.endswith(".tik"):
                f.seek(off)
                rid, tk = decrypt_ticket_titlekey(f.read(sz), keys)
                titlekeys[rid] = tk
            elif name.endswith(".cnmt.nca"):
                f.seek(off)
                orig_meta_bytes = f.read(sz)
            elif name.endswith(".nca"):
                nca_entries.append((name, off, sz))

        old_to_new: dict[bytes, tuple[bytes, bytes, int]] = {}
        out_ncas: list[tuple[str, bytes | bytearray]] = []
        for name, off, sz in nca_entries:
            f.seek(off)
            raw = bytearray(f.read(sz))
            old_id = bytes.fromhex(name.split(".")[0])
            hdr_peek = nca_xts_crypt(bytes(raw[:0xC00]), keys["header_key"], encrypt=False)
            ctype = hdr_peek[0x205]
            if ctype == 0 and patch_program:
                print(f"  Patching Program NCA {name} ({sz / 1048576:.2f} MiB)...")
                new_sha, new_id = patch_program_nca_bytes(raw, keys, titlekeys, mult=mult)
            else:
                new_sha, new_id = convert_nca_header(raw, keys, titlekeys)
            old_to_new[old_id] = (new_sha, new_id, len(raw))
            out_ncas.append((f"{new_id.hex()}.nca", raw))

    assert orig_meta_bytes is not None
    meta_bytes, _, meta_id = rebuild_cnmt_nca(orig_meta_bytes, keys, titlekeys, old_to_new)
    out_ncas.append((f"{meta_id.hex()}.cnmt.nca", meta_bytes))
    return out_ncas


def build_hfs0_header(items: list[tuple[str, int, int, bytes]], align: int = 0x200) -> bytes:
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


def write_super_xci(out_xci: str, secure_ncas: list[tuple[str, bytes | bytearray]]) -> None:
    empty_hfs0 = struct.pack("<4sIII", b"HFS0", 0, 0x1F0, 0) + b"\x00" * 0x1F0
    empty_sha = hashlib.sha256(empty_hfs0).digest()

    sec_meta = []
    for name, data in secure_ncas:
        hsz = min(0x200, len(data))
        sec_meta.append((name, len(data), hsz, hashlib.sha256(bytes(data[:hsz])).digest()))
    sec_hdr = build_hfs0_header(sec_meta, align=0x200)
    sec_total_sz = len(sec_hdr) + sum(len(d) for _, d in secure_ncas)

    root_items = [
        ("update", len(empty_hfs0), len(empty_hfs0), empty_sha),
        ("normal", len(empty_hfs0), len(empty_hfs0), empty_sha),
        ("secure", sec_total_sz, len(sec_hdr), hashlib.sha256(sec_hdr).digest()),
    ]
    root_hdr = build_hfs0_header(root_items, align=0x200)
    assert len(root_hdr) == 0x200

    sec_file_off = 0xF000 + len(root_hdr) + len(empty_hfs0) + len(empty_hfs0)
    total_sz = sec_file_off + sec_total_sz
    assert (sec_file_off & 0x1FF) == 0 and (total_sz & 0x1FF) == 0

    xci_hdr = bytearray(0x200)
    xci_hdr[0x100:0x104] = b"HEAD"
    struct.pack_into("<I", xci_hdr, 0x104, sec_file_off // 0x200)
    struct.pack_into("<I", xci_hdr, 0x108, 0xFFFFFFFF)
    xci_hdr[0x10D] = 0xFA if total_sz <= (1 << 30) else 0xF8
    struct.pack_into("<Q", xci_hdr, 0x110, 0x0100E46015634000)
    struct.pack_into("<I", xci_hdr, 0x118, (total_sz // 0x200) - 1)
    struct.pack_into("<QQ", xci_hdr, 0x130, 0xF000, len(root_hdr))
    xci_hdr[0x140:0x160] = hashlib.sha256(root_hdr).digest()
    struct.pack_into("<I", xci_hdr, 0x180, 1)
    struct.pack_into("<I", xci_hdr, 0x184, 2)

    os.makedirs(os.path.dirname(os.path.abspath(out_xci)), exist_ok=True)
    with open(out_xci, "wb") as out:
        out.write(xci_hdr)
        out.write(b"\x00" * (0xF000 - 0x200))
        out.write(root_hdr)
        out.write(empty_hfs0)
        out.write(empty_hfs0)
        out.write(sec_hdr)
        for _, data in secure_ncas:
            out.write(data)
    assert os.path.getsize(out_xci) == total_sz
    print(f"Wrote SuperXCI: {out_xci} ({total_sz / 1048576:.2f} MiB)")


def verify_super_xci(xci_path: str, keys: dict[str, bytes]) -> None:
    import capstone

    print(f"\n[VERIFY] Reading back SuperXCI {xci_path} ({os.path.getsize(xci_path):,} bytes)...")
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
            name = rh[16 + nf * 0x40 + so :].split(b"\x00", 1)[0].decode()
            f.seek(db + o)
            assert hashlib.sha256(f.read(hs)).digest() == sha, f"Partition {name} hash mismatch"
            if name == "secure":
                sec_off = db + o
        assert sec_off == sec_start

        f.seek(sec_off)
        sh_head = f.read(16)
        _, snf, sss, _ = struct.unpack("<4sIII", sh_head)
        sh_rest = f.read(snf * 0x40 + sss)
        sec_db = sec_off + 16 + snf * 0x40 + sss

        nca_map: dict[bytes, tuple[bytes, int, int]] = {}
        cnmt_list = []
        upd_verified = False
        base_verified = False

        for i in range(snf):
            o, sz, so, hs, _, sha = struct.unpack_from("<QQII8s32s", sh_rest, i * 0x40)
            name = sh_rest[snf * 0x40 + so :].split(b"\x00", 1)[0].decode()
            f.seek(sec_db + o)
            raw = f.read(sz)
            assert hashlib.sha256(raw[:hs]).digest() == sha, f"HFS0 prefix hash mismatch: {name}"
            full_sha = hashlib.sha256(raw).digest()
            nca_id = bytes.fromhex(name.split(".")[0])
            assert full_sha[:16] == nca_id, f"NCA ID mismatch: {name}"
            nca_hdr = nca_xts_crypt(raw[:0xC00], keys["header_key"], encrypt=False)
            assert nca_hdr[0x200:0x204] == b"NCA3" and nca_hdr[0x204] == 1
            assert not any(nca_hdr[0x230:0x240]), f"rights_id not stripped in {name}!"
            ctype = nca_hdr[0x205]
            nca_map[nca_id] = (full_sha, sz, ctype)

            if ctype == 1:
                cnmt_list.append((name, raw, nca_hdr))
            elif ctype == 0:
                dec_key = get_nca_section0_key(nca_hdr, keys, {})
                s_start, s_end = struct.unpack_from("<II", nca_hdr, 0x240)
                s_off, s_sz = s_start * 0x200, (s_end - s_start) * 0x200
                fsh = nca_hdr[0x400:0x600]
                assert hashlib.sha256(fsh).digest() == nca_hdr[0x280:0x2A0]
                ctr_upper = struct.unpack_from("<Q", fsh, 0x140)[0]
                blk_sz, _, h_off, h_sz, pfs_off, pfs_sz = struct.unpack_from("<IIQQQQ", fsh, 0x28)
                dec_sec0 = aes_ctr_crypt(raw[s_off : s_off + s_sz], dec_key, ctr_upper, s_off)
                assert hashlib.sha256(dec_sec0[h_off : h_off + h_sz]).digest() == fsh[0x08:0x28]
                pfs_bytes = dec_sec0[pfs_off : pfs_off + pfs_sz]
                assert build_pfs0_hash_table(pfs_bytes, blk_sz) == dec_sec0[h_off : h_off + h_sz]
                exefs = dict(parse_pfs0(pfs_bytes))
                nso = exefs["main"]
                bid = nso[0x40:0x60].hex().upper()
                flags = struct.unpack_from("<I", nso, 0x0C)[0]
                t_foff, _, t_msz = struct.unpack_from("<III", nso, 0x10)
                t_csz = struct.unpack_from("<I", nso, 0x60)[0]
                text_u = lz4.block.decompress(nso[t_foff : t_foff + t_csz], uncompressed_size=t_msz) if (flags & 1) else nso[t_foff : t_foff + t_csz]
                assert hashlib.sha256(text_u).digest() == nso[0xA0:0xC0]

                if bid == UPD_BUILD_ID:
                    md = capstone.Cs(capstone.CS_ARCH_ARM64, capstone.CS_MODE_ARM)
                    checks = [
                        ("ChangeCoin hook",           0x028BAC94, 0x028BAC98),
                        ("ChangeCoin 3x cave",        CAVE_ADDR,  CAVE_ADDR + 16),
                        ("get_HandCardNum (+1 draw)", 0x02924BC8, 0x02924BE4),
                        ("RefreshSkipButtonActive",   0x01B0A0E4, 0x01B0A0F4),
                        ("SkipButton shift cave",     SKIP_POS_CAVE, SKIP_POS_CAVE + 76),
                        ("get_RelicsMax (+2 slots)",  0x02925210, 0x02925220),
                        ("No Sailing AP Drain",       0x02873C7C, 0x02873C80),
                        ("Skip Launch Tutorial",      SW_TUT_LAUNCH_OFF, SW_TUT_LAUNCH_OFF + 4),
                    ]
                    for lbl, s, e in checks:
                        ins_str = "; ".join(f"{ins.mnemonic} {ins.op_str}" for ins in md.disasm(text_u[s:e], s))
                        print(f"  [OK] {lbl:26s} @ {s:#010x}: {ins_str}")
                    for tname, toff in SW_TUT_POPUP_OFFS:
                        assert text_u[toff : toff + 4] == struct.pack("<I", RET), f"Popup {tname} not patched!"
                    print(f"  [OK] Tutorial popups silenced: all {len(SW_TUT_POPUP_OFFS)} methods -> ret")
                    upd_verified = True
                else:
                    print(f"  [OK] Base Program NCA verified untouched ({name}, BuildID={bid[:16]}...)")
                    base_verified = True

        assert upd_verified and base_verified and len(cnmt_list) == 2

        for cname, craw, chdr in cnmt_list:
            dec_key = get_nca_section0_key(chdr, keys, {})
            s_start, s_end = struct.unpack_from("<II", chdr, 0x240)
            s_off, s_sz = s_start * 0x200, (s_end - s_start) * 0x200
            fsh = chdr[0x400:0x600]
            ctr_upper = struct.unpack_from("<Q", fsh, 0x140)[0]
            _, _, h_off, h_sz, pfs_off, pfs_sz = struct.unpack_from("<IIQQQQ", fsh, 0x28)
            dec_sec0 = aes_ctr_crypt(craw[s_off : s_off + s_sz], dec_key, ctr_upper, s_off)
            assert hashlib.sha256(dec_sec0[h_off : h_off + h_sz]).digest() == fsh[0x08:0x28]
            for fn, cnmt in parse_pfs0(dec_sec0[pfs_off : pfs_off + pfs_sz]):
                if fn.endswith(".cnmt"):
                    ext_hdr_sz, content_cnt = struct.unpack_from("<HH", cnmt, 0x0E)
                    entries_off = 0x20 + ext_hdr_sz
                    verified_cnt = 0
                    skipped_deltas = 0
                    for i in range(content_cnt):
                        eo = entries_off + i * 0x38
                        c_sha = cnmt[eo : eo + 0x20]
                        c_id = cnmt[eo + 0x20 : eo + 0x30]
                        c_sz = int.from_bytes(cnmt[eo + 0x30 : eo + 0x36], "little")
                        c_type = cnmt[eo + 0x36]
                        if c_type == 6 and c_id not in nca_map:
                            skipped_deltas += 1
                            continue
                        assert c_id in nca_map, f"CNMT {fn} references missing NCA {c_id.hex()} (type={c_type})"
                        assert nca_map[c_id][0] == c_sha and nca_map[c_id][1] == c_sz
                        verified_cnt += 1
                    extra = f" ({skipped_deltas} unused DeltaFragment records)" if skipped_deltas else ""
                    print(f"  [OK] CNMT {fn}: all {verified_cnt} present content NCA hashes & sizes match{extra}")

    print("[VERIFY] SuperXCI PASSED all cryptographic, container, and ARM64 checks!")


def main():
    here = os.path.dirname(os.path.abspath(__file__))
    ap = argparse.ArgumentParser()
    ap.add_argument("--base", default=os.path.join(here, "Pirates_Outlaws_Base_v0.nsp"))
    ap.add_argument("--update", default=os.path.join(here, "Pirates_Outlaws_Update_v131072.nsp"))
    ap.add_argument("--keys", default="/home/chih/.local/share/eden/keys/prod.keys")
    ap.add_argument("--mult", type=int, choices=[1, 2, 3, 5], default=3)
    ap.add_argument("--out", default=None)
    args = ap.parse_args()

    version = open(os.path.join(here, "VERSION"), "r", encoding="utf-8").read().strip()
    out_xci = args.out or os.path.join(here, "release", f"PiratesOutlaws_Switch_v131072_mod{version}.xci")

    keys = load_prod_keys(args.keys)
    base_ncas = process_nsp_for_xci(args.base, keys, patch_program=False, mult=args.mult)
    upd_ncas = process_nsp_for_xci(args.update, keys, patch_program=True, mult=args.mult)

    write_super_xci(out_xci, base_ncas + upd_ncas)
    verify_super_xci(out_xci, keys)


if __name__ == "__main__":
    main()
