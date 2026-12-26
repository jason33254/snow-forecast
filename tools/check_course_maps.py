"""Manual audit. Run python3 tools/check_course_maps.py > maps.csv
Use --online to fetch public links with curl. Compare SHA-256 values between
runs, then visually review changed maps for language and edition before editing.
A successful response alone does not verify a season or language.
"""
import argparse
import csv
import hashlib
import json
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
import re
import subprocess
import sys
from urllib.parse import quote, urldefrag, urlsplit

CATALOGUE = Path(__file__).resolve().parents[1] / "data/course_maps.json"


def expected(url):
    path = urlsplit(url).path.lower()
    if path.endswith(".pdf"):
        return "application/pdf"
    if re.search(r"\.(jpg|jpeg|png|webp|gif|svg|avif)$", path):
        return "image/"
    return ""


def fetch(url):
    target = quote(url, safe=":/?%&=+@;,$-_.!~*()")
    result = subprocess.run([
        "curl", "-q", "-sL", "--proto", "=http,https", "--max-redirs", "6",
        "--max-time", "30", "--max-filesize", "100000000",
        "-w", "\n%{http_code} %{content_type}", "--", target
    ], capture_output=True)
    if result.returncode:
        return f"curl-{result.returncode}", "", ""
    body, _, meta = result.stdout.rpartition(b"\n")
    code, _, mime = meta.decode(errors="replace").partition(" ")
    mime = mime.split(";")[0].strip().lower()
    if code == "200" and (not body or not mime.startswith(expected(url))):
        code = "check-content"
    return code, mime, hashlib.sha256(body).hexdigest()


def audit(data, online, output, ids):
    rows = []
    for key, resort in data["resorts"].items():
        if ids and key not in ids:
            continue
        maps = resort.get("maps", [])
        rows.append((key, "source", "" if maps else "missing-map", "", resort.get("sourcePage", "")))
        for item in maps:
            season = item["season"]
            state = "undated" if not season else "current" if season == data["season"] else "other-season"
            rows.append((key, state, season or "", "+".join(item["languages"]), item["url"]))
    urls = list(dict.fromkeys(urldefrag(row[-1]).url for row in rows if row[-1]))
    responses = {}
    if online:
        with ThreadPoolExecutor(4) as pool:
            responses = dict(zip(urls, pool.map(fetch, urls)))
    writer = csv.writer(output, lineterminator="\n")
    writer.writerow(["resort", "type", "edition_or_gap", "languages", "url", "http", "mime", "sha256"])
    for row in rows:
        writer.writerow([*row, *responses.get(urldefrag(row[-1]).url, ("", "", ""))])


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--online", action="store_true")
    parser.add_argument("resorts", nargs="*", help="Optional resort IDs")
    args = parser.parse_args()
    catalogue = json.loads(CATALOGUE.read_text(encoding="utf-8"))
    if set(args.resorts) - catalogue["resorts"].keys():
        parser.error("Unknown resort ID")
    audit(catalogue, args.online, sys.stdout, args.resorts)
