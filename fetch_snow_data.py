#!/usr/bin/env python3
"""Multi-source Japan ski resort snow data pipeline.

Fetches elevation-adjusted past 72h (past_days=3) + 14-day snow forecasts
for the Japanese ski resorts listed in RESORTS from 3 independent weather providers:

  1. Open-Meteo Multi-Model NWP API (4 models):
     - JMA MSM/GSM (Japan Meteorological Agency: jma_seamless)
     - ECMWF IFS (European Centre: ecmwf_ifs025)
     - NOAA GFS (US Global Forecast System: gfs_seamless)
     - Open-Meteo Best Match (best_match) + hourly snow_depth & freezing_level_height
  2. MET Norway Locationforecast 2.0 (api.met.no / Yr.no):
     - Independent Norwegian Meteorological Institute precipitation & altitude temp model
  3. Japan Meteorological Agency Official Public Forecast (www.jma.go.jp/bosai/forecast):
     - Official area-specific Japanese weather bulletins from the configured local JMA offices

Outputs:
  - data/windy_hourly.json: hourly Open-Meteo Best Match fields for map playback
  - snow_data.json: Full structured multi-source JSON snapshot
  - index.html: Auto-syncs the compact inline snapshot between markers if present
"""

import json
import math
import os
import re
import time
import urllib.error
import urllib.parse
import urllib.request
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timezone, timedelta
from email.utils import parsedate_to_datetime

PAST_DAYS = 3
FORECAST_DAYS = 14
USER_AGENT = "JapanSnowForecast/3.0 (https://github.com/jason33254/snow-forecast)"
JST = timezone(timedelta(hours=9))

RESORTS = [
    # =========================================================================
    # HOKKAIDO 北海道 (74 resorts)
    # =========================================================================
    {"id": "niseko", "name_ja": "ニセコ東急 グラン・ヒラフ", "name_en": "Niseko Tokyu Grand Hirafu", "region": "Hokkaido", "region_ja": "北海道", "pref": "Hokkaido", "pref_ja": "北海道", "lat": 42.8620, "lon": 140.6979, "base_m": 260, "summit_m": 1200, "forecast_elev_m": 1000},
    {"id": "niseko_hanazono", "name_ja": "ニセコHANAZONOリゾート", "name_en": "Niseko Hanazono Resort", "region": "Hokkaido", "region_ja": "北海道", "pref": "Hokkaido", "pref_ja": "北海道", "lat": 42.8850, "lon": 140.7010, "base_m": 308, "summit_m": 1200, "forecast_elev_m": 1000},
    {"id": "niseko_village", "name_ja": "ニセコビレッジスキーリゾート", "name_en": "Niseko Village Ski Resort", "region": "Hokkaido", "region_ja": "北海道", "pref": "Hokkaido", "pref_ja": "北海道", "lat": 42.8520, "lon": 140.6740, "base_m": 280, "summit_m": 1170, "forecast_elev_m": 980},
    {"id": "niseko_annupuri", "name_ja": "ニセコアンヌプリ国際スキー場", "name_en": "Niseko Annupuri International Ski Area", "region": "Hokkaido", "region_ja": "北海道", "pref": "Hokkaido", "pref_ja": "北海道", "lat": 42.8535, "lon": 140.6485, "base_m": 400, "summit_m": 1156, "forecast_elev_m": 1000},
    {"id": "niseko_moiwa", "name_ja": "ニセコモイワスキーリゾート", "name_en": "Niseko Moiwa Ski Resort", "region": "Hokkaido", "region_ja": "北海道", "pref": "Hokkaido", "pref_ja": "北海道", "lat": 42.8554, "lon": 140.6315, "base_m": 300, "summit_m": 800, "forecast_elev_m": 700},
    {"id": "rusutsu", "name_ja": "ルスツリゾート", "name_en": "Rusutsu Resort", "region": "Hokkaido", "region_ja": "北海道", "pref": "Hokkaido", "pref_ja": "北海道", "lat": 42.7309, "lon": 140.9197, "base_m": 400, "summit_m": 994, "forecast_elev_m": 850},
    {"id": "kiroro", "name_ja": "キロロスノーワールド", "name_en": "Kiroro Snow World", "region": "Hokkaido", "region_ja": "北海道", "pref": "Hokkaido", "pref_ja": "北海道", "lat": 43.0636, "lon": 140.9989, "base_m": 570, "summit_m": 1180, "forecast_elev_m": 1000},
    {"id": "iwanai", "name_ja": "IWANAI RESORT", "name_en": "Iwanai Resort", "region": "Hokkaido", "region_ja": "北海道", "pref": "Hokkaido", "pref_ja": "北海道", "lat": 42.9391, "lon": 140.5132, "base_m": 250, "summit_m": 1086, "forecast_elev_m": 900},
    {"id": "kutchan_asahigaoka", "name_ja": "倶知安町旭ヶ丘スキー場", "name_en": "Kutchan Asahigaoka Ski Area", "region": "Hokkaido", "region_ja": "北海道", "pref": "Hokkaido", "pref_ja": "北海道", "lat": 42.9008, "lon": 140.7313, "base_m": 190, "summit_m": 320, "forecast_elev_m": 290},
    {"id": "consadole_niki", "name_ja": "コンサドーレ仁木スキーパーク", "name_en": "Consadole Niki Ski Park", "region": "Hokkaido", "region_ja": "北海道", "pref": "Hokkaido", "pref_ja": "北海道", "lat": 43.1148, "lon": 140.7335, "base_m": 70, "summit_m": 220, "forecast_elev_m": 190},
    {"id": "teine", "name_ja": "サッポロテイネ", "name_en": "Sapporo Teine", "region": "Hokkaido", "region_ja": "北海道", "pref": "Hokkaido", "pref_ja": "北海道", "lat": 43.0867, "lon": 141.2042, "base_m": 340, "summit_m": 1023, "forecast_elev_m": 880},
    {"id": "sapporo_kokusai", "name_ja": "札幌国際スキー場", "name_en": "Sapporo Kokusai Ski Resort", "region": "Hokkaido", "region_ja": "北海道", "pref": "Hokkaido", "pref_ja": "北海道", "lat": 43.0730, "lon": 141.0702, "base_m": 630, "summit_m": 1100, "forecast_elev_m": 960},
    {"id": "sapporo_bankei", "name_ja": "さっぽろばんけいスキー場", "name_en": "Sapporo Bankei Ski Area", "region": "Hokkaido", "region_ja": "北海道", "pref": "Hokkaido", "pref_ja": "北海道", "lat": 43.0270, "lon": 141.2772, "base_m": 204, "summit_m": 482, "forecast_elev_m": 430},
    {"id": "sapporo_moiwa", "name_ja": "札幌藻岩山スキー場", "name_en": "Sapporo Moiwa Snow Square", "region": "Hokkaido", "region_ja": "北海道", "pref": "Hokkaido", "pref_ja": "北海道", "lat": 43.0155, "lon": 141.3284, "base_m": 223, "summit_m": 520, "forecast_elev_m": 460},
    {"id": "fus_snow", "name_ja": "フッズスノーエリア", "name_en": "Fu's Snow Area", "region": "Hokkaido", "region_ja": "北海道", "pref": "Hokkaido", "pref_ja": "北海道", "lat": 42.9502, "lon": 141.2760, "base_m": 215, "summit_m": 460, "forecast_elev_m": 410},
    {"id": "takino", "name_ja": "滝野スノーワールド", "name_en": "Takino Snow World", "region": "Hokkaido", "region_ja": "北海道", "pref": "Hokkaido", "pref_ja": "北海道", "lat": 42.9180, "lon": 141.3870, "base_m": 210, "summit_m": 265, "forecast_elev_m": 255},
    {"id": "asarigawa", "name_ja": "朝里川温泉スキー場", "name_en": "Asarigawa Onsen Ski Resort", "region": "Hokkaido", "region_ja": "北海道", "pref": "Hokkaido", "pref_ja": "北海道", "lat": 43.1385, "lon": 141.0293, "base_m": 135, "summit_m": 670, "forecast_elev_m": 580},
    {"id": "otaru_tenguyama", "name_ja": "小樽天狗山スキー場", "name_en": "Otaru Tenguyama Ski Resort", "region": "Hokkaido", "region_ja": "北海道", "pref": "Hokkaido", "pref_ja": "北海道", "lat": 43.1737, "lon": 140.9711, "base_m": 190, "summit_m": 532, "forecast_elev_m": 480},
    {"id": "snow_cruise_onze", "name_ja": "スノークルーズオーンズ", "name_en": "Snow Cruise Onze", "region": "Hokkaido", "region_ja": "北海道", "pref": "Hokkaido", "pref_ja": "北海道", "lat": 43.1439, "lon": 141.1278, "base_m": 110, "summit_m": 358, "forecast_elev_m": 310},
    {"id": "nakayama_toge", "name_ja": "中山峠スキー場", "name_en": "Nakayama Toge Ski Area", "region": "Hokkaido", "region_ja": "北海道", "pref": "Hokkaido", "pref_ja": "北海道", "lat": 42.8473, "lon": 141.0950, "base_m": 830, "summit_m": 1025, "forecast_elev_m": 980},
    {"id": "dynasty", "name_ja": "ダイナスティスキーリゾート", "name_en": "Dynasty Ski Resort", "region": "Hokkaido", "region_ja": "北海道", "pref": "Hokkaido", "pref_ja": "北海道", "lat": 42.9286, "lon": 141.4510, "base_m": 110, "summit_m": 260, "forecast_elev_m": 230},
    {"id": "ishikari_heigen", "name_ja": "石狩平原スキー場", "name_en": "Ishikari Heigen Ski Area", "region": "Hokkaido", "region_ja": "北海道", "pref": "Hokkaido", "pref_ja": "北海道", "lat": 43.2622, "lon": 141.5036, "base_m": 60, "summit_m": 210, "forecast_elev_m": 180},
    {"id": "eniwa", "name_ja": "恵庭市民スキー場", "name_en": "Eniwa Municipal Ski Area", "region": "Hokkaido", "region_ja": "北海道", "pref": "Hokkaido", "pref_ja": "北海道", "lat": 42.8455, "lon": 141.4879, "base_m": 130, "summit_m": 260, "forecast_elev_m": 230},
    {"id": "mount_racey", "name_ja": "マウントレースイスキー場", "name_en": "Mount Racey Ski Resort", "region": "Hokkaido", "region_ja": "北海道", "pref": "Hokkaido", "pref_ja": "北海道", "lat": 43.0466, "lon": 141.9796, "base_m": 305, "summit_m": 702, "forecast_elev_m": 620},
    {"id": "haginoyama", "name_ja": "岩見沢市萩の山市民スキー場", "name_en": "Iwamizawa Haginoyama Ski Area", "region": "Hokkaido", "region_ja": "北海道", "pref": "Hokkaido", "pref_ja": "北海道", "lat": 43.1649, "lon": 141.8098, "base_m": 110, "summit_m": 250, "forecast_elev_m": 220},
    {"id": "greenland_white_park", "name_ja": "北海道グリーンランドホワイトパーク", "name_en": "Hokkaido Greenland White Park", "region": "Hokkaido", "region_ja": "北海道", "pref": "Hokkaido", "pref_ja": "北海道", "lat": 43.1685, "lon": 141.7852, "base_m": 90, "summit_m": 210, "forecast_elev_m": 185},
    {"id": "bibai", "name_ja": "美唄国設スキー場", "name_en": "Bibai Kokusetsu Ski Resort", "region": "Hokkaido", "region_ja": "北海道", "pref": "Hokkaido", "pref_ja": "北海道", "lat": 43.3194, "lon": 141.9466, "base_m": 180, "summit_m": 450, "forecast_elev_m": 400},
    {"id": "katsurazawa", "name_ja": "桂沢国設スキー場", "name_en": "Katsurazawa Kokusetsu Ski Area", "region": "Hokkaido", "region_ja": "北海道", "pref": "Hokkaido", "pref_ja": "北海道", "lat": 43.2490, "lon": 141.9794, "base_m": 220, "summit_m": 430, "forecast_elev_m": 390},
    {"id": "kamoidake", "name_ja": "かもい岳スキー場", "name_en": "Kamoidake Ski Resort", "region": "Hokkaido", "region_ja": "北海道", "pref": "Hokkaido", "pref_ja": "北海道", "lat": 43.5201, "lon": 142.0132, "base_m": 180, "summit_m": 467, "forecast_elev_m": 410},
    {"id": "kita_naganuma", "name_ja": "北長沼スキー場", "name_en": "Kita-Naganuma Ski Area", "region": "Hokkaido", "region_ja": "北海道", "pref": "Hokkaido", "pref_ja": "北海道", "lat": 43.0382, "lon": 141.7430, "base_m": 90, "summit_m": 275, "forecast_elev_m": 240},
    {"id": "abira_anpeizan", "name_ja": "安平町安平山スキー場", "name_en": "Abira Anpeizan Ski Area", "region": "Hokkaido", "region_ja": "北海道", "pref": "Hokkaido", "pref_ja": "北海道", "lat": 42.8648, "lon": 141.7968, "base_m": 90, "summit_m": 230, "forecast_elev_m": 200},
    {"id": "sanlaiva", "name_ja": "カルルス温泉サンライバスキー場", "name_en": "Karurusu Onsen Sanlaiva Ski Area", "region": "Hokkaido", "region_ja": "北海道", "pref": "Hokkaido", "pref_ja": "北海道", "lat": 42.5217, "lon": 141.1046, "base_m": 340, "summit_m": 596, "forecast_elev_m": 540},
    {"id": "orofure", "name_ja": "オロフレスキー場", "name_en": "Orofure Ski Area", "region": "Hokkaido", "region_ja": "北海道", "pref": "Hokkaido", "pref_ja": "北海道", "lat": 42.5578, "lon": 140.9857, "base_m": 410, "summit_m": 543, "forecast_elev_m": 510},
    {"id": "danpara", "name_ja": "室蘭市だんパラスキー場", "name_en": "Muroran Danpara Ski Area", "region": "Hokkaido", "region_ja": "北海道", "pref": "Hokkaido", "pref_ja": "北海道", "lat": 42.4162, "lon": 141.0025, "base_m": 180, "summit_m": 410, "forecast_elev_m": 360},
    {"id": "hidaka_kokusai", "name_ja": "日高国際スキー場", "name_en": "Hidaka Kokusai Ski Resort", "region": "Hokkaido", "region_ja": "北海道", "pref": "Hokkaido", "pref_ja": "北海道", "lat": 42.8935, "lon": 142.4445, "base_m": 254, "summit_m": 754, "forecast_elev_m": 660},
    {"id": "furano", "name_ja": "富良野スキー場", "name_en": "Furano Ski Resort", "region": "Hokkaido", "region_ja": "北海道", "pref": "Hokkaido", "pref_ja": "北海道", "lat": 43.3326, "lon": 142.3281, "base_m": 235, "summit_m": 1074, "forecast_elev_m": 900},
    {"id": "kamui", "name_ja": "カムイスキーリンクス", "name_en": "Kamui Ski Links", "region": "Hokkaido", "region_ja": "北海道", "pref": "Hokkaido", "pref_ja": "北海道", "lat": 43.7009, "lon": 142.1993, "base_m": 150, "summit_m": 751, "forecast_elev_m": 650},
    {"id": "pippu", "name_ja": "ぴっぷスキー場", "name_en": "Pippu Ski Resort", "region": "Hokkaido", "region_ja": "北海道", "pref": "Hokkaido", "pref_ja": "北海道", "lat": 43.9331, "lon": 142.4998, "base_m": 310, "summit_m": 640, "forecast_elev_m": 574},
    {"id": "canmore", "name_ja": "キャンモアスキービレッジ", "name_en": "Canmore Ski Village", "region": "Hokkaido", "region_ja": "北海道", "pref": "Hokkaido", "pref_ja": "北海道", "lat": 43.7304, "lon": 142.5388, "base_m": 249, "summit_m": 495, "forecast_elev_m": 446},
    {"id": "santa_present_park", "name_ja": "サンタプレゼントパーク", "name_en": "Santa Present Park", "region": "Hokkaido", "region_ja": "北海道", "pref": "Hokkaido", "pref_ja": "北海道", "lat": 43.7609, "lon": 142.3026, "base_m": 163, "summit_m": 323, "forecast_elev_m": 291},
    {"id": "minamifurano", "name_ja": "国設南ふらのスキー場", "name_en": "Minamifurano Ski Area", "region": "Hokkaido", "region_ja": "北海道", "pref": "Hokkaido", "pref_ja": "北海道", "lat": 43.1598, "lon": 142.5587, "base_m": 384, "summit_m": 599, "forecast_elev_m": 556},
    {"id": "kamifurano_hinode", "name_ja": "日の出スキー場", "name_en": "Kamifurano Hinode Ski Area", "region": "Hokkaido", "region_ja": "北海道", "pref": "Hokkaido", "pref_ja": "北海道", "lat": 43.4634, "lon": 142.4815, "base_m": 248, "summit_m": 277, "forecast_elev_m": 271},
    {"id": "nakafurano_hokusei", "name_ja": "中富良野町北星スキー場", "name_en": "Nakafurano Hokusei Ski Area", "region": "Hokkaido", "region_ja": "北海道", "pref": "Hokkaido", "pref_ja": "北海道", "lat": 43.4116, "lon": 142.4204, "base_m": 259, "summit_m": 334, "forecast_elev_m": 319},
    {"id": "asahidake", "name_ja": "大雪山旭岳ロープウェイ", "name_en": "Asahidake Ropeway", "region": "Hokkaido", "region_ja": "北海道", "pref": "Hokkaido", "pref_ja": "北海道", "lat": 43.6574, "lon": 142.8118, "base_m": 1100, "summit_m": 1600, "forecast_elev_m": 1500},
    {"id": "kurodake", "name_ja": "大雪山層雲峡黒岳スキー場", "name_en": "Daisetsuzan Sounkyo Kurodake Ski Resort", "region": "Hokkaido", "region_ja": "北海道", "pref": "Hokkaido", "pref_ja": "北海道", "lat": 43.7176, "lon": 142.9436, "base_m": 1300, "summit_m": 1520, "forecast_elev_m": 1450},
    {"id": "nayoro_piyashiri", "name_ja": "名寄ピヤシリスキー場", "name_en": "Nayoro Piyashiri Ski Resort", "region": "Hokkaido", "region_ja": "北海道", "pref": "Hokkaido", "pref_ja": "北海道", "lat": 44.4044, "lon": 142.5134, "base_m": 302, "summit_m": 752, "forecast_elev_m": 662},
    {"id": "shibetsu_hinata", "name_ja": "士別市日向スキー場", "name_en": "Shibetsu Hinata Ski Area", "region": "Hokkaido", "region_ja": "北海道", "pref": "Hokkaido", "pref_ja": "北海道", "lat": 44.2656, "lon": 142.3438, "base_m": 182, "summit_m": 387, "forecast_elev_m": 346},
    {"id": "wassamu_higashiyama", "name_ja": "和寒東山スキー場", "name_en": "Wassamu Higashiyama Ski Area", "region": "Hokkaido", "region_ja": "北海道", "pref": "Hokkaido", "pref_ja": "北海道", "lat": 44.0341, "lon": 142.4137, "base_m": 153, "summit_m": 273, "forecast_elev_m": 249},
    {"id": "horotachi", "name_ja": "ほろたちスキー場", "name_en": "Horotachi Ski Area", "region": "Hokkaido", "region_ja": "北海道", "pref": "Hokkaido", "pref_ja": "北海道", "lat": 44.0153, "lon": 142.1356, "base_m": 291, "summit_m": 498, "forecast_elev_m": 457},
    {"id": "bifuka", "name_ja": "美深スキー場", "name_en": "Bifuka Ski Area", "region": "Hokkaido", "region_ja": "北海道", "pref": "Hokkaido", "pref_ja": "北海道", "lat": 44.4883, "lon": 142.3595, "base_m": 86, "summit_m": 144, "forecast_elev_m": 132},
    {"id": "otoifuji", "name_ja": "音威富士スキー場", "name_en": "Otoifuji Ski Area", "region": "Hokkaido", "region_ja": "北海道", "pref": "Hokkaido", "pref_ja": "北海道", "lat": 44.7205, "lon": 142.2800, "base_m": 210, "summit_m": 397, "forecast_elev_m": 360},
    {"id": "wakkanai_komadori", "name_ja": "稚内市こまどりスキー場", "name_en": "Wakkanai Komadori Ski Area", "region": "Hokkaido", "region_ja": "北海道", "pref": "Hokkaido", "pref_ja": "北海道", "lat": 45.3868, "lon": 141.6871, "base_m": 48, "summit_m": 97, "forecast_elev_m": 87},
    {"id": "toyotomi_onsen", "name_ja": "豊富温泉スキー場", "name_en": "Toyotomi Onsen Ski Area", "region": "Hokkaido", "region_ja": "北海道", "pref": "Hokkaido", "pref_ja": "北海道", "lat": 45.0740, "lon": 141.8420, "base_m": 38, "summit_m": 154, "forecast_elev_m": 131},
    {"id": "tomamu", "name_ja": "星野リゾート トマム スキー場", "name_en": "Hoshino Resorts TOMAMU Ski Resort", "region": "Hokkaido", "region_ja": "北海道", "pref": "Hokkaido", "pref_ja": "北海道", "lat": 43.0702, "lon": 142.6114, "base_m": 540, "summit_m": 1239, "forecast_elev_m": 1050},
    {"id": "sahoro", "name_ja": "サホロリゾートスキー場", "name_en": "Sahoro Resort Ski Area", "region": "Hokkaido", "region_ja": "北海道", "pref": "Hokkaido", "pref_ja": "北海道", "lat": 43.1717, "lon": 142.8043, "base_m": 410, "summit_m": 1030, "forecast_elev_m": 880},
    {"id": "nukabira", "name_ja": "ぬかびら源泉郷スキー場", "name_en": "Nukabira Gensenkyo Ski Area", "region": "Hokkaido", "region_ja": "北海道", "pref": "Hokkaido", "pref_ja": "北海道", "lat": 43.3639, "lon": 143.1870, "base_m": 580, "summit_m": 1240, "forecast_elev_m": 1108},
    {"id": "shintokuyama", "name_ja": "新得山スキー場", "name_en": "Shintokuyama Ski Area", "region": "Hokkaido", "region_ja": "北海道", "pref": "Hokkaido", "pref_ja": "北海道", "lat": 43.0931, "lon": 142.8312, "base_m": 190, "summit_m": 446, "forecast_elev_m": 395},
    {"id": "memuro", "name_ja": "メムロスキー場", "name_en": "Memuro Ski Resort", "region": "Hokkaido", "region_ja": "北海道", "pref": "Hokkaido", "pref_ja": "北海道", "lat": 42.8308, "lon": 142.9885, "base_m": 168, "summit_m": 321, "forecast_elev_m": 290},
    {"id": "makubetsu_akenogaoka", "name_ja": "幕別町明野ヶ丘スキー場", "name_en": "Makubetsu Akenogaoka Ski Area", "region": "Hokkaido", "region_ja": "北海道", "pref": "Hokkaido", "pref_ja": "北海道", "lat": 42.8971, "lon": 143.3720, "base_m": 51, "summit_m": 108, "forecast_elev_m": 97},
    {"id": "churui_hakugindai", "name_ja": "幕別町忠類白銀台スキー場", "name_en": "Churui Hakugindai Ski Area", "region": "Hokkaido", "region_ja": "北海道", "pref": "Hokkaido", "pref_ja": "北海道", "lat": 42.5636, "lon": 143.3100, "base_m": 90, "summit_m": 212, "forecast_elev_m": 188},
    {"id": "akan_utara", "name_ja": "国設阿寒湖畔スキー場ウタラ", "name_en": "Lake Akan Ski Area Utara", "region": "Hokkaido", "region_ja": "北海道", "pref": "Hokkaido", "pref_ja": "北海道", "lat": 43.4242, "lon": 144.0846, "base_m": 465, "summit_m": 745, "forecast_elev_m": 689},
    {"id": "akan_royal_valley", "name_ja": "阿寒ロイヤルバレイスキー場", "name_en": "Akan Royal Valley Ski Area", "region": "Hokkaido", "region_ja": "北海道", "pref": "Hokkaido", "pref_ja": "北海道", "lat": 43.1056, "lon": 144.1338, "base_m": 39, "summit_m": 147, "forecast_elev_m": 125},
    {"id": "northern_arc", "name_ja": "ノーザンアークリゾートスキー場", "name_en": "Northern Arc Resort Ski Area", "region": "Hokkaido", "region_ja": "北海道", "pref": "Hokkaido", "pref_ja": "北海道", "lat": 43.8680, "lon": 143.9267, "base_m": 86, "summit_m": 304, "forecast_elev_m": 260},
    {"id": "kitami_wakamatsu", "name_ja": "北見若松市民スキー場", "name_en": "Kitami Wakamatsu Ski Area", "region": "Hokkaido", "region_ja": "北海道", "pref": "Hokkaido", "pref_ja": "北海道", "lat": 43.7552, "lon": 143.9212, "base_m": 145, "summit_m": 312, "forecast_elev_m": 279},
    {"id": "abashiri_lake_view", "name_ja": "網走レークビュースキー場", "name_en": "Abashiri Lake View Ski Area", "region": "Hokkaido", "region_ja": "北海道", "pref": "Hokkaido", "pref_ja": "北海道", "lat": 43.9883, "lon": 144.2240, "base_m": 26, "summit_m": 206, "forecast_elev_m": 170},
    {"id": "engaru_rock_valley", "name_ja": "えんがるロックバレースキー場", "name_en": "Engaru Rock Valley Ski Area", "region": "Hokkaido", "region_ja": "北海道", "pref": "Hokkaido", "pref_ja": "北海道", "lat": 44.0219, "lon": 143.4958, "base_m": 140, "summit_m": 410, "forecast_elev_m": 356},
    {"id": "mombetsu_oyama", "name_ja": "紋別市営大山スキー場", "name_en": "Mombetsu Oyama Ski Area", "region": "Hokkaido", "region_ja": "北海道", "pref": "Hokkaido", "pref_ja": "北海道", "lat": 44.3479, "lon": 143.3325, "base_m": 102, "summit_m": 335, "forecast_elev_m": 288},
    {"id": "shari_unabetsu", "name_ja": "斜里町ウナベツスキー場", "name_en": "Shari Unabetsu Ski Area", "region": "Hokkaido", "region_ja": "北海道", "pref": "Hokkaido", "pref_ja": "北海道", "lat": 43.9258, "lon": 144.8088, "base_m": 59, "summit_m": 225, "forecast_elev_m": 192},
    {"id": "hakodate_nanae", "name_ja": "函館七飯スノーパーク", "name_en": "Hakodate Nanae Snow Park", "region": "Hokkaido", "region_ja": "北海道", "pref": "Hokkaido", "pref_ja": "北海道", "lat": 41.9732, "lon": 140.7596, "base_m": 331, "summit_m": 980, "forecast_elev_m": 850},
    {"id": "greenpia_onuma", "name_ja": "グリーンピア大沼スキー場", "name_en": "Greenpia Onuma Ski Area", "region": "Hokkaido", "region_ja": "北海道", "pref": "Hokkaido", "pref_ja": "北海道", "lat": 42.0010, "lon": 140.6015, "base_m": 187, "summit_m": 427, "forecast_elev_m": 379},
    {"id": "imakane_pirika", "name_ja": "今金町ピリカスキー場", "name_en": "Imakane Pirika Ski Area", "region": "Hokkaido", "region_ja": "北海道", "pref": "Hokkaido", "pref_ja": "北海道", "lat": 42.4638, "lon": 140.2031, "base_m": 173, "summit_m": 453, "forecast_elev_m": 397},
    {"id": "yakumo", "name_ja": "八雲町営スキー場", "name_en": "Yakumo Municipal Ski Area", "region": "Hokkaido", "region_ja": "北海道", "pref": "Hokkaido", "pref_ja": "北海道", "lat": 42.2127, "lon": 140.2367, "base_m": 117, "summit_m": 247, "forecast_elev_m": 221},
    {"id": "usujiri", "name_ja": "臼尻スキー場", "name_en": "Usujiri Ski Area", "region": "Hokkaido", "region_ja": "北海道", "pref": "Hokkaido", "pref_ja": "北海道", "lat": 41.9300, "lon": 140.9385, "base_m": 69, "summit_m": 149, "forecast_elev_m": 133},
    {"id": "shiriuchi", "name_ja": "知内町営スキー場", "name_en": "Shiriuchi Municipal Ski Area", "region": "Hokkaido", "region_ja": "北海道", "pref": "Hokkaido", "pref_ja": "北海道", "lat": 41.5936, "lon": 140.4062, "base_m": 40, "summit_m": 140, "forecast_elev_m": 120},

    # =========================================================================
    # TOHOKU 東北 (93 resorts across 6 prefectures)
    # =========================================================================
    {"id": "hakkoda", "name_ja": "八甲田ロープウェー", "name_en": "Hakkoda Ropeway", "region": "Tohoku", "region_ja": "東北", "pref": "Aomori", "pref_ja": "青森県", "lat": 40.6815, "lon": 140.8464, "base_m": 667, "summit_m": 1324, "forecast_elev_m": 1250},
    {"id": "iwaki", "name_ja": "青森スプリング・スキーリゾート", "name_en": "Aomori Spring Ski Resort", "region": "Tohoku", "region_ja": "東北", "pref": "Aomori", "pref_ja": "青森県", "lat": 40.6859, "lon": 140.2829, "base_m": 380, "summit_m": 1247, "forecast_elev_m": 1100},
    {"id": "owani_onsen", "name_ja": "大鰐温泉スキー場", "name_en": "Owani Onsen Ski Resort", "region": "Tohoku", "region_ja": "東北", "pref": "Aomori", "pref_ja": "青森県", "lat": 40.5102, "lon": 140.5789, "base_m": 100, "summit_m": 533, "forecast_elev_m": 440},
    {"id": "moya_hills", "name_ja": "モヤヒルズ", "name_en": "Moya Hills", "region": "Tohoku", "region_ja": "東北", "pref": "Aomori", "pref_ja": "青森県", "lat": 40.7330, "lon": 140.7966, "base_m": 250, "summit_m": 540, "forecast_elev_m": 470},
    {"id": "iwaki_hyakuzawa", "name_ja": "岩木山百沢スキー場", "name_en": "Mt. Iwaki Hyakuzawa Ski Area", "region": "Tohoku", "region_ja": "東北", "pref": "Aomori", "pref_ja": "青森県", "lat": 40.6349, "lon": 140.3275, "base_m": 356, "summit_m": 784, "forecast_elev_m": 690},
    {"id": "soma_romantopia", "name_ja": "そうまロマントピアスキー場", "name_en": "Soma Romantopia Ski Area", "region": "Tohoku", "region_ja": "東北", "pref": "Aomori", "pref_ja": "青森県", "lat": 40.5739, "lon": 140.3914, "base_m": 100, "summit_m": 180, "forecast_elev_m": 160},
    {"id": "oirase_onsen", "name_ja": "奥入瀬渓流温泉スキー場", "name_en": "Oirase Gorge Onsen Ski Area", "region": "Tohoku", "region_ja": "東北", "pref": "Aomori", "pref_ja": "青森県", "lat": 40.5855, "lon": 140.9835, "base_m": 400, "summit_m": 620, "forecast_elev_m": 570},
    {"id": "kamafuseyama", "name_ja": "むつ市釜臥山スキー場", "name_en": "Mutsu Kamafuseyama Ski Area", "region": "Tohoku", "region_ja": "東北", "pref": "Aomori", "pref_ja": "青森県", "lat": 41.2667, "lon": 141.1341, "base_m": 150, "summit_m": 430, "forecast_elev_m": 370},
    {"id": "shichinohe", "name_ja": "七戸町営スキー場", "name_en": "Shichinohe Municipal Ski Area", "region": "Tohoku", "region_ja": "東北", "pref": "Aomori", "pref_ja": "青森県", "lat": 40.6993, "lon": 141.0977, "base_m": 80, "summit_m": 200, "forecast_elev_m": 175},
    {"id": "yogoshiyama", "name_ja": "夜越山スキー場", "name_en": "Yogoshiyama Ski Area", "region": "Tohoku", "region_ja": "東北", "pref": "Aomori", "pref_ja": "青森県", "lat": 40.9197, "lon": 140.9841, "base_m": 50, "summit_m": 180, "forecast_elev_m": 155},
    {"id": "soyumura_229", "name_ja": "創遊村229スキーランド", "name_en": "Soyumura 229 Ski Land", "region": "Tohoku", "region_ja": "東北", "pref": "Aomori", "pref_ja": "青森県", "lat": 40.3648, "lon": 141.0717, "base_m": 300, "summit_m": 520, "forecast_elev_m": 470},
    {"id": "appi", "name_ja": "安比高原スキー場", "name_en": "APPI Kogen Ski Resort", "region": "Tohoku", "region_ja": "東北", "pref": "Iwate", "pref_ja": "岩手県", "lat": 39.9872, "lon": 140.9583, "base_m": 500, "summit_m": 1304, "forecast_elev_m": 1150},
    {"id": "hachimantai", "name_ja": "八幡平リゾート パノラマスキー場", "name_en": "Hachimantai Resort Panorama", "region": "Tohoku", "region_ja": "東北", "pref": "Iwate", "pref_ja": "岩手県", "lat": 39.8840, "lon": 140.9775, "base_m": 560, "summit_m": 1000, "forecast_elev_m": 900},
    {"id": "hachimantai_shimokura", "name_ja": "八幡平リゾート 下倉スキー場", "name_en": "Hachimantai Resort Shimokura", "region": "Tohoku", "region_ja": "東北", "pref": "Iwate", "pref_ja": "岩手県", "lat": 39.8954, "lon": 140.9408, "base_m": 580, "summit_m": 1130, "forecast_elev_m": 1000},
    {"id": "amihari_onsen", "name_ja": "網張温泉スキー場", "name_en": "Amihari Onsen Ski Resort", "region": "Tohoku", "region_ja": "東北", "pref": "Iwate", "pref_ja": "岩手県", "lat": 39.8277, "lon": 140.9357, "base_m": 760, "summit_m": 1308, "forecast_elev_m": 1180},
    {"id": "iwate_kogen", "name_ja": "岩手高原スノーパーク", "name_en": "Iwate Kogen Snow Park", "region": "Tohoku", "region_ja": "東北", "pref": "Iwate", "pref_ja": "岩手県", "lat": 39.8225, "lon": 140.9656, "base_m": 630, "summit_m": 1213, "forecast_elev_m": 1050},
    {"id": "shizukuishi", "name_ja": "雫石スキー場", "name_en": "Shizukuishi Ski Resort", "region": "Tohoku", "region_ja": "東北", "pref": "Iwate", "pref_ja": "岩手県", "lat": 39.7844, "lon": 140.9203, "base_m": 440, "summit_m": 1170, "forecast_elev_m": 980},
    {"id": "geto", "name_ja": "夏油高原スキー場", "name_en": "Geto Kogen Ski Resort", "region": "Tohoku", "region_ja": "東北", "pref": "Iwate", "pref_ja": "岩手県", "lat": 39.2360, "lon": 140.9058, "base_m": 640, "summit_m": 1070, "forecast_elev_m": 980},
    {"id": "okunakayama", "name_ja": "奥中山高原スキー場", "name_en": "Okunakayama Kogen Ski Resort", "region": "Tohoku", "region_ja": "東北", "pref": "Iwate", "pref_ja": "岩手県", "lat": 40.0860, "lon": 141.1791, "base_m": 650, "summit_m": 1018, "forecast_elev_m": 940},
    {"id": "kunimidaira", "name_ja": "国見平スキー場", "name_en": "Kunimidaira Ski Area", "region": "Tohoku", "region_ja": "東北", "pref": "Iwate", "pref_ja": "岩手県", "lat": 39.0540, "lon": 140.9690, "base_m": 400, "summit_m": 669, "forecast_elev_m": 610},
    {"id": "namari_onsen", "name_ja": "鉛温泉スキー場", "name_en": "Namari Onsen Ski Area", "region": "Tohoku", "region_ja": "東北", "pref": "Iwate", "pref_ja": "岩手県", "lat": 39.4587, "lon": 140.9923, "base_m": 223, "summit_m": 467, "forecast_elev_m": 415},
    {"id": "tayama", "name_ja": "田山スキー場", "name_en": "Tayama Ski Area", "region": "Tohoku", "region_ja": "東北", "pref": "Iwate", "pref_ja": "岩手県", "lat": 40.1347, "lon": 140.9515, "base_m": 315, "summit_m": 585, "forecast_elev_m": 525},
    {"id": "hiraniwa", "name_ja": "平庭高原スキー場", "name_en": "Hiraniwa Kogen Ski Area", "region": "Tohoku", "region_ja": "東北", "pref": "Iwate", "pref_ja": "岩手県", "lat": 40.0847, "lon": 141.5050, "base_m": 700, "summit_m": 910, "forecast_elev_m": 860},
    {"id": "akabane", "name_ja": "赤羽根スキー場", "name_en": "Akabane Ski Area", "region": "Tohoku", "region_ja": "東北", "pref": "Iwate", "pref_ja": "岩手県", "lat": 39.2468, "lon": 141.5939, "base_m": 540, "summit_m": 700, "forecast_elev_m": 660},
    {"id": "yuda_ski", "name_ja": "町営湯田スキー場", "name_en": "Yuda Municipal Ski Area", "region": "Tohoku", "region_ja": "東北", "pref": "Iwate", "pref_ja": "岩手県", "lat": 39.3398, "lon": 140.7867, "base_m": 265, "summit_m": 457, "forecast_elev_m": 415},
    {"id": "shigarai", "name_ja": "志賀来スキー場", "name_en": "Shigarai Ski Area", "region": "Tohoku", "region_ja": "東北", "pref": "Iwate", "pref_ja": "岩手県", "lat": 39.3974, "lon": 140.7722, "base_m": 270, "summit_m": 410, "forecast_elev_m": 380},
    {"id": "matsurube", "name_ja": "祭畤スノーランド", "name_en": "Matsurube Snow Land", "region": "Tohoku", "region_ja": "東北", "pref": "Iwate", "pref_ja": "岩手県", "lat": 39.0117, "lon": 140.8633, "base_m": 380, "summit_m": 520, "forecast_elev_m": 490},
    {"id": "ani", "name_ja": "森吉山 阿仁スキー場", "name_en": "Mt. Moriyoshi Ani Ski Resort", "region": "Tohoku", "region_ja": "東北", "pref": "Akita", "pref_ja": "秋田県", "lat": 39.9648, "lon": 140.5086, "base_m": 535, "summit_m": 1167, "forecast_elev_m": 1050},
    {"id": "nyuto", "name_ja": "たざわ湖スキー場", "name_en": "Tazawako Ski Resort", "region": "Tohoku", "region_ja": "東北", "pref": "Akita", "pref_ja": "秋田県", "lat": 39.7624, "lon": 140.7706, "base_m": 578, "summit_m": 1186, "forecast_elev_m": 1050},
    {"id": "akita_hachimantai", "name_ja": "秋田八幡平スキー場", "name_en": "Akita Hachimantai Ski Resort", "region": "Tohoku", "region_ja": "東北", "pref": "Akita", "pref_ja": "秋田県", "lat": 39.9770, "lon": 140.8087, "base_m": 950, "summit_m": 1200, "forecast_elev_m": 1140},
    {"id": "jeunesse_kurikoma", "name_ja": "ジュネス栗駒スキー場", "name_en": "Jeunesse Kurikoma Ski Resort", "region": "Tohoku", "region_ja": "東北", "pref": "Akita", "pref_ja": "秋田県", "lat": 39.1601, "lon": 140.7272, "base_m": 395, "summit_m": 770, "forecast_elev_m": 690},
    {"id": "chokai_yashima", "name_ja": "鳥海高原矢島スキー場", "name_en": "Chokai Kogen Yashima Ski Area", "region": "Tohoku", "region_ja": "東北", "pref": "Akita", "pref_ja": "秋田県", "lat": 39.1887, "lon": 140.0851, "base_m": 480, "summit_m": 700, "forecast_elev_m": 650},
    {"id": "taiheizan_opas", "name_ja": "太平山スキー場オーパス", "name_en": "Taiheizan Ski Resort Opas", "region": "Tohoku", "region_ja": "東北", "pref": "Akita", "pref_ja": "秋田県", "lat": 39.7874, "lon": 140.2196, "base_m": 135, "summit_m": 330, "forecast_elev_m": 290},
    {"id": "kyowa_ski", "name_ja": "協和スキー場", "name_en": "Kyowa Ski Area", "region": "Tohoku", "region_ja": "東北", "pref": "Akita", "pref_ja": "秋田県", "lat": 39.6770, "lon": 140.4021, "base_m": 200, "summit_m": 420, "forecast_elev_m": 375},
    {"id": "odai_ski", "name_ja": "大台スキー場", "name_en": "Odai Ski Area", "region": "Tohoku", "region_ja": "東北", "pref": "Akita", "pref_ja": "秋田県", "lat": 39.5191, "lon": 140.6597, "base_m": 180, "summit_m": 370, "forecast_elev_m": 330},
    {"id": "inakawa_ski", "name_ja": "稲川スキー場", "name_en": "Inakawa Ski Area", "region": "Tohoku", "region_ja": "東北", "pref": "Akita", "pref_ja": "秋田県", "lat": 39.1700, "lon": 140.5400, "base_m": 150, "summit_m": 280, "forecast_elev_m": 250},
    {"id": "tengamori", "name_ja": "天下森スキー場", "name_en": "Tengamori Ski Area", "region": "Tohoku", "region_ja": "東北", "pref": "Akita", "pref_ja": "秋田県", "lat": 39.1590, "lon": 140.6177, "base_m": 240, "summit_m": 410, "forecast_elev_m": 375},
    {"id": "hanawa_ski", "name_ja": "花輪スキー場", "name_en": "Hanawa Ski Area", "region": "Tohoku", "region_ja": "東北", "pref": "Akita", "pref_ja": "秋田県", "lat": 40.1879, "lon": 140.8223, "base_m": 230, "summit_m": 460, "forecast_elev_m": 410},
    {"id": "suishozan", "name_ja": "水晶山ファミリースキー場", "name_en": "Suishozan Family Ski Area", "region": "Tohoku", "region_ja": "東北", "pref": "Akita", "pref_ja": "秋田県", "lat": 40.1787, "lon": 140.7647, "base_m": 265, "summit_m": 476, "forecast_elev_m": 430},
    {"id": "takkonomori", "name_ja": "達子森スキー場", "name_en": "Takkonomori Ski Area", "region": "Tohoku", "region_ja": "東北", "pref": "Akita", "pref_ja": "秋田県", "lat": 40.2262, "lon": 140.5658, "base_m": 70, "summit_m": 207, "forecast_elev_m": 175},
    {"id": "yakushiyama", "name_ja": "薬師山スキー場", "name_en": "Yakushiyama Ski Area", "region": "Tohoku", "region_ja": "東北", "pref": "Akita", "pref_ja": "秋田県", "lat": 40.2124, "lon": 140.2772, "base_m": 60, "summit_m": 180, "forecast_elev_m": 155},
    {"id": "gosannen", "name_ja": "後三年スキー場", "name_en": "Gosannen Ski Area", "region": "Tohoku", "region_ja": "東北", "pref": "Akita", "pref_ja": "秋田県", "lat": 39.3608, "lon": 140.5482, "base_m": 55, "summit_m": 165, "forecast_elev_m": 140},
    {"id": "gorinzaka", "name_ja": "五輪坂スキー場", "name_en": "Gorinzaka Ski Area", "region": "Tohoku", "region_ja": "東北", "pref": "Akita", "pref_ja": "秋田県", "lat": 39.2175, "lon": 140.3970, "base_m": 75, "summit_m": 195, "forecast_elev_m": 170},
    {"id": "gassan", "name_ja": "月山スキー場", "name_en": "Gassan Ski Resort (Spring/Summer)", "region": "Tohoku", "region_ja": "東北", "pref": "Yamagata", "pref_ja": "山形県", "lat": 38.5277, "lon": 140.0082, "base_m": 1150, "summit_m": 1670, "forecast_elev_m": 1550},
    {"id": "zao", "name_ja": "蔵王温泉スキー場", "name_en": "Zao Onsen Ski Resort", "region": "Tohoku", "region_ja": "東北", "pref": "Yamagata", "pref_ja": "山形県", "lat": 38.1613, "lon": 140.4077, "base_m": 780, "summit_m": 1661, "forecast_elev_m": 1450},
    {"id": "zao_liza", "name_ja": "蔵王ライザワールド", "name_en": "Zao Liza World", "region": "Tohoku", "region_ja": "東北", "pref": "Yamagata", "pref_ja": "山形県", "lat": 38.1240, "lon": 140.4114, "base_m": 1020, "summit_m": 1446, "forecast_elev_m": 1340},
    {"id": "zao_sarukura", "name_ja": "蔵王猿倉スキー場", "name_en": "Zao Sarukura Ski Area (Ski-Only)", "region": "Tohoku", "region_ja": "東北", "pref": "Yamagata", "pref_ja": "山形県", "lat": 38.1272, "lon": 140.3782, "base_m": 710, "summit_m": 880, "forecast_elev_m": 840},
    {"id": "jungle_jungle", "name_ja": "黒伏高原スノーパーク ジャングル・ジャングル", "name_en": "Kurobushi Kogen Snow Park Jungle Jungle", "region": "Tohoku", "region_ja": "東北", "pref": "Yamagata", "pref_ja": "山形県", "lat": 38.4381, "lon": 140.5391, "base_m": 630, "summit_m": 1030, "forecast_elev_m": 930},
    {"id": "tendo_kogen", "name_ja": "天童高原スキー場", "name_en": "Tendo Kogen Ski Area", "region": "Tohoku", "region_ja": "東北", "pref": "Yamagata", "pref_ja": "山形県", "lat": 38.3455, "lon": 140.4844, "base_m": 600, "summit_m": 690, "forecast_elev_m": 670},
    {"id": "hanagasa_kogen", "name_ja": "花笠高原スキー場", "name_en": "Hanagasa Kogen Ski Area", "region": "Tohoku", "region_ja": "東北", "pref": "Yamagata", "pref_ja": "山形県", "lat": 38.5320, "lon": 140.5098, "base_m": 300, "summit_m": 450, "forecast_elev_m": 415},
    {"id": "asahi_shizenkan", "name_ja": "Asahi自然観スノーパーク", "name_en": "Asahi Shizenkan Snow Park", "region": "Tohoku", "region_ja": "東北", "pref": "Yamagata", "pref_ja": "山形県", "lat": 38.3059, "lon": 140.0472, "base_m": 580, "summit_m": 820, "forecast_elev_m": 760},
    {"id": "nishikawa_ski", "name_ja": "西川町民スキー場", "name_en": "Nishikawa Municipal Ski Area", "region": "Tohoku", "region_ja": "東北", "pref": "Yamagata", "pref_ja": "山形県", "lat": 38.4383, "lon": 140.1261, "base_m": 220, "summit_m": 420, "forecast_elev_m": 370},
    {"id": "yunodai", "name_ja": "湯ノ台スキー場", "name_en": "Yunodai Ski Area", "region": "Tohoku", "region_ja": "東北", "pref": "Yamagata", "pref_ja": "山形県", "lat": 38.6102, "lon": 140.1840, "base_m": 350, "summit_m": 510, "forecast_elev_m": 470},
    {"id": "kamuro", "name_ja": "グリーンバレー神室スキー場", "name_en": "Green Valley Kamuro Ski Area", "region": "Tohoku", "region_ja": "東北", "pref": "Yamagata", "pref_ja": "山形県", "lat": 38.9199, "lon": 140.3942, "base_m": 310, "summit_m": 510, "forecast_elev_m": 460},
    {"id": "yamagata_akakura", "name_ja": "やまがた赤倉温泉スキー場", "name_en": "Yamagata Akakura Onsen Ski Resort", "region": "Tohoku", "region_ja": "東北", "pref": "Yamagata", "pref_ja": "山形県", "lat": 38.7001, "lon": 140.5454, "base_m": 300, "summit_m": 602, "forecast_elev_m": 525},
    {"id": "shinjo_ski", "name_ja": "新庄市民スキー場", "name_en": "Shinjo Municipal Ski Area", "region": "Tohoku", "region_ja": "東北", "pref": "Yamagata", "pref_ja": "山形県", "lat": 38.7958, "lon": 140.3603, "base_m": 210, "summit_m": 350, "forecast_elev_m": 315},
    {"id": "akiyama_ski", "name_ja": "秋山スキー場", "name_en": "Akiyama Ski Area", "region": "Tohoku", "region_ja": "東北", "pref": "Yamagata", "pref_ja": "山形県", "lat": 38.8660, "lon": 140.2420, "base_m": 120, "summit_m": 210, "forecast_elev_m": 190},
    {"id": "tengendai", "name_ja": "天元台高原スキー場", "name_en": "Tengendai Kogen Ski Resort", "region": "Tohoku", "region_ja": "東北", "pref": "Yamagata", "pref_ja": "山形県", "lat": 37.7747, "lon": 140.1356, "base_m": 1350, "summit_m": 1820, "forecast_elev_m": 1700},
    {"id": "yonezawa_ski", "name_ja": "米沢スキー場", "name_en": "Yonezawa Ski Resort", "region": "Tohoku", "region_ja": "東北", "pref": "Yamagata", "pref_ja": "山形県", "lat": 37.8659, "lon": 140.2353, "base_m": 475, "summit_m": 800, "forecast_elev_m": 720},
    {"id": "onogawa_onsen", "name_ja": "小野川温泉スキー場", "name_en": "Onogawa Onsen Ski Area", "region": "Tohoku", "region_ja": "東北", "pref": "Yamagata", "pref_ja": "山形県", "lat": 37.8783, "lon": 140.0616, "base_m": 330, "summit_m": 500, "forecast_elev_m": 460},
    {"id": "yokone_ski", "name_ja": "横根スキー場", "name_en": "Yokone Ski Area", "region": "Tohoku", "region_ja": "東北", "pref": "Yamagata", "pref_ja": "山形県", "lat": 38.0703, "lon": 139.7308, "base_m": 150, "summit_m": 310, "forecast_elev_m": 270},
    {"id": "tenoko_ski", "name_ja": "手ノ子スキー場", "name_en": "Tenoko Ski Area", "region": "Tohoku", "region_ja": "東北", "pref": "Yamagata", "pref_ja": "山形県", "lat": 38.0078, "lon": 139.9723, "base_m": 250, "summit_m": 380, "forecast_elev_m": 350},
    {"id": "doshojidaira", "name_ja": "道照寺平スキー場", "name_en": "Doshojidaira Ski Area", "region": "Tohoku", "region_ja": "東北", "pref": "Yamagata", "pref_ja": "山形県", "lat": 38.0914, "lon": 139.9780, "base_m": 290, "summit_m": 440, "forecast_elev_m": 405},
    {"id": "kawanishi_komatsu", "name_ja": "川西町営小松スキー場", "name_en": "Kawanishi Komatsu Municipal Ski Area", "region": "Tohoku", "region_ja": "東北", "pref": "Yamagata", "pref_ja": "山形県", "lat": 37.9996, "lon": 140.0294, "base_m": 220, "summit_m": 300, "forecast_elev_m": 280},
    {"id": "hagurosan", "name_ja": "羽黒山スキー場", "name_en": "Mt. Haguro Ski Area", "region": "Tohoku", "region_ja": "東北", "pref": "Yamagata", "pref_ja": "山形県", "lat": 38.6952, "lon": 139.9894, "base_m": 260, "summit_m": 410, "forecast_elev_m": 375},
    {"id": "yudonosan", "name_ja": "湯殿山スキー場", "name_en": "Yudonosan Ski Resort", "region": "Tohoku", "region_ja": "東北", "pref": "Yamagata", "pref_ja": "山形県", "lat": 38.5689, "lon": 139.9479, "base_m": 530, "summit_m": 760, "forecast_elev_m": 705},
    {"id": "taranokidai", "name_ja": "たらのきだいスキー場", "name_en": "Taranokidai Ski Area", "region": "Tohoku", "region_ja": "東北", "pref": "Yamagata", "pref_ja": "山形県", "lat": 38.6526, "lon": 139.9127, "base_m": 260, "summit_m": 365, "forecast_elev_m": 340},
    {"id": "matsuyama_ski", "name_ja": "松山スキー場", "name_en": "Matsuyama Ski Area", "region": "Tohoku", "region_ja": "東北", "pref": "Yamagata", "pref_ja": "山形県", "lat": 38.8591, "lon": 139.9822, "base_m": 170, "summit_m": 290, "forecast_elev_m": 260},
    {"id": "miyagi_zao_eboshi", "name_ja": "みやぎ蔵王えぼしリゾート", "name_en": "Miyagi Zao Eboshi Resort", "region": "Tohoku", "region_ja": "東北", "pref": "Miyagi", "pref_ja": "宮城県", "lat": 38.1242, "lon": 140.5073, "base_m": 550, "summit_m": 1350, "forecast_elev_m": 1150},
    {"id": "miyagi_zao_sumikawa", "name_ja": "みやぎ蔵王すみかわスノーパーク", "name_en": "Miyagi Zao Sumikawa Snow Park", "region": "Tohoku", "region_ja": "東北", "pref": "Miyagi", "pref_ja": "宮城県", "lat": 38.1333, "lon": 140.4917, "base_m": 1100, "summit_m": 1400, "forecast_elev_m": 1320},
    {"id": "miyagi_zao_shiroishi", "name_ja": "みやぎ蔵王白石スキー場", "name_en": "Miyagi Zao Shiroishi Ski Resort", "region": "Tohoku", "region_ja": "東北", "pref": "Miyagi", "pref_ja": "宮城県", "lat": 38.0686, "lon": 140.5098, "base_m": 860, "summit_m": 1160, "forecast_elev_m": 1080},
    {"id": "miyagi_zao_shichikashuku", "name_ja": "みやぎ蔵王七ヶ宿スキー場", "name_en": "Miyagi Zao Shichikashuku Ski Resort", "region": "Tohoku", "region_ja": "東北", "pref": "Miyagi", "pref_ja": "宮城県", "lat": 37.9964, "lon": 140.3752, "base_m": 580, "summit_m": 900, "forecast_elev_m": 820},
    {"id": "spring_valley_izumi", "name_ja": "スプリングバレー仙台泉スキー場", "name_en": "Spring Valley Sendai Izumi Ski Resort", "region": "Tohoku", "region_ja": "東北", "pref": "Miyagi", "pref_ja": "宮城県", "lat": 38.4192, "lon": 140.7232, "base_m": 687, "summit_m": 959, "forecast_elev_m": 890},
    {"id": "izumigatake", "name_ja": "泉ヶ岳スキー場", "name_en": "Izumigatake Ski Area", "region": "Tohoku", "region_ja": "東北", "pref": "Miyagi", "pref_ja": "宮城県", "lat": 38.3941, "lon": 140.7200, "base_m": 600, "summit_m": 1200, "forecast_elev_m": 1020},
    {"id": "onikobe", "name_ja": "オニコウベスキー場", "name_en": "Onikobe Ski Resort", "region": "Tohoku", "region_ja": "東北", "pref": "Miyagi", "pref_ja": "宮城県", "lat": 38.7816, "lon": 140.6345, "base_m": 340, "summit_m": 1055, "forecast_elev_m": 880},
    {"id": "uenono", "name_ja": "上野々スキー場", "name_en": "Uenono Ski Area", "region": "Tohoku", "region_ja": "東北", "pref": "Miyagi", "pref_ja": "宮城県", "lat": 38.7337, "lon": 140.7137, "base_m": 220, "summit_m": 420, "forecast_elev_m": 370},
    {"id": "nekoma", "name_ja": "星野リゾート ネコマ マウンテン", "name_en": "Hoshino Resorts NEKOMA Mountain", "region": "Tohoku", "region_ja": "東北", "pref": "Fukushima", "pref_ja": "福島県", "lat": 37.6052, "lon": 140.0430, "base_m": 520, "summit_m": 1338, "forecast_elev_m": 1150},
    {"id": "grandeco", "name_ja": "グランデコスノーリゾート", "name_en": "Grandeco Snow Resort", "region": "Tohoku", "region_ja": "東北", "pref": "Fukushima", "pref_ja": "福島県", "lat": 37.7088, "lon": 140.1255, "base_m": 1010, "summit_m": 1590, "forecast_elev_m": 1420},
    {"id": "inawashiro", "name_ja": "絶景・猪苗代スキー場", "name_en": "Inawashiro Ski Resort", "region": "Tohoku", "region_ja": "東北", "pref": "Fukushima", "pref_ja": "福島県", "lat": 37.5815, "lon": 140.0887, "base_m": 675, "summit_m": 1255, "forecast_elev_m": 1100},
    {"id": "inawashiro_minowa", "name_ja": "イナワシロ箕輪スキー場", "name_en": "Inawashiro Minowa Ski Resort", "region": "Tohoku", "region_ja": "東北", "pref": "Fukushima", "pref_ja": "福島県", "lat": 37.6510, "lon": 140.2594, "base_m": 1050, "summit_m": 1500, "forecast_elev_m": 1380},
    {"id": "numajiri", "name_ja": "沼尻スキー場", "name_en": "Numajiri Ski Resort", "region": "Tohoku", "region_ja": "東北", "pref": "Fukushima", "pref_ja": "福島県", "lat": 37.6229, "lon": 140.2303, "base_m": 800, "summit_m": 1200, "forecast_elev_m": 1080},
    {"id": "urabandai", "name_ja": "裏磐梯スキー場", "name_en": "Urabandai Ski Resort", "region": "Tohoku", "region_ja": "東北", "pref": "Fukushima", "pref_ja": "福島県", "lat": 37.6290, "lon": 140.0683, "base_m": 980, "summit_m": 1280, "forecast_elev_m": 1180},
    {"id": "listel", "name_ja": "リステルスキーファンタジア", "name_en": "Listel Ski Fantasia", "region": "Tohoku", "region_ja": "東北", "pref": "Fukushima", "pref_ja": "福島県", "lat": 37.5463, "lon": 140.1527, "base_m": 600, "summit_m": 850, "forecast_elev_m": 780},
    {"id": "takatsue", "name_ja": "会津高原北日光たかつえスキー場", "name_en": "Aizu Kogen Kita-Nikko Takatsue", "region": "Tohoku", "region_ja": "東北", "pref": "Fukushima", "pref_ja": "福島県", "lat": 37.1156, "lon": 139.6310, "base_m": 945, "summit_m": 1650, "forecast_elev_m": 1450},
    {"id": "daikura", "name_ja": "会津高原だいくらスキー場", "name_en": "Aizu Kogen Daikura", "region": "Tohoku", "region_ja": "東北", "pref": "Fukushima", "pref_ja": "福島県", "lat": 37.1788, "lon": 139.6303, "base_m": 645, "summit_m": 1082, "forecast_elev_m": 960},
    {"id": "nango", "name_ja": "会津高原南郷スキー場", "name_en": "Aizu Kogen Nango", "region": "Tohoku", "region_ja": "東北", "pref": "Fukushima", "pref_ja": "福島県", "lat": 37.2605, "lon": 139.5549, "base_m": 584, "summit_m": 1007, "forecast_elev_m": 900},
    {"id": "takahata", "name_ja": "北日光・高畑スキー場", "name_en": "Kita-Nikko Takahata", "region": "Tohoku", "region_ja": "東北", "pref": "Fukushima", "pref_ja": "福島県", "lat": 37.0920, "lon": 139.4589, "base_m": 780, "summit_m": 1363, "forecast_elev_m": 1200},
    {"id": "tadami", "name_ja": "町営只見スキー場", "name_en": "Tadami Ski Resort", "region": "Tohoku", "region_ja": "東北", "pref": "Fukushima", "pref_ja": "福島県", "lat": 37.3478, "lon": 139.3084, "base_m": 410, "summit_m": 546, "forecast_elev_m": 510},
    {"id": "oze_hinoemata", "name_ja": "尾瀬檜枝岐温泉スキー場", "name_en": "Oze Hinoemata Onsen", "region": "Tohoku", "region_ja": "東北", "pref": "Fukushima", "pref_ja": "福島県", "lat": 37.0318, "lon": 139.3973, "base_m": 915, "summit_m": 1087, "forecast_elev_m": 1030},
    {"id": "sannokura", "name_ja": "喜多方市三ノ倉スキー場", "name_en": "Sannokura Ski Resort", "region": "Tohoku", "region_ja": "東北", "pref": "Fukushima", "pref_ja": "福島県", "lat": 37.7500, "lon": 139.8665, "base_m": 480, "summit_m": 780, "forecast_elev_m": 700},
    {"id": "kaneyama", "name_ja": "フェアリーランドかねやまスキー場", "name_en": "Fairy Land Kaneyama", "region": "Tohoku", "region_ja": "東北", "pref": "Fukushima", "pref_ja": "福島県", "lat": 37.4426, "lon": 139.5417, "base_m": 430, "summit_m": 775, "forecast_elev_m": 680},
    {"id": "adatara", "name_ja": "あだたら高原スキー場", "name_en": "Adatara Kogen Ski Resort", "region": "Tohoku", "region_ja": "東北", "pref": "Fukushima", "pref_ja": "福島県", "lat": 37.6219, "lon": 140.3190, "base_m": 950, "summit_m": 1160, "forecast_elev_m": 1100},
    {"id": "nihonmatsu_shiozawa", "name_ja": "二本松塩沢スキー場", "name_en": "Nihonmatsu Shiozawa", "region": "Tohoku", "region_ja": "東北", "pref": "Fukushima", "pref_ja": "福島県", "lat": 37.6384, "lon": 140.3288, "base_m": 760, "summit_m": 990, "forecast_elev_m": 930},

    # =========================================================================
    # NIIGATA / MYOKO 新潟・妙高 (26 resorts)
    # =========================================================================
    {"id": "myoko_suginohara", "name_ja": "妙高杉ノ原スキー場", "name_en": "Myoko Suginohara", "region": "Niigata / Myoko", "region_ja": "新潟・妙高", "pref": "Niigata", "pref_ja": "新潟県", "lat": 36.8633, "lon": 138.1357, "base_m": 731, "summit_m": 1855, "forecast_elev_m": 1550},
    {"id": "ikenotaira", "name_ja": "池の平温泉アルペンブリックスキー場", "name_en": "Ikenotaira Onsen Alpen Blick", "region": "Niigata / Myoko", "region_ja": "新潟・妙高", "pref": "Niigata", "pref_ja": "新潟県", "lat": 36.8733, "lon": 138.1584, "base_m": 760, "summit_m": 1500, "forecast_elev_m": 1300},
    {"id": "akakura", "name_ja": "赤倉観光リゾートスキー場", "name_en": "Akakura Kanko Resort (AKAKAN)", "region": "Niigata / Myoko", "region_ja": "新潟・妙高", "pref": "Niigata", "pref_ja": "新潟県", "lat": 36.8903, "lon": 138.1604, "base_m": 740, "summit_m": 1500, "forecast_elev_m": 1300},
    {"id": "akakura_onsen", "name_ja": "赤倉温泉スキー場", "name_en": "Akakura Onsen Ski Resort", "region": "Niigata / Myoko", "region_ja": "新潟・妙高", "pref": "Niigata", "pref_ja": "新潟県", "lat": 36.8964, "lon": 138.1674, "base_m": 670, "summit_m": 1220, "forecast_elev_m": 1100},
    {"id": "seki_onsen", "name_ja": "関温泉スキー場", "name_en": "Seki Onsen", "region": "Niigata / Myoko", "region_ja": "新潟・妙高", "pref": "Niigata", "pref_ja": "新潟県", "lat": 36.9050, "lon": 138.1569, "base_m": 900, "summit_m": 1200, "forecast_elev_m": 1120},
    {"id": "kyukamura_myoko", "name_ja": "休暇村妙高 ルンルンスキー場", "name_en": "Kyukamura Myoko RunRun", "region": "Niigata / Myoko", "region_ja": "新潟・妙高", "pref": "Niigata", "pref_ja": "新潟県", "lat": 36.9094, "lon": 138.1681, "base_m": 760, "summit_m": 890, "forecast_elev_m": 850},
    {"id": "lotte_arai", "name_ja": "アライマウンテンリゾート", "name_en": "Arai Mountain Resort", "region": "Niigata / Myoko", "region_ja": "新潟・妙高", "pref": "Niigata", "pref_ja": "新潟県", "lat": 36.9875, "lon": 138.1728, "base_m": 329, "summit_m": 1280, "forecast_elev_m": 1100},
    {"id": "charmant_hiuchi", "name_ja": "シャルマン火打スキー場", "name_en": "Charmant Hiuchi", "region": "Niigata / Myoko", "region_ja": "新潟・妙高", "pref": "Niigata", "pref_ja": "新潟県", "lat": 36.9984, "lon": 138.0702, "base_m": 508, "summit_m": 1009, "forecast_elev_m": 920},
    {"id": "kagura", "name_ja": "かぐらスキー場", "name_en": "Kagura Ski Resort", "region": "Niigata / Myoko", "region_ja": "新潟・妙高", "pref": "Niigata", "pref_ja": "新潟県", "lat": 36.8476, "lon": 138.7461, "base_m": 620, "summit_m": 1845, "forecast_elev_m": 1600},
    {"id": "naeba", "name_ja": "苗場スキー場", "name_en": "Naeba Ski Resort", "region": "Niigata / Myoko", "region_ja": "新潟・妙高", "pref": "Niigata", "pref_ja": "新潟県", "lat": 36.7950, "lon": 138.7788, "base_m": 900, "summit_m": 1789, "forecast_elev_m": 1500},
    {"id": "gala_yuzawa", "name_ja": "GALA湯沢スキー場", "name_en": "GALA Yuzawa Snow Resort", "region": "Niigata / Myoko", "region_ja": "新潟・妙高", "pref": "Niigata", "pref_ja": "新潟県", "lat": 36.9510, "lon": 138.7905, "base_m": 358, "summit_m": 1181, "forecast_elev_m": 1000},
    {"id": "yuzawa_kogen", "name_ja": "湯沢高原スキー場", "name_en": "Yuzawa Kogen Ski Resort", "region": "Niigata / Myoko", "region_ja": "新潟・妙高", "pref": "Niigata", "pref_ja": "新潟県", "lat": 36.9330, "lon": 138.7886, "base_m": 350, "summit_m": 1170, "forecast_elev_m": 1000},
    {"id": "kandatsu", "name_ja": "神立スノーリゾート", "name_en": "Kandatsu Snow Resort", "region": "Niigata / Myoko", "region_ja": "新潟・妙高", "pref": "Niigata", "pref_ja": "新潟県", "lat": 36.9030, "lon": 138.8095, "base_m": 460, "summit_m": 1000, "forecast_elev_m": 880},
    {"id": "iwappara", "name_ja": "岩原スキー場", "name_en": "Iwappara Ski Resort", "region": "Niigata / Myoko", "region_ja": "新潟・妙高", "pref": "Niigata", "pref_ja": "新潟県", "lat": 36.9457, "lon": 138.8422, "base_m": 410, "summit_m": 985, "forecast_elev_m": 860},
    {"id": "yuzawa_nakazato", "name_ja": "湯沢中里スノーリゾート", "name_en": "Yuzawa Nakazato Snow Resort", "region": "Niigata / Myoko", "region_ja": "新潟・妙高", "pref": "Niigata", "pref_ja": "新潟県", "lat": 36.9122, "lon": 138.8543, "base_m": 458, "summit_m": 702, "forecast_elev_m": 650},
    {"id": "nakazato_snow_wood", "name_ja": "中里スノーウッドスキー場", "name_en": "Nakazato Snow Wood", "region": "Niigata / Myoko", "region_ja": "新潟・妙高", "pref": "Niigata", "pref_ja": "新潟県", "lat": 36.9039, "lon": 138.8522, "base_m": 487, "summit_m": 650, "forecast_elev_m": 600},
    {"id": "yuzawa_park", "name_ja": "湯沢パークスキー場", "name_en": "Yuzawa Park Ski Resort", "region": "Niigata / Myoko", "region_ja": "新潟・妙高", "pref": "Niigata", "pref_ja": "新潟県", "lat": 36.9241, "lon": 138.8585, "base_m": 440, "summit_m": 650, "forecast_elev_m": 600},
    {"id": "ipponsugi", "name_ja": "一本杉スノーパーク", "name_en": "Ipponsugi Snow Park", "region": "Niigata / Myoko", "region_ja": "新潟・妙高", "pref": "Niigata", "pref_ja": "新潟県", "lat": 36.9355, "lon": 138.8059, "base_m": 370, "summit_m": 420, "forecast_elev_m": 410},
    {"id": "naspa", "name_ja": "NASPAスキーガーデン", "name_en": "NASPA Ski Garden (Ski-Only)", "region": "Niigata / Myoko", "region_ja": "新潟・妙高", "pref": "Niigata", "pref_ja": "新潟県", "lat": 36.9242, "lon": 138.8049, "base_m": 430, "summit_m": 690, "forecast_elev_m": 640},
    {"id": "ishiuchi_maruyama", "name_ja": "石打丸山スキー場", "name_en": "Ishiuchi Maruyama", "region": "Niigata / Myoko", "region_ja": "新潟・妙高", "pref": "Niigata", "pref_ja": "新潟県", "lat": 36.9706, "lon": 138.7921, "base_m": 256, "summit_m": 920, "forecast_elev_m": 780},
    {"id": "maiko", "name_ja": "舞子スノーリゾート", "name_en": "Maiko Snow Resort", "region": "Niigata / Myoko", "region_ja": "新潟・妙高", "pref": "Niigata", "pref_ja": "新潟県", "lat": 36.9743, "lon": 138.8356, "base_m": 260, "summit_m": 920, "forecast_elev_m": 780},
    {"id": "joetsu_kokusai", "name_ja": "上越国際スキー場", "name_en": "Joetsu Kokusai", "region": "Niigata / Myoko", "region_ja": "新潟・妙高", "pref": "Niigata", "pref_ja": "新潟県", "lat": 37.0322, "lon": 138.8219, "base_m": 210, "summit_m": 1017, "forecast_elev_m": 820},
    {"id": "muica", "name_ja": "ムイカスノーリゾート", "name_en": "Muica Snow Resort", "region": "Niigata / Myoko", "region_ja": "新潟・妙高", "pref": "Niigata", "pref_ja": "新潟県", "lat": 37.0740, "lon": 138.8365, "base_m": 337, "summit_m": 743, "forecast_elev_m": 660},
    {"id": "chateau_shiozawa", "name_ja": "シャトー塩沢スキー場", "name_en": "Château Shiozawa Ski Resort", "region": "Niigata / Myoko", "region_ja": "新潟・妙高", "pref": "Niigata", "pref_ja": "新潟県", "lat": 37.0532, "lon": 138.8297, "base_m": 210, "summit_m": 579, "forecast_elev_m": 500},
    {"id": "hakkaisan", "name_ja": "六日町八海山スキー場", "name_en": "Muikamachi Hakkaisan", "region": "Niigata / Myoko", "region_ja": "新潟・妙高", "pref": "Niigata", "pref_ja": "新潟県", "lat": 37.1165, "lon": 138.9861, "base_m": 376, "summit_m": 1181, "forecast_elev_m": 1050},
    {"id": "hakkaisanroku", "name_ja": "八海山麓スキー場", "name_en": "Hakkaisanroku Ski Resort", "region": "Niigata / Myoko", "region_ja": "新潟・妙高", "pref": "Niigata", "pref_ja": "新潟県", "lat": 37.1597, "lon": 138.9763, "base_m": 260, "summit_m": 500, "forecast_elev_m": 450},

    # =========================================================================
    # NAGANO / HAKUBA 長野・白馬 (61 resorts)
    # =========================================================================
    {"id": "hakuba_happo", "name_ja": "白馬八方尾根スキー場", "name_en": "Hakuba Happo-One Snow Resort", "region": "Nagano / Hakuba", "region_ja": "長野・白馬", "pref": "Nagano", "pref_ja": "長野県", "lat": 36.7036, "lon": 137.8226, "base_m": 760, "summit_m": 1831, "forecast_elev_m": 1550},
    {"id": "hakuba_iwatake", "name_ja": "白馬岩岳スノーフィールド", "name_en": "Hakuba Iwatake Snow Field", "region": "Nagano / Hakuba", "region_ja": "長野・白馬", "pref": "Nagano", "pref_ja": "長野県", "lat": 36.7271, "lon": 137.8420, "base_m": 750, "summit_m": 1289, "forecast_elev_m": 1180},
    {"id": "hakuba_goryu", "name_ja": "エイブル白馬五竜", "name_en": "ABLE Hakuba Goryu", "region": "Nagano / Hakuba", "region_ja": "長野・白馬", "pref": "Nagano", "pref_ja": "長野県", "lat": 36.6645, "lon": 137.8325, "base_m": 750, "summit_m": 1676, "forecast_elev_m": 1450},
    {"id": "hakuba47", "name_ja": "Hakuba47ウインタースポーツパーク", "name_en": "Hakuba47 Mountain Resort", "region": "Nagano / Hakuba", "region_ja": "長野・白馬", "pref": "Nagano", "pref_ja": "長野県", "lat": 36.6764, "lon": 137.8222, "base_m": 820, "summit_m": 1614, "forecast_elev_m": 1450},
    {"id": "hakuba_sanosaka", "name_ja": "白馬さのさかスキー場", "name_en": "Hakuba Sanosaka Snow Resort", "region": "Nagano / Hakuba", "region_ja": "長野・白馬", "pref": "Nagano", "pref_ja": "長野県", "lat": 36.6194, "lon": 137.8347, "base_m": 740, "summit_m": 1200, "forecast_elev_m": 1100},
    {"id": "hakuba_tsugaike", "name_ja": "つがいけマウンテンリゾート（栂池高原）", "name_en": "Tsugaike Mountain Resort", "region": "Nagano / Hakuba", "region_ja": "長野・白馬", "pref": "Nagano", "pref_ja": "長野県", "lat": 36.7552, "lon": 137.8534, "base_m": 800, "summit_m": 1704, "forecast_elev_m": 1480},
    {"id": "hakuba_norikura", "name_ja": "白馬乗鞍温泉スキー場", "name_en": "Hakuba Norikura Onsen Snow Resort", "region": "Nagano / Hakuba", "region_ja": "長野・白馬", "pref": "Nagano", "pref_ja": "長野県", "lat": 36.7644, "lon": 137.8767, "base_m": 700, "summit_m": 1300, "forecast_elev_m": 1180},
    {"id": "hakuba_cortina", "name_ja": "白馬コルチナスキー場", "name_en": "Hakuba Cortina Snow Resort", "region": "Nagano / Hakuba", "region_ja": "長野・白馬", "pref": "Nagano", "pref_ja": "長野県", "lat": 36.7788, "lon": 137.8825, "base_m": 872, "summit_m": 1402, "forecast_elev_m": 1300},
    {"id": "kashimayari", "name_ja": "鹿島槍スキー場 ファミリーパーク", "name_en": "Kashimayari Ski Resort Family Park", "region": "Nagano / Hakuba", "region_ja": "長野・白馬", "pref": "Nagano", "pref_ja": "長野県", "lat": 36.6006, "lon": 137.8256, "base_m": 830, "summit_m": 1550, "forecast_elev_m": 1400},
    {"id": "jiigatake", "name_ja": "爺ガ岳スキー場", "name_en": "Jiigatake Snow Resort", "region": "Nagano / Hakuba", "region_ja": "長野・白馬", "pref": "Nagano", "pref_ja": "長野県", "lat": 36.5604, "lon": 137.8013, "base_m": 940, "summit_m": 1200, "forecast_elev_m": 1140},
    {"id": "shiga_okushiga", "name_ja": "志賀高原 奥志賀高原", "name_en": "Shiga Kogen Okushiga Kogen", "region": "Nagano / Hakuba", "region_ja": "長野・白馬", "pref": "Nagano", "pref_ja": "長野県", "lat": 36.7708, "lon": 138.5138, "base_m": 1500, "summit_m": 2000, "forecast_elev_m": 1880},
    {"id": "shiga_yakebitaiyama", "name_ja": "志賀高原 焼額山", "name_en": "Shiga Kogen Yakebitaiyama", "region": "Nagano / Hakuba", "region_ja": "長野・白馬", "pref": "Nagano", "pref_ja": "長野県", "lat": 36.7507, "lon": 138.5184, "base_m": 1555, "summit_m": 2000, "forecast_elev_m": 1890},
    {"id": "shiga_central", "name_ja": "志賀高原 中央エリア", "name_en": "Shiga Kogen Central Area", "region": "Nagano / Hakuba", "region_ja": "長野・白馬", "pref": "Nagano", "pref_ja": "長野県", "lat": 36.7364, "lon": 138.5205, "base_m": 1340, "summit_m": 2125, "forecast_elev_m": 1950},
    {"id": "shiga_kumanoyu", "name_ja": "志賀高原 熊の湯", "name_en": "Shiga Kogen Kumanoyu", "region": "Nagano / Hakuba", "region_ja": "長野・白馬", "pref": "Nagano", "pref_ja": "長野県", "lat": 36.6789, "lon": 138.4957, "base_m": 1690, "summit_m": 1960, "forecast_elev_m": 1900},
    {"id": "shiga_kogen", "name_ja": "志賀高原 横手山", "name_en": "Shiga Kogen Yokoteyama", "region": "Nagano / Hakuba", "region_ja": "長野・白馬", "pref": "Nagano", "pref_ja": "長野県", "lat": 36.6687, "lon": 138.5261, "base_m": 1705, "summit_m": 2307, "forecast_elev_m": 2150},
    {"id": "shiga_shibutoge", "name_ja": "志賀高原 渋峠", "name_en": "Shiga Kogen Shibutoge", "region": "Nagano / Hakuba", "region_ja": "長野・白馬", "pref": "Nagano", "pref_ja": "長野県", "lat": 36.6697, "lon": 138.5291, "base_m": 2152, "summit_m": 2307, "forecast_elev_m": 2250},
    {"id": "nozawa", "name_ja": "野沢温泉スキー場", "name_en": "Nozawa Onsen Snow Resort", "region": "Nagano / Hakuba", "region_ja": "長野・白馬", "pref": "Nagano", "pref_ja": "長野県", "lat": 36.9172, "lon": 138.4640, "base_m": 565, "summit_m": 1650, "forecast_elev_m": 1450},
    {"id": "togari_onsen", "name_ja": "戸狩温泉スキー場", "name_en": "Togari Onsen Ski Resort", "region": "Nagano / Hakuba", "region_ja": "長野・白馬", "pref": "Nagano", "pref_ja": "長野県", "lat": 36.9400, "lon": 138.3748, "base_m": 460, "summit_m": 1005, "forecast_elev_m": 890},
    {"id": "madarao", "name_ja": "斑尾高原スキー場", "name_en": "Madarao Mountain Resort", "region": "Nagano / Hakuba", "region_ja": "長野・白馬", "pref": "Nagano", "pref_ja": "長野県", "lat": 36.8483, "lon": 138.2799, "base_m": 910, "summit_m": 1305, "forecast_elev_m": 1180},
    {"id": "tangram", "name_ja": "タングラムスキーサーカス", "name_en": "Tangram Ski Circus", "region": "Nagano / Hakuba", "region_ja": "長野・白馬", "pref": "Nagano", "pref_ja": "長野県", "lat": 36.8504, "lon": 138.2642, "base_m": 800, "summit_m": 1320, "forecast_elev_m": 1210},
    {"id": "kurohime", "name_ja": "黒姫高原スノーパーク", "name_en": "Kurohime Kogen Snow Park", "region": "Nagano / Hakuba", "region_ja": "長野・白馬", "pref": "Nagano", "pref_ja": "長野県", "lat": 36.8250, "lon": 138.1545, "base_m": 770, "summit_m": 1200, "forecast_elev_m": 1110},
    {"id": "togakushi", "name_ja": "戸隠スキー場", "name_en": "Togakushi Ski Resort", "region": "Nagano / Hakuba", "region_ja": "長野・白馬", "pref": "Nagano", "pref_ja": "長野県", "lat": 36.7478, "lon": 138.1052, "base_m": 1220, "summit_m": 1748, "forecast_elev_m": 1640},
    {"id": "iizuna_resort", "name_ja": "いいづなリゾートスキー場", "name_en": "Iizuna Resort Ski Area", "region": "Nagano / Hakuba", "region_ja": "長野・白馬", "pref": "Nagano", "pref_ja": "長野県", "lat": 36.7417, "lon": 138.1581, "base_m": 920, "summit_m": 1515, "forecast_elev_m": 1390},
    {"id": "romance_no_kamisama", "name_ja": "スノーリゾート ロマンスの神様", "name_en": "Snow Resort Romance no Kamisama", "region": "Nagano / Hakuba", "region_ja": "長野・白馬", "pref": "Nagano", "pref_ja": "長野県", "lat": 36.8235, "lon": 138.4148, "base_m": 560, "summit_m": 1351, "forecast_elev_m": 1190},
    {"id": "kijima_snow_park", "name_ja": "The きじまスノーパーク", "name_en": "The Kijima Snow Park", "region": "Nagano / Hakuba", "region_ja": "長野・白馬", "pref": "Nagano", "pref_ja": "長野県", "lat": 36.8135, "lon": 138.3966, "base_m": 680, "summit_m": 1210, "forecast_elev_m": 1100},
    {"id": "sakae_club", "name_ja": "さかえ倶楽部スキー場", "name_en": "Sakae Club Ski Resort", "region": "Nagano / Hakuba", "region_ja": "長野・白馬", "pref": "Nagano", "pref_ja": "長野県", "lat": 37.0000, "lon": 138.5605, "base_m": 460, "summit_m": 930, "forecast_elev_m": 835},
    {"id": "ryuoo", "name_ja": "竜王スキーパーク", "name_en": "Ryuoo Ski Park", "region": "Nagano / Hakuba", "region_ja": "長野・白馬", "pref": "Nagano", "pref_ja": "長野県", "lat": 36.7793, "lon": 138.4741, "base_m": 850, "summit_m": 1930, "forecast_elev_m": 1680},
    {"id": "kitashiga_komaruyama", "name_ja": "北志賀小丸山スキー場", "name_en": "Kitashiga Komaruyama Ski Resort", "region": "Nagano / Hakuba", "region_ja": "長野・白馬", "pref": "Nagano", "pref_ja": "長野県", "lat": 36.7936, "lon": 138.4531, "base_m": 800, "summit_m": 1115, "forecast_elev_m": 1050},
    {"id": "yomase_onsen", "name_ja": "よませ温泉スキー場", "name_en": "Yomase Onsen Ski Resort", "region": "Nagano / Hakuba", "region_ja": "長野・白馬", "pref": "Nagano", "pref_ja": "長野県", "lat": 36.7890, "lon": 138.4109, "base_m": 700, "summit_m": 1050, "forecast_elev_m": 980},
    {"id": "xjam_takaifuji", "name_ja": "X-JAM高井富士", "name_en": "X-JAM Takai Fuji", "region": "Nagano / Hakuba", "region_ja": "長野・白馬", "pref": "Nagano", "pref_ja": "長野県", "lat": 36.7982, "lon": 138.4196, "base_m": 820, "summit_m": 1250, "forecast_elev_m": 1160},
    {"id": "yamaboku", "name_ja": "ヤマボクワイルドスノーパーク", "name_en": "Yamaboku Wild Snow Park", "region": "Nagano / Hakuba", "region_ja": "長野・白馬", "pref": "Nagano", "pref_ja": "長野県", "lat": 36.6727, "lon": 138.4617, "base_m": 1450, "summit_m": 1700, "forecast_elev_m": 1650},
    {"id": "sugadaira", "name_ja": "菅平高原スノーリゾート", "name_en": "Sugadaira Kogen Snow Resort", "region": "Nagano / Hakuba", "region_ja": "長野・白馬", "pref": "Nagano", "pref_ja": "長野県", "lat": 36.5353, "lon": 138.3360, "base_m": 1250, "summit_m": 1650, "forecast_elev_m": 1520},
    {"id": "minenohara", "name_ja": "峰の原高原スキー場", "name_en": "Minenohara Kogen Ski Resort", "region": "Nagano / Hakuba", "region_ja": "長野・白馬", "pref": "Nagano", "pref_ja": "長野県", "lat": 36.5587, "lon": 138.3546, "base_m": 1330, "summit_m": 1500, "forecast_elev_m": 1460},
    {"id": "yunomaru", "name_ja": "湯の丸スキー場", "name_en": "Yunomaru Ski Resort", "region": "Nagano / Hakuba", "region_ja": "長野・白馬", "pref": "Nagano", "pref_ja": "長野県", "lat": 36.4235, "lon": 138.4252, "base_m": 1700, "summit_m": 1965, "forecast_elev_m": 1900},
    {"id": "takamine", "name_ja": "高峰マウンテンパーク", "name_en": "Takamine Mountain Park", "region": "Nagano / Hakuba", "region_ja": "長野・白馬", "pref": "Nagano", "pref_ja": "長野県", "lat": 36.4075, "lon": 138.4629, "base_m": 1880, "summit_m": 2050, "forecast_elev_m": 2000},
    {"id": "karuizawa", "name_ja": "軽井沢プリンスホテルスキー場", "name_en": "Karuizawa Prince Hotel Ski Resort", "region": "Nagano / Hakuba", "region_ja": "長野・白馬", "pref": "Nagano", "pref_ja": "長野県", "lat": 36.3364, "lon": 138.6434, "base_m": 940, "summit_m": 1155, "forecast_elev_m": 1100},
    {"id": "saku_parada", "name_ja": "佐久スキーガーデン「パラダ」", "name_en": "Saku Ski Garden Parada", "region": "Nagano / Hakuba", "region_ja": "長野・白馬", "pref": "Nagano", "pref_ja": "長野県", "lat": 36.2937, "lon": 138.5104, "base_m": 820, "summit_m": 1120, "forecast_elev_m": 1050},
    {"id": "yachiho", "name_ja": "八千穂高原スキー場", "name_en": "Yachiho Kogen Ski Resort", "region": "Nagano / Hakuba", "region_ja": "長野・白馬", "pref": "Nagano", "pref_ja": "長野県", "lat": 36.0688, "lon": 138.3756, "base_m": 1630, "summit_m": 1830, "forecast_elev_m": 1780},
    {"id": "chateraise_koumi", "name_ja": "シャトレーゼスキーバレー小海", "name_en": "Chateraise Ski Valley Koumi", "region": "Nagano / Hakuba", "region_ja": "長野・白馬", "pref": "Nagano", "pref_ja": "長野県", "lat": 36.0540, "lon": 138.4073, "base_m": 1450, "summit_m": 1780, "forecast_elev_m": 1700},
    {"id": "chateraise_nobeyama", "name_ja": "シャトレーゼスキーバレー野辺山", "name_en": "Chateraise Ski Valley Nobeyama", "region": "Nagano / Hakuba", "region_ja": "長野・白馬", "pref": "Nagano", "pref_ja": "長野県", "lat": 35.9299, "lon": 138.4987, "base_m": 1300, "summit_m": 1580, "forecast_elev_m": 1510},
    {"id": "takeshi_banshogahara", "name_ja": "武石番所ヶ原スキー場", "name_en": "Takeshi Banshogahara Ski Area", "region": "Nagano / Hakuba", "region_ja": "長野・白馬", "pref": "Nagano", "pref_ja": "長野県", "lat": 36.2561, "lon": 138.1087, "base_m": 1330, "summit_m": 1500, "forecast_elev_m": 1460},
    {"id": "pilatus_tateshina", "name_ja": "ピラタス蓼科スノーリゾート", "name_en": "Pilatus Tateshina Snow Resort", "region": "Nagano / Hakuba", "region_ja": "長野・白馬", "pref": "Nagano", "pref_ja": "長野県", "lat": 36.0739, "lon": 138.3167, "base_m": 1771, "summit_m": 2237, "forecast_elev_m": 2120},
    {"id": "tateshina_tokyu", "name_ja": "蓼科東急スキー場", "name_en": "Tateshina Tokyu Ski Resort", "region": "Nagano / Hakuba", "region_ja": "長野・白馬", "pref": "Nagano", "pref_ja": "長野県", "lat": 36.0697, "lon": 138.2578, "base_m": 1250, "summit_m": 1370, "forecast_elev_m": 1340},
    {"id": "shirakaba_kokusai", "name_ja": "白樺高原国際スキー場", "name_en": "Shirakaba Kogen International Ski Resort", "region": "Nagano / Hakuba", "region_ja": "長野・白馬", "pref": "Nagano", "pref_ja": "長野県", "lat": 36.1269, "lon": 138.2806, "base_m": 1530, "summit_m": 1830, "forecast_elev_m": 1760},
    {"id": "shirakaba_2in1", "name_ja": "しらかば2in1スキー場", "name_en": "Shirakaba 2-in-1 Ski Resort", "region": "Nagano / Hakuba", "region_ja": "長野・白馬", "pref": "Nagano", "pref_ja": "長野県", "lat": 36.0962, "lon": 138.2629, "base_m": 1550, "summit_m": 1830, "forecast_elev_m": 1760},
    {"id": "shirakabako_royal_hill", "name_ja": "白樺湖ロイヤルヒルスキー場", "name_en": "Shirakabako Royal Hill Ski Resort", "region": "Nagano / Hakuba", "region_ja": "長野・白馬", "pref": "Nagano", "pref_ja": "長野県", "lat": 36.0968, "lon": 138.2387, "base_m": 1450, "summit_m": 1750, "forecast_elev_m": 1680},
    {"id": "shirakaba_ikenotaira", "name_ja": "池の平スノーパーク", "name_en": "Ikenotaira Snow Park", "region": "Nagano / Hakuba", "region_ja": "長野・白馬", "pref": "Nagano", "pref_ja": "長野県", "lat": 36.1098, "lon": 138.2432, "base_m": 1420, "summit_m": 1520, "forecast_elev_m": 1495},
    {"id": "kurumayama", "name_ja": "車山高原SKYPARKスキー場", "name_en": "Kurumayama Kogen Skypark Ski Resort", "region": "Nagano / Hakuba", "region_ja": "長野・白馬", "pref": "Nagano", "pref_ja": "長野県", "lat": 36.1015, "lon": 138.2128, "base_m": 1580, "summit_m": 1925, "forecast_elev_m": 1840},
    {"id": "kirigamine", "name_ja": "霧ヶ峰スキー場", "name_en": "Kirigamine Ski Area", "region": "Nagano / Hakuba", "region_ja": "長野・白馬", "pref": "Nagano", "pref_ja": "長野県", "lat": 36.0965, "lon": 138.1622, "base_m": 1600, "summit_m": 1720, "forecast_elev_m": 1690},
    {"id": "fujimi_panorama", "name_ja": "富士見パノラマリゾート", "name_en": "Fujimi Panorama Resort", "region": "Nagano / Hakuba", "region_ja": "長野・白馬", "pref": "Nagano", "pref_ja": "長野県", "lat": 35.9092, "lon": 138.1883, "base_m": 1050, "summit_m": 1780, "forecast_elev_m": 1620},
    {"id": "fujimi_kogen", "name_ja": "富士見高原スキー場", "name_en": "Fujimi Kogen Ski Resort", "region": "Nagano / Hakuba", "region_ja": "長野・白馬", "pref": "Nagano", "pref_ja": "長野県", "lat": 35.9193, "lon": 138.3078, "base_m": 1250, "summit_m": 1420, "forecast_elev_m": 1380},
    {"id": "norikura_mt", "name_ja": "Mt.乗鞍スノーリゾート", "name_en": "Mt. Norikura Snow Resort", "region": "Nagano / Hakuba", "region_ja": "長野・白馬", "pref": "Nagano", "pref_ja": "長野県", "lat": 36.1172, "lon": 137.6140, "base_m": 1500, "summit_m": 2000, "forecast_elev_m": 1880},
    {"id": "nomugi_toge", "name_ja": "野麦峠スキー場", "name_en": "Nomugi Toge Ski Resort", "region": "Nagano / Hakuba", "region_ja": "長野・白馬", "pref": "Nagano", "pref_ja": "長野県", "lat": 36.0469, "lon": 137.7304, "base_m": 1400, "summit_m": 2130, "forecast_elev_m": 1960},
    {"id": "asahi_prime", "name_ja": "あさひプライムスキー場", "name_en": "Asahi Prime Ski Area", "region": "Nagano / Hakuba", "region_ja": "長野・白馬", "pref": "Nagano", "pref_ja": "長野県", "lat": 36.1174, "lon": 137.8284, "base_m": 940, "summit_m": 1060, "forecast_elev_m": 1030},
    {"id": "ontake", "name_ja": "御嶽スキー場", "name_en": "Ontake Ski Resort", "region": "Nagano / Hakuba", "region_ja": "長野・白馬", "pref": "Nagano", "pref_ja": "長野県", "lat": 35.8659, "lon": 137.5270, "base_m": 1680, "summit_m": 2240, "forecast_elev_m": 2100},
    {"id": "kiso_fukushima", "name_ja": "木曽福島スキー場", "name_en": "Kiso Fukushima Ski Resort (Ski-Only)", "region": "Nagano / Hakuba", "region_ja": "長野・白馬", "pref": "Nagano", "pref_ja": "長野県", "lat": 35.9481, "lon": 137.6795, "base_m": 1120, "summit_m": 1630, "forecast_elev_m": 1500},
    {"id": "ina_ski", "name_ja": "伊那スキーリゾート", "name_en": "Ina Ski Resort", "region": "Nagano / Hakuba", "region_ja": "長野・白馬", "pref": "Nagano", "pref_ja": "長野県", "lat": 35.8153, "lon": 137.9128, "base_m": 900, "summit_m": 1080, "forecast_elev_m": 1040},
    {"id": "komagane", "name_ja": "駒ヶ根高原スキー場", "name_en": "Komagane Kogen Ski Resort", "region": "Nagano / Hakuba", "region_ja": "長野・白馬", "pref": "Nagano", "pref_ja": "長野県", "lat": 35.7404, "lon": 137.8895, "base_m": 850, "summit_m": 960, "forecast_elev_m": 935},
    {"id": "heavens_sonohara", "name_ja": "ヘブンスそのはら", "name_en": "Heavens Sonohara", "region": "Nagano / Hakuba", "region_ja": "長野・白馬", "pref": "Nagano", "pref_ja": "長野県", "lat": 35.4553, "lon": 137.6686, "base_m": 1400, "summit_m": 1602, "forecast_elev_m": 1550},
    {"id": "jibuzaka", "name_ja": "治部坂高原スキー場", "name_en": "Jibuzaka Kogen Ski Resort", "region": "Nagano / Hakuba", "region_ja": "長野・白馬", "pref": "Nagano", "pref_ja": "長野県", "lat": 35.3517, "lon": 137.6762, "base_m": 1187, "summit_m": 1420, "forecast_elev_m": 1365},
    {"id": "hiraya", "name_ja": "ひらや高原スキー場", "name_en": "Hiraya Kogen Ski Area", "region": "Nagano / Hakuba", "region_ja": "長野・白馬", "pref": "Nagano", "pref_ja": "長野県", "lat": 35.3079, "lon": 137.6243, "base_m": 950, "summit_m": 1160, "forecast_elev_m": 1110},

    # =========================================================================
    # KANTO / HOKURIKU / CHUBU 関東・北陸・中部 (13 resorts across 8 prefectures)
    # =========================================================================
    # Toyone village, Aichi (cross-border recreation area): https://www.toyonemura-kanko.jp/spot/detail/831/
    {"id": "chausuyama", "name_ja": "茶臼山高原スキー場", "name_en": "Chausuyama Kogen Ski Resort (Aichi–Nagano)", "region": "Kanto / Chubu", "region_ja": "関東・北陸・中部", "pref": "Aichi", "pref_ja": "愛知県", "lat": 35.2178, "lon": 137.6556, "base_m": 1200, "summit_m": 1358, "forecast_elev_m": 1320},
    {"id": "tenjindaira", "name_ja": "谷川岳天神平", "name_en": "Tenjindaira (Tanigawadake)", "region": "Kanto / Chubu", "region_ja": "関東・北陸・中部", "pref": "Gunma", "pref_ja": "群馬県", "lat": 36.8250, "lon": 138.9550, "base_m": 1319, "summit_m": 1502, "forecast_elev_m": 1450},
    {"id": "kawaba", "name_ja": "川場スキー場", "name_en": "Kawaba Ski Resort", "region": "Kanto / Chubu", "region_ja": "関東・北陸・中部", "pref": "Gunma", "pref_ja": "群馬県", "lat": 36.7781, "lon": 139.1195, "base_m": 1250, "summit_m": 1870, "forecast_elev_m": 1680},
    {"id": "marunuma", "name_ja": "丸沼高原スキー場", "name_en": "Marunuma Kogen", "region": "Kanto / Chubu", "region_ja": "関東・北陸・中部", "pref": "Gunma", "pref_ja": "群馬県", "lat": 36.8115, "lon": 139.3464, "base_m": 1400, "summit_m": 2000, "forecast_elev_m": 1800},
    {"id": "kusatsu", "name_ja": "草津温泉スキー場", "name_en": "Kusatsu Onsen", "region": "Kanto / Chubu", "region_ja": "関東・北陸・中部", "pref": "Gunma", "pref_ja": "群馬県", "lat": 36.6310, "lon": 138.5781, "base_m": 1245, "summit_m": 1600, "forecast_elev_m": 1500},
    {"id": "hunter_mt", "name_ja": "ハンターマウンテン塩原", "name_en": "Hunter Mountain Shiobara", "region": "Kanto / Chubu", "region_ja": "関東・北陸・中部", "pref": "Tochigi", "pref_ja": "栃木県", "lat": 36.9305, "lon": 139.7619, "base_m": 1138, "summit_m": 1638, "forecast_elev_m": 1500},
    {"id": "fujiten", "name_ja": "ふじてんスノーリゾート", "name_en": "Fujiten Snow Resort", "region": "Kanto / Chubu", "region_ja": "関東・北陸・中部", "pref": "Yamanashi", "pref_ja": "山梨県", "lat": 35.4368, "lon": 138.6879, "base_m": 1285, "summit_m": 1485, "forecast_elev_m": 1420},
    {"id": "tateyama", "name_ja": "立山山麓スキー場", "name_en": "Tateyama Sanroku", "region": "Kanto / Chubu", "region_ja": "関東・北陸・中部", "pref": "Toyama", "pref_ja": "富山県", "lat": 36.5681, "lon": 137.4303, "base_m": 580, "summit_m": 1188, "forecast_elev_m": 1050},
    {"id": "ichirino", "name_ja": "白山一里野温泉スキー場", "name_en": "Hakusan Ichirino", "region": "Kanto / Chubu", "region_ja": "関東・北陸・中部", "pref": "Ishikawa", "pref_ja": "石川県", "lat": 36.2624, "lon": 136.7131, "base_m": 550, "summit_m": 1050, "forecast_elev_m": 950},
    {"id": "skijam", "name_ja": "スキージャム勝山", "name_en": "Ski Jam Katsuyama", "region": "Kanto / Chubu", "region_ja": "関東・北陸・中部", "pref": "Fukui", "pref_ja": "福井県", "lat": 36.0695, "lon": 136.5735, "base_m": 610, "summit_m": 1320, "forecast_elev_m": 1180},
    {"id": "takasu", "name_ja": "高鷲スノーパーク", "name_en": "Takasu Snow Park", "region": "Kanto / Chubu", "region_ja": "関東・北陸・中部", "pref": "Gifu", "pref_ja": "岐阜県", "lat": 36.0006, "lon": 136.8647, "base_m": 950, "summit_m": 1550, "forecast_elev_m": 1400},
    {"id": "dynaland", "name_ja": "ダイナランド", "name_en": "Dynaland", "region": "Kanto / Chubu", "region_ja": "関東・北陸・中部", "pref": "Gifu", "pref_ja": "岐阜県", "lat": 35.9913, "lon": 136.8603, "base_m": 950, "summit_m": 1430, "forecast_elev_m": 1320},
    {"id": "washigatake", "name_ja": "鷲ヶ岳スキー場", "name_en": "Washigatake", "region": "Kanto / Chubu", "region_ja": "関東・北陸・中部", "pref": "Gifu", "pref_ja": "岐阜県", "lat": 35.9437, "lon": 136.9269, "base_m": 850, "summit_m": 1250, "forecast_elev_m": 1150},

    # =========================================================================
    # KANSAI / WESTERN JAPAN 関西・中国 (5 resorts across 4 prefectures)
    # =========================================================================
    {"id": "okuibuki", "name_ja": "グランスノー奥伊吹", "name_en": "Gransnow Okuibuki", "region": "Kansai / West", "region_ja": "関西・中国", "pref": "Shiga", "pref_ja": "滋賀県", "lat": 35.5186, "lon": 136.3934, "base_m": 750, "summit_m": 1250, "forecast_elev_m": 1120},
    {"id": "biwako", "name_ja": "びわ湖バレイ", "name_en": "Biwako Valley", "region": "Kansai / West", "region_ja": "関西・中国", "pref": "Shiga", "pref_ja": "滋賀県", "lat": 35.2136, "lon": 135.8916, "base_m": 900, "summit_m": 1174, "forecast_elev_m": 1100},
    {"id": "hachikita", "name_ja": "ハチ・ハチ北高原", "name_en": "Hachi / Hachikita Kogen", "region": "Kansai / West", "region_ja": "関西・中国", "pref": "Hyogo", "pref_ja": "兵庫県", "lat": 35.4035, "lon": 134.5429, "base_m": 580, "summit_m": 1221, "forecast_elev_m": 1080},
    {"id": "daisen", "name_ja": "だいせんホワイトリゾート", "name_en": "Daisen White Resort", "region": "Kansai / West", "region_ja": "関西・中国", "pref": "Tottori", "pref_ja": "鳥取県", "lat": 35.3975, "lon": 133.5363, "base_m": 750, "summit_m": 1265, "forecast_elev_m": 1120},
    {"id": "osorakan", "name_ja": "恐羅漢スノーパーク", "name_en": "Osorakan Snow Park", "region": "Kansai / West", "region_ja": "関西・中国", "pref": "Hiroshima", "pref_ja": "広島県", "lat": 34.5973, "lon": 132.1429, "base_m": 880, "summit_m": 1346, "forecast_elev_m": 1220},
    # Additional tenki.jp resorts. Sayama is indoors; 106 m is outdoor terrain elevation.
    {"id": "sayama", "name_ja": "狭山スキー場", "name_en": "Sayama Indoor Ski Resort", "region": "Kanto / Chubu", "region_ja": "関東・北陸・中部", "pref": "Saitama", "pref_ja": "埼玉県", "lat": 35.76842, "lon": 139.41866, "base_m": None, "summit_m": None, "forecast_elev_m": 106},
    {"id": "whitepia", "name_ja": "ホワイトピアたかす", "name_en": "White Pia Takasu", "region": "Kanto / Chubu", "region_ja": "関東・北陸・中部", "pref": "Gifu", "pref_ja": "岐阜県", "lat": 35.95581, "lon": 136.93488, "base_m": 1050, "summit_m": 1405, "forecast_elev_m": 1300},
    {"id": "yeti", "name_ja": "スノーパーク イエティ", "name_en": "Snow Park Yeti", "region": "Kanto / Chubu", "region_ja": "関東・北陸・中部", "pref": "Shizuoka", "pref_ja": "静岡県", "lat": 35.30008, "lon": 138.76834, "base_m": 1300, "summit_m": 1450, "forecast_elev_m": 1400},
    {"id": "kazawa", "name_ja": "鹿沢スノーエリア", "name_en": "Kazawa Snow Area", "region": "Kanto / Chubu", "region_ja": "関東・北陸・中部", "pref": "Gunma", "pref_ja": "群馬県", "lat": 36.47142, "lon": 138.42961, "base_m": 1350, "summit_m": 1850, "forecast_elev_m": 1700},
    {"id": "rokko", "name_ja": "六甲山スノーパーク", "name_en": "Rokko Snow Park", "region": "Kansai / West", "region_ja": "関西・中国", "pref": "Hyogo", "pref_ja": "兵庫県", "lat": 34.76699, "lon": 135.24192, "base_m": 813, "summit_m": 855, "forecast_elev_m": 840},
    {"id": "tambara", "name_ja": "たんばらスキーパーク", "name_en": "Tambara Ski Park", "region": "Kanto / Chubu", "region_ja": "関東・北陸・中部", "pref": "Gunma", "pref_ja": "群馬県", "lat": 36.77813, "lon": 139.07233, "base_m": 1250, "summit_m": 1550, "forecast_elev_m": 1450},
    {"id": "okutadami", "name_ja": "奥只見丸山スキー場", "name_en": "Okutadami Maruyama", "region": "Niigata / Myoko", "region_ja": "新潟・妙高", "pref": "Niigata", "pref_ja": "新潟県", "lat": 37.16211, "lon": 139.24596, "base_m": 735, "summit_m": 1242, "forecast_elev_m": 1100},
    {"id": "wing_hills", "name_ja": "ウイングヒルズ白鳥リゾート", "name_en": "Wing Hills Shirotori Resort", "region": "Kanto / Chubu", "region_ja": "関東・北陸・中部", "pref": "Gifu", "pref_ja": "岐阜県", "lat": 35.9659, "lon": 136.80282, "base_m": 870, "summit_m": 1350, "forecast_elev_m": 1200},
    {"id": "shiratori_kogen", "name_ja": "スノーウェーブパーク白鳥高原", "name_en": "Snow Wave Park Shiratori Kogen", "region": "Kanto / Chubu", "region_ja": "関東・北陸・中部", "pref": "Gifu", "pref_ja": "岐阜県", "lat": 35.9573, "lon": 136.80509, "base_m": 1100, "summit_m": 1276, "forecast_elev_m": 1220},

    # =========================================================================
    # EXPANDED CENTRAL JAPAN 中部・北陸・関東 (+30 resorts)
    # =========================================================================
    # Gifu (+8)
    {"id": "meiho", "name_ja": "めいほうスキー場", "name_en": "Meiho Ski Resort", "region": "Kanto / Chubu", "region_ja": "関東・北陸・中部", "pref": "Gifu", "pref_ja": "岐阜県", "lat": 35.94899, "lon": 137.02860, "base_m": 899, "summit_m": 1577, "forecast_elev_m": 1420},
    {"id": "hirugano", "name_ja": "ひるがの高原スキー場", "name_en": "Hirugano Kogen Ski Resort", "region": "Kanto / Chubu", "region_ja": "関東・北陸・中部", "pref": "Gifu", "pref_ja": "岐阜県", "lat": 36.00552, "lon": 136.91280, "base_m": 868, "summit_m": 1025, "forecast_elev_m": 980},
    {"id": "hida_nagareha", "name_ja": "スターシュプール飛騨流葉スキー場", "name_en": "Hida Nagareha Ski Resort", "region": "Kanto / Chubu", "region_ja": "関東・北陸・中部", "pref": "Gifu", "pref_ja": "岐阜県", "lat": 36.31628, "lon": 137.23479, "base_m": 745, "summit_m": 1398, "forecast_elev_m": 1250},
    {"id": "honokidaira", "name_ja": "ほうのき平スキー場", "name_en": "Honokidaira Ski Area", "region": "Kanto / Chubu", "region_ja": "関東・北陸・中部", "pref": "Gifu", "pref_ja": "岐阜県", "lat": 36.16961, "lon": 137.49189, "base_m": 1230, "summit_m": 1537, "forecast_elev_m": 1450},
    {"id": "hida_kawai", "name_ja": "飛騨かわいスキー場", "name_en": "Hida Kawai Ski Resort", "region": "Kanto / Chubu", "region_ja": "関東・北陸・中部", "pref": "Gifu", "pref_ja": "岐阜県", "lat": 36.23491, "lon": 137.07852, "base_m": 852, "summit_m": 1213, "forecast_elev_m": 1120},
    {"id": "mont_deus", "name_ja": "モンデウス飛騨位山スノーパーク", "name_en": "Mont Deus Hida Kuraiyama", "region": "Kanto / Chubu", "region_ja": "関東・北陸・中部", "pref": "Gifu", "pref_ja": "岐阜県", "lat": 36.05784, "lon": 137.21952, "base_m": 899, "summit_m": 1162, "forecast_elev_m": 1080},
    {"id": "hida_takayama", "name_ja": "飛騨高山スキー場", "name_en": "Hida Takayama Ski Area", "region": "Kanto / Chubu", "region_ja": "関東・北陸・中部", "pref": "Gifu", "pref_ja": "岐阜県", "lat": 36.14128, "lon": 137.43597, "base_m": 1308, "summit_m": 1534, "forecast_elev_m": 1460},
    {"id": "hirayu_onsen", "name_ja": "平湯温泉スキー場", "name_en": "Hirayu Onsen Ski Area", "region": "Kanto / Chubu", "region_ja": "関東・北陸・中部", "pref": "Gifu", "pref_ja": "岐阜県", "lat": 36.18538, "lon": 137.55987, "base_m": 1311, "summit_m": 1781, "forecast_elev_m": 1620},
    # Toyama (+5)
    {"id": "iox_arosa", "name_ja": "イオックス・アローザ", "name_en": "IOX-AROSA", "region": "Kanto / Chubu", "region_ja": "関東・北陸・中部", "pref": "Toyama", "pref_ja": "富山県", "lat": 36.51457, "lon": 136.81216, "base_m": 357, "summit_m": 775, "forecast_elev_m": 680},
    {"id": "takanbo", "name_ja": "タカンボースキー場", "name_en": "Takanbo Ski Resort", "region": "Kanto / Chubu", "region_ja": "関東・北陸・中部", "pref": "Toyama", "pref_ja": "富山県", "lat": 36.37743, "lon": 136.86266, "base_m": 417, "summit_m": 742, "forecast_elev_m": 660},
    {"id": "taira_toyama", "name_ja": "たいらスキー場", "name_en": "Taira Ski Area", "region": "Kanto / Chubu", "region_ja": "関東・北陸・中部", "pref": "Toyama", "pref_ja": "富山県", "lat": 36.44017, "lon": 136.92527, "base_m": 635, "summit_m": 928, "forecast_elev_m": 850},
    {"id": "ushidake", "name_ja": "牛岳温泉スキー場", "name_en": "Ushidake Onsen Ski Area", "region": "Kanto / Chubu", "region_ja": "関東・北陸・中部", "pref": "Toyama", "pref_ja": "富山県", "lat": 36.56639, "lon": 137.05480, "base_m": 334, "summit_m": 650, "forecast_elev_m": 580},
    {"id": "unazuki", "name_ja": "宇奈月スノーパーク", "name_en": "Unazuki Snow Park", "region": "Kanto / Chubu", "region_ja": "関東・北陸・中部", "pref": "Toyama", "pref_ja": "富山県", "lat": 36.81018, "lon": 137.58445, "base_m": 246, "summit_m": 434, "forecast_elev_m": 380},
    # Ishikawa (+2)
    {"id": "hakusan_seymour", "name_ja": "白山セイモアスキー場", "name_en": "Hakusan Seymour Ski Resort", "region": "Kanto / Chubu", "region_ja": "関東・北陸・中部", "pref": "Ishikawa", "pref_ja": "石川県", "lat": 36.34363, "lon": 136.68549, "base_m": 305, "summit_m": 1020, "forecast_elev_m": 860},
    {"id": "ookuradake", "name_ja": "大倉岳高原スキー場", "name_en": "Ookuradake Kogen Ski Area", "region": "Kanto / Chubu", "region_ja": "関東・北陸・中部", "pref": "Ishikawa", "pref_ja": "石川県", "lat": 36.27956, "lon": 136.53843, "base_m": 276, "summit_m": 504, "forecast_elev_m": 440},
    # Fukui (+3)
    {"id": "imajo365", "name_ja": "今庄365スキー場", "name_en": "Imajo 365 Ski Resort", "region": "Kanto / Chubu", "region_ja": "関東・北陸・中部", "pref": "Fukui", "pref_ja": "福井県", "lat": 35.72138, "lon": 136.14229, "base_m": 433, "summit_m": 754, "forecast_elev_m": 680},
    {"id": "kuzuryu", "name_ja": "九頭竜スキー場", "name_en": "Kuzuryu Ski Resort", "region": "Kanto / Chubu", "region_ja": "関東・北陸・中部", "pref": "Fukui", "pref_ja": "福井県", "lat": 35.89675, "lon": 136.65659, "base_m": 420, "summit_m": 675, "forecast_elev_m": 610},
    {"id": "fukui_izumi", "name_ja": "福井和泉スキー場", "name_en": "Fukui Izumi Ski Resort", "region": "Kanto / Chubu", "region_ja": "関東・北陸・中部", "pref": "Fukui", "pref_ja": "福井県", "lat": 35.93688, "lon": 136.68639, "base_m": 605, "summit_m": 895, "forecast_elev_m": 820},
    # Yamanashi (+2) & Shizuoka (+1)
    {"id": "sun_meadows", "name_ja": "サンメドウズ清里スキー場", "name_en": "Sun Meadows Kiyosato", "region": "Kanto / Chubu", "region_ja": "関東・北陸・中部", "pref": "Yamanashi", "pref_ja": "山梨県", "lat": 35.95017, "lon": 138.40921, "base_m": 1611, "summit_m": 1880, "forecast_elev_m": 1800},
    {"id": "kamui_misaka", "name_ja": "カムイみさかスキー場", "name_en": "Kamui Misaka Ski Area", "region": "Kanto / Chubu", "region_ja": "関東・北陸・中部", "pref": "Yamanashi", "pref_ja": "山梨県", "lat": 35.57997, "lon": 138.75412, "base_m": 879, "summit_m": 1037, "forecast_elev_m": 990},
    {"id": "riverwell_ikawa", "name_ja": "リバウェル井川スキー場", "name_en": "Riverwell Ikawa Ski Area", "region": "Kanto / Chubu", "region_ja": "関東・北陸・中部", "pref": "Shizuoka", "pref_ja": "静岡県", "lat": 35.21823, "lon": 138.27845, "base_m": 1410, "summit_m": 1436, "forecast_elev_m": 1430},
    # Gunma (+8) & Tochigi (+1)
    {"id": "oze_iwakura", "name_ja": "ホワイトワールド尾瀬岩鞍", "name_en": "White World Oze Iwakura", "region": "Kanto / Chubu", "region_ja": "関東・北陸・中部", "pref": "Gunma", "pref_ja": "群馬県", "lat": 36.82057, "lon": 139.21087, "base_m": 1043, "summit_m": 1695, "forecast_elev_m": 1540},
    {"id": "hodaigi", "name_ja": "群馬みなかみほうだいぎスキー場", "name_en": "Minakami Hodaigi Ski Resort", "region": "Kanto / Chubu", "region_ja": "関東・北陸・中部", "pref": "Gunma", "pref_ja": "群馬県", "lat": 36.83337, "lon": 139.08074, "base_m": 831, "summit_m": 1384, "forecast_elev_m": 1250},
    {"id": "palcall_tsumagoi", "name_ja": "パルコール嬬恋リゾート", "name_en": "Palcall Tsumagoi Resort", "region": "Kanto / Chubu", "region_ja": "関東・北陸・中部", "pref": "Gunma", "pref_ja": "群馬県", "lat": 36.55752, "lon": 138.45021, "base_m": 1386, "summit_m": 2089, "forecast_elev_m": 1900},
    {"id": "ogna_hotaka", "name_ja": "オグナほたかスキー場", "name_en": "Oguna Hotaka Ski Resort", "region": "Kanto / Chubu", "region_ja": "関東・北陸・中部", "pref": "Gunma", "pref_ja": "群馬県", "lat": 36.78279, "lon": 139.16434, "base_m": 1242, "summit_m": 1802, "forecast_elev_m": 1660},
    {"id": "manza_onsen", "name_ja": "万座温泉スキー場", "name_en": "Manza Onsen Ski Resort", "region": "Kanto / Chubu", "region_ja": "関東・北陸・中部", "pref": "Gunma", "pref_ja": "群馬県", "lat": 36.63975, "lon": 138.50291, "base_m": 1658, "summit_m": 1987, "forecast_elev_m": 1900},
    {"id": "oze_tokura", "name_ja": "スノーパーク尾瀬戸倉", "name_en": "Snow Park Oze Tokura", "region": "Kanto / Chubu", "region_ja": "関東・北陸・中部", "pref": "Gunma", "pref_ja": "群馬県", "lat": 36.85148, "lon": 139.24452, "base_m": 1077, "summit_m": 1392, "forecast_elev_m": 1300},
    {"id": "katashina_kogen", "name_ja": "かたしな高原スキー場", "name_en": "Katashina Kogen Ski Resort", "region": "Kanto / Chubu", "region_ja": "関東・北陸・中部", "pref": "Gunma", "pref_ja": "群馬県", "lat": 36.81031, "lon": 139.22189, "base_m": 950, "summit_m": 1263, "forecast_elev_m": 1180},
    {"id": "minakami_kogen", "name_ja": "水上高原スキーリゾート", "name_en": "Minakami Kogen Ski Resort", "region": "Kanto / Chubu", "region_ja": "関東・北陸・中部", "pref": "Gunma", "pref_ja": "群馬県", "lat": 36.85762, "lon": 139.07757, "base_m": 851, "summit_m": 1244, "forecast_elev_m": 1140},
    {"id": "nikko_yumoto", "name_ja": "日光湯元温泉スキー場", "name_en": "Nikko Yumoto Onsen Ski Park", "region": "Kanto / Chubu", "region_ja": "関東・北陸・中部", "pref": "Tochigi", "pref_ja": "栃木県", "lat": 36.80482, "lon": 139.41396, "base_m": 1506, "summit_m": 1674, "forecast_elev_m": 1620},

    # =========================================================================
    # EXPANDED WESTERN JAPAN 関西・中国・四国・九州 (+32 resorts)
    # =========================================================================
    # Mie (+1) & Nara (+1)
    {"id": "gozaisho", "name_ja": "御在所スキー場", "name_en": "Gozaisho Ski Area", "region": "Kansai / West", "region_ja": "関西・西日本", "pref": "Mie", "pref_ja": "三重県", "lat": 35.02027, "lon": 136.42252, "base_m": 1149, "summit_m": 1203, "forecast_elev_m": 1190},
    {"id": "dorogawa", "name_ja": "スノーパーク洞川", "name_en": "Snow Park Dorogawa", "region": "Kansai / West", "region_ja": "関西・西日本", "pref": "Nara", "pref_ja": "奈良県", "lat": 34.28709, "lon": 135.90056, "base_m": 967, "summit_m": 1036, "forecast_elev_m": 1020},
    # Shiga (+4)
    {"id": "hakodateyama", "name_ja": "びわ湖箱館山スキー場", "name_en": "Biwako Hakodateyama Ski Resort", "region": "Kansai / West", "region_ja": "関西・西日本", "pref": "Shiga", "pref_ja": "滋賀県", "lat": 35.43823, "lon": 135.98536, "base_m": 551, "summit_m": 684, "forecast_elev_m": 650},
    {"id": "yogo_yap", "name_ja": "ヨゴコーゲンリゾート・ヤップ", "name_en": "Yogo Kogen Resort YAP", "region": "Kansai / West", "region_ja": "関西・西日本", "pref": "Shiga", "pref_ja": "滋賀県", "lat": 35.69702, "lon": 136.15459, "base_m": 552, "summit_m": 737, "forecast_elev_m": 690},
    {"id": "ohana_resort", "name_ja": "国境高原スノーパーク（オハナリゾート）", "name_en": "Ohana Resort (Kunizakai)", "region": "Kansai / West", "region_ja": "関西・西日本", "pref": "Shiga", "pref_ja": "滋賀県", "lat": 35.53535, "lon": 136.09019, "base_m": 382, "summit_m": 588, "forecast_elev_m": 530},
    {"id": "kutsuki", "name_ja": "朽木スキー場", "name_en": "Kutsuki Snow Park", "region": "Kansai / West", "region_ja": "関西・西日本", "pref": "Shiga", "pref_ja": "滋賀県", "lat": 35.32697, "lon": 135.93950, "base_m": 450, "summit_m": 577, "forecast_elev_m": 540},
    # Hyogo (+9)
    {"id": "sky_valley", "name_ja": "スカイバレイスキー場", "name_en": "Sky Valley Ski Resort", "region": "Kansai / West", "region_ja": "関西・西日本", "pref": "Hyogo", "pref_ja": "兵庫県", "lat": 35.39489, "lon": 134.56624, "base_m": 536, "summit_m": 992, "forecast_elev_m": 880},
    {"id": "hyper_tohachi", "name_ja": "ハイパーボウル東鉢", "name_en": "Hyper Bowl Tohachi", "region": "Kansai / West", "region_ja": "関西・西日本", "pref": "Hyogo", "pref_ja": "兵庫県", "lat": 35.38895, "lon": 134.56255, "base_m": 659, "summit_m": 1026, "forecast_elev_m": 930},
    {"id": "hyonosen_kokusai", "name_ja": "氷ノ山国際スキー場", "name_en": "Hyonosen Kokusai Ski Resort", "region": "Kansai / West", "region_ja": "関西・西日本", "pref": "Hyogo", "pref_ja": "兵庫県", "lat": 35.36318, "lon": 134.52976, "base_m": 606, "summit_m": 943, "forecast_elev_m": 860},
    {"id": "ojiro", "name_ja": "おじろスキー場", "name_en": "Ojiro Ski Resort", "region": "Kansai / West", "region_ja": "関西・西日本", "pref": "Hyogo", "pref_ja": "兵庫県", "lat": 35.46460, "lon": 134.51302, "base_m": 613, "summit_m": 861, "forecast_elev_m": 790},
    {"id": "up_kannabe", "name_ja": "アップかんなべスキー場", "name_en": "Up Kannabe Ski Resort", "region": "Kansai / West", "region_ja": "関西・西日本", "pref": "Hyogo", "pref_ja": "兵庫県", "lat": 35.50453, "lon": 134.67846, "base_m": 282, "summit_m": 399, "forecast_elev_m": 370},
    {"id": "manba", "name_ja": "万場スキー場", "name_en": "Manba Ski Resort", "region": "Kansai / West", "region_ja": "関西・西日本", "pref": "Hyogo", "pref_ja": "兵庫県", "lat": 35.49210, "lon": 134.65518, "base_m": 346, "summit_m": 610, "forecast_elev_m": 540},
    {"id": "chikusa", "name_ja": "ちくさ高原スキー場", "name_en": "Chikusa Kogen Ski Resort", "region": "Kansai / West", "region_ja": "関西・西日本", "pref": "Hyogo", "pref_ja": "兵庫県", "lat": 35.21778, "lon": 134.38729, "base_m": 907, "summit_m": 1125, "forecast_elev_m": 1060},
    {"id": "mineyama", "name_ja": "峰山高原リゾート WHITE PEAK", "name_en": "Mineyama Kogen White Peak", "region": "Kansai / West", "region_ja": "関西・西日本", "pref": "Hyogo", "pref_ja": "兵庫県", "lat": 35.13067, "lon": 134.66407, "base_m": 923, "summit_m": 1048, "forecast_elev_m": 1010},
    {"id": "wakasugi_oya", "name_ja": "若杉高原おおやスキー場", "name_en": "Wakasugi Kogen Ohya", "region": "Kansai / West", "region_ja": "関西・西日本", "pref": "Hyogo", "pref_ja": "兵庫県", "lat": 35.28198, "lon": 134.58879, "base_m": 675, "summit_m": 832, "forecast_elev_m": 790},
    # Tottori (+2) & Shimane (+2)
    {"id": "wakasa_hyonosen", "name_ja": "わかさ氷ノ山スキー場", "name_en": "Wakasa Hyonosen Ski Resort", "region": "Kansai / West", "region_ja": "関西・西日本", "pref": "Tottori", "pref_ja": "鳥取県", "lat": 35.34900, "lon": 134.49130, "base_m": 770, "summit_m": 1187, "forecast_elev_m": 1080},
    {"id": "okudaisen", "name_ja": "奥大山スキー場", "name_en": "Oku-Daisen Ski Resort", "region": "Kansai / West", "region_ja": "関西・西日本", "pref": "Tottori", "pref_ja": "鳥取県", "lat": 35.34445, "lon": 133.55917, "base_m": 773, "summit_m": 993, "forecast_elev_m": 930},
    {"id": "mizuho_highland", "name_ja": "瑞穂ハイランド", "name_en": "Mizuho Highland", "region": "Kansai / West", "region_ja": "関西・西日本", "pref": "Shimane", "pref_ja": "島根県", "lat": 34.79597, "lon": 132.39086, "base_m": 491, "summit_m": 1212, "forecast_elev_m": 1050},
    {"id": "kotobiki", "name_ja": "琴引フォレストパーク", "name_en": "Kotobiki Forest Park", "region": "Kansai / West", "region_ja": "関西・西日本", "pref": "Shimane", "pref_ja": "島根県", "lat": 35.05160, "lon": 132.77185, "base_m": 548, "summit_m": 703, "forecast_elev_m": 660},
    # Okayama (+3)
    {"id": "ibukinosato", "name_ja": "いぶきの里スキー場", "name_en": "Ibukinosato Ski Area", "region": "Kansai / West", "region_ja": "関西・西日本", "pref": "Okayama", "pref_ja": "岡山県", "lat": 35.16523, "lon": 133.40712, "base_m": 653, "summit_m": 849, "forecast_elev_m": 800},
    {"id": "onbara", "name_ja": "恩原高原スキー場", "name_en": "Onbara Kogen Ski Area", "region": "Kansai / West", "region_ja": "関西・西日本", "pref": "Okayama", "pref_ja": "岡山県", "lat": 35.31482, "lon": 133.98422, "base_m": 786, "summit_m": 944, "forecast_elev_m": 900},
    {"id": "hiruzen_bear", "name_ja": "ひるぜんベアバレースキー場", "name_en": "Hiruzen Bear Valley", "region": "Kansai / West", "region_ja": "関西・西日本", "pref": "Okayama", "pref_ja": "岡山県", "lat": 35.26030, "lon": 133.59778, "base_m": 590, "summit_m": 726, "forecast_elev_m": 690},
    # Hiroshima (+5)
    {"id": "megahira", "name_ja": "女鹿平温泉めがひらスキー場", "name_en": "Megahira Onsen Ski Resort", "region": "Kansai / West", "region_ja": "関西・西日本", "pref": "Hiroshima", "pref_ja": "広島県", "lat": 34.49715, "lon": 132.13407, "base_m": 592, "summit_m": 1065, "forecast_elev_m": 950},
    {"id": "utopia_saioto", "name_ja": "ユートピアサイオト", "name_en": "Utopia Saioto", "region": "Kansai / West", "region_ja": "関西・西日本", "pref": "Hiroshima", "pref_ja": "広島県", "lat": 34.78239, "lon": 132.32300, "base_m": 736, "summit_m": 1142, "forecast_elev_m": 1040},
    {"id": "yawata191", "name_ja": "やわたハイランド191リゾート", "name_en": "Yawata Highland 191 Resort", "region": "Kansai / West", "region_ja": "関西・西日本", "pref": "Hiroshima", "pref_ja": "広島県", "lat": 34.69391, "lon": 132.15529, "base_m": 774, "summit_m": 951, "forecast_elev_m": 900},
    {"id": "osa_ski", "name_ja": "芸北高原大佐スキー場", "name_en": "Geihoku Kogen Osa Ski Resort", "region": "Kansai / West", "region_ja": "関西・西日本", "pref": "Hiroshima", "pref_ja": "広島県", "lat": 34.74605, "lon": 132.21279, "base_m": 705, "summit_m": 934, "forecast_elev_m": 880},
    {"id": "dogoyama", "name_ja": "道後山高原スキー場", "name_en": "Dogoyama Kogen Ski Resort", "region": "Kansai / West", "region_ja": "関西・西日本", "pref": "Hiroshima", "pref_ja": "広島県", "lat": 35.06094, "lon": 133.20786, "base_m": 732, "summit_m": 1077, "forecast_elev_m": 990},
    # Shikoku: Ehime (+3) & Tokushima (+1)
    {"id": "ishizuchi", "name_ja": "石鎚スキー場", "name_en": "Ishizuchi Ski Area", "region": "Kansai / West", "region_ja": "関西・西日本", "pref": "Ehime", "pref_ja": "愛媛県", "lat": 33.79526, "lon": 133.13111, "base_m": 1261, "summit_m": 1400, "forecast_elev_m": 1360},
    {"id": "kuma_ski", "name_ja": "久万スキーランド", "name_en": "Kuma Ski Land", "region": "Kansai / West", "region_ja": "関西・西日本", "pref": "Ehime", "pref_ja": "愛媛県", "lat": 33.71977, "lon": 132.87704, "base_m": 895, "summit_m": 995, "forecast_elev_m": 970},
    {"id": "solfa_oda", "name_ja": "SOL-FAオダスキーゲレンデ", "name_en": "SOL-FA Oda Ski Gelande", "region": "Kansai / West", "region_ja": "関西・西日本", "pref": "Ehime", "pref_ja": "愛媛県", "lat": 33.54012, "lon": 132.83029, "base_m": 994, "summit_m": 1206, "forecast_elev_m": 1150},
    {"id": "ikawa_kaina", "name_ja": "井川スキー場腕山", "name_en": "Ikawa Ski Resort Kaina", "region": "Kansai / West", "region_ja": "関西・西日本", "pref": "Tokushima", "pref_ja": "徳島県", "lat": 33.96236, "lon": 133.88513, "base_m": 1081, "summit_m": 1172, "forecast_elev_m": 1150},
    # Kyushu: Oita (+1)
    {"id": "kuju_forest", "name_ja": "九重森林公園スキー場", "name_en": "Kuju Forest Park Ski Resort", "region": "Kansai / West", "region_ja": "関西・西日本", "pref": "Oita", "pref_ja": "大分県", "lat": 33.09786, "lon": 131.18437, "base_m": 1159, "summit_m": 1319, "forecast_elev_m": 1280},
]

# Forecast office -> JMA class10 area -> resort IDs. Compiled 2027-01-02
# from JMA /bosai/common/const/{geojson/class10s.json,area.json}, checked
# against class15s. At borders use the resort's host municipality (Abira,
# Iiyama, Kitahiroshima and Yabu). Tokachi is served by the Kushiro feed
# 014100, even though its regional code 014030 also appears as an office.
with open(os.path.join(os.path.dirname(__file__), "data", "jma_areas.json"), encoding="utf-8") as _areas:
    JMA_OFFICES = json.load(_areas)


# Conservative pacing for weighted Open-Meteo free-tier requests.
OPEN_METEO_REQUEST_GAP = 20  # seconds between successful HTTP requests
OPEN_METEO_MAX_RETRIES = 4  # initial request + at most four retries
OPEN_METEO_TIMEOUT_RETRIES = 2
OPEN_METEO_MAX_RETRY_WAIT = 900  # abort rather than ignore a longer Retry-After


def open_meteo_retry_after(value):
    """Parse Retry-After seconds or an HTTP-date; return 0 if unavailable."""
    if not value:
        return 0
    try:
        return max(0, int(value))
    except (ValueError, TypeError):
        try:
            until = parsedate_to_datetime(value)
            if until.tzinfo is None:
                until = until.replace(tzinfo=timezone.utc)
            return max(0, (until - datetime.now(timezone.utc)).total_seconds())
        except (ValueError, TypeError, OverflowError):
            return 0


def open_meteo_json(req):
    """Bound retries per request without splitting a throttled or unavailable API."""
    http_retries = 0
    timeout_retries = 0
    while True:
        try:
            with urllib.request.urlopen(req, timeout=45) as resp:
                return json.loads(resp.read().decode("utf-8"))
        except urllib.error.HTTPError as exc:
            if exc.code not in (429, 500, 502, 503, 504):
                raise
            with exc:
                retry_after = open_meteo_retry_after(exc.headers.get("Retry-After") if exc.headers else None)
            if http_retries >= OPEN_METEO_MAX_RETRIES:
                print(f"Open-Meteo {exc.code}: retry limit reached", flush=True)
                raise
            backoff = 60 if exc.code == 429 else 10
            delay = max(backoff * 2 ** http_retries, retry_after)
            if delay > OPEN_METEO_MAX_RETRY_WAIT:
                print(f"Open-Meteo {exc.code}: requested wait {delay:.0f}s exceeds retry budget", flush=True)
                raise
            http_retries += 1
            print(f"Open-Meteo {exc.code}: retry {http_retries}/{OPEN_METEO_MAX_RETRIES} in {delay:.0f}s", flush=True)
            time.sleep(delay)
        except (TimeoutError, urllib.error.URLError) as exc:
            # urllib wraps TLS handshake timeouts, while reads can time out directly.
            if isinstance(exc, urllib.error.URLError) and not isinstance(exc.reason, TimeoutError):
                raise
            if timeout_retries >= OPEN_METEO_TIMEOUT_RETRIES:
                raise
            delay = OPEN_METEO_REQUEST_GAP * 2 ** timeout_retries
            timeout_retries += 1
            print(f"Open-Meteo timeout: retry {timeout_retries}/{OPEN_METEO_TIMEOUT_RETRIES} in {delay}s", flush=True)
            time.sleep(delay)


def forecast_dates_jst(now):
    start = now.astimezone(JST).date() - timedelta(days=PAST_DAYS)
    return [(start + timedelta(days=i)).isoformat() for i in range(PAST_DAYS + FORECAST_DAYS)]


def fetch_open_meteo_rows(chunk, params, depth=0):
    """Split only the timed-out request, preserving location order and date window."""
    query = dict(params)
    for param, key in (("latitude", "lat"), ("longitude", "lon"), ("elevation", "forecast_elev_m")):
        query[param] = ",".join(str(r[key]) for r in chunk)
    url = "https://api.open-meteo.com/v1/forecast?" + urllib.parse.urlencode(query)
    try:
        rows = open_meteo_json(urllib.request.Request(url, headers={"User-Agent": USER_AGENT}))
    except (TimeoutError, urllib.error.URLError) as exc:
        # Do not multiply HTTP 429s or other non-timeout errors during an outage.
        if isinstance(exc, urllib.error.URLError) and not isinstance(exc.reason, TimeoutError):
            raise
        if depth >= 2 or len(chunk) < 2:
            raise
        mid = len(chunk) // 2
        kind = "hourly" if "hourly" in params else "multi-model"
        print(f"Open-Meteo {kind} timed out, splitting {len(chunk)} into {mid} + {len(chunk)-mid}", flush=True)
        combined = []
        for part in (chunk[:mid], chunk[mid:]):
            time.sleep(OPEN_METEO_REQUEST_GAP)
            combined.extend(fetch_open_meteo_rows(part, params, depth + 1))
        return combined
    if not isinstance(rows, list):
        rows = [rows]
    if len(rows) != len(chunk):
        raise ValueError("Incomplete Open-Meteo batch; snapshot not updated")
    # Validate here so location_id is relative to the actual request, including
    # when a timeout caused this batch to be split recursively.
    for i, (resort, row) in enumerate(zip(chunk, rows)):
        if (not isinstance(row, dict) or row.get("utc_offset_seconds") != 32400
                or row.get("location_id", i) != i or row.get("elevation") != resort["forecast_elev_m"]
                or not all(isinstance(row.get(field), (int, float))
                           and abs(row[field] - resort[key]) <= 0.35
                           for field, key in (("latitude", "lat"), ("longitude", "lon")))):
            raise ValueError(f"Unexpected Open-Meteo location for {resort['id']}")
    return rows


def fetch_open_meteo_chunk(chunk, dates):
    """Fetch multi-model and detail data independently for the same JST interval."""
    # Request A: Multi-model daily snowfall + temperature (4 distinct models)
    params_multi = {
        "daily": "snowfall_sum,temperature_2m_max,temperature_2m_min",
        "models": "best_match,jma_seamless,ecmwf_ifs025,gfs_seamless",
        "timezone": "Asia/Tokyo",
        "start_date": dates[0],
        "end_date": dates[-1],
    }
    raw_multi = fetch_open_meteo_rows(chunk, params_multi)

    if len(raw_multi) != len(chunk) or any(not isinstance(r, dict) or not isinstance(r.get("daily"), dict) for r in raw_multi):
        raise ValueError("Incomplete Open-Meteo multi-model batch; snapshot not updated")
    time.sleep(OPEN_METEO_REQUEST_GAP)

    # Request B: Best-match daily weather/wind/precip + hourly snow_depth & freezing_level
    params_detail = {
        "daily": "weather_code,wind_speed_10m_max,precipitation_probability_max",
        "hourly": "snow_depth,freezing_level_height,snowfall,wind_speed_10m,wind_direction_10m",
        "timezone": "Asia/Tokyo",
        "start_date": dates[0],
        "end_date": dates[-1],
    }
    raw_detail = fetch_open_meteo_rows(chunk, params_detail)

    if len(raw_detail) != len(chunk) or any(not isinstance(r, dict) or not isinstance(r.get("daily"), dict) or not isinstance(r.get("hourly"), dict) for r in raw_detail):
        raise ValueError("Incomplete Open-Meteo detail batch; snapshot not updated")

    if any(item["daily"].get("time") != dates for item in raw_multi + raw_detail):
        raise ValueError("Open-Meteo returned unexpected daily dates")
    hours = [f"{date}T{hour:02}:00" for date in dates for hour in range(24)]
    if any(item["hourly"].get("time") != hours for item in raw_detail):
        raise ValueError("Open-Meteo returned unexpected hourly timestamps")
    def usable(series):
        return (isinstance(series, list) and len(series) == len(dates) and
                any(type(v) in (int, float) and math.isfinite(v) and v >= 0
                    for v in series[PAST_DAYS:PAST_DAYS + 7]))

    snow = ["snowfall_sum_" + key for key in ("jma_seamless", "ecmwf_ifs025", "gfs_seamless")]
    for resort, models, detail in zip(chunk, raw_multi, raw_detail):
        if (not any(usable(models["daily"].get(key)) for key in snow)
                or not any(usable(detail["daily"].get(key)) for key in ("weather_code", "wind_speed_10m_max"))
                or any(models.get("daily_units", {}).get(key, "cm") != "cm" for key in snow + ["snowfall_sum_best_match"])
                or detail.get("daily_units", {}).get("wind_speed_10m_max", "km/h") != "km/h"
                or detail.get("hourly_units", {}).get("snow_depth", "m") != "m"):
            raise ValueError(f"Missing weather coverage or unexpected units for {resort['id']}")
    return raw_multi, raw_detail


def fetch_open_meteo_all(resorts, chunk_size=22, *, now):
    dates = forecast_dates_jst(now)
    all_multi, all_detail = [], []
    for i in range(0, len(resorts), chunk_size):
        chunk = resorts[i:i + chunk_size]
        if i:
            time.sleep(OPEN_METEO_REQUEST_GAP)
        print(f"    Open-Meteo batch {i // chunk_size + 1}/{(len(resorts) + chunk_size - 1) // chunk_size}", flush=True)
        m, d = fetch_open_meteo_chunk(chunk, dates)
        all_multi.extend(m)
        all_detail.extend(d)
    return all_multi, all_detail


import http.client


def parse_metno_daily(data, forecast_dates):
    daily_cm = {d: 0.0 for d in forecast_dates}
    coverage = {d: set() for d in forecast_dates}
    covered_until = None

    series = data.get("properties", {}).get("timeseries", [])
    temperatures = {
        datetime.fromisoformat(step["time"].replace("Z", "+00:00")):
            step["data"]["instant"]["details"]["air_temperature"]
        for step in series
        if step.get("data", {}).get("instant", {}).get("details", {}).get("air_temperature") is not None
    }
    for step in sorted(series, key=lambda step: step["time"]):
        t_utc = datetime.fromisoformat(step["time"].replace("Z", "+00:00"))
        if covered_until is not None and t_utc < covered_until:
            continue

        dblock = step.get("data", {})
        temp = dblock.get("instant", {}).get("details", {}).get("air_temperature")
        n1 = dblock.get("next_1_hours")
        n6 = dblock.get("next_6_hours")

        if n1 and "details" in n1 and n1["details"].get("precipitation_amount") is not None:
            precip = float(n1["details"].get("precipitation_amount") or 0.0)
            dur = timedelta(hours=1)
        elif n6 and "details" in n6 and n6["details"].get("precipitation_amount") is not None:
            precip = float(n6["details"].get("precipitation_amount") or 0.0)
            dur = timedelta(hours=6)
        else:
            continue

        covered_until = t_utc + dur
        if temp is None or precip < 0:
            continue
        # MET gives a block total. Spread it uniformly, estimating temperature
        # at each hourly midpoint when a six-hour endpoint is available.
        hours = int(dur.total_seconds() // 3600)
        end_temp = temperatures.get(covered_until, temp) if hours > 1 else temp
        for hour in range(hours):
            mid = t_utc + timedelta(hours=hour, minutes=30)
            day = mid.astimezone(JST).date().isoformat()
            if day not in daily_cm:
                continue
            coverage[day].add(mid.astimezone(JST).hour)
            c = temp + (end_temp - temp) * (hour + 0.5) / hours
            slr = 1.25 if c <= -6 else 1.05 if c <= -2 else 0.85 if c <= 0 else 0.35 if c <= 0.8 else 0
            daily_cm[day] += max(0, precip) / hours * slr

    return [round(daily_cm[d], 1) if len(coverage[d]) == 24 else None for d in forecast_dates]


def fetch_metno_all(resorts, forecast_dates):
    """Fetch independent forecasts from MET Norway Locationforecast 2.0 (Yr.no)
    over a single polite HTTPS keep-alive connection for the current resort list."""
    headers = {"User-Agent": USER_AGENT, "Connection": "keep-alive"}
    conn = http.client.HTTPSConnection("api.met.no", timeout=10)
    results = []
    for resort in resorts:
        path = (
            "/weatherapi/locationforecast/2.0/compact?"
            f"lat={resort['lat']:.3f}&lon={resort['lon']:.3f}&altitude={resort['forecast_elev_m']}"
        )
        parsed = None
        for attempt in range(2):
            try:
                conn.request("GET", path, headers=headers)
                resp = conn.getresponse()
                body = resp.read()
                if resp.status == 200:
                    parsed = parse_metno_daily(json.loads(body.decode("utf-8")), forecast_dates)
                    break
            except Exception:
                try:
                    conn.close()
                except Exception:
                    pass
                conn = http.client.HTTPSConnection("api.met.no", timeout=10)
        results.append(parsed)
    try:
        conn.close()
    except Exception:
        pass
    return results


def parse_jma_office(report, areas):
    """Never substitute a neighbouring area or infer dates from array order."""
    def jst(stamp):
        dt = datetime.fromisoformat(stamp.replace("Z", "+00:00"))
        if dt.tzinfo is None:
            raise ValueError("Missing JMA time zone")
        return dt.astimezone(JST).strftime("%Y-%m-%d %H:%M")

    issued = jst(report["reportDatetime"])
    result = {}
    for series in report["timeSeries"]:
        for item in series["areas"]:
            area = item["area"]
            code = area["code"]
            if code not in areas or not item.get("weathers"):
                continue
            if len(item["weathers"]) != len(series["timeDefines"]):
                continue
            forecasts = {jst(stamp): re.sub(r"[\u3000\s]+", " ", text).strip()
                         for stamp, text in zip(series["timeDefines"], item["weathers"]) if text}
            if forecasts:
                result[code] = {
                    "office": report["publishingOffice"], "area": area["name"],
                    "resort_ids": areas[code], "report_time": issued, "forecasts": forecasts,
                }
    return result


def fetch_jma_office(office):
    url = f"https://www.jma.go.jp/bosai/forecast/data/forecast/{office}.json"
    req = urllib.request.Request(url, headers={"User-Agent": USER_AGENT})
    try:
        with urllib.request.urlopen(req, timeout=12) as resp:
            data = json.loads(resp.read().decode("utf-8"))
        return parse_jma_office(data[0], JMA_OFFICES[office])
    except (OSError, ValueError, IndexError, KeyError, TypeError, AttributeError) as error:
        print(f"    JMA office {office} unavailable ({type(error).__name__})")
        return {}


def clean_series(arr, length, fallback=None):
    out = []
    for i in range(length):
        v = arr[i] if (arr and i < len(arr)) else None
        if v is None:
            v = fallback[i] if (fallback and i < len(fallback)) else 0.0
        out.append(round(float(v), 1))
    return out


def parse_optional_series(arr, length, rejected=None, source=None):
    """Preserve None for missing/unavailable model days instead of coercing to 0.0."""
    out = []
    for i in range(length):
        v = arr[i] if (arr and i < len(arr)) else None
        if v is not None and (not math.isfinite(float(v)) or float(v) < 0):
            if rejected is not None:
                rejected[source] = rejected.get(source, 0) + 1
            v = None
        out.append(round(float(v), 1) if v is not None else None)
    return out


def build_compact_rows(results):
    """Compact array schema matching index.html hydrateResort."""
    rows = []
    for r in results:
        rows.append([
            r["id"], r["name_ja"], r["name_en"], r["region"], r["region_ja"],
            r["pref"], r["pref_ja"], r["lat"], r["lon"],
            r["base_m"], r["summit_m"], r["forecast_elev_m"],
            [
                r["models"]["consensus"],
                r["models"]["jma"],
                r["models"]["ecmwf"],
                r["models"]["gfs"],
                r["models"]["metno"],
            ],
            r["base_depth_cm"], r["all_daily_depth_cm"],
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
        "nullable_freezing_level": True,
        "past_days": payload["past_days"],
        "forecast_days": payload["forecast_days"],
        "all_dates": payload["all_dates"],
        "sources": payload["sources"],
        "jma_bulletins": payload["jma_bulletins"],
    }, ensure_ascii=False, separators=(",", ":"))

    compact_rows = build_compact_rows(payload["resorts"])
    rows_lines = ",\n      ".join(
        json.dumps(row, ensure_ascii=False, separators=(",", ":"))
        for row in compact_rows
    )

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


def windy_snapshot(resorts, details, now):
    """Keep the previous evening and five JST days so a rolling 72-hour window survives a delayed refresh."""
    midnight = now.astimezone(JST).replace(hour=0, minute=0, second=0, microsecond=0)
    times = [(midnight + timedelta(hours=i)).strftime("%Y-%m-%dT%H:00") for i in range(-8, 120)]
    rows = {}
    for resort, detail in zip(resorts, details, strict=True):
        hourly = detail["hourly"]
        timestamps = hourly["time"]
        start = timestamps.index(times[0])
        if timestamps[start:start + len(times)] != times:
            raise ValueError("Incomplete hourly map timestamps for " + resort["id"])
        row = {}
        for key in ("snowfall", "snow_depth", "wind_speed_10m", "wind_direction_10m"):
            values = hourly[key][start:start + len(times)]
            if len(values) != len(times):
                raise ValueError(f"Incomplete {key} series for {resort['id']}")
            if key == "snowfall":
                values = [v if v is not None and math.isfinite(v) and v >= 0 else None for v in values]
            row[key] = values
        rows[resort["id"]] = row
    return {"generated_at": now.isoformat(timespec="minutes"), "time": times, "resorts": rows}


def write_windy_snapshot(base_dir, resorts, details, now):
    data = windy_snapshot(resorts, details, now)
    path = os.path.join(base_dir, "data", "windy_hourly.json")
    text = json.dumps(data, separators=(",", ":"), allow_nan=False)
    with open(path, "w", encoding="utf-8") as f:
        f.write(text + "\n")


def sum_optional(seq):
    """Only publish a period total when every day has a reading."""
    return round(sum(seq), 1) if seq and None not in seq else None


def main():
    now_jst = datetime.now(JST)

    print(f"1/3 Fetching Open-Meteo 4-model NWP batch for {len(RESORTS)} resorts...")
    raw_multi, raw_detail = fetch_open_meteo_all(RESORTS, now=now_jst)
    all_dates = raw_multi[0]["daily"]["time"]
    n_days = len(all_dates)
    past_days = min(PAST_DAYS, max(0, n_days - FORECAST_DAYS))
    past_dates = all_dates[:past_days]
    forecast_dates = all_dates[past_days:]

    print(f"2/3 Fetching independent MET Norway (Yr.no) forecasts for {len(RESORTS)} resorts...", flush=True)
    metno_fcsts = fetch_metno_all(RESORTS, forecast_dates)
    metno_ok = sum(1 for x in metno_fcsts if x is not None)
    print(f"    MET Norway succeeded for {metno_ok}/{len(RESORTS)} resorts", flush=True)

    print(f"3/3 Fetching JMA forecasts from {len(JMA_OFFICES)} offices...")
    with ThreadPoolExecutor(max_workers=8) as ex:
        jma_bulletins = {}
        for areas in ex.map(fetch_jma_office, JMA_OFFICES):
            jma_bulletins.update(areas)
    print(f"    JMA bulletins available for {len(jma_bulletins)} forecast areas")

    results = []
    rejected_snow = {}
    for resort, m_item, d_item, metno_7d in zip(RESORTS, raw_multi, raw_detail, metno_fcsts):
        md = m_item["daily"]
        dd = d_item["daily"]
        dh = d_item["hourly"]

        best_snow = parse_optional_series(md.get("snowfall_sum_best_match"), n_days, rejected_snow, "best_match")
        jma_snow = parse_optional_series(md.get("snowfall_sum_jma_seamless"), n_days, rejected_snow, "jma_seamless")
        ecmwf_snow = parse_optional_series(md.get("snowfall_sum_ecmwf_ifs025"), n_days, rejected_snow, "ecmwf_ifs025")
        gfs_snow = parse_optional_series(md.get("snowfall_sum_gfs_seamless"), n_days, rejected_snow, "gfs_seamless")

        # Do not report Best Match history as MET Norway observations.
        metno_snow = [None] * past_days + parse_optional_series(metno_7d, n_days - past_days)

        # Multi-source Consensus: average ONLY across models that actually reported data
        consensus_snow = []
        for i in range(n_days):
            if i < past_days:
                raw_vals = [best_snow[i], jma_snow[i], ecmwf_snow[i], gfs_snow[i]]
            else:
                raw_vals = [jma_snow[i], ecmwf_snow[i], gfs_snow[i], metno_snow[i]]
            vals = [v for v in raw_vals if v is not None]
            consensus_snow.append(round(sum(vals) / len(vals), 1) if vals else None)

        all_tmax = [round(float(x), 1) if x is not None else None for x in md.get("temperature_2m_max_best_match", [None] * n_days)]
        all_tmin = [round(float(x), 1) if x is not None else None for x in md.get("temperature_2m_min_best_match", [None] * n_days)]
        all_wind = [round(float(x), 1) if x is not None else None for x in dd.get("wind_speed_10m_max", [None] * n_days)]
        all_wcode = [int(x) if x is not None else None for x in dd.get("weather_code", [None] * n_days)]
        all_precip = [int(x) if x is not None else None for x in (dd.get("precipitation_probability_max") or [None] * n_days)]

        hourly_depth = dh.get("snow_depth", [])
        hourly_flh = dh.get("freezing_level_height", [])
        today_hour_idx = past_days * 24
        depth = hourly_depth[today_hour_idx] if today_hour_idx < len(hourly_depth) else None
        base_depth_cm = round(float(depth) * 100, 1) if depth is not None else None

        all_depth_cm = []
        all_flh_m = []
        for day_idx in range(n_days):
            s = day_idx * 24
            e = s + 24
            slice_d = [float(x) for x in hourly_depth[s:e] if x is not None]
            slice_f = [float(x) for x in hourly_flh[s:e] if x is not None]
            all_depth_cm.append(round(max(slice_d) * 100.0, 1) if slice_d else None)
            all_flh_m.append(round(sum(slice_f) / len(slice_f)) if slice_f else None)

        fcst_7_end = min(n_days, past_days + 7)
        past_snow = consensus_snow[:past_days]
        fcst_snow_7d = consensus_snow[past_days:fcst_7_end]
        fcst_snow_14d = consensus_snow[past_days:]
        fcst_depth = all_depth_cm[past_days:fcst_7_end]
        depth_7d_max = max(fcst_depth) if len(fcst_depth) == 7 and None not in fcst_depth else None

        totals_by_model = {
            "consensus": sum_optional(fcst_snow_7d),
            "jma": sum_optional(jma_snow[past_days:fcst_7_end]),
            "ecmwf": sum_optional(ecmwf_snow[past_days:fcst_7_end]),
            "gfs": sum_optional(gfs_snow[past_days:fcst_7_end]),
            "metno": sum_optional(metno_snow[past_days:fcst_7_end]),
        }
        totals_14d_by_model = {
            "consensus": sum_optional(fcst_snow_14d),
            "jma": sum_optional(jma_snow[past_days:]),
            "ecmwf": sum_optional(ecmwf_snow[past_days:]),
            "gfs": sum_optional(gfs_snow[past_days:]),
            "metno": sum_optional(metno_snow[past_days:]),
        }

        results.append({
            **resort,
            "models": {
                "consensus": consensus_snow,
                "jma": jma_snow,
                "ecmwf": ecmwf_snow,
                "gfs": gfs_snow,
                "metno": metno_snow,
            },
            "totals_7d_by_model": totals_by_model,
            "totals_14d_by_model": totals_14d_by_model,
            "past_72h_cm": sum_optional(past_snow),
            "total_7d_cm": totals_by_model["consensus"],
            "total_14d_cm": totals_14d_by_model["consensus"],
            "base_depth_cm": base_depth_cm,
            "all_daily_depth_cm": all_depth_cm,
            "depth_7d_max_cm": depth_7d_max,
            "depth_gain_cm": round(depth_7d_max - base_depth_cm, 1) if None not in (depth_7d_max, base_depth_cm) else None,
            "all_tmax_c": all_tmax,
            "all_tmin_c": all_tmin,
            "all_wind_kmh": all_wind,
            "all_weather_code": all_wcode,
            "all_precip_prob": all_precip,
            "all_freezing_level_m": all_flh_m,
        })

    payload = {
        "rejected_negative_snow": rejected_snow,
        "generated_at_jst": now_jst.strftime("%Y-%m-%d %H:%M JST"),
        "sources": [
            {"id": "consensus", "name": "Multi-Source Consensus", "name_ja": "統合モデル (4ソース平均)", "provider": "JMA + ECMWF + GFS + MET Norway"},
            {"id": "jma", "name": "JMA MSM/GSM", "name_ja": "気象庁 JMA", "provider": "Japan Meteorological Agency via Open-Meteo"},
            {"id": "ecmwf", "name": "ECMWF IFS", "name_ja": "欧州 ECMWF", "provider": "ECMWF via Open-Meteo"},
            {"id": "gfs", "name": "NOAA GFS", "name_ja": "米国 NOAA GFS", "provider": "NOAA via Open-Meteo"},
            {"id": "metno", "name": "MET Norway (Yr.no)", "name_ja": "ノルウェー気象庁", "provider": "MET Norway Locationforecast 2.0"},
        ],
        "past_days": past_days,
        "forecast_days": len(forecast_dates),
        "past_dates": past_dates,
        "dates": forecast_dates,
        "all_dates": all_dates,
        "jma_bulletins": jma_bulletins,
        "resorts": results,
    }

    base_dir = os.path.dirname(os.path.abspath(__file__))
    out_path = os.path.join(base_dir, "snow_data.json")
    with open(out_path, "w", encoding="utf-8") as f:
        json.dump(payload, f, ensure_ascii=False, indent=2)

    # Keep the previous hourly file if a provider returns incomplete time series.
    try:
        write_windy_snapshot(base_dir, RESORTS, raw_detail, now_jst)
    except (ValueError, KeyError, TypeError) as exc:
        print(f"Hourly map snapshot skipped: {exc}", flush=True)

    synced = sync_embedded_html(os.path.join(base_dir, "index.html"), payload)

    print(f"Done! {len(results)} resorts, {len(jma_bulletins)} JMA forecast areas | Synced index.html: {synced}")
    fmt_v = lambda v: f"{v:5.1f}" if v is not None else "  N/A"
    top = sorted(results, key=lambda r: r["total_7d_cm"] if r["total_7d_cm"] is not None else -1, reverse=True)[:10]
    for i, r in enumerate(top, 1):
        t = r["totals_7d_by_model"]
        print(
            f"{i:2d}. {r['name_en']:26s} ({r['pref']:9s}) | Cons:{fmt_v(t['consensus'])} "
            f"| JMA:{fmt_v(t['jma'])} ECMWF:{fmt_v(t['ecmwf'])} GFS:{fmt_v(t['gfs'])} MET:{fmt_v(t['metno'])}"
        )


if __name__ == "__main__":
    main()
