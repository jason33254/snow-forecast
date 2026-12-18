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
