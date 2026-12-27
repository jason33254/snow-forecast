"""Read only the two Goryu tables. Hakuba47 shares the page, not the report."""
if __package__:
    from .lift_notices import optional_notice
else:
    from lift_notices import optional_notice

from datetime import datetime, timedelta, timezone
from html.parser import HTMLParser
import json
import re
import sys
from time import sleep
from urllib.request import Request, urlopen

URL = 'https://www.hakubagoryu.jp/ski/gelande/lift-and-gondola-status/'
JST = timezone(timedelta(hours=9))
AREAS = {'toomi': 'アルプス平/とおみ', 'iimori': 'いいもり'}


class Tables(HTMLParser):
    def __init__(self, targets=AREAS):
        self.targets = targets
        super().__init__()
        self.areas = {}
        self.area = self.tag = None
        self.table = False

    def handle_starttag(self, tag, attrs):
        attrs = dict(attrs)
        classes = attrs.get('class', '').split()
        if 'p-lift-section' in classes:
            self.area = attrs.get('id')
            self.table = False
            if self.area in self.targets:
                self.areas[self.area] = {'rows': []}
        if self.area not in self.targets:
            return
        if tag == 'table':
            self.table = True
        elif self.table and tag == 'tr':
            self.row = []
        elif ((tag == 'td' and self.table) or 'c-status-table__update' in classes
              or 'c-status-table__title' in classes):
            self.tag, self.parts = tag, []

    def handle_data(self, text):
        if self.tag:
            self.parts.append(text)

    def handle_endtag(self, tag):
        if self.area not in self.targets:
            return
        section = self.areas[self.area]
        if tag == self.tag:
            text = ' '.join(''.join(self.parts).split())
            self.tag = None
            if tag == 'td':
                self.row.append(text)
            elif tag == 'h2':
                if text != self.targets[self.area]:
                    raise ValueError('Unexpected area name')
                section['id'] = self.area
            elif tag == 'p':
                stamp = datetime.strptime(text, '%Y/%m/%d %H:%M 更新')
                section['updated'] = stamp.replace(tzinfo=JST).isoformat()
        elif self.table and tag == 'tr' and self.row:
            if len(self.row) != 4 or not all(self.row[:2]):
                raise ValueError('Incomplete lift row')
            name, status, hours, note = self.row
            if any(row[0] == name for row in section['rows']):
                raise ValueError('Duplicate lift row')
            # Keep the three-field rows compatible with older clients.
            match = re.fullmatch(r'([01]?\d|2[0-3]):([0-5]\d)\s*[-–〜～]\s*([01]?\d|2[0-3]):([0-5]\d)', hours)
            if match:
                h, m, end_h, end_m = match.groups()
                start, end = f'{int(h):02}:{m}', f'{int(end_h):02}:{end_m}'
                if start < end:
                    section.setdefault('hours', {})[name] = [start, end]
            section['rows'].append([name, status, note])
        elif tag == 'table':
            self.area = None
            self.table = False


def parse(html, now):
    parser = Tables()
    parser.feed(html)
    parser.close()
    for key in AREAS:
        area = parser.areas.get(key, {})
        if area.get('id') != key or not area.get('updated') or not area['rows']:
            raise ValueError('Missing Goryu table or timestamp: '+key)
        if datetime.fromisoformat(area['updated']) > now + timedelta(minutes=5):
            raise ValueError('Future official update')
    return {'checked': now.isoformat(timespec='seconds'), 'areas': list(parser.areas.values())}


def fetch_report():
    request = Request(URL, headers={
        'User-Agent': 'SnowForecast/1.0 (+https://jason33254.github.io/snow-forecast/)',
        'Cache-Control': 'no-cache'
    })
    for attempt in range(3):
        try:
            with urlopen(request, timeout=25) as response:
                return parse(response.read().decode('utf-8'), datetime.now(JST))
        except (OSError, ValueError):
            if attempt == 2:
                raise
            sleep(5 * (attempt + 1))


if __name__ == '__main__':
    report = fetch_report()
    optional_notice("goryu", report["areas"], datetime.fromisoformat(report["checked"]))
    json.dump(report, sys.stdout, ensure_ascii=False, indent=2)
    print()
