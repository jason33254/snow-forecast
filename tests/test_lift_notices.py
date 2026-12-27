import unittest
from datetime import datetime
from unittest.mock import Mock, patch
from tools.lift_notices import enrich, optional_notice, retry_read

NOW = datetime.fromisoformat("2026-12-28T10:05:00+09:00")


class Notices(unittest.TestCase):
    def setUp(self):
        self.row = ["五竜テレキャビン", "運休中", ""]
        self.area = {"updated": NOW.isoformat(), "rows": [self.row]}

    def test_goryu_stop(self):
        enrich("goryu", [self.area], NOW, '<p class="p-index-fv__news-text">現在、五竜テレキャビンは強風のため一時運休中。</p>')
        self.assertIn("強風", self.row[2])
        self.assertIn(self.row[0], self.area["noticeSources"])

    def test_ambiguous_or_old(self):
        for text in ["五竜テレキャビンは強風のため運休予定", "強風のため全線運休",
                     "五竜テレキャビンは強風のため運休。五竜テレキャビン運行再開",
                     "五竜テレキャビンは強風のため運休する可能性があります", "別リフトは強風のため運休"]:
            enrich("goryu", [self.area], NOW, f'<p class="p-index-fv__news-text">{text}</p>')
            self.assertFalse(self.row[2])
        enrich("goryu", [self.area], NOW, '<time datetime="2026-12-27">12/27</time><h2 class="splide__slide-title">五竜テレキャビンは強風のため運休</h2>')
        self.assertFalse(self.row[2])

    def test_northern_boards(self):
        self.row[0] = "安比ゴンドラ"
        page = '<div id="INFO"><div class="box-dot">安比ゴンドラは大雪のため運休。</div></div>'
        enrich("appi", [self.area], NOW, "<!--"+page+"-->")
        self.assertFalse(self.row[2])
        self.row[1] = "運行中"
        enrich("appi", [self.area], NOW, page)
        self.assertFalse(self.row[2])
        self.row[1] = "一時運休"
        enrich("appi", [self.area], NOW, page)
        self.assertIn("大雪", self.row[2])
        self.row[:] = ["アンヌプリゴンドラ", "運休", ""]
        enrich("niseko_annupuri", [self.area], NOW, '<p class="date">2026.12.28</p><p class="title">強風によりアンヌプリゴンドラ運休</p>')
        self.assertIn("強風", self.row[2])

    @patch("tools.lift_notices.sleep")
    def test_partial_outage(self, sleep):
        read = Mock(side_effect=[TimeoutError(), self.area])
        self.assertIs(retry_read(read, "appi"), self.area)
        self.assertEqual(read.call_count, 2)
        with patch("tools.lift_notices.urlopen", side_effect=TimeoutError()):
            optional_notice("goryu", [self.area], NOW)
        self.assertEqual(self.row[1:], ["運休中", ""])
