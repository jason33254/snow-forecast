# Batch 23 · Winter 2026–27

Reviewed 25 December 2026 against the Batch 22 timetable. The coverage script counts a resort once when a scheduled arrival allows a same-day return. This includes stops requiring onward travel. It does not certify walking access, lift operation or seat availability.

## Public services

* [Chikuma Bus](https://chikuma-bus.com/rosen/pdf/sakumiyota_t1.pdf) and source 0 agree on Miyota S17_01 to Kogetsuhara S10_01 at 07:35–07:43 and the reverse at 16:51–16:59. Checked all 97 dates from Dec 25 to Mar 31. There are 61 valid days. Exclude weekends, Dec 29–Jan 3 and Japanese public holidays. The stop is 1.66 km straight-line from the resort reference point. Onward access is unverified. Keep the [JR Sakudaira free shuttle](https://www.saku-parada.jp/ski/shuttlebus.html) separate, with departures only.
* [Shibutoge](https://yokoteyama2307.com/shuttle_bus/) already has the Yudanaka service from Dec 19 to May 9. The dedicated page shows reservation priority, 09:00 and 16:00 departures, approximate arrivals. Keep the existing [Angel Grandia timetable](https://www.angel-g.co.jp/access/) including the extra operating dates.
* [Unazuki](https://www.unazuki-snowpark.com/) confirms about five minutes from the station to the first pair lift. Check opening separately. Source 27 shows no afternoon trip back to the town office from 左組待機所. Source 13 gives only two minutes between arrival and return at 乗鞍青少年交流の家. Source 24 confirms 桂岡中央公園 calls, but onward access to Onze is unverified. No automatic trip was inferred from these leads.
* 222 of 343 resorts have a scheduled pair, 216 with exact times. BATCH_23_REMAINING_GAPS lists 121 IDs. Inherited research categories are leads only.

## Hotel stops

SOURCES lists 28 archives with their actual download URLs and checksums. Sources 0 and 25 replace unavailable research links. Keep platform IDs as text. STOP_GEO_17_REVIEW records 460 name, coordinate and active-call checks. Added 336 locations and retained 124 existing entries. Some translated labels use romanization or the local place name.

ROUTE_STOP_MATCH_04_REVIEW records 363 proposed pairs plus 107 separately unverified leads. The first group contributed 144 matches and four rebuilt from active GTFS trips in place of invalid samples. Excluded 177 different endpoints, 15 without a usable same-day pair, 14 subject to the Mineyama override, five duplicates and four with different resort access. The 107 unverified leads remain excluded. Reverse platforms can differ by ID, but both directions must match the displayed stop names. Date counts in the review precede local exceptions.

HOTEL_PAIRS combines 178 prior options with 148 new ones at 22 resorts. Together with existing winter feed alternatives, 46 resorts support these hotel stop choices. Rebuild with the archives named by the numeric feed column as 0.zip, 1.zip etc. Run `python3 tools/build_hotel_gtfs.py ARCHIVES > data/hotel-gtfs.js` from the repository root. The compiler applies service calendars and exceptions, stop sequence, regular pickup and drop-off permissions and local holiday exclusions. The 15,792 new option-days were compared against independently extracted ordered times. All 34,902 compiled option-days were exercised with hotel pins and missed outbound selections.
