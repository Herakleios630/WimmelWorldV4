"""Shared Blender blockout helpers for V4 asset kits.

Normals are always derived from a local interior reference point; the
helper flips faces that point inward. No comments in generated assets.
"""

import math
import struct
import json
import base64


def _sub(a, b):
    return (a[0] - b[0], a[1] - b[1], a[2] - b[2])


def _cross(a, b):
    return (a[1] * b[2] - a[2] * b[1],
            a[2] * b[0] - a[0] * b[2],
            a[0] * b[1] - a[1] * b[0])


def _dot(a, b):
    return a[0] * b[0] + a[1] * b[1] + a[2] * b[2]


def _norm(a):
    l = math.sqrt(_dot(a, a)) or 1.0
    return (a[0] / l, a[1] / l, a[2] / l)


def _centroid(pts):
    n = float(len(pts))
    return (sum(p[0] for p in pts) / n,
            sum(p[1] for p in pts) / n,
            sum(p[2] for p in pts) / n)


class Builder:
    def __init__(self, interior):
        self.interior = interior
        self.faces = []

    def face(self, pts, fid, ref=None):
        ref = ref or self.interior
        n = _norm(_cross(_sub(pts[1], pts[0]), _sub(pts[2], pts[0])))
        c = _centroid(pts)
        if _dot(n, _sub(c, ref)) < 0:
            n = (-n[0], -n[1], -n[2])
            pts = list(reversed(pts))
        self.faces.append({'pts': pts, 'fid': fid, 'normal': n})
        return n

    def box(self, x0, y0, z0, x1, y1, z1, fids, ref=None):
        ref = ref or ((x0 + x1) * 0.5, (y0 + y1) * 0.5, (z0 + z1) * 0.5)
        f = fids if isinstance(fids, dict) else {k: fids for k in
                                                 ('s', 'n', 'e', 'w', 'top', 'bottom')}
        self.face([(x0, y0, z0), (x1, y0, z0), (x1, y1, z0), (x0, y1, z0)],
                  f['bottom'], ref)
        self.face([(x0, y0, z1), (x1, y0, z1), (x1, y1, z1), (x0, y1, z1)],
                  f['top'], ref)
        self.face([(x0, y0, z0), (x1, y0, z0), (x1, y0, z1), (x0, y0, z1)],
                  f['s'], ref)
        self.face([(x0, y1, z0), (x1, y1, z0), (x1, y1, z1), (x0, y1, z1)],
                  f['n'], ref)
        self.face([(x0, y0, z0), (x0, y1, z0), (x0, y1, z1), (x0, y0, z1)],
                  f['w'], ref)
        self.face([(x1, y0, z0), (x1, y1, z0), (x1, y1, z1), (x1, y0, z1)],
                  f['e'], ref)

    def gable(self, x0, y0, z0, x1, y1, z1, fid, ref=None):
        ref = ref or ((x0 + x1) * 0.5, (y0 + y1) * 0.5, z0)
        self.face([(x0, y0, z0), (x1, y0, z0), (x1, y1, z0), (x0, y1, z0)],
                  fid, ref)

    def roof(self, x0, y0, z0, x1, y1, rise, axis, fid, ref=None):
        ref = ref or ((x0 + x1) * 0.5, (y0 + y1) * 0.5, z0 - 1.0)
        if axis == 'x':
            a = (x0, y0, z0); b = (x1, y0, z0)
            c = (x1, (y0 + y1) * 0.5, z0 + rise); d = (x0, (y0 + y1) * 0.5, z0 + rise)
            self.face([a, b, c, d], fid, ref)
            e = (x0, y1, z0); f2 = (x1, y1, z0)
            self.face([e, f2, c, d], fid, ref)
        else:
            a = (x0, y0, z0); b = (x0, y1, z0)
            c = ((x0 + x1) * 0.5, y1, z0 + rise); d = ((x0 + x1) * 0.5, y0, z0 + rise)
            self.face([a, b, c, d], fid, ref)
            e = (x1, y0, z0); f2 = (x1, y1, z0)
            self.face([e, f2, c, d], fid, ref)

    def cylinder(self, cx, cy, z0, z1, r, fid, seg=12, ref=None):
        ref = ref or (cx, cy, (z0 + z1) * 0.5)
        for i in range(seg):
            a0 = 2 * math.pi * i / seg
            a1 = 2 * math.pi * (i + 1) / seg
            p0 = (cx + r * math.cos(a0), cy + r * math.sin(a0), z0)
            p1 = (cx + r * math.cos(a1), cy + r * math.sin(a1), z0)
            p2 = (p1[0], p1[1], z1)
            p3 = (p0[0], p0[1], z1)
            self.face([p0, p1, p2, p3], fid, ref)

    def cone(self, cx, cy, z0, z1, r, fid, seg=12, ref=None):
        ref = ref or (cx, cy, z0)
        apex = (cx, cy, z1)
        for i in range(seg):
            a0 = 2 * math.pi * i / seg
            a1 = 2 * math.pi * (i + 1) / seg
            p0 = (cx + r * math.cos(a0), cy + r * math.sin(a0), z0)
            p1 = (cx + r * math.cos(a1), cy + r * math.sin(a1), z0)
            self.face([p0, p1, apex], fid, ref)


def rotate(pts, rot, cx=0.0, cy=0.0):
    a = math.radians(rot)
    ca, sa = math.cos(a), math.sin(a)
    out = []
    for p in pts:
        x = p[0] - cx
        y = p[1] - cy
        out.append((cx + x * ca - y * sa, cy + x * sa + y * ca, p[2]))
    return out


def mesh_faces(builder, rot, cx=0.0, cy=0.0):
    return [{'pts': rotate(f['pts'], rot, cx, cy),
             'fid': f['fid'],
             'normal': rotate([f['normal']], rot, 0.0, 0.0)[0]}
            for f in builder.faces]


def encode_raw(data):
    return base64.b64encode(bytes(data)).decode('ascii')


def meta_hash(obj):
    import hashlib
    return hashlib.sha1(json.dumps(obj, sort_keys=True,
                                   separators=(',', ':')).encode()).hexdigest()[:8]
