"""Match tenki.jp's currently skiable listings to the dashboard's resort IDs."""

import gzip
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
    "10133": "tadami",
    "10135": "taranokidai",
    "10144": "santa_present_park",
    "10170": "abira_anpeizan",
    "10184": "kyowa_ski",
    "10187": "odai_ski",
    "10191": "tayama",
    "10265": "churui_hakugindai",
    "10280": "gassan",
    "10285": "sannokura",
    "10304": "mineyama",
    "10306": "saku_parada",
    "11720": "haginoyama",
    "11729": "fus_snow",
    "11801": "greenpia_onuma",
    "12101": "namari_onsen",
    "12127": "moya_hills",
    "12128": "hakkoda",
    "12523": "miyagi_zao_sumikawa",
    "12529": "yamagata_akakura",
    "12530": "kamuro",
    "14134": "tenjindaira",
    "15122": "shiga_okushiga",
    "15128": "yamaboku",
    "15132": "hakuba_iwatake",
    "15133": "hakuba_happo",
    "15136": "hakuba_sanosaka",
    "15137": "kashimayari",
    "15141": "jiigatake",
    "15142": "norikura_mt",
    "15143": "nomugi_toge",
    "15145": "kirigamine",
    "15147": "kurumayama",
    "15169": "shirakaba_ikenotaira",
    "15172": "hakuba_cortina",
    "15182": "saku_parada",
    "15185": "kitashiga_komaruyama",
    "15187": "takeshi_banshogahara",
    "15605": "hida_nagareha",
    "15606": "hida_nagareha",
    "15609": "honokidaira",
    "15613": "mont_deus",
    "15653": "ina_ski",
    "15658": "heavens_sonohara",
    "15810": "skijam",
    "15828": "hakusan_seymour",
    "15844": "tateyama",
    "15845": "unazuki",
    "15857": "iox_arosa",
    "16101": "ohana_resort",
    "16103": "hakodateyama",
    "16501": "hachikita",
    "16506": "hachikita",
    "16524": "manba",
    "16610": "daisen",
    "18033": "megahira",
    "19302": "kuju_forest",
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


HAKUNORI = "https://www.hakunori.com/"


def hakunori_status(html, timestamp):
    # The ski course table and sightseeing lift table are separate.
    stamp = re.search(r'天候／コンディション.{0,200}?<span>(\d{4}-\d\d-\d\d \d\d:\d\d)', html, re.S)
    if not stamp:
        return None
    updated = datetime.fromisoformat(stamp[1]).replace(tzinfo=JST)
    if updated.date() != timestamp.date() or abs(updated - timestamp) > timedelta(hours=1):
        return None
    table = re.search(r'<th>コース名</th>[^<]*<th[^>]*>オープン状況</th>(.*?)</table>', html, re.S)
    if not table or table[1].count('class="first"') != 15:
        return None
    signs = re.findall(r'/sign_(maru|batsu)\.png"', table[1])
    if len(signs) != 15:
        return None
    opened = signs.count("maru")
    return "open" if opened == 15 else "partial" if opened else "suspended"


def map_reports(html, resorts, timestamp, sources=None):
    """Fill gaps from the nationwide tenki.jp map, never infer status from absence."""
    stamp = re.match(r"<!-- season/ski/map/.*?generate at ([\d :-]+) -->", html)
    if not stamp:
        return {}
    generated = datetime.fromisoformat(stamp[1]).replace(tzinfo=JST)
    if generated.date() != timestamp.date() or abs((timestamp-generated).total_seconds()) > 3600:
        return {}
    rows = re.findall(
        r'L\.marker\(\[([\d.]+),\s*([\d.]+)\].*?(/season/ski/\d+/\d+/(\d+)/index\.html)'
        r'.*?class="map-point-ski-name"[^>]*>([^<]+).*?滑走状況：([^<]+)', html
    )
    reports = {}
    paths = {}
    for lat, lon, path, code, name, condition in rows:
        status = CONDITIONS.get(condition.strip())
        if not status or code == "15126":
            continue
        # A joint pre-opening or season-end bulletin applies to both areas.
        # A positive report cannot establish which side is skiable.
        if code == "12111":
            if status == "closed" and "パノラマ" in name and "下倉" in name:
                for key in ("hachimantai", "hachimantai_shimokura"):
                    reports.setdefault(key, set()).add(status)
                    paths.setdefault(key, []).append(path)
            continue
        matches = [
            r["id"] for r in resorts
            if (r["id"] == ALIASES[code] if code in ALIASES else normalize(r["name_ja"]) == normalize(unescape(name)))
            and ((float(lat)-r["lat"])*111)**2 + ((float(lon)-r["lon"])*90)**2 <= 4**2
        ]
        if len(matches) == 1:
            reports.setdefault(matches[0], set()).add(status)
            paths.setdefault(matches[0], []).append(path)
    if sources is not None:
        sources.update({key: paths[key] for key, values in reports.items() if len(values) == 1})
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


NORTHERN_REPORTS = {
    "niseko_village": "https://www.niseko.ne.jp/ja/niseko-lift-status/#tag_niseko_v",
    "asahidake": "https://asahidake.hokkaido.jp/ja/",
    "sanlaiva": "https://sanlaiva.com/",
    "orofure": "https://orofure.web.fc2.com/",
    "miyagi_zao_shichikashuku": "https://zao-7kashuku.jp/ski/",
}


def northern_status(key, html, timestamp):
    """Require a matching Japan-local bulletin date and explicit skiing evidence."""
    clean = re.sub(r"<!--.*?-->|<(script|style)\b.*?</\1>", " ", html, flags=re.S | re.I)
    text = unicodedata.normalize("NFKC", unescape(re.sub(r"<[^>]+>", " ", clean)))
    text = "".join(text.split())
    day = timestamp.strftime("%Y/%m/%d")
    jp = f"{timestamp.year}年{timestamp.month}月{timestamp.day}日"
    if key == "sanlaiva":
        if f"更新:{day}" not in text or f"{jp}更新" not in text:
            return None
        if "営業を中止しました" in text or "営業を終了しました" in text:
            return None
        lifts = re.search(r"第1リフト:(.*?)第2リフト:(.*?)第3リフト:(.*?)更新:", text)
        if lifts and re.search(r"本日も?\d+:\d+より営業いたします", text):
            times = [bool(re.fullmatch(r"\d{1,2}:\d{2}[~〜-]\d{1,2}:\d{2}", v)) for v in lifts.groups()]
            if any(times) and "×" in lifts.groups():
                return "partial"
    elif key == "asahidake":
        # The ropeway also carries sightseers. Require explicit course permission.
        if f"本日{day}の運行時間" in text and "ロープウェイ運行状況運行中" in text:
            notice = re.search(r"圧雪コース利用開始※(\d{4})年(\d{1,2})月(\d{1,2})日.{0,75}持ち込みが可能.{0,28}利用可能コースはBコース[〜~]Cコース", text)
            if notice and "滑走禁止" not in text:
                start = datetime(*map(int, notice.groups()), tzinfo=JST)
                if start.date() <= timestamp.date() and timestamp < datetime(start.year+1, 6, 1, tzinfo=JST):
                    return "partial"
    elif key == "orofure":
        if f"今日の天気{jp}" in text and f"R{timestamp.year-2018}、オロフレスキー場オ-プン予定未定(雪不足の為)" in text:
            return "closed"
    elif key == "miyagi_zao_shichikashuku":
        if (re.search(timestamp.strftime("%Y%m/%d") + r"[A-Za-z]{3}[AP]M\d+:\d+更新", text)
                and "積雪不足により営業開始を延期" in text
                and all(f"第{i}リフト0:00〜0:00" in text for i in range(1, 4))):
            return "closed"
    return None


def village_status(rows, timestamp):
    # Niseko United uses area 394. The feed spells the course field "cource_state".
    # Lift statuses can be weeks old, so require two fresh course bulletins.
    if not isinstance(rows, list) or len(rows) != 2:
        return None
    if any(not isinstance(row, dict) for row in rows) or {r.get("name") for r in rows} != {"山麓", "山頂"}:
        return None
    for row in rows:
        updated = datetime.fromisoformat(str(row.get("updateDate")).replace("Z", "+00:00"))
        if (updated.tzinfo is None or updated.astimezone(JST).date() != timestamp.date()
                or updated > timestamp + timedelta(hours=1) or row.get("cource_state") != "一部可能"):
            return None
    return "partial"


def northern_report(key, timestamp):
    url = NORTHERN_REPORTS[key]
    if key == "niseko_village":
        url = "https://web-api.yukiyama.biz/web-api/latest-weather/backward?lang=ja&skiareaId=394"
    request = urllib.request.Request(url, headers={
        "User-Agent": "SnowForecast/1.0 (+https://jason33254.github.io/snow-forecast/)"})
    try:
        with urllib.request.urlopen(request, timeout=10) as response:
            body = response.read()
            if response.headers.get("Content-Encoding") == "gzip":
                body = gzip.decompress(body)
            if key == "niseko_village":
                payload = json.loads(body)
                return village_status(payload.get("results"), timestamp) if isinstance(payload, dict) else None
            return northern_status(key, body.decode("utf-8"), timestamp)
    except (OSError, ValueError, EOFError) as error:
        print(f"{key} bulletin unavailable: {error}")
        return None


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


def nationwide_snapshot(report, total):
    """Keep sparse updates separate so they cannot date-stamp old observations."""
    try:
        previous = json.loads((ROOT / "data/open_resorts.json").read_text(encoding="utf-8"))
        prior = datetime.fromisoformat(previous["as_of"])
        age = datetime.fromisoformat(report["as_of"]) - prior
        baseline = len(previous["statuses"]) if age <= timedelta(hours=48) else 0
    except (OSError, ValueError, TypeError, KeyError):
        previous = {"as_of": None, "resort_ids": [], "statuses": {}, "sources": {}}
        baseline = 0
    # Mirror the dashboard thresholds. A full set of explicit closures is valid.
    count = len(report["statuses"])
    if count < total and (count * 4 < total or count * 2 < baseline or not report["resort_ids"]):
        print(f"::warning::Limited coverage ({count}/{total}). Keeping the nationwide timestamp "
              "and publishing only the verified observations as a partial update.")
        return {**previous, "partial_report": report}
    return report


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
    sources = {}
    with ThreadPoolExecutor(max_workers=3) as pool:
        for (path, _), report in zip(candidates, pool.map(check_condition, candidates)):
            for resort_id, status in report.items():
                sources.setdefault(resort_id, []).append(path)
                # Different slopes at one resort can report different conditions.
                if resort_id in statuses and statuses[resort_id] != status:
                    previous = statuses[resort_id]
                    status = "partial" if {previous, status} & {"open", "partial"} else "suspended"
                statuses[resort_id] = status
    try:
        with urllib.request.urlopen("https://tenki.jp/season/ski/map/", timeout=15) as response:
            map_sources = {}
            extra = map_reports(response.read().decode("utf-8"), resorts, timestamp, map_sources)
        for key, status in extra.items():
            statuses.setdefault(key, status)
            sources.setdefault(key, map_sources[key])
    except (OSError, ValueError) as error:
        if not statuses:
            raise
        print(f"Supplementary ski conditions unavailable: {error}")
    # An HTTP 200 with zero listings and a map full of "---" is missing data.
    # Check before local bulletins so one resort cannot replace the national report.
    # Explicit closures and suspensions still count, even with no open resorts.
    if not statuses:
        print("::warning::No verified nationwide ski conditions from tenki.jp. "
              "Keeping the previous report and its original timestamp.")
        return
    if "hakuba_norikura" not in statuses:
        try:
            with urllib.request.urlopen(HAKUNORI, timeout=12) as response:
                status = hakunori_status(response.read().decode("utf-8"), timestamp)
            if status:
                statuses["hakuba_norikura"] = status
                sources["hakuba_norikura"] = [HAKUNORI]
        except (OSError, ValueError) as error:
            print(f"Hakunori course report unavailable: {error}")
    missing = [key for key in NORTHERN_REPORTS if key not in statuses]
    with ThreadPoolExecutor(max_workers=3) as pool:
        for key, status in zip(missing, pool.map(lambda k: northern_report(k, timestamp), missing)):
            if status:
                statuses[key] = status
                sources[key] = [NORTHERN_REPORTS[key]]
    confirmed = sorted(key for key, value in statuses.items() if value in {"open", "partial"})
    result = {"as_of": timestamp.isoformat(), "resort_ids": confirmed, "statuses": statuses, "sources": sources}
    save_snapshot(nationwide_snapshot(result, len(resorts)))
    print(f"Matched {len(confirmed)} resorts from {len(listings)} tenki.jp listings at {timestamp}")


if __name__ == "__main__":
    main()
