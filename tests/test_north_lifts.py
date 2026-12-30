import unittest

from unittest.mock import patch
from tools.fetch_north_lifts import parse, board, collect

TIME = "2026-12-25T10:00:00+09:00"


class NorthernReports(unittest.TestCase):
    def test_explicit_wind_reason_survives_normalization(self):
        rows = board("appi", TIME, [
            ("A", "強風のため一時運休", "", ""),
            ("B", "運休（強風）", "", "確認中"),
            ("C", "強風時は運休", "", ""),
        ])["rows"]
        self.assertEqual(rows[0], ["A", "一時運休", "強風のため一時運休"])
        self.assertEqual(rows[1], ["B", "運休", "運休（強風） 確認中"])
        self.assertEqual(rows[2][1], "未確認")

    def test_grand_hirafu_shared_board(self):
        row = '''<p class="p-status__lift-name">ニセコゴンドラ</p>
        <span class="p-status__lift-status"><span>運行中</span></span>
        <p class="p-status__lift-time">8:30 ～ 16:00</p>
        <p class="p-status__lift-note"></p>'''
        areas = parse("niseko", row * 2, TIME)
        self.assertEqual([a["id"] for a in areas if a["rows"]], ["niseko_village"])
        self.assertEqual(areas[2]["hours"]["ニセコゴンドラ"], ["08:30", "16:00"])
        self.assertTrue(areas[2]["asOfCheck"])
        self.assertEqual(len(areas[2]["rows"]), 1)

    def test_conflicting_or_scheduled_rows(self):
        records = [("A", "運行中", "", ""), ("A", "運休", "", ""), ("B", "-", "08:00〜16:00", "")]
        self.assertEqual([r[1] for r in board("test", TIME, records)["rows"]], ["未確認"] * 2)
        page = '2026年12月25日10:00更新<tr><th>第１ペアリフトＡ（12/26～予定）</th><td>〇 8：30～16：00</td></tr>'
        self.assertEqual(parse("amihari_onsen", page, TIME)[0]["rows"][0][:2], ["第1ペアリフトA", "未確認"])

    def test_amihari_operation_timestamp(self):
        page = '2026年12月25日07:30更新<h3 class="st_movement_info">運行</h3><tr><th>第１ペアリフトＡ</th><td>〇</td></tr>'
        self.assertIsNone(parse("amihari_onsen", page, TIME)[0]["updated"])
        page += '<p class="txt_update">2026年12月25日13:00更新</p>'
        self.assertEqual(parse("amihari_onsen", page, TIME)[0]["updated"], "2026-12-25T13:00:00+09:00")

    def test_appi(self):
        page = '''12月25日 10:00 更新 安比ゴンドラは遊覧
        <ul class="lift-list"><li><div>安比ゴンドラ</div><div>10:00〜14:00</div>
        <div><span class="operating"></span></div></li><!--<li>old</li>--></ul>'''
        area = parse("appi", page, TIME)[0]
        self.assertEqual(area["updated"], TIME)
        self.assertEqual(area["rows"], [["安比ゴンドラ", "運行中", "遊覧運行"]])

    def test_prince_minified_and_normal(self):
        row = '<p class=name><span class=num>R</span>ロープウェー</p><p class=status><img src="/ski_status_close_02.png"></p>'
        for page in [row, row.replace("=name", '="name"').replace("=num", '="num"')]:
            self.assertEqual(parse("shizukuishi", page, TIME)[0]["rows"], [["ロープウェー", "運休", ""]])


    @patch("urllib.request.urlopen")
    def test_prince_without_http_date(self, request):
        response = request.return_value.__enter__.return_value
        response.headers = {}
        response.read.return_value = '<p class=name><span class=num>R</span>ロープウェー</p><p class=status><img src="/ski_status_open.png"></p>'.encode()
        area = collect("shizukuishi")[0]
        self.assertTrue(area["asOfCheck"])
        self.assertEqual(area["rows"][0][1], "運行中")

class SahoroReports(unittest.TestCase):
    def test_source_identity_and_individual_update_times(self):
        import json
        row = dict(id=355, name="サホロゴンドラ", status="OPERATION_TEMPORARILY_SUSPENDED",
                   start_time="9:00", end_time="15:30", updateDate="2027-02-20T23:30:00Z")
        data = json.dumps(dict(results=[row, dict(row, id=358), dict(row, name="wrong")]))
        area = parse("sahoro", data, "2027-02-21T10:00:00+09:00")[0]
        self.assertEqual(area["rows"], [["サホロゴンドラ", "一時運休", ""]])
        self.assertEqual(area["timestamps"][row["name"]], "2027-02-21T08:30:00+09:00")
        self.assertEqual(area["hours"][row["name"]], ["09:00", "15:30"])

class ShizukuishiBoarding(unittest.TestCase):
    def test_last_boarding_is_directional_and_scoped(self):
        row = ('<p class="name"><span class="num">R</span>ロープウェー</p>'
               '<p class="status"><img src="/images/ski/ski_status_open_02.png" alt=""></p>'
               '<li>営業時間 <span>8:30A.M.〜4:00P.M.</span></li>')
        note = '<div class="note"><p>※上り最終乗車　3:30P.M.\n　下り最終乗車　4:00P.M.</p></div>'
        def extract(page):
            return parse("shizukuishi", page, TIME)[0]["lastBoarding"]["ロープウェー"]
        self.assertEqual(extract(row + note), ["15:30", "16:00"])
        self.assertEqual(extract(row + note.replace("3:30", "2:45")), ["14:45", "16:00"])
        for suffix in ["", note * 2, note.replace("下り", ""), "</a>" + note, note.replace("3:30", "5:30")]:
            self.assertIsNone(extract(row + suffix))
