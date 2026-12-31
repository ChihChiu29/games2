#!/usr/bin/env python3
"""HashLink v4 bytecode (HLBOOT.DAT) parser and disassembler for Dead Cells."""

import struct
import sys
import pefile

# HashLink type kinds (hl.h hl_type_kind)
HVOID = 0
HUI8 = 1
HUI16 = 2
HI32 = 3
HI64 = 4
HF32 = 5
HF64 = 6
HBOOL = 7
HBYTES = 8
HDYN = 9
HFUN = 10
HOBJ = 11
HARRAY = 12
HTYPE = 13
HREF = 14
HVIRTUAL = 15
HDYNOBJ = 16
HABSTRACT = 17
HENUM = 18
HNULL = 19
HMETHOD = 20
HSTRUCT = 21

TYPE_NAMES = {
    0: "Void", 1: "UI8", 2: "UI16", 3: "I32", 4: "I64", 5: "F32", 6: "F64",
    7: "Bool", 8: "Bytes", 9: "Dyn", 10: "Fun", 11: "Obj", 12: "Array",
    13: "Type", 14: "Ref", 15: "Virtual", 16: "DynObj", 17: "Abstract",
    18: "Enum", 19: "Null", 20: "Method", 21: "Struct",
}

# HashLink opcodes (opcodes.h)
# Tuple: (name, arg_count) where arg_count = -1 for variable-arg opcodes
OPCODES = [
    ("Mov", 2),           # 0
    ("Int", 2),           # 1
    ("Float", 2),         # 2
    ("Bool", 2),          # 3
    ("Bytes", 2),         # 4
    ("String", 2),        # 5
    ("Null", 1),          # 6
    ("Add", 3),           # 7
    ("Sub", 3),           # 8
    ("Mul", 3),           # 9
    ("SDiv", 3),          # 10
    ("UDiv", 3),          # 11
    ("SMod", 3),          # 12
    ("UMod", 3),          # 13
    ("Shl", 3),           # 14
    ("SShr", 3),          # 15
    ("UShr", 3),          # 16
    ("And", 3),           # 17
    ("Or", 3),            # 18
    ("Xor", 3),           # 19
    ("Neg", 2),           # 20
    ("Not", 2),           # 21
    ("Incr", 1),          # 22
    ("Decr", 1),          # 23
    ("Call0", 2),         # 24
    ("Call1", 3),         # 25
    ("Call2", 4),         # 26
    ("Call3", 5),         # 27
    ("Call4", 6),         # 28
    ("CallN", -1),        # 29: dst, fun, nargs, [args...]
    ("CallMethod", -1),   # 30: dst, field, nargs, [args...]
    ("CallThis", -1),     # 31: dst, field, nargs, [args...]
    ("CallClosure", -1),  # 32: dst, fun, nargs, [args...]
    ("StaticClosure", 2), # 33
    ("InstanceClosure", 3), # 34
    ("VirtualClosure", 3),  # 35
    ("GetGlobal", 2),     # 36
    ("SetGlobal", 2),     # 37
    ("Field", 3),         # 38
    ("SetField", 3),      # 39
    ("GetThis", 2),       # 40
    ("SetThis", 2),       # 41
    ("DynGet", 3),        # 42
    ("DynSet", 3),        # 43
    ("JTrue", 2),         # 44
    ("JFalse", 2),        # 45
    ("JNull", 2),         # 46
    ("JNotNull", 2),      # 47
    ("JSLt", 3),          # 48
    ("JSGte", 3),         # 49
    ("JSGt", 3),          # 50
    ("JSLte", 3),         # 51
    ("JULt", 3),          # 52
    ("JUGte", 3),         # 53
    ("JNotLt", 3),        # 54
    ("JNotGte", 3),       # 55
    ("JEq", 3),           # 56
    ("JNotEq", 3),        # 57
    ("JAlways", 1),       # 58
    ("ToDyn", 2),         # 59
    ("ToSFloat", 2),      # 60
    ("ToUFloat", 2),      # 61
    ("ToInt", 2),         # 62
    ("SafeCast", 2),      # 63
    ("UnsafeCast", 2),    # 64
    ("ToVirtual", 2),     # 65
    ("Label", 0),         # 66
    ("Ret", 1),           # 67
    ("Throw", 1),         # 68
    ("Rethrow", 1),       # 69
    ("Switch", -2),       # 70: reg, count, [offsets...], end
    ("NullCheck", 1),     # 71
    ("Trap", 2),          # 72
    ("EndTrap", 1),       # 73
    ("GetI8", 3),         # 74
    ("GetI16", 3),        # 75
    ("GetMem", 3),        # 76
    ("GetArray", 3),      # 77
    ("SetI8", 3),         # 78
    ("SetI16", 3),        # 79
    ("SetMem", 3),        # 80
    ("SetArray", 3),      # 81
    ("New", 1),           # 82
    ("ArraySize", 2),     # 83
    ("Type", 2),          # 84
    ("GetType", 2),       # 85
    ("GetTID", 2),        # 86
    ("Ref", 2),           # 87
    ("Unref", 2),         # 88
    ("Setref", 2),        # 89
    ("MakeEnum", -1),     # 90: dst, construct, nargs, [args...]
    ("EnumAlloc", 2),     # 91
    ("EnumIndex", 2),     # 92
    ("EnumField", 4),     # 93
    ("SetEnumField", 3),  # 94
    ("Assert", 0),        # 95
    ("RefData", 2),       # 96
    ("RefOffset", 3),     # 97
    ("Nop", 0),           # 98
]


class Reader:
    def __init__(self, data: bytes):
        self.data = data
        self.pos = 0

    def u8(self) -> int:
        v = self.data[self.pos]
        self.pos += 1
        return v

    def i32(self) -> int:
        v, = struct.unpack_from("<i", self.data, self.pos)
        self.pos += 4
        return v

    def f64(self) -> float:
        v, = struct.unpack_from("<d", self.data, self.pos)
        self.pos += 8
        return v

    def index(self) -> int:
        b = self.u8()
        if (b & 0x80) == 0:
            return b & 0x7F
        if (b & 0x40) == 0:
            v = self.u8() | ((b & 31) << 8)
            return -v if (b & 0x20) else v
        c = self.u8()
        d = self.u8()
        e = self.u8()
        v = ((b & 31) << 24) | (c << 16) | (d << 8) | e
        return -v if (b & 0x20) else v

    def uindex(self) -> int:
        v = self.index()
        assert v >= 0, f"Negative uindex {v} at pos {self.pos}"
        return v


class HLCode:
    def __init__(self, data: bytes, base_file_offset: int = 0):
        self.data = data
        self.base_file_offset = base_file_offset
        self._parse()

    def _parse(self):
        r = Reader(self.data)
        assert self.data[:3] == b"HLB", f"Bad magic: {self.data[:3]}"
        r.pos = 3
        self.version = r.u8()
        self.flags = r.uindex()
        nints = r.uindex()
        nfloats = r.uindex()
        nstrings = r.uindex()
        nbytes = r.uindex() if self.version >= 5 else 0
        ntypes = r.uindex()
        nglobals = r.uindex()
        nnatives = r.uindex()
        nfunctions = r.uindex()
        nconstants = r.uindex() if self.version >= 4 else 0
        self.entrypoint = r.uindex()

        self.ints_offset = r.pos
        self.ints = [r.i32() for _ in range(nints)]
        self.floats_offset = r.pos
        self.floats = [r.f64() for _ in range(nfloats)]

        # Strings
        str_size = r.i32()
        str_buf = self.data[r.pos:r.pos + str_size]
        r.pos += str_size
        self.strings = []
        spos = 0
        for _ in range(nstrings):
            slen = r.uindex()
            self.strings.append(str_buf[spos:spos + slen].decode("utf-8", "replace"))
            spos += slen + 1

        # Bytes (v5)
        self.bytes_list = []
        if self.version >= 5:
            bsize = r.i32()
            bbuf = self.data[r.pos:r.pos + bsize]
            r.pos += bsize
            offsets = [r.uindex() for _ in range(nbytes)]
            self.bytes_list = offsets

        # Debug files
        self.debug_files = []
        if self.flags & 1:
            ndfiles = r.uindex()
            df_size = r.i32()
            df_buf = self.data[r.pos:r.pos + df_size]
            r.pos += df_size
            dpos = 0
            for _ in range(ndfiles):
                dlen = r.uindex()
                self.debug_files.append(df_buf[dpos:dpos + dlen].decode("utf-8", "replace"))
                dpos += dlen + 1

        # Types
        self.types = []
        for _ in range(ntypes):
            k = r.u8()
            t = {"kind": k}
            if k in (HFUN, HMETHOD):
                nargs = r.u8()
                t["args"] = [r.uindex() for _ in range(nargs)]
                t["ret"] = r.uindex()
            elif k in (HOBJ, HSTRUCT):
                t["name"] = self.strings[r.uindex()]
                t["super"] = r.index()
                t["global"] = r.uindex()
                nfields = r.uindex()
                nproto = r.uindex()
                nbindings = r.uindex()
                t["fields"] = [(self.strings[r.uindex()], r.uindex()) for _ in range(nfields)]
                t["proto"] = [(self.strings[r.uindex()], r.uindex(), r.index()) for _ in range(nproto)]
                t["bindings"] = [(r.uindex(), r.uindex()) for _ in range(nbindings)]
            elif k == HREF or k == HNULL:
                t["tparam"] = r.uindex()
            elif k == HVIRTUAL:
                nfields = r.uindex()
                t["fields"] = [(self.strings[r.uindex()], r.uindex()) for _ in range(nfields)]
            elif k == HABSTRACT:
                t["name"] = self.strings[r.uindex()]
            elif k == HENUM:
                t["name"] = self.strings[r.uindex()]
                t["global"] = r.uindex()
                nconstructs = r.uindex()
                constructs = []
                for _ in range(nconstructs):
                    cname = self.strings[r.uindex()]
                    nparams = r.uindex()
                    params = [r.uindex() for _ in range(nparams)]
                    constructs.append((cname, params))
                t["constructs"] = constructs
            self.types.append(t)

        # Globals
        self.globals = [r.uindex() for _ in range(nglobals)]

        # Natives
        self.natives = []
        for _ in range(nnatives):
            lib = self.strings[r.uindex()]
            name = self.strings[r.uindex()]
            t = r.uindex()
            findex = r.uindex()
            self.natives.append({"lib": lib, "name": name, "type": t, "findex": findex})

        # Functions
        self.functions = []
        self.findex_to_func = {}
        self.findex_to_name = {}
        for n in self.natives:
            self.findex_to_name[n["findex"]] = f"{n['lib']}@{n['name']}"

        # Map class proto & bindings to names
        for tid, t in enumerate(self.types):
            if t["kind"] in (HOBJ, HSTRUCT):
                cname = t["name"]
                for pname, findex, _ in t["proto"]:
                    self.findex_to_name[findex] = f"{cname}.{pname}"
                # Also map bindings (static/field closures)
                all_fields = self._all_obj_fields(tid)
                for fid, findex in t["bindings"]:
                    fname = all_fields[fid][0] if fid < len(all_fields) else f"field_{fid}"
                    if findex not in self.findex_to_name:
                        self.findex_to_name[findex] = f"{cname}.{fname}"

        for _ in range(nfunctions):
            ftype = r.uindex()
            findex = r.uindex()
            nregs = r.uindex()
            nops = r.uindex()
            regs = [r.uindex() for _ in range(nregs)]
            ops_start = r.pos
            ops = []
            for op_idx in range(nops):
                op_pos = r.pos
                op_code = r.u8()
                op_name, arg_spec = OPCODES[op_code]
                if arg_spec >= 0:
                    args = [r.index() for _ in range(arg_spec)]
                elif arg_spec == -1:
                    p1 = r.index()
                    p2 = r.index()
                    nargs = r.u8()
                    extra = [r.index() for _ in range(nargs)]
                    args = [p1, p2, extra]
                elif arg_spec == -2:  # Switch
                    reg = r.uindex()
                    cnt = r.uindex()
                    cases = [r.uindex() for _ in range(cnt)]
                    end = r.uindex()
                    args = [reg, cases, end]
                ops.append((op_pos, r.pos - op_pos, op_code, op_name, args))
            ops_end = r.pos

            debug = None
            if self.flags & 1:
                debug = []
                curfile = -1
                curline = 0
                i = 0
                while i < nops:
                    c = r.u8()
                    if c & 1:
                        c >>= 1
                        curfile = (c << 8) | r.u8()
                    elif c & 2:
                        delta = c >> 6
                        count = (c >> 2) & 15
                        for _ in range(count):
                            debug.append((curfile, curline))
                            i += 1
                        curline += delta
                    elif c & 4:
                        curline += c >> 3
                        debug.append((curfile, curline))
                        i += 1
                    else:
                        b2 = r.u8()
                        b3 = r.u8()
                        curline = (c >> 3) | (b2 << 5) | (b3 << 13)
                        debug.append((curfile, curline))
                        i += 1

            assigns = []
            if (self.flags & 1) and self.version >= 3:
                nassigns = r.uindex()
                for _ in range(nassigns):
                    aname = self.strings[r.uindex()]
                    apos = r.index()
                    assigns.append((aname, apos))

            fn = {
                "type": ftype,
                "findex": findex,
                "regs": regs,
                "ops": ops,
                "ops_start": ops_start,
                "ops_end": ops_end,
                "debug": debug,
                "assigns": assigns,
            }
            self.functions.append(fn)
            self.findex_to_func[findex] = fn

        # Constants (v4+)
        self.constants = []
        for _ in range(nconstants):
            g = r.uindex()
            nf = r.uindex()
            fvals = [r.uindex() for _ in range(nf)]
            self.constants.append((g, fvals))

        assert r.pos == len(self.data), f"Trailing bytes: parsed {r.pos} / {len(self.data)}"

    def _all_obj_fields(self, tid: int):
        t = self.types[tid]
        if t["kind"] not in (HOBJ, HSTRUCT):
            return []
        fields = []
        if t["super"] >= 0:
            fields.extend(self._all_obj_fields(t["super"]))
        fields.extend(t["fields"])
        return fields

    def type_str(self, tid: int) -> str:
        if tid < 0 or tid >= len(self.types):
            return f"T?{tid}"
        t = self.types[tid]
        k = t["kind"]
        if k in (HOBJ, HSTRUCT, HENUM, HABSTRACT):
            return t["name"]
        if k == HNULL:
            return f"Null<{self.type_str(t['tparam'])}>"
        if k == HREF:
            return f"Ref<{self.type_str(t['tparam'])}>"
        if k == HVIRTUAL:
            return "Virtual{" + ",".join(f[0] for f in t["fields"][:4]) + ("..." if len(t["fields"]) > 4 else "") + "}"
        return TYPE_NAMES.get(k, f"K{k}")

    def func_name(self, findex: int) -> str:
        return self.findex_to_name.get(findex, f"fun@{findex}")

    def disasm_func(self, fn):
        findex = fn["findex"]
        ft = self.types[fn["type"]]
        arg_types = [self.type_str(a) for a in ft["args"]]
        ret_type = self.type_str(ft["ret"])
        lines = [f"=== {self.func_name(findex)} (findex={findex}) ({', '.join(arg_types)}) -> {ret_type} ==="]
        # Determine `this` type if reg 0 is obj
        this_tid = fn["regs"][0] if fn["regs"] else -1
        for i, (op_pos, op_len, op_code, op_name, args) in enumerate(fn["ops"]):
            dbg = ""
            if fn["debug"] and i < len(fn["debug"]):
                df_idx, ln = fn["debug"][i]
                df_name = self.debug_files[df_idx] if 0 <= df_idx < len(self.debug_files) else "?"
                dbg = f"  ; {df_name}:{ln}"
            desc = self._fmt_op(op_name, args, fn, i, this_tid)
            file_off = self.base_file_offset + op_pos
            lines.append(f"  [{i:4d}] @{op_pos:#x} (file {file_off:#x}, {op_len}B) {desc}{dbg}")
        return "\n".join(lines)

    def _field_name(self, reg_idx, field_idx, fn):
        tid = fn["regs"][reg_idx]
        t = self.types[tid]
        if t["kind"] in (HOBJ, HSTRUCT):
            af = self._all_obj_fields(tid)
            if 0 <= field_idx < len(af):
                return af[field_idx][0]
        elif t["kind"] == HVIRTUAL:
            if 0 <= field_idx < len(t["fields"]):
                return t["fields"][field_idx][0]
        return f"f#{field_idx}"

    def _proto_name(self, tid, proto_idx):
        # Walk super chain to collect proto
        t = self.types[tid]
        if t["kind"] not in (HOBJ, HSTRUCT):
            return f"m#{proto_idx}"
        # Collect all proto slots
        # Note: in HL, pindex is slot index in virtual table
        cur = tid
        while cur >= 0:
            ct = self.types[cur]
            for pname, findex, pindex in ct["proto"]:
                if pindex == proto_idx:
                    return f"{ct['name']}.{pname}"
            cur = ct["super"]
        return f"m#{proto_idx}"

    def _fmt_op(self, name, args, fn, op_idx, this_tid):
        if name == "Int":
            return f"Int r{args[0]} = {self.ints[args[1]]} (int#{args[1]})"
        if name == "Float":
            return f"Float r{args[0]} = {self.floats[args[1]]} (flt#{args[1]})"
        if name == "String":
            return f"String r{args[0]} = {self.strings[args[1]]!r}"
        if name == "Bool":
            return f"Bool r{args[0]} = {bool(args[1])}"
        if name in ("Call0", "Call1", "Call2", "Call3", "Call4"):
            cargs = ", ".join(f"r{a}" for a in args[2:])
            return f"{name} r{args[0]} = {self.func_name(args[1])}({cargs})"
        if name == "CallN":
            cargs = ", ".join(f"r{a}" for a in args[2])
            return f"CallN r{args[0]} = {self.func_name(args[1])}({cargs})"
        if name == "CallMethod":
            obj_reg = args[2][0]
            mname = self._proto_name(fn["regs"][obj_reg], args[1])
            cargs = ", ".join(f"r{a}" for a in args[2])
            return f"CallMethod r{args[0]} = {mname}({cargs})"
        if name == "CallThis":
            mname = self._proto_name(this_tid, args[1])
            cargs = ", ".join(f"r{a}" for a in args[2])
            return f"CallThis r{args[0]} = this.{mname}({cargs})"
        if name == "Field":
            fname = self._field_name(args[1], args[2], fn)
            return f"Field r{args[0]} = r{args[1]}.{fname}"
        if name == "SetField":
            fname = self._field_name(args[0], args[1], fn)
            return f"SetField r{args[0]}.{fname} = r{args[2]}"
        if name == "GetThis":
            fname = self._field_name(0, args[1], fn)
            return f"GetThis r{args[0]} = this.{fname}"
        if name == "SetThis":
            fname = self._field_name(0, args[0], fn)
            return f"SetThis this.{fname} = r{args[1]}"
        if name == "GetGlobal":
            return f"GetGlobal r{args[0]} = G[{args[1]}]:{self.type_str(self.globals[args[1]])}"
        if name == "SetGlobal":
            return f"SetGlobal G[{args[0]}]:{self.type_str(self.globals[args[0]])} = r{args[1]}"
        if name in ("JTrue", "JFalse", "JNull", "JNotNull"):
            return f"{name} r{args[0]} -> [{op_idx + 1 + args[1]}] (off={args[1]:+d})"
        if name in ("JSLt", "JSGte", "JSGt", "JSLte", "JULt", "JUGte", "JNotLt", "JNotGte", "JEq", "JNotEq"):
            return f"{name} r{args[0]}, r{args[1]} -> [{op_idx + 1 + args[2]}] (off={args[2]:+d})"
        if name == "JAlways":
            return f"JAlways -> [{op_idx + 1 + args[0]}] (off={args[0]:+d})"
        return f"{name} {args}"


def load_hl_from_exe(exe_path: str) -> HLCode:
    pe = pefile.PE(exe_path, fast_load=True)
    pe.parse_data_directories(directories=[pefile.DIRECTORY_ENTRY["IMAGE_DIRECTORY_ENTRY_RESOURCE"]])
    for rtype in pe.DIRECTORY_ENTRY_RESOURCE.entries:
        for rid in rtype.directory.entries:
            if str(rid.name) == "HLBOOT.DAT":
                d = rid.directory.entries[0].data.struct
                off = pe.get_offset_from_rva(d.OffsetToData)
                raw = bytes(pe.__data__[off:off + d.Size])
                return HLCode(raw, base_file_offset=off)
    raise RuntimeError("HLBOOT.DAT resource not found")


if __name__ == "__main__":
    hl = load_hl_from_exe(sys.argv[1])
    print(f"Successfully parsed {sys.argv[1]} HLBOOT.DAT: {len(hl.functions)} functions, {len(hl.types)} types, {len(hl.strings)} strings!")
