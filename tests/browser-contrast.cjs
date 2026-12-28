// QA-095. Exercise small labels even when the current forecast has no snow.
const { chromium, firefox, webkit } = require("playwright");
const fs = require("node:fs");
const path = require("node:path");
const assert = require("node:assert/strict");
const [engine, root = "_site"] = process.argv.slice(2);

(async () => {
  const browser = await ({ chromium, firefox, webkit })[engine].launch({
    executablePath: engine === "chromium" ? process.env.CHROMIUM_PATH : undefined
  });
  try {
    const page = await browser.newPage({ viewport: { width: 1366, height: 768 } });
    const errors = [];
    page.on("pageerror", e => errors.push(e.message));
    await page.route("**/*", route => {
      const url = new URL(route.request().url());
      const file = path.join(root, url.pathname === "/" ? "index.html" : url.pathname);
      return url.host === "site.test" && fs.existsSync(file) ? route.fulfill({ path: file }) : route.abort();
    });
    await page.goto("https://site.test/");
    await page.addStyleTag({content: "* { transition: none !important }"});
    await page.evaluate(() => {
      applyLanguage("zh");
      setOpeningFilter(false);
    });
    for (const theme of ["light", "dark"]) {
      const readings = await page.evaluate(theme => {
        applyTheme(theme);
        const ratios = {};
        const rgb = value => value.match(/[\d.]+/g).map(Number);
        const blend = (fg, bg, alpha) => bg.map((c,i) => fg[i]*alpha + c*(1-alpha));
        const luminance = color => color.reduce((sum,c,i) => {
          c /= 255;
          return sum + [.2126,.7152,.0722][i] * (c <= .04045 ? c/12.92 : ((c+.055)/1.055)**2.4);
        }, .05);
        function check(name, selector) {
          const node = document.querySelector(selector);
          if (!node) throw Error("Missing "+selector);
          const layers = [];
          for(let n=node; n; n=n.parentElement) layers.unshift(getComputedStyle(n));
          const bg = layers.reduce((base,style) => {
            const color = rgb(style.backgroundColor);
            return blend(color,base,color[3] ?? 1);
          },[255,255,255]);
          const style = layers.at(-1);
          const ink = rgb(style.color);
          const fg = blend(ink,bg,Number(style.opacity)*(ink[3] ?? 1));
          const ratio = luminance(fg)/luminance(bg);
          ratios[name] = Math.max(ratio,1/ratio);
        }
        state.view = "explorer";
        syncViewTabs();
        check("play", "#map-anim-play");
        state.view = "matrix";
        syncViewTabs();
        check("selected", "#region-tabs .active .num");
        check("region", "#region-tabs button:not(.active) span:nth-child(2)");
        check("count", "#region-tabs button:not(.active) .num");
        for (const grade of [3,4]) check("grade"+grade, '#table-intensity-legend [data-grade="'+grade+'"]');
        // Sample the same table backgrounds independently of the live model window.
        const cell = document.querySelector("#resort-tbody tr[data-resort-id] td.right.num");
        cell.innerHTML = '<div class="snow-gain">+1</div><span class="comp-pill past">1</span>';
        check("gain", "#resort-tbody .snow-gain");
        check("past", "#resort-tbody .comp-pill.past");
        return ratios;
      },theme);
      console.log(engine, theme, readings);
      for (const [label,ratio] of Object.entries(readings))
        assert.ok(ratio >= 4.5, theme+" "+label+" "+ratio);
    }
    assert.deepEqual(errors, []);
  } finally {
    await browser.close();
  }
})();
