import bpy
import json
import math
import os
import sys

MARGIN = 14
STOREY = 2.4
TAN56 = math.tan(math.radians(56.0))
ROTS = (0, 90, 180, 270)
SIZE_DEFS = {
    "S": {"width": 3, "depths": [5, 6], "storeys": [1, 2, 3]},
    "M": {"width": 4, "depths": [6, 8], "storeys": [1, 2, 3, 4]},
    "L": {"width": 4, "depths": [7, 9], "storeys": [2, 3, 4]},
    "XL": {"width": 5, "depths": [9, 12], "storeys": [3, 4, 5]},
}
VARIANTS = []
for _size, _defn in SIZE_DEFS.items():
    for _depth in _defn["depths"]:
        for _storeys in _defn["storeys"]:
            VARIANTS.append((_size + str(_depth) + "-" + str(_storeys),
                             _size, _depth, _storeys))
VARIANT_DEFS = {
    key: (size, depth, storeys)
    for key, size, depth, storeys in VARIANTS
}
FACE_NAMES = {
    1: "wall_south", 2: "wall_north", 3: "wall_east", 4: "wall_west",
    5: "roof_front", 6: "roof_back", 7: "gable_south", 8: "gable_north",
    20: "ground", 34: "chimney", 37: "door",
}
DOOR_W = 14
DOOR_H = 16
PLATE_PAD = 0.5
WALL_SCALE = math.hypot(16.0, 8.0)


def out_root():
    args = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
    if "--out" in args:
        return os.path.abspath(args[args.index("--out") + 1])
    return os.path.join(os.path.dirname(os.path.abspath(__file__)),
                        "proj", "row_iso")


def pick_variants():
    args = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
    if "--variant" in args:
        value = args[args.index("--variant") + 1].upper()
        if value not in VARIANT_DEFS:
            raise ValueError("unknown variant " + value)
        return [value]
    if "--size" in args:
        value = args[args.index("--size") + 1].upper()
        if value not in SIZE_DEFS:
            raise ValueError("unknown size " + value)
        return [key for key, size, _depth, _storeys in VARIANTS
                if size == value]
    return [key for key, _size, _depth, _storeys in VARIANTS]


def dims(variant):
    size, depth, storeys = VARIANT_DEFS[variant]
    w = SIZE_DEFS[size]["width"]
    return size, w, depth, storeys


def variant_meta(variant):
    size, depth, storeys = VARIANT_DEFS[variant]
    w = SIZE_DEFS[size]["width"]
    d = depth
    h = storeys * STOREY
    rise = (w * 0.5) * TAN56
    door_tx = max(0, min(w - 1, w // 2))
    door_dx = int(round((door_tx + 0.5) * WALL_SCALE - DOOR_W / 2.0))
    return {
        "key": variant,
        "size_key": size,
        "depth": depth,
        "size": {"w": w, "d": d, "storeys": storeys},
        "footprint": [w, d],
        "storeys": storeys,
        "storey_height": STOREY,
        "height": h,
        "rise": rise,
        "door_tile": [door_tx, d - 1],
        "door_dir": [0, 1],
        "door_uv": [door_dx, 0, DOOR_W, DOOR_H],
        "wall_scale": WALL_SCALE,
        "chimney": {
            "center": [w * 0.5, d * 0.78],
            "tile": [int(w * 0.5), int(d * 0.78)],
            "top_z": h + rise + 0.8,
            "base_z": h + rise - 0.7,
        },
    }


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


def faces_for(variant, deg):
    _, w, d, storeys = dims(variant)
    h = storeys * STOREY
    rise = (w * 0.5) * TAN56
    interior = (w * 0.5, d * 0.5, h * 0.5)
    roof_ref = (w * 0.5, d * 0.5, h)
    faces = []

    def p(x, y, z):
        xr, yr = rotate(x, y, deg, w, d)
        return project(xr, yr, z)

    def q(x, y, z):
        xr, yr = rotate(x, y, deg, w, d)
        return (xr, yr, z)

    def quad(fid, pts, ref=interior):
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
        if fid != 20:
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

    def box(fid, x0, x1, y0, y1, z0, z1):
        ref = ((x0 + x1) * 0.5, (y0 + y1) * 0.5, (z0 + z1) * 0.5)
        quad(fid, [(x0, y0, z0), (x1, y0, z0), (x1, y1, z0),
                   (x0, y1, z0)], ref)
        quad(fid, [(x0, y0, z1), (x1, y0, z1), (x1, y1, z1),
                   (x0, y1, z1)], ref)
        quad(fid, [(x0, y0, z0), (x1, y0, z0), (x1, y0, z1),
                   (x0, y0, z1)], ref)
        quad(fid, [(x1, y1, z0), (x0, y1, z0), (x0, y1, z1),
                   (x1, y1, z1)], ref)
        quad(fid, [(x1, y0, z0), (x1, y1, z0), (x1, y1, z1),
                   (x1, y0, z1)], ref)
        quad(fid, [(x0, y1, z0), (x0, y0, z0), (x0, y0, z1),
                   (x0, y1, z1)], ref)

    pad = PLATE_PAD
    quad(20, [(-pad, -pad, -0.02), (w + pad, -pad, -0.02),
              (w + pad, d + pad, -0.02), (-pad, d + pad, -0.02)])
    quad(1, [(0, d, 0), (w, d, 0), (w, d, h), (0, d, h)])
    quad(2, [(0, 0, 0), (w, 0, 0), (w, 0, h), (0, 0, h)])
    quad(3, [(w, 0, 0), (w, d, 0), (w, d, h), (w, 0, h)])
    quad(4, [(0, d, 0), (0, 0, 0), (0, 0, h), (0, d, h)])
    quad(5, [(w, 0, h), (w, d, h),
             (w * 0.5, d, h + rise), (w * 0.5, 0, h + rise)], roof_ref)
    quad(6, [(0, d, h), (0, 0, h),
             (w * 0.5, 0, h + rise), (w * 0.5, d, h + rise)], roof_ref)
    quad(7, [(0, d, h), (w, d, h), (w * 0.5, d, h + rise)])
    quad(8, [(0, 0, h), (w, 0, h), (w * 0.5, 0, h + rise)])
    cx, cy, hs = w * 0.5, d * 0.78, 0.25
    box(34, cx - hs, cx + hs, cy - hs, cy + hs,
        h + rise - 0.7, h + rise + 0.8)
    return faces


def frame_for(variant, deg):
    us, vs = [], []
    for _, verts, _normal in faces_for(variant, deg):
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
    for i, (fid, verts, normal) in enumerate(faces):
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


def bbox_px(points):
    xs = [p[0] for p in points]
    ys = [p[1] for p in points]
    return {"x0": min(xs), "y0": min(ys), "x1": max(xs), "y1": max(ys)}


def view_meta(variant, deg, frame, faces, bad_alpha, bad_id):
    size_key, w, d, storeys = dims(variant)
    vm = variant_meta(variant)
    h = storeys * STOREY
    rise = (w * 0.5) * TAN56
    chimney_center = vm["chimney"]["center"]
    polys = {}
    depths = {}
    normals = {}
    for fid, verts, normal in faces:
        pts = []
        total = 0.0
        for u, v, depth in verts:
            pts.append([round(u - frame["u0"], 2),
                        round((frame["v0"] + frame["h"]) - v, 2)])
            total += depth
        polys.setdefault(str(fid), []).append(pts)
        depths.setdefault(str(fid), []).append(total / len(verts))
        normals.setdefault(str(fid), []).append(normal)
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
    for _, verts, _normal in faces:
        for u, v, _depth in verts:
            env_pts.append([u - frame["u0"],
                            (frame["v0"] + frame["h"]) - v])
    meta = {
        "rotation": deg,
        "variant": variant,
        "size_key": size_key,
        "depth": vm["depth"],
        "size_meta": vm["size"],
        "house_size": size_key,
        "size": [frame["w"], frame["h"]],
        "u0": frame["u0"], "v0": frame["v0"],
        "footprint": [w, d],
        "storeys": storeys,
        "storey_height": STOREY,
        "height": h,
        "rise": rise,
        "door_tile": vm["door_tile"],
        "door_dir": vm["door_dir"],
        "door_uv": vm["door_uv"],
        "wall_scale": WALL_SCALE,
        "chimney": vm["chimney"],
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
    meta["faces_px"] = polys
    meta["faces_depth"] = depths
    meta["faces_normal"] = normals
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
    index["version"] = "v1-row-iso/4"
    index["rotations"] = list(ROTS)
    index["faces"] = {str(k): FACE_NAMES[k] for k in FACE_NAMES}
    index["sizes"] = {
        size: {
            "width": defn["width"],
            "depths": list(defn["depths"]),
            "storeys": list(defn["storeys"]),
            "footprints": [[defn["width"], depth]
                           for depth in defn["depths"]],
            "variants": [key for key, sk, _dp, _st in VARIANTS
                         if sk == size],
        }
        for size, defn in SIZE_DEFS.items()
    }
    if "variants" not in index:
        index["variants"] = {}
    for variant in pick_variants():
        size_key, w, d, storeys = dims(variant)
        variant_entry = dict(variant_meta(variant))
        variant_entry["views"] = {}
        for deg in ROTS:
            frame = frame_for(variant, deg)
            sc, cam = reset_scene()
            faces = faces_for(variant, deg)
            objs = build_objects(sc, faces, "row_%s_%d" % (variant, deg))
            folder = os.path.join(root, variant, str(deg))
            os.makedirs(folder, exist_ok=True)
            exr = os.path.join(folder, "render.exr")
            ids, bad_alpha, bad_id = render_ids(sc, cam, frame, exr)
            remove_objects(objs)
            with open(os.path.join(folder, "raw.bin"), "wb") as fh:
                fh.write(bytes(ids))
            meta = view_meta(variant, deg, frame, faces, bad_alpha, bad_id)
            with open(os.path.join(folder, "meta.json"), "w",
                      encoding="utf-8") as fh:
                json.dump(meta, fh, indent=2, sort_keys=True)
            variant_entry["views"][str(deg)] = meta
            print("VIEW ROW", variant, deg, "size", frame["w"], frame["h"],
                  "bad", bad_alpha, bad_id)
        index["variants"][variant] = variant_entry
    with open(index_path, "w", encoding="utf-8", newline="\n") as fh:
        json.dump(index, fh, indent=2, sort_keys=True)
    print("ROW_ISO_OK", root)


if __name__ == "__main__":
    main()
