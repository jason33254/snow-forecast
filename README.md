# Japan Ski Resorts — Multi-Source Past 72h, 72h Hourly & 7/14-Day Snow Forecast

Trilingual (**English / Japanese / Traditional Chinese**) interactive Japan prefecture snow map, past 72-hour snowfall actuals, **72-hour hourly**, **7-day & 14-day forecast**, and snowpack depth tracker across **210 ski resorts in 20 Japanese prefectures** — powered by **3 independent weather data providers (5 selectable models + official JMA bulletins)**.

**Live Site**: https://jason33254.github.io/snow-forecast/

## Weather Data Sources

1. **Open-Meteo Multi-Model NWP** (elevation-downscaled upper-mountain models):
   - **JMA MSM/GSM** (`jma_seamless`) — Japan Meteorological Agency
   - **ECMWF IFS** (`ecmwf_ifs025`) — European Centre for Medium-Range Weather Forecasts
   - **NOAA GFS** (`gfs_seamless`) — US Global Forecast System
   - **Open-Meteo Best Match** + hourly snow depth & freezing level height
2. **MET Norway Locationforecast 2.0 (Yr.no)** (`api.met.no`) — Independent Norwegian Meteorological Institute precipitation & altitude temperature model
3. **Japan Meteorological Agency Official Public Forecast** (`www.jma.go.jp/bosai/forecast`) — Live official Japanese weather bulletins from 20 local JMA meteorological offices
4. **Multi-Source Consensus (`Consensus 統合`)** — Blended mean across JMA, ECMWF, NOAA GFS, and MET Norway with per-resort model spread comparison

## Coverage — 210 Resorts Across 20 Prefectures

- **Hokkaido 北海道 (74)**: Niseko Tokyu Grand Hirafu, Niseko Hanazono, Niseko Village, Niseko Annupuri, Niseko Moiwa, Rusutsu, Kiroro, Iwanai Resort, Kutchan Asahigaoka, Consadole Niki, Sapporo Teine, Sapporo Kokusai, Sapporo Bankei, Sapporo Moiwa Snow Square, Fu's Snow Area, Takino Snow World, Asarigawa Onsen, Otaru Tenguyama, Snow Cruise Onze, Nakayama Toge, Dynasty, Ishikari Heigen, Eniwa Municipal, Mount Racey, Iwamizawa Haginoyama, Hokkaido Greenland White Park, Bibai Kokusetsu, Katsurazawa Kokusetsu, Kamoidake, Kita-Naganuma, Abira Anpeizan, Karurusu Onsen Sanlaiva, Orofure, Muroran Danpara, Hidaka Kokusai, Furano, Kamui Ski Links, Pippu, Canmore Ski Village, Santa Present Park, Minamifurano, Kamifurano Hinode, Nakafurano Hokusei, Asahidake Ropeway, Daisetsuzan Sounkyo Kurodake, Nayoro Piyashiri, Shibetsu Hinata, Wassamu Higashiyama, Horotachi, Bifuka, Otoifuji, Wakkanai Komadori, Toyotomi Onsen, Hoshino Resorts TOMAMU, Sahoro, Nukabira Gensenkyo, Shintokuyama, Memuro, Makubetsu Akenogaoka, Churui Hakugindai, Lake Akan Utara, Akan Royal Valley, Northern Arc Resort, Kitami Wakamatsu, Abashiri Lake View, Engaru Rock Valley, Mombetsu Oyama, Shari Unabetsu, Hakodate Nanae, Greenpia Onuma, Imakane Pirika, Yakumo Municipal, Usujiri, Shiriuchi Municipal
- **Tohoku 東北 (31 — Aomori, Iwate, Akita, Yamagata, Miyagi, Fukushima)**: Hakkoda, Mt. Iwaki / Aomori Spring, APPI Kogen Ski Resort, Hachimantai Resort Panorama, Hachimantai Resort Shimokura, Amihari Onsen Ski Resort, Iwate Kogen Snow Park, Shizukuishi Ski Resort, Geto Kogen, Ani, Nyuto / Tazawako, Gassan, Zao Onsen, Miyagi Zao Eboshi, Hoshino Resorts NEKOMA Mountain, Grandeco, Inawashiro, Inawashiro Minowa, Numajiri, Urabandai, Listel Ski Fantasia, Takatsue, Daikura, Nango, Takahata, Tadami, Oze Hinoemata Onsen, Sannokura, Fairy Land Kaneyama, Adatara Kogen, Nihonmatsu Shiozawa
- **Niigata / Myoko 新潟・妙高 (26)**: Myoko Suginohara, Ikenotaira Onsen Alpen Blick, Akakura Kanko Resort (AKAKAN), Akakura Onsen, Seki Onsen, Kyukamura Myoko RunRun, Arai Mountain Resort, Charmant Hiuchi, Kagura, Naeba, GALA Yuzawa, Yuzawa Kogen, Kandatsu, Iwappara, Yuzawa Nakazato, Nakazato Snow Wood, Yuzawa Park, Ipponsugi Snow Park, NASPA Ski Garden, Ishiuchi Maruyama, Maiko, Joetsu Kokusai, Muica, Château Shiozawa, Muikamachi Hakkaisan, Hakkaisanroku
- **Nagano / Hakuba 長野・白馬 (62)**: Hakuba Happo-One, Hakuba Iwatake, ABLE Hakuba Goryu, Hakuba47, Hakuba Sanosaka, Tsugaike Mountain Resort, Hakuba Norikura Onsen, Hakuba Cortina, Kashimayari, Jiigatake, Shiga Kogen (Okushiga Kogen, Yakebitaiyama, Central Area, Kumanoyu, Yokoteyama, Shibutoge), Nozawa Onsen, Togari Onsen, Madarao, Tangram Ski Circus, Kurohime Kogen, Togakushi, Iizuna Resort, Romance no Kamisama, The Kijima Snow Park, Sakae Club, Ryuoo Ski Park, Kitashiga Komaruyama, Yomase Onsen, X-JAM Takai Fuji, Yamaboku, Sugadaira Kogen, Minenohara Kogen, Yunomaru, Takamine Mountain Park, Karuizawa Prince, Saku Ski Garden Parada, Yachiho Kogen, Chateraise Ski Valley Koumi, Chateraise Ski Valley Nobeyama, Takeshi Banshogahara, Pilatus Tateshina, Tateshina Tokyu, Shirakaba Kogen International, Shirakaba 2-in-1, Shirakabako Royal Hill, Ikenotaira Snow Park, Kurumayama Kogen Skypark, Kirigamine, Fujimi Panorama, Fujimi Kogen, Mt. Norikura, Nomugi Toge, Asahi Prime, Ontake, Kiso Fukushima (Ski-Only), Ina Ski Resort, Komagane Kogen, Heavens Sonohara, Jibuzaka Kogen, Hiraya Kogen, Chausuyama Kogen (Aichi–Nagano)
- **Kanto / Hokuriku / Chubu 関東・北陸・中部 (12 — Gunma, Tochigi, Yamanashi, Toyama, Ishikawa, Fukui, Gifu)**: Tenjindaira, Kawaba, Marunuma Kogen, Kusatsu Onsen, Hunter Mountain Shiobara, Fujiten, Tateyama Sanroku, Hakusan Ichirino, Ski Jam Katsuyama, Takasu Snow Park, Dynaland, Washigatake
- **Kansai / Western Japan 関西・中国 (5 — Shiga, Hyogo, Tottori, Hiroshima)**: Gransnow Okuibuki, Biwako Valley, Hachi / Hachikita Kogen, Daisen White Resort, Osorakan Snow Park

## Automated Updates

GitHub Actions (`.github/workflows/pages-and-refresh.yml`) runs `python3 fetch_snow_data.py` (Python 3 stdlib only) twice daily at **06:00 & 18:00 JST**, updates `snow_data.json` and the embedded snapshot in `index.html`, and redeploys GitHub Pages automatically.
