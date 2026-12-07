#!/usr/bin/env python3
"""Fetch real past 72h (past_days=3) + 7-day snowfall forecast and snow depth
accumulation from Open-Meteo for 35 major ski resorts across Japan.

Outputs:
  - snow_data.json: Full structured JSON payload (past 3 days + 7-day forecast)
  - index.html: Updates the embedded inline snapshot block if markers exist
"""

import json
import os
import re
import urllib.parse
import urllib.request
from datetime import datetime, timezone, timedelta

PAST_DAYS = 3
FORECAST_DAYS = 7

RESORTS = [
    # Hokkaido
    {"id": "niseko", "name_ja": "ニセコユナイテッド", "name_en": "Niseko United", "region": "Hokkaido", "region_ja": "北海道", "pref": "Hokkaido", "pref_ja": "北海道", "lat": 42.862, "lon": 140.699, "base_m": 255, "summit_m": 1200, "forecast_elev_m": 1000},
    {"id": "rusutsu", "name_ja": "ルスツリゾート", "name_en": "Rusutsu Resort", "region": "Hokkaido", "region_ja": "北海道", "pref": "Hokkaido", "pref_ja": "北海道", "lat": 42.754, "lon": 140.902, "base_m": 400, "summit_m": 994, "forecast_elev_m": 850},
    {"id": "kiroro", "name_ja": "キロロスノーワールド", "name_en": "Kiroro Snow World", "region": "Hokkaido", "region_ja": "北海道", "pref": "Hokkaido", "pref_ja": "北海道", "lat": 43.063, "lon": 140.985, "base_m": 570, "summit_m": 1180, "forecast_elev_m": 1000},
    {"id": "furano", "name_ja": "富良野スキー場", "name_en": "Furano", "region": "Hokkaido", "region_ja": "北海道", "pref": "Hokkaido", "pref_ja": "北海道", "lat": 43.332, "lon": 142.345, "base_m": 235, "summit_m": 1074, "forecast_elev_m": 900},
    {"id": "asahidake", "name_ja": "大雪山旭岳", "name_en": "Asahidake", "region": "Hokkaido", "region_ja": "北海道", "pref": "Hokkaido", "pref_ja": "北海道", "lat": 43.663, "lon": 142.854, "base_m": 1100, "summit_m": 1600, "forecast_elev_m": 1500},
    {"id": "kamui", "name_ja": "カムイスキーリンクス", "name_en": "Kamui Ski Links", "region": "Hokkaido", "region_ja": "北海道", "pref": "Hokkaido", "pref_ja": "北海道", "lat": 43.733, "lon": 142.165, "base_m": 150, "summit_m": 751, "forecast_elev_m": 650},
    {"id": "tomamu", "name_ja": "星野リゾート トマム", "name_en": "Hoshino Tomamu", "region": "Hokkaido", "region_ja": "北海道", "pref": "Hokkaido", "pref_ja": "北海道", "lat": 43.062, "lon": 142.625, "base_m": 540, "summit_m": 1239, "forecast_elev_m": 1050},
    {"id": "teine", "name_ja": "サッポロテイネ", "name_en": "Sapporo Teine", "region": "Hokkaido", "region_ja": "北海道", "pref": "Hokkaido", "pref_ja": "北海道", "lat": 43.076, "lon": 141.195, "base_m": 340, "summit_m": 1023, "forecast_elev_m": 880},
    {"id": "kurodake", "name_ja": "大雪山黒岳", "name_en": "Kurodake", "region": "Hokkaido", "region_ja": "北海道", "pref": "Hokkaido", "pref_ja": "北海道", "lat": 43.698, "lon": 142.920, "base_m": 1300, "summit_m": 1520, "forecast_elev_m": 1450},

    # Tohoku
    {"id": "hakkoda", "name_ja": "八甲田・赤倉岳", "name_en": "Hakkoda (Mt. Akakura)", "region": "Tohoku", "region_ja": "東北", "pref": "Aomori", "pref_ja": "青森県", "lat": 40.659, "lon": 140.877, "base_m": 667, "summit_m": 1324, "forecast_elev_m": 1250},
    {"id": "iwaki", "name_ja": "岩木山・青森スプリング", "name_en": "Mt. Iwaki / Aomori Spring", "region": "Tohoku", "region_ja": "東北", "pref": "Aomori", "pref_ja": "青森県", "lat": 40.655, "lon": 140.304, "base_m": 380, "summit_m": 1247, "forecast_elev_m": 1100},
    {"id": "appi", "name_ja": "安比高原スキー場", "name_en": "Appi Kogen", "region": "Tohoku", "region_ja": "東北", "pref": "Iwate", "pref_ja": "岩手県", "lat": 40.002, "lon": 140.970, "base_m": 500, "summit_m": 1304, "forecast_elev_m": 1150},
    {"id": "hachimantai", "name_ja": "八幡平・茶臼岳", "name_en": "Hachimantai (Mt. Chausu)", "region": "Tohoku", "region_ja": "東北", "pref": "Iwate", "pref_ja": "岩手県", "lat": 39.956, "lon": 140.900, "base_m": 640, "summit_m": 1578, "forecast_elev_m": 1400},
    {"id": "nyuto", "name_ja": "乳頭・たざわ湖", "name_en": "Nyuto / Tazawako", "region": "Tohoku", "region_ja": "東北", "pref": "Akita", "pref_ja": "秋田県", "lat": 39.776, "lon": 140.761, "base_m": 578, "summit_m": 1186, "forecast_elev_m": 1050},
    {"id": "geto", "name_ja": "夏油高原スキー場", "name_en": "Geto Kogen", "region": "Tohoku", "region_ja": "東北", "pref": "Iwate", "pref_ja": "岩手県", "lat": 39.217, "lon": 140.888, "base_m": 640, "summit_m": 1070, "forecast_elev_m": 980},
    {"id": "gassan", "name_ja": "月山スキー場", "name_en": "Gassan", "region": "Tohoku", "region_ja": "東北", "pref": "Yamagata", "pref_ja": "山形県", "lat": 38.528, "lon": 140.025, "base_m": 1150, "summit_m": 1670, "forecast_elev_m": 1550},
    {"id": "zao", "name_ja": "蔵王温泉スキー場", "name_en": "Zao Onsen", "region": "Tohoku", "region_ja": "東北", "pref": "Yamagata", "pref_ja": "山形県", "lat": 38.165, "lon": 140.405, "base_m": 780, "summit_m": 1661, "forecast_elev_m": 1450},
    {"id": "nekoma", "name_ja": "ネコマ マウンテン", "name_en": "Nekoma Mountain", "region": "Tohoku", "region_ja": "東北", "pref": "Fukushima", "pref_ja": "福島県", "lat": 37.595, "lon": 140.036, "base_m": 520, "summit_m": 1338, "forecast_elev_m": 1150},

    # Niigata / Myoko
    {"id": "myoko_suginohara", "name_ja": "妙高杉ノ原スキー場", "name_en": "Myoko Suginohara", "region": "Niigata / Myoko", "region_ja": "新潟・妙高", "pref": "Niigata", "pref_ja": "新潟県", "lat": 36.843, "lon": 138.148, "base_m": 731, "summit_m": 1855, "forecast_elev_m": 1550},
    {"id": "akakura", "name_ja": "赤倉観光・温泉", "name_en": "Akakura Kanko / Onsen", "region": "Niigata / Myoko", "region_ja": "新潟・妙高", "pref": "Niigata", "pref_ja": "新潟県", "lat": 36.890, "lon": 138.172, "base_m": 740, "summit_m": 1500, "forecast_elev_m": 1300},
    {"id": "lotte_arai", "name_ja": "ロッテアライリゾート", "name_en": "Lotte Arai Resort", "region": "Niigata / Myoko", "region_ja": "新潟・妙高", "pref": "Niigata", "pref_ja": "新潟県", "lat": 36.993, "lon": 138.172, "base_m": 329, "summit_m": 1280, "forecast_elev_m": 1100},
    {"id": "seki_onsen", "name_ja": "関温泉スキー場", "name_en": "Seki Onsen", "region": "Niigata / Myoko", "region_ja": "新潟・妙高", "pref": "Niigata", "pref_ja": "新潟県", "lat": 36.905, "lon": 138.151, "base_m": 900, "summit_m": 1200, "forecast_elev_m": 1120},
    {"id": "kagura", "name_ja": "かぐらスキー場", "name_en": "Kagura", "region": "Niigata / Myoko", "region_ja": "新潟・妙高", "pref": "Niigata", "pref_ja": "新潟県", "lat": 36.863, "lon": 138.758, "base_m": 620, "summit_m": 1845, "forecast_elev_m": 1600},
    {"id": "naeba", "name_ja": "苗場スキー場", "name_en": "Naeba", "region": "Niigata / Myoko", "region_ja": "新潟・妙高", "pref": "Niigata", "pref_ja": "新潟県", "lat": 36.791, "lon": 138.785, "base_m": 900, "summit_m": 1789, "forecast_elev_m": 1500},
    {"id": "gala_yuzawa", "name_ja": "GALA湯沢スキー場", "name_en": "GALA Yuzawa", "region": "Niigata / Myoko", "region_ja": "新潟・妙高", "pref": "Niigata", "pref_ja": "新潟県", "lat": 36.951, "lon": 138.799, "base_m": 358, "summit_m": 1181, "forecast_elev_m": 1000},

    # Nagano / Hakuba
    {"id": "hakuba_norikura", "name_ja": "白馬乗鞍・コルチナ", "name_en": "Hakuba Norikura / Cortina", "region": "Nagano / Hakuba", "region_ja": "長野・白馬", "pref": "Nagano", "pref_ja": "長野県", "lat": 36.774, "lon": 137.882, "base_m": 710, "summit_m": 1402, "forecast_elev_m": 1300},
    {"id": "hakuba_happo", "name_ja": "白馬八方尾根", "name_en": "Hakuba Happo-One", "region": "Nagano / Hakuba", "region_ja": "長野・白馬", "pref": "Nagano", "pref_ja": "長野県", "lat": 36.702, "lon": 137.832, "base_m": 760, "summit_m": 1831, "forecast_elev_m": 1550},
    {"id": "hakuba_goryu", "name_ja": "白馬五竜・47", "name_en": "Hakuba Goryu & 47", "region": "Nagano / Hakuba", "region_ja": "長野・白馬", "pref": "Nagano", "pref_ja": "長野県", "lat": 36.663, "lon": 137.835, "base_m": 750, "summit_m": 1676, "forecast_elev_m": 1450},
    {"id": "nozawa", "name_ja": "野沢温泉スキー場", "name_en": "Nozawa Onsen", "region": "Nagano / Hakuba", "region_ja": "長野・白馬", "pref": "Nagano", "pref_ja": "長野県", "lat": 36.921, "lon": 138.452, "base_m": 565, "summit_m": 1650, "forecast_elev_m": 1450},
    {"id": "shiga_kogen", "name_ja": "志賀高原・横手山", "name_en": "Shiga Kogen (Yokoteyama)", "region": "Nagano / Hakuba", "region_ja": "長野・白馬", "pref": "Nagano", "pref_ja": "長野県", "lat": 36.670, "lon": 138.528, "base_m": 1340, "summit_m": 2307, "forecast_elev_m": 2000},
    {"id": "madarao", "name_ja": "斑尾高原スキー場", "name_en": "Madarao Mountain", "region": "Nagano / Hakuba", "region_ja": "長野・白馬", "pref": "Nagano", "pref_ja": "長野県", "lat": 36.845, "lon": 138.299, "base_m": 910, "summit_m": 1305, "forecast_elev_m": 1180},

    # Central / Gunma / Gifu / Kansai
    {"id": "tenjindaira", "name_ja": "谷川岳天神平", "name_en": "Tenjindaira (Tanigawadake)", "region": "Central / Kansai", "region_ja": "関東・中部・関西", "pref": "Gunma", "pref_ja": "群馬県", "lat": 36.814, "lon": 138.947, "base_m": 1319, "summit_m": 1502, "forecast_elev_m": 1450},
    {"id": "kusatsu", "name_ja": "草津温泉スキー場", "name_en": "Kusatsu Onsen", "region": "Central / Kansai", "region_ja": "関東・中部・関西", "pref": "Gunma", "pref_ja": "群馬県", "lat": 36.628, "lon": 138.579, "base_m": 1245, "summit_m": 1600, "forecast_elev_m": 1500},
    {"id": "takasu", "name_ja": "高鷲スノーパーク", "name_en": "Takasu Snow Park", "region": "Central / Kansai", "region_ja": "関東・中部・関西", "pref": "Gifu", "pref_ja": "岐阜県", "lat": 35.993, "lon": 136.890, "base_m": 950, "summit_m": 1550, "forecast_elev_m": 1400},
    {"id": "biwako", "name_ja": "びわ湖バレイ", "name_en": "Biwako Valley", "region": "Central / Kansai", "region_ja": "関東・中部・関西", "pref": "Shiga", "pref_ja": "滋賀県", "lat": 35.220, "lon": 135.893, "base_m": 900, "summit_m": 1174, "forecast_elev_m": 1100},
]


def fetch_batch(resorts):
    params = {
        "latitude": ",".join(str(r["lat"]) for r in resorts),
        "longitude": ",".join(str(r["lon"]) for r in resorts),
        "elevation": ",".join(str(r["forecast_elev_m"]) for r in resorts),
        "daily": "weather_code,snowfall_sum,temperature_2m_max,temperature_2m_min,wind_speed_10m_max,precipitation_probability_max",
        "hourly": "snow_depth,freezing_level_height",
        "timezone": "Asia/Tokyo",
        "past_days": str(PAST_DAYS),
        "forecast_days": str(FORECAST_DAYS),
    }
    url = "https://api.open-meteo.com/v1/forecast?" + urllib.parse.urlencode(params)
    req = urllib.request.Request(url, headers={"User-Agent": "JapanSnowForecast/2.0"})
    with urllib.request.urlopen(req, timeout=25) as resp:
        return json.loads(resp.read().decode("utf-8"))


def build_compact_rows(results):
    """Build compact array rows matching index.html's hydrateResort schema."""
    rows = []
    for r in results:
        rows.append([
            r["id"], r["name_ja"], r["name_en"], r["region"], r["region_ja"],
            r["pref"], r["pref_ja"], r["lat"], r["lon"],
            r["base_m"], r["summit_m"], r["forecast_elev_m"],
            r["all_daily_snow_cm"], r["base_depth_cm"], r["all_daily_depth_cm"],
            r["all_tmax_c"], r["all_tmin_c"], r["all_wind_kmh"],
            r["all_weather_code"], r["all_precip_prob"], r["all_freezing_level_m"],
        ])
    return rows


def sync_embedded_html(html_path, payload):
    if not os.path.exists(html_path):
        return False
    with open(html_path, "r", encoding="utf-8") as f:
        html = f.read()

    start_marker = "// __SNOW_SNAPSHOT_START__"
    end_marker = "// __SNOW_SNAPSHOT_END__"
    if start_marker not in html or end_marker not in html:
        return False

    meta_json = json.dumps({
        "generated_at_jst": payload["generated_at_jst"],
        "past_days": payload["past_days"],
        "forecast_days": payload["forecast_days"],
        "all_dates": payload["all_dates"],
    }, ensure_ascii=False, separators=(",", ":"))

    compact_rows = build_compact_rows(payload["resorts"])
    rows_lines = ",\n      ".join(json.dumps(row, ensure_ascii=False, separators=(",", ":")) for row in compact_rows)

    replacement = (
        f"{start_marker}\n"
        f"    const SNAPSHOT_META = {meta_json};\n"
        f"    const RAW_ROWS = [\n"
        f"      {rows_lines}\n"
        f"    ];\n"
        f"    {end_marker}"
    )

    pattern = re.compile(
        re.escape(start_marker) + r".*?" + re.escape(end_marker),
        flags=re.DOTALL,
    )
    updated, count = pattern.subn(lambda _: replacement, html, count=1)
    if count:
        with open(html_path, "w", encoding="utf-8") as f:
            f.write(updated)
        return True
    return False


def main():
    raw = fetch_batch(RESORTS)
    if not isinstance(raw, list):
        raw = [raw]

    jst = timezone(timedelta(hours=9))
    now_jst = datetime.now(jst)

    all_dates = raw[0]["daily"]["time"]
    past_days = min(PAST_DAYS, max(0, len(all_dates) - FORECAST_DAYS))
    past_dates = all_dates[:past_days]
    forecast_dates = all_dates[past_days:]

    results = []
    for resort, item in zip(RESORTS, raw):
        d = item["daily"]
        h = item["hourly"]

        all_snow = [round(float(x or 0.0), 1) for x in d["snowfall_sum"]]
        all_tmax = [round(float(x), 1) if x is not None else None for x in d["temperature_2m_max"]]
        all_tmin = [round(float(x), 1) if x is not None else None for x in d["temperature_2m_min"]]
        all_wind = [round(float(x), 1) if x is not None else None for x in d["wind_speed_10m_max"]]
        all_wcode = [int(x) if x is not None else 0 for x in d["weather_code"]]
        all_precip = [int(x) if x is not None else 0 for x in d["precipitation_probability_max"]]

        hourly_depth = h.get("snow_depth", [])
        hourly_flh = h.get("freezing_level_height", [])

        # Current base depth = start of today (first hour after past_days)
        today_hour_idx = min(past_days * 24, max(0, len(hourly_depth) - 1))
        base_depth_cm = (
            round(float(hourly_depth[today_hour_idx] or 0.0) * 100.0, 1)
            if hourly_depth
            else 0.0
        )

        all_depth_cm = []
        all_flh_m = []
        for day_idx in range(len(all_dates)):
            s = day_idx * 24
            e = s + 24
            slice_d = [float(x) for x in hourly_depth[s:e] if x is not None]
            slice_f = [float(x) for x in hourly_flh[s:e] if x is not None]
            all_depth_cm.append(round(max(slice_d) * 100.0, 1) if slice_d else 0.0)
            all_flh_m.append(round(sum(slice_f) / len(slice_f)) if slice_f else 0)

        past_snow = all_snow[:past_days]
        forecast_snow = all_snow[past_days:]
        past_depth = all_depth_cm[:past_days]
        forecast_depth = all_depth_cm[past_days:]

        cum_forecast = []
        running = 0.0
        for val in forecast_snow:
            running = round(running + val, 1)
            cum_forecast.append(running)

        cum_all = []
        running_all = 0.0
        for val in all_snow:
            running_all = round(running_all + val, 1)
            cum_all.append(running_all)

        past_72h_cm = round(sum(past_snow), 1)
        total_7d = cum_forecast[-1] if cum_forecast else 0.0
        total_10d = round(past_72h_cm + total_7d, 1)

        peak_day_idx = max(range(len(forecast_snow)), key=lambda i: forecast_snow[i]) if forecast_snow else 0
        peak_day_snow = forecast_snow[peak_day_idx] if forecast_snow else 0.0
        depth_7d_max = max([base_depth_cm] + forecast_depth) if forecast_depth else base_depth_cm

        results.append({
            **resort,
            "past_daily_snow_cm": past_snow,
            "past_72h_cm": past_72h_cm,
            "daily_snow_cm": forecast_snow,
            "cumulative_snow_cm": cum_forecast,
            "total_7d_cm": total_7d,
            "all_daily_snow_cm": all_snow,
            "all_cumulative_snow_cm": cum_all,
            "total_10d_cm": total_10d,
            "peak_day_idx": peak_day_idx,
            "peak_day_date": forecast_dates[peak_day_idx],
            "peak_day_cm": peak_day_snow,
            "base_depth_cm": base_depth_cm,
            "past_daily_depth_cm": past_depth,
            "daily_depth_cm": forecast_depth,
            "all_daily_depth_cm": all_depth_cm,
            "depth_7d_max_cm": depth_7d_max,
            "depth_gain_cm": round(depth_7d_max - base_depth_cm, 1),
            "tmax_c": all_tmax[past_days:],
            "tmin_c": all_tmin[past_days:],
            "wind_kmh": all_wind[past_days:],
            "weather_code": all_wcode[past_days:],
            "precip_prob": all_precip[past_days:],
            "freezing_level_m": all_flh_m[past_days:],
            "all_tmax_c": all_tmax,
            "all_tmin_c": all_tmin,
            "all_wind_kmh": all_wind,
            "all_weather_code": all_wcode,
            "all_precip_prob": all_precip,
            "all_freezing_level_m": all_flh_m,
        })

    payload = {
        "generated_at_jst": now_jst.strftime("%Y-%m-%d %H:%M JST"),
        "source": "Open-Meteo Weather API",
        "past_days": past_days,
        "forecast_days": len(forecast_dates),
        "past_dates": past_dates,
        "dates": forecast_dates,
        "all_dates": all_dates,
        "resorts": results,
    }

    base_dir = os.path.dirname(os.path.abspath(__file__))
    out_path = os.path.join(base_dir, "snow_data.json")
    with open(out_path, "w", encoding="utf-8") as f:
        json.dump(payload, f, ensure_ascii=False, indent=2)

    synced = sync_embedded_html(os.path.join(base_dir, "index.html"), payload)

    print(f"Fetched {len(results)} resorts: past {past_dates[0]}..{past_dates[-1]} + forecast {forecast_dates[0]}..{forecast_dates[-1]}")
    print(f"Wrote snow_data.json | Synced index.html: {synced}")
    top = sorted(results, key=lambda r: r["total_7d_cm"], reverse=True)[:8]
    for i, r in enumerate(top, 1):
        print(
            f"{i:2d}. {r['name_en']:28s} | past72h: {r['past_72h_cm']:5.1f} cm "
            f"| 7d: {r['total_7d_cm']:5.1f} cm | base: {r['base_depth_cm']:5.1f} -> {r['depth_7d_max_cm']:5.1f} cm"
        )


if __name__ == "__main__":
    main()
