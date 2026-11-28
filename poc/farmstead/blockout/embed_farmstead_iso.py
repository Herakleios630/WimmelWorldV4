import base64
import json
from pathlib import Path

ROOT = Path(__file__).resolve().parent
PROJ = ROOT / "proj"
TARGET = ROOT.parent / "farmstead_iso_data.js"
ROTS = ("0", "90", "180", "270")


def seal(mask, w, h):
    seen = bytearray(w * h)
    stack = []
    for x in range(w):
        stack.append(x)
        stack.append((h - 1) * w + x)
    for y in range(h):
        stack.append(y * w)
        stack.append(y * w + w - 1)
    while stack:
        i = stack.pop()
        if i < 0 or i >= w * h or seen[i] or mask[i]:
            continue
        seen[i] = 1
        x = i % w
        if x > 0:
            stack.append(i - 1)
        if x < w - 1:
            stack.append(i + 1)
        if i >= w:
            stack.append(i - w)
        if i < w * (h - 1):
            stack.append(i + w)
    pending = [i for i in range(w * h) if not mask[i] and not seen[i]]
    filled = 0
    while pending:
        rest = []
        for i in pending:
            x = i % w
            nb = []
            if x > 0 and mask[i - 1]:
                nb.append(mask[i - 1])
            if x < w - 1 and mask[i + 1]:
                nb.append(mask[i + 1])
            if i >= w and mask[i - w]:
                nb.append(mask[i - w])
            if i < w * (h - 1) and mask[i + w]:
                nb.append(mask[i + w])
            if not nb:
                rest.append(i)
                continue
            counts = {}
            for v in nb:
                counts[v] = counts.get(v, 0) + 1
            best = max(sorted(counts), key=lambda k: counts[k])
            mask[i] = best
            filled += 1
        if len(rest) == len(pending):
            break
        pending = rest
    return filled


assets = {}
for asset_dir in sorted(PROJ.iterdir() if PROJ.exists() else []):
    index_path = asset_dir / "index.json"
    if not asset_dir.is_dir() or not index_path.exists():
        continue
    index = json.loads(index_path.read_text(encoding="utf-8"))
    views = {}
    for rot in ROTS:
        meta = index.get(rot)
        if not meta:
            continue
        w, h = meta["size"]
        raw = (asset_dir / rot / "raw.bin").read_bytes()
        if len(raw) != w * h:
            raise SystemExit("bad raw size %s/%s" % (asset_dir.name, rot))
        top = bytearray(w * h)
        for y in range(h):
            top[y * w:(y + 1) * w] = raw[(h - 1 - y) * w:(h - y) * w]
        seal(top, w, h)
        views[rot] = base64.b64encode(bytes(top)).decode("ascii")
    assets[index.get("asset", asset_dir.name)] = {"meta": index,
                                                  "views": views}

payload = {"version": "v4-farmstead-iso/1", "assets": assets}
TARGET.write_text(
    "window.HK_FARMSTEAD_ISO = "
    + json.dumps(payload, separators=(",", ":"))
    + ";\n",
    encoding="utf-8")
print("WROTE", TARGET, TARGET.stat().st_size, "bytes", len(assets), "assets")
