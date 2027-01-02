"""Offline tests with two writers and a disposable bare remote."""
from datetime import datetime, timezone
from io import BytesIO
import os
from pathlib import Path
import subprocess
import tempfile
import unittest
from unittest.mock import patch
from urllib.error import HTTPError

from tools.refresh_due import JST, deployment_due, due, plan, read_stamp, workflow_plan

PUBLISH = Path(__file__).resolve().parents[1] / "tools/publish-snapshot.sh"


class Refresh(unittest.TestCase):
    def test_slot_boundaries_do_not_wait_for_the_ui_warning(self):
        def check(stamp, hour, minute=0):
            return due(stamp + " JST", datetime(2027, 1, 1, hour, minute, tzinfo=JST))
        self.assertFalse(check("2026-12-31 18:00", 0))
        self.assertTrue(check("2026-12-31 10:00", 0))
        self.assertFalse(check("2026-12-31 22:20", 5, 59))
        self.assertTrue(check("2026-12-31 22:20", 6))
        self.assertFalse(check("2027-01-01 06:00", 17, 59))
        self.assertTrue(check("2027-01-01 06:00", 18))
        self.assertFalse(check("2027-01-01 18:00", 20))
        self.assertTrue(check("2027-01-01 20:01", 20))
        self.assertTrue(check("invalid", 20))

    def test_evening_recovery_and_delayed_duplicate(self):
        # A delayed status check can recover all three sources after a missed cron.
        now = datetime(2026, 12, 29, 9, 41, tzinfo=timezone.utc)
        work = plan("schedule", now, "2026-12-29 12:05 JST", "2026-12-29T03:37:12Z",
                    "2026-12-29T16:05:00+09:00")
        self.assertEqual(work, dict(build=True, snow=True, wind=True, opening=True))
        now = datetime(2026, 12, 29, 22, 41, tzinfo=JST)
        def after(wind):
            return plan("schedule", now, "2026-12-29 22:20 JST", wind, "2026-12-29T22:05:18+09:00")
        for wind in ("2026-12-29T03:37:12.461Z", None, "invalid", "2026-12-29T23:00+09:00"):
            self.assertEqual(after(wind), dict(build=True, snow=False, wind=True, opening=False))
        self.assertFalse(any(after("2026-12-29T13:33:00Z").values()))

    def test_winter_status_only_and_summer_recovery(self):
        for month in (1, 7):
            day = f"2027-{month:02}-17"
            now = datetime(2027, month, 17, 7, 17, tzinfo=JST)
            work = plan("schedule", now, day+" 06:05 JST", day+"T06:25+09:00", day+"T06:05+09:00")
            self.assertEqual(work, dict(build=month == 1, snow=False, wind=False, opening=month == 1))
            self.assertTrue(all(plan("schedule", now, day+" 05:55 JST").values()))

    def test_push_and_dispatch(self):
        now = datetime(2027, 2, 19, 6, 5, tzinfo=JST)
        self.assertEqual(workflow_plan("push", now), dict(build=True, snow=False, wind=False, opening=False))
        self.assertTrue(all(workflow_plan("workflow_dispatch", now).values()))

    def test_empty_opening_snapshot_is_due_even_in_current_slot(self):
        with tempfile.TemporaryDirectory() as tmp:
            path = Path(tmp) / "opening.json"
            for reports, expected in [('{}', None), ('{"a":"suspended"}', "2027-01-02T15:05+09:00")]:
                path.write_text('{"as_of":"2027-01-02T15:05+09:00","resort_ids":[],"statuses":'+reports+'}')
                self.assertEqual(read_stamp(path, "as_of", require_reports=True), expected)

    def test_js_snapshot_read_without_execution(self):
        with tempfile.TemporaryDirectory() as tmp:
            path = Path(tmp) / "wind.js"
            prefix = "const liftWindSnapshot = "
            path.write_text('// generated\n' + prefix + '{"generated":"2027-02-19T00:00Z"};\n')
            self.assertEqual(read_stamp(path, "generated", prefix), "2027-02-19T00:00Z")
            path.write_text(prefix + "broken;")
            self.assertIsNone(read_stamp(path, "generated", prefix))

    @patch("tools.refresh_due.urllib.request.urlopen")
    def test_deploy_retry_only_when_revision_is_missing_or_behind(self, get):
        url = "https://example.org/revision.txt"
        get.return_value = BytesIO(b"abc\n")
        self.assertFalse(deployment_due(url, "abc"))
        get.side_effect = HTTPError(url, 404, "Not Found", {}, None)
        self.assertTrue(deployment_due(url, "abc"))
        get.side_effect = TimeoutError()
        with patch("sys.stderr"):
            self.assertFalse(deployment_due(url, "abc"))
        get.side_effect = None
        get.return_value = BytesIO(b"old\n")
        now = datetime(2027, 2, 19, 6, 41, tzinfo=JST)
        stamps = ["2027-02-19 06:05 JST", "2027-02-19T06:25+09:00", "2027-02-19T06:05+09:00"]
        with patch("tools.refresh_due.read_stamp", side_effect=stamps), \
             patch("tools.refresh_due.subprocess.check_output", return_value="abc\n"):
            self.assertEqual(workflow_plan("schedule", now, url),
                             dict(build=True, snow=False, wind=False, opening=False))

    def test_parallel_publish(self):
        for conflict in (True, False):
            with self.subTest(conflict=conflict), tempfile.TemporaryDirectory() as tmp:
                root = Path(tmp)
                repo = root / "refresh"
                def git(*args, cwd=repo):
                    return subprocess.check_output(["git", *args], cwd=cwd, text=True).strip()
                git("init", "-q", "-b", "main", "refresh", cwd=root)
                git("config", "user.email", "test@example.org")
                git("config", "user.name", "Test")
                git("init", "-q", "--bare", "-b", "main", "remote", cwd=root)
                git("remote", "add", "origin", str(root / "remote"))
                (repo / "data").mkdir()
                for name in ("index.html", "snow_data.json", "data/open_resorts.json",
                             "data/windy_hourly.json", "data/lift-wind-snapshot.js"):
                    (repo / name).write_text("base")
                git("add", ".")
                git("commit", "-qm", "base")
                original = git("rev-parse", "HEAD")
                (repo / ("snow_data.json" if conflict else "index.html")).write_text("new")
                git("commit", "-qam", "parallel")
                git("push", "-q", "origin", "main")
                git("checkout", "-qb", "worker", original)
                (repo / "snow_data.json").write_text("forecast")
                # Record the gate calls without recursively launching this test suite.
                for command in ("node", "npm", "python3"):
                    stub = root / command
                    stub.write_text('#!/bin/sh\necho "$@" >> gate\n')
                    stub.chmod(0o755)
                result = subprocess.run(["bash", str(PUBLISH)], cwd=repo, text=True,
                    capture_output=True, env=dict(os.environ, GITHUB_REF_NAME="main",
                                                  PATH=str(root)+":"+os.environ["PATH"]))
                self.assertEqual(result.returncode, int(conflict), result.stderr)
                remote = root / "remote"
                self.assertEqual(git("show", "main:snow_data.json", cwd=remote),
                                 "new" if conflict else "forecast")
                if not conflict:
                    self.assertEqual(git("show", "main:index.html", cwd=remote), "new")
                    self.assertIn("unittest discover", (repo / "gate").read_text())
