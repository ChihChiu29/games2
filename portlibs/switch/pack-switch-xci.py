#!/usr/bin/env python3
"""
Standalone Nintendo Switch .xci Packager for DCSS Chaos Edition.

Packages compiled Switch ELF -> main NSO0 + main.npdm + RomFS + Control NACP + Icon
into a valid 3-NCA (Program + Control + Meta/CNMT) Nintendo Switch Gamecard (.xci)
with ZERO .nro intermediate files.

Requires:
  - devkitPro tools: elf2nso, npdmtool, build_romfs, nacptool, hactool
  - Switch prod.keys (defaults to ~/.local/share/eden/keys/prod.keys)
  - Python cryptography package
"""

import argparse
import hashlib
import json
import os
import shutil
import struct
import subprocess
import tempfile
from cryptography.hazmat.primitives.ciphers import Cipher, algorithms, modes

TITLE_ID = 0x0100DC5500341000
TITLE_ID_HEX = f"{TITLE_ID:016x}"


def align_up(val: int, align: int) -> int:
    return (val + align - 1) & ~(align - 1)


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
    assert len(data) % 0x200 == 0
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


def aes_ecb_enc(data: bytes, key: bytes) -> bytes:
    e = Cipher(algorithms.AES(key), modes.ECB()).encryptor()
    return e.update(data) + e.finalize()


def aes_ctr_crypt(data: bytes, key: bytes, ctr_upper: int, file_off: int) -> bytes:
    assert (file_off & 0xF) == 0
    iv = struct.pack(">QQ", ctr_upper, file_off >> 4)
    c = Cipher(algorithms.AES(key), modes.CTR(iv)).encryptor()
    return c.update(data) + c.finalize()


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
    return (
        struct.pack("<4sIII", b"PFS0", len(files), len(str_table), 0)
        + bytes(entries)
        + bytes(str_table)
        + b"".join(d for _, d in files)
    )


def build_pfs0_section(
    files: list[tuple[str, bytes]],
    blk_sz: int = 0x8000,
    pfs0_align: int = 0x200,
    sec_align: int = 0x200,
    ctr_upper: int = 0,
) -> tuple[bytes, bytes]:
    pfs0 = build_pfs0(files, align=0x20)
    ht = bytearray()
    for off in range(0, len(pfs0), blk_sz):
        ht += hashlib.sha256(pfs0[off : off + blk_sz]).digest()
    ht_bytes = bytes(ht)

    pfs0_off = align_up(len(ht_bytes), pfs0_align)
    sec_sz = align_up(pfs0_off + len(pfs0), sec_align)
    sec_plain = bytearray(sec_sz)
    sec_plain[0 : len(ht_bytes)] = ht_bytes
    sec_plain[pfs0_off : pfs0_off + len(pfs0)] = pfs0

    fsh = bytearray(0x200)
    struct.pack_into("<HBBB", fsh, 0x00, 2, 1, 2, 3)  # ver=2, fst=PFS0(1), ht=SHA256(2), ct=CTR(3)
    fsh[0x08:0x28] = hashlib.sha256(ht_bytes).digest()
    struct.pack_into("<IIQQQQ", fsh, 0x28, blk_sz, 2, 0, len(ht_bytes), pfs0_off, len(pfs0))
    struct.pack_into("<Q", fsh, 0x140, ctr_upper)
    return bytes(fsh), bytes(sec_plain)


def build_ivfc_romfs_section(romfs_data: bytes, blk_log2: int = 14, ctr_upper: int = 0) -> tuple[bytes, bytes]:
    blk_sz = 1 << blk_log2  # 0x4000

    def hash_level(data: bytes) -> bytes:
        padded_len = align_up(max(len(data), 1), blk_sz)
        out = bytearray()
        for off in range(0, padded_len, blk_sz):
            chunk = data[off : off + blk_sz]
            if len(chunk) < blk_sz:
                chunk += b"\x00" * (blk_sz - len(chunk))
            out += hashlib.sha256(chunk).digest()
        return bytes(out)

    # 6 IVFC levels: L5 = RomFS data, L4..L0 = hash layers, master_hash = SHA256(L0)
    levels: list[bytes] = [b""] * 6
    levels[5] = romfs_data
    for lv in range(4, -1, -1):
        levels[lv] = hash_level(levels[lv + 1])

    # L0 is hashed into master_hash (padded to blk_sz)
    l0_padded = levels[0] + b"\x00" * (align_up(max(len(levels[0]), 1), blk_sz) - len(levels[0]))
    master_hash = hashlib.sha256(l0_padded[:blk_sz]).digest()

    # Concatenate levels L0..L5, each aligned to blk_sz
    offsets = []
    sec_buf = bytearray()
    for lv in range(6):
        offsets.append(len(sec_buf))
        sec_buf += levels[lv]
        pad = align_up(len(sec_buf), blk_sz) - len(sec_buf)
        if pad:
            sec_buf += b"\x00" * pad

    # Ensure 0x200 media-unit alignment
    if len(sec_buf) % 0x200:
        sec_buf += b"\x00" * (0x200 - (len(sec_buf) % 0x200))

    fsh = bytearray(0x200)
    struct.pack_into("<HBBB", fsh, 0x00, 2, 0, 3, 3)  # ver=2, fst=RomFS(0), ht=IVFC(3), ct=CTR(3)
    struct.pack_into("<4sIII", fsh, 0x08, b"IVFC", 0x20000, 0x20, 7)
    for lv in range(6):
        # Level 5 records actual romfs size; hash levels record padded hash-table size
        lv_sz = len(levels[lv]) if lv == 5 else align_up(max(len(levels[lv]), 1), blk_sz)
        struct.pack_into("<QQII", fsh, 0x18 + lv * 24, offsets[lv], lv_sz, blk_log2, 0)
    fsh[0xC8:0xE8] = master_hash
    struct.pack_into("<Q", fsh, 0x140, ctr_upper)
    return bytes(fsh), bytes(sec_buf)


def build_nca3(
    title_id: int,
    content_type: int,
    sections: list[tuple[bytes, bytes]],
    keys: dict[str, bytes],
    dist_type: int = 1,
    sec_align: int = 0x200,
) -> tuple[bytes, bytes, bytes]:
    """Build an encrypted NCA3 from up to 4 (fs_header_0x200, plain_section_bytes) pairs."""
    assert 1 <= len(sections) <= 4
    kaek = keys["key_area_key_application_00"]
    sec_key = hashlib.sha256(f"dcss-chaos-{title_id:016x}-{content_type}".encode()).digest()[:16]
    enc_sec_key = aes_ecb_enc(sec_key, kaek)

    hdr = bytearray(0xC00)
    # 0x000..0x200: RSA signatures (zeroed for homebrew/emulator XCI)
    hdr[0x200:0x204] = b"NCA3"
    hdr[0x204] = dist_type      # 1 = Gamecard
    hdr[0x205] = content_type   # 0 = Program, 1 = Meta, 2 = Control
    hdr[0x206] = 0              # key_generation_old (0 -> master_key_00)
    hdr[0x207] = 0              # kaek_index (0 = Application)
    struct.pack_into("<Q", hdr, 0x210, title_id)
    struct.pack_into("<I", hdr, 0x21C, 0x05040000)  # sdk_addon_version (5.4.0.0)
    hdr[0x220] = 0              # key_generation
    # Populate all 4 key area slots (matches retail Switch NCAs)
    hdr[0x300:0x310] = enc_sec_key
    hdr[0x310:0x320] = enc_sec_key
    hdr[0x320:0x330] = enc_sec_key
    hdr[0x330:0x340] = enc_sec_key

    cur_off = 0xC00
    enc_sections = bytearray()
    for idx, (fsh, plain) in enumerate(sections):
        assert len(fsh) == 0x200
        assert len(plain) % 0x200 == 0
        aligned_off = align_up(cur_off, sec_align)
        if aligned_off > cur_off:
            enc_sections += b"\x00" * (aligned_off - cur_off)
            cur_off = aligned_off
        padded_len = align_up(len(plain), sec_align)
        if padded_len > len(plain):
            plain = plain + b"\x00" * (padded_len - len(plain))
        s_start = cur_off // 0x200
        s_end = (cur_off + len(plain)) // 0x200
        struct.pack_into("<IIII", hdr, 0x240 + idx * 16, s_start, s_end, 1, 0)
        hdr[0x280 + idx * 0x20 : 0x2A0 + idx * 0x20] = hashlib.sha256(fsh).digest()
        hdr[0x400 + idx * 0x200 : 0x600 + idx * 0x200] = fsh
        ctr_upper = struct.unpack_from("<Q", fsh, 0x140)[0]
        enc_sections += aes_ctr_crypt(plain, sec_key, ctr_upper, cur_off)
        cur_off += len(plain)

    struct.pack_into("<Q", hdr, 0x208, cur_off)
    enc_hdr = nca_xts_crypt(bytes(hdr), keys["header_key"], encrypt=True)
    nca_bytes = enc_hdr + bytes(enc_sections)
    nca_sha = hashlib.sha256(nca_bytes).digest()
    return nca_bytes, nca_sha, nca_sha[:16]


def build_application_cnmt(
    title_id: int,
    title_version: int,
    records: list[tuple[bytes, bytes, int, int]],
) -> bytes:
    """Build Switch Application PackagedContentMeta (.cnmt).
    records: list of (sha256_32, content_id_16, size_bytes, content_type_u8)
      content_type: 1 = Program, 3 = Control
    """
    hdr = struct.pack(
        "<QIBBHHHBBBBII",
        title_id,           # 0x00: TitleId
        title_version,      # 0x08: Version
        0x80,               # 0x0C: Type = Application (0x80)
        0,                  # 0x0D: Reserved
        0x10,               # 0x0E: ExtendedHeaderSize (16 bytes for Application)
        len(records),       # 0x10: ContentCount
        0,                  # 0x12: ContentMetaCount
        0,                  # 0x14: Attributes
        0,                  # 0x15: StorageId
        0,                  # 0x16: ContentInstallType
        0,                  # 0x17: Reserved
        0,                  # 0x18: RequiredDownloadSystemVersion
        0,                  # 0x1C: Reserved
    )
    assert len(hdr) == 0x20
    # ApplicationExtendedHeader (0x10 bytes): PatchId (tid | 0x800), RequiredSystemVersion (0)
    ext_hdr = struct.pack("<QII", title_id | 0x800, 0, 0)
    body = bytearray()
    for sha, cid, sz, ctype in records:
        assert len(sha) == 32 and len(cid) == 16
        body += sha
        body += cid
        body += sz.to_bytes(6, "little")
        body += struct.pack("<BB", ctype, 0)  # ContentType, IdOffset
    digest = b"\x00" * 0x20  # 32-byte trailing digest
    return hdr + ext_hdr + bytes(body) + digest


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


def write_xci(out_xci: str, secure_ncas: list[tuple[str, bytes]], title_id: int = TITLE_ID) -> None:
    empty_hfs0 = struct.pack("<4sIII", b"HFS0", 0, 0x1F0, 0) + b"\x00" * 0x1F0
    empty_sha = hashlib.sha256(empty_hfs0).digest()

    sec_meta = []
    for name, data in secure_ncas:
        hsz = min(0x200, len(data))
        sec_meta.append((name, len(data), hsz, hashlib.sha256(data[:hsz]).digest()))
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

    # Cartridge size code: 0xF8 = 2GB, 0xF0 = 4GB (hactool recognizes 0xF8/0xF0, not 0xFA)
    cart_size_byte = 0xF8 if total_sz <= (2 << 30) else 0xF0

    xci_hdr = bytearray(0x200)
    xci_hdr[0x100:0x104] = b"HEAD"
    struct.pack_into("<I", xci_hdr, 0x104, sec_file_off // 0x200)
    struct.pack_into("<I", xci_hdr, 0x108, 0xFFFFFFFF)  # backup_area_start
    xci_hdr[0x10C] = 0x00  # title_kek_index
    xci_hdr[0x10D] = cart_size_byte
    xci_hdr[0x10E] = 0x00  # header_version
    xci_hdr[0x10F] = 0x00  # flags
    struct.pack_into("<Q", xci_hdr, 0x110, title_id)
    struct.pack_into("<I", xci_hdr, 0x118, (total_sz // 0x200) - 1)  # valid_data_end_page
    struct.pack_into("<QQ", xci_hdr, 0x130, 0xF000, len(root_hdr))   # hfs0_offset, hfs0_header_size
    xci_hdr[0x140:0x160] = hashlib.sha256(root_hdr).digest()
    struct.pack_into("<I", xci_hdr, 0x180, 1)                       # sel_sec = T1
    struct.pack_into("<I", xci_hdr, 0x184, 2)                       # sel_t1_key = 2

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


def build_application_npdm_json(title_id: int) -> dict:
    syscalls = {f"svc{i:02x}": f"0x{i:02x}" for i in range(0x80)}
    return {
        "name": "Application",
        "title_id": f"0x{title_id:016x}",
        "title_id_range_min": f"0x{title_id:016x}",
        "title_id_range_max": f"0x{title_id:016x}",
        "program_id": f"0x{title_id:016x}",
        "program_id_range_min": f"0x{title_id:016x}",
        "program_id_range_max": f"0x{title_id:016x}",
        "main_thread_stack_size": "0x00100000",
        "main_thread_priority": 44,
        "default_cpu_id": 0,
        "process_category": 0,
        "is_retail": True,
        "pool_partition": 0,
        "is_64_bit": True,
        "address_space_type": 3,
        "filesystem_access": {
            "permissions": "0xffffffffffffffff"
        },
        "service_access": ["*"],
        "service_host": [],
        "kernel_capabilities": [
            {
                "type": "kernel_flags",
                "value": {
                    "highest_thread_priority": 59,
                    "lowest_thread_priority": 28,
                    "lowest_cpu_id": 0,
                    "highest_cpu_id": 2,
                },
            },
            {
                "type": "syscalls",
                "value": syscalls,
            },
            {
                "type": "min_kernel_version",
                "value": "0x0030",
            },
            {
                "type": "handle_table_size",
                "value": 512,
            },
            {
                "type": "application_type",
                "value": 1,
            },
            {
                "type": "debug_flags",
                "value": {
                    "allow_debug": True,
                    "force_debug": False,
                    "force_debug_prod": False,
                },
            },
        ],
    }


def patch_nacp_metadata(nacp_path: str, title_id: int) -> bytes:
    data = bytearray(open(nacp_path, "rb").read())
    assert len(data) == 0x4000, f"Unexpected NACP size: {len(data)}"
    # Set PresenceGroupId (0x3038), SaveDataOwnerId (0x3078),
    # UserAccountSaveDataSize (0x3080 = 64 MiB), JournalSize (0x3088 = 64 MiB),
    # AddOnContentBaseId (0x3070 = tid + 0x1000), StartupUserAccount (0x3025 = 0 / None)
    data[0x3025] = 0
    struct.pack_into("<Q", data, 0x3038, title_id)
    struct.pack_into("<Q", data, 0x3070, title_id + 0x1000)
    struct.pack_into("<Q", data, 0x3078, title_id)
    struct.pack_into("<Q", data, 0x3080, 64 * 1024 * 1024)
    struct.pack_into("<Q", data, 0x3088, 64 * 1024 * 1024)
    return bytes(data)


def main() -> None:
    ap = argparse.ArgumentParser(description="Package Switch ELF + RomFS directly into a Switch .xci")
    ap.add_argument("--elf", required=True)
    ap.add_argument("--romfs-dir", required=True)
    ap.add_argument("--icon", required=False)
    ap.add_argument("--title", default="Tales of Maj'Eyal")
    ap.add_argument("--title-id", default=f"0x{TITLE_ID:016x}")
    ap.add_argument("--author", default="ToME4 Switch")
    ap.add_argument("--version", required=True)
    ap.add_argument("--dkp-bin", required=True)
    ap.add_argument("--keys", default="/home/chih/.switch/prod.keys")
    ap.add_argument("--out", required=True)
    args = ap.parse_args()

    title_id = int(args.title_id, 0)
    title_id_hex = f"{title_id:016x}"
    keys = load_prod_keys(args.keys)
    assert "header_key" in keys and "key_area_key_application_00" in keys, "Missing required Switch keys"

    elf2nso = os.path.join(args.dkp_bin, "elf2nso")
    npdmtool = os.path.join(args.dkp_bin, "npdmtool")
    build_romfs = os.path.join(args.dkp_bin, "build_romfs")
    nacptool = os.path.join(args.dkp_bin, "nacptool")
    hactool = os.path.join(args.dkp_bin, "hactool")

    with tempfile.TemporaryDirectory(prefix="dcss_xci_") as tmp:
        main_nso = os.path.join(tmp, "main")
        npdm_json = os.path.join(tmp, "application.json")
        main_npdm = os.path.join(tmp, "main.npdm")
        prog_romfs = os.path.join(tmp, "romfs.bin")
        ctrl_dir = os.path.join(tmp, "ctrl_romfs")
        ctrl_nacp = os.path.join(ctrl_dir, "control.nacp")
        ctrl_romfs = os.path.join(tmp, "control_romfs.bin")
        os.makedirs(ctrl_dir, exist_ok=True)

        print("  [1/5] Converting ELF -> main NSO0 + main.npdm...")
        subprocess.run([elf2nso, args.elf, main_nso], check=True)
        with open(npdm_json, "w", encoding="utf-8") as f:
            json.dump(build_application_npdm_json(title_id), f, indent=2)
        subprocess.run([npdmtool, npdm_json, main_npdm], check=True)

        print("  [2/5] Building Program RomFS & Control RomFS...")
        subprocess.run([build_romfs, args.romfs_dir, prog_romfs], check=True)
        subprocess.run([nacptool, "--create", args.title, args.author, args.version, ctrl_nacp], check=True)
        patched_nacp = patch_nacp_metadata(ctrl_nacp, title_id)
        with open(ctrl_nacp, "wb") as f:
            f.write(patched_nacp)
        if args.icon and os.path.exists(args.icon):
            shutil.copyfile(args.icon, os.path.join(ctrl_dir, "icon_AmericanEnglish.dat"))
        subprocess.run([build_romfs, ctrl_dir, ctrl_romfs], check=True)

        print("  [3/5] Packing Program, Control, and Meta NCAs...")
        exefs_files = [
            ("main", open(main_nso, "rb").read()),
            ("main.npdm", open(main_npdm, "rb").read()),
        ]
        prog_sec0 = build_pfs0_section(
            exefs_files, blk_sz=0x8000, pfs0_align=0x4000, sec_align=0x4000, ctr_upper=1 << 32
        )
        prog_sec1 = build_ivfc_romfs_section(open(prog_romfs, "rb").read(), blk_log2=14, ctr_upper=2 << 32)
        prog_nca, prog_sha, prog_id = build_nca3(
            title_id, 0, [prog_sec0, prog_sec1], keys, dist_type=1, sec_align=0x4000
        )

        ctrl_sec0 = build_ivfc_romfs_section(open(ctrl_romfs, "rb").read(), blk_log2=14, ctr_upper=0)
        ctrl_nca, ctrl_sha, ctrl_id = build_nca3(title_id, 2, [ctrl_sec0], keys, dist_type=1)

        cnmt_bytes = build_application_cnmt(
            title_id,
            0,
            [
                (prog_sha, prog_id, len(prog_nca), 1),  # 1 = Program
                (ctrl_sha, ctrl_id, len(ctrl_nca), 3),  # 3 = Control
            ],
        )
        cnmt_name = f"Application_{title_id_hex}.cnmt"
        meta_sec0 = build_pfs0_section(
            [(cnmt_name, cnmt_bytes)], blk_sz=0x1000, pfs0_align=0x20, sec_align=0x200, ctr_upper=0
        )
        meta_nca, meta_sha, meta_id = build_nca3(title_id, 1, [meta_sec0], keys, dist_type=1)

        print("  [4/5] Writing Nintendo Switch .xci...")
        secure_ncas = [
            (f"{prog_id.hex()}.nca", prog_nca),
            (f"{ctrl_id.hex()}.nca", ctrl_nca),
            (f"{meta_id.hex()}.cnmt.nca", meta_nca),
        ]
        write_xci(args.out, secure_ncas, title_id=title_id)

        print("  [5/5] Verifying .xci & all 3 NCAs with hactool...")
        min_keys = os.path.join(tmp, "min.keys")
        with open(min_keys, "w", encoding="utf-8") as kf:
            for kname in ("header_key", "key_area_key_application_00", "master_key_00", "xci_header_key"):
                if kname in keys:
                    kf.write(f"{kname} = {keys[kname].hex()}\n")
        res = subprocess.run(
            [hactool, "-k", min_keys, "-t", "xci", args.out],
            capture_output=True,
            text=True,
        )
        if res.returncode != 0:
            print(res.stdout)
            print(res.stderr)
            raise RuntimeError(f"hactool XCI verification failed (rc={res.returncode})")
        for line in res.stdout.splitlines():
            if any(k in line for k in ("Magic:", "Cartridge", "Secure", ".nca", "Header")):
                print("   ", line)
        # Also verify each NCA decrypts & passes SHA-256 / IVFC hash validation
        for nca_name, nca_data in secure_ncas:
            nca_tmp = os.path.join(tmp, nca_name)
            with open(nca_tmp, "wb") as nf:
                nf.write(nca_data)
            nres = subprocess.run(
                [hactool, "-k", min_keys, "-t", "nca", "--verify", nca_tmp],
                capture_output=True,
                text=True,
            )
            if nres.returncode != 0:
                print(nres.stdout)
                print(nres.stderr)
                raise RuntimeError(f"hactool NCA verification failed for {nca_name}")
            # Verify all data/hash checks passed (ignore RSA signature FAIL on unsigned homebrew)
            bad_lines = [
                ln for ln in nres.stdout.splitlines()
                if "(FAIL)" in ln and "Signature" not in ln
            ]
            if bad_lines:
                print("\n".join(bad_lines))
                raise RuntimeError(f"hactool hash verification failed for {nca_name}")
            good_count = sum(1 for ln in nres.stdout.splitlines() if "(GOOD)" in ln)
            print(f"    Verified NCA: {nca_name} ({len(nca_data):,} bytes, {good_count} hash checks GOOD)")

    sz_mb = os.path.getsize(args.out) / (1024 * 1024)
    print(f"Built & verified Switch XCI: {args.out} ({sz_mb:.2f} MiB)")


if __name__ == "__main__":
    main()
