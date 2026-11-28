import base64
import json
from pathlib import Path

ROOT = Path(__file__).resolve().parent
ISO = ROOT / "proj" / "craft_iso"
TARGET = ROOT / "craft_iso_data.js"

index = json.loads((ISO / "index.json").read_text(encoding="utf-8"))
views = {}
for trade in index["trade_order"]:
    views[trade] = {}
    for rot in ("0", "90", "180", "270"):
        meta = index["views"][trade][rot]
        w, h = meta["size"]
        raw = (ISO / trade / rot / "view.bin").read_bytes()
        if len(raw) != w * h:
            raise SystemExit("bad raw size " + trade + "/" + rot)
        top = bytearray(w * h)
        for y in range(h):
            top[y * w:(y + 1) * w] = raw[(h - 1 - y) * w:(h - y) * w]
        views[trade][rot] = base64.b64encode(bytes(top)).decode("ascii")
payload = {"meta": index, "views": views}
text = "window.HK_CRAFT_ISO = " + json.dumps(
    payload, separators=(",", ":")) + ";\n"
TARGET.write_text(text, encoding="utf-8", newline="\n")
print("WROTE", TARGET, TARGET.stat().st_size, "bytes")
