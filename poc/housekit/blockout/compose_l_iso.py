"""Compose the L-house ISO sheet: face colours, ground grid, outline, metrics."""

import json
from pathlib import Path

from PIL import Image, ImageDraw

ROOT = Path(__file__).resolve().parent
ISO = ROOT / "proj" / "l_iso"
SHEETS = ROOT / "proj" / "sheets"
FACE = {
    0: (0, 0, 0, 0),
    1: (222, 208, 176, 255), 2: (190, 178, 152, 255),
    3: (208, 194, 164, 255), 4: (172, 160, 136, 255),
    5: (200, 85, 46, 255), 6: (142, 58, 32, 255),
    7: (228, 214, 182, 255), 8: (188, 172, 140, 255),
    20: (74, 96, 62, 255), 21: (128, 106, 72, 255),
    30: (120, 170, 200, 255), 31: (190, 60, 50, 255),
    32: (220, 176, 70, 255), 33: (90, 84, 78, 255),
    34: (130, 126, 118, 255), 35: (80, 84, 92, 255),
    36: (120, 88, 52, 255), 37: (92, 62, 38, 255),
}
GROUND = (20, 21)
HOUSE_IDS = set(range(1, 9)) | set(range(30, 38))
GRID = (38, 54, 34, 190)
PARCEL = (150, 220, 140, 255)
COURT = (200, 170, 110, 255)
OUTLINE = (26, 22, 18, 255)
ROTS = (0, 90, 180, 270)
TITLE = "L-Haus mit Geschäftsteil · Laden 3×3 · 2:1 Diamant (Yaw 45°, 30°)"


def project(x, y, z):
    return (x - y) * 16.0, -(x + y) * 8.0 + 9.0 * z


def load_view(deg):
    folder = ISO / str(deg)
    meta = json.loads((folder / "meta.json").read_text(encoding="utf-8"))
    w, h = meta["size"]
    raw = (folder / "raw.bin").read_bytes()
    if len(raw) != w * h:
        raise SystemExit("bad raw size %s" % deg)
    top = bytearray(w * h)
    for y in range(h):
        src = (h - 1 - y) * w
        dst = y * w
        top[dst:dst + w] = raw[src:src + w]
    return meta, top


def base_image(meta, ids):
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


def world_grid(meta, ids):
    w, h = meta["size"]
    u0, v0 = meta["u0"], meta["v0"]
    img = Image.new("RGBA", (w, h), (0, 0, 0, 0))
    px = img.load()

    def put(u, v, colour):
        x = int(round(u - u0))
        y = int(round((v0 + h) - v))
        if 0 <= x < w and 0 <= y < h and ids[y * w + x] in GROUND:
            px[x, y] = colour

    def line(x0, y0, x1, y1, colour):
        length = max(1.0, ((x1 - x0) ** 2 + (y1 - y0) ** 2) ** 0.5)
        steps = int(length * 4)
        for i in range(steps + 1):
            t = i / float(max(1, steps))
            u, v = project(x0 + (x1 - x0) * t, y0 + (y1 - y0) * t, 0.0)
            put(u, v, colour)

    for k in range(-1, 8):
        line(k, -1, k, 7, GRID)
        line(-1, k, 7, k, GRID)
    for k in (0, 6):
        line(k, -1, k, 7, PARCEL)
        line(-1, k, 7, k, PARCEL)
    return img


def outline(img, ids):
    w, h = img.size
    px = img.load()
    # dark edge outside the building/props
    for y in range(h):
        for x in range(w):
            fid = ids[y * w + x]
            if fid in HOUSE_IDS:
                continue
            if fid not in GROUND and fid != 0:
                continue
            near = False
            for dx, dy in ((1, 0), (-1, 0), (0, 1), (0, -1)):
                nx, ny = x + dx, y + dy
                if 0 <= nx < w and 0 <= ny < h and ids[ny * w + nx] in HOUSE_IDS:
                    near = True
                    break
            if near:
                px[x, y] = OUTLINE
    # courtyard edge inside the earth patch
    for y in range(h):
        for x in range(w):
            if ids[y * w + x] != 21:
                continue
            for dx, dy in ((1, 0), (-1, 0), (0, 1), (0, -1)):
                nx, ny = x + dx, y + dy
                if not (0 <= nx < w and 0 <= ny < h):
                    continue
                if ids[ny * w + nx] not in (21,):
                    px[x, y] = COURT
                    break


def measure(meta, ids):
    w, h = meta["size"]
    x0, y0, x1, y1 = w, h, -1, -1
    for y in range(h):
        for x in range(w):
            if ids[y * w + x] in HOUSE_IDS:
                x0, y0 = min(x0, x), min(y0, y)
                x1, y1 = max(x1, x), max(y1, y)
    if x1 < 0:
        return None
    return {"sprite": [x0, y0, x1 - x0 + 1, y1 - y0 + 1]}


def compose(deg):
    meta, ids = load_view(deg)
    img = base_image(meta, ids)
    grid = world_grid(meta, ids)
    img.alpha_composite(grid)
    outline(img, ids)
    return meta, img, measure(meta, ids)


def sheet(views):
    cells = [(deg, views[deg][0], views[deg][1], views[deg][2])
             for deg in ROTS]
    m0 = views[0][2]
    footer = ("Parzelle 192×96 px (6×6)  ·  Haus 6×3 / 2 Gesch. (36 px)  ·  "
              "Laden 3×3 / 1 Gesch. (18 px)  ·  Hof 3×3  ·  "
              "Sprite %d×%d") % (m0["sprite"][2], m0["sprite"][3])
    labels = ["rot %d°  ·  Sprite %d×%d" % (
        deg, m["sprite"][2], m["sprite"][3]) for deg, _, _, m in cells]
    probe = ImageDraw.Draw(Image.new("RGB", (1, 1)))
    text_w = max(probe.textlength(t) for t in labels + [footer, TITLE])
    cw = max(max(img.width for _, _, img, _ in cells),
             int(text_w) + 12) + 16
    ch = max(img.height for _, _, img, _ in cells) + 24
    pad = 10
    head = 34
    foot = 44
    sw = max(2 * cw + 3 * pad, int(text_w) + 2 * pad)
    sh = head + 2 * ch + 3 * pad + foot
    out = Image.new("RGBA", (sw, sh), (18, 21, 26, 255))
    draw = ImageDraw.Draw(out)
    draw.text((pad, 9), TITLE, fill=(220, 180, 110, 255))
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
    draw.text((pad, sh - foot + 6), footer, fill=(140, 152, 166, 255))
    draw.text((pad, sh - foot + 22),
              "Laden: Fenster blau, Markise rot, Schild gelb  ·  "
              "Hof: Esse, Kamin, Amboss, Holzstapel",
              fill=(120, 132, 146, 255))
    SHEETS.mkdir(parents=True, exist_ok=True)
    path = SHEETS / "l_iso.png"
    out.convert("RGB").save(path)
    return path


def write_html():
    html = """<!DOCTYPE html>
<html lang="de"><head><meta charset="utf-8">
<title>L-Haus mit Geschäftsteil · Laden 3×3</title>
<style>
body{margin:0;background:#15181d;color:#d9dee6;font:13px/1.5 Consolas,monospace}
header{padding:12px 18px;border-bottom:1px solid #2c333d}
h1{font-size:16px;margin:0;color:#d9a24a}
main{padding:16px 18px;max-width:1000px}
img{max-width:100%;display:block;image-rendering:pixelated}
p{color:#8d98a7}
</style></head><body>
<header><h1>L-Haus mit Geschäftsteil · Laden 3×3 · 2:1 Diamant</h1></header>
<main>
<p>Hauptflügel 6×3, zwei Geschosse; Ladenflügel 3×3, ein Geschoss; Hof 3×3
mit Esse, Kamin, Amboss und Holzstapel. Das Haus ist in allen vier Rotationen
dasselbe; der Boden bleibt das feste 2:1-Raster.</p>
<p>Blau = Ladenfenster, Rot = Markise, Gelb = Schild, Braun = Hof/Erde,
Grau = Kamin, Dunkel = Esse, Metall = Amboss. Die grüne Linie ist die
6×6-Parzelle, die helle Linie der Hofrand.</p>
<img src="blockout/proj/sheets/l_iso.png" alt="L-Haus ISO">
<p>Die Simulation bleibt unverändert: Kacheln, Wegfindung, Events, RNG,
Save/Load. Nur die Projektion und die Sprite-Anker unterscheiden sich.</p>
</main></body></html>"""
    target = ROOT.parent / "l_iso.html"
    target.write_text(html, encoding="utf-8")
    print("HTML", target)


def main():
    views = {}
    for deg in ROTS:
        meta, img, m = compose(deg)
        views[deg] = (meta, img, m)
        folder = ISO / str(deg)
        img.save(folder / "view.png")
    print("SHEET", sheet(views))
    write_html()


if __name__ == "__main__":
    main()
