"""Rebuild stylised Top 10 ridgelines from GSI Japan DEM tiles.
Run python tools/poster_peaks.py [tile-cache-dir] with NumPy, Pillow and curl.
Only needed when editing mountains. The dashboard bundles precomputed profiles.
"""

from pathlib import Path
import math, concurrent.futures, subprocess
import numpy as np
from PIL import Image
import json, sys, tempfile

# Identifier, Chinese, Japanese, summit metres, latitude, longitude,
# viewing azimuth in degrees and half-width in km.
# Aichi's skyline uses Mt. Chausu viewed from the south. The slopes are on
# neighbouring Hagitaro. Toyone gives the summit as 1,415 m on its hiking page.
# https://www.toyonemura-kanko.jp/spot/detail/5/
# https://maps.gsi.go.jp/#17/35.22755/137.65554/
PEAKS = """Fuji 富士山 富士山 3776 35.3606 138.7274 180 12
Yotei 羊蹄山 羊蹄山 1898 42.8267 140.8114 285 7
Iwate 岩手山 岩手山 2038 39.8525 141.0011 140 8
Myoko 妙高山 妙高山 2454 36.8913 138.1134 100 6
Shirouma 白馬岳 白馬岳 2932 36.7586 137.7586 87 6
Ontake 御嶽山 御嶽山 3067 35.8928 137.4803 110 9
Daisen 大山 大山 1729 35.3711 133.5465 280 6
Iwaki 岩木山 岩木山 1625 40.6559 140.303 150 6
Chokai 鳥海山 鳥海山 2236 39.0992 140.0489 215 9
Kumano 藏王・熊野岳 蔵王・熊野岳 1841 38.1436 140.4392 270 6
Katta 藏王・刈田岳 蔵王・刈田岳 1758 38.1278 140.4492 70 5
Bandai 磐梯山 磐梯山 1816 37.6009 140.0721 180 6
Tanigawa 谷川岳 谷川岳 1977 36.837 138.9303 110 4
Nantai 男體山 男体山 2486 36.765 139.4908 190 5
Oyama 立山・雄山 立山・雄山 3003 36.5758 137.6198 255 4
Hakusan 白山 白山 2702 36.155 136.7714 240 6
Arashima 荒島岳 荒島岳 1523 35.9342 136.6014 310 4
Norikura 乘鞍岳 乗鞍岳 3026 36.1064 137.5536 275 8
Chausu 茶臼山 茶臼山 1415 35.22755 137.65554 180 4
Ibuki 伊吹山 伊吹山 1377 35.4178 136.4064 235 5
Hyonosen 冰之山 氷ノ山 1510 35.3539 134.5139 65 5
Osorakan 恐羅漢山 恐羅漢山 1346 34.5955 132.13 100 4
Buko 武甲山 武甲山 1304 35.9515 139.0972 350 4
Gozaisho 御在所岳 御在所岳 1212 35.0204 136.4178 95 4
Hakkyo 八經岳 八経ヶ岳 1915 34.1736 135.9075 110 5
Sanbe 三瓶山 三瓶山 1126 35.1406 132.6222 15 5
Kami-Hiruzen 上蒜山 上蒜山 1202 35.325 133.664 180 5
Ishizuchi 石鎚山 石鎚山 1982 33.767 133.115 20 4
Tsurugi 劍山 剣山 1955 33.8536 134.0942 350 4
Yufu 由布岳 由布岳 1583 33.2823 131.39 205 4
Yokote 橫手山 横手山 2307 36.6682 138.5258 280 4
Kenashi 毛無山 毛無山 1650 36.896 138.481 290 5
Kosha 高社山 高社山 1351 36.800 138.404 180 4
Asama 淺間山 浅間山 2568 36.4064 138.5231 180 7
Tateshina 蓼科山 蓼科山 2531 36.1037 138.295 300 5
Hakkai 八海山 八海山 1778 37.106 139.024 275 4
Teine 手稻山 手稲山 1023 43.076 141.192 60 5
Tokachi 十勝岳 十勝岳 2077 43.418 142.6864 310 6
Asahidake 旭岳 旭岳 2291 43.6636 142.8542 260 6
Hokkaido-Komagatake 北海道駒岳 北海道駒ヶ岳 1131 42.063 140.677 185 6
Hachimantai 八幡平 八幡平 1613 39.9578 140.8542 120 7
Akita-Komagatake 秋田駒岳 秋田駒ヶ岳 1637 39.761 140.8 260 5
Dainichi 大日岳 大日ヶ岳 1709 36.001 136.838 120 5
Shibutsu 至佛山 至仏山 2228 36.9036 139.1733 95 5"""
root = (
    Path(sys.argv[1])
    if len(sys.argv) > 1
    else Path(tempfile.gettempdir()) / "snow-gsi-dem"
)
root.mkdir(exist_ok=True)


def peaks():
    for line in PEAKS.splitlines():
        key, zh, ja, h, lat, lon, ang, w = line.split()
        lat, lon, ang, w = map(float, (lat, lon, ang, w))
        x = (lon + 180) / 360 * 262144
        y = (1 - math.asinh(math.tan(math.radians(lat))) / math.pi) * 131072
        scale = 40075 * math.cos(math.radians(lat)) / 262144
        yield key, zh, ja, int(h), x, y, math.radians(ang), w / scale


def tiles(x, y, r):
    for i in range(int((x - r) // 256), int((x + r) // 256) + 1):
        for j in range(int((y - r) // 256), int((y + r) // 256) + 1):
            yield i, j, root / f"{i}_{j}.png"


def fetch(t):
    i, j, p = t
    if not p.exists():
        subprocess.run(
            [
                "curl",
                "-fsSL",
                "--max-time",
                "18",
                "--retry",
                "1",
                f"https://maps.gsi.go.jp/xyz/dem_png/10/{i}/{j}.png",
                "-o",
                p,
            ],
            check=True,
        )


if __name__ == "__main__":
    with concurrent.futures.ThreadPoolExecutor(6) as pool:
        list(
            pool.map(
                fetch,
                set(
                    t
                    for _, _, _, _, x, y, a, r in peaks()
                    for t in tiles(x, y, r * 1.2)
                ),
            )
        )

    out = {}
    for key, zh, ja, h, x, y, a, r in peaks():
        z = np.arange(-int(r * 1.19), int(r * 1.19) + 1)
        X, Y = np.meshgrid(int(x) + z, int(y) + z)
        H = np.zeros_like(X, dtype=float)
        for i, j, p in tiles(x, y, r * 1.2):
            q = np.array(Image.open(p)).astype(int)
            m = (X // 256 == i) & (Y // 256 == j)
            H[m] = (q[Y[m] % 256, X[m] % 256, :3] @ [65536, 256, 1]) * 0.01
        H[H > 4000] = 0
        D = (X + 0.5 - x) * np.sin(a) - (Y + 0.5 - y) * np.cos(a)
        U = -(X + 0.5 - x) * np.cos(a) - (Y + 0.5 - y) * np.sin(a)
        d = np.hypot(D, U)
        print(key, h, round(H[d <= 5].max()), round(H[d < r * 0.95].max()))
        # Orthographic skyline with a shallow downward viewing angle, faded flanks.
        axis = np.linspace(-1, 1, 81)
        v = np.array(
            [
                (H + 0.09 * h * D / r)[
                    (abs(U / r - u) < max(0.017, 1.2 / r)) & (abs(D) < 0.56 * r)
                ].max()
                for u in axis
            ]
        )
        v = (np.roll(v, 1) + v * 4 + np.roll(v, -1)) / 6
        v = np.maximum(0, v - (abs(axis) ** 2) * h * 0.18)
        v = (v - v.min()) / np.ptp(v)
        yvals = np.rint(208 - 181 * v).astype(int)
        out[key] = [zh, ja, h, yvals.tolist()]
    dest = Path(__file__).resolve().parents[1] / "data/poster-peaks.js"
    source = dest.read_text(encoding="utf-8")
    marker = "  const profiles =\n"
    start = source.index(marker) + len(marker)
    end = source.index(";\n  const regions", start)
    dest.write_text(
        source[:start]
        + json.dumps(
            out, ensure_ascii=False, indent=None, separators=(",", ":")
        ).replace('],"', '],\n  "')
        + source[end:],
        encoding="utf-8",
    )
