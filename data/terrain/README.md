# Mountain terrain and ski runs

The original snapshot was prepared on 2026-12-15. In the December 2026 lift update, 21 terrain squares were expanded to include lift terminals. Their existing ski tracks were reprojected into the new bounds. The website loads the route index and one terrain sheet when a resort's 3D forecast opens. The normal weather refresh leaves these files in place.

## Terrain

The 18 PNG sheets contain processed [Geospatial Information Authority of Japan elevation tiles](https://maps.gsi.go.jp/development/ichiran.html#dem) (出典：国土地理院「標高タイル」を加工して作成). The source URL is `https://cyberjapandata.gsi.go.jp/xyz/dem_png/{z}/{x}/{y}.png`. See [GSI terms](https://www.gsi.go.jp/kikakuchousei/kikakuchousei40182.html).

Before any lift extensions, each square covers the ski run bounding box with 28% extra width, or an area centered on the resort if no runs were matched. The minimum width is 1,050 m with lines and 2,000 m without. Coordinates in [coverage.csv](coverage.csv) are fractional XYZ tile coordinates for the northwest corner and width at the indicated zoom. North is up in the grid. The source heights are bilinearly sampled at 161 × 161 grid points including both edges, with missing pixels filled from the closest valid pixel. Heights are rounded to metres. The viewer exaggerates vertical relief.

For slot `s`, read sheet `floor(s / 20).png`, column `s % 5`, row `floor(s / 5) % 4`, starting at zero. Each pixel stores `height_m = 256 * red + green - 1000`. Avoid lossy compression, color correction or image resizing.

## Optional winter imagery

Resort maps start on terrain. At a resort listed in [winter.js](../winter.js),
Winter view replaces Aerial and the separate Esri satellite option. A tap
fetches a single JPEG from this site. Leaflet places it between the terrain
and pistes, leaving surrounding terrain visible beyond the coverage square.
The 3D and lift views sample the same image. Leaving that resort releases
the image and its texture. Failed requests return to the regular base.

Contains modified Copernicus Sentinel data 2018, 2023, 2024, 2025 and 2026.
Each entry records its Sentinel-2 L2A scene ID. The credit links to that
scene in [Earth Search](https://earth-search.aws.element84.com/v1/collections/sentinel-2-l2a).
See the [Copernicus legal notice](https://sentinels.copernicus.eu/documents/247904/690755/Sentinel_Data_Legal_Notice).
The acquisition date identifies historical snow cover. Forecasts, piste
geometry and lift reports use their own sources and timestamps.

Sayama is an indoor venue. Its 2 km square in `coverage.csv` places a
January 2018 exterior view on the 2D map. The roof hides the slope.
There is no corresponding elevation mesh, ski track or 3D forecast.

The images in `winter/` use the visible B04, B03, B02 bands at roughly
10 metres per pixel. Select by local scene classification (SCL) and inspect
the runs visually. Cloud cover across the entire satellite tile can be very
different from the ski area. Use the exact fractional square from
[coverage.csv](coverage.csv) in EPSG:3857 for both the DEM and imagery.
Reproject each band with cubic resampling, combine the three bands in RGB
order and apply one display stretch to all channels. Preserve a single
acquisition per resort. Update the scene ID and dated JPEG together and
recheck alignment after changing any terrain bounds.

The [winter scene review](../../tools/reviews/winter-scenes.csv) pairs each
crop with its acquisition date in Japan and local classification totals.
Sample the scene's SCL band with nearest-neighbour resampling on the same
square at roughly 20 m per cell. The percentages cover the entire square,
including woods, buildings and terrain outside the ski runs. Snow/ice is
class 11. The obstruction column combines cloud shadows, clouds and cirrus
(3, 8, 9, 10) with missing or defective cells (0, 1). Reject crops with
missing or defective cells. These estimates cannot establish snow depth
or whether a run is open.

Rebuild an individual crop with GDAL 3.10 or newer from the repository root,
for example `python3 tools/build_winter.py sahoro S2B_54TXN_20260225_0_L2A /tmp/winter-review`.
The site build uses checked-in JPEGs and does not need GDAL or live catalog access.

## Optional aerial layer

For resorts without a winter scene, selecting Aerial loads
[GSI Japan seamless photography](https://maps.gsi.go.jp/development/ichiran.html#seamlessphoto)
for the visible Leaflet tiles in 2D or the terrain square in 3D.
The photographs can be from a different season. Weather colors are
forecast overlays and lift states come from separate operating reports.

The 3D crop uses the same fractional XYZ bounds as the DEM. A low-data
device uses up to four 256-pixel tiles, a phone up to nine and a desktop
up to 25. Only one 3D texture is retained for the active resort. Switching
resorts, leaving the map or deselecting Aerial cancels pending work and
drops the texture. GSI photographs are fetched directly from GSI.

## Ski runs

[OpenSkiMap](https://openskimap.org/) provides [ski areas](https://tiles.openskimap.org/geojson/ski_areas.geojson) and [runs](https://tiles.openskimap.org/geojson/runs.geojson) derived from © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright). The derived route database in [routes.json](routes.json) and its georeferencing and ski area index in [coverage.csv](coverage.csv) are available under the [Open Database License 1.0](https://opendatacommons.org/licenses/odbl/1-0/).

The snapshot includes Japanese downhill LineString features tagged operating in the source database. That tag describes mapped infrastructure. It gives no information about today's opening, snow surface or patrol status. Matches use ski area IDs reviewed against nearby resort names and coordinates. Connected resorts can share a network, particularly Niseko United. A named run may have multiple segments. Coverage can be incomplete, imprecise or outdated. Do not use for navigation.

Each resort ID maps to `[slot, width_metres, segments]`. Each segment holds `[name_or_ref, difficulty, [x0, y0, x1, y1, ...]]`. Coordinates run east and south from 0 to 10,000 in the same Web Mercator square as the height grid. To recover a point's tile coordinates, add its normalized coordinates times `width_tiles` to the northwest corner. The browser samples the terrain along each segment and interpolates the three [Open-Meteo](https://open-meteo.com/) forecast levels by altitude. Surface conditions and trail openings require separate resort reports.

## Hakuba Valley lifts

The 2026-12-24 [OpenSkiMap lift extract](https://tiles.openskimap.org/geojson/lifts.geojson) from © OpenStreetMap contributors supplies the polylines in [hakuba-lifts.js](../hakuba-lifts.js) and [goryu-lifts.js](../goryu-lifts.js), under the same ODbL terms. Each path follows the OSM way in the resort square, lower to upper, rounded to 1/10000 of its width. Station pins are approximate endpoints, not surveyed boarding gates. Norikura slot 199 was extended with the same GSI DEM processing to include Alps 11, with the ski runs transformed into the expanded square.

Eve sections #1 and #2 share the Shirakaba station at 137.8607604 E, 36.7542514 N. Tsugaike T3, Tsuga 1 and the ropeway have status only. No former Han-no-ki No.3 or disused chair geometry is reused. Happo Kokusai 3 and Nakiyama 3 each have two mapped parallel ways with one shared report. Hakuba47 Line A/B has one mapped path. Ski jumping stadium infrastructure and surface conveyors are excluded.

Reports use the named lift rows from [Hakuba Valley](https://www.hakubavalley.com/weather/#lift), [Iwatake](https://iwatake-mountain-resort.com/) and [Goryu and Hakuba47](https://www.hakubagoryu.jp/ski/gelande/lift-and-gondola-status/). A check expires after 45 minutes, an operator timestamp after six hours, and both at midnight JST. Missing or unmatched rows do not imply closure. At Jiigatake, motion also requires a matching same-day operating window on the [operator board](https://jiigatake.com/gelande/) and a valley report issued during that window.

## Hokkaido and Iwate lift overlay

`north-lifts.js` uses OpenSkiMap lifts.geojson (OpenStreetMap contributors,
ODbL, December 2026 snapshot). Coordinates are projected into each resort's
coverage square from lower to upper terminal. Both positions and sampled
GSI elevations are approximate. Ace 3 and King 3 use the mapped corridors
with current operator names. Wonderland B has a joint A/B bulletin. The
old Mori chair is not used to locate Shin Mori. Iwate Kogen's single
parallel corridor cannot identify A vs B. Both reports are listed separately.
Unidentified chairs use elevation ranges, without inferred operating status.

The lift-reports branch stores north.json. Source pages are listed in
tools/fetch_north_lifts.py. Grand Hirafu publishes all four Niseko areas.
Niseko, Shizukuishi, Furano and Sapporo Kokusai use the page check time
when no operator publication time is available. Furano and Shizukuishi
also require a matching operating window before animating an open lift.
[Shizukuishi R](https://www.princehotels.co.jp/ski/shizukuishi/winter/coursemap/)
separates last uphill and last downhill in the lift note. Older reports can
use the 2026–27 published limits of 15:30 and 16:00 during that season.
A missing or ambiguous note in a new report disables motion.

The Hanazono Symphony mid-station exit is [OSM node 10148686683](https://www.openstreetmap.org/node/10148686683)
on way 1109178099. It projects to (6941, 1339) in the Hanazono terrain.
The [operator guide](https://hanazononiseko.com/en/blog/hanazono-upgrades-2021-22winter)
identifies this exit as the entrance to the Juicy Fruit beginner run.

The optional `regional` array keeps the original `areas` compatible with
cached clients. It includes lift reports for Furano, Rusutsu, Kiroro, Teine,
Tomamu, Sapporo Moiwa and Sapporo Kokusai. The map binds 59 operator names
to specific way IDs. Rusutsu's Yotei gondola and Teine's shared Shirakaba
No. 1 bulletin appear in the list only.

The Iwate lift association publishes resort-wide bulletins for Geto,
Namari, Hiraniwa, Matsurube and Tayama. Only dated, explicit statuses
are accepted. An area bulletin never sets an individual lift's status.
Geto retains a direct link to its illustrated board. Amihari uses the
association bulletin only if the resort's own individual feed is missing.
Yuda has geometry only.

Sahoro binds eight named ways to the resort's [embedded lift board](https://sahoro-resort.com/winter/ski/course-info).
The tow and pair numbered 6 have distinct operator IDs and geometry. The
check time only dates the download. Each lift also needs its own fresh
operator timestamp. The older No. 4 has no matching row and is excluded.

## Additional mapped lifts

[lifts.json](lifts.json) uses the 2026-12-24 [OpenSkiMap lift extract](https://tiles.openskimap.org/geojson/lifts.geojson)
© [OpenStreetMap contributors](https://www.openstreetmap.org/copyright),
[ODbL 1.0](https://opendatacommons.org/licenses/odbl/1-0/).
The browser requests this file on demand in lift mode. Of the 1,301 paths
across 310 additional resorts, only those bound above carry reports. Counts refer to
mapped sections, including surface lifts. They do not measure the number
of lifts open, or guarantee that every lift at a resort is mapped.

To rebuild from the same line-delimited GeoJSON snapshot, run
`python3 tools/build_lift_routes.py /path/to/lifts.geojson` at the repository root.
Input SHA-256 is `b651b79b8e0734ffd8a6d27d38f7fd0d6bbec682a4e93d406c5512a44023f011`.
Rows contain the local name or reference, OSM way ID, coordinates in the
same 0–10,000 square as the runs, English label or local fallback, and
type. Missing names stay empty. The first and last points approximate
the lower and upper stations. Review changed matches before replacing
the snapshot, especially shared areas and renamed resorts. If a path falls
outside the square, resample the DEM and reproject all paths together.

The [Akita Hachimantai operator](https://www.akihachi.jp/lift.html) identifies
its only lift as a two-seat Romance chair. The builder corrects the label
and type on way 438255238 while retaining its path. At Kunimidaira,
ways 1486735117, 1486735112 and 1486735122 carry abandoned tags.
The [official map](https://www.kunimidaira.com/assets/images/map.png) identifies
two lifts, so list those separately without inferring current routes or operation.
The [opening notice](https://www.kunimidaira.com/) moves the start of
the 2026–27 schedule to 31 December.

The 28 hand-matched resorts use the three JS route tables described above.
Of 343 resorts, 338 have at least one line. Only the No. 1 quad and No. 2
triple matched the [Kijima map](https://kijima.snowpark.jp/snow/images/coursemap.jpg)
without conflicting evidence. Otoifuji, Usujiri, Kunimidaira
and Yunodai have no unambiguous eligible lift in this
snapshot. Sayama has only the 2D exterior view described above.
