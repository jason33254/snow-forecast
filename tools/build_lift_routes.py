"""Build the on-demand, geometry-only ski lift layer from OpenSkiMap.

Usage from the repo root: python3 tools/build_lift_routes.py lifts.geojson
Input is the OpenSkiMap GeoJSON dump with one feature per line.
© OpenStreetMap contributors, ODbL. See data/terrain/README.md.
"""
import argparse
import csv
import json
import math
from pathlib import Path
import re
from collections import defaultdict

TERRAIN = Path(__file__).resolve().parents[1] / "data" / "terrain"
# Reviewed by ski-area name and bounds. A few IDs changed between the
# ski run and lift extracts. Several smaller hills have no downhill ways.
AREA_IDS = {
    "kijima_snow_park": "0ebf81b058d47e730773ab8385529520bd35da87",
    "nakayama_toge": "808b7078ddbdc36c86ba47262e5b0dc6b27bd51a",
    "haginoyama": "76b822034417334c37b91b2b72f7ff648186ebba",
    "nakafurano_hokusei": "7802210eeddfbb6c52e616b70981eada2f359a07",
    "shibetsu_hinata": "105cbe6f4576594982e5ae34862eaef31530b9d2",
    "wassamu_higashiyama": "eb6a5dd32bb9e01f066e0f66d6cb7f496d6dab25",
    "toyotomi_onsen": "50a0c08d08e5bb180e131982e9bbcde796f01066",
    "nukabira": "180217609e3bcf785eda73f4ce62521a50148603",
    "mombetsu_oyama": "d45fd50db72b788c3a438a1c351623355e7958b8",
    "shari_unabetsu": "d34337108ee53d4c492744e74d4c9ae94e8fec5f",
    "soma_romantopia": "b04329c860c907b14b2199cb0e7f5934a4a22abc",
    "oirase_onsen": "37e52e9ea798d1fd88664e6f39ce60bc6bff7f75",
    "shichinohe": "777786af130227cdb3bb91584da377f8deaa41b1",
    "yogoshiyama": "e31409c48a59ea2899794fe3de1eb655d0b1280d",
    "soyumura_229": "afe7f89913cd41c7b9135562d509b30dead13be3",
    "shigarai": "99a402d9f7f0592cceb8807fdf2b46078f5d051b",
    "yakushiyama": "2ae99dc5528017d9b745d18fc2d8e7ef0da0f887",
    "gassan": "9232001451d5d188015bf6b2574ee3b6cae8f2fd",
    "ipponsugi": "542ed12b1ab1582f8322945a0d6209cb649de541",
    "ishiuchi_maruyama": "d002b4726b3f4945ee1e7c8a1dd328b3a570d04c",
    "yunomaru": "8c1febddad508494caf747442e09a9945d6ad2a1",
    "takeshi_banshogahara": "508bc1bf1f2798420b40c3ff46bf6ca21a39559d",
    "fujimi_panorama": "cb250500dd0e32e50071ffebcaadbf212a9e8647",
    "skijam": "7a1d5a364f7478eb17c5a2d1ca2e3c25a661af4c",
    "wing_hills": "22686f40d682855f3fbc45d228751fbb35afb857",
    "shiratori_kogen": "a35870eb935cda330141bf018300747a5483bbe2"
}

# Maintain the hand-checked way-to-operator rows independently.
MANUAL = set("""hakuba_goryu jiigatake kashimayari hakuba_sanosaka hakuba47
hakuba_happo hakuba_iwatake hakuba_tsugaike hakuba_norikura hakuba_cortina
niseko niseko_hanazono niseko_village niseko_annupuri appi hachimantai
hachimantai_shimokura amihari_onsen iwate_kogen shizukuishi geto okunakayama
namari_onsen tayama hiraniwa yuda_ski matsurube sahoro""".split())
# Tourist services outside the ski area on Moiwa and Rokko.
EXCLUDED = {"way/166668676", "way/288605652"}
# The old Makinōiri polygon also covers unrelated chairs. Only #1 and #2
# match https://kijima.snowpark.jp/snow/images/coursemap.jpg without a
# conflicting closure tag or an ambiguous alignment.
REVIEWED_WAYS = {"kijima_snow_park": {"way/955280980", "way/955280981"}}
TYPES = {"chair_lift", "gondola", "mixed_lift", "cable_car", "rope_tow",
         "platter", "t-bar", "j-bar", "magic_carpet", "drag_lift"}


def project(grid, coords):
    x, y, width = (float(grid[k]) for k in ("tile_x", "tile_y", "width_tiles"))
    scale = 2 ** int(grid["z"])
    path = []
    if coords[0][2] > coords[-1][2]:
        coords = reversed(coords)
    for lon, lat, *_ in coords:
        a = (lon + 180) / 360 * scale
        b = (1 - math.asinh(math.tan(math.radians(lat))) / math.pi) / 2 * scale
        point = [round((a - x) * 10000 / width), round((b - y) * 10000 / width)]
        if min(point) < 0 or max(point) > 10000:
            raise ValueError(f"{grid['resort']}: expand terrain before adding this line")
        if point != path[-2:]:
            path.extend(point)
    if len(path) < 4 or path[:2] == path[-2:]:
        raise ValueError("Missing distinct terminals")
    return path


def labels(p):
    parts = [s.strip() for s in (p.get("name") or "").split(",") if s.strip()]
    ref = p.get("ref") or ""
    local = next((s for s in parts if re.search("[ぁ-ヿ一-鿿]", s)), None)
    english = next((s for s in parts if s.isascii() and re.search("[a-zA-Z]", s)), None)
    # The map renders an unnamed line by its elevations, not an invented number.
    name = local or next(iter(parts), ref)
    return name, english or name


def generate(features, grids, skip=MANUAL):
    by_area = defaultdict(set)
    for key, grid in grids.items():
        if key not in skip:
            for area in AREA_IDS.get(key, grid["openskimap_area_ids"]).split():
                by_area[area].add(key)
    seen = set()
    rows = defaultdict(list)
    for f in features:
        p, g = f["properties"], f["geometry"]
        kind = p["liftType"]
        if (kind not in TYPES or g["type"] != "LineString" or
                p["status"] != "operating" or p.get("access") in ("private", "no") or
                re.search("廃線|休止中|撤去|運行停止|closed|disused", p.get("name") or "", re.I)):
            continue
        resorts = {r for a in p["skiAreas"] if a["properties"]["status"] == "operating"
                   for r in by_area.get(a["properties"]["id"], ())}
        ways = {s["id"] for s in p["sources"] if s["type"] == "openstreetmap"
                and re.fullmatch("way/[0-9]+", s["id"])}
        if len(resorts) != 1 or len(ways) != 1:
            continue
        key, way = resorts.pop(), ways.pop()
        if way in EXCLUDED or (key in REVIEWED_WAYS and way not in REVIEWED_WAYS[key]):
            continue
        if way in seen:
            raise ValueError(f"Duplicate lift {way}")
        seen.add(way)
        name, en = labels(p)
        # https://www.akihachi.jp/lift.html identifies the only line as a
        # two-seat Romance chairlift. The extract misclassifies it as a gondola.
        if key == "akita_hachimantai" and way == "way/438255238":
            name, en, kind = "ロマンスリフト（ペアリフト）", "Romance Pair", "chair_lift"
        path = project(grids[key], g["coordinates"])
        rows[key].append([name, way, path, en, "ropeway" if kind == "cable_car" else kind])
    return {k: sorted(v, key=lambda r: (r[0], r[1])) for k, v in sorted(rows.items())}


def features(path):
    with path.open(encoding="utf-8") as src:
        for line in src:
            if '"JP"' in line and line.lstrip().startswith('{"geometry"'):
                yield json.loads(line.rstrip(",\r\n"))


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("input", type=Path)
    args = parser.parse_args()
    with (TERRAIN / "coverage.csv").open(encoding="utf-8") as file:
        grids = {row["resort"]: row for row in csv.DictReader(file)}
    result = generate(features(args.input), grids)
    if not result:
        raise ValueError("No matches. Check input format.")
    packed = json.dumps(result, ensure_ascii=False, separators=(",", ":"))
    (TERRAIN / "lifts.json").write_text(packed + "\n", encoding="utf-8")
    print(f"{len(result)} resorts, {sum(map(len, result.values()))} additional routes")
    print("Unmatched terrain:", sorted(grids.keys() - MANUAL - result.keys()))
