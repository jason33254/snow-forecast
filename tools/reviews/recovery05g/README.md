# Recovery 05G review at 102315c

Run `python3 tools/validate_recovery.py DIR RECOVERY_05G 51 --split --expected-sha 102315c` on the original Drive delivery. The 22 files **fail** review. All six services lack operational_status. Both visual logs are empty. No bulk import. Keep the ten recovery02 building pins unchanged. No new door, candidate, pickup coordinate or verified winter walk.

OSM Map API review included the Overpass failures at 51, 53 and 55. No mapped entrance node established a hotel door. Named buildings at 51, 52 and 54 are not doors. Never infer ownership from the shared driveway near 55/56, the nearby property at 58 or a distant footprint at 60.

| ID | Independently reviewed website decision |
|---|---|
|51|[Wakui](https://www.akakura.gr.jp/wakui/) has seasonal restrictions. Use [winter taxi guidance](https://wakui0425.sakura.ne.jp/entry8.htm). No assumed free shuttle.|
|52|[Active Life FAQ](https://beactive.life/faqs/) excludes arrival, departure and ski lift shuttles.|
|53|[Kurohime](https://kurohimekogen-hotel.jp/access/) retain advance booking for 10+, fare unknown.|
|54|[Futaba](https://www.hotel-futaba.com/access/) retain pickup and drop-off windows. No check-in deadline.|
|55|[Isen](https://hatago-isen.jp/activity/) retain both sister-hotel trips. Both need booking by 18:00 the previous day.|
|56|[Grand](https://www.yuzawagrandhotel.jp/access/) three minutes, steep hill, call on arrival. No fixed departure.|
|57|[LiVEMAX](https://www.livemax-resort.com/niigata/echigoyuzawa/access/) seven minutes. No inherited shuttle.|
|58|[Kagetsu](https://www.shousenkaku-kagetsu.com/access/) five minutes.|
|59|[White Horse](https://www.whitehorse-inn.com/access/) public bus only, 100 m onward.|
|60|[Oka](https://naebaoka.sakura.ne.jp/Jaccess.html) two approaches, 250 m and 300 m.|
