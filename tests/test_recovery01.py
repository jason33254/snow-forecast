import csv
from datetime import date
from pathlib import Path
import unittest
from urllib.parse import urlsplit


class RecoveryReview(unittest.TestCase):
    def test_operator_records(self):
        root = Path(__file__).resolve().parents[1] / "tools/reviews/recovery01"

        def read(name, count):
            with (root / (name + ".csv")).open(encoding="utf8") as stream:
                rows = list(csv.DictReader(stream))
            self.assertEqual(len(rows), count)
            for row in rows:
                url = urlsplit(row["source"])
                self.assertEqual(url.scheme, "https")
                self.assertTrue(url.hostname)
                self.assertFalse(url.username or url.query or url.fragment)
                self.assertTrue(row.get("service_id", row["hotel_id"]).startswith(row["hotel_id"]))
            return rows

        points = read("POINTS", 104)
        self.assertEqual(len({(p["service_id"], p["location"]) for p in points}), 104)
        self.assertEqual(len({p["hotel_id"] for p in points}), 37)
        periods = read("PERIODS", 31)
        ids = {p["service_id"]: p for p in periods}
        self.assertEqual(len(ids), 31)
        self.assertEqual(sum(p["source_service_id"] != p["service_id"] for p in periods), 28)
        self.assertEqual(ids["hotel_appi_grand_svc3"]["end"], "2027-03-31")
        self.assertIn("2026-12-07", ids["hotel_appi_grand_svc4"]["excluded"])
        self.assertIn("hirafu_evening", ids["niseko_moiwa_lodge_svc4"]["source_service_id"])
        for p in periods:
            self.assertEqual(bool(p["start"]), bool(p["end"]))
            if p["start"]:
                self.assertLessEqual(date.fromisoformat(p["start"]), date.fromisoformat(p["end"]))
            for day in p["excluded"].split():
                self.assertTrue(p["start"] <= day <= p["end"])
        fixes = read("CORRECTIONS", 14)
        self.assertEqual(len({p["hotel_id"] for p in fixes}), 14)
