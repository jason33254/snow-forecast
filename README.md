# Japan Ski Resorts — Past 72h & 7-Day Snow Forecast

Bilingual (**Japanese / English**) interactive Japan prefecture snow map, past 72-hour snowfall actuals, 7-day forecast, and snowpack depth tracker across **35 ski resorts** in Japan — powered by **Open-Meteo**.

**Live Site**: https://jason33254.github.io/snow-forecast/

## Features

- **Interactive 46-Prefecture Japan Map with Smooth Click-to-Zoom**
  - Choropleth shading by snowfall intensity across all 11 tracked ski prefectures (Hokkaido, Aomori, Iwate, Akita, Yamagata, Fukushima, Niigata, Nagano, Gunma, Gifu, Shiga).
  - Click any highlighted prefecture directly on the map (or choose from the prefecture picker) to smoothly zoom into that prefecture.
  - Zero-overlap two-column callout pills with elbow leader lines and unobstructed clickable resort pins, plus a quick-select Prefecture Resort Tray below the map.
- **Past 72h vs. 7-Day Forecast vs. 10-Day Timeline**
  - Powered by Open-Meteo `past_days=3&forecast_days=7` with upper-mountain elevation downscaling (`forecast_elev_m`).
  - Switch seamlessly between **7-Day Forecast**, **Past 72h Actuals**, and **10-Day Combined** across KPIs, map choropleth, resort timeline charts, and the daily snowfall matrix.
- **Top 10 Powder Ranking Card**
  - Japanese social-graphic inspired ranking card supporting Weekday Powder (Mon–Fri), 7-Day Forecast, Past 72h Actuals, Single-Day Peak, and Deepest Snowpack modes with one-click text copy.
- **Live Browser Refresh & Automated Twice-Daily Updates**
  - Click **Refresh Live** in the UI to pull fresh Open-Meteo data on demand.
  - GitHub Actions (`pages-and-refresh.yml`) automatically runs `fetch_snow_data.py` twice daily (06:00 & 18:00 JST), updates `snow_data.json` and the embedded snapshot in `index.html`, and redeploys GitHub Pages.

## Local Refresh

Requires only Python 3 (standard library only, no `pip install`):

```bash
python3 fetch_snow_data.py
```

## Attribution

- Weather data by [Open-Meteo.com](https://open-meteo.com/)
- Simplified Japan prefecture boundaries derived from [dataofjapan/land](https://github.com/dataofjapan/land)
