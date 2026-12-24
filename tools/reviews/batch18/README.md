# Winter 2026–27 · Batch 18 and STOP GEO 12

Reviewed against 834f481. The route review covers all 46 proposed pairs. Only 18 qualify for dated routing (1,920 resort service dates). Four more have new reference information. The gaps file lists all 134 resorts without a same-day pair, including those with reference boards. Its source links are research leads.

Run `node tools/transport-coverage.cjs` to count distinct resorts with at least one same-day pair over the season. Coverage rose from 191 to 209 of 343, including 203 with non-approximate pairs. A bus stop time does not guarantee ski area opening, a walkable connection, reservation availability or actual operation. Date sets are limited to the winter review window and can omit uncertain services.

Supplementary evidence

- [Kitami GTFS](https://drive.google.com/file/d/13MQ00Oq6pJgHpB2jz5nG1iay0fEyXpAj/view)
- [Kuju reservation timetable](https://www.kujyuski.co.jp/assets/kujyuski-service/img/facility/access/facilityPoster.jpg)
- Opening notices for [Takahata](https://www.takahata-ski.net/), [Kijimadaira](https://kijimadaira-ski.com/) and [Ushidake](https://ushidake.com/ski/)

STOP GEO 12 adds 175 stop records from 36 feeds to the 273 existing records in tools/winter-stop-labels.json. Checks included operator, stop ID, Japanese name, coordinates and a stop_times entry. This catalogue does not automatically assign boarding points to routes.
