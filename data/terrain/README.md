# Mountain terrain and ski runs

This snapshot was prepared on 2026-12-15. The website loads the route index and one terrain sheet when a resort's 3D forecast opens. The normal weather refresh leaves these files in place.

## Terrain

The 14 PNG sheets contain processed [Geospatial Information Authority of Japan elevation tiles](https://maps.gsi.go.jp/development/ichiran.html#dem) (出典：国土地理院「標高タイル」を加工して作成). The source URL is `https://cyberjapandata.gsi.go.jp/xyz/dem_png/{z}/{x}/{y}.png`. See [GSI terms](https://www.gsi.go.jp/kikakuchousei/kikakuchousei40182.html).

Each square covers the ski run bounding box with 28% extra width, or an area centered on the resort if no runs were matched. The minimum width is 1,050 m with lines and 2,000 m without. Coordinates in [coverage.csv](coverage.csv) are fractional XYZ tile coordinates for the northwest corner and width at the indicated zoom. North is up in the grid. The source heights are bilinearly sampled at 161 × 161 grid points including both edges, with missing pixels filled from the closest valid pixel. Heights are rounded to metres. The viewer exaggerates vertical relief.

For slot `s`, read sheet `floor(s / 20).png`, column `s % 5`, row `floor(s / 5) % 4`, starting at zero. Each pixel stores `height_m = 256 * red + green - 1000`. Avoid lossy compression, color correction or image resizing.

## Ski runs

[OpenSkiMap](https://openskimap.org/) provides [ski areas](https://tiles.openskimap.org/geojson/ski_areas.geojson) and [runs](https://tiles.openskimap.org/geojson/runs.geojson) derived from © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright). The derived route database in [routes.json](routes.json) and its georeferencing and ski area index in [coverage.csv](coverage.csv) are available under the [Open Database License 1.0](https://opendatacommons.org/licenses/odbl/1-0/).

The snapshot includes Japanese downhill LineString features tagged operating in the source database. That tag describes mapped infrastructure. It gives no information about today's opening, snow surface or patrol status. Matches use ski area IDs reviewed against nearby resort names and coordinates. Connected resorts can share a network, particularly Niseko United. A named run may have multiple segments. Coverage can be incomplete, imprecise or outdated. Do not use for navigation.

Each resort ID maps to `[slot, width_metres, segments]`. Each segment holds `[name_or_ref, difficulty, [x0, y0, x1, y1, ...]]`. Coordinates run east and south from 0 to 10,000 in the same Web Mercator square as the height grid. To recover a point's tile coordinates, add its normalized coordinates times `width_tiles` to the northwest corner. The browser samples the terrain along each segment and interpolates the three [Open-Meteo](https://open-meteo.com/) forecast levels by altitude. Surface conditions and trail openings require separate resort reports.
