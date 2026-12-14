#!/usr/bin/env python3
"""Patcher for Honkaku AI Tousai Daifugou (Switch, Title ID 0100DF200B690000, v0 JP).

Modifies the native C++ Daifugou engine (sub_10f1ac8 inside main NSO0) so that on
Round 1 (when no player holds the DAIHINMIN rank yet), the starting player is the
holder of Spade 3 (CardType.Spades3 = 0x81) instead of hardcoded Player 0 (human).

Round 2+ (when DAIHINMIN exists) is untouched and continues to start with DAIHINMIN
after card exchange as normal.
"""

from __future__ import annotations

import argparse
import hashlib
import os
import re
import struct
import sys
from pathlib import Path

import lz4.block
from capstone import CS_ARCH_ARM64, CS_MODE_ARM, Cs
from cryptography.hazmat.primitives.ciphers import Cipher, algorithms, modes
from keystone import KS_ARCH_ARM64, KS_MODE_LITTLE_ENDIAN, Ks

# ---- Target binary constants (Title ID 0100DF200B690000, v0 JP) ----

ORIG_TEXT_SIZE = 0x010F8FB8
NEW_TEXT_SIZE = 0x010F9000
RODATA_MEM_OFF = 0x010F9000

HOOK_VA = 0x010F1B4C
RETURN_VA = 0x010F1B50
CAVE_VA = 0x010F8FB8
CAVE_SIZE = NEW_TEXT_SIZE - CAVE_VA  # 0x48 = 72 bytes (18 ARM64 instructions)

EXPECTED_ORIG_HOOK_BYTES = bytes.fromhex(
    "e9031f2a"  # 0x010f1b4c: mov w9, wzr
    "e8031f2a"  # 0x010f1b50: mov w8, wzr
    "7faa01b9"  # 0x010f1b54: str wzr, [x19, #0x1a8]
)

EXPECTED_POST_HOOK_BYTES = bytes.fromhex(
    "610a4ea9"  # 0x010f1b58: ldp x1, x2, [x19, #0xe0]
    "60220191"  # 0x010f1b5c: add x0, x19, #0x48
    "698a01b9"  # 0x010f1b60: str w9, [x19, #0x188]
    "68c200b9"  # 0x010f1b64: str w8, [x19, #0xc0]
)


# ---- ARM64 Assembly ----

def assemble_arm64(asm_lines: list[str], base_va: int) -> bytes:
    ks = Ks(KS_ARCH_ARM64, KS_MODE_LITTLE_ENDIAN)
    src = "\n".join(asm_lines) + "\n"
    enc, _ = ks.asm(src, addr=base_va)
    return bytes(enc)


def build_patch_blobs() -> tuple[bytes, bytes]:
    """Assemble and self-check the hook (12 bytes) and code cave (72 bytes)."""
    hook_asm = [
        f"b #{CAVE_VA:#x}",
        "mov w9, w8",
        "str w8, [x19, #0x1a8]",
    ]
    cave_asm = [
        "ldr w8, [x19, #0x2c]",            # 0x010f8fb8: m_nPlayerCount
        "sub w8, w8, #1",                  # 0x010f8fbc: last player index
        "cmp w8, #4",                      # 0x010f8fc0: unsigned range check 1..5
        "csel w8, wzr, w8, hi",            # 0x010f8fc4: invalid count -> 0
        "mov w12, #0x18",                  # 0x010f8fc8: sizeof(std::vector<int>)
        "madd x10, x8, x12, x19",          # 0x010f8fcc: x19 + w8 * 0x18
        "add x10, x10, #0xe0",             # 0x010f8fd0: &m_vHandCards[w8]
        "player_loop:",
        f"cbz w8, #{RETURN_VA:#x}",        # 0x010f8fd4: w8 == 0 -> P0 or fallback
        "ldp x11, x13, [x10], #-0x18",     # 0x010f8fd8: begin, end; step back one hand
        "cbz x11, next_player",            # 0x010f8fdc: null pointer guard
        "card_loop:",
        "cmp x11, x13",                    # 0x010f8fe0: begin >= end?
        "b.hs next_player",                # 0x010f8fe4: end of hand
        "ldr w14, [x11], #4",              # 0x010f8fe8: card = *begin++
        "cmp w14, #0x81",                  # 0x010f8fec: CardType.Spades3 (0x81)?
        "b.ne card_loop",                  # 0x010f8ff0: keep scanning
        f"b #{RETURN_VA:#x}",              # 0x010f8ff4: found in player w8 (1..4)
        "next_player:",
        "sub w8, w8, #1",                  # 0x010f8ff8: w8--
        "b player_loop",                   # 0x010f8ffc: loop
    ]

    hook_bytes = assemble_arm64(hook_asm, HOOK_VA)
    cave_bytes = assemble_arm64(cave_asm, CAVE_VA)
    assert len(hook_bytes) == 12, f"Unexpected hook size: {len(hook_bytes)}"
    assert len(cave_bytes) == CAVE_SIZE, f"Unexpected cave size: {len(cave_bytes)} != {CAVE_SIZE}"

    # Sanity-disassemble with Capstone
    md = Cs(CS_ARCH_ARM64, CS_MODE_ARM)
    assert len(list(md.disasm(hook_bytes, HOOK_VA))) == 3
    assert len(list(md.disasm(cave_bytes, CAVE_VA))) == 18
    return hook_bytes, cave_bytes


# ---- Switch Crypto & Container Helpers ----

def load_prod_keys(path: str) -> dict[str, bytes]:
    keys: dict[str, bytes] = {}
    with open(path, "r", encoding="utf-8") as f:
        for line in f:
            line = line.strip()
            if not line or line.startswith("#") or "=" not in line:
                continue
            k, v = [p.strip() for p in line.split("=", 1)]
            try:
                keys[k] = bytes.fromhex(v)
            except ValueError:
                pass
    return keys


def aes_ecb_dec(data: bytes, key: bytes) -> bytes:
    dec = Cipher(algorithms.AES(key), modes.ECB()).decryptor()
    return dec.update(data) + dec.finalize()


def aes_xts_tweak(sector: int) -> bytes:
    return sector.to_bytes(16, "big")


def nca_xts_crypt(data: bytes, header_key: bytes, encrypt: bool) -> bytes:
    """Nintendo Switch AES-128-XTS (big-endian sector tweak, 0x200-byte sectors)."""
    k1, k2 = header_key[:16], header_key[16:32]
    assert len(data) % 0x200 == 0
    out = bytearray(len(data))
    tweak_enc = Cipher(algorithms.AES(k2), modes.ECB()).encryptor()
    for sec in range(len(data) // 0x200):
        t = bytearray(tweak_enc.update(aes_xts_tweak(sec)))
        block = data[sec * 0x200 : (sec + 1) * 0x200]
        c = Cipher(algorithms.AES(k1), modes.ECB())
        op = c.encryptor() if encrypt else c.decryptor()
        for off in range(0, 0x200, 16):
            blk = bytes(a ^ b for a, b in zip(block[off : off + 16], t))
            res = op.update(blk)
            out[sec * 0x200 + off : sec * 0x200 + off + 16] = bytes(
                a ^ b for a, b in zip(res, t)
            )
            # GF(2^128) multiply by x
            carry = 0
            for i in range(16):
                nc = (t[i] >> 7) & 1
                t[i] = ((t[i] << 1) & 0xFF) | carry
                carry = nc
            if carry:
                t[0] ^= 0x87
    return bytes(out)


def aes_ctr_crypt(data: bytes, key: bytes, ctr_upper: int, file_offset: int) -> bytes:
    assert file_offset % 16 == 0
    iv = struct.pack(">QQ", ctr_upper, file_offset >> 4)
    c = Cipher(algorithms.AES(key), modes.CTR(iv)).encryptor()
    return c.update(data) + c.finalize()


def get_nca_section0_key(hdr: bytes, keys: dict[str, bytes]) -> bytes:
    rid = hdr[0x230:0x240]
    if any(rid):
        raise RuntimeError(f"Unexpected rights_id {rid.hex()} (expected key-area crypto)")
    kgen = max(hdr[0x206], hdr[0x220])
    kek_idx = 0 if kgen == 0 else kgen - 1
    return aes_ecb_dec(hdr[0x320:0x330], keys[f"key_area_key_application_{kek_idx:02x}"])


def parse_pfs0(buf: bytes) -> list[tuple[str, bytes]]:
    magic, cnt, str_sz, _ = struct.unpack_from("<4sIII", buf, 0)
    assert magic == b"PFS0", f"Bad PFS0 magic: {magic!r}"
    entries = [struct.unpack_from("<QQII", buf, 16 + i * 24) for i in range(cnt)]
    str_base = 16 + cnt * 24
    data_base = str_base + str_sz
    out = []
    for off, sz, s_off, _ in entries:
        s_end = buf.index(b"\x00", str_base + s_off)
        name = buf[str_base + s_off : s_end].decode("utf-8")
        out.append((name, buf[data_base + off : data_base + off + sz]))
    return out


def read_nsp_entries(path: str) -> list[tuple[str, int, int]]:
    with open(path, "rb") as f:
        magic, cnt, str_sz, _ = struct.unpack("<4sIII", f.read(16))
        assert magic == b"PFS0", f"Not an NSP/PFS0 file: {magic!r}"
        entries = [struct.unpack("<QQII", f.read(24)) for _ in range(cnt)]
        st = f.read(str_sz)
        base = 16 + cnt * 24 + str_sz
        out = []
        for off, sz, s_off, _ in entries:
            s_end = st.index(b"\x00", s_off)
            name = st[s_off:s_end].decode("utf-8")
            out.append((name, base + off, sz))
        return out


def build_pfs0(files: list[tuple[str, bytes]], align: int = 0x20) -> bytes:
    str_table = bytearray()
    s_offs = []
    for name, _ in files:
        s_offs.append(len(str_table))
        str_table += name.encode("utf-8") + b"\x00"
    hdr_raw = 16 + len(files) * 24 + len(str_table)
    pad = (align - (hdr_raw % align)) % align
    str_table += b"\x00" * pad

    entries = bytearray()
    cur = 0
    for (_, data), s_off in zip(files, s_offs):
        entries += struct.pack("<QQII", cur, len(data), s_off, 0)
        cur += len(data)

    out = bytearray(struct.pack("<4sIII", b"PFS0", len(files), len(str_table), 0))
    out += entries
    out += str_table
    for _, data in files:
        out += data
    return bytes(out)


def build_pfs0_hash_table(pfs0_bytes: bytes, block_size: int) -> bytes:
    ht = bytearray()
    for off in range(0, len(pfs0_bytes), block_size):
        ht += hashlib.sha256(pfs0_bytes[off : off + block_size]).digest()
    return bytes(ht)


# ---- NSO0 Patching ----

def patch_main_nso(orig_nso: bytes) -> bytes:
    assert orig_nso[:4] == b"NSO0", f"Bad NSO0 magic: {orig_nso[:4]!r}"
    hdr = bytearray(orig_nso[:0x100])
    flags = struct.unpack_from("<I", hdr, 0x0C)[0]
    t_off, t_moff, t_dsz = struct.unpack_from("<III", hdr, 0x10)
    r_off, r_moff, r_dsz = struct.unpack_from("<III", hdr, 0x20)
    d_off, d_moff, d_dsz = struct.unpack_from("<III", hdr, 0x30)
    t_csz, r_csz, d_csz = struct.unpack_from("<III", hdr, 0x60)

    assert t_moff == 0 and t_dsz == ORIG_TEXT_SIZE, (
        f"Unexpected text layout: moff={t_moff:#x}, dsz={t_dsz:#x}"
    )
    assert r_moff == RODATA_MEM_OFF, f"Unexpected rodata moff: {r_moff:#x}"
    assert (flags & 1) != 0, "Expected LZ4-compressed .text section"

    orig_text = lz4.block.decompress(
        orig_nso[t_off : t_off + t_csz], uncompressed_size=t_dsz
    )
    if flags & 8:
        assert hashlib.sha256(orig_text).digest() == bytes(hdr[0xA0:0xC0]), (
            "Original .text SHA-256 mismatch"
        )

    assert orig_text[HOOK_VA : HOOK_VA + 12] == EXPECTED_ORIG_HOOK_BYTES, (
        f"Unexpected bytes at hook {HOOK_VA:#x}: {orig_text[HOOK_VA:HOOK_VA+12].hex()}"
    )
    assert orig_text[HOOK_VA + 12 : HOOK_VA + 28] == EXPECTED_POST_HOOK_BYTES, (
        f"Unexpected bytes after hook {HOOK_VA+12:#x}"
    )

    hook_bytes, cave_bytes = build_patch_blobs()

    new_text = bytearray(orig_text)
    new_text[HOOK_VA : HOOK_VA + len(hook_bytes)] = hook_bytes
    assert len(new_text) == CAVE_VA
    new_text.extend(cave_bytes)
    assert len(new_text) == NEW_TEXT_SIZE

    new_text_comp = lz4.block.compress(
        bytes(new_text), mode="high_compression", store_size=False
    )
    delta = len(new_text_comp) - t_csz

    struct.pack_into("<I", hdr, 0x18, len(new_text))           # text decompressed size
    struct.pack_into("<I", hdr, 0x60, len(new_text_comp))      # text compressed size
    struct.pack_into("<I", hdr, 0x20, r_off + delta)           # ro file offset
    struct.pack_into("<I", hdr, 0x30, d_off + delta)           # data file offset
    if flags & 8:
        hdr[0xA0:0xC0] = hashlib.sha256(bytes(new_text)).digest()

    return bytes(hdr) + orig_nso[0x100:t_off] + new_text_comp + orig_nso[t_off + t_csz :]


# ---- NCA & NSP Rebuilding ----

def patch_program_nca(nca_bytes: bytearray, keys: dict[str, bytes]) -> tuple[bytes, bytes]:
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
    found_main = False
    for name, content in exefs_files:
        if name == "main":
            new_exefs_files.append((name, patch_main_nso(content)))
            found_main = True
        else:
            new_exefs_files.append((name, content))
    assert found_main, "ExeFS did not contain 'main'"

    new_pfs0 = build_pfs0(new_exefs_files, align=0x20)
    new_ht = build_pfs0_hash_table(new_pfs0, blk_sz)
    assert h_off + len(new_ht) <= pfs_off, "Hash table overflowed pfs_off"
    assert pfs_off + len(new_pfs0) <= s_sz, (
        f"Patched ExeFS ({pfs_off + len(new_pfs0):#x}) exceeds Section 0 ({s_sz:#x})"
    )

    new_sec0 = bytearray(s_sz)
    new_sec0[h_off : h_off + len(new_ht)] = new_ht
    new_sec0[pfs_off : pfs_off + len(new_pfs0)] = new_pfs0

    fsh[0x08:0x28] = hashlib.sha256(new_ht).digest()
    struct.pack_into("<Q", fsh, 0x38, len(new_ht))
    struct.pack_into("<Q", fsh, 0x48, len(new_pfs0))
    hdr[0x400:0x600] = fsh
    hdr[0x280:0x2A0] = hashlib.sha256(bytes(fsh)).digest()

    nca_bytes[:0xC00] = nca_xts_crypt(bytes(hdr), keys["header_key"], encrypt=True)
    nca_bytes[s_off : s_off + s_sz] = aes_ctr_crypt(bytes(new_sec0), dec_key, ctr_upper, s_off)

    sha = hashlib.sha256(nca_bytes).digest()
    return sha, sha[:16]


def rebuild_cnmt_nca(
    orig_meta: bytes,
    keys: dict[str, bytes],
    old_to_new: dict[bytes, tuple[bytes, bytes, int]],
) -> tuple[bytes, bytes, bytes]:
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
    updated = 0
    for name, content in files:
        if name.endswith(".cnmt"):
            cnmt = bytearray(content)
            ext_sz, cnt = struct.unpack_from("<HH", cnmt, 0x0E)
            pos = 0x20 + ext_sz
            for _ in range(cnt):
                old_id = bytes(cnmt[pos + 32 : pos + 48])
                if old_id in old_to_new:
                    new_sha, new_id, new_sz = old_to_new[old_id]
                    cnmt[pos : pos + 32] = new_sha
                    cnmt[pos + 32 : pos + 48] = new_id
                    cnmt[pos + 48 : pos + 54] = new_sz.to_bytes(6, "little")
                    updated += 1
                pos += 56
            new_files.append((name, bytes(cnmt)))
        else:
            new_files.append((name, content))
    assert updated == len(old_to_new), f"Expected {len(old_to_new)} CNMT updates, got {updated}"

    new_pfs0 = build_pfs0(new_files, align=0x20)
    new_ht = build_pfs0_hash_table(new_pfs0, blk_sz)
    assert pfs_off + len(new_pfs0) <= s_sz

    new_sec0 = bytearray(s_sz)
    new_sec0[h_off : h_off + len(new_ht)] = new_ht
    new_sec0[pfs_off : pfs_off + len(new_pfs0)] = new_pfs0

    fsh[0x08:0x28] = hashlib.sha256(new_ht).digest()
    struct.pack_into("<Q", fsh, 0x38, len(new_ht))
    struct.pack_into("<Q", fsh, 0x48, len(new_pfs0))
    hdr[0x400:0x600] = fsh
    hdr[0x280:0x2A0] = hashlib.sha256(bytes(fsh)).digest()

    meta[:0xC00] = nca_xts_crypt(bytes(hdr), keys["header_key"], encrypt=True)
    meta[s_off : s_off + s_sz] = aes_ctr_crypt(bytes(new_sec0), dec_key, ctr_upper, s_off)

    sha = hashlib.sha256(meta).digest()
    return bytes(meta), sha, sha[:16]


def update_cnmt_xml(
    xml_bytes: bytes,
    prog_old_id: str,
    prog_new_id: str,
    prog_new_sha: str,
    meta_old_id: str,
    meta_new_id: str,
    meta_new_sha: str,
) -> bytes:
    txt = xml_bytes.decode("utf-8")

    def repl_content(text: str, ctype: str, new_id: str, new_sha: str) -> str:
        pat = (
            rf"(<Content>\s*<Type>{ctype}</Type>\s*<Id>)[0-9a-f]{{32}}(</Id>"
            rf"\s*<Size>\d+</Size>\s*<Hash>)[0-9a-f]{{64}}(</Hash>)"
        )
        new_text, n = re.subn(pat, rf"\g<1>{new_id}\g<2>{new_sha}\g<3>", text, count=1)
        assert n == 1, f"Failed to update {ctype} entry in cnmt.xml"
        return new_text

    txt = repl_content(txt, "Program", prog_new_id, prog_new_sha)
    txt = repl_content(txt, "Meta", meta_new_id, meta_new_sha)
    assert prog_old_id not in txt and meta_old_id not in txt
    return txt.encode("utf-8")


def write_nsp(out_path: str, items: list[tuple[str, bytes | bytearray]]) -> None:
    str_table = bytearray()
    s_offs = []
    for name, _ in items:
        s_offs.append(len(str_table))
        str_table += name.encode("utf-8") + b"\x00"
    hdr_raw = 16 + len(items) * 24 + len(str_table)
    pad = (0x20 - (hdr_raw % 0x20)) % 0x20
    str_table += b"\x00" * pad

    entries = bytearray()
    cur = 0
    for (_, data), s_off in zip(items, s_offs):
        entries += struct.pack("<QQII", cur, len(data), s_off, 0)
        cur += len(data)

    os.makedirs(os.path.dirname(os.path.abspath(out_path)), exist_ok=True)
    with open(out_path, "wb") as f:
        f.write(struct.pack("<4sIII", b"PFS0", len(items), len(str_table), 0))
        f.write(entries)
        f.write(str_table)
        for _, data in items:
            f.write(data)


def main() -> None:
    ap = argparse.ArgumentParser(description="Patch Daifugou Switch NSP (Spade 3 starts Round 1)")
    ap.add_argument("--input", required=True, help="Original .nsp path")
    ap.add_argument("--output", required=True, help="Patched .nsp output path")
    ap.add_argument(
        "--keys",
        default="/home/chih/.local/share/eden/keys/prod.keys",
        help="Path to prod.keys",
    )
    args = ap.parse_args()

    keys = load_prod_keys(args.keys)
    entries = read_nsp_entries(args.input)

    raw_items: dict[str, bytes] = {}
    order: list[str] = []
    with open(args.input, "rb") as f:
        for name, off, sz in entries:
            f.seek(off)
            raw_items[name] = f.read(sz)
            order.append(name)

    prog_name = None
    meta_name = None
    xml_name = None
    for name in order:
        if name.endswith(".cnmt.nca"):
            meta_name = name
        elif name.endswith(".cnmt.xml"):
            xml_name = name
        elif name.endswith(".nca"):
            hdr = nca_xts_crypt(raw_items[name][:0xC00], keys["header_key"], encrypt=False)
            if hdr[0x200:0x204] == b"NCA3" and hdr[0x205] == 0:  # ContentType.Program == 0
                prog_name = name

    assert prog_name and meta_name, f"Missing Program ({prog_name}) or Meta ({meta_name}) NCA"
    prog_old_id = prog_name[:-4]
    meta_old_id = meta_name[:-9]

    print(f"[*] Patching Program NCA: {prog_name}")
    prog_buf = bytearray(raw_items[prog_name])
    prog_new_sha, prog_new_id_bytes = patch_program_nca(prog_buf, keys)
    prog_new_id = prog_new_id_bytes.hex()
    print(f"    New Program NCA: {prog_new_id}.nca (sha256={prog_new_sha.hex()})")

    print(f"[*] Rebuilding Meta NCA: {meta_name}")
    new_meta_bytes, meta_new_sha, meta_new_id_bytes = rebuild_cnmt_nca(
        raw_items[meta_name],
        keys,
        {bytes.fromhex(prog_old_id): (prog_new_sha, prog_new_id_bytes, len(prog_buf))},
    )
    meta_new_id = meta_new_id_bytes.hex()
    print(f"    New Meta NCA:    {meta_new_id}.cnmt.nca (sha256={meta_new_sha.hex()})")

    out_items: list[tuple[str, bytes | bytearray]] = []
    for name in order:
        if name == prog_name:
            out_items.append((f"{prog_new_id}.nca", prog_buf))
        elif name == meta_name:
            out_items.append((f"{meta_new_id}.cnmt.nca", new_meta_bytes))
        elif name == xml_name:
            new_xml = update_cnmt_xml(
                raw_items[name],
                prog_old_id,
                prog_new_id,
                prog_new_sha.hex(),
                meta_old_id,
                meta_new_id,
                meta_new_sha.hex(),
            )
            out_items.append((f"{meta_new_id}.cnmt.xml", new_xml))
        else:
            out_items.append((name, raw_items[name]))

    write_nsp(args.output, out_items)
    print(f"[+] Wrote patched NSP: {args.output} ({os.path.getsize(args.output):,} bytes)")


if __name__ == "__main__":
    main()
