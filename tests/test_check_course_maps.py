import csv
import io
import unittest
from subprocess import CompletedProcess
from unittest.mock import patch

from tools import check_course_maps as checker


class CourseMapAudit(unittest.TestCase):
    def test_shared_links_and_fragments_are_fetched_once(self):
        url = "https://example.org/a.pdf"
        data = {"season": "2026-2027", "resorts": {
            "first": {"sourcePage": url, "maps": [
                {"url": url + "#page=2", "season": None, "languages": ["ja"]}]},
            "second": {}}}
        output = io.StringIO()
        with patch.object(checker, "fetch", return_value=("200", "application/pdf", "hash")) as fetch:
            checker.audit(data, True, output, [])
        fetch.assert_called_once_with(url)
        output.seek(0)
        rows = list(csv.DictReader(output))
        self.assertEqual(rows[1]["type"], "undated")
        self.assertEqual(rows[2]["edition_or_gap"], "missing-map")

    def test_html_in_place_of_image(self):
        response = CompletedProcess([], 0, stdout=b"<html>\n200 text/html")
        with patch.object(checker.subprocess, "run", return_value=response):
            self.assertEqual(checker.fetch("https://example.org/a.jpg?v=2")[0], "check-content")
