"""Quick L-house with shop part in 2:1 diamond projection.

Main wing 6x3, two storeys; shop wing 3x3, one storey; courtyard 3x3 with
forge, anvil, woodpile and vent. Four rotations; full shared wall closes the
junction gap.

Run:
  blender.exe -b --factory-startup -P build_l_iso.py -- --out <dir>
"""

import bpy
import json
import math
import os
import sys

MARGIN = 14
RISE = 1.5 * math.tan(math.radians(56.0))
SHOP_RISE = 1.0 * math.tan(math.radians(56.0))
FACE_NAMES = {
    1: "wall_south", 2: "wall_north", 3: "wall_east", 4: "wall_west",
    5: "roof_front", 6: "roof_back", 7: "gable_a", 8: "gable_b",
    20: "ground", 21: "courtyard", 30: "shop_window", 31: "awning",
    32: "sign", 33: "forge", 34: "chimney", 35: "anvil", 36: "woodpile",
    37: "door",
}
ROTS = (0, 90, 180, 270)
MAIN_REF = (3.0, 1.5, 2.4)
SHOP_REF = (1.5, 4.5, 1.2)


def out_root():
    args = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
    if "--out" in args:
        return args[args.index("--out") + 1]
    return os.path.join(os.path.dirname(os.path.abspath(__file__)), "proj", "l_iso")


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


def faces_for(deg):
    faces = []

    def p(x, y, z):
        xr, yr = rotate(x, y, deg)
        return project(xr, yr, z)

    def q(x, y, z):
        xr, yr = rotate(x, y, deg)
        return (xr, yr, z)

    def quad(fid, pts, ref=MAIN_REF):
        proj = [p(*pt) for pt in pts]
        a = q(*pts[0]); b = q(*pts[1]); c = q(*pts[2])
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
                cc[0] += cq[0]; cc[1] += cq[1]; cc[2] += cq[2]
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
        quad(fid, [(x0, y0, z0), (x1, y0, z0), (x1, y1, z0), (x0, y1, z0)], ref)
        quad(fid, [(x0, y0, z1), (x1, y0, z1), (x1, y1, z1), (x0, y1, z1)], ref)
        quad(fid, [(x0, y0, z0), (x1, y0, z0), (x1, y0, z1), (x0, y0, z1)], ref)
        quad(fid, [(x1, y1, z0), (x0, y1, z0), (x0, y1, z1), (x1, y1, z1)], ref)
        quad(fid, [(x1, y0, z0), (x1, y1, z0), (x1, y1, z1), (x1, y0, z1)], ref)
        quad(fid, [(x0, y1, z0), (x0, y0, z0), (x0, y0, z1), (x0, y1, z1)], ref)

    # ground patch (fixed world); courtyard (rotates with the L parcel)
    quad(20, [(-1, -1, -0.02), (7, -1, -0.02), (7, 7, -0.02), (-1, 7, -0.02)])
    quad(21, [(3, 3, 0.01), (6, 3, 0.01), (6, 6, 0.01), (3, 6, 0.01)])

    # main wing 6x3, two storeys, 2.4 m per storey (4.8 m)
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

    # shop wing 3x3, one storey, 2.4 m, ridge along y
    quad(1, [(0, 6, 0), (3, 6, 0), (3, 6, 2.4), (0, 6, 2.4)], SHOP_REF)
    quad(3, [(3, 3, 0), (3, 6, 0), (3, 6, 2.4), (3, 3, 2.4)], SHOP_REF)
    quad(4, [(0, 6, 0), (0, 3, 0), (0, 3, 2.4), (0, 6, 2.4)], SHOP_REF)
    quad(5, [(1.5, 3, 2.4 + RISE), (1.5, 6, 2.4 + RISE),
             (3, 6, 2.4), (3, 3, 2.4)], SHOP_REF)
    quad(6, [(0, 3, 2.4), (0, 6, 2.4), (1.5, 6, 2.4 + RISE),
             (1.5, 3, 2.4 + RISE)], SHOP_REF)
    quad(7, [(0, 6, 2.4), (3, 6, 2.4), (1.5, 6, 2.4 + RISE)], SHOP_REF)
    # north gable closes the shop roof against the main wall (no gap)
    quad(8, [(3, 3.001, 2.4), (0, 3.001, 2.4),
             (1.5, 3.001, 2.4 + RISE)], SHOP_REF)

    # shop front: door 0.9 x 2.0, window 0.9 x 1.2, awning, sign, gable window
    box(37, 0.8, 1.6, 6.00, 6.05, 0.0, 1.8)
    box(30, 1.9, 2.7, 6.00, 6.05, 0.9, 1.9)
    box(31, 0.4, 3.0, 5.95, 6.55, 2.0, 2.15)
    box(32, 0.15, 0.7, 6.00, 6.08, 1.5, 2.0)
    box(30, 1.15, 1.85, 6.00, 6.05, 3.0, 3.8)

    # courtyard workshop (3x3)
    box(33, 4.2, 5.2, 4.2, 5.2, 0.0, 0.8)
    box(34, 2.4, 3.0, 1.1, 1.7, 4.8, 8.3)
    box(34, 4.5, 4.9, 4.5, 4.9, 0.8, 5.0)
    box(35, 4.5, 4.9, 3.5, 3.9, 0.0, 0.4)
    box(36, 3.2, 3.8, 4.8, 5.8, 0.0, 0.7)
    return faces


def frame_for(deg):
    us, vs = [], []
    for _, verts, _normal in faces_for(deg):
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


def main():
    root = out_root()
    index = {"version": "v4-l-iso/1", "rotations": list(ROTS),
             "faces": {str(k): FACE_NAMES[k] for k in FACE_NAMES}}
    for deg in ROTS:
        frame = frame_for(deg)
        sc, cam = reset_scene()
        faces = faces_for(deg)
        objs = build_objects(sc, faces, "l_%d" % deg)
        folder = os.path.join(root, str(deg))
        os.makedirs(folder, exist_ok=True)
        exr = os.path.join(folder, "render.exr")
        ids, bad_alpha, bad_id = render_ids(sc, cam, frame, exr)
        remove_objects(objs)
        with open(os.path.join(folder, "raw.bin"), "wb") as fh:
            fh.write(bytes(ids))
        meta = {
            "rotation": deg,
            "size": [frame["w"], frame["h"]],
            "u0": frame["u0"], "v0": frame["v0"],
            "parcel": [6, 6], "courtyard": [3, 3],
            "main_storeys": 2, "shop_storeys": 1,
            "rise": RISE,
            "faces": {str(k): FACE_NAMES[k] for k in FACE_NAMES},
            "bad_alpha_px": bad_alpha, "bad_id_px": bad_id,
            "scale": {"tile_w": 32, "tile_h": 16, "height_px_per_unit": 9}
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
        smoke = []
        for sx, sy, sz in ((2.7, 1.4, 8.3), (4.7, 4.7, 5.0)):
            xr, yr = rotate(sx, sy, deg)
            u, v, d = project(xr, yr, sz)
            smoke.append([round(u - frame["u0"], 2),
                          round((frame["v0"] + frame["h"]) - v, 2)])
        meta["smoke_px"] = smoke
        with open(os.path.join(folder, "meta.json"), "w", encoding="utf-8") as fh:
            json.dump(meta, fh, indent=2, sort_keys=True)
        index[str(deg)] = meta
        print("VIEW L", deg, "size", frame["w"], frame["h"],
              "bad", bad_alpha, bad_id)
    with open(os.path.join(root, "index.json"), "w", encoding="utf-8") as fh:
        json.dump(index, fh, indent=2, sort_keys=True)
    print("L_ISO_OK", root)


if __name__ == "__main__":
    main()


