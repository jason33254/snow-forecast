"""Keep expiring AWS redirects out of published transport reviews."""
import re
import unittest
from pathlib import Path
from urllib.parse import unquote

REVIEWS = Path(__file__).resolve().parents[1] / "tools" / "reviews"
SIGNED = re.compile(
    rb"(?:AWSAccessKeyId|X-Amz-(?:Credential|Signature|Security-Token))="
    rb"|(?:ASIA|AKIA)[A-Z0-9]{16}\b",
    re.I,
)


class ReviewSources(unittest.TestCase):
    def test_no_aws_credentials_or_signed_redirects(self):
        for path in REVIEWS.rglob("*"):
            if path.is_file():
                for line, raw in enumerate(path.read_bytes().splitlines(), 1):
                    if SIGNED.search(unquote(raw).encode()):
                        # Don't echo the offending content into Actions logs.
                        self.fail(f"{path.name} line {line}: use the public feed URL before redirects")
