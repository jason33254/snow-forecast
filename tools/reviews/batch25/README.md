# Winter 2026–27 · Batch 25

The 118 gap IDs were reconciled with tools/transport-coverage.cjs. Their
classifications and URLs are research leads. No additional public timetable
was verified for those IDs. Coverage remains 225 of 343 including 219 exact.

## Rebuild

Save the SOURCES.csv archives as numbered ZIPs, check their SHA-256 values,
then run python3 tools/build_hotel_gtfs.py DIRECTORY > data/hotel-gtfs.js.
The source inventory includes previous feeds. All 23 archives used by the
new candidates were downloaded and matched their submitted checksums.

## Review

- STOP GEO 19 adds 839 platforms to the stop inventory (3,129 total).
  Checked names, locations, active calls, and distinct feed and stop IDs.
  Some English labels use approximate romanizations. Local names are used
  when translations are unavailable.
- ROUTE STOP MATCH 06 checked 1,032 proposals against all four directional
  poles, authorized boarding and alighting, trip order and service dates.
  Excluded Nagano East to Akakura Onsen and Furano to Ikutora because they
  already have dedicated services. Three conflicting proposals (Aokiya,
  Tsukikawa Onsen entrance and Miyahara) were rebuilt from ordered calls.
- The compiler uses daily service IDs, calendar exceptions and the existing
  operator holiday overrides including Nayoro and Kamifurano. The review
  compares daily eligibility from Dec 25 through March 31. The full site
  calendar may start earlier within December when the feed permits.
- 1,030 additions across 32 resorts. The 785 existing pairs retained their
  four coordinates and every day's trips. The new total is 1,815 options
  across 54 resorts. Boarding options are stop pairs, not hotel counts.
  A confirmed hotel pin and a suitable service day are needed for matching.
  Walking access from a stop to a lift is not established by the timetable.
