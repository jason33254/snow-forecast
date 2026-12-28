"""Offline tests with two writers and a disposable bare remote."""
from datetime import datetime
import os
from pathlib import Path
import subprocess
import tempfile
import unittest

from tools.refresh_due import JST, due

PUBLISH = Path(__file__).resolve().parents[1] / "tools/publish-snapshot.sh"


class Refresh(unittest.TestCase):
    def test_grace_and_rollover(self):
        def check(stamp, hour):
            return due(stamp + " JST", datetime(2027, 1, 18, hour, tzinfo=JST))
        self.assertFalse(check("2027-01-17 18:00", 0))
        self.assertTrue(check("2027-01-17 10:00", 0))
        self.assertFalse(check("2027-01-18 01:00", 7))
        self.assertTrue(check("2027-01-18 01:00", 8))
        self.assertFalse(check("2027-01-18 06:00", 19))
        self.assertTrue(check("2027-01-18 06:00", 20))
        self.assertFalse(check("2027-01-18 18:00", 20))
        self.assertTrue(check("invalid", 20))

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
