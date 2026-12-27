"""Optional JMA AMeDAS evidence for existing lift reports. No closure inference."""
from datetime import datetime, timedelta, timezone
import gzip
import json
import math
from pathlib import Path
import sys
from urllib.request import urlopen

JST = timezone(timedelta(hours=9))
BASE = "https://www.jma.go.jp/bosai/amedas/data/"
# Verified against JMA const/amedastable.json, 2026-12-28.
STATIONS = {"hakuba_goryu": "48141", "niseko_annupuri": "16206",
            "appi": "33226", "sahoro": "20356"}


def read(url):
    with urlopen(url, timeout=10) as response:
        raw = response.read()
    return (gzip.decompress(raw) if raw.startswith(b"\x1f\x8b") else raw).decode("utf-8")


def observations(now):
    stamp = datetime.fromisoformat(read(BASE + "latest_time.txt").strip()).astimezone(JST)
    if not timedelta(0) <= now - stamp < timedelta(minutes=45):
        return {}
    data = json.loads(read(BASE + stamp.strftime("map/%Y%m%d%H%M%S.json")))
    result = {}
    for resort, station in STATIONS.items():
        wind = data.get(station, {}).get("wind")
        if not isinstance(wind, list) or len(wind) != 2 or wind[1] != 0:
            continue
        speed = wind[0]
        if type(speed) in (int, float) and math.isfinite(speed) and 0 <= speed <= 120:
            result[resort] = dict(station=station, at=stamp.isoformat(), ms=speed)
    return result


def enrich(folder):
    readings = observations(datetime.now(JST))
    for name in ("north", "goryu"):
        path = folder / (name + ".json")
        if not path.exists():
            continue
        report = json.loads(path.read_text())
        ids = {"hakuba_goryu"} if name == "goryu" else {a["id"] for a in report["areas"]}
        values = {k: v for k, v in readings.items() if k in ids}
        if values:
            report["amedas"] = values
            temp = path.with_suffix(".tmp")
            temp.write_text(json.dumps(report, ensure_ascii=False, indent=2 if name == "goryu" else None) + "\n")
            temp.replace(path)


if __name__ == "__main__":
    enrich(Path(sys.argv[1]))
