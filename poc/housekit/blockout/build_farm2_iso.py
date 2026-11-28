import bpy
import json
import math
import os
import sys

MARGIN = 14
STOREY = 2.4
VERT_SCALE = 9.0
WALL_SCALE = math.hypot(16.0, 8.0)
ROTS = (0, 90, 180, 270)
PLATE_PAD = 0.5
OVERHANG = 0.32
EAVE_DROP = -0.10
EAVE_THICK = 0.30
BARGE_H = 0.12
DOOR_W_M = 1.0
DOOR_H_M = 2.0
GATE_W_M = 2.8
GATE_H_M = 3.2
HAY_W_M = 1.2
HAY_H_M = 0.7
WINDOW_W_PX = 12
WINDOW_H_PX = 8
ASSETS = {
    "hut": {"kind": "hut", "footprint": (3, 4), "storeys": 1,
            "eave": 2.4, "pitch": 54.0, "base": 0.5, "chimney": True},
    "farmhouse_s": {"kind": "farmhouse", "footprint": (4, 6), "storeys": 2,
                    "eave": 4.8, "pitch": 54.0, "base": 2.4, "chimney": True},
    "barn_s": {"kind": "barn", "footprint": (4, 6), "storeys": 1.5,
               "eave": 3.6, "pitch": 52.0, "base": 0.7, "chimney": False},
    "stable": {"kind": "stable", "footprint": (4, 6), "storeys": 1,
               "eave": 2.4, "pitch": 52.0, "base": 0.35, "chimney": False},
    "farmhouse_l": {"kind": "farmhouse", "footprint": (5, 8), "storeys": 2,
                    "eave": 4.8, "pitch": 54.0, "base": 2.4,
                    "chimney": True},
    "barn_l": {"kind": "barn", "footprint": (5, 8), "storeys": 1.5,
               "eave": 3.6, "pitch": 52.0, "base": 0.7, "chimney": False},
    "longhouse": {"kind": "farmhouse", "footprint": (5, 9), "storeys": 2,
                  "eave": 4.8, "pitch": 54.0, "base": 2.4,
                  "chimney": True},
    "farm_L": {"kind": "farm_L", "type": "farmhouse",
               "footprint": (9, 9), "storeys": 2, "eave": 4.8,
               "pitch": 54.0, "base": 2.4, "chimney": True},
    "farm_U": {"kind": "farm_U", "type": "farmhouse",
               "footprint": (10, 10), "storeys": 2, "eave": 4.8,
               "pitch": 54.0, "base": 2.4, "chimney": True},
}
SIDES = ("south", "north", "east", "west")
OPPOSITE = {"south": "north", "north": "south",
            "east": "west", "west": "east"}


def compound_wings(asset):
    if asset == "farm_L":
        return [
            {"kind": "house", "ox": 0.5, "oy": 0.5, "w": 4, "d": 6,
             "axis": "y", "front": "east", "eave": 4.8, "pitch": 54.0,
             "base": 2.4, "door": True, "chimney": True},
            {"kind": "barn", "ox": 3.0, "oy": 5.0, "w": 4, "d": 6,
             "axis": "x", "gate": "west", "eave": 3.6, "pitch": 52.0,
             "base": 0.7},
        ]
    return [
        {"kind": "house", "ox": 0.5, "oy": 6.0, "w": 4, "d": 6,
         "axis": "x", "front": "west", "eave": 4.8, "pitch": 54.0,
         "base": 2.4, "door": True, "chimney": True},
        {"kind": "barn", "ox": 0.0, "oy": 0.0, "w": 3, "d": 6,
         "axis": "y", "gate": "east", "eave": 3.6, "pitch": 52.0,
         "base": 0.7},
        {"kind": "stable", "ox": 7.0, "oy": 0.0, "w": 3, "d": 6,
         "axis": "y", "front": "west", "eave": 2.4, "pitch": 52.0,
         "base": 0.35, "door": True},
    ]


COMPOUNDS = {k: {"wings": compound_wings(k)} for k in ("farm_L", "farm_U")}
COMPOUNDS["farm_L"]["courtyard"] = [6.5, 2.8]
COMPOUNDS["farm_U"]["courtyard"] = [5.0, 3.0]


def wing_xy(w, lx, ly):
    if w["axis"] == "y":
        return w["ox"] + lx, w["oy"] + ly
    return w["ox"] + ly, w["oy"] + lx


def wing_len(w, side):
    return w["w"] if side in ("south", "north") else w["d"]


def wing_role(w, side):
    if w["kind"] != "house":
        return w["kind"] + "_wall_" + side
    front = w["front"]
    opp = OPPOSITE[front]
    if side == front:
        return "wall_south"
    if side == opp:
        return "wall_north"
    rem = [s for s in SIDES if s not in (front, opp)]
    return "wall_east" if side == rem[0] else "wall_west"


def wing_meta(w):
    run = w["w"] * 0.5 + OVERHANG
    rise = run * math.tan(math.radians(w["pitch"])) - EAVE_DROP
    x0, y0 = wing_xy(w, 0, 0)
    x1, y1 = wing_xy(w, w["w"], w["d"])
    return {"kind": w["kind"], "bbox": [min(x0, x1), min(y0, y1),
            max(x0, x1), max(y0, y1)], "eave": w["eave"],
            "ridge": w["eave"] + rise, "rise": rise}


def door_uv(w, side, width_m, height_m):
    length = wing_len(w, side)
    return [int(round((length * 0.5 - width_m * 0.5) * WALL_SCALE)), 0,
            int(round(width_m * WALL_SCALE)),
            int(round(height_m * VERT_SCALE))]


def compound_meta(asset):
    wings = COMPOUNDS[asset]["wings"]
    house = next(w for w in wings if w["kind"] == "house")
    w, d = ASSETS[asset]["footprint"]
    run = house["w"] * 0.5 + OVERHANG
    rise = run * math.tan(math.radians(house["pitch"])) - EAVE_DROP
    h = house["eave"]
    meta = {
        "key": asset, "kind": asset, "type": "farmhouse",
        "footprint": [w, d], "storeys": 2, "storey_height": STOREY,
        "eave": h, "height": h, "rise": rise, "ridge": h + rise,
        "eave_top": h - EAVE_DROP, "barge": BARGE_H,
        "roof_pitch": house["pitch"], "wall_scale": WALL_SCALE,
        "vert_scale": VERT_SCALE, "materials": MATERIAL_IDS,
        "thatch": {"variants": list(THATCH_VARIANTS),
                   "default": THATCH_DEFAULT},
        "wings": [wing_meta(w) for w in wings],
        "courtyard": COMPOUNDS[asset]["courtyard"],
        "window_m": [round(WINDOW_W_PX / WALL_SCALE, 3),
                     round(WINDOW_H_PX / VERT_SCALE, 3)],
        "gable_line": {
            "wall_top": h, "eave_top": h - EAVE_DROP,
            "z0": gable_z0(house["w"], h, rise),
            "ridge": h + rise, "barge": BARGE_H,
            "pitch": house["pitch"],
        },
    }
    if house.get("door"):
        side = house["front"]
        meta["door_uv"] = door_uv(house, side, DOOR_W_M, DOOR_H_M)
        meta["door_tile"] = [int(house["ox"]), int(house["oy"])]
        meta["door_dir"] = [0, 1]
        meta["door_m"] = [0, DOOR_W_M, 0, DOOR_H_M]
    barn = next((w for w in wings if w["kind"] == "barn"), None)
    if barn and barn.get("gate"):
        side = barn["gate"]
        meta["barn_door_uv"] = door_uv(barn, side, GATE_W_M, GATE_H_M)
        meta["barn_door_tile"] = [int(barn["ox"]), int(barn["oy"])]
        meta["hay_m"] = [0, HAY_W_M, h + 0.2, h + 0.2 + HAY_H_M]
    stable = next((w for w in wings if w["kind"] == "stable"), None)
    if stable and stable.get("door"):
        meta["stable_door"] = {
            "tile": [int(stable["ox"]), int(stable["oy"])],
            "m": [0, DOOR_W_M, 0, DOOR_H_M],
            "uv": door_uv(stable, stable["front"], DOOR_W_M, DOOR_H_M),
        }
    doors = []
    if meta.get("door_uv"):
        doors.append({"kind": "house", "uv": meta["door_uv"]})
    if meta.get("barn_door_uv"):
        doors.append({"kind": "barn", "uv": meta["barn_door_uv"]})
    if meta.get("stable_door"):
        doors.append({"kind": "stable", "uv": meta["stable_door"]["uv"]})
    meta["courtyard_doors"] = doors
    if house.get("chimney"):
        cx, cy = wing_xy(house, house["w"] * 0.5, house["d"] * 0.72)
        meta["chimney"] = {
            "center": [cx, cy], "tile": [int(cx), int(cy)],
            "top_z": h + rise + 0.55, "base_z": h + rise - 0.6,
        }
    return meta


FACE_NAMES = {1: "wood", 3: "stone", 4: "metal", 20: "ground",
              37: "door", 40: "barn_door", 41: "hay", 43: "reed"}
MATERIAL_IDS = {"wood": 1, "stone": 3, "metal": 4}
THATCH_VARIANTS = ("fresh", "aged", "old")
THATCH_DEFAULT = "fresh"


def out_root():
    args = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
    if "--out" in args:
        return os.path.abspath(args[args.index("--out") + 1])
    return os.path.join(os.path.dirname(os.path.abspath(__file__)),
                        "proj", "farm2_iso")


def pick_assets():
    args = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
    if "--asset" in args:
        value = args[args.index("--asset") + 1].lower()
        if value not in ASSETS:
            raise ValueError("unknown asset " + value)
        return [value]
    return list(ASSETS.keys())


def door_x(asset, w):
    if ASSETS[asset]["kind"] == "hut":
        return w - 0.2 - DOOR_W_M
    return w * 0.5 - DOOR_W_M * 0.5


def dims(asset):
    if asset in COMPOUNDS:
        house = next(w for w in COMPOUNDS[asset]["wings"]
                     if w["kind"] == "house")
        w, d = ASSETS[asset]["footprint"]
        run = house["w"] * 0.5 + OVERHANG
        rise = run * math.tan(math.radians(house["pitch"])) - EAVE_DROP
        return w, d, house["eave"], rise, 2
    a = ASSETS[asset]
    w, d = a["footprint"]
    run = w * 0.5 + OVERHANG
    rise = run * math.tan(math.radians(a["pitch"])) - EAVE_DROP
    return w, d, a["eave"], rise, a["storeys"]


def gable_z0(w, h, rise):
    zw = h - EAVE_DROP
    zr = h + rise
    return zw + (OVERHANG / (w * 0.5 + OVERHANG)) * (zr - zw)


def asset_meta(asset):
    if asset in COMPOUNDS:
        return compound_meta(asset)
    a = ASSETS[asset]
    w, d, h, rise, storeys = dims(asset)
    meta = {
        "key": asset,
        "kind": a["kind"],
        "footprint": [w, d],
        "storeys": storeys,
        "storey_height": STOREY,
        "eave": h,
        "height": h,
        "rise": rise,
        "ridge": h + rise,
        "eave_top": h - EAVE_DROP,
        "gable_z0": gable_z0(w, h, rise),
        "barge": BARGE_H,
        "roof_pitch": a["pitch"],
        "wall_scale": WALL_SCALE,
        "vert_scale": VERT_SCALE,
        "materials": MATERIAL_IDS,
        "thatch": {"variants": list(THATCH_VARIANTS),
                   "default": THATCH_DEFAULT},
    }
    if a["kind"] in ("hut", "farmhouse"):
        x0 = door_x(asset, w)
        meta["door_tile"] = [int(x0 + DOOR_W_M * 0.5), d - 1]
        meta["door_dir"] = [0, 1]
        meta["door_uv"] = [int(round(x0 * WALL_SCALE)), 0,
                           int(round(DOOR_W_M * WALL_SCALE)),
                           int(round(DOOR_H_M * VERT_SCALE))]
        meta["door_m"] = [x0, x0 + DOOR_W_M, 0.0, DOOR_H_M]
        meta["window_m"] = [round(WINDOW_W_PX / WALL_SCALE, 3),
                            round(WINDOW_H_PX / VERT_SCALE, 3)]
    if a["kind"] == "barn":
        gx = w * 0.5 - GATE_W_M * 0.5
        meta["barn_door_tile"] = [int(w // 2), d - 1]
        meta["barn_door_uv"] = [int(round(gx * WALL_SCALE)), 0,
                                int(round(GATE_W_M * WALL_SCALE)),
                                int(round(GATE_H_M * VERT_SCALE))]
        meta["barn_door_m"] = [gx, gx + GATE_W_M, 0.0, GATE_H_M]
        meta["hay_m"] = [w * 0.5 - HAY_W_M * 0.5,
                         w * 0.5 + HAY_W_M * 0.5, h + 0.2, h + 0.2 + HAY_H_M]
        if asset == "barn_l":
            sy = d * 0.5 - 0.5
            meta["side_door"] = {
                "tile": [w - 1, int(sy + 0.5)],
                "dir": [1, 0],
                "m": [w, w + 0.01, sy, sy + DOOR_W_M],
            }
    if asset == "longhouse":
        sy = d * 0.8 - 0.5
        meta["stable_door"] = {
            "tile": [w - 1, int(sy + 0.5)],
            "dir": [1, 0],
            "m": [w, w + 0.01, sy, sy + DOOR_W_M],
        }
    if a["chimney"]:
        meta["chimney"] = {
            "center": [w * 0.5, d * 0.72],
            "tile": [int(w * 0.5), int(d * 0.72)],
            "top_z": h + rise + 0.55,
            "base_z": h + rise - 0.6,
        }
    return meta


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


def compound_faces(asset, deg):
    W, D = ASSETS[asset]["footprint"]
    faces = []

    def p(gx, gy, gz):
        xr, yr = rotate(gx, gy, deg, W, D)
        return project(xr, yr, gz)

    def quad(fid, pts, role, ref):
        proj = [p(*pt) for pt in pts]
        if fid == 20:
            faces.append((fid, proj, [0.0, 0.0, 1.0], role))
            return
        aa, bb, cc = pts[0], pts[1], pts[2]
        ux, uy, uz = bb[0] - aa[0], bb[1] - aa[1], bb[2] - aa[2]
        vx, vy, vz = cc[0] - aa[0], cc[1] - aa[1], cc[2] - aa[2]
        nx = uy * vz - uz * vy
        ny = uz * vx - ux * vz
        nz = ux * vy - uy * vx
        ln = math.sqrt(nx * nx + ny * ny + nz * nz) or 1.0
        nx, ny, nz = nx / ln, ny / ln, nz / ln
        cx = sum(pt[0] for pt in pts) / len(pts)
        cy = sum(pt[1] for pt in pts) / len(pts)
        cz = sum(pt[2] for pt in pts) / len(pts)
        if nx * (cx - ref[0]) + ny * (cy - ref[1]) + nz * (cz - ref[2]) < 0:
            nx, ny, nz = -nx, -ny, -nz
        faces.append((fid, proj, [nx, ny, nz], role))

    def wq(w, lx, ly, lz):
        gx, gy = wing_xy(w, lx, ly)
        return (gx, gy, lz)

    def box(w, fid, x0, x1, y0, y1, z0, z1, role):
        ref = wq(w, (x0 + x1) * 0.5, (y0 + y1) * 0.5, (z0 + z1) * 0.5)
        a = [(x0, y0, z0), (x1, y0, z0), (x1, y1, z0), (x0, y1, z0)]
        b = [(x0, y0, z1), (x1, y0, z1), (x1, y1, z1), (x0, y1, z1)]
        quad(fid, [wq(w, *v) for v in a], role, ref)
        quad(fid, [wq(w, *v) for v in b], role, ref)
        quad(fid, [wq(w, *v) for v in (a[0], a[1], b[1], b[0])], role, ref)
        quad(fid, [wq(w, *v) for v in (a[2], a[3], b[3], b[2])], role, ref)
        quad(fid, [wq(w, *v) for v in (a[1], a[2], b[2], b[1])], role, ref)
        quad(fid, [wq(w, *v) for v in (a[3], a[0], b[0], b[3])], role, ref)

    def wall(w, side, fid, z0, z1, role):
        ww, dd = w["w"], w["d"]
        if side == "south":
            pts = [(0, dd, z0), (ww, dd, z0), (ww, dd, z1), (0, dd, z1)]
        elif side == "north":
            pts = [(0, 0, z0), (ww, 0, z0), (ww, 0, z1), (0, 0, z1)]
        elif side == "east":
            pts = [(ww, 0, z0), (ww, dd, z0), (ww, dd, z1), (ww, 0, z1)]
        else:
            pts = [(0, dd, z0), (0, 0, z0), (0, 0, z1), (0, dd, z1)]
        ref = wq(w, ww * 0.5, dd * 0.5, (z0 + z1) * 0.5)
        quad(fid, [wq(w, *v) for v in pts], role, ref)

    def door(w, side, width, height, fid, role):
        c = wing_len(w, side) * 0.5
        if side in ("south", "north"):
            y0 = w["d"] if side == "south" else -0.01
            y1 = y0 + 0.01
            box(w, fid, c - width * 0.5, c + width * 0.5,
                y0, y1, 0.0, height, role)
        else:
            x0 = w["w"] if side == "east" else -0.01
            x1 = x0 + 0.01
            box(w, fid, x0, x1, c - width * 0.5, c + width * 0.5,
                0.0, height, role)

    def hay(w, side, h):
        c = wing_len(w, side) * 0.5
        if side in ("south", "north"):
            y0 = w["d"] if side == "south" else -0.06
            box(w, 41, c - HAY_W_M * 0.5, c + HAY_W_M * 0.5,
                y0, y0 + 0.06, h + 0.2, h + 0.2 + HAY_H_M, "hay")
        else:
            x0 = w["w"] if side == "east" else -0.06
            box(w, 41, x0, x0 + 0.06, c - HAY_W_M * 0.5,
                c + HAY_W_M * 0.5, h + 0.2, h + 0.2 + HAY_H_M, "hay")

    quad(20, [(-PLATE_PAD, -PLATE_PAD, -0.02),
              (W + PLATE_PAD, -PLATE_PAD, -0.02),
              (W + PLATE_PAD, D + PLATE_PAD, -0.02),
              (-PLATE_PAD, D + PLATE_PAD, -0.02)], "ground", (0, 0, 0))
    for w in COMPOUNDS[asset]["wings"]:
        ww, dd = w["w"], w["d"]
        h, base, pitch = w["eave"], w["base"], w["pitch"]
        run = ww * 0.5 + OVERHANG
        rise = run * math.tan(math.radians(pitch)) - EAVE_DROP
        zw, zr = h - EAVE_DROP, h + rise
        z0 = gable_z0(ww, h, rise)
        for side in SIDES:
            role = wing_role(w, side)
            if base > 0:
                wall(w, side, 3, 0.0, base, role + "_lo")
            wall(w, side, 1, base, h, role + "_up")
        prefix = "gable" if w["kind"] == "house" else w["kind"] + "_gable"
        if z0 > h + 0.005:
            ref = wq(w, ww * 0.5, dd * 0.5, h)
            quad(1, [wq(w, 0, dd, h), wq(w, ww, dd, h),
                     wq(w, ww, dd, z0), wq(w, 0, dd, z0)],
                 prefix + "_base_south", ref)
            quad(1, [wq(w, 0, 0, h), wq(w, ww, 0, h),
                     wq(w, ww, 0, z0), wq(w, 0, 0, z0)],
                 prefix + "_base_north", ref)
        ref = wq(w, ww * 0.5, dd * 0.5, h)
        quad(1, [wq(w, 0, dd, z0), wq(w, ww, dd, z0),
                 wq(w, ww * 0.5, dd, zr)], prefix + "_south", ref)
        quad(1, [wq(w, 0, 0, z0), wq(w, ww, 0, z0),
                 wq(w, ww * 0.5, 0, zr)], prefix + "_north", ref)
        for gy, side in ((dd + 0.02, "south"), (-0.02, "north")):
            quad(1, [wq(w, -OVERHANG, gy, zw), wq(w, ww * 0.5, gy, zr),
                     wq(w, ww * 0.5, gy, zr - BARGE_H),
                     wq(w, -OVERHANG, gy, zw - BARGE_H)],
                 "barge_%s_w" % side, ref)
            quad(1, [wq(w, ww * 0.5, gy, zr), wq(w, ww + OVERHANG, gy, zw),
                     wq(w, ww + OVERHANG, gy, zw - BARGE_H),
                     wq(w, ww * 0.5, gy, zr - BARGE_H)],
                 "barge_%s_e" % side, ref)
        quad(43, [wq(w, -OVERHANG, dd, zw), wq(w, -OVERHANG, 0, zw),
                  wq(w, ww * 0.5, 0, zr), wq(w, ww * 0.5, dd, zr)],
             "roof_west", ref)
        quad(43, [wq(w, ww + OVERHANG, 0, zw),
                  wq(w, ww + OVERHANG, dd, zw),
                  wq(w, ww * 0.5, dd, zr), wq(w, ww * 0.5, 0, zr)],
             "roof_east", ref)
        quad(43, [wq(w, -OVERHANG, dd, zw - EAVE_THICK),
                  wq(w, -OVERHANG, 0, zw - EAVE_THICK),
                  wq(w, -OVERHANG, 0, zw), wq(w, -OVERHANG, dd, zw)],
             "eave_west", ref)
        quad(43, [wq(w, ww + OVERHANG, 0, zw - EAVE_THICK),
                  wq(w, ww + OVERHANG, dd, zw - EAVE_THICK),
                  wq(w, ww + OVERHANG, dd, zw),
                  wq(w, ww + OVERHANG, 0, zw)], "eave_east", ref)
        cap_x = (-0.30, -0.20, -0.06, 0.06, 0.20, 0.30)
        cap_z = (0.0, 0.08, 0.15, 0.15, 0.08, 0.0)
        for i in range(5):
            x0 = ww * 0.5 + cap_x[i]
            x1 = ww * 0.5 + cap_x[i + 1]
            z0 = zr + cap_z[i]
            z1 = zr + cap_z[i + 1]
            quad(43, [wq(w, x0, -0.08, z0), wq(w, x0, dd + 0.08, z0),
                      wq(w, x1, dd + 0.08, z1), wq(w, x1, -0.08, z1)],
                 "ridge_%d" % i, ref)
        if w.get("door"):
            door(w, w["front"], DOOR_W_M, DOOR_H_M, 37, "door")
        if w.get("gate"):
            door(w, w["gate"], GATE_W_M, GATE_H_M, 40, "barn_door")
            hay(w, w["gate"], h)
        if w.get("chimney"):
            cx, cy = ww * 0.5, dd * 0.72
            box(w, 3, cx - 0.24, cx + 0.24, cy - 0.24, cy + 0.24,
                zr - 0.6, zr + 0.55, "chimney")
            box(w, 4, cx - 0.30, cx + 0.30, cy - 0.30, cy + 0.30,
                zr + 0.55, zr + 0.67, "chimney_cap")
    return faces


def faces_for(asset, deg):
    if asset in COMPOUNDS:
        return compound_faces(asset, deg)
    a = ASSETS[asset]
    w, d, h, rise, _storeys = dims(asset)
    base = a["base"]
    kind = a["kind"]
    interior = (w * 0.5, d * 0.5, h * 0.5)
    roof_ref = (w * 0.5, d * 0.5, h)
    faces = []

    def p(x, y, z):
        xr, yr = rotate(x, y, deg, w, d)
        return project(xr, yr, z)

    def q(x, y, z):
        xr, yr = rotate(x, y, deg, w, d)
        return (xr, yr, z)

    def quad(fid, pts, role, ref=None):
        use_ref = interior if ref is None else ref
        proj = [p(*pt) for pt in pts]
        if fid == 20:
            faces.append((fid, proj, [0.0, 0.0, 1.0], role))
            return
        aa = q(*pts[0])
        bb = q(*pts[1])
        cc = q(*pts[2])
        ux, uy, uz = bb[0] - aa[0], bb[1] - aa[1], bb[2] - aa[2]
        vx, vy, vz = cc[0] - aa[0], cc[1] - aa[1], cc[2] - aa[2]
        nx = uy * vz - uz * vy
        ny = uz * vx - ux * vz
        nz = ux * vy - uy * vx
        ln = math.sqrt(nx * nx + ny * ny + nz * nz) or 1.0
        nx, ny, nz = nx / ln, ny / ln, nz / ln
        sx = sy = sz = 0.0
        for pt in pts:
            cq = q(*pt)
            sx += cq[0]
            sy += cq[1]
            sz += cq[2]
        n = float(len(pts))
        rq = q(use_ref[0], use_ref[1], use_ref[2])
        ox = sx / n - rq[0]
        oy = sy / n - rq[1]
        oz = sz / n - rq[2]
        if nx * ox + ny * oy + nz * oz < 0:
            nx, ny, nz = -nx, -ny, -nz
        faces.append((fid, proj, [nx, ny, nz], role))

    def box(fid, x0, x1, y0, y1, z0, z1, role):
        ref = ((x0 + x1) * 0.5, (y0 + y1) * 0.5, (z0 + z1) * 0.5)
        quad(fid, [(x0, y0, z0), (x1, y0, z0), (x1, y1, z0),
                   (x0, y1, z0)], role, ref)
        quad(fid, [(x0, y0, z1), (x1, y0, z1), (x1, y1, z1),
                   (x0, y1, z1)], role, ref)
        quad(fid, [(x0, y0, z0), (x1, y0, z0), (x1, y0, z1),
                   (x0, y0, z1)], role, ref)
        quad(fid, [(x1, y1, z0), (x0, y1, z0), (x0, y1, z1),
                   (x1, y1, z1)], role, ref)
        quad(fid, [(x1, y0, z0), (x1, y1, z0), (x1, y1, z1),
                   (x1, y0, z1)], role, ref)
        quad(fid, [(x0, y1, z0), (x0, y0, z0), (x0, y0, z1),
                   (x0, y1, z1)], role, ref)

    def wall_side(side, fid, z0, z1, role):
        if side == "south":
            quad(fid, [(0, d, z0), (w, d, z0), (w, d, z1), (0, d, z1)], role)
        elif side == "north":
            quad(fid, [(0, 0, z0), (w, 0, z0), (w, 0, z1), (0, 0, z1)], role)
        elif side == "east":
            quad(fid, [(w, 0, z0), (w, d, z0), (w, d, z1), (w, 0, z1)], role)
        elif side == "west":
            quad(fid, [(0, d, z0), (0, 0, z0), (0, 0, z1), (0, d, z1)], role)
        else:
            raise ValueError(side)

    quad(20, [(-PLATE_PAD, -PLATE_PAD, -0.02), (w + PLATE_PAD, -PLATE_PAD, -0.02),
              (w + PLATE_PAD, d + PLATE_PAD, -0.02),
              (-PLATE_PAD, d + PLATE_PAD, -0.02)], "ground")
    for side in ("south", "north", "east", "west"):
        if kind == "stable" and side == "south":
            continue
        if base > 0:
            wall_side(side, 3, 0.0, base, "wall_%s_lo" % side)
        wall_side(side, 1, base, h, "wall_%s_up" % side)
    zw = h - EAVE_DROP
    zr = h + rise
    z0 = gable_z0(w, h, rise)
    if z0 > h + 0.005:
        quad(1, [(0, d, h), (w, d, h), (w, d, z0), (0, d, z0)],
             "gable_base_south")
        quad(1, [(0, 0, h), (w, 0, h), (w, 0, z0), (0, 0, z0)],
             "gable_base_north")
    quad(1, [(0, d, z0), (w, d, z0), (w * 0.5, d, zr)],
         "gable_south")
    quad(1, [(0, 0, z0), (w, 0, z0), (w * 0.5, 0, zr)],
         "gable_north")
    for gy, side in ((d + 0.02, "south"), (-0.02, "north")):
        quad(1, [(-OVERHANG, gy, zw), (w * 0.5, gy, zr),
                 (w * 0.5, gy, zr - BARGE_H),
                 (-OVERHANG, gy, zw - BARGE_H)], "barge_%s_w" % side)
        quad(1, [(w * 0.5, gy, zr), (w + OVERHANG, gy, zw),
                 (w + OVERHANG, gy, zw - BARGE_H),
                 (w * 0.5, gy, zr - BARGE_H)], "barge_%s_e" % side)

    xw = -OVERHANG
    xe = w + OVERHANG
    quad(43, [(xe, 0, zw), (xe, d, zw), (w * 0.5, d, zr),
              (w * 0.5, 0, zr)], "roof_east", roof_ref)
    quad(43, [(xw, d, zw), (xw, 0, zw), (w * 0.5, 0, zr),
              (w * 0.5, d, zr)], "roof_west", roof_ref)
    zb = zw - EAVE_THICK
    quad(43, [(-OVERHANG, d, zb), (-OVERHANG, 0, zb),
              (-OVERHANG, 0, zw), (-OVERHANG, d, zw)], "eave_west")
    quad(43, [(w + OVERHANG, 0, zb), (w + OVERHANG, d, zb),
              (w + OVERHANG, d, zw), (w + OVERHANG, 0, zw)],
         "eave_east")
    cap_x = (-0.30, -0.20, -0.06, 0.06, 0.20, 0.30)
    cap_z = (0.0, 0.08, 0.15, 0.15, 0.08, 0.0)
    for i in range(5):
        x0 = w * 0.5 + cap_x[i]
        x1 = w * 0.5 + cap_x[i + 1]
        z0 = zr + cap_z[i]
        z1 = zr + cap_z[i + 1]
        quad(43, [(x0, -0.08, z0), (x0, d + 0.08, z0),
                  (x1, d + 0.08, z1), (x1, -0.08, z1)],
             "ridge_%d" % i, roof_ref)

    if kind in ("hut", "farmhouse"):
        dx0 = door_x(asset, w)
        box(37, dx0, dx0 + DOOR_W_M, d, d + 0.01, 0.0, DOOR_H_M, "door")
    if kind == "barn":
        gx0 = w * 0.5 - GATE_W_M * 0.5
        box(40, gx0, gx0 + GATE_W_M, d, d + 0.06, 0.0,
            GATE_H_M, "barn_door")
        box(41, w * 0.5 - HAY_W_M * 0.5, w * 0.5 + HAY_W_M * 0.5,
            d, d + 0.06, h + 0.2, h + 0.2 + HAY_H_M, "hay")
        if asset == "barn_l":
            sy = d * 0.5 - 0.5
            box(37, w, w + 0.01, sy, sy + DOOR_W_M,
                0.0, DOOR_H_M, "door")
    if asset == "longhouse":
        sy = d * 0.8 - 0.5
        box(37, w, w + 0.01, sy, sy + DOOR_W_M,
            0.0, DOOR_H_M, "door")
    if kind == "stable":
        for cx in (0.15, w * 0.5, w - 0.15):
            box(1, cx - 0.09, cx + 0.09, d - 0.20, d - 0.04,
                0.0, h, "post")
        box(1, 0.0, w, d - 0.18, d - 0.02, h - 0.2, h, "beam")
        box(1, 0.25, w - 0.25, d - 0.16, d - 0.06, 0.42, 0.60, "beam")
        box(41, w - 1.35, w - 0.30, d - 1.20, d - 0.35,
            0.10, 0.95, "hay")
    if a["chimney"]:
        cx = w * 0.5
        cy = d * 0.72
        box(3, cx - 0.24, cx + 0.24, cy - 0.24, cy + 0.24,
            zr - 0.6, zr + 0.55, "chimney")
        box(4, cx - 0.30, cx + 0.30, cy - 0.30, cy + 0.30,
            zr + 0.55, zr + 0.67, "chimney_cap")
    return faces


def frame_for(asset, deg):
    us, vs = [], []
    for _, verts, _normal, _role in faces_for(asset, deg):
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
    for i, (fid, verts, _normal, _role) in enumerate(faces):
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
    w, d, h, rise, storeys = dims(asset)
    vm = asset_meta(asset)
    polys = {}
    depths = {}
    normals = {}
    roles = {}
    for fid, verts, normal, role in faces:
        pts = []
        total = 0.0
        for u, v, depth in verts:
            pts.append([round(u - frame["u0"], 2),
                        round((frame["v0"] + frame["h"]) - v, 2)])
            total += depth
        key = str(fid)
        polys.setdefault(key, []).append(pts)
        depths.setdefault(key, []).append(total / len(verts))
        normals.setdefault(key, []).append(normal)
        roles.setdefault(key, []).append(role)
    house_pts = []
    for x, y in ((0, 0), (w, 0), (w, d), (0, d)):
        xr, yr = rotate(x, y, deg, w, d)
        u, v, _ = project(xr, yr, 0.0)
        house_pts.append([round(u - frame["u0"], 2),
                          round((frame["v0"] + frame["h"]) - v, 2)])
    plate_pts = []
    for x, y in ((-PLATE_PAD, -PLATE_PAD), (w + PLATE_PAD, -PLATE_PAD),
                 (w + PLATE_PAD, d + PLATE_PAD),
                 (-PLATE_PAD, d + PLATE_PAD)):
        xr, yr = rotate(x, y, deg, w, d)
        u, v, _ = project(xr, yr, -0.02)
        plate_pts.append([round(u - frame["u0"], 2),
                          round((frame["v0"] + frame["h"]) - v, 2)])
    env_pts = []
    for _, verts, _normal, _role in faces:
        for u, v, _depth in verts:
            env_pts.append([u - frame["u0"],
                            (frame["v0"] + frame["h"]) - v])
    meta = {
        "rotation": deg,
        "asset": asset,
        "kind": vm["kind"],
        "type": vm.get("type", vm["kind"]),
        "wings": vm.get("wings"),
        "courtyard": vm.get("courtyard"),
        "courtyard_doors": vm.get("courtyard_doors"),
        "stable_door": vm.get("stable_door"),
        "footprint": [w, d],
        "storeys": storeys,
        "storey_height": vm["storey_height"],
        "eave": h,
        "height": h,
        "rise": rise,
        "ridge": h + rise,
        "eave_top": h - EAVE_DROP,
        "barge": BARGE_H,
        "gable_line": vm.get("gable_line") or {
            "wall_top": h,
            "eave_top": h - EAVE_DROP,
            "z0": gable_z0(w, h, rise),
            "ridge": h + rise,
            "barge": BARGE_H,
            "pitch": vm["roof_pitch"],
        },
        "roof_pitch": vm["roof_pitch"],
        "wall_scale": WALL_SCALE,
        "vert_scale": VERT_SCALE,
        "materials": MATERIAL_IDS,
        "thatch": vm["thatch"],
        "size": [frame["w"], frame["h"]],
        "u0": frame["u0"],
        "v0": frame["v0"],
        "door_tile": vm.get("door_tile"),
        "door_dir": vm.get("door_dir"),
        "door_uv": vm.get("door_uv"),
        "door_m": vm.get("door_m"),
        "window_m": vm.get("window_m"),
        "barn_door_tile": vm.get("barn_door_tile"),
        "barn_door_uv": vm.get("barn_door_uv"),
        "barn_door_m": vm.get("barn_door_m"),
        "hay_m": vm.get("hay_m"),
        "chimney": None,
        "plate_px": bbox_px(plate_pts),
        "house_px": bbox_px(house_pts),
        "envelope_px": bbox_px(env_pts),
        "footprint_px": house_pts,
        "plate_pad": PLATE_PAD,
        "faces": {str(k): FACE_NAMES[k] for k in FACE_NAMES},
        "bad_alpha_px": bad_alpha,
        "bad_id_px": bad_id,
        "scale": {"tile_w": 32, "tile_h": 16, "height_px_per_unit": 9},
    }
    if vm.get("chimney"):
        ch = dict(vm["chimney"])
        cx, cy = ch["center"]
        u, v, _ = project(cx, cy, ch["top_z"])
        ch["anchor_px"] = [round(u - frame["u0"], 2),
                           round((frame["v0"] + frame["h"]) - v, 2)]
        meta["chimney"] = ch
    meta["faces_px"] = polys
    meta["faces_depth"] = depths
    meta["faces_normal"] = normals
    meta["faces_role"] = roles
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
    index["version"] = "v1-farm2-iso/1"
    index["rotations"] = list(ROTS)
    index["faces"] = {str(k): FACE_NAMES[k] for k in FACE_NAMES}
    index["materials"] = MATERIAL_IDS
    index["thatch"] = {"variants": list(THATCH_VARIANTS),
                       "default": THATCH_DEFAULT}
    if "assets" not in index:
        index["assets"] = {}
    for asset in pick_assets():
        entry = dict(asset_meta(asset))
        entry["views"] = {}
        for deg in ROTS:
            frame = frame_for(asset, deg)
            sc, cam = reset_scene()
            faces = faces_for(asset, deg)
            objs = build_objects(sc, faces, "farm2_%s_%d" % (asset, deg))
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
            print("VIEW FARM2", asset, deg, "size", frame["w"], frame["h"],
                  "bad", bad_alpha, bad_id)
        index["assets"][asset] = entry
    with open(index_path, "w", encoding="utf-8", newline="\n") as fh:
        json.dump(index, fh, indent=2, sort_keys=True)
    print("FARM2_BUILD_OK", root)


if __name__ == "__main__":
    main()


