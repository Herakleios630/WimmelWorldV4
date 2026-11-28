"""B1 blockout: 6x6 house, two storeys, gable_h, cabinet projection.

Renders a face-ID map per view with Cycles (1 sample, emission, no AA) and
writes raw ID buffers for the PIL composer. All coordinates are tiles;
1 tile = 1 unit = 16 px at render time.

Run:
  blender.exe -b --factory-startup -P build_house.py -- --out <dir>
"""

import bpy
import json
import math
import os
import sys

K = 0.5625              # cabinet compression (9/16)
RES = 192               # 192 x 192 px
ORTHO = 12.0            # 12 units -> 16 px per unit
FRAME_X0 = -3.0         # camera frame: x in [-3, 9]
FRAME_Y0 = -5.0         # camera frame: y' in [-5, 7]
PX = 16.0
FACE_NAMES = {
    1: "wall_south",
    2: "wall_north",
    3: "wall_east",
    4: "wall_west",
    5: "roof_front",
    6: "roof_back",
    7: "gable_east",
    8: "gable_west",
    9: "eave_under",
    10: "reserved",
}


def out_dir():
    args = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
    if "--out" in args:
        return args[args.index("--out") + 1]
    return os.path.join(os.path.dirname(os.path.abspath(__file__)), "out")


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
    sc.render.resolution_x = RES
    sc.render.resolution_y = RES
    sc.render.resolution_percentage = 100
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
    cd.ortho_scale = ORTHO
    cd.clip_start = 0.01
    cd.clip_end = 100.0
    cam = bpy.data.objects.new("Cam", cd)
    sc.collection.objects.link(cam)
    cam.location = (3.0, 1.0, 10.0)
    cam.rotation_euler = (0.0, 0.0, 0.0)
    sc.camera = cam
    return sc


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
        bsdf.inputs["Base Color"].default_value = (0.0, 0.0, 0.0, 1.0)
        for name in ("Emission Color", "Emission"):
            if name in bsdf.inputs:
                bsdf.inputs[name].default_value = colour
                break
        bsdf.inputs["Emission Strength"].default_value = 1.0
        nt.links.new(bsdf.outputs["BSDF"], out.inputs["Surface"])
    mat.diffuse_color = colour
    mat.use_backface_culling = False
    return mat


def projected(angle):
    c = int(round(math.cos(angle)))
    s = int(round(math.sin(angle)))

    def p(x, y, z):
        dx, dy = x - 3.0, y - 3.0
        xr = 3.0 + dx * c - dy * s
        yr = 3.0 + dx * s + dy * c
        return (xr, yr - K * z, z)

    faces = {
        1: [p(0, 6, 0), p(6, 6, 0), p(6, 6, 4), p(0, 6, 4)],
        2: [p(6, 0, 0), p(0, 0, 0), p(0, 0, 4), p(6, 0, 4)],
        3: [p(6, 0, 0), p(6, 6, 0), p(6, 6, 4), p(6, 0, 4)],
        4: [p(0, 6, 0), p(0, 0, 0), p(0, 0, 4), p(0, 6, 4)],
        5: [p(-0.125, 3, 8.5), p(6.125, 3, 8.5), p(6.125, 6, 4), p(-0.125, 6, 4)],
        6: [p(-0.125, 0, 4), p(6.125, 0, 4), p(6.125, 3, 8.5), p(-0.125, 3, 8.5)],
        7: [p(6, 0, 4), p(6, 6, 4), p(6, 3, 8.5)],
        8: [p(0, 6, 4), p(0, 0, 4), p(0, 3, 8.5)],
    }
    return faces


def build_objects(sc, faces, tag):
    objs = []
    for face_id, verts in faces.items():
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


def render_ids(sc, root, view_name):
    exr_path = os.path.join(root, "raw", view_name + ".exr")
    sc.render.filepath = exr_path
    bpy.context.view_layer.update()
    bpy.ops.render.render(write_still=True)
    if not os.path.exists(exr_path):
        raise RuntimeError("render file missing: " + exr_path)
    img = bpy.data.images.load(exr_path, check_existing=False)
    img.colorspace_settings.name = "Non-Color"
    px = list(img.pixels)
    if len(px) != RES * RES * 4:
        raise RuntimeError("unexpected EXR pixel count %d" % len(px))
    n = RES * RES
    ids = bytearray(n)
    bad_alpha = 0
    bad_id = 0
    for i in range(n):
        a = px[i * 4 + 3]
        if a < 0.5:
            ids[i] = 0
            continue
        if abs(a - 1.0) > 0.01:
            bad_alpha += 1
        r = px[i * 4] * 32.0
        v = int(round(r))
        if abs(r - v) > 0.05 or v < 1 or v > 10:
            bad_id += 1
            v = 0
        ids[i] = v
    bpy.data.images.remove(img)
    return ids, bad_alpha, bad_id


def main():
    root = out_dir()
    os.makedirs(os.path.join(root, "raw"), exist_ok=True)
    sc = reset_scene()
    views = [("south", 0.0), ("east", math.pi / 2), ("north", math.pi),
             ("west", -math.pi / 2)]
    all_views = {}
    for name, angle in views:
        faces = projected(angle)
        objs = build_objects(sc, faces, name)
        ids, bad_alpha, bad_id = render_ids(sc, root, name)
        remove_objects(objs)
        raw_path = os.path.join(root, "raw", name + ".bin")
        with open(raw_path, "wb") as fh:
            fh.write(bytes(ids))
        all_views[name] = {
            "rotation_deg": int(round(angle * 180.0 / math.pi)) % 360,
            "raw": "raw/%s.bin" % name,
            "bad_alpha_px": bad_alpha,
            "bad_id_px": bad_id,
        }
        print("VIEW %s rot=%d bad_alpha=%d bad_id=%d" % (
            name, all_views[name]["rotation_deg"], bad_alpha, bad_id))
    meta = {
        "version": "v4-b1/1",
        "k": K,
        "unit_px": PX,
        "res": RES,
        "ortho_scale": ORTHO,
        "frame": {"x0": FRAME_X0, "y0": FRAME_Y0, "size": ORTHO},
        "pixel_map": "u=(x-x0)*16, v=(y'-y0)*16",
        "footprint_tiles": [6, 6],
        "storeys": 2,
        "roof": "gable_h",
        "roof_rise_units": 4.5,
        "wall_units": 4.0,
        "faces": {str(i): FACE_NAMES[i] for i in sorted(FACE_NAMES)},
        "anchors": {
            "footprint_anchor_px": [48, 176],
            "door_tile": [1, 5],
            "door_center_px": [72, 171.5],
            "sort_y_px": 176,
            "eave_y_px": 140,
            "ridge_y_px": 51.5,
            "back_eave_y_px": 44,
            "footprint_top_y_px": 80,
        },
        "expected": {
            "sprite_bounds_px": [46, 44, 100, 132],
            "footprint_px": [48, 80, 96, 96],
            "wall_px": 36,
            "far_slope_px": 7.5,
            "occlusion_px": 36,
            "occlusion_tiles": 2.25,
        },
        "views": all_views,
    }
    with open(os.path.join(root, "blockout.json"), "w", encoding="utf-8") as fh:
        json.dump(meta, fh, indent=2, sort_keys=True)
    print("BLOCKOUT_OK", root)


if __name__ == "__main__":
    main()


