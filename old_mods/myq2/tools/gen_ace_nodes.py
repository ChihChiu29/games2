#!/usr/bin/env python3
"""
gen_ace_nodes.py - Generate ACE Bot v1 (.nod) navigation files for Quake II maps
by parsing the real IBSP v38 geometry (planes, nodes, leaves, brushes, brushsides,
models, entities) from pak1.pak and building a walkable/swimmable waypoint graph.
"""

import collections
import math
import os
import re
import struct
import sys

# Quake II BSP constants
LUMP_ENTITIES     = 0
LUMP_PLANES       = 1
LUMP_NODES        = 4
LUMP_LEAFS        = 8
LUMP_LEAFBRUSHES  = 10
LUMP_MODELS       = 13
LUMP_BRUSHES      = 14
LUMP_BRUSHSIDES   = 15

CONTENTS_SOLID      = 0x1
CONTENTS_WINDOW     = 0x2
CONTENTS_AUX        = 0x4
CONTENTS_LAVA       = 0x8
CONTENTS_SLIME      = 0x10
CONTENTS_WATER      = 0x20
CONTENTS_PLAYERCLIP = 0x10000
CONTENTS_LADDER     = 0x20000000

MASK_PLAYERSOLID = CONTENTS_SOLID | CONTENTS_WINDOW | CONTENTS_PLAYERCLIP
MASK_HAZARD      = CONTENTS_LAVA | CONTENTS_SLIME

# ACE Bot node types
NODE_MOVE       = 0
NODE_LADDER     = 1
NODE_PLATFORM   = 2
NODE_TELEPORTER = 3
NODE_ITEM       = 4
NODE_WATER      = 5
NODE_JUMP       = 7

MAX_NODES = 1000

# Player bounding box (Quake II standard)
PMINS = (-16.0, -16.0, -24.0)
PMAXS = (16.0, 16.0, 32.0)

ITEM_PREFIXES = ("weapon_", "ammo_", "item_")


def extract_bsp_from_pak(pak_path, bsp_name):
    target = bsp_name.lower().encode("ascii")
    with open(pak_path, "rb") as f:
        ident, dirofs, dirlen = struct.unpack("<4sII", f.read(12))
        assert ident == b"PACK"
        f.seek(dirofs)
        for _ in range(dirlen // 64):
            raw_name, ofs, length = struct.unpack("<56sII", f.read(64))
            name = raw_name.split(b"\x00", 1)[0].lower()
            if name == target:
                f.seek(ofs)
                return f.read(length)
    raise FileNotFoundError(f"{bsp_name} not found in {pak_path}")


def parse_entities(ent_str):
    ents = []
    for block in re.findall(r"\{([^}]*)\}", ent_str):
        d = {}
        for k, v in re.findall(r'"([^"]*)"\s+"([^"]*)"', block):
            d[k] = v
        if d:
            ents.append(d)
    return ents


class Q2BSP:
    def __init__(self, data):
        ident, version = struct.unpack_from("<4si", data, 0)
        assert ident == b"IBSP" and version == 38, f"Bad BSP header: {ident} v{version}"
        lumps = [struct.unpack_from("<II", data, 8 + i * 8) for i in range(19)]

        def lump_bytes(idx):
            ofs, length = lumps[idx]
            return data[ofs:ofs + length]

        # Entities
        ent_raw = lump_bytes(LUMP_ENTITIES).split(b"\x00", 1)[0].decode("latin1", "ignore")
        self.entities = parse_entities(ent_raw)

        # Planes: (nx, ny, nz, dist, type) - 20 bytes
        pb = lump_bytes(LUMP_PLANES)
        self.planes = [struct.unpack_from("<ffffi", pb, i) for i in range(0, len(pb), 20)]

        # Nodes: (planenum, child0, child1, mins[3], maxs[3], firstface, numfaces) - 28 bytes
        nb = lump_bytes(LUMP_NODES)
        self.nodes = [struct.unpack_from("<iii3h3hHH", nb, i) for i in range(0, len(nb), 28)]

        # Leafs: (contents, cluster, area, mins[3], maxs[3], firstleafface, numleaffaces, firstleafbrush, numleafbrushes) - 28 bytes
        lb = lump_bytes(LUMP_LEAFS)
        self.leafs = [struct.unpack_from("<ihh3h3hHHHH", lb, i) for i in range(0, len(lb), 28)]

        # LeafBrushes: uint16
        lbb = lump_bytes(LUMP_LEAFBRUSHES)
        self.leafbrushes = struct.unpack(f"<{len(lbb)//2}H", lbb)

        # Brushes: (firstside, numsides, contents) - 12 bytes
        bb = lump_bytes(LUMP_BRUSHES)
        self.brushes = [struct.unpack_from("<iii", bb, i) for i in range(0, len(bb), 12)]

        # BrushSides: (planenum, texinfo) - 4 bytes
        bsb = lump_bytes(LUMP_BRUSHSIDES)
        self.brushsides = [struct.unpack_from("<Hh", bsb, i) for i in range(0, len(bsb), 4)]

        # Models: (mins[3], maxs[3], origin[3], headnode, firstface, numfaces) - 48 bytes
        mb = lump_bytes(LUMP_MODELS)
        self.models = [struct.unpack_from("<3f3f3fiii", mb, i) for i in range(0, len(mb), 48)]

        self.world_headnode = self.models[0][9] if self.models else 0

        # Precompute per-brush plane lists for fast box tracing
        self.brush_planes = []
        for firstside, numsides, contents in self.brushes:
            pls = []
            for s in range(firstside, firstside + numsides):
                pnum = self.brushsides[s][0]
                nx, ny, nz, dist, _ = self.planes[pnum]
                pls.append((nx, ny, nz, dist))
            self.brush_planes.append((contents, pls))

    def point_contents(self, x, y, z, headnode=None):
        num = self.world_headnode if headnode is None else headnode
        planes = self.planes
        nodes = self.nodes
        while num >= 0:
            n = nodes[num]
            nx, ny, nz, dist, _ = planes[n[0]]
            d = x * nx + y * ny + z * nz - dist
            num = n[1] if d >= 0 else n[2]
        return self.leafs[-(num + 1)][0]

    def _collect_brushes_in_box(self, bmin, bmax):
        """Traverse BSP tree and return unique brush indices intersecting AABB."""
        found = set()
        stack = [self.world_headnode]
        planes = self.planes
        nodes = self.nodes
        leafs = self.leafs
        leafbrushes = self.leafbrushes

        minx, miny, minz = bmin
        maxx, maxy, maxz = bmax

        while stack:
            num = stack.pop()
            if num < 0:
                leaf = leafs[-(num + 1)]
                flb, nlb = leaf[11], leaf[12]
                for i in range(flb, flb + nlb):
                    found.add(leafbrushes[i])
                continue
            n = nodes[num]
            nx, ny, nz, dist, _ = planes[n[0]]
            # Furthest corner in positive/negative normal direction
            d1 = (maxx if nx >= 0 else minx) * nx + (maxy if ny >= 0 else miny) * ny + (maxz if nz >= 0 else minz) * nz - dist
            d2 = (minx if nx >= 0 else maxx) * nx + (miny if ny >= 0 else maxy) * ny + (minz if nz >= 0 else maxz) * nz - dist
            if d1 >= 0:
                stack.append(n[1])
            if d2 < 0:
                stack.append(n[2])
        return found

    def trace_box(self, start, end, mins=PMINS, maxs=PMAXS, mask=MASK_PLAYERSOLID):
        """
        Sweep an AABB from start to end against world brushes matching mask.
        Returns (fraction, hit_normal_z, startsolid).
        """
        sx, sy, sz = start
        ex, ey, ez = end
        bmin = (min(sx, ex) + mins[0] - 1, min(sy, ey) + mins[1] - 1, min(sz, ez) + mins[2] - 1)
        bmax = (max(sx, ex) + maxs[0] + 1, max(sy, ey) + maxs[1] + 1, max(sz, ez) + maxs[2] + 1)

        best_frac = 1.0
        best_nz = 0.0
        startsolid = False

        for bidx in self._collect_brushes_in_box(bmin, bmax):
            contents, pls = self.brush_planes[bidx]
            if not (contents & mask):
                continue

            enter_frac = -1.0
            leave_frac = 1.0
            getout = False
            startout = False
            clip_nz = 0.0
            missed = False

            for nx, ny, nz, dist in pls:
                # Minkowski expand plane by box extents
                ox = mins[0] if nx < 0 else maxs[0]
                oy = mins[1] if ny < 0 else maxs[1]
                oz = mins[2] if nz < 0 else maxs[2]
                # Wait: push plane outward along normal by max(-mins*n, -maxs*n)
                ex_dist = dist - (
                    (maxs[0] if nx < 0 else mins[0]) * nx +
                    (maxs[1] if ny < 0 else mins[1]) * ny +
                    (maxs[2] if nz < 0 else mins[2]) * nz
                )
                d1 = sx * nx + sy * ny + sz * nz - ex_dist
                d2 = ex * nx + ey * ny + ez * nz - ex_dist
                if d2 > 0:
                    getout = True
                if d1 > 0:
                    startout = True

                if d1 > 0 and d2 >= d1:
                    missed = True
                    break
                if d1 <= 0 and d2 <= 0:
                    continue

                if d1 > d2:
                    # Entering
                    f = (d1 - 0.03125) / (d1 - d2)
                    if f > enter_frac:
                        enter_frac = f
                        clip_nz = nz
                else:
                    # Leaving
                    f = (d1 + 0.03125) / (d1 - d2)
                    if f < leave_frac:
                        leave_frac = f

            if missed:
                continue
            if not startout:
                startsolid = True
                return (0.0, 0.0, True)
            if enter_frac < leave_frac:
                if enter_frac > -1.0 and enter_frac < best_frac:
                    best_frac = max(0.0, enter_frac)
                    best_nz = clip_nz

        return (best_frac, best_nz, startsolid)

    def drop_to_floor(self, x, y, z, max_drop=512.0, mins=PMINS, maxs=PMAXS):
        """Drop a player-sized box from (x,y,z) straight down. Returns (hit_z, nz, in_water, in_hazard) or None."""
        frac, nz, ss = self.trace_box((x, y, z), (x, y, z - max_drop), mins=mins, maxs=maxs)
        if ss or frac >= 1.0:
            return None
        hit_z = z - frac * max_drop
        c_feet = self.point_contents(x, y, hit_z - 20.0)
        c_body = self.point_contents(x, y, hit_z)
        c_below = self.point_contents(x, y, hit_z - 26.0)
        in_hazard = bool((c_feet | c_body | c_below) & MASK_HAZARD)
        in_water = bool((c_feet | c_body) & CONTENTS_WATER)
        return (hit_z, nz, in_water, in_hazard)

    def can_walk_edge(self, p1, p2, allow_jump=False):
        """Simulate stepwise Quake II movement (PM_StepSlideMove) from p1 to p2."""
        x1, y1, z1 = p1
        x2, y2, z2 = p2
        dx, dy, dz = x2 - x1, y2 - y1, z2 - z1
        hdist = math.hypot(dx, dy)
        if hdist < 1.0 and abs(dz) < 1.0:
            return False
        if hdist > 240.0:
            return False

        c1 = self.point_contents(x1, y1, z1)
        c2 = self.point_contents(x2, y2, z2)
        in_water = bool((c1 & CONTENTS_WATER) and (c2 & CONTENTS_WATER))

        test_mins = (-12.0, -12.0, -24.0)
        test_maxs = (12.0, 12.0, 30.0)

        if in_water:
            if abs(dz) > 160.0:
                return False
            frac, _, ss = self.trace_box(p1, p2, mins=test_mins, maxs=test_maxs)
            return (not ss) and frac >= 0.98

        max_up = 128.0
        if dz > max_up:
            return False
        if dz < -240.0:
            return False

        # Stepwise simulation every ~24 units (handles stairs, ramps, narrow doorways!)
        steps = max(2, int(math.ceil(hdist / 24.0)))
        cur_x, cur_y, cur_z = x1, y1, z1

        for k in range(1, steps + 1):
            t = k / steps
            nx = x1 + dx * t
            ny = y1 + dy * t

            f0, _, ss0 = self.trace_box((cur_x, cur_y, cur_z), (nx, ny, cur_z), test_mins, test_maxs)
            moved_z = cur_z
            if ss0 or f0 < 0.99:
                step_h = 22.0
                fu, _, ssu = self.trace_box((cur_x, cur_y, cur_z), (cur_x, cur_y, cur_z + step_h), test_mins, test_maxs)
                if ssu:
                    return False
                up_z = cur_z + fu * step_h
                f1, _, ss1 = self.trace_box((cur_x, cur_y, up_z), (nx, ny, up_z), test_mins, test_maxs)
                if ss1 or f1 < 0.97:
                    return False
                moved_z = up_z

            # Drop to floor from moved_z (first find safe tiny lift without hitting ceiling)
            fl, _, ssl = self.trace_box((nx, ny, moved_z), (nx, ny, moved_z + 4.0), test_mins, test_maxs)
            drop_start = moved_z + (fl * 4.0 if not ssl else 0.0)
            res = self.drop_to_floor(nx, ny, drop_start, max_drop=220.0, mins=test_mins, maxs=test_maxs)
            if res is None:
                # Allow water surface or final item node tolerance
                if k == steps and moved_z >= z2 - 24.0 and moved_z <= z2 + 220.0:
                    return True
                return False
            hz, hnz, hw, hhaz = res
            if hhaz:
                return False
            if k < steps:
                if hz < min(cur_z, z2) - 96.0 and not hw:
                    return False
                cur_x, cur_y, cur_z = nx, ny, hz
            else:
                if abs(hz - z2) <= 28.0 or (moved_z >= z2 - 24.0 and hz <= z2 + 28.0):
                    return True
                return False

        return True


def parse_vec3(s):
    parts = s.split()
    return (float(parts[0]), float(parts[1]), float(parts[2]))


def generate_nodes_for_map(pak_path, mapname, out_path):
    bsp_data = extract_bsp_from_pak(pak_path, f"maps/{mapname}.bsp")
    bsp = Q2BSP(bsp_data)

    nodes = []       # list of (x, y, z, type)
    forced_edges = []  # list of (u, v) for teleporters & platforms

    def add_node(x, y, z, ntype, min_dist=0.0):
        if len(nodes) >= MAX_NODES:
            return -1
        if min_dist > 0.0:
            md2 = min_dist * min_dist
            for idx, (nx, ny, nz, nt) in enumerate(nodes):
                if abs(nz - z) < 36.0:
                    d2 = (nx - x) ** 2 + (ny - y) ** 2 + (nz - z) ** 2
                    if d2 < md2:
                        return idx
        nodes.append((float(x), float(y), float(z), int(ntype)))
        return len(nodes) - 1

    # 1. Add item nodes FIRST (matching ACEIT_BuildItemNodeTable exact origin + 16z!)
    # Note: in Q2, items drop to floor with mins=(-15,-15,-15) -> origin.z = floor + 15,
    # then ACE adds +16 to z. We trace with item bbox (-15,-15,-15)..(15,15,15) to match droptofloor!
    item_seeds = []
    spawn_seeds = []
    teleporters = []
    tele_dests = {}
    plat_seeds = []

    plat_endpoints = []   # (pidx, cx, cy, bot_z, tidx, top_z)
    ladder_endpoints = [] # (bidx_n, tidx_n, lx, ly, lz_bot, lz_top)

    for ent in bsp.entities:
        cn = ent.get("classname", "")
        if any(cn.startswith(p) for p in ITEM_PREFIXES) and "origin" in ent:
            ox, oy, oz = parse_vec3(ent["origin"])
            frac, _, ss = bsp.trace_box((ox, oy, oz), (ox, oy, oz - 128.0),
                                        mins=(-15, -15, -15), maxs=(15, 15, 15))
            if not ss and frac < 1.0:
                oz = oz - frac * 128.0
            idx = add_node(ox, oy, oz + 16.0, NODE_ITEM, min_dist=0.0)
            if idx >= 0:
                item_seeds.append((ox, oy, oz + 16.0))
        elif cn == "info_player_deathmatch" and "origin" in ent:
            ox, oy, oz = parse_vec3(ent["origin"])
            spawn_seeds.append((ox, oy, oz + 8.0))
        elif cn == "misc_teleporter" and "origin" in ent:
            ox, oy, oz = parse_vec3(ent["origin"])
            idx = add_node(ox, oy, oz + 32.0, NODE_TELEPORTER, min_dist=0.0)
            teleporters.append((idx, ent.get("target", "")))
        elif cn == "misc_teleporter_dest" and "origin" in ent:
            ox, oy, oz = parse_vec3(ent["origin"])
            idx = add_node(ox, oy, oz + 32.0, NODE_TELEPORTER, min_dist=0.0)
            if "targetname" in ent:
                tele_dests[ent["targetname"]] = idx
            spawn_seeds.append((ox, oy, oz + 32.0))
        elif cn == "func_plat" and "model" in ent and ent["model"].startswith("*"):
            midx = int(ent["model"][1:])
            if 0 <= midx < len(bsp.models):
                m = bsp.models[midx]
                cx = (m[0] + m[3]) * 0.5
                cy = (m[1] + m[4]) * 0.5
                lip = float(ent.get("lip", "8"))
                height = float(ent.get("height", str(max(0.0, (m[5] - m[2]) - lip))))
                pz = m[2] + 64.0
                bot_z = m[5] - height + 24.0
                top_z = m[5] + 24.0
                pidx = add_node(cx, cy, pz, NODE_PLATFORM, min_dist=0.0)
                tidx = add_node(cx, cy, top_z, NODE_MOVE, min_dist=0.0)
                if pidx >= 0 and tidx >= 0:
                    forced_edges.append((pidx, tidx))
                    plat_endpoints.append((pidx, cx, cy, bot_z, tidx, top_z))
                    plat_seeds.append((cx, cy, top_z))
                    plat_seeds.append((cx, cy, bot_z))

    # Link teleporters to destinations
    for tidx, target in teleporters:
        if target in tele_dests and tidx >= 0:
            forced_edges.append((tidx, tele_dests[target]))

    # 1b. Detect ladder brushes and place bottom/top NODE_LADDER nodes
    for bidx, (contents, pls) in enumerate(bsp.brush_planes):
        if not (contents & CONTENTS_LADDER):
            continue
        # Estimate AABB from axial planes
        xs_min, xs_max = [], []
        ys_min, ys_max = [], []
        zs_min, zs_max = [], []
        for nx, ny, nz, dist in pls:
            if nx > 0.9: xs_max.append(dist)
            elif nx < -0.9: xs_min.append(-dist)
            elif ny > 0.9: ys_max.append(dist)
            elif ny < -0.9: ys_min.append(-dist)
            elif nz > 0.9: zs_max.append(dist)
            elif nz < -0.9: zs_min.append(-dist)
        if xs_min and xs_max and ys_min and ys_max and zs_min and zs_max:
            lx = 0.5 * (max(xs_min) + min(xs_max))
            ly = 0.5 * (max(ys_min) + min(ys_max))
            lz_bot = max(zs_min) + 24.0
            lz_top = min(zs_max) + 24.0
            if lz_top - lz_bot >= 40.0:
                # Offset slightly out of wall onto walkable side
                for ox, oy in ((0, 0), (24, 0), (-24, 0), (0, 24), (0, -24)):
                    if not (bsp.point_contents(lx + ox, ly + oy, lz_bot) & MASK_PLAYERSOLID):
                        bidx_n = add_node(lx + ox, ly + oy, lz_bot, NODE_LADDER, min_dist=0.0)
                        tidx_n = add_node(lx + ox, ly + oy, lz_top, NODE_LADDER, min_dist=0.0)
                        if bidx_n >= 0 and tidx_n >= 0:
                            forced_edges.append((bidx_n, tidx_n))
                            forced_edges.append((tidx_n, bidx_n))
                            ladder_endpoints.append((bidx_n, tidx_n, lx + ox, ly + oy, lz_bot, lz_top))
                            plat_seeds.append((lx + ox, ly + oy, lz_bot))
                            plat_seeds.append((lx + ox, ly + oy, lz_top))
                        break

    num_special = len(nodes)

    # 2. Flood-fill walkable ground across the arena from all spawns, items, and platforms
    GRID = 64.0
    visited_cells = set()
    queue = collections.deque()

    def cell_key(x, y, z):
        return (int(round(x / GRID)), int(round(y / GRID)), int(round(z / 48.0)))

    def try_drop(x, y, base_z):
        for dz_try in (36.0, 18.0, 4.0):
            res = bsp.drop_to_floor(x, y, base_z + dz_try, max_drop=220.0,
                                    mins=(-12.0, -12.0, -24.0), maxs=(12.0, 12.0, 30.0))
            if res is not None:
                return res
        return None

    for sx, sy, sz in spawn_seeds + item_seeds + plat_seeds:
        res = try_drop(sx, sy, sz)
        if res is None:
            continue
        hz, hnz, hw, hhaz = res
        if hhaz or (hnz < 0.7 and not hw):
            continue
        ck = cell_key(sx, sy, hz)
        if ck not in visited_cells:
            visited_cells.add(ck)
            gx = round(sx / GRID) * GRID
            gy = round(sy / GRID) * GRID
            r2 = try_drop(gx, gy, hz)
            if r2 and not r2[3] and (r2[1] >= 0.7 or r2[2]):
                px, py, pz, pw = gx, gy, r2[0], r2[2]
            else:
                px, py, pz, pw = sx, sy, hz, hw
            queue.append((px, py, pz, pw))
            add_node(px, py, pz, NODE_WATER if pw else NODE_MOVE, min_dist=84.0)

    dirs = [
        (GRID, 0), (-GRID, 0), (0, GRID), (0, -GRID),
        (GRID, GRID), (GRID, -GRID), (-GRID, GRID), (-GRID, -GRID),
    ]

    TARGET_MAX = 500
    while queue and len(visited_cells) < 5000:
        cx, cy, cz, cw = queue.popleft()
        for dx, dy in dirs:
            nx, ny = cx + dx, cy + dy
            res = try_drop(nx, ny, cz)
            if res is None:
                continue
            hz, hnz, hw, hhaz = res
            if hhaz or (hnz < 0.7 and not hw):
                continue
            if not bsp.can_walk_edge((cx, cy, cz), (nx, ny, hz)):
                continue
            ck = cell_key(nx, ny, hz)
            if ck in visited_cells:
                continue
            visited_cells.add(ck)
            if len(nodes) < TARGET_MAX:
                add_node(nx, ny, hz, NODE_WATER if hw else NODE_MOVE, min_dist=92.0)
            queue.append((nx, ny, hz, hw))

    numnodes = len(nodes)

    # 3. Build directed adjacency graph
    adj = [set() for _ in range(numnodes)]
    for u, v in forced_edges:
        if 0 <= u < numnodes and 0 <= v < numnodes and u != v:
            adj[u].add(v)

    # Connect platforms and ladders to nearby walkable floor nodes
    for pidx, cx, cy, bot_z, tidx, top_z in plat_endpoints:
        for j, (x2, y2, z2, t2) in enumerate(nodes):
            if j in (pidx, tidx):
                continue
            hd = math.hypot(x2 - cx, y2 - cy)
            if hd <= 176.0 and abs(z2 - bot_z) <= 64.0:
                f, _, ss = bsp.trace_box((x2, y2, z2 + 12), (cx, cy, bot_z + 12),
                                         mins=(-8, -8, -8), maxs=(8, 8, 8))
                if not ss and f >= 0.95:
                    adj[j].add(pidx)
                    adj[pidx].add(j)
            if hd <= 176.0 and abs(z2 - top_z) <= 56.0:
                f, _, ss = bsp.trace_box((cx, cy, top_z + 12), (x2, y2, z2 + 12),
                                         mins=(-8, -8, -8), maxs=(8, 8, 8))
                if not ss and f >= 0.95:
                    adj[tidx].add(j)
                    adj[j].add(tidx)

    for bidx_n, tidx_n, lx, ly, lz_bot, lz_top in ladder_endpoints:
        for j, (x2, y2, z2, t2) in enumerate(nodes):
            if j in (bidx_n, tidx_n):
                continue
            hd = math.hypot(x2 - lx, y2 - ly)
            if hd <= 128.0 and abs(z2 - lz_bot) <= 48.0:
                adj[j].add(bidx_n)
                adj[bidx_n].add(j)
            if hd <= 128.0 and abs(z2 - lz_top) <= 48.0:
                adj[tidx_n].add(j)
                adj[j].add(tidx_n)

    # Spatial bucket for fast neighbor queries
    BUCKET = 220.0
    buckets = collections.defaultdict(list)
    for i, (x, y, z, t) in enumerate(nodes):
        buckets[(int(x // BUCKET), int(y // BUCKET))].append(i)

    for i, (x1, y1, z1, t1) in enumerate(nodes):
        bx, by = int(x1 // BUCKET), int(y1 // BUCKET)
        for ox in (-1, 0, 1):
            for oy in (-1, 0, 1):
                for j in buckets.get((bx + ox, by + oy), ()):
                    if i == j or j in adj[i]:
                        continue
                    x2, y2, z2, t2 = nodes[j]
                    if bsp.can_walk_edge((x1, y1, z1), (x2, y2, z2)):
                        adj[i].add(j)
                    else:
                        # Safe jump / drop-across-gap link (clear airborne arc)
                        hd = math.hypot(x2 - x1, y2 - y1)
                        dz = z2 - z1
                        if 24.0 <= hd <= 156.0 and -180.0 <= dz <= 42.0:
                            apex_z = max(z1, z2) + 32.0
                            mx, my = 0.5 * (x1 + x2), 0.5 * (y1 + y2)
                            f1, _, ss1 = bsp.trace_box((x1, y1, z1 + 16), (mx, my, apex_z),
                                                       mins=(-12, -12, -16), maxs=(12, 12, 24))
                            if not ss1 and f1 >= 0.98:
                                f2, _, ss2 = bsp.trace_box((mx, my, apex_z), (x2, y2, z2 + 16),
                                                           mins=(-12, -12, -16), maxs=(12, 12, 24))
                                if not ss2 and f2 >= 0.98:
                                    adj[i].add(j)

    # 4. Compute all-pairs shortest paths via BFS from each node -> next-hop path_table
    path_table = [[-1] * numnodes for _ in range(numnodes)]
    for src in range(numnodes):
        # BFS to find shortest hop path (with distance tie-break via simple BFS)
        first_hop = [-1] * numnodes
        q = collections.deque()
        for nb in adj[src]:
            first_hop[nb] = nb
            q.append(nb)
        while q:
            u = q.popleft()
            fh = first_hop[u]
            for v in adj[u]:
                if v != src and first_hop[v] == -1:
                    first_hop[v] = fh
                    q.append(v)
        path_table[src] = first_hop

    # Stats
    reachable = sum(1 for i in range(numnodes) for j in range(numnodes) if i != j and path_table[i][j] != -1)
    total_pairs = max(1, numnodes * (numnodes - 1))
    edges_count = sum(len(a) for a in adj)

    # 5. Write ACE Bot v1 .nod binary file
    # Header: version(int=1), numnodes(int), num_items(int=0; rebuilt live by ACEIT_BuildItemNodeTable(true))
    os.makedirs(os.path.dirname(out_path), exist_ok=True)
    with open(out_path, "wb") as f:
        f.write(struct.pack("<iii", 1, numnodes, 0))
        for x, y, z, t in nodes:
            f.write(struct.pack("<fffi", x, y, z, t))
        for i in range(numnodes):
            f.write(struct.pack(f"<{numnodes}h", *path_table[i]))

    print(
        f"{mapname}: {numnodes} nodes ({num_special} items/plats/teles), "
        f"{edges_count} edges, {100.0 * reachable / total_pairs:.1f}% pairs reachable -> {out_path} ({os.path.getsize(out_path)} B)"
    )


def main():
    pak1 = sys.argv[1]
    out_dir = sys.argv[2]
    maps = sys.argv[3:] if len(sys.argv) > 3 else [f"q2dm{i}" for i in range(2, 9)]
    for m in maps:
        generate_nodes_for_map(pak1, m, os.path.join(out_dir, f"{m}.nod"))


if __name__ == "__main__":
    main()
