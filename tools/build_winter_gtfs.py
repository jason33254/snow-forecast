"""Compile reviewed direct stop pairs from CC BY feeds. Pass a directory of <source id>.zip archives."""
import csv
import io
import json
import sys
import unicodedata
import zipfile
from collections import defaultdict
from datetime import date, timedelta
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
WEEK = "monday tuesday wednesday thursday friday saturday sunday".split()


def read(z, name):
    if name + ".txt" in z.namelist():
        with z.open(name + ".txt") as stream:
            yield from csv.DictReader(io.TextIOWrapper(stream, encoding="utf-8-sig"))


def service_dates(z):
    info = next(read(z, "feed_info"))
    start = max(date(2026, 12, 1), date.fromisoformat(info["feed_start_date"]))
    end = min(date(2027, 3, 31), date.fromisoformat(info["feed_end_date"]))
    dates = defaultdict(set)
    for row in read(z, "calendar"):
        day = max(start, date.fromisoformat(row["start_date"]))
        while day <= min(end, date.fromisoformat(row["end_date"])):
            if row[WEEK[day.weekday()]] == "1":
                dates[row["service_id"]].add(day)
            day += timedelta(days=1)
    for row in read(z, "calendar_dates"):
        day = date.fromisoformat(row["date"])
        if start <= day <= end:
            group = dates[row["service_id"]]
            if row["exception_type"] == "1":
                group.add(day)
            else:
                group.discard(day)
    return dates


def compile_feed(z, pairs):
    dates = service_dates(z)
    stops = {r["stop_id"]: r for r in read(z, "stops")}
    trips = {r["trip_id"]: r["service_id"] for r in read(z, "trips")}
    targets = {s["ja"] for pair in pairs.values() for s in pair}
    selected = defaultdict(list)
    if any(read(z, "frequencies")):
        raise ValueError("Frequency-based departures need separate review")
    for row in read(z, "stop_times"):
        if stops[row["stop_id"]]["stop_name"] in targets:
            selected[row["trip_id"]].append(row)
    for sequence in selected.values():
        sequence.sort(key=lambda r: int(r["stop_sequence"]))
    for rid, (origin, dest) in pairs.items():
        days = defaultdict(lambda: [set(), set()])
        boarding = set()
        names = [origin["ja"], dest["ja"]]
        for tid, sequence in selected.items():
            calls = [r for r in sequence if stops[r["stop_id"]]["stop_name"] in names]
            for a, b in zip(calls, calls[1:]):
                leg = names.index(stops[a["stop_id"]]["stop_name"])
                if stops[b["stop_id"]]["stop_name"] != names[1-leg]:
                    continue
                if a.get("pickup_type", "") not in ("", "0") or b.get("drop_off_type", "") not in ("", "0"):
                    continue
                dep, arr = a["departure_time"].zfill(8), b["arrival_time"].zfill(8)
                if not "00:00:00" <= dep < arr < "24:00:00" or dep[5:] != ":00" or arr[5:] != ":00":
                    raise ValueError((rid, tid, dep, arr))
                for day in dates[trips[tid]]:
                    days[day][leg].add((dep[:5], arr[:5]))
                    if not leg:
                        boarding.add(a["stop_id"])
        variants = []
        calendar = {}
        for day, (out, back) in sorted(days.items()):
            if not out or not back or min(a for _, a in out) > max(d for d, _ in back):
                continue
            runs = [sorted(out), sorted(back)]
            if runs not in variants:
                variants.append(runs)
            calendar[day.isoformat()] = variants.index(runs)
        if not calendar:
            raise ValueError(f"{rid}: no same-day return")
        row = dict(origin=origin, destination=dest, calendar=calendar, variants=variants)
        if len(boarding) == 1:
            stop = stops[next(iter(boarding))]
            bay = unicodedata.normalize("NFKC", stop.get("platform_code", ""))
            if bay.isdecimal() and stop.get("location_type", "") in ("", "0"):
                row.update(bay=bay, stopId=stop["stop_id"],
                           pin=[float(stop["stop_lat"]), float(stop["stop_lon"])])
        yield rid, row


def build(folder):
    sources = json.loads((ROOT / "tools/winter-stops.json").read_text())
    rows = {}
    for key, source in sources.items():
        with zipfile.ZipFile(folder / (key + ".zip")) as z:
            agency, = read(z, "agency")
            operator = agency["agency_name"]
            home = agency["agency_url"].replace("http://", "https://", 1)
            if not home.startswith("https://") or any(c in home + operator for c in '<>"'):
                raise ValueError(key)
            for rid, row in compile_feed(z, source["routes"]):
                if rid in rows:
                    raise ValueError(rid)
                rows[rid] = dict(row, operator=operator, home=home, source=source["source"])
    return rows


if __name__ == "__main__":
    data = build(Path(sys.argv[1]))
    print("// Derived stop pairs and calendars from HODA and GTFS-JP feeds (CC BY 4.0).")
    print("const winterGtfs = {")
    for key, item in data.items():
        print(json.dumps(key) + ":" + json.dumps(item, ensure_ascii=False, separators=(",", ":")) + ",")
    print('};\nif (typeof module !== "undefined") module.exports = winterGtfs;')
