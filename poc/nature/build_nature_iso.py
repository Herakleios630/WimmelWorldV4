import bpy
import json
import math
import os
import sys

MARGIN = 6
ROTS = (0, 90, 180, 270)
SCALE = {"tile_w": 32, "tile_h": 16, "height_px_per_unit": 9}
FACE_NAMES = {1: "wood", 2: "foliage", 3: "stone", 7: "light_leaf",
              9: "cloth", 10: "straw", 11: "water", 14: "fur",
              15: "feather", 16: "earth"}
SPECS = {
    "horse": {"footprint": [1, 1], "height": 1.62, "kind": "animal"},
    "ox": {"footprint": [1, 1], "height": 1.28, "kind": "animal"},
    "cow": {"footprint": [1, 1], "height": 1.26, "kind": "animal"},
    "pig": {"footprint": [1, 1], "height": 0.62, "kind": "animal"},
    "sheep": {"footprint": [1, 1], "height": 0.84, "kind": "animal"},
    "chicken": {"footprint": [1, 1], "height": 0.60, "kind": "animal"},
    "dog": {"footprint": [1, 1], "height": 0.64, "kind": "animal"},
    "cat": {"footprint": [1, 1], "height": 0.44, "kind": "animal"},
    "bird": {"footprint": [1, 1], "height": 0.30, "kind": "animal"},
    "bush": {"footprint": [1, 1], "height": 0.85, "kind": "vegetation"},
    "hedge": {"footprint": [2, 1], "height": 0.98, "kind": "vegetation"},
    "stump": {"footprint": [1, 1], "height": 0.42, "kind": "vegetation"},
    "woodpile": {"footprint": [1, 1], "height": 0.56, "kind": "vegetation"},
    "fruit_tree": {"footprint": [1, 1], "height": 1.72, "kind": "vegetation"},
    "field_bed": {"footprint": [2, 1], "height": 0.46, "kind": "vegetation"},
    "veg_bed": {"footprint": [1, 1], "height": 0.40, "kind": "vegetation"},
    "boat": {"footprint": [2, 1], "height": 0.48, "kind": "boat"},
    "ruin": {"footprint": [2, 2], "height": 2.10, "kind": "ruin"},
    "scaffold": {"footprint": [2, 2], "height": 2.30, "kind": "scaffold"}
}
PROPS = tuple(SPECS.keys())
GROUPS = {"animals": list(PROPS[:9]),
          "vegetation": list(PROPS[9:16]),
          "boat": ["boat"],
          "ruin": ["ruin", "scaffold"]}


def out_root():
    args = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
    if "--out" in args:
        return os.path.abspath(args[args.index("--out") + 1])
    return os.path.join(os.path.dirname(os.path.abspath(__file__)), "proj")


def only_names():
    args = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
    if "--only" not in args:
        return None
    return set(args[args.index("--only") + 1].split(","))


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


class MeshBuilder:
    def __init__(self, deg):
        self.deg = deg
        self.faces = []
        self.raw_faces = []
        self.socket_proj = []

    def add(self, fid, pts, normal):
        proj = []
        raw = []
        for pt in pts:
            xr, yr = rotate(pt[0], pt[1], self.deg)
            raw.append((xr, yr, pt[2]))
            proj.append(project(xr, yr, pt[2]))
        nx, ny = rotate(normal[0], normal[1], self.deg)
        nz = normal[2]
        ln = math.sqrt(nx * nx + ny * ny + nz * nz)
        if ln < 1e-9:
            nx, ny, nz, ln = 0.0, 0.0, 1.0, 1.0
        self.faces.append((fid, proj, [nx / ln, ny / ln, nz / ln]))
        self.raw_faces.append((fid, raw))

    def box(self, fid, x0, x1, y0, y1, z0, z1, bottom=True, top=True):
        if bottom:
            self.add(fid, [(x0, y0, z0), (x1, y0, z0),
                           (x1, y1, z0), (x0, y1, z0)], (0, 0, -1))
        if top:
            self.add(fid, [(x0, y0, z1), (x1, y0, z1),
                           (x1, y1, z1), (x0, y1, z1)], (0, 0, 1))
        self.add(fid, [(x0, y0, z0), (x1, y0, z0),
                       (x1, y0, z1), (x0, y0, z1)], (0, -1, 0))
        self.add(fid, [(x1, y1, z0), (x0, y1, z0),
                       (x0, y1, z1), (x1, y1, z1)], (0, 1, 0))
        self.add(fid, [(x1, y0, z0), (x1, y1, z0),
                       (x1, y1, z1), (x1, y0, z1)], (1, 0, 0))
        self.add(fid, [(x0, y1, z0), (x0, y0, z0),
                       (x0, y0, z1), (x0, y1, z1)], (-1, 0, 0))

    def quad(self, fid, x0, x1, y0, y1, z):
        self.add(fid, [(x0, y0, z), (x1, y0, z),
                       (x1, y1, z), (x0, y1, z)], (0, 0, 1))

    def poly(self, fid, pts, center):
        n = len(pts)
        mx = sum(p[0] for p in pts) / n
        my = sum(p[1] for p in pts) / n
        mz = sum(p[2] for p in pts) / n
        nx, ny, nz = mx - center[0], my - center[1], mz - center[2]
        ln = math.sqrt(nx * nx + ny * ny + nz * nz)
        if ln < 1e-9:
            nx, ny, nz, ln = 0.0, 0.0, 1.0, 1.0
        self.add(fid, pts, (nx / ln, ny / ln, nz / ln))

    def sphere(self, fid, cx, cy, cz, r, seg=8, rings=5):
        self.ellip(fid, cx, cy, cz, r, r, r, seg, rings)

    def ellip(self, fid, cx, cy, cz, rx, ry, rz, seg=8, rings=5):
        def p(i, j):
            phi = -math.pi / 2.0 + math.pi * (j + 1) / (rings + 1)
            th = 2.0 * math.pi * i / seg
            return (cx + rx * math.cos(phi) * math.cos(th),
                    cy + ry * math.cos(phi) * math.sin(th),
                    cz + rz * math.sin(phi))
        bot = (cx, cy, cz - rz)
        top = (cx, cy, cz + rz)
        ctr = (cx, cy, cz)
        for i in range(seg):
            self.poly(fid, [bot, p((i + 1) % seg, 0), p(i, 0)], ctr)
        for j in range(rings - 1):
            for i in range(seg):
                self.poly(fid, [p(i, j), p((i + 1) % seg, j),
                                p((i + 1) % seg, j + 1), p(i, j + 1)], ctr)
        for i in range(seg):
            self.poly(fid, [top, p(i, rings - 1),
                            p((i + 1) % seg, rings - 1)], ctr)

    def cone(self, fid, cx, cy, z0, z1, r, seg=8, cap=True):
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
            self.add(fid, [base[i], base[(i + 1) % seg], apex],
                     (nx / ln, ny / ln, nz / ln))
        if cap:
            self.add(fid, list(reversed(base)), (0, 0, -1))

    def prism(self, fid, cx, cy, z0, z1, r, seg=8, cap=True):
        base, top = [], []
        for i in range(seg):
            th = 2.0 * math.pi * i / seg
            base.append((cx + r * math.cos(th),
                         cy + r * math.sin(th), z0))
            top.append((cx + r * math.cos(th),
                        cy + r * math.sin(th), z1))
        for i in range(seg):
            th = 2.0 * math.pi * (i + 0.5) / seg
            self.add(fid, [base[i], base[(i + 1) % seg],
                           top[(i + 1) % seg], top[i]],
                     (math.cos(th), math.sin(th), 0.0))
        if cap:
            self.add(fid, list(reversed(base)), (0, 0, -1))
            self.add(fid, top, (0, 0, 1))

    def tube(self, fid, a, b, r, seg=6):
        dx, dy, dz = b[0] - a[0], b[1] - a[1], b[2] - a[2]
        ln = math.sqrt(dx * dx + dy * dy + dz * dz)
        if ln < 1e-9:
            return
        ax, ay, az = dx / ln, dy / ln, dz / ln
        hx, hy, hz = (0.0, 0.0, 1.0) if abs(az) < 0.9 else (1.0, 0.0, 0.0)
        ux = ay * hz - az * hy
        uy = az * hx - ax * hz
        uz = ax * hy - ay * hx
        un = math.sqrt(ux * ux + uy * uy + uz * uz)
        if un < 1e-9:
            return
        ux, uy, uz = ux / un, uy / un, uz / un
        vx = ay * uz - az * uy
        vy = az * ux - ax * uz
        vz = ax * uy - ay * ux
        rings = []
        for pt in (a, b):
            ring = []
            for i in range(seg):
                th = 2.0 * math.pi * i / seg
                ring.append((pt[0] + r * (math.cos(th) * ux +
                                          math.sin(th) * vx),
                             pt[1] + r * (math.cos(th) * uy +
                                          math.sin(th) * vy),
                             pt[2] + r * (math.cos(th) * uz +
                                          math.sin(th) * vz)))
            rings.append(ring)
        ra, rb = rings
        for i in range(seg):
            j = (i + 1) % seg
            mx = (ra[i][0] + rb[j][0]) / 2.0
            my = (ra[i][1] + rb[j][1]) / 2.0
            mz = (ra[i][2] + rb[j][2]) / 2.0
            nx, ny, nz = mx - (a[0] + b[0]) / 2.0, my - (a[1] + b[1]) / 2.0, \
                mz - (a[2] + b[2]) / 2.0
            n = math.sqrt(nx * nx + ny * ny + nz * nz)
            self.add(fid, [ra[i], ra[j], rb[j], rb[i]],
                     (nx / n, ny / n, nz / n))
        self.add(fid, list(reversed(ra)), (-ax, -ay, -az))
        self.add(fid, rb, (ax, ay, az))

    def log(self, fid, x0, x1, cy, cz, r, seg=8):
        a, b = [], []
        for i in range(seg):
            th = 2.0 * math.pi * i / seg
            a.append((x0, cy + r * math.cos(th), cz + r * math.sin(th)))
            b.append((x1, cy + r * math.cos(th), cz + r * math.sin(th)))
        self.add(fid, list(reversed(a)), (-1, 0, 0))
        self.add(fid, b, (1, 0, 0))
        for i in range(seg):
            th = 2.0 * math.pi * (i + 0.5) / seg
            self.add(fid, [a[i], b[i], b[(i + 1) % seg], a[(i + 1) % seg]],
                     (0.0, math.cos(th), math.sin(th)))

def build_horse(b):
    for x in (-0.28, 0.28):
        for y in (-0.16, 0.16):
            b.box(14, x - 0.045, x + 0.045, y - 0.045, y + 0.045, 0.0, 0.62)
            b.box(3, x - 0.05, x + 0.05, y - 0.05, y + 0.05, 0.0, 0.07)
    b.ellip(14, 0.0, 0.0, 0.98, 0.38, 0.20, 0.28)
    b.tube(14, (0.28, 0.0, 1.05), (0.44, 0.0, 1.34), 0.10)
    b.ellip(14, 0.50, 0.0, 1.40, 0.15, 0.10, 0.11)
    b.box(14, 0.62, 0.70, -0.055, 0.055, 1.34, 1.42)
    for y in (-0.065, 0.065):
        b.cone(14, 0.47, y, 1.46, 1.58, 0.035, 6)
    b.tube(14, (0.31, 0.0, 1.12), (0.45, 0.0, 1.44), 0.035)
    b.tube(14, (-0.36, 0.0, 1.05), (-0.52, 0.0, 0.62), 0.045)


def build_bovine(b, ox):
    for x in (-0.27, 0.27):
        for y in (-0.16, 0.16):
            b.box(14, x - 0.05, x + 0.05, y - 0.05, y + 0.05, 0.0, 0.52)
    b.ellip(14, 0.0, 0.0, 0.86, 0.40, 0.23, 0.29)
    b.tube(14, (0.30, 0.0, 0.92), (0.40, 0.0, 1.06), 0.12)
    b.ellip(14, 0.44, 0.0, 1.08, 0.15, 0.13, 0.13)
    b.box(14, 0.56, 0.64, -0.085, 0.085, 1.02, 1.12)
    for y in (-0.16, 0.16):
        b.box(14, 0.36, 0.45, y - 0.025, y + 0.025, 1.11, 1.16)
        b.tube(3, (0.43, y * 0.62, 1.19), (0.40, y * 1.35, 1.28), 0.026)
    if ox:
        b.ellip(14, 0.08, 0.0, 1.14, 0.16, 0.13, 0.10)
        b.tube(3, (0.43, -0.20, 1.22), (0.36, -0.30, 1.34), 0.022)
        b.tube(3, (0.43, 0.20, 1.22), (0.36, 0.30, 1.34), 0.022)
    b.tube(14, (-0.38, 0.0, 0.95), (-0.46, 0.0, 0.55), 0.045)


def build_pig(b):
    for x in (-0.18, 0.18):
        for y in (-0.13, 0.13):
            b.box(14, x - 0.04, x + 0.04, y - 0.04, y + 0.04, 0.0, 0.22)
    b.ellip(14, 0.0, 0.0, 0.42, 0.30, 0.19, 0.21)
    b.ellip(14, 0.34, 0.0, 0.46, 0.13, 0.11, 0.12)
    b.box(14, 0.45, 0.52, -0.065, 0.065, 0.40, 0.49)
    for y in (-0.07, 0.07):
        b.cone(14, 0.32, y, 0.56, 0.66, 0.04, 6)
    b.tube(14, (-0.30, 0.0, 0.46), (-0.40, 0.04, 0.58), 0.028)


def build_sheep(b):
    for x in (-0.16, 0.16):
        for y in (-0.11, 0.11):
            b.box(14, x - 0.04, x + 0.04, y - 0.04, y + 0.04, 0.0, 0.32)
    b.ellip(9, -0.02, 0.0, 0.56, 0.28, 0.22, 0.22)
    b.ellip(9, -0.14, 0.0, 0.66, 0.16, 0.15, 0.14)
    b.ellip(9, 0.15, 0.0, 0.62, 0.16, 0.15, 0.14)
    b.ellip(9, 0.0, 0.0, 0.72, 0.14, 0.13, 0.11)
    b.ellip(14, 0.33, 0.0, 0.66, 0.11, 0.09, 0.10)
    b.box(14, 0.28, 0.37, -0.11, -0.06, 0.69, 0.73)
    b.box(14, 0.28, 0.37, 0.06, 0.11, 0.69, 0.73)
    b.box(14, 0.40, 0.46, -0.05, 0.05, 0.62, 0.68)
    b.tube(14, (-0.28, 0.0, 0.58), (-0.36, 0.0, 0.48), 0.025)


def build_chicken(b):
    for y in (-0.055, 0.055):
        b.box(10, -0.02, 0.02, y - 0.015, y + 0.015, 0.0, 0.15)
    b.ellip(15, 0.0, 0.0, 0.32, 0.18, 0.13, 0.16)
    b.sphere(15, 0.16, 0.0, 0.50, 0.085, 8, 5)
    b.box(10, 0.235, 0.30, -0.035, 0.035, 0.48, 0.52)
    b.box(9, 0.10, 0.14, -0.02, 0.02, 0.56, 0.62)
    b.box(9, 0.15, 0.19, -0.02, 0.02, 0.57, 0.64)
    b.box(9, 0.19, 0.22, -0.02, 0.02, 0.56, 0.61)
    b.box(9, 0.20, 0.23, -0.02, 0.02, 0.42, 0.48)
    for y, z in ((-0.06, 0.40), (0.0, 0.46), (0.06, 0.40)):
        b.box(15, -0.30, -0.20, y - 0.035, y + 0.035, z, z + 0.13)


def build_dog(b):
    for x in (-0.16, 0.16):
        for y in (-0.10, 0.10):
            b.box(14, x - 0.035, x + 0.035, y - 0.035, y + 0.035, 0.0, 0.22)
    b.ellip(14, 0.0, 0.0, 0.38, 0.24, 0.12, 0.13)
    b.tube(14, (0.18, 0.0, 0.44), (0.25, 0.0, 0.53), 0.07)
    b.ellip(14, 0.29, 0.0, 0.57, 0.10, 0.08, 0.09)
    b.box(14, 0.36, 0.42, -0.045, 0.045, 0.53, 0.58)
    for y in (-0.08, 0.08):
        b.box(14, 0.25, 0.31, y - 0.025, y + 0.025, 0.64, 0.70)
    b.tube(14, (-0.22, 0.0, 0.44), (-0.31, 0.02, 0.62), 0.03)


def build_cat(b):
    for x in (-0.13, 0.13):
        for y in (-0.07, 0.07):
            b.box(14, x - 0.025, x + 0.025, y - 0.025, y + 0.025, 0.0, 0.13)
    b.ellip(14, 0.0, 0.0, 0.25, 0.20, 0.09, 0.10)
    b.sphere(14, 0.22, 0.0, 0.34, 0.085, 8, 5)
    for y in (-0.055, 0.055):
        b.cone(14, 0.20, y, 0.39, 0.47, 0.025, 6)
    b.box(14, 0.29, 0.34, -0.03, 0.03, 0.31, 0.35)
    b.tube(14, (-0.18, 0.0, 0.28), (-0.28, 0.03, 0.43), 0.025)


def build_bird(b):
    for y in (-0.035, 0.035):
        b.box(10, -0.02, 0.02, y - 0.012, y + 0.012, 0.0, 0.07)
    b.ellip(15, 0.0, 0.0, 0.16, 0.10, 0.065, 0.07)
    b.sphere(15, 0.10, 0.0, 0.23, 0.055, 8, 5)
    b.box(10, 0.145, 0.19, -0.02, 0.02, 0.22, 0.25)
    b.ellip(15, -0.01, -0.07, 0.17, 0.075, 0.025, 0.045)
    b.ellip(15, -0.01, 0.07, 0.17, 0.075, 0.025, 0.045)
    b.box(15, -0.18, -0.10, -0.03, 0.03, 0.14, 0.19)

def build_bush(b):
    b.prism(1, -0.04, 0.02, 0.0, 0.20, 0.10, 6)
    b.ellip(2, -0.12, 0.02, 0.38, 0.30, 0.28, 0.30)
    b.ellip(2, 0.16, -0.06, 0.42, 0.26, 0.24, 0.26)
    b.ellip(2, 0.02, 0.14, 0.56, 0.22, 0.20, 0.22)
    b.ellip(7, -0.20, -0.14, 0.30, 0.18, 0.16, 0.16)


def build_hedge(b):
    b.box(2, -1.0, 1.0, -0.36, 0.36, 0.0, 0.52)
    for x, y, z, r in ((-0.72, 0.02, 0.62, 0.24), (-0.24, -0.04, 0.70, 0.22),
                       (0.26, 0.05, 0.64, 0.24), (0.78, -0.02, 0.58, 0.20)):
        b.ellip(2, x, y, z, r, r * 0.9, r * 0.8)
    b.ellip(7, -0.48, 0.12, 0.72, 0.16, 0.14, 0.12)
    b.ellip(7, 0.54, -0.10, 0.62, 0.15, 0.13, 0.11)


def build_stump(b):
    b.prism(1, 0.0, 0.0, 0.0, 0.34, 0.28, 8)
    b.quad(1, -0.20, 0.20, -0.20, 0.20, 0.35)
    b.box(1, -0.44, -0.26, -0.09, 0.09, 0.0, 0.12)
    b.box(1, 0.26, 0.44, -0.09, 0.09, 0.0, 0.12)
    b.box(1, -0.08, 0.08, -0.44, -0.26, 0.0, 0.12)
    b.box(1, -0.08, 0.08, 0.26, 0.44, 0.0, 0.12)
    b.box(1, 0.34, 0.52, 0.09, 0.19, 0.0, 0.10)
    b.box(1, 0.10, 0.18, -0.06, 0.02, 0.34, 0.46)
    b.box(1, -0.20, -0.12, 0.04, 0.10, 0.34, 0.42)


def build_woodpile(b):
    for y, z in ((-0.22, 0.10), (0.0, 0.10), (0.22, 0.10),
                 (-0.11, 0.29), (0.11, 0.29)):
        b.log(1, -0.42, 0.42, y, z, 0.10, 8)
    b.box(1, -0.44, -0.39, -0.30, 0.30, 0.0, 0.48)
    b.box(1, 0.39, 0.44, -0.30, 0.30, 0.0, 0.48)


def build_fruit_tree(b):
    b.prism(1, 0.0, 0.0, 0.0, 0.72, 0.12, 8)
    b.tube(1, (0.0, 0.0, 0.62), (0.18, 0.04, 0.98), 0.06, 6)
    b.tube(1, (0.0, 0.0, 0.68), (-0.16, -0.08, 0.96), 0.05, 6)
    b.ellip(2, 0.0, 0.0, 1.20, 0.40, 0.38, 0.36)
    b.ellip(2, -0.20, 0.10, 1.05, 0.25, 0.24, 0.24)
    b.ellip(2, 0.20, -0.08, 1.10, 0.24, 0.23, 0.23)
    b.ellip(7, 0.04, 0.10, 1.38, 0.22, 0.20, 0.18)
    for x, y, z in ((-0.22, 0.16, 1.10), (0.12, -0.24, 1.04),
                    (0.24, 0.12, 1.22), (-0.10, -0.12, 1.30),
                    (0.02, 0.26, 1.16)):
        b.sphere(9, x, y, z, 0.038, 6, 4)


def build_field_bed(b):
    b.box(16, -1.0, 1.0, -0.45, 0.45, 0.0, 0.12)
    for y in (-0.27, 0.0, 0.27):
        b.box(16, -0.92, 0.92, y - 0.05, y + 0.05, 0.12, 0.17)
    for i in range(5):
        x = -0.76 + i * 0.38
        for j, y in enumerate((-0.27, 0.0, 0.27)):
            fid = 7 if (i + j) % 2 == 0 else 2
            b.cone(fid, x, y, 0.17, 0.30 + 0.03 * ((i + j) % 3), 0.075, 6, False)


def build_veg_bed(b):
    b.box(16, -0.45, 0.45, -0.45, 0.45, 0.0, 0.12)
    for i in range(3):
        for j in range(3):
            x = -0.26 + i * 0.26
            y = -0.26 + j * 0.26
            r = 0.09 + 0.01 * ((i + j) % 3)
            b.sphere(2 if (i + j) % 2 == 0 else 7, x, y, 0.20, r, 6, 4)
    for x in (-0.38, 0.38):
        b.box(10, x - 0.05, x + 0.05, -0.40, 0.40, 0.12, 0.15)


def build_boat(b):
    hull = [(-0.90, -0.30, 0.10), (0.90, -0.30, 0.10), (1.00, 0.0, 0.10),
            (0.90, 0.30, 0.10), (-0.90, 0.30, 0.10), (-1.00, 0.0, 0.10)]
    b.poly(1, hull, (0.0, 0.0, 0.60))
    b.box(1, -0.90, 0.90, -0.36, -0.28, 0.10, 0.42, bottom=False)
    b.box(1, -0.90, 0.90, 0.28, 0.36, 0.10, 0.42, bottom=False)
    b.add(1, [(0.90, -0.36, 0.10), (0.90, -0.28, 0.10),
              (1.00, 0.0, 0.10), (1.00, 0.0, 0.42),
              (0.90, -0.36, 0.42)], (0.55, -0.60, 0.30))
    b.add(1, [(0.90, 0.28, 0.10), (0.90, 0.36, 0.10),
              (0.90, 0.36, 0.42), (1.00, 0.0, 0.42),
              (1.00, 0.0, 0.10)], (0.55, 0.60, 0.30))
    b.add(1, [(-0.90, 0.28, 0.10), (-0.90, 0.36, 0.10),
              (-1.00, 0.0, 0.10), (-1.00, 0.0, 0.42),
              (-0.90, 0.28, 0.42)], (-0.55, 0.60, 0.30))
    b.add(1, [(-0.90, -0.36, 0.10), (-0.90, -0.28, 0.10),
              (-0.90, -0.28, 0.42), (-1.00, 0.0, 0.42),
              (-1.00, 0.0, 0.10)], (-0.55, -0.60, 0.30))
    b.box(1, -0.86, 0.86, -0.27, 0.27, 0.18, 0.22, bottom=False)
    for x in (-0.34, 0.34):
        b.box(1, x - 0.05, x + 0.05, -0.27, 0.27, 0.28, 0.34)
    b.box(1, -0.66, -0.46, 0.05, 0.24, 0.22, 0.34)
    b.tube(1, (-0.25, -0.44, 0.33), (0.55, -0.50, 0.33), 0.022, 6)
    b.tube(1, (-0.25, 0.44, 0.33), (0.55, 0.50, 0.33), 0.022, 6)


def build_ruin(b):
    b.box(3, -0.90, 0.90, -0.90, -0.70, 0.0, 1.20)
    b.box(3, -0.90, 0.90, 0.70, 0.90, 0.0, 0.46)
    b.box(3, -0.90, -0.70, -0.70, 0.70, 0.0, 2.00)
    b.box(3, 0.70, 0.90, -0.70, 0.42, 0.0, 0.78)
    b.box(3, -0.66, -0.20, 0.52, 0.68, 0.0, 1.42)
    b.box(3, 0.34, 0.62, 0.50, 0.66, 0.0, 0.96)
    b.box(3, -0.60, -0.40, 0.32, 0.50, 1.20, 1.34)
    b.box(3, 0.46, 0.62, -0.62, -0.44, 0.0, 0.24)
    b.box(3, -0.34, -0.16, -0.62, -0.44, 0.0, 0.18)
    b.box(3, 0.10, 0.28, 0.14, 0.30, 0.0, 0.16)


def build_scaffold(b):
    for x in (-0.90, 0.90):
        for y in (-0.90, 0.90):
            b.box(1, x - 0.05, x + 0.05, y - 0.05, y + 0.05, 0.0, 2.20)
    for z in (0.78, 1.48, 2.10):
        for y in (-0.90, 0.90):
            b.box(1, -0.95, 0.95, y - 0.04, y + 0.04, z, z + 0.08)
        for x in (-0.90, 0.90):
            b.box(1, x - 0.04, x + 0.04, -0.95, 0.95, z, z + 0.08)
    b.box(1, -0.84, 0.84, -0.84, 0.84, 1.50, 1.56, bottom=False)
    b.box(1, -0.84, 0.84, -0.84, 0.84, 2.10, 2.16, bottom=False)
    b.tube(1, (-0.86, -0.90, 0.18), (0.86, -0.90, 1.40), 0.035, 6)
    b.tube(1, (-0.86, 0.90, 0.18), (0.86, 0.90, 1.40), 0.035, 6)
    b.tube(1, (-0.86, -0.90, 0.86), (0.86, -0.90, 2.04), 0.035, 6)
    b.tube(1, (-0.86, 0.90, 0.86), (0.86, 0.90, 2.04), 0.035, 6)
    b.box(1, 0.50, 0.62, -0.94, -0.84, 0.0, 1.72)
    for z in (0.32, 0.62, 0.92, 1.22, 1.52):
        b.box(1, 0.50, 0.62, -0.96, -0.82, z, z + 0.05)


def prop_geo(name, deg):
    b = MeshBuilder(deg)
    if name == "horse":
        build_horse(b)
    elif name == "ox":
        build_bovine(b, True)
    elif name == "cow":
        build_bovine(b, False)
    elif name == "pig":
        build_pig(b)
    elif name == "sheep":
        build_sheep(b)
    elif name == "chicken":
        build_chicken(b)
    elif name == "dog":
        build_dog(b)
    elif name == "cat":
        build_cat(b)
    elif name == "bird":
        build_bird(b)
    elif name == "bush":
        build_bush(b)
    elif name == "hedge":
        build_hedge(b)
    elif name == "stump":
        build_stump(b)
    elif name == "woodpile":
        build_woodpile(b)
    elif name == "fruit_tree":
        build_fruit_tree(b)
    elif name == "field_bed":
        build_field_bed(b)
    elif name == "veg_bed":
        build_veg_bed(b)
    elif name == "boat":
        build_boat(b)
    elif name == "ruin":
        build_ruin(b)
    elif name == "scaffold":
        build_scaffold(b)
    else:
        raise ValueError(name)
    return b.faces, b.socket_proj, b.raw_faces


def frame_for(faces):
    us, vs = [], []
    for _, verts, _n in faces:
        for u, v, _ in verts:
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


def audit_faces(faces):
    xs, ys, zs = [], [], []
    counts = {}
    for fid, verts in faces:
        counts[str(fid)] = counts.get(str(fid), 0) + 1
        for pt in verts:
            xs.append(pt[0])
            ys.append(pt[1])
            zs.append(pt[2])
    return {
        "min": [round(min(xs), 4), round(min(ys), 4), round(min(zs), 4)],
        "max": [round(max(xs), 4), round(max(ys), 4), round(max(zs), 4)],
        "size": [round(max(xs) - min(xs), 4),
                 round(max(ys) - min(ys), 4),
                 round(max(zs) - min(zs), 4)],
        "top_z": round(max(zs), 4),
        "faces_by_id": counts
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


def main():
    root = out_root()
    only = only_names()
    old_path = os.path.join(root, "index.json")
    old = {}
    if only is not None and os.path.exists(old_path):
        with open(old_path, "r", encoding="utf-8") as fh:
            old = json.load(fh)
    index = {"version": "v5-nature-iso/1", "props": list(PROPS),
             "rotations": list(ROTS), "groups": GROUPS,
             "faces": {str(k): FACE_NAMES[k] for k in FACE_NAMES},
             "scale": SCALE, "specs": SPECS}
    for name in PROPS:
        if only is not None and name not in only:
            if name not in old:
                raise RuntimeError("missing existing index " + name)
            index[name] = old[name]
            continue
        index[name] = {}
        for deg in ROTS:
            faces, _socket_proj, raw_faces = prop_geo(name, deg)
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
            spec = SPECS[name]
            meta = {
                "rotation": deg, "size": [frame["w"], frame["h"]],
                "u0": frame["u0"], "v0": frame["v0"],
                "faces": {str(k): FACE_NAMES[k] for k in FACE_NAMES},
                "bad_alpha_px": bad_alpha, "bad_id_px": bad_id,
                "scale": SCALE, "spec": spec,
                "footprint": spec["footprint"], "kind": spec["kind"],
                "height": spec["height"],
                "audit": audit_faces(raw_faces)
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
    with open(os.path.join(root, "index.json"), "w",
              encoding="utf-8") as fh:
        json.dump(index, fh, indent=2, sort_keys=True)
    print("NATURE_ISO_BUILD_OK", root)


if __name__ == "__main__":
    main()