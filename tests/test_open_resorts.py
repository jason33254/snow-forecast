import unittest
from datetime import datetime
from fetch_open_resorts import map_reports


class MapConditions(unittest.TestCase):
    def test_only_fresh_unambiguous_nearby_reports(self):
        stamp = datetime.fromisoformat("2026-12-18T10:00:00+09:00")
        resorts = [dict(id="a", lat=43, lon=141, name_ja="札幌国際スキー場")]
        header = "<!-- season/ski/map/index.html ## generate at 2026-12-18 10:05:02 -->\n"
        row = 'L.marker([43.01, 141.01], {}).bindPopup(\'<a href="/season/ski/1/2/11705/index.html"><div class="map-point-ski-name">札幌国際</div>滑走状況：オープン前</span>\');\n'
        self.assertEqual(map_reports(header+row, resorts, stamp), {"a":"closed"})
        for page in (header+row.replace("43.01","44.01"), header+row+row.replace("オープン前","滑走可"),
                     header.replace("-18","-17")+row, header+row.replace("オープン前","---")):
            self.assertEqual(map_reports(page, resorts, stamp), {})

    def test_alias_report_includes_source_only_for_matching_spot(self):
        stamp = datetime.fromisoformat("2026-12-18T10:00:00+09:00")
        resorts = [dict(id="hakuba_happo", lat=36.7, lon=137.8, name_ja="八方尾根")]
        header = "<!-- season/ski/map/index.html ## generate at 2026-12-18 10:05:02 -->\n"
        path = "/season/ski/3/23/15133/index.html"
        row = f'L.marker([36.70, 137.80], {{}}).bindPopup(\'<a href="{path}"><div class="map-point-ski-name">白馬八方尾根</div>滑走状況：滑走可</span>\');\n'
        sources = {}
        self.assertEqual(map_reports(header+row, resorts, stamp, sources), {"hakuba_happo":"open"})
        self.assertEqual(sources, {"hakuba_happo":[path]})
        sources = {}
        self.assertEqual(map_reports(header+row+row.replace("滑走可","オープン前"), resorts, stamp, sources), {})
        self.assertFalse(sources)

class SupplementaryReports(unittest.TestCase):
    def test_joint_closure_does_not_imply_joint_opening(self):
        stamp = datetime.fromisoformat("2026-12-18T14:05:00+09:00")
        header = "<!-- season/ski/map/index.html ## generate at 2026-12-18 14:05:02 -->\n"
        row = 'L.marker([39.89, 140.97], {}).bindPopup(\'<a href="/season/ski/2/6/12111/index.html"><div class="map-point-ski-name">八幡平リゾート パノラマスキー場&amp;下倉スキー場</div>滑走状況：オープン前</span>\');'
        reports = map_reports(header+row, [], stamp)
        self.assertEqual(reports, {"hachimantai":"closed", "hachimantai_shimokura":"closed"})
        self.assertEqual(map_reports(header+row.replace("オープン前","一部滑走可"), [], stamp), {})

    def test_only_current_complete_hakunori_trail_table(self):
        from fetch_open_resorts import hakunori_status
        stamp = datetime.fromisoformat("2026-12-18T14:05:00+09:00")
        header = '天候／コンディション<span>2026-12-18 14:01</span><th>コース名</th><th>オープン状況</th>'
        row = '<td class="first">A</td><td><img src="/sign_batsu.png"></td>'
        page = header + row*15 + '</table>'
        self.assertEqual(hakunori_status(page, stamp), "suspended")
        self.assertEqual(hakunori_status(page.replace("batsu","maru",1), stamp), "partial")
        self.assertEqual(hakunori_status(page.replace("batsu","maru"), stamp), "open")
        for bad in (page.replace("14:01","08:01"), page.replace("batsu","unknown",1),page.replace(row,"",1)):
            self.assertIsNone(hakunori_status(bad, stamp))

class NorthernBulletins(unittest.TestCase):
    def test_current_ski_evidence_required(self):
        from fetch_open_resorts import northern_status
        day = datetime.fromisoformat("2026-12-18T15:05:18+09:00")
        previous = day.replace(day=17)
        cases = {
            "orofure": ("R8、オロフレスキー場オ－プン予定未定（雪不足の為） 今日の天気 2026年12月 18日", "closed"),
            "sanlaiva": ("第1リフト： ×<br>第2リフト： × 第3リフト：9:00～16:00 更新：2026/12/18 06:06 2026年12月18日更新 本日も9:00より営業いたします", "partial"),
            "asahidake": ("圧雪コース利用開始※ 2026年12月18日より持ち込みが可能 利用可能コースはBコース~Cコース ロープウェイ運行状況 運行中 本日 2026/12/18 の運行時間","partial"),
            "miyagi_zao_shichikashuku": ("2026 12/18 Fri AM 8:00 更新 第1リフト0:00〜0:00 第2リフト0:00〜0:00 第3リフト0:00〜0:00 積雪不足により営業開始を延期","closed"),
        }
        for key, (page, status) in cases.items():
            self.assertEqual(northern_status(key, page, day), status, key)
            self.assertIsNone(northern_status(key, page, previous))
            self.assertIsNone(northern_status(key, "<!--"+page+"-->", day))
        self.assertIsNone(northern_status("asahidake", "ロープウェイ運行状況 運行中 本日 2026/12/18 の運行時間", day))

    def test_niseko_village_requires_both_reports_on_same_jst_day(self):
        from fetch_open_resorts import village_status
        day = datetime.fromisoformat("2026-12-18T15:05:18+09:00")
        reports = [dict(name=name, updateDate="2026-12-17T22:26:58Z", cource_state="一部可能") for name in ("山頂","山麓")]
        self.assertEqual(village_status(reports, day), "partial")
        self.assertIsNone(village_status(reports[:1], day))
        self.assertIsNone(village_status(reports, day.replace(day=19)))
        reports[0]["cource_state"] = ""
        self.assertIsNone(village_status(reports, day))


class NationwideSnapshot(unittest.TestCase):
    def test_blank_national_map_preserves_both_files_but_closures_are_published(self):
        import json
        import tempfile
        from io import BytesIO
        from pathlib import Path
        from unittest.mock import patch
        import fetch_open_resorts as reports

        listing = ('<!-- season/ski/category/sliding/index.html ## generate at 2027-01-02 15:05:20 -->'
                   '今滑れるスキー場<span class="sub-title-ski">(全0件)')
        marker = ('<!-- season/ski/map/index.html ## generate at 2027-01-02 15:05:02 -->'
                  'L.marker([36.70, 137.80], {}).bindPopup(\'<a href="/season/ski/3/23/15133/index.html">'
                  '<div class="map-point-ski-name">白馬八方尾根</div>滑走状況：---</span>\');')
        with tempfile.TemporaryDirectory() as tmp, patch.object(reports, "ROOT", Path(tmp)):
            root = Path(tmp)
            page = root / "index.html"
            (root / "data").mkdir()
            data = root / "data/open_resorts.json"
            (root / "snow_data.json").write_text(json.dumps({"resorts":[
                dict(id="hakuba_happo", lat=36.7, lon=137.8, name_ja="八方尾根")
            ]}))
            page.write_text("    const OPENING_SNAPSHOT = {};\n")
            reports.save_snapshot(dict(as_of="2027-01-01T05:05:18+09:00", resort_ids=["hakuba_happo"],
                                       statuses={"hakuba_happo":"partial"}, sources={}))
            original = (data.read_bytes(), page.read_bytes())
            with patch.object(reports.urllib.request, "urlopen", side_effect=[
                BytesIO(listing.encode()), BytesIO(marker.encode())
            ]), patch.object(reports, "northern_report", return_value="partial") as local:
                reports.main()
                local.assert_not_called()
            self.assertEqual(original, (data.read_bytes(), page.read_bytes()))
            with patch.object(reports.urllib.request, "urlopen", side_effect=[
                BytesIO(listing.encode()), BytesIO(marker.replace("：---", "：滑走不可").encode()), BytesIO()
            ]), patch.object(reports, "northern_report", return_value=None):
                reports.main()
            saved = json.loads(data.read_text())
            self.assertEqual(saved["statuses"], {"hakuba_happo":"suspended"})
            self.assertEqual(saved["resort_ids"], [])
            self.assertEqual(saved["as_of"], "2027-01-02T15:05:20+09:00")
            self.assertEqual(saved, json.loads(page.read_text().split(" = ")[1].rstrip(";\n")))

    def test_sparse_update_keeps_national_stamp_and_separate_current_observations(self):
        import json
        import tempfile
        from pathlib import Path
        from unittest.mock import patch
        import fetch_open_resorts as reports

        def report(hour, count, status):
            statuses = {str(i): status for i in range(count)}
            return {"as_of": f"2027-01-02T{hour}:05:00+09:00", "statuses": statuses,
                    "resort_ids": list(statuses) if status == "open" else []}

        with tempfile.TemporaryDirectory() as tmp, patch.object(reports, "ROOT", Path(tmp)):
            data = Path(tmp) / "data/open_resorts.json"
            data.parent.mkdir()
            national = report(11, 275, "open")
            data.write_text(json.dumps(national))
            for sparse in (report(12, 1, "suspended"), report(13, 110, "open")):
                update = reports.nationwide_snapshot(sparse, 343)
                self.assertEqual(update, {**national, "partial_report": sparse})
                data.write_text(json.dumps(update))
            for healthy in (report(14, 275, "open"), report(15, 343, "closed")):
                self.assertEqual(reports.nationwide_snapshot(healthy, 343), healthy)
