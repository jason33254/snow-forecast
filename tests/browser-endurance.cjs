const pw = require("playwright"),
  fs = require("fs"),
  assert = require("node:assert/strict");
// Optional integration test. See QA-STATUS.md for dependency and build instructions.
const pathUtil = require("node:path");
const root = pathUtil.resolve(process.argv[3] || "_site");
const leaflet =
  process.env.LEAFLET_DIST || pathUtil.dirname(require.resolve("leaflet"));
(async () => {
  const engine = process.argv[2],
    browser = pw[engine];
  const b = await browser.launch({
    executablePath:
      (engine === "chromium" && process.env.CHROMIUM_PATH) ||
      browser.executablePath(),
    timeout: 30000,
  });
  try {
    console.log(engine, b.version());
    const p = await b.newPage({
      hasTouch: true,
      viewport: { width: 320, height: 568 },
    });
    const errors = [];
    p.on("pageerror", (e) => {
      errors.push(e.message);
      console.log(e.message.slice(0, 180));
    });
    await p.route("**/*", (r) => {
      const u = new URL(r.request().url());
      if (u.hostname === "cdn.jsdelivr.net" && u.pathname.includes("/leaflet@"))
        return r.fulfill({
          path: pathUtil.join(
            leaflet,
            u.pathname.endsWith(".css") ? "leaflet.css" : "leaflet.js",
          ),
        });
      const path = root + (u.pathname === "/" ? "/index.html" : u.pathname);
      if (u.host !== "site.test" || !fs.existsSync(path)) return r.abort();
      return r.fulfill({ path });
    });
    await p.addInitScript(() => {
      const Native = window.IntersectionObserver;
      window.observerStats = { made: 0, active: 0, disconnects: 0 };
      window.IntersectionObserver = class extends Native {
        targets = new WeakSet();
        count = 0;
        constructor(...args) {
          super(...args);
          observerStats.made++;
        }
        observe(el) {
          super.observe(el);
          if (!this.targets.has(el)) {
            this.targets.add(el);
            this.count++;
            observerStats.active++;
          }
        }
        unobserve(el) {
          super.unobserve(el);
          if (this.targets.delete(el)) {
            this.count--;
            observerStats.active--;
          }
        }
        disconnect() {
          super.disconnect();
          observerStats.disconnects++;
          observerStats.active -= this.count;
          this.count = 0;
          this.targets = new WeakSet();
        }
      };
    });
    const first = JSON.parse(fs.readFileSync("snow_data.json")).dates[0];
    await p.clock.setFixedTime(new Date(first + "T11:15:00+09:00"));
    await p.goto("https://site.test/");
    await p.evaluate(() => {
      setOpeningFilter(false);
      selectResort("appi", false);
      document.querySelector('[data-resort-map="2d"]').click();
    });
    await p.locator("#mountain-card").scrollIntoViewIfNeeded();
    await p.waitForFunction(
      () => trailMapCtrl.map && observerStats.disconnects > 0,
    );
    if (engine === "chromium" && process.env.STRESS) {
      const client = await p.context().newCDPSession(p);
      const samples = [];
      for (let cycle = 0; cycle <= 60; cycle++) {
        await p.evaluate(async () => {
          for (const v of ["poster", "matrix", "explorer"]) {
            document.getElementById("tab-" + v).click();
            if (state.view !== v) throw Error(v);
            await new Promise(requestAnimationFrame);
          }
          openPlanner("trip", "", "2027-01-17");
          planner.close();
        });
        if (cycle % 10) continue;
        await p.evaluate(() => new Promise((r) => setTimeout(r, 300)));
        await client.send("HeapProfiler.collectGarbage");
        const { usedSize } = await client.send("Runtime.getHeapUsage");
        const stats = await client.send("Memory.getDOMCounters");
        const sample = {
          cycle,
          heap: usedSize,
          ...stats,
          ...(await p.evaluate(() => ({
            ...observerStats,
            attached: document.querySelectorAll("*").length,
          }))),
        };
        console.log(JSON.stringify(sample));
        samples.push(sample);
      }
      const base = samples[1],
        end = samples.at(-1);
      assert.equal(end.active, base.active);
      assert.equal(end.made, base.made);
      // A regression budget after warmup, not proof that no leak exists.
      for (const metric of ["heap", "nodes", "jsEventListeners"])
        assert.ok(end[metric] < base[metric] * 1.15, metric);
    }
    // UI
    if (!process.env.STRESS) {
      // A clipped map heading once added a second scroll range to the
      // document. Stress both outer scrollers, including during map changes.
      async function checkMobileNav(step) {
        const edges = await p.evaluate(async () => {
          window.scrollTo(0, 315);
          document.body.scrollTop = 315;
          await new Promise(requestAnimationFrame);
          const content = document.getElementById("app").getBoundingClientRect();
          const nav = document.getElementById("mobile-nav").getBoundingClientRect();
          return [scrollY, document.body.scrollTop, content.top,
            document.documentElement.scrollHeight - innerHeight,
            content.bottom - nav.top, innerHeight - nav.bottom].map(Math.abs);
        });
        assert.ok(edges.every(gap => gap <= 1), JSON.stringify({ step, edges }));
      }
      await p.setViewportSize({ width: 393, height: 852 });
      await p.evaluate(() => applyLanguage("ja"));
      await p.locator("#pref-select").selectOption("Iwate");
      await p.waitForFunction(() => state.selectedPref === "Iwate" && !state.zoomAnimId);
      await checkMobileNav("prefecture");
      await p.locator('.map-label-group[data-map-id="shigarai"]').first().tap();
      await p.waitForFunction(() => state.selectedId === "shigarai" &&
        Math.abs(document.getElementById("mountain-card").getBoundingClientRect().top) < 50);
      await checkMobileNav("pin");
      await p.locator("#mountain-resorts").selectOption("hachimantai");
      await checkMobileNav("change resort");
      await p.locator("#mountain-details").tap();
      await p.waitForFunction(() => Math.abs(document.getElementById("detail-panel-desktop").getBoundingClientRect().top) < 50);
      await checkMobileNav("details");
      await p.locator("#detail-panel-desktop [data-return-map]").first().tap();
      await p.waitForFunction(() => Math.abs(document.getElementById("weather-map-section").getBoundingClientRect().top) < 50);
      await checkMobileNav("back to map");

      // Pick a resort with the keyboard, then restore the space taken by the
      // keyboard and the browser toolbar while the detail card is in view.
      const search = p.locator("#quick-search");
      await search.fill("no-such-resort");
      await p.setViewportSize({ width: 393, height: 516 });
      await search.press("Enter");
      assert.ok(await search.evaluate(el => el === document.activeElement));
      await search.fill("sahoro");
      await p.locator('#quick-results [data-visit="sahoro"]').waitFor();
      await search.press("Enter");
      assert.equal(await p.evaluate(() => state.selectedId), "sahoro");
      assert.ok(await search.evaluate(el => el !== document.activeElement));
      for (const height of [716, 852, 716, 852]) {
        await p.setViewportSize({ width: 393, height });
        await p.locator("#mountain-card").evaluate(el =>
          el.scrollIntoView({ block: "center", behavior: "instant" }),
        );
        await p.waitForFunction(h => innerHeight === h, height);
        await checkMobileNav("search " + height);
      }
      await p.evaluate(() => document.querySelector("#tab-poster").click());
      const issues = [];
      for (const [width, height] of [
        [320, 568],
        [390, 844],
        [393, 852],
        [761, 700],
        [844, 390],
        [1024, 768],
        [1366, 768],
        [1440, 900],
      ]) {
        await p.setViewportSize({ width, height });
        for (const lang of ["zh", "ja", "en"]) {
          const problems = await p.evaluate(async (lang) => {
            applyLanguage(lang);
            const q = (s) => document.querySelector(s),
              problems = new Set();
            const compare = q("#compare-start"),
              css = getComputedStyle(compare);
            if (
              innerWidth === 320 &&
              (Math.min(
                parseFloat(css.paddingLeft),
                parseFloat(css.paddingRight),
              ) < 10 ||
                compare.scrollWidth > compare.clientWidth)
            )
              problems.add("padding");
            if (
              q("#view-poster [data-i18n=weatherCredit]").textContent !==
              {
                zh: "天氣資料來源",
                ja: "気象データ提供",
                en: "Weather data by",
              }[lang]
            )
              problems.add("credit");
            const root =
              pageScroll() === window
                ? document.scrollingElement
                : pageScroll();
            if (root.scrollWidth > innerWidth + 1) problems.add("overflow");
            const max = root.scrollHeight - root.clientHeight;
            if (max <= 0) throw Error("scroll");
            const frame = () => new Promise(requestAnimationFrame);
            for (const offset of [
              0,
              0.25 * max,
              0.5 * max,
              0.75 * max,
              max - 120,
              max - 60,
              max - 20,
              max,
            ]) {
              pageScroll().scrollTo({
                top: Math.max(0, offset),
                behavior: "instant",
              });
              await frame();
              await frame();
              for (const control of ["#back-top", "#mobile-nav"]) {
                const b = q(control).getBoundingClientRect();
                if (!b.width) continue;
                if (control === "#mobile-nav" &&
                    (Math.abs(b.bottom - innerHeight) > 1 ||
                     Math.abs(root.getBoundingClientRect().bottom - b.top) > 1 ||
                     window.scrollY !== 0))
                  problems.add("detached mobile navigation");
                for (const el of document.querySelectorAll(
                  ".site-footer>span,#view-poster [data-i18n=weatherCredit],.poster-signature a,#poster-summit",
                )) {
                  const a = el.getBoundingClientRect();
                  if (
                    a.right > b.left &&
                    a.left < b.right &&
                    a.bottom > b.top &&
                    a.top < b.bottom &&
                    (control === "#back-top" || offset === max)
                  )
                    problems.add(
                      control +
                        " over " +
                        (el.id ||
                          el.dataset.i18n ||
                          el.className ||
                          el.tagName),
                    );
                }
              }
            }
            if (Math.abs(root.scrollTop - max) > 2) problems.add("scroll end");
            return [...problems];
          }, lang);
          if (problems.length) issues.push([width, lang, problems]);
        }
      }
      console.log(JSON.stringify(issues));
      assert.deepEqual(issues, []);
    }
    assert.deepEqual(errors, []);
  } finally {
    await b.close();
  }
})();
