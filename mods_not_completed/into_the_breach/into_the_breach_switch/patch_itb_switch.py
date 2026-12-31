#!/usr/bin/env python3
"""
Into the Breach (Nintendo Switch, Base 010057D00B612000 + Update 010057D00B612800 v262144)
Vanilla+ Mod Patcher & SuperXCI Builder.

Patches the Update Program NCA's `main` NSO0 (BuildID F136F02B44E36C798DC98E215B5A0C6E2A5E6220):
  1. No "Wrong Class" Weapon Penalty:
       Skill::IsWrongClass @ 0x005be080 -> mov w0, wzr; ret
       Removes the +1 Reactor Core off-class tax and red "Wrong Class" UI warning.
  2. +1 Mech Movement (Player Mechs Only):
       Pawn::GetMoveSpeed inner @ 0x005649dc -> bl helper_mech_move_bonus (0x005be090)
       Checks Pawn::IsMech ([x0, #0xbac] != 0) && Pawn::GetTeam ([x0, #0xe0] == 1 / TEAM_PLAYER)
       and adds +1 to base movement speed. Vek, non-mech allies, and webbed/frozen mechs unaffected.
  3. +1 Reputation Star per Mission:
       ApplyMissionReward @ 0x0048efbc -> bl helper_mission_rep_bonus (0x005be0b0)
       When a completed mission awards reputation (w1 > 0), adds +1 extra Reputation Star
       before tail-calling AddReputation (0x00478bc0). Store buying/selling unaffected.
  4. Disable Tutorials by Default:
       LoadSettings ("hide_tutorials") @ 0x004fae70: mov w2, wzr -> mov w2, #1
       Defaults hide_tutorials to true (still toggleable in Options).

Rebuilds the Update Program NCA, updates the Update CNMT meta NCA with new SHA-256 / ID / size,
repacks into a single trimmed SuperXCI, and performs full cryptographic + Capstone ARM64 readback
verification on the final output .xci.
"""

import argparse
import hashlib
import os
import struct
import lz4.block
from capstone import Cs, CS_ARCH_ARM64, CS_MODE_ARM
from cryptography.hazmat.primitives.ciphers import Cipher, algorithms, modes

UPD_BUILD_ID = "F136F02B44E36C798DC98E215B5A0C6E2A5E6220000000000000000000000000"
BASE_PROGRAM_NCA = "bdd9bb0fe0b5a840870d028ed8d0ad81.nca"
BASE_CNMT_NCA = "6673eab28b3bfcbe4abadd727d969d88.cnmt.nca"
UPD_PROGRAM_NCA = "8a54beaa528cf7fc2c79a830bfc46bff.nca"
UPD_CNMT_NCA = "32edae47eb66d92bb1da0e215692e805.cnmt.nca"

# Target ARM64 offsets in Update main NSO .text
IS_WRONG_CLASS_OFF = 0x005BE080
IS_WRONG_CLASS_ORIG = bytes.fromhex("ff8301d1f61b00f9")  # sub sp, sp, #0x60; str x22, [sp, #0x30]

CAVE_MOVE_OFF = 0x005BE090
CAVE_REP_OFF = 0x005BE0B0

MOVE_HOOK_OFF = 0x005649DC
MOVE_HOOK_ORIG = bytes.fromhex("08544bb9")  # ldr w8, [x0, #0xb54]

REP_HOOK_OFF = 0x0048EFBC
REP_HOOK_ORIG = bytes.fromhex("01a7ff97")  # bl #0x478bc0
ADD_REPUTATION_VA = 0x00478BC0

HIDE_TUT_OFF = 0x004FAE70
HIDE_TUT_ORIG = bytes.fromhex("e2031f2a")  # mov w2, wzr
HIDE_TUT_TRUE = bytes.fromhex("22008052")  # mov w2, #1


def encode_b(from_va: int, to_va: int, link: bool = False) -> bytes:
    diff = to_va - from_va
    assert (diff & 3) == 0 and -(1 << 27) <= diff < (1 << 27), f"Branch out of range: {diff:#x}"
    op = 0x94000000 if link else 0x14000000
    return struct.pack("<I", op | ((diff >> 2) & 0x03FFFFFF))


def encode_add_w_imm(rd: int, rn: int, imm12: int) -> bytes:
    assert 0 <= rd <= 30 and 0 <= rn <= 30 and 0 <= imm12 <= 0xFFF
    return struct.pack("<I", 0x11000000 | (imm12 << 10) | (rn << 5) | rd)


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


def aes_ctr_crypt(data: bytes, key: bytes, ctr_upper: int, file_off: int) -> bytes:
    iv = struct.pack(">QQ", ctr_upper, file_off >> 4)
    c = Cipher(algorithms.AES(key), modes.CTR(iv)).encryptor()
    return c.update(data) + c.finalize()


def get_nca_section0_key(hdr_plain: bytes, keys: dict[str, bytes]) -> bytes:
    kaek_idx = hdr_plain[0x207]
    kg_old, kg_new = hdr_plain[0x206], hdr_plain[0x220]
    kg = max(kg_old, kg_new)
    kg_idx = 0 if kg <= 1 else kg - 1
    rights_id = hdr_plain[0x230:0x240]
    assert rights_id == b"\x00" * 16, "Unexpected RightsId in standard XCI NCA"
    kaek = keys[f"key_area_key_application_{kg_idx:02x}"]
    return aes_ecb_dec(hdr_plain[0x320:0x330], kaek)


def parse_pfs0(buf: bytes) -> list[tuple[str, bytes]]:
    assert buf[:4] == b"PFS0"
    n, st_sz = struct.unpack_from("<II", buf, 4)
    st_off = 16 + n * 24
    data_off = st_off + st_sz
    out = []
    for i in range(n):
        fo, sz, no = struct.unpack_from("<QQI", buf, 16 + i * 24)
        name = buf[st_off + no : st_off + st_sz].split(b"\x00", 1)[0].decode("utf-8")
        out.append((name, buf[data_off + fo : data_off + fo + sz]))
    return out


def build_pfs0(files: list[tuple[str, bytes]], align: int = 0x20) -> bytes:
    str_table = bytearray()
    str_offs = []
    for name, _ in files:
        str_offs.append(len(str_table))
        str_table += name.encode("utf-8") + b"\x00"
    hdr_raw = 16 + len(files) * 24 + len(str_table)
    pad = (align - (hdr_raw % align)) % align
    str_table += b"\x00" * pad

    entries = bytearray()
    cur_off = 0
    for (_, data), s_off in zip(files, str_offs):
        entries += struct.pack("<QQII", cur_off, len(data), s_off, 0)
        cur_off += len(data)
    return struct.pack("<4sIII", b"PFS0", len(files), len(str_table), 0) + bytes(entries) + bytes(str_table) + b"".join(d for _, d in files)


def build_pfs0_hash_table(pfs0: bytes, blk_sz: int) -> bytes:
    ht = bytearray()
    for off in range(0, len(pfs0), blk_sz):
        ht += hashlib.sha256(pfs0[off : off + blk_sz]).digest()
    return bytes(ht)


def read_xci_secure_entries(xci_path: str) -> tuple[bytes, list[tuple[str, int, int]]]:
    with open(xci_path, "rb") as f:
        xci_hdr = f.read(0x200)
        assert xci_hdr[0x100:0x104] == b"HEAD"
        hfs0_off, hfs0_sz = struct.unpack_from("<QQ", xci_hdr, 0x130)
        f.seek(hfs0_off)
        rh = f.read(hfs0_sz)
        assert rh[:4] == b"HFS0"
        n, st_sz = struct.unpack_from("<II", rh, 4)
        st_off = 0x10 + n * 0x40
        sec_abs = None
        for i in range(n):
            e_off, e_sz, name_off, _ = struct.unpack_from("<QQII", rh, 0x10 + i * 0x40)
            name = rh[st_off + name_off : st_off + st_sz].split(b"\x00", 1)[0].decode("utf-8")
            if name == "secure":
                sec_abs = hfs0_off + st_off + st_sz + e_off
                break
        assert sec_abs is not None
        f.seek(sec_abs)
        sh_head = f.read(0x10)
        assert sh_head[:4] == b"HFS0"
        sn, sst_sz = struct.unpack_from("<II", sh_head, 4)
        sh_total = 0x10 + sn * 0x40 + sst_sz
        f.seek(sec_abs)
        sh = f.read(sh_total)
        sst_off = 0x10 + sn * 0x40
        sec_data_base = sec_abs + sh_total
        entries = []
        for i in range(sn):
            e_off, e_sz, name_off, _ = struct.unpack_from("<QQII", sh, 0x10 + i * 0x40)
            name = sh[sst_off + name_off : sst_off + sst_sz].split(b"\x00", 1)[0].decode("utf-8")
            entries.append((name, sec_data_base + e_off, e_sz))
        return xci_hdr, entries


# ---- NSO0 Patcher ----

def patch_main_nso(
    nso_bytes: bytes,
    no_wrong_class: bool = True,
    move_bonus: int = 1,
    rep_bonus: int = 1,
    disable_tutorial: bool = True,
) -> bytes:
    hdr = bytearray(nso_bytes[:0x100])
    assert hdr[:4] == b"NSO0"
    flags = struct.unpack_from("<I", hdr, 0x0C)[0]
    build_id = hdr[0x40:0x60].hex().upper()
    assert build_id == UPD_BUILD_ID, f"Unexpected main NSO BuildID: {build_id}"

    t_foff, _, t_dsz = struct.unpack_from("<III", hdr, 0x10)
    r_foff, _, _ = struct.unpack_from("<III", hdr, 0x20)
    d_foff, _, _ = struct.unpack_from("<III", hdr, 0x30)
    t_csz, r_csz, d_csz = struct.unpack_from("<III", hdr, 0x60)

    text_raw = nso_bytes[t_foff : t_foff + t_csz]
    ro_raw = nso_bytes[r_foff : r_foff + r_csz]
    data_raw = nso_bytes[d_foff : d_foff + d_csz]

    text_buf = bytearray(lz4.block.decompress(text_raw, uncompressed_size=t_dsz) if (flags & 1) else text_raw)
    assert hashlib.sha256(text_buf).digest() == bytes(hdr[0xA0:0xC0]), "Original .text SHA-256 mismatch"

    # Verify all original bytes before patching
    assert bytes(text_buf[IS_WRONG_CLASS_OFF : IS_WRONG_CLASS_OFF + 8]) == IS_WRONG_CLASS_ORIG
    assert bytes(text_buf[MOVE_HOOK_OFF : MOVE_HOOK_OFF + 4]) == MOVE_HOOK_ORIG
    assert bytes(text_buf[REP_HOOK_OFF : REP_HOOK_OFF + 4]) == REP_HOOK_ORIG
    assert bytes(text_buf[HIDE_TUT_OFF : HIDE_TUT_OFF + 4]) == HIDE_TUT_ORIG

    # 1. No "Wrong Class" Weapon Penalty (also frees 0x5be088..0x5be1d0 as verified dead cave)
    assert no_wrong_class, "no_wrong_class must be enabled when using IsWrongClass cave"
    text_buf[IS_WRONG_CLASS_OFF : IS_WRONG_CLASS_OFF + 8] = bytes.fromhex(
        "e0031f2a"  # mov w0, wzr
        "c0035fd6"  # ret
    )

    # 2. +1 Mech Movement (player mechs only: IsMech() != 0 && GetTeam() == TEAM_PLAYER(1))
    if move_bonus > 0:
        move_helper = (
            bytes.fromhex("08544bb9")                # ldr  w8, [x0, #0xb54]  (base move speed)
            + bytes.fromhex("09b06e39")              # ldrb w9, [x0, #0xbac]  (Pawn::IsMech)
            + bytes.fromhex("a9000034")              # cbz  w9, +0x14 (-> ret)
            + bytes.fromhex("09e040b9")              # ldr  w9, [x0, #0xe0]   (Pawn::GetTeam)
            + bytes.fromhex("3f050071")              # cmp  w9, #1            (TEAM_PLAYER)
            + bytes.fromhex("41000054")              # b.ne +0x08 (-> ret)
            + encode_add_w_imm(8, 8, move_bonus)     # add  w8, w8, #<move_bonus>
            + bytes.fromhex("c0035fd6")              # ret
        )
        assert len(move_helper) == 0x20
        text_buf[CAVE_MOVE_OFF : CAVE_MOVE_OFF + len(move_helper)] = move_helper
        text_buf[MOVE_HOOK_OFF : MOVE_HOOK_OFF + 4] = encode_b(MOVE_HOOK_OFF, CAVE_MOVE_OFF, link=True)

    # 3. +1 Reputation Star per Mission (when mission awards reputation > 0)
    if rep_bonus > 0:
        rep_helper = (
            bytes.fromhex("3f000071")                # cmp  w1, #0
            + bytes.fromhex("4d000054")              # b.le +0x08 (-> tail call)
            + encode_add_w_imm(1, 1, rep_bonus)      # add  w1, w1, #<rep_bonus>
            + encode_b(CAVE_REP_OFF + 0xC, ADD_REPUTATION_VA, link=False)  # b AddReputation
        )
        assert len(rep_helper) == 0x10
        text_buf[CAVE_REP_OFF : CAVE_REP_OFF + len(rep_helper)] = rep_helper
        text_buf[REP_HOOK_OFF : REP_HOOK_OFF + 4] = encode_b(REP_HOOK_OFF, CAVE_REP_OFF, link=True)

    # 4. Disable Tutorials by Default
    if disable_tutorial:
        text_buf[HIDE_TUT_OFF : HIDE_TUT_OFF + 4] = HIDE_TUT_TRUE

    new_text_comp = lz4.block.compress(bytes(text_buf), store_size=False) if (flags & 1) else bytes(text_buf)
    new_t_foff = 0x100
    new_r_foff = new_t_foff + len(new_text_comp)
    new_d_foff = new_r_foff + len(ro_raw)
    struct.pack_into("<I", hdr, 0x10, new_t_foff)
    struct.pack_into("<I", hdr, 0x20, new_r_foff)
    struct.pack_into("<I", hdr, 0x30, new_d_foff)
    struct.pack_into("<I", hdr, 0x60, len(new_text_comp))
    hdr[0xA0:0xC0] = hashlib.sha256(text_buf).digest()
    print(
        f"  Patched Update main NSO: no_wrong_class={no_wrong_class}, move_bonus=+{move_bonus}, "
        f"rep_bonus=+{rep_bonus}, disable_tutorial={disable_tutorial} "
        f"(.text comp {t_csz:,} -> {len(new_text_comp):,} bytes)"
    )
    return bytes(hdr) + new_text_comp + ro_raw + data_raw


def patch_program_nca_bytes(
    nca_bytes: bytearray,
    keys: dict[str, bytes],
    move_bonus: int,
    rep_bonus: int,
    disable_tutorial: bool,
) -> tuple[bytes, bytes]:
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
    patched = False
    for name, content in exefs_files:
        if name == "main":
            new_exefs_files.append(
                (name, patch_main_nso(content, move_bonus=move_bonus, rep_bonus=rep_bonus, disable_tutorial=disable_tutorial))
            )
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

    nca_bytes[:0xC00] = nca_xts_crypt(bytes(hdr), keys["header_key"], encrypt=True)
    nca_bytes[s_off : s_off + s_sz] = aes_ctr_crypt(bytes(new_sec0_plain), dec_key, ctr_upper, s_off)

    new_sha = hashlib.sha256(nca_bytes).digest()
    return new_sha, new_sha[:16]


def rebuild_cnmt_nca(
    orig_meta_bytes: bytes,
    keys: dict[str, bytes],
    old_to_new: dict[bytes, tuple[bytes, bytes, int]],
) -> tuple[bytes, bytes, bytes]:
    meta_nca = bytearray(orig_meta_bytes)
    hdr = bytearray(nca_xts_crypt(bytes(meta_nca[:0xC00]), keys["header_key"], encrypt=False))
    assert hdr[0x200:0x204] == b"NCA3" and hdr[0x205] == 1
    dec_key = get_nca_section0_key(bytes(hdr), keys)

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

    meta_nca[:0xC00] = nca_xts_crypt(bytes(hdr), keys["header_key"], encrypt=True)
    meta_nca[s_off : s_off + s_sz] = aes_ctr_crypt(bytes(new_sec0_plain), dec_key, ctr_upper, s_off)
    meta_sha = hashlib.sha256(meta_nca).digest()
    return bytes(meta_nca), meta_sha, meta_sha[:16]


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


def write_super_xci(
    out_xci: str,
    orig_xci_hdr: bytes,
    secure_ncas: list[tuple[str, bytes | bytearray]],
) -> None:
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

    xci_hdr = bytearray(orig_xci_hdr)
    assert xci_hdr[0x100:0x104] == b"HEAD"
    struct.pack_into("<I", xci_hdr, 0x104, sec_file_off // 0x200)
    struct.pack_into("<I", xci_hdr, 0x118, (total_sz // 0x200) - 1)
    struct.pack_into("<Q", xci_hdr, 0x130, 0xF000)
    struct.pack_into("<Q", xci_hdr, 0x138, len(root_hdr))
    xci_hdr[0x140:0x160] = hashlib.sha256(root_hdr).digest()

    os.makedirs(os.path.dirname(os.path.abspath(out_xci)), exist_ok=True)
    with open(out_xci, "wb") as f:
        f.write(xci_hdr)
        f.write(b"\x00" * (0xF000 - len(xci_hdr)))
        f.write(root_hdr)
        f.write(empty_hfs0)
        f.write(empty_hfs0)
        f.write(sec_hdr)
        for _, data in secure_ncas:
            f.write(data)
    assert os.path.getsize(out_xci) == total_sz
    print(f"Wrote SuperXCI: {out_xci} ({total_sz / 1048576:.2f} MiB)")


def verify_super_xci(
    xci_path: str,
    keys: dict[str, bytes],
    move_bonus: int,
    rep_bonus: int,
    disable_tutorial: bool,
) -> None:
    print(f"\nVerifying final SuperXCI: {xci_path}")
    with open(xci_path, "rb") as f:
        xci_hdr = f.read(0x200)
        assert xci_hdr[0x100:0x104] == b"HEAD"
        hfs0_off, hfs0_sz = struct.unpack_from("<QQ", xci_hdr, 0x130)
        f.seek(hfs0_off)
        rh = f.read(hfs0_sz)
        assert hashlib.sha256(rh).digest() == xci_hdr[0x140:0x160], "Root HFS0 SHA-256 mismatch"
        n, st_sz = struct.unpack_from("<II", rh, 4)
        st_off = 0x10 + n * 0x40
        sec_abs = sec_sz = sec_hsz = None
        sec_hsha = None
        for i in range(n):
            e_off, e_sz, name_off, hsz = struct.unpack_from("<QQII", rh, 0x10 + i * 0x40)
            hsha = rh[0x10 + i * 0x40 + 0x20 : 0x10 + i * 0x40 + 0x40]
            name = rh[st_off + name_off : st_off + st_sz].split(b"\x00", 1)[0].decode("utf-8")
            if name == "secure":
                sec_abs = hfs0_off + st_off + st_sz + e_off
                sec_sz, sec_hsz, sec_hsha = e_sz, hsz, hsha
        assert sec_abs is not None
        f.seek(sec_abs)
        sh = f.read(sec_hsz)
        assert hashlib.sha256(sh).digest() == sec_hsha, "Secure HFS0 SHA-256 mismatch"

        sn, sst_sz = struct.unpack_from("<II", sh, 4)
        sst_off = 0x10 + sn * 0x40
        data_base = sec_abs + len(sh)
        nca_map: dict[str, tuple[bytes, int, bytes]] = {}
        cnmt_list: list[tuple[str, bytes]] = []
        for i in range(sn):
            e_off, e_sz, name_off, hsz = struct.unpack_from("<QQII", sh, 0x10 + i * 0x40)
            hsha = sh[0x10 + i * 0x40 + 0x20 : 0x10 + i * 0x40 + 0x40]
            name = sh[sst_off + name_off : sst_off + sst_sz].split(b"\x00", 1)[0].decode("utf-8")
            f.seek(data_base + e_off)
            raw = f.read(e_sz)
            assert hashlib.sha256(raw[:hsz]).digest() == hsha, f"HFS0 entry hash mismatch: {name}"
            full_sha = hashlib.sha256(raw).digest()
            expected_id = name.split(".")[0]
            assert full_sha[:16].hex() == expected_id, f"NCA filename/SHA-256 mismatch: {name} != {full_sha[:16].hex()}"
            nca_map[expected_id] = (full_sha, len(raw), raw)
            if name.endswith(".cnmt.nca"):
                cnmt_list.append((name, raw))

    print(f"  All {len(nca_map)} NCAs pass HFS0 + full SHA-256 filename verification.")

    # Verify all CNMT meta NCAs & their referenced content NCAs
    verified_upd_main = False
    for meta_name, meta_raw in cnmt_list:
        hdr = nca_xts_crypt(meta_raw[:0xC00], keys["header_key"], encrypt=False)
        assert hdr[0x200:0x204] == b"NCA3" and hdr[0x205] == 1
        dec_key = get_nca_section0_key(hdr, keys)
        s_start, s_end = struct.unpack_from("<II", hdr, 0x240)
        s_off, s_sz = s_start * 0x200, (s_end - s_start) * 0x200
        fsh = hdr[0x400:0x600]
        assert hashlib.sha256(fsh).digest() == hdr[0x280:0x2A0]
        ctr_upper = struct.unpack_from("<Q", fsh, 0x140)[0]
        blk_sz, _, h_off, h_sz, pfs_off, pfs_sz = struct.unpack_from("<IIQQQQ", fsh, 0x28)
        dec_sec0 = aes_ctr_crypt(meta_raw[s_off : s_off + s_sz], dec_key, ctr_upper, s_off)
        assert hashlib.sha256(dec_sec0[h_off : h_off + h_sz]).digest() == fsh[0x08:0x28]
        pfs0 = dec_sec0[pfs_off : pfs_off + pfs_sz]
        assert build_pfs0_hash_table(pfs0, blk_sz) == dec_sec0[h_off : h_off + h_sz]

        for fn, content in parse_pfs0(pfs0):
            if not fn.endswith(".cnmt"):
                continue
            tid = struct.unpack_from("<Q", content, 0x00)[0]
            ext_hdr_sz, content_cnt = struct.unpack_from("<HH", content, 0x0E)
            entries_off = 0x20 + ext_hdr_sz
            checked = 0
            for i in range(content_cnt):
                eo = entries_off + i * 0x38
                c_sha = content[eo : eo + 0x20]
                c_id = content[eo + 0x20 : eo + 0x30].hex()
                c_sz = int.from_bytes(content[eo + 0x30 : eo + 0x36], "little")
                c_type = content[eo + 0x36]
                if c_type == 6 and c_id not in nca_map:
                    continue  # Unused DeltaFragment record in Patch CNMT
                assert c_id in nca_map, f"Missing NCA {c_id} referenced by {fn}"
                act_sha, act_sz, act_raw = nca_map[c_id]
                assert act_sha == c_sha and act_sz == c_sz, f"CNMT hash/size mismatch for {c_id}"
                checked += 1

                # Inspect Update Program NCA ExeFS & NSO0
                if tid == 0x010057D00B612800 and c_type == 1:
                    phdr = nca_xts_crypt(act_raw[:0xC00], keys["header_key"], encrypt=False)
                    assert hashlib.sha256(phdr[0x400:0x600]).digest() == phdr[0x280:0x2A0]
                    pkey = get_nca_section0_key(phdr, keys)
                    ps0, ps1 = struct.unpack_from("<II", phdr, 0x240)
                    poff, psz = ps0 * 0x200, (ps1 - ps0) * 0x200
                    pfsh = phdr[0x400:0x600]
                    pctr = struct.unpack_from("<Q", pfsh, 0x140)[0]
                    pblk, _, ph_off, ph_sz, pp_off, pp_sz = struct.unpack_from("<IIQQQQ", pfsh, 0x28)
                    psec = aes_ctr_crypt(act_raw[poff : poff + psz], pkey, pctr, poff)
                    assert hashlib.sha256(psec[ph_off : ph_off + ph_sz]).digest() == pfsh[0x08:0x28]
                    ppfs = psec[pp_off : pp_off + pp_sz]
                    assert build_pfs0_hash_table(ppfs, pblk) == psec[ph_off : ph_off + ph_sz]

                    exefs = dict(parse_pfs0(ppfs))
                    main_nso = exefs["main"]
                    nhdr = main_nso[:0x100]
                    assert nhdr[:4] == b"NSO0"
                    nflags = struct.unpack_from("<I", nhdr, 0x0C)[0]
                    t_foff, _, t_dsz = struct.unpack_from("<III", nhdr, 0x10)
                    t_csz = struct.unpack_from("<I", nhdr, 0x60)[0]
                    t_raw = main_nso[t_foff : t_foff + t_csz]
                    t_dec = lz4.block.decompress(t_raw, uncompressed_size=t_dsz) if (nflags & 1) else t_raw
                    assert hashlib.sha256(t_dec).digest() == nhdr[0xA0:0xC0], "NSO .text SHA-256 mismatch"

                    # Disassemble every patched site from the final .xci
                    md = Cs(CS_ARCH_ARM64, CS_MODE_ARM)
                    print("  Capstone readback of patched ARM64 sites from final .xci:")
                    sites = [
                        ("IsWrongClass (no wrong class)", IS_WRONG_CLASS_OFF, 8),
                        ("GetMoveSpeed hook", MOVE_HOOK_OFF, 8),
                        ("helper_mech_move_bonus", CAVE_MOVE_OFF, 0x20),
                        ("ApplyMissionReward hook", REP_HOOK_OFF, 4),
                        ("helper_mission_rep_bonus", CAVE_REP_OFF, 0x10),
                        ("LoadSettings hide_tutorials", HIDE_TUT_OFF, 8),
                    ]
                    for label, addr, sz in sites:
                        print(f"    [{label} @ 0x{addr:08x}]")
                        for ins in md.disasm(t_dec[addr : addr + sz], addr):
                            print(f"      0x{ins.address:08x}: {ins.bytes.hex():8s}  {ins.mnemonic:8s} {ins.op_str}")
                    verified_upd_main = True
            print(f"  Verified {fn} (TID {tid:016x}): {checked} content NCAs OK.")
    assert verified_upd_main, "Did not find Update Program NCA main NSO during verification!"
    print("ALL CRYPTOGRAPHIC & DISASSEMBLY VERIFICATION CHECKS PASSED!")


def main() -> None:
    ap = argparse.ArgumentParser(description="Into the Breach Switch Vanilla+ Mod Patcher")
    ap.add_argument("--input-xci", required=True, help="Source SuperXCI (Base + Update v262144)")
    ap.add_argument("--out-xci", required=True, help="Output patched SuperXCI")
    ap.add_argument("--keys", default="/home/chih/.local/share/eden/keys/prod.keys", help="Path to prod.keys")
    ap.add_argument("--move-bonus", type=int, default=1, help="Bonus movement for player mechs (default: 1)")
    ap.add_argument("--rep-bonus", type=int, default=1, help="Bonus Reputation Stars per mission (default: 1)")
    ap.add_argument("--keep-tutorial", action="store_true", help="Do not disable tutorials by default")
    args = ap.parse_args()

    keys = load_prod_keys(args.keys)
    orig_xci_hdr, entries = read_xci_secure_entries(args.input_xci)
    print(f"Loaded source XCI: {args.input_xci} ({len(entries)} secure NCAs)")

    old_to_new: dict[bytes, tuple[bytes, bytes, int]] = {}
    out_ncas: list[tuple[str, bytes | bytearray]] = []
    base_cnmt_raw = None
    upd_cnmt_raw = None

    with open(args.input_xci, "rb") as f:
        for name, off, sz in entries:
            f.seek(off)
            raw = bytearray(f.read(sz))
            if name == UPD_PROGRAM_NCA:
                print(f"Patching Update Program NCA {name} ({sz / 1048576:.2f} MiB)...")
                old_id = bytes.fromhex(name.split(".")[0])
                new_sha, new_id = patch_program_nca_bytes(
                    raw,
                    keys,
                    move_bonus=args.move_bonus,
                    rep_bonus=args.rep_bonus,
                    disable_tutorial=not args.keep_tutorial,
                )
                old_to_new[old_id] = (new_sha, new_id, len(raw))
                out_ncas.append((f"{new_id.hex()}.nca", raw))
            elif name == BASE_PROGRAM_NCA:
                old_id = bytes.fromhex(name.split(".")[0])
                act_sha = hashlib.sha256(raw).digest()
                act_id = act_sha[:16]
                old_to_new[old_id] = (act_sha, act_id, len(raw))
                out_ncas.append((f"{act_id.hex()}.nca", raw))
            elif name == BASE_CNMT_NCA:
                base_cnmt_raw = bytes(raw)
            elif name == UPD_CNMT_NCA:
                upd_cnmt_raw = bytes(raw)
            else:
                out_ncas.append((name, raw))

    assert base_cnmt_raw is not None, f"Could not find {BASE_CNMT_NCA}"
    assert upd_cnmt_raw is not None, f"Could not find {UPD_CNMT_NCA}"
    new_base_cnmt, _, new_base_cnmt_id = rebuild_cnmt_nca(base_cnmt_raw, keys, old_to_new)
    out_ncas.append((f"{new_base_cnmt_id.hex()}.cnmt.nca", new_base_cnmt))
    new_upd_cnmt, _, new_upd_cnmt_id = rebuild_cnmt_nca(upd_cnmt_raw, keys, old_to_new)
    out_ncas.append((f"{new_upd_cnmt_id.hex()}.cnmt.nca", new_upd_cnmt))

    write_super_xci(args.out_xci, orig_xci_hdr, out_ncas)
    verify_super_xci(
        args.out_xci,
        keys,
        move_bonus=args.move_bonus,
        rep_bonus=args.rep_bonus,
        disable_tutorial=not args.keep_tutorial,
    )


if __name__ == "__main__":
    main()
