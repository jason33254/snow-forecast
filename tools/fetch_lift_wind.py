"""Fetch 7 days of GFS profiles in batches, using the dashboard's interpolation."""
import json
from pathlib import Path
import subprocess
import sys
import time
import urllib.parse
import urllib.request

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))
from fetch_snow_data import open_meteo_json, OPEN_METEO_REQUEST_GAP, USER_AGENT


def batches(resorts, fields, model="gfs_global"):
    for start in range(0, len(resorts), 35):
        if start:
            time.sleep(OPEN_METEO_REQUEST_GAP)
        chunk = resorts[start:start + 35]
        params = dict(latitude=','.join(str(r['lat']) for r in chunk),
                      longitude=','.join(str(r['lon']) for r in chunk),
                      elevation=','.join('nan' for _ in chunk), cell_selection='nearest',
                      models=model, timezone='Asia/Tokyo', forecast_days=7,
                      hourly=','.join(fields), wind_speed_unit='kmh')
        req = urllib.request.Request('https://api.open-meteo.com/v1/forecast?' +
                                     urllib.parse.urlencode(params), headers={'User-Agent': USER_AGENT})
        rows = open_meteo_json(req)
        if not isinstance(rows, list):
            rows = [rows]
        if len(rows) != len(chunk):
            raise ValueError('Incomplete wind batch')
        print(model, 'wind profiles', start + len(chunk), flush=True)
        yield from rows


def base_weather(resorts):
    for start in range(0,len(resorts),100):
        chunk = resorts[start:start+100]
        params = dict(latitude=','.join(str(r['lat']) for r in chunk),
                      longitude=','.join(str(r['lon']) for r in chunk),
                      elevation=','.join(str(r['base_m'] or 'nan') for r in chunk),
                      cell_selection='nearest', timezone='Asia/Tokyo', forecast_days=7,
                      daily='wind_speed_10m_max,wind_gusts_10m_max', wind_speed_unit='kmh')
        req = urllib.request.Request('https://api.open-meteo.com/v1/forecast?' +
                                     urllib.parse.urlencode(params), headers={'User-Agent': USER_AGENT})
        rows = open_meteo_json(req)
        if not isinstance(rows, list):
            rows = [rows]
        if len(rows) != len(chunk):
            raise ValueError('Incomplete base weather batch')
        yield from rows
        if start+100<len(resorts):
            time.sleep(OPEN_METEO_REQUEST_GAP)


if __name__ == '__main__':
    resorts = json.loads((ROOT/'snow_data.json').read_text())['resorts']
    fields = json.loads(subprocess.check_output(['node', 'tools/build-lift-wind.cjs', '--fields'], cwd=ROOT))
    profiles = list(batches(resorts, fields))
    time.sleep(OPEN_METEO_REQUEST_GAP)
    for profile, base in zip(profiles, base_weather(resorts), strict=True):
        profile['base'] = base
    blocked = [(r, p) for r, p in zip(resorts, profiles, strict=True)
               if r.get("base_m") is not None and r.get("summit_m") is not None
               and p["elevation"] + 10 > (r["base_m"] + r["summit_m"]) / 2]
    if blocked:
        time.sleep(OPEN_METEO_REQUEST_GAP)
        try:
            for (_, profile), extra in zip(blocked, batches([r for r, _ in blocked], fields, "icon_global"), strict=True):
                profile["icon"] = extra
        except (ValueError, OSError, RuntimeError) as exc:
            print("Optional ICON wind unavailable", exc, file=sys.stderr)
    subprocess.run(['node', 'tools/build-lift-wind.cjs'], input=json.dumps(profiles),
                   text=True, cwd=ROOT, check=True)
