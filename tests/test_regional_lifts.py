import json
import unittest
from datetime import datetime

from tools.fetch_north_lifts import parse


STAMP = "2026-12-29T10:04:00+09:00"


class RegionalLiftBoards(unittest.TestCase):
    def test_rusutsu_operator_clock_and_midnight_placeholder(self):
        lift = dict(nm="イゾラゴンドラ", stat="運転中", sh="9", sm="0", eh="15", em="45")
        closed = dict(nm="羊蹄ゴンドラ", stat="運休/本日営業終了", sh="0", sm="0", eh="0", em="0")
        payload = {"other": {"update": str(int(datetime.fromisoformat(STAMP).timestamp()))},
                   "lift": [lift, closed], "trail": [lift]}
        area = parse("rusutsu", json.dumps(payload), "2026-12-30T00:00:00+09:00")[0]
        self.assertEqual(area["updated"], STAMP)
        self.assertEqual(area["hours"], {"イゾラゴンドラ": ["09:00", "15:45"]})
        self.assertEqual([r[1] for r in area["rows"]], ["運行中", "運休/営業終了"])

    def test_kiroro_ignores_snowfall_clock_and_stale_navigation_widgets(self):
        item = ('<div class="operation-status-item ico-lift ico-lift--kg" data-lift-id="792">'
                'キロロゴンドラ<span class="status close">本日営業終了 9:00-15:00</span></div>')
        page = '<p>Snowfall(cm)<br>2026/12/29 08:00</p><td data-lift-id="792">運行中</td>' + item
        self.assertEqual(parse("kiroro", page, STAMP), [])
        area = parse("kiroro", page+'<p>Lift and Trail Status<br>2026/12/29 10:04</p>', STAMP)[0]
        self.assertEqual(area["updated"], STAMP)
        self.assertEqual(area["rows"], [["キロロゴンドラ", "営業終了", ""]])

    def test_kokusai_svg_and_schedule_disagreement(self):
        row = ('<tr><td>スカイキャビン８</td><td>8人乗り</td><td>2,000m</td>'
               '<td><span>運行時間 9:00～15:20</span></td></tr>')
        svg = '<g id="スカイキャビン8" data-name="スカイキャビン8" class="scheduled">'
        self.assertFalse(parse("sapporo_kokusai", row, STAMP)[0]["rows"])
        area = parse("sapporo_kokusai", row+svg, STAMP)[0]
        self.assertTrue(area["asOfCheck"])
        self.assertEqual(area["rows"][0][1], "運行予定")
        conflict = row.replace("運行時間", "運休")+svg.replace("scheduled", "service")
        self.assertEqual(parse("sapporo_kokusai", conflict, STAMP)[0]["rows"][0][1], "未確認")

    def test_teine_does_not_expand_a_shared_row_into_two_chairs(self):
        page = ('<dd class="greport__update__content">2026.12.29　10:04</dd>'
                '<li class="list-label__item"><p class="list-label__title icon-lift2">白樺第1リフト</p>'
                '<p class="list-label__text">9:00〜19:40</p><p class="list-label__status pending">運行予定</p></li>')
        area = parse("teine", page, STAMP)[0]
        self.assertEqual(area["rows"], [["白樺第1リフト", "運行予定", ""]])
        self.assertEqual(area["hours"]["白樺第1リフト"], ["09:00", "19:40"])

    def test_tomamu_ignores_later_course_update_and_unknown_classes(self):
        page = ('<section id="lift-condition"><div class="condition-update js-lift-updated">2026.12.29 10:04 更新</div>'
                '<div class="lift-name unkai is-running">雲海ゴンドラ</div>'
                '<div class="lift-name nipo is-tempstop">ニポチェア</div>'
                '<div class="lift-name tower is-unknown">タワーエキスプレス</div></section>'
                '<div class="condition-update js-lift-updated">2026.12.29 18:50 更新</div>')
        area = parse("tomamu", page, STAMP)[0]
        self.assertEqual(area["updated"], STAMP)
        self.assertEqual([r[1] for r in area["rows"]], ["運行中", "一時運休", "未確認"])

    def test_moiwa_distinguishes_parallel_chairs(self):
        clock = ('<p class="update"><span class="update-date">2026.12.29.</span>'
                 '<span class="update-clock"><span class="update-time">10:04</span><span>更新</span></span></p>')
        row = ('<p class="left">第1ペアリフトA線</p><p class="time">9:00〜20:30</p>'
               '<p class="right">○　運行中</p><p class="text-area">-</p>')
        area = parse("sapporo_moiwa", clock+row+row.replace("A線", "B線").replace("○　運行中", "× 運休"), STAMP)[0]
        self.assertEqual(area["rows"], [["第1ペアリフトA線", "運行中", ""], ["第1ペアリフトB線", "運休", ""]])

    def test_furano_prince_hours_and_minified_cells(self):
        row = ('<p class=name><span class=num> C</span>プリンス ロマンスリフト</p>'
               '<p class=status><img alt="" src=/images/ski/ski_status_open_02.png></p>'
               '<li>営業時間 <span>8:30A.M.〜7:30P.M.(平日は6:00P.M.)</span></li>')
        area = parse("furano", row, STAMP)[0]
        self.assertEqual(area["hours"]["プリンスロマンスリフト"], ["08:30", "18:00"])
        area = parse("furano", row, "2027-02-20T15:00:00+09:00")[0]
        self.assertEqual(area["hours"]["プリンスロマンスリフト"], ["08:30", "19:30"])

    def test_iwate_only_publishes_explicit_resort_summary(self):
        page = ('<dl><dt>リフト運行状況：</dt><dd>一部リフト可</dd></dl>'
                '<p class="date">update:2026/12/29 10:04</p><div>第1リフト運行予定</div>')
        self.assertEqual(parse("geto", page, STAMP),
                         [dict(id="geto", updated=STAMP, summary="一部リフト可", rows=[])])
        self.assertFalse(parse("tayama", page.replace("一部リフト可", "－"), STAMP))
        self.assertFalse(parse("namari_onsen", page.replace("update:", "other:"), STAMP))
        fallback = parse("amihari_summary", page, STAMP)[0]
        self.assertEqual(fallback["id"], "amihari_onsen")
        self.assertEqual(fallback["rows"], [])
