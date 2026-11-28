"""Simple 2:1-ISO props: trees, fence, wall, gate.

Low-poly bodies (boxes, prisms, spheres, cones) -> projected ID faces ->
Blender ID render -> raw masks + faces_px/normals. 1 tile = 1 m.

Run:
  blender.exe -b --factory-startup -P build_props_iso.py -- --out <dir>
"""

import bpy
import json
import math
import os
import sys

MARGIN = 6
ROTS = (0, 90, 180, 270)
SCALE = {"tile_w": 32, "tile_h": 16, "height_px_per_unit": 9}
FACE_NAMES = {1: "wood", 2: "foliage", 3: "stone", 4: "metal",
              5: "birch", 6: "needle", 7: "light_leaf", 8: "walk",
              9: "cloth", 10: "straw", 11: "water", 12: "roof",
              13: "slit", 14: "flag", 15: "produce", 16: "ember",
              17: "earth"}
PROPS = ("tree_oak", "tree_oak_b", "tree_oak_c",
         "tree_beech", "tree_beech_b", "tree_beech_c",
         "tree_birch", "tree_birch_b", "tree_birch_c",
         "tree_spruce", "tree_spruce_b", "tree_spruce_c",
         "tree_fir", "tree_fir_b", "tree_fir_c",
         "fence", "fence_end", "fence_corner", "fence_gate",
         "wall", "wall_end", "wall_corner", "wall_t",
         "city_wall", "city_wall_end", "city_wall_corner", "city_wall_t",
         "gate", "barrel", "crate", "sack",
         "cart", "wagon", "well", "statue", "trough",
         "woodpile", "ladder", "bench", "haystack",
         "bridge_deck", "bridge_rail", "bridge_rail2", "bridge_abutment",
         "bridge_pier", "tower_wall", "tower_wall_roof",
         "tower_gate", "tower_gate_roof",
         "market_stall_1x2", "market_stall_2x2", "market_table",
         "market_scale", "market_basket", "display_veg", "display_fish",
         "display_bread", "market_cross", "flag_wall", "flag_gate",
         "flag_house", "sign_hanging", "portcullis", "wall_stairs",
         "brazier", "lantern", "wall_torch", "puddle", "straw_patch",
         "dung_patch", "clothesline", "flower_box",
         "sheaf", "scarecrow", "plough", "harrow", "haystack_b",
         "grain_basket", "scythe", "beehive")
SOCKETS = {
    "fence": [(-0.5, 0.0), (0.5, 0.0)],
    "fence_end": [(0.5, 0.0)],
    "fence_corner": [(0.5, 0.0), (0.0, 0.5)],
    "fence_gate": [(-0.5, 0.0), (0.5, 0.0)],
    "wall": [(-0.5, 0.0), (0.5, 0.0)],
    "wall_end": [(0.5, 0.0)],
    "wall_corner": [(0.5, 0.0), (0.0, 0.5)],
    "wall_t": [(-0.5, 0.0), (0.5, 0.0), (0.0, 0.5)],
    "city_wall": [(-0.5, 0.0, 4.8), (0.5, 0.0, 4.8)],
    "city_wall_end": [(0.5, 0.0, 4.8)],
    "city_wall_corner": [(0.5, 0.0, 4.8), (0.0, 0.5, 4.8)],
    "city_wall_t": [(-0.5, 0.0, 4.8), (0.5, 0.0, 4.8), (0.0, 0.5, 4.8)],
    "gate": [(-1.5, 0.0, 4.8), (1.5, 0.0, 4.8)],
    "bridge_deck": [(-1.0, 0.0, 0.7), (1.0, 0.0, 0.7),
                    (0.0, -1.0, 0.7), (0.0, 1.0, 0.7)],
    "bridge_rail": [(-1.0, 0.0, 0.7), (1.0, 0.0, 0.7),
                    (0.0, -1.0, 0.7), (0.0, 1.0, 0.7)],
    "bridge_rail2": [(-1.0, 0.0, 0.7), (1.0, 0.0, 0.7),
                     (0.0, -1.0, 0.7), (0.0, 1.0, 0.7)],
    "bridge_abutment": [(-1.0, 0.0, 0.7), (1.0, 0.0, 0.7)],
    "bridge_pier": [(0.0, 0.0, 0.55)],
    "tower_wall": [(-1.0, 0.0, 4.8), (1.0, 0.0, 4.8),
                   (0.0, -1.0, 4.8), (0.0, 1.0, 4.8)],
    "tower_wall_roof": [(-1.0, 0.0, 4.8), (1.0, 0.0, 4.8),
                        (0.0, -1.0, 4.8), (0.0, 1.0, 4.8)],
    "tower_gate": [(-1.5, 0.0, 4.8), (1.5, 0.0, 4.8),
                   (0.0, -1.5, 4.8), (0.0, 1.5, 4.8)],
    "tower_gate_roof": [(-1.5, 0.0, 4.8), (1.5, 0.0, 4.8),
                        (0.0, -1.5, 4.8), (0.0, 1.5, 4.8)],
    "flag_wall": [(-0.5, 0.0)],
    "flag_gate": [(0.0, -0.5)],
    "flag_house": [(0.5, 0.0)],
    "portcullis": [(-1.0, 0.0), (1.0, 0.0)],
}
SPECS = {
    "wall": {"body": 1.15, "deck": 0.12, "height": 1.27, "thickness": 0.35},
    "wall_end": {"body": 1.15, "deck": 0.12, "height": 1.27,
                 "thickness": 0.35},
    "wall_corner": {"body": 1.15, "deck": 0.12, "height": 1.27,
                    "thickness": 0.35},
    "wall_t": {"body": 1.15, "deck": 0.12, "height": 1.27,
               "thickness": 0.35},
    "city_wall": {"body": 4.8, "walkway": 4.8, "merlons": 2,
                  "merlon_w": 0.35, "merlon_h": 0.7, "parapet": 0.3,
                  "thickness": 0.7},
    "city_wall_end": {"body": 4.8, "walkway": 4.8, "merlons": 1,
                      "merlon_w": 0.35, "merlon_h": 0.7, "parapet": 0.3,
                      "thickness": 0.7},
    "city_wall_corner": {"body": 4.8, "walkway": 4.8, "merlons": 3,
                         "merlon_w": 0.35, "merlon_h": 0.7, "parapet": 0.3,
                         "thickness": 0.7},
    "city_wall_t": {"body": 4.8, "walkway": 4.8, "merlons": 4,
                    "merlon_w": 0.35, "merlon_h": 0.7, "parapet": 0.3,
                    "thickness": 0.7},
    "gate": {"body": 5.2, "walkway": 4.8, "arch_w": 2.0, "arch_h": 3.2,
             "depth": 2.0, "merlons": 4},
    "barrel": {"footprint": [1, 1], "height": 0.9, "diameter": 0.6},
    "crate": {"footprint": [1, 1], "height": 0.8, "size": 0.8},
    "sack": {"footprint": [1, 1], "height": 0.7, "size": 0.5},
    "cart": {"footprint": [1, 1], "height": 0.6, "size": [1.2, 0.7]},
    "wagon": {"footprint": [2, 1], "height": 0.9, "size": [2.2, 1.0]},
    "well": {"footprint": [1, 1], "height": 1.95, "ring": 0.9},
    "statue": {"footprint": [1, 1], "height": 2.2},
    "trough": {"footprint": [1, 1], "height": 0.35, "water": 0.3},
    "woodpile": {"footprint": [1, 1], "height": 0.65},
    "ladder": {"footprint": [1, 1], "height": 1.8},
    "bench": {"footprint": [1, 1], "height": 0.9},
    "haystack": {"footprint": [1, 1], "height": 1.8},
    "bridge_deck": {"footprint": [2, 2], "deck": 0.7, "rail": 0},
    "bridge_rail": {"footprint": [2, 2], "deck": 0.7, "rail": 1.0,
                    "rail_side": -1},
    "bridge_rail2": {"footprint": [2, 2], "deck": 0.7, "rail": 1.0,
                     "rail_side": 0},
    "bridge_abutment": {"footprint": [2, 2], "deck": 0.7, "stone": 0.55},
    "bridge_pier": {"footprint": [1, 1], "top": 0.55},
    "tower_wall": {"footprint": [2, 2], "body": 7.2, "walkway": 7.35,
                   "merlons": 16, "roof": 0, "socket": 1.0,
                   "slits": {"floors": 3, "per_side": 2}},
    "tower_wall_roof": {"footprint": [2, 2], "body": 7.2,
                        "walkway": 7.35, "merlons": 0, "roof": 2.6,
                        "socket": 1.0,
                        "slits": {"floors": 3, "per_side": 2}},
    "tower_gate": {"footprint": [3, 3], "body": 8.4, "walkway": 8.55,
                   "merlons": 24, "roof": 0, "socket": 1.5,
                   "slits": {"floors": 3, "per_side": 3}},
    "tower_gate_roof": {"footprint": [3, 3], "body": 8.4,
                        "walkway": 8.55, "merlons": 0, "roof": 3.0,
                        "socket": 1.5,
                        "slits": {"floors": 3, "per_side": 3}},
    "market_stall_1x2": {"footprint": [1, 2], "height": 2.5,
                         "awning": 0.45},
    "market_stall_2x2": {"footprint": [2, 2], "height": 2.7,
                         "awning": 0.45},
    "market_table": {"footprint": [1, 1], "height": 0.85},
    "market_scale": {"footprint": [1, 1], "height": 1.55},
    "market_basket": {"footprint": [1, 1], "height": 0.55},
    "display_veg": {"footprint": [1, 1], "height": 0.48},
    "display_fish": {"footprint": [1, 1], "height": 0.42},
    "display_bread": {"footprint": [1, 1], "height": 0.46},
    "market_cross": {"footprint": [1, 1], "height": 2.85},
    "flag_wall": {"footprint": [1, 1], "height": 2.62, "socket": 0.0},
    "flag_gate": {"footprint": [1, 1], "height": 3.92, "socket": 0.0},
    "flag_house": {"footprint": [1, 1], "height": 2.5, "socket": 0.0},
    "sign_hanging": {"footprint": [1, 1], "height": 2.6},
    "portcullis": {"footprint": [2, 1], "height": 2.55, "socket": 1.0},
    "wall_stairs": {"footprint": [1, 2], "height": 4.8, "steps": 10},
    "brazier": {"footprint": [1, 1], "height": 1.05},
    "lantern": {"footprint": [1, 1], "height": 2.15},
    "wall_torch": {"footprint": [1, 1], "height": 2.2},
    "puddle": {"footprint": [1, 1], "height": 0.02},
    "straw_patch": {"footprint": [1, 1], "height": 0.12},
    "dung_patch": {"footprint": [1, 1], "height": 0.18},
    "clothesline": {"footprint": [1, 2], "height": 2.2},
    "flower_box": {"footprint": [1, 1], "height": 0.6},
    "sheaf": {"footprint": [1, 1], "height": 1.3},
    "scarecrow": {"footprint": [1, 1], "height": 2.05},
    "plough": {"footprint": [1, 2], "height": 1.05},
    "harrow": {"footprint": [1, 2], "height": 0.22},
    "haystack_b": {"footprint": [1, 1], "height": 1.55},
    "grain_basket": {"footprint": [1, 1], "height": 0.66},
    "scythe": {"footprint": [1, 1], "height": 1.5},
    "beehive": {"footprint": [1, 1], "height": 0.95},
}
CW_H = 4.8
CW_T = 0.7
CW_MW = 0.35
CW_MD = 0.25
CW_MH = 0.7
CW_PD = 0.12
CW_PH = 0.3
TREE_VARIANTS = {
    "tree_oak_b": {
        "trunk": (1, 2.7, 0.21), "foliage": 2,
        "spheres": [
            (0.00, 0.00, 4.70, 1.28),
            (-0.68, 0.22, 3.40, 0.98),
            (0.72, -0.28, 3.60, 0.96),
            (-0.28, -0.72, 4.85, 0.80),
            (0.42, 0.82, 4.45, 0.82),
            (0.06, -0.06, 5.65, 0.72),
        ],
    },
    "tree_oak_c": {
        "trunk": (1, 2.85, 0.20), "foliage": 2,
        "spheres": [
            (0.10, -0.05, 4.95, 1.22),
            (-0.62, -0.10, 3.55, 1.00),
            (0.76, 0.20, 3.75, 0.92),
            (-0.15, 0.70, 4.60, 0.85),
            (0.25, -0.75, 4.55, 0.80),
            (-0.05, 0.05, 5.85, 0.70),
        ],
    },
    "tree_beech_b": {
        "trunk": (1, 3.1, 0.16), "foliage": 7,
        "spheres": [
            (0.08, 0.00, 4.05, 1.12),
            (-0.12, 0.16, 5.05, 0.92),
            (0.10, -0.14, 5.95, 0.72),
            (-0.05, 0.05, 6.70, 0.55),
        ],
    },
    "tree_beech_c": {
        "trunk": (1, 3.2, 0.15), "foliage": 7,
        "spheres": [
            (0.14, 0.02, 4.15, 1.05),
            (-0.10, 0.14, 5.15, 0.85),
            (0.12, -0.10, 6.05, 0.68),
            (0.20, 0.04, 6.85, 0.50),
        ],
    },
    "tree_birch_b": {
        "trunk": (5, 4.0, 0.11), "foliage": 7,
        "spheres": [
            (0.08, -0.04, 4.60, 0.80),
            (-0.12, 0.12, 5.60, 0.70),
            (0.10, 0.00, 6.45, 0.58),
        ],
    },
    "tree_birch_c": {
        "trunk": (5, 3.9, 0.115), "foliage": 7,
        "spheres": [
            (0.14, 0.06, 4.45, 0.76),
            (-0.10, -0.10, 5.35, 0.66),
            (0.16, 0.08, 6.15, 0.58),
            (-0.04, 0.02, 6.85, 0.42),
        ],
    },
    "tree_spruce_b": {
        "trunk": (1, 1.7, 0.17), "foliage": 6,
        "cones": [
            (0.04, 0.00, 1.10, 4.30, 1.12),
            (-0.05, 0.06, 3.10, 6.10, 0.85),
            (0.03, -0.04, 5.00, 7.60, 0.58),
        ],
    },
    "tree_spruce_c": {
        "trunk": (1, 1.5, 0.16), "foliage": 6,
        "cones": [
            (0.03, -0.03, 1.05, 3.80, 1.05),
            (-0.04, 0.05, 2.70, 5.40, 0.80),
            (0.05, -0.02, 4.30, 6.80, 0.58),
            (-0.02, 0.03, 5.90, 7.90, 0.38),
        ],
    },
    "tree_fir_b": {
        "trunk": (1, 1.3, 0.19), "foliage": 6,
        "cones": [
            (-0.05, 0.03, 1.00, 4.00, 1.55),
            (0.06, -0.04, 2.70, 5.70, 1.25),
            (-0.03, 0.05, 4.40, 7.10, 0.85),
        ],
    },
    "tree_fir_c": {
        "trunk": (1, 1.2, 0.20), "foliage": 6,
        "cones": [
            (0.04, -0.04, 0.95, 3.70, 1.62),
            (-0.05, 0.05, 2.35, 5.20, 1.30),
            (0.05, -0.03, 3.90, 6.60, 0.95),
            (-0.02, 0.02, 5.40, 7.60, 0.60),
        ],
    },
}


def out_root():
    args = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
    if "--out" in args:
        return args[args.index("--out") + 1]
    return os.path.join(os.path.dirname(os.path.abspath(__file__)), "proj")


def project(x, y, z):
    return ((x - y) * 16.0, -(x + y) * 8.0 + 9.0 * z, x + y + z)


def rotate(x, y, deg):
    if deg == 0:
        return x, y
    if deg == 90:
        return -y, x
    if deg == 180:
        return -x, -y
    if deg == 270:
        return y, -x
    raise ValueError(deg)


def rotate_normal(nx, ny, deg):
    return rotate(nx, ny, deg)


def prop_geo(name, deg):
    faces = []
    raw_faces = []
    socket_proj = []
    rsock = []
    for entry in SOCKETS.get(name, ()):
        sx, sy = rotate(entry[0], entry[1], deg)
        sz = entry[2] if len(entry) > 2 else None
        rsock.append((sx, sy, sz))

    def add(fid, pts, normal):
        proj = []
        raw = []
        for pt in pts:
            xr, yr = rotate(pt[0], pt[1], deg)
            raw.append((xr, yr, pt[2]))
            p = project(xr, yr, pt[2])
            proj.append(p)
            for sx, sy, _sz in rsock:
                if (abs(sx) > 0.49 and abs(xr - sx) < 1e-6) or \
                        (abs(sy) > 0.49 and abs(yr - sy) < 1e-6):
                    socket_proj.append(p)
                    break
        nx, ny = rotate_normal(normal[0], normal[1], deg)
        faces.append((fid, proj, [nx, ny, normal[2]]))
        raw_faces.append((fid, raw))

    def box(fid, x0, x1, y0, y1, z0, z1, bottom=True, top=True):
        if bottom:
            add(fid, [(x0, y0, z0), (x1, y0, z0), (x1, y1, z0), (x0, y1, z0)],
                (0, 0, -1))
        if top:
            add(fid, [(x0, y0, z1), (x1, y0, z1), (x1, y1, z1), (x0, y1, z1)],
                (0, 0, 1))
        add(fid, [(x0, y0, z0), (x1, y0, z0), (x1, y0, z1), (x0, y0, z1)],
            (0, -1, 0))
        add(fid, [(x1, y1, z0), (x0, y1, z0), (x0, y1, z1), (x1, y1, z1)],
            (0, 1, 0))
        add(fid, [(x1, y0, z0), (x1, y1, z0), (x1, y1, z1), (x1, y0, z1)],
            (1, 0, 0))
        add(fid, [(x0, y1, z0), (x0, y0, z0), (x0, y0, z1), (x0, y1, z1)],
            (-1, 0, 0))

    def quad(fid, x0, x1, y0, y1, z):
        add(fid, [(x0, y0, z), (x1, y0, z), (x1, y1, z), (x0, y1, z)],
            (0, 0, 1))

    def poly(fid, pts, center):
        n = len(pts)
        mx = sum(p[0] for p in pts) / n
        my = sum(p[1] for p in pts) / n
        mz = sum(p[2] for p in pts) / n
        nx, ny, nz = mx - center[0], my - center[1], mz - center[2]
        ln = math.sqrt(nx * nx + ny * ny + nz * nz)
        if ln < 1e-9:
            nx, ny, nz, ln = 0.0, 0.0, 1.0, 1.0
        add(fid, pts, (nx / ln, ny / ln, nz / ln))

    def sphere(fid, cx, cy, cz, r, seg=8, rings=5):
        def p(i, j):
            phi = -math.pi / 2.0 + math.pi * (j + 1) / (rings + 1)
            th = 2.0 * math.pi * i / seg
            return (cx + r * math.cos(phi) * math.cos(th),
                    cy + r * math.cos(phi) * math.sin(th),
                    cz + r * math.sin(phi))
        bot = (cx, cy, cz - r)
        top = (cx, cy, cz + r)
        ctr = (cx, cy, cz)
        for i in range(seg):
            poly(fid, [bot, p((i + 1) % seg, 0), p(i, 0)], ctr)
        for j in range(rings - 1):
            for i in range(seg):
                poly(fid, [p(i, j), p((i + 1) % seg, j),
                           p((i + 1) % seg, j + 1), p(i, j + 1)], ctr)
        for i in range(seg):
            poly(fid, [top, p(i, rings - 1),
                       p((i + 1) % seg, rings - 1)], ctr)

    def cone(fid, cx, cy, z0, z1, r, seg=8, cap=True):
        h = z1 - z0
        base = []
        for i in range(seg):
            th = 2.0 * math.pi * i / seg
            base.append((cx + r * math.cos(th),
                         cy + r * math.sin(th), z0))
        apex = (cx, cy, z1)
        for i in range(seg):
            th = 2.0 * math.pi * (i + 0.5) / seg
            nx, ny, nz = math.cos(th), math.sin(th), r / h
            ln = math.sqrt(nx * nx + ny * ny + nz * nz)
            add(fid, [base[i], base[(i + 1) % seg], apex],
                (nx / ln, ny / ln, nz / ln))
        if cap:
            add(fid, list(reversed(base)), (0, 0, -1))

    def prism(fid, cx, cy, z0, z1, r, seg=8, cap=True):
        base, top = [], []
        for i in range(seg):
            th = 2.0 * math.pi * i / seg
            base.append((cx + r * math.cos(th),
                         cy + r * math.sin(th), z0))
            top.append((cx + r * math.cos(th),
                        cy + r * math.sin(th), z1))
        for i in range(seg):
            th = 2.0 * math.pi * (i + 0.5) / seg
            add(fid, [base[i], base[(i + 1) % seg],
                      top[(i + 1) % seg], top[i]],
                (math.cos(th), math.sin(th), 0.0))
        if cap:
            add(fid, list(reversed(base)), (0, 0, -1))
            add(fid, top, (0, 0, 1))

    def ring(fid, cx, cy, z0, z1, ro, ri, seg=8):
        for i in range(seg):
            a0 = 2.0 * math.pi * i / seg
            a1 = 2.0 * math.pi * (i + 1) / seg
            am = (a0 + a1) / 2.0
            o0 = (cx + ro * math.cos(a0), cy + ro * math.sin(a0))
            o1 = (cx + ro * math.cos(a1), cy + ro * math.sin(a1))
            i0 = (cx + ri * math.cos(a0), cy + ri * math.sin(a0))
            i1 = (cx + ri * math.cos(a1), cy + ri * math.sin(a1))
            add(fid, [(o0[0], o0[1], z0), (o1[0], o1[1], z0),
                      (o1[0], o1[1], z1), (o0[0], o0[1], z1)],
                (math.cos(am), math.sin(am), 0.0))
            add(fid, [(i1[0], i1[1], z0), (i0[0], i0[1], z0),
                      (i0[0], i0[1], z1), (i1[0], i1[1], z1)],
                (-math.cos(am), -math.sin(am), 0.0))
            add(fid, [(o0[0], o0[1], z1), (o1[0], o1[1], z1),
                      (i1[0], i1[1], z1), (i0[0], i0[1], z1)], (0, 0, 1))
            add(fid, [(i0[0], i0[1], z0), (i1[0], i1[1], z0),
                      (o1[0], o1[1], z0), (o0[0], o0[1], z0)], (0, 0, -1))

    def wheel(fid, cx, cy, cz, r, w=0.06, seg=8):
        a, b = [], []
        for i in range(seg):
            th = 2.0 * math.pi * i / seg
            a.append((cx + r * math.cos(th), cy - w / 2.0,
                      cz + r * math.sin(th)))
            b.append((cx + r * math.cos(th), cy + w / 2.0,
                      cz + r * math.sin(th)))
        add(fid, a, (0, -1, 0))
        add(fid, list(reversed(b)), (0, 1, 0))
        for i in range(seg):
            am = 2.0 * math.pi * (i + 0.5) / seg
            add(fid, [a[i], a[(i + 1) % seg], b[(i + 1) % seg], b[i]],
                (math.cos(am), 0.0, math.sin(am)))

    def log(fid, x0, x1, cy, cz, r, seg=8):
        a, b = [], []
        for i in range(seg):
            th = 2.0 * math.pi * i / seg
            a.append((x0, cy + r * math.cos(th), cz + r * math.sin(th)))
            b.append((x1, cy + r * math.cos(th), cz + r * math.sin(th)))
        add(fid, list(reversed(a)), (-1, 0, 0))
        add(fid, b, (1, 0, 0))
        for i in range(seg):
            am = 2.0 * math.pi * (i + 0.5) / seg
            add(fid, [a[i], b[i], b[(i + 1) % seg], a[(i + 1) % seg]],
                (0.0, math.cos(am), math.sin(am)))

    def beam(fid, p0, p1, r):
        dx, dy, dz = p1[0] - p0[0], p1[1] - p0[1], p1[2] - p0[2]
        ln = math.sqrt(dx * dx + dy * dy + dz * dz)
        if ln < 1e-9:
            return
        dx, dy, dz = dx / ln, dy / ln, dz / ln
        ux, uy, uz = 0.0, 0.0, 1.0
        if abs(dz) > 0.95:
            ux, uy, uz = 1.0, 0.0, 0.0
        sx = dy * uz - dz * uy
        sy = dz * ux - dx * uz
        sz = dx * uy - dy * ux
        sl = math.sqrt(sx * sx + sy * sy + sz * sz)
        sx, sy, sz = sx / sl, sy / sl, sz / sl
        tx = dy * sz - dz * sy
        ty = dz * sx - dx * sz
        tz = dx * sy - dy * sx
        c0, c1 = [], []
        for a, b in ((-1, -1), (1, -1), (1, 1), (-1, 1)):
            c0.append((p0[0] + (sx * a + tx * b) * r,
                       p0[1] + (sy * a + ty * b) * r,
                       p0[2] + (sz * a + tz * b) * r))
            c1.append((p1[0] + (sx * a + tx * b) * r,
                       p1[1] + (sy * a + ty * b) * r,
                       p1[2] + (sz * a + tz * b) * r))
        add(fid, list(reversed(c0)), (-dx, -dy, -dz))
        add(fid, c1, (dx, dy, dz))
        add(fid, [c0[1], c0[2], c1[2], c1[1]], (sx, sy, sz))
        add(fid, [c0[3], c0[0], c1[0], c1[3]], (-sx, -sy, -sz))
        add(fid, [c0[2], c0[3], c1[3], c1[2]], (tx, ty, tz))
        add(fid, [c0[0], c0[1], c1[1], c1[0]], (-tx, -ty, -tz))

    def slab(fid, pts, z0, z1):
        add(fid, [(p[0], p[1], z1) for p in pts], (0, 0, 1))
        add(fid, [(p[0], p[1], z0) for p in reversed(pts)], (0, 0, -1))
        n = len(pts)
        for i in range(n):
            a = pts[i]
            b = pts[(i + 1) % n]
            ex, ey = b[0] - a[0], b[1] - a[1]
            nl = math.sqrt(ex * ex + ey * ey)
            if nl < 1e-9:
                continue
            add(fid, [(a[0], a[1], z0), (b[0], b[1], z0),
                      (b[0], b[1], z1), (a[0], a[1], z1)],
                (ey / nl, -ex / nl, 0.0))

    def bridge_deck_base():
        box(1, -1.0, 1.0, -1.0, 1.0, 0.55, 0.7)
        for y in (-0.85, 0.85):
            box(1, -1.0, 1.0, y - 0.05, y + 0.05, 0.4, 0.55)
        for x in (-0.8, 0.8):
            box(1, x - 0.05, x + 0.05, -1.0, 1.0, 0.35, 0.45)

    def bridge_rails(sides):
        for s in sides:
            y0 = min(s * 0.85, s * 1.0)
            y1 = max(s * 0.85, s * 1.0)
            for x in (-0.9, 0.0, 0.9):
                box(1, x - 0.05, x + 0.05, y0, y1, 0.7, 1.7)
            box(1, -1.0, 1.0, y0, y1, 1.6, 1.7)
            box(1, -1.0, 1.0, y0, y1, 1.1, 1.17)

    def tower_shell(half, body_h, door_w, door_h, slit_z, slit_n):
        b = half - 0.05
        box(3, -half, half, -half, half, 0.0, 0.4)
        box(3, -b, b, -b, b, 0.4, body_h, top=False)
        for x0, x1, y0, y1 in ((b, half, -0.2, 0.2),
                               (-half, -b, -0.2, 0.2),
                               (-0.2, 0.2, b, half),
                               (-0.2, 0.2, -half, -b)):
            box(3, x0, x1, y0, y1, 0.4, body_h, top=False)
        box(1, -door_w / 2.0, door_w / 2.0, -half - 0.02,
            -half + 0.01, 0.0, door_h)
        box(3, -door_w / 2.0 - 0.08, door_w / 2.0 + 0.08,
            -half - 0.03, -half + 0.01, door_h, door_h + 0.2)
        cpos = [-0.5, 0.5] if slit_n == 2 else [-0.9, 0.0, 0.9]
        for floor, z0 in enumerate(slit_z):
            for c in cpos:
                box(13, b, b + 0.02, c - 0.11, c + 0.11, z0, z0 + 1.1,
                    bottom=False, top=False)
                box(13, b, b + 0.02, c - 0.22, c + 0.22,
                    z0 + 0.72, z0 + 0.86, bottom=False, top=False)
                box(13, -b - 0.02, -b, c - 0.11, c + 0.11, z0, z0 + 1.1,
                    bottom=False, top=False)
                box(13, -b - 0.02, -b, c - 0.22, c + 0.22,
                    z0 + 0.72, z0 + 0.86, bottom=False, top=False)
                box(13, c - 0.11, c + 0.11, b, b + 0.02, z0, z0 + 1.1,
                    bottom=False, top=False)
                box(13, c - 0.22, c + 0.22, b, b + 0.02,
                    z0 + 0.72, z0 + 0.86, bottom=False, top=False)
                zs = z0 + 0.9 if floor == 0 and c == 0.0 else z0
                box(13, c - 0.11, c + 0.11, -b - 0.02, -b, zs, zs + 1.1,
                    bottom=False, top=False)
                box(13, c - 0.22, c + 0.22, -b - 0.02, -b,
                    zs + 0.72, zs + 0.86, bottom=False, top=False)

    def tower_top(half, body_h, count, roof_h):
        wtop = body_h + 0.15
        box(8, -half, half, -half, half, body_h, wtop)
        if roof_h > 0:
            r = half + 0.25
            base = wtop
            apex = base + roof_h
            ln = math.sqrt(roof_h * roof_h + r * r)
            nz = roof_h / ln
            nn = r / ln
            add(12, [(-r, -r, base), (r, -r, base), (0.0, 0.0, apex)],
                (0.0, -nn, nz))
            add(12, [(r, -r, base), (r, r, base), (0.0, 0.0, apex)],
                (nn, 0.0, nz))
            add(12, [(r, r, base), (-r, r, base), (0.0, 0.0, apex)],
                (0.0, nn, nz))
            add(12, [(-r, r, base), (-r, -r, base), (0.0, 0.0, apex)],
                (-nn, 0.0, nz))
            prism(4, 0.0, 0.0, apex, apex + 0.2, 0.08, 6)
            return
        span = half - 0.22
        allc = []
        if count == 4:
            allc = [-0.75, -0.25, 0.25, 0.75]
        else:
            allc = [-1.25, -0.75, -0.25, 0.25, 0.75, 1.25]
        for c in allc:
            box(3, span, half, c - 0.175, c + 0.175, wtop,
                wtop + 0.7, bottom=False)
            box(3, -half, -span, c - 0.175, c + 0.175, wtop,
                wtop + 0.7, bottom=False)
            box(3, c - 0.175, c + 0.175, span, half, wtop,
                wtop + 0.7, bottom=False)
            box(3, c - 0.175, c + 0.175, -half, -span, wtop,
                wtop + 0.7, bottom=False)
        p = half - 0.45
        box(3, p - 0.06, p + 0.06, -p - 0.06, p + 0.06, wtop,
            wtop + 0.3, bottom=False)
        box(3, -p - 0.06, -p + 0.06, -p - 0.06, p + 0.06, wtop,
            wtop + 0.3, bottom=False)
        box(3, -p - 0.06, p + 0.06, p - 0.06, p + 0.06, wtop,
            wtop + 0.3, bottom=False)
        box(3, -p - 0.06, p + 0.06, -p - 0.06, -p + 0.06, wtop,
            wtop + 0.3, bottom=False)

    def pole(x, y, z0, z1, r=0.04):
        prism(1, x, y, z0, z1, r, 8)

    def awning(fid, x0, x1, yback, yfront, zback, zfront):
        ny = -(zback - zfront)
        nz = yback - yfront
        ln = math.sqrt(ny * ny + nz * nz) or 1.0
        add(fid, [(x0, yback, zback), (x1, yback, zback),
                  (x1, yfront, zfront), (x0, yfront, zfront)],
            (0.0, ny / ln, nz / ln))

    def rail_post(x, y):
        box(1, x - 0.035, x + 0.035, y - 0.035, y + 0.035, 0.0, 2.05)
        box(4, x - 0.06, x + 0.06, y - 0.06, y + 0.06, 1.98, 2.05)

    if name == "tree_oak":
        prism(1, 0.0, 0.0, 0.0, 2.6, 0.20)
        sphere(2, 0.00, 0.00, 4.55, 1.25)
        sphere(2, -0.55, 0.20, 3.35, 1.00)
        sphere(2, 0.60, -0.25, 3.45, 1.00)
        sphere(2, -0.20, -0.60, 4.50, 0.85)
        sphere(2, 0.30, 0.60, 4.30, 0.85)
    elif name == "tree_beech":
        prism(1, 0.0, 0.0, 0.0, 3.0, 0.16)
        sphere(7, 0.10, 0.00, 4.00, 1.15)
        sphere(7, -0.15, 0.18, 4.95, 0.95)
        sphere(7, 0.08, -0.12, 5.75, 0.75)
    elif name == "tree_birch":
        prism(5, 0.0, 0.0, 0.0, 3.7, 0.12)
        sphere(7, 0.10, -0.05, 4.30, 0.80)
        sphere(7, -0.15, 0.10, 5.30, 0.70)
        sphere(7, 0.10, 0.00, 6.20, 0.60)
    elif name == "tree_spruce":
        prism(1, 0.0, 0.0, 0.0, 1.6, 0.18)
        cone(6, 0.05, 0.00, 1.05, 4.20, 1.30, 8, False)
        cone(6, -0.06, 0.08, 3.00, 6.00, 0.95, 8, False)
        cone(6, 0.04, -0.05, 4.90, 7.50, 0.60, 8, False)
    elif name == "tree_fir":
        prism(1, 0.0, 0.0, 0.0, 1.2, 0.20)
        cone(6, -0.05, 0.04, 0.90, 3.80, 1.70, 8, False)
        cone(6, 0.07, -0.03, 2.50, 5.50, 1.35, 8, False)
        cone(6, -0.03, 0.05, 4.20, 6.80, 0.90, 8, False)
    elif name in TREE_VARIANTS:
        spec = TREE_VARIANTS[name]
        tid, th, tr = spec["trunk"]
        prism(tid, 0.0, 0.0, 0.0, th, tr)
        fid = spec["foliage"]
        if "spheres" in spec:
            for cx, cy, cz, r in spec["spheres"]:
                sphere(fid, cx, cy, cz, r)
        else:
            for cx, cy, z0, z1, r in spec["cones"]:
                cone(fid, cx, cy, z0, z1, r, 8, False)
    elif name == "fence":
        box(1, -0.5, -0.32, -0.09, 0.09, 0.0, 1.1)
        box(1, 0.32, 0.5, -0.09, 0.09, 0.0, 1.1)
        for z0 in (0.35, 0.75):
            box(1, -0.5, 0.5, -0.07, 0.07, z0, z0 + 0.13)
    elif name == "fence_end":
        box(1, -0.5, -0.32, -0.09, 0.09, 0.0, 1.1)
        for z0 in (0.35, 0.75):
            box(1, -0.32, 0.5, -0.07, 0.07, z0, z0 + 0.13)
    elif name == "fence_corner":
        box(1, -0.09, 0.09, -0.09, 0.09, 0.0, 1.1)
        for z0 in (0.35, 0.75):
            box(1, 0.09, 0.5, -0.07, 0.07, z0, z0 + 0.13)
            box(1, -0.07, 0.07, 0.09, 0.5, z0, z0 + 0.13)
    elif name == "fence_gate":
        box(1, -0.5, -0.32, -0.09, 0.09, 0.0, 1.1)
        box(1, 0.32, 0.5, -0.09, 0.09, 0.0, 1.1)
        box(1, -0.32, -0.03, -0.045, 0.045, 0.12, 0.98)
        box(1, 0.03, 0.32, -0.045, 0.045, 0.12, 0.98)
        box(1, -0.5, 0.5, -0.06, 0.06, 0.98, 1.10)
    elif name == "wall":
        box(3, -0.5, 0.5, -0.175, 0.175, 0.0, 1.15)
        box(3, -0.5, 0.5, -0.175, 0.175, 1.15, 1.27)
    elif name == "wall_end":
        box(3, -0.5, 0.5, -0.175, 0.175, 0.0, 1.15)
        box(3, -0.30, 0.5, -0.175, 0.175, 1.15, 1.27)
    elif name == "wall_corner":
        box(3, -0.175, 0.5, -0.175, 0.175, 0.0, 1.15)
        box(3, -0.175, 0.175, 0.175, 0.5, 0.0, 1.15)
        box(3, -0.175, 0.5, -0.175, 0.175, 1.15, 1.27)
        box(3, -0.175, 0.175, 0.175, 0.5, 1.15, 1.27)
    elif name == "wall_t":
        box(3, -0.5, 0.5, -0.175, 0.175, 0.0, 1.15)
        box(3, -0.175, 0.175, 0.175, 0.5, 0.0, 1.15)
        box(3, -0.5, 0.5, -0.175, 0.175, 1.15, 1.27)
        box(3, -0.175, 0.175, 0.175, 0.5, 1.15, 1.27)
    elif name == "city_wall":
        y0, y1 = -CW_T / 2.0, CW_T / 2.0
        box(3, -0.5, 0.5, y0, y1, 0.0, CW_H, top=False)
        quad(8, -0.5, 0.5, y0, y1, CW_H)
        for cx in (-0.25, 0.25):
            box(3, cx - CW_MW / 2.0, cx + CW_MW / 2.0,
                y0, y0 + CW_MD, CW_H, CW_H + CW_MH, bottom=False)
        box(3, -0.5, 0.5, y1 - CW_PD, y1, CW_H, CW_H + CW_PH,
            bottom=False)
    elif name == "city_wall_end":
        y0, y1 = -CW_T / 2.0, CW_T / 2.0
        box(3, -0.5, 0.5, y0, y1, 0.0, CW_H, top=False)
        quad(8, -0.5, 0.5, y0, y1, CW_H)
        box(3, -0.5, -0.38, y0 - 0.05, y1 + 0.05, 0.0, CW_H + 0.4)
        box(3, 0.075, 0.425, y0, y0 + CW_MD, CW_H, CW_H + CW_MH,
            bottom=False)
        box(3, -0.5, 0.5, y1 - CW_PD, y1, CW_H, CW_H + CW_PH,
            bottom=False)
    elif name == "city_wall_corner":
        y0, y1 = -CW_T / 2.0, CW_T / 2.0
        box(3, -0.35, 0.5, y0, y1, 0.0, CW_H, top=False)
        box(3, -0.35, 0.35, y1, 0.5, 0.0, CW_H, top=False)
        quad(8, -0.35, 0.5, y0, y1, CW_H)
        quad(8, -0.35, 0.35, y1, 0.5, CW_H)
        box(3, 0.075, 0.425, y0, y0 + CW_MD, CW_H,
            CW_H + CW_MH, bottom=False)
        box(3, -0.35, -0.05, y0, y0 + CW_MD, CW_H,
            CW_H + CW_MH, bottom=False)
        box(3, -0.35, -0.10, 0.075, 0.425, CW_H,
            CW_H + CW_MH, bottom=False)
        box(3, 0.35, 0.5, y1 - CW_PD, y1, CW_H,
            CW_H + CW_PH, bottom=False)
        box(3, 0.23, 0.35, 0.35, 0.5, CW_H,
            CW_H + CW_PH, bottom=False)
    elif name == "city_wall_t":
        y0, y1 = -CW_T / 2.0, CW_T / 2.0
        box(3, -0.5, 0.5, y0, y1, 0.0, CW_H, top=False)
        box(3, -0.35, 0.35, y1, 0.5, 0.0, CW_H, top=False)
        quad(8, -0.5, 0.5, y0, y1, CW_H)
        quad(8, -0.35, 0.35, y1, 0.5, CW_H)
        for cx in (-0.25, 0.25):
            box(3, cx - CW_MW / 2.0, cx + CW_MW / 2.0,
                y0, y0 + CW_MD, CW_H, CW_H + CW_MH, bottom=False)
        box(3, -0.35, -0.10, 0.075, 0.425, CW_H,
            CW_H + CW_MH, bottom=False)
        box(3, 0.10, 0.35, 0.075, 0.425, CW_H,
            CW_H + CW_MH, bottom=False)
        box(3, -0.5, -0.35, y1 - CW_PD, y1, CW_H,
            CW_H + CW_PH, bottom=False)
        box(3, 0.35, 0.5, y1 - CW_PD, y1, CW_H,
            CW_H + CW_PH, bottom=False)
    elif name == "gate":
        for x0, x1 in ((-1.5, -1.0), (1.0, 1.5)):
            box(3, x0, x1, -1.0, 1.0, 0.0, CW_H, top=False)
            quad(8, x0, x1, -1.0, 1.0, CW_H)
        for x0, x1, zb in ((-1.0, -0.75, 2.684), (-0.75, -0.5, 2.981),
                           (-0.5, -0.25, 3.127), (-0.25, 0.0, 3.192),
                           (0.0, 0.25, 3.192), (0.25, 0.5, 3.127),
                           (0.5, 0.75, 2.981), (0.75, 1.0, 2.684)):
            box(3, x0, x1, -1.0, 1.0, zb, CW_H, top=False)
        quad(8, -1.0, 1.0, -1.0, 1.0, CW_H)
        for x0 in (-1.5, 1.0):
            for cx in (x0 + 0.13, x0 + 0.37):
                box(3, cx - 0.09, cx + 0.09, -1.0, -0.75,
                    CW_H, 5.2, bottom=False)
        box(3, -1.5, 1.5, 0.9, 1.0, CW_H, CW_H + CW_PH,
            bottom=False)
        box(1, -0.99, -0.93, -0.9, -0.2, 0.0, 2.1)
        box(1, 0.93, 0.99, -0.9, -0.2, 0.0, 2.1)
    elif name == "barrel":
        prism(1, 0.0, 0.0, 0.0, 0.9, 0.30, 8)
        for z0 in (0.10, 0.40, 0.70):
            ring(4, 0.0, 0.0, z0, z0 + 0.05, 0.315, 0.30, 8)
    elif name == "crate":
        box(1, -0.4, 0.4, -0.4, 0.4, 0.0, 0.8)
        for x0, x1 in ((-0.42, -0.36), (0.36, 0.42)):
            for y0, y1 in ((-0.42, -0.36), (0.36, 0.42)):
                box(1, x0, x1, y0, y1, 0.0, 0.82)
    elif name == "sack":
        box(9, -0.25, 0.25, -0.25, 0.25, 0.0, 0.42)
        cone(9, 0.0, 0.0, 0.42, 0.68, 0.28, 8, False)
        prism(9, 0.0, 0.0, 0.62, 0.70, 0.09, 6)
    elif name == "cart":
        box(1, -0.6, 0.6, -0.35, 0.35, 0.25, 0.4)
        box(1, -0.6, 0.6, -0.35, -0.3, 0.4, 0.55)
        box(1, -0.6, 0.6, 0.3, 0.35, 0.4, 0.55)
        box(1, 0.45, 0.5, -0.3, 0.3, 0.0, 0.25)
        box(4, -0.42, -0.38, -0.45, 0.45, 0.28, 0.33)
        wheel(1, -0.4, -0.42, 0.32, 0.30)
        wheel(1, -0.4, 0.42, 0.32, 0.30)
        wheel(4, -0.4, -0.42, 0.32, 0.08, 0.1)
        wheel(4, -0.4, 0.42, 0.32, 0.08, 0.1)
        box(1, 0.6, 0.95, -0.03, 0.03, 0.3, 0.4)
    elif name == "wagon":
        box(1, -1.1, 1.1, -0.5, 0.5, 0.45, 0.65)
        box(1, -1.1, 1.1, -0.5, -0.45, 0.65, 0.9)
        box(1, -1.1, 1.1, 0.45, 0.5, 0.65, 0.9)
        box(4, -0.78, -0.72, -0.58, 0.58, 0.35, 0.42)
        box(4, 0.72, 0.78, -0.58, 0.58, 0.35, 0.42)
        for wx in (-0.75, 0.75):
            for wy in (-0.55, 0.55):
                wheel(1, wx, wy, 0.38, 0.36)
                wheel(4, wx, wy, 0.38, 0.09, 0.12)
        box(1, 1.1, 1.6, -0.04, 0.04, 0.45, 0.55)
    elif name == "well":
        prism(3, 0.0, 0.0, 0.0, 0.8, 0.45, 8, False)
        prism(3, 0.0, 0.0, 0.55, 0.7, 0.32, 8, False)
        ring(3, 0.0, 0.0, 0.7, 0.8, 0.45, 0.32, 8)
        prism(11, 0.0, 0.0, 0.55, 0.56, 0.32, 8)
        box(1, -0.42, -0.34, -0.05, 0.05, 0.8, 1.6)
        box(1, 0.34, 0.42, -0.05, 0.05, 0.8, 1.6)
        box(1, -0.46, 0.46, -0.05, 0.05, 1.55, 1.65)
        wln = math.sqrt(0.25 * 0.25 + 0.36 * 0.36)
        add(1, [(-0.5, -0.36, 1.7), (0.5, -0.36, 1.7),
                (0.5, 0.0, 1.95), (-0.5, 0.0, 1.95)],
            (0, -0.25 / wln, 0.36 / wln))
        add(1, [(0.5, 0.36, 1.7), (-0.5, 0.36, 1.7),
                (-0.5, 0.0, 1.95), (0.5, 0.0, 1.95)],
            (0, 0.25 / wln, 0.36 / wln))
        add(1, [(0.5, -0.36, 1.7), (0.5, 0.36, 1.7),
                (0.5, 0.0, 1.95)], (1, 0, 0))
        add(1, [(-0.5, 0.36, 1.7), (-0.5, -0.36, 1.7),
                (-0.5, 0.0, 1.95)], (-1, 0, 0))
        prism(1, 0.0, 0.0, 0.95, 1.15, 0.10, 8)
        box(4, -0.015, 0.015, -0.015, 0.015, 1.15, 1.55)
    elif name == "statue":
        box(3, -0.4, 0.4, -0.4, 0.4, 0.0, 0.4)
        box(3, -0.3, 0.3, -0.3, 0.3, 0.4, 0.8)
        box(3, -0.18, 0.18, -0.18, 0.18, 0.8, 1.9)
        p0 = (-0.18, -0.18, 1.9)
        p1 = (0.18, -0.18, 1.9)
        p2 = (0.18, 0.18, 1.9)
        p3 = (-0.18, 0.18, 1.9)
        ap = (0.0, 0.0, 2.2)
        poly(3, [p0, p1, ap], (0, 0, 2.0))
        poly(3, [p1, p2, ap], (0, 0, 2.0))
        poly(3, [p2, p3, ap], (0, 0, 2.0))
        poly(3, [p3, p0, ap], (0, 0, 2.0))
    elif name == "trough":
        box(1, -0.5, 0.5, -0.25, -0.2, 0.0, 0.35)
        box(1, -0.5, 0.5, 0.2, 0.25, 0.0, 0.35)
        box(1, -0.5, -0.45, -0.2, 0.2, 0.0, 0.35)
        box(1, 0.45, 0.5, -0.2, 0.2, 0.0, 0.35)
        box(1, -0.45, 0.45, -0.2, 0.2, 0.0, 0.12)
        quad(11, -0.45, 0.45, -0.2, 0.2, 0.3)
    elif name == "woodpile":
        for cy, cz in ((-0.26, 0.12), (0.0, 0.12), (0.26, 0.12),
                       (-0.13, 0.33), (0.13, 0.33), (0.0, 0.54)):
            log(1, -0.45, 0.45, cy, cz, 0.11, 8)
    elif name == "ladder":
        for x0, x1 in ((-0.2, -0.15), (0.15, 0.2)):
            box(1, x0, x1, -0.04, 0.04, 0.0, 1.8)
        for z0 in (0.25, 0.6, 0.95, 1.3, 1.65):
            box(1, -0.18, 0.18, -0.03, 0.03, z0, z0 + 0.04)
    elif name == "bench":
        box(1, -0.5, 0.5, -0.2, 0.2, 0.4, 0.48)
        box(1, -0.5, 0.5, 0.14, 0.2, 0.48, 0.9)
        for x0 in (-0.42, 0.34):
            for y0 in (-0.16, 0.12):
                box(1, x0, x0 + 0.08, y0, y0 + 0.08, 0.0, 0.4)
    elif name == "haystack":
        cone(10, 0.0, 0.0, 0.0, 1.55, 0.5, 8, False)
        sphere(10, 0.0, 0.0, 1.35, 0.45, 8, 4)
    elif name == "bridge_deck":
        bridge_deck_base()
    elif name == "bridge_rail":
        bridge_deck_base()
        bridge_rails((-1,))
    elif name == "bridge_rail2":
        bridge_deck_base()
        bridge_rails((-1, 1))
    elif name == "bridge_abutment":
        box(3, -1.0, 1.0, -1.0, 1.0, 0.0, 0.15)
        box(3, -0.95, 0.95, -0.95, 0.95, 0.15, 0.55)
        box(1, -1.0, 1.0, -1.0, 1.0, 0.55, 0.7)
    elif name == "bridge_pier":
        box(3, -0.45, 0.45, -0.45, 0.45, 0.0, 0.15)
        box(3, -0.3, 0.3, -0.3, 0.3, 0.15, 0.45)
        box(3, -0.45, 0.45, -0.45, 0.45, 0.45, 0.55)
    elif name == "tower_wall":
        tower_shell(1.0, 7.2, 0.7, 1.4, (0.7, 2.9, 5.1), 2)
        tower_top(1.0, 7.2, 4, 0.0)
    elif name == "tower_wall_roof":
        tower_shell(1.0, 7.2, 0.7, 1.4, (0.7, 2.9, 5.1), 2)
        tower_top(1.0, 7.2, 4, 2.6)
    elif name == "tower_gate":
        tower_shell(1.5, 8.4, 0.9, 1.6, (0.8, 3.4, 6.0), 3)
        tower_top(1.5, 8.4, 6, 0.0)
    elif name == "tower_gate_roof":
        tower_shell(1.5, 8.4, 0.9, 1.6, (0.8, 3.4, 6.0), 3)
        tower_top(1.5, 8.4, 6, 3.0)
    elif name == "market_stall_1x2":
        for px in (-0.42, 0.42):
            for py in (-0.88, 0.88):
                pole(px, py, 0.0, 2.35, 0.045)
        box(1, -0.46, 0.46, -0.82, 0.78, 0.82, 0.96)
        box(1, -0.46, 0.46, -0.86, -0.80, 0.35, 0.82)
        box(1, -0.42, 0.42, -0.74, 0.72, 0.22, 0.30)
        awning(14, -0.5, 0.5, 0.95, -1.0, 2.45, 2.05)
        box(14, -0.5, 0.5, -1.02, -0.96, 1.82, 2.05)
        for cx, cy, r in ((-0.2, -0.45, 0.13), (0.18, -0.3, 0.12),
                          (0.0, 0.2, 0.14)):
            sphere(15, cx, cy, 0.96 + r * 0.4, r, 6, 3)
    elif name == "market_stall_2x2":
        for px in (-0.88, 0.88):
            for py in (-0.88, 0.88):
                pole(px, py, 0.0, 2.55, 0.05)
        box(1, -0.92, 0.92, -0.9, -0.55, 0.82, 0.98)
        box(1, -0.92, -0.55, -0.55, 0.9, 0.82, 0.98)
        box(1, 0.55, 0.92, -0.55, 0.9, 0.82, 0.98)
        box(1, -0.92, 0.92, -0.9, -0.84, 0.35, 0.82)
        box(1, -0.42, 0.42, -0.7, 0.7, 0.2, 0.28)
        awning(14, -1.0, 1.0, 0.95, -1.0, 2.7, 2.2)
        box(14, -1.0, 1.0, -1.02, -0.96, 1.95, 2.2)
        for cx, cy, r in ((-0.2, -0.72, 0.15), (0.25, -0.72, 0.13),
                          (-0.75, 0.0, 0.14), (0.75, 0.15, 0.14),
                          (0.2, 0.55, 0.15)):
            sphere(15, cx, cy, 0.98 + r * 0.4, r, 6, 3)
    elif name == "market_table":
        for px in (-0.36, 0.36):
            for py in (-0.3, 0.3):
                box(1, px - 0.04, px + 0.04, py - 0.04, py + 0.04, 0.0, 0.74)
        box(1, -0.46, 0.46, -0.4, 0.4, 0.74, 0.82)
        box(1, -0.5, 0.5, -0.05, 0.05, 0.2, 0.28)
    elif name == "market_scale":
        box(3, -0.28, 0.28, -0.28, 0.28, 0.0, 0.1)
        box(1, -0.04, 0.04, -0.04, 0.04, 0.1, 1.45)
        box(4, -0.42, 0.42, -0.03, 0.03, 1.45, 1.5)
        for sx in (-0.34, 0.34):
            box(4, sx - 0.008, sx + 0.008, -0.008, 0.008, 1.16, 1.45)
            box(4, sx - 0.15, sx + 0.15, -0.15, 0.15, 1.08, 1.15)
            sphere(15, sx, 0.0, 1.19, 0.09, 6, 3)
    elif name == "market_basket":
        prism(1, 0.0, 0.0, 0.0, 0.04, 0.30, 8)
        ring(10, 0.0, 0.0, 0.04, 0.32, 0.32, 0.27, 8)
        for sx in (-0.06, 0.06):
            box(10, sx - 0.02, sx + 0.02, -0.012, 0.012, 0.32, 0.5)
        box(10, -0.08, 0.08, -0.012, 0.012, 0.48, 0.52)
        sphere(15, -0.06, 0.02, 0.3, 0.09, 6, 3)
        sphere(15, 0.08, -0.04, 0.3, 0.08, 6, 3)
    elif name == "display_veg":
        box(1, -0.46, 0.46, -0.34, 0.34, 0.0, 0.2)
        box(1, -0.46, 0.46, -0.34, -0.29, 0.2, 0.28)
        box(1, -0.46, 0.46, 0.29, 0.34, 0.2, 0.28)
        for cx, cy, r in ((-0.28, 0.0, 0.12), (-0.05, 0.1, 0.11),
                          (0.16, -0.08, 0.13), (0.3, 0.12, 0.1),
                          (0.04, -0.15, 0.1)):
            sphere(15, cx, cy, 0.23 + r * 0.4, r, 6, 3)
    elif name == "display_fish":
        box(1, -0.46, 0.46, -0.32, 0.32, 0.0, 0.16)
        box(1, -0.46, -0.42, -0.32, 0.32, 0.16, 0.24)
        box(1, 0.42, 0.46, -0.32, 0.32, 0.16, 0.24)
        for yy in (-0.18, 0.0, 0.18):
            box(15, -0.30, 0.30, yy - 0.055, yy + 0.055, 0.17, 0.24)
            add(15, [(0.30, yy, 0.17), (0.42, yy - 0.09, 0.17),
                     (0.42, yy + 0.09, 0.17)],
                (0.8944271909999159, 0.0, 0.4472135954999579))
    elif name == "display_bread":
        box(1, -0.46, 0.46, -0.3, 0.3, 0.0, 0.16)
        box(1, -0.46, 0.46, -0.3, -0.26, 0.16, 0.24)
        box(1, -0.46, 0.46, 0.26, 0.3, 0.16, 0.24)
        for cx in (-0.26, 0.0, 0.26):
            prism(15, cx, 0.0, 0.16, 0.34, 0.12, 8)
    elif name == "market_cross":
        box(3, -0.45, 0.45, -0.45, 0.45, 0.0, 0.12)
        box(3, -0.34, 0.34, -0.34, 0.34, 0.12, 0.26)
        prism(3, 0.0, 0.0, 0.26, 2.55, 0.09, 8)
        box(3, -0.4, 0.4, -0.055, 0.055, 2.2, 2.31)
        box(3, -0.055, 0.055, -0.055, 0.055, 2.05, 2.75)
    elif name == "flag_wall":
        box(3, -0.5, -0.36, -0.05, 0.0, 0.0, 0.1)
        box(3, -0.5, -0.36, 0.0, 0.05, 0.0, 0.1)
        box(4, -0.5, -0.42, -0.03, 0.03, 0.1, 0.16)
        pole(-0.42, 0.0, 0.1, 2.55, 0.04)
        box(1, -0.42, 0.32, -0.03, 0.03, 2.5, 2.56)
        box(14, -0.42, 0.28, -0.012, 0.012, 1.45, 2.48)
        prism(4, -0.42, 0.0, 2.56, 2.62, 0.055, 8)
    elif name == "flag_gate":
        box(3, -0.05, 0.0, -0.5, -0.36, 0.0, 0.1)
        box(3, 0.0, 0.05, -0.5, -0.36, 0.0, 0.1)
        box(4, -0.03, 0.03, -0.5, -0.42, 0.1, 0.16)
        pole(0.0, -0.42, 0.1, 3.85, 0.045)
        box(1, -0.45, 0.45, -0.45, -0.39, 3.8, 3.86)
        box(14, -0.42, 0.42, -0.432, -0.408, 1.55, 3.78)
        box(14, -0.42, 0.42, -0.432, -0.408, 1.35, 1.55)
        prism(4, 0.0, -0.42, 3.86, 3.92, 0.055, 8)
    elif name == "flag_house":
        box(3, 0.36, 0.5, -0.05, 0.0, 0.0, 0.1)
        box(3, 0.36, 0.5, 0.0, 0.05, 0.0, 0.1)
        box(4, 0.42, 0.5, -0.03, 0.03, 0.1, 0.16)
        pole(0.44, 0.0, 0.16, 2.5, 0.035)
        box(1, 0.2, 0.44, -0.03, 0.03, 2.44, 2.5)
        box(14, 0.22, 0.42, -0.012, 0.012, 1.05, 2.42)
        prism(4, 0.44, 0.0, 2.5, 2.56, 0.05, 8)
    elif name == "sign_hanging":
        box(4, 0.42, 0.5, -0.04, 0.04, 0.0, 2.45)
        box(4, 0.2, 0.5, -0.03, 0.03, 2.39, 2.45)
        box(4, 0.29, 0.33, -0.015, 0.015, 2.1, 2.39)
        box(1, 0.28, 0.34, -0.22, 0.22, 1.6, 2.1)
        box(4, 0.27, 0.35, -0.2, 0.2, 1.55, 1.6)
    elif name == "portcullis":
        for sx in (-1.0, 1.0):
            x0 = sx if sx < 0 else sx - 0.06
            x1 = sx + 0.06 if sx < 0 else sx
            box(4, x0, x1, -0.03, 0.0, 0.0, 2.4)
            box(4, x0, x1, 0.0, 0.03, 0.0, 2.4)
        for bx in (-0.9, -0.6, -0.3, 0.0, 0.3, 0.6, 0.9):
            box(4, bx - 0.03, bx + 0.03, -0.03, 0.03, 0.2, 2.4)
        for bz in (0.5, 1.1, 1.7, 2.3):
            box(4, -0.95, 0.95, -0.03, 0.03, bz, bz + 0.08)
        box(1, -1.0, 1.0, -0.06, 0.06, 2.4, 2.55)
    elif name == "wall_stairs":
        n = 10
        y0 = -1.0
        dy = 2.0 / n
        for i in range(n):
            z = 0.48 * (i + 1)
            box(3, -0.45, 0.45, y0 + i * dy, y0 + (i + 1) * dy, 0.0, z)
        for i in (0, 3, 6, 9):
            yy = y0 + (i + 0.5) * dy
            z = 0.48 * (i + 1) + 0.8
            box(1, -0.48, -0.44, yy - 0.03, yy + 0.03, 0.0, z)
            box(1, 0.44, 0.48, yy - 0.03, yy + 0.03, 0.0, z)
    elif name == "brazier":
        for k in range(3):
            th = 2.0 * math.pi * k / 3.0
            bx = 0.22 * math.cos(th)
            by = 0.22 * math.sin(th)
            box(4, bx - 0.03, bx + 0.03, by - 0.03, by + 0.03, 0.0, 0.42)
        prism(4, 0.0, 0.0, 0.38, 0.46, 0.28, 8)
        ring(4, 0.0, 0.0, 0.46, 0.72, 0.32, 0.23, 8)
        for k in range(5):
            th = 2.0 * math.pi * k / 5.0
            sphere(4, 0.12 * math.cos(th), 0.12 * math.sin(th), 0.6, 0.07,
                   6, 3)
        cone(16, 0.0, 0.0, 0.62, 1.0, 0.14, 6, False)
        cone(16, 0.08, 0.04, 0.62, 0.88, 0.09, 6, False)
    elif name == "lantern":
        box(3, -0.18, 0.18, -0.18, 0.18, 0.0, 0.12)
        prism(4, 0.0, 0.0, 0.12, 2.0, 0.05, 8)
        box(4, -0.03, 0.28, -0.03, 0.03, 1.98, 2.04)
        for fx in (0.16, 0.34):
            for fy in (-0.09, 0.09):
                box(4, fx - 0.02, fx + 0.02, fy - 0.02, fy + 0.02,
                    1.68, 2.04)
        box(16, 0.18, 0.32, -0.07, 0.07, 1.72, 2.0)
        box(4, 0.14, 0.36, -0.11, 0.11, 2.04, 2.1)
        cone(4, 0.25, 0.0, 2.1, 2.18, 0.14, 4, False)
    elif name == "wall_torch":
        box(4, -0.12, 0.12, 0.38, 0.44, 0.9, 2.05)
        box(4, -0.03, 0.03, 0.2, 0.4, 1.75, 1.81)
        box(1, -0.04, 0.04, 0.14, 0.22, 1.0, 1.78)
        box(9, -0.07, 0.07, 0.12, 0.24, 1.78, 1.94)
        cone(16, 0.0, 0.18, 1.94, 2.2, 0.12, 6, False)
    elif name == "puddle":
        add(11, [(-0.38, -0.12, 0.02), (-0.16, -0.36, 0.02),
                 (0.22, -0.3, 0.02), (0.42, 0.02, 0.02),
                 (0.18, 0.34, 0.02), (-0.24, 0.3, 0.02)], (0, 0, 1))
        add(11, [(-0.1, -0.05, 0.025), (0.05, -0.02, 0.025),
                 (0.02, 0.1, 0.025), (-0.12, 0.08, 0.025)], (0, 0, 1))
    elif name == "straw_patch":
        for x0, x1, y0, y1, z in ((-0.4, -0.05, -0.05, -0.01, 0.05),
                                  (-0.28, 0.08, 0.12, 0.16, 0.08),
                                  (-0.1, 0.3, -0.2, -0.16, 0.06),
                                  (0.05, 0.4, 0.24, 0.28, 0.1),
                                  (-0.42, -0.12, 0.28, 0.32, 0.04),
                                  (0.12, 0.42, -0.02, 0.02, 0.12),
                                  (-0.18, 0.12, -0.3, -0.26, 0.05),
                                  (-0.34, -0.02, 0.0, 0.04, 0.11)):
            box(10, x0, x1, y0, y1, 0.0, z)
    elif name == "dung_patch":
        for cx, cy, r in ((-0.2, -0.1, 0.14), (0.15, -0.2, 0.11),
                          (0.05, 0.18, 0.13), (0.28, 0.12, 0.08)):
            sphere(17, cx, cy, r, r, 6, 3)
    elif name == "clothesline":
        for py in (-0.88, 0.88):
            pole(0.0, py, 0.0, 2.05, 0.045)
            box(4, -0.06, 0.06, py - 0.06, py + 0.06, 1.98, 2.05)
        box(9, -0.012, 0.012, -0.88, 0.88, 1.98, 2.0)
        for py, cid in ((-0.55, 9), (-0.2, 14), (0.18, 9), (0.55, 14)):
            box(cid, -0.3, 0.3, py - 0.012, py + 0.012, 1.42, 1.97)
    elif name == "flower_box":
        box(1, -0.45, 0.45, -0.22, 0.22, 0.0, 0.35)
        box(17, -0.4, 0.4, -0.17, 0.17, 0.3, 0.36)
        for k in range(6):
            x = -0.32 + k * 0.13
            y = 0.08 if k % 2 else -0.06
            sphere(2, x, y, 0.42, 0.075, 6, 3)
            sphere(15, x, y, 0.47, 0.035, 5, 2)
    elif name == "sheaf":
        prism(10, 0.0, 0.0, 0.0, 0.45, 0.28, 8)
        prism(10, 0.0, 0.0, 0.45, 0.95, 0.18, 8)
        ring(9, 0.0, 0.0, 0.40, 0.54, 0.24, 0.18, 8)
        sphere(10, 0.0, 0.0, 0.98, 0.12, 6, 3)
        prism(1, 0.0, 0.0, 0.85, 1.32, 0.03, 8)
        for cx, cy, dz in ((0.10, -0.08, 1.22), (-0.09, 0.07, 1.18),
                           (0.0, 0.14, 1.15)):
            beam(10, (cx * 0.4, cy * 0.4, 0.92),
                 (cx * 1.6, cy * 1.6, dz), 0.022)
        box(9, 0.22, 0.32, -0.05, 0.05, 0.44, 0.54)
    elif name == "scarecrow":
        pole(0.0, 0.0, 0.0, 1.62, 0.045)
        box(1, -0.44, 0.44, -0.035, 0.035, 1.30, 1.40)
        cone(9, 0.0, 0.0, 0.55, 1.30, 0.30, 6, True)
        box(10, -0.48, -0.36, -0.06, 0.06, 1.28, 1.42)
        box(10, 0.36, 0.48, -0.06, 0.06, 1.28, 1.42)
        sphere(9, 0.03, -0.04, 1.48, 0.15, 6, 4)
        cone(10, 0.03, -0.04, 1.58, 1.90, 0.20, 6, True)
        box(10, -0.22, 0.28, -0.26, 0.18, 1.55, 1.58)
        beam(1, (-0.30, 0.0, 0.30), (-0.42, 0.0, 0.02), 0.03)
        beam(10, (0.42, 0.0, 1.34), (0.48, 0.0, 1.14), 0.02)
    elif name == "plough":
        box(1, -0.07, 0.07, -0.65, 0.82, 0.30, 0.42)
        box(4, -0.12, 0.12, 0.45, 0.86, 0.05, 0.30)
        nx, ny, nz = 0.0, -0.62, 0.78
        nl = math.sqrt(nx * nx + ny * ny + nz * nz)
        add(4, [(-0.12, 0.45, 0.30), (0.12, 0.45, 0.30),
                (0.24, 0.18, 0.12), (-0.24, 0.18, 0.12)],
            (nx / nl, ny / nl, nz / nl))
        beam(1, (-0.26, -0.60, 0.34), (-0.36, -0.98, 0.98), 0.035)
        beam(1, (0.26, -0.60, 0.34), (0.36, -0.98, 0.98), 0.035)
        box(1, -0.40, 0.40, -1.00, -0.94, 0.96, 1.02)
        beam(4, (0.0, 0.30, 0.55), (0.0, 0.60, 0.62), 0.025)
        box(4, -0.03, 0.03, 0.48, 0.58, 0.30, 0.56)
    elif name == "harrow":
        for x in (-0.36, 0.36):
            box(1, x - 0.035, x + 0.035, -0.85, 0.85, 0.10, 0.20)
        for y in (-0.55, 0.0, 0.55):
            box(1, -0.40, 0.40, y - 0.035, y + 0.035, 0.12, 0.20)
        for x in (-0.30, 0.0, 0.30):
            for y in (-0.70, -0.35, 0.0, 0.35, 0.70):
                box(4, x - 0.02, x + 0.02, y - 0.02, y + 0.02, 0.0, 0.16)
        box(4, -0.06, 0.06, 0.84, 0.98, 0.08, 0.18)
        beam(9, (0.0, 0.86, 0.16), (0.0, 0.98, 0.16), 0.018)
    elif name == "haystack_b":
        prism(1, 0.0, 0.0, 0.0, 1.50, 0.05, 6)
        cone(10, 0.0, 0.0, 0.0, 1.05, 0.55, 8, False)
        sphere(10, 0.0, 0.0, 1.10, 0.42, 8, 4)
        ring(1, 0.0, 0.0, 1.48, 1.52, 0.09, 0.05, 6)
    elif name == "grain_basket":
        prism(1, 0.0, 0.0, 0.0, 0.06, 0.30, 8)
        ring(1, 0.0, 0.0, 0.06, 0.38, 0.34, 0.28, 8)
        cone(10, 0.0, 0.0, 0.30, 0.46, 0.26, 8, True)
        for x in (-0.42, 0.42):
            box(1, x - 0.03, x + 0.03, -0.03, 0.03, 0.10, 0.34)
        beam(1, (0.10, 0.06, 0.42), (0.34, 0.28, 0.62), 0.018)
        box(1, 0.30, 0.40, 0.22, 0.34, 0.60, 0.64)
    elif name == "scythe":
        beam(1, (0.30, 0.20, 0.02), (-0.26, -0.16, 1.48), 0.035)
        beam(9, (-0.115, -0.065, 1.08), (-0.16, -0.09, 1.24), 0.045)
        slab(4, [(0.26, 0.14), (0.30, 0.22), (-0.56, 0.34),
                 (-0.58, 0.26)], 0.0, 0.06)
    elif name == "beehive":
        prism(1, 0.0, 0.0, 0.0, 0.05, 0.36, 8)
        cone(10, 0.0, 0.0, 0.05, 0.72, 0.40, 8, True)
        sphere(10, 0.0, 0.0, 0.70, 0.24, 8, 4)
        for z, ro in ((0.12, 0.37), (0.28, 0.30), (0.44, 0.23)):
            ring(1, 0.0, 0.0, z, z + 0.025, ro, ro - 0.035, 8)
        box(1, -0.06, 0.06, -0.40, -0.33, 0.10, 0.20)
    else:
        raise ValueError(name)
    return faces, socket_proj, raw_faces


def prop_faces(name, deg):
    return prop_geo(name, deg)[0]


def frame_for(faces):
    us, vs = [], []
    for _, verts, _n in faces:
        for u, v, _ in verts:
            us.append(u); vs.append(v)
    u0 = math.floor(min(us)) - MARGIN
    v0 = math.floor(min(vs)) - MARGIN
    u1 = math.ceil(max(us)) + MARGIN
    v1 = math.ceil(max(vs)) + MARGIN
    w = int(u1 - u0)
    h = int(v1 - v0)
    return {"u0": u0, "v0": v0, "w": w, "h": h,
            "cx": u0 + w / 2.0, "cy": v0 + h / 2.0}


def audit_faces(faces):
    xs, ys, zs = [], [], []
    walkway_z = None
    merlon_faces = 0
    top_z = -1e9
    for _fid, verts in faces:
        for pt in verts:
            xs.append(pt[0]); ys.append(pt[1]); zs.append(pt[2])
            if pt[2] > top_z:
                top_z = pt[2]
    for fid, verts in faces:
        fz = [pt[2] for pt in verts]
        if fid == 8:
            mz = max(fz)
            walkway_z = mz if walkway_z is None else max(walkway_z, mz)
        if fid == 3 and min(fz) >= top_z - 0.8 - 1e-9 and \
                max(fz) >= top_z - 1e-9:
            merlon_faces += 1
    return {
        "min": [round(min(xs), 4), round(min(ys), 4), round(min(zs), 4)],
        "max": [round(max(xs), 4), round(max(ys), 4), round(max(zs), 4)],
        "size": [round(max(xs) - min(xs), 4),
                 round(max(ys) - min(ys), 4),
                 round(max(zs) - min(zs), 4)],
        "walkway_z": None if walkway_z is None else round(walkway_z, 4),
        "merlons": int(round(merlon_faces / 5.0)),
    }


def reset_scene():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    sc = bpy.context.scene
    sc.render.engine = "CYCLES"
    sc.cycles.device = "CPU"
    sc.cycles.samples = 1
    sc.cycles.use_denoising = False
    sc.cycles.use_adaptive_sampling = False
    sc.render.filter_size = 0.01
    sc.render.film_transparent = True
    sc.render.use_file_extension = False
    sc.render.image_settings.file_format = "OPEN_EXR"
    sc.render.image_settings.color_mode = "RGBA"
    sc.render.image_settings.color_depth = "32"
    sc.render.image_settings.exr_codec = "ZIP"
    sc.view_settings.view_transform = "Standard"
    sc.view_settings.look = "None"
    cd = bpy.data.cameras.new("Cam")
    cd.type = "ORTHO"
    cd.clip_start = 0.01
    cd.clip_end = 4000.0
    cam = bpy.data.objects.new("Cam", cd)
    sc.collection.objects.link(cam)
    sc.camera = cam
    return sc, cam


def make_mat(fid):
    mat = bpy.data.materials.new("id%02d" % fid)
    mat.use_nodes = True
    nt = mat.node_tree
    nt.nodes.clear()
    out = nt.nodes.new("ShaderNodeOutputMaterial")
    colour = (fid / 64.0, 0.0, 0.0, 1.0)
    try:
        em = nt.nodes.new("ShaderNodeEmission")
        em.inputs["Color"].default_value = colour
        em.inputs["Strength"].default_value = 1.0
        nt.links.new(em.outputs["Emission"], out.inputs["Surface"])
    except Exception:
        bsdf = nt.nodes.new("ShaderNodeBsdfPrincipled")
        bsdf.inputs["Base Color"].default_value = (0, 0, 0, 1)
        for name in ("Emission Color", "Emission"):
            if name in bsdf.inputs:
                bsdf.inputs[name].default_value = colour
                break
        bsdf.inputs["Emission Strength"].default_value = 1.0
        nt.links.new(bsdf.outputs["BSDF"], out.inputs["Surface"])
    return mat


def build_objects(sc, faces, tag):
    objs = []
    for i, (fid, verts, _n) in enumerate(faces):
        me = bpy.data.meshes.new("%s_%03d" % (tag, i))
        me.from_pydata(verts, [], [list(range(len(verts)))])
        me.update()
        ob = bpy.data.objects.new("%s_%03d" % (tag, i), me)
        sc.collection.objects.link(ob)
        ob.data.materials.append(make_mat(fid))
        objs.append(ob)
    return objs


def remove_objects(objs):
    for ob in objs:
        me = ob.data
        bpy.data.objects.remove(ob, do_unlink=True)
        if me is not None:
            bpy.data.meshes.remove(me)


def render_ids(sc, cam, frame, path):
    w, h = frame["w"], frame["h"]
    sc.render.resolution_x = w
    sc.render.resolution_y = h
    sc.render.resolution_percentage = 100
    cam.data.ortho_scale = float(max(w, h))
    cam.location = (frame["cx"], frame["cy"], 1000.0)
    cam.rotation_euler = (0.0, 0.0, 0.0)
    sc.render.filepath = path
    bpy.context.view_layer.update()
    bpy.ops.render.render(write_still=True)
    if not os.path.exists(path):
        raise RuntimeError("render missing: " + path)
    img = bpy.data.images.load(path, check_existing=False)
    img.colorspace_settings.name = "Non-Color"
    px = list(img.pixels)
    ids = bytearray(w * h)
    bad_alpha = 0
    bad_id = 0
    for i in range(w * h):
        a = px[i * 4 + 3]
        if a < 0.5:
            continue
        if abs(a - 1.0) > 0.01:
            bad_alpha += 1
        r = px[i * 4] * 64.0
        v = int(round(r))
        if abs(r - v) > 0.05 or v not in FACE_NAMES:
            bad_id += 1
            v = 0
        ids[i] = v
    bpy.data.images.remove(img)
    return ids, bad_alpha, bad_id


def only_names():
    args = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
    if "--only" not in args:
        return None
    return set(args[args.index("--only") + 1].split(","))


def main():
    root = out_root()
    only = only_names()
    old_path = os.path.join(root, "index.json")
    old = {}
    if only is not None and os.path.exists(old_path):
        with open(old_path, "r", encoding="utf-8") as fh:
            old = json.load(fh)
    index = {"version": "v5-props-iso/1", "props": list(PROPS),
             "rotations": list(ROTS),
             "faces": {str(k): FACE_NAMES[k] for k in FACE_NAMES},
             "scale": SCALE}
    for name in PROPS:
        if only is not None and name not in only:
            if name not in old:
                raise RuntimeError("missing existing index " + name)
            index[name] = old[name]
            continue
        index[name] = {}
        for deg in ROTS:
            faces, socket_proj, raw_faces = prop_geo(name, deg)
            frame = frame_for(faces)
            sc, cam = reset_scene()
            objs = build_objects(sc, faces, "%s_%d" % (name, deg))
            folder = os.path.join(root, name, str(deg))
            os.makedirs(folder, exist_ok=True)
            exr = os.path.join(folder, "render.exr")
            ids, bad_alpha, bad_id = render_ids(sc, cam, frame, exr)
            remove_objects(objs)
            with open(os.path.join(folder, "raw.bin"), "wb") as fh:
                fh.write(bytes(ids))
            sock2, sock3 = [], []
            for entry in SOCKETS.get(name, ()):
                sx, sy = rotate(entry[0], entry[1], deg)
                sz = entry[2] if len(entry) > 2 else 0.0
                sock2.append([round(sx, 4), round(sy, 4)])
                sock3.append([round(sx, 4), round(sy, 4), round(sz, 4)])
            meta = {
                "rotation": deg, "size": [frame["w"], frame["h"]],
                "u0": frame["u0"], "v0": frame["v0"],
                "faces": {str(k): FACE_NAMES[k] for k in FACE_NAMES},
                "bad_alpha_px": bad_alpha, "bad_id_px": bad_id,
                "scale": SCALE,
                "sockets": sock2,
                "socket_points": sock3,
                "socket_vertices_px": [
                    [p[0], p[1]] for p in sorted({
                        (round(u - frame["u0"], 2),
                         round((frame["v0"] + frame["h"]) - v, 2))
                        for u, v, _d in socket_proj})],
                "audit": audit_faces(raw_faces),
                "spec": SPECS.get(name)
            }
            polys = {}
            depths = {}
            normals = {}
            for fid, verts, normal in faces:
                pts = []
                total = 0.0
                for u, v, d in verts:
                    pts.append([round(u - frame["u0"], 2),
                                round((frame["v0"] + frame["h"]) - v, 2)])
                    total += d
                polys.setdefault(str(fid), []).append(pts)
                depths.setdefault(str(fid), []).append(total / len(verts))
                normals.setdefault(str(fid), []).append(normal)
            meta["faces_px"] = polys
            meta["faces_depth"] = depths
            meta["faces_normal"] = normals
            with open(os.path.join(folder, "meta.json"), "w",
                      encoding="utf-8") as fh:
                json.dump(meta, fh, indent=2, sort_keys=True)
            index[name][str(deg)] = meta
            print("VIEW", name, deg, "size", frame["w"], frame["h"],
                  "bad", bad_alpha, bad_id)
    with open(os.path.join(root, "index.json"), "w", encoding="utf-8") as fh:
        json.dump(index, fh, indent=2, sort_keys=True)
    print("PROPS_ISO_OK", root)


if __name__ == "__main__":
    main()
