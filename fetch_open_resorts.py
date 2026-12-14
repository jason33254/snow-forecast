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


def check_condition(candidate):
    path, resort_id = candidate
    try:
        with urllib.request.urlopen("https://tenki.jp" + path, timeout=15) as response:
            html = response.read().decode("utf-8")
        condition = re.search(r'<div class="condition">状況<br>\s*<span>([^<]+)</span>', html)
        if not condition or condition[1].strip() not in {"全面滑走可", "大部分滑走可", "一部滑走可", "滑走可"}:
            print(f"Excluded {path}: {condition[1] if condition else 'unknown'}")
            return set()
        if resort_id == "shiga_joint":
            return shiga_open_areas()
        return {resort_id}
    except (OSError, ValueError, KeyError) as error:
        print(f"Cannot verify {path}: {error}")
        return set()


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
    confirmed = set()
    with ThreadPoolExecutor(max_workers=3) as pool:
        for ids in pool.map(check_condition, candidates):
            confirmed.update(ids)
    result = {"as_of": timestamp.isoformat(), "resort_ids": sorted(confirmed)}
    (ROOT / "data/open_resorts.json").write_text(json.dumps(result, indent=2) + "\n", encoding="utf-8")
    print(f"Matched {len(confirmed)} resorts from {len(listings)} tenki.jp listings at {timestamp}")


if __name__ == "__main__":
    main()
