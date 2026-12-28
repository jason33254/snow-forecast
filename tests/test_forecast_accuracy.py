import json
import tempfile
import unittest
from datetime import datetime, timezone, timedelta
from pathlib import Path
from unittest.mock import Mock, patch
from urllib.parse import parse_qs, urlparse

import fetch_snow_data as weather


class ForecastAccuracy(unittest.TestCase):
    def test_transient_outage_retries_same_request_and_respects_server_wait(self):
        from io import BytesIO
        error = weather.urllib.error.HTTPError("https://example.org", 503, "busy", {"Retry-After": "30"}, None)
        with patch.object(weather.urllib.request, "urlopen", side_effect=[error, BytesIO(b"[]")]) as fetch, \
                patch.object(weather.time, "sleep") as sleep:
            self.assertEqual(weather.open_meteo_json("https://example.org"), [])
            sleep.assert_called_once_with(30)
            self.assertEqual(fetch.call_args_list[0], fetch.call_args_list[1])

    def test_permanent_error_or_exhausted_outage_stops(self):
        for code, count in [(400, 1), (502, weather.OPEN_METEO_MAX_RETRIES + 1)]:
            errors = [weather.urllib.error.HTTPError("https://example.org", code, "error", {}, None)
                      for _ in range(count)]
            with patch.object(weather.urllib.request, "urlopen", side_effect=errors) as fetch, \
                    patch.object(weather.time, "sleep"):
                with self.assertRaises(weather.urllib.error.HTTPError):
                    weather.open_meteo_json("https://example.org")
                self.assertEqual(fetch.call_count, count)

    def setUp(self):
        self.now = datetime(2026, 12, 31, 15, 1, tzinfo=timezone.utc)
        self.days = weather.forecast_dates_jst(self.now)
        self.resort = weather.RESORTS[0]
        self.multi = {"daily": {"time": self.days, "snowfall_sum_best_match": [6]*17,
                                "snowfall_sum_jma_seamless": [1]*12 + [None]*5}}
        hours = [f"{day}T{h:02}:00" for day in self.days for h in range(24)]
        hourly = {k: list(range(len(hours))) for k in
                  ("snowfall", "snow_depth", "wind_speed_10m", "wind_direction_10m")}
        hourly.update(time=hours, freezing_level_height=[None]*96 + [0]*312)
        self.detail = {"daily": {"time": self.days}, "hourly": hourly}

    @patch.object(weather.time, "sleep")
    def test_timeout_after_retries_only_splits_failed_detail_request(self, sleep):
        resorts = weather.RESORTS[:3]
        details = [dict(self.detail, position=i) for i in range(3)]
        replies = [[self.multi]*3, TimeoutError(), details[0], details[1:]]
        with patch.object(weather, "open_meteo_json", side_effect=replies) as get:
            multi, detail = weather.fetch_open_meteo_all(resorts, now=self.now)
        self.assertEqual(multi, [self.multi]*3)
        self.assertEqual(detail, details)
        params = [parse_qs(urlparse(c.args[0].full_url).query) for c in get.call_args_list]
        self.assertEqual(sum("models" in p for p in params), 1)
        for key in ("latitude", "longitude", "elevation"):
            self.assertEqual(params[1][key][0], ",".join(p[key][0] for p in params[2:]))
        for p in params:
            self.assertEqual(p["start_date"], [self.days[0]])
            self.assertEqual(p["end_date"], [self.days[-1]])

    @patch.object(weather.time, "sleep")
    def test_persistent_timeout_is_bounded_and_partial_batch_is_not_returned(self, sleep):
        wrapped = weather.urllib.error.URLError(TimeoutError())
        with patch.object(weather, "open_meteo_json", side_effect=wrapped) as get:
            with self.assertRaises(weather.urllib.error.URLError):
                weather.fetch_open_meteo_all(weather.RESORTS[:22], now=self.now)
            self.assertEqual(get.call_count, 3)
        with patch.object(weather, "open_meteo_json", side_effect=[TimeoutError(), self.multi, []]):
            with self.assertRaisesRegex(ValueError, "Incomplete"):
                weather.fetch_open_meteo_all(weather.RESORTS[:2], now=self.now)

    def test_rate_limit_is_not_split(self):
        error = weather.urllib.error.HTTPError("https://example.org", 429, "limit", {}, None)
        with patch.object(weather, "open_meteo_json", side_effect=error) as get:
            with self.assertRaises(weather.urllib.error.HTTPError):
                weather.fetch_open_meteo_all(weather.RESORTS[:4], now=self.now)
            get.assert_called_once()

    @patch.object(weather.time, "sleep")
    def test_all_batches_use_one_jst_window(self, sleep):
        with patch.object(weather, "open_meteo_json", side_effect=[self.multi, self.detail]*2) as get:
            weather.fetch_open_meteo_all([self.resort]*2, chunk_size=1, now=self.now)
            self.assertEqual(get.call_count, 4)
            for call in get.call_args_list:
                params = parse_qs(urlparse(call.args[0].full_url).query)
                self.assertEqual(params["start_date"], ["2026-12-29"])
                self.assertEqual(params["end_date"], ["2027-01-14"])
        self.detail["hourly"]["time"].pop(0)
        with patch.object(weather, "open_meteo_json", side_effect=[self.multi, self.detail]):
            with self.assertRaisesRegex(ValueError, "hourly timestamps"):
                weather.fetch_open_meteo_chunk([self.resort], self.days)

    def test_previous_evening_included_without_shifting_hourly_rows(self):
        data = weather.windy_snapshot([self.resort], [self.detail], self.now)
        self.assertEqual(data["time"][0], "2026-12-31T16:00")
        self.assertEqual(data["time"][16], "2027-01-01T08:00")
        self.assertEqual(data["time"][-1], "2027-01-05T23:00")
        for row in data["resorts"][self.resort["id"]].values():
            self.assertEqual(row, list(range(64, 192)))

    def test_snapshot_distinguishes_missing_values_and_real_zero(self):
        with tempfile.TemporaryDirectory() as tmp, patch.multiple(
            weather, datetime=Mock(now=lambda tz: self.now.astimezone(tz)), __file__=str(Path(tmp)/"fetch.py"), RESORTS=[self.resort], JMA_PREF_CONFIG={},
            fetch_open_meteo_all=lambda *a, **kw: ([self.multi], [self.detail]),
            fetch_metno_all=lambda *a: [[3]*7], sync_embedded_html=lambda *a: False
        ):
            (Path(tmp)/"data").mkdir()
            self.detail["hourly"]["snow_depth"] = [None]*408
            weather.main()
            row = json.loads((Path(tmp)/"snow_data.json").read_text())["resorts"][0]
            self.assertIsNone(row["depth_gain_cm"])
            self.assertIsNone(row["base_depth_cm"])
            self.assertIsNone(row["all_daily_depth_cm"][3])
            self.assertIsNone(row["all_precip_prob"][3])
            self.assertEqual(row["all_freezing_level_m"][3:5], [None, 0])
            self.assertEqual(row["models"]["metno"][:4], [None, None, None, 3])
            self.assertEqual(row["models"]["consensus"][3], 2)
            self.assertEqual(row["totals_7d_by_model"]["jma"], 7)
            self.assertIsNone(row["totals_14d_by_model"]["jma"])
            self.assertIsNone(row["total_14d_cm"])

    def test_met_splits_new_year_by_jst_and_interpolates_temperature(self):
        def sample(stamp, temp, mm=None):
            data = {"instant": {"details": {"air_temperature": temp}}}
            if mm is not None:
                data["next_6_hours"] = {"details": {"precipitation_amount": mm}}
            return {"time": stamp, "data": data}

        # 21:00 to 03:00 JST, warming from -6 to +6 C. Only the first
        # three hourly midpoints (-5, -3, -1 C) produce snow.
        series = [sample("2026-12-31T12:00:00Z", -6, 12),
                  sample("2026-12-31T18:00:00Z", 6)]
        dates = ["2026-12-31", "2027-01-01", "2027-01-02"]
        def totals():
            return weather.parse_metno_daily({"properties": {"timeseries": series}}, dates)
        self.assertEqual(totals(), [None, None, None])
        start = datetime.fromisoformat("2026-12-30T15:00:00+00:00")
        series.pop()
        for h in range(48):
            if 21 <= h < 27:
                continue
            item = sample((start+timedelta(hours=h)).strftime("%Y-%m-%dT%H:%M:%SZ"), 6 if h>=27 else -6, 0)
            item["data"]["next_1_hours"] = item["data"].pop("next_6_hours")
            series.append(item)
        series.sort(key=lambda x:x["time"])
        self.assertEqual(totals(), [5.9, 0, None])
        series.pop(22)
        self.assertEqual(totals(), [7.5, None, None])
        series[21]["data"]["next_6_hours"]["details"]["precipitation_amount"] = None
        self.assertEqual(totals(), [None, None, None])

    def test_negative_snow_is_missing_and_counted(self):
        rejected = {}
        self.assertEqual(weather.parse_optional_series([-0.1, 0, None], 3, rejected, "jma"), [None, 0, None])
        self.assertEqual(rejected, {"jma": 1})
