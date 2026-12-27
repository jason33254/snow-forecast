"""Match current official announcements to stopped lifts without changing status."""
from html import unescape
from http.client import IncompleteRead
import re
from time import sleep
from unicodedata import normalize
from urllib.request import Request, urlopen

PAGES = {"goryu": "https://www.hakubagoryu.jp/", "niseko_annupuri": "https://annupuri.info/",
         "appi": "https://www.appi.co.jp/snow-mountain-resort/info/"}
CAUSE = r"(?:強風|暴風|大雪|豪雪|設備故障|機械故障|積雪不足|雪不足|点検|整備)(?:のため|の為|により|につき)"
STOP = r"(?:一時)?(?:運休|運転見合わせ|運行見合わせ)(?:中|しております|しています|となっております|です)?"


def retry_read(read, key):
    """Retry a transient failure once, independently of successful boards."""
    try:
        return read(key)
    except (OSError, IncompleteRead) as exc:
        if getattr(exc, "code", 500) < 500:
            raise
        sleep(2)
        return read(key)


def announcements(key, page, day):
    page = re.sub(r"<!--.*?-->|<(script|style)\b.*?</\1>", "", page, flags=re.S | re.I)
    if key == "goryu":
        blocks = re.findall(r'class="p-index-fv__news-text"[^>]*>(.*?)</p>', page, re.S)
        blocks += re.findall(r'datetime="'+day+r'"[^>]*>[^<]*</time>\s*<h2 class="splide__slide-title">(.*?)</h2>', page, re.S)
    elif key == "appi":
        blocks = re.findall(r'id="INFO"[^>]*>.*?class="box-dot"[^>]*>(.*?)</div>', page, re.S)
    else:
        blocks = re.findall(r'class="main-visial__ad"[^>]*>(.*?)</div>', page, re.S)
        blocks += re.findall(r'class="date">'+re.escape(day.replace("-", "."))+r'</p>\s*<p class="title">(.*?)</p>', page, re.S)
    for block in blocks:
        plain = unescape(re.sub(r"<[^>]+>", "", block))
        for line in re.split("[。！!]", normalize("NFKC", plain)):
            yield re.sub(r"\s+", "", line)


def enrich(key, areas, now, page=None):
    day = now.date().isoformat()
    targets = [(a, row) for a in areas if (a.get("updated") or "")[:10] == day
               for row in a["rows"] if row[1] in ("運休", "一時運休", "運休中") and not row[2]]
    if not targets:
        return
    if page is None:
        req = Request(PAGES[key], headers={"Cache-Control": "no-cache", "User-Agent": "SnowForecast/1.0"})
        with urlopen(req, timeout=8) as response:
            page = response.read().decode("utf-8")
    lines = list(announcements(key, page, day))
    for area, row in targets:
        name = re.sub(r"\s+", "", normalize("NFKC", row[0]))
        relevant = {line for line in lines if name in line}
        if len(relevant) != 1:
            continue
        line = relevant.pop()
        subject = re.escape(name) + r"(?:は|が|を)?、?"
        if re.fullmatch(r"(?:本日、?|現在、?)?(?:"+subject+CAUSE+"、?|"+CAUSE+"、?"+subject+")"+STOP, line):
            row[2] = line
            area.setdefault("noticeSources", {})[row[0]] = PAGES[key]


def optional_notice(*args):
    try:
        enrich(*args)
    except (OSError, IncompleteRead, ValueError) as exc:
        import sys
        print("Optional official notice unavailable", args[0], exc, file=sys.stderr)
