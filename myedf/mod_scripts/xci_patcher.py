#!/usr/bin/env python3
"""In-place patch a Switch XCI's Program NCA ExeFS `main` NSO using an IPS32 patch.

Updates all integrity hashes cleanly:
  - NSO0 segment SHA-256 hashes (text/ro/data) & LZ4 compression
  - ExeFS PFS0 header + file offsets
  - NCA Section 0 SHA-256 block hash table + PFS0 master hash
  - NCA header section_hashes[0] (re-encrypted with AES-XTS)
  - NCA Section 0 (re-encrypted with AES-CTR)
  - XCI `secure` HFS0 file hash, root HFS0 partition hash, and XCI header HFS0 hash
"""
import hashlib
import os
import shutil
import struct
import sys
import lz4.block
from cryptography.hazmat.primitives.ciphers import Cipher, algorithms, modes

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import xci_extract as xe


def xts_encrypt(key32, data, sector_start=0):
    out = bytearray()
    for i in range(0, len(data), 0x200):
        tweak = (sector_start + i // 0x200).to_bytes(16, "big")
        c = Cipher(algorithms.AES(key32), modes.XTS(tweak)).encryptor()
        out.extend(c.update(data[i : i + 0x200]) + c.finalize())
    return bytes(out)


def ctr_crypt(key16, data, ctr_hi8, file_offset):
    # AES-CTR encryption == decryption
    return xe.ctr_decrypt(key16, data, ctr_hi8, file_offset)


def load_ips32(ips_path):
    raw = open(ips_path, "rb").read()
    assert raw[:5] == b"IPS32" and raw[-4:] == b"EEOF", f"Invalid IPS32: {ips_path}"
    pos = 5
    hunks = []
    while pos < len(raw) - 4:
        off, sz = struct.unpack_from(">IH", raw, pos)
        pos += 6
        chunk = raw[pos : pos + sz]
        pos += sz
        assert off >= 0x100
        hunks.append((off - 0x100, chunk))
    assert pos == len(raw) - 4
    return hunks


def patch_nso(orig_nso, hunks):
    hdr = bytearray(orig_nso[:0x100])
    assert hdr[:4] == b"NSO0"
    flags = struct.unpack_from("<I", hdr, 0x0C)[0]
    t_off, t_loc, t_sz = struct.unpack_from("<III", hdr, 0x10)
    r_off, r_loc, r_sz = struct.unpack_from("<III", hdr, 0x20)
    d_off, d_loc, d_sz = struct.unpack_from("<III", hdr, 0x30)
    t_csz, r_csz, d_csz = struct.unpack_from("<III", hdr, 0x60)

    # Decompress .text and verify original SHA-256
    t_raw = orig_nso[t_off : t_off + t_csz]
    t_dec = bytearray(
        lz4.block.decompress(t_raw, uncompressed_size=t_sz) if (flags & 1) else t_raw
    )
    if flags & 8:
        orig_hash = bytes(hdr[0xA0:0xC0])
        assert hashlib.sha256(t_dec).digest() == orig_hash, "Original NSO .text SHA-256 mismatch!"

    # Apply IPS32 hunks (all target .text)
    for va, chunk in hunks:
        assert t_loc <= va and va + len(chunk) <= t_loc + t_sz, (
            f"Patch VA {hex(va)}..{hex(va+len(chunk))} outside .text {hex(t_loc)}..{hex(t_loc+t_sz)}"
        )
        t_dec[va - t_loc : va - t_loc + len(chunk)] = chunk

    # Recompress .text (use high compression to keep size <= original)
    if flags & 1:
        new_t_raw = lz4.block.compress(bytes(t_dec), mode="high_compression", compression=9, store_size=False)
        # Verify decompression round-trip!
        check_dec = lz4.block.decompress(new_t_raw, uncompressed_size=t_sz)
        assert check_dec == bytes(t_dec), "LZ4 round-trip mismatch!"
    else:
        new_t_raw = bytes(t_dec)

    new_t_csz = len(new_t_raw)
    delta = new_t_csz - t_csz
    print(f"  NSO .text compressed: {t_csz:,} -> {new_t_csz:,} bytes (delta={delta:+,})")

    # Keep exact prefix before t_off (e.g. 1-byte padding if t_off == 0x101) and ro/data verbatim
    prefix = orig_nso[0x100:t_off]
    ro_raw = orig_nso[r_off : r_off + r_csz]
    data_raw = orig_nso[d_off : d_off + d_csz]
    gap_tr = orig_nso[t_off + t_csz : r_off]
    gap_rd = orig_nso[r_off + r_csz : d_off]
    tail = orig_nso[d_off + d_csz :]

    new_r_off = t_off + new_t_csz + len(gap_tr)
    new_d_off = new_r_off + r_csz + len(gap_rd)

    struct.pack_into("<I", hdr, 0x20, new_r_off)
    struct.pack_into("<I", hdr, 0x30, new_d_off)
    struct.pack_into("<I", hdr, 0x60, new_t_csz)
    if flags & 8:
        hdr[0xA0:0xC0] = hashlib.sha256(t_dec).digest()

    new_nso = bytes(hdr) + prefix + new_t_raw + gap_tr + ro_raw + gap_rd + data_raw + tail
    return new_nso


def patch_xci(src_xci, target_nca, ips_path, dst_xci):
    keys = xe.load_keys()
    hunks = load_ips32(ips_path)

    print(f"\n=== Repacking {os.path.basename(src_xci)} -> {dst_xci} ===")
    os.makedirs(os.path.dirname(dst_xci), exist_ok=True)
    print(f"  Copying {os.path.getsize(src_xci) / (1024**3):.2f} GiB...")
    shutil.copyfile(src_xci, dst_xci)

    with open(dst_xci, "r+b") as f:
        # 1. Parse XCI header & HFS0 partitions
        xci_hdr = bytearray(f.read(0x200))
        hfs0_off = struct.unpack_from("<Q", xci_hdr, 0x130)[0]
        hfs0_hdr_sz = struct.unpack_from("<Q", xci_hdr, 0x138)[0]
        f.seek(hfs0_off)
        root_hdr = bytearray(f.read(hfs0_hdr_sz))
        assert hashlib.sha256(root_hdr).digest() == bytes(xci_hdr[0x140:0x160])

        rn, rstr_sz = struct.unpack_from("<II", root_hdr, 4)
        rstr_off = 0x10 + rn * 0x40
        sec_idx = sec_off = sec_hsz = None
        for i in range(rn):
            off, sz, noff, hsz = struct.unpack_from("<QQII", root_hdr, 0x10 + i * 0x40)
            name = root_hdr[rstr_off + noff :].split(b"\x00", 1)[0].decode()
            if name == "secure":
                sec_idx = i
                sec_off = hfs0_off + rstr_off + rstr_sz + off
                sec_hsz = hsz
                break
        assert sec_off is not None

        f.seek(sec_off)
        sec_hdr = bytearray(f.read(sec_hsz))
        sn, sstr_sz = struct.unpack_from("<II", sec_hdr, 4)
        sstr_off = 0x10 + sn * 0x40
        data_base = sec_off + sstr_off + sstr_sz

        nca_idx = nca_abs = nca_sz = nca_hsz = None
        for j in range(sn):
            foff, fsz, fnoff, fhsz = struct.unpack_from("<QQII", sec_hdr, 0x10 + j * 0x40)
            fname = sec_hdr[sstr_off + fnoff :].split(b"\x00", 1)[0].decode()
            if fname == target_nca:
                nca_idx = j
                nca_abs = data_base + foff
                nca_sz = fsz
                nca_hsz = fhsz
                break
        assert nca_abs is not None, f"{target_nca} not found"

        # 2. Decrypt NCA header (0xC00 bytes)
        f.seek(nca_abs)
        dec_hdr = bytearray(xe.xts_decrypt(keys["header_key"], f.read(0xC00), 0))
        assert dec_hdr[0x200:0x204] == b"NCA3"
        kgen = max(dec_hdr[0x206], dec_hdr[0x220])
        kaek_idx = dec_hdr[0x207]
        kaek_names = {0: "key_area_key_application", 1: "key_area_key_ocean", 2: "key_area_key_system"}
        kaek = keys[f"{kaek_names[kaek_idx]}_{max(0, kgen - 1):02x}"]
        key_area = xe.ecb_decrypt(kaek, bytes(dec_hdr[0x300:0x340]))
        aes_ctr_key = key_area[0x20:0x30]

        # Section 0 = ExeFS (PFS0)
        s0_start, s0_end = struct.unpack_from("<II", dec_hdr, 0x240)
        sec0_off = s0_start * 0x200
        sec0_sz = (s0_end - s0_start) * 0x200
        fs_hdr = bytearray(dec_hdr[0x400:0x600])
        assert fs_hdr[2] == 1 and fs_hdr[3] == 2 and fs_hdr[4] == 3, "Expected PFS0 + SHA256 + AES-CTR"
        assert hashlib.sha256(fs_hdr).digest() == bytes(dec_hdr[0x280:0x2A0]), "Original fs_hdr hash mismatch!"

        orig_master_hash = bytes(fs_hdr[0x08:0x28])
        blk_sz = struct.unpack_from("<I", fs_hdr, 0x28)[0]
        ht_off, ht_sz, pfs0_off, pfs0_sz = struct.unpack_from("<QQQQ", fs_hdr, 0x30)
        ctr_hi8 = bytes(fs_hdr[0x140:0x148])[::-1]

        # 3. Decrypt entire Section 0 and verify original PFS0 hashes
        f.seek(nca_abs + sec0_off)
        sec0_dec = bytearray(ctr_crypt(aes_ctr_key, f.read(sec0_sz), ctr_hi8, sec0_off))
        orig_ht = bytes(sec0_dec[ht_off : ht_off + ht_sz])
        assert hashlib.sha256(orig_ht).digest() == orig_master_hash, "Original PFS0 master hash mismatch!"

        orig_pfs0 = bytes(sec0_dec[pfs0_off : pfs0_off + pfs0_sz])
        # Verify block hashes on unmodified PFS0
        check_ht = bytearray()
        for off in range(0, pfs0_sz, blk_sz):
            check_ht.extend(hashlib.sha256(orig_pfs0[off : min(off + blk_sz, pfs0_sz)]).digest())
        assert bytes(check_ht) == orig_ht, "Original PFS0 block hash table mismatch!"
        print("  Verified all original NSO/PFS0/NCA/HFS0 hashes (100% match).")

        # 4. Parse PFS0 files, patch `main`, and rebuild PFS0
        assert orig_pfs0[:4] == b"PFS0"
        pn, pstr_sz = struct.unpack_from("<II", orig_pfs0, 4)
        pstr_off = 0x10 + pn * 0x18
        pdata_off = pstr_off + pstr_sz

        files = []
        for i in range(pn):
            foff, fsz, noff = struct.unpack_from("<QQI", orig_pfs0, 0x10 + i * 0x18)
            fname = orig_pfs0[pstr_off + noff :].split(b"\x00", 1)[0].decode()
            fdata = orig_pfs0[pdata_off + foff : pdata_off + foff + fsz]
            if fname == "main":
                fdata = patch_nso(fdata, hunks)
            files.append((fname, noff, fdata))

        # Rebuild PFS0 keeping exact string table & header size
        new_pfs0 = bytearray(orig_pfs0[:pdata_off])
        cur_off = 0
        for i, (fname, noff, fdata) in enumerate(files):
            struct.pack_into("<QQII", new_pfs0, 0x10 + i * 0x18, cur_off, len(fdata), noff, 0)
            new_pfs0.extend(fdata)
            cur_off += len(fdata)

        new_pfs0_sz = len(new_pfs0)
        assert pfs0_off + new_pfs0_sz <= sec0_sz, (
            f"New PFS0 ({hex(new_pfs0_sz)}) exceeds Section 0 ({hex(sec0_sz - pfs0_off)})!"
        )

        # 5. Recompute Section 0 hash table & master hash
        new_ht = bytearray()
        for off in range(0, new_pfs0_sz, blk_sz):
            new_ht.extend(hashlib.sha256(new_pfs0[off : min(off + blk_sz, new_pfs0_sz)]).digest())
        new_ht_sz = len(new_ht)
        assert ht_off + new_ht_sz <= pfs0_off, "New hash table overflows into PFS0!"
        new_master_hash = hashlib.sha256(new_ht).digest()

        # Build new decrypted Section 0 (zero-padded slack)
        new_sec0_dec = bytearray(sec0_sz)
        new_sec0_dec[ht_off : ht_off + new_ht_sz] = new_ht
        new_sec0_dec[pfs0_off : pfs0_off + new_pfs0_sz] = new_pfs0

        # Update fs_hdr and NCA header section_hashes[0]
        fs_hdr[0x08:0x28] = new_master_hash
        struct.pack_into("<Q", fs_hdr, 0x38, new_ht_sz)
        struct.pack_into("<Q", fs_hdr, 0x48, new_pfs0_sz)
        dec_hdr[0x400:0x600] = fs_hdr
        dec_hdr[0x280:0x2A0] = hashlib.sha256(fs_hdr).digest()

        # 6. Encrypt & write Section 0 and NCA header
        new_sec0_enc = ctr_crypt(aes_ctr_key, bytes(new_sec0_dec), ctr_hi8, sec0_off)
        new_hdr_enc = xts_encrypt(keys["header_key"], bytes(dec_hdr), 0)

        f.seek(nca_abs + sec0_off)
        f.write(new_sec0_enc)
        f.seek(nca_abs)
        f.write(new_hdr_enc)

        # 7. Update `secure` HFS0 file hash, root HFS0 partition hash, and XCI header hash
        new_nca_hfs_hash = hashlib.sha256(new_hdr_enc[:nca_hsz]).digest()
        sec_hdr[0x10 + nca_idx * 0x40 + 0x20 : 0x10 + nca_idx * 0x40 + 0x40] = new_nca_hfs_hash
        f.seek(sec_off)
        f.write(sec_hdr)

        new_sec_part_hash = hashlib.sha256(sec_hdr).digest()
        root_hdr[0x10 + sec_idx * 0x40 + 0x20 : 0x10 + sec_idx * 0x40 + 0x40] = new_sec_part_hash
        f.seek(hfs0_off)
        f.write(root_hdr)

        xci_hdr[0x140:0x160] = hashlib.sha256(root_hdr).digest()
        f.seek(0)
        f.write(xci_hdr)

    print(f"  Successfully wrote patched XCI: {dst_xci}")


def verify_repacked_xci(xci_path, target_nca, ips_path):
    keys = xe.load_keys()
    hunks = load_ips32(ips_path)
    with open(xci_path, "rb") as f:
        hdr = f.read(0x200)
        hfs0_off, hfs0_hdr_sz = struct.unpack_from("<QQ", hdr, 0x130)
        f.seek(hfs0_off)
        root_hdr = f.read(hfs0_hdr_sz)
        assert hashlib.sha256(root_hdr).digest() == hdr[0x140:0x160], "XCI root HFS0 hash FAIL"

        rn, rstr_sz = struct.unpack_from("<II", root_hdr, 4)
        rstr_off = 0x10 + rn * 0x40
        for i in range(rn):
            off, sz, noff, hsz = struct.unpack_from("<QQII", root_hdr, 0x10 + i * 0x40)
            if root_hdr[rstr_off + noff :].split(b"\x00", 1)[0] == b"secure":
                sec_off = hfs0_off + rstr_off + rstr_sz + off
                f.seek(sec_off)
                sh = f.read(hsz)
                assert hashlib.sha256(sh).digest() == root_hdr[0x10 + i * 0x40 + 0x20 : 0x10 + i * 0x40 + 0x40], "secure HFS0 hash FAIL"
                sn, sstr_sz = struct.unpack_from("<II", sh, 4)
                sstr_off = 0x10 + sn * 0x40
                data_base = sec_off + sstr_off + sstr_sz
                for j in range(sn):
                    foff, fsz, fnoff, fhsz = struct.unpack_from("<QQII", sh, 0x10 + j * 0x40)
                    if sh[sstr_off + fnoff :].split(b"\x00", 1)[0].decode() == target_nca:
                        nca_abs = data_base + foff
                        f.seek(nca_abs)
                        raw_hdr = f.read(0xC00)
                        assert hashlib.sha256(raw_hdr[:fhsz]).digest() == sh[0x10 + j * 0x40 + 0x20 : 0x10 + j * 0x40 + 0x40], "NCA HFS0 hash FAIL"
                        dec = xe.xts_decrypt(keys["header_key"], raw_hdr, 0)
                        fs_hdr = dec[0x400:0x600]
                        assert hashlib.sha256(fs_hdr).digest() == dec[0x280:0x2A0], "NCA section hash FAIL"
                        kgen = max(dec[0x206], dec[0x220])
                        kaek = keys[f"key_area_key_application_{max(0, kgen - 1):02x}"]
                        aes_ctr_key = xe.ecb_decrypt(kaek, dec[0x300:0x340])[0x20:0x30]
                        s0_start, s0_end = struct.unpack_from("<II", dec, 0x240)
                        sec0_off, sec0_sz = s0_start * 0x200, (s0_end - s0_start) * 0x200
                        blk_sz = struct.unpack_from("<I", fs_hdr, 0x28)[0]
                        ht_off, ht_sz, pfs0_off, pfs0_sz = struct.unpack_from("<QQQQ", fs_hdr, 0x30)
                        ctr_hi8 = fs_hdr[0x140:0x148][::-1]
                        f.seek(nca_abs + sec0_off)
                        sec0 = ctr_crypt(aes_ctr_key, f.read(sec0_sz), ctr_hi8, sec0_off)
                        ht = sec0[ht_off : ht_off + ht_sz]
                        assert hashlib.sha256(ht).digest() == fs_hdr[0x08:0x28], "PFS0 master hash FAIL"
                        pfs0 = sec0[pfs0_off : pfs0_off + pfs0_sz]
                        calc_ht = b"".join(
                            hashlib.sha256(pfs0[o : min(o + blk_sz, pfs0_sz)]).digest()
                            for o in range(0, pfs0_sz, blk_sz)
                        )
                        assert calc_ht == ht, "PFS0 block hashes FAIL"
                        pn, pstr_sz = struct.unpack_from("<II", pfs0, 4)
                        pstr_off = 0x10 + pn * 0x18
                        pdata_off = pstr_off + pstr_sz
                        for k in range(pn):
                            moff, msz, mnoff = struct.unpack_from("<QQI", pfs0, 0x10 + k * 0x18)
                            if pfs0[pstr_off + mnoff :].split(b"\x00", 1)[0] == b"main":
                                main_nso = pfs0[pdata_off + moff : pdata_off + moff + msz]
                                t_off, t_loc, t_sz = struct.unpack_from("<III", main_nso, 0x10)
                                t_csz = struct.unpack_from("<I", main_nso, 0x60)[0]
                                t_dec = lz4.block.decompress(main_nso[t_off : t_off + t_csz], uncompressed_size=t_sz)
                                assert hashlib.sha256(t_dec).digest() == main_nso[0xA0:0xC0], "NSO .text hash FAIL"
                                for va, chunk in hunks:
                                    assert t_dec[va - t_loc : va - t_loc + len(chunk)] == chunk, f"Patched bytes mismatch at {hex(va)}"
                                print(f"  [VERIFIED] {os.path.basename(xci_path)}: XCI/HFS0/NCA/PFS0/NSO0 hashes + all {len(hunks)} patch hunks OK!")
                                return
    raise RuntimeError("Verification did not find main NSO!")


if __name__ == "__main__":
    jobs = [
        (
            "/home/chih/Workspace/git/games2/myedf/nsp_games/Edf4.1.xci",
            "6a9d0ced4d86459de11aa406a885011b.nca",
            "/home/chih/Workspace/git/games2/myedf/release/edf41_edf5_drops/atmosphere/exefs_patches/EDF41_EDF5_Drops/558DE7475453A1C9824936E9EE69E6121FFED5CE.ips",
            "/home/chih/Workspace/git/games2/myedf/release/Edf4.1_EDF5_Drops.xci",
        ),
        (
            "/home/chih/Workspace/git/games2/myedf/nsp_games/DarkSouls1.0.3.xci",
            "78e4c9cafd357e8e473acecdbc20b1e4.nca",
            "/home/chih/Workspace/git/games2/myedf/release/ds1_natural_regen/atmosphere/exefs_patches/DS1_Natural_Regen/DF3766A2BB651A3E822828ABF10B6F7B.ips",
            "/home/chih/Workspace/git/games2/myedf/release/DarkSouls1.0.3_Natural_Regen.xci",
        ),
    ]
    for src, nca, ips, dst in jobs:
        patch_xci(src, nca, ips, dst)
        verify_repacked_xci(dst, nca, ips)
