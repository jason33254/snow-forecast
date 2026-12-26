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

    def test_protected_schedules_and_walking_endpoints(self):
        from tools.validate_recovery import schedule_checks, walking_checks
        key = "zao_shiki_no_hotel"
        self.assertEqual(len(schedule_checks(key, [])), 2)
        service = dict(outbound_trips=[dict(departure_time=t) for t in ("10:30","14:00")],
                       return_trips=[dict(departure_time=t) for t in ("09:30","13:00")])
        self.assertFalse(schedule_checks(key, [service]))
        service["return_trips"].pop()
        self.assertIn("13:00", schedule_checks(key, [service])[0])
        walk = dict(stop_id="", walking_distance_m=100)
        self.assertEqual(len(walking_checks(walk)), 2)
        walk.update(stop_id="platform-A", straight_distance_m=80,
                    start_snap_distance_m=0, end_snap_distance_m=2)
        self.assertFalse(walking_checks(walk))

    def test_wrong_building_or_booking_reference(self):
        from tools.validate_recovery import entrance_checks
        key = "meitoyu_so_takamiya"
        entry = dict(hotel_id=key, entrance_classification="U", osm_building_ids="705939798")
        self.assertTrue(entrance_checks([entry], {key}))
        entry["osm_building_ids"] = "relation/9817659"
        self.assertFalse(entrance_checks([entry], {key}))
        s = dict(operating_start_date=None, operating_end_date=None, reservation_required=True,
                 reservation_deadline="3 days prior", reservation_deadline_reference="official_access_page",
                 direction="two_way", outbound_trips=[], return_trips=[], return_status="NOT_PUBLISHED")
        self.assertIn("invalid booking reference date", service_errors(s))
        s["reservation_deadline_reference"]="travel_date"
        self.assertFalse(service_errors(s))

    def test_booking_regression_and_unpublished_deadline(self):
        from tools.validate_recovery import booking_checks
        service = dict(operating_start_date=None, operating_end_date=None, direction="two_way",
                       operational_status="ACTIVE", reservation_required=False,
                       reservation_deadline_status="NOT_PUBLISHED", source_url="https://example.org",
                       outbound_trips=[], return_trips=[], return_status="NOT_PUBLISHED")
        self.assertTrue(booking_checks("hotel_taiko_akakura", [service]))
        service["reservation_required"] = True
        self.assertFalse(booking_checks("hotel_taiko_akakura", [service]))
        self.assertFalse(service_errors(service))
        self.assertTrue(booking_checks("hotel_goryukan_hakuba", [service]))
        service.update(reservation_deadline="2 days before arrival")
        self.assertFalse(booking_checks("hotel_goryukan_hakuba", [service]))

    def test_delivery_manifest_and_false_destination_claim(self):
        import tempfile
        from pathlib import Path
        from tools.validate_recovery import delivery_checks
        hotel = dict(hotel_id="a", services=[], winter_walking_routes=[dict(destination_stop_id="UNRESOLVED_STOP_a")])
        with tempfile.TemporaryDirectory() as folder:
            p = Path(folder)
            (p/"RECOVERY_05F_OMISSION_AUDIT.csv").write_text("hotel_id,walking_destinations_identified\na,YES\n")
            issues = delivery_checks(p, "RECOVERY_05F", dict(hotels=[hotel]))
            self.assertIn("missing or empty ENTRANCE_CANDIDATES.json", issues)
            self.assertIn("a unresolved destination marked identified", issues)


class SplitChecks(unittest.TestCase):
    def test_split_rejects_centroid_and_half_pin(self):
        from tools.validate_recovery import split_geo
        def check(lat, lon):
            row = dict(latitude=lat, longitude=lon, source_url="https://example.org/")
            return split_geo("test", (37,138), [("pickup",row,"")])
        self.assertTrue(check(37,138))
        self.assertTrue(check(None,138))
        self.assertFalse(check(None,None))
        self.assertFalse(check(37.001,138))

    def test_split_deadline_and_schedule(self):
        from tools.validate_recovery import split_services
        key = "echigo_yuzawa_hatago_isen"
        booking = dict(required=True, deadline="previous day 18:00", reference="travel_date")
        rules = dict(arrival_reservation=dict(booking), departure_reservation=dict(booking))
        def trip(d,dep,arr):
            return dict(direction=d, trip_id=d, departure_time=dep, arrival_time=arr, arrival_day_offset=0)
        s = dict(hotel_id=key, operational_status="ACTIVE", operating_start_date="", operating_end_date="",
                 direction="two_way", return_status="PUBLISHED", reservation_required=True,
                 reservation_deadline="previous day 18:00", reservation_deadline_reference="travel_date",
                 outbound_trips=[trip("outbound","15:15","15:45")], return_trips=[trip("return","11:00","11:30")])
        self.assertEqual(split_services(key,[s],rules), [])
        rules["arrival_reservation"]["required"] = False
        del s["operational_status"]
        s["return_trips"].clear()
        errors = " ".join(split_services(key,[s],rules))
        for token in ("arrival_reservation","operational_status","schedule"):
            self.assertIn(token, errors)

    def test_missing_package_and_sensitive_url(self):
        from tools.validate_recovery import audit_split
        from pathlib import Path
        from tempfile import TemporaryDirectory
        with TemporaryDirectory() as folder:
            p = Path(folder)
            (p/"RECOVERY_05H_A_HANDOFF.md").write_text("https://example.org/?token=example")
            errors = audit_split(p,"RECOVERY_05H",61)
            self.assertIn("missing B_BUILDINGS",errors)
            self.assertTrue(any("sensitive" in e for e in errors))


class RecoveryWinterChecks(unittest.TestCase):
    def test_empty_schedules_fail_even_when_no_service_rows(self):
        from tools.validate_recovery import WINTER_DEPARTURES, schedule_checks
        for key in WINTER_DEPARTURES:
            self.assertEqual(len(schedule_checks(key, [])), 2)
        self.assertEqual(schedule_checks("metropolitan_new_wing", []), [])

    def test_distinct_charters_can_share_one_departure_time(self):
        from tools.validate_recovery import WINTER_DEPARTURES, schedule_checks
        out, back = WINTER_DEPARTURES["appi_crown"]
        self.assertEqual((len(out),len(back)),(28,28))
        service = dict(outbound_trips=[dict(departure_time=t) for t in out],
                       return_trips=[dict(departure_time=t) for t in back])
        self.assertEqual(schedule_checks("appi_crown", [service]), [])
        service["return_trips"].remove(dict(departure_time="13:30"))
        self.assertIn("13:30", schedule_checks("appi_crown", [service])[0])

    def test_gsi_requires_the_actual_building_tile(self):
        from tools.validate_recovery import aerial_checks, ROOT, rows
        baseline = rows(ROOT/"tools/reviews/recovery02/HOTELS.csv")
        for key, wrong, correct in [
            ("akakura_wakui_hotel","231689/102134","231688/102129"),
            ("kurohime_rising_sun","231671/102191","231681/102191")]:
            url = "https://cyberjapandata.gsi.go.jp/xyz/seamlessphoto/18/"
            self.assertTrue(aerial_checks(baseline,[dict(hotel_id=key,image_source_url=url+wrong+".jpg")]))
            self.assertFalse(aerial_checks(baseline,[dict(hotel_id=key,source_url=url+correct+".jpg")]))
