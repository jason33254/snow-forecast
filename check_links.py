#!/usr/bin/env python3
"""Verify official course map and live camera links in data/course_maps.json and data/live_cams.json.

Usage:
  python3 check_links.py                    # Check all direct PDF/image course maps + live cam snapshots
  python3 check_links.py --seasonal-only    # Check only year-stamped course maps (fast 2027-2028 season audit)
  python3 check_links.py --include-pages    # Also check resort webpage URLs
"""
from __future__ import annotations

import argparse
import json
import sys
import urllib.request
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

ROOT = Path(__file__).resolve().parent
UA = "Mozilla/5.0 (compatible; JapanSnowForecastLinkCheck/1.0)"


def check_url(url: str, expect_binary: bool = False, timeout: int = 10) -> tuple[bool, str]:
    for method in ("HEAD", "GET"):
        try:
            headers = {"User-Agent": UA}
            if method == "GET":
                headers["Range"] = "bytes=0-1024"
            req = urllib.request.Request(url, method=method, headers=headers)
            with urllib.request.urlopen(req, timeout=timeout) as resp:
                status = resp.status
                ctype = (resp.headers.get("Content-Type") or "").lower()
                if status not in (200, 206):
                    continue
                if expect_binary and "text/html" in ctype:
                    return False, f"SOFT-404 ({status} {ctype})"
                return True, f"{status} {ctype.split(';')[0]}"
        except Exception as exc:
            if method == "GET":
                return False, f"ERR: {exc}"
    return False, "ERR: failed"


def main() -> int:
    parser = argparse.ArgumentParser(description="Verify course map & live camera URLs.")
    parser.add_argument("--seasonal-only", action="store_true", help="Only check seasonal_url course maps")
    parser.add_argument("--include-pages", action="store_true", help="Also verify course webpage URLs")
    parser.add_argument("--skip-cams", action="store_true", help="Skip live camera image checks")
    parser.add_argument("--workers", type=int, default=16, help="Concurrent worker count")
    args = parser.parse_args()

    cm_path = ROOT / "data" / "course_maps.json"
    lc_path = ROOT / "data" / "live_cams.json"
    cm_doc = json.loads(cm_path.read_text(encoding="utf-8"))
    lc_doc = json.loads(lc_path.read_text(encoding="utf-8"))

    tasks: list[tuple[str, str, str, str, bool]] = []
    for rid, entry in cm_doc.get("resorts", {}).items():
        if args.seasonal_only and not entry.get("seasonal_url"):
            continue
        for lang in ("zh", "en", "ja"):
            spec = entry.get(lang)
            if not isinstance(spec, dict):
                continue
            for kind in ("pdf", "img"):
                if spec.get(kind):
                    tasks.append(("course_map", rid, f"{lang}.{kind}", spec[kind], True))
            if args.include_pages and spec.get("page"):
                tasks.append(("course_page", rid, f"{lang}.page", spec["page"], False))

    if not args.skip_cams and not args.seasonal_only:
        for rid, entry in lc_doc.get("resorts", {}).items():
            for i, cam in enumerate(entry.get("cams", [])):
                if cam.get("type") == "img" and cam.get("img"):
                    tasks.append(("live_cam", rid, f"cam[{i}].img", cam["img"], True))

    print(f"Season: {cm_doc.get('season')} | Checking {len(tasks)} URLs...")

    def run(t):
        cat, rid, field, url, expect_bin = t
        ok, detail = check_url(url, expect_binary=expect_bin)
        return (cat, rid, field, url, ok, detail)

    with ThreadPoolExecutor(max_workers=args.workers) as pool:
        results = list(pool.map(run, tasks))

    failures = [r for r in results if not r[4]]
    print(f"Done. OK: {len(results) - len(failures)} / {len(results)} | Failures: {len(failures)}")
    for cat, rid, field, url, _, detail in failures:
        print(f"  [FAIL] {cat} {rid} ({field}): {detail} -> {url}")

    return 1 if failures else 0


if __name__ == "__main__":
    sys.exit(main())
