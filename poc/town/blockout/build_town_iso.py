import bpy
import json
import math
import os
import sys

MARGIN = 14
STOREY = 2.4
ROTS = (0, 90, 180, 270)
PLATE_PAD = 0.5
OVERHANG = 0.28
EAVE_DROP = -0.10
EAVE_THICK = 0.26
BARGE_H = 0.14
VERT_SCALE = 9.0
WALL_SCALE = math.hypot(16.0, 8.0)
DOOR_W_M = 1.2
DOOR_H_M = 2.2
FACE_NAMES = {
    1: "wood", 2: "timber", 3: "stone", 4: "metal", 20: "ground",
    21: "arcade", 22: "recess", 37: "door", 40: "gate", 41: "hay",
    43: "roof", 45: "clock", 46: "sign", 47: "glass", 48: "cloth",
    49: "water", 50: "wheel", 51: "stone_trim", 52: "stair",
}
SIDES = ("south", "north", "east", "west")
BUILD_IDS = (1, 2, 3, 4, 21, 22, 37, 40, 41, 43, 45, 46, 47, 48,
             49, 50, 51, 52)


def B(name, x0, x1, y0, y1, z1, **kw):
    b = {"name": name, "x0": x0, "x1": x1, "y0": y0, "y1": y1,
         "z0": 0.0, "z1": z1, "style": "stone", "base": 0.0,
         "roof": "gable_y", "pitch": 50.0, "overhang": OVERHANG,
         "sides": SIDES}
    b.update(kw)
    return b


def D(block, side, x, w, h, z=0.05, y=None, fid=37, role="door"):
    return {"block": block, "side": side, "x": x, "w": w, "h": h,
            "z": z, "y": y, "fid": fid, "role": role}


def S(side, x, z, y=None, w=0.95, h=0.75, out=0.58, role="sign"):
    return {"side": side, "x": x, "z": z, "y": y, "w": w, "h": h,
            "out": out, "role": role}


ASSETS = {}
ASSETS["town_hall"] = {
    "kind": "town_hall", "footprint": (8, 10), "storeys": 3,
    "blocks": [
        B("hall", 0.0, 8.0, 0.0, 10.0, 7.0, style="stone", pitch=50.0),
        B("tower", 2.9, 5.1, 0.4, 2.8, 15.0, style="stone",
          roof="pyramid", pitch=55.0, overhang=0.18),
    ],
    "arcade": {"block": "hall", "side": "south", "z0": 0.0, "z1": 2.6,
               "bays": 3, "pier_id": 3, "pier_w": 0.42,
               "lintel_id": 3, "recess": 0.24},
    "doors": [D("hall", "south", 4.0, 1.3, 2.1, 0.05, y=9.74)],
    "signs": [S("south", 6.4, 3.4)],
    "clocks": [{"block": "tower", "z": 13.4, "size": 1.0,
                "sides": ("south", "north", "east", "west")}],
}
ASSETS["guildhall"] = {
    "kind": "guildhall", "footprint": (6, 8), "storeys": 2,
    "blocks": [B("hall", 0.0, 6.0, 0.0, 8.0, 6.6, style="timber",
                 base=1.1, pitch=52.0)],
    "doors": [D("hall", "south", 3.0, 1.2, 2.2)],
    "signs": [S("south", 4.65, 3.6)],
}
ASSETS["market_hall"] = {
    "kind": "market_hall", "footprint": (8, 12), "storeys": 2,
    "blocks": [B("hall", 0.0, 8.0, 0.0, 12.0, 7.4, style="timber",
                 base=0.7, pitch=47.0)],
    "arcade": {"block": "hall", "side": "south", "z0": 0.7, "z1": 3.0,
               "bays": 4, "pier_id": 1, "pier_w": 0.30,
               "lintel_id": 1, "recess": 0.26},
    "doors": [D("hall", "south", 4.0, 1.5, 2.2, 0.75, y=11.76)],
    "signs": [S("south", 6.75, 3.5)],
    "awnings": [{"x0": 0.8, "x1": 7.2, "y": 12.45, "z": 3.15}],
}
ASSETS["inn"] = {
    "kind": "inn", "footprint": (6, 8), "storeys": 2,
    "blocks": [
        B("house", 0.0, 4.4, 0.0, 8.0, 6.2, style="timber",
          base=1.0, pitch=52.0),
        B("stable", 4.4, 6.0, 4.4, 8.0, 2.5, style="wood",
          roof="lean_x", pitch=30.0, sides=("north", "east", "west"),
          overhang=0.20),
    ],
    "doors": [D("house", "south", 2.0, 1.2, 2.2)],
    "signs": [S("south", 3.55, 3.7)],
    "stable": {"x0": 4.5, "x1": 5.9, "y": 7.9, "z1": 2.5,
               "posts": (4.55, 5.2, 5.85),
               "hay": [4.62, 5.55, 7.15, 7.72, 0.12, 0.90]},
}
ASSETS["hospital"] = {
    "kind": "hospital", "footprint": (8, 12), "storeys": 3,
    "blocks": [
        B("hall", 0.0, 6.4, 0.0, 12.0, 7.0, style="stone", pitch=50.0),
        B("chapel", 6.4, 8.0, 3.8, 9.2, 4.4, style="stone",
          pitch=60.0, overhang=0.20),
    ],
    "doors": [
        D("hall", "south", 3.2, 1.3, 2.3),
        D("chapel", "south", 7.2, 1.05, 2.0),
    ],
    "signs": [S("south", 5.0, 3.3)],
    "cross": {"block": "chapel"},
}
ASSETS["bathhouse"] = {
    "kind": "bathhouse", "footprint": (5, 7), "storeys": 2,
    "blocks": [B("hall", 0.0, 5.0, 0.0, 7.0, 4.6, style="stone",
                 pitch=54.0)],
    "doors": [D("hall", "south", 2.5, 1.1, 2.1)],
    "signs": [S("south", 3.8, 2.9)],
    "vent": {"x0": 2.22, "x1": 2.66, "y0": 1.5, "y1": 1.9,
             "z0": 7.95, "z1": 8.95},
}
ASSETS["granary"] = {
    "kind": "granary", "footprint": (6, 8), "storeys": 2,
    "blocks": [B("store", 0.25, 5.75, 0.9, 7.1, 4.6, style="timber",
                 z0=1.1, pitch=50.0)],
    "doors": [D("store", "south", 3.0, 1.2, 2.2, z=1.2)],
    "signs": [S("south", 4.7, 3.55)],
    "raised": {"piers": [(0.45, 1.1), (5.55, 1.1), (0.45, 6.9),
                         (5.55, 6.9)], "z": 1.1,
               "stairs": [2.15, 3.75, 7.15, 8.0, 0.0, 1.25]},
}
ASSETS["warehouse"] = {
    "kind": "warehouse", "footprint": (8, 12), "storeys": 3,
    "blocks": [B("hall", 0.0, 8.0, 0.0, 12.0, 7.8, style="timber",
                 base=1.5, pitch=46.0)],
    "doors": [D("hall", "east", 6.0, 1.2, 2.2)],
    "gates": [D("hall", "south", 4.0, 3.6, 3.6, 0.05, fid=40,
                role="gate")],
    "signs": [S("south", 6.85, 3.2)],
    "hoist": {"x": 3.4, "y": 12.15, "z": 7.1},
}
ASSETS["watermill"] = {
    "kind": "watermill", "footprint": (4, 6), "storeys": 2,
    "blocks": [B("mill", 0.0, 4.0, 0.0, 6.0, 5.0, style="timber",
                 base=0.8, pitch=52.0)],
    "doors": [D("mill", "south", 2.0, 1.15, 2.1)],
    "signs": [S("south", 3.15, 2.85)],
    "wheel": {"axis": "x", "x": 4.16, "y": 3.0, "z": 1.75,
              "r": 1.75, "t": 0.26, "segs": 16, "spokes": 8,
              "paddles": 16, "rim": 0.74},
    "race": {"pit": [3.78, 4.50, 0.90, 5.10, 0.18],
             "water": [3.84, 4.44, 1.00, 5.00, 0.08],
             "flume": [3.72, 4.42, 2.45, 3.55, 3.36, 3.54],
             "bearing": [3.78, 4.10, 2.80, 3.20, 1.60, 1.90]},
}
ASSETS["windmill"] = {
    "kind": "windmill", "footprint": (4, 4), "storeys": 3,
    "variety": "post",
    "blocks": [B("buck", 0.30, 3.70, 0.40, 3.60, 5.70, z0=2.50,
                 style="wood", base=0.0, pitch=38.0, overhang=0.18)],
    "doors": [D("buck", "south", 2.0, 1.0, 1.75, z=2.55)],
    "signs": [S("south", 2.96, 3.66, w=0.78, h=0.58)],
    "trestle": {"cx": 2.0, "cy": 2.0, "z": 2.55,
                "feet": [(0.85, 0.85), (3.15, 0.85), (0.85, 3.15),
                         (3.15, 3.15)],
                "tail": [2.0, 0.80, 2.45, 2.0, 0.30, 0.30],
                "ladder": [1.15, 0.38, 0.95, 0.0, 2.50]},
    "sails": {"x": 2.0, "y": 4.45, "z": 5.55, "r": 2.40,
              "kind": "lattice", "yaw": 0.0, "width": 0.22, "orders": 4,
              "shaft": [2.0, 2.0, 5.55, 2.0, 4.45, 5.55]},
    "cap": {"type": "post", "z": 5.70, "rise": 1.57, "overhang": 0.18},
}
ASSETS["windmill_tower"] = {
    "kind": "windmill", "footprint": (4, 4), "storeys": 3,
    "variety": "tower",
    "blocks": [B("tower", 0.40, 3.60, 0.40, 3.60, 3.71, style="stone",
                 roof="none")],
    "doors": [D("tower", "east", 2.0, 1.1, 1.90, z=0.0)],
    "signs": [S("east", 2.92, 3.15, w=0.78, h=0.58)],
    "sails": {"x": 3.51, "y": 3.51, "z": 4.05, "r": 3.90,
              "kind": "lattice", "yaw": 45.0, "width": 0.20, "orders": 4,
              "shaft": [2.00, 2.00, 4.05, 3.51, 3.51, 4.05]},
    "cap": {"type": "tower", "z": 3.71, "half": 1.44, "eave": 1.58,
            "rise": 1.24},
    "stage": {"z": 2.23, "r_in": 1.38, "r_out": 1.74, "rail_h": 0.55},
    "round": {"r0": 1.60, "r1": 1.24},
    "fantail": {"x": 0.55, "y": 0.55, "z": 4.18, "r": 0.52, "yaw": 45.0},
    "plinth": [0.22, 3.78, 0.22, 3.78, 0.00, 0.16],
}
ASSETS["windmill_smock"] = {
    "kind": "windmill", "footprint": (6, 6), "storeys": 3,
    "variety": "smock",
    "blocks": [B("smock", 0.55, 5.45, 0.55, 5.45, 7.40,
                 style="wood", base=0.0, roof="none")],
    "doors": [D("smock", "south", 3.0, 1.15, 2.00, z=0.05, y=5.46)],
    "signs": [S("south", 4.20, 3.10, y=5.86, w=0.78, h=0.58)],
    "mill": {"type": "smock", "cx": 3.0, "cy": 3.0,
             "base": {"x0": 0.55, "x1": 5.45, "y0": 0.55, "y1": 5.45,
                      "z0": 0.0, "z1": 2.20},
             "body": {"x0": 0.60, "x1": 5.40, "y0": 0.60, "y1": 5.40,
                      "tx0": 1.30, "tx1": 4.70, "ty0": 1.30, "ty1": 4.70,
                      "c0": 0.35, "c1": 0.30, "z0": 2.20, "z1": 7.40},
             "gallery": {"z": 3.55, "r_in": 2.16, "r_out": 2.96,
                         "rail_h": 0.90},
             "cap": {"z": 7.40, "half": 1.60, "eave": 1.82,
                     "rise": 1.50}},
    "sails": {"x": 5.34, "y": 5.34, "z": 7.90, "r": 3.50,
              "kind": "lattice", "yaw": 45.0, "width": 0.20, "orders": 4,
              "shaft": [3.00, 3.00, 7.90, 5.34, 5.34, 7.90]},
    "fantail": {"x": 1.05, "y": 1.05, "z": 7.75, "r": 0.56, "yaw": 45.0},
}
ASSETS = {k: ASSETS[k] for k in (
    "town_hall", "guildhall", "market_hall", "inn", "hospital",
    "bathhouse", "granary", "warehouse", "watermill", "windmill",
    "windmill_tower", "windmill_smock")}


def out_root():
    args = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
    if "--out" in args:
        return os.path.abspath(args[args.index("--") + 1])
    return os.path.join(os.path.dirname(os.path.abspath(__file__)),
                        "proj", "town_iso")


def pick_assets():
    args = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
    picked = []
    for i, arg in enumerate(args):
        if arg != "--asset" or i + 1 >= len(args):
            continue
        value = args[i + 1].lower()
        if value not in ASSETS:
            raise ValueError("unknown asset " + value)
        if value not in picked:
            picked.append(value)
    return picked or list(ASSETS.keys())


def project(x, y, z):
    return ((x - y) * 16.0, -(x + y) * 8.0 + 9.0 * z, x + y + z)


def rotate(x, y, deg, w, d):
    cx, cy = w * 0.5, d * 0.5
    if deg == 0:
        return x, y
    if deg == 90:
        return cx - (y - cy), cy + (x - cx)
    if deg == 180:
        return 2.0 * cx - x, 2.0 * cy - y
    if deg == 270:
        return cx + (y - cy), cy - (x - cx)
    raise ValueError(deg)


def block_span(b):
    if b["roof"] in ("gable_y", "pyramid"):
        return b["x1"] - b["x0"]
    if b["roof"] == "gable_x":
        return b["y1"] - b["y0"]
    return b["y1"] - b["y0"]


def block_rise(b):
    if b["roof"] == "none":
        return 0.0
    if b["roof"] == "lean_x":
        return 0.85
    span = block_span(b)
    run = span * 0.5 + b["overhang"]
    return run * math.tan(math.radians(b["pitch"])) - EAVE_DROP


def block_ridge(b):
    return b["z1"] + block_rise(b)


def gable_z0(span, z1, rise, overhang):
    zw = z1 - EAVE_DROP
    zr = z1 + rise
    return zw + (overhang / (span * 0.5 + overhang)) * (zr - zw)


def block_meta(b):
    span = block_span(b)
    rise = block_rise(b)
    return {
        "name": b["name"], "bbox": [b["x0"], b["y0"], b["x1"], b["y1"]],
        "z0": b["z0"], "z1": b["z1"], "style": b["style"],
        "roof": b["roof"], "pitch": b["pitch"], "rise": rise,
        "ridge": block_ridge(b), "span": span,
        "gable_z0": gable_z0(span, b["z1"], rise, b["overhang"])
        if b["roof"] in ("gable_x", "gable_y") else None,
    }


def asset_meta(asset):
    a = ASSETS[asset]
    w, d = a["footprint"]
    blocks = a["blocks"]
    eave = max(b["z1"] for b in blocks)
    ridge = max(block_ridge(b) for b in blocks)
    cap = a.get("cap") or (a.get("mill") or {}).get("cap")
    if cap:
        ridge = max(ridge, cap["z"] + cap["rise"])
    return {
        "key": asset, "kind": a["kind"], "footprint": [w, d],
        "storeys": a["storeys"], "storey_height": STOREY,
        "eave": eave, "height": eave, "ridge": ridge,
        "rise": ridge - eave, "eave_top": eave - EAVE_DROP,
        "barge": BARGE_H, "wall_scale": WALL_SCALE,
        "vert_scale": VERT_SCALE, "variety": a.get("variety"),
        "blocks": [block_meta(b) for b in blocks],
        "arcade": a.get("arcade"), "raised": a.get("raised"),
        "stable": a.get("stable"), "wheel": a.get("wheel"),
        "sails": a.get("sails"), "cross": a.get("cross"),
        "hoist": a.get("hoist"), "vent": a.get("vent"),
        "race": a.get("race"), "mill": a.get("mill"),
        "cap": a.get("cap"), "fantail": a.get("fantail"),
        "stage": a.get("stage"), "round": a.get("round"),
        "trestle": a.get("trestle"),
        "doors": a.get("doors", []), "gates": a.get("gates", []),
        "signs": a.get("signs", []), "clocks": a.get("clocks", []),
        "window_m": [round(12.0 / WALL_SCALE, 3),
                     round(8.0 / VERT_SCALE, 3)],
        "features": {
            "doors": len(a.get("doors", [])) + len(a.get("gates", [])),
            "signs": len(a.get("signs", [])),
            "clocks": sum(len(c["sides"]) for c in a.get("clocks", [])),
            "arcade": 1 if a.get("arcade") else 0,
            "stable": 1 if a.get("stable") else 0,
            "wheel": 1 if a.get("wheel") else 0,
            "sails": 1 if a.get("sails") else 0,
            "race": 1 if a.get("race") else 0,
            "mill": 1 if a.get("mill") else 0,
            "fantail": 1 if a.get("fantail") else 0,
        },
    }


def block_named(blocks, name):
    return next(b for b in blocks if b["name"] == name)


def faces_for(asset, deg):
    a = ASSETS[asset]
    W, D = a["footprint"]
    blocks = a["blocks"]
    faces = []

    def q(x, y, z):
        xr, yr = rotate(x, y, deg, W, D)
        return (xr, yr, z)

    def rv(nx, ny):
        if deg == 0:
            return (nx, ny)
        if deg == 90:
            return (-ny, nx)
        if deg == 180:
            return (-nx, -ny)
        return (ny, -nx)

    def p(x, y, z):
        xr, yr, zr = q(x, y, z)
        return project(xr, yr, zr)

    def quad(fid, pts, role, ref=None, vn=None):
        use_ref = ref if ref is not None else (W * 0.5, D * 0.5, 3.0)
        proj = [p(*pt) for pt in pts]
        if vn is not None:
            vn = [(rv(n[0], n[1])[0], rv(n[0], n[1])[1], n[2]) for n in vn]
        if fid == 20:
            faces.append((fid, proj, [0.0, 0.0, 1.0], role, vn))
            return
        aa, bb, cc = q(*pts[0]), q(*pts[1]), q(*pts[2])
        ux, uy, uz = bb[0] - aa[0], bb[1] - aa[1], bb[2] - aa[2]
        vx, vy, vz = cc[0] - aa[0], cc[1] - aa[1], cc[2] - aa[2]
        nx = uy * vz - uz * vy
        ny = uz * vx - ux * vz
        nz = ux * vy - uy * vx
        ln = math.sqrt(nx * nx + ny * ny + nz * nz) or 1.0
        nx, ny, nz = nx / ln, ny / ln, nz / ln
        cx = cy = cz = 0.0
        for pt in pts:
            cq = q(*pt)
            cx += cq[0]
            cy += cq[1]
            cz += cq[2]
        n = float(len(pts))
        rx, ry, rz = q(*use_ref)
        ox = cx / n - rx
        oy = cy / n - ry
        oz = cz / n - rz
        if nx * ox + ny * oy + nz * oz < 0:
            nx, ny, nz = -nx, -ny, -nz
        faces.append((fid, proj, [nx, ny, nz], role, vn))

    def tri(fid, pts, role, ref=None, vn=None):
        quad(fid, pts, role, ref, vn)

    def box(fid, x0, x1, y0, y1, z0, z1, role, ref=None):
        use_ref = ref if ref is not None else (
            (x0 + x1) * 0.5, (y0 + y1) * 0.5, (z0 + z1) * 0.5)
        quad(fid, [(x0, y0, z0), (x1, y0, z0), (x1, y1, z0),
                   (x0, y1, z0)], role, use_ref)
        quad(fid, [(x0, y0, z1), (x1, y0, z1), (x1, y1, z1),
                   (x0, y1, z1)], role, use_ref)
        quad(fid, [(x0, y0, z0), (x1, y0, z0), (x1, y0, z1),
                   (x0, y0, z1)], role, use_ref)
        quad(fid, [(x1, y1, z0), (x0, y1, z0), (x0, y1, z1),
                   (x1, y1, z1)], role, use_ref)
        quad(fid, [(x1, y0, z0), (x1, y1, z0), (x1, y1, z1),
                   (x1, y0, z1)], role, use_ref)
        quad(fid, [(x0, y1, z0), (x0, y0, z0), (x0, y0, z1),
                   (x0, y1, z1)], role, use_ref)

    def wall_id(b, level):
        if level == "lo":
            return 3 if b["style"] != "wood" else 1
        if b["style"] == "stone":
            return 3
        if b["style"] == "wood":
            return 1
        return 2

    def wall_quad(b, side, fid, z0, z1, level):
        x0, x1, y0, y1 = b["x0"], b["x1"], b["y0"], b["y1"]
        role = "wall_%s_%s_%s" % (b["name"], side, level)
        ref = ((x0 + x1) * 0.5, (y0 + y1) * 0.5, (z0 + z1) * 0.5)
        if side == "south":
            quad(fid, [(x0, y1, z0), (x1, y1, z0), (x1, y1, z1),
                       (x0, y1, z1)], role, ref)
        elif side == "north":
            quad(fid, [(x0, y0, z0), (x1, y0, z0), (x1, y0, z1),
                       (x0, y0, z1)], role, ref)
        elif side == "east":
            quad(fid, [(x1, y0, z0), (x1, y1, z0), (x1, y1, z1),
                       (x1, y0, z1)], role, ref)
        else:
            quad(fid, [(x0, y1, z0), (x0, y0, z0), (x0, y0, z1),
                       (x0, y1, z1)], role, ref)

    def add_walls(b):
        arc = a.get("arcade")
        skip = None
        if arc and arc["block"] == b["name"]:
            skip = (arc["z0"], arc["z1"])
        for side in b["sides"]:
            zlo = b["z0"]
            zhi = b["z1"]
            if skip and side == "south":
                if zlo < skip[0] - 0.001:
                    wall_quad(b, side, wall_id(b, "lo"), zlo, skip[0], "lo")
                if zhi > skip[1] + 0.001:
                    wall_quad(b, side, wall_id(b, "up"), skip[1], zhi, "up")
                continue
            if b["style"] == "stone":
                wall_quad(b, side, 3, zlo, zhi, "up")
                continue
            base = b["base"] if b["base"] > 0 else zlo
            if base > zlo + 0.001:
                wall_quad(b, side, wall_id(b, "lo"), zlo, base, "lo")
            if zhi > base + 0.001:
                wall_quad(b, side, wall_id(b, "up"), base, zhi, "up")

    def add_gable(b, side):
        x0, x1, y0, y1 = b["x0"], b["x1"], b["y0"], b["y1"]
        z1 = b["z1"]
        rise = block_rise(b)
        zr = z1 + rise
        fid = wall_id(b, "up")
        if b["roof"] == "gable_y":
            span = x1 - x0
            z0 = gable_z0(span, z1, rise, b["overhang"])
            gy = y1 if side == "south" else y0
            ref = ((x0 + x1) * 0.5, (y0 + y1) * 0.5, z1)
            if z0 > z1 + 0.005:
                quad(fid, [(x0, gy, z1), (x1, gy, z1),
                           (x1, gy, z0), (x0, gy, z0)],
                     "gable_%s_%s_base" % (b["name"], side), ref)
            tri(fid, [(x0, gy, z0), (x1, gy, z0),
                      ((x0 + x1) * 0.5, gy, zr)],
                "gable_%s_%s" % (b["name"], side), ref)
        elif b["roof"] == "gable_x":
            span = y1 - y0
            z0 = gable_z0(span, z1, rise, b["overhang"])
            gx = x1 if side == "east" else x0
            ref = ((x0 + x1) * 0.5, (y0 + y1) * 0.5, z1)
            if z0 > z1 + 0.005:
                quad(fid, [(gx, y0, z1), (gx, y1, z1),
                           (gx, y1, z0), (gx, y0, z0)],
                     "gable_%s_%s_base" % (b["name"], side), ref)
            tri(fid, [(gx, y0, z0), (gx, y1, z0),
                      (gx, (y0 + y1) * 0.5, zr)],
                "gable_%s_%s" % (b["name"], side), ref)

    def add_roof(b):
        x0, x1, y0, y1 = b["x0"], b["x1"], b["y0"], b["y1"]
        o = b["overhang"]
        z1 = b["z1"]
        zw = z1 - EAVE_DROP
        rise = block_rise(b)
        zr = z1 + rise
        ref = ((x0 + x1) * 0.5, (y0 + y1) * 0.5, z1)
        if b["roof"] == "gable_y":
            xc = (x0 + x1) * 0.5
            quad(43, [(x0 - o, y0 - o, zw), (x0 - o, y1 + o, zw),
                      (xc, y1 + o, zr), (xc, y0 - o, zr)],
                 "roof_%s_west" % b["name"], ref)
            quad(43, [(x1 + o, y0 - o, zw), (x1 + o, y1 + o, zw),
                      (xc, y1 + o, zr), (xc, y0 - o, zr)],
                 "roof_%s_east" % b["name"], ref)
            quad(43, [(x0 - o, y0 - o, zw - EAVE_THICK),
                      (x0 - o, y1 + o, zw - EAVE_THICK),
                      (x0 - o, y1 + o, zw), (x0 - o, y0 - o, zw)],
                 "eave_%s_west" % b["name"], ref)
            quad(43, [(x1 + o, y0 - o, zw - EAVE_THICK),
                      (x1 + o, y1 + o, zw - EAVE_THICK),
                      (x1 + o, y1 + o, zw), (x1 + o, y0 - o, zw)],
                 "eave_%s_east" % b["name"], ref)
            box(43, xc - 0.07, xc + 0.07, y0 - o, y1 + o,
                zr, zr + 0.08, "ridge_%s" % b["name"], ref)
            add_gable(b, "south")
            add_gable(b, "north")
        elif b["roof"] == "gable_x":
            yc = (y0 + y1) * 0.5
            quad(43, [(x0 - o, y0 - o, zw), (x1 + o, y0 - o, zw),
                      (x1 + o, yc, zr), (x0 - o, yc, zr)],
                 "roof_%s_north" % b["name"], ref)
            quad(43, [(x0 - o, y1 + o, zw), (x1 + o, y1 + o, zw),
                      (x1 + o, yc, zr), (x0 - o, yc, zr)],
                 "roof_%s_south" % b["name"], ref)
            quad(43, [(x0 - o, y0 - o, zw - EAVE_THICK),
                      (x1 + o, y0 - o, zw - EAVE_THICK),
                      (x1 + o, y0 - o, zw), (x0 - o, y0 - o, zw)],
                 "eave_%s_north" % b["name"], ref)
            quad(43, [(x0 - o, y1 + o, zw - EAVE_THICK),
                      (x1 + o, y1 + o, zw - EAVE_THICK),
                      (x1 + o, y1 + o, zw), (x0 - o, y1 + o, zw)],
                 "eave_%s_south" % b["name"], ref)
            box(43, x0 - o, x1 + o, yc - 0.07, yc + 0.07,
                zr, zr + 0.08, "ridge_%s" % b["name"], ref)
            add_gable(b, "east")
            add_gable(b, "west")
        elif b["roof"] == "pyramid":
            xc, yc = (x0 + x1) * 0.5, (y0 + y1) * 0.5
            ax0, ax1 = x0 - o, x1 + o
            ay0, ay1 = y0 - o, y1 + o
            quad(43, [(ax0, ay1, zw), (ax1, ay1, zw),
                      (xc, yc, zr)], "roof_%s_south" % b["name"], ref)
            quad(43, [(ax1, ay0, zw), (ax0, ay0, zw),
                      (xc, yc, zr)], "roof_%s_north" % b["name"], ref)
            quad(43, [(ax0, ay0, zw), (ax0, ay1, zw),
                      (xc, yc, zr)], "roof_%s_west" % b["name"], ref)
            quad(43, [(ax1, ay1, zw), (ax1, ay0, zw),
                      (xc, yc, zr)], "roof_%s_east" % b["name"], ref)
        elif b["roof"] == "lean_x":
            high = z1 + 0.90
            low = z1 + 0.10
            quad(43, [(x0 - 0.10, y0 - o, high), (x1 + o, y0 - o, low),
                      (x1 + o, y1 + o, low), (x0 - 0.10, y1 + o, high)],
                 "lean_%s" % b["name"], ref)
            quad(43, [(x1 + o, y0 - o, low - EAVE_THICK),
                      (x1 + o, y1 + o, low - EAVE_THICK),
                      (x1 + o, y1 + o, low), (x1 + o, y0 - o, low)],
                 "lean_eave_%s" % b["name"], ref)
            fid = wall_id(b, "up")
            for side, gy in (("south", y1), ("north", y0)):
                quad(fid, [(x0, gy, z1), (x1, gy, z1),
                           (x1, gy, low), (x0, gy, high)],
                     "lean_gable_%s_%s" % (b["name"], side), ref)

    def add_arcade(b, arc):
        x0, x1, y0, y1 = b["x0"], b["x1"], b["y0"], b["y1"]
        z0, z1 = arc["z0"], arc["z1"]
        y = y1 - arc["recess"]
        ref = ((x0 + x1) * 0.5, y1 - 1.0, (z0 + z1) * 0.5)
        quad(21, [(x0, y, z0), (x1, y, z0), (x1, y, z1), (x0, y, z1)],
             "arcade_%s" % b["name"], ref)
        n = arc["bays"]
        pw = arc["pier_w"]
        for i in range(n + 1):
            x = x0 + (x1 - x0) * i / float(n)
            box(arc["pier_id"], x - pw * 0.5, x + pw * 0.5,
                y1 - 0.20, y1, z0, z1, "arcade_pier", ref)
        box(arc["lintel_id"], x0, x1, y1 - 0.20, y1, z1,
            min(b["z1"], z1 + 0.32), "arcade_lintel", ref)
        if z0 > b["z0"] + 0.001:
            box(3, x0, x1, y1 - 0.20, y1, b["z0"], z0,
                "arcade_base", ref)

    def add_door(spec):
        b = block_named(blocks, spec["block"])
        side = spec["side"]
        fid = spec["fid"]
        z0 = spec["z"]
        z1 = z0 + spec["h"]
        w = spec["w"]
        role = spec["role"]
        ref = ((b["x0"] + b["x1"]) * 0.5, (b["y0"] + b["y1"]) * 0.5,
               (z0 + z1) * 0.5)
        if side in ("south", "north"):
            x = spec["x"]
            y = spec["y"]
            if y is None:
                y = b["y1"] + 0.02 if side == "south" else b["y0"] - 0.04
            thick = 0.04 if side == "south" else -0.04
            box(fid, x - w * 0.5, x + w * 0.5, y, y + thick, z0, z1,
                role, ref)
        else:
            y = spec["x"]
            x = b["x1"] + 0.02 if side == "east" else b["x0"] - 0.04
            thick = 0.04 if side == "east" else -0.04
            box(fid, x, x + thick, y - w * 0.5, y + w * 0.5, z0, z1,
                role, ref)

    def add_sign(spec):
        b = blocks[0]
        side = spec["side"]
        w, h, out = spec["w"], spec["h"], spec["out"]
        z = spec["z"]
        if side in ("south", "north"):
            x = spec["x"]
            y = spec.get("y")
            if y is None:
                y = b["y1"] + out if side == "south" else b["y0"] - out - 0.06
            box(46, x - w * 0.5, x + w * 0.5, y, y + 0.06,
                z - h * 0.5, z + h * 0.5, "sign", None)
            yb = b["y1"] if side == "south" else b["y0"]
            box(1, x - 0.06, x + 0.06, min(yb, y), max(yb, y),
                z + h * 0.5 + 0.12, z + h * 0.5 + 0.20, "sign_arm", None)
            for sx in (x - w * 0.35, x + w * 0.35):
                box(4, sx - 0.025, sx + 0.025, y - 0.01, y + 0.07,
                    z + h * 0.5, z + h * 0.5 + 0.16, "sign_chain", None)
        else:
            y = spec["x"]
            x = b["x1"] + out if side == "east" else b["x0"] - out - 0.06
            box(46, x, x + 0.06, y - w * 0.5, y + w * 0.5,
                z - h * 0.5, z + h * 0.5, "sign", None)
            xb = b["x1"] if side == "east" else b["x0"]
            box(1, min(xb, x), max(xb, x), y - 0.06, y + 0.06,
                z + h * 0.5 + 0.12, z + h * 0.5 + 0.20, "sign_arm", None)

    def add_clock(spec):
        b = block_named(blocks, spec["block"])
        s = spec["size"]
        z = spec["z"]
        ref = ((b["x0"] + b["x1"]) * 0.5, (b["y0"] + b["y1"]) * 0.5, z)
        for side in spec["sides"]:
            if side == "south":
                box(45, (b["x0"] + b["x1"]) * 0.5 - s * 0.5,
                    (b["x0"] + b["x1"]) * 0.5 + s * 0.5,
                    b["y1"] + 0.01, b["y1"] + 0.04,
                    z - s * 0.5, z + s * 0.5, "clock_south", ref)
            elif side == "north":
                box(45, (b["x0"] + b["x1"]) * 0.5 - s * 0.5,
                    (b["x0"] + b["x1"]) * 0.5 + s * 0.5,
                    b["y0"] - 0.04, b["y0"] - 0.01,
                    z - s * 0.5, z + s * 0.5, "clock_north", ref)
            elif side == "east":
                box(45, b["x1"] + 0.01, b["x1"] + 0.04,
                    (b["y0"] + b["y1"]) * 0.5 - s * 0.5,
                    (b["y0"] + b["y1"]) * 0.5 + s * 0.5,
                    z - s * 0.5, z + s * 0.5, "clock_east", ref)
            else:
                box(45, b["x0"] - 0.04, b["x0"] - 0.01,
                    (b["y0"] + b["y1"]) * 0.5 - s * 0.5,
                    (b["y0"] + b["y1"]) * 0.5 + s * 0.5,
                    z - s * 0.5, z + s * 0.5, "clock_west", ref)

    def add_stable(spec):
        z0, z1 = 0.0, spec["z1"]
        for px in spec["posts"]:
            box(1, px - 0.07, px + 0.07, spec["y"] - 0.07,
                spec["y"] + 0.07, z0, z1, "stable_post", None)
        box(1, spec["x0"] - 0.10, spec["x1"] + 0.10,
            spec["y"] - 0.10, spec["y"] + 0.10, z1 - 0.22, z1,
            "stable_beam", None)
        hx0, hx1, hy0, hy1, hz0, hz1 = spec["hay"]
        box(41, hx0, hx1, hy0, hy1, hz0, hz1, "stable_hay", None)

    def add_raised(spec):
        for px, py in spec["piers"]:
            box(3, px - 0.20, px + 0.20, py - 0.20, py + 0.20,
                0.0, spec["z"] + 0.04, "pier", None)
        sx0, sx1, sy0, sy1, sz0, sz1 = spec["stairs"]
        steps = 6
        depth = (sy1 - sy0) / float(steps)
        for i in range(steps):
            y0 = sy1 - depth * (i + 1)
            y1 = sy1 - depth * i
            h = sz0 + (sz1 - sz0) * (i + 1) / float(steps)
            box(52, sx0, sx1, y0, y1, sz0, h, "stair", None)
        for x in (sx0, sx1):
            box(1, x - 0.05, x + 0.05, sy0, sy1, sz0, sz1 + 0.55,
                "stair_rail", None)

    def add_beam(p0, p1, w, fid, role):
        dx, dy, dz = p1[0] - p0[0], p1[1] - p0[1], p1[2] - p0[2]
        ln = math.sqrt(dx * dx + dy * dy + dz * dz)
        if ln < 1e-6:
            return
        dx, dy, dz = dx / ln, dy / ln, dz / ln
        ax, ay, az = 0.0, 0.0, 1.0
        if abs(dz) > 0.95:
            ax, ay, az = 1.0, 0.0, 0.0
        bx = ay * dz - az * dy
        by = az * dx - ax * dz
        bz = ax * dy - ay * dx
        bl = math.sqrt(bx * bx + by * by + bz * bz) or 1.0
        bx, by, bz = bx / bl, by / bl, bz / bl
        ux = by * dz - bz * dy
        uy = bz * dx - bx * dz
        uz = bx * dy - by * dx
        ul = math.sqrt(ux * ux + uy * uy + uz * uz) or 1.0
        ux, uy, uz = ux / ul, uy / ul, uz / ul
        h = w * 0.5

        def corner(p, su, sv):
            return (p[0] + ux * h * su + bx * h * sv,
                    p[1] + uy * h * su + by * h * sv,
                    p[2] + uz * h * su + bz * h * sv)

        a0 = [corner(p0, -1, -1), corner(p0, 1, -1),
              corner(p0, 1, 1), corner(p0, -1, 1)]
        a1 = [corner(p1, -1, -1), corner(p1, 1, -1),
              corner(p1, 1, 1), corner(p1, -1, 1)]
        mid = ((p0[0] + p1[0]) * 0.5, (p0[1] + p1[1]) * 0.5,
               (p0[2] + p1[2]) * 0.5)
        quad(fid, a0, role, mid)
        quad(fid, [a1[3], a1[2], a1[1], a1[0]], role, mid)
        for i in range(4):
            j = (i + 1) % 4
            quad(fid, [a0[i], a0[j], a1[j], a1[i]], role, mid)

    def norm3(x, y, z):
        ln = math.sqrt(x * x + y * y + z * z) or 1.0
        return (x / ln, y / ln, z / ln)

    def add_cylinder(fid, cx, cy, r, z0, z1, segs, role, phase=0.0):
        for i in range(segs):
            a0 = phase + 2.0 * math.pi * i / segs
            a1 = phase + 2.0 * math.pi * (i + 1) / segs
            c0, s0 = math.cos(a0), math.sin(a0)
            c1, s1 = math.cos(a1), math.sin(a1)
            n0 = (c0, s0, 0.0)
            n1 = (c1, s1, 0.0)
            quad(fid, [(cx + r * c0, cy + r * s0, z0),
                       (cx + r * c1, cy + r * s1, z0),
                       (cx + r * c1, cy + r * s1, z1),
                       (cx + r * c0, cy + r * s0, z1)],
                 "%s_%d" % (role, i), (cx, cy, (z0 + z1) * 0.5),
                 [n0, n1, n1, n0])

    def add_cone(fid, cx, cy, r0, r1, z0, z1, segs, role, phase=0.0):
        dz = max(1e-6, z1 - z0)
        dr = (r0 - r1) / dz
        ln = math.sqrt(1.0 + dr * dr)
        nr, nz = 1.0 / ln, dr / ln
        for i in range(segs):
            a0 = phase + 2.0 * math.pi * i / segs
            a1 = phase + 2.0 * math.pi * (i + 1) / segs
            c0, s0 = math.cos(a0), math.sin(a0)
            c1, s1 = math.cos(a1), math.sin(a1)
            n00 = norm3(c0 * nr, s0 * nr, nz)
            n10 = norm3(c1 * nr, s1 * nr, nz)
            if r1 <= 1e-6:
                tri(fid, [(cx + r0 * c0, cy + r0 * s0, z0),
                          (cx + r0 * c1, cy + r0 * s1, z0),
                          (cx, cy, z1)],
                    "%s_%d" % (role, i), (cx, cy, z0),
                    [n00, n10, (0.0, 0.0, 1.0)])
            else:
                n01 = norm3(c0 * nr, s0 * nr, nz)
                n11 = norm3(c1 * nr, s1 * nr, nz)
                quad(fid, [(cx + r0 * c0, cy + r0 * s0, z0),
                           (cx + r0 * c1, cy + r0 * s1, z0),
                           (cx + r1 * c1, cy + r1 * s1, z1),
                           (cx + r1 * c0, cy + r1 * s0, z1)],
                     "%s_%d" % (role, i), (cx, cy, (z0 + z1) * 0.5),
                     [n00, n10, n11, n01])

    def add_ring(fid, cx, cy, r_in, r_out, z0, z1, segs, role, phase=0.0):
        for i in range(segs):
            a0 = phase + 2.0 * math.pi * i / segs
            a1 = phase + 2.0 * math.pi * (i + 1) / segs
            c0, s0 = math.cos(a0), math.sin(a0)
            c1, s1 = math.cos(a1), math.sin(a1)
            no0 = (c0, s0, 0.0)
            no1 = (c1, s1, 0.0)
            ni0 = (-c0, -s0, 0.0)
            ni1 = (-c1, -s1, 0.0)
            mid = (cx, cy, (z0 + z1) * 0.5)
            quad(fid, [(cx + r_out * c0, cy + r_out * s0, z0),
                       (cx + r_out * c1, cy + r_out * s1, z0),
                       (cx + r_out * c1, cy + r_out * s1, z1),
                       (cx + r_out * c0, cy + r_out * s0, z1)],
                 "%s_out_%d" % (role, i), mid, [no0, no1, no1, no0])
            quad(fid, [(cx + r_in * c1, cy + r_in * s1, z0),
                       (cx + r_in * c0, cy + r_in * s0, z0),
                       (cx + r_in * c0, cy + r_in * s0, z1),
                       (cx + r_in * c1, cy + r_in * s1, z1)],
                 "%s_in_%d" % (role, i), mid, [ni1, ni0, ni0, ni1])
            for zz, nvec in ((z1, (0.0, 0.0, 1.0)),
                             (z0, (0.0, 0.0, -1.0))):
                quad(fid, [(cx + r_in * c0, cy + r_in * s0, zz),
                           (cx + r_in * c1, cy + r_in * s1, zz),
                           (cx + r_out * c1, cy + r_out * s1, zz),
                           (cx + r_out * c0, cy + r_out * s0, zz)],
                     "%s_%s_%d" % (role, "top" if zz == z1 else "bot", i),
                     mid, [nvec, nvec, nvec, nvec])

    def add_x_cylinder(fid, x0, x1, cy, cz, r, segs, role, phase=0.0):
        for i in range(segs):
            a0 = phase + 2.0 * math.pi * i / segs
            a1 = phase + 2.0 * math.pi * (i + 1) / segs
            c0, s0 = math.cos(a0), math.sin(a0)
            c1, s1 = math.cos(a1), math.sin(a1)
            n0 = (0.0, c0, s0)
            n1 = (0.0, c1, s1)
            quad(fid, [(x0, cy + r * c0, cz + r * s0),
                       (x1, cy + r * c0, cz + r * s0),
                       (x1, cy + r * c1, cz + r * s1),
                       (x0, cy + r * c1, cz + r * s1)],
                 "%s_%d" % (role, i), ((x0 + x1) * 0.5, cy, cz),
                 [n0, n0, n1, n1])

    def add_ellipse_torus(fid, cx, cy, cz, R, rr, ra, segs, tube, role):
        for i in range(segs):
            a0 = 2.0 * math.pi * i / segs
            a1 = 2.0 * math.pi * (i + 1) / segs
            ca0, sa0 = math.cos(a0), math.sin(a0)
            ca1, sa1 = math.cos(a1), math.sin(a1)
            for j in range(tube):
                b0 = 2.0 * math.pi * j / tube
                b1 = 2.0 * math.pi * (j + 1) / tube
                cb0, sb0 = math.cos(b0), math.sin(b0)
                cb1, sb1 = math.cos(b1), math.sin(b1)

                def pt(ca, sa, cb, sb):
                    return (cx + ra * sb,
                            cy + (R + rr * cb) * ca,
                            cz + (R + rr * cb) * sa)

                def nrm(ca, sa, cb, sb):
                    return norm3(sb / ra, ca * cb / rr, sa * cb / rr)

                p00 = pt(ca0, sa0, cb0, sb0)
                p10 = pt(ca1, sa1, cb0, sb0)
                p11 = pt(ca1, sa1, cb1, sb1)
                p01 = pt(ca0, sa0, cb1, sb1)
                quad(fid, [p00, p10, p11, p01],
                     "%s_%d_%d" % (role, i, j), (cx, cy, cz),
                     [nrm(ca0, sa0, cb0, sb0), nrm(ca1, sa1, cb0, sb0),
                      nrm(ca1, sa1, cb1, sb1), nrm(ca0, sa0, cb1, sb1)])

    def add_plan_prism(name, plan0, plan1, z0, z1, fid, wall_prefix):
        n = len(plan0)
        ref = (sum(p[0] for p in plan0) / n,
               sum(p[1] for p in plan0) / n, (z0 + z1) * 0.5)
        for i in range(n):
            j = (i + 1) % n
            quad(fid, [(plan0[i][0], plan0[i][1], z0),
                       (plan0[j][0], plan0[j][1], z0),
                       (plan1[j][0], plan1[j][1], z1),
                       (plan1[i][0], plan1[i][1], z1)],
                 "%s_%d" % (wall_prefix, i), ref)

    def add_smock(spec):
        cx, cy = spec["cx"], spec["cy"]
        base = spec["base"]

        def plan(x0, x1, y0, y1, c):
            return [(x0 + c, y0), (x1 - c, y0), (x1, y0 + c),
                    (x1, y1 - c), (x1 - c, y1), (x0 + c, y1),
                    (x0, y1 - c), (x0, y0 + c)]

        bplan = plan(base["x0"], base["x1"], base["y0"], base["y1"], 0.30)
        add_plan_prism("base", bplan, bplan, base["z0"], base["z1"], 3,
                       "base")
        body = spec["body"]

        p0 = plan(body["x0"], body["x1"], body["y0"], body["y1"],
                  body["c0"])
        p1 = plan(body["tx0"], body["tx1"], body["ty0"], body["ty1"],
                  body["c1"])
        add_plan_prism("smock", p0, p1, body["z0"], body["z1"], 1,
                       "wall_smock")
        gal = spec["gallery"]
        gz = gal["z"]
        ri, ro = gal["r_in"], gal["r_out"]
        outer = plan(cx - ro, cx + ro, cy - ro, cy + ro, ro * 0.22)
        inner = plan(cx - ri, cx + ri, cy - ri, cy + ri, ri * 0.22)
        ref_up = (cx, cy, gz - 1.0)
        for i in range(8):
            j = (i + 1) % 8
            quad(1, [(inner[i][0], inner[i][1], gz),
                     (outer[i][0], outer[i][1], gz),
                     (outer[j][0], outer[j][1], gz),
                     (inner[j][0], inner[j][1], gz)],
                 "gallery_deck", ref_up)
            quad(1, [(outer[i][0], outer[i][1], gz - 0.16),
                     (outer[j][0], outer[j][1], gz - 0.16),
                     (outer[j][0], outer[j][1], gz),
                     (outer[i][0], outer[i][1], gz)],
                 "gallery_fascia", (cx, cy, gz - 0.08))
        posts = []
        for i in range(8):
            j = (i + 1) % 8
            posts.append(outer[i])
            posts.append(((outer[i][0] + outer[j][0]) * 0.5,
                          (outer[i][1] + outer[j][1]) * 0.5))
        for px, py in posts:
            box(1, px - 0.06, px + 0.06, py - 0.06, py + 0.06,
                gz, gz + gal["rail_h"], "gallery_post", None)
        for i in range(8):
            j = (i + 1) % 8
            for zz in (gz + gal["rail_h"] - 0.06,
                       gz + gal["rail_h"] * 0.45):
                add_beam((outer[i][0], outer[i][1], zz),
                         (outer[j][0], outer[j][1], zz), 0.09, 1,
                         "gallery_rail")
            sx = cx + (outer[i][0] - cx) * (ri / ro)
            sy = cy + (outer[i][1] - cy) * (ri / ro)
            add_beam((sx, sy, gz - 0.85), (outer[i][0], outer[i][1],
                     gz - 0.08), 0.10, 1, "gallery_brace")
        cap = spec["cap"]
        cz = cap["z"]
        half = cap["half"]
        eave = cap["eave"]
        flat = 1.0 / math.cos(math.pi / 8.0)
        add_ring(4, cx, cy, half * flat, (half + 0.10) * flat,
                 cz - 0.08, cz + 0.10, 8, "cap_curb", math.pi / 8.0)
        add_ring(1, cx, cy, half * flat, eave * flat,
                 cz + 0.10, cz + 0.28, 8, "cap_fascia", math.pi / 8.0)
        zr = cz + 0.28
        add_cone(43, cx, cy, eave * flat, 0.0, zr,
                 zr + cap["rise"], 8, "cap_cone", math.pi / 8.0)
        apex = (cx, cy, zr + cap["rise"])
        add_cylinder(4, cx, cy, 0.05, apex[2], apex[2] + 0.18,
                     8, "cap_finial")

    def add_round_tower(a):
        b = block_named(a["blocks"], "tower")
        cx = (b["x0"] + b["x1"]) * 0.5
        cy = (b["y0"] + b["y1"]) * 0.5
        rnd = a.get("round") or {}
        r0 = rnd.get("r0", (b["x1"] - b["x0"]) * 0.5)
        r1 = rnd.get("r1", r0)
        z0, z1 = b["z0"], b["z1"]
        add_cone(3, cx, cy, r0, r1, z0, z1, 12, "wall_tower_round")
        add_cylinder(51, cx, cy, r0 + 0.18, 0.0, 0.16, 12,
                     "tower_plinth")
        stage = a.get("stage")
        if stage:
            gz = stage["z"]
            ri, ro = stage["r_in"], stage["r_out"]
            rail = stage["rail_h"]
            add_ring(1, cx, cy, ri, ro, gz - 0.06, gz + 0.04, 16,
                     "gallery_deck")
            add_ring(1, cx, cy, ro - 0.08, ro, gz - 0.16, gz + 0.04, 16,
                     "gallery_fascia")
            for i in range(16):
                ang = 2.0 * math.pi * i / 16.0
                px, py = cx + ro * math.cos(ang), cy + ro * math.sin(ang)
                box(1, px - 0.045, px + 0.045, py - 0.045, py + 0.045,
                    gz + 0.04, gz + rail, "gallery_post", None)
            for i in range(16):
                j = (i + 1) % 16
                p0 = (cx + ro * math.cos(2.0 * math.pi * i / 16.0),
                      cy + ro * math.sin(2.0 * math.pi * i / 16.0), 0.0)
                p1 = (cx + ro * math.cos(2.0 * math.pi * j / 16.0),
                      cy + ro * math.sin(2.0 * math.pi * j / 16.0), 0.0)
                for hz in (gz + rail - 0.05, gz + rail * 0.5):
                    add_beam((p0[0], p0[1], hz), (p1[0], p1[1], hz),
                             0.07, 1, "gallery_rail")
            for i in range(0, 16, 2):
                ang = 2.0 * math.pi * i / 16.0
                add_beam((cx + ri * math.cos(ang),
                          cy + ri * math.sin(ang), gz - 0.55),
                         (cx + ro * math.cos(ang),
                          cy + ro * math.sin(ang), gz - 0.06),
                         0.08, 1, "gallery_brace")
        cap = a["cap"]
        add_cylinder(1, cx, cy, cap["half"], z1, z1 + 0.10, 16,
                     "cap_drum")
        add_ring(4, cx, cy, r1 - 0.02, r1 + 0.12, z1 - 0.06, z1 + 0.10,
                 16, "cap_ring")
        add_ring(4, cx, cy, cap["half"], cap["eave"], z1 + 0.07,
                 z1 + 0.15, 16, "cap_ring")
        add_cone(43, cx, cy, cap["eave"], 0.0, z1 + 0.15,
                 z1 + cap["rise"], 16, "cap_cone")
        add_cylinder(4, cx, cy, 0.05, z1 + cap["rise"],
                     z1 + cap["rise"] + 0.18, 8, "cap_finial")
        box(3, cx - 0.62, cx + 0.62, 3.34, b["y1"] + 0.02, 0.0, 2.00,
            "tower_porch", None)

    def add_trestle(spec):
        cx, cy, z = spec["cx"], spec["cy"], spec["z"]
        box(1, cx - 0.16, cx + 0.16, cy - 0.16, cy + 0.16, 0.0, z + 0.10,
            "post", None)
        box(1, 0.55, 3.45, cy - 0.15, cy + 0.15, 0.0, 0.26,
            "post_base", None)
        box(1, cx - 0.15, cx + 0.15, 0.55, 3.45, 0.0, 0.26,
            "post_base", None)
        for fx, fy in spec["feet"]:
            add_beam((fx, fy, 0.20), (cx, cy, z - 0.10), 0.13, 1,
                     "post_brace")
        tx0, ty0, tz0, tx1, ty1, tz1 = spec["tail"]
        add_beam((tx0, ty0, tz0), (tx1, ty1, tz1), 0.14, 1, "tail_pole")
        box(1, tx1 - 0.22, tx1 + 0.22, ty1 - 0.08, ty1 + 0.08,
            tz1 - 0.10, tz1 + 0.12, "tail_skid", None)
        lx0, ly0, ly1, lz0, lz1 = spec["ladder"]
        for lx in (lx0 - 0.18, lx0 + 0.18):
            add_beam((lx, ly0, lz0), (lx, ly1, lz1), 0.06, 1,
                     "ladder_rail")
        steps = 7
        for i in range(steps):
            t = (i + 0.5) / steps
            ly = ly0 + (ly1 - ly0) * t
            lz = lz0 + (lz1 - lz0) * t
            box(1, lx0 - 0.20, lx0 + 0.20, ly - 0.04, ly + 0.04,
                lz - 0.03, lz + 0.03, "ladder_rung", None)
        box(1, 1.00, 2.85, 0.55, 0.98, z - 0.12, z + 0.02,
            "landing", None)

    def add_fantail(spec):
        cx, cy, cz, r = spec["x"], spec["y"], spec["z"], spec["r"]
        yaw = math.radians(spec.get("yaw", 0.0))
        dx, dy = math.sin(yaw), math.cos(yaw)
        rx, ry = -dy, dx
        ref = (cx - dx * 1.0, cy - dy * 1.0, cz)
        for i in range(6):
            a = 2.0 * math.pi * i / 6.0
            ca, sa = math.cos(a), math.sin(a)
            ux, uy, uz = ca * rx, ca * ry, sa
            px, py, pz = -sa * rx, -sa * ry, ca

            def fp(t, b):
                return (cx + ux * t + px * b, cy + uy * t + py * b,
                        cz + uz * t + pz * b)

            quad(1, [fp(r * 0.18, -0.05), fp(r, -0.05),
                     fp(r, 0.05), fp(r * 0.18, 0.05)],
                 "fantail_blade", ref)
        box(4, cx - 0.07, cx + 0.07, cy - 0.07, cy + 0.07,
            cz - 0.07, cz + 0.07, "fantail_hub", None)
        add_beam((cx, cy, cz), (cx + dx * 0.85, cy + dy * 0.85, cz),
                 0.10, 4, "fantail_axle")

    def add_cap_ring(spec):
        if spec.get("type") != "tower":
            return
        b = blocks[0]
        box(4, b["x0"] - 0.10, b["x1"] + 0.10, b["y0"] - 0.10,
            b["y1"] + 0.10, spec["z"] - 0.08, spec["z"] + 0.12,
            "cap_curb", None)
        box(1, b["x0"] - 0.04, b["x1"] + 0.04, b["y0"] - 0.04,
            b["y1"] + 0.04, spec["z"] + 0.12, spec["z"] + 0.22,
            "cap_fascia", None)

    def add_plinth(spec):
        x0, x1, y0, y1, z0, z1 = spec
        box(51, x0, x1, y0, y1, z0, z1, "plinth", None)

    def add_race(spec):
        px0, px1, py0, py1, ph = spec["pit"]
        box(51, px0, px0 + 0.12, py0, py1, 0.0, ph, "race_pit", None)
        box(51, px1 - 0.12, px1, py0, py1, 0.0, ph, "race_pit", None)
        box(51, px0, px1, py0, py0 + 0.12, 0.0, ph, "race_pit", None)
        box(51, px0, px1, py1 - 0.12, py1, 0.0, ph, "race_pit", None)
        wx0, wx1, wy0, wy1, wz = spec["water"]
        ref_w = ((wx0 + wx1) * 0.5, (wy0 + wy1) * 0.5, wz - 0.5)
        quad(49, [(wx0, wy0, wz), (wx1, wy0, wz),
                  (wx1, wy1, wz), (wx0, wy1, wz)], "race_water", ref_w)
        fx0, fx1, fy0, fy1, fz0, fz1 = spec["flume"]
        box(1, fx0, fx1, fy0, fy1, fz0, fz1, "flume", None)
        quad(49, [(fx0 + 0.04, fy0 + 0.04, fz1 + 0.01),
                  (fx1 - 0.04, fy0 + 0.04, fz1 + 0.01),
                  (fx1 - 0.04, fy1 - 0.04, fz1 + 0.01),
                  (fx0 + 0.04, fy1 - 0.04, fz1 + 0.01)],
             "flume_water", ((fx0 + fx1) * 0.5, (fy0 + fy1) * 0.5,
                             fz1 - 0.5))
        bx0, bx1, by0, by1, bz0, bz1 = spec["bearing"]
        box(1, bx0, bx1, by0, by1, bz0, bz1, "wheel_bearing", None)

    def add_wheel(spec):
        cx, cy, cz = spec["x"], spec["y"], spec["z"]
        r, t = spec["r"], spec["t"]
        xf, xb = cx + t * 0.5, cx - t * 0.5
        segs = spec.get("segs", 16)
        rim = spec.get("rim", 0.74)
        ri = r * rim
        ref = (cx, cy, cz)
        rc = (r + ri) * 0.5
        rr = (r - ri) * 0.5
        add_ellipse_torus(50, cx, cy, cz, rc, rr, t * 0.5, 18, 6,
                          "wheel_torus")
        paddles = spec.get("paddles", segs)
        for i in range(paddles):
            a = 2.0 * math.pi * i / paddles
            ca, sa = math.cos(a), math.sin(a)
            ta, tb = -sa, ca
            pm = (cy + ca * (ri + r) * 0.5, cz + sa * (ri + r) * 0.5)
            pref = (cx, pm[0], pm[1])
            w = 0.18
            r0, r1 = ri, r * 0.96

            def pp(x, rr, tt):
                return (x, cy + ca * rr + ta * tt, cz + sa * rr + tb * tt)

            c0, c1 = pp(xb, r0, -w * 0.5), pp(xf, r0, -w * 0.5)
            c2, c3 = pp(xf, r0, w * 0.5), pp(xb, r0, w * 0.5)
            c4, c5 = pp(xb, r1, -w * 0.5), pp(xf, r1, -w * 0.5)
            c6, c7 = pp(xf, r1, w * 0.5), pp(xb, r1, w * 0.5)
            quad(1, [c0, c1, c2, c3], "wheel_paddle", pref)
            quad(1, [c4, c7, c6, c5], "wheel_paddle", pref)
            quad(1, [c0, c4, c5, c1], "wheel_paddle", pref)
            quad(1, [c3, c2, c6, c7], "wheel_paddle", pref)
            quad(1, [c0, c3, c7, c4], "wheel_paddle", pref)
            quad(1, [c1, c5, c6, c2], "wheel_paddle", pref)
        spokes = spec.get("spokes", 8)
        for i in range(spokes):
            a = 2.0 * math.pi * i / spokes
            uy, uz = math.cos(a), math.sin(a)
            py, pz = -uz * 0.07, uy * 0.07
            for xx in (xf + 0.008, xb - 0.008):
                quad(1, [(xx, cy + py, cz + pz),
                         (xx, cy + uy * ri + py, cz + uz * ri + pz),
                         (xx, cy + uy * ri - py, cz + uz * ri - pz),
                         (xx, cy - py, cz - pz)], "wheel_spoke", ref)
        add_x_cylinder(4, 3.88, xf + 0.10, cy, cz, 0.09, 12,
                       "wheel_axle")
        add_x_cylinder(4, xb - 0.06, xf + 0.06, cy, cz, 0.18, 14,
                       "wheel_hub")
        box(1, 3.78, xb + 0.05, cy - 0.09, cy + 0.09,
            cz - 0.09, cz + 0.09, "wheel_support", None)
        box(1, 3.70, 3.80, cy - 0.18, cy + 0.18, cz - 0.18, cz + 0.18,
            "wheel_bearing", None)
        box(4, 3.96, 4.04, cy - 0.18, cy + 0.18, cz - 0.18, cz + 0.18,
            "wheel_wall_bearing", None)

    def add_sails(spec):
        cx, cy, cz = spec["x"], spec["y"], spec["z"]
        r = spec["r"]
        yaw = math.radians(spec.get("yaw", 0.0))
        dx, dy = math.sin(yaw), math.cos(yaw)
        rx, ry = -dy, dx
        ref = (cx + dx * 1.5, cy + dy * 1.5, cz)
        shaft = spec.get("shaft")
        if shaft:
            add_beam((shaft[0], shaft[1], shaft[2]),
                     (shaft[3], shaft[4], shaft[5]), 0.18, 4,
                     "sail_shaft")
        bw = r * spec.get("width", 0.20)
        orders = spec.get("orders", 4)
        t0, t1 = r * 0.14, r * 0.98
        for i in range(4):
            a = math.pi * i / 2.0
            ca, sa = math.cos(a), math.sin(a)
            ux, uy, uz = ca * rx, ca * ry, sa
            px, py, pz = -sa * rx, -sa * ry, ca

            def sp(t, b):
                return (cx + ux * t + px * b, cy + uy * t + py * b,
                        cz + uz * t + pz * b)

            def cp(t, b):
                return (sp(t, b)[0] - dx * 0.03, sp(t, b)[1] - dy * 0.03,
                        sp(t, b)[2])

            quad(1, [sp(t0, -0.05), sp(t1, -0.05),
                     sp(t1, 0.05), sp(t0, 0.05)], "sail_stock", ref)
            quad(4, [sp(t0, -bw - 0.035), sp(t1, -bw - 0.035),
                     sp(t1, -bw + 0.035), sp(t0, -bw + 0.035)],
                 "sail_rail", ref)
            for tt in (t0, t1):
                quad(4, [sp(tt - 0.02, 0.0), sp(tt + 0.02, 0.0),
                         sp(tt + 0.02, -bw), sp(tt - 0.02, -bw)],
                     "sail_rail", ref)
            for k in range(orders):
                ta = t0 + (t1 - t0) * k / orders
                tb = t0 + (t1 - t0) * (k + 1) / orders
                quad(48, [cp(ta, 0.0), cp(tb, 0.0),
                          cp(tb, -bw), cp(ta, -bw)],
                     "sail_cloth", ref)
            for k in range(orders + 1):
                t = t0 + (t1 - t0) * k / orders
                quad(4, [sp(t - 0.03, 0.0), sp(t + 0.03, 0.0),
                         sp(t + 0.03, -bw), sp(t - 0.03, -bw)],
                     "sail_rute", ref)
        box(4, cx - 0.20, cx + 0.20, cy - 0.20, cy + 0.20,
            cz - 0.20, cz + 0.20, "sail_hub", None)

    def add_cross(spec):
        b = block_named(blocks, spec["block"])
        xc = (b["x0"] + b["x1"]) * 0.5
        yc = (b["y0"] + b["y1"]) * 0.5
        z = block_ridge(b) + 0.05
        box(4, xc - 0.06, xc + 0.06, yc - 0.06, yc + 0.06,
            z, z + 0.85, "cross", None)
        box(4, xc - 0.06, xc + 0.06, yc - 0.36, yc + 0.36,
            z + 0.48, z + 0.60, "cross", None)

    def add_vent(spec):
        cx = (spec["x0"] + spec["x1"]) * 0.5
        cy = (spec["y0"] + spec["y1"]) * 0.5
        box(3, spec["x0"], spec["x1"], spec["y0"], spec["y1"],
            spec["z0"], spec["z1"], "vent", None)
        box(4, spec["x0"] - 0.05, spec["x1"] + 0.05,
            spec["y0"] - 0.05, spec["y1"] + 0.05,
            spec["z1"], spec["z1"] + 0.12, "vent_cap", None)

    def add_hoist(spec):
        x, y, z = spec["x"], spec["y"], spec["z"]
        box(1, x - 0.08, x + 0.08, y - 1.1, y, z, z + 0.16,
            "hoist_beam", None)
        box(4, x - 0.14, x + 0.14, y - 0.30, y, z - 0.18, z,
            "hoist_pulley", None)
        box(1, x - 0.025, x + 0.025, y - 0.16, y - 0.11,
            z - 1.15, z - 0.18, "hoist_rope", None)

    def add_awning(spec):
        x0, x1, y, z = spec["x0"], spec["x1"], spec["y"], spec["z"]
        quad(48, [(x0, y - 0.42, z), (x1, y - 0.42, z),
                  (x1, y + 0.28, z - 0.34), (x0, y + 0.28, z - 0.34)],
             "awning", (x0, y, z - 1.0))
        quad(48, [(x0, y + 0.28, z - 0.46), (x1, y + 0.28, z - 0.46),
                  (x1, y + 0.28, z - 0.34), (x0, y + 0.28, z - 0.34)],
             "awning_valance", (x0, y, z - 1.0))

    quad(20, [(-PLATE_PAD, -PLATE_PAD, -0.02),
              (W + PLATE_PAD, -PLATE_PAD, -0.02),
              (W + PLATE_PAD, D + PLATE_PAD, -0.02),
              (-PLATE_PAD, D + PLATE_PAD, -0.02)], "ground")
    mill = a.get("mill")
    if mill and mill.get("type") == "smock":
        add_smock(mill)
    else:
        for b in blocks:
            if asset == "windmill_tower" and b["name"] == "tower":
                continue
            add_walls(b)
            add_roof(b)
        if asset == "windmill_tower":
            add_round_tower(a)
        if a.get("trestle"):
            add_trestle(a["trestle"])
        if a.get("plinth") and asset != "windmill_tower":
            add_plinth(a["plinth"])
        if a.get("cap") and asset != "windmill_tower":
            add_cap_ring(a["cap"])
    arc = a.get("arcade")
    if arc:
        add_arcade(block_named(blocks, arc["block"]), arc)
    for spec in a.get("doors", []):
        add_door(spec)
    for spec in a.get("gates", []):
        add_door(spec)
    for spec in a.get("signs", []):
        add_sign(spec)
    for spec in a.get("clocks", []):
        add_clock(spec)
    if a.get("stable"):
        add_stable(a["stable"])
    if a.get("raised"):
        add_raised(a["raised"])
    if a.get("wheel"):
        add_wheel(a["wheel"])
    if a.get("race"):
        add_race(a["race"])
    if a.get("sails"):
        add_sails(a["sails"])
    if a.get("fantail"):
        add_fantail(a["fantail"])
    if a.get("cross"):
        add_cross(a["cross"])
    if a.get("vent"):
        add_vent(a["vent"])
    if a.get("hoist"):
        add_hoist(a["hoist"])
    for spec in a.get("awnings", []):
        add_awning(spec)
    return faces


def frame_for(asset, deg):
    us, vs = [], []
    for face in faces_for(asset, deg):
        for u, v, _ in face[1]:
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
    for i, face in enumerate(faces):
        fid, verts = face[0], face[1]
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
        alpha = px[i * 4 + 3]
        if alpha < 0.5:
            continue
        if abs(alpha - 1.0) > 0.01:
            bad_alpha += 1
        r = px[i * 4] * 64.0
        v = int(round(r))
        if abs(r - v) > 0.05 or v not in FACE_NAMES:
            bad_id += 1
            v = 0
        ids[i] = v
    bpy.data.images.remove(img)
    return ids, bad_alpha, bad_id


def bbox_px(points):
    xs = [pt[0] for pt in points]
    ys = [pt[1] for pt in points]
    return {"x0": min(xs), "y0": min(ys), "x1": max(xs), "y1": max(ys)}


def view_meta(asset, deg, frame, faces, bad_alpha, bad_id):
    a = ASSETS[asset]
    w, d = a["footprint"]
    vm = asset_meta(asset)
    polys, depths, normals, roles, vdepths, vnormals = {}, {}, {}, {}, {}, {}
    for face in faces:
        fid, verts, normal, role = face[0], face[1], face[2], face[3]
        vn = face[4] if len(face) > 4 else None
        pts = []
        vd = []
        total = 0.0
        for u, v, depth in verts:
            pts.append([round(u - frame["u0"], 2),
                        round((frame["v0"] + frame["h"]) - v, 2)])
            vd.append(round(depth, 2))
            total += depth
        key = str(fid)
        polys.setdefault(key, []).append(pts)
        depths.setdefault(key, []).append(total / len(verts))
        normals.setdefault(key, []).append(normal)
        roles.setdefault(key, []).append(role)
        vdepths.setdefault(key, []).append(vd)
        vnormals.setdefault(key, []).append(vn)
    house_pts, plate_pts, env_pts = [], [], []
    for x, y in ((0, 0), (w, 0), (w, d), (0, d)):
        xr, yr = rotate(x, y, deg, w, d)
        u, v, _ = project(xr, yr, 0.0)
        house_pts.append([round(u - frame["u0"], 2),
                          round((frame["v0"] + frame["h"]) - v, 2)])
    for x, y in ((-PLATE_PAD, -PLATE_PAD), (w + PLATE_PAD, -PLATE_PAD),
                 (w + PLATE_PAD, d + PLATE_PAD),
                 (-PLATE_PAD, d + PLATE_PAD)):
        xr, yr = rotate(x, y, deg, w, d)
        u, v, _ = project(xr, yr, -0.02)
        plate_pts.append([round(u - frame["u0"], 2),
                          round((frame["v0"] + frame["h"]) - v, 2)])
    for face in faces:
        for u, v, _depth in face[1]:
            env_pts.append([u - frame["u0"],
                            (frame["v0"] + frame["h"]) - v])
    meta = dict(vm)
    meta.update({
        "rotation": deg, "asset": asset, "size": [frame["w"], frame["h"]],
        "u0": frame["u0"], "v0": frame["v0"],
        "plate_px": bbox_px(plate_pts), "house_px": bbox_px(house_pts),
        "envelope_px": bbox_px(env_pts), "footprint_px": house_pts,
        "plate_pad": PLATE_PAD,
        "faces": {str(k): FACE_NAMES[k] for k in FACE_NAMES},
        "bad_alpha_px": bad_alpha, "bad_id_px": bad_id,
        "scale": {"tile_w": 32, "tile_h": 16,
                  "height_px_per_unit": 9},
        "faces_px": polys, "faces_depth": depths,
        "faces_vdepth": vdepths, "faces_vnormal": vnormals,
        "faces_normal": normals, "faces_role": roles,
    })
    return meta


def main():
    root = out_root()
    os.makedirs(root, exist_ok=True)
    index_path = os.path.join(root, "index.json")
    if os.path.exists(index_path):
        with open(index_path, "r", encoding="utf-8") as fh:
            index = json.load(fh)
    else:
        index = {}
    index["version"] = "v1-town-iso/1"
    index["rotations"] = list(ROTS)
    index["faces"] = {str(k): FACE_NAMES[k] for k in FACE_NAMES}
    if "assets" not in index:
        index["assets"] = {}
    for asset in pick_assets():
        entry = dict(asset_meta(asset))
        entry["views"] = {}
        for deg in ROTS:
            frame = frame_for(asset, deg)
            sc, cam = reset_scene()
            faces = faces_for(asset, deg)
            objs = build_objects(sc, faces, "town_%s_%d" % (asset, deg))
            folder = os.path.join(root, asset, str(deg))
            os.makedirs(folder, exist_ok=True)
            exr = os.path.join(folder, "render.exr")
            ids, bad_alpha, bad_id = render_ids(sc, cam, frame, exr)
            remove_objects(objs)
            with open(os.path.join(folder, "raw.bin"), "wb") as fh:
                fh.write(bytes(ids))
            meta = view_meta(asset, deg, frame, faces, bad_alpha, bad_id)
            with open(os.path.join(folder, "meta.json"), "w",
                      encoding="utf-8", newline="\n") as fh:
                json.dump(meta, fh, indent=2, sort_keys=True)
            entry["views"][str(deg)] = meta
            print("VIEW TOWN", asset, deg, "size", frame["w"], frame["h"],
                  "bad", bad_alpha, bad_id)
        index["assets"][asset] = entry
    with open(index_path, "w", encoding="utf-8", newline="\n") as fh:
        json.dump(index, fh, indent=2, sort_keys=True)
    print("TOWN_BUILD_OK", root)


if __name__ == "__main__":
    main()


