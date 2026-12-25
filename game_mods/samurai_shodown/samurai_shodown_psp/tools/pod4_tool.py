#!/usr/bin/env python3
"""
pod4_tool.py - Extract and repack Terminal Reality POD4 archives (SHOROM.POD)
from Samurai Shodown Anthology (PSP), supporting CDBC (comp=3) with CLZW (1)
and CHuffman (4) chunks, and uncompressed (comp=0) repacking.
"""

import os
import struct
import sys


def lzw_decompress_chunk(data, expected_len, max_dict=0x2000):
    entries = [bytes([i]) for i in range(256)]
    code_bits = 8
    pos = 0
    bit_pos = 0
    n = len(data)

    def read_bit():
        nonlocal pos, bit_pos
        if pos >= n:
            return -1
        b = (data[pos] >> bit_pos) & 1
        bit_pos += 1
        if bit_pos == 8:
            bit_pos = 0
            pos += 1
        return b

    def read_code():
        limit = len(entries) - 1
        mask = 1 << (code_bits - 1)
        val = 0
        bounded = True
        while mask:
            if bounded:
                if (limit & mask) == 0:
                    mask >>= 1
                    continue
                b = read_bit()
                if b < 0:
                    return -1
                if b:
                    val |= mask
                else:
                    bounded = False
            else:
                b = read_bit()
                if b < 0:
                    return -1
                if b:
                    val |= mask
            mask >>= 1
        return val

    out = bytearray()
    prev = -1
    while len(out) < expected_len:
        c = read_code()
        if c < 0:
            break
        s = entries[c]
        out.extend(s)
        if prev >= 0 and len(entries) < max_dict:
            if (len(entries) & (len(entries) - 1)) == 0:
                code_bits += 1
            entries.append(entries[prev] + s[:1])
        prev = c
    return bytes(out)


def huffman_decompress_chunk(data, expected_len):
    # Exact port of Terminal Reality CHuffmanDecompress (Vitter adaptive Huffman)
    # Each node i in 0..511 has: parent (u16), wflag (u32: weight*2 | is_internal), val (u16: sym or right_child)
    parent = [0] * 512
    wflag = [0] * 512
    val = [0] * 512
    nyt = 511

    def add_sym(sym):
        nonlocal nyt
        s2 = nyt
        if s2 == 0:
            return 0
        a0 = (s2 - 1) & 0xffff
        nyt = a0
        if a0 != 0:
            val[s2] = a0
            parent[a0] = s2
            wflag[s2] = 1  # internal node, weight 0
            s1 = a0
            nyt = (a0 - 1) & 0xffff
        else:
            s2 = 0
            s1 = 1
        val[s1] = sym & 0xff
        wflag[s1] = 0
        parent[nyt] = s2
        wflag[nyt] = 0
        val[nyt] = 0
        return s1

    def swap_same_weight_leaf(idx):
        w = wflag[idx]
        s1 = idx
        nxt = (idx + 1) & 0xffff
        if w == wflag[nxt]:
            cur = nxt
            while True:
                s1 = cur
                cur2 = (cur + 1) & 0xffff
                if w != wflag[cur2]:
                    break
                cur = cur2
        if s1 != idx:
            val[idx], val[s1] = val[s1], val[idx]
        return s1

    def slide_node(idx):
        # Swap node idx with target s0 (highest node with strictly smaller wflag if internal, else idx+1)
        t_par = parent[idx]
        t_wf = wflag[idx]
        t_val = val[idx]
        s0 = (idx + 1) & 0xffff
        if t_wf & 1:
            while True:
                cand = (s0 + 1) & 0xffff
                if wflag[cand] < t_wf:
                    s0 = cand
                else:
                    break
        # Swap node contents at idx and s0, preserving their parent links swapped back
        old_s0_par = parent[s0]
        old_s0_wf = wflag[s0]
        old_s0_val = val[s0]

        parent[idx] = t_par
        wflag[idx] = old_s0_wf
        val[idx] = old_s0_val

        parent[s0] = old_s0_par
        wflag[s0] = t_wf
        val[s0] = t_val

        # Update children's parent pointers for any internal node that moved
        if t_wf & 1:
            rc = t_val & 0xffff
            lc = (rc - 1) & 0xffff
            parent[rc] = s0
            parent[lc] = s0
        if old_s0_wf & 1:
            rc = old_s0_val & 0xffff
            lc = (rc - 1) & 0xffff
            parent[rc] = idx
            parent[lc] = idx
        return s0

    def update_tree(idx):
        if parent[idx] == ((idx + 1) & 0xffff):
            wflag[idx] += 2
            idx = parent[idx]
        else:
            idx = swap_same_weight_leaf(idx)

        while True:
            wflag[idx] += 2
            par = parent[idx]
            if par == 0:
                break
            while wflag[(idx + 1) & 0xffff] < wflag[idx]:
                idx = slide_node(idx)
            if wflag[idx] & 1:
                idx = par
            else:
                idx = parent[idx]

    pos = 0
    bit_pos = 0
    n = len(data)

    def read_bit():
        nonlocal pos, bit_pos
        if pos >= n:
            return -1
        b = (data[pos] >> bit_pos) & 1
        bit_pos += 1
        if bit_pos == 8:
            bit_pos = 0
            pos += 1
        return b

    out = bytearray()
    cur = 511
    while len(out) < expected_len:
        wf = wflag[cur]
        if wf & 1:
            b = read_bit()
            if b < 0:
                break
            cur = (val[cur] if b else (val[cur] - 1)) & 0xffff
            if cur == 0:
                break
        else:
            if wf == 0:
                sym = 0
                for bit_i in range(8):
                    b = read_bit()
                    if b < 0:
                        return bytes(out)
                    sym |= (b << bit_i)
                cur = add_sym(sym)
                if cur == 0:
                    break
            out.append(val[cur] & 0xff)
            update_tree(cur)
            cur = 511
    return bytes(out)


def rle_decompress_chunk(chunk, expected_len, elem_sz):
    """Terminal Reality CRLEDecompress (PackBits-style RLE with element size 1, 2, or 4)."""
    out = bytearray()
    p = 0
    n = len(chunk)
    while p < n and len(out) < expected_len:
        b = chunk[p]
        p += 1
        cnt = (b & 0x7f) + 1
        if b & 0x80:
            pat = chunk[p : p + elem_sz]
            p += elem_sz
            out.extend(pat * cnt)
        else:
            lit_len = cnt * elem_sz
            out.extend(chunk[p : p + lit_len])
            p += lit_len
    return bytes(out[:expected_len])


def decompress_pod4_dbc(raw, expected_total):
    out = bytearray()
    off = 0
    while off < len(raw) and len(out) < expected_total:
        ctype, csize, usize = struct.unpack_from("<3I", raw, off)
        off += 12
        chunk = raw[off:off + csize]
        off += csize
        if ctype == 0:
            out.extend(chunk[:usize])
        elif ctype == 1:
            out.extend(lzw_decompress_chunk(chunk, usize))
        elif ctype == 4:
            out.extend(huffman_decompress_chunk(chunk, usize))
        elif ctype == 5:
            out.extend(rle_decompress_chunk(chunk, usize, 1))
        elif ctype == 6:
            out.extend(rle_decompress_chunk(chunk, usize, 2))
        elif ctype == 7:
            out.extend(rle_decompress_chunk(chunk, usize, 4))
        else:
            raise ValueError(f"Unsupported POD4 DBC chunk codec {ctype}")
    return bytes(out)


def read_pod4_index(pod_path):
    with open(pod_path, "rb") as f:
        hdr = f.read(288)
        assert hdr[:4] == b"POD4", f"Not POD4: {hdr[:4]!r}"
        fcount, acount = struct.unpack_from("<II", hdr, 88)
        dirofs = struct.unpack_from("<I", hdr, 264)[0]
        f.seek(dirofs)
        entries = []
        raw_entries = [struct.unpack("<7I", f.read(28)) for _ in range(fcount)]
        str_base = dirofs + fcount * 28
        for name_ofs, csize, ofs, usize, clevel, ts, crc in raw_entries:
            f.seek(str_base + name_ofs)
            name = f.read(128).split(b"\x00", 1)[0].decode("ascii", "ignore")
            entries.append({
                "name": name, "name_ofs": name_ofs, "csize": csize, "ofs": ofs,
                "usize": usize, "clevel": clevel, "ts": ts, "crc": crc
            })
        return hdr, entries


def extract_file(pod_path, target_name, out_path):
    _, entries = read_pod4_index(pod_path)
    tl = target_name.lower().replace("/", "\\")
    for e in entries:
        if e["name"].lower() == tl:
            with open(pod_path, "rb") as f:
                f.seek(e["ofs"])
                raw = f.read(e["csize"])
            if e["clevel"] == 0:
                dec = raw
            elif e["clevel"] == 3:
                dec = decompress_pod4_dbc(raw, e["usize"])
            else:
                raise ValueError(f"Unsupported POD4 compression level {e['clevel']}")
            assert len(dec) == e["usize"], f"Size mismatch: {len(dec)} != {e['usize']}"
            os.makedirs(os.path.dirname(os.path.abspath(out_path)), exist_ok=True)
            with open(out_path, "wb") as out:
                out.write(dec)
            print(f"Extracted {e['name']} ({len(dec)} bytes) -> {out_path}")
            return dec
    raise FileNotFoundError(f"{target_name} not found in {pod_path}")


if __name__ == "__main__":
    if len(sys.argv) == 4 and sys.argv[1] == "extract":
        extract_file(sys.argv[2], sys.argv[3], os.path.basename(sys.argv[3].replace("\\", "/")))
    elif len(sys.argv) == 5 and sys.argv[1] == "extract":
        extract_file(sys.argv[2], sys.argv[3], sys.argv[4])
    else:
        print("Usage: pod4_tool.py extract <pod> <internal_path> [out_path]")
