import subprocess
import tempfile
from pathlib import Path
from urllib.parse import urlencode

ROOT = Path(__file__).resolve().parent
SHOTS = ROOT / "shots"
CHROME = Path(r"C:\Program Files\Google\Chrome\Application\chrome.exe")
MAP_PAGE = (ROOT / "index.html").as_uri()
PLAN_PAGE = (ROOT / "plan.html").as_uri()
JOBS = [
    ("settlements_map.png", MAP_PAGE, {"seed": 7, "view": "sites", "shot": 1},
     "1100,1230"),
    ("settlements_tiers.png", MAP_PAGE, {"seed": 7, "view": "tiers", "shot": 1},
     "1100,1230"),
    ("settlement_dorf.png", PLAN_PAGE,
     {"seed": 7, "tier": "dorf", "shot": 1}, "1100,920"),
    ("settlement_dorf_seed1.png", PLAN_PAGE,
     {"seed": 1, "tier": "dorf", "shot": 1}, "1100,920"),
    ("settlement_dorf_seed7.png", PLAN_PAGE,
     {"seed": 7, "tier": "dorf", "shot": 1}, "1100,920"),
    ("settlement_dorf_seed42.png", PLAN_PAGE,
     {"seed": 42, "tier": "dorf", "shot": 1}, "1100,920"),
    ("settlement_kleinstadt.png", PLAN_PAGE,
     {"seed": 7, "tier": "kleinstadt", "shot": 1}, "1100,920"),
    ("settlement_stadt.png", PLAN_PAGE,
     {"seed": 7, "tier": "mittelstadt", "shot": 1}, "1100,920"),
]
SHOTS.mkdir(exist_ok=True)


def render(name, page, params, size):
    url = page + "?" + urlencode(params)
    with tempfile.TemporaryDirectory(prefix="settlements_shot_",
                                      ignore_cleanup_errors=True) as profile:
        cmd = [
            str(CHROME), "--headless=new", "--disable-gpu",
            "--no-first-run", "--no-default-browser-check",
            "--user-data-dir=" + profile, "--hide-scrollbars",
            "--force-device-scale-factor=1", "--window-size=" + size,
            "--virtual-time-budget=30000",
            "--run-all-compositor-stages-before-draw",
            "--screenshot=" + str(SHOTS / name), url,
        ]
        subprocess.run(cmd, check=True, timeout=180,
                       stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    target = SHOTS / name
    if not target.exists() or target.stat().st_size < 10000:
        raise SystemExit("shot missing: " + name)
    print("SHOT", name, target.stat().st_size)


for name, page, params, size in JOBS:
    render(name, page, params, size)
print("SETTLEMENTS_SHOTS_OK", len(JOBS))
