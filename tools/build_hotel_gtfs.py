"""Compile reviewed hotel stop IDs. Pass a directory of <feed>.zip from HOTEL_PAIRS.csv."""
import csv
import json
import re
import sys
import zipfile
from collections import defaultdict
from pathlib import Path

from build_winter_gtfs import ROOT, read, service_dates

PAIRS = ROOT / "tools/reviews/batch24/HOTEL_PAIRS.csv"
# Separate holiday notices take priority over generic service calendars.
SKIP = {
    "nayoro_piyashiri": {"2026-12-31", "2027-01-01"},
    "kamifurano_hinode": {"2027-01-01"},
}


def clock(value):
    if not re.fullmatch(r"(?:[01]?\d|2[0-3]):[0-5]\d:00", value):
        raise ValueError(value)
    return value.zfill(8)[:5]


def compile_pairs(z, pairs):
    dates = service_dates(z)
    if any(read(z, "frequencies")):
        raise ValueError("Frequency service needs separate review")
    stops = {s["stop_id"]: s for s in read(z, "stops")}
    trips = {t["trip_id"]: t for t in read(z, "trips") if dates.get(t["service_id"])}
    routes = {r["route_id"]: r["route_long_name"] for r in read(z, "routes")}
    targets = {p[k] for p in pairs for k in ("board", "drop", "pickup", "return")}
    calls, at = defaultdict(list), defaultdict(set)
    for row in read(z, "stop_times"):
        tid, sid = row["trip_id"], row["stop_id"]
        if tid in trips and sid in targets:
            calls[tid].append(row)
            at[sid].add(tid)
    for seq in calls.values():
        seq.sort(key=lambda s: int(s["stop_sequence"]))

    for p in pairs:
        rid = p["resort_id"]
        poles = [p[k] for k in ("board", "drop", "pickup", "return")]
        origin, dest = ([p[k + "_" + lang] for lang in ("ja", "en", "zh")] for k in ("origin", "dest"))
        pins = []
        for sid, label in zip(poles, (origin, dest, dest, origin)):
            stop = stops[sid]
            if stop["stop_name"] != label[0] or stop.get("location_type", "") not in ("", "0"):
                raise ValueError((rid, sid))
            pins.append([float(stop["stop_lat"]), float(stop["stop_lon"])])
        by_day = defaultdict(lambda: [set(), set()])
        for leg, (a, b) in enumerate((poles[:2], poles[2:])):
            for tid in at[a] & at[b]:
                trip = trips[tid]
                line = routes[trip["route_id"]]
                seq = [s for s in calls[tid] if s["stop_id"] in (a, b)]
                for x, y in zip(seq, seq[1:]):
                    if x["stop_id"] != a or y["stop_id"] != b:
                        continue
                    if x.get("pickup_type", "") not in ("", "0") or y.get("drop_off_type", "") not in ("", "0"):
                        continue
                    dep, arr = clock(x["departure_time"]), clock(y["arrival_time"])
                    if dep == arr:  # Rounded times on adjacent Wakkanai stops cannot establish a ride.
                        continue
                    if dep > arr:
                        raise ValueError((rid, tid))
                    ride = (dep, arr, line) if line in ("V1", "V2") else (dep, arr)
                    for day in dates[trip["service_id"]]:
                        by_day[day.isoformat()][leg].add(ride)
        if rid == "ushidake":
            # Toyama's seasonal notice supersedes the generic feed window.
            # Coming of Age Day follows the Sunday/holiday trip pattern.
            by_day.pop("2027-01-11", None)
            if "2027-01-10" in by_day:
                by_day["2027-01-11"] = by_day["2027-01-10"]
        calendar, variants = {}, []
        for day, (go, back) in sorted(by_day.items()):
            if rid == "ushidake" and (day < "2026-12-26" or day > "2027-03-07"
                                      or "2026-12-29" <= day <= "2027-01-03"):
                continue
            # Only use the reviewed Ueda winter schedule window.
            if rid == "sugadaira" and day < "2026-12-18":
                continue
            if day in SKIP.get(rid, ()) or not go or not back:
                continue
            if min(x[1] for x in go) >= max(x[0] for x in back):
                continue
            runs = [sorted(go), sorted(back)]
            if runs not in variants:
                variants.append(runs)
            calendar[day] = variants.index(runs)
        if not calendar:
            raise ValueError((rid, poles))
        yield rid, dict(origin=origin, destination=dest, poles=poles, pin=pins[0], dropPin=pins[1],
                        pickupPin=pins[2], returnPin=pins[3], calendar=calendar, variants=variants)


def build(folder):
    groups = defaultdict(list)
    with PAIRS.open() as f:
        for row in csv.DictReader(f):
            groups[row["feed"]].append(row)
    calendars, services, rows = [], [], defaultdict(list)
    seen = set()
    for key, pairs in groups.items():
        with zipfile.ZipFile(folder / (key + ".zip")) as z:
            source, = {p["source"] for p in pairs}
            agency, = read(z, "agency")
            home = agency["agency_url"].replace("http://", "https://", 1)
            if not home.startswith("https://") or not source.startswith("https://"):
                raise ValueError(key)
            for value in [home, source, agency["agency_name"], *(v for p in pairs for v in p.values())]:
                if any(c in value for c in '<>"'):
                    raise ValueError((key, value))
            services.append(dict(source=source, operator=agency["agency_name"], home=home))
            for rid, route in compile_pairs(z, pairs):
                unique = (rid, source, route["poles"][0])
                if unique in seen:
                    raise ValueError(unique)
                seen.add(unique)
                cal = route.pop("calendar")
                if cal not in calendars:
                    calendars.append(cal)
                rows[rid].append(dict(route, calendarIndex=calendars.index(cal), serviceIndex=len(services)-1))
    return dict(calendars=calendars, services=services, rows=rows)


if __name__ == "__main__":
    data = build(Path(sys.argv[1]))
    print("// Generated by tools/build_hotel_gtfs.py from HODA and GTFS-JP (CC BY 4.0 and CC0, see batch24 SOURCES.csv).")
    print("const hotelGtfs = " + json.dumps(data, ensure_ascii=False, separators=(",", ":")) + ";")
    print('if (typeof module !== "undefined") module.exports = hotelGtfs;')
