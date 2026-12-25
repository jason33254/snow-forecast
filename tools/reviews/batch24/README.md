# Batch 24 · Winter 2026–27

Reviewed 25 December 2026. Download the numbered SOURCES.csv archives as
`<feed>.zip` and verify SHA-256 before running
`python3 tools/build_hotel_gtfs.py DIRECTORY > data/hotel-gtfs.js`.
Sources 0–27 retain the previous IDs. Of 147 research leads, 28 feeds
supply the proposed records. All 28 matched the submitted hashes.
Remaining source entries support the prior timetable.

## Public services

* Feed 32, Ushidake. The [Toyama special timetable](https://www.city.toyama.lg.jp/_res/projects/default_project/_page_/001/014/152/r8usidake.pdf)
  limits service to 26 Dec–7 Mar excluding 29 Dec–3 Jan. Jan 11 follows
  Sunday/holiday service, overriding the regular GTFS pattern. Default
  to 101_01 on those days and 130_01 on weekdays and Saturdays. Service
  depends on ski operations. No transfer at Yamada is inferred.
* Feed 30, Doshojidaira. From Nagai 27_01, alight at 99_01 and return
  via 99_02. 61 service days from Dec 25 through March. The resort reference
  is about 542 m away in a straight line.
* Feed 28, Heavens Sonohara. 2509_01 to 2471_01. The loop has two different
  calendars (48 and 26 days from Dec 25). Never combine the two sets of
  times. Last return 12:55. Onward travel from the stop (418 m straight
  line to the reference point) is unverified.

## Stops and hotel options

STOP_GEO_18_REVIEW counts active calls and dates in the winter feed.
554 additions and 26 existing poles. Names without English translations
use local romanizations, including approximate automatic readings.
The hotel review checked four directional IDs, names, coordinates, ordered
calls, pickup/drop-off permissions and calendar exceptions. Of 461 records,
452 were added, three rebuilt from GTFS, two also serve as primary hubs,
and four duplicate existing routes. Nagai and Hirugami hubs were added
independently. 785 entries across 54 resorts, including all 326 previous
entries. Holiday exclusions for Nayoro and Kamifurano still apply.
The review compares candidate days against the published calendar from Dec 25.
A nearby boarding recommendation requires a confirmed pin and date.

Coverage counts scheduled pairs to stops, including nearby stops. It does
not certify onward winter access. 225 of 343 resorts, 219 with exact
times. The 118 gap IDs come from tools/transport-coverage.cjs. Research
classifications in the CSV are leads only.
