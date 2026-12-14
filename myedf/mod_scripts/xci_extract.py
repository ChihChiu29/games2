#!/usr/bin/env python3
"""Extract ExeFS (and decompress main NSO) from Switch XCI Program NCAs."""
import os
import struct
import sys
import lz4.block
from cryptography.hazmat.primitives.ciphers import Cipher, algorithms, modes


def load_keys(path="/home/chih/.local/share/eden/keys/prod.keys"):
    keys = {}
    with open(path) as f:
        for line in f:
            line = line.strip()
            if "=" in line and not line.startswith("#"):
                k, v = line.split("=", 1)
                keys[k.strip()] = bytes.fromhex(v.strip())
    return keys


def xts_decrypt(key32, data, sector_start=0):
    out = bytearray()
    for i in range(0, len(data), 0x200):
        tweak = (sector_start + i // 0x200).to_bytes(16, "big")
        c = Cipher(algorithms.AES(key32), modes.XTS(tweak)).decryptor()
        out.extend(c.update(data[i:i + 0x200]) + c.finalize())
    return bytes(out)


def ctr_decrypt(key16, data, ctr_hi8, file_offset):
    # Switch NCA AES-CTR counter: 8-byte section ctr (big-endian) + 8-byte block offset (big-endian)
    block_off = file_offset >> 4
    rem = file_offset & 0xF
    iv = ctr_hi8 + block_off.to_bytes(8, "big")
    c = Cipher(algorithms.AES(key16), modes.CTR(iv)).decryptor()
    if rem:
        dec = c.update(b"\x00" * rem + data) + c.finalize()
        return dec[rem:]
    return c.update(data) + c.finalize()


def ecb_decrypt(key16, data):
    c = Cipher(algorithms.AES(key16), modes.ECB()).decryptor()
    return c.update(data) + c.finalize()


def find_secure_ncas(f):
    f.seek(0)
    hdr = f.read(0x200)
    hfs0_off = struct.unpack_from("<Q", hdr, 0x130)[0]
    f.seek(hfs0_off)
    h = f.read(0x1000)
    nfiles = struct.unpack_from("<I", h, 4)[0]
    str_sz = struct.unpack_from("<I", h, 8)[0]
    str_off = 0x10 + nfiles * 0x40
    sec_off = None
    for i in range(nfiles):
        off, sz, name_off = struct.unpack_from("<QQI", h, 0x10 + i * 0x40)
        name = h[str_off + name_off:].split(b"\x00", 1)[0].decode()
        if name == "secure":
            sec_off = hfs0_off + str_off + str_sz + off
    f.seek(sec_off)
    sh = f.read(0x8000)
    sn = struct.unpack_from("<I", sh, 4)[0]
    ssz = struct.unpack_from("<I", sh, 8)[0]
    sstr = 0x10 + sn * 0x40
    data_base = sec_off + sstr + ssz
    ncas = []
    for i in range(sn):
        off, sz, name_off = struct.unpack_from("<QQI", sh, 0x10 + i * 0x40)
        name = sh[sstr + name_off:].split(b"\x00", 1)[0].decode()
        if name.endswith(".nca"):
            ncas.append((name, data_base + off, sz))
    return ncas


def extract_exefs_from_nca(f, nca_off, keys, out_dir):
    f.seek(nca_off)
    dec = xts_decrypt(keys["header_key"], f.read(0xC00), 0)
    assert dec[0x200:0x204] == b"NCA3", f"Unexpected magic {dec[0x200:0x204]}"
    kgen = max(dec[0x206], dec[0x220])
    kaek_idx = dec[0x207]
    kaek_names = {0: "key_area_key_application", 1: "key_area_key_ocean", 2: "key_area_key_system"}
    kgen_idx = max(0, kgen - 1)
    kaek = keys[f"{kaek_names[kaek_idx]}_{kgen_idx:02x}"]
    enc_key_area = dec[0x300:0x340]
    key_area = ecb_decrypt(kaek, enc_key_area)
    aes_ctr_key = key_area[0x20:0x30]

    # Section 0 is ExeFS (PFS0) for Program NCAs
    for sec_i in range(4):
        s_start, s_end = struct.unpack_from("<II", dec, 0x240 + sec_i * 0x10)
        if s_start == 0 and s_end == 0:
            continue
        fs_hdr = dec[0x400 + sec_i * 0x200 : 0x400 + (sec_i + 1) * 0x200]
        fs_type = fs_hdr[2]       # 0=RomFS, 1=PFS0
        hash_type = fs_hdr[3]     # 2=SHA256 (PFS0)
        crypt_type = fs_hdr[4]    # 3=AES-CTR, 4=AES-CTR-BKTR
        if fs_type != 1:
            continue
        sec_off = s_start * 0x200
        sec_sz = (s_end - s_start) * 0x200
        # PFS0 superblock info at fs_hdr[0x08..]: hash_table_off, hash_table_sz, pfs0_off, pfs0_sz
        pfs0_rel, pfs0_sz = struct.unpack_from("<QQ", fs_hdr, 0x40)
        ctr_hi8 = fs_hdr[0x140:0x148][::-1]  # stored little-endian in fs_hdr!
        abs_pfs0 = sec_off + pfs0_rel
        f.seek(nca_off + abs_pfs0)
        raw_hdr = f.read(0x4000)
        pfs_hdr = ctr_decrypt(aes_ctr_key, raw_hdr, ctr_hi8, abs_pfs0) if crypt_type == 3 else raw_hdr
        if pfs_hdr[:4] != b"PFS0":
            print(f"  sec[{sec_i}] PFS0 magic mismatch: {pfs_hdr[:8]}")
            continue
        nfiles, str_sz = struct.unpack_from("<II", pfs_hdr, 4)
        str_off = 0x10 + nfiles * 0x18
        data_rel = str_off + str_sz
        os.makedirs(out_dir, exist_ok=True)
        print(f"  ExeFS (sec {sec_i}, {nfiles} files) -> {out_dir}")
        for i in range(nfiles):
            foff, fsz, noff = struct.unpack_from("<QQI", pfs_hdr, 0x10 + i * 0x18)
            fname = pfs_hdr[str_off + noff:].split(b"\x00", 1)[0].decode()
            f.seek(nca_off + abs_pfs0 + data_rel + foff)
            raw = f.read(fsz)
            out_data = ctr_decrypt(aes_ctr_key, raw, ctr_hi8, abs_pfs0 + data_rel + foff) if crypt_type == 3 else raw
            out_path = os.path.join(out_dir, fname)
            with open(out_path, "wb") as wf:
                wf.write(out_data)
            extra = ""
            if fname == "main" and out_data[:4] == b"NSO0":
                bid = out_data[0x40:0x60].hex().rstrip("0")
                extra = f" [NSO0 build_id={out_data[0x40:0x50].hex().upper()}]"
                decompress_nso(out_data, out_path + ".dec.bin")
            print(f"    {fname}: {fsz:,} bytes{extra}")


def decompress_nso(data, out_bin):
    flags = struct.unpack_from("<I", data, 0x0C)[0]
    segs = []
    for i, off in enumerate((0x10, 0x20, 0x30)):
        foff, moff, dsz = struct.unpack_from("<III", data, off)
        csz = struct.unpack_from("<I", data, 0x60 + i * 4)[0]
        compressed = bool(flags & (1 << i))
        raw = data[foff:foff + csz]
        seg = lz4.block.decompress(raw, uncompressed_size=dsz) if compressed else raw
        segs.append((moff, seg))
    total = max(m + len(s) for m, s in segs)
    img = bytearray(total)
    for m, s in segs:
        img[m:m + len(s)] = s
    with open(out_bin, "wb") as wf:
        wf.write(img)
    print(f"      -> decompressed {out_bin} ({len(img):,} bytes, .text=0x{segs[0][0]:x}..0x{segs[0][0]+len(segs[0][1]):x}, .rodata=0x{segs[1][0]:x}..0x{segs[1][0]+len(segs[1][1]):x}, .data=0x{segs[2][0]:x}..0x{segs[2][0]+len(segs[2][1]):x})")


def main():
    keys = load_keys()
    xci_path = sys.argv[1]
    target_nca = sys.argv[2]
    out_dir = sys.argv[3]
    with open(xci_path, "rb") as f:
        for name, off, sz in find_secure_ncas(f):
            if name == target_nca:
                print(f"Extracting {name} from {os.path.basename(xci_path)}...")
                extract_exefs_from_nca(f, off, keys, out_dir)
                return
    sys.exit(f"NCA {target_nca} not found in {xci_path}")


if __name__ == "__main__":
    main()
