#!/usr/bin/env python3
"""
Fast Brute C# Reflection Dumper for Streets of Rage 4 (Switch v458752 main NSO).
Extracts fields (with byte offsets) and methods (with thunk + real target VAs)
for any class by emulating its RuntimeType registration function's ADRP+ADD+MOV+STR ops.
"""
import os
import re
import struct
import sys
import capstone

WORK = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "work")
RO_BASE = 0x345B000
DATA_BASE = 0x5329000


class BruteInspector:
    def __init__(self):
        self.text = open(os.path.join(WORK, "main_text.bin"), "rb").read()
        self.rodata = open(os.path.join(WORK, "main_rodata.bin"), "rb").read()
        self.md = capstone.Cs(capstone.CS_ARCH_ARM64, capstone.CS_MODE_ARM)
        self._adrp_idx = None

    def read_u16(self, va):
        if RO_BASE <= va < RO_BASE + len(self.rodata) - 2:
            off = va - RO_BASE
            e = off
            while e + 2 <= len(self.rodata) and e - off < 300:
                c = struct.unpack_from("<H", self.rodata, e)[0]
                if c == 0:
                    break
                if not (0x20 <= c < 0x7F):
                    return None
                e += 2
            if e > off:
                return self.rodata[off:e].decode("utf-16-le")
        return None

    def find_str_va(self, s):
        b = s.encode("utf-16-le") + b"\x00\x00"
        pos = self.rodata.find(b)
        while pos != -1:
            if pos >= 2 and self.rodata[pos - 2 : pos] == b"\x00\x00":
                return RO_BASE + pos
            if pos == 0:
                return RO_BASE
            pos = self.rodata.find(b, pos + 2)
        return None

    def _build_adrp_index(self):
        if self._adrp_idx is not None:
            return
        idx = {}
        n = len(self.text) // 4
        insns = struct.unpack_from(f"<{n}I", self.text, 0)
        self._insns = insns
        for i, ins in enumerate(insns):
            if (ins & 0x9F000000) == 0x90000000:
                immlo = (ins >> 29) & 3
                immhi = (ins >> 5) & 0x7FFFF
                imm = (immhi << 2) | immlo
                if imm & (1 << 20):
                    imm -= 1 << 21
                pc = i * 4
                page = (pc & ~0xFFF) + (imm << 12)
                idx.setdefault(page, []).append(i)
        self._adrp_idx = idx

    def find_refs(self, target_va):
        self._build_adrp_index()
        page = target_va & ~0xFFF
        off = target_va & 0xFFF
        hits = []
        insns = self._insns
        n = len(insns)
        for i in self._adrp_idx.get(page, ()):
            rd = insns[i] & 31
            for j in range(1, min(12, n - i)):
                ni = insns[i + j]
                if (ni & 0xFF800000) == 0x91000000:
                    rn = (ni >> 5) & 31
                    imm12 = (ni >> 10) & 0xFFF
                    if rn == rd and imm12 == off:
                        hits.append(i * 4)
                        break
        return hits

    def _sim_builder(self, start_va, max_bytes=0x4000):
        """Lightweight register/memory tracker for Brute field/method builder funcs."""
        regs = {}
        mem = {}  # offset from x0 (the allocated array) -> value
        alloc_base = None
        last_alloc_sz = 0
        for ins in self.md.disasm(self.text[start_va : start_va + max_bytes], start_va):
            mn = ins.mnemonic
            ops = [o.strip() for o in ins.op_str.split(",")]
            if mn == "ret":
                break
            if mn == "bl":
                # Track x0 = new buffer (allocations are bl #0xf50)
                if ops[0] == "#0xf50":
                    alloc_base = ("BUF", last_alloc_sz, ins.address)
                    regs["x0"] = alloc_base
                    mem[alloc_base] = {}
            elif mn == "adrp":
                regs[ops[0]] = int(ops[1].lstrip("#"), 16)
            elif mn == "add" and len(ops) == 3 and ops[2].startswith("#"):
                src = regs.get(ops[1])
                if isinstance(src, int):
                    regs[ops[0]] = src + int(ops[2].lstrip("#"), 16)
            elif mn in ("mov", "movz") and len(ops) == 2:
                if ops[1].startswith("#"):
                    val = int(ops[1].lstrip("#"), 16)
                    regs[ops[0]] = val
                    if ops[0].startswith("w"):
                        regs["x" + ops[0][1:]] = val
                    if ops[0] in ("w0", "x0"):
                        last_alloc_sz = val
                elif ops[1] in regs:
                    regs[ops[0]] = regs[ops[1]]
            elif mn == "movk" and len(ops) >= 3:
                val = regs.get(ops[0], 0)
                if isinstance(val, int):
                    imm = int(ops[1].lstrip("#"), 16)
                    sh = int(ops[2].split("#")[1], 16) if "#" in ops[2] else 0
                    val = (val & ~(0xFFFF << sh)) | (imm << sh)
                    regs[ops[0]] = val
                    if ops[0].startswith("w"):
                        regs["x" + ops[0][1:]] = val
            elif mn in ("str", "strh", "strb") and "[" in ins.op_str:
                m = re.match(r"(\w+),\s*\[(\w+)(?:,\s*#(0x[0-9a-f]+|\d+))?\]", ins.op_str)
                if m:
                    rt, rb, off_s = m.group(1), m.group(2), m.group(3)
                    off = int(off_s, 0) if off_s else 0
                    base = regs.get(rb)
                    val = 0 if rt in ("xzr", "wzr") else regs.get(rt)
                    if isinstance(base, tuple) and base[0] == "BUF":
                        mem[base][off] = val
                    elif rb == "sp":
                        mem.setdefault("SP", {})[off] = val
            elif mn == "stp" and "[" in ins.op_str:
                m = re.match(r"(\w+),\s*(\w+),\s*\[(\w+)(?:,\s*#(0x[0-9a-f]+|\d+))?\]", ins.op_str)
                if m:
                    r1, r2, rb, off_s = m.group(1), m.group(2), m.group(3), m.group(4)
                    off = int(off_s, 0) if off_s else 0
                    base = regs.get(rb)
                    v1 = 0 if r1 in ("xzr", "wzr") else regs.get(r1)
                    v2 = 0 if r2 in ("xzr", "wzr") else regs.get(r2)
                    step = 8 if r1.startswith("x") else 4
                    if isinstance(base, tuple) and base[0] == "BUF":
                        mem[base][off] = v1
                        mem[base][off + step] = v2
                    elif rb == "sp":
                        mem.setdefault("SP", {})[off] = v1
                        mem["SP"][off + step] = v2
        return mem, alloc_base

    def find_thunk_target(self, thunk_va):
        if not isinstance(thunk_va, int) or thunk_va >= len(self.text):
            return None
        # Scan thunk for direct `bl` or tail `b` into game code (skip small runtime helpers < 0x10000)
        targets = []
        for ins in self.md.disasm(self.text[thunk_va : thunk_va + 0x180], thunk_va):
            if ins.mnemonic in ("bl", "b") and ins.op_str.startswith("#"):
                t = int(ins.op_str.lstrip("#"), 16)
                if t > 0x20000:
                    targets.append(t)
            if ins.mnemonic == "ret":
                break
        return targets[-1] if targets else None

    def dump_class(self, full_name):
        va = self.find_str_va(full_name)
        if not va:
            print(f"[!] Class string not found: {full_name}")
            return
        refs = self.find_refs(va)
        if not refs:
            print(f"[!] No code refs to {full_name} ({va:#x})")
            return
        # Find the RuntimeType init func (walk back to stp/sub sp prologue)
        ref = refs[0]
        fn_start = ref
        for back in range(0, 0x200, 4):
            ins = struct.unpack_from("<I", self.text, ref - back)[0]
            # Look for ret of previous function
            if ins == 0xD65F03C0:
                fn_start = ref - back + 4
                break
        mem, _ = self._sim_builder(fn_start, max_bytes=0x400)
        sp = mem.get("SP", {})
        field_fn = sp.get(0x80)
        field_cnt = sp.get(0x88, 0)
        meth_fn = sp.get(0xB0)
        meth_cnt = sp.get(0xB8, 0)
        vtable_va = sp.get(0x68)
        obj_size = sp.get(0x60)

        print(f"\n================ {full_name} ================")
        print(f"  InitFn={fn_start:#x}  ObjSize={obj_size}  VTable={hex(vtable_va) if isinstance(vtable_va,int) else vtable_va}")
        print(f"  Fields: {field_cnt} (builder={hex(field_fn) if isinstance(field_fn,int) else field_fn})")
        if isinstance(field_fn, int) and field_fn > 0 and field_cnt:
            fmem, fbuf = self._sim_builder(field_fn, max_bytes=max(0x4000, field_cnt * 0x140))
            if fbuf and fbuf in fmem:
                d = fmem[fbuf]
                for i in range(field_cnt):
                    base = i * 0x40
                    name_va = d.get(base)
                    foff = d.get(base + 0x10)
                    nm = self.read_u16(name_va) if isinstance(name_va, int) else "?"
                    off_s = f"+{foff:#05x}" if isinstance(foff, int) else str(foff)
                    print(f"    [F] {off_s}  {nm}")

        print(f"  Methods: {meth_cnt} (builder={hex(meth_fn) if isinstance(meth_fn,int) else meth_fn})")
        if isinstance(meth_fn, int) and meth_fn > 0 and meth_cnt:
            mmem, mbuf = self._sim_builder(meth_fn, max_bytes=max(0x8000, meth_cnt * 0x200))
            if mbuf and mbuf in mmem:
                d = mmem[mbuf]
                for i in range(meth_cnt):
                    base = i * 0x60
                    name_va = d.get(base)
                    thunk_va = d.get(base + 0x10)
                    nm = self.read_u16(name_va) if isinstance(name_va, int) else "?"
                    real_va = self.find_thunk_target(thunk_va) if isinstance(thunk_va, int) else None
                    th_s = f"{thunk_va:#010x}" if isinstance(thunk_va, int) else str(thunk_va)
                    rl_s = f"{real_va:#010x}" if isinstance(real_va, int) else "?"
                    print(f"    [M] {nm:48s}  thunk={th_s}  impl={rl_s}")


if __name__ == "__main__":
    bi = BruteInspector()
    for arg in sys.argv[1:]:
        bi.dump_class(arg)
