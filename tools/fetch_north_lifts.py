"""Collect northern lift boards without turning timetables into running reports."""
if __package__:
    from .lift_notices import optional_notice, retry_read
else:
    from lift_notices import optional_notice, retry_read

import concurrent.futures
from datetime import datetime, timedelta, timezone
from email.utils import parsedate_to_datetime
import gzip
import html
import json
import re
import sys
import unicodedata
import urllib.request

JST = timezone(timedelta(hours=9))
URLS = {
    # Public board embedded by https://sahoro-resort.com/winter/ski/course-info
    "sahoro": "https://web-api.yukiyama.biz/web-api/latest-facility/backward?skiareaId=381&facilityType=lift",
    "niseko": "https://www.grand-hirafu.jp/snow/status/",
    "appi": "https://www.appi.co.jp/snow-mountain-resort/info/",
    "hachimantai": "https://www.hachimantai.co.jp/winter/panorama/lift/",
    "hachimantai_shimokura": "https://www.hachimantai.co.jp/winter/shimokura/lift/",
    "amihari_onsen": "https://www.qkamura.or.jp/iwate/ski/",
    "iwate_kogen": "https://iwatekogen.jp/gelande/",
    "shizukuishi": "https://www.princehotels.co.jp/ski/shizukuishi/winter/coursemap/",
    "okunakayama": "https://www.okunakayamakogen.jp/winter-season/lift-status/",
}

# These are the operator boards used by the ski areas' public lift pages.
# Rusutsu's /lift-and-trail-status/ reads get-front.php. The Iwate association
# pages embed a separate introduction.cgi response for each member resort.
HOKKAIDO = {
    "furano": "https://www.princehotels.co.jp/ski/furano/winter/coursemap/",
    "rusutsu": "https://rusutsu.com/assets/partial/ajax/trail-and-lift/get-front.php",
    "kiroro": "https://www.kiroro.co.jp/ja/dashboard/",
    "teine": "https://sapporo-teine.com/snow/gelande-report",
    "tomamu": "https://www.snowtomamu.jp/winter/ski/ski-slope/condition/",
    "sapporo_moiwa": "https://sapporo-moiwa.jp/skiareainformation/",
    "sapporo_kokusai": "https://www.sapporo-kokusai.jp/slopes/",
}
IWATE_SUMMARIES = {"geto": "geto", "namari_onsen": "namari", "amihari_summary": "amihari",
                   "hiraniwa": "hiraniwa", "matsurube": "matsurube", "tayama": "tayama"}
URLS.update(HOKKAIDO)
URLS.update({k: "https://www.iwate-ski.gr.jp/cgi-bin/introduction.cgi?c=" + code
             for k, code in IWATE_SUMMARIES.items()})

NISEKO = {
    "niseko": (
        "エースゴンドラ(10人乗り)",
        "キングゴンドラ(8人乗り)",
        "エースファミリークワッド",
        "エース第3クワッド",
        "エース第4ペア",
        "キング第３シックス",
        "キング第４シングル",
        "キングホリデーペア",
        "スインギングモンキー",
    ),
    "niseko_hanazono": (
        "HANAZONOシンフォニーゴンドラ",
        "HANAZONO第1リフト フード付",
        "花園第2クワッド",
        "花園第3クワッド フード付",
    ),
    "niseko_village": (
        "ニセコゴンドラ",
        "アッパービレッジゴンドラ",
        "ビレッジエクスプレス",
        "コミュニティーチェア",
        "バンザイチェア",
        "新森のゴンドラ",
        "カントリーロードチェア",
        "ワンダーランドチェアA・B",
    ),
    "niseko_annupuri": (
        "アンヌプリゴンドラ",
        "ドリーム第1クワッド",
        "ジャンボ第1クワッド",
        "ジャンボ第2ペア",
        "ジャンボ第3ペア",
        "ジャンボ第4ペア",
    ),
}
STATES = {
    "運行予定": "運行予定", "運行待ち": "準備中", "待機調査中": "天候調査中",
    "天候調査中": "天候調査中", "天候調査中/一時運休中": "天候調査中/一時運休中",
    "運休/本日営業終了": "運休/営業終了", "運休/営業時間外": "運休/営業時間外",
    "運行中": "運行中", "運転中": "運行中", "営業中": "運行中", "運行": "運行中",
    "○": "運行中", "〇": "運行中", "×": "運休", "運休": "運休", "運休中": "運休",
    "運休/閉鎖中": "運休", "一時運休": "一時運休", "準備中": "準備中",
    "営業終了": "営業終了", "本日営業終了": "営業終了", "減速運転": "減速運転",
}


def text(value):
    return " ".join(html.unescape(re.sub("<[^>]+>", " ", value)).split())


def board(key, stamp, records, checked=False):
    rows, hours = {}, {}
    for name, raw, span, note in records:
        raw = raw or ""
        state = STATES.get(raw, "未確認")
        # Some operators put the cause in the status rather than the note.
        # Require a complete statement so conditional notices remain unknown.
        stop = re.fullmatch(r"(?:(?:強風|暴風|大雪|豪雪|機械故障|設備故障|積雪不足|雪不足|点検|整備)(?:のため|の為|により)(一時運休|運休中|運休)|(一時運休|運休中|運休)[（(](?:強風|暴風|大雪|豪雪|機械故障|設備故障|積雪不足|雪不足|点検|整備)[）)])", raw)
        if stop:
            state = STATES[stop[1] or stop[2]]
            note = (raw + " " + note).strip()
        clocks = re.findall(r"(?<!\d)(\d{1,2}:[0-5]\d)", span)
        pair = [t.zfill(5) for t in clocks] if len(clocks) == 2 else []
        item = (state, note[:180], pair)
        if name in rows and rows[name] != item:
            item = ("未確認", "", [])
        rows[name] = item
        if item[2]:
            hours[name] = item[2]
        else:
            hours.pop(name, None)
    return dict(id=key, updated=stamp, asOfCheck=checked, hours=hours,
                rows=[[k, v[0], v[1]] for k, v in rows.items()])


def published(value):
    match = re.fullmatch(r"(\d{4})[./](\d{1,2})[./](\d{1,2})\.?\s+(\d{1,2}):(\d{2})(?:\s*更新)?", text(value))
    if not match:
        return None
    return datetime(*map(int, match.groups()), tzinfo=JST).isoformat()


def prince_last_boarding(section):
    # Read only this lift's note. A neighbouring lift may have different hours.
    note = unicodedata.normalize("NFKC", text(section))
    pair = []
    for direction in ("上り", "下り"):
        hits = re.findall(direction + r"最終乗車\s*[:]?\s*(\d{1,2}):([0-5]\d)\s*([AP])\.?M", note, re.I)
        if len(hits) != 1 or not 1 <= int(hits[0][0]) <= 12:
            return None
        h, m, ampm = hits[0]
        pair.append(f"{int(h)%12+(12 if ampm.upper()=='P' else 0):02}:{m}")
    return pair if pair[0] <= pair[1] else None


def prince_board(key, page, checked):
    # The course and activity sections reuse the same status icons. Require
    # both a lift name and the adjacent status cell for that specific lift.
    page = re.sub(r"<!--.*?-->", "", page, flags=re.S)
    boarding = []
    icons = {"open": "運行中", "part": "準備中", "close": "運休"}
    rows = []
    pattern = (r"""<p\s+class=["']?name["']?\s*>\s*<span\s+class=["']?num["']?\s*>\s*[A-Z]\s*</span>([^<]+)</p>\s*"""
               r"""<p\s+class=["']?status["']?\s*>\s*<img\b[^>]*?\bsrc=["']?[^\s"'<>]*/ski_status_([a-z]+)(?:_02)?\.png""")
    for match in re.finditer(pattern, page, re.I):
        name = "".join(text(match[1]).split())
        if not name.endswith(("リフト", "ロープウェー", "ゴンドラ")):
            continue
        state = icons.get(match[2])
        section = re.split(r'</a>|<p\s+class=["\']?name\b', page[match.end():match.end()+1600], maxsplit=1)[0]
        if key == "shizukuishi" and name == "ロープウェー":
            boarding.append(prince_last_boarding(section))
        hours = re.search(r"営業時間\s*<span>([^<]*)</span>", section)
        clocks = re.findall(r"([01]?\d):([0-5]\d)\s*([AP])\.?M", hours[1], re.I) if hours else []
        times = [f"{int(h)%12+(12 if ap.upper()=='P' else 0):02}:{m}"
                 for h, m, ap in clocks if 1 <= int(h) <= 12]
        if len(times) == 3 and "平日" in hours[1]:
            # Apply the shorter cutoff on weekdays including uncertain holidays.
            times = [times[0], times[2] if datetime.fromisoformat(checked).weekday() < 5 else times[1]]
        span = "-".join(times) if len(times) == 2 else ""
        rows.append((name, state, span, ""))
    area = board(key, checked, rows, True)
    if boarding:
        # Explicit null prevents a changed or ambiguous note from silently using a prior cutoff.
        area["lastBoarding"] = {"ロープウェー": boarding[0] if len(boarding) == 1 else None}
    return area


def extended_board(key, page, checked):
    records = []
    if key == "rusutsu":
        data = json.loads(page)
        stamp = datetime.fromtimestamp(int(data["other"]["update"]), JST).isoformat()
        for row in data["lift"]:
            def clock(prefix):
                return f'{int(row[prefix+"h"]):02}:{int(row[prefix+"m"]):02}'
            span = clock("s") + "-" + clock("e") if row["stat"] in ("運転中", "運行待ち", "減速運転") else ""
            records.append((text(row["nm"]), row["stat"], span, text(row.get("remark") or "")))
        return board(key, stamp, records)

    page = unicodedata.normalize("NFKC", re.sub(r"<!--.*?-->", "", page, flags=re.S))
    if key in IWATE_SUMMARIES:
        # This is a resort-wide operating bulletin. Never copy it to lift rows.
        info = re.search(r"<dt>\s*リフト運行状況:\s*</dt>\s*<dd>(.*?)</dd>\s*</dl>\s*"
                         r'<p class="date">\s*update:(.*?)</p>', page, re.S)
        if not info:
            return None
        summary, stamp = text(info[1]), published(info[2])
        if not stamp or summary not in ("運行停止", "一部リフト可", "全リフト可"):
            return None
        resort = "amihari_onsen" if key == "amihari_summary" else key
        return dict(id=resort, updated=stamp, summary=summary, rows=[])

    if key == "sapporo_kokusai":
        # The SVG classes are the resort's status key. The table alone is a
        # schedule and cannot be used to announce an opening.
        states = {"service": "運行中", "scheduled": "運行予定", "stop": "運休",
                  "suspend": "天候調査中/一時運休中"}
        spans = {}
        for row in re.findall(r"<tr\b[^>]*>(.*?)</tr>", page, re.S):
            cells = re.findall(r"<td\b[^>]*>(.*?)</td>", row, re.S)
            if len(cells) == 4:
                spans[text(cells[0])] = text(cells[3])
        for name, code in re.findall(r'<g\s+id="[^"]+"\s+data-name="([^"]+)"\s+class="(\w+)">', page):
            if name not in spans or code not in states:
                continue
            span = spans[name]
            state = "" if "運休" in span and code == "service" else states[code]
            records.append((name, state, span, ""))
        return board(key, checked, records, True)

    if key == "kiroro":
        date = re.search(r"Lift and Trail Status\s*<br\s*/?>([^<]+)</p>", page)
        items = re.findall(r'<div class="operation-status-item ico-lift [^"]+" data-lift-id="\d+">([^<]+)'
                           r'<span class="status [^"]+">([^<]+)</span>', page)
        for name, info in items:
            raw = re.split(r"\s*\d{1,2}:\d\d", info, 1)[0].strip()
            records.append((text(name), raw, info, ""))
    elif key == "teine":
        date = re.search(r'<dd class="greport__update__content">([^<]+)</dd>', page)
        for item in re.findall(r'<li class="list-label__item"[^>]*>(.*?)</li>', page, re.S):
            fields = re.findall(r'<p class="list-label__(?:title|text|status)[^"]*">(.*?)</p>', item, re.S)
            if len(fields) == 3 and "icon-" in item:
                name, span, state = map(text, fields)
                records.append((name, state, span, ""))
    elif key == "tomamu":
        # The course map below has another js-lift-updated clock.
        part = re.search(r'<section[^>]+id="lift-condition"[^>]*>(.*?)</section>', page, re.S)
        section = part[1] if part else ""
        date = re.search(r'<div class="condition-update js-lift-updated">([^<]+)</div>', section)
        states = {"running": "運行中", "tempstop": "一時運休", "stopped": "運休/営業時間外",
                  "schedule": "運行予定", "survey": "天候調査中"}
        for code, name in re.findall(r'<div class="lift-name [\w-]+ is-([\w-]+)">([^<]+)</div>', section):
            records.append((text(name), states.get(code), "", ""))
    elif key == "sapporo_moiwa":
        date = re.search(r'<p class="update">(.*?)</p>', page, re.S)
        for name, span, state, note in re.findall(
                r'<p class="left">([^<]+)</p>\s*<p class="time">([^<]*)</p>\s*'
                r'<p class="right">([^<]*)</p>\s*<p class="text-area">(.*?)</p>', page, re.S):
            if "リフト" in name:
                raw = re.sub(r"^[○〇×△]\s+(?=\S)", "", text(state))
                records.append((text(name), raw, text(span), "" if text(note) == "-" else text(note)))
    else:
        return None
    stamp = published(date[1]) if date else None
    return board(key, stamp, records) if stamp and records else None


def parse(key, page, checked):
    if key in ("shizukuishi", "furano"):
        return [prince_board(key, page, checked)]
    if key in HOKKAIDO or key in IWATE_SUMMARIES:
        area = extended_board(key, page, checked)
        return [area] if area else []
    if key == "sahoro":
        names = {355: "サホロゴンドラ", 356: "第1高速リフト", 357: "第2高速リフト",
                 359: "第6リフト", 360: "第6ペアリフト", 361: "第7リフト",
                 362: "第8高速リフト", 394: "サホロエクスプレス"}
        states = {"OPERATING": "運行中", "OPERATION_SLOWED": "減速運転", "STANDBY": "準備中",
                  "OPERATION_TEMPORARILY_SUSPENDED": "一時運休", "SUSPENDED": "運休",
                  "TODAY_CLOSED": "営業終了"}
        records, stamps = [], {}
        for row in json.loads(page)["results"]:
            name = names.get(row.get("id"))
            if not name or row.get("name") != name:
                continue
            try:
                when = datetime.fromisoformat(row["updateDate"].replace("Z", "+00:00"))
            except (KeyError, ValueError, AttributeError):
                continue
            if not when.tzinfo:
                continue
            stamp = when.astimezone(JST).isoformat(timespec="seconds")
            stamps[name] = min(stamp, stamps.get(name, stamp))
            span = f"{row.get('start_time')}~{row.get('end_time')}"
            records.append((name, states.get(row.get("status")), span, text(row["comment"]) if isinstance(row.get("comment"), str) else ""))
        result = board(key, checked, records, True)
        result["timestamps"] = stamps
        return [result]
    if key == "niseko":
        # Hirafu appears twice. Match by operator name even after reordering.
        records = []
        for block in page.split('class="p-status__lift-name">')[1:]:
            match = re.match(r'(.*?)</p>.*?class="p-status__lift-status">(.*?)</span>'
                             r'.*?class="p-status__lift-time">(.*?)</p>.*?class="p-status__lift-note">(.*?)</p>', block, re.S)
            if match:
                records.append(tuple(map(text, match.groups())))
        return [board(area, checked, (r for r in records if r[0] in names), True)
                for area, names in NISEKO.items()]
    if key == "appi":
        page = re.sub(r"<!--.*?-->", "", page, flags=re.S)
        md = re.search(r'(\d+)月(\d+)日\s+(\d+):(\d+)\s*更新', page)
        now = datetime.fromisoformat(checked)
        stamp = datetime(now.year, *map(int, md.groups()), tzinfo=JST)
        section = page.split('<ul class="lift-list">', 1)[1].split("</ul>", 1)[0]
        aliases = {"セントラルクワッド": "セントラルクワッドリフト", "セントラル第2リフト": "セントラル第2",
                   "セントラル第5リフト": "セントラル第5", "ザイラークワッド": "ザイラークワッドリフト"}
        states = {"operating": "運行中", "standby": "準備中", "closed": "一時運休", "end": "営業終了"}
        records = []
        for row in re.findall(r"<li>(.*?)</li>", section, re.S):
            cells = re.findall(r"<div>(.*?)</div>", row, re.S)
            if len(cells) != 3:
                continue
            name = text(cells[0])
            icon = re.search(r'<span class="(\w+)"', cells[2])
            note = text(cells[2])
            if name == "安比ゴンドラ" and re.search("安比ゴンドラ(?:は遊覧|（遊覧)", page):
                note = "遊覧運行"
            records.append((aliases.get(name, name), states.get(icon[1]) if icon else "", text(cells[1]), note))
        return [board(key, stamp.isoformat(), records)]
    page = unicodedata.normalize("NFKC", page)
    pattern = {
        "okunakayama": r"(\d{4})/(\d+)/(\d+)\s+(\d+)時(\d+)分\s*現在",
        "iwate_kogen": r"UPDATE:\s*(\d{4})/(\d+)/(\d+)\s+(\d+):(\d+)",
    }.get(key, r"(\d{4})年(\d+)月(\d+)日\s*(\d+):(\d+)\s*更新")
    if key == "amihari_onsen":
        # Snow conditions have a separate, earlier update. Only trust the
        # operation board footer and never inherit a timestamp from the page.
        section = re.search(r'<h3[^>]*st_movement_info[^>]*>.*?(?=<!-- /\.con_movement_info|<h[23]\b|$)', page, re.S)
        footer = re.search(r'<p[^>]*txt_update[^>]*>(.*?)</p>', section[0], re.S) if section else None
        match = re.search(pattern, text(footer[1])) if footer else None
        if section:
            page = section[0]
    else:
        match = re.search(pattern, page)
    stamp = datetime(*map(int, match.groups()), tzinfo=JST).isoformat() if match else None
    records = []
    for row in re.findall(r"<tr\b[^>]*>(.*?)</tr>", page, re.S | re.I):
        cells = [text(c) for c in re.findall(r"<t[dh]\b[^>]*>(.*?)</t[dh]>", row, re.S | re.I)]
        if len(cells) < 2 or not re.fullmatch(r"(?:第\d.*リフト[AB]?|ゴンドラ|高速リフト|センタークワッド|ファミリーリフト)(?:\(.*\))?", cells[0]):
            continue
        name, _, planned = cells[0].partition("(")
        if key == "amihari_onsen":
            records.append((name, "" if planned else "準備中" if cells[1].startswith("△") else cells[1][:1], cells[1], planned.rstrip(")")))
        elif key == "okunakayama":
            records.append((name, cells[1], "", ""))
        elif len(cells) >= 3:
            state, span = (cells[2], cells[1]) if key == "iwate_kogen" else cells[1:3]
            records.append((name, state, span, cells[3] if len(cells) > 3 else ""))
    return [board(key, stamp, records)]


def collect(key):
    req = urllib.request.Request(URLS[key], headers={"Cache-Control": "no-cache", "User-Agent": "SnowForecast/1.0"})
    with urllib.request.urlopen(req, timeout=18) as response:
        raw = response.read()
        if raw.startswith(b"\x1f\x8b"):
            raw = gzip.decompress(raw)
        now = datetime.now(JST)
        # No lift-specific publication clock on these pages. Respect HTTP cache age.
        if key in ("niseko", "shizukuishi", "furano", "sahoro", "sapporo_kokusai"):
            now -= timedelta(seconds=max(0, int(response.headers.get("Age", 0))))
            if response.headers.get("Date"):
                now = min(now, parsedate_to_datetime(response.headers["Date"]).astimezone(JST))
        page = raw.decode("utf-8")
    areas = parse(key, page, now.isoformat(timespec="seconds"))
    if key in ("shizukuishi", "furano") and not areas[0]["rows"]:
        raise OSError("No lift status cells on operator page")
    if key == "appi":
        optional_notice(key, areas, now, page)
    if key == "niseko":
        optional_notice("niseko_annupuri", [a for a in areas if a["id"] == "niseko_annupuri"], now)
    return areas


if __name__ == "__main__":
    areas, regional = [], []
    with concurrent.futures.ThreadPoolExecutor(max_workers=6) as pool:
        jobs = {pool.submit(retry_read, collect, key): key for key in URLS}
        for job, key in jobs.items():
            try:
                for area in job.result():
                    if area["rows"] or area.get("summary"):
                        # Keep the existing feed compatible with cached clients
                        # that reject any unfamiliar resort in the areas array.
                        target = regional if key in HOKKAIDO or key in IWATE_SUMMARIES else areas
                        target.append(area)
                    else:
                        print("Empty board", area["id"], file=sys.stderr)
            except Exception as exc:
                print(key, exc, file=sys.stderr)
    # The association is a fallback when the resort declines requests from
    # hosted runners. Send one source per resort, preferring individual rows.
    reported = {area["id"] for area in areas}
    regional = [area for area in regional if area["id"] not in reported]
    if not areas and not regional:
        raise SystemExit("No lift reports available")
    print(json.dumps(dict(checked=datetime.now(JST).isoformat(timespec="seconds"), areas=areas, regional=regional), ensure_ascii=False))
