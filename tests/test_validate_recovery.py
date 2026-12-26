import unittest
from tools.validate_recovery import valid_commit, visual_ok, service_errors, SECRET


class RecoveryChecks(unittest.TestCase):
    def test_fake_commit(self):
        self.assertFalse(valid_commit("NOT_A_REAL_COMMIT"))
        self.assertFalse(valid_commit("0"*40))

    def test_cannot_substitute_duplicate_pages_or_unread_image(self):
        row = dict(document_type="PDF", total_pages="2", pages_rendered="2",
                   pages_visually_inspected="1,2", inspection_status="COMPLETE",
                   missing_pages="", visual_description="departure columns")
        self.assertTrue(visual_ok(row))
        for pages in ("1,1", "1,3", "2", "0,1"):
            self.assertFalse(visual_ok(dict(row, pages_visually_inspected=pages)))
        image = dict(row, document_type="IMAGE", total_pages="1", pages_rendered="1",
                     pages_visually_inspected="1")
        self.assertTrue(visual_ok(image))
        self.assertFalse(visual_ok(dict(image, inspection_status="NOT_INSPECTED")))

    def test_calendar_deadline_and_midnight(self):
        trip = dict(departure_time="23:55", arrival_time="00:10", arrival_day_offset=1,
                    direction="outbound", trip_id="a")
        service = dict(operating_start_date="2026-12-01", operating_end_date="2027-03-01",
                       reservation_required=False, direction="two_way", return_status="PUBLISHED",
                       operational_status="ACTIVE", outbound_trips=[trip],
                       return_trips=[dict(trip, direction="return", trip_id="b")])
        self.assertEqual(service_errors(service), [])
        for key, value, problem in [
                ("operating_end_date", "2026-11-30", "calendar"),
                ("reservation_required", True, "reservation"),
                ("return_trips", [], "missing return"),
                ("outbound_trips", [dict(trip, arrival_day_offset=0)], "arrival offset")]:
            self.assertIn(problem, service_errors({**service, key:value}))

    def test_signed_url(self):
        self.assertIsNotNone(SECRET.search("https://example.org/path?X-Amz-Signature=test"))
        self.assertIsNone(SECRET.search("https://example.org/path"))

    def test_contact_hours_are_not_cutoffs(self):
        from tools.validate_recovery import deadline_specified
        for text in ("Prior consultation required (groups only)", "09:00–19:00", None):
            self.assertFalse(deadline_specified(text))
        for text in ("By day prior", "17:00 three days prior", "前日17時まで"):
            self.assertTrue(deadline_specified(text))

    def test_media_inventory_reconciliation(self):
        from tools.validate_recovery import inventory_checks
        url = "https://example.org/map.gif"
        row = dict(hotel_id="a", resource_url=url, resource_type="GIF",
                   inspection_status="COMPLETE", notes="map")
        visual = [dict(hotel_id="a", document_url=url)]
        self.assertEqual(inventory_checks([row], visual, {"a"}), ([], []))
        self.assertTrue(inventory_checks([], visual, {"a"})[0])
        self.assertTrue(inventory_checks([row], [], {"a"})[0])
        row["inspection_status"] = "BLOCKED"
        self.assertTrue(inventory_checks([row], visual, {"a"})[0])
        self.assertTrue(inventory_checks([row], [], {"a"})[1])
