# Japan Ski Resorts — Multi-Source Past 72h, 72h Hourly & 7/14-Day Snow Forecast

Trilingual (**English / Japanese / Traditional Chinese**) interactive Japan prefecture snow map, past 72-hour snowfall estimates, **72-hour hourly**, **7-day & 14-day forecast**, and snowpack depth tracker across **343 ski resorts in 29 Japanese prefectures** — powered by **3 independent weather data providers (5 selectable models + official JMA bulletins)**.

**Live Site**: https://jason33254.github.io/snow-forecast/

## Weather Data Sources

1. **Open-Meteo Multi-Model NWP** (elevation-downscaled upper-mountain models):
   - **JMA MSM/GSM** (`jma_seamless`) — Japan Meteorological Agency
   - **ECMWF IFS** (`ecmwf_ifs025`) — European Centre for Medium-Range Weather Forecasts
   - **NOAA GFS** (`gfs_seamless`) — US Global Forecast System
   - **Open-Meteo Best Match** + hourly snow depth & freezing level height
2. **MET Norway Locationforecast 2.0 (Yr.no)** (`api.met.no`) — Independent Norwegian Meteorological Institute precipitation & altitude temperature model
3. **Japan Meteorological Agency Official Public Forecast** (`www.jma.go.jp/bosai/forecast`) — Live official Japanese weather bulletins from 22 local JMA meteorological offices
4. **Multi-Source Consensus (`Consensus 統合`)** — Blended mean across JMA, ECMWF, NOAA GFS, and MET Norway with per-resort model spread comparison

## Coverage — 281 Resorts Across 22 Prefectures

- **Hokkaido 北海道 (74)**: Niseko Tokyu Grand Hirafu, Niseko Hanazono, Niseko Village, Niseko Annupuri, Niseko Moiwa, Rusutsu, Kiroro, Iwanai Resort, Kutchan Asahigaoka, Consadole Niki, Sapporo Teine, Sapporo Kokusai, Sapporo Bankei, Sapporo Moiwa Snow Square, Fu's Snow Area, Takino Snow World, Asarigawa Onsen, Otaru Tenguyama, Snow Cruise Onze, Nakayama Toge, Dynasty, Ishikari Heigen, Eniwa Municipal, Mount Racey, Iwamizawa Haginoyama, Hokkaido Greenland White Park, Bibai Kokusetsu, Katsurazawa Kokusetsu, Kamoidake, Kita-Naganuma, Abira Anpeizan, Karurusu Onsen Sanlaiva, Orofure, Muroran Danpara, Hidaka Kokusai, Furano, Kamui Ski Links, Pippu, Canmore Ski Village, Santa Present Park, Minamifurano, Kamifurano Hinode, Nakafurano Hokusei, Asahidake Ropeway, Daisetsuzan Sounkyo Kurodake, Nayoro Piyashiri, Shibetsu Hinata, Wassamu Higashiyama, Horotachi, Bifuka, Otoifuji, Wakkanai Komadori, Toyotomi Onsen, Hoshino Resorts TOMAMU, Sahoro, Nukabira Gensenkyo, Shintokuyama, Memuro, Makubetsu Akenogaoka, Churui Hakugindai, Lake Akan Utara, Akan Royal Valley, Northern Arc Resort, Kitami Wakamatsu, Abashiri Lake View, Engaru Rock Valley, Mombetsu Oyama, Shari Unabetsu, Hakodate Nanae, Greenpia Onuma, Imakane Pirika, Yakumo Municipal, Usujiri, Shiriuchi Municipal
- **Tohoku 東北 (93 — Aomori, Iwate, Akita, Yamagata, Miyagi, Fukushima)**: Hakkoda Ropeway, Aomori Spring Ski Resort, Owani Onsen, Moya Hills, Mt. Iwaki Hyakuzawa, Soma Romantopia, Oirase Gorge Onsen, Mutsu Kamafuseyama, Shichinohe Municipal, Yogoshiyama, Soyumura 229 Ski Land, APPI Kogen Ski Resort, Hachimantai Resort Panorama, Hachimantai Resort Shimokura, Amihari Onsen Ski Resort, Iwate Kogen Snow Park, Shizukuishi Ski Resort, Geto Kogen Ski Resort, Okunakayama Kogen, Kunimidaira, Namari Onsen, Tayama, Hiraniwa Kogen, Akabane, Yuda Municipal, Shigarai, Matsurube Snow Land, Mt. Moriyoshi Ani Ski Resort, Tazawako Ski Resort, Akita Hachimantai Ski Resort, Jeunesse Kurikoma, Chokai Kogen Yashima, Taiheizan Ski Resort Opas, Kyowa, Odai, Inakawa, Tengamori, Hanawa, Suishozan Family, Takkonomori, Yakushiyama, Gosannen, Gorinzaka, Gassan (Spring/Summer), Zao Onsen, Zao Liza World, Zao Sarukura (Ski-Only), Kurobushi Kogen Jungle Jungle, Tendo Kogen, Hanagasa Kogen, Asahi Shizenkan, Nishikawa Municipal, Yunodai, Green Valley Kamuro, Yamagata Akakura Onsen, Shinjo Municipal, Akiyama, Tengendai Kogen, Yonezawa, Onogawa Onsen, Yokone, Tenoko, Doshojidaira, Kawanishi Komatsu, Mt. Haguro, Yudonosan, Taranokidai, Matsuyama, Miyagi Zao Eboshi, Miyagi Zao Sumikawa, Miyagi Zao Shiroishi, Miyagi Zao Shichikashuku, Spring Valley Sendai Izumi, Izumigatake, Onikobe, Uenono, Hoshino Resorts NEKOMA Mountain, Grandeco, Inawashiro, Inawashiro Minowa, Numajiri, Urabandai, Listel Ski Fantasia, Takatsue, Daikura, Nango, Takahata, Tadami, Oze Hinoemata Onsen, Sannokura, Fairy Land Kaneyama, Adatara Kogen, Nihonmatsu Shiozawa
- **Niigata / Myoko 新潟・妙高 (27)**: Okutadami Maruyama, Myoko Suginohara, Ikenotaira Onsen Alpen Blick, Akakura Kanko Resort (AKAKAN), Akakura Onsen, Seki Onsen, Kyukamura Myoko RunRun, Arai Mountain Resort, Charmant Hiuchi, Kagura, Naeba, GALA Yuzawa, Yuzawa Kogen, Kandatsu, Iwappara, Yuzawa Nakazato, Nakazato Snow Wood, Yuzawa Park, Ipponsugi Snow Park, NASPA Ski Garden, Ishiuchi Maruyama, Maiko, Joetsu Kokusai, Muica, Château Shiozawa, Muikamachi Hakkaisan, Hakkaisanroku
- **Nagano / Hakuba 長野・白馬 (62)**: Hakuba Happo-One, Hakuba Iwatake, ABLE Hakuba Goryu, Hakuba47, Hakuba Sanosaka, Tsugaike Mountain Resort, Hakuba Norikura Onsen, Hakuba Cortina, Kashimayari, Jiigatake, Shiga Kogen (Okushiga Kogen, Yakebitaiyama, Central Area, Kumanoyu, Yokoteyama, Shibutoge), Nozawa Onsen, Togari Onsen, Madarao, Tangram Ski Circus, Kurohime Kogen, Togakushi, Iizuna Resort, Romance no Kamisama, The Kijima Snow Park, Sakae Club, Ryuoo Ski Park, Kitashiga Komaruyama, Yomase Onsen, X-JAM Takai Fuji, Yamaboku, Sugadaira Kogen, Minenohara Kogen, Yunomaru, Takamine Mountain Park, Karuizawa Prince, Saku Ski Garden Parada, Yachiho Kogen, Chateraise Ski Valley Koumi, Chateraise Ski Valley Nobeyama, Takeshi Banshogahara, Pilatus Tateshina, Tateshina Tokyu, Shirakaba Kogen International, Shirakaba 2-in-1, Shirakabako Royal Hill, Ikenotaira Snow Park, Kurumayama Kogen Skypark, Kirigamine, Fujimi Panorama, Fujimi Kogen, Mt. Norikura, Nomugi Toge, Asahi Prime, Ontake, Kiso Fukushima (Ski-Only), Ina Ski Resort, Komagane Kogen, Heavens Sonohara, Jibuzaka Kogen, Hiraya Kogen, Chausuyama Kogen (Aichi–Nagano)
- **Kanto / Hokuriku / Chubu 関東・北陸・中部 (19 — Saitama, Shizuoka, Gunma, Tochigi, Yamanashi, Toyama, Ishikawa, Fukui, Gifu)**: Sayama Indoor Ski Resort, Snow Park Yeti, Kazawa Snow Area, Tambara Ski Park, White Pia Takasu, Wing Hills Shirotori, Snow Wave Park Shiratori Kogen, Tenjindaira, Kawaba, Marunuma Kogen, Kusatsu Onsen, Hunter Mountain Shiobara, Fujiten, Tateyama Sanroku, Hakusan Ichirino, Ski Jam Katsuyama, Takasu Snow Park, Dynaland, Washigatake
- **Kansai / Western Japan 関西・中国 (6 — Shiga, Hyogo, Tottori, Hiroshima)**: Rokko Snow Park, Gransnow Okuibuki, Biwako Valley, Hachi / Hachikita Kogen, Daisen White Resort, Osorakan Snow Park

## Pages build

Run `python3 tools/build_dashboard.py _site` then `cp -r data test snow_data.json japan_prefectures.json _site/` for the same dashboard assets as Pages. Serve that directory with `python3 -m http.server --directory _site`. Keep editing the root sources. The original `index.html` still works without a build.

The first map and quick search use the embedded consensus forecast and opening snapshot. While the dashboard loads, search shows up to ten matches and remembers the selected resort. Full search displays twelve results at a time. Japanese and Chinese text uses device fonts to avoid downloading extra font files. The build bundles the dashboard scripts and styles, stores daily model spread alongside consensus, and defers individual forecasts to a snapshot-specific JSON file. Selecting a resort, comparing resorts, switching models or refreshing requests that file. If it fails, the consensus remains available with a retry button.

## 2D and 3D forecasts by elevation

The **Chubu / Kanto** shortcut groups Niigata, Nagano and the Kanto / Chubu resorts. The prefecture map and Matrix follow the same region. Switching the opening filter preserves the area even if there are no results.

The 2D map library loads when the resort card approaches the viewport or a stay pin is opened. The first resort selection loads the course and camera directories. The Matrix rows and Top 10 card render when their tabs are opened.

Select a resort on the prefecture map or in **Resort map** directly below it. The map starts in **2D trails**. Pan and zoom the 2D map or switch to **3D forecast**. The two views share the selected run, forecast field and time. The resort summary below the map shows the daily total separately from hourly amounts. The timeline links to **Matrix → Elevation forecast** for the same resort and date. In Matrix, choose a resort there or tap its summit / mid / base heights in the list. Tap a forecast date to see that day on the 3D map.

The browser requests [Open-Meteo Best Match](https://open-meteo.com/en/docs) for the summit, midpoint and base in one call. All three use the same coordinates and nearest grid cell. The midpoint is the mean of the base and summit elevations, rounded to metres. These are model estimates. The same forecast can apply at multiple elevations. Sayama Indoor has no comparable elevation range.

Drag the mountain to rotate or tilt it. Pinch or use +/− to zoom. Use the timeline to compare seven daily totals or the next 72 hourly amounts. Hourly snowfall covers the hour ending at the displayed time. Tap a line or choose a segment from the list to see the estimated snowfall, temperature and wind speed along it. Switch off **Trails** to inspect the terrain alone.

The [terrain and route data](data/terrain/README.md) cover 342 outdoor resorts, including 313 with mapped trail segments. Forecasts are interpolated between the three elevations and held constant beyond the base and summit. They cannot identify grooming, ice, local wind effects, trail closures or safe routes.

The table shows daily snowfall, high and low temperatures, weather, peak hourly wind and its time in Japan time. Summit and mid-mountain wind estimates use a separate GFS pressure-level request. The base uses Best Match wind at 10 m above ground. The freezing level is the daily range of the hourly 0°C altitude at the midpoint. The snow line can differ. An alert requires rain or showers without snow at the base and snow without rain or showers at the summit in the same hourly forecast. A dash indicates missing data.

The browser reuses forecasts for up to 30 minutes on the same Japanese calendar day. The elevation forecast is independent of the model selected for the main forecast and rankings. The Matrix shortcut on the 3D timeline shows that model’s daily snowfall at the resort forecast elevation.

## Ski day planning

In **My trips**, choose New trip and tap the first and last ski dates or drag across the calendar. Tap individual dates to add or remove days. Select one or more prefectures and ski areas for the whole trip. You can save a plan before choosing any resorts. Edit the trip to change its scope. Removing a plan or changing its destinations preserves visits already saved.

On a planned day, the calendar suggests up to three currently open or partially open resorts in the selected areas, ranked by your ski preferences and excluding high wind risk. Browse all resorts in those areas to plan beyond the forecast window. The calendar export covers scheduled resort visits only. Dates, areas and visits are kept in this browser unless you export them.

Trips with one destination expand the area resort list automatically. Use Lodging on the calendar to save a hotel for a range of nights. Check-in starts the first night and check-out ends the last one. On a hotel change day the morning route uses the previous stay and the after-ski route uses the new one. Stays are saved separately by date, including rest days. Removing a calendar plan leaves the stays available on their original dates.

Search by hotel name or address, pin the entrance on the map, or paste coordinates. Running a search sends the selected field to Photon (OpenStreetMap). Expanding the map loads Esri tiles for the visible area. Notes are included in exported backups.

Check the branch and entrance before confirming the location. A display name is optional. If a pin has no name, the app uses the address or “My stay”. Renaming a stay preserves its pin. Changing the address or location requires confirmation again. Unconfirmed stays are drafts with no driving links. Once confirmed, you can preview drives for scheduled visits before saving. Opening a route sends the hotel coordinates and the resort's Japanese name and prefecture to Google Maps. Check the route, travel time and winter road closures separately. The dashboard does not verify road access.

### Keeping My Trips across updates

Open **My trips → Backup** to see the local backup time, review versions or recover a previous plan. The app checks IndexedDB before accepting edits. If the read fails or takes more than eight seconds, it warns that the second copy is unavailable and leaves that store untouched for the rest of the page session. Reload to reconnect. A valid empty plan stays empty until you confirm a restore. The browser keeps up to five recent versions and a separate history of up to five itineraries, including trips without a selected resort. Clearing site data can erase both stores.

Open **Trip overview** to jump between trips or review a night without lodging, an unconfirmed hotel, a conflicting rental or flight, or a resort without a usable connection. You can leave the ski destination undecided. Each warning opens the affected date. Checks use entered details and published timetables. Confirm winter conditions and actual service with the operator.

**Backup → Storage diagnostics** shows the site version, storage permission and the last twelve local events. Copy diagnostics to report a problem without sharing your trip. You can request persistent storage where supported. The browser decides whether to grant the request. Diagnostics and local copies can disappear together if site storage is erased.

For recovery after a device change or browser reset, open **Cloud backup and restore**. Use a unique password of at least ten characters and save it in a password manager. Choose **Encrypt trips**. On iPhone, choose **Save to Files or Drive** and select iCloud Drive or a connected file provider. You can also copy the encrypted text into a private synced note. Check the saved file or note on the other device. Safari requires a new share action after changes. On supported desktop browsers you can select a synced folder for automatic encrypted versions during this page session. Each change after a pause creates a separate file. Stop the session or reload to disconnect. Once you have checked the cloud file, choose **I verified this copy in my cloud drive**. The reminder returns when the itinerary changes. This confirmation records the version you checked. The browser cannot verify the provider's sync status.

To recover, enter the same password and select the encrypted text file or paste the encrypted backup. Check the device and backup entries in **Compare trips** before applying changes. Tick a row to use the backup or leave it unticked to keep the local version. Merge selects new entries by default. Restore selects the full backup, including removals. Overlapping nights are grouped, so you can choose a consistent set of stays. Check the resulting counts before confirming. Recheck transit, flight times and reminders after recovery. A lost password cannot be reset. The site uses Web Crypto with AES-256-GCM, random nonces and a password-derived key (PBKDF2-SHA-256, 600,000 iterations). The site does not collect passwords or host backups. Original JSON files and pasted trip codes are still supported and contain unencrypted personal information.

Before leaving coverage, load the published site online and wait for **Trips and timetables ready offline** in My Trips. Reopen the same address in the same browser profile. The offline cache contains the public dashboard and its two versioned assets. Saved stays, rental details and built-in schedules remain available if browser storage is retained. Reconnect and reload for current weather, maps, searches and operational changes. Push notifications are optional.

For an offline recovery test with Playwright installed, build the site and run `node tests/browser-plan-recovery.cjs webkit chromium _site`. It simulates delayed reads, a blank primary, repeated edits, native file handoff and a clean receiving browser. Use `node tests/browser-offline-trips.cjs chromium _site` or the `webkit` equivalent to test the service worker on a loopback server with the connection cut. File-provider sync and the iOS share sheet require separate device checks.

### Airport transfers

Open a day in **My Trips** and expand **Flights & airport transfers** under public transport. Flight times are local to Japan and shared with driving. Enter only the flight on that day. Airport travel uses separate transit buffers (90 minutes after landing and 180 before departure by default). For manual transfers, include walking, waiting and connections to or from the hotel.

For a confirmed Sahoro Resort Hotel stay, the planner checks the [2026–27 New Chitose express](https://sahoro-resort.com/access/bus_chitose) on check-in and checkout days. Select the domestic terminal or a manual transfer if the international terminal does not apply. The suggested bus must meet both your buffer and the operator’s minimum. Guests must reserve by phone at least ten days ahead. A match does not confirm a booking. Enter a one-way hotel–slope allowance including waiting and luggage for a ski time estimate. The hotel shuttle frequency alone cannot confirm a departure.

Driving uses road times, the winter margin and the earlier of the rental deadline and the flight limit. Check the selected endpoint and include the rental office transfer in your airport buffer. All calculations are for the same calendar day.

### Find a place from a screenshot

In Lodging, select **Find in screenshot** and choose a PNG, JPEG or WebP (up to 20 MB). A crop of the name or address works best. Choose a suggestion, correct any misread characters and press **Find place**. Trip-area matches appear first. Dates stay as selected in the calendar. Selecting another suggestion clears the old pin and requires confirmation again.

The first scan loads about 10 MB of Tesseract.js and Japanese, Traditional Chinese and English recognition data from this site. Images and raw OCR text are processed locally and are not stored by the app. The selected text can be saved in the form. Check it before searching, as recognition and contact-detail filtering can make mistakes. **Drop a pin** works independently for any location in Japan, including homes and landmarks.

For local screenshot recognition run `npm ci --prefix tools/place-scan --ignore-scripts` followed by `node tools/place-scan/build.mjs`. Pages builds these static assets automatically. The generated files in `data/place-ocr/` are ignored by Git.

### Google Maps lodging links

Paste a single place link and select **Locate**. Explicit pin coordinates work directly in the browser. A camera centre, directions link or ambiguous result cannot confirm a location. Check the marker before saving. Check-out on the final ski day needs no further lodging.

Mobile short links and numeric Google place identifiers require a resolver because GitHub Pages serves static files. On request, the browser sends only the short code and host or numeric place identifier to the resolver. The resolver queries fixed Google Maps endpoints and does not store requests. Google's embedded place format can change. Missing or mismatched results leave the pin unconfirmed and manual entry available.

For local testing, run `python3 -m http.server 3100 --bind 127.0.0.1` and `node server/local.mjs` (Node 22+), then visit `http://127.0.0.1:3100/`. Use `node --test tests/*.test.cjs` for offline checks.

The Pages build for `jason33254/snow-forecast` uses the site's Cloudflare Worker by default. Set the GitHub Actions repository variable `MAPS_RESOLVER_URL` to override the endpoint. Forks have no default resolver and still support direct coordinate links, hotel and address lookup, and manual pins.

To host a separate resolver, set `SITE_ORIGIN` in `server/wrangler.toml` to the site's origin without a trailing slash. Deploy from `server/` with `npx wrangler deploy` and set `MAPS_RESOLVER_URL` to the resulting HTTPS endpoint ending in `/maps-place` before the next Pages build. Configure request limits with the host before public use.

The **home dashboard** reads trips and favourites stored in this browser. Upcoming trips appear above search and filters. While exploring another resort, use **Back to trip** on either map to restore the selected visit and its forecast time. The settings button at the top right contains the forecast model, units, theme and live refresh. It starts with your next trip by Japan date, including any closures hidden by the map filter. A current opening report cannot guarantee lift operations on your trip date. The map follows the first upcoming visit when its resort passes the active filter. Today and tomorrow default to confirmed open resorts, including partial openings. A trip starting later defaults to all resorts so current closures don't hide a future destination. A manual filter choice takes priority during the session. With no assigned resort, the map starts without a selection. Tap a resort name in **My trips** or **Highlights** to focus its prefecture, resort and date together. Explicitly opening a filtered resort switches to **Show all resorts**.

With an upcoming trip, **Highlights** shows each stop on its own ski date. The first trip is selected by default. The trip arrows switch the overview to the selected trip. Calendar trips keep their rest days, while independent visits on consecutive dates are grouped together. For days without an assigned resort, only picks from the selected areas are shown. When trip snowfall is unavailable, dated reference totals compare the resort with the mean for its prefecture, or the selected areas for an unassigned day. Only resorts with complete data for the displayed period count toward each mean.

With no upcoming trips, the map comes first with a shortcut to add a ski day. Below the map, the dashboard shows up to three favourites for today, switching to tomorrow from 16:00 JST by default. Confirmed open and partially open resorts come first. The ski score uses consensus snowfall and the preferences saved in My trips. Displayed snowfall follows the selected forecast model. Opening the dashboard leaves the resort selection unchanged.

For a trip in forecast range, the home map opens on the ski date. When 09:00 JST falls in the next 72 hourly frames, the map and trip summary use the site's stored hourly Best Match snapshot. After 09:00 on the ski date, the map starts at the next full hour on that date. The summary shows overnight snow, wind at the target hour and morning versus afternoon snow. Missing hours give a dash. If hourly data is unavailable, the daily forecast stays visible. Dates outside the forecast retain the seven-day overview. A manual timeline selection survives weather updates until you tap a planned resort or reload the page.

Nearby alternatives prioritise the same prefecture within your chosen radius (50 km by default). Other prefectures must share a land border and are capped at 30 km or your radius, whichever is smaller. Suggested date swaps use the same distance limits. Hokkaido and Honshu are always separate. Distances are straight-line estimates. Check driving times and winter road closures before travelling.

Use **Full** in the resort map for a viewport layout with persistent playback controls. Browsers that support native fullscreen can also hide browser chrome. Choose Snow, Temp or Wind for the terrain colours. Daily temperature uses the high. Daily wind uses simultaneous winds at the midpoint peak hour, with summit then base as fallbacks. Trail colours use OpenSkiMap difficulty where available. Green indicates easy, red intermediate, black advanced and white other or unknown. Yellow marks the selected segment.

The two map timelines follow each other for shared Japan-time timestamps. Selecting a day in Matrix opens that day on the maps. A new 3D selection defaults to 72 hours unless a date or hour is already selected. The region map's daily forecast may use a different model from the elevation panel.

- **Overnight** covers 16:00 on the preceding day through 08:00. Morning covers 08:00–12:00 and afternoon 12:00–16:00. Precipitation uses the hour-ending timestamp, so overnight sums 17:00 through 08:00 inclusive. A missing hour gives a dash. Daily totals come directly from the provider. After 16:00 the hourly 3D planning card looks ahead to the next ski day.
- **Top 10** overnight mode uses complete upcoming mornings from the stored hourly snapshot at each resort’s forecast elevation. The three-height view requests Best Match with one past day to cover the first night. Elapsed hours are model values. Matrix's period buttons change snowfall only.
- **Suggested ski window** compares future three-hour periods starting on the hour from 08:00 to 13:00 JST. Exclusions include winds ≥50 km/h, rain, hourly snow ≥3 cm, temperatures ≤−25°C, freezing rain, thunderstorms and known mid-mountain visibility below 500 m. The heuristic favours lighter winds, moderate temperatures, lighter snowfall and better visibility. Missing visibility is flagged and penalised. Missing core weather data, a closure or suspended operation can suppress the suggestion. This does not predict opening hours, safety or actual lift service.
- **Snow estimates** refer to the selected hour or 09:00 for daily views. Snowfall at or below −5°C can indicate powder and at or above 0°C can indicate wet snow. Rain or temperatures above freezing in the previous six hours followed by freezing conditions without fresh precipitation can indicate refreezing. Check actual surface conditions locally.

Run the calculation tests with `node --test tests/*.test.cjs`.

## Windy map playback

Select **Hourly · 72h** below the map to step through the next 72 hourly forecasts in Japan time. The first frame ends at the next full hour. For example, 14:00 JST shows the snowfall from 13:00 to 14:00. Accumulation sums the hourly snowfall from the start of this window. Depth shows the modeled snow depth at each timestamp.

Hourly playback uses Open-Meteo Best Match at each resort’s forecast elevation regardless of the daily model selection. Wind lines interpolate the 10 m wind vectors between nearby resorts. The map loads `data/windy_hourly.json` on demand and advances the window on the hour. The scheduled refresh stores five days of hourly data to allow for delays. If a complete 72-hour window is unavailable, daily playback remains available.

## Automated Updates

GitHub Actions (`.github/workflows/pages-and-refresh.yml`) targets the **06:00 and 18:00 JST** forecast windows. Checks run at 06:05, 06:41, 07:17, 08:17 and 10:17 JST and again 12 hours later. GitHub may delay or skip scheduled runs. Each check reads the latest branch snapshots when it starts, so a delayed run can recover a missed window without repeating a completed forecast.

A full refresh updates snowfall, hourly weather, lift wind profiles and operating reports. Checks can retry stale wind profiles or reports independently. When the snapshots are current, the production workflow compares the published `revision.txt` with the checked-out commit and retries a missed Pages deployment if needed. A push builds and tests the checked-in data. A manual workflow dispatch forces a full refresh.

In November–May (UTC months), operating reports also have checks at 00:17, 07:17, 08:17, 09:17, 10:17, 12:17, 14:17 and 16:17 JST. Visible pages check for new reports every 15 minutes and on resume when overdue. Reports expire after 24 hours. These are published snapshots and cannot guarantee live lift operations.

### Review winter transport batches

Run `node tools/import-transport.cjs WINTER_TRANSPORT.json` for a read-only JSON report.
The importer reads a JSON array, `routes`, or `phase1_new_42_resorts`. It excludes the baseline inventory.
Each new resort needs a single direct stop pair and a single timetable with these fields:

- `resort_id`, `applicable_season` ("2026-2027"), `is_prior_season` (false), `last_verified_date`, `official_source_url`, `fare_reservation_eligibility`.
- `operating_dates` with start and end, plus `service_dates` listing actual operating days in ascending YYYY-MM-DD order. Unlisted dates have no recommendation.
- `stops.origin`, `stops.destination`, `outbound_trips`, `return_trips` (arrays of "HH:MM-HH:MM" JST pairs), `last_bus_return` (departure HH:MM) and boolean `approximate_arrivals`.

Compare the operator notice, stops and timetable before applying. Validation does not establish that a source is current. Multiple calendars, transfers, stop coordinates, disputed services and replacements for existing routes need separate review. After checking the selected records, run `node tools/import-transport.cjs WINTER_TRANSPORT.json --apply-reviewed RESORT_ID` with one or more IDs. This rewrites the local generated module only if every selected record passes. Run the test suite and build before publication.
