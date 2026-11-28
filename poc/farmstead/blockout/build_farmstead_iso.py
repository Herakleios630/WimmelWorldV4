import bpy
import json
import math
import os
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
PIPE = os.path.abspath(os.path.join(HERE, "..", "..", "_pipeline"))
if PIPE not in sys.path:
    sys.path.insert(0, PIPE)
import blockout as BO

MARGIN = 14
ROTS = (0, 90, 180, 270)
OVER = 0.35
HOUSE = {"x0": 0.0, "x1": 4.0, "y0": 0.0, "y1": 6.0,
         "eave": 4.8, "pitch": 56.0}
BARN = {"x0": 1.0, "x1": 7.0, "y0": 5.0, "y1": 9.0,
        "eave": 3.6, "pitch": 50.0}
U_HOUSE = {"x0": 0.0, "x1": 4.0, "y0": 0.0, "y1": 6.0,
           "eave": 4.8, "pitch": 56.0}
U_BARN = {"x0": 0.0, "x1": 10.0, "y0": 5.0, "y1": 10.0,
          "eave": 3.6, "pitch": 50.0}
U_STALL = {"x0": 8.0, "x1": 10.0, "y0": 0.0, "y1": 6.0,
           "eave": 2.8, "pitch": 50.0}
FACE_NAMES = {
    1: "wall", 2: "roof", 3: "gable", 4: "house_door",
    5: "barn_gate", 6: "hay", 7: "chimney", 8: "stall_door",
    13: "hayloft", 20: "ground", 21: "courtyard",
}
FACE_NAMES_L = {k: v for k, v in FACE_NAMES.items() if k != 8}


def out_root():
    args = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
    if "--out" in args:
        return args[args.index("--out") + 1]
    return os.path.join(HERE, "proj")


def asset_name():
    args = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
    if "--asset" in args:
        return args[args.index("--asset") + 1]
    return "farm_L"


def project(x, y, z):
    return ((x - y) * 16.0, -(x + y) * 8.0 + 9.0 * z, x + y + z)


def centroid(pts):
    n = float(len(pts))
    return (sum(p[0] for p in pts) / n,
            sum(p[1] for p in pts) / n,
            sum(p[2] for p in pts) / n)


def wall(builder, x0, y0, x1, y1, z0, z1, fid):
    builder.face([(x0, y0, z0), (x1, y1, z0), (x1, y1, z1), (x0, y0, z1)],
                 fid)


def house_builder():
    h = HOUSE
    eave = h["eave"]
    half = (h["x1"] - h["x0"]) * 0.5
    ridge = eave + half * math.tan(math.radians(h["pitch"]))
    b = BO.Builder((2.0, 3.0, 2.4))
    wall(b, h["x0"], h["y0"], h["x1"], h["y0"], 0.0, eave, 1)
    wall(b, h["x0"], h["y1"], h["x1"], h["y1"], 0.0, eave, 1)
    wall(b, h["x0"], h["y0"], h["x0"], h["y1"], 0.0, eave, 1)
    wall(b, h["x1"], h["y0"], h["x1"], h["y1"], 0.0, eave, 1)
    b.face([(h["x0"], h["y0"], eave), (h["x1"], h["y0"], eave),
            (h["x0"] + half, h["y0"], ridge)], 3)
    b.face([(h["x0"], h["y1"], eave), (h["x1"], h["y1"], eave),
            (h["x0"] + half, h["y1"], ridge)], 3)
    ew = eave - OVER * math.tan(math.radians(h["pitch"]))
    ys = h["y0"] - OVER
    b.face([(h["x0"] + half, ys, ridge), (h["x0"] + half, h["y1"], ridge),
            (h["x0"] - OVER, h["y1"], ew), (h["x0"] - OVER, ys, ew)], 2)
    b.face([(h["x0"] + half, ys, ridge), (h["x1"], ys, eave),
            (h["x1"], h["y1"], eave), (h["x0"] + half, h["y1"], ridge)], 2)
    return b, ridge


def barn_builder():
    b = BARN
    eave = b["eave"]
    half = (b["y1"] - b["y0"]) * 0.5
    ridge = eave + half * math.tan(math.radians(b["pitch"]))
    bd = BO.Builder((6.0, 7.0, 2.0))
    wall(bd, b["x0"], b["y0"], b["x1"], b["y0"], 0.0, eave, 1)
    wall(bd, b["x0"], b["y1"], b["x1"], b["y1"], 0.0, eave, 1)
    wall(bd, b["x0"], b["y0"], b["x0"], b["y1"], 0.0, eave, 1)
    wall(bd, b["x1"], b["y0"], b["x1"], b["y1"], 0.0, eave, 1)
    bd.face([(b["x0"], b["y0"], eave), (b["x0"], b["y1"], eave),
             (b["x0"], b["y0"] + half, ridge)], 3)
    bd.face([(b["x1"], b["y0"], eave), (b["x1"], b["y1"], eave),
             (b["x1"], b["y0"] + half, ridge)], 3)
    ee = eave - OVER * math.tan(math.radians(b["pitch"]))
    xs = b["x0"] - OVER
    xe = b["x1"] + OVER
    yridge = b["y0"] + half
    bd.face([(xs, yridge, ridge), (xs, b["y0"] - OVER, ee),
             (xe, b["y0"] - OVER, ee), (xe, yridge, ridge)], 2)
    bd.face([(xs, yridge, ridge), (xe, yridge, ridge),
             (xe, b["y1"] + OVER, ee), (xs, b["y1"] + OVER, ee)], 2)
    return bd, ridge


def u_wing(cfg):
    x0 = cfg["x0"]; x1 = cfg["x1"]; y0 = cfg["y0"]; y1 = cfg["y1"]
    eave = cfg["eave"]; pitch = cfg["pitch"]; axis = cfg["axis"]
    half = ((x1 - x0) if axis == "y" else (y1 - y0)) * 0.5
    rise = half * math.tan(math.radians(pitch))
    ridge = eave + rise
    b = BO.Builder(((x0 + x1) * 0.5, (y0 + y1) * 0.5, eave * 0.5))
    wall(b, x0, y0, x1, y0, 0.0, eave, 1)
    wall(b, x0, y1, x1, y1, 0.0, eave, 1)
    wall(b, x0, y0, x0, y1, 0.0, eave, 1)
    wall(b, x1, y0, x1, y1, 0.0, eave, 1)
    ew = eave - OVER * math.tan(math.radians(pitch))
    if axis == "y":
        xm = (x0 + x1) * 0.5
        b.face([(x0, y0, eave), (x1, y0, eave), (xm, y0, ridge)], 3)
        b.face([(x0, y1, eave), (x1, y1, eave), (xm, y1, ridge)], 3)
        ys = y0 - OVER
        yn = y1 + OVER
        xs = x0 - OVER
        xe = x1 + OVER
        b.face([(xm, ys, ridge), (xm, yn, ridge),
                (xs, yn, ew), (xs, ys, ew)], 2)
        b.face([(xm, ys, ridge), (xe, ys, ew),
                (xe, yn, ew), (xm, yn, ridge)], 2)
    else:
        ym = (y0 + y1) * 0.5
        b.face([(x0, y0, eave), (x0, y1, eave), (x0, ym, ridge)], 3)
        b.face([(x1, y0, eave), (x1, y1, eave), (x1, ym, ridge)], 3)
        xs = x0 - OVER
        xe = x1 + OVER
        ys = y0 - OVER
        yn = y1 + OVER
        b.face([(xs, ym, ridge), (xs, ys, ew),
                (xe, ys, ew), (xe, ym, ridge)], 2)
        b.face([(xs, ym, ridge), (xe, ym, ridge),
                (xe, yn, ew), (xs, yn, ew)], 2)
    return b, ridge


def part_builders_l():
    house, hridge = house_builder()
    barn, bridge = barn_builder()
    door = BO.Builder((4.0, 2.1, 1.0))
    door.face([(4.01, 1.6, 0.0), (4.01, 2.6, 0.0),
               (4.01, 2.6, 2.0), (4.01, 1.6, 2.0)], 4)
    gate = BO.Builder((7.0, 7.0, 1.6))
    gate.face([(7.01, 5.6, 0.0), (7.01, 8.4, 0.0),
               (7.01, 8.4, 3.2), (7.01, 5.6, 3.2)], 5)
    hay = BO.Builder((7.07, 7.0, 4.05))
    hay.box(7.015, 6.4, 3.7, 7.13, 7.6, 4.4, 6)
    loft = BO.Builder((7.0, 7.0, 4.05))
    loft.face([(7.005, 6.2, 3.55), (7.005, 7.8, 3.55),
               (7.005, 7.8, 4.55), (7.005, 6.2, 4.55)], 13)
    chim = BO.Builder((2.65, 4.45, 7.25))
    chim.box(2.4, 4.2, 6.2, 2.9, 4.7, 8.3, 7)
    ground = BO.Builder((4.5, 4.5, -1.0))
    ground.face([(-1.0, -1.0, -0.02), (10.0, -1.0, -0.02),
                 (10.0, 10.0, -0.02), (-1.0, 10.0, -0.02)], 20)
    court = BO.Builder((6.5, 2.5, -0.5))
    court.face([(4.0, 0.0, 0.01), (9.0, 0.0, 0.01),
                (9.0, 5.0, 0.01), (4.0, 5.0, 0.01)], 21)
    court.face([(7.0, 5.0, 0.01), (9.0, 5.0, 0.01),
                (9.0, 9.0, 0.01), (7.0, 9.0, 0.01)], 21)
    groups = [
        ("house", house, (2.0, 3.0, 2.4)),
        ("barn", barn, (6.0, 7.0, 2.0)),
        ("house_door", door, (4.0, 2.1, 1.0)),
        ("barn_gate", gate, (7.0, 7.0, 1.6)),
        ("hay", hay, (7.07, 7.0, 4.05)),
        ("hayloft", loft, (7.0, 7.0, 4.05)),
        ("chimney", chim, (2.65, 4.45, 7.25)),
        ("ground", ground, (4.5, 4.5, -1.0)),
        ("courtyard", court, (6.5, 2.5, -0.5)),
    ]
    return groups, hridge, bridge


def part_builders_u():
    h = dict(U_HOUSE); h["axis"] = "y"
    n = dict(U_BARN); n["axis"] = "x"
    s = dict(U_STALL); s["axis"] = "y"
    house, hridge = u_wing(h)
    barn, bridge = u_wing(n)
    stall, sridge = u_wing(s)
    door = BO.Builder((2.0, 2.1, 1.0))
    door.face([(4.01, 1.6, 0.0), (4.01, 2.6, 0.0),
               (4.01, 2.6, 2.0), (4.01, 1.6, 2.0)], 4)
    gate = BO.Builder((6.0, 7.0, 1.5))
    gate.face([(5.0, 4.99, 0.0), (7.0, 4.99, 0.0),
               (7.0, 4.99, 3.0), (5.0, 4.99, 3.0)], 5)
    sdoor = BO.Builder((9.0, 3.0, 1.1))
    sdoor.face([(7.99, 3.6, 0.0), (7.99, 2.4, 0.0),
                (7.99, 2.4, 2.2), (7.99, 3.6, 2.2)], 8)
    hay = BO.Builder((10.075, 8.6, 4.1))
    hay.box(10.01, 8.0, 3.8, 10.14, 9.2, 4.4, 6)
    chim = BO.Builder((2.6, 3.5, 7.25))
    chim.box(2.35, 3.25, 6.2, 2.85, 3.75, 8.3, 7)
    ground = BO.Builder((5.0, 5.0, -1.0))
    ground.face([(-1.0, -1.0, -0.02), (11.0, -1.0, -0.02),
                 (11.0, 11.0, -0.02), (-1.0, 11.0, -0.02)], 20)
    court = BO.Builder((6.0, 2.5, -0.5))
    court.face([(4.0, 0.0, 0.01), (8.0, 0.0, 0.01),
                (8.0, 5.0, 0.01), (4.0, 5.0, 0.01)], 21)
    groups = [
        ("house", house, (2.0, 3.0, 2.4)),
        ("barn", barn, (5.0, 7.5, 2.0)),
        ("stall", stall, (9.0, 3.0, 1.4)),
        ("house_door", door, (2.0, 2.1, 1.0)),
        ("barn_gate", gate, (6.0, 7.0, 1.5)),
        ("stall_door", sdoor, (9.0, 3.0, 1.1)),
        ("hay", hay, (10.075, 8.6, 4.1)),
        ("chimney", chim, (2.6, 3.5, 7.25)),
        ("ground", ground, (5.0, 5.0, -1.0)),
        ("courtyard", court, (6.0, 2.5, -0.5)),
    ]
    return groups, hridge, bridge, sridge


def part_builders(asset):
    if asset == "farm_U":
        return part_builders_u()
    return part_builders_l()


def face_kind(fid):
    if fid in (20, 21):
        return "floor"
    if fid == 2:
        return "roof"
    if fid in (4, 5, 8):
        return "door"
    if fid in (6, 13):
        return "hay"
    if fid == 7:
        return "chimney"
    return "wall"


def rotated_groups(asset, rot, center):
    groups, *_ = part_builders(asset)
    out = []
    for name, builder, interior in groups:
        faces = BO.mesh_faces(builder, rot, center[0], center[1])
        ref = BO.rotate([interior], rot, center[0], center[1])[0]
        items = []
        for f in faces:
            pts3 = f["pts"]
            proj = [project(p[0], p[1], p[2]) for p in pts3]
            items.append({"fid": f["fid"], "pts3": pts3, "proj": proj,
                          "normal": f["normal"],
                          "center": centroid(pts3),
                          "kind": face_kind(f["fid"])})
        out.append({"name": name, "interior": ref, "faces": items})
    return out


def frame_for(groups):
    us, vs = [], []
    for g in groups:
        for f in g["faces"]:
            for u, v, d in f["proj"]:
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


def pixel(p, frame):
    u, v, d = p
    return [round(u - frame["u0"], 2),
            round((frame["v0"] + frame["h"]) - v, 2)]


def marker(x, y, z, rot, frame, center):
    r = BO.rotate([(x, y, z)], rot, center[0], center[1])[0]
    return pixel(project(r[0], r[1], r[2]), frame)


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
    em = nt.nodes.new("ShaderNodeEmission")
    em.inputs["Color"].default_value = colour
    em.inputs["Strength"].default_value = 1.0
    nt.links.new(em.outputs["Emission"], out.inputs["Surface"])
    mat.diffuse_color = colour
    return mat


def build_objects(sc, groups, tag):
    objs = []
    for gi, g in enumerate(groups):
        for fi, f in enumerate(g["faces"]):
            me = bpy.data.meshes.new("%s_%02d_%03d" % (tag, gi, fi))
            me.from_pydata(f["proj"], [], [list(range(len(f["proj"])))])
            me.update()
            ob = bpy.data.objects.new(me.name, me)
            sc.collection.objects.link(ob)
            ob.data.materials.append(make_mat(f["fid"]))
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


def hay_inside_gable_l():
    y, z = 7.0, 4.05
    if y < 5.0 or y > 9.0 or z < 3.6:
        return False
    slope = math.tan(math.radians(50.0))
    if y <= 7.0:
        return z <= 3.6 + (y - 5.0) * slope
    return z <= 3.6 + (9.0 - y) * slope


def hay_inside_gable_u():
    y, z = 8.6, 4.1
    if y < 5.0 or y > 10.0 or z < 3.6:
        return False
    slope = math.tan(math.radians(50.0))
    if y <= 7.5:
        return z <= 3.6 + (y - 5.0) * slope
    return z <= 3.6 + (10.0 - y) * slope


def config_l():
    h = HOUSE
    b = BARN
    hridge = h["eave"] + ((h["x1"] - h["x0"]) * 0.5) * math.tan(
        math.radians(h["pitch"]))
    bridge = b["eave"] + ((b["y1"] - b["y0"]) * 0.5) * math.tan(
        math.radians(b["pitch"]))
    hay_roof_z = b["eave"] + (6.4 - b["y0"]) * math.tan(
        math.radians(b["pitch"]))
    return {
        "asset": "farm_L",
        "center": (4.5, 4.5, 0.0),
        "parcel": [9, 9],
        "footprint": [9, 9],
        "courtyard": [4.0, 0.0, 5.0, 5.0],
        "courtyard_size": [5, 5],
        "side_courtyard": [7.0, 5.0, 2.0, 4.0],
        "rooms": {"house": [0, 0, 4, 6], "barn": [1, 5, 6, 4]},
        "rise": {"house": hridge - h["eave"], "barn": bridge - b["eave"]},
        "pitch": {"house": h["pitch"], "barn": b["pitch"]},
        "eave": {"house": h["eave"], "barn": b["eave"]},
        "ridge": {"house": hridge, "barn": bridge},
        "hay": {"y0": 6.4, "y1": 7.6, "z0": 3.7, "z1": 4.4,
                "roof_z_min": hay_roof_z, "gate_z1": 3.2,
                "inside_gable": hay_inside_gable_l()},
        "doors": {"house": [1.6, 2.6, 0.0, 2.0],
                  "barn": [5.6, 8.4, 0.0, 3.2]},
        "faces": FACE_NAMES_L,
        "marker_points": [
            ("house_door", 4.01, 2.1, 1.0),
            ("barn_gate", 7.01, 7.0, 1.6),
            ("hay", 7.07, 7.0, 4.05),
            ("hayloft", 7.005, 7.0, 4.05),
            ("chimney", 2.65, 4.45, 8.3),
            ("ridge_south", 2.0, 0.0, hridge),
            ("ridge_north", 2.0, 6.0, hridge),
            ("parcel_center", 4.5, 4.5, 0.0),
        ],
        "courtyard_markers": [
            (5.0, 0.5, 0.0), (8.5, 4.0, 0.0), (6.5, 2.5, 0.0),
            (8.0, 2.5, 0.0), (5.0, 2.0, 0.0), (8.5, 7.0, 0.0),
        ],
    }


def config_u():
    h = U_HOUSE
    b = U_BARN
    s = U_STALL
    hridge = h["eave"] + ((h["x1"] - h["x0"]) * 0.5) * math.tan(
        math.radians(h["pitch"]))
    bridge = b["eave"] + ((b["y1"] - b["y0"]) * 0.5) * math.tan(
        math.radians(b["pitch"]))
    sridge = s["eave"] + ((s["x1"] - s["x0"]) * 0.5) * math.tan(
        math.radians(s["pitch"]))
    hay_roof_z = b["eave"] + (b["y1"] - 9.2) * math.tan(
        math.radians(b["pitch"]))
    valley_z = b["eave"] + 0.5 * math.tan(math.radians(b["pitch"]))
    return {
        "asset": "farm_U",
        "center": (5.0, 5.0, 0.0),
        "parcel": [10, 10],
        "footprint": [10, 10],
        "courtyard": [4.0, 0.0, 4.0, 5.0],
        "courtyard_size": [4, 5],
        "rooms": {"house": [0, 0, 4, 6], "barn": [0, 5, 10, 5],
                  "stall": [8, 0, 2, 6]},
        "rise": {"house": hridge - h["eave"], "barn": bridge - b["eave"],
                 "stall": sridge - s["eave"]},
        "pitch": {"house": h["pitch"], "barn": b["pitch"],
                  "stall": s["pitch"]},
        "eave": {"house": h["eave"], "barn": b["eave"],
                 "stall": s["eave"]},
        "ridge": {"house": hridge, "barn": bridge, "stall": sridge},
        "run": {"house": (h["x1"] - h["x0"]) * 0.5,
                "barn": (b["y1"] - b["y0"]) * 0.5,
                "stall": (s["x1"] - s["x0"]) * 0.5},
        "hay": {"y0": 8.0, "y1": 9.2, "z0": 3.8, "z1": 4.4,
                "roof_z_min": hay_roof_z, "gate_z1": 3.0,
                "inside_gable": hay_inside_gable_u()},
        "doors": {
            "house": {"axis": "x", "at": 4.01, "lo": 1.6, "hi": 2.6,
                      "z0": 0.0, "z1": 2.0},
            "barn": {"axis": "y", "at": 4.99, "lo": 5.0, "hi": 7.0,
                     "z0": 0.0, "z1": 3.0},
            "stall": {"axis": "x", "at": 7.99, "lo": 2.4, "hi": 3.6,
                      "z0": 0.0, "z1": 2.2},
        },
        "faces": FACE_NAMES,
        "marker_points": [
            ("house_door", 4.01, 2.1, 1.0),
            ("barn_gate", 6.0, 4.99, 1.5),
            ("stall_door", 7.99, 3.0, 1.1),
            ("hay", 10.075, 8.6, 4.1),
            ("chimney", 2.6, 3.5, 8.3),
            ("ridge_south", 2.0, 0.0, hridge),
            ("ridge_north", 2.0, 6.0, hridge),
            ("parcel_center", 5.0, 5.0, 0.0),
            ("valley_nw", 3.0, 5.5, valley_z),
            ("valley_ne", 9.0, 5.5, valley_z),
        ],
        "courtyard_markers": [
            (7.5, 0.5, 0.0), (7.0, 0.8, 0.0), (7.5, 1.2, 0.0),
            (6.5, 0.5, 0.0), (7.2, 1.6, 0.0), (6.8, 1.0, 0.0),
        ],
    }


def config_for(asset):
    if asset == "farm_U":
        return config_u()
    return config_l()


def markers_for(asset, deg, frames, config):
    out = {}
    for name, x, y, z in config["marker_points"]:
        out[name] = marker(x, y, z, deg, frames, config["center"])
    out["courtyard"] = [marker(x, y, z, deg, frames, config["center"])
                        for x, y, z in config["courtyard_markers"]]
    return out


def main():
    asset = asset_name()
    if asset not in ("farm_L", "farm_U"):
        raise SystemExit("asset not implemented: " + asset)
    config = config_for(asset)
    root = os.path.join(out_root(), asset)
    os.makedirs(root, exist_ok=True)
    index = {
        "version": "v4-farmstead-iso/1",
        "asset": asset,
        "rotations": list(ROTS),
        "parcel": config["parcel"],
        "courtyard": config["courtyard"],
        "courtyard_size": config["courtyard_size"],
        "footprint": config["footprint"],
        "faces": {str(k): config["faces"][k] for k in config["faces"]},
        "rooms": config["rooms"],
        "rise": config["rise"],
        "pitch": config["pitch"],
        "eave": config["eave"],
        "ridge": config["ridge"],
        "hay": config["hay"],
        "doors": config["doors"],
    }
    if "side_courtyard" in config:
        index["side_courtyard"] = config["side_courtyard"]
    if "run" in config:
        index["run"] = config["run"]
    if asset == "farm_U":
        index["center"] = list(config["center"])
    for deg in ROTS:
        groups = rotated_groups(asset, deg, config["center"])
        frames = frame_for(groups)
        sc, cam = reset_scene()
        render_groups = [{"faces": [{"fid": f["fid"], "proj": f["proj"]}
                                    for f in g["faces"]]} for g in groups]
        objs = build_objects(sc, render_groups, "%s_%d" % (asset, deg))
        folder = os.path.join(root, str(deg))
        os.makedirs(folder, exist_ok=True)
        exr = os.path.join(folder, "render.exr")
        ids, bad_alpha, bad_id = render_ids(sc, cam, frames, exr)
        remove_objects(objs)
        with open(os.path.join(folder, "raw.bin"), "wb") as fh:
            fh.write(bytes(ids))
        meta = {
            "rotation": deg,
            "size": [frames["w"], frames["h"]],
            "u0": frames["u0"], "v0": frames["v0"],
            "parcel": config["parcel"],
            "footprint": config["footprint"],
            "courtyard": config["courtyard"],
            "rise": config["rise"],
            "pitch": config["pitch"],
            "eave": config["eave"],
            "ridge": config["ridge"],
            "hay": config["hay"],
            "doors": config["doors"],
            "faces": {str(k): config["faces"][k] for k in config["faces"]},
            "bad_alpha_px": bad_alpha,
            "bad_id_px": bad_id,
            "scale": {"tile_w": 32, "tile_h": 16,
                      "height_px_per_unit": 9},
        }
        if "side_courtyard" in config:
            meta["side_courtyard"] = config["side_courtyard"]
        if "run" in config:
            meta["run"] = config["run"]
        if asset == "farm_U":
            meta["center"] = list(config["center"])
        polys, depths, normals, roles = {}, {}, {}, {}
        for g in groups:
            for f in g["faces"]:
                key = str(f["fid"])
                pp = [pixel(p, frames) for p in f["proj"]]
                polys.setdefault(key, []).append(pp)
                depths.setdefault(key, []).append(
                    sum(p[2] for p in f["proj"]) / len(f["proj"]))
                normals.setdefault(key, []).append(
                    [round(v, 6) for v in f["normal"]])
                roles.setdefault(key, []).append(g["name"])
        meta["faces_px"] = polys
        meta["faces_depth"] = depths
        meta["faces_normal"] = normals
        meta["faces_role"] = roles
        meta["audit"] = [
            {"name": g["name"],
             "interior": [round(v, 6) for v in g["interior"]],
             "faces": [{"fid": f["fid"],
                        "center": [round(v, 6) for v in f["center"]],
                        "normal": [round(v, 6) for v in f["normal"]],
                        "kind": f["kind"]} for f in g["faces"]]}
            for g in groups]
        meta["markers"] = markers_for(asset, deg, frames, config)
        with open(os.path.join(folder, "meta.json"), "w",
                  encoding="utf-8") as fh:
            json.dump(meta, fh, indent=2, sort_keys=True)
        index[str(deg)] = meta
        print("VIEW", asset, deg, "size", frames["w"], frames["h"],
              "bad", bad_alpha, bad_id)
    with open(os.path.join(root, "index.json"), "w",
              encoding="utf-8") as fh:
        json.dump(index, fh, indent=2, sort_keys=True)
    print("FARMSTEAD_BAKE_OK", root)


if __name__ == "__main__":
    main()
