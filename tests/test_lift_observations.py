import json
import unittest
from unittest.mock import patch
from datetime import datetime
from tools import lift_observations as jma
from tools.fetch_north_lifts import parse

STAMP = "2026-12-28T09:10:00+09:00"


class Observations(unittest.TestCase):
    def test_checked_quality_and_location(self):
        data = {"48141": {"wind": [0, 0]}, "16206": {"wind": [7, 1]},
                "33226": {"wind": [None, 0]}, "20356": {"wind": [1.5, 0]}}
        with patch.object(jma, "read", side_effect=[STAMP, json.dumps(data)]) as fetch:
            values = jma.observations(datetime.fromisoformat(STAMP))
        self.assertTrue(fetch.call_args.args[0].endswith("map/20261228091000.json"))
        self.assertEqual(set(values), {"hakuba_goryu", "sahoro"})
        self.assertEqual(values["hakuba_goryu"]["ms"], 0)

    def test_stale_source_does_not_request_map(self):
        with patch.object(jma, "read", return_value=STAMP) as fetch:
            self.assertEqual(jma.observations(datetime.fromisoformat("2026-12-28T10:00:00+09:00")), {})
            fetch.assert_called_once()

    def test_sahoro_comment_is_scoped_to_the_lift(self):
        row = dict(id=355, name="サホロゴンドラ", status="SUSPENDED",
                   comment="<b>強風のため</b>", updateDate=STAMP)
        area = parse("sahoro", json.dumps({"results":[row]}), STAMP)[0]
        self.assertEqual(area["rows"], [["サホロゴンドラ", "運休", "強風のため"]])
