import bpy
import json
import math
import os
import sys

MARGIN = 14
RISE = 1.5 * math.tan(math.radians(56.0))
SHOP_RISE = 1.0 * math.tan(math.radians(56.0))
ROTS = (0, 90, 180, 270)
MAIN_REF = (3.0, 1.5, 2.4)
SHOP_REF = (1.5, 4.5, 1.2)
FACE_NAMES = {
    1: "wall_south", 2: "wall_north", 3: "wall_east", 4: "wall_west",
    5: "roof_front", 6: "roof_back", 7: "gable_a", 8: "gable_b",
    20: "ground", 21: "courtyard", 30: "shop_window", 31: "awning",
    32: "sign", 33: "forge", 34: "chimney", 35: "anvil",
    36: "woodpile", 37: "door", 38: "bench", 39: "vat",
    40: "pit", 41: "coal", 42: "clay", 43: "cloth_prop",
    44: "metal_prop", 45: "straw", 46: "block", 53: "fire",
    55: "water",
}
TRADES = (
    ("smithy", "Schmiede", ("forge", "anvil", "coal"), "p01"),
    ("bakery", "Baeckerei", ("oven", "woodpile", "flour"), "p11"),
    ("weaving", "Weberei", ("loom", "wool", "rack"), "p09"),
    ("brewery", "Brauerei", ("barrels", "vat", "hops"), "p04"),
    ("cooper", "Boettcherei", ("barrels", "bench", "hoops"), "p08"),
    ("carpentry", "Tischlerei", ("bench", "woodpile", "tools"), "p03"),
    ("tannery", "Gerberei", ("pits", "rack", "vat"), "p07"),
    ("pottery", "Toepferei", ("kiln", "pots", "clay"), "p02"),
    ("butcher", "Metzgerei und Fisch", ("block", "rail", "salt"), "p06"),
    ("apothecary", "Apotheke und Schreiber", ("table", "herbs", "shelf"), "p05"),
)
SIGNATURES = {
    "smithy": (33, 35, 41, 53),
    "bakery": (33, 53, 36),
    "weaving": (38, 43),
    "brewery": (36, 39, 55),
    "cooper": (36, 38, 44),
    "carpentry": (38, 36, 44),
    "tannery": (40, 55, 43),
    "pottery": (33, 53, 42),
    "butcher": (46, 44, 43),
    "apothecary": (38, 43),
}


def out_root():
    args = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
    if "--out" in args:
        return os.path.abspath(args[args.index("--out") + 1])
    return os.path.join(os.path.dirname(os.path.abspath(__file__)),
                        "proj", "craft_iso")


def arg_value(name):
    args = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
    if name not in args:
        return None
    return args[args.index(name) + 1]


def project(x, y, z):
    return ((x - y) * 16.0, -(x + y) * 8.0 + 9.0 * z, x + y + z)


def rotate(x, y, deg):
    if deg == 0:
        return x, y
    if deg == 90:
        return 3.0 - (y - 3.0), 3.0 + (x - 3.0)
    if deg == 180:
        return 6.0 - x, 6.0 - y
    if deg == 270:
        return 3.0 + (y - 3.0), 3.0 - (x - 3.0)
    raise ValueError(deg)


def tile(i, j, inset):
    return 3.0 + i + inset, 3.0 + j + inset, 1.0 - 2.0 * inset


def faces_for(trade, deg):
    faces = []

    def p(x, y, z):
        xr, yr = rotate(x, y, deg)
        return project(xr, yr, z)

    def q(x, y, z):
        xr, yr = rotate(x, y, deg)
        return (xr, yr, z)

    def quad(fid, pts, ref=MAIN_REF):
        proj = [p(*pt) for pt in pts]
        a = q(*pts[0])
        b = q(*pts[1])
        c = q(*pts[2])
        ux, uy, uz = b[0] - a[0], b[1] - a[1], b[2] - a[2]
        vx, vy, vz = c[0] - a[0], c[1] - a[1], c[2] - a[2]
        nx = uy * vz - uz * vy
        ny = uz * vx - ux * vz
        nz = ux * vy - uy * vx
        ln = math.sqrt(nx * nx + ny * ny + nz * nz) or 1.0
        nx, ny, nz = nx / ln, ny / ln, nz / ln
        if fid not in (20, 21):
            cc = [0.0, 0.0, 0.0]
            for pt in pts:
                cq = q(*pt)
                cc[0] += cq[0]
                cc[1] += cq[1]
                cc[2] += cq[2]
            n = float(len(pts))
            rq = q(ref[0], ref[1], ref[2])
            ox = cc[0] / n - rq[0]
            oy = cc[1] / n - rq[1]
            oz = cc[2] / n - rq[2]
            if nx * ox + ny * oy + nz * oz < 0:
                nx, ny, nz = -nx, -ny, -nz
        faces.append((fid, proj, [nx, ny, nz]))

    def box(fid, x0, x1, y0, y1, z0, z1, top_fid=None, bottom_fid=None,
            ref=None):
        if ref is None:
            ref = ((x0 + x1) * 0.5, (y0 + y1) * 0.5, (z0 + z1) * 0.5)
        quad(bottom_fid or fid,
             [(x0, y0, z0), (x1, y0, z0), (x1, y1, z0), (x0, y1, z0)], ref)
        quad(top_fid or fid,
             [(x0, y0, z1), (x1, y0, z1), (x1, y1, z1), (x0, y1, z1)], ref)
        quad(fid, [(x0, y0, z0), (x1, y0, z0), (x1, y0, z1), (x0, y0, z1)],
             ref)
        quad(fid, [(x1, y1, z0), (x0, y1, z0), (x0, y1, z1), (x1, y1, z1)],
             ref)
        quad(fid, [(x1, y0, z0), (x1, y1, z0), (x1, y1, z1), (x1, y0, z1)],
             ref)
        quad(fid, [(x0, y1, z0), (x0, y0, z0), (x0, y0, z1), (x0, y1, z1)],
             ref)

    def prism(fid, cx, cy, r, z0, z1, n, top_fid=None, bottom_fid=None,
              ref=None):
        pts = []
        for i in range(n):
            a = 2.0 * math.pi * (i + 0.5) / n
            pts.append((cx + r * math.cos(a), cy + r * math.sin(a)))
        if ref is None:
            ref = (cx, cy, (z0 + z1) * 0.5)
        for i in range(n):
            a = pts[i]
            b = pts[(i + 1) % n]
            quad(fid, [(a[0], a[1], z0), (b[0], b[1], z0),
                       (b[0], b[1], z1), (a[0], a[1], z1)], ref)
        quad(top_fid or fid, [(x, y, z1) for x, y in pts], ref)
        quad(bottom_fid or fid, [(x, y, z0) for x, y in reversed(pts)], ref)

    def front_fire(x0, x1, y, z0, z1, ref):
        quad(53, [(x0, y + 0.01, z0), (x1, y + 0.01, z0),
                  (x1, y + 0.01, z1), (x0, y + 0.01, z1)], ref)

    def top_fire(x0, x1, y0, y1, z, ref):
        quad(53, [(x0, y0, z + 0.006), (x1, y0, z + 0.006),
                  (x1, y1, z + 0.006), (x0, y1, z + 0.006)], ref)

    def barrel(cx, cy, r, h):
        prism(36, cx, cy, r, 0.0, h, 8)
        prism(44, cx, cy, r + 0.015, h * 0.16, h * 0.22, 8)
        prism(44, cx, cy, r + 0.015, h * 0.74, h * 0.80, 8)

    def workbench(x0, x1, y0, y1, top_z):
        box(38, x0, x1, y0, y1, top_z - 0.12, top_z)
        for px in (x0 + 0.04, x1 - 0.1):
            for py in (y0 + 0.04, y1 - 0.1):
                box(38, px, px + 0.06, py, py + 0.06, 0.0, top_z - 0.12)

    def rack(x0, y0, s):
        box(36, x0, x0 + 0.07, y0, y0 + 0.07, 0.0, 1.0)
        box(36, x0 + s - 0.07, x0 + s, y0, y0 + 0.07, 0.0, 1.0)
        box(36, x0, x0 + s, y0, y0 + 0.07, 0.94, 1.0)
        box(43, x0 + 0.1, x0 + s - 0.1, y0 + 0.02, y0 + 0.05, 0.55, 0.9)

    quad(20, [(-1, -1, -0.02), (7, -1, -0.02), (7, 7, -0.02),
              (-1, 7, -0.02)])
    quad(21, [(3, 3, 0.01), (6, 3, 0.01), (6, 6, 0.01), (3, 6, 0.01)])

    quad(2, [(0, 0, 0), (6, 0, 0), (6, 0, 4.8), (0, 0, 4.8)], MAIN_REF)
    quad(3, [(6, 0, 0), (6, 3, 0), (6, 3, 4.8), (6, 0, 4.8)], MAIN_REF)
    quad(4, [(0, 3, 0), (0, 0, 0), (0, 0, 4.8), (0, 3, 4.8)], MAIN_REF)
    quad(1, [(0, 3, 0), (6, 3, 0), (6, 3, 4.8), (0, 3, 4.8)], MAIN_REF)
    quad(5, [(0, 1.5, 4.8 + RISE), (6, 1.5, 4.8 + RISE),
             (6, 3, 4.8), (0, 3, 4.8)], MAIN_REF)
    quad(6, [(0, 0, 4.8), (6, 0, 4.8), (6, 1.5, 4.8 + RISE),
             (0, 1.5, 4.8 + RISE)], MAIN_REF)
    quad(7, [(6, 0, 4.8), (6, 3, 4.8), (6, 1.5, 4.8 + RISE)], MAIN_REF)
    quad(8, [(0, 3, 4.8), (0, 0, 4.8), (0, 1.5, 4.8 + RISE)], MAIN_REF)

    quad(1, [(0, 6, 0), (3, 6, 0), (3, 6, 2.4), (0, 6, 2.4)], SHOP_REF)
    quad(3, [(3, 3, 0), (3, 6, 0), (3, 6, 2.4), (3, 3, 2.4)], SHOP_REF)
    quad(4, [(0, 6, 0), (0, 3, 0), (0, 3, 2.4), (0, 6, 2.4)], SHOP_REF)
    quad(5, [(1.5, 3, 2.4 + SHOP_RISE), (1.5, 6, 2.4 + SHOP_RISE),
             (3, 6, 2.4), (3, 3, 2.4)], SHOP_REF)
    quad(6, [(0, 3, 2.4), (0, 6, 2.4), (1.5, 6, 2.4 + SHOP_RISE),
             (1.5, 3, 2.4 + SHOP_RISE)], SHOP_REF)
    quad(7, [(0, 6, 2.4), (3, 6, 2.4), (1.5, 6, 2.4 + SHOP_RISE)], SHOP_REF)
    quad(8, [(3, 3.001, 2.4), (0, 3.001, 2.4),
             (1.5, 3.001, 2.4 + SHOP_RISE)], SHOP_REF)

    box(37, 0.8, 1.6, 6.00, 6.05, 0.0, 1.8)
    box(30, 1.9, 2.7, 6.00, 6.05, 0.9, 1.9)
    box(31, 0.4, 3.0, 5.95, 6.55, 1.82, 1.97)
    box(30, 1.15, 1.85, 6.00, 6.05, 3.0, 3.8)

    box(32, 0.55, 1.85, 6.00, 6.10, 1.99, 2.95)
    box(37, 3.00, 3.05, 4.8, 5.6, 0.0, 1.8)
    box(37, 4.3, 5.1, 3.00, 3.05, 0.0, 1.8)

    box(34, 2.4, 3.0, 1.1, 1.7, 4.8, 8.3)

    if trade == "smithy":
        x, y, s = tile(1, 1, 0.05)
        box(33, x, x + s, y, y + s, 0.0, 0.9)
        top_fire(x + 0.12, x + s - 0.12, y + 0.12, y + s - 0.12, 0.9,
                 (x + s * 0.5, y + s * 0.5, 0.9))
        box(34, x + s * 0.5 - 0.14, x + s * 0.5 + 0.14,
            y + s * 0.5 - 0.14, y + s * 0.5 + 0.14, 0.9, 3.6)
        x, y, s = tile(1, 2, 0.20)
        box(35, x, x + s, y, y + s, 0.0, 0.35)
        box(35, x + 0.04, x + s - 0.04, y + 0.05, y + s - 0.05, 0.35, 0.46)
        box(35, x + s - 0.10, x + s + 0.16, y + 0.15, y + s - 0.15, 0.30, 0.40)
        x, y, s = tile(0, 2, 0.20)
        prism(41, x + s * 0.5, y + s * 0.5, s * 0.42, 0.0, 0.25, 7)
        prism(41, x + s * 0.32, y + s * 0.66, s * 0.22, 0.0, 0.16, 7)
        x, y, s = tile(2, 2, 0.15)
        box(36, x, x + s, y, y + s, 0.0, 0.48)
        box(36, x + 0.08, x + s - 0.08, y + 0.08, y + s - 0.08, 0.48, 0.62)
    elif trade == "bakery":
        x, y, s = tile(1, 1, 0.05)
        ref = (x + s * 0.5, y + s * 0.5, 0.4)
        box(33, x, x + s, y, y + s, 0.0, 0.8)
        front_fire(x + 0.20, x + s - 0.20, y + s, 0.15, 0.55, ref)
        box(34, x + s * 0.5 - 0.12, x + s * 0.5 + 0.12,
            y + s * 0.5 - 0.12, y + s * 0.5 + 0.12, 0.8, 3.2)
        x, y, s = tile(0, 1, 0.18)
        box(36, x, x + s, y, y + s, 0.0, 0.5)
        box(36, x + 0.06, x + s - 0.06, y + 0.06, y + s - 0.06, 0.5, 0.64)
        x, y, s = tile(2, 2, 0.28)
        prism(42, x + s * 0.5, y + s * 0.5, s * 0.42, 0.0, 0.34, 7)
        prism(42, x + s * 0.25, y + s * 0.65, s * 0.24, 0.0, 0.24, 7)
    elif trade == "weaving":
        x, y, s = tile(1, 1, 0.05)
        for px in (x, x + s - 0.07):
            for py in (y, y + s - 0.07):
                box(38, px, px + 0.07, py, py + 0.07, 0.0, 1.18)
        box(38, x, x + s, y, y + 0.07, 1.11, 1.18)
        box(38, x, x + s, y + s - 0.07, y + s, 1.11, 1.18)
        box(38, x, x + 0.07, y, y + s, 1.11, 1.18)
        box(38, x + s - 0.07, x + s, y, y + s, 1.11, 1.18)
        box(43, x + 0.12, x + s - 0.12, y + 0.18, y + 0.22, 0.28, 1.0)
        box(44, x + 0.10, x + s - 0.10, y + 0.22, y + 0.28, 1.02, 1.08)
        x, y, s = tile(0, 1, 0.30)
        prism(43, x + s * 0.5, y + s * 0.5, s * 0.40, 0.0, 0.32, 7)
        prism(36, x + s * 0.32, y + s * 0.68, s * 0.24, 0.0, 0.26, 7)
        x, y, s = tile(2, 2, 0.10)
        rack(x, y, s)
    elif trade == "brewery":
        for i, j in ((0, 1), (0, 2), (2, 0)):
            x, y, s = tile(i, j, 0.22)
            barrel(x + s * 0.5, y + s * 0.5, s * 0.42, 0.62)
        x, y, s = tile(1, 1, 0.10)
        prism(39, x + s * 0.5, y + s * 0.5, s * 0.42, 0.0, 0.68, 10,
              top_fid=55)
        x, y, s = tile(2, 2, 0.12)
        rack(x, y, s)
        prism(43, x + s * 0.3, y + s * 0.6, s * 0.2, 0.0, 0.45, 7)
    elif trade == "cooper":
        for i, j in ((0, 1), (1, 0), (2, 0)):
            x, y, s = tile(i, j, 0.22)
            barrel(x + s * 0.5, y + s * 0.5, s * 0.42, 0.60)
        x, y, s = tile(1, 1, 0.08)
        workbench(x, x + s, y + 0.10, y + s - 0.10, 0.62)
        box(44, x + 0.08, x + 0.30, y + 0.18, y + 0.26, 0.62, 0.68)
        x, y, s = tile(2, 2, 0.20)
        prism(44, x + s * 0.5, y + s * 0.5, s * 0.38, 0.0, 0.12, 8)
    elif trade == "carpentry":
        x, y, s = tile(1, 1, 0.08)
        workbench(x, x + s, y + 0.10, y + s - 0.10, 0.62)
        box(44, x + 0.10, x + 0.34, y + 0.18, y + 0.24, 0.62, 0.68)
        x, y, s = tile(0, 1, 0.18)
        box(36, x, x + s, y, y + s, 0.0, 0.5)
        box(36, x + 0.06, x + s - 0.06, y + 0.06, y + s - 0.06, 0.5, 0.64)
        x, y, s = tile(2, 2, 0.18)
        box(36, x, x + s, y, y + s, 0.0, 0.46)
        x, y, s = tile(0, 2, 0.24)
        box(44, x, x + s, y, y + s, 0.0, 0.10)
        box(44, x + 0.08, x + s - 0.08, y + 0.08, y + 0.14, 0.10, 1.0)
    elif trade == "tannery":
        for i, j in ((0, 1), (1, 0)):
            x, y, s = tile(i, j, 0.10)
            ref = (x + s * 0.5, y + s * 0.5, 0.12)
            box(40, x, x + s, y, y + s, 0.0, 0.12)
            quad(55, [(x + 0.10, y + 0.10, 0.13),
                      (x + s - 0.10, y + 0.10, 0.13),
                      (x + s - 0.10, y + s - 0.10, 0.13),
                      (x + 0.10, y + s - 0.10, 0.13)], ref)
        x, y, s = tile(2, 0, 0.14)
        prism(39, x + s * 0.5, y + s * 0.5, s * 0.40, 0.0, 0.62, 10,
              top_fid=55)
        x, y, s = tile(2, 2, 0.10)
        rack(x, y, s)
        box(43, x + 0.10, x + s - 0.10, y + 0.06, y + 0.10, 0.30, 0.85)
    elif trade == "pottery":
        x, y, s = tile(1, 1, 0.05)
        ref = (x + s * 0.5, y + s * 0.5, 0.45)
        box(33, x, x + s, y, y + s, 0.0, 0.9)
        front_fire(x + 0.18, x + s - 0.18, y + s, 0.18, 0.60, ref)
        box(34, x + s * 0.5 - 0.12, x + s * 0.5 + 0.12,
            y + s * 0.5 - 0.12, y + s * 0.5 + 0.12, 0.9, 3.3)
        x, y, s = tile(0, 1, 0.26)
        prism(42, x + s * 0.5, y + s * 0.5, s * 0.38, 0.0, 0.40, 7)
        prism(42, x + s * 0.24, y + s * 0.70, s * 0.22, 0.0, 0.30, 7)
        x, y, s = tile(2, 2, 0.16)
        prism(42, x + s * 0.5, y + s * 0.5, s * 0.42, 0.0, 0.30, 7)
        prism(42, x + s * 0.28, y + s * 0.66, s * 0.24, 0.0, 0.22, 7)
    elif trade == "butcher":
        x, y, s = tile(1, 1, 0.10)
        box(46, x, x + s, y, y + s, 0.0, 0.60)
        box(44, x + 0.04, x + s - 0.04, y + 0.04, y + s - 0.04, 0.60, 0.66)
        x, y, s = tile(0, 1, 0.10)
        box(36, x, x + 0.07, y, y + 0.07, 0.0, 1.15)
        box(36, x + s - 0.07, x + s, y, y + 0.07, 0.0, 1.15)
        box(36, x, x + s, y, y + 0.07, 1.08, 1.15)
        box(43, x + 0.12, x + s - 0.12, y + 0.02, y + 0.06, 0.55, 1.0)
        x, y, s = tile(2, 2, 0.24)
        barrel(x + s * 0.5, y + s * 0.5, s * 0.42, 0.52)
    elif trade == "apothecary":
        x, y, s = tile(1, 1, 0.08)
        workbench(x, x + s, y + 0.10, y + s - 0.10, 0.62)
        box(42, x + 0.08, x + 0.20, y + 0.18, y + 0.28, 0.62, 0.76)
        box(42, x + 0.26, x + 0.38, y + 0.18, y + 0.28, 0.62, 0.72)
        x, y, s = tile(0, 1, 0.24)
        prism(43, x + s * 0.5, y + s * 0.5, s * 0.40, 0.0, 0.42, 8)
        prism(43, x + s * 0.28, y + s * 0.68, s * 0.22, 0.0, 0.30, 7)
        x, y, s = tile(2, 2, 0.12)
        box(36, x, x + s, y, y + s, 0.0, 0.9)
        box(43, x + 0.10, x + s - 0.10, y + 0.02, y + 0.06, 0.25, 0.80)
        box(42, x + 0.10, x + 0.22, y + 0.06, y + 0.16, 0.90, 1.02)
        box(42, x + 0.28, x + 0.40, y + 0.06, y + 0.16, 0.90, 1.00)

    return faces


def frame_for(faces):
    us, vs = [], []
    for _fid, verts, _normal in faces:
        for u, v, _depth in verts:
            us.append(u)
            vs.append(v)
    u0 = math.floor(min(us)) - MARGIN
    v0 = math.floor(min(vs)) - MARGIN
    u1 = math.ceil(max(us)) + MARGIN
    v1 = math.ceil(max(vs)) + MARGIN
    w = int(u1 - u0)
    h = int(v1 - v0)
    return {"u0": u0, "v0": v0, "w": w, "h": h,
            "cx": u0 + w / 2.0, "cy": v0 + h / 2.0}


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
    sc.view_settings.exposure = 0.0
    sc.view_settings.gamma = 1.0
    cd = bpy.data.cameras.new("Cam")
    cd.type = "ORTHO"
    cd.clip_start = 0.01
    cd.clip_end = 4000.0
    cam = bpy.data.objects.new("Cam", cd)
    sc.collection.objects.link(cam)
    sc.camera = cam
    return sc, cam


def make_mat(face_id):
    mat = bpy.data.materials.new("id%02d" % face_id)
    mat.use_nodes = True
    nt = mat.node_tree
    nt.nodes.clear()
    out = nt.nodes.new("ShaderNodeOutputMaterial")
    colour = (face_id / 64.0, 0.0, 0.0, 1.0)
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
    mat.diffuse_color = colour
    return mat


def build_objects(sc, faces, tag):
    objs = []
    for i, (fid, verts, _normal) in enumerate(faces):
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
    if len(px) != w * h * 4:
        raise RuntimeError("bad pixel count %d" % len(px))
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


def px_point(x, y, z, frame, deg):
    xr, yr = rotate(x, y, deg)
    u, v, d = project(xr, yr, z)
    return [round(u - frame["u0"], 2),
            round((frame["v0"] + frame["h"]) - v, 2), round(d, 4)]


def bbox(points):
    if not points:
        return None
    xs = [p[0] for p in points]
    ys = [p[1] for p in points]
    return {"x0": min(xs), "y0": min(ys), "x1": max(xs), "y1": max(ys)}


def build_meta(trade, name, props, palette, deg, frame, faces, bad_alpha,
               bad_id):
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
    shell_pts = []
    for fid in (1, 2, 3, 4, 5, 6, 7, 8, 34):
        for poly in polys.get(str(fid), []):
            shell_pts.extend(poly)
    court_pts = []
    for poly in polys.get("21", []):
        court_pts.extend(poly)
    sign_pts = []
    for poly in polys.get("32", []):
        sign_pts.extend(poly)
    door_pts = []
    for poly in polys.get("37", []):
        door_pts.extend(poly)
    prop_pts = []
    for fid in range(33, 47):
        for poly in polys.get(str(fid), []):
            prop_pts.extend(poly)
    for poly in polys.get("53", []):
        prop_pts.extend(poly)
    for poly in polys.get("55", []):
        prop_pts.extend(poly)
    smoke = []
    if trade in ("smithy", "bakery", "pottery"):
        if trade == "smithy":
            smoke.append(px_point(4.5, 4.5, 3.6, frame, deg))
        elif trade == "bakery":
            smoke.append(px_point(4.5, 4.5, 3.2, frame, deg))
        else:
            smoke.append(px_point(4.5, 4.5, 3.3, frame, deg))
    smoke.append(px_point(2.7, 1.4, 8.3, frame, deg))
    meta = {
        "trade": trade,
        "trade_name": name,
        "props": list(props),
        "palette": palette,
        "signature": list(SIGNATURES[trade]),
        "rotation": deg,
        "size": [frame["w"], frame["h"]],
        "u0": frame["u0"],
        "v0": frame["v0"],
        "parcel": [6, 6],
        "courtyard": [3, 3],
        "main_storeys": 2,
        "shop_storeys": 1,
        "rise": RISE,
        "shop_rise": SHOP_RISE,
        "faces": {str(k): FACE_NAMES[k] for k in FACE_NAMES},
        "shell_px": bbox(shell_pts),
        "courtyard_px": bbox(court_pts),
        "sign_px": bbox(sign_pts),
        "door_px": bbox(door_pts),
        "props_px": bbox(prop_pts),
        "smoke_px": smoke,
        "bad_alpha_px": bad_alpha,
        "bad_id_px": bad_id,
        "scale": {"tile_w": 32, "tile_h": 16, "height_px_per_unit": 9},
        "faces_px": polys,
        "faces_depth": depths,
        "faces_normal": normals,
    }
    return meta


def main():
    root = out_root()
    only_trade = arg_value("--trade")
    only_rot = arg_value("--rot")
    os.makedirs(root, exist_ok=True)
    index = {
        "version": "v5-craft-l-iso/1",
        "rotations": list(ROTS),
        "faces": {str(k): FACE_NAMES[k] for k in FACE_NAMES},
        "trade_order": [t[0] for t in TRADES],
        "trades": {},
        "views": {},
        "scale": {"tile_w": 32, "tile_h": 16, "height_px_per_unit": 9},
    }
    for trade, name, props, palette in TRADES:
        if only_trade and trade != only_trade:
            continue
        index["trades"][trade] = {
            "id": trade,
            "name": name,
            "props": list(props),
            "palette": palette,
            "signature": list(SIGNATURES[trade]),
            "parcel": [6, 6],
            "courtyard": [3, 3],
            "main_storeys": 2,
            "shop_storeys": 1,
        }
        index["views"][trade] = {}
        for deg in ROTS:
            if only_rot is not None and str(deg) != only_rot:
                continue
            faces = faces_for(trade, deg)
            frame = frame_for(faces)
            sc, cam = reset_scene()
            objs = build_objects(sc, faces, "%s_%d" % (trade, deg))
            folder = os.path.join(root, trade, str(deg))
            os.makedirs(folder, exist_ok=True)
            exr = os.path.join(folder, "view.exr")
            ids, bad_alpha, bad_id = render_ids(sc, cam, frame, exr)
            remove_objects(objs)
            with open(os.path.join(folder, "view.bin"), "wb") as fh:
                fh.write(bytes(ids))
            meta = build_meta(trade, name, props, palette, deg, frame, faces,
                              bad_alpha, bad_id)
            with open(os.path.join(folder, "view.json"), "w",
                      encoding="utf-8", newline="\n") as fh:
                json.dump(meta, fh, indent=2, sort_keys=True)
            index["views"][trade][str(deg)] = meta
            print("VIEW CRAFT", trade, deg, "size", frame["w"], frame["h"],
                  "bad", bad_alpha, bad_id)
    with open(os.path.join(root, "index.json"), "w", encoding="utf-8",
              newline="\n") as fh:
        json.dump(index, fh, indent=2, sort_keys=True)
    print("CRAFT_L_BUILD_OK", root)


if __name__ == "__main__":
    main()
