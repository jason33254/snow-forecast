import unittest
from datetime import datetime
from tools.fetch_goryu_lifts import JST, parse

NOW = datetime(2026,12,24,13,30,tzinfo=JST)


def section(key,title,stamp,name,status,note=''):
    return f"""<div class="p-lift-section js-sticky-section" id="{key}">
    <h2 class="c-status-table__title">{title}</h2>
    <p class="c-status-table__update">2026/12/24 {stamp} 更新</p>
    <table><tr><th>リフト名</th></tr>
    <tr><td>{name}</td><td><p class="status">{status}</p></td>
    <td>8:15 - 16:00</td><td>{note}</td></tr></table></div>"""


PAGE = (section('toomi','アルプス平/とおみ','11:56','五竜テレキャビン','準備中','強風のため一時運休')
        + section('iimori','いいもり','13:07','ミルキーフォーリフト','運行中')
        + section('47','Hakuba47','08:48','Line-8','運休中'))


class LiftTest(unittest.TestCase):
    def test_scope_and_times(self):
        first, second = parse(PAGE,NOW)['areas']
        self.assertEqual(first['updated'],'2026-12-24T11:56:00+09:00')
        self.assertEqual(second['updated'],'2026-12-24T13:07:00+09:00')
        self.assertEqual(first['rows'],[['五竜テレキャビン','準備中','強風のため一時運休']])
        self.assertEqual(second['rows'][0][1],'運行中')

    def test_published_hours(self):
        self.assertEqual(parse(PAGE, NOW)['areas'][0]['hours']['五竜テレキャビン'], ['08:15', '16:00'])
        for invalid in [':00 - :00', '08:60 - 15:00', '16:00 - 08:15', '08:00 - 25:00']:
            area = parse(PAGE.replace('8:15 - 16:00', invalid), NOW)['areas'][0]
            self.assertNotIn('hours', area)
            self.assertEqual(area['rows'][0][1], '準備中')

    def test_invalid_or_partial_page(self):
        for html in ['', PAGE.replace('iimori','unknown'), PAGE.replace('11:56','15:56'),
                     PAGE.replace('準備中',''), PAGE.replace('<td></td>','')]:
            with self.assertRaises(ValueError):
                parse(html,NOW)


class RetryTest(unittest.TestCase):
    def test_retry_incomplete_page(self):
        from unittest.mock import patch, MagicMock
        from tools.fetch_goryu_lifts import fetch_report
        page = MagicMock()
        page.__enter__.return_value.read.side_effect = [b'partial', PAGE.encode()]
        with patch('tools.fetch_goryu_lifts.urlopen', side_effect=[TimeoutError(), page, page]), \
             patch('tools.fetch_goryu_lifts.sleep') as pause, \
             patch('tools.fetch_goryu_lifts.datetime', wraps=datetime) as clock:
            clock.now.return_value = NOW
            self.assertEqual(len(fetch_report()['areas']), 2)
            self.assertEqual(pause.call_count, 2)
