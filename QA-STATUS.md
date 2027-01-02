# Snow Forecast QA review

This checklist covers QA-001 through QA-126. The original master list ends at QA-052. Inclusion here does not establish that a finding is closed. Evidence below is scoped to the named check. Browser checks use a local Pages build, a touch viewport and blocked external services. No production user records or real push subscriptions are used.

## Reproduction

Install dependencies with the same npm ci commands as the Pages workflow. Run the following from the repository root.

```sh
node --test tests/*.test.cjs server/push/worker.test.mjs
python3 -m unittest discover -s tests
python3 tools/build_dashboard.py _site
```

The optional browser suite needs Playwright with installed browsers and Leaflet 1.9.4 resolvable by Node. Set LEAFLET_DIST to a local Leaflet dist directory or CHROMIUM_PATH to a custom Chromium executable if necessary.

```sh
node tests/browser-smoke.cjs chromium _site
node tests/browser-smoke.cjs firefox _site
node tests/browser-smoke.cjs webkit _site
```

## Map review, round 1

Build the site and install the browser dependencies as above. These local checks
use synthetic forecasts and lift reports, and the actual bundled terrain and
winter images.

```sh
for engine in chromium firefox webkit
do
  node tests/browser-lift-map.cjs "$engine" _site || exit 1
  node tests/browser-map-grid.cjs "$engine" _site || exit 1
  node tests/browser-map-journey.cjs "$engine" _site || exit 1
done
```

| Cases | Coverage and limits |
|---|---|
| MAP-001, 002 | Check six area markers and named directions, Aichi search, and cross-border trips. Pins derived from trail bounds do not establish entrances. |
| MAP-003, 004 | Replay overnight and last-boarding conflicts. An operating report alone cannot confirm boarding after the cutoff. |
| MAP-005–007 | Check Akita's pair chair, the Hanazono mid-station exit and Kunimidaira's two scheduled lifts. Kunimidaira geometry and live status remain unconfirmed. |
| MAP-008–012 | Exercise three languages across 343 catalogue entries, mixed editions, older maps, unavailable previews and manual alternatives. Selection tests do not check external hosting. |
| MAP-013 | Require confirmation for spelling suggestions and a choice of building at shared addresses. |
| MAP-014, 015 | Test nine screen sizes, three languages and three modes. Back and Forward keep the map selection. Reload, invalid IDs and retired imagery cannot opt into new photos. Physical phone testing is separate. |
| MAP-016 | Check source dates, grid alignment and JPEGs. Review replacement scenes with and without route overlays. Winter imagery is historical. |

## Issue checklist

| ID | Finding and verification |
|---|---|
| QA-001 | Transport and bus reminder tests cover separate morning and evening stays, including checkout without a new hotel. |
| QA-002 | Live refresh test matches MET Norway by calendar date across midnight. |
| QA-003 | Pages workflow runs Node, Worker and Python tests before upload. Deploy depends on the build job. |
| QA-004 | Kanronomori regression test keeps the later departure for equal arrival times and skips departed transfers. |
| QA-005 | Transport test retains outbound details after advancing the return. |
| QA-006 | Snapshot and live refresh tests distinguish missing freezing levels from zero. |
| QA-007 | Forecast tests exercise incomplete model windows, including unavailable totals and genuine zero. |
| QA-008 | Python and leaderboard tests cover the previous 16:00 JST start. Checked the stored hourly series begins on the preceding evening. |
| QA-009 | Hour-ending intervals, fractional totals and cache expiry tested. Hourly consensus note identifies three models. |
| QA-010 | Source switching and refresh invalidate Windy. Hourly tray identifies Best Match. |
| QA-011 | Weather icon tests cover precipitation and hazardous WMO codes. |
| QA-012 | JST batch window, historical MET gaps and nullable temperatures covered by Python and live refresh tests. |
| QA-013 | Clock skew, 365-day horizon, 150-event cap, localized labels and calendar escaping tested. Physical push delivery remains a device check. |
| QA-014 | Maps parser tests cover country domains and mobile share text. |
| QA-015 | Browser smoke checks overview overflow down to 320 px. Region controls allow wrapping. |
| QA-016 | Inspected responsive form sizing. Browser smoke covers planner overflow at 768 and 1366 px. |
| QA-017 | Inspected viewport fit, safe-area padding and 16 px coarse input styles. Native iOS zoom still requires device confirmation. |
| QA-018 | Preferences tests check corrupt records are backed up before recovery and saving still works. |
| QA-019 | Cache tests cover mesh and sheet reuse, retry and eviction. Reviewed reusable rendering buffers. No production heap benchmark claimed. |
| QA-020 | Ranking tests use complete windows consistent with Matrix. Elevation explanation explicitly limits terrain interpretation. |
| QA-021 | Reviewed persisted unit and model preferences and restore path. |
| QA-022 | Checked 44 px Leaflet controls and coarse touch rules including landscape. Dense grid cells are exempt to avoid overflow. |
| QA-023 | Reviewed footer, live refresh and language fallback. Browser suite exercises all three locales. |
| QA-024 | Tested rounding before temperature signs. Mountain thresholds now show 19 and 31 mph. Elevation and ski notes convert temperatures. |
| QA-025 | Browser suite checks different light and dark Leaflet colors. Reviewed themed alerts and popup styles. |
| QA-026 | Reviewed active-view rendering and observer cleanup in the dashboard. |
| QA-027 | Walking links use numeric coordinates. Iroha uses an approximate hotel location. |
| QA-028 | Preferences and reminder tests cover malformed data, date swaps, stale routes and offline reminder migration. |
| QA-029 | Tests distinguish revoked or missing subscriptions from transient failures. |
| QA-030 | Reviewed standalone detection and cancellable request timeouts. Real iOS notification permissions remain a device check. |
| QA-031 | Reviewed journey overlap guard, deduplication and trip overview scope. Verified conflict warning in the planner. |
| QA-032 | OCR candidate filter and streamed Maps request tests pass. The independent Cloudflare Maps Worker requires a separate release. |
| QA-033 | Reviewed forecast date guards. Verified reminder details stay expanded during transit time edits. |
| QA-034 | New Year fixture checks hourly interpolation, proportional splitting at JST midnight and missing data. Chart zones follow available JMA and MET days. |
| QA-035 | Trip cards use the same consensus as scoring. Missing snow stays unavailable. |
| QA-036 | Both powder thresholds use −5 °C. Display clamps below-sea-level freezing heights. Tests restrict valley fallback to an available model surface vector and UI identifies it. |
| QA-037 | Build tests cover deferred and minified assets. Reviewed Safari CSS and Pages staging exclusions. |
| QA-038 | Zero and threshold formatting tested for imperial units. |
| QA-039 | Browser checks cover unit aria-pressed and Matrix placeholder width. |
| QA-040 | Inspected transport-neutral location confirmation text. |
| QA-041 | Lodging tests cover adjacent independent ski days and the night before the first ski day. |
| QA-042 | United A and B offsets and guest shuttle ID tested against the 2026/27 timetable amended November 28. Return lookup guards empty trips. |
| QA-043 | Reviewed reminder refresh on locale switch and missing-resort guard in updateHearts. |
| QA-044 | Browser test checks 14-day depth against each resort. Unit tests cover window changes and wind chill. Both daily strips compare against the JST date. |
| QA-045 | Pipeline description references the resort list directly to prevent stale counts. |
| QA-046 | Bus reminder tests cover fixed stops on check-in and hotel change days. |
| QA-047 | Forecast tests check cumulative scaling within available model days. |
| QA-048 | Trail tests verify language precedence, unidentified names and route codes. |
| QA-049 | Reviewed Japanese refresh, retry strings and localized Niseko stops. |
| QA-050 | Blocked tiles and rejected clipboard writes trigger visible fallbacks in browser tests. |
| QA-051 | Reviewed separate mobile navigation row and scrolling app container. Checked narrow layouts in browser tests. |
| QA-052 | Browser tests measure calendar and planner overflow. Reviewed grid exceptions for calendar, timeline and mountain buttons. |

## Outstanding verification

- QA-013, QA-017, QA-030 and QA-065–067 need native-device checks for notification permissions and delivery, input zoom, translated panels and floating controls.
- QA-056–060 and QA-095 still need visual checks of translations, exported artwork, imperial labels and contrast outside the sampled controls.
- QA-089–094 cover specific map regressions. The local grid tests language selection against the directory. They cannot verify what an external PDF or image currently shows. The 2026-12-27 directory records direct maps for 254 of 343 resorts, with 45 confirmed for 2026–27. A missing direct map can still have a link to an official page.

## Operational checks

- The updated MET calculation runs on the next data refresh. Existing forecast snapshots retain their original values.
- Browser engines cannot establish delivery to a real phone. Check an installed iOS home-screen app with permission granted and verify a test notification opens its intended day.
- The Maps resolver and reminder Worker are separate deployments from Pages. Test the deployed resolver with a shared Maps place link after updating it.
- Iroha uses the [hotel's published pin](https://goo.gl/maps/ud1ho) for proximity. Confirm the boarding point on site and consult the [official winter timetable](https://www.niseko.ne.jp/en/niseko/getting-to-niseko3/#shuttle). Scheduled times do not account for delays.

## Extended regression coverage

Run the following after the build, using the browser dependencies above.

```sh
for engine in chromium firefox webkit
do
  node tests/browser-contrast.cjs "$engine" _site || exit 1
  node tests/browser-smoke.cjs "$engine" _site || exit 1
  node tests/browser-itineraries.cjs "$engine" _site || exit 1
  node tests/browser-mobile-planner.cjs "$engine" _site || exit 1
  node tests/browser-map-grid.cjs "$engine" _site || exit 1
done
```

The itineraries use synthetic local records and a fixed JST clock. They check flexible planning, selection, deadlines and a delayed forecast across January in Iwate and February at Sahoro. The home decision card tests also simulate current-day operation and suspension, a backup resort without changing the saved visit, tomorrow’s boarding and leave-by times, and failed refreshes. The map grid checks the local directory in three languages and four viewport sizes. It does not fetch third-party files or establish their current contents.

| Issue | Regression evidence and limits |
|---|---|
| QA-053–055 | Review localized refresh text and pipeline documentation in source. Browser smoke checks trail theme changes. |
| QA-056–060 | Poster peak tests, theme contrast and narrow layout smoke checks. Review imperial freezing labels, JMA wording and exported artwork visually. |
| QA-061–062 | Intentional winner artwork without the national watermark. The ranking code in index.html uses Fuji for cross-region ties and zero snowfall. |
| QA-063–064 | Daily picks and lodging search tests cover localization and punctuation. |
| QA-065–067 | Browser smoke checks weather, layers and theme reversal. Check translated panels and floating search overlap on native devices. |
| QA-068–071 | Browser smoke and drive plan tests cover flight persistence, transit review, short rentals and mode changes. |
| QA-072–074 | Location search and browser smoke cover hotel identity, address and future lodging navigation. |
| QA-075–079 | Transport, timeline and reminder tests cover holiday service, boarding direction, transfer feasibility, Niki and date limits. |
| QA-080–082 | Lift wind, forecast and ski window tests cover risk freshness, expired forecasts and summit visibility. |
| QA-083–086 | Forecast and live refresh tests cover incomplete MET days, null observations, missing gusts and negative snow. |
| QA-087–088 | Lift observation and wind tests cover timestamp selection and displayed risk thresholds. |
| QA-089–094 | Course map tests and browser smoke cover Cortina, Oze, Katashina, Tsugaike, Zao and Nayoro. Keep expired editions accessible with a season warning. |
| QA-095 | browser-contrast samples the play control, active and inactive region labels and counts, snow legend, depth gain and history against a 4.5:1 threshold in both themes. Browser smoke also checks compare, settings and favourites. This sample does not establish full WCAG compliance. |
| QA-096 | Region controls use a labelled group and pressed buttons. browser-map-grid checks for one selected button. |
| QA-097 | Footer links have a persistent underline and a focus outline. |
| QA-098 | Browser smoke compares the accessible name prefix with the visible weekday and date across the 21-day strip. |

Browser smoke also reloads the selected unit and ECMWF source, checks the Traditional Chinese imperial freezing label and Japanese loading text, and forces zero and tied snowfall in both rankings. The itinerary suite switches one rental day to transit, removes the rental and checks the saved visit’s original transport mode.

The later lift and itinerary findings overlap Round 4 numbering. Track them separately by test name in audit-lift-wind, trip-decisions and trip-outlook. These cover negated causes, pending restarts, explicit reservation waivers, remaining restrictions, delayed snapshots and morning precedence.

## Supplementary regression checks for the 26 open review items

Use the same snapshot for the build and snow_data.json. Install Noto Sans CJK for the synthetic calendar. Serve the build on loopback so the Firefox OCR worker can load its own language files.

```sh
python3 tools/build_dashboard.py _site
node tools/trip-outlook.cjs _site/data/trip-outlook.json
python3 -m http.server 8876 --bind 127.0.0.1 --directory _site &
server=$!
trap 'kill "$server"' EXIT
for engine in chromium firefox webkit; do
  QA_LOCAL_URL=http://127.0.0.1:8876 node tests/browser-regression.cjs "$engine" _site || exit 1
done
```

The 2026-12-28 local review closed 18 items within their tested scope. QA-013, 017, 022, 026, 027, 030, 032 and 060 remain partially verified. The browser suite exercises simulated wind updates, missing values, stale forecasts, ranking artwork, touch controls, lodging OCR and mocked push requests. Real iOS delivery, device layout, the original phone screenshot, winter access at Iroha, long-session resource use and footer overlap across scroll positions remain open. Pipeline counts and the previous deployment were checked separately.

## Cloud follow-up for QA-026 and QA-060

Use the build and browser dependencies above. Run the two checks separately.

```sh
for engine in chromium firefox webkit; do
  node tests/browser-endurance.cjs "$engine" _site || exit 1
done
STRESS=1 node tests/browser-endurance.cjs chromium _site
```

- QA-060 reproduced at 1366 × 768 in all three languages and engines. The floating search control overlapped the resort count while scrolling. Reserving inline space in the desktop footer passed eight viewport sizes, three languages and eight scroll positions per engine. The 320 px check also measures Compare padding.
- QA-026 used a warm-up sample at cycle 10 and a final sample at cycle 60 in Chromium. After forced collection the JS heap rose from 13,366,224 to 13,696,700 bytes (+2.47%). DOM nodes stayed at 51,828, event listeners at 1,279 and observer targets at four. The trail observer disconnected after map initialization. This bounded test excludes native and GPU memory and cannot rule out slower leaks.
- Six partial items remain. QA-013, 017, 022, 030 and 032 need device or original capture evidence. QA-027 requires an on-site check at Iroha.

## Safari trip persistence

The Pages build continues to read and write japan-snow-plans-v1. Opening an existing plan seeds device-local version history and a separate IndexedDB copy. Importing a file or restoring a prior version requires confirmation. Clearing website data can remove both stores. Export a private JSON copy to Files for independent recovery. The file contains lodging and notes, and excludes notification subscriptions.

Run the optional test with two build directories to exercise an upgrade on one origin. With one directory it tests reloads on the same build.

```sh
for engine in webkit chromium firefox; do
  node tests/browser-backup.cjs "$engine" previous-site _site || exit 1
done
```

The 74ce434 upgrade test used January Iwate and February Sahoro fixtures. It exercised missing and malformed primary data, deliberate removal, five-version retention, confirmation and rejection of file imports, localStorage loss with IndexedDB intact, simulated quota errors, page restoration and recovery of surviving rows from legacy quarantine. WebKit in Cloud does not reproduce iOS storage eviction policies. The original phone issue has no confirmed root cause.

## Round 5, phase 1

| ID | Regression coverage |
|---|---|
| QA-099 | Compare the primary, local version history and IndexedDB after a failed history write and missing primary. Exercise seven favourite edits, reload, review and explicit release of protected copies. A valid primary remains authoritative. |
| QA-100 | Test 275 reports falling to one, recovery, explicit filter choices and a complete list of closures. Keep the last nationwide timestamp and publish sparse observations separately. Show all by default if coverage falls below a quarter of the catalogue or half of the previous 48-hour baseline, or when a partial list has no confirmed openings. |
| QA-101 | Compare exported canvas warnings and visible national and regional ranking rows in three languages and both unit systems. |
| QA-102 | Check coordinates, elevation, dates, reporting units and usable model data before replacing a forecast. Keep genuine zeroes. |
| QA-103 | Negative hourly snowfall is missing. An incomplete day has no total. Subzero temperatures remain valid. |
| QA-104 | Include the next midnight in the preceding day's gust and precipitation intervals. Keep instantaneous winds and freezing levels on their own timestamps. |
| QA-105 | A running code with an explicit suspension notice produces a conflict warning and no moving vehicle. |
| QA-106 | Check that all resort IDs have a JMA area and that Sahoro, Niseko and Furano get different bulletins. |
| QA-107 | Use the JMA validity dates in Japan time and hide expired or ambiguous text. |
| QA-108 | The 17:15 Sahoro departure with a manual 155-minute return, 180-minute flight allowance and 30-minute road margin retains CTS and an 11:10 leave time after reload. |
| QA-109 | Resetting driving settings preserves flights, transit route and transfer allowances. |
| QA-110 | Trips without wind forecasts show unknown risk. Count covered days when a forecast is incomplete. |
| QA-111 | Fresh official suspension notices remain visible when opening or weather data is unavailable. |

After building the site, run the following with Playwright installed. Use a separate build of the previous revision for the upgrade check.

```sh
for engine in chromium webkit firefox; do
  node tests/browser-backup.cjs "$engine" previous-site _site || exit 1
  for check in airport itineraries opening-ranking lift-map; do
    node "tests/browser-$check.cjs" "$engine" _site || exit 1
  done
done
```

Storage faults, lift conflicts and abrupt coverage drops are simulated in isolated test contexts. Physical iPhone Safari storage eviction and the original incident remain unverified.

## Round 5, phase 2

| ID | Regression coverage |
|---|---|
| QA-112 | A fresh legacy ID list marks the same resort as listed in search, filtering and ranking. Unknown IDs, contradictory statuses, missing reports and partial openings have separate checks. Membership alone does not establish how much terrain is open. |
| QA-113 | Switch to 3D during a delayed request. Fail the elevation request, retry, fail the terrain image, then retry successfully. The panel releases its temporary height after each outcome. |
| QA-114 | Delay the dashboard bundle and compare coordinates and hit targets for search, all resorts and seven days across empty, assigned and undecided trips. A recovery notice for damaged data can still take priority. |
| QA-115 | Simulate doubled text at 320, 360, 375 and 393 px in three languages and both themes. Check the settings button, labels, search field and navigation for clipping. |
| QA-116 | Check localized names for display units, prefecture zoom and navigation. Toggle the theme twice per language and compare the action text, accessible name and tooltip. |
| QA-117 | Show the model snow depth date and 00:00 JST baseline separately from the maximum for the displayed forecast window. |
| QA-118 | Label the previous three complete Japanese calendar days as estimates, including a year boundary. |
| QA-119 | Exercise missing, zero and positive forecasts. A 14-day peak must refer to an actual positive value. |
| QA-120 | Distinguish an empty filtered area from missing model coverage, unavailable depth, missing overnight data and expired forecasts. |
| QA-121 | Fit both trails and the selected resort marker on nine affected maps at 320 and 430 px. Check edges, weather overlay and controls. |
| QA-122 | Oirase uses the current Japanese JPG on the official site. Its season remains unverified. Test preview fallback for HTTP 404 and HTML returned with HTTP 200. |
| QA-123 | Select each of eight unnamed chairs at four resorts. Check line range and station units after language and unit changes, preserving the selected way ID. |
| QA-124 | Preview the Obihiro–Tomamu stops, both directions, conditional reservation terms and unconfirmed hotel transfer before saving. Check a date without service, driving, the Iwate Kogen deadline and a no-booking route. |
| QA-125 | Keep the prefecture selector short and display prefecture and resort counts separately. Check 30/343, 1/1 and 0/0. |
| QA-126 | Trigger language changes while the trips and favourites dialogs are open. Check each accessible dialog name and month navigation in all three languages. |

Run the unit suites as above. The browser checks use the local Pages build and the Leaflet fixture described in Reproduction.

```sh
for engine in chromium webkit firefox; do
  for check in mobile-header review opening-ranking map-journey itineraries airport; do
    node "tests/browser-$check.cjs" "$engine" _site || exit 1
  done
done
```

These checks simulate touch input, text enlargement and network failures. Real iPhone Safari toolbar movement, system text scaling and VoiceOver require separate device tests.
