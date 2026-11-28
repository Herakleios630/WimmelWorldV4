"""Projection comparison: one 6x6 house in cabinet, 2:1 diamond, 2:1 axis.

Each view is projected into screen pixels (u, v) plus a depth d, rendered by a
top-down orthographic camera at 1 unit = 1 px. Face-ID emission gives exact
masks; the compose script adds the ground tile grid.

Run:
  blender.exe -b --factory-startup -P build_projections.py -- --out <dir>
"""

import bpy
import json
import math
import os
import sys

MARGIN = 12
GROUND_MIN = -1
GROUND_MAX = 7
HOUSE = 6
FACE_NAMES = {
    1: "wall_south", 2: "wall_north", 3: "wall_east", 4: "wall_west",
    5: "roof_front", 6: "roof_back", 7: "gable_east", 8: "gable_west",
    20: "ground",
}
PROJECTIONS = ("cabinet", "iso", "y2")
ROTATIONS = (0, 90, 180, 270)


def out_root():
    args = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
    if "--out" in args:
        return args[args.index("--out") + 1]
    return os.path.join(os.path.dirname(os.path.abspath(__file__)), "proj")


def project(proj, x, y, z):
    if proj == "cabinet":
        return (x * 16.0, -y * 16.0 + 9.0 * z, y + z)
    if proj == "iso":
        return ((x - y) * 16.0, -(x + y) * 8.0 + 9.0 * z, x + y + z)
    if proj == "y2":
        return (x * 32.0, -y * 16.0 + 9.0 * z, y + z)
    raise ValueError(proj)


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


def house_faces(proj, deg):
    def p(x, y, z):
        xr, yr = rotate(x, y, deg)
        return project(proj, xr, yr, z)

    return {
        1: [p(0, 6, 0), p(6, 6, 0), p(6, 6, 4), p(0, 6, 4)],
        2: [p(6, 0, 0), p(0, 0, 0), p(0, 0, 4), p(6, 0, 4)],
        3: [p(6, 0, 0), p(6, 6, 0), p(6, 6, 4), p(6, 0, 4)],
        4: [p(0, 6, 0), p(0, 0, 0), p(0, 0, 4), p(0, 6, 4)],
        5: [p(-0.125, 3, 8.5), p(6.125, 3, 8.5), p(6.125, 6, 4), p(-0.125, 6, 4)],
        6: [p(-0.125, 0, 4), p(6.125, 0, 4), p(6.125, 3, 8.5), p(-0.125, 3, 8.5)],
        7: [p(6, 0, 4), p(6, 6, 4), p(6, 3, 8.5)],
        8: [p(0, 6, 4), p(0, 0, 4), p(0, 3, 8.5)],
    }


def ground_face(proj, deg):
    def p(x, y):
        xr, yr = rotate(x, y, deg)
        return project(proj, xr, yr, -0.02)

    return [p(GROUND_MIN, GROUND_MIN), p(GROUND_MAX, GROUND_MIN),
            p(GROUND_MAX, GROUND_MAX), p(GROUND_MIN, GROUND_MAX)]


def footprint_bounds(proj, deg):
    pts = []
    for x, y in ((0, 0), (HOUSE, 0), (HOUSE, HOUSE), (0, HOUSE)):
        xr, yr = rotate(x, y, deg)
        u, v, _ = project(proj, xr, yr, 0.0)
        pts.append((u, v))
    us = [p[0] for p in pts]
    vs = [p[1] for p in pts]
    return {"u": min(us), "v": min(vs), "w": max(us) - min(us),
            "h": max(vs) - min(vs)}


def frame_for(proj, deg):
    us, vs = [], []
    groups = [house_faces(proj, deg), {20: ground_face(proj, deg)}]
    for group in groups:
        for verts in group.values():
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
    colour = (face_id / 32.0, 0.0, 0.0, 1.0)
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


def build_objects(sc, groups, tag):
    objs = []
    for face_id, verts in groups.items():
        me = bpy.data.meshes.new("%s_%02d" % (tag, face_id))
        me.from_pydata(verts, [], [list(range(len(verts)))])
        me.update()
        ob = bpy.data.objects.new("%s_%02d" % (tag, face_id), me)
        sc.collection.objects.link(ob)
        ob.data.materials.append(make_mat(face_id))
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
        raise RuntimeError("bad pixel count %d for %s" % (len(px), path))
    ids = bytearray(w * h)
    bad_alpha = 0
    bad_id = 0
    for i in range(w * h):
        a = px[i * 4 + 3]
        if a < 0.5:
            continue
        if abs(a - 1.0) > 0.01:
            bad_alpha += 1
        r = px[i * 4] * 32.0
        v = int(round(r))
        if abs(r - v) > 0.05 or v not in FACE_NAMES:
            bad_id += 1
            v = 0
        ids[i] = v
    bpy.data.images.remove(img)
    return ids, bad_alpha, bad_id


def main():
    root = out_root()
    index = {"version": "v4-proj/1", "projections": {}, "rotations": list(ROTATIONS)}
    for proj in PROJECTIONS:
        index["projections"][proj] = {}
        for deg in ROTATIONS:
            frame = frame_for(proj, deg)
            sc, cam = reset_scene()
            groups = house_faces(proj, deg)
            groups[20] = ground_face(proj, deg)
            objs = build_objects(sc, groups, "%s_%d" % (proj, deg))
            folder = os.path.join(root, proj, str(deg))
            os.makedirs(folder, exist_ok=True)
            exr = os.path.join(folder, "render.exr")
            ids, bad_alpha, bad_id = render_ids(sc, cam, frame, exr)
            remove_objects(objs)
            with open(os.path.join(folder, "raw.bin"), "wb") as fh:
                fh.write(bytes(ids))
            fbin = os.path.join(folder, "raw.bin")
            meta = {
                "projection": proj, "rotation": deg,
                "size": [frame["w"], frame["h"]],
                "u0": frame["u0"], "v0": frame["v0"],
                "footprint": footprint_bounds(proj, deg),
                "faces": {str(k): FACE_NAMES[k] for k in FACE_NAMES},
                "bad_alpha_px": bad_alpha, "bad_id_px": bad_id,
                "raw_bytes": os.path.getsize(fbin),
                "scale": {"tile_w": 16 if proj == "cabinet" else 32,
                          "tile_h": 16, "height_px_per_unit": 9},
                "house": [6, 6], "storeys": 2, "roof": "gable_h",
                "formula": {
                    "cabinet": "u=x*16, v=-y*16+9z, d=y+z",
                    "iso": "u=(x-y)*16, v=-(x+y)*8+9z, d=x+y+z",
                    "y2": "u=x*32, v=-y*16+9z, d=y+z"
                }[proj]
            }
            with open(os.path.join(folder, "meta.json"), "w", encoding="utf-8") as fh:
                json.dump(meta, fh, indent=2, sort_keys=True)
            index["projections"][proj][str(deg)] = meta
            print("VIEW", proj, deg, "size", frame["w"], frame["h"],
                  "bad", bad_alpha, bad_id)
    with open(os.path.join(root, "index.json"), "w", encoding="utf-8") as fh:
        json.dump(index, fh, indent=2, sort_keys=True)
    print("PROJECTIONS_OK", root)


if __name__ == "__main__":
    main()
