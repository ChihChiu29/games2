#!/usr/bin/env python3
"""
Hand-crafted 16-bit arcade pixel-art generator for KURO (Violet-Flame Outcast).
Inspired by SNK Neo Geo / KOF pixel art (Iori-inspired original silhouette) at 40-46px height.

Outputs simplified-schema JSONs directly to soulfist/assets_src/anims/kuro_*.json.
"""
import json
import math
import os

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT_DIR = os.path.join(ROOT, "assets_src", "anims")

# ---------------------------------------------------------------------------
# Hand-pixelled KURO Head Stamps (facing RIGHT, 14x11)
# Sharp swept crimson-burgundy bangs, spiky nape locks, fierce shadowed eye!
# ---------------------------------------------------------------------------
HEAD_FWD = [
    "....KKKKKK....",
    "..KKHRrrRHK...",
    ".KHRrRRRRrHK..",
    "KHHrRRRRrrRHK.",
    "KKHHHRRRHRrRHK",
    "..KKHHRssKrrK.",
    "...KHsKssPRHK.",
    "....KsssssKK..",
    "....KSsssSK...",
    ".....KSSSK....",
    "......KKK.....",
]

HEAD_UP = [
    ".....KKKKK....",
    "...KKHRrRHK...",
    "..KHRrRRrRHK..",
    ".KHHrRRrRHsK..",
    "KKHHHRRHHsPK..",
    "..KKHHRssssK..",
    "...KHsssssK...",
    "....KSsssSK...",
    ".....KSSKK....",
    "......KK......",
]

HEAD_LOW = [
    ".....KKKKKK...",
    "...KKHRrrRHK..",
    "..KHRrRRRRrHK.",
    ".KHHrRRRRrrRHK",
    "KKHHHRRRHRrrHK",
    "..KKHHRKssPRHK",
    "....KHSssssKK.",
    ".....KSsssK...",
    "......KKKK....",
]

HEAD_BACK = [
    "....KKKKKK....",
    "..KKHRrrRHK...",
    ".KHRrRRRRrHK..",
    "KHHrRRRRrrRHK.",
    "KKHHHRRRRHRHK.",
    "..KKHHRRHHHK..",
    "...KHHRHHHK...",
    "....KHHHHK....",
    ".....KKKK.....",
]


class PixelCanvas:
    def __init__(self, w, h):
        self.w = w
        self.h = h
        self.grid = [["."] * w for _ in range(h)]

    def set(self, x, y, ch):
        xi, yi = int(round(x)), int(round(y))
        if 0 <= xi < self.w and 0 <= yi < self.h:
            self.grid[yi][xi] = ch

    def stamp(self, rows, cx, cy):
        sh = len(rows)
        sw = len(rows[0])
        x0 = int(round(cx - sw / 2))
        y0 = int(round(cy - sh / 2))
        for ry, row in enumerate(rows):
            for rx, ch in enumerate(row):
                if ch != ".":
                    self.set(x0 + rx, y0 + ry, ch)

    def draw_disc(self, cx, cy, r, ch):
        ri = int(math.ceil(r))
        for oy in range(-ri, ri + 1):
            for ox in range(-ri, ri + 1):
                if ox * ox + oy * oy <= r * r + 0.15:
                    self.set(cx + ox, cy + oy, ch)

    def draw_segment(self, x0, y0, x1, y1, r, ch):
        dist = max(1.0, math.hypot(x1 - x0, y1 - y0))
        steps = int(dist * 2.5) + 1
        for i in range(steps + 1):
            t = i / steps
            self.draw_disc(x0 + (x1 - x0) * t, y0 + (y1 - y0) * t, r, ch)

    def draw_tapered_limb(self, x0, y0, x1, y1, r0, r1, shade_triple, outline_dark=True):
        lit, mid, dark = shade_triple
        pts = {}
        dist = max(1.0, math.hypot(x1 - x0, y1 - y0))
        steps = int(dist * 3) + 2
        dx = (x1 - x0) / dist
        dy = (y1 - y0) / dist
        nx, ny = -dy, dx
        if nx + ny > 0:
            nx, ny = -nx, -ny

        for i in range(steps + 1):
            t = i / steps
            px = x0 + (x1 - x0) * t
            py = y0 + (y1 - y0) * t
            r = r0 + (r1 - r0) * t
            ri = int(math.ceil(r)) + 1
            for oy in range(-ri, ri + 1):
                for ox in range(-ri, ri + 1):
                    gx = int(round(px)) + ox
                    gy = int(round(py)) + oy
                    if 0 <= gx < self.w and 0 <= gy < self.h:
                        d2 = (gx - px) ** 2 + (gy - py) ** 2
                        if d2 <= r * r:
                            pts[(gx, gy)] = ((gx - px) * nx + (gy - py) * ny, r)

        if outline_dark:
            for gx, gy in pts:
                for ox, oy in ((-1, 0), (1, 0), (0, -1), (0, 1)):
                    ax, ay = gx + ox, gy + oy
                    if 0 <= ax < self.w and 0 <= ay < self.h and (ax, ay) not in pts:
                        if self.grid[ay][ax] != ".":
                            self.grid[ay][ax] = "K"

        for (gx, gy), (dot, r) in pts.items():
            if r <= 1.1:
                col = mid
            elif dot > r * 0.24:
                col = lit
            elif dot < -r * 0.22:
                col = dark
            else:
                col = mid
            self.grid[gy][gx] = col

    def draw_poly_shaded(self, poly, shade_triple, outline_existing=True):
        lit, mid, dark = shade_triple
        ys = [p[1] for p in poly]
        xs = [p[0] for p in poly]
        miny = max(0, int(math.floor(min(ys))))
        maxy = min(self.h - 1, int(math.ceil(max(ys))))
        minx = max(0, int(math.floor(min(xs))))
        maxx = min(self.w - 1, int(math.ceil(max(xs))))
        cx = sum(xs) / len(xs)
        cy = sum(ys) / len(ys)
        rx = max(1.5, (maxx - minx) / 2.0)
        ry = max(1.5, (maxy - miny) / 2.0)

        filled = set()
        n = len(poly)
        for y in range(miny, maxy + 1):
            for x in range(minx, maxx + 1):
                inside = False
                j = n - 1
                for i in range(n):
                    xi, yi = poly[i]
                    xj, yj = poly[j]
                    if ((yi > y) != (yj > y)) and (x < (xj - xi) * (y - yi) / (yj - yi + 1e-9) + xi):
                        inside = not inside
                    j = i
                if inside:
                    filled.add((x, y))

        if outline_existing:
            for gx, gy in filled:
                for ox, oy in ((-1, 0), (1, 0), (0, -1), (0, 1)):
                    ax, ay = gx + ox, gy + oy
                    if 0 <= ax < self.w and 0 <= ay < self.h and (ax, ay) not in filled:
                        if self.grid[ay][ax] != ".":
                            self.grid[ay][ax] = "K"

        for gx, gy in filled:
            score = -((gx - cx) / rx) * 0.45 - ((gy - cy) / ry) * 0.55
            if score > 0.28:
                col = lit
            elif score < -0.22:
                col = dark
            else:
                col = mid
            self.grid[gy][gx] = col

    def draw_boot(self, ankle_x, ankle_y, toe_dx=3.8, toe_dy=0.0):
        ax, ay = ankle_x, ankle_y
        self.draw_tapered_limb(ax, ay - 2.2, ax, ay + 1.5, 2.3, 2.4, ("W", "H", "O"), outline_dark=False)
        self.draw_tapered_limb(ax - 1.2, ay + 1.5, ax + toe_dx, ay + 1.5 + toe_dy, 1.9, 1.4, ("W", "H", "O"), outline_dark=False)
        self.set(ax + 0.5, ay - 0.5, "M")
        self.set(ax + toe_dx * 0.5, ay + 1.0 + toe_dy * 0.5, "W")

    def draw_claw_hand(self, hx, hy, angle_deg, flame=False):
        """Draw KURO's hooked beast-claw hand (solid palm + curved talons)."""
        rad = math.radians(angle_deg)
        ca, sa = math.cos(rad), math.sin(rad)
        # Sculpted palm
        self.draw_tapered_limb(hx - ca * 0.8, hy - sa * 0.8, hx + ca * 1.6, hy + sa * 1.6, 1.8, 1.6, ("s", "s", "S"), outline_dark=False)
        # Curved hooked fingers (upper claw + lower thumb-claw)
        for spread, hook in ((-24, 18), (4, 14), (32, -16)):
            r1 = math.radians(angle_deg + spread)
            r2 = math.radians(angle_deg + spread + hook)
            mx = hx + math.cos(r1) * 2.2
            my = hy + math.sin(r1) * 2.2
            tx = mx + math.cos(r2) * 1.3
            ty = my + math.sin(r2) * 1.3
            self.set(mx, my, "s")
            self.set(tx, ty, "S")
        if flame:
            # Subtle violet flame wisp curling off knuckles
            self.set(hx + ca * 2.8, hy + sa * 2.8, "Y")
            self.set(hx + ca * 3.8 - sa * 1.0, hy + sa * 3.8 + ca * 1.0, "G")
            self.set(hx + ca * 2.2 + sa * 1.6, hy + sa * 2.2 - ca * 1.6, "G")

    def apply_ink_outline(self, skip_vfx=True):
        vfx = {"G", "Y"} if skip_vfx else set()
        to_ink = []
        for y in range(self.h):
            for x in range(self.w):
                if self.grid[y][x] == ".":
                    for ox, oy in ((-1, 0), (1, 0), (0, -1), (0, 1)):
                        nx, ny = x + ox, y + oy
                        if 0 <= nx < self.w and 0 <= ny < self.h:
                            ch = self.grid[ny][nx]
                            if ch != "." and ch != "K" and ch not in vfx:
                                to_ink.append((x, y))
                                break
        for x, y in to_ink:
            self.grid[y][x] = "K"

    def draw_claw_arc(self, cx, cy, rx, ry, a0_deg, a1_deg, strands=3, thick=1.35):
        """Draw smooth, continuous, razor-sharp KOF-style curved claw-slash ribbons."""
        steps = 40
        for s_idx in range(strands):
            dr = (s_idx - (strands - 1) / 2.0) * 3.2
            pts = []
            for i in range(steps + 1):
                t = i / steps
                ang = math.radians(a0_deg + (a1_deg - a0_deg) * t)
                px = cx + math.cos(ang) * (rx + dr)
                py = cy + math.sin(ang) * (ry + dr)
                env = math.sin(math.pi * t) ** 0.7
                pts.append((px, py, t, env))
            # Pass 1: Continuous outer violet ribbon (G)
            for i in range(len(pts) - 1):
                x0, y0, t0, e0 = pts[i]
                x1, y1, t1, e1 = pts[i + 1]
                if e0 > 0.12:
                    self.draw_segment(x0, y0, x1, y1, thick * e0, "G")
            # Pass 2: Bright magenta/pink core (Y)
            for i in range(len(pts) - 1):
                x0, y0, t0, e0 = pts[i]
                x1, y1, t1, e1 = pts[i + 1]
                if e0 > 0.30:
                    self.draw_segment(x0, y0, x1, y1, max(0.35, thick * 0.52 * e0), "Y")
            # Pass 3: White-hot leading razor edge (P)
            for i in range(len(pts) - 1):
                x0, y0, t0, e0 = pts[i]
                x1, y1, t1, e1 = pts[i + 1]
                if 0.58 < t0 < 0.93:
                    self.draw_segment(x0, y0, x1, y1, 0.35, "P")

    def draw_flame_tongue(self, x0, y0, x1, y1, base_r, tip_r=0.4, curl=2.0, embers=True):
        """Draw a tapered, curling SNK-style violet flame tongue."""
        dist = max(1.0, math.hypot(x1 - x0, y1 - y0))
        steps = int(dist * 2.5) + 4
        dx, dy = (x1 - x0) / dist, (y1 - y0) / dist
        nx, ny = -dy, dx

        for i in range(steps + 1):
            t = i / steps
            wave = math.sin(t * math.pi * 2.0) * curl * t
            px = x0 + (x1 - x0) * t + nx * wave
            py = y0 + (y1 - y0) * t + ny * wave
            r = base_r * ((1.0 - t) ** 0.78) + tip_r * t
            self.draw_disc(px, py, r, "G")

        for i in range(int(steps * 0.85)):
            t = i / steps
            wave = math.sin(t * math.pi * 2.0) * curl * t
            px = x0 + (x1 - x0) * t + nx * wave
            py = y0 + (y1 - y0) * t + ny * wave
            r = max(0.0, (base_r * 0.60) * ((1.0 - t) ** 0.85))
            if r >= 0.45:
                self.draw_disc(px, py, r, "Y")

        for i in range(int(steps * 0.45)):
            t = i / steps
            px = x0 + (x1 - x0) * t
            py = y0 + (y1 - y0) * t
            r = max(0.0, (base_r * 0.30) * (1.0 - t * 1.8))
            if r >= 0.4:
                self.draw_disc(px, py, r, "P")

        if embers:
            self.set(x1 + dx * 2.0 + nx * 1.5, y1 + dy * 2.0 + ny * 1.5, "Y")
            self.set(x1 + dx * 3.8 - nx * 1.8, y1 + dy * 3.8 - ny * 1.8, "G")
            self.set(x1 + dx * 5.2 + nx * 0.6, y1 + dy * 5.2 + ny * 0.6, "G")

    def draw_speed_lines(self, x0, y0, length, count=3, spacing=4, col="G"):
        for i in range(count):
            yy = y0 + (i - count // 2) * spacing
            l = length - abs(i - count // 2) * 3
            for k in range(max(2, int(l))):
                c = "Y" if k < 2 else col
                self.set(x0 - k, yy, c)

    def rows(self):
        return ["".join(r) for r in self.grid]


def draw_kuro_pose(
    w, h, anchor_x,
    hip, sh,
    bl_knee, bl_foot,
    fl_knee, fl_foot,
    ba_elb, ba_hand,
    fa_elb, fa_hand,
    head="FWD",
    head_off=(0.5, -6.5),
    ba_ang=15, fa_ang=0,
    ba_flame=False, fa_flame=False,
    coat_dx=-5.5, coat_dy=3.5,
    fl_toe=(3.8, 0.0), bl_toe=(3.2, 0.0),
    vfx_fn=None,
    vfx_under_fn=None,
):
    """Render KURO from anatomical joint coordinates with tailored 16-bit shading."""
    cv = PixelCanvas(w, h)

    if vfx_under_fn:
        vfx_under_fn(cv)

    hx, hy = hip
    sx, sy = sh

    # 1. Back arm
    cv.draw_tapered_limb(sx - 2.2, sy + 1.0, ba_elb[0], ba_elb[1], 2.3, 2.0, ("B", "D", "D"), outline_dark=False)
    cv.draw_tapered_limb(ba_elb[0], ba_elb[1], ba_hand[0], ba_hand[1], 1.9, 1.5, ("B", "D", "D"), outline_dark=False)
    cv.draw_claw_hand(ba_hand[0], ba_hand[1], ba_ang, flame=ba_flame)

    # 2. Back leg (crimson combat pants, darker shade)
    cv.draw_tapered_limb(hx - 1.5, hy + 1.0, bl_knee[0], bl_knee[1], 2.9, 2.4, ("R", "H", "H"), outline_dark=True)
    cv.draw_tapered_limb(bl_knee[0], bl_knee[1], bl_foot[0], bl_foot[1], 2.3, 1.8, ("R", "H", "H"), outline_dark=False)
    cv.draw_boot(bl_foot[0], bl_foot[1], bl_toe[0], bl_toe[1])

    # 3. Fluttering white dress-shirt coattail — sweeps cleanly ABOVE/BEHIND the back hip!
    tail_poly = [
        (hx - 3.8, hy - 0.5),
        (hx + 1.2, hy + 0.5),
        (hx - 1.5 + coat_dx * 0.85, hy + 4.0 + coat_dy * 0.55),
        (hx - 4.8 + coat_dx, hy + 2.5 + coat_dy * 0.35),
    ]
    cv.draw_poly_shaded(tail_poly, ("P", "P", "M"), outline_existing=True)

    # 4. Torso: broad-shouldered cropped dark-violet jacket + white dress shirt V + belt
    vx, vy = sx - hx, sy - hy
    vlen = max(1.0, math.hypot(vx, vy))
    px, py = -vy / vlen, vx / vlen
    if px < 0:
        px, py = -px, -py

    torso_poly = [
        (sx - px * 5.2, sy - py * 5.2 - 1.0),
        (sx + px * 5.4, sy + py * 5.4 - 1.0),
        (hx + px * 4.0, hy + py * 4.0 + 1.0),
        (hx - px * 4.0, hy - py * 4.0 + 1.0),
    ]
    cv.draw_poly_shaded(torso_poly, ("L", "B", "D"), outline_existing=True)

    # Crisp white inner dress shirt V-front & hem
    shirt_poly = [
        (sx + px * 0.4, sy + py * 0.4),
        (sx + px * 4.0, sy + py * 4.0 + 0.4),
        (hx + px * 3.0, hy + py * 3.0 + 1.8),
        (hx - px * 0.2, hy - py * 0.2 + 1.8),
    ]
    cv.draw_poly_shaded(shirt_poly, ("P", "P", "M"), outline_existing=False)

    # High collar & silver jacket clasp
    cv.draw_tapered_limb(sx - px * 3.8, sy - 1.6, sx + px * 1.6, sy - 2.0, 1.5, 1.2, ("L", "B", "D"), outline_dark=False)
    cv.set(sx + px * 0.2, sy + 2.2, "M")

    # Leather belt + silver buckle
    cv.draw_tapered_limb(hx - px * 3.8, hy + 0.9, hx + px * 3.9, hy + 0.9, 1.1, 1.1, ("O", "O", "K"), outline_dark=False)
    cv.set(hx + px * 1.6, hy + 0.9, "M")

    # 5. Front leg (bright crimson pants + signature dark thigh strap)
    cv.draw_tapered_limb(hx + 1.5, hy + 1.2, fl_knee[0], fl_knee[1], 3.1, 2.5, ("r", "R", "H"), outline_dark=True)
    mx = (hx + 1.5 + fl_knee[0]) * 0.5
    my = (hy + 1.2 + fl_knee[1]) * 0.5
    cv.draw_tapered_limb(mx - 1.8, my - 1.0, mx + 1.8, my + 1.0, 0.9, 0.9, ("O", "O", "K"), outline_dark=False)
    cv.set(mx, my, "M")
    cv.draw_tapered_limb(fl_knee[0], fl_knee[1], fl_foot[0], fl_foot[1], 2.4, 1.9, ("r", "R", "H"), outline_dark=False)
    cv.draw_boot(fl_foot[0], fl_foot[1], fl_toe[0], fl_toe[1])

    # 6. Head (hand-pixelled stamp)
    stamps = {"FWD": HEAD_FWD, "UP": HEAD_UP, "LOW": HEAD_LOW, "BACK": HEAD_BACK}
    cv.stamp(stamps[head], sx + head_off[0], sy + head_off[1])

    # 7. Front arm (lit jacket sleeve + white cuff + hooked claw hand)
    cv.draw_tapered_limb(sx + 1.8, sy + 1.0, fa_elb[0], fa_elb[1], 2.5, 2.1, ("L", "B", "D"), outline_dark=True)
    cv.draw_tapered_limb(fa_elb[0], fa_elb[1], fa_hand[0], fa_hand[1], 2.1, 1.6, ("L", "B", "D"), outline_dark=False)
    wx = fa_hand[0] - (fa_hand[0] - fa_elb[0]) * 0.22
    wy = fa_hand[1] - (fa_hand[1] - fa_elb[1]) * 0.22
    cv.set(wx, wy, "P")
    cv.draw_claw_hand(fa_hand[0], fa_hand[1], fa_ang, flame=fa_flame)

    # 8. Crisp 1px ink outline around body
    cv.apply_ink_outline(skip_vfx=True)

    # 9. Foreground VFX drawn cleanly on top
    if vfx_fn:
        vfx_fn(cv)

    return cv.rows()


def make_anim(anim_id, category, context, hit_outcome, dmg, poise, hitstop, hitbox, frames):
    return {
        "anim_id": anim_id,
        "character": "CHAR_KURO",
        "family": "FAM_UNARMED",
        "category": category,
        "context": context,
        "hit_outcome": hit_outcome,
        "dmg": dmg,
        "poise": poise,
        "hitstop": hitstop,
        "hitbox": hitbox,
        "frames": frames,
    }


def build_all_kuro():
    anims = []

    # 1. kuro_r1_rake — Quick Outward Violet Claw Rake
    w, h, ax = 54, 42, 18
    anims.append(make_anim(
        "kuro_r1_rake", "R1", "GROUND", "STUN", 9, 14, 2,
        {"x": 8, "y": -32, "w": 24, "h": 16},
        [
            {
                "frames": 3, "vx": 0.4, "anchor_x": ax,
                "rows": draw_kuro_pose(
                    w, h, ax,
                    hip=(16, 25), sh=(18, 15),
                    bl_knee=(12, 32), bl_foot=(9, 39),
                    fl_knee=(22, 32), fl_foot=(24, 39),
                    ba_elb=(13, 19), ba_hand=(18, 22),
                    fa_elb=(12, 17), fa_hand=(10, 14),
                    head="FWD", ba_ang=10, fa_ang=-150, fa_flame=True, coat_dx=-4.0,
                )
            },
            {
                "frames": 3, "vx": 1.6, "active": True, "anchor_x": ax,
                "rows": draw_kuro_pose(
                    w, h, ax,
                    hip=(19, 26), sh=(24, 15),
                    bl_knee=(14, 33), bl_foot=(9, 39),
                    fl_knee=(26, 33), fl_foot=(28, 39),
                    ba_elb=(15, 20), ba_hand=(11, 23),
                    fa_elb=(30, 17), fa_hand=(36, 16),
                    head="LOW", ba_ang=150, fa_ang=0, fa_flame=True, coat_dx=-7.0,
                    vfx_fn=lambda cv: cv.draw_claw_arc(25, 19, 17, 11, -55, 25, strands=3, thick=1.35),
                )
            },
            {
                "frames": 4, "vx": 0.2, "cancel": True, "anchor_x": ax,
                "rows": draw_kuro_pose(
                    w, h, ax,
                    hip=(18, 25), sh=(21, 15),
                    bl_knee=(13, 32), bl_foot=(10, 39),
                    fl_knee=(24, 32), fl_foot=(26, 39),
                    ba_elb=(14, 20), ba_hand=(17, 22),
                    fa_elb=(26, 19), fa_hand=(31, 21),
                    head="FWD", ba_ang=20, fa_ang=25, coat_dx=-4.5,
                )
            },
        ]
    ))

    # 2. kuro_r1_backclaw — Whipping Reverse Backhand Slash
    anims.append(make_anim(
        "kuro_r1_backclaw", "R1", "GROUND", "STUN", 11, 16, 3,
        {"x": 8, "y": -32, "w": 26, "h": 18},
        [
            {
                "frames": 3, "vx": 0.5, "anchor_x": ax,
                "rows": draw_kuro_pose(
                    w, h, ax,
                    hip=(17, 26), sh=(21, 16),
                    bl_knee=(12, 33), bl_foot=(9, 39),
                    fl_knee=(23, 32), fl_foot=(25, 39),
                    ba_elb=(15, 21), ba_hand=(12, 24),
                    fa_elb=(17, 21), fa_hand=(14, 25),
                    head="LOW", ba_ang=150, fa_ang=140, fa_flame=True, coat_dx=-4.5,
                )
            },
            {
                "frames": 3, "vx": 1.8, "active": True, "anchor_x": ax,
                "rows": draw_kuro_pose(
                    w, h, ax,
                    hip=(20, 25), sh=(24, 14),
                    bl_knee=(14, 32), bl_foot=(9, 39),
                    fl_knee=(27, 32), fl_foot=(30, 39),
                    ba_elb=(15, 19), ba_hand=(10, 17),
                    fa_elb=(30, 13), fa_hand=(38, 10),
                    head="UP", ba_ang=170, fa_ang=-25, fa_flame=True, coat_dx=-7.5,
                    vfx_fn=lambda cv: cv.draw_claw_arc(25, 20, 19, 14, 35, -55, strands=3, thick=1.4),
                )
            },
            {
                "frames": 4, "vx": 0.3, "cancel": True, "anchor_x": ax,
                "rows": draw_kuro_pose(
                    w, h, ax,
                    hip=(18, 25), sh=(21, 15),
                    bl_knee=(13, 32), bl_foot=(10, 39),
                    fl_knee=(24, 32), fl_foot=(27, 39),
                    ba_elb=(14, 20), ba_hand=(12, 22),
                    fa_elb=(27, 15), fa_hand=(33, 14),
                    head="FWD", ba_ang=160, fa_ang=-10, coat_dx=-4.5,
                )
            },
        ]
    ))

    # 3. kuro_r1_xrend — Ferocious Two-Handed X-Cross Violet Rend (Finisher)
    w, h, ax = 58, 42, 18
    anims.append(make_anim(
        "kuro_r1_xrend", "R1", "GROUND", "KNOCKBACK", 17, 26, 5,
        {"x": 8, "y": -34, "w": 30, "h": 22},
        [
            {
                "frames": 4, "vx": 0.6, "anchor_x": ax,
                "rows": draw_kuro_pose(
                    w, h, ax,
                    hip=(16, 26), sh=(18, 16),
                    bl_knee=(11, 33), bl_foot=(8, 39),
                    fl_knee=(22, 33), fl_foot=(24, 39),
                    ba_elb=(19, 20), ba_hand=(24, 15),
                    fa_elb=(19, 17), fa_hand=(24, 22),
                    head="LOW", ba_ang=-35, fa_ang=35, ba_flame=True, fa_flame=True, coat_dx=-4.5,
                )
            },
            {
                "frames": 4, "vx": 2.4, "active": True, "anchor_x": ax,
                "rows": draw_kuro_pose(
                    w, h, ax,
                    hip=(21, 26), sh=(26, 15),
                    bl_knee=(15, 33), bl_foot=(9, 39),
                    fl_knee=(28, 33), fl_foot=(31, 39),
                    ba_elb=(31, 13), ba_hand=(38, 9),
                    fa_elb=(31, 20), fa_hand=(38, 25),
                    head="LOW", ba_ang=-25, fa_ang=25, ba_flame=True, fa_flame=True, coat_dx=-8.0,
                    vfx_fn=lambda cv: (
                        cv.draw_claw_arc(28, 19, 20, 14, -60, 45, strands=3, thick=1.35),
                        cv.draw_claw_arc(28, 19, 20, 14, 55, -50, strands=3, thick=1.35),
                    ),
                )
            },
            {
                "frames": 4, "vx": 0.6, "anchor_x": ax,
                "rows": draw_kuro_pose(
                    w, h, ax,
                    hip=(20, 26), sh=(24, 15),
                    bl_knee=(14, 33), bl_foot=(10, 39),
                    fl_knee=(27, 33), fl_foot=(29, 39),
                    ba_elb=(28, 12), ba_hand=(35, 10),
                    fa_elb=(28, 22), fa_hand=(34, 27),
                    head="FWD", ba_ang=-15, fa_ang=35, fa_flame=True, coat_dx=-6.0,
                    vfx_fn=lambda cv: cv.draw_flame_tongue(34, 18, 49, 12, 3.0, curl=1.8),
                )
            },
            {
                "frames": 5, "vx": 0.0, "cancel": True, "anchor_x": ax,
                "rows": draw_kuro_pose(
                    w, h, ax,
                    hip=(18, 25), sh=(20, 15),
                    bl_knee=(13, 32), bl_foot=(10, 39),
                    fl_knee=(24, 32), fl_foot=(26, 39),
                    ba_elb=(15, 20), ba_hand=(18, 22),
                    fa_elb=(24, 19), fa_hand=(29, 20),
                    head="FWD", ba_ang=15, fa_ang=10, coat_dx=-4.5,
                )
            },
        ]
    ))

    # 4. kuro_r2_knee_crush — Heavy Lunging Knee + Downward Claw Crush
    w, h, ax = 54, 42, 18
    anims.append(make_anim(
        "kuro_r2_knee_crush", "R2", "GROUND", "STAGGER", 20, 34, 6,
        {"x": 8, "y": -32, "w": 26, "h": 24},
        [
            {
                "frames": 5, "vx": 0.5, "anchor_x": ax,
                "rows": draw_kuro_pose(
                    w, h, ax,
                    hip=(16, 27), sh=(15, 17),
                    bl_knee=(11, 33), bl_foot=(9, 39),
                    fl_knee=(21, 33), fl_foot=(22, 39),
                    ba_elb=(12, 13), ba_hand=(16, 9),
                    fa_elb=(14, 11), fa_hand=(18, 7),
                    head="LOW", ba_ang=-40, fa_ang=-50, fa_flame=True, coat_dx=-4.0,
                )
            },
            {
                "frames": 4, "vx": 2.6, "active": True, "armor": True, "anchor_x": ax,
                "rows": draw_kuro_pose(
                    w, h, ax,
                    hip=(21, 24), sh=(24, 14),
                    bl_knee=(15, 32), bl_foot=(10, 39),
                    fl_knee=(31, 23), fl_foot=(26, 33),
                    ba_elb=(17, 19), ba_hand=(13, 22),
                    fa_elb=(28, 12), fa_hand=(35, 18),
                    head="LOW", ba_ang=150, fa_ang=45, fa_flame=True, coat_dx=-8.0,
                    vfx_fn=lambda cv: cv.draw_claw_arc(27, 21, 16, 15, -75, 55, strands=3, thick=1.4),
                )
            },
            {
                "frames": 5, "vx": 0.8, "active": True, "anchor_x": ax,
                "rows": draw_kuro_pose(
                    w, h, ax,
                    hip=(21, 27), sh=(26, 17),
                    bl_knee=(15, 33), bl_foot=(10, 39),
                    fl_knee=(28, 33), fl_foot=(31, 39),
                    ba_elb=(18, 21), ba_hand=(14, 24),
                    fa_elb=(31, 23), fa_hand=(37, 30),
                    head="LOW", ba_ang=150, fa_ang=60, fa_flame=True, coat_dx=-7.0,
                    vfx_fn=lambda cv: cv.draw_flame_tongue(35, 32, 47, 21, 3.2, curl=1.6),
                )
            },
            {
                "frames": 6, "vx": 0.0, "cancel": True, "anchor_x": ax,
                "rows": draw_kuro_pose(
                    w, h, ax,
                    hip=(18, 25), sh=(21, 15),
                    bl_knee=(13, 32), bl_foot=(10, 39),
                    fl_knee=(24, 32), fl_foot=(26, 39),
                    ba_elb=(15, 20), ba_hand=(18, 22),
                    fa_elb=(25, 20), fa_hand=(30, 22),
                    head="FWD", ba_ang=15, fa_ang=20, coat_dx=-4.5,
                )
            },
        ]
    ))

    # 5. kuro_air_claw — Mid-Air Diagonal Diving Claw Slash
    w, h, ax = 54, 42, 20
    anims.append(make_anim(
        "kuro_air_claw", "Air", "AIR_ONLY", "STUN", 13, 18, 4,
        {"x": 6, "y": -28, "w": 26, "h": 22},
        [
            {
                "frames": 3, "vx": 1.0, "vz": 0.5, "anchor_x": ax,
                "rows": draw_kuro_pose(
                    w, h, ax,
                    hip=(18, 20), sh=(20, 11),
                    bl_knee=(14, 27), bl_foot=(10, 31),
                    fl_knee=(25, 25), fl_foot=(21, 31),
                    ba_elb=(14, 15), ba_hand=(11, 18),
                    fa_elb=(16, 10), fa_hand=(21, 7),
                    head="LOW", ba_ang=145, fa_ang=-35, fa_flame=True, coat_dx=-6.0, coat_dy=-2.0,
                )
            },
            {
                "frames": 5, "vx": 1.8, "vz": -0.6, "active": True, "anchor_x": ax,
                "rows": draw_kuro_pose(
                    w, h, ax,
                    hip=(20, 21), sh=(25, 13),
                    bl_knee=(14, 26), bl_foot=(9, 29),
                    fl_knee=(25, 28), fl_foot=(20, 33),
                    ba_elb=(17, 16), ba_hand=(12, 13),
                    fa_elb=(31, 18), fa_hand=(38, 25),
                    head="LOW", ba_ang=-150, fa_ang=45, fa_flame=True, coat_dx=-7.5, coat_dy=-3.0,
                    vfx_fn=lambda cv: cv.draw_claw_arc(28, 19, 18, 14, -55, 65, strands=3, thick=1.35),
                )
            },
            {
                "frames": 4, "vx": 0.8, "vz": -1.0, "cancel": True, "anchor_x": ax,
                "rows": draw_kuro_pose(
                    w, h, ax,
                    hip=(19, 22), sh=(22, 13),
                    bl_knee=(14, 28), bl_foot=(11, 34),
                    fl_knee=(25, 29), fl_foot=(23, 35),
                    ba_elb=(15, 17), ba_hand=(13, 20),
                    fa_elb=(27, 19), fa_hand=(32, 23),
                    head="FWD", ba_ang=140, fa_ang=35, coat_dx=-5.0, coat_dy=-1.5,
                )
            },
        ]
    ))

    # 6. kuro_sig_dark_hook — 百八式·暗勾手 (108th: Dark Crescent Ground Wave)
    w, h, ax = 64, 42, 18
    anims.append(make_anim(
        "kuro_sig_dark_hook", "Signature", "GROUND", "STUN", 16, 22, 4,
        {"x": 10, "y": -20, "w": 36, "h": 20},
        [
            {
                "frames": 4, "vx": 0.2, "anchor_x": ax,
                "rows": draw_kuro_pose(
                    w, h, ax,
                    hip=(16, 27), sh=(17, 18),
                    bl_knee=(11, 33), bl_foot=(8, 39),
                    fl_knee=(22, 33), fl_foot=(25, 39),
                    ba_elb=(13, 22), ba_hand=(10, 26),
                    fa_elb=(14, 24), fa_hand=(12, 31),
                    head="LOW", ba_ang=140, fa_ang=110, fa_flame=True, coat_dx=-4.5,
                    vfx_fn=lambda cv: cv.draw_flame_tongue(12, 32, 17, 24, 2.6, curl=1.4),
                )
            },
            {
                "frames": 4, "vx": 1.0, "active": True, "anchor_x": ax,
                "rows": draw_kuro_pose(
                    w, h, ax,
                    hip=(18, 29), sh=(23, 21),
                    bl_knee=(12, 34), bl_foot=(8, 39),
                    fl_knee=(25, 33), fl_foot=(27, 39),
                    ba_elb=(15, 22), ba_hand=(10, 20),
                    fa_elb=(28, 28), fa_hand=(34, 34),
                    head="LOW", ba_ang=160, fa_ang=35, fa_flame=True, coat_dx=-7.0,
                    vfx_fn=lambda cv: (
                        cv.draw_flame_tongue(34, 38, 49, 25, 4.4, curl=2.0),
                        cv.draw_flame_tongue(36, 39, 54, 33, 3.2, curl=1.5),
                    ),
                )
            },
            {
                "frames": 4, "vx": 0.4, "active": True, "anchor_x": ax,
                "rows": draw_kuro_pose(
                    w, h, ax,
                    hip=(18, 28), sh=(23, 20),
                    bl_knee=(12, 34), bl_foot=(8, 39),
                    fl_knee=(25, 33), fl_foot=(27, 39),
                    ba_elb=(15, 21), ba_hand=(11, 19),
                    fa_elb=(29, 26), fa_hand=(35, 30),
                    head="FWD", ba_ang=160, fa_ang=15, fa_flame=True, coat_dx=-6.0,
                    vfx_fn=lambda cv: (
                        cv.draw_flame_tongue(41, 38, 59, 22, 4.6, curl=2.4),
                        cv.draw_flame_tongue(44, 39, 61, 32, 3.4, curl=1.5),
                    ),
                )
            },
            {
                "frames": 5, "vx": 0.0, "cancel": True, "anchor_x": ax,
                "rows": draw_kuro_pose(
                    w, h, ax,
                    hip=(18, 26), sh=(21, 16),
                    bl_knee=(13, 32), bl_foot=(10, 39),
                    fl_knee=(24, 32), fl_foot=(26, 39),
                    ba_elb=(15, 20), ba_hand=(18, 22),
                    fa_elb=(26, 21), fa_hand=(31, 22),
                    head="FWD", ba_ang=15, fa_ang=10, coat_dx=-4.5,
                )
            },
        ]
    ))

    # 7. kuro_sig_oni_blaze — 百式·鬼燃烧 (100th: Oni Blaze Rising Uppercut!)
    w, h, ax = 56, 46, 22
    anims.append(make_anim(
        "kuro_sig_oni_blaze", "Signature", "GROUND", "LAUNCH", 22, 34, 6,
        {"x": 4, "y": -44, "w": 24, "h": 40},
        [
            {
                "frames": 3, "vx": 0.4, "anchor_x": ax,
                "rows": draw_kuro_pose(
                    w, h, ax,
                    hip=(20, 31), sh=(23, 22),
                    bl_knee=(14, 36), bl_foot=(10, 43),
                    fl_knee=(27, 36), fl_foot=(29, 43),
                    ba_elb=(17, 25), ba_hand=(13, 27),
                    fa_elb=(21, 29), fa_hand=(26, 35),
                    head="LOW", ba_ang=150, fa_ang=60, fa_flame=True, coat_dx=-5.5,
                    vfx_fn=lambda cv: cv.draw_flame_tongue(26, 37, 33, 26, 3.0, curl=1.5),
                )
            },
            {
                "frames": 4, "vx": 1.6, "vz": 3.4, "active": True, "armor": True, "anchor_x": ax,
                "rows": draw_kuro_pose(
                    w, h, ax,
                    hip=(21, 27), sh=(24, 17),
                    bl_knee=(18, 34), bl_foot=(15, 40),
                    fl_knee=(28, 25), fl_foot=(25, 34),
                    ba_elb=(17, 22), ba_hand=(13, 26),
                    fa_elb=(26, 11), fa_hand=(28, 4),
                    head="UP", ba_ang=140, fa_ang=-80, fa_flame=True, coat_dx=-4.5, coat_dy=5.5,
                    vfx_under_fn=lambda cv: cv.draw_flame_tongue(28, 42, 32, 6, 4.0, curl=2.8, embers=False),
                    vfx_fn=lambda cv: (
                        cv.draw_flame_tongue(31, 39, 40, 3, 4.2, curl=2.6),
                        cv.draw_claw_arc(27, 22, 13, 18, 65, -80, strands=2, thick=1.25),
                    ),
                )
            },
            {
                "frames": 5, "vx": 0.9, "vz": 1.4, "active": True, "anchor_x": ax,
                "rows": draw_kuro_pose(
                    w, h, ax,
                    hip=(21, 24), sh=(24, 14),
                    bl_knee=(18, 31), bl_foot=(15, 37),
                    fl_knee=(28, 23), fl_foot=(25, 31),
                    ba_elb=(17, 19), ba_hand=(13, 23),
                    fa_elb=(26, 9), fa_hand=(29, 3),
                    head="UP", ba_ang=140, fa_ang=-75, fa_flame=True, coat_dx=-4.0, coat_dy=6.0,
                    vfx_under_fn=lambda cv: cv.draw_flame_tongue(25, 32, 18, 7, 3.0, curl=-2.0),
                    vfx_fn=lambda cv: cv.draw_flame_tongue(31, 35, 40, 2, 4.2, curl=2.8),
                )
            },
            {
                "frames": 5, "vx": 0.2, "vz": -2.2, "cancel": True, "anchor_x": ax,
                "rows": draw_kuro_pose(
                    w, h, ax,
                    hip=(21, 29), sh=(23, 19),
                    bl_knee=(16, 36), bl_foot=(13, 43),
                    fl_knee=(27, 36), fl_foot=(29, 43),
                    ba_elb=(17, 23), ba_hand=(15, 26),
                    fa_elb=(28, 22), fa_hand=(33, 24),
                    head="FWD", ba_ang=140, fa_ang=20, coat_dx=-4.5,
                )
            },
        ]
    ))

    # 8. kuro_sig_dusk_moon — 二百十二式·琴月阴 (212th: Dusk Moon Rush + Detonation)
    w, h, ax = 64, 44, 20
    anims.append(make_anim(
        "kuro_sig_dusk_moon", "Signature", "GROUND", "KNOCKDOWN", 25, 38, 7,
        {"x": 8, "y": -38, "w": 36, "h": 38},
        [
            {
                "frames": 4, "vx": 3.4, "anchor_x": ax,
                "rows": draw_kuro_pose(
                    w, h, ax,
                    hip=(20, 29), sh=(28, 21),
                    bl_knee=(13, 35), bl_foot=(7, 41),
                    fl_knee=(28, 35), fl_foot=(31, 41),
                    ba_elb=(20, 22), ba_hand=(13, 23),
                    fa_elb=(33, 22), fa_hand=(39, 20),
                    head="LOW", ba_ang=175, fa_ang=-5, fa_flame=True, coat_dx=-9.0,
                    vfx_fn=lambda cv: cv.draw_speed_lines(14, 24, 10, count=4, spacing=4, col="G"),
                )
            },
            {
                "frames": 4, "vx": 1.4, "active": True, "armor": True, "anchor_x": ax,
                "rows": draw_kuro_pose(
                    w, h, ax,
                    hip=(21, 30), sh=(27, 21),
                    bl_knee=(14, 35), bl_foot=(10, 41),
                    fl_knee=(28, 35), fl_foot=(31, 41),
                    ba_elb=(22, 24), ba_hand=(17, 27),
                    fa_elb=(33, 27), fa_hand=(40, 34),
                    head="LOW", ba_ang=145, fa_ang=45, fa_flame=True, coat_dx=-7.0,
                    vfx_fn=lambda cv: cv.draw_flame_tongue(41, 38, 43, 24, 3.8, curl=1.6),
                )
            },
            {
                "frames": 5, "vx": 0.0, "active": True, "anchor_x": ax,
                "rows": draw_kuro_pose(
                    w, h, ax,
                    hip=(20, 29), sh=(25, 19),
                    bl_knee=(14, 35), bl_foot=(10, 41),
                    fl_knee=(27, 35), fl_foot=(30, 41),
                    ba_elb=(19, 23), ba_hand=(14, 25),
                    fa_elb=(31, 25), fa_hand=(38, 31),
                    head="UP", ba_ang=150, fa_ang=35, fa_flame=True, coat_dx=-8.0,
                    vfx_fn=lambda cv: (
                        cv.draw_flame_tongue(45, 41, 47, 4, 6.2, curl=2.6),
                        cv.draw_flame_tongue(42, 41, 55, 11, 4.0, curl=2.0),
                        cv.draw_flame_tongue(48, 41, 37, 13, 3.6, curl=-2.2),
                    ),
                )
            },
            {
                "frames": 6, "vx": -0.3, "cancel": True, "anchor_x": ax,
                "rows": draw_kuro_pose(
                    w, h, ax,
                    hip=(19, 27), sh=(22, 17),
                    bl_knee=(14, 34), bl_foot=(11, 41),
                    fl_knee=(25, 34), fl_foot=(27, 41),
                    ba_elb=(16, 22), ba_hand=(19, 24),
                    fa_elb=(27, 22), fa_hand=(32, 23),
                    head="FWD", ba_ang=15, fa_ang=10, coat_dx=-4.5,
                )
            },
        ]
    ))

    # 9. kuro_sk_blitz — Rapid 3-Hit Violet Claw Flurry
    w, h, ax = 54, 42, 18
    anims.append(make_anim(
        "kuro_sk_blitz", "Skill", "GROUND", "STUN", 7, 10, 2,
        {"x": 8, "y": -32, "w": 28, "h": 18},
        [
            {
                "frames": 2, "vx": 1.2, "anchor_x": ax,
                "rows": draw_kuro_pose(
                    w, h, ax,
                    hip=(17, 26), sh=(21, 16),
                    bl_knee=(12, 33), bl_foot=(9, 39),
                    fl_knee=(23, 32), fl_foot=(26, 39),
                    ba_elb=(14, 19), ba_hand=(11, 17),
                    fa_elb=(15, 21), fa_hand=(13, 24),
                    head="LOW", ba_ang=160, fa_ang=150, fa_flame=True, coat_dx=-5.0,
                )
            },
            {
                "frames": 3, "vx": 1.8, "active": True, "anchor_x": ax,
                "rows": draw_kuro_pose(
                    w, h, ax,
                    hip=(19, 26), sh=(24, 15),
                    bl_knee=(14, 33), bl_foot=(9, 39),
                    fl_knee=(26, 33), fl_foot=(29, 39),
                    ba_elb=(15, 20), ba_hand=(11, 22),
                    fa_elb=(31, 14), fa_hand=(39, 12),
                    head="LOW", ba_ang=155, fa_ang=-15, fa_flame=True, coat_dx=-7.5,
                    vfx_fn=lambda cv: cv.draw_claw_arc(27, 15, 17, 9, -45, 25, strands=3, thick=1.25),
                )
            },
            {
                "frames": 3, "vx": 1.8, "active": True, "anchor_x": ax,
                "rows": draw_kuro_pose(
                    w, h, ax,
                    hip=(20, 26), sh=(25, 16),
                    bl_knee=(14, 33), bl_foot=(9, 39),
                    fl_knee=(27, 33), fl_foot=(30, 39),
                    ba_elb=(31, 20), ba_hand=(39, 22),
                    fa_elb=(17, 18), fa_hand=(13, 16),
                    head="LOW", ba_ang=15, fa_ang=165, ba_flame=True, coat_dx=-8.0,
                    vfx_fn=lambda cv: cv.draw_claw_arc(27, 22, 17, 9, 45, -25, strands=3, thick=1.25),
                )
            },
            {
                "frames": 3, "vx": 2.0, "active": True, "anchor_x": ax,
                "rows": draw_kuro_pose(
                    w, h, ax,
                    hip=(21, 26), sh=(26, 15),
                    bl_knee=(15, 33), bl_foot=(10, 39),
                    fl_knee=(28, 33), fl_foot=(31, 39),
                    ba_elb=(16, 19), ba_hand=(12, 21),
                    fa_elb=(32, 16), fa_hand=(40, 16),
                    head="LOW", ba_ang=155, fa_ang=0, fa_flame=True, coat_dx=-8.5,
                    vfx_fn=lambda cv: cv.draw_claw_arc(28, 18, 18, 12, -55, 45, strands=3, thick=1.4),
                )
            },
            {
                "frames": 4, "vx": 0.2, "cancel": True, "anchor_x": ax,
                "rows": draw_kuro_pose(
                    w, h, ax,
                    hip=(18, 25), sh=(21, 15),
                    bl_knee=(13, 32), bl_foot=(10, 39),
                    fl_knee=(24, 32), fl_foot=(26, 39),
                    ba_elb=(15, 20), ba_hand=(18, 22),
                    fa_elb=(26, 19), fa_hand=(31, 20),
                    head="FWD", ba_ang=15, fa_ang=10, coat_dx=-4.5,
                )
            },
        ]
    ))

    # 10. kuro_sk_meteor_drop — Mid-Air Violet Flame Dive-Bomb Plunge (AIR_ONLY)
    w, h, ax = 54, 42, 22
    anims.append(make_anim(
        "kuro_sk_meteor_drop", "Skill", "AIR_ONLY", "KNOCKDOWN", 22, 34, 6,
        {"x": 2, "y": -26, "w": 30, "h": 26},
        [
            {
                "frames": 3, "vx": 0.6, "vz": 1.0, "anchor_x": ax,
                "rows": draw_kuro_pose(
                    w, h, ax,
                    hip=(20, 19), sh=(18, 11),
                    bl_knee=(15, 25), bl_foot=(13, 30),
                    fl_knee=(26, 23), fl_foot=(23, 29),
                    ba_elb=(13, 12), ba_hand=(10, 8),
                    fa_elb=(23, 10), fa_hand=(28, 7),
                    head="LOW", ba_ang=-140, fa_ang=-30, fa_flame=True, coat_dx=-4.5, coat_dy=-3.5,
                )
            },
            {
                "frames": 5, "vx": 2.4, "vz": -3.2, "active": True, "anchor_x": ax,
                "rows": draw_kuro_pose(
                    w, h, ax,
                    hip=(19, 17), sh=(24, 12),
                    bl_knee=(14, 23), bl_foot=(10, 27),
                    fl_knee=(26, 24), fl_foot=(33, 31),
                    ba_elb=(18, 13), ba_hand=(13, 10),
                    fa_elb=(29, 17), fa_hand=(35, 24),
                    head="LOW", ba_ang=-150, fa_ang=45, fa_flame=True, coat_dx=-7.0, coat_dy=-5.0,
                    vfx_fn=lambda cv: (
                        cv.draw_flame_tongue(34, 32, 16, 10, 4.0, curl=1.8),
                        cv.draw_flame_tongue(35, 25, 21, 8, 3.0, curl=-1.5),
                    ),
                )
            },
            {
                "frames": 5, "vx": 0.4, "vz": 0.0, "active": True, "anchor_x": ax,
                "rows": draw_kuro_pose(
                    w, h, ax,
                    hip=(22, 29), sh=(26, 20),
                    bl_knee=(15, 34), bl_foot=(11, 39),
                    fl_knee=(28, 34), fl_foot=(31, 39),
                    ba_elb=(18, 23), ba_hand=(13, 25),
                    fa_elb=(31, 27), fa_hand=(36, 35),
                    head="LOW", ba_ang=150, fa_ang=65, fa_flame=True, coat_dx=-7.0,
                    vfx_fn=lambda cv: (
                        cv.draw_flame_tongue(36, 38, 49, 24, 4.2, curl=2.0),
                        cv.draw_flame_tongue(32, 38, 18, 26, 3.2, curl=-1.8),
                    ),
                )
            },
            {
                "frames": 5, "vx": 0.0, "cancel": True, "anchor_x": ax,
                "rows": draw_kuro_pose(
                    w, h, ax,
                    hip=(20, 26), sh=(23, 16),
                    bl_knee=(15, 33), bl_foot=(12, 39),
                    fl_knee=(26, 33), fl_foot=(28, 39),
                    ba_elb=(16, 20), ba_hand=(19, 22),
                    fa_elb=(27, 20), fa_hand=(32, 21),
                    head="FWD", ba_ang=15, fa_ang=10, coat_dx=-4.5,
                )
            },
        ]
    ))

    # 11. kuro_sk_shadow_step — Violet-Mist Phantom Dash Evade (BOTH)
    w, h, ax = 56, 42, 24
    anims.append(make_anim(
        "kuro_sk_shadow_step", "Skill", "BOTH", "NONE", 0, 0, 0,
        {"x": 0, "y": 0, "w": 0, "h": 0},
        [
            {
                "frames": 2, "vx": 2.4, "anchor_x": ax,
                "rows": draw_kuro_pose(
                    w, h, ax,
                    hip=(22, 27), sh=(28, 18),
                    bl_knee=(16, 34), bl_foot=(11, 39),
                    fl_knee=(29, 34), fl_foot=(33, 39),
                    ba_elb=(20, 20), ba_hand=(14, 21),
                    fa_elb=(27, 22), fa_hand=(32, 23),
                    head="LOW", ba_ang=170, fa_ang=15, coat_dx=-8.0,
                    vfx_fn=lambda cv: cv.draw_speed_lines(15, 22, 11, count=4, spacing=4, col="G"),
                )
            },
            {
                "frames": 4, "vx": 4.2, "anchor_x": ax,
                "rows": draw_kuro_pose(
                    w, h, ax,
                    hip=(27, 26), sh=(36, 18),
                    bl_knee=(19, 33), bl_foot=(13, 38),
                    fl_knee=(34, 33), fl_foot=(38, 39),
                    ba_elb=(26, 20), ba_hand=(19, 21),
                    fa_elb=(33, 22), fa_hand=(27, 24),
                    head="LOW", ba_ang=175, fa_ang=165, coat_dx=-10.0,
                    vfx_under_fn=lambda cv: (
                        cv.draw_flame_tongue(22, 22, 4, 20, 4.0, curl=1.8),
                        cv.draw_flame_tongue(24, 30, 6, 31, 3.2, curl=-1.6),
                    ),
                    vfx_fn=lambda cv: cv.draw_speed_lines(20, 18, 14, count=4, spacing=5, col="G"),
                )
            },
            {
                "frames": 4, "vx": 1.0, "cancel": True, "anchor_x": ax,
                "rows": draw_kuro_pose(
                    w, h, ax,
                    hip=(24, 26), sh=(27, 16),
                    bl_knee=(19, 33), bl_foot=(15, 39),
                    fl_knee=(30, 33), fl_foot=(33, 39),
                    ba_elb=(20, 20), ba_hand=(17, 22),
                    fa_elb=(31, 20), fa_hand=(36, 21),
                    head="FWD", ba_ang=150, fa_ang=10, coat_dx=-5.5,
                )
            },
        ]
    ))

    # 12. kuro_sk_shatter_palm — Guard-Break Violet Chi Palm Thrust
    w, h, ax = 60, 42, 18
    anims.append(make_anim(
        "kuro_sk_shatter_palm", "Skill", "GROUND", "GUARD_BREAK", 20, 46, 7,
        {"x": 10, "y": -32, "w": 32, "h": 20},
        [
            {
                "frames": 5, "vx": 0.2, "anchor_x": ax,
                "rows": draw_kuro_pose(
                    w, h, ax,
                    hip=(16, 26), sh=(15, 16),
                    bl_knee=(11, 33), bl_foot=(8, 39),
                    fl_knee=(21, 33), fl_foot=(24, 39),
                    ba_elb=(11, 20), ba_hand=(16, 21),
                    fa_elb=(10, 19), fa_hand=(15, 19),
                    head="LOW", ba_ang=0, fa_ang=0, fa_flame=True, coat_dx=-4.0,
                    vfx_fn=lambda cv: cv.draw_flame_tongue(15, 20, 9, 14, 2.8, curl=1.4),
                )
            },
            {
                "frames": 4, "vx": 2.2, "active": True, "armor": True, "anchor_x": ax,
                "rows": draw_kuro_pose(
                    w, h, ax,
                    hip=(20, 26), sh=(26, 16),
                    bl_knee=(14, 33), bl_foot=(9, 39),
                    fl_knee=(28, 33), fl_foot=(31, 39),
                    ba_elb=(17, 20), ba_hand=(12, 22),
                    fa_elb=(32, 17), fa_hand=(39, 17),
                    head="LOW", ba_ang=160, fa_ang=0, fa_flame=True, coat_dx=-8.0,
                    vfx_fn=lambda cv: (
                        cv.draw_claw_arc(37, 17, 9, 13, -75, 75, strands=3, thick=1.45),
                        cv.draw_flame_tongue(39, 17, 56, 16, 4.0, curl=1.6),
                    ),
                )
            },
            {
                "frames": 5, "vx": 0.4, "anchor_x": ax,
                "rows": draw_kuro_pose(
                    w, h, ax,
                    hip=(19, 26), sh=(24, 16),
                    bl_knee=(14, 33), bl_foot=(9, 39),
                    fl_knee=(27, 33), fl_foot=(29, 39),
                    ba_elb=(16, 20), ba_hand=(12, 22),
                    fa_elb=(31, 17), fa_hand=(37, 17),
                    head="FWD", ba_ang=155, fa_ang=0, fa_flame=True, coat_dx=-6.0,
                    vfx_fn=lambda cv: cv.draw_flame_tongue(41, 17, 57, 12, 3.0, curl=1.8),
                )
            },
            {
                "frames": 5, "vx": 0.0, "cancel": True, "anchor_x": ax,
                "rows": draw_kuro_pose(
                    w, h, ax,
                    hip=(18, 25), sh=(21, 15),
                    bl_knee=(13, 32), bl_foot=(10, 39),
                    fl_knee=(24, 32), fl_foot=(26, 39),
                    ba_elb=(15, 20), ba_hand=(18, 22),
                    fa_elb=(26, 19), fa_hand=(31, 20),
                    head="FWD", ba_ang=15, fa_ang=10, coat_dx=-4.5,
                )
            },
        ]
    ))

    # 13. kuro_sk_gale_slide — Low Violet-Spark Slide Sweep
    w, h, ax = 58, 42, 22
    anims.append(make_anim(
        "kuro_sk_gale_slide", "Skill", "GROUND", "KNOCKDOWN", 14, 24, 4,
        {"x": 4, "y": -16, "w": 30, "h": 16},
        [
            {
                "frames": 3, "vx": 1.6, "anchor_x": ax,
                "rows": draw_kuro_pose(
                    w, h, ax,
                    hip=(20, 30), sh=(22, 21),
                    bl_knee=(14, 35), bl_foot=(10, 39),
                    fl_knee=(26, 35), fl_foot=(29, 39),
                    ba_elb=(16, 25), ba_hand=(12, 28),
                    fa_elb=(25, 25), fa_hand=(29, 28),
                    head="LOW", ba_ang=145, fa_ang=40, coat_dx=-6.0,
                )
            },
            {
                "frames": 5, "vx": 3.4, "active": True, "anchor_x": ax,
                "rows": draw_kuro_pose(
                    w, h, ax,
                    hip=(22, 34), sh=(16, 26),
                    bl_knee=(20, 37), bl_foot=(14, 39),
                    fl_knee=(32, 36), fl_foot=(42, 38),
                    ba_elb=(12, 32), ba_hand=(9, 38),
                    fa_elb=(21, 27), fa_hand=(27, 29),
                    head="FWD", head_off=(1.5, -5.5), ba_ang=110, fa_ang=20,
                    fl_toe=(3.0, -2.0), coat_dx=-8.0, coat_dy=1.0,
                    vfx_fn=lambda cv: (
                        cv.draw_flame_tongue(43, 38, 53, 31, 3.0, curl=1.4),
                        cv.draw_speed_lines(18, 34, 12, count=3, spacing=3, col="G"),
                    ),
                )
            },
            {
                "frames": 4, "vx": 2.0, "active": True, "anchor_x": ax,
                "rows": draw_kuro_pose(
                    w, h, ax,
                    hip=(23, 34), sh=(17, 26),
                    bl_knee=(21, 37), bl_foot=(15, 39),
                    fl_knee=(33, 36), fl_foot=(43, 38),
                    ba_elb=(13, 32), ba_hand=(10, 38),
                    fa_elb=(22, 27), fa_hand=(28, 29),
                    head="FWD", head_off=(1.5, -5.5), ba_ang=110, fa_ang=20,
                    fl_toe=(3.0, -2.0), coat_dx=-7.0, coat_dy=1.0,
                    vfx_fn=lambda cv: cv.draw_flame_tongue(44, 38, 51, 33, 2.4, curl=1.2),
                )
            },
            {
                "frames": 5, "vx": 0.4, "cancel": True, "anchor_x": ax,
                "rows": draw_kuro_pose(
                    w, h, ax,
                    hip=(21, 27), sh=(24, 17),
                    bl_knee=(16, 33), bl_foot=(13, 39),
                    fl_knee=(27, 33), fl_foot=(30, 39),
                    ba_elb=(18, 21), ba_hand=(15, 24),
                    fa_elb=(28, 21), fa_hand=(33, 22),
                    head="FWD", ba_ang=150, fa_ang=10, coat_dx=-4.5,
                )
            },
        ]
    ))

    # 14. kuro_sk_air_barrage — Mid-Air Spinning Double Claw-Kick Barrage (AIR_ONLY)
    w, h, ax = 54, 42, 20
    anims.append(make_anim(
        "kuro_sk_air_barrage", "Skill", "AIR_ONLY", "STUN", 8, 12, 2,
        {"x": 4, "y": -30, "w": 28, "h": 22},
        [
            {
                "frames": 3, "vx": 1.2, "vz": 0.6, "active": True, "anchor_x": ax,
                "rows": draw_kuro_pose(
                    w, h, ax,
                    hip=(20, 21), sh=(23, 12),
                    bl_knee=(15, 27), bl_foot=(11, 31),
                    fl_knee=(29, 21), fl_foot=(37, 19),
                    ba_elb=(17, 16), ba_hand=(13, 19),
                    fa_elb=(28, 15), fa_hand=(35, 13),
                    head="LOW", ba_ang=145, fa_ang=-15, fa_flame=True,
                    fl_toe=(2.5, -1.5), coat_dx=-6.5, coat_dy=-2.0,
                    vfx_fn=lambda cv: cv.draw_claw_arc(27, 17, 17, 11, -55, 35, strands=3, thick=1.3),
                )
            },
            {
                "frames": 3, "vx": 1.4, "vz": 0.2, "active": True, "anchor_x": ax,
                "rows": draw_kuro_pose(
                    w, h, ax,
                    hip=(20, 20), sh=(18, 12),
                    bl_knee=(29, 24), bl_foot=(37, 25),
                    fl_knee=(15, 27), fl_foot=(12, 32),
                    ba_elb=(25, 16), ba_hand=(33, 19),
                    fa_elb=(14, 15), fa_hand=(10, 12),
                    head="FWD", ba_ang=20, fa_ang=-150, ba_flame=True,
                    bl_toe=(2.5, -1.0), coat_dx=-6.0, coat_dy=-2.0,
                    vfx_fn=lambda cv: cv.draw_claw_arc(27, 22, 17, 11, 55, -35, strands=3, thick=1.3),
                )
            },
            {
                "frames": 4, "vx": 1.2, "vz": -0.5, "active": True, "anchor_x": ax,
                "rows": draw_kuro_pose(
                    w, h, ax,
                    hip=(20, 21), sh=(24, 12),
                    bl_knee=(14, 27), bl_foot=(10, 31),
                    fl_knee=(29, 22), fl_foot=(38, 22),
                    ba_elb=(17, 16), ba_hand=(12, 14),
                    fa_elb=(30, 14), fa_hand=(38, 12),
                    head="LOW", ba_ang=-160, fa_ang=-15, fa_flame=True,
                    fl_toe=(2.5, -1.5), coat_dx=-7.5, coat_dy=-2.0,
                    vfx_fn=lambda cv: cv.draw_claw_arc(28, 19, 18, 13, -60, 50, strands=3, thick=1.35),
                )
            },
            {
                "frames": 4, "vx": 0.4, "vz": -1.2, "cancel": True, "anchor_x": ax,
                "rows": draw_kuro_pose(
                    w, h, ax,
                    hip=(19, 22), sh=(22, 13),
                    bl_knee=(14, 28), bl_foot=(11, 34),
                    fl_knee=(25, 29), fl_foot=(23, 35),
                    ba_elb=(15, 17), ba_hand=(13, 20),
                    fa_elb=(26, 18), fa_hand=(31, 21),
                    head="FWD", ba_ang=140, fa_ang=25, coat_dx=-5.0,
                )
            },
        ]
    ))

    # 15. kuro_sk_earth_stomp — Ground-Cracking Violet Shockwave Heel Stomp
    w, h, ax = 60, 42, 26
    anims.append(make_anim(
        "kuro_sk_earth_stomp", "Skill", "GROUND", "KNOCKDOWN", 19, 36, 6,
        {"x": -18, "y": -20, "w": 46, "h": 20},
        [
            {
                "frames": 5, "vx": 0.0, "anchor_x": ax,
                "rows": draw_kuro_pose(
                    w, h, ax,
                    hip=(24, 25), sh=(25, 14),
                    bl_knee=(22, 32), bl_foot=(20, 39),
                    fl_knee=(32, 21), fl_foot=(31, 30),
                    ba_elb=(19, 18), ba_hand=(15, 15),
                    fa_elb=(30, 17), fa_hand=(34, 14),
                    head="UP", ba_ang=-150, fa_ang=-30, fa_flame=True, coat_dx=-4.0,
                )
            },
            {
                "frames": 4, "vx": 0.2, "active": True, "armor": True, "anchor_x": ax,
                "rows": draw_kuro_pose(
                    w, h, ax,
                    hip=(25, 28), sh=(27, 18),
                    bl_knee=(20, 34), bl_foot=(17, 39),
                    fl_knee=(32, 34), fl_foot=(33, 39),
                    ba_elb=(19, 22), ba_hand=(14, 25),
                    fa_elb=(32, 23), fa_hand=(37, 27),
                    head="LOW", ba_ang=145, fa_ang=35, fa_flame=True, coat_dx=-6.0,
                    vfx_fn=lambda cv: (
                        cv.draw_flame_tongue(34, 39, 54, 27, 4.2, curl=2.0),
                        cv.draw_flame_tongue(18, 39, 4, 28, 3.8, curl=-2.0),
                    ),
                )
            },
            {
                "frames": 4, "vx": 0.0, "active": True, "anchor_x": ax,
                "rows": draw_kuro_pose(
                    w, h, ax,
                    hip=(25, 27), sh=(27, 17),
                    bl_knee=(20, 33), bl_foot=(17, 39),
                    fl_knee=(32, 33), fl_foot=(33, 39),
                    ba_elb=(19, 22), ba_hand=(15, 24),
                    fa_elb=(32, 22), fa_hand=(36, 25),
                    head="FWD", ba_ang=145, fa_ang=30, coat_dx=-5.0,
                    vfx_fn=lambda cv: (
                        cv.draw_flame_tongue(41, 39, 57, 25, 3.4, curl=1.8),
                        cv.draw_flame_tongue(12, 39, 2, 27, 3.0, curl=-1.8),
                    ),
                )
            },
            {
                "frames": 5, "vx": 0.0, "cancel": True, "anchor_x": ax,
                "rows": draw_kuro_pose(
                    w, h, ax,
                    hip=(24, 25), sh=(26, 15),
                    bl_knee=(19, 32), bl_foot=(16, 39),
                    fl_knee=(30, 32), fl_foot=(32, 39),
                    ba_elb=(20, 20), ba_hand=(23, 22),
                    fa_elb=(30, 19), fa_hand=(35, 20),
                    head="FWD", ba_ang=15, fa_ang=10, coat_dx=-4.5,
                )
            },
        ]
    ))

    return anims


def main():
    os.makedirs(OUT_DIR, exist_ok=True)
    anims = build_all_kuro()
    for a in anims:
        out_path = os.path.join(OUT_DIR, f"{a['anim_id']}.json")
        with open(out_path, "w", encoding="utf-8") as f:
            json.dump(a, f, indent=2)
    print(f"Generated {len(anims)} KURO animations in {OUT_DIR}")


if __name__ == "__main__":
    main()
