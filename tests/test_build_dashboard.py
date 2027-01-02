"""Check the forecast split against the current snapshot, including nulls."""
import json
from pathlib import Path
import re
import tempfile
import unittest

from tools.build_dashboard import build, compact, daily_spread


ROOT = Path(__file__).resolve().parents[1]


def embedded(html, key):
    source = html.split(f"const {key} = ", 1)[1]
    if source.startswith("JSON.parse("):
        return json.loads(json.JSONDecoder().raw_decode(source[len("JSON.parse("):])[0])
    return json.JSONDecoder().raw_decode(source)[0]


class DashboardBuildTest(unittest.TestCase):
    def test_model_split_round_trip(self):
        original = (ROOT / "index.html").read_text(encoding="utf-8")
        with tempfile.TemporaryDirectory() as folder:
            site = Path(folder)
            build(ROOT, site)
            html = (site / "index.html").read_text(encoding="utf-8")
            self.assertFalse((site / "test").exists())
            for path in ("mountain.js", "mountain.css", "bus-reminders.js"):
                self.assertFalse((site / "data" / path).exists())
            for path in ("terrain/routes.json", "maps-link.mjs", "windy_hourly.json", "open_resorts.json"):
                self.assertTrue((site / "data" / path).is_file())
            self.assertEqual(embedded(original, "OPENING_SNAPSHOT"), json.loads((site / "data/open_resorts.json").read_text()))
            meta = embedded(html, "SNAPSHOT_META")
            models = json.loads((site / meta.pop("models_path")).read_text(encoding="utf-8"))
            self.assertEqual(meta, embedded(original, "SNAPSHOT_META"))
            rows = embedded(html, "RAW_ROWS")
            self.assertEqual(len(models), len(rows))
            for row in rows:
                spread = row.pop()
                self.assertEqual(len(row[12]), 1)
                row[12].extend(models[row[0]])
                self.assertEqual(spread, daily_spread(models[row[0]], len(meta["all_dates"])))
            self.assertEqual(rows, embedded(original, "RAW_ROWS"))
            bundles = re.findall(r'(?:src|href)="(data/(?:app|dashboard)-[a-f0-9]+\.(?:js|css))"', html)
            self.assertEqual(len(set(bundles)), 2)
            worker = (site / "bus-sw.js").read_text(encoding="utf-8")
            shell = embedded(worker, "tripShell")
            self.assertRegex(shell["id"], r"^[0-9a-f]{16}$")
            self.assertIn(f'data-trip-shell="{shell["id"]}"', html)
            self.assertCountEqual(shell["assets"], set(bundles))
            script = re.search(r'id="dashboard-app" src="([^"]+)"', html)[1]
            self.assertIn(f'id="dashboard-app" src="{script}" defer', html)
            self.assertNotIn("<style>", html.split("</head>", 1)[0])
            self.assertEqual(html.count(f'rel="preload" href="{script}" as="script"'), 1)
            for path in bundles:
                self.assertTrue((site / path).is_file())
            self.assertIn('name="maps-resolver" content=""', html)
            self.assertLess(html.index("let firstForecast"), html.index('id="dashboard-app"'))

    def test_spread_needs_two_models_and_retains_zero(self):
        models = [[None, 0, 2.1], [None, 0, 3.4], [0, None, None], [None, None, 1.8]]
        self.assertEqual(daily_spread(models, 3), [None, 0, 1.6])

    def test_snapshot_cannot_end_inline_script(self):
        self.assertNotIn("<", compact({"name": "</script>"}))


if __name__ == "__main__":
    unittest.main()
