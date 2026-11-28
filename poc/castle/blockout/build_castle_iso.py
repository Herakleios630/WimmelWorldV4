import bpy
import json
import math
import os
import sys

MARGIN = 6
ROTS = (0, 90, 180, 270)
SCALE = {"tile_w": 32, "tile_h": 16, "height_px_per_unit": 9}
FACE_NAMES = {1: "wood", 3: "stone", 4: "metal", 8: "walk",
              9: "cloth", 11: "water", 13: "slit", 14: "window",
              15: "slate"}
ASSETS = ("keep", "keep_roof", "palas", "gatehouse", "chapel",
          "well_court", "flag", "flag_long")
WALL_H = 4.8

SOCKETS = {
    "keep": [(-2.5, 0.0, WALL_H), (2.5, 0.0, WALL_H),
             (0.0, -2.5, WALL_H), (0.0, 2.5, WALL_H)],
    "keep_roof": [(-2.5, 0.0, WALL_H), (2.5, 0.0, WALL_H),
                  (0.0, -2.5, WALL_H), (0.0, 2.5, WALL_H)],
    "palas": [(-4.0, 0.0, WALL_H), (4.0, 0.0, WALL_H),
              (0.0, -6.0, WALL_H), (0.0, 6.0, WALL_H)],
    "gatehouse": [(-2.0, 0.0, WALL_H), (2.0, 0.0, WALL_H)],
    "chapel": [(-1.5, 0.0, WALL_H), (1.5, 0.0, WALL_H),
               (0.0, -2.0, WALL_H), (0.0, 2.0, WALL_H)],
}

SPECS = {
    "keep": {"footprint": [5, 5], "body": 12.2, "walkway": 12.2,
             "merlons": 20, "roof": 0, "height": 14.5,
             "socket_half": [2.5, 2.5], "attach": WALL_H},
    "keep_roof": {"footprint": [5, 5], "body": 12.2, "walkway": 12.35,
                  "merlons": 0, "roof": 2.6, "height": 15.0,
                  "socket_half": [2.5, 2.5], "attach": WALL_H},
    "palas": {"footprint": [8, 12], "body": 8.6, "ridge": 12.6,
              "roof": 4.0, "height": 13.2,
              "socket_half": [4.0, 6.0], "attach": WALL_H},
    "gatehouse": {"footprint": [4, 2], "body": 7.2, "walkway": 7.2,
                  "merlons": 12, "roof": 0, "height": 7.95,
                  "arch_w": 2.0, "arch_h": 3.2, "drawbridge": 1,
                  "portcullis": 1, "socket_half": [2.0, 1.0],
                  "attach": WALL_H},
    "chapel": {"footprint": [3, 4], "body": 5.2, "ridge": 7.2,
               "roof": 2.0, "height": 10.0,
               "socket_half": [1.5, 2.0], "attach": WALL_H},
    "well_court": {"footprint": [2, 2], "body": 0.55, "height": 3.1,
                   "ring": 0.92},
    "flag": {"footprint": [1, 1], "height": 6.33, "cloth": 1},
    "flag_long": {"footprint": [1, 1], "height": 6.73, "cloth": 1},
}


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


def frame_for(faces):
    us, vs = [], []
    for _, verts, _n in faces:
        for u, v, _d in verts:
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


def audit_faces(raw_faces):
    xs, ys, zs = [], [], []
    walkway_z = None
    roof_z = None
    water_z = None
    cloth_z = None
    for _fid, verts in raw_faces:
        for pt in verts:
            xs.append(pt[0])
            ys.append(pt[1])
            zs.append(pt[2])
    for fid, verts in raw_faces:
        fz = max(pt[2] for pt in verts)
        if fid == 8:
            walkway_z = fz if walkway_z is None else max(walkway_z, fz)
        if fid == 15:
            roof_z = fz if roof_z is None else max(roof_z, fz)
        if fid == 11:
            water_z = fz if water_z is None else max(water_z, fz)
        if fid == 9:
            cloth_z = fz if cloth_z is None else max(cloth_z, fz)
    return {
        "min": [round(min(xs), 4), round(min(ys), 4), round(min(zs), 4)],
        "max": [round(max(xs), 4), round(max(ys), 4), round(max(zs), 4)],
        "size": [round(max(xs) - min(xs), 4),
                 round(max(ys) - min(ys), 4),
                 round(max(zs) - min(zs), 4)],
        "walkway_z": None if walkway_z is None else round(walkway_z, 4),
        "roof_z": None if roof_z is None else round(roof_z, 4),
        "water_z": None if water_z is None else round(water_z, 4),
        "cloth_z": None if cloth_z is None else round(cloth_z, 4),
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


def castle_geo(name, deg):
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
            add(fid, [(x0, y0, z0), (x1, y0, z0), (x1, y1, z0),
                      (x0, y1, z0)], (0, 0, -1))
        if top:
            add(fid, [(x0, y0, z1), (x1, y0, z1), (x1, y1, z1),
                      (x0, y1, z1)], (0, 0, 1))
        add(fid, [(x0, y0, z0), (x1, y0, z0), (x1, y0, z1),
                  (x0, y0, z1)], (0, -1, 0))
        add(fid, [(x1, y1, z0), (x0, y1, z0), (x0, y1, z1),
                  (x1, y1, z1)], (0, 1, 0))
        add(fid, [(x1, y0, z0), (x1, y1, z0), (x1, y1, z1),
                  (x1, y0, z1)], (1, 0, 0))
        add(fid, [(x0, y1, z0), (x0, y0, z0), (x0, y0, z1),
                  (x0, y1, z1)], (-1, 0, 0))

    def quad(fid, x0, x1, y0, y1, z):
        add(fid, [(x0, y0, z), (x1, y0, z), (x1, y1, z),
                  (x0, y1, z)], (0, 0, 1))

    def vquad(fid, axis, c, a0, a1, z0, z1, normal):
        if axis == "y":
            pts = [(a0, c, z0), (a1, c, z0), (a1, c, z1), (a0, c, z1)]
        else:
            pts = [(c, a0, z0), (c, a1, z0), (c, a1, z1), (c, a0, z1)]
        add(fid, pts, normal)

    def prism(fid, cx, cy, z0, z1, r, seg=8, cap=True):
        base, top = [], []
        for i in range(seg):
            th = 2.0 * math.pi * i / seg
            base.append((cx + r * math.cos(th), cy + r * math.sin(th), z0))
            top.append((cx + r * math.cos(th), cy + r * math.sin(th), z1))
        for i in range(seg):
            th = 2.0 * math.pi * (i + 0.5) / seg
            add(fid, [base[i], base[(i + 1) % seg], top[(i + 1) % seg],
                      top[i]], (math.cos(th), math.sin(th), 0.0))
        if cap:
            add(fid, list(reversed(base)), (0, 0, -1))
            add(fid, top, (0, 0, 1))

    def cone(fid, cx, cy, z0, z1, r, seg=8, cap=True):
        h = z1 - z0
        base = []
        for i in range(seg):
            th = 2.0 * math.pi * i / seg
            base.append((cx + r * math.cos(th), cy + r * math.sin(th), z0))
        apex = (cx, cy, z1)
        for i in range(seg):
            th = 2.0 * math.pi * (i + 0.5) / seg
            nx, ny, nz = math.cos(th), math.sin(th), r / h
            ln = math.sqrt(nx * nx + ny * ny + nz * nz)
            add(fid, [base[i], base[(i + 1) % seg], apex],
                (nx / ln, ny / ln, nz / ln))
        if cap:
            add(fid, list(reversed(base)), (0, 0, -1))

    def pyramid(fid, hx, hy, z0, z1):
        apex = (0.0, 0.0, z1)
        rise = z1 - z0
        ln = math.sqrt(rise * rise + hx * hx) or 1.0
        px = rise / ln
        wx = hx / ln
        ln = math.sqrt(rise * rise + hy * hy) or 1.0
        py = rise / ln
        wy = hy / ln
        add(fid, [(-hx, -hy, z0), (hx, -hy, z0), apex],
            (0.0, -py, wy))
        add(fid, [(hx, -hy, z0), (hx, hy, z0), apex],
            (px, 0.0, wx))
        add(fid, [(hx, hy, z0), (-hx, hy, z0), apex],
            (0.0, py, wy))
        add(fid, [(-hx, hy, z0), (-hx, -hy, z0), apex],
            (-px, 0.0, wx))

    def gable(fid, x0, x1, y0, y1, z0, z1):
        half = (x1 - x0) * 0.5
        rise = z1 - z0
        ln = math.sqrt(rise * rise + half * half) or 1.0
        pn = rise / ln
        wn = half / ln
        add(fid, [(x0, y0, z0), (x0, y1, z0), (0.0, y1, z1),
                  (0.0, y0, z1)], (-pn, 0.0, wn))
        add(fid, [(x1, y0, z0), (x1, y1, z0), (0.0, y1, z1),
                  (0.0, y0, z1)], (pn, 0.0, wn))
        add(3, [(x0, y0, z0), (x1, y0, z0), (0.0, y0, z1)], (0, -1, 0))
        add(3, [(x1, y1, z0), (x0, y1, z0), (0.0, y1, z1)], (0, 1, 0))

    def merlons(hx, hy, z0, nx, ny):
        h = 0.75
        t = 0.18
        px = [(i - (nx - 1) / 2.0) * 0.8 for i in range(nx)]
        py = [(i - (ny - 1) / 2.0) * 0.8 for i in range(ny)]
        for c in px:
            box(3, c - 0.16, c + 0.16, -hy, -hy + t, z0, z0 + h,
                bottom=False)
            box(3, c - 0.16, c + 0.16, hy - t, hy, z0, z0 + h,
                bottom=False)
        for c in py:
            box(3, -hx, -hx + t, c - 0.16, c + 0.16, z0, z0 + h,
                bottom=False)
            box(3, hx - t, hx, c - 0.16, c + 0.16, z0, z0 + h,
                bottom=False)

    def parapet(hx, hy, z0, nx, ny):
        t = 0.18
        h = 0.35
        box(3, -hx, hx, -hy, -hy + t, z0, z0 + h, bottom=False)
        box(3, -hx, hx, hy - t, hy, z0, z0 + h, bottom=False)
        box(3, -hx, -hx + t, -hy + t, hy - t, z0, z0 + h, bottom=False)
        box(3, hx - t, hx, -hy + t, hy - t, z0, z0 + h, bottom=False)
        merlons(hx, hy, z0, nx, ny)

    def windows_keep(z0):
        for z in (z0, z0 + 3.0, z0 + 6.0):
            for a in (-1.25, 1.25):
                vquad(14, "y", -2.302, a - 0.3, a + 0.3, z, z + 0.95,
                      (0, -1, 0))
                vquad(14, "y", 2.302, a - 0.3, a + 0.3, z, z + 0.95,
                      (0, 1, 0))
                vquad(14, "x", -2.302, a - 0.3, a + 0.3, z, z + 0.95,
                      (-1, 0, 0))
                vquad(14, "x", 2.302, a - 0.3, a + 0.3, z, z + 0.95,
                      (1, 0, 0))

    if name in ("keep", "keep_roof"):
        box(3, -2.5, 2.5, -2.5, 2.5, 0.0, 0.7)
        box(3, -2.3, 2.3, -2.3, 2.3, 0.7, 12.2, top=False)
        box(3, -2.35, 2.35, -2.35, 2.35, 11.9, 12.2, top=False)
        box(3, 2.3, 2.5, -0.35, 0.35, 4.55, 5.0)
        box(3, -2.5, -2.3, -0.35, 0.35, 4.55, 5.0)
        box(3, -0.35, 0.35, 2.3, 2.5, 4.55, 5.0)
        box(3, -0.35, 0.35, -2.5, -2.3, 4.55, 5.0)
        box(1, -0.75, 0.75, -2.302, -2.29, 0.7, 3.2)
        box(3, -0.92, 0.92, -2.31, -2.29, 3.2, 3.5)
        windows_keep(3.6)
        for a in (-0.75, 0.75):
            vquad(13, "y", -2.302, a - 0.06, a + 0.06, 5.2, 6.2,
                  (0, -1, 0))
            vquad(13, "y", 2.302, a - 0.06, a + 0.06, 5.2, 6.2,
                  (0, 1, 0))
        for sx in (-2.02, 2.02):
            for sy in (-2.02, 2.02):
                prism(3, sx, sy, 0.7, 12.6, 0.36, 8)
                cone(15, sx, sy, 12.6, 14.5, 0.46, 8)
        if name == "keep":
            quad(8, -2.3, 2.3, -2.3, 2.3, 12.2)
            parapet(2.3, 2.3, 12.2, 5, 5)
        else:
            pyramid(15, 2.5, 2.5, 12.2, 14.8)
            box(3, 0.9, 1.4, 0.7, 1.2, 12.4, 14.75)
            prism(4, 0.0, 0.0, 14.8, 15.0, 0.09, 6)
    elif name == "palas":
        box(3, -4.0, 4.0, -6.0, 6.0, 0.0, 0.6)
        box(3, -3.9, 3.9, -5.9, 5.9, 0.6, 8.6, top=False)
        for y in (-4.8, -2.4, 0.0, 2.4, 4.8):
            box(3, -4.0, -3.82, y - 0.24, y + 0.24, 0.6, 7.4)
            box(3, 3.82, 4.0, y - 0.24, y + 0.24, 0.6, 7.4)
        box(3, -0.35, 0.35, 5.9, 6.0, 4.55, 5.0)
        box(3, -0.35, 0.35, -6.0, -5.9, 4.55, 5.0)
        gable(15, -4.0, 4.0, -6.0, 6.0, 8.6, 12.6)
        box(15, -0.12, 0.12, -6.0, 6.0, 12.5, 12.7)
        box(1, -0.9, 0.9, -5.92, -5.89, 0.6, 3.4)
        box(3, -1.1, 1.1, -5.94, -5.89, 3.4, 3.8)
        for z in (3.0, 5.9):
            for a in (-3.6, -1.2, 1.2, 3.6):
                vquad(14, "x", -3.902, a - 0.37, a + 0.37, z, z + 1.3,
                      (-1, 0, 0))
                vquad(14, "x", 3.902, a - 0.37, a + 0.37, z, z + 1.3,
                      (1, 0, 0))
            for a in (-0.7, 0.7):
                vquad(14, "y", -5.902, a - 0.37, a + 0.37, z, z + 1.3,
                      (0, -1, 0))
                vquad(14, "y", 5.902, a - 0.37, a + 0.37, z, z + 1.3,
                      (0, 1, 0))
        box(3, 1.5, 2.1, 2.0, 2.6, 9.5, 13.2)
    elif name == "gatehouse":
        box(3, -2.0, 2.0, -1.0, 1.0, 0.0, 0.28)
        box(3, -2.0, -1.0, -0.95, 0.95, 0.28, 7.2, top=False)
        box(3, 1.0, 2.0, -0.95, 0.95, 0.28, 7.2, top=False)
        prof = (2.684, 2.981, 3.127, 3.192, 3.192, 3.127, 2.981, 2.684)
        for i, zb in enumerate(prof):
            x0 = -1.0 + i * 0.25
            box(3, x0, x0 + 0.25, -0.95, 0.95, zb, 7.2, top=False)
        quad(8, -2.0, 2.0, -0.95, 0.95, 7.2)
        quad(3, -1.0, 1.0, -0.95, 0.95, 0.02)
        parapet(2.0, 0.95, 7.2, 5, 1)
        box(1, -0.9, 0.9, -0.93, -0.87, 0.4, 3.1)
        box(4, -0.9, -0.84, -0.935, -0.87, 0.5, 3.0)
        box(4, 0.84, 0.9, -0.935, -0.87, 0.5, 3.0)
        box(4, -0.9, 0.9, -0.935, -0.87, 1.0, 1.06)
        box(4, -0.9, 0.9, -0.935, -0.87, 2.5, 2.56)
        for x in (-0.7, -0.35, 0.0, 0.35, 0.7):
            box(4, x - 0.045, x + 0.045, -0.99, -0.96, 1.6, 3.35)
        for z in (1.85, 2.35, 2.85):
            box(4, -0.8, 0.8, -0.99, -0.96, z, z + 0.07)
        box(4, -0.82, -0.78, -0.99, -0.96, 3.1, 5.1)
        box(4, 0.78, 0.82, -0.99, -0.96, 3.1, 5.1)
        for a in (-1.55, 1.55):
            vquad(13, "y", -0.952, a - 0.06, a + 0.06, 4.3, 5.3,
                  (0, -1, 0))
            vquad(13, "y", 0.952, a - 0.06, a + 0.06, 4.3, 5.3,
                  (0, 1, 0))
    elif name == "chapel":
        box(3, -1.5, 1.5, -2.0, 2.0, 0.0, 0.4)
        box(3, -1.4, 1.4, -1.9, 1.9, 0.4, 5.2, top=False)
        box(3, 1.4, 1.5, -0.35, 0.35, 4.55, 5.0)
        box(3, -1.5, -1.4, -0.35, 0.35, 4.55, 5.0)
        box(3, -0.35, 0.35, 1.9, 2.0, 4.55, 5.0)
        box(3, -0.35, 0.35, -2.0, -1.9, 4.55, 5.0)
        gable(15, -1.5, 1.5, -1.995, 1.995, 5.2, 7.2)
        box(1, -0.5, 0.5, -1.92, -1.89, 0.4, 2.6)
        box(3, -0.65, 0.65, -1.94, -1.89, 2.6, 3.0)
        for a in (-0.6, 0.6):
            vquad(14, "x", -1.402, a - 0.28, a + 0.28, 2.2, 3.9,
                  (-1, 0, 0))
            vquad(14, "x", 1.402, a - 0.28, a + 0.28, 2.2, 3.9,
                  (1, 0, 0))
            vquad(14, "y", 1.902, a - 0.24, a + 0.24, 2.2, 3.8,
                  (0, 1, 0))
        vquad(14, "y", -1.997, -0.25, 0.25, 5.8, 6.6, (0, -1, 0))
        box(3, -0.4, 0.4, 0.2, 1.0, 7.2, 8.4)
        pyramid(15, 0.48, 0.48, 8.4, 9.6)
        prism(4, 0.0, 0.0, 9.6, 9.98, 0.06, 6)
        box(4, -0.16, 0.16, -0.03, 0.03, 9.72, 9.78)
    elif name == "well_court":
        box(3, -1.0, 1.0, -0.82, -0.64, 0.0, 0.55)
        box(3, -1.0, 1.0, 0.64, 0.82, 0.0, 0.55)
        box(3, -1.0, -0.82, -0.64, 0.64, 0.0, 0.55)
        box(3, 0.82, 1.0, -0.64, 0.64, 0.0, 0.55)
        box(3, -1.0, 1.0, -1.0, -0.82, 0.0, 0.18)
        box(3, -1.0, 1.0, 0.82, 1.0, 0.0, 0.18)
        box(3, -1.0, -0.82, -0.82, 0.82, 0.0, 0.18)
        box(3, 0.82, 1.0, -0.82, 0.82, 0.0, 0.18)
        quad(11, -0.82, 0.82, -0.64, 0.64, 0.46)
        box(1, -0.78, -0.66, -0.05, 0.05, 0.55, 2.5)
        box(1, 0.66, 0.78, -0.05, 0.05, 0.55, 2.5)
        box(1, -0.95, 0.95, -0.05, 0.05, 2.36, 2.48)
        prism(1, 0.0, 0.0, 2.18, 2.36, 0.1, 8)
        box(4, 0.0, 0.42, -0.03, 0.03, 2.18, 2.26)
        box(4, 0.0, 0.02, -0.01, 0.01, 1.65, 2.18)
        box(1, -0.18, 0.18, 0.18, 0.48, 1.3, 1.7)
        gable(15, -1.0, 1.0, -0.62, 0.62, 2.5, 3.1)
    elif name in ("flag", "flag_long"):
        box(3, -0.5, 0.5, -0.5, 0.5, 0.0, 0.1)
        top = 6.15 if name == "flag" else 6.55
        prism(1, -0.2, 0.0, 0.1, top, 0.055, 6)
        cone(4, -0.2, 0.0, top, top + 0.18, 0.08, 6)
        if name == "flag":
            box(1, -0.18, 0.36, -0.025, 0.025, 5.7, 5.78)
            box(9, -0.15, 0.42, -0.035, 0.035, 4.55, 5.7)
        else:
            box(1, -0.18, 0.42, -0.025, 0.025, 5.4, 5.48)
            box(9, -0.15, 0.46, -0.035, 0.035, 3.9, 5.4)
    else:
        raise ValueError(name)
    return faces, socket_proj, raw_faces


def main():
    root = out_root()
    only = only_names()
    old_path = os.path.join(root, "index.json")
    old = {}
    if only is not None and os.path.exists(old_path):
        with open(old_path, "r", encoding="utf-8") as fh:
            old = json.load(fh)
    index = {"version": "v5-castle-iso/1", "assets": list(ASSETS),
             "rotations": list(ROTS),
             "walls": {"attach_height": WALL_H, "tile": 1.0},
             "faces": {str(k): FACE_NAMES[k] for k in FACE_NAMES},
             "scale": SCALE}
    for name in ASSETS:
        if only is not None and name not in only:
            if name not in old:
                raise RuntimeError("missing existing index " + name)
            index[name] = old[name]
            continue
        index[name] = {}
        for deg in ROTS:
            faces, socket_proj, raw_faces = castle_geo(name, deg)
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
    with open(os.path.join(root, "index.json"), "w",
              encoding="utf-8") as fh:
        json.dump(index, fh, indent=2, sort_keys=True)
    print("CASTLE_ISO_OK", root)


if __name__ == "__main__":
    main()

