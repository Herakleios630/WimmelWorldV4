import bpy
import json
import math
import os
import sys

MARGIN = 6
ROTS = (0, 90, 180, 270)
SCALE = {"tile_w": 32, "tile_h": 16, "height_px_per_unit": 9}
FACE_NAMES = {
    1: "wood", 2: "glass", 3: "stone", 4: "metal", 6: "foliage",
    8: "light_stone", 11: "water", 12: "slate", 13: "recess",
    14: "rose"
}
BUILDINGS = (
    "church_chapel", "church_parish", "church_town", "church_cathedral",
    "church_monastery", "temple", "shrine"
)
PARTS = ("nave_bay", "tower", "spire", "portal", "apse", "buttress")
ASSETS = BUILDINGS + PARTS
SPECS = {
    "church_chapel": {
        "footprint": [3, 6], "walls": 4.0, "ridge": 6.0, "max_z": 7.65,
        "towers": [], "faith": "church", "rose": False, "cloister": False
    },
    "church_parish": {
        "footprint": [5, 10], "walls": 5.2, "ridge": 7.6, "max_z": 15.8,
        "towers": [{"x": 0.0, "y": -3.5, "size": 3.0, "body": 10.0,
                    "spire": 5.0}],
        "faith": "church", "rose": False, "cloister": False
    },
    "church_town": {
        "footprint": [7, 14], "walls": 6.0, "ridge": 9.0, "max_z": 19.3,
        "towers": [{"x": 0.0, "y": -5.5, "size": 3.0, "body": 12.5,
                    "spire": 6.0}],
        "faith": "church", "rose": False, "cloister": False
    },
    "church_cathedral": {
        "footprint": [12, 24], "walls": 8.0, "ridge": 12.0, "max_z": 27.3,
        "towers": [
            {"x": -4.5, "y": -10.5, "size": 3.0, "body": 19.0,
             "spire": 7.5},
            {"x": 4.5, "y": -10.5, "size": 3.0, "body": 19.0,
             "spire": 7.5}
        ],
        "faith": "church", "rose": True, "cloister": False
    },
    "church_monastery": {
        "footprint": [12, 16], "walls": 5.0, "ridge": 7.5, "max_z": 14.3,
        "towers": [{"x": -4.5, "y": -6.5, "size": 3.0, "body": 9.0,
                    "spire": 4.5}],
        "faith": "church", "rose": False, "cloister": True
    },
    "temple": {
        "footprint": [6, 10], "walls": 4.8, "ridge": 8.0, "max_z": 9.2,
        "towers": [], "faith": "temple", "rose": False, "cloister": False
    },
    "shrine": {
        "footprint": [2, 3], "walls": 2.4, "ridge": 3.6, "max_z": 4.2,
        "towers": [], "faith": "shrine", "rose": False, "cloister": False
    },
    "nave_bay": {
        "footprint": [5, 5], "walls": 5.2, "ridge": 7.6, "max_z": 7.7,
        "towers": [], "faith": "kit", "rose": False, "cloister": False
    },
    "tower": {
        "footprint": [3, 3], "walls": 10.0, "ridge": 10.0, "max_z": 11.0,
        "towers": [{"x": 0.0, "y": 0.0, "size": 3.0, "body": 10.0,
                    "spire": 0.0}],
        "faith": "kit", "rose": False, "cloister": False
    },
    "spire": {
        "footprint": [3, 3], "walls": 0.3, "ridge": 5.2, "max_z": 6.2,
        "towers": [{"x": 0.0, "y": 0.0, "size": 3.0, "body": 0.3,
                    "spire": 5.0}],
        "faith": "kit", "rose": False, "cloister": False
    },
    "portal": {
        "footprint": [2, 1], "walls": 3.0, "ridge": 3.0, "max_z": 3.2,
        "towers": [], "faith": "kit", "rose": False, "cloister": False
    },
    "apse": {
        "footprint": [3, 2], "walls": 4.0, "ridge": 5.2, "max_z": 5.7,
        "towers": [], "faith": "kit", "rose": False, "cloister": False
    },
    "buttress": {
        "footprint": [0.9, 1.2], "walls": 2.6, "ridge": 2.6, "max_z": 2.7,
        "towers": [], "faith": "kit", "rose": False, "cloister": False
    }
}

STOREYS = {
    "church_chapel": [0.35, 4.0],
    "church_parish": [0.35, 2.775, 5.2],
    "church_town": [0.35, 3.175, 6.0],
    "church_cathedral": [0.35, 1.9, 3.45, 5.0, 6.55, 8.0],
    "church_monastery": [0.35, 2.675, 5.0],
    "temple": [0.8, 4.8],
    "shrine": [0.35, 2.4],
    "nave_bay": [0.35, 2.775, 5.2],
    "tower": [0.35, 10.0],
    "spire": [0.3, 5.2],
    "portal": [0.35, 3.0],
    "apse": [0.35, 4.0],
    "buttress": [0.35, 2.6]
}
for _name in STOREYS:
    SPECS[_name]["storeys"] = STOREYS[_name]

PXH = 8.0 * math.sqrt(5.0)
PXV = 9.0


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


def unrotate(x, y, deg):
    if deg == 0:
        return x, y
    if deg == 90:
        return y, -x
    if deg == 180:
        return -x, -y
    if deg == 270:
        return -y, x
    raise ValueError(deg)


def face_normal(pts):
    nx = ny = nz = 0.0
    for i in range(len(pts)):
        a = pts[i]
        b = pts[(i + 1) % len(pts)]
        nx += (a[1] - b[1]) * (a[2] + b[2])
        ny += (a[2] - b[2]) * (a[0] + b[0])
        nz += (a[0] - b[0]) * (a[1] + b[1])
    ln = math.sqrt(nx * nx + ny * ny + nz * nz)
    if ln < 1e-9:
        return (0.0, 0.0, 1.0)
    return (nx / ln, ny / ln, nz / ln)


def poly_area(pts):
    nx = ny = nz = 0.0
    for i in range(len(pts)):
        a = pts[i]
        b = pts[(i + 1) % len(pts)]
        nx += (a[1] - b[1]) * (a[2] + b[2])
        ny += (a[2] - b[2]) * (a[0] + b[0])
        nz += (a[0] - b[0]) * (a[1] + b[1])
    return 0.5 * math.sqrt(nx * nx + ny * ny + nz * nz)


def up_normal(pts):
    n = face_normal(pts)
    if n[2] < 0.0:
        n = (-n[0], -n[1], -n[2])
    return n


def surface_uv(fid, verts, normal):
    if fid == 14 and len(verts) == 3:
        ax, ay, _az = verts[0]
        out = []
        for x, y, z in verts:
            out.append([round((x - ax) * PXV, 3),
                        round((z - _az) * PXV, 3)])
        return out
    if len(verts) == 3 and abs(normal[2]) > 0.12:
        zs = [p[2] for p in verts]
        apex = max(range(3), key=lambda i: zs[i])
        base0 = verts[(apex + 1) % 3]
        base1 = verts[(apex + 2) % 3]
        ax, ay, az = verts[apex]
        a0 = math.atan2(base0[1] - ay, base0[0] - ax)
        a1 = math.atan2(base1[1] - ay, base1[0] - ax)
        d = a1 - a0
        while d > math.pi:
            d -= 2.0 * math.pi
        while d < -math.pi:
            d += 2.0 * math.pi
        rad = max(math.hypot(base0[0] - ax, base0[1] - ay),
                  math.hypot(base1[0] - ax, base1[1] - ay))
        u0 = a0 * rad * PXH
        u1 = (a0 + d) * rad * PXH
        out = [None, None, None]
        out[apex] = [round((u0 + u1) * 0.5, 3), round(az * PXV, 3)]
        out[(apex + 1) % 3] = [round(u0, 3), round(base0[2] * PXV, 3)]
        out[(apex + 2) % 3] = [round(u1, 3), round(base1[2] * PXV, 3)]
        return out
    if abs(normal[2]) > 0.9:
        return [[round(p[0] * PXH, 3), round(p[1] * PXH, 3)] for p in verts]
    third = verts[3] if len(verts) == 4 else verts[2]
    cand = [(verts[1][0] - verts[0][0], verts[1][1] - verts[0][1],
             verts[1][2] - verts[0][2]),
            (third[0] - verts[0][0], third[1] - verts[0][1],
             third[2] - verts[0][2])]
    cand = [e for e in cand if math.hypot(e[0], e[1]) > 0.05]
    if cand:
        e = min(cand, key=lambda q: abs(q[2]) /
                (math.hypot(q[0], q[1]) + 1e-9))
    else:
        e = (1.0, 0.0, 0.0)
    ln = math.hypot(e[0], e[1]) or 1.0
    tx, ty = e[0] / ln, e[1] / ln
    return [[round((p[0] * tx + p[1] * ty) * PXH, 3),
             round(p[2] * PXV, 3)] for p in verts]


def storey_rows(bounds):
    rows = []
    for i in range(len(bounds) - 1):
        z0, z1 = bounds[i], bounds[i + 1]
        h = min(1.28, max(0.72, (z1 - z0) * 0.56))
        rows.append(((z0 + z1) * 0.5, h))
    return rows


def between_columns(y0, y1, buttress_ys, margin=0.8, clear=0.66,
                    step=1.6, width=0.44, frame=0.09):
    lo = y0 + margin
    hi = y1 - margin
    if hi <= lo:
        return []
    span = hi - lo
    n = max(1, int(math.floor(span / step)) + 1)
    need = width + 2.0 * frame + 0.03
    cols = []
    for i in range(n):
        c = lo + span * (i + 0.5) / n
        if any(abs(c - b) <= clear for b in buttress_ys):
            continue
        if cols and abs(c - cols[-1]) < need:
            continue
        cols.append(c)
    return cols


class Geo:
    def __init__(self, deg):
        self.deg = deg
        self.faces = []
        self.raw = []
        self.tags = []
        self.tag = None
        self.info = {}

    def set_tag(self, tag):
        self.tag = tag

    def add(self, fid, pts, normal, ref=None, tag=None):
        gn = face_normal(pts)
        pts = list(pts)
        if ref is not None:
            cx = sum(p[0] for p in pts) / len(pts) - ref[0]
            cy = sum(p[1] for p in pts) / len(pts) - ref[1]
            cz = sum(p[2] for p in pts) / len(pts) - ref[2]
            dot = gn[0] * cx + gn[1] * cy + gn[2] * cz
            if dot < -1e-9:
                gn = (-gn[0], -gn[1], -gn[2])
                pts.reverse()
            elif abs(dot) <= 1e-9:
                if (gn[0] * normal[0] + gn[1] * normal[1] +
                        gn[2] * normal[2]) < 0.0:
                    gn = (-gn[0], -gn[1], -gn[2])
                    pts.reverse()
        elif (gn[0] * normal[0] + gn[1] * normal[1] +
                gn[2] * normal[2]) < 0.0:
            gn = (-gn[0], -gn[1], -gn[2])
            pts.reverse()
        ln = math.sqrt(gn[0] * gn[0] + gn[1] * gn[1] + gn[2] * gn[2])
        if ln < 1e-9:
            gn = (normal[0], normal[1], normal[2])
            ln = math.sqrt(gn[0] * gn[0] + gn[1] * gn[1] + gn[2] * gn[2])
            ln = ln or 1.0
        gn = (gn[0] / ln, gn[1] / ln, gn[2] / ln)
        proj = []
        raw = []
        for pt in pts:
            xr, yr = rotate(pt[0], pt[1], self.deg)
            raw.append((xr, yr, pt[2]))
            proj.append(project(xr, yr, pt[2]))
        nx, ny = rotate(gn[0], gn[1], self.deg)
        self.faces.append((fid, proj, [nx, ny, gn[2]]))
        self.raw.append((fid, raw))
        self.tags.append(tag if tag is not None else self.tag)

    def box(self, fid, x0, x1, y0, y1, z0, z1, bottom=True, top=True):
        rc = ((x0 + x1) * 0.5, (y0 + y1) * 0.5, (z0 + z1) * 0.5)
        if bottom:
            self.add(fid, [(x0, y0, z0), (x1, y0, z0), (x1, y1, z0),
                           (x0, y1, z0)], (0, 0, -1), rc)
        if top:
            self.add(fid, [(x0, y0, z1), (x1, y0, z1), (x1, y1, z1),
                           (x0, y1, z1)], (0, 0, 1), rc)
        self.add(fid, [(x0, y0, z0), (x1, y0, z0), (x1, y0, z1),
                       (x0, y0, z1)], (0, -1, 0), rc)
        self.add(fid, [(x1, y1, z0), (x0, y1, z0), (x0, y1, z1),
                       (x1, y1, z1)], (0, 1, 0), rc)
        self.add(fid, [(x1, y0, z0), (x1, y1, z0), (x1, y1, z1),
                       (x1, y0, z1)], (1, 0, 0), rc)
        self.add(fid, [(x0, y1, z0), (x0, y0, z0), (x0, y0, z1),
                       (x0, y1, z1)], (-1, 0, 0), rc)

    def prism(self, fid, cx, cy, z0, z1, r, seg=8, cap=True):
        base = []
        top = []
        for i in range(seg):
            th = 2.0 * math.pi * i / seg
            base.append((cx + r * math.cos(th), cy + r * math.sin(th), z0))
            top.append((cx + r * math.cos(th), cy + r * math.sin(th), z1))
        rc = (cx, cy, (z0 + z1) * 0.5)
        for i in range(seg):
            th = 2.0 * math.pi * (i + 0.5) / seg
            self.add(fid, [base[i], base[(i + 1) % seg], top[(i + 1) % seg],
                           top[i]], (math.cos(th), math.sin(th), 0.0), rc)
        if cap:
            self.add(fid, list(reversed(base)), (0, 0, -1), rc)
            self.add(fid, top, (0, 0, 1), rc)

    def cone(self, fid, cx, cy, z0, z1, r, seg=8, cap=True):
        base = []
        for i in range(seg):
            th = 2.0 * math.pi * i / seg
            base.append((cx + r * math.cos(th), cy + r * math.sin(th), z0))
        apex = (cx, cy, z1)
        h = max(1e-6, z1 - z0)
        rc = (cx, cy, (z0 + z1) * 0.5)
        for i in range(seg):
            th = 2.0 * math.pi * (i + 0.5) / seg
            nx, ny, nz = math.cos(th), math.sin(th), r / h
            ln = math.sqrt(nx * nx + ny * ny + nz * nz)
            self.add(fid, [base[i], base[(i + 1) % seg], apex],
                     (nx / ln, ny / ln, nz / ln), rc)
        if cap:
            self.add(fid, list(reversed(base)), (0, 0, -1), rc)

    def pyramid(self, fid, cx, cy, x0, x1, y0, y1, z0, z1):
        apex = (cx, cy, z1)
        rc = (cx, cy, z0)
        sides = [
            [(x0, y0, z0), (x1, y0, z0), apex],
            [(x1, y0, z0), (x1, y1, z0), apex],
            [(x1, y1, z0), (x0, y1, z0), apex],
            [(x0, y1, z0), (x0, y0, z0), apex]
        ]
        for pts in sides:
            self.add(fid, pts, up_normal(pts), rc)

    def roof_y(self, fid, x0, x1, y0, y1, z0, zr, gables=True):
        xm = (x0 + x1) * 0.5
        dx = xm - x0
        dz = zr - z0
        ln = math.sqrt(dx * dx + dz * dz)
        rc = (xm, (y0 + y1) * 0.5, z0)
        self.add(fid, [(x0, y0, z0), (x0, y1, z0), (xm, y1, zr),
                       (xm, y0, zr)], (-dz / ln, 0.0, dx / ln), rc)
        self.add(fid, [(x1, y0, z0), (xm, y0, zr), (xm, y1, zr),
                       (x1, y1, z0)], (dz / ln, 0.0, dx / ln), rc)
        if gables:
            self.add(3, [(x0, y0, z0), (x1, y0, z0), (xm, y0, zr)],
                     (0.0, -1.0, 0.0), rc)
            self.add(3, [(x1, y1, z0), (x0, y1, z0), (xm, y1, zr)],
                     (0.0, 1.0, 0.0), rc)
        self.box(8, xm - 0.07, xm + 0.07, y0, y1, zr, zr + 0.09,
                 bottom=False, top=True)

    def roof_x(self, fid, x0, x1, y0, y1, z0, zr, gables=True):
        ym = (y0 + y1) * 0.5
        dy = ym - y0
        dz = zr - z0
        ln = math.sqrt(dy * dy + dz * dz)
        rc = ((x0 + x1) * 0.5, ym, z0)
        self.add(fid, [(x0, y0, z0), (x1, y0, z0), (x1, ym, zr),
                       (x0, ym, zr)], (0.0, -dz / ln, dy / ln), rc)
        self.add(fid, [(x0, y1, z0), (x0, ym, zr), (x1, ym, zr),
                       (x1, y1, z0)], (0.0, dz / ln, dy / ln), rc)
        if gables:
            self.add(3, [(x0, y0, z0), (x0, y1, z0), (x0, ym, zr)],
                     (-1.0, 0.0, 0.0), rc)
            self.add(3, [(x1, y1, z0), (x1, y0, z0), (x1, ym, zr)],
                     (1.0, 0.0, 0.0), rc)
        self.box(8, x0, x1, ym - 0.07, ym + 0.07, zr, zr + 0.09,
                 bottom=False, top=True)

    def window_x(self, side, wall_x, y, z, w=0.46, h=1.15, frame=0.09):
        if side > 0:
            gx = wall_x + 0.03
            f0, f1 = wall_x - 0.02, wall_x + 0.06
        else:
            gx = wall_x - 0.03
            f0, f1 = wall_x - 0.06, wall_x + 0.02
        old = self.tag
        self.set_tag("window")
        self.add(2, [(gx, y - w / 2, z - h / 2),
                     (gx, y + w / 2, z - h / 2),
                     (gx, y + w / 2, z + h / 2),
                     (gx, y - w / 2, z + h / 2)],
                 (side, 0.0, 0.0), (wall_x - side * 0.5, y, z))
        self.set_tag(old)
        self.box(8, f0, f1, y - w / 2 - frame, y + w / 2 + frame,
                 z - h / 2 - frame - 0.01, z - h / 2,
                 bottom=False, top=False)
        self.box(8, f0, f1, y - w / 2 - frame, y - w / 2,
                 z - h / 2, z + h / 2, bottom=False, top=False)
        self.box(8, f0, f1, y + w / 2, y + w / 2 + frame,
                 z - h / 2, z + h / 2, bottom=False, top=False)
        self.box(8, f0, f1, y - w / 2 - frame, y + w / 2 + frame,
                 z + h / 2, z + h / 2 + frame + 0.01,
                 bottom=False, top=False)

    def window_y(self, side, wall_y, x, z, w=0.5, h=1.3, frame=0.09):
        if side > 0:
            gy = wall_y + 0.03
            f0, f1 = wall_y - 0.02, wall_y + 0.06
        else:
            gy = wall_y - 0.03
            f0, f1 = wall_y - 0.06, wall_y + 0.02
        old = self.tag
        self.set_tag("window")
        self.add(2, [(x - w / 2, gy, z - h / 2),
                     (x + w / 2, gy, z - h / 2),
                     (x + w / 2, gy, z + h / 2),
                     (x - w / 2, gy, z + h / 2)],
                 (0.0, side, 0.0), (x, wall_y - side * 0.5, z))
        self.set_tag(old)
        self.box(8, x - w / 2 - frame, x + w / 2 + frame, f0, f1,
                 z - h / 2 - frame - 0.01, z - h / 2,
                 bottom=False, top=False)
        self.box(8, x - w / 2 - frame, x - w / 2, f0, f1,
                 z - h / 2, z + h / 2, bottom=False, top=False)
        self.box(8, x + w / 2, x + w / 2 + frame, f0, f1,
                 z - h / 2, z + h / 2, bottom=False, top=False)
        self.box(8, x - w / 2 - frame, x + w / 2 + frame, f0, f1,
                 z + h / 2, z + h / 2 + frame + 0.01,
                 bottom=False, top=False)

    def gothic_window_x(self, side, wall_x, y, z, w, h, frame=0.1):
        if side > 0:
            gx = wall_x + 0.03
            fx = wall_x + 0.06
            f0, f1 = wall_x - 0.02, wall_x + 0.06
        else:
            gx = wall_x - 0.03
            fx = wall_x - 0.06
            f0, f1 = wall_x - 0.06, wall_x + 0.02
        z0 = z - h * 0.5
        z1 = z + h * 0.5
        zr = z1 - h * 0.22
        old = self.tag
        self.set_tag("window")
        self.add(2, [(gx, y - w / 2, z0), (gx, y + w / 2, z0),
                     (gx, y + w / 2, zr), (gx, y - w / 2, zr)],
                 (side, 0.0, 0.0), (wall_x - side * 0.5, y, z))
        self.add(2, [(gx, y - w / 2, zr), (gx, y + w / 2, zr),
                     (gx, y, z1)],
                 (side, 0.0, 0.0), (wall_x - side * 0.5, y, z))
        self.set_tag(old)
        self.box(8, f0, f1, y - w / 2 - frame, y - w / 2,
                 z0, zr, bottom=False, top=False)
        self.box(8, f0, f1, y + w / 2, y + w / 2 + frame,
                 z0, zr, bottom=False, top=False)
        self.box(8, f0, f1, y - w / 2 - frame, y + w / 2 + frame,
                 z0 - frame - 0.01, z0, bottom=False, top=False)
        for ya, za, yb, zb in ((y - w / 2, zr, y, z1),
                               (y + w / 2, zr, y, z1)):
            dy = yb - ya
            dz = zb - za
            ln = math.hypot(dy, dz)
            if ln < 1e-6:
                continue
            py = -dz / ln * frame * 0.5
            pz = dy / ln * frame * 0.5
            self.add(8, [(fx, ya + py, za + pz), (fx, ya - py, za - pz),
                         (fx, yb - py, zb - pz), (fx, yb + py, zb + pz)],
                     (side, 0.0, 0.0), (wall_x - side * 0.5, y, z))

    def door_y(self, wall_y, x, z0, w=1.1, h=2.2):
        old = self.tag
        d0 = wall_y - 0.012
        self.set_tag("door")
        self.box(1, x - w / 2, x + w / 2, d0, wall_y + 0.018,
                 z0, z0 + h, bottom=False, top=False)
        self.set_tag("door_trim")
        self.box(8, x - w / 2 - 0.18, x + w / 2 + 0.18, d0,
                 wall_y + 0.05, z0 + h, z0 + h + 0.18, bottom=False)
        self.box(8, x - w / 2 - 0.18, x - w / 2, d0,
                 wall_y + 0.05, z0, z0 + h, bottom=False, top=False)
        self.box(8, x + w / 2, x + w / 2 + 0.18, d0,
                 wall_y + 0.05, z0, z0 + h, bottom=False, top=False)
        self.set_tag("threshold")
        self.box(8, x - w / 2 - 0.18, x + w / 2 + 0.18, d0 + 0.01,
                 wall_y + 0.16, z0 - 0.15, z0, bottom=False)
        self.set_tag(old)
        self.box(4, x - 0.05, x + 0.05, d0, wall_y + 0.07,
                 z0 + 0.85, z0 + 1.0, bottom=False, top=False)

    def cross(self, cx, cy, z, h=0.7, arm=0.32, fid=4):
        self.box(fid, cx - 0.055, cx + 0.055, cy - 0.055, cy + 0.055,
                 z, z + h, bottom=False, top=False)
        self.box(fid, cx - arm, cx + arm, cy - 0.055, cy + 0.055,
                 z + h * 0.58, z + h * 0.58 + 0.11, bottom=False,
                 top=False)

    def round_window(self, cx, wall_y, cz, r, fid=14, ring=8, seg=12):
        zc = cz + 0.03
        wy = wall_y - 0.006
        pts = []
        for i in range(seg):
            th = 2.0 * math.pi * i / seg
            pts.append((cx + r * math.cos(th), wy, zc + r * math.sin(th)))
        rc = (cx, wall_y + 0.5, zc)
        for i in range(seg):
            self.add(fid, [(cx, wy, zc), pts[i],
                           pts[(i + 1) % seg]], (0.0, -1.0, 0.0), rc)
        for i in range(seg):
            th0 = 2.0 * math.pi * i / seg
            th1 = 2.0 * math.pi * (i + 1) / seg
            p0 = (cx + r * math.cos(th0), wy - 0.001,
                  zc + r * math.sin(th0))
            p1 = (cx + r * math.cos(th1), wy - 0.001,
                  zc + r * math.sin(th1))
            q0 = (cx + (r + 0.18) * math.cos(th0), wy - 0.001,
                  zc + (r + 0.18) * math.sin(th0))
            q1 = (cx + (r + 0.18) * math.cos(th1), wy - 0.001,
                  zc + (r + 0.18) * math.sin(th1))
            self.add(ring, [p0, p1, q1, q0], (0.0, -1.0, 0.0), rc)
        self.box(3, cx - 0.07, cx + 0.07, wy - 0.002, wy + 0.001,
                 zc - r, zc + r, bottom=False, top=False)
        self.box(3, cx - r, cx + r, wy - 0.002, wy + 0.001,
                 zc - 0.07, zc + 0.07, bottom=False, top=False)

    def buttress(self, side, wall_x, y, z0, z1):
        if side > 0:
            x0, x1 = wall_x - 0.16, wall_x
            x2, x3 = wall_x - 0.3, wall_x
        else:
            x0, x1 = wall_x, wall_x + 0.16
            x2, x3 = wall_x, wall_x + 0.3
        self.box(3, x0, x1, y - 0.3, y + 0.3, z0, z1, top=False)
        self.box(3, x2, x3, y - 0.4, y + 0.4, z0, z1 * 0.45, top=False)
        self.box(8, x2, x3, y - 0.4, y + 0.4, z1 * 0.45,
                 z1 * 0.45 + 0.16, bottom=False)
        self.box(8, x0, x1, y - 0.3, y + 0.3, z1, z1 + 0.16,
                 bottom=False)


def foundation(g, w, d):
    g.box(3, -w / 2, w / 2, -d / 2, d / 2, 0.0, 0.35)
    g.box(8, -w / 2 + 0.08, w / 2 - 0.08, -d / 2 + 0.08,
          d / 2 - 0.08, 0.35, 0.5, bottom=False)


def apse(g, cx, cy, r, z0, z1, zr):
    old = g.tag
    g.set_tag("apse")
    g.prism(3, cx, cy, z0, z1, r, 8)
    g.cone(12, cx, cy, z1, zr, r, 8)
    g.set_tag(old)
    g.cross(cx, cy, zr, 0.5, 0.2)


def half_apse(g, cy, r, z0, z1, zr, seg=8):
    old = g.tag
    g.set_tag("apse")
    base = []
    top = []
    for i in range(seg + 1):
        th = math.pi * i / seg
        base.append((r * math.cos(th), cy + r * math.sin(th), z0))
        top.append((r * math.cos(th), cy + r * math.sin(th), z1))
    rc = (0.0, cy, (z0 + z1) * 0.5)
    for i in range(seg):
        g.add(3, [base[i], base[i + 1], top[i + 1], top[i]],
              (0.0, 1.0, 0.0), rc)
    apex = (0.0, cy + r * 0.55, zr)
    rref = (0.0, cy, z1)
    for i in range(seg):
        g.add(12, [top[i], top[i + 1], apex], (0.0, 0.0, 1.0), rref)
    g.add(12, [top[0], apex, top[seg]], (0.0, 0.0, 1.0), rref)
    g.set_tag(old)
    g.cross(apex[0], apex[1], zr, 0.5, 0.2)


def tower(g, cx, cy, size, body, spire_h, door=True):
    x0 = cx - size / 2
    x1 = cx + size / 2
    y0 = cy - size / 2
    y1 = cy + size / 2
    g.box(3, x0, x1, y0, y1, 0.35, body, top=False)
    g.box(8, x0, x1, y0, y1, body - 0.22, body, bottom=False, top=False)
    g.box(8, x0, x1, y0, y1, body, body + 0.12, bottom=False)
    if door:
        g.door_y(y0, cx, 0.5, min(1.0, size * 0.34),
                 min(2.1, body * 0.3))
    for side in (-1, 1):
        y = cy + side * size * 0.5
        y0s, y1s = (y, y + 0.02) if side < 0 else (y - 0.02, y)
        y0f, y1f = (y, y + 0.03) if side < 0 else (y - 0.03, y)
        g.box(13, cx - 0.42, cx + 0.42, y0s, y1s,
              body - 2.3, body - 0.9, bottom=False, top=False)
        g.box(8, cx - 0.52, cx + 0.52, y0f, y1f,
              body - 2.4, body - 2.3, bottom=False, top=False)
        g.box(8, cx - 0.52, cx + 0.52, y0f, y1f,
              body - 0.9, body - 0.8, bottom=False, top=False)
        x = cx + side * size * 0.5
        x0s, x1s = (x, x + 0.02) if side < 0 else (x - 0.02, x)
        x0f, x1f = (x, x + 0.03) if side < 0 else (x - 0.03, x)
        g.box(13, x0s, x1s, cy - 0.42, cy + 0.42,
              body - 2.3, body - 0.9, bottom=False, top=False)
        g.box(8, x0f, x1f, cy - 0.52, cy + 0.52,
              body - 2.4, body - 2.3, bottom=False, top=False)
        g.box(8, x0f, x1f, cy - 0.52, cy + 0.52,
              body - 0.9, body - 0.8, bottom=False, top=False)
    if spire_h > 0:
        old = g.tag
        g.set_tag("crown")
        ph = 0.14
        pz0 = body + 0.12
        pz1 = body + 0.5
        g.box(8, x0, x1, y0, y0 + ph, pz0, pz1, bottom=False)
        g.box(8, x0, x1, y1 - ph, y1, pz0, pz1, bottom=False)
        g.box(8, x0, x0 + ph, y0 + ph, y1 - ph, pz0, pz1, bottom=False)
        g.box(8, x1 - ph, x1, y0 + ph, y1 - ph, pz0, pz1, bottom=False)
        g.set_tag("spire")
        g.cone(12, cx, cy, pz1 - 0.01, body + spire_h, size * 0.5, 8)
        g.set_tag(old)
        g.cross(cx, cy, body + spire_h, 0.8, 0.34)
    else:
        old = g.tag
        g.set_tag("crown")
        span = size / 2 - 0.22
        for c in (-0.75, -0.25, 0.25, 0.75):
            g.box(3, span, size / 2, c - 0.16, c + 0.16, body + 0.12,
                  body + 0.75, bottom=False)
            g.box(3, -size / 2, -span, c - 0.16, c + 0.16, body + 0.12,
                  body + 0.75, bottom=False)
            g.box(3, c - 0.16, c + 0.16, span, size / 2, body + 0.12,
                  body + 0.75, bottom=False)
            g.box(3, c - 0.16, c + 0.16, -size / 2, -span, body + 0.12,
                  body + 0.75, bottom=False)
        for sx in (-1, 1):
            for sy in (-1, 1):
                g.box(3, sx * (size / 2 - 0.3), sx * (size / 2 - 0.06),
                      sy * (size / 2 - 0.3), sy * (size / 2 - 0.06),
                      body + 0.12, body + 0.65, bottom=False)
        g.set_tag(old)


def nave_core(g, w, y0, y1, wall_h, ridge_h, apse_r=0.0,
              storeys=None, buttress_ys=(), front_gable=True,
              rear_gable=True, door=False, roof_y0=None, roof_y1=None,
              window_y0=None, window_y1=None, window_margin=0.8,
              window_clear=0.66, window_step=1.6, window_width=0.44,
              window_frame=0.09):
    half = w / 2
    wall_x = half - 0.38
    ye = y1 - apse_r if apse_r > 0 else y1
    g.box(3, -wall_x, wall_x, y0, ye, 0.35, wall_h, top=False)
    g.box(8, -half + 0.06, half - 0.06, y0 + 0.02, ye - 0.02,
          wall_h - 0.2, wall_h, bottom=False, top=False)
    ry0 = y0 + 0.04 if roof_y0 is None else roof_y0
    ry1 = ye - 0.04 if roof_y1 is None else min(roof_y1, ye - 0.04)
    g.roof_y(12, -half + 0.02, half - 0.02, ry0, ry1,
             wall_h, ridge_h, gables=False)
    if front_gable:
        g.add(3, [(-wall_x, y0, wall_h), (wall_x, y0, wall_h),
                  (0.0, y0, ridge_h)], (0.0, -1.0, 0.0),
              (0.0, y0 + 1.0, wall_h))
    if rear_gable:
        g.add(3, [(wall_x, ye, wall_h), (-wall_x, ye, wall_h),
                  (0.0, ye, ridge_h)], (0.0, 1.0, 0.0),
              (0.0, ye - 1.0, wall_h))
    bounds = storeys if storeys else [0.35, wall_h]
    n_storeys = len(bounds) - 1
    wy0 = y0 if window_y0 is None else window_y0
    wy1 = ye - 0.5 if window_y1 is None else min(window_y1, ye - 0.5)
    bcols = [b for b in buttress_ys if y0 + 0.45 < b < ye - 0.45]
    cols = between_columns(wy0, wy1, bcols, window_margin, window_clear,
                           window_step, window_width, window_frame)
    win_half = window_width * 0.5 + window_frame
    win_half += 0.42 if n_storeys <= 1 else 0.32
    gaps = [abs(c - b) - win_half for c in cols for b in bcols]
    g.info["window_gap"] = min(gaps) if gaps else 9.0
    if n_storeys >= 3:
        wz0 = bounds[-3] + 0.3
        wz1 = min(bounds[-1] - 0.3, wall_h - 0.25)
        wz = (wz0 + wz1) * 0.5
        wh = wz1 - wz0
        for side in (-1, 1):
            for c in cols:
                g.gothic_window_x(side, side * wall_x, c, wz,
                                  window_width, wh, window_frame)
    else:
        rows = (storey_rows(bounds) if n_storeys <= 1
                else storey_rows([bounds[-2], bounds[-1]]))
        for side in (-1, 1):
            for z, h in rows:
                for c in cols:
                    g.window_x(side, side * wall_x, c, z,
                               window_width, h, window_frame)
    for side in (-1, 1):
        for yy in bcols:
            g.buttress(side, side * wall_x, yy, 0.35, wall_h * 0.92)
    if door:
        g.door_y(y0, 0.0, 0.5, 1.15, 2.3)
    if apse_r > 0:
        half_apse(g, ye, apse_r, 0.35, wall_h * 0.86,
                  wall_h * 0.86 + apse_r * 0.9)


def build_chapel(g):
    w, d = 3.0, 6.0
    foundation(g, w, d)
    nave_core(g, w, -3.0, 3.0, 4.0, 6.0, apse_r=1.05,
              storeys=STOREYS["church_chapel"],
              buttress_ys=(-2.1, -0.3, 1.5, 2.7), window_clear=0.72,
              window_step=0.9)
    g.box(3, -0.95, 0.95, -3.0, -2.62, 0.35, 2.9)
    g.door_y(-3.0, 0.0, 0.5, 0.95, 2.1)
    for sx in (-1, 1):
        g.box(3, sx * 0.18, sx * 0.38, -2.68, -2.42, 6.0, 6.9,
              bottom=False)
    g.pyramid(12, 0.0, -2.55, -0.48, 0.48, -2.88, -2.22, 6.9, 7.3)
    g.box(4, -0.1, 0.1, -2.7, -2.5, 6.35, 6.75, bottom=False)
    g.cross(0.0, -2.55, 7.3, 0.35, 0.16)


def build_parish(g):
    w, d = 5.0, 10.0
    foundation(g, w, d)
    nave_core(g, w, -2.0, 5.0, 5.2, 7.6, apse_r=1.7,
              storeys=STOREYS["church_parish"],
              buttress_ys=(-1.2,), window_margin=0.55,
              window_clear=0.6, window_step=0.55, window_width=0.34,
              window_frame=0.06)
    tower(g, 0.0, -3.5, 3.0, 10.0, 5.0, door=True)


def build_town(g):
    w, d = 7.0, 14.0
    foundation(g, w, d)
    nave_core(g, w, -4.0, 7.0, 6.0, 9.0, apse_r=2.2,
              storeys=STOREYS["church_town"],
              buttress_ys=(-3.3, -0.8, 1.7, 4.2, 6.7, 9.2, 11.7))
    tower(g, 0.0, -5.5, 3.0, 12.5, 6.0, door=True)


def build_cathedral(g):
    w, d = 12.0, 24.0
    foundation(g, w, d)
    nave_core(g, w, -11.65, 12.0, 8.0, 12.0, apse_r=2.7,
              storeys=STOREYS["church_cathedral"],
              buttress_ys=(-10.2, -7.2, -4.2, -1.2, 1.8, 4.8, 7.8,
                           10.8), front_gable=False, rear_gable=True,
              roof_y0=-9.0, roof_y1=12.0, window_y0=-8.6,
              window_y1=11.2, window_margin=0.6, window_clear=0.75,
              window_step=0.9, window_width=0.48, window_frame=0.1)
    g.box(3, -3.0, 3.0, -11.65, -9.2, 8.0, 14.0, top=False)
    g.roof_y(12, -3.0, 3.0, -11.65, -9.2, 14.0, 17.0, gables=True)
    tower(g, -4.5, -10.5, 3.0, 19.0, 7.5, door=False)
    tower(g, 4.5, -10.5, 3.0, 19.0, 7.5, door=False)
    g.round_window(0.0, -11.65, 11.8, 1.75)
    g.door_y(-11.65, 0.0, 0.5, 2.2, 3.6)
    for yy in (-10.2, -7.2, -4.2, -1.2, 1.8, 4.8, 7.8, 10.8):
        for sx in (-1, 1):
            g.cone(3, sx * 5.55, yy, 8.0, 9.5, 0.24, 8)
    for sx in (-1, 1):
        g.cone(8, sx * 2.9, -11.2, 17.0, 18.2, 0.18, 8)


def build_monastery(g):
    w, d = 12.0, 16.0
    foundation(g, w, d)
    g.box(3, -5.62, 5.62, -8.0, -4.0, 0.35, 5.0, top=False)
    g.roof_x(12, -5.9, 5.9, -8.0, -4.0, 5.0, 7.5)
    g.door_y(-8.0, 0.0, 0.5, 1.2, 2.4)
    main_rows = storey_rows(STOREYS["church_monastery"])[-1:]
    for side in (-1, 1):
        for z, h in main_rows:
            for yy in (-6.8, -5.2):
                g.window_x(side, side * 5.62, yy, z, 0.42, h)
    tower(g, -4.5, -6.5, 3.0, 9.0, 4.5, door=False)
    wing_rows = storey_rows([0.35, 2.425, 4.5])[-1:]
    for sx in (-1, 1):
        xa, xb = sorted((sx * 4.0, sx * 5.94))
        g.box(3, xa, xb, -4.0, 6.0, 0.35, 4.5, top=False)
        g.roof_y(12, xa + 0.06, xb - 0.06, -4.0, 6.0, 4.5, 5.8)
        for z, h in wing_rows:
            for yy in (-2.4, 0.2, 2.8, 5.0):
                g.window_x(sx, sx * 5.94, yy, z, 0.4, h)
                g.window_x(-sx, sx * 4.0, yy, z, 0.4, h)
    g.box(3, -6.0, 6.0, 6.0, 8.0, 0.35, 4.5, top=False)
    g.roof_x(12, -5.94, 5.94, 6.0, 8.0, 4.5, 5.8)
    for z, h in wing_rows:
        for xx in (-3.4, -1.1, 1.1, 3.4):
            g.window_y(-1, 6.0, xx, z, 0.5, h)
    for yy in (-2.0, 0.0, 2.0, 4.0, 6.0):
        for x in (-4.25, 4.25):
            g.prism(8, x, yy, 0.35, 2.75, 0.17, 8)
    for xx in (-4.25, -2.1, 0.0, 2.1, 4.25):
        for y in (-2.0, 6.0):
            g.prism(8, xx, y, 0.35, 2.75, 0.17, 8)
    g.box(8, -4.45, -3.95, -2.2, 6.2, 2.75, 3.05)
    g.box(8, 3.95, 4.45, -2.2, 6.2, 2.75, 3.05)
    g.box(8, -4.45, 4.45, -2.2, -1.7, 2.75, 3.05)
    g.box(8, -4.45, 4.45, 5.7, 6.2, 2.75, 3.05)
    g.add(12, [(-5.3, -2.0, 3.45), (-5.3, 6.0, 3.45),
               (-3.9, 6.0, 3.0), (-3.9, -2.0, 3.0)],
          (0.32, 0.0, 0.95))
    g.add(12, [(5.3, -2.0, 3.45), (5.3, 6.0, 3.45),
               (3.9, 6.0, 3.0), (3.9, -2.0, 3.0)],
          (-0.32, 0.0, 0.95))
    g.add(12, [(-5.3, -2.0, 3.45), (5.3, -2.0, 3.45),
               (5.3, -1.7, 3.0), (-5.3, -1.7, 3.0)],
          (0.0, 0.32, 0.95))
    g.add(12, [(-5.3, 6.0, 3.45), (5.3, 6.0, 3.45),
               (5.3, 5.7, 3.0), (-5.3, 5.7, 3.0)],
          (0.0, -0.32, 0.95))
    g.box(8, -3.0, 3.0, -1.2, -0.8, 0.35, 0.55)
    g.box(8, -3.0, 3.0, 4.6, 5.0, 0.35, 0.55)
    g.box(8, -3.0, -2.6, -1.2, 5.0, 0.35, 0.55)
    g.prism(3, 0.0, 3.6, 0.35, 0.8, 0.85, 8)
    g.prism(11, 0.0, 3.6, 0.8, 0.95, 0.62, 8)
    g.prism(11, 0.0, 3.6, 0.95, 1.7, 0.07, 8)
    for xx, yy, r in ((-2.3, 0.5, 0.55), (2.2, 0.4, 0.5),
                      (-1.4, 4.1, 0.45), (1.9, 4.2, 0.58)):
        g.prism(6, xx, yy, 0.35, 1.0, r, 8)
    for xx, yy in ((-2.2, 2.4), (2.2, 2.2)):
        g.prism(1, xx, yy, 0.35, 2.6, 0.13, 8)
        g.cone(6, xx, yy, 2.0, 4.8, 1.05, 8)


def build_temple(g):
    w, d = 6.0, 10.0
    foundation(g, w, d)
    g.box(8, -2.8, 2.8, -4.8, 4.8, 0.35, 0.8)
    for i in range(3):
        g.box(8, -2.9 + i * 0.08, 2.9 - i * 0.08, -5.0,
              -4.6 + i * 0.1, 0.35, 0.8 - i * 0.12)
    g.box(3, -1.75, 1.75, -3.0, 3.8, 0.8, 4.8, top=False)
    for sx in (-1, 1):
        for yy in (-3.4, -1.2, 1.0, 3.2):
            g.prism(8, sx * 2.35, yy, 0.8, 4.8, 0.19, 8)
            g.box(8, sx * 2.55, sx * 2.15, yy - 0.3, yy + 0.3, 0.8, 1.05)
    g.box(8, -2.6, 2.6, -4.2, 4.2, 4.8, 5.2)
    g.roof_y(12, -2.9, 2.9, -4.6, 4.6, 5.2, 6.6)
    g.roof_y(12, -2.0, 2.0, -3.7, 3.7, 6.2, 8.0)
    g.cross(0.0, 0.0, 8.0, 1.2, 0.42)
    g.door_y(-3.0, 0.0, 0.8, 1.2, 2.4)
    for side in (-1, 1):
        for yy in (-2.0, 0.4, 2.8):
            g.window_x(side, side * 1.75, yy, 3.0, 0.42, 1.1)
    apse(g, 0.0, 3.1, 0.95, 0.8, 3.9, 5.0)


def build_shrine(g):
    w, d = 2.0, 3.0
    foundation(g, w, d)
    g.box(8, -0.9, 0.9, -1.4, 1.4, 0.35, 0.62)
    for sx in (-1, 1):
        for sy in (-1, 1):
            g.prism(8, sx * 0.63, sy * 1.05, 0.62, 2.5, 0.1, 8)
    g.box(3, -0.45, 0.45, 0.5, 1.15, 0.62, 1.35)
    g.box(4, -0.35, 0.35, 0.6, 1.05, 1.35, 1.55)
    g.pyramid(12, 0.0, 0.0, -0.95, 0.95, -1.45, 1.45, 2.5, 3.6)
    g.cross(0.0, 0.0, 3.6, 0.6, 0.2)


def build_part(name, g):
    if name == "nave_bay":
        foundation(g, 5.0, 5.0)
        nave_core(g, 5.0, -2.5, 2.5, 5.2, 7.6,
                  storeys=STOREYS["nave_bay"],
                  buttress_ys=(-2.2, 0.0, 2.2))
    elif name == "tower":
        foundation(g, 3.0, 3.0)
        tower(g, 0.0, 0.0, 3.0, 10.0, 0.0, door=True)
    elif name == "spire":
        foundation(g, 3.0, 3.0)
        old = g.tag
        g.set_tag("crown")
        g.prism(8, 0.0, 0.0, 0.35, 0.55, 1.5, 8)
        g.set_tag("spire")
        g.cone(12, 0.0, 0.0, 0.54, 5.4, 1.5, 8)
        g.set_tag(old)
        g.cross(0.0, 0.0, 5.4, 0.8, 0.34)
    elif name == "portal":
        foundation(g, 2.0, 1.0)
        g.box(3, -1.0, -0.62, -0.5, 0.5, 0.35, 3.0, top=False)
        g.box(3, 0.62, 1.0, -0.5, 0.5, 0.35, 3.0, top=False)
        g.box(3, -0.62, 0.62, -0.5, 0.5, 2.6, 3.0, top=False)
        g.door_y(-0.5, 0.0, 0.5, 1.1, 2.3)
        g.box(8, -0.95, 0.95, -0.5, 0.5, 3.0, 3.2)
    elif name == "apse":
        foundation(g, 3.0, 2.0)
        apse(g, 0.0, 0.0, 0.85, 0.35, 4.0, 5.2)
    elif name == "buttress":
        foundation(g, 0.9, 1.2)
        g.box(3, -0.35, 0.35, -0.5, 0.5, 0.35, 2.2, top=False)
        g.box(3, -0.44, 0.44, -0.6, 0.6, 0.35, 1.0, top=False)
        g.box(8, -0.44, 0.44, -0.6, 0.6, 1.0, 1.16, bottom=False)
        g.box(8, -0.35, 0.35, -0.5, 0.5, 2.2, 2.6, bottom=False)
    else:
        raise ValueError(name)


def build_geo(name, deg):
    g = Geo(deg)
    if name == "church_chapel":
        build_chapel(g)
    elif name == "church_parish":
        build_parish(g)
    elif name == "church_town":
        build_town(g)
    elif name == "church_cathedral":
        build_cathedral(g)
    elif name == "church_monastery":
        build_monastery(g)
    elif name == "temple":
        build_temple(g)
    elif name == "shrine":
        build_shrine(g)
    else:
        build_part(name, g)
    return g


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


VIEW_W = (1.0, 1.0, 16.0 / 9.0)
_vl = math.sqrt(VIEW_W[0] * VIEW_W[0] + VIEW_W[1] * VIEW_W[1] +
                VIEW_W[2] * VIEW_W[2])
VIEW_W = (VIEW_W[0] / _vl, VIEW_W[1] / _vl, VIEW_W[2] / _vl)


def raster_face(pts, w, h):
    ys = [p[1] for p in pts]
    ya = max(0, int(math.floor(min(ys))))
    yb = min(h - 1, int(math.ceil(max(ys))))
    edges = list(zip(pts, pts[1:] + pts[:1]))
    for y in range(ya, yb + 1):
        yc = y + 0.5
        xs = []
        for a, b in edges:
            if (a[1] <= yc < b[1]) or (b[1] <= yc < a[1]):
                t = (yc - a[1]) / (b[1] - a[1])
                xs.append(a[0] + t * (b[0] - a[0]))
        xs.sort()
        for i in range(0, len(xs) - 1, 2):
            xa = max(0, int(math.ceil(xs[i] - 0.5)))
            xb = min(w - 1, int(math.floor(xs[i + 1] - 0.5)))
            for x in range(xa, xb + 1):
                yield x, y


def audit_visible(g, frame):
    w, h = frame["w"], frame["h"]
    n = w * h
    dep = [-1e12] * n
    nbuf = [None] * n
    fidb = [0] * n
    tagb = [None] * n
    zmeanb = [0.0] * n
    for (fid, proj, normal), raw, tag in zip(g.faces, g.raw, g.tags):
        pts = [(u - frame["u0"], (frame["v0"] + frame["h"]) - v)
               for u, v, _d in proj]
        ds = [d for _u, _v, d in proj]
        A, B, C = pts[0], pts[1], pts[2]
        det = ((B[0] - A[0]) * (C[1] - A[1]) -
               (C[0] - A[0]) * (B[1] - A[1]))
        zmean = sum(p[2] for p in raw[1]) / len(raw[1])
        for x, y in raster_face(pts, w, h):
            if det:
                px = x + 0.5 - A[0]
                py = y + 0.5 - A[1]
                s = (px * (C[1] - A[1]) - (C[0] - A[0]) * py) / det
                t = ((B[0] - A[0]) * py - (B[1] - A[1]) * px) / det
                d = ds[0] + s * (ds[1] - ds[0]) + t * (ds[2] - ds[0])
            else:
                d = sum(ds) / len(ds)
            i = y * w + x
            if d > dep[i]:
                dep[i] = d
                nbuf[i] = normal
                fidb[i] = fid
                tagb[i] = tag
                zmeanb[i] = zmean
    backface = 0
    backface_inner = 0
    isback = bytearray(n)
    roof_bad = 0
    door_bad = 0
    window_bad = 0
    floor_visible = 0
    door_visible = 0
    apse_visible = 0
    threshold_visible = 0
    for i in range(n):
        if not fidb[i]:
            continue
        nv = nbuf[i]
        vd = nv[0] * VIEW_W[0] + nv[1] * VIEW_W[1] + nv[2] * VIEW_W[2]
        if vd < -0.02:
            backface += 1
            isback[i] = 1
            x = i % w
            y = i // w
            if (0 < x < w - 1 and 0 < y < h - 1 and
                    fidb[i - 1] and fidb[i + 1] and
                    fidb[i - w] and fidb[i + w]):
                backface_inner += 1
        if vd <= 0.02:
            continue
        fid = fidb[i]
        if fid == 12 and nv[2] <= 0.02:
            roof_bad += 1
        if tagb[i] == "door":
            door_visible += 1
            if abs(nv[2]) > 0.2:
                door_bad += 1
        if fid in (2, 14) and abs(nv[2]) > 0.35:
            window_bad += 1
        if nv[2] > 0.9 and zmeanb[i] < 1.3:
            floor_visible += 1
        if tagb[i] == "apse":
            apse_visible += 1
        if tagb[i] == "threshold":
            threshold_visible += 1
    backface_solid = 0
    if w > 4 and h > 4:
        sat = [0] * (w * h)
        for y in range(h):
            run = 0
            base = y * w
            up = base - w
            for x in range(w):
                i = base + x
                run += isback[i]
                sat[i] = run + (sat[up + x] if y else 0)
        span = 5
        for y in range(h - span + 1):
            y1 = y + span - 1
            for x in range(w - span + 1):
                x1 = x + span - 1
                i = y1 * w + x1
                total = sat[i]
                if x:
                    total -= sat[y1 * w + x - 1]
                if y:
                    total -= sat[(y - 1) * w + x1]
                if x and y:
                    total += sat[(y - 1) * w + x - 1]
                if total == span * span:
                    backface_solid += 1
    return {
        "visible_backface": backface,
        "visible_backface_inner": backface_inner,
        "visible_backface_solid": backface_solid,
        "visible_roof_bad": roof_bad,
        "visible_door_bad": door_bad,
        "visible_window_bad": window_bad,
        "floor_visible": floor_visible,
        "door_visible": door_visible,
        "apse_visible": apse_visible,
        "threshold_visible": threshold_visible,
        "visible_faces": sum(1 for v in fidb if v)
    }


def audit_faces(g):
    raw_faces = g.raw
    xs, ys, zs = [], [], []
    for _fid, verts in raw_faces:
        for pt in verts:
            xs.append(pt[0])
            ys.append(pt[1])
            zs.append(pt[2])
    top = max(zs)
    counts = {}
    high = 0
    sliver = 0
    cone_bad = 0
    cone_count = 0
    cones = {}
    normal_mismatch = 0
    roof_down = 0
    door_tilt = 0
    window_tilt = 0
    apse_faces = 0
    apse_bad = 0
    threshold_faces = 0
    threshold_up = 0
    tag_counts = {}
    apse_sum = [0.0, 0.0, 0.0]
    apse_x = [1e9, -1e9]
    apse_y = [1e9, -1e9]
    door_y = [1e9, -1e9]
    spire_x = [1e9, -1e9]
    spire_y = [1e9, -1e9]
    spire_faces = 0
    crown_faces = 0
    window_faces = 0
    window_z = [1e9, -1e9]
    window_open = set()
    rose_y = [1e9, -1e9]
    for (_fid, verts), stored, tag in zip(raw_faces, g.faces, g.tags):
        cx = sum(p[0] for p in verts) / len(verts)
        cy = sum(p[1] for p in verts) / len(verts)
        cz = sum(p[2] for p in verts) / len(verts)
        if tag:
            tag_counts[tag] = tag_counts.get(tag, 0) + 1
        if tag == "apse":
            apse_faces += 1
            apse_sum[0] += cx
            apse_sum[1] += cy
            apse_sum[2] += cz
            for xr, yr, _zr in verts:
                ux, uy = unrotate(xr, yr, g.deg)
                apse_x[0] = min(apse_x[0], ux)
                apse_x[1] = max(apse_x[1], ux)
                apse_y[0] = min(apse_y[0], uy)
                apse_y[1] = max(apse_y[1], uy)
        if tag == "door":
            for xr, yr, _zr in verts:
                _ux, uy = unrotate(xr, yr, g.deg)
                door_y[0] = min(door_y[0], uy)
                door_y[1] = max(door_y[1], uy)
        if tag == "crown":
            crown_faces += 1
        if tag == "window":
            window_faces += 1
            for _xr, _yr, zr in verts:
                window_z[0] = min(window_z[0], zr)
                window_z[1] = max(window_z[1], zr)
            sn = stored[2]
            if abs(sn[0]) > 0.5 and abs(sn[0]) >= abs(sn[1]):
                window_open.add(("x", 1 if sn[0] > 0 else -1,
                                 round(cy, 1)))
            elif abs(sn[1]) > 0.5:
                window_open.add(("y", 1 if sn[1] > 0 else -1,
                                 round(cx, 1)))
        if _fid == 14:
            for xr, yr, _zr in verts:
                _ux, uy = unrotate(xr, yr, g.deg)
                rose_y[0] = min(rose_y[0], uy)
                rose_y[1] = max(rose_y[1], uy)
        if tag == "spire":
            spire_faces += 1
            for xr, yr, _zr in verts:
                ux, uy = unrotate(xr, yr, g.deg)
                spire_x[0] = min(spire_x[0], ux)
                spire_x[1] = max(spire_x[1], ux)
                spire_y[0] = min(spire_y[0], uy)
                spire_y[1] = max(spire_y[1], uy)
        if tag == "threshold":
            threshold_faces += 1
            if stored[2][2] > 0.9:
                threshold_up += 1
    ax = apse_sum[0] / max(1, apse_faces)
    ay = apse_sum[1] / max(1, apse_faces)
    for (fid, verts), stored, tag in zip(raw_faces, g.faces, g.tags):
        counts[fid] = counts.get(fid, 0) + 1
        if min(p[2] for p in verts) >= top * 0.55:
            high += 1
        if poly_area(verts) < 1e-4:
            sliver += 1
        n = face_normal(verts)
        sn = stored[2]
        if n[0] * sn[0] + n[1] * sn[1] + n[2] * sn[2] < 0.999:
            normal_mismatch += 1
        if fid == 12 and abs(sn[2]) < 0.95 and sn[2] < 0.05:
            roof_down += 1
        if tag == "door" and abs(sn[2]) >= 0.2:
            door_tilt += 1
        if fid in (2, 14) and abs(sn[2]) >= 0.35:
            window_tilt += 1
        if fid != 12 or len(verts) != 3:
            continue
        fz = [p[2] for p in verts]
        apex = max(range(3), key=lambda i: fz[i])
        b0 = verts[(apex + 1) % 3]
        b1 = verts[(apex + 2) % 3]
        if fz[apex] - max(b0[2], b1[2]) < 1e-4:
            continue
        cone_count += 1
        ax0, ay0, az0 = verts[apex]
        mx = (b0[0] + b1[0]) * 0.5 - ax0
        my = (b0[1] + b1[1]) * 0.5 - ay0
        if n[2] < 0.05 or (n[0] * mx + n[1] * my) <= 0.0:
            cone_bad += 1
        key = (round(ax0, 3), round(ay0, 3), round(az0, 3))
        cones.setdefault(key, set())
        cones[key].add((round(b0[0], 3), round(b0[1], 3)))
        cones[key].add((round(b1[0], 3), round(b1[1], 3)))
    for (fid, verts), stored, tag in zip(raw_faces, g.faces, g.tags):
        if tag != "apse":
            continue
        sn = stored[2]
        if fid == 12 and abs(sn[2]) < 0.95 and sn[2] < 0.05:
            apse_bad += 1
        if fid == 3 and abs(sn[2]) < 0.5:
            cx = sum(p[0] for p in verts) / len(verts)
            cy = sum(p[1] for p in verts) / len(verts)
            if sn[0] * (cx - ax) + sn[1] * (cy - ay) <= 0.0:
                apse_bad += 1
    wrap_bad = 0
    for key, pts in cones.items():
        if len(pts) < 3:
            continue
        ang = sorted(math.atan2(p[1] - key[1], p[0] - key[0]) for p in pts)
        total = 0.0
        for i in range(len(ang)):
            d = ang[(i + 1) % len(ang)] - ang[i]
            if d < 0.0:
                d += 2.0 * math.pi
            total += d
        if abs(total - 2.0 * math.pi) > 0.12:
            wrap_bad += 1
    return {
        "min": [round(min(xs), 4), round(min(ys), 4), round(min(zs), 4)],
        "max": [round(max(xs), 4), round(max(ys), 4), round(max(zs), 4)],
        "size": [round(max(xs) - min(xs), 4),
                 round(max(ys) - min(ys), 4),
                 round(max(zs) - min(zs), 4)],
        "top": round(top, 4),
        "faces": counts,
        "high_faces": high,
        "sliver_faces": sliver,
        "cone_count": cone_count,
        "cone_bad": cone_bad,
        "cone_wrap_bad": wrap_bad,
        "normal_mismatch": normal_mismatch,
        "roof_down": roof_down,
        "door_tilt": door_tilt,
        "window_tilt": window_tilt,
        "apse_faces": apse_faces,
        "apse_bad": apse_bad,
        "apse_min_x": round(apse_x[0], 4),
        "apse_max_x": round(apse_x[1], 4),
        "apse_min_y": round(apse_y[0], 4),
        "apse_max_y": round(apse_y[1], 4),
        "door_min_y": round(door_y[0], 4) if door_y[0] <= door_y[1] else 0.0,
        "door_max_y": round(door_y[1], 4) if door_y[0] <= door_y[1] else 0.0,
        "door_center_y": (round((door_y[0] + door_y[1]) * 0.5, 4)
                          if door_y[0] <= door_y[1] else 0.0),
        "crown_faces": crown_faces,
        "window_faces": window_faces,
        "window_openings": len(window_open),
        "window_min_z": (round(window_z[0], 4)
                         if window_faces else 0.0),
        "window_max_z": (round(window_z[1], 4)
                         if window_faces else 0.0),
        "window_gap": round(g.info.get("window_gap", 0.0), 4),
        "rose_y": (round((rose_y[0] + rose_y[1]) * 0.5, 4)
                   if rose_y[0] <= rose_y[1] else 0.0),
        "spire_faces": spire_faces,
        "spire_min_x": round(spire_x[0], 4) if spire_faces else 0.0,
        "spire_max_x": round(spire_x[1], 4) if spire_faces else 0.0,
        "spire_min_y": round(spire_y[0], 4) if spire_faces else 0.0,
        "spire_max_y": round(spire_y[1], 4) if spire_faces else 0.0,
        "threshold_faces": threshold_faces,
        "threshold_up": threshold_up,
        "tag_faces": tag_counts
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
    em = nt.nodes.new("ShaderNodeEmission")
    em.inputs["Color"].default_value = colour
    em.inputs["Strength"].default_value = 1.0
    nt.links.new(em.outputs["Emission"], out.inputs["Surface"])
    return mat


def build_object(sc, faces, tag):
    verts = []
    polys = []
    fids = []
    for fid, pts, _n in faces:
        base = len(verts)
        verts.extend([(p[0], p[1], p[2]) for p in pts])
        polys.append(list(range(base, base + len(pts))))
        fids.append(fid)
    me = bpy.data.meshes.new(tag)
    me.from_pydata(verts, [], polys)
    me.update()
    me.validate()
    ob = bpy.data.objects.new(tag, me)
    sc.collection.objects.link(ob)
    slot = {}
    for fid in sorted(set(fids)):
        slot[fid] = len(me.materials)
        me.materials.append(make_mat(fid))
    for poly, fid in zip(me.polygons, fids):
        poly.material_index = slot[fid]
    return ob


def remove_object(ob):
    me = ob.data
    bpy.data.objects.remove(ob, do_unlink=True)
    if me is not None:
        bpy.data.meshes.remove(me)


def fill_holes(ids, w, h):
    reach = bytearray(w * h)
    stack = []
    for x in range(w):
        stack.append(x)
        stack.append((h - 1) * w + x)
    for y in range(h):
        stack.append(y * w)
        stack.append(y * w + w - 1)
    while stack:
        i = stack.pop()
        if i < 0 or i >= w * h or reach[i] or ids[i]:
            continue
        reach[i] = 1
        x = i % w
        if x > 0:
            stack.append(i - 1)
        if x < w - 1:
            stack.append(i + 1)
        if i >= w:
            stack.append(i - w)
        if i < w * (h - 1):
            stack.append(i + w)
    out = bytearray(ids)
    seen = bytearray(w * h)
    for start in range(w * h):
        if out[start] or reach[start] or seen[start]:
            continue
        comp = []
        counts = {}
        stack = [start]
        seen[start] = 1
        while stack:
            i = stack.pop()
            comp.append(i)
            x = i % w
            for j in (i - 1, i + 1, i - w, i + w):
                if j < 0 or j >= w * h:
                    continue
                if abs((j % w) - x) > 1:
                    continue
                if out[j]:
                    counts[out[j]] = counts.get(out[j], 0) + 1
                elif not reach[j] and not seen[j]:
                    seen[j] = 1
                    stack.append(j)
        fid = max(counts, key=counts.get) if counts else 3
        for i in comp:
            out[i] = fid
    return out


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


def out_root():
    args = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
    if "--out" in args:
        return args[args.index("--out") + 1]
    return os.path.join(os.path.dirname(os.path.abspath(__file__)), "proj")


def only_names():
    args = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
    if "--only" not in args:
        return None
    return set(args[args.index("--only") + 1].split(","))


def main():
    root = out_root()
    only = only_names()
    os.makedirs(root, exist_ok=True)
    index = {
        "version": "v1-church-iso/3",
        "assets": list(ASSETS),
        "buildings": list(BUILDINGS),
        "parts": list(PARTS),
        "rotations": list(ROTS),
        "faces": {str(k): FACE_NAMES[k] for k in FACE_NAMES},
        "scale": SCALE
    }
    old = {}
    old_path = os.path.join(root, "index.json")
    if only is not None and os.path.exists(old_path):
        with open(old_path, "r", encoding="utf-8") as fh:
            old = json.load(fh)
    for name in ASSETS:
        if only is not None and name not in only:
            if name not in old:
                raise RuntimeError("missing existing index " + name)
            index[name] = old[name]
            continue
        index[name] = {}
        for deg in ROTS:
            g = build_geo(name, deg)
            frame = frame_for(g.faces)
            audit = audit_faces(g)
            audit.update(audit_visible(g, frame))
            sc, cam = reset_scene()
            ob = build_object(sc, g.faces, "%s_%d" % (name, deg))
            folder = os.path.join(root, name, str(deg))
            os.makedirs(folder, exist_ok=True)
            exr = os.path.join(folder, "render.exr")
            ids, bad_alpha, bad_id = render_ids(sc, cam, frame, exr)
            ids = fill_holes(ids, frame["w"], frame["h"])
            remove_object(ob)
            with open(os.path.join(folder, "raw.bin"), "wb") as fh:
                fh.write(bytes(ids))
            polys = {}
            depths = {}
            vdepths = {}
            normals = {}
            uvs = {}
            for (fid, verts, normal), (_rfid, raw) in zip(g.faces, g.raw):
                pts = []
                total = 0.0
                for u, v, d in verts:
                    pts.append([round(u - frame["u0"], 2),
                                round((frame["v0"] + frame["h"]) - v, 2)])
                    total += d
                polys.setdefault(str(fid), []).append(pts)
                depths.setdefault(str(fid), []).append(total / len(verts))
                vdepths.setdefault(str(fid), []).append(
                    [round(d, 2) for _u, _v, d in verts])
                normals.setdefault(str(fid), []).append(normal)
                uvs.setdefault(str(fid), []).append(
                    surface_uv(fid, raw, normal))
            meta = {
                "rotation": deg,
                "size": [frame["w"], frame["h"]],
                "u0": frame["u0"],
                "v0": frame["v0"],
                "faces": {str(k): FACE_NAMES[k] for k in FACE_NAMES},
                "bad_alpha_px": bad_alpha,
                "bad_id_px": bad_id,
                "scale": SCALE,
                "audit": audit,
                "spec": SPECS[name],
                "faces_px": polys,
                "faces_depth": depths,
                "faces_vdepth": vdepths,
                "faces_normal": normals,
                "faces_uv": uvs
            }
            with open(os.path.join(folder, "meta.json"), "w",
                      encoding="utf-8") as fh:
                json.dump(meta, fh, indent=2, sort_keys=True)
            index[name][str(deg)] = meta
            print("VIEW", name, deg, "size", frame["w"], frame["h"],
                  "bad", bad_alpha, bad_id, "top", audit["top"],
                  "norm", audit["normal_mismatch"],
                  "back", audit["visible_backface"],
                  "apse", audit["apse_faces"], audit["apse_bad"],
                  "floor", audit["floor_visible"], audit["threshold_up"])
    with open(os.path.join(root, "index.json"), "w", encoding="utf-8") as fh:
        json.dump(index, fh, indent=2, sort_keys=True)
    print("CHURCH_ISO_OK", root)


if __name__ == "__main__":
    main()

