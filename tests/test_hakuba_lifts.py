import unittest
from datetime import datetime
from tools.fetch_hakuba_lifts import parse, JST

NOW = datetime(2026,12,25,11,tzinfo=JST)
ROW = '<tr class="status_open"><td>第1ペアリフト</td><td>運行中</td><td class="br_none"></td></tr>'
HTML = ('<p id="y-updateDateLift-234" class="detail_date">2026/12/25 10:59 現在</p>'
        '<table id="y-lift-table">'+ROW+'</table>')


class HakubaReports(unittest.TestCase):
    def test_valley(self):
        self.assertEqual(parse('jiigatake', HTML, NOW)['rows'], [['第1ペアリフト','運行中','']])
        for html in [HTML.replace('234','232'), HTML.replace(ROW,ROW*2),
                     HTML.replace('10:59','13:00'), HTML.replace('運行中','')]:
            with self.assertRaises(ValueError):
                parse('jiigatake', html, NOW)

    def test_iwatake(self):
        html = ('<span class="lift_update_data">2026.12.25 08:00</span>'
                '<dl class="lift_each_data"><dt class="lift_name">沢リフト</dt>'
                '<dd class="lift_activity"></dd><dd class="lift_state ok">○</dd></dl>')
        for flag,label in [('○','運行中'),('×','運休中'),('△','未確認')]:
            self.assertEqual(parse('hakuba_iwatake',html.replace('○',flag),NOW)['rows'][0][1],label)
