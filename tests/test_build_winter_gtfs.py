import io
import unittest
import zipfile

from tools.build_winter_gtfs import compile_feed


class WinterFeedTest(unittest.TestCase):
    def compile(self, pickup="0", dropoff="0", outbound="f", extra=""):
        with zipfile.ZipFile(io.BytesIO(), "w") as z:
            z.writestr("feed_info.txt", "feed_start_date,feed_end_date\n20270101,20270103")
            z.writestr("calendar.txt", "service_id,start_date,end_date,friday,saturday,sunday\ns,20270101,20270103,1,1,0")
            z.writestr("calendar_dates.txt", "service_id,date,exception_type\ns,20270102,2\ns,20270103,1")
            z.writestr("trips.txt", "trip_id,service_id\nf,s\nb,s\nx,s")
            z.writestr("stops.txt", "stop_id,stop_name,platform_code,stop_lat,stop_lon\n1,A,４,43,141\n2,B,,,\n3,A,5,43,142")
            z.writestr("stop_times.txt", "trip_id,stop_id,stop_sequence,arrival_time,departure_time,pickup_type,drop_off_type\n"
                       f"{outbound},2,2,9:20:00,,,{dropoff}\nf,1,1,,8:00:00,{pickup},\n"
                       "b,2,1,,15:00:00,,\nb,1,2,16:00:00,,,\n" + extra)
            return dict(compile_feed(z, {"ski": [{"ja":"A"}, {"ja":"B"}]}))["ski"]

    def test_calendar_and_platform(self):
        row = self.compile()
        self.assertEqual(row["calendar"], {"2027-01-01":0, "2027-01-03":0})
        self.assertEqual(row["bay"], "4")
        self.assertEqual(row["variants"][0][0], [("08:00","09:20")])
        self.assertNotIn("pin", self.compile(extra="x,3,1,,8:10:00,,\nx,2,2,9:30:00,,,"))

    def test_no_transfer_or_restricted_boarding(self):
        for opts in (dict(pickup="2"), dict(dropoff="1"), dict(outbound="x")):
            with self.assertRaisesRegex(ValueError, "no same-day return"):
                self.compile(**opts)
