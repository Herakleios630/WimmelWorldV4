"""Compose projection comparisons: face-ID images, ground grid, contact sheets."""

import json
from pathlib import Path

from PIL import Image, ImageDraw

ROOT = Path(__file__).resolve().parent
PROJ = ROOT / "proj"
SHEETS = PROJ / "sheets"
FACE = {
    0: (0, 0, 0, 0),
    1: (217, 201, 163, 255), 2: (180, 168, 140, 255),
    3: (200, 186, 150, 255), 4: (160, 148, 124, 255),
    5: (200, 85, 46, 255), 6: (142, 58, 32, 255),
    7: (224, 210, 176, 255), 8: (184, 168, 132, 255),
    20: (74, 96, 62, 255),
}
GROUND = 20
GRID = (38, 54, 34, 200)
FOOT = (150, 220, 140, 255)
ROTS = (0, 90, 180, 270)
TITLES = {
    "cabinet": "Kabinett · Boden 1:1 (16×16), stehende Höhe",
    "iso": "A · 2:1 Diamant (Yaw 45°, 30°, Kachel 32×16)",
    "y2": "B · 2:1 achsenparallel (y×0,5, Kachel 32×16)",
}


def project(proj, x, y, z):
    if proj == "cabinet":
        return x * 16.0, -y * 16.0 + 9.0 * z
    if proj == "iso":
        return (x - y) * 16.0, -(x + y) * 8.0 + 9.0 * z
    if proj == "y2":
        return x * 32.0, -y * 16.0 + 9.0 * z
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


def load_view(proj, deg):
    folder = PROJ / proj / str(deg)
    meta = json.loads((folder / "meta.json").read_text(encoding="utf-8"))
    w, h = meta["size"]
    raw = (folder / "raw.bin").read_bytes()
    if len(raw) != w * h:
        raise SystemExit("bad raw size %s/%s" % (proj, deg))
    top = bytearray(w * h)
    for y in range(h):
        src = (h - 1 - y) * w
        dst = y * w
        top[dst:dst + w] = raw[src:src + w]
    return meta, top


def face_image(meta, ids):
    w, h = meta["size"]
    img = Image.new("RGBA", (w, h), (0, 0, 0, 0))
    px = img.load()
    for y in range(h):
        base = y * w
        for x in range(w):
            fid = ids[base + x]
            if fid:
                px[x, y] = FACE.get(fid, (255, 0, 255, 255))
    return img


def ground_mask(meta, ids):
    w, h = meta["size"]
    img = Image.new("L", (w, h), 0)
    px = img.load()
    for y in range(h):
        base = y * w
        for x in range(w):
            if ids[base + x] == GROUND:
                px[x, y] = 255
    return img


def grid_overlay(meta):
    w, h = meta["size"]
    u0, v0 = meta["u0"], meta["v0"]
    proj = meta["projection"]
    deg = meta["rotation"]
    img = Image.new("RGBA", (w, h), (0, 0, 0, 0))
    px = img.load()

    def put(u, v, colour):
        x = int(round(u - u0))
        y = int(round((v0 + h) - v))
        if 0 <= x < w and 0 <= y < h:
            px[x, y] = colour

    def line(x0, y0, x1, y1, colour):
        length = max(1.0, ((x1 - x0) ** 2 + (y1 - y0) ** 2) ** 0.5)
        steps = int(length * 4)
        for i in range(steps + 1):
            t = i / float(max(1, steps))
            xr, yr = rotate(x0 + (x1 - x0) * t, y0 + (y1 - y0) * t, deg)
            u, v = project(proj, xr, yr, 0.0)
            put(u, v, colour)

    for k in range(-1, 8):
        line(k, -1, k, 7, GRID)
        line(-1, k, 7, k, GRID)
    for k in (0, 6):
        line(k, -1, k, 7, FOOT)
        line(-1, k, 7, k, FOOT)
    return img


def measure(meta, ids):
    w, h = meta["size"]
    x0, y0, x1, y1 = w, h, -1, -1
    counts = {}
    for y in range(h):
        base = y * w
        for x in range(w):
            fid = ids[base + x]
            if 1 <= fid <= 8:
                counts[fid] = counts.get(fid, 0) + 1
                x0, y0 = min(x0, x), min(y0, y)
                x1, y1 = max(x1, x), max(y1, y)
    if x1 < 0:
        return None
    wall = sum(counts.get(i, 0) for i in (1, 2, 3, 4))
    roof = sum(counts.get(i, 0) for i in (5, 6))
    return {
        "sprite": [x0, y0, x1 - x0 + 1, y1 - y0 + 1],
        "wall_px": wall, "roof_px": roof,
        "ratio": round((y1 - y0 + 1) / float(x1 - x0 + 1), 3),
    }


def compose_view(proj, deg):
    meta, ids = load_view(proj, deg)
    base = face_image(meta, ids)
    grid = grid_overlay(meta)
    mask = ground_mask(meta, ids)
    gpx = grid.load()
    bpx = base.load()
    mpx = mask.load()
    w, h = meta["size"]
    for y in range(h):
        for x in range(w):
            if mpx[x, y] and gpx[x, y][3]:
                bpx[x, y] = gpx[x, y]
    return meta, base, measure(meta, ids)


def sheet(proj, views):
    cells = []
    for deg in ROTS:
        meta, img, m = views[deg]
        cells.append((deg, meta, img, m))
    m0 = views[0][2]
    fp = views[0][0]["footprint"]
    footer = ("Footprint %.0f×%.0f px  ·  Sprite %d×%d  ·  Verhältnis %.2f  ·  "
              "Wandhöhe 36 px  ·  Boden %s") % (
        fp["w"], fp["h"], m0["sprite"][2], m0["sprite"][3],
        m0["ratio"], "1:1" if proj == "cabinet" else "2:1")
    labels = ["rot %d°  ·  Sprite %d×%d px" % (
        deg, m["sprite"][2], m["sprite"][3]) for deg, _, _, m in cells]
    probe = ImageDraw.Draw(Image.new("RGB", (1, 1)))
    text_w = max(probe.textlength(t) for t in labels +
                 [footer, TITLES[proj]])
    cw = max(max(img.width for _, _, img, _ in cells),
             int(text_w) + 12) + 16
    ch = max(img.height for _, _, img, _ in cells) + 24
    pad = 10
    head = 34
    foot = 30
    sw = max(2 * cw + 3 * pad, int(text_w) + 2 * pad)
    sh = head + 2 * ch + 3 * pad + foot
    out = Image.new("RGBA", (sw, sh), (18, 21, 26, 255))
    draw = ImageDraw.Draw(out)
    draw.text((pad, 9), TITLES[proj], fill=(220, 180, 110, 255))
    for i, (deg, meta, img, m) in enumerate(cells):
        col = i % 2
        row = i // 2
        cx = pad + col * (cw + pad)
        cy = head + row * (ch + pad)
        draw.rectangle([cx, cy, cx + cw - 1, cy + ch - 1],
                       outline=(45, 52, 62, 255))
        ix = cx + (cw - img.width) // 2
        iy = cy + 18 + (ch - 18 - img.height) // 2
        out.alpha_composite(img, (ix, iy))
        draw.text((cx + 6, cy + 4), labels[i], fill=(160, 175, 190, 255))
    draw.text((pad, sh - foot + 8), footer, fill=(140, 152, 166, 255))
    SHEETS.mkdir(parents=True, exist_ok=True)
    path = SHEETS / (proj + ".png")
    out.convert("RGB").save(path)
    return path


def write_html(index):
    rows = []
    for proj in ("cabinet", "iso", "y2"):
        m0 = index["projections"][proj]["0"]
        fp = m0["footprint"]
        rows.append(
            "<tr><td>%s</td><td>%.0f×%.0f</td><td>%s</td>"
            "<td>%s</td></tr>" % (
                TITLES[proj], fp["w"], fp["h"],
                "2:1" if proj != "cabinet" else "1:1",
                "symmetrisch" if proj == "iso" else
                ("—" if proj == "cabinet" else "nicht symmetrisch")))
    html = """<!DOCTYPE html>
<html lang="de"><head><meta charset="utf-8">
<title>Projektionsvergleich · Hauskit POC</title>
<style>
body{margin:0;background:#15181d;color:#d9dee6;font:13px/1.5 Consolas,monospace}
header{padding:12px 18px;border-bottom:1px solid #2c333d}
h1{font-size:16px;margin:0;color:#d9a24a}
main{padding:16px 18px;max-width:1100px}
.sheet{margin:18px 0;padding:10px;background:#1e232b;border:1px solid #2c333d;
       border-radius:6px}
img{max-width:100%;display:block;image-rendering:pixelated}
table{border-collapse:collapse;margin:10px 0}
td,th{border:1px solid #2c333d;padding:4px 8px;text-align:left}
th{color:#d9a24a}
p{color:#8d98a7}
</style></head><body>
<header><h1>Projektionsvergleich — identisches 6×6-Haus, vier Rotationen</h1></header>
<main>
<p>Dasselbe 6×6-Haus (2 Geschosse, Satteldach) in drei Projektionen.
Bodengitter und Footprint sind eingezeichnet. Die Simulation bleibt in
Kachelkoordinaten; nur die Bildschirmprojektion unterscheidet sich.</p>
<table><tr><th>Variante</th><th>Footprint</th><th>Boden</th>
<th>90°-Rotation</th></tr>__ROWS__</table>
<div class="sheet"><img src="blockout/proj/sheets/cabinet.png" alt="Kabinett"></div>
<div class="sheet"><img src="blockout/proj/sheets/iso.png" alt="2:1 Diamant"></div>
<div class="sheet"><img src="blockout/proj/sheets/y2.png" alt="2:1 achsenparallel"></div>
<p>Hinweis: Die Bilder zeigen Face-IDs, nicht die finale Index-Art. Es geht um
Silhouette, Footprint, Tiefenwirkung und Rotation. A (Diamant) liefert für alle
vier Rotationen dieselbe Framegröße; B (achsenparallel) ist bei 0°/180° flacher
als bei 90°/270°.</p>
</main></body></html>"""
    html = html.replace("__ROWS__", "".join(rows))
    target = ROOT.parent / "projection_compare.html"
    target.write_text(html, encoding="utf-8")
    print("HTML", target)


def main():
    index = json.loads((PROJ / "index.json").read_text(encoding="utf-8"))
    for proj in ("cabinet", "iso", "y2"):
        views = {}
        for deg in ROTS:
            meta, img, m = compose_view(proj, deg)
            views[deg] = (meta, img, m)
            folder = PROJ / proj / str(deg)
            img.save(folder / "view.png")
        print("SHEET", sheet(proj, views))
    write_html(index)


if __name__ == "__main__":
    main()
