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


def batches(resorts, fields):
    for start in range(0, len(resorts), 35):
        if start:
            time.sleep(OPEN_METEO_REQUEST_GAP)
        chunk = resorts[start:start + 35]
        params = dict(latitude=','.join(str(r['lat']) for r in chunk),
                      longitude=','.join(str(r['lon']) for r in chunk),
                      elevation=','.join('nan' for _ in chunk), cell_selection='nearest',
                      models='gfs_global', timezone='Asia/Tokyo', forecast_days=7,
                      hourly=','.join(fields), wind_speed_unit='kmh')
        req = urllib.request.Request('https://api.open-meteo.com/v1/forecast?' +
                                     urllib.parse.urlencode(params), headers={'User-Agent': USER_AGENT})
        rows = open_meteo_json(req)
        if not isinstance(rows, list):
            rows = [rows]
        if len(rows) != len(chunk):
            raise ValueError('Incomplete wind batch')
        print('GFS wind profiles', start + len(chunk), flush=True)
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
    subprocess.run(['node', 'tools/build-lift-wind.cjs'], input=json.dumps(profiles),
                   text=True, cwd=ROOT, check=True)
