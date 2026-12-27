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


def parse(key, page, checked):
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
    if key == "shizukuishi":
        icons = {"open": "運行中", "part": "準備中", "close": "運休"}
        pairs = re.findall(r'<p class="?name"?><span class="?num"?>[A-ER]</span>([^<]+)</p>\s*'
                           r'<p class="?status"?><img src="[^"]*/ski_status_(\w+?)(?:_02)?\.png"', page)
        return [board(key, checked, [(text(n), icons.get(i), "", "") for n, i in pairs
                                     if "リフト" in n or "ロープウェー" in n], True)]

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
        if key in ("niseko", "shizukuishi", "sahoro"):
            now -= timedelta(seconds=max(0, int(response.headers.get("Age", 0))))
            if response.headers.get("Date"):
                now = min(now, parsedate_to_datetime(response.headers["Date"]).astimezone(JST))
        page = raw.decode("utf-8")
    areas = parse(key, page, now.isoformat(timespec="seconds"))
    if key == "appi":
        optional_notice(key, areas, now, page)
    if key == "niseko":
        optional_notice("niseko_annupuri", [a for a in areas if a["id"] == "niseko_annupuri"], now)
    return areas


if __name__ == "__main__":
    areas = []
    with concurrent.futures.ThreadPoolExecutor(max_workers=6) as pool:
        jobs = {pool.submit(retry_read, collect, key): key for key in URLS}
        for job, key in jobs.items():
            try:
                for area in job.result():
                    if area["rows"]:
                        areas.append(area)
                    else:
                        print("Empty board", area["id"], file=sys.stderr)
            except Exception as exc:
                print(key, exc, file=sys.stderr)
    if not areas:
        raise SystemExit("No lift reports available")
    print(json.dumps(dict(checked=datetime.now(JST).isoformat(timespec="seconds"), areas=areas), ensure_ascii=False))
