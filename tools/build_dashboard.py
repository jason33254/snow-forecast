"""Build the Pages dashboard from the current embedded snapshot (npm ci --prefix tools enables minification)."""
import hashlib
import json
import os
from pathlib import Path
import re
import shutil
import subprocess
import sys


def compact(value):
    return json.dumps(value, ensure_ascii=False, separators=(",", ":"), allow_nan=False).replace("<", "\\u003c")


def daily_spread(models, days):
    # Match snowAgreement's one-day spread (model snowfall is in tenths of a cm).
    result = []
    for i in range(days):
        vals = [round(m[i] * 10) for m in models if i < len(m) and m[i] is not None]
        result.append((max(vals) - min(vals)) / 10 if len(vals) > 1 else None)
    return result


def minify(source, text, loader):
    binary = source / "tools/node_modules/.bin" / ("esbuild.cmd" if os.name == "nt" else "esbuild")
    if not binary.exists():
        if os.getenv("GITHUB_ACTIONS") == "true":
            raise RuntimeError("Run npm ci --prefix tools before building")
        return text
    # Classic script mode preserves shared top-level names while shortening local variables.
    return subprocess.run([str(binary), "--loader=" + loader, "--target=es2022",
                           "--minify", "--charset=utf8"],
                          input=text, capture_output=True, encoding="utf-8", check=True).stdout


def asset(folder, name, suffix, text):
    version = hashlib.sha256(text.encode()).hexdigest()[:16]
    path = f"data/{name}-{version}.{suffix}"
    (folder / path).write_text(text, encoding="utf-8")
    return path


def build(source, output):
    if source.resolve() == output.resolve():
        raise ValueError("Use a separate output directory")
    (output / "data").mkdir(parents=True, exist_ok=True)
    html = (source / "index.html").read_text(encoding="utf-8")
    # These are classic scripts with shared globals. Keep their source order.
    css_pattern = r'<link rel="stylesheet" href="(data/[\w.-]+\.css)(?:\?[^"]*)?" />'
    js_pattern = r'<script src="(data/[\w.-]+\.js)(?:\?[^"]*)?"></script>'

    bundled = set()

    def bundle(pattern, separator):
        files = re.findall(pattern, html)
        if not files:
            raise ValueError(f"No matching dashboard assets for {pattern}")
        bundled.update(files)
        return separator.join((source / path).read_text(encoding="utf-8") for path in files)

    # Keep cascade order and cache the page styles across weather refreshes.
    html, rest = html.split("  <style>", 1)
    inline, tail = rest.split("  </style>", 1)
    html += tail
    styles = bundle(css_pattern, "\n") + "\n" + inline
    css = asset(output, "dashboard", "css", minify(source, styles, "css"))
    helpers = bundle(js_pattern, "\n;\n")
    css_link = f'<link rel="stylesheet" href="{css}" />'
    first_css = re.search(css_pattern, html).start()
    html = re.sub(css_pattern, lambda m: css_link if m.start() == first_css else "", html)
    html = re.sub(js_pattern, "", html)

    start = html.index("    const SNAPSHOT_META = ")
    end = html.index("    // __SNOW_SNAPSHOT_END__", start)
    block = html[start:end]
    meta = json.JSONDecoder().raw_decode(block.split("const SNAPSHOT_META = ", 1)[1])[0]
    rows = json.JSONDecoder().raw_decode(block.split("const RAW_ROWS = ", 1)[1])[0]
    extra = {}
    for row in rows:
        consensus, *models = row[12]
        if (len(row) != 21 or len(models) != 4 or row[0] in extra
                or any(len(series) != len(meta["all_dates"]) for series in row[12])):
            raise ValueError(f"Invalid multi-model snapshot for {row[0]}")
        extra[row[0]] = models
        row[12] = [consensus]
        row.append(daily_spread(models, len(meta["all_dates"])))
    meta["models_path"] = asset(output, "models", "json", compact(extra))
    # Parse the numeric arrays as data rather than compiling thousands of JS
    # literals. Encode again to quote the JSON string safely in the inline script.
    encoded_rows = compact(compact(rows))
    html = (html[:start] + f"    const SNAPSHOT_META = {compact(meta)};\n"
            + f"    const RAW_ROWS = JSON.parse({encoded_rows});\n" + html[end:])
    # The small map is useful while the full application is still downloading.
    # Both stages share the same declarations, so no data travels twice.
    head, script = html.split("  <script>\n", 1)
    script, tail = script.rsplit("  </script>", 1)
    first = []
    for begin, finish in [
        ("    const MAP_PROJ =", "    const SOURCE_INFO ="),
        ("    const ZOOM_PRESETS =", "    // ====="),
        ("    const I18N =", "    function t(key)"),
        ("    const PREF_BY_EN =", "    function getSkiPrefectures"),
        ("    function computeMultiPrefViewBox", "    function computePrefectureViewBox"),
    ]:
        left = script.index(begin)
        right = script.index(finish, left)
        first.append(script[left:right])
        script = script[:left] + script[right:]
    first.append((source / "tools/first-forecast.js").read_text(encoding="utf-8"))
    # Preserve the JSON snapshot verbatim (including escapes) while shrinking the boot code.
    boot = "\n".join(first)
    left = boot.index("    const SNAPSHOT_META = ")
    right = boot.index("    // __SNOW_SNAPSHOT_END__", left)
    first_script = (minify(source, boot[:left], "js") + "\n" + boot[left:right]
                    + minify(source, boot[right:], "js"))
    if "</script" in first_script.lower():
        raise ValueError("Unexpected HTML in first forecast")
    # Load the full, cacheable application after the initial forecast. Keep the
    # snapshot in the page, so weather refreshes need no new application bundle.
    app_js = helpers + "\n;\n" + script + "\nfirstForecast(); firstForecast = null;"
    app = asset(output, "app", "js", minify(source, app_js, "js"))
    # Start fetching the controls once the page shell has arrived. Preloading
    # in the head competes with the first map on slower mobile connections.
    head += f'<link rel="preload" href="{app}" as="script" fetchpriority="low" />'

    html = (head.rstrip() + "\n  <script>\n" + first_script +
            f'\n</script>\n  <script id="dashboard-app" src="{app}" defer></script>' + tail)
    # Dynamic imports and on-demand assets (OCR, terrain, etc.) still need their original paths.
    for path in (source / "data").iterdir():
        if path.relative_to(source).as_posix() in bundled:
            continue
        target = output / "data" / path.name
        if path.is_dir():
            shutil.copytree(path, target, dirs_exist_ok=True)
        else:
            shutil.copyfile(path, target)
    # Each deployment stages a matching document, stylesheet and script.
    # The worker also continues handling the existing bus notification scope.
    shell_id = hashlib.sha256(html.encode()).hexdigest()[:16]
    html = html.replace("<html ", f'<html data-trip-shell="{shell_id}" ', 1)
    worker = (source / "bus-sw.js").read_text(encoding="utf-8")
    shell = compact({"id": shell_id, "assets": [app, css]})
    (output / "bus-sw.js").write_text(
        worker.replace("const tripShell = null;", f"const tripShell = {shell};"),
        encoding="utf-8",
    )
    for name in ("bus-icon.png", "bus-small.png", "manifest.webmanifest"):
        (output / name).write_bytes((source / name).read_bytes())
    (output / "index.html").write_text(html, encoding="utf-8")


if __name__ == "__main__":
    build(Path(__file__).resolve().parents[1], Path(sys.argv[1]))
