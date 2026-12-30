"""Build one dated winter basemap from a reviewed Sentinel-2 L2A scene.

Requires GDAL with /vsicurl/. The output directory is for visual review.
Only add the resulting JPEG and scene ID to the site after checking the runs.
"""
import argparse
import csv
import datetime
import math
import os
from pathlib import Path
import re
import shutil
import subprocess
import tempfile

TERRAIN = Path(__file__).resolve().parents[1] / "data" / "terrain"


def extent(resort):
    with (TERRAIN / "coverage.csv").open(encoding="utf8") as source:
        row = next((r for r in csv.DictReader(source) if r["resort"] == resort), None)
    if not row:
        raise ValueError("No terrain square for " + resort)
    tiles = 2 ** int(row["z"])
    x, y, width = (float(row[k]) for k in ("tile_x", "tile_y", "width_tiles"))
    radius = 6378137 * math.pi
    box = [(2*x/tiles-1)*radius, (1-2*(y+width)/tiles)*radius,
           (2*(x+width)/tiles-1)*radius, (1-2*y/tiles)*radius]
    ground_width = (box[2] - box[0]) / math.cosh((box[3] + box[1]) / (2 * 6378137))
    return box, round(ground_width / 10)


def build(resort, scene, output):
    match = re.fullmatch(r"S2[ABC]_(\d{2})([A-Z])([A-Z]{2})_(\d{8})_\d+_L2A", scene)
    if not match:
        raise ValueError("Expected an Earth Search Sentinel-2 L2A item ID")
    zone, band, square, stamp = match.groups()
    day = datetime.date(
        int(stamp[:4]), int(stamp[4:6]), int(stamp[6:]))
    if day.month not in (12, 1, 2, 3):
        raise ValueError("Expected a winter acquisition")
    url = ("/vsicurl/https://sentinel-cogs.s3.us-west-2.amazonaws.com/"
           f"sentinel-s2-l2a-cogs/{zone}/{band}/{square}/{day.year}/{day.month}/{scene}/")
    box, side = extent(resort)
    target = output / f"{resort}-{stamp}.jpg"
    with tempfile.TemporaryDirectory() as tmp:
        def run(*command):
            subprocess.run(command, cwd=tmp, check=True, env=dict(
                os.environ, GDAL_DISABLE_READDIR_ON_OPEN="EMPTY_DIR",
                GDAL_HTTP_MULTIRANGE="SERIAL", GDAL_HTTP_TIMEOUT="30"))

        channels = ["B04.tif", "B03.tif", "B02.tif"]
        for channel in channels:
            run("gdalwarp", "-q", "-t_srs", "EPSG:3857", "-te", *map(str, box),
                "-ts", str(side), str(side), "-r", "cubic", "-ovr", "NONE",
                url + channel, channel)
        run("gdalbuildvrt", "-q", "-separate", "rgb.vrt", *channels)
        # Keep the native grid for detailed, tree-lined slopes. Always encode
        # from the lossless bands, even when the first crop exceeds the budget.
        crop = Path(tmp) / "crop.jpg"
        for quality in range(81 if side > 600 else 91, 50, -5):
            run("gdal_translate", "-q", "-of", "JPEG", "-co", f"QUALITY={quality}",
                "-ot", "Byte", "-colorinterp", "red,green,blue", "-scale", "0", "10800",
                "1", "255", "-exponent", "0.69", "rgb.vrt", "crop.jpg")
            if crop.stat().st_size < 160 * 1024:
                break
        else:
            raise ValueError(f"{resort} exceeds the 160 KiB winter map budget")
        output.mkdir(parents=True, exist_ok=True)
        shutil.copyfile(crop, target)
    return target


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("resort")
    parser.add_argument("scene")
    parser.add_argument("output", type=Path)
    args = parser.parse_args()
    print(build(args.resort, args.scene, args.output))
