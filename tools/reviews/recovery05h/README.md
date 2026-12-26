# Recovery 05H-A, 05H-B and 05G-C

Reviewed against 1b8e07e, 2026-12-26. Keep the existing winter schedules.
The supplier's empty timetable and unverified geometry are excluded from routing.
Run these against the original delivery directory to reproduce the rejections.

```
python3 tools/validate_recovery.py DIR RECOVERY_05H 61 --split --expected-sha 1b8e07e
python3 tools/validate_recovery.py DIR RECOVERY_05G_C 51 --visual-recovery --expected-sha 1b8e07e
```

The first command flags six properties with missing trips in both directions.
The second flags two off-site photos and seven hotels with no visual record.
The local imagery.csv records 18 reviewed GSI seamlessphoto tiles and hashes.
Coordinates come from recovery02/HOTELS.csv. A tile match only establishes
geographic coverage. Image date, roof outlines and driveways cannot establish
the current entrance, pickup position or winter snow clearance. Do not move pins.

## Winter 2026–27 source decisions

- 61 [Osenkaku](https://www.takaragawa.com/access/) and [form](https://www.takaragawa.com/reservationform). Three pickup choices. Phone hours 10:00–16:00. The winter return at 09:15 serves both stations in order. The road access PDF and public bus timetable are separate from guest transfers.
- 62 [Marriott PDF](https://www.karuizawa-marriott.com/access/pdf/timetable_202612.pdf) p.1. Nine departures from the hotel and five from the station. Morning station calls drop off only. The 16:45 ski return calls at the station at 17:00. Check the [peak station notice](https://www.karuizawa-marriott.com/access.html).
- 63 [HOSHINOYA](https://hoshinoresorts.com/ja/hotels/hoshinoyakaruizawa/access/). Official stop diagram confirms Naka-Karuizawa South. Reserve in advance for check-in/out. No fixed seasonal times inferred.
- 64 [Indigo](https://karuizawa.hotelindigo.com/access/) and [station timetable](https://karuizawa.hotelindigo.com/wp-content/uploads/2025/11/Shuttle_winter_ja-1024x248.png). Six each way, no station reservation. Ski return at 16:25 calls at the station at 16:40.
- 65 [Aishinkan](https://www.aishinkan.co.jp/access/). 15:00 from Morioka, 09:45 from hotel. Reserve by 17:00 three days ahead. Pay at reception. Road map PDF gives no precise pickup pin.
- 66–67 [APPI winter](https://www.appi.co.jp/access-winter/) and [area PDF](https://www.appi.co.jp/wp-content/uploads/2026/12/26-27冬エリアシャトルバス-1205-0328.pdf) p.1. Printed dates Dec 5–Mar 31. 21 JR loops per direction for Crowne Plaza. Morioka charter deadline previous day 23:59, Hanamaki charter four days ahead. The two 13:30 departures serve different destinations. Onsen has direct public airport calls but no named Onsen front-door call in the loop PDF.
- 68 [Morioka New Wing](https://morioka.metropolitan.jp/access/) and [site plan](https://morioka.metropolitan.jp/common/img/access/map1.jpg). Three minutes on foot, across the road. FESAN passage hours apply to the main building only.
