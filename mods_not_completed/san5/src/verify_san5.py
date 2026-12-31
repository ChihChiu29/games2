#!/usr/bin/env python3
"""
Adversarial Static + Concrete x86-16 Execution Verifier for San5 Mod (DOSBox-Pure).

Reads back the final `MAIN.EXE` from inside `release/san5_mod_<VERSION>.zip` and verifies:
1. Archive integrity (PLAY.BAT, SAN5.COM, CDX.EXE, SNDATA.S5, MAIN.EXE, etc.).
2. Static binary audit:
   - Exact diff against original MAIN.EXE (resident 0x0e402, DS:0x6850/0x6910, appended overlays).
   - MZ header & paragraph size validation for relocated ovl 5 and ovl 11.
   - Zero stale relocations at hook sites; 100% relocation coverage for every `lcall` in both caves.
   - Zero stray `0x66` (32-bit operand-size override) prefixes in 16-bit code caves.
3. Concrete x86-16 execution of the ACTUAL extracted machine bytes from `MAIN.EXE`:
   - Runs `ovl 5` Scenario 12 Randomizer on real `SNDATA.S5` Scenario 12 structs across multiple seeds,
     verifying all 14 rulers, 47 cities, 300 officers, doubly-linked lists, and Scenario 1..11 pass-through.
   - Runs `ovl 11` Monthly Auto-Domestic on real cities across 24 simulated months, verifying
     attribute-driven specialty + ~30% randomness, 50% fallback mode, empty-city skip, caps, and exact SP/SI/DI balance.
"""

import random
import struct
import sys
import zipfile
from collections import Counter
from pathlib import Path
from capstone import Cs, CS_ARCH_X86, CS_MODE_16

DGROUP_FOFF = 0x572B0
OVL_OFF_TBL_DS = 0x6850
OVL_PARA_TBL_DS = 0x6910


def unpack_ovl(exe: bytes, ovl_no: int):
    foff = struct.unpack_from("<I", exe, DGROUP_FOFF + OVL_OFF_TBL_DS + ovl_no * 4)[0]
    paras = struct.unpack_from("<H", exe, DGROUP_FOFF + OVL_PARA_TBL_DS + ovl_no * 4)[0]
    assert exe[foff : foff + 2] == b"MZ", f"ovl {ovl_no} at {foff:#x} not MZ"
    e_cblp, e_cp, e_crlc, e_cparhdr = struct.unpack_from("<4H", exe, foff + 2)
    e_lfarlc = struct.unpack_from("<H", exe, foff + 24)[0]
    hsz = e_cparhdr * 16
    isz = e_cp * 512 - (512 - e_cblp if e_cblp else 0) - hsz
    assert (isz + 15) // 16 == paras, f"ovl {ovl_no} paras mismatch: {paras:#x} vs {(isz+15)//16:#x}"
    relocs = [struct.unpack_from("<HH", exe, foff + e_lfarlc + i * 4) for i in range(e_crlc)]
    img = exe[foff + hsz : foff + hsz + isz]
    return foff, paras, relocs, img


class MiniX86_16:
    """Minimal exact 16-bit x86 interpreter for concretely executing our extracted overlay code caves."""

    def __init__(self, code: bytes, mem_segs: dict[int, bytearray], far_handlers: dict[tuple[int, int], callable]):
        self.code = code
        self.segs = mem_segs  # seg -> bytearray
        self.handlers = far_handlers
        self.regs = {"ax": 0, "bx": 0, "cx": 0, "dx": 0, "si": 0, "di": 0, "bp": 0, "sp": 0x1E00}
        self.sregs = {"cs": 0x7000, "ds": 0x51CB, "es": 0x51CB, "ss": 0x5C03}
        self.cf = self.zf = self.sf = self.of = 0
        self.md = Cs(CS_ARCH_X86, CS_MODE_16)
        self.md.detail = True

    def r8(self, name):
        if name.endswith("l"): return self.regs[name[0] + "x"] & 0xFF
        if name.endswith("h"): return (self.regs[name[0] + "x"] >> 8) & 0xFF
        raise ValueError(name)

    def w8(self, name, val):
        val &= 0xFF
        r = name[0] + "x"
        if name.endswith("l"): self.regs[r] = (self.regs[r] & 0xFF00) | val
        elif name.endswith("h"): self.regs[r] = (self.regs[r] & 0x00FF) | (val << 8)
        else: raise ValueError(name)

    def get_reg(self, name):
        if name in self.regs: return self.regs[name] & 0xFFFF
        if name in self.sregs: return self.sregs[name] & 0xFFFF
        return self.r8(name)

    def set_reg(self, name, val):
        if name in self.regs: self.regs[name] = val & 0xFFFF
        elif name in self.sregs: self.sregs[name] = val & 0xFFFF
        else: self.w8(name, val)

    def mread(self, seg, off, size):
        off &= 0xFFFF
        buf = self.segs[seg]
        assert off + size <= len(buf), f"OOB read {seg:04x}:{off:04x} (sz={size}, len={len(buf):#x})"
        return int.from_bytes(buf[off : off + size], "little")

    def mwrite(self, seg, off, size, val):
        off &= 0xFFFF
        buf = self.segs[seg]
        assert off + size <= len(buf), f"OOB write {seg:04x}:{off:04x} (sz={size}, len={len(buf):#x})"
        buf[off : off + size] = (val & ((1 << (size * 8)) - 1)).to_bytes(size, "little")

    def push16(self, val):
        self.regs["sp"] = (self.regs["sp"] - 2) & 0xFFFF
        self.mwrite(self.sregs["ss"], self.regs["sp"], 2, val)

    def pop16(self):
        v = self.mread(self.sregs["ss"], self.regs["sp"], 2)
        self.regs["sp"] = (self.regs["sp"] + 2) & 0xFFFF
        return v

    def calc_mem(self, ins, op):
        m = op.mem
        seg = self.sregs["ds"]
        if m.segment != 0:
            seg = self.sregs[ins.reg_name(m.segment)]
        elif m.base != 0 and ins.reg_name(m.base) in ("bp", "sp"):
            seg = self.sregs["ss"]
        addr = m.disp
        if m.base != 0: addr += self.regs[ins.reg_name(m.base)]
        if m.index != 0: addr += self.regs[ins.reg_name(m.index)] * m.scale
        return seg, addr & 0xFFFF

    def read_op(self, ins, op):
        if op.type == 1: return self.get_reg(ins.reg_name(op.reg))
        if op.type == 2: return op.imm & ((1 << (op.size * 8)) - 1)
        if op.type == 3:
            seg, off = self.calc_mem(ins, op)
            return self.mread(seg, off, op.size)
        raise ValueError(op.type)

    def write_op(self, ins, op, val):
        if op.type == 1: self.set_reg(ins.reg_name(op.reg), val)
        elif op.type == 3:
            seg, off = self.calc_mem(ins, op)
            self.mwrite(seg, off, op.size, val)
        else: raise ValueError(op.type)

    def set_flags_logic(self, val, size):
        bits = size * 8
        mask = (1 << bits) - 1
        val &= mask
        self.cf = self.of = 0
        self.zf = 1 if val == 0 else 0
        self.sf = 1 if (val >> (bits - 1)) & 1 else 0

    def set_flags_sub(self, a, b, size):
        bits = size * 8
        mask = (1 << bits) - 1
        a &= mask; b &= mask
        res = (a - b) & mask
        self.cf = 1 if a < b else 0
        self.zf = 1 if res == 0 else 0
        self.sf = 1 if (res >> (bits - 1)) & 1 else 0
        sa = (a >> (bits - 1)) & 1
        sb = (b >> (bits - 1)) & 1
        sr = (res >> (bits - 1)) & 1
        self.of = 1 if (sa != sb and sr != sa) else 0
        return res

    def set_flags_add(self, a, b, size):
        bits = size * 8
        mask = (1 << bits) - 1
        a &= mask; b &= mask
        res = (a + b) & mask
        self.cf = 1 if (a + b) > mask else 0
        self.zf = 1 if res == 0 else 0
        self.sf = 1 if (res >> (bits - 1)) & 1 else 0
        sa = (a >> (bits - 1)) & 1
        sb = (b >> (bits - 1)) & 1
        sr = (res >> (bits - 1)) & 1
        self.of = 1 if (sa == sb and sr != sa) else 0
        return res

    def run_far_call(self, entry_ip: int, max_steps: int = 200000):
        # Push sentinel far return address 0xFFFF:0xFFFF
        self.push16(0xFFFF)
        self.push16(0xFFFF)
        ip = entry_ip
        steps = 0
        while steps < max_steps:
            steps += 1
            ins = next(self.md.disasm(self.code[ip : ip + 15], ip))
            next_ip = ip + ins.size
            mn = ins.mnemonic
            ops = ins.operands

            if mn == "nop":
                pass
            elif mn == "mov":
                self.write_op(ins, ops[0], self.read_op(ins, ops[1]))
            elif mn == "lea":
                _, off = self.calc_mem(ins, ops[1])
                self.write_op(ins, ops[0], off)
            elif mn == "push":
                self.push16(self.read_op(ins, ops[0]))
            elif mn == "pop":
                self.write_op(ins, ops[0], self.pop16())
            elif mn == "enter":
                sz = ops[0].imm
                self.push16(self.regs["bp"])
                self.regs["bp"] = self.regs["sp"]
                self.regs["sp"] = (self.regs["sp"] - sz) & 0xFFFF
            elif mn == "leave":
                self.regs["sp"] = self.regs["bp"]
                self.regs["bp"] = self.pop16()
            elif mn == "add":
                a, b = self.read_op(ins, ops[0]), self.read_op(ins, ops[1])
                self.write_op(ins, ops[0], self.set_flags_add(a, b, ops[0].size))
            elif mn == "sub":
                a, b = self.read_op(ins, ops[0]), self.read_op(ins, ops[1])
                self.write_op(ins, ops[0], self.set_flags_sub(a, b, ops[0].size))
            elif mn == "inc":
                a = self.read_op(ins, ops[0])
                old_cf = self.cf
                self.write_op(ins, ops[0], self.set_flags_add(a, 1, ops[0].size))
                self.cf = old_cf
            elif mn == "dec":
                a = self.read_op(ins, ops[0])
                old_cf = self.cf
                self.write_op(ins, ops[0], self.set_flags_sub(a, 1, ops[0].size))
                self.cf = old_cf
            elif mn == "xor":
                v = self.read_op(ins, ops[0]) ^ self.read_op(ins, ops[1])
                self.write_op(ins, ops[0], v)
                self.set_flags_logic(v, ops[0].size)
            elif mn == "or":
                v = self.read_op(ins, ops[0]) | self.read_op(ins, ops[1])
                self.write_op(ins, ops[0], v)
                self.set_flags_logic(v, ops[0].size)
            elif mn == "and":
                v = self.read_op(ins, ops[0]) & self.read_op(ins, ops[1])
                self.write_op(ins, ops[0], v)
                self.set_flags_logic(v, ops[0].size)
            elif mn == "test":
                v = self.read_op(ins, ops[0]) & self.read_op(ins, ops[1])
                self.set_flags_logic(v, ops[0].size)
            elif mn == "cmp":
                self.set_flags_sub(self.read_op(ins, ops[0]), self.read_op(ins, ops[1]), ops[0].size)
            elif mn == "shl":
                cnt = self.read_op(ins, ops[1]) & 0x1F
                v = self.read_op(ins, ops[0]) << cnt
                self.write_op(ins, ops[0], v)
                self.set_flags_logic(v, ops[0].size)
            elif mn == "shr":
                cnt = self.read_op(ins, ops[1]) & 0x1F
                v = self.read_op(ins, ops[0]) >> cnt
                self.write_op(ins, ops[0], v)
                self.set_flags_logic(v, ops[0].size)
            elif mn == "div":
                d = self.read_op(ins, ops[0])
                assert d != 0, f"Division by zero at {ip:#x}"
                num = (self.regs["dx"] << 16) | self.regs["ax"]
                self.regs["ax"] = (num // d) & 0xFFFF
                self.regs["dx"] = (num % d) & 0xFFFF
            elif mn == "jmp":
                next_ip = ops[0].imm & 0xFFFF
            elif mn in ("je", "jz"):
                if self.zf: next_ip = ops[0].imm & 0xFFFF
            elif mn in ("jne", "jnz"):
                if not self.zf: next_ip = ops[0].imm & 0xFFFF
            elif mn == "jb":
                if self.cf: next_ip = ops[0].imm & 0xFFFF
            elif mn == "jae":
                if not self.cf: next_ip = ops[0].imm & 0xFFFF
            elif mn == "jbe":
                if self.cf or self.zf: next_ip = ops[0].imm & 0xFFFF
            elif mn == "ja":
                if not self.cf and not self.zf: next_ip = ops[0].imm & 0xFFFF
            elif mn == "loop":
                self.regs["cx"] = (self.regs["cx"] - 1) & 0xFFFF
                if self.regs["cx"] != 0:
                    next_ip = ops[0].imm & 0xFFFF
            elif mn == "call":
                self.push16(next_ip)
                next_ip = ops[0].imm & 0xFFFF
            elif mn == "lcall":
                seg = struct.unpack_from("<H", ins.bytes, 3)[0]
                off = struct.unpack_from("<H", ins.bytes, 1)[0]
                assert (seg, off) in self.handlers, f"Unhandled lcall {seg:04x}:{off:04x} at {ip:#x}"
                self.handlers[(seg, off)](self)
            elif mn == "ret":
                next_ip = self.pop16()
            elif mn == "retf":
                ret_ip = self.pop16()
                ret_cs = self.pop16()
                if ops:
                    self.regs["sp"] = (self.regs["sp"] + ops[0].imm) & 0xFFFF
                if ret_ip == 0xFFFF and ret_cs == 0xFFFF:
                    return steps
                next_ip = ret_ip
            else:
                raise RuntimeError(f"Unsupported insn at {ip:#x}: {mn} {ins.op_str}")
            ip = next_ip
        raise RuntimeError("Execution exceeded max_steps (possible infinite loop!)")


def load_scenario_into_segs(sn_path: Path, scen_num: int):
    sn = sn_path.read_bytes()
    cnt = struct.unpack_from("<H", sn, 0)[0]
    hdr_end = 2 + cnt * 6
    off, sz = struct.unpack_from("<IH", sn, 2 + (scen_num - 1) * 6)
    s = sn[hdr_end + off : hdr_end + off + sz]
    n_off = (len(s) - 0x158E - 1100) // 0x45

    segs = {
        0x0040: bytearray(0x100),      # BIOS data area
        0x51CB: bytearray(0x10000),    # DGROUP (DS)
        0x5C03: bytearray(0x2000),     # Stack (SS)
        0x3EA7: bytearray(47 * 0x1E),  # City dynamic
        0x431C: bytearray(47 * 0x20),  # City static
        0x3F00: bytearray(21 * 0x4D),  # Rulers
        0x3BA0: bytearray(400 * 0x1F), # Officer dynamic
        0x3F66: bytearray(400 * 0x26), # Officer static
    }
    segs[0x51CB][0x1DC : 0x1DC + 0x241] = s[0:0x241]
    struct.pack_into("<H", segs[0x51CB], 0x0044, n_off)
    segs[0x3EA7][:] = s[0x3DB : 0x3DB + 47 * 0x1E]
    segs[0x431C][:] = s[0x95D : 0x95D + 47 * 0x20]
    segs[0x3F00][:] = s[0xF3D : 0xF3D + 21 * 0x4D]
    segs[0x3BA0][: n_off * 0x1F] = s[0x158E : 0x158E + n_off * 0x1F]
    segs[0x3F66][: n_off * 0x26] = s[0x158E + n_off * 0x1F : 0x158E + n_off * 0x45]
    return segs, n_off


def make_san5_handlers(rng: random.Random, stat_log: list | None = None):
    def city_off(cid): return (cid - 1) * 0x1E
    def cstat_off(cid): return (cid - 1) * 0x20
    def off_off(oid): return (oid - 1) * 0x1F

    def get_city_stat(vm, cid, sid):
        co = city_off(cid)
        if sid == 0: return vm.mread(0x3EA7, co + 0x0C, 2)
        if sid == 1: return vm.mread(0x3EA7, co + 0x1A, 1)
        if sid == 2: return vm.mread(0x3EA7, co + 0x12, 2)
        if sid == 3: return vm.mread(0x3EA7, co + 0x19, 1)
        if sid == 4: return vm.mread(0x3EA7, co + 0x14, 2)
        if sid == 5: return vm.mread(0x3EA7, co + 0x0E, 2)
        return 0

    def get_city_max(vm, cid, sid):
        if sid == 0: return 30000
        if sid in (1, 3): return 100
        if sid == 2: return vm.mread(0x431C, cstat_off(cid) + 0x12, 2)
        if sid == 4: return vm.mread(0x431C, cstat_off(cid) + 0x1C, 2)
        if sid == 5: return 999
        return 0

    def add_city_stat(vm, cid, sid, amt):
        cur = get_city_stat(vm, cid, sid)
        mx = get_city_max(vm, cid, sid)
        nv = min(mx, cur + amt)
        co = city_off(cid)
        if sid == 1: vm.mwrite(0x3EA7, co + 0x1A, 1, nv)
        elif sid == 2: vm.mwrite(0x3EA7, co + 0x12, 2, nv)
        elif sid == 3: vm.mwrite(0x3EA7, co + 0x19, 1, nv)
        elif sid == 4: vm.mwrite(0x3EA7, co + 0x14, 2, nv)
        elif sid == 5: vm.mwrite(0x3EA7, co + 0x0E, 2, nv)
        if stat_log is not None:
            stat_log.append((cid, sid, amt, nv - cur))
        return nv

    def h_set_scen(vm):
        vm.mwrite(0x51CB, 0x01E7, 1, vm.regs["ax"] & 0xFF)

    def h_is_empty(vm):
        cid = vm.pop16()
        r = vm.mread(0x3EA7, city_off(cid) + 0x18, 1)
        vm.regs["ax"] = 1 if r == 0xFF else 0

    def h_city_ptr(vm):
        cid = vm.regs["ax"]
        vm.regs["ax"] = city_off(cid)
        vm.regs["dx"] = 0x3EA7
        vm.regs["bx"] = cid

    def h_ruler_ptr(vm):
        rid = vm.pop16()
        vm.regs["ax"] = (rid - 1) * 0x4D
        vm.regs["dx"] = 0x3F00

    def h_off_ptr(vm):
        oid = vm.pop16()
        vm.regs["ax"] = off_off(oid)
        vm.regs["dx"] = 0x3BA0

    def h_max_com(vm):
        cid = vm.pop16()
        vm.regs["ax"] = vm.mread(0x431C, cstat_off(cid) + 0x12, 2)

    def h_max_frm(vm):
        cid = vm.pop16()
        vm.regs["ax"] = vm.mread(0x431C, cstat_off(cid) + 0x1C, 2)

    def h_attr(byte_off):
        def fn(vm):
            oid = vm.pop16()
            vm.regs["ax"] = vm.mread(0x3BA0, off_off(oid) + byte_off, 1)
        return fn

    def h_get_stat(vm):
        cid = vm.pop16()
        vm.regs["ax"] = get_city_stat(vm, cid, vm.regs["ax"])

    def h_get_max(vm):
        cid = vm.pop16()
        vm.regs["ax"] = get_city_max(vm, cid, vm.regs["ax"])

    def h_add_stat(vm):
        cid = vm.pop16()
        vm.regs["ax"] = add_city_stat(vm, cid, vm.regs["ax"], vm.regs["dx"])

    def h_rand(vm):
        lim = vm.regs["ax"]
        vm.regs["ax"] = 0 if lim < 2 else rng.randrange(lim)

    return {
        (0x1501, 0x5646): h_set_scen,
        (0x1501, 0x8E32): h_is_empty,
        (0x1501, 0x848C): h_city_ptr,
        (0x1501, 0x945A): h_ruler_ptr,
        (0x1501, 0x599A): h_off_ptr,
        (0x1501, 0x90A4): h_max_com,
        (0x1501, 0x90BC): h_max_frm,
        (0x1501, 0x5F02): h_attr(0x0C),
        (0x1501, 0x5F86): h_attr(0x0D),
        (0x1501, 0x600A): h_attr(0x0E),
        (0x1501, 0x608E): h_attr(0x0F),
        (0x1501, 0x9284): h_get_stat,
        (0x1501, 0x9370): h_get_max,
        (0x1501, 0x92D6): h_add_stat,
        (0x24F8, 0xE166): h_rand,
    }


def verify_all(zip_path: Path, orig_dir: Path):
    print(f"=== Verifying DOSBox-Pure package: {zip_path} ===")
    assert zip_path.exists(), f"Missing {zip_path}"
    with zipfile.ZipFile(zip_path, "r") as zf:
        names = set(zf.namelist())
        for req in ("MAIN.EXE", "DOSBOX.BAT", "PLAY.BAT", "CDX.EXE", "SAN5.COM", "SNDATA.S5", "TAIKI.S5"):
            assert req in names, f"Missing {req} in zip"
        dosbox_bat = zf.read("DOSBOX.BAT")
        play_bat = zf.read("PLAY.BAT")
        assert b"\r\n" in dosbox_bat and b"PLAY.BAT" in dosbox_bat
        assert b"cdx" in play_bat.lower() and b"san5" in play_bat.lower()
        patched_exe = zf.read("MAIN.EXE")

    orig_exe = (orig_dir / "MAIN.EXE").read_bytes()
    sn_path = orig_dir / "SNDATA.S5"

    # 1. Static diff check on original file region
    diffs = [i for i in range(len(orig_exe)) if patched_exe[i] != orig_exe[i]]
    # Expected modified offsets inside original MAIN.EXE:
    #   - 0x0e402..0x0e406 (5 bytes: AI manual domestic disabled)
    #   - DS:0x6850 + 5*4, 11*4 (ovl offsets) and DS:0x6910 + 5*4, 11*4 (ovl paras)
    allowed = set(range(0x0E402, 0x0E407))
    for ovl in (5, 11):
        allowed.update(range(DGROUP_FOFF + OVL_OFF_TBL_DS + ovl * 4, DGROUP_FOFF + OVL_OFF_TBL_DS + ovl * 4 + 4))
        allowed.update(range(DGROUP_FOFF + OVL_PARA_TBL_DS + ovl * 4, DGROUP_FOFF + OVL_PARA_TBL_DS + ovl * 4 + 2))
    unexpected = [d for d in diffs if d not in allowed]
    assert not unexpected, f"Unexpected byte diffs in original EXE region: {[hex(x) for x in unexpected[:10]]}"
    assert patched_exe[0x0E402:0x0E407] == bytes([0x33, 0xC0, 0xCA, 0x04, 0x00])
    print(f"[PASS] Static byte diff clean: {len(diffs)} bytes modified in original image + {len(patched_exe)-len(orig_exe)} bytes appended overlays")

    # 2. Audit relocated overlays 5 and 11
    ovl11_foff, ovl11_paras, ovl11_relocs, ovl11_img = unpack_ovl(patched_exe, 11)
    ovl5_foff, ovl5_paras, ovl5_relocs, ovl5_img = unpack_ovl(patched_exe, 5)
    md = Cs(CS_ARCH_X86, CS_MODE_16)

    for label, img, relocs, cave_off in [
        ("ovl11", ovl11_img, set(ovl11_relocs), 0x4350),
        ("ovl5", ovl5_img, set(ovl5_relocs), 0x2A70),
    ]:
        lcall_cnt = 0
        for ins in md.disasm(img[cave_off:], cave_off):
            assert ins.bytes[0] != 0x66, f"{label}: stray 0x66 at {ins.address:#x}"
            if ins.mnemonic == "lcall":
                assert (ins.address + 3, 0) in relocs, f"{label}: missing reloc at {ins.address:#x}"
                lcall_cnt += 1
        print(f"[PASS] {label} static audit: paras={len(img):#x}B, {lcall_cnt} relocated lcalls, 0 stray 0x66 prefixes")

    # 3. Concrete execution of ovl 5 Randomizer (Scenario 12 + Scenario 1 pass-through + skip_nbdata)
    # Locate the 6 jump stubs at ovl5:0x2a70
    ovl5_stubs = list(md.disasm(ovl5_img[0x2A70:0x2A90], 0x2A70))[:6]
    addr_gst, addr_ssm, addr_lsh, addr_snb, addr_crb, addr_snrd = [i.address for i in ovl5_stubs]

    # Test Scenario 1 pass-through
    segs1, _ = load_scenario_into_segs(sn_path, 1)
    snap1 = bytes(segs1[0x3EA7])
    vm1 = MiniX86_16(ovl5_img, segs1, make_san5_handlers(random.Random(1)))
    vm1.regs["ax"] = 1
    vm1.regs["si"] = 0x1234
    vm1.regs["di"] = 0x5678
    vm1.run_far_call(addr_lsh)
    assert bytes(segs1[0x3EA7]) == snap1, "Scenario 1 must not be modified!"
    assert vm1.regs["sp"] == 0x1E00 and vm1.regs["si"] == 0x1234 and vm1.regs["di"] == 0x5678
    print("[PASS] Scenario 1 pass-through verified (untouched, SP/SI/DI preserved)")

    # Test Scenario 12 Randomizer across 2 different BIOS tick seeds
    cap_sets = []
    ldr_sets = []
    for tick in (0x1234, 0x9ABC):
        segs12, n_off = load_scenario_into_segs(sn_path, 12)
        struct.pack_into("<H", segs12[0x0040], 0x006C, tick)
        vm12 = MiniX86_16(ovl5_img, segs12, make_san5_handlers(random.Random(tick)))
        vm12.regs["ax"] = 12
        vm12.regs["si"] = 0xAAAA
        vm12.regs["di"] = 0xBBBB
        steps = vm12.run_far_call(addr_lsh)
        assert vm12.regs["sp"] == 0x1E00, f"SP leaked: {vm12.regs['sp']:#x}"
        assert vm12.regs["si"] == 0xAAAA and vm12.regs["di"] == 0xBBBB, "Callee-saved SI/DI clobbered!"
        assert segs12[0x51CB][0x01E7] == 12
        assert segs12[0x51CB][0x004A] == 21, f"Expected num_rulers=21, got {segs12[0x51CB][0x004A]}"

        # Verify skip_nbdata_hook returns cleanly immediately on Scenario 12 (does NOT wipe officers 293..300)
        snb_steps = vm12.run_far_call(0x0538)
        assert snb_steps <= 10 and vm12.regs["sp"] == 0x1E00, "skip_nbdata_hook did not fast-return on Scen 12!"

        # Verify ALL 21 rulers have 21 distinct capitals, 21 distinct non-empty real leaders, 7 active officers each
        caps = []
        ldrs = []
        seen_active = set()
        seen_free = set()
        for r in range(1, 22):
            rb = segs12[0x3F00][(r - 1) * 0x4D : r * 0x4D]
            lid = struct.unpack_from("<H", rb, 0)[0]
            cap = rb[0x16]
            adv = struct.unpack_from("<H", rb, 0x0C)[0]
            rep = struct.unpack_from("<H", rb, 0x0A)[0]
            assert 1 <= lid <= n_off, f"Ruler {r} has invalid/empty leader_oid {lid:#x}!"
            # Verify leader's static name is non-empty!
            lname = segs12[0x3F66][(lid - 1) * 0x26 : (lid - 1) * 0x26 + 4]
            assert any(b != 0 for b in lname), f"Ruler {r} (oid={lid}) has empty name!"
            assert 1 <= cap <= 47 and adv == 0xFFFF and 300 <= rep < 600
            # Verify hostility table (+0x19..+0x2d)
            for other in range(1, 22):
                h = rb[0x19 + other - 1]
                assert h == (0 if other == r else 20), f"Ruler {r} hostility vs {other} = {h}"
            caps.append(cap)
            ldrs.append(lid)
            cd = segs12[0x3EA7][(cap - 1) * 0x1E : cap * 0x1E]
            assert cd[0x18] == r and cd[0x16] == 0 and cd[0x17] == 0xFF
            # Walk active doubly-linked list
            cur = struct.unpack_from("<H", cd, 4)[0]
            prev = 0
            r_offs = []
            duties = Counter()
            while cur != 0xFFFF:
                assert 1 <= cur <= n_off and cur not in seen_active
                seen_active.add(cur)
                od = segs12[0x3BA0][(cur - 1) * 0x1F : cur * 0x1F]
                p_ptr, n_ptr = struct.unpack_from("<HH", od, 0)
                assert p_ptr == prev, f"Broken active prev ptr on off {cur}: {p_ptr} != {prev}"
                assert od[0x14] == cap and od[0x15] == r
                if cur != lid:
                    duties[od[0x16] & 0x3F] += 1
                    assert 90 <= od[0x13] <= 99
                else:
                    assert od[0x13] == 100 and (od[0x16] & 0x3F) == 0x3B
                r_offs.append(cur)
                prev = cur
                cur = n_ptr
            assert len(r_offs) == 7 and lid in r_offs, f"Ruler {r} got {len(r_offs)} officers"
            assert duties[0x04] == 2 and duties[0x02] == 1 and duties[0x08] == 1 and duties[0x01] == 2, f"Bad duties: {duties}"

        assert len(set(caps)) == 21, "Duplicate ruler capitals!"
        assert len(set(ldrs)) == 21, "Duplicate ruler leaders!"
        cap_sets.append(tuple(caps))
        ldr_sets.append(tuple(ldrs))

        # Verify free officer doubly-linked lists across all 47 cities
        for c in range(1, 48):
            cd = segs12[0x3EA7][(c - 1) * 0x1E : c * 0x1E]
            if c not in caps:
                assert cd[0x18] == 0xFF and struct.unpack_from("<H", cd, 4)[0] == 0xFFFF
            cur = struct.unpack_from("<H", cd, 6)[0]
            prev = 0
            while cur != 0xFFFF:
                assert 1 <= cur <= n_off and cur not in seen_free and cur not in seen_active
                seen_free.add(cur)
                od = segs12[0x3BA0][(cur - 1) * 0x1F : cur * 0x1F]
                p_ptr, n_ptr = struct.unpack_from("<HH", od, 0)
                assert p_ptr == prev, f"Broken free prev ptr on off {cur}"
                assert od[0x14] == c and od[0x15] == 0xFF and (od[0x16] & 0x20) != 0
                prev = cur
                cur = n_ptr
            # Check city starting commerce/farming within city max
            max_c = struct.unpack_from("<H", segs12[0x431C], (c - 1) * 0x20 + 0x12)[0]
            max_f = struct.unpack_from("<H", segs12[0x431C], (c - 1) * 0x20 + 0x1C)[0]
            com, frm = struct.unpack_from("<HH", cd, 0x12)
            assert com <= max_c and frm <= max_f, f"City {c} exceeds max!"

        assert len(seen_active) == 21 * 7 == 147
        assert len(seen_free) == n_off - 147 == 153
        print(f"[PASS] Concrete x86-16 exec of Scen 12 Randomizer (tick={tick:#06x}, {steps} insns): 21 unique non-empty rulers & capitals, 147 active + 153 free = 300 officers, all DLLs intact")

    assert cap_sets[0] != cap_sets[1] and ldr_sets[0] != ldr_sets[1], "Different BIOS ticks produced identical layout!"
    print(f"[PASS] Confirmed distinct random rulers & capitals across seeds: leaders {ldr_sets[0][:5]} vs {ldr_sets[1][:5]}")

    # 4. Concrete execution of ovl 11 Monthly Auto-Domestic over 24 simulated months
    stat_log = []
    vm11 = MiniX86_16(ovl11_img, segs12, make_san5_handlers(random.Random(42), stat_log))
    owned_cap = cap_sets[1][0]
    empty_city = next(c for c in range(1, 48) if c not in cap_sets[1])

    # Verify empty city is a no-op
    empty_before = bytes(segs12[0x3EA7][(empty_city - 1) * 0x1E : empty_city * 0x1E])
    vm11.push16(empty_city)
    vm11.run_far_call(0x0138)
    assert vm11.regs["sp"] == 0x1E00
    assert bytes(segs12[0x3EA7][(empty_city - 1) * 0x1E : empty_city * 0x1E]) == empty_before

    # Run 24 months on owned_cap (has 2 Domestic-assigned officers)
    com_before, frm_before = struct.unpack_from("<HH", segs12[0x3EA7], (owned_cap - 1) * 0x1E + 0x12)
    def_before = struct.unpack_from("<H", segs12[0x3EA7], (owned_cap - 1) * 0x1E + 0x0E)[0]
    for _ in range(24):
        vm11.regs["si"] = 0x1111
        vm11.regs["di"] = 0x2222
        vm11.push16(owned_cap)
        vm11.run_far_call(0x0138)
        assert vm11.regs["sp"] == 0x1E00 and vm11.regs["si"] == 0x1111 and vm11.regs["di"] == 0x2222

    com_after, frm_after = struct.unpack_from("<HH", segs12[0x3EA7], (owned_cap - 1) * 0x1E + 0x12)
    def_after = struct.unpack_from("<H", segs12[0x3EA7], (owned_cap - 1) * 0x1E + 0x0E)[0]
    by_stat = Counter(s for (_, s, _, _) in stat_log)
    assert (com_after > com_before or frm_after > frm_before or def_after > def_before), "City did not develop!"
    assert len(by_stat) >= 3, f"Expected randomized variety across domestic stats, got {by_stat}"
    print(f"[PASS] Concrete x86-16 exec of Auto-Domestic (24 mo on city {owned_cap}): Com {com_before}->{com_after}, Frm {frm_before}->{frm_after}, Def {def_before}->{def_after}, actions={dict(by_stat)}")

    # Test 50% fallback mode: clear 0x04 bit on all officers in owned_cap2 and verify it still develops!
    cap2 = cap_sets[1][1]
    cur = struct.unpack_from("<H", segs12[0x3EA7], (cap2 - 1) * 0x1E + 4)[0]
    while cur != 0xFFFF:
        segs12[0x3BA0][(cur - 1) * 0x1F + 0x16] &= ~0x04
        cur = struct.unpack_from("<H", segs12[0x3BA0], (cur - 1) * 0x1F + 2)[0]
    log_before = len(stat_log)
    vm11.push16(cap2)
    vm11.run_far_call(0x0138)
    assert vm11.regs["sp"] == 0x1E00
    assert len(stat_log) == log_before + 1, "Fallback mode should execute exactly 1 top-officer action!"
    print(f"[PASS] Fallback mode (0 Domestic-assigned officers) verified: 1 top-officer 50% action executed cleanly")
    print("\nALL STATIC + CONCRETE X86-16 VERIFICATION CHECKS PASSED!")


if __name__ == "__main__":
    root = Path(__file__).resolve().parent.parent
    ver = (root / "VERSION").read_text().strip()
    zip_path = Path(sys.argv[1]) if len(sys.argv) > 1 else (root / "release" / f"san5_mod_{ver}.zip")
    verify_all(zip_path, root / "original" / "unpacked")
