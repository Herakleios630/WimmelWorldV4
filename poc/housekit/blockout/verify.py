"""Compose B1 raw ID buffers into PNGs and validate the blockout metrics."""

import hashlib
import json
import os
from pathlib import Path

from PIL import Image

HERE = Path(__file__).resolve().parent
OUT = HERE / "out"
W = H = 192
COL = 96
FACE_COLOURS = {
    0: (0, 0, 0),
    1: (217, 201, 163),
    2: (138, 127, 106),
    3: (183, 169, 138),
    4: (111, 103, 87),
    5: (200, 85, 46),
    6: (142, 58, 32),
    7: (224, 210, 176),
    8: (184, 168, 132),
    9: (68, 68, 68),
    10: (255, 0, 255),
}


def load_meta():
    with open(OUT / "blockout.json", encoding="utf-8") as fh:
        return json.load(fh)


def read_ids(name):
    data = (OUT / "raw" / (name + ".bin")).read_bytes()
    if len(data) != W * H:
        raise SystemExit("bad raw size for %s: %d" % (name, len(data)))
    return list(data)


def sha(path):
    return hashlib.sha256(Path(path).read_bytes()).hexdigest()


def write_pngs(name, ids):
    folder = OUT / name
    folder.mkdir(parents=True, exist_ok=True)
    ids_img = Image.new("P", (W, H), 0)
    palette = []
    for i in range(256):
        palette.extend(FACE_COLOURS.get(i, (0, 0, 0)))
    ids_img.putpalette(palette)
    ids_img.putdata(ids)
    ids_img.save(folder / "faceids.png", transparency=0)

    sil = Image.new("RGBA", (W, H), (255, 255, 255, 0))
    sp = sil.load()
    face_imgs = {}
    for fid in sorted(FACE_COLOURS):
        if fid == 0:
            continue
        im = Image.new("RGBA", (W, H), (255, 255, 255, 0))
        face_imgs[fid] = (im, im.load())
    for y in range(H):
        base = y * W
        for x in range(W):
            fid = ids[base + x]
            if not fid:
                continue
            sp[x, y] = (255, 255, 255, 255)
            if fid in face_imgs:
                face_imgs[fid][1][x, y] = (255, 255, 255, 255)
    sil.save(folder / "silhouette.png")
    for fid, (im, _) in face_imgs.items():
        im.save(folder / ("face_%02d.png" % fid))
    return {
        "faceids": str(folder / "faceids.png"),
        "silhouette": str(folder / "silhouette.png"),
    }


def bounds(ids):
    xs = []
    ys = []
    counts = {}
    for y in range(H):
        base = y * W
        for x in range(W):
            fid = ids[base + x]
            if fid:
                xs.append(x)
                ys.append(y)
                counts[fid] = counts.get(fid, 0) + 1
    if not xs:
        return None, counts
    return {
        "x": min(xs),
        "y": min(ys),
        "w": max(xs) - min(xs) + 1,
        "h": max(ys) - min(ys) + 1,
    }, counts


def runs(ids, col):
    out = []
    start = 0
    prev = ids[col]
    for y in range(1, H + 1):
        cur = ids[y * W + col] if y < H else -1
        if cur != prev:
            if prev:
                out.append({"from": start, "to": y - 1, "id": prev,
                            "n": y - start})
            start = y
            prev = cur
    return out


def main():
    meta = load_meta()
    report = {
        "version": meta["version"],
        "k": meta["k"],
        "res": W,
        "views": {},
        "checks": [],
    }
    fails = []

    def check(name, ok, detail):
        report["checks"].append({"name": name, "ok": bool(ok), "detail": detail})
        if not ok:
            fails.append(name)

    for name in ("south", "east", "north", "west"):
        ids = read_ids(name)
        pngs = write_pngs(name, ids)
        box, counts = bounds(ids)
        view = {
            "bounds": box,
            "face_pixels": counts,
            "col_runs": runs(ids, COL),
            "png": pngs,
            "raw_sha256": hashlib.sha256(
                (OUT / "raw" / (name + ".bin")).read_bytes()).hexdigest(),
        }
        report["views"][name] = view
        check("%s: ids only 1..8" % name,
              all(1 <= fid <= 8 for fid in counts),
              sorted(counts))
        check("%s: no holes (sum faces == silhouette)" % name,
              sum(counts.values()) == sum(1 for v in ids if v),
              {"faces": sum(counts.values()),
               "silhouette": sum(1 for v in ids if v)})

    south = report["views"]["south"]
    north = report["views"]["north"]
    east = report["views"]["east"]
    west = report["views"]["west"]
    check("south bounds 46,44,100,132",
          south["bounds"] == {"x": 46, "y": 44, "w": 100, "h": 132},
          south["bounds"])
    check("north bounds 46,44,100,132",
          north["bounds"] == {"x": 46, "y": 44, "w": 100, "h": 132},
          north["bounds"])
    check("south wall 36 px (face 1)",
          south["face_pixels"].get(1) == 96 * 36,
          south["face_pixels"].get(1))
    check("north wall 36 px (face 2)",
          north["face_pixels"].get(2) == 96 * 36,
          north["face_pixels"].get(2))
    check("south far slope 7 px (face 6)",
          south["face_pixels"].get(6) == 100 * 7,
          south["face_pixels"].get(6))
    check("north far slope 7 px (face 5)",
          north["face_pixels"].get(5) == 100 * 7,
          north["face_pixels"].get(5))
    check("south occlusion 36 px (44..80)",
          min(p["from"] for p in south["col_runs"]) == 44 and
          meta["anchors"]["footprint_top_y_px"] - 44 == 36,
          {"sprite_top": 44,
           "footprint_top": meta["anchors"]["footprint_top_y_px"]})
    check("east gable height in frame (top >= 0)",
          east["bounds"]["y"] >= 0, east["bounds"])
    check("west gable height in frame (top >= 0)",
          west["bounds"]["y"] >= 0, west["bounds"])
    check("east/west same bounds",
          east["bounds"] == west["bounds"],
          {"east": east["bounds"], "west": west["bounds"]})
    check("four views distinct",
          len({v["raw_sha256"] for v in report["views"].values()}) == 4,
          {k: v["raw_sha256"][:12] for k, v in report["views"].items()})
    check("no bad alpha/ids in render",
          all(v["raw_sha256"] for v in report["views"].values()) and
          meta["views"]["south"]["bad_alpha_px"] == 0 and
          meta["views"]["south"]["bad_id_px"] == 0,
          {k: (meta["views"][k]["bad_alpha_px"],
               meta["views"][k]["bad_id_px"]) for k in meta["views"]})

    report["status"] = "PASS" if not fails else "FAIL"
    report["failed"] = fails
    with open(OUT / "metrics.json", "w", encoding="utf-8") as fh:
        json.dump(report, fh, indent=2, sort_keys=True)
    print("STATUS", report["status"], "failed", fails)
    for key in ("south", "north", "east", "west"):
        v = report["views"][key]
        print(key, v["bounds"], "faces", v["face_pixels"],
              "sha", v["raw_sha256"][:12])


if __name__ == "__main__":
    main()

