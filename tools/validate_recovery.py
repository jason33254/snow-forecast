"""Offline structural checks for Recovery deliveries. Never execute supplier scripts.

python3 tools/validate_recovery.py DIR RECOVERY_05D 21 [--expected-sha SHA]
An exit code of zero only means internal consistency, not official verification.
"""
import argparse
import csv
from datetime import date
import json
from pathlib import Path
import re
import subprocess

ROOT = Path(__file__).resolve().parents[1]
SECRET = re.compile(r"(?i)(?:[?&](?:x-amz-[^=]+|access_token|key|sig|token|signature|sessionid|api_key)=|(?:AKIA|ASIA)[A-Z0-9]{16}|AIza[\w-]{35}|gh[pousr]_\w{20}|bearer\s+[\w.-]{12}|-----BEGIN [A-Z ]*PRIVATE KEY)")


def rows(path):
    with path.open(encoding="utf-8-sig", newline="") as f:
        data = list(csv.DictReader(f, strict=True))
    if not data or any(None in r or None in r.values() for r in data):
        raise ValueError("empty or malformed CSV")
    return data


def valid_commit(sha, expected=None):
    if not isinstance(sha, str) or not re.fullmatch(r"[0-9a-f]{7,40}", sha):
        return False
    actual = subprocess.run(["git", "rev-parse", "--verify", sha+"^{commit}"],
                            cwd=ROOT, capture_output=True, text=True)
    return actual.returncode == 0 and actual.stdout.strip().startswith(expected or sha)


def visual_ok(row):
    pages = int(row["total_pages"])
    seen = [int(v) for v in row["pages_visually_inspected"].split(",") if v.strip()]
    return (pages > 0 and (row["document_type"].upper() == "PDF" or pages == 1)
            and int(row["pages_rendered"]) == pages and len(seen) == pages
            and len(set(seen)) == pages and min(seen) == 1 and max(seen) == pages
            and row["inspection_status"] == "COMPLETE"
            and row["missing_pages"].strip() == "" and bool(row["visual_description"].strip()))


def minutes(value):
    if not re.fullmatch(r"(?:[01]\d|2[0-3]):[0-5]\d", value):
        raise ValueError("invalid local time")
    return int(value[:2])*60 + int(value[3:])


def deadline_specified(value):
    """Look for a cutoff relative to a date, not just contact hours."""
    return bool(isinstance(value, str) and re.search(
        r"\b(?:days? prior|days? before|hours? before|days? in advance|previous day|same day|day of|by check[- ]?in)\b"
        r"|前日|当日|日前|小時前|時間前|\d{4}-\d{2}-\d{2}", value, re.I))


def inventory_checks(inventory, visual, target):
    errors, review = [], []
    seen = set()
    logged = {(r["hotel_id"], r["document_url"]) for r in visual}
    if len(logged) != len(visual):
        errors.append("duplicate visual record")
    for i, r in enumerate(inventory, 2):
        key = r["hotel_id"], r["resource_url"]
        if key in seen or key[0] not in target or not key[1].startswith("https://"):
            errors.append(f"inventory row {i}")
        seen.add(key)
        media = r["resource_type"].upper() in {
            "PDF", "JPG", "JPEG", "GIF", "WEBP", "PNG", "SVG", "IMAGE", "AVIF"}
        if r["inspection_status"] == "COMPLETE":
            if media and key not in logged:
                errors.append(f"missing visual row for inventory {i}")
        else:
            if key in logged or not r["notes"].strip():
                errors.append(f"inconsistent inspection row {i}")
            review.append(f"uninspected resource row {i}")
    if logged - seen:
        errors.append("visual record absent from inventory")
    return errors, review


def service_errors(s):
    errors = []
    start, end = s["operating_start_date"], s["operating_end_date"]
    if bool(start) != bool(end) or (start and date.fromisoformat(start) > date.fromisoformat(end)):
        errors.append("calendar")
    unpublished = (s.get("reservation_deadline_status") == "NOT_PUBLISHED"
                   and not s.get("reservation_deadline") and not s.get("reservation_deadline_reference")
                   and bool(s.get("source_url")))
    if s["reservation_required"] and not unpublished and not (s.get("reservation_deadline") and s.get("reservation_deadline_reference")):
        errors.append("reservation")
    if s["reservation_required"] and not unpublished and s.get("reservation_deadline_reference") not in (
            "travel_date", "check_in_date", "check_out_date", "departure_date", "arrival_date", "usage_date"):
        errors.append("invalid booking reference date")
    if s["direction"] == "two_way" and not s["return_trips"]:
        if s["return_status"] != "NOT_PUBLISHED" and not re.fullmatch("IN_REPO_GTFS_FEED_[0-9]+", s["return_status"] or ""):
            errors.append("missing return")
    ids = set()
    for direction in ("outbound", "return"):
        trips = s[direction+"_trips"]
        if s["return_status"] == "PUBLISHED" and s["direction"] == "two_way" and not trips:
            errors.append("missing "+direction)
        if trips and s["operational_status"] not in ("ACTIVE", "SEASONAL"):
            errors.append("inactive service")
        last = -1
        for t in trips:
            dep = minutes(t["departure_time"])
            offset = t["arrival_day_offset"]
            if t["direction"] != direction or not t["trip_id"] or t["trip_id"] in ids:
                errors.append("direction or trip ID")
            ids.add(t["trip_id"])
            if dep < last or offset not in (0, 1):
                errors.append("time order")
            last = dep
            if t["arrival_time"] is not None:
                duration = minutes(t["arrival_time"]) + 1440*offset - dep
                if not 0 < duration < 1440:
                    errors.append("arrival offset")
    return errors


# Independently reviewed winter journeys (hotel-bound, then hotel departure).
# Oak Forest times use JR Hakuba as the off-site endpoint, not the intermediate BT.
PROTECTED = {
    "zao_shiki_no_hotel": ({"10:30", "14:00"}, {"09:30", "13:00"}),
    "hotel_oak_forest_hakuba": ({"16:10", "17:10"}, {"09:00", "10:00"}),
    "hotel_taikan_tsunagi": ({"14:10", "16:10"}, {"09:10", "10:30"}),
    "hotel_shion_tsunagi": ({"15:00"}, {"09:50"}),
}


def schedule_checks(key, services):
    errors = []
    if key in PROTECTED:
        for direction, expected in zip(("outbound", "return"), PROTECTED[key]):
            times = {t["departure_time"] for s in services for t in s[direction+"_trips"]}
            if expected - times:
                errors.append(f"{key} missing existing {direction} departures {sorted(expected-times)}")
    if key in {"hotel_goryukan_hakuba", "lime_resort_myoko", "hotel_taiko_akakura"} and not services:
        errors.append(key+" missing existing transfer service")
    return errors


def entrance_checks(investigation, target):
    errors = []
    if len(investigation) != len(target) or {r["hotel_id"] for r in investigation} != target:
        errors.append("entrance inventory IDs")
    for r in investigation:
        key = r["hotel_id"]
        if r["entrance_classification"] in ("A", "B") and r["ownership_verified"].upper() not in ("YES","TRUE","VERIFIED"):
            errors.append(key+" entrance ownership")
        # Relation 9817659 has two outer ways. Adjacent inns are not its members.
        if key == "meitoyu_so_takamiya":
            ids = set(re.findall(r"\d+", r["osm_building_ids"]))
            if ids & {"705939798","705945868"} or not ("9817659" in ids or {"705939796","705939797"} <= ids):
                errors.append(key+" check OSM relation 9817659 and exclude neighbouring inns")
    return errors


def walking_checks(w):
    if w.get("walking_distance_m") is None and w.get("walking_duration_seconds") is None:
        return []
    errors = []
    if not any(str(w.get(f) or "").strip() for f in ("destination_stop_id","stop_id","stop_name")):
        errors.append("missing destination")
    if any(w.get(f) is None for f in ("straight_distance_m","start_snap_distance_m","end_snap_distance_m")):
        errors.append("missing geometry")
    return errors


# Requirements confirmed separately against hotel booking pages.
def booking_checks(key, services):
    rules = {
        "marillen_hotel_hakuba": r"24\s*(?:hours?|h|時間)",
        "hotel_goryukan_hakuba": r"(?:2|two)\s*(?:days?|日)",
        "lime_resort_myoko": r"previous day|day (?:before|prior)|前日|1 day prior",
        "hotel_taiko_akakura": None,
    }
    if key not in rules:
        return []
    required = [s for s in services if s.get("reservation_required") is True
                and s.get("operational_status") in ("ACTIVE", "SEASONAL")]
    if not required:
        return [key+" mandatory reservation missing"]
    pattern = rules[key]
    if pattern and not any(re.search(pattern, s.get("reservation_deadline") or "", re.I)
                           for s in required):
        return [key+" check existing advance booking deadline"]
    return []


def delivery_checks(folder, batch, data):
    errors = []
    expected = {h["hotel_id"]:h for h in data["hotels"]}
    def check_ids(records, label):
        if len(records) != len(expected) or {r["hotel_id"] for r in records} != set(expected):
            errors.append(label+" IDs")

    for suffix in ("HANDOFF.md", "VALIDATION.md", "ENTRANCE_CANDIDATES.json",
                   "BASELINE_COMPARISON.csv", "OMISSION_AUDIT.csv"):
        file = folder/(batch+"_"+suffix)
        if not file.is_file() or not file.read_text(encoding="utf-8-sig").strip():
            errors.append("missing or empty "+suffix)
            continue
        if suffix.endswith(".md"):
            continue
        if suffix.endswith(".json"):
            candidates = json.loads(file.read_text(encoding="utf-8-sig"))
            if candidates["batch"] != batch or candidates["github_sha"] != data["github_sha"]:
                errors.append("candidate baseline")
            check_ids(candidates["hotels"], suffix)
            for item in candidates["hotels"]:
                if not isinstance(item["candidates"], list):
                    errors.append(item["hotel_id"]+" invalid candidate list")
            continue
        records = rows(file)
        check_ids(records, suffix)
        for r in records:
            key = r["hotel_id"]
            if key not in expected:
                continue
            hotel = expected[key]
            if suffix.startswith("BASELINE"):
                if int(r["new_service_count"]) != len(hotel["services"]):
                    errors.append(key+" service count mismatch")
                if int(r["original_service_count"]) > int(r["new_service_count"]):
                    errors.append(key+" service reduction needs review")
            elif r["walking_destinations_identified"].strip().upper() == "YES":
                if any(not (w.get("destination_stop_id") or w.get("stop_id") or "").strip()
                       or (w.get("destination_stop_id") or w.get("stop_id")).upper().startswith("UNRESOLVED")
                       for w in hotel["winter_walking_routes"]):
                    errors.append(key+" unresolved destination marked identified")
    return errors


def audit(folder, batch, first, expected=None):
    if not re.fullmatch(r"RECOVERY_[0-9]{2}[A-Z]", batch) or first < 1:
        raise ValueError("invalid range")
    def load(suffix):
        return json.loads((folder/(batch+"_"+suffix+".json")).read_text(encoding="utf-8-sig"))
    data, progress, delta = map(load, ["RESULTS", "PROGRESS", "DELTA"])
    evidence = rows(folder/(batch+"_EVIDENCE.csv"))
    visual = rows(folder/(batch+"_VISUAL_AUDIT.csv"))
    hotels = data["hotels"]
    baseline = rows(ROOT/"tools/reviews/recovery02/HOTELS.csv")[first-1:first+9]
    target = {r["hotel_id"] for r in baseline}
    errors, review = [], []
    if batch >= "RECOVERY_05F":
        errors.extend(delivery_checks(folder,batch,data))
    if not target or data["hotel_count"] != len(target):
        errors.append("baseline size")
    for label, ids in (("results", [h["hotel_id"] for h in hotels]),
                       ("progress", progress["completed_hotel_ids"]),
                       ("delta", [h["hotel_id"] for h in delta["hotels"]])):
        if len(ids) != len(target) or set(ids) != target:
            errors.append(label+" IDs")
    if progress["pending_hotel_ids"] or any(d["batch"] != batch for d in (data, progress, delta)):
        errors.append("incomplete or mixed batches")
    if not valid_commit(data["github_sha"], expected) or data["github_sha"] != progress["github_sha"]:
        errors.append("repository baseline")
    for f in folder.glob(batch+"_*"):
        if f.suffix in (".json", ".csv", ".md", ".py") and SECRET.search(f.read_text(encoding="utf-8-sig")):
            errors.append("possible credential in "+f.name)
    inventory = folder/(batch+"_SOURCE_INVENTORY.csv")
    if inventory.is_file():
        issues, pending = inventory_checks(rows(inventory), visual, target)
        errors.extend(issues)
        review.extend(pending)
    elif batch >= "RECOVERY_05D":
        errors.append("missing source inventory")
    if batch >= "RECOVERY_05E":
        investigation = rows(folder/(batch+"_ENTRANCE_INVESTIGATION.csv"))
        errors.extend(entrance_checks(investigation, target))
        classes = {r["hotel_id"]:r["entrance_classification"] for r in investigation}
        for h in hotels:
            if classes.get(h["hotel_id"]) != h["entrance_classification"]:
                errors.append(h["hotel_id"]+" entrance classification mismatch")
    docs = {}
    for i, r in enumerate(visual, 2):
        url = r["document_url"]
        if r["hotel_id"] not in target or not url.startswith("https://") or not visual_ok(r):
            errors.append("visual row "+str(i))
        docs[r["hotel_id"], url] = int(r["total_pages"])
    if "zao_shiki_no_hotel" in target:
        for suffix in ("01","02","03","02-1","02-2","02-3"):
            url = "https://www.zao-shikinohotel.jp/access/images/img_way"+suffix+".jpg"
            if ("zao_shiki_no_hotel", url) not in docs:
                errors.append("missing Zao boarding photo "+suffix)
    sources = set()
    for i, r in enumerate(evidence, 2):
        url = r["source_url"]
        if r["hotel_id"] not in target or not url.startswith("https://"):
            errors.append("source row "+str(i))
        if r["verification_status"] == "VERIFIED":
            if not all(r[k].strip() for k in ("source_title","date_accessed","supporting_excerpt_or_visual_description")):
                errors.append("empty evidence row "+str(i))
            if re.search(r"\.(pdf|png|jpe?g|webp|gif)(?:\?|$)",url,re.I) and (r["hotel_id"],url) not in docs:
                errors.append("unlogged document row "+str(i))
            sources.add((r["hotel_id"],url))
    count = [0,0]
    pins = set()
    for h in hotels:
        key = h["hotel_id"]
        if not 24 <= h["building_latitude"] <= 46 or not 122 <= h["building_longitude"] <= 146:
            errors.append(key+" building")
        if h["entrance_classification"] in ("A","B"):
            pin = (h["entrance_latitude"], h["entrance_longitude"])
            if (None in pin or pin in pins or not 24 <= pin[0] <= 46 or not 122 <= pin[1] <= 146
                    or not h["supporting_evidence"] or (key,h["entrance_source_url"]) not in sources):
                errors.append(key+" entrance")
            pins.add(pin)
        errors.extend(booking_checks(key,h["services"]))
        errors.extend(schedule_checks(key,h["services"]))
        if len({s["service_id"] for s in h["services"]}) != len(h["services"]):
            errors.append(key+" duplicate service ID")
        for s in h["services"]:
            label = s["service_id"]
            if s["reservation_required"] and not deadline_specified(s.get("reservation_deadline")):
                review.append(label+" no clear booking cutoff")
            errors.extend(label+" "+m for m in service_errors(s))
            url = s["source_url"]
            if s["hotel_id"] != key or (s["verification_status"] == "VERIFIED" and (key,url) not in sources):
                errors.append(label+" source")
            if url and ".pdf" in url.lower() and not (1 <= int(s["source_page"] or 0) <= docs.get((key,url),0)):
                errors.append(label+" PDF page")
            for i,d in enumerate(("outbound_trips","return_trips")):
                count[i] += len(s[d])
            if s["operational_status"]=="SEASONAL" and not s["operating_start_date"]:
                review.append(label+" conditional dates")
        for w in h["winter_walking_routes"]:
            errors.extend(key+" walk "+m for m in walking_checks(w))
            if w["winter_access_status"] in ("A","B"):
                m = w["walking_distance_m"]
                gaps = [w["start_snap_distance_m"],w["end_snap_distance_m"]]
                if (not w["routing_source"] or not m or not w["walking_duration_seconds"] or None in gaps
                        or min(gaps)<0 or max(gaps)>50 or m<w["straight_distance_m"]
                        or (w["winter_access_status"]=="A" and not w["winter_evidence_url"])):
                    errors.append(key+" walking evidence")
    print("Hotels",len(hotels),"Trips",*count,"Declared documents",len(docs))
    print("REVIEW independently confirm source inventory, actual pages, hotel identity and timetables")
    for item in review:
        print("REVIEW",item)
    return errors


if __name__ == "__main__":
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument("folder",type=Path)
    p.add_argument("batch")
    p.add_argument("first",type=int)
    p.add_argument("--expected-sha")
    args = p.parse_args()
    try:
        issues = audit(args.folder,args.batch,args.first,args.expected_sha)
    except (ValueError,TypeError,KeyError,OSError,csv.Error,AttributeError) as exc:
        raise SystemExit("Invalid input: "+type(exc).__name__)
    for item in issues:
        print("FAIL",item)
    raise SystemExit(int(bool(issues)))
