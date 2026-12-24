# Winter 2026–27 transport review · Batch 15 and STOP GEO 09

24 resort IDs reviewed. The season scan in tools/transport-coverage.cjs goes from 184 to 186 of 343 resorts with paired schedules, including 180 with exact times. This counts resorts, including shared services. It does not certify a ride to the lift or service on a particular day.

## Paired schedules

- kamoidake — Hokkaido Chuo Bus GTFS (source in winter-stops.json), 滝川駅前 ↔ 歌志内球場入口. Respect directional poles and calendar exceptions. The stop is over 1 km from the resort.
- shiga_shibutoge — reuse the [Yokoteyama shuttle](https://yokoteyama2307.com/shuttle_bus/) to Akari. Arrivals are approximate. Reservation priority for resort users.
- urabandai — [Lake Resort shuttle](https://www.urabandai-ski.jp/access/). Opening postponed. Require a fresh open report and an eligible service day. Excluded from the offline count.

## Reference information without automatic reminders

- kuma_ski — [bus to 横通](https://www.jr-shikokubus.co.jp/businfo/rosen/timetable_kumakogen.pdf) plus [telephone pickup](https://kumax.co.jp/page/access.html).
- oze_iwakura and ogna_hotaka — [bus to 道の駅尾瀬かたしな](https://kan-etsu.net/publics/index/82/) with onward reservations in both directions.
- palcall_tsumagoi — [hotel departures](https://palcallresort.com/about-shuttle-bus/), guests only, confirm at least 48 hours ahead.
- [ipponsugi](https://www.ipponsugi.net/) and [tayama](https://www.city.hachimantai.lg.jp/soshiki/shisho-a/2021.html) — walking access, about 3 and 15 minutes respectively.
- [yunomaru](https://yunomaru.co.jp/access/) — scheduled Sakudaira bus discontinued.
- nakazato_snow_wood and yuzawa_park — retain existing departure boards without duplicate imports.

## No new service established

[canmore](https://www.canmore-ski.jp/access/) lists January–February 2026. Do not shift to 2027. No sufficiently verified new winter pairs for bibai, sanlaiva, danpara, heavens_sonohara, yamagata_akakura, okudaisen, hiruzen_bear, taiheizan_opas, hanawa_ski, wing_hills or chokai_yashima. Leave unresolved rather than assert no public transport.

## Stop catalogue

Checked 41 candidates against seven operator feeds by ID, name, coordinates and stop_times. Existing entries included five Niseko Bus and two Jotetsu records. Added 34 to winter-stop-labels.json (157 → 191). Catalogue entries alone do not activate route recommendations.
