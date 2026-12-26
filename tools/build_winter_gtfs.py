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


def service_dates(z, through=date(2027, 3, 31)):
    info = next(read(z, "feed_info"))
    start = max(date(2026, 12, 1), date.fromisoformat(info["feed_start_date"]))
    end = min(through, date.fromisoformat(info["feed_end_date"]))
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


def compile_feed(z, pairs, agency_id=None, directional=False, through=date(2027, 3, 31), phone_booking=False):
    allowed = ("", "0", "2") if phone_booking else ("", "0")
    dates = service_dates(z, through)
    stops = {r["stop_id"]: r for r in read(z, "stops")}
    routes = {r["route_id"] for r in read(z,"routes") if r.get("agency_id") == agency_id}
    trips = {r["trip_id"]: r["service_id"] for r in read(z, "trips")
             if not agency_id or r["route_id"] in routes}
    targets = {s["ja"] for pair in pairs.values() for s in pair}
    selected = defaultdict(list)
    if any(read(z, "frequencies")):
        raise ValueError("Frequency-based departures need separate review")
    for row in read(z, "stop_times"):
        if row["trip_id"] in trips and stops[row["stop_id"]]["stop_name"] in targets:
            selected[row["trip_id"]].append(row)
    for sequence in selected.values():
        sequence.sort(key=lambda r: int(r["stop_sequence"]))
    for rid, (origin, dest) in pairs.items():
        days = defaultdict(lambda: [set(), set()])
        boarding = set()
        poles = [set(), set()]
        names = [origin["ja"], dest["ja"]]
        for tid, sequence in selected.items():
            calls = [r for r in sequence if stops[r["stop_id"]]["stop_name"] in names]
            for a, b in zip(calls, calls[1:]):
                leg = names.index(stops[a["stop_id"]]["stop_name"])
                if stops[b["stop_id"]]["stop_name"] != names[1-leg]:
                    continue
                if a.get("pickup_type", "") not in allowed or b.get("drop_off_type", "") not in allowed:
                    continue
                dep, arr = a["departure_time"].zfill(8), b["arrival_time"].zfill(8)
                if not "00:00:00" <= dep < arr < "24:00:00" or dep[5:] != ":00" or arr[5:] != ":00":
                    raise ValueError((rid, tid, dep, arr))
                for day in dates[trips[tid]]:
                    days[day][leg].add((dep[:5], arr[:5]))
                    poles[leg].add((a["stop_id"], b["stop_id"]))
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
        if directional is True or (isinstance(directional, list) and rid in directional):
            # Do not route users to a guessed pole when trips use different bays.
            (out,), (back,) = poles
            def point(key):
                stop = stops[key]
                if stop.get("location_type", "") not in ("", "0"):
                    raise ValueError(key)
                return [float(stop["stop_lat"]), float(stop["stop_lon"])]
            row.update(poles=out + back, pin=point(out[0]), returnPin=point(back[1]),
                       dropPin=point(out[1]), pickupPin=point(back[0]))
        yield rid, row


def moiwa_holidays(row):
    # 南98: holiday schedule, ◆ cancelled Jan 1, ▼ cancelled Dec 31–Jan 3.
    # https://www.jotetsu.co.jp/bus/times/260401/makomanaieki-6.pdf
    # https://www.jotetsu.co.jp/bus/times/260401/dourokanrijimusyo.pdf
    cal, runs = row["calendar"], row["variants"]
    sunday = runs[cal["2026-12-27"]]
    diamond = ({"07:04", "08:00", "17:02", "18:22"}, {"06:43", "07:30", "08:26", "17:35"})
    triangle = ({"19:28", "20:24", "21:15"}, {"18:50", "19:55", "20:50"})
    for offset in range(6):
        day = date(2026, 12, 29) + timedelta(days=offset)
        service = [[ride for ride in direction
                    if not (offset >= 2 and ride[0] in triangle[i])
                    and not (offset == 3 and ride[0] in diamond[i])]
                   for i, direction in enumerate(sunday)]
        if service not in runs:
            runs.append(service)
        cal[day.isoformat()] = runs.index(service)


def build(folder):
    sources = json.loads((ROOT / "tools/winter-stops.json").read_text())
    labels = json.loads((ROOT / "tools/winter-stop-labels.json").read_text())["labels"]
    rows = {}
    for key, source in sources.items():
        pairs = {rid: [dict(ja=name, **labels[name]) if isinstance(name, str) else name for name in pair]
                 for rid, pair in source["routes"].items()}
        with zipfile.ZipFile(folder / (key + ".zip")) as z:
            agency_id = source.get("agency_id")
            agency, = [a for a in read(z, "agency") if not agency_id or a["agency_id"] == agency_id]
            operator = agency["agency_name"]
            home = agency["agency_url"].replace("http://", "https://", 1)
            if not home.startswith("https://") or any(c in home + operator for c in '<>"'):
                raise ValueError(key)
            through = date.fromisoformat(source.get("through", "2027-03-31"))
            for rid, row in compile_feed(z, pairs, agency_id, source.get("directional", source.get("directional_routes")), through, source.get("phone_booking")):
                if rid in rows:
                    raise ValueError(rid)
                rows[rid] = dict(row, operator=operator, home=home, source=source["source"])
                if rid == "sapporo_moiwa":
                    moiwa_holidays(row)
                if source.get("phone_booking"):
                    rows[rid]["phoneBooking"] = True
                if ext := source.get("extension"):
                    with zipfile.ZipFile(folder / (key + "-extension.zip")) as extra:
                        more = dict(compile_feed(extra, pairs, agency_id, True, date.fromisoformat(ext["until"])))[rid]
                    if row["poles"] != more["poles"] or row["variants"] != more["variants"]:
                        raise ValueError(f"{rid}: review changed stops or times")
                    rows[rid]["calendar"].update(more["calendar"])
                    # The reviewed January PDF covers both directions beyond the GTFS window.
                    if len(more["variants"]) != 1 or max(more["calendar"]) != ext["until"]:
                        raise ValueError(f"{rid}: recheck PDF extension")
                    day = date.fromisoformat(ext["until"]) + timedelta(days=1)
                    while day <= date.fromisoformat(ext["pdf_until"]):
                        rows[rid]["calendar"][day.isoformat()] = 0
                        day += timedelta(days=1)
                    rows[rid]["extension"] = dict(start=min(more["calendar"]), source=ext["source"], pdf=ext["pdf"])
            # Scan the feed once for all hotel origins. Each has a separate
            # calendar because even buses on the same line can skip stops.
            hotel_pairs = {
                (rid, i): [origin, rows[rid]["destination"]]
                for rid, origins in source.get("hotel_stops", {}).items()
                for i, origin in enumerate(origins)
            }
            if not hotel_pairs:
                continue
            extensions = {}
            if ext := source.get("extension"):
                with zipfile.ZipFile(folder / (key + "-extension.zip")) as extra:
                    extensions = dict(compile_feed(extra, hotel_pairs, agency_id, True, date.fromisoformat(ext["until"])))
            seen = set()
            for (rid, index), alt in compile_feed(z, hotel_pairs, agency_id, True, through, source.get("phone_booking")):
                row = rows[rid]
                if alt["poles"][1:3] != row["poles"][1:3]:
                    raise ValueError(f"{rid}: hotel stop serves different resort platforms")
                key_pair = (rid, alt["poles"][0])
                if key_pair in seen or alt["poles"][0] == row["poles"][0]:
                    raise ValueError(f"{rid}: duplicate hotel boarding stop")
                seen.add(key_pair)
                if extensions:
                    more = extensions[rid, index]
                    # The PDF only verifies the terminal. Stop at the last GTFS day.
                    if any(alt[k] != more[k] for k in alt if k != "calendar"):
                        raise ValueError(f"{rid}: recheck alternative in updated feed")
                    alt["calendar"].update(more["calendar"])
                if not alt["calendar"].keys() <= row["calendar"].keys():
                    raise ValueError(f"{rid}: hotel service outside reviewed season")
                del alt["destination"]
                row.setdefault("alternatives", []).append(alt)
    return rows


if __name__ == "__main__":
    data = build(Path(sys.argv[1]))
    print("// Derived stop pairs and calendars from HODA and GTFS-JP feeds (CC BY 4.0).")
    print("const winterGtfs = {")
    for key, item in data.items():
        print(json.dumps(key) + ":" + json.dumps(item, ensure_ascii=False, separators=(",", ":")) + ",")
    print('};\nif (typeof module !== "undefined") module.exports = winterGtfs;')
