import subprocess
import tempfile
from pathlib import Path
from urllib.parse import urlencode

ROOT = Path(__file__).resolve().parent
SHOTS = ROOT / "shots"
CHROME = Path(r"C:\Program Files\Google\Chrome\Application\chrome.exe")
PAGE = (ROOT / "shot_craft.html").as_uri()
JOBS = [
    ("craft_smithy.png", {"trade": "smithy", "rot": 0, "time": 12,
                          "zoom": 4, "phase": 1.35}, "1400,900"),
    ("craft_bakery.png", {"trade": "bakery", "rot": 0, "time": 12,
                          "zoom": 4, "phase": 1.35}, "1400,900"),
    ("craft_weaving.png", {"trade": "weaving", "rot": 0, "time": 12,
                           "zoom": 4, "phase": 1.35}, "1400,900"),
    ("craft_brewery.png", {"trade": "brewery", "rot": 0, "time": 12,
                           "zoom": 4, "phase": 1.35}, "1400,900"),
    ("craft_tannery.png", {"trade": "tannery", "rot": 0, "time": 12,
                           "zoom": 4, "phase": 1.35}, "1400,900"),
    ("craft_snow.png", {"trade": "smithy", "rot": 0, "time": 12,
                        "zoom": 4, "phase": 1.35, "snow": 1}, "1400,900"),
    ("craft_normal.png", {"trade": "smithy", "rot": 0, "time": 12,
                          "zoom": 4, "phase": 1.35, "normal": 1}, "1400,900"),
    ("craft_night.png", {"trade": "smithy", "rot": 0, "time": 21,
                         "zoom": 4, "phase": 1.35}, "1400,900"),
    ("craft_smithy_zoom.png", {"trade": "smithy", "rot": 0, "time": 21,
                               "zoom": 8, "phase": 1.35, "focus": "fire"},
     "1200,1000"),
]
SHOTS.mkdir(exist_ok=True)


def render(name, params, window):
    query = urlencode(params)
    url = PAGE + "?" + query
    with tempfile.TemporaryDirectory(prefix="craft_shot_") as profile:
        cmd = [
            str(CHROME), "--headless=new", "--disable-gpu",
            "--no-first-run", "--no-default-browser-check",
            "--user-data-dir=" + profile, "--hide-scrollbars",
            "--window-size=" + window, "--virtual-time-budget=4000",
            "--run-all-compositor-stages-before-draw",
            "--screenshot=" + str(SHOTS / name), url,
        ]
        subprocess.run(cmd, check=True, timeout=120,
                       stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    target = SHOTS / name
    if not target.exists() or target.stat().st_size < 1000:
        raise SystemExit("shot missing: " + name)
    print("SHOT", name, target.stat().st_size)


for name, params, window in JOBS:
    render(name, params, window)
print("CRAFT_SHOTS_OK", len(JOBS))
