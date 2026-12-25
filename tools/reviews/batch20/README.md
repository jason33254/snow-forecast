# Batch 20 · Winter 2026–27

The prior 123 gaps were reconciled against c3047bf. Run `node tools/transport-coverage.cjs` to reproduce 221 resorts with at least one scheduled same-day pair (215 exact) and 122 remaining gaps. Reference classifications in the gaps CSV are research leads.

## Operator checks

- Shiriuchi. [Kikonai 61028](https://map.hakobus.co.jp/timetable/?busStopCode=61028) and [Koronaibashi-mae 61050](https://map.hakobus.co.jp/timetable/?busStopCode=61050), generation 20270104, weekday and weekend tables. Cross-checked the [Matsumae regional timetable](https://www.town.matsumae.hokkaido.jp/hotnews/files/00000100/00000129/20260526110428.pdf). Use only Jan 4 through Mar 31. Seven pairs on ordinary weekdays, five on weekends and Japanese holidays. Check snow conditions and the onward walk.
- Izumigatake. Sendai route 10 [outbound](https://www.navi.kotsu.city.sendai.jp/dia/bustime/bus/result_length.cgi?Code=1085&Noriba=02&Seq=12), [return](https://www.navi.kotsu.city.sendai.jp/dia/bustime/bus/result.cgi?FreeSelectCode=1155&FreeSelectSeq=*&FreeNoribaName=) and [winter relocation calendar](https://www.kotsu.city.sendai.jp/wp-content/uploads/2026/11/supuringubare-karendaa-1.pdf). Departures only. Red days use the temporary road stop, green days use the car park entrance. Jan 1 special timetable excluded. No independently confirmed journey arrivals.
- Bankei. The [winter PDF](https://bankei-bus.com/wp/wp-content/uploads/2026/12/maruyama2027-winter.pdf) takes precedence over GTFS for timing. Use the feed for locations.

## Stops and hotel routing

STOP_GEO_14_REVIEW.csv identifies the actual feed used per record. All 260 additional stops matched names, coordinates, stop times and scheduled trips in the operator data after updating Abashiri 56_1 to 東１丁目 網走市役所前. Coordinates use feed precision. Japanese names are retained where localized labels are unavailable. No inferred coordinates for Bokujo-mae or Sami.

ROUTE_STOP_MATCH_01_REVIEW.csv separates submitted fields from the four verified directional IDs. Of 78 candidates, 19 have newly established four-stop mappings, 13 already had complete mappings, 6 have multiple possible platforms and 40 lack sufficient route evidence. A held mapping does not remove an existing timetable or independent verified pin. Preserve ID columns as text including leading zeros.

The compiler checks ordered pickup and drop-off calls on the same trip. Only unique directional stop pairs qualify. For 15 resorts, 26 additional origins have their own calendars and timetable variants in winter-gtfs.js. The hotel suggestion uses confirmed lodging, a 1 km straight-line radius and scheduled service. Within that radius it prioritizes trips fitting the requested times, then proximity. A hotel change evaluates each leg separately. Google Maps links let users check walking access. No walking or preparation time is added. Existing Niseko and other specialized services retain their own rules.
