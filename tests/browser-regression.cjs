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
      // After the poster reload a controlling worker can bypass the weather
      // fixtures. The real worker is tested separately in browser-offline-trips.
      serviceWorkers: "block",
    });
    const errors = [];
    p.on("pageerror", (e) => {
      errors.push(e.message);
      console.log(e.message.slice(0, 180));
    });
    await p.context().route(/^https?:/, (r) => {
      const u = new URL(r.request().url());
      if (u.hostname === "cdn.jsdelivr.net" && u.pathname.includes("/leaflet@"))
        return r.fulfill({
          path: pathUtil.join(
            leaflet,
            u.pathname.endsWith(".css") ? "leaflet.css" : "leaflet.js",
          ),
        });
      const path = root + (u.pathname === "/" ? "/index.html" : u.pathname);
      if (u.hostname === "127.0.0.1" && process.env.QA_LOCAL_URL === u.origin)
        return r.continue();
      if (u.host !== "site.test")
        return r.fulfill({
          status: 503,
          headers: { "Access-Control-Allow-Origin": "*" },
          body: "",
        });
      if (!fs.existsSync(path)) return r.abort();
      return r.fulfill({ path });
    });
    const first = JSON.parse(fs.readFileSync("snow_data.json")).dates[0];
    await p.clock.setFixedTime(new Date(first + "T11:15:00+09:00"));
    await p.goto(process.env.QA_LOCAL_URL || "https://site.test/");
    await p.setViewportSize({ width: 844, height: 390 });
    const layout = await p.evaluate(() => {
      const counts = [0, 0],
        table = renderTable,
        poster = renderPosterCard;
      renderTable = () => counts[0]++;
      renderPosterCard = () => counts[1]++;
      try {
        for (let i = 0; i < 5; i++) renderAll(false);
      } finally {
        renderTable = table;
        renderPosterCard = poster;
      }
      return [counts, document.documentElement.scrollWidth];
    });
    assert.deepEqual(layout, [[0, 0], 844]);
    await p.evaluate(async () => {
      await setWeatherSource("jma");
      await loadMapHours();
      if (!mapHours || !hourNote.textContent.includes("Best Match"))
        throw Error(hourNote.textContent);
    });
    await p.setViewportSize({ width: 320, height: 568 });
    const checks = await p.evaluate(async () => {
      setOpeningFilter(false);
      applyLanguage("unknown");
      const fallback = state.lang;
      applyLanguage("ja");
      const stops = Array.from(
        { length: 12 },
        (_, i) =>
          tripTransport.lookup(
            i === 3 ? "niseko" : "niseko_annupuri",
            "",
            "2027-01-17",
            i,
            false,
          )[2],
      );
      const pending = refreshLiveFromOpenMeteo(),
        busy = document.querySelector("#refresh-label").textContent;
      await pending;
      const failure = document.querySelector("#refresh-status").textContent;
      const labels = ["ja", "zh", "en"].map((l) => {
        applyLanguage(l);
        const links = [...document.querySelectorAll(".site-footer a")];
        if (
          !links.length ||
          !links.every((a) =>
            getComputedStyle(a).textDecorationLine.includes("underline"),
          )
        )
          throw Error("footer links");
        return [
          document.querySelector("#refresh-label").textContent,
          document.querySelector("#forecast-age").textContent,
        ];
      });
      return { fallback, stops, busy, failure, labels };
    });
    assert.equal(checks.fallback, "en");
    assert.equal(checks.busy, "更新中…");
    assert.match(checks.failure, /最新予報の取得に失敗/);
    assert.deepEqual(
      checks.labels.map(([l]) => l),
      ["最新データ更新", "即時更新", "Refresh Live"],
    );
    assert.equal(new Set(checks.stops).size, 12);
    assert.ok(checks.stops.every((s) => /[ぁ-ヿ一-龯]/.test(s)));
    await p.evaluate(() => {
      applyLanguage("zh");
      showTimeframe("tomorrow");
      state.view = "poster";
      syncViewTabs();
      const fill = CanvasRenderingContext2D.prototype.fillText;
      CanvasRenderingContext2D.prototype.fillText = function (...args) {
        window.drawn.push(args);
        return fill.apply(this, args);
      };
    });
    for (const mode of ["day", "night", "7day"]) {
      const file = p.waitForEvent("download", { timeout: 10000 });
      file.catch(() => {});
      const info = await p.evaluate((m) => {
        window.drawn = [];
        state.posterMode = m;
        liftRisk = () => 2;
        if (m === "night") {
          nightRank.day = japanDate(1);
          nightRank.days = [nightRank.day];
          nightRank.snapshot = { generated_at: new Date().toISOString() };
          nightRank.totals = new Map(state.allResorts.map((r) => [r.id, 3]));
        }
        renderPosterCard();
        const { badge, rows } = getPosterData();
        if (!rows.length) throw Error(m);
        downloadRanking();
        // Compare the actual labels, without relying on canvas pixel coordinates.
        const drawn=window.drawn.map(([text])=>text);
        const notes=rows.map(({r,peak})=>getPrefName(r.pref,r.pref_ja)+
          (m==="7day"?"   ·   "+peak.slice(5).replace("-", "/"):""));
        const warnings=Array.from(document.querySelectorAll("#poster-tbody .wind-grade"),
          el=>"⚠ "+el.nextSibling.textContent.trim());
        return {badge,drawn,notes,warnings,width:document.documentElement.scrollWidth};
      }, mode);
      const png = fs.readFileSync(await (await file).path());
      assert.equal(png.toString("ascii", 1, 4), "PNG");
      assert.ok(info.drawn.includes(info.badge));
      assert.ok(info.notes.length);
      for(const note of info.notes)assert.ok(info.drawn.includes(note),note);
      assert.equal(info.warnings.length,mode==="night"?0:info.notes.length);
      assert.deepEqual(info.drawn.filter(t=>t.startsWith("⚠ ")),info.warnings);
      assert.equal(info.width,320);
      console.log(mode, info.badge, png.length);
    }
    await p.reload();
    const dates = await p.evaluate(() =>
      Array.from({ length: 7 }, (_, i) => japanDate(i)),
    );
    await p.route("https://api.open-meteo.com/v1/forecast?*", (route) => {
      const par = new URL(route.request().url()).searchParams,
        el = par.get("elevation");
      if (!el)
        return route.fulfill({
          status: 503,
          headers: { "Access-Control-Allow-Origin": "*" },
          body: "",
        });
      const hours = dates.flatMap((d) =>
        Array.from(
          { length: 24 },
          (_, i) => d + "T" + String(i).padStart(2, "0") + ":00",
        ),
      );
      return route.fulfill({
        json: el
          .split(",")
          .map((m) => ({
            elevation: +m,
            utc_offset_seconds: 32400,
            daily: { time: dates, snowfall_sum: dates.map(() => 2) },
            hourly: {
              time: hours,
              snowfall: hours.map(() => 1),
              temperature_2m: hours.map(() => -4),
            },
          })),
      });
    });
    await p.evaluate(() => {
      setOpeningFilter(false);
      selectResort("appi", false);
      showTimeframe("tomorrow");
    });
    await p.waitForFunction(
      () => elevationCache.get("appi")?.status === "ready",
      null,
      { timeout: 9000 },
    );
    await p.evaluate(() => {
      const e = elevationCache.get("appi"),
        d = e.days[1];
      liftWindSnapshot.generated = new Date().toISOString();
      liftWindSnapshot.dates = [d.date];
      liftWindSnapshot.rows.appi = [[10, 15, 44.9, 24, 0]];
      d.values.forEach((v, i) => {
        v.maximum = { speed: [10, 15, 50.97][i] };
        v.gust = 24;
        v.partial = false;
      });
      onElevationLoaded();
    });
    // QA-080 and 065. All consumers must select the newer 51 km/h summit.
    await p.waitForFunction(() =>
      document.querySelector(".mt-lift-risk")?.textContent.includes("51 km/h"),
    );
    for (const [lang, key, heading] of [
      ["en", "Mid-mountain weather", "Ski day"],
      ["ja", "中腹の天気", "滑走日の予報"],
      ["zh", "山腰天氣", "滑雪日預報"],
    ]) {
      await p.evaluate((l) => applyLanguage(l), lang);
      await p.waitForFunction(
        (key) => document.querySelector(".mt-key")?.textContent.includes(key),
        key,
        { timeout: 5000 },
      );
      assert.equal(
        await p.locator(".mt-plan .ski-heading b").first().textContent(),
        heading,
      );
      const levels = await p.evaluate(() => {
        const r = state.allResorts.find((r) => r.id === "appi"),
          date = japanDate(1);
        const bands = Array.from(document.querySelectorAll(".lift-bands"));
        bands.push(tripWindAdvice(r, date).querySelector(".lift-bands"));
        return bands.map((b) => [
          b.querySelector("b").textContent,
          b.querySelector(".wind-grade").dataset.risk,
        ]);
      });
      assert.equal(levels.length, 3);
      assert.ok(
        levels.every(([s, r]) => s.startsWith("51 km/h") && r === "2"),
        JSON.stringify(levels),
      );
    }
    console.log("Appi wind and language OK");
    await p.setViewportSize({ width: 844, height: 390 });
    await p.locator('[data-resort-map="2d"]').click();
    const zoom = p.locator("#resort-trail-map .leaflet-control-zoom-in");
    assert.deepEqual(
      await zoom.evaluate((e) => [e.offsetWidth, e.offsetHeight]),
      [44, 44],
    );
    const startZoom = await p.evaluate(() => trailMapCtrl.map.getZoom());
    await zoom.tap();
    await p.waitForFunction((z) => trailMapCtrl.map.getZoom() > z, startZoom, {
      timeout: 4000,
    });
    await p.setViewportSize({ width: 320, height: 568 });
    await p.unroute("https://api.open-meteo.com/v1/forecast?*");
    await p.route("https://api.open-meteo.com/v1/forecast?*", (route) => {
      const par = new URL(route.request().url()).searchParams;
      if (!par.has("start_date") || !par.has("end_date"))
        return route.fulfill({
          status: 503,
          headers: { "Access-Control-Allow-Origin": "*" },
          body: "",
        });
      const time = Array.from({ length: 17 }, (_, i) =>
        new Date(Date.parse(par.get("start_date")) + i * 86400000)
          .toISOString()
          .slice(0, 10),
      );
      const repeat = (v) => time.map(() => v);
      const rows = par
        .get("latitude")
        .split(",")
        .map((lat, i) => {
          const location = {
            latitude: Number(lat), longitude: Number(par.get("longitude").split(",")[i]),
            elevation: Number(par.get("elevation").split(",")[i]), utc_offset_seconds: 32400, location_id: i,
          };
          if (par.has("models"))
            return {
              ...location,
              daily: {
                time,
                snowfall_sum_best_match: repeat(5),
                snowfall_sum_jma_seamless: repeat(5),
                snowfall_sum_gfs_seamless: repeat(5),
                snowfall_sum_ecmwf_ifs025: repeat(5),
                temperature_2m_max_best_match: repeat(-4),
                temperature_2m_min_best_match: repeat(-8),
              },
            };
          return {
            ...location,
            daily: {
              time,
              wind_speed_10m_max: repeat(8),
              weather_code: repeat(3),
              precipitation_probability_max: repeat(i & 1 ? 0 : null),
            },
            hourly: {
              time: time.flatMap(date => Array.from({length:24}, (_,h) => date+"T"+String(h).padStart(2,"0")+":00")),
              snow_depth: Array(408).fill(i & 2 ? 0 : null),
              freezing_level_height: Array(408).fill(0),
            },
          };
        });
      return route.fulfill({ json: rows });
    });
    const samples = await p.evaluate(async () => {
      windyCtrl.dirtyField = false;
      await setWeatherSource("jma");
      if (!windyCtrl.dirtyField || state.weatherSource !== "jma")
        throw Error("stale field");
      await refreshLiveFromOpenMeteo();
      if (state.refreshFailed) throw Error("refresh failed");
      const i = state.pastDays;
      return state.allResorts
        .slice(0, 4)
        .map((r) => [
          r.base_depth_cm,
          r.all_daily_depth_cm[i],
          r.all_precip_prob[i],
          Number.isFinite(skiScore(r, state.allDates[i])),
        ]);
    });
    assert.deepEqual(samples, [
      [null, null, null, false],
      [null, null, 0, false],
      [0, 0, null, false],
      [0, 0, 0, true],
    ]);
    console.log("Refresh zero and null OK");
    // Stop background elevation retries while navigating between simulated dates.
    await p.evaluate(() => {
      const orig = window.fetch;
      window.fetch = (url, ...args) =>
        String(url).includes("api.open-meteo.com")
          ? Promise.resolve(new Response("", { status: 503 }))
          : orig(url, ...args);
    });
    await p.clock.setFixedTime(new Date("2026-12-28T11:15:00+09:00"));
    for (const date of ["2027-01-17", "2027-01-23"]) {
      const result = await p.evaluate((date) => {
        if (planner.open) planner.close();
        personal = {
          saved: [],
          trips: [{ id: "test", date, resort: "appi" }],
          stays: [
            {
              id: "route",
              name: "ホテルルートイン盛岡駅前",
              start: "2027-01-16",
              end: "2027-01-24",
              confirmed: true,
              pin: [39.70069, 141.1385],
            },
          ],
          transport: {
            [date + "/appi"]: { mode: "transit", start: "09:30", end: "16:00" },
          },
        };
        localStorage.setItem(storageKey, JSON.stringify(personal));
        applyLanguage("ja");
        openPlanner("trip", "", date);
        return document.querySelector(".selected-day").innerText;
      }, date);
      if (date.endsWith("17")) {
        assert.match(result, /乗車 · 盛岡駅西口26番/);
        assert.match(result, /スキー場着 · 安比高原スキー場/);
        assert.match(result, /復路乗車 · 安比高原スキー場/);
        assert.match(result, /停留所着 · 盛岡駅西口/);
        await p.locator(".bus-reminders summary").first().click();
        for (const field of ["start", "end"]) {
          const input = p
            .locator('.trip-transport [data-field="' + field + '"]')
            .first();
          await input.evaluate(
            (e, v) => {
              e.value = v;
              e.dispatchEvent(new Event("change", { bubbles: true }));
            },
            field === "start" ? "10:00" : "15:30",
          );
          assert.ok(
            await p
              .locator(".bus-reminders")
              .first()
              .evaluate((d) => d.open),
          );
        }
        await p.evaluate(() => {
          Object.defineProperty(navigator, "userAgent", { value: "iPhone" });
          document.querySelector('[data-push="save"]').click();
        });
        assert.match(
          await p.locator(".bus-reminders").first().innerText(),
          /Safariの共有からホーム画面/,
        );
      } else assert.match(result, /この日の時刻表は未収録/);
    }
    console.log("Appi directions, reminder edits and unpublished dates OK");
    await p.unroute("https://api.open-meteo.com/v1/forecast?*");
    await p.clock.setFixedTime(new Date(Date.parse(first) + 28 * 86400000));
    await p.reload();
    const stale = await p.evaluate(() => {
      setOpeningFilter(false);
      return ["today", "tomorrow", "forecast", "forecast14"].map((t) => {
        showTimeframe(t);
        state.view = "poster";
        syncViewTabs();
        return [
          state.forecastExpired,
          document.getElementById("forecast-age").hidden,
          getPosterData().rows.length,
        ];
      });
    });
    assert.deepEqual(stale, Array(4).fill([true, false, 0]));
    console.log("Expired snapshot OK");
    await p.clock.setFixedTime(new Date("2026-12-28T11:15:00+09:00"));
    await p.evaluate(() => localStorage.clear());
    await p.reload();

    await p.evaluate(() => {
      applyLanguage("zh");
      lodging.calendar("2027-01-18");
      document.getElementById("manage-stays").click();
    });
    assert.ok(
      await p
        .locator("#stay-link")
        .evaluate((e) => parseFloat(getComputedStyle(e).fontSize) >= 16),
    );
    const png = await p.evaluate(() => {
      const c = document.createElement("canvas");
      c.width = 930;
      c.height = 620;
      const ctx = c.getContext("2d");
      ctx.fillStyle = "#181818";
      ctx.fillRect(0, 0, 930, 620);
      ctx.fillStyle = "white";
      ctx.font = 'bold 36px "Noto Sans CJK JP"';
      [
        "盛岡站前 Route-Inn (16–17/1)",
        "ホテルルートイン盛岡駅前",
        "岩手県盛岡市盛岡駅前通3番25号",
        "2027/01/16",
        "1日前の9:00に通知",
        "1/16 入住 (15:00–00:00), 1/17 退房",
      ].forEach((s, i) => ctx.fillText(s, 32, 70 + 86 * i));
      return c.toDataURL().split(",")[1];
    });
    await p.setInputFiles("#scan-file", {
      name: "calendar.png",
      mimeType: "image/png",
      buffer: Buffer.from(png, "base64"),
    });
    await p.locator("#scan-choices button").first().waitFor({ timeout: 75000 });
    assert.match(
      await p.locator("#scan-panel").innerText(),
      /2027-01-16 15:00 → 2027-01-17/,
    );
    await p.locator("#scan-choices button").first().click();
    await p
      .getByRole("button", { name: "ホテルルートイン盛岡駅前", exact: true })
      .click();
    assert.equal(await p.locator("#stay-start").inputValue(), "2027-01-16");
    assert.equal(await p.locator("#stay-end").inputValue(), "2027-01-17");
    await p.locator("#read-link").click();
    await p.locator("#find-results button").first().click();
    assert.equal(
      await p.locator("#pin-status").getAttribute("data-ready"),
      "false",
    );
    await p.locator("#confirm-pin").click();
    assert.match(
      await p.locator("#pin-status").innerText(),
      /已確認住宿位置。出發前請核對路線/,
    );
    console.log("Calendar OCR and stay confirmation OK");
    await p.locator("#stay-close").click();
    await p.evaluate(() => {
      const date = "2027-01-17";
      personal = {
        trips: [],
        saved: [],
        stays: [],
        journeys: [{ id: "old", areas: ["Iwate"], days: [date], travel: {} }],
      };
      localStorage.setItem(storageKey, JSON.stringify(personal));
      openPlanner("trip", "", date);
      document.querySelector("[data-journey=new]").click();
      document.querySelector('#month-grid [data-day="2027-01-17"]').click();
      document.querySelector("[data-journey=next]").click();
      document.querySelector('#area-list input[value="Iwate"]').click();
      document.querySelector("[data-journey=save]").click();
    });
    assert.match(
      await p.locator("#journey-tools [role=alert]").innerText(),
      /2027-01-17/,
    );
    assert.deepEqual(
      await p.evaluate(() => readPlans().journeys.map((j) => j.id)),
      ["old"],
    );
    console.log("Overlap prevented OK");
    await p.evaluate(() => planner.close());
    await p.reload();
    // Startup refreshes existing reminders after reading IndexedDB. Seed the
    // mock subscription only after that refresh has checked the empty list.
    await p.waitForFunction(() => !planBackup.loading());
    await p.evaluate(async () => {
      const date = "2027-01-17";
      personal = {
        saved: ["gone_resort"],
        trips: [{ id: "test", date, resort: "appi" }],
        stays: [
          {
            id: "route",
            name: "ホテルルートイン盛岡駅前",
            start: "2027-01-16",
            end: "2027-01-24",
            confirmed: true,
            pin: [39.70069, 141.1385],
          },
        ],
        transport: {
          [date + "/appi"]: { mode: "transit", start: "09:30", end: "16:00" },
        },
      };
      const ghost = document.createElement("button");
      ghost.dataset.heart = "gone_resort";
      document.body.append(ghost);
      updateHearts();
      ghost.remove();
      localStorage.setItem(storageKey, JSON.stringify(personal));
      localStorage.setItem(
        "snow-bus-push-v1",
        JSON.stringify({
          [date + "/appi"]: { rides: true, last: true, lead: 15 },
        }),
      );
      const sub = { endpoint: "https://example.invalid/test" },
        reg = { pushManager: { getSubscription: async () => sub } };
      Object.defineProperty(navigator, "serviceWorker", {
        value: { register: async () => reg, ready: Promise.resolve(reg) },
      });
      Object.defineProperty(window, "Notification", {
        value: { permission: "granted" },
      });
      window.sent = [];
      const original = window.fetch;
      window.fetch = async (url, opts) => {
        if (!String(url).includes("snow-forecast-reminders."))
          return original(url, opts);
        const { events } = JSON.parse(opts.body);
        window.sent.push(events);
        return Response.json({ count: events.length });
      };
    });
    for (const [i, lang] of ["ja", "zh", "en"].entries()) {
      await p.evaluate(
        (l) => document.querySelector('[data-lang="' + l + '"]').click(),
        lang,
      );
      await p.waitForFunction((n) => window.sent.length === n, i + 1, {
        timeout: 5000,
      });
    }
    await p.waitForFunction(() => window.sent.length === 3, null, {
      timeout: 5000,
    });
    assert.deepEqual(
      await p.evaluate(() => window.sent.map((a) => [a.length, a[0]?.lang])),
      [
        [3, "ja"],
        [3, "zh"],
        [3, "en"],
      ],
    );
    assert.ok(
      await p.evaluate(() =>
        window.sent.flat().every((e) => !("label" in e) && e.id === "appi"),
      ),
    );
    console.log("Subscribed locale changes OK");
    await p.evaluate(() => {
      window.fetch = (url, opts) =>
        new Promise((resolve, reject) =>
          opts.signal.addEventListener("abort", () =>
            reject(new Error("timeout")),
          ),
        );
      document.querySelector('[data-lang="zh"]').click();
    });
    await p.waitForFunction(
      () => busReminders.warning.includes("推送未同步"),
      null,
      { timeout: 15000 },
    );
    console.log("Push timeout warning OK");
    assert.deepEqual(errors, []);
  } finally {
    await b.close();
  }
})();
