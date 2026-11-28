import base64
import json
from pathlib import Path

ROOT = Path(__file__).resolve().parent
ISO = ROOT / "proj"
TARGET = ROOT / "church_iso_data.js"

index = json.loads((ISO / "index.json").read_text(encoding="utf-8"))
views = {}
for name in index["assets"]:
    views[name] = {}
    for rot in ("0", "90", "180", "270"):
        meta = index[name][rot]
        w, h = meta["size"]
        raw = (ISO / name / rot / "raw.bin").read_bytes()
        if len(raw) != w * h:
            raise SystemExit("bad raw size " + name + " " + rot)
        top = bytearray(w * h)
        for y in range(h):
            top[y * w:(y + 1) * w] = raw[(h - 1 - y) * w:(h - y) * w]
        views[name][rot] = base64.b64encode(bytes(top)).decode("ascii")
payload = {"meta": index, "views": views}
TARGET.write_text(
    "window.HK_CHURCH_ISO = "
    + json.dumps(payload, separators=(",", ":"))
    + ";\n",
    encoding="utf-8")
print("WROTE", TARGET, TARGET.stat().st_size, "bytes")
