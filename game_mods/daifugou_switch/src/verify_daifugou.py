#!/usr/bin/env python3
"""Independent adversarial static & concrete verifier for patched Daifugou Switch NSP."""

from __future__ import annotations

import argparse
import hashlib
import re
import struct
import sys
from pathlib import Path

import lz4.block
from capstone import CS_ARCH_ARM64, CS_MODE_ARM, Cs

sys.path.insert(0, str(Path(__file__).resolve().parent))
import patch_daifugou as pd


# ---- Minimal exact ARM64 simulator for concrete verification of sub_10f1ac8 + cave ----

class Arm64Sim:
    """Executes the subset of ARM64 instructions present in sub_10f1ac8 (0x10f1af8..0x10f1b68) + cave."""

    def __init__(self, text: bytes):
        self.text = text
        self.md = Cs(CS_ARCH_ARM64, CS_MODE_ARM)
        self.regs = [0] * 31  # x0..x30
        self.mem: dict[int, bytearray] = {}
        self.nzcv = (0, 0, 0, 0)  # N, Z, C, V

    def map_mem(self, base: int, size: int) -> bytearray:
        buf = bytearray(size)
        self.mem[base] = buf
        return buf

    def _locate(self, addr: int, size: int) -> tuple[bytearray, int]:
        for base, buf in self.mem.items():
            if base <= addr and addr + size <= base + len(buf):
                return buf, addr - base
        raise MemoryError(f"Unmapped memory access at 0x{addr:x} (size={size})")

    def read_u32(self, addr: int) -> int:
        buf, off = self._locate(addr, 4)
        return struct.unpack_from("<I", buf, off)[0]

    def read_s32(self, addr: int) -> int:
        buf, off = self._locate(addr, 4)
        return struct.unpack_from("<i", buf, off)[0]

    def read_u64(self, addr: int) -> int:
        buf, off = self._locate(addr, 8)
        return struct.unpack_from("<Q", buf, off)[0]

    def write_u32(self, addr: int, val: int) -> None:
        buf, off = self._locate(addr, 4)
        struct.pack_into("<I", buf, off, val & 0xFFFFFFFF)

    def get_reg(self, name: str) -> int:
        if name in ("xzr", "wzr"):
            return 0
        idx = int(name[1:])
        val = self.regs[idx]
        return val & 0xFFFFFFFF if name.startswith("w") else val & 0xFFFFFFFFFFFFFFFF

    def set_reg(self, name: str, val: int) -> None:
        if name in ("xzr", "wzr"):
            return
        idx = int(name[1:])
        if name.startswith("w"):
            self.regs[idx] = val & 0xFFFFFFFF  # 32-bit write zero-extends
        else:
            self.regs[idx] = val & 0xFFFFFFFFFFFFFFFF

    def _set_sub_flags(self, a: int, b: int, bits: int) -> None:
        mask = (1 << bits) - 1
        a &= mask
        b &= mask
        res = (a - b) & mask
        n = (res >> (bits - 1)) & 1
        z = 1 if res == 0 else 0
        c = 1 if a >= b else 0  # ARM64 borrow-free carry
        sa = a >> (bits - 1)
        sb = b >> (bits - 1)
        sr = res >> (bits - 1)
        v = 1 if (sa != sb and sr != sa) else 0
        self.nzcv = (n, z, c, v)

    def _cond(self, cc: str) -> bool:
        n, z, c, v = self.nzcv
        return {
            "eq": z == 1,
            "ne": z == 0,
            "hs": c == 1,
            "cs": c == 1,
            "lo": c == 0,
            "cc": c == 0,
            "hi": c == 1 and z == 0,
            "ls": c == 0 or z == 1,
            "ge": n == v,
            "lt": n != v,
            "gt": z == 0 and n == v,
            "le": z == 1 or n != v,
        }[cc]

    def _parse_imm(self, s: str) -> int:
        return int(s.lstrip("#"), 0)

    def run(self, start_pc: int, stop_pc: int, max_steps: int = 5000) -> int:
        pc = start_pc
        steps = 0
        while pc != stop_pc:
            steps += 1
            if steps > max_steps:
                raise RuntimeError(f"Execution exceeded {max_steps} steps at 0x{pc:x}")
            ins = next(self.md.disasm(self.text[pc : pc + 4], pc))
            mn = ins.mnemonic
            ops = [p.strip() for p in ins.op_str.split(",")] if ins.op_str else []
            next_pc = pc + 4

            if mn == "b":
                next_pc = self._parse_imm(ops[0])
            elif mn.startswith("b."):
                if self._cond(mn[2:]):
                    next_pc = self._parse_imm(ops[0])
            elif mn == "cbz":
                if self.get_reg(ops[0]) == 0:
                    next_pc = self._parse_imm(ops[1])
            elif mn == "cbnz":
                if self.get_reg(ops[0]) != 0:
                    next_pc = self._parse_imm(ops[1])
            elif mn == "mov":
                if ops[1].startswith("#"):
                    self.set_reg(ops[0], self._parse_imm(ops[1]))
                else:
                    self.set_reg(ops[0], self.get_reg(ops[1]))
            elif mn == "add":
                b = self._parse_imm(ops[2]) if ops[2].startswith("#") else self.get_reg(ops[2])
                self.set_reg(ops[0], self.get_reg(ops[1]) + b)
            elif mn == "sub":
                b = self._parse_imm(ops[2]) if ops[2].startswith("#") else self.get_reg(ops[2])
                self.set_reg(ops[0], self.get_reg(ops[1]) - b)
            elif mn == "lsl":
                self.set_reg(ops[0], self.get_reg(ops[1]) << self._parse_imm(ops[2]))
            elif mn == "lsr":
                self.set_reg(ops[0], self.get_reg(ops[1]) >> self._parse_imm(ops[2]))
            elif mn == "madd":
                self.set_reg(
                    ops[0],
                    self.get_reg(ops[1]) * self.get_reg(ops[2]) + self.get_reg(ops[3]),
                )
            elif mn == "cmp":
                bits = 32 if ops[0].startswith("w") else 64
                a = self.get_reg(ops[0])
                b = self._parse_imm(ops[1]) if ops[1].startswith("#") else self.get_reg(ops[1])
                self._set_sub_flags(a, b, bits)
            elif mn == "csel":
                val = self.get_reg(ops[1]) if self._cond(ops[3]) else self.get_reg(ops[2])
                self.set_reg(ops[0], val)
            elif mn == "ldrsw":
                m = re.match(r"\[(\w+)(?:,\s*#([^]]+))?\]", ", ".join(ops[1:]))
                assert m, f"Unhandled ldrsw: {ins.op_str}"
                addr = self.get_reg(m.group(1)) + (int(m.group(2), 0) if m.group(2) else 0)
                self.set_reg(ops[0], self.read_s32(addr))
            elif mn == "ldr":
                rhs = ", ".join(ops[1:])
                m_post = re.match(r"\[(\w+)\],\s*#(.+)", rhs)
                m_imm = re.match(r"\[(\w+)(?:,\s*#([^]]+))?\]$", rhs)
                if m_post:
                    base_r = m_post.group(1)
                    addr = self.get_reg(base_r)
                    self.set_reg(ops[0], self.read_u32(addr) if ops[0].startswith("w") else self.read_u64(addr))
                    self.set_reg(base_r, addr + int(m_post.group(2), 0))
                elif m_imm:
                    addr = self.get_reg(m_imm.group(1)) + (int(m_imm.group(2), 0) if m_imm.group(2) else 0)
                    self.set_reg(ops[0], self.read_u32(addr) if ops[0].startswith("w") else self.read_u64(addr))
                else:
                    raise NotImplementedError(f"Unhandled ldr: {ins.op_str}")
            elif mn == "ldp":
                rhs = ", ".join(ops[2:])
                m_post = re.match(r"\[(\w+)\],\s*#(.+)", rhs)
                m_imm = re.match(r"\[(\w+)(?:,\s*#([^]]+))?\]$", rhs)
                if m_post:
                    base_r = m_post.group(1)
                    addr = self.get_reg(base_r)
                    self.set_reg(ops[0], self.read_u64(addr))
                    self.set_reg(ops[1], self.read_u64(addr + 8))
                    self.set_reg(base_r, addr + int(m_post.group(2), 0))
                elif m_imm:
                    addr = self.get_reg(m_imm.group(1)) + (int(m_imm.group(2), 0) if m_imm.group(2) else 0)
                    self.set_reg(ops[0], self.read_u64(addr))
                    self.set_reg(ops[1], self.read_u64(addr + 8))
                else:
                    raise NotImplementedError(f"Unhandled ldp: {ins.op_str}")
            elif mn == "str":
                rhs = ", ".join(ops[1:])
                m_imm = re.match(r"\[(\w+)(?:,\s*#([^]]+))?\]$", rhs)
                assert m_imm and ops[0].startswith("w"), f"Unhandled str: {ins.op_str}"
                addr = self.get_reg(m_imm.group(1)) + (int(m_imm.group(2), 0) if m_imm.group(2) else 0)
                self.write_u32(addr, self.get_reg(ops[0]))
            else:
                raise NotImplementedError(f"Unhandled insn @ 0x{pc:x}: {mn} {ins.op_str}")

            pc = next_pc
        return steps


def extract_main_sections(nsp_path: str, keys: dict[str, bytes]) -> tuple[bytes, bytes, bytes, dict]:
    """Read NSP, verify all container/NCA/CNMT/ExeFS/NSO0 hashes, return (text, ro, data, info)."""
    entries = pd.read_nsp_entries(nsp_path)
    items: dict[str, bytes] = {}
    with open(nsp_path, "rb") as f:
        for name, off, sz in entries:
            f.seek(off)
            items[name] = f.read(sz)

    # 1. Verify every NCA filename prefix == sha256(nca)[:16]
    nca_shas: dict[str, tuple[bytes, int]] = {}
    prog_name = None
    meta_name = None
    xml_name = None
    for name, blob in items.items():
        if name.endswith(".cnmt.nca"):
            sha = hashlib.sha256(blob).digest()
            assert sha[:16].hex() == name[:-9], f"Meta NCA hash mismatch for {name}"
            meta_name = name
            nca_shas[name[:-9]] = (sha, len(blob))
        elif name.endswith(".cnmt.xml"):
            xml_name = name
        elif name.endswith(".nca"):
            sha = hashlib.sha256(blob).digest()
            assert sha[:16].hex() == name[:-4], f"Content NCA hash mismatch for {name}"
            nca_shas[name[:-4]] = (sha, len(blob))
            hdr = pd.nca_xts_crypt(blob[:0xC00], keys["header_key"], encrypt=False)
            assert hdr[0x200:0x204] == b"NCA3"
            if hdr[0x205] == 0:
                prog_name = name

    assert prog_name and meta_name, "Missing Program or Meta NCA"

    # 2. Verify .cnmt.nca header, ExeFS hash table, and every .cnmt record
    meta_blob = items[meta_name]
    mhdr = pd.nca_xts_crypt(meta_blob[:0xC00], keys["header_key"], encrypt=False)
    mdk = pd.get_nca_section0_key(mhdr, keys)
    ms0_s, ms0_e = struct.unpack_from("<II", mhdr, 0x240)
    ms_off, ms_sz = ms0_s * 0x200, (ms0_e - ms0_s) * 0x200
    mfsh = mhdr[0x400:0x600]
    assert hashlib.sha256(mfsh).digest() == mhdr[0x280:0x2A0], "Meta NCA section_hashes[0] mismatch"
    mctr = struct.unpack_from("<Q", mfsh, 0x140)[0]
    mblk, _, mhoff, mhsz, mpoff, mpsz = struct.unpack_from("<IIQQQQ", mfsh, 0x28)
    mdec = pd.aes_ctr_crypt(meta_blob[ms_off : ms_off + ms_sz], mdk, mctr, ms_off)
    mht = mdec[mhoff : mhoff + mhsz]
    mpfs = mdec[mpoff : mpoff + mpsz]
    assert hashlib.sha256(mht).digest() == mfsh[0x08:0x28], "Meta MasterHash mismatch"
    assert pd.build_pfs0_hash_table(mpfs, mblk) == mht, "Meta PFS0 block hash mismatch"

    cnmt_files = pd.parse_pfs0(mpfs)
    cnmt_records = 0
    for fn, fc in cnmt_files:
        if fn.endswith(".cnmt"):
            ext_sz, cnt = struct.unpack_from("<HH", fc, 0x0E)
            pos = 0x20 + ext_sz
            for _ in range(cnt):
                rec_sha = fc[pos : pos + 32]
                rec_id = fc[pos + 32 : pos + 48].hex()
                rec_sz = int.from_bytes(fc[pos + 48 : pos + 54], "little")
                assert rec_id in nca_shas, f"CNMT references missing NCA {rec_id}"
                actual_sha, actual_sz = nca_shas[rec_id]
                assert actual_sha == rec_sha, f"CNMT SHA mismatch for {rec_id}"
                assert actual_sz == rec_sz, f"CNMT size mismatch for {rec_id}"
                cnmt_records += 1
                pos += 56
    assert cnmt_records == 4, f"Expected 4 CNMT records, got {cnmt_records}"

    # 3. Verify .cnmt.xml matches Program and Meta IDs/hashes
    if xml_name:
        assert xml_name == f"{meta_name[:-9]}.cnmt.xml", f"XML filename mismatch: {xml_name}"
        xml_txt = items[xml_name].decode("utf-8")
        assert f"<Id>{prog_name[:-4]}</Id>" in xml_txt
        assert f"<Hash>{nca_shas[prog_name[:-4]][0].hex()}</Hash>" in xml_txt
        assert f"<Id>{meta_name[:-9]}</Id>" in xml_txt
        assert f"<Hash>{nca_shas[meta_name[:-9]][0].hex()}</Hash>" in xml_txt

    # 4. Verify Program NCA Section 0 (ExeFS) hashes and extract main NSO0
    prog_blob = items[prog_name]
    phdr = pd.nca_xts_crypt(prog_blob[:0xC00], keys["header_key"], encrypt=False)
    pdk = pd.get_nca_section0_key(phdr, keys)
    ps0_s, ps0_e = struct.unpack_from("<II", phdr, 0x240)
    ps_off, ps_sz = ps0_s * 0x200, (ps0_e - ps0_s) * 0x200
    pfsh = phdr[0x400:0x600]
    assert hashlib.sha256(pfsh).digest() == phdr[0x280:0x2A0], "Program section_hashes[0] mismatch"
    pctr = struct.unpack_from("<Q", pfsh, 0x140)[0]
    pblk, _, phoff, phsz, ppoff, ppsz = struct.unpack_from("<IIQQQQ", pfsh, 0x28)
    pdec = pd.aes_ctr_crypt(prog_blob[ps_off : ps_off + ps_sz], pdk, pctr, ps_off)
    pht = pdec[phoff : phoff + phsz]
    ppfs = pdec[ppoff : ppoff + ppsz]
    assert hashlib.sha256(pht).digest() == pfsh[0x08:0x28], "Program ExeFS MasterHash mismatch"
    assert pd.build_pfs0_hash_table(ppfs, pblk) == pht, "Program ExeFS PFS0 block hashes mismatch"

    exefs = dict(pd.parse_pfs0(ppfs))
    nso = exefs["main"]
    assert nso[:4] == b"NSO0"
    flags = struct.unpack_from("<I", nso, 0x0C)[0]
    t_off, t_moff, t_dsz = struct.unpack_from("<III", nso, 0x10)
    r_off, r_moff, r_dsz = struct.unpack_from("<III", nso, 0x20)
    d_off, d_moff, d_dsz = struct.unpack_from("<III", nso, 0x30)
    t_csz, r_csz, d_csz = struct.unpack_from("<III", nso, 0x60)

    assert t_moff == 0 and t_dsz <= r_moff, f"NSO0 text overlaps rodata: {t_dsz:#x} > {r_moff:#x}"
    text = lz4.block.decompress(nso[t_off : t_off + t_csz], uncompressed_size=t_dsz) if (flags & 1) else nso[t_off : t_off + t_dsz]
    ro = lz4.block.decompress(nso[r_off : r_off + r_csz], uncompressed_size=r_dsz) if (flags & 2) else nso[r_off : r_off + r_dsz]
    data = lz4.block.decompress(nso[d_off : d_off + d_csz], uncompressed_size=d_dsz) if (flags & 4) else nso[d_off : d_off + d_dsz]

    if flags & 8:
        assert hashlib.sha256(text).digest() == nso[0xA0:0xC0], "NSO0 .text SHA-256 mismatch"
    if flags & 0x10:
        assert hashlib.sha256(ro).digest() == nso[0xC0:0xE0], "NSO0 .rodata SHA-256 mismatch"
    if flags & 0x20:
        assert hashlib.sha256(data).digest() == nso[0xE0:0x100], "NSO0 .data SHA-256 mismatch"

    info = {
        "prog_name": prog_name,
        "meta_name": meta_name,
        "xml_name": xml_name,
        "nso_size": len(nso),
        "text_dsz": t_dsz,
        "ro_moff": r_moff,
        "exefs_used": ppoff + ppsz,
        "exefs_cap": ps_sz,
    }
    return text, ro, data, info


def scan_branches_into_cave(text: bytes) -> list[tuple[int, str, int]]:
    """Scan original .text region for any direct branch targeting CAVE_VA..NEW_TEXT_SIZE."""
    hits = []
    for off in range(0, pd.ORIG_TEXT_SIZE, 4):
        w = struct.unpack_from("<I", text, off)[0]
        tgt = None
        kind = None
        op6 = w >> 26
        if op6 in (0x05, 0x25):  # B / BL
            imm = w & 0x03FFFFFF
            if imm & 0x02000000:
                imm -= 0x04000000
            tgt = off + (imm << 2)
            kind = "BL" if op6 == 0x25 else "B"
        elif (w & 0xFF000010) == 0x54000000:  # B.cond
            imm = (w >> 5) & 0x7FFFF
            if imm & 0x40000:
                imm -= 0x80000
            tgt = off + (imm << 2)
            kind = "B.cond"
        elif (w & 0x7E000000) == 0x34000000:  # CBZ / CBNZ
            imm = (w >> 5) & 0x7FFFF
            if imm & 0x40000:
                imm -= 0x80000
            tgt = off + (imm << 2)
            kind = "CBNZ" if (w & 0x01000000) else "CBZ"
        elif (w & 0x7E000000) == 0x36000000:  # TBZ / TBNZ
            imm = (w >> 5) & 0x3FFF
            if imm & 0x2000:
                imm -= 0x4000
            tgt = off + (imm << 2)
            kind = "TBNZ" if (w & 0x01000000) else "TBZ"
        if tgt is not None and pd.CAVE_VA <= tgt < pd.NEW_TEXT_SIZE:
            hits.append((off, kind, tgt))
    return hits


def run_concrete_tests(patched_text: bytes) -> None:
    """Concretely execute 0x010f1af8..0x010f1b68 + cave across comprehensive edge cases."""
    ENGINE_BASE = 0x10000000
    HAND_BASE = 0x20000000
    SENTINEL_OYA = 0x77777777

    def run_case(
        label: str,
        player_count: int,
        player_kinds: list[int],
        hands: list[list[int] | None],
        expect_turn: int,
        expect_initurn: int,
        expect_oya: int,
        raw_hand_ptrs: dict[int, tuple[int, int]] | None = None,
        start_pc: int = 0x010F1AF8,
    ) -> None:
        sim = Arm64Sim(patched_text)
        eng = sim.map_mem(ENGINE_BASE, 0x300)
        struct.pack_into("<i", eng, 0x2C, player_count)
        for i, k in enumerate(player_kinds[:5]):
            struct.pack_into("<i", eng, 0x30 + i * 4, k)
        struct.pack_into("<i", eng, 0x1A8, SENTINEL_OYA)
        struct.pack_into("<i", eng, 0x188, 0x55555555)
        struct.pack_into("<i", eng, 0xC0, 0x66666666)

        for i in range(5):
            if raw_hand_ptrs and i in raw_hand_ptrs:
                b_ptr, e_ptr = raw_hand_ptrs[i]
            elif i < len(hands) and hands[i] is not None:
                cards = hands[i]
                hb = HAND_BASE + i * 0x1000
                hmem = sim.map_mem(hb, max(4, len(cards) * 4))
                for idx, c in enumerate(cards):
                    struct.pack_into("<I", hmem, idx * 4, c)
                b_ptr, e_ptr = hb, hb + len(cards) * 4
            else:
                b_ptr, e_ptr = 0, 0
            struct.pack_into("<QQ", eng, 0xE0 + i * 0x18, b_ptr, e_ptr)

        # Initialize callee-saved registers with recognizable sentinels
        for r in range(19, 31):
            sim.regs[r] = 0xDEADBEEF00000000 | r
        sim.regs[19] = ENGINE_BASE

        steps = sim.run(start_pc, 0x010F1B68)

        # Verify callee-saved registers untouched
        assert sim.regs[19] == ENGINE_BASE, f"{label}: x19 clobbered!"
        for r in range(20, 31):
            assert sim.regs[r] == (0xDEADBEEF00000000 | r), f"{label}: x{r} clobbered!"

        got_turn = struct.unpack_from("<i", eng, 0x188)[0]
        got_initurn = struct.unpack_from("<i", eng, 0xC0)[0]
        got_oya = struct.unpack_from("<i", eng, 0x1A8)[0]

        assert got_turn == expect_turn, f"{label}: m_nTurn got {got_turn}, expected {expect_turn}"
        assert got_initurn == expect_initurn, f"{label}: m_nIniTurn got {got_initurn}, expected {expect_initurn}"
        assert got_oya == expect_oya, f"{label}: m_nOya got {got_oya:#x}, expected {expect_oya:#x}"

    # 1. 4-player Round 1 (all HEIMIN=2): Spade 3 in each seat (start/mid/end of hand)
    base_cards = [0x11, 0x22, 0x43, 0x84, 0x1D, 0x2D, 0x0F]
    for holder in range(4):
        for pos_name, pos in [("first", 0), ("mid", 3), ("last", len(base_cards))]:
            hands = [list(base_cards) for _ in range(4)]
            hands[holder].insert(pos, 0x81)
            run_case(
                f"4P_R1_holder={holder}_{pos_name}",
                4,
                [2, 2, 2, 2],
                hands,
                expect_turn=holder,
                expect_initurn=holder,
                expect_oya=holder,
            )

    # 2. 5-player Round 1 (all HEIMIN=2): Spade 3 in each seat 0..4
    for holder in range(5):
        hands = [list(base_cards) for _ in range(5)]
        hands[holder].insert(2, 0x81)
        run_case(
            f"5P_R1_holder={holder}",
            5,
            [2, 2, 2, 2, 2],
            hands,
            expect_turn=holder,
            expect_initurn=holder,
            expect_oya=holder,
        )

    # 3. Round 2+ (DAIHINMIN=4 exists): MUST NOT enter cave; Daihinmin sets m_nIniTurn, m_nTurn=-1
    for daihinmin in range(4):
        kinds = [2, 2, 2, 2]
        kinds[daihinmin] = 4
        hands = [list(base_cards) for _ in range(4)]
        hands[(daihinmin + 1) % 4].append(0x81)  # someone else holds Spade 3
        run_case(
            f"4P_R2_daihinmin={daihinmin}",
            4,
            kinds,
            hands,
            expect_turn=-1,
            expect_initurn=daihinmin,
            expect_oya=SENTINEL_OYA,
        )
    for daihinmin in range(5):
        kinds = [0, 1, 2, 3, 2]
        kinds[daihinmin] = 4
        hands = [list(base_cards) for _ in range(5)]
        hands[(daihinmin + 2) % 5].append(0x81)
        run_case(
            f"5P_R2_daihinmin={daihinmin}",
            5,
            kinds,
            hands,
            expect_turn=-1,
            expect_initurn=daihinmin,
            expect_oya=SENTINEL_OYA,
        )

    # 4. Adversarial edge cases: missing Spade 3, empty hands, null pointers, bad counts
    run_case("missing_spade3_4P", 4, [2, 2, 2, 2], [list(base_cards)] * 4, 0, 0, 0)
    run_case("empty_hands_4P", 4, [2, 2, 2, 2], [[], [], [], []], 0, 0, 0)
    run_case("null_begin_nonzero_end", 4, [2, 2, 2, 2], [[], [], [], []], 0, 0, 0, raw_hand_ptrs={3: (0, 0x100)})
    run_case("null_p3_valid_p2_spade3", 4, [2, 2, 2, 2], [[], [], [0x11, 0x81], []], 2, 2, 2, raw_hand_ptrs={3: (0, 0x100)})
    run_case("count_0", 0, [2, 2, 2, 2], [list(base_cards)] * 4, 0, 0, 0)
    run_case("count_1", 1, [2], [[0x81]], 0, 0, 0)
    run_case("count_6_overflow_guard", 6, [2, 2, 2, 2, 2], [list(base_cards)] * 5, 0, 0, 0)
    run_case("count_neg1_guard", -1, [2, 2, 2, 2], [list(base_cards)] * 4, 0, 0, 0, start_pc=pd.HOOK_VA)

    print("[+] All 34 concrete ARM64 execution tests PASSED (4P/5P R1, R2+ Daihinmin, edge cases, callee-saved regs).")


def main() -> None:
    ap = argparse.ArgumentParser(description="Verify patched Daifugou Switch NSP")
    ap.add_argument("--orig", required=True, help="Original .nsp path")
    ap.add_argument("--patched", required=True, help="Patched .nsp path")
    ap.add_argument("--keys", default="/home/chih/.local/share/eden/keys/prod.keys")
    args = ap.parse_args()

    keys = pd.load_prod_keys(args.keys)

    print("[*] Verifying original NSP baseline...")
    orig_text, orig_ro, orig_data, orig_info = extract_main_sections(args.orig, keys)

    print("[*] Verifying patched NSP (all NCAs, CNMT, XML, ExeFS, NSO0)...")
    new_text, new_ro, new_data, new_info = extract_main_sections(args.patched, keys)

    print(f"    Program NCA: {new_info['prog_name']}")
    print(f"    Meta NCA:    {new_info['meta_name']}")
    print(f"    XML:         {new_info['xml_name']}")
    print(f"    ExeFS used:  0x{new_info['exefs_used']:x} / 0x{new_info['exefs_cap']:x} "
          f"(free: {new_info['exefs_cap'] - new_info['exefs_used']:,} bytes)")
    print(f"    NSO0 .text:  0x{orig_info['text_dsz']:x} -> 0x{new_info['text_dsz']:x} "
          f"(.rodata @ 0x{new_info['ro_moff']:x})")

    # Exact byte-level diff check
    assert new_ro == orig_ro, ".rodata was modified unexpectedly!"
    assert new_data == orig_data, ".data was modified unexpectedly!"
    assert len(new_text) == pd.NEW_TEXT_SIZE
    assert new_text[: pd.HOOK_VA] == orig_text[: pd.HOOK_VA], "Unexpected diff before HOOK_VA"
    assert new_text[pd.HOOK_VA + 12 : pd.ORIG_TEXT_SIZE] == orig_text[pd.HOOK_VA + 12 :], (
        "Unexpected diff after HOOK_VA+12"
    )
    print(f"[+] Exact byte diff verified: ONLY 12 bytes at 0x{pd.HOOK_VA:x}..0x{pd.HOOK_VA+12:x} "
          f"+ 72 bytes appended at 0x{pd.CAVE_VA:x}..0x{pd.NEW_TEXT_SIZE:x} changed; .rodata/.data untouched.")

    # Full .text branch scan into cave
    hits = scan_branches_into_cave(new_text)
    assert hits == [(pd.HOOK_VA, "B", pd.CAVE_VA)], f"Unexpected branches into cave: {hits}"
    print(f"[+] Full .text scan verified: ONLY 0x{pd.HOOK_VA:x} branches into cave 0x{pd.CAVE_VA:x}.")

    # Disassemble patched hook site and cave from final extracted main
    md = Cs(CS_ARCH_ARM64, CS_MODE_ARM)
    print("\n--- Disassembly from final NSP main: sub_10f1ac8 hook site (0x010f1b44..0x010f1b6c) ---")
    for ins in md.disasm(new_text[0x010F1B44:0x010F1B6C], 0x010F1B44):
        print(f"  0x{ins.address:08x}: {ins.mnemonic:8s} {ins.op_str}")
    print("\n--- Disassembly from final NSP main: FindSpade3Owner cave (0x010f8fb8..0x010f9000) ---")
    for ins in md.disasm(new_text[pd.CAVE_VA : pd.NEW_TEXT_SIZE], pd.CAVE_VA):
        print(f"  0x{ins.address:08x}: {ins.mnemonic:8s} {ins.op_str}")

    print()
    run_concrete_tests(new_text)
    print("\n[OK] ALL STATIC & CONCRETE VERIFICATION CHECKS PASSED.")


if __name__ == "__main__":
    main()
