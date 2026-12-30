"""Per-resort Hakuba lift reports, independent of the Goryu report."""
if __package__:
    from .lift_notices import retry_read
else:
    from lift_notices import retry_read

from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timedelta
from html import unescape
from http.client import IncompleteRead
import json
import re
import sys
import unicodedata
from urllib.request import Request, urlopen

if __package__:
    from .fetch_goryu_lifts import JST, URL, Tables
else:
    from fetch_goryu_lifts import JST, URL, Tables

IDS = {'jiigatake': 234, 'kashimayari': 232, 'hakuba_sanosaka': 231,
       'hakuba47': 252, 'hakuba_happo': 229, 'hakuba_iwatake': 228,
       'hakuba_tsugaike': 227, 'hakuba_norikura': 226, 'hakuba_cortina': 251}
JIIGATAKE = 'https://jiigatake.com/gelande/'
IWATAKE = 'https://iwatake-mountain-resort.com/'


def text(cell):
    return ' '.join(unescape(re.sub(r'<[^>]*>', '', cell)).split())


def valley(key, html):
    stamp = re.search(fr'id="y-updateDateLift-{IDS[key]}"[^>]*>\s*([0-9/: ]+?)\s*現在', html)
    tables = re.findall(r'<table id="y-lift-table"[^>]*>(.*?)</table>', html, re.S)
    if not stamp or len(tables) != 1:
        raise ValueError('Missing lift update or table')
    rows = []
    for tr in re.findall(r'<tr class="status_[^"]+">(.*?)</tr>', tables[0], re.S):
        row = [text(td) for td in re.findall(r'<td\b[^>]*>(.*?)</td>', tr, re.S)]
        if len(row) != 3:
            raise ValueError('Changed lift row format')
        rows.append(row)
    return stamp[1], rows


def iwatake(html):
    stamp = re.search(r'class="lift_update_data">([0-9.: ]+)<', html)
    if not stamp:
        raise ValueError('Missing Iwatake lift update')
    rows = []
    for block in re.findall(r'<dl class="lift_each_data">(.*?)</dl>', html, re.S):
        fields = re.findall(r'<d[td] class="lift_(name|activity|state)[^"]*">(.*?)</d[td]>', block, re.S)
        if [k for k, _ in fields] != ['name', 'activity', 'state']:
            raise ValueError('Changed Iwatake format')
        name, note, flag = [text(v) for _, v in fields]
        rows.append([name, {'○':'運行中', '×':'運休中'}.get(flag, '未確認'), note])
    return stamp[1].replace('.', '/'), rows


def parse(key, html, now):
    if key == 'hakuba47':
        parser = Tables({'hakuba47': 'Hakuba47'})
        parser.feed(html)
        parser.close()
        area = parser.areas.get(key, {})
        if area.get('id') != key or not area.get('updated'):
            raise ValueError('Missing Hakuba47 section')
        updated = datetime.fromisoformat(area['updated'])
    else:
        stamp, rows = iwatake(html) if key == 'hakuba_iwatake' else valley(key, html)
        updated = datetime.strptime(stamp, '%Y/%m/%d %H:%M').replace(tzinfo=JST)
        area = dict(id=key, updated=updated.isoformat(), rows=rows)
    rows = area['rows']
    if not rows or any(not all(row[:2]) for row in rows) or len({r[0] for r in rows}) != len(rows):
        raise ValueError('Empty or ambiguous rows')
    if updated > now + timedelta(minutes=5):
        raise ValueError('Future lift update')
    return area


def jiigatake_hours(page, now):
    """Only use today's named operating windows. Never recycle yesterday's hours."""
    page = re.sub(r'<!--.*?-->', '', page, flags=re.S)
    stamp = re.search(r'class="m-live__time"[^>]*>\s*<time datetime="([^"]+)"', page)
    if not stamp:
        return {}
    when = datetime.fromisoformat(stamp[1])
    if not when.tzinfo or when.astimezone(JST).date() != now.date() or when > now + timedelta(minutes=5):
        return {}
    result = {}
    seen = set()
    for card in re.findall(r'<li class="[^"]*m-operation-card[^"]*">(.*?)</li>', page, re.S):
        fields = dict(re.findall(r'<p class="m-operation-card__(name|status|note)">(.*?)</p>', card, re.S))
        name = text(fields.get('name', ''))
        if not re.fullmatch(r'第[1-4]ペアリフト', name):
            continue
        if name in seen:
            result.pop(name, None)
            continue
        seen.add(name)
        # The operator and the valley board must agree before we allow motion.
        if text(fields.get('status', '')) != '運行中':
            continue
        note = unicodedata.normalize('NFKC', text(fields.get('note', '')))
        match = re.fullmatch(r'([01]?\d|2[0-3]):([0-5]\d)\s*[-~〜–]\s*([01]?\d|2[0-3]):([0-5]\d)', note)
        if match:
            result[name] = [match[1].zfill(2)+':'+match[2], match[3].zfill(2)+':'+match[4]]
    return result


def fetch(key):
    url = f'https://www.hakubavalley.com/weather/detail_{key.removeprefix("hakuba_")}/'
    url = {'hakuba_iwatake': IWATAKE, 'hakuba47': URL}.get(key, url)
    request = Request(url, headers={'User-Agent': 'SnowForecast/1.0 (+https://jason33254.github.io/snow-forecast/)'})
    def read(_):
        with urlopen(request, timeout=18) as response:
            return parse(key, response.read().decode('utf-8'), datetime.now(JST))
    try:
        area = retry_read(read, key)
        if key == 'jiigatake':
            # A missing local schedule must not erase the valley's suspension notice.
            try:
                with urlopen(Request(JIIGATAKE, headers=request.headers), timeout=12) as response:
                    area['hours'] = jiigatake_hours(response.read().decode('utf-8'), datetime.now(JST))
            except (ValueError, OSError, IncompleteRead) as exc:
                print(key, 'local schedule unavailable', exc, file=sys.stderr)
        return area
    except (ValueError, OSError, IncompleteRead) as exc:
        print(key, exc, file=sys.stderr)
        return None


if __name__ == '__main__':
    with ThreadPoolExecutor(max_workers=3) as pool:
        areas = list(filter(None, pool.map(fetch, IDS)))
    if not areas:
        sys.exit('No verified Hakuba lift tables')
    json.dump(dict(checked=datetime.now(JST).isoformat(timespec='seconds'), areas=areas),
              sys.stdout, ensure_ascii=False, indent=2)
    print()
