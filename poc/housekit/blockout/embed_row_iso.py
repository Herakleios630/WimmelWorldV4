import base64
import json
from pathlib import Path

ROOT = Path(__file__).resolve().parent
ISO = ROOT / "proj" / "row_iso"
TARGET = ROOT / "row_iso_data.js"

index = json.loads((ISO / "index.json").read_text(encoding="utf-8"))
views = {}
for variant, entry in sorted(index.get("variants", {}).items()):
    views[variant] = {}
    for rot in ("0", "90", "180", "270"):
        meta = entry["views"][rot]
        w, h = meta["size"]
        raw = (ISO / variant / rot / "raw.bin").read_bytes()
        if len(raw) != w * h:
            raise SystemExit("bad raw size " + variant + "/" + rot)
        top = bytearray(w * h)
        for y in range(h):
            top[y * w:(y + 1) * w] = raw[(h - 1 - y) * w:(h - y) * w]
        views[variant][rot] = base64.b64encode(bytes(top)).decode("ascii")
payload = {"meta": index, "views": views}
with open(TARGET, "w", encoding="utf-8", newline="\n") as fh:
    fh.write("window.HK_ROW_ISO = "
             + json.dumps(payload, separators=(",", ":"))
             + ";\n")
print("WROTE", TARGET, TARGET.stat().st_size, "bytes")
