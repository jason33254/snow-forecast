# Batch 22 · winter 2026–27

The baseline is efd3c0a. The 122 IDs in the research list match the missing set from `node tools/transport-coverage.cjs`. Coverage remains 221 of 343 with a scheduled same-day pair, 215 exact. Classifications describe research leads. The 19 partial services match Batch 21. Do not promote headways or departure-only services to complete trips.

[Sanlaiva](https://www.city.noboribetsu.lg.jp/article/2026120100039/) is duplicated across the reservation and hotel files. Keep one reference card. Confirmed all four runs on 20 dates, Feb 2–24 excluding Mondays. Each direction requires a separate advance booking. [Unazuki](https://www.unazuki-snowpark.com/) had a Dec 24 delay notice and no new bus pair. No new automatic timetables were inferred for the gaps.

## Verification

Downloaded 31 GTFS feeds. Source URLs are recorded in the CSV files. Treat stop IDs as text. STOP_GEO_16_REVIEW contains 280 newly catalogued locations with matching names, coordinates and winter stop calls. Unconfirmed 牧場前 and 佐見 remain excluded. Some labels use transliterations or retain Japanese. A stop alone does not establish access.

ROUTE_STOP_MATCH_03_REVIEW records submitted poles and comparison against active ordered trips, including pickup and drop-off restrictions. The counts describe the feed before local exceptions. Of 60 primary proposals, 31 passed the sample and endpoint checks and were retained for comparison only. 25 have inconsistent endpoints, two lack a same-day pair, one disagrees with trip times and Asahidake lacks feed dates. Keep the existing primary services. The five separately unresolved entries remain unconfirmed.

Of 342 hotel options, 178 were added for 26 resorts (144 distinct feed and boarding ID combinations). 76 were already served. 17 failed checks for dates, samples or endpoints. 71 remain separate due to different access, PDF overrides, existing Niseko selectors or unverified onward connections. The combined 319 alternatives cover 39 resorts. Primary services and hotel choices are counted separately.

## Rebuild

HOTEL_PAIRS.csv contains reviewed directional IDs and the source ZIP for each feed. Save archives as <feed>.zip, preserving the feed column. Run `python3 tools/build_hotel_gtfs.py ARCHIVES > data/hotel-gtfs.js` and review changes before publication. Recheck stop positions and seasonal notices when feeds change.

The compiler derives each service day from calendar and exceptions. Each time pair uses a single ordered trip. Different lines may serve the same endpoints. V1 and V2 are identified per departure. Keep the Ueda winter start date and exclude unconfirmed New Year variants for Nayoro and Kamifurano. The 19,110 published option-days were compared with independently extracted GTFS times. Nearby stops use straight-line distance, not confirmed paths. Bus service does not establish lift operation.
