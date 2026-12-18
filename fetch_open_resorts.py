"""Match tenki.jp's currently skiable listings to the dashboard's resort IDs."""

import json
import re
import unicodedata
import urllib.request
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timedelta, timezone
from html import unescape
from pathlib import Path

ROOT = Path(__file__).resolve().parent
SOURCE = "https://tenki.jp/season/ski/category/sliding/"
JST = timezone(timedelta(hours=9))

# Verified tenki.jp spot IDs for alternate names or individual slopes.
# A combined listing for two distinct resorts cannot confirm either one alone.
ALIASES = {
    "11402": "kurodake",
    "15131": "hakuba_tsugaike",
    "15135": "hakuba_goryu",
    "15174": "hakuba47",
    "15124": "shiga_central",
    "15191": "zao",
    "15116": "nozawa",
}


def normalize(name):
    name = unicodedata.normalize("NFKC", name).casefold()
    return re.sub(r"\s+", "", name).removesuffix("スキー場")


def fetch_listings():
    listings = {}
    page = 1
    total = None
    timestamp = None
    while True:
        url = SOURCE if page == 1 else f"{SOURCE}page-{page}.html"
        with urllib.request.urlopen(url, timeout=15) as response:
            html = response.read().decode("utf-8")
        stamp = re.match(r"<!-- season/ski/category/sliding/.*?generate at ([\d :-]+) -->", html)
        count = re.search(r"今滑れる[^<]+<span class=\"sub-title-ski\">\(全(\d+)件\)", html)
        if not stamp or not count:
            raise ValueError(f"Missing listing date or count on {url}")
        generated = datetime.fromisoformat(stamp[1]).replace(tzinfo=JST)
        if total is None:
            total = int(count[1])
            timestamp = generated
        if int(count[1]) != total or generated.date() != timestamp.date():
            raise ValueError("Listings changed during pagination")
        timestamp = min(timestamp, generated)
        rows = re.findall(
            r'(/season/ski/\d+/\d+/(\d+)/index\.html)"><div class="name">([^<]+)'
            r'<span class="pref-name">([^<]+)', html
        )
        if len(rows) != min(10, total - len(listings)):
            raise ValueError(f"Incomplete listings on {url}")
        for path, code, name, address in rows:
            if code in listings:
                raise ValueError(f"Duplicate listing {code}")
            listings[code] = (unescape(name), address, path)
        if len(listings) == total:
            return timestamp, listings
        page += 1


def shiga_open_areas():
    # The resort publishes separate lift operations for the two sides on yokoteyama2307.com.
    url = ("https://docs.google.com/spreadsheets/d/"
           "1UHnDQclWHDPYreDaCVS5U7vFTjZPt5o1mrNpn_Rp7qY/gviz/tq?tqx=out:json&gid=0")
    with urllib.request.urlopen(url, timeout=15) as response:
        body = response.read().decode("utf-8")
    sheet = json.loads(body[body.index("{"):body.rindex("}") + 1])
    areas = set()
    for row in sheet["table"]["rows"]:
        cells = row["c"]
        if len(cells) < 4 or not cells[1] or not cells[3] or cells[3]["v"] != "運行中":
            continue
        lift = cells[1]["v"]
        if lift.startswith("横手山"):
            areas.add("shiga_kogen")
        elif lift.startswith("渋峠"):
            areas.add("shiga_shibutoge")
    return areas


CONDITIONS = {
    "全面滑走可": "open", "滑走可": "open",
    "大部分滑走可": "partial", "一部滑走可": "partial",
    "滑走不可": "suspended", "閉鎖中": "suspended",
    "一時閉鎖中": "suspended", "営業終了": "closed",
    "オープン前": "closed", "シーズン終了": "closed",
}


def map_reports(html, resorts, timestamp):
    """Fill gaps from the nationwide tenki.jp map, never infer status from absence."""
    stamp = re.match(r"<!-- season/ski/map/.*?generate at ([\d :-]+) -->", html)
    if not stamp:
        return {}
    generated = datetime.fromisoformat(stamp[1]).replace(tzinfo=JST)
    if generated.date() != timestamp.date() or abs((timestamp-generated).total_seconds()) > 3600:
        return {}
    rows = re.findall(
        r'L\.marker\(\[([\d.]+),\s*([\d.]+)\].*?/season/ski/\d+/\d+/(\d+)/index.html'
        r'.*?class="map-point-ski-name"[^>]*>([^<]+).*?滑走状況：([^<]+)', html
    )
    reports = {}
    for lat, lon, code, name, condition in rows:
        status = CONDITIONS.get(condition.strip())
        if not status or code == "15126":
            continue
        matches = [
            r["id"] for r in resorts
            if (r["id"] == ALIASES[code] if code in ALIASES else normalize(r["name_ja"]) == normalize(unescape(name)))
            and ((float(lat)-r["lat"])*111)**2 + ((float(lon)-r["lon"])*90)**2 <= 4**2
        ]
        if len(matches) == 1:
            reports.setdefault(matches[0], set()).add(status)
    return {key: next(iter(values)) for key, values in reports.items() if len(values) == 1}


def check_condition(candidate):
    path, resort_id = candidate
    try:
        with urllib.request.urlopen("https://tenki.jp" + path, timeout=15) as response:
            html = response.read().decode("utf-8")
        condition = re.search(r'<div class="condition">状況<br>\s*<span>([^<]+)</span>', html)
        status = CONDITIONS.get(condition[1].strip() if condition else "")
        if not status:
            return {}
        if resort_id == "shiga_joint":
            if status in {"open", "partial"}:
                return {area: status for area in shiga_open_areas()}
            return {}
        return {resort_id: status}
    except (OSError, ValueError, KeyError) as error:
        print(f"Cannot verify {path}: {error}")
        return {}


def save_snapshot(result):
    # Keep the standalone page usable when the separate JSON request fails.
    page = ROOT / "index.html"
    html = page.read_text(encoding="utf-8")
    payload = json.dumps(result, separators=(",", ":")).replace("<", r"\u003c")
    updated, count = re.subn(
        r"^    const OPENING_SNAPSHOT = .*;$",
        lambda _: f"    const OPENING_SNAPSHOT = {payload};",
        html,
        flags=re.MULTILINE,
    )
    if count != 1:
        raise ValueError("Missing or duplicate opening snapshot in index.html")
    (ROOT / "data/open_resorts.json").write_text(json.dumps(result, indent=2) + "\n", encoding="utf-8")
    page.write_text(updated, encoding="utf-8")


def main():
    resorts = json.loads((ROOT / "snow_data.json").read_text(encoding="utf-8"))["resorts"]
    timestamp, listings = fetch_listings()
    candidates = []
    for code, (name, address, path) in listings.items():
        if code == "15126":
            candidates.append((path, "shiga_joint"))
            continue
        matches = [
            r["id"] for r in resorts
            if address.startswith(r["pref_ja"])
            and (r["id"] == ALIASES[code] if code in ALIASES else normalize(r["name_ja"]) == normalize(name))
        ]
        if len(matches) == 1:
            candidates.append((path, matches[0]))
    statuses = {}
    with ThreadPoolExecutor(max_workers=3) as pool:
        for report in pool.map(check_condition, candidates):
            for resort_id, status in report.items():
                # Different slopes at one resort can report different conditions.
                if resort_id in statuses and statuses[resort_id] != status:
                    previous = statuses[resort_id]
                    status = "partial" if {previous, status} & {"open", "partial"} else "suspended"
                statuses[resort_id] = status
    if candidates and not statuses:
        raise ValueError("No resort reports could be verified; keeping the previous snapshot")
    try:
        with urllib.request.urlopen("https://tenki.jp/season/ski/map/", timeout=15) as response:
            extra = map_reports(response.read().decode("utf-8"), resorts, timestamp)
        for key, status in extra.items():
            statuses.setdefault(key, status)
    except (OSError, ValueError) as error:
        print(f"Supplementary ski conditions unavailable: {error}")
    confirmed = sorted(key for key, value in statuses.items() if value in {"open", "partial"})
    result = {"as_of": timestamp.isoformat(), "resort_ids": confirmed, "statuses": statuses}
    save_snapshot(result)
    print(f"Matched {len(confirmed)} resorts from {len(listings)} tenki.jp listings at {timestamp}")


if __name__ == "__main__":
    main()
