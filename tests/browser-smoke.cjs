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
    await p.goto("https://site.test/");
    const dates = await p.evaluate(()=>Array.from({length:7},(_,i)=>japanDate(i)));
    await p.route("https://api.open-meteo.com/v1/forecast?*",route=>{
      const params=new URL(route.request().url()).searchParams;
      if(!params.has("elevation"))return route.fallback();
      const time=dates.flatMap(d=>Array.from({length:24},(_,h)=>d+"T"+String(h).padStart(2,"0")+":00"));
      return route.fulfill({json:params.get("elevation").split(",").map(m=>({
        elevation:Number(m),utc_offset_seconds:32400,
        daily:{time:dates,snowfall_sum:dates.map(()=>0)},
        hourly:{time,snowfall:time.map(()=>0),temperature_2m:time.map(()=>-5)}
      }))});
    });
    await p.evaluate(() => {
      setOpeningFilter(false);
      selectResort("appi", false);
    });
    await p.locator("#mountain-card").scrollIntoViewIfNeeded();
    await p.evaluate(async () => {
      await ensureLeaflet();
      initResortTrailMap(state.allResorts.find((r) => r.id === "appi"));
    });
    await p.waitForFunction(
      () => document.querySelector("#trail-tile-status")?.hidden === false,
    );
    await p.locator('[data-resort-map="3d"]').click();
    await p.waitForSelector(".mt-plan .ski-heading",{timeout:8000});
    for(const [lang,label] of [["en","Ski day"],["ja","滑走日の予報"],["zh","滑雪日預報"]]){
      await p.evaluate(l=>applyLanguage(l),lang);
      assert.equal(await p.locator(".mt-plan .ski-heading b").first().textContent(),label);
    }
    const terrain=p.locator("#mountain-view snow-mountain");
    const switchScene=async mode=>{
      await terrain.locator('.mt-modes [data-mode="'+mode+'"]').click();
      assert.equal(await terrain.getAttribute("data-scene"),mode);
      assert.ok(await terrain.evaluate(el=>el.scrollWidth<=el.clientWidth+1));
    };
    const clock=terrain.locator(".mt-clock strong");
    const before=await clock.textContent();
    await terrain.locator(".mt-grip").click();
    assert.equal(await terrain.locator(".mt-scale").isVisible(),false);
    await switchScene("trails");
    assert.equal(await terrain.locator(".mt-options").isVisible(),true);
    await terrain.locator(".mt-plus").click({clickCount:2});
    await switchScene("lifts");
    assert.equal(await terrain.locator(".mt-empty").isVisible(),false);
    const lifts=terrain.locator(".mt-lift-picker");
    assert.equal(await lifts.isVisible(),true);
    assert.equal(await lifts.locator("option").count(),9);
    await lifts.selectOption({index:1});
    const stations=await terrain.locator(".mt-stations span").allTextContents();
    assert.match(stations[0],/^A · 下站/);
    assert.match(stations[1],/^B · 上站/);
    assert.equal(await clock.isVisible(),false);
    await switchScene("weather");
    assert.equal(await clock.textContent(),before);
    await terrain.locator(".mt-grip").click();
    assert.equal(await terrain.locator(".mt-body .mt-level:visible").count(),3);
    await terrain.locator(".mt-reset").click();
    await p.locator('[data-resort-map="2d"]').click();
    for(const [width,height] of [[390,844],[393,852]]){
      await p.setViewportSize({width,height});
      await p.locator("#mountain-card").scrollIntoViewIfNeeded();
      assert.equal(await p.locator("#back-top").isVisible(),false);
    }
    await p.setViewportSize({width:320,height:568});
    const res = await p.evaluate(async () => {
      const q = (s) => document.querySelector(s);
      const control = q("#resort-trail-map .leaflet-control-zoom-in");
      const dims = [control.offsetWidth, control.offsetHeight];
      const colors = ["dark", "light"].map((t) => {
        applyTheme(t);
        if(t==="dark")q('[data-layer="dark"]').click();
        if(q("#resort-trail-map").classList.contains("trail-dark")!==(t==="dark"))
          throw Error("Trail tile filter out of sync");
        if (trailMapCtrl.activeLayerKey !== (t === "dark" ? "dark" : "topo"))
          throw Error("Default trail layer out of sync");
        for (const btn of document.querySelectorAll('#compare-start, #btn-theme, .quick-tools [data-panel="saved"]')) {
          const style = getComputedStyle(btn);
          const luminance = rgb => rgb.match(/\d+/g).reduce((sum, v, i) => {
            const c = Number(v) / 255;
            return sum + [0.2126,0.7152,0.0722][i] * (c <= .04045 ? c/12.92 : ((c+.055)/1.055)**2.4);
          }, .05);
          const ratio = luminance(style.color)/luminance(style.backgroundColor);
          if (!(Math.max(ratio, 1/ratio) >= 4.5)) throw Error("Theme contrast: "+btn.outerHTML);
        }
        return getComputedStyle(control).backgroundColor;
      });
      if (!q('[data-layer="satellite"]').hidden || q('[data-layer="winter"]').hidden)
        throw Error("Expected winter imagery in Appi");
      q('[data-layer="dark"]').click();
      applyTheme("dark");
      if (trailMapCtrl.activeLayerKey !== "dark") throw Error("Lost chosen base layer");
      applyTheme("light");
      q('[data-layer="topo"]').click();
      const status = !q("#trail-tile-status").hidden;
      q("#unit-imperial").click();
      showTimeframe("forecast14");
      assertDepth();
      function assertDepth() {
        if (
          !document.querySelector(".ext14-summary") ||
          !t("baseToPeak").includes("14")
        )
          throw Error("Missing fortnight forecast");
        for (const r of state.allResorts) {
          // After JST rollover, the final day may not be covered by the snapshot.
          const readings = r.all_daily_depth_cm.slice(state.pastDays, state.pastDays + 14);
          const peak = readings.length === 14 && readings.every(Number.isFinite)
            ? Math.max(...readings) : null;
          if (windowDepth(r) !== peak) throw Error("Depth mismatch " + r.id);
        }
      }
      const pressed = q("#unit-imperial").getAttribute("aria-pressed");
      state.view = "poster";
      syncViewTabs();
      Object.defineProperty(navigator, "clipboard", {
        value: {
          writeText: async () => {
            throw Error("denied");
          },
        },
      });
      q("#btn-copy-ranking").click();
      await new Promise((r) => setTimeout(r, 40));
      const manual = q("#ranking-manual");
      return {
        dims,
        colors,
        status,
        pressed,
        manual: !manual.hidden && manual.value.includes("Top 10"),
      };
    });
    console.log(res);
    assert.deepEqual(res.dims, [44, 44]);
    assert.notEqual(...res.colors);
    assert.equal(res.pressed, "true");
    assert.ok(res.status && res.manual);
    for (const [width, height] of [
      [320, 568],
      [375, 812],
      [390, 844],
      [844, 390],
      [768, 1024],
      [1366, 768],
    ]) {
      await p.setViewportSize({ width, height });
      for (const lang of ["zh", "ja", "en"]) {
        const v = await p.evaluate((lang) => {
          applyLanguage(lang);
          const w = [];
          for (const view of ["matrix", "poster", "explorer"]) {
            state.view = view;
            syncViewTabs();
            w.push(document.documentElement.scrollWidth - innerWidth);
            if (view === "matrix") {
              const el = document.querySelector("#search-input"),
                style = getComputedStyle(el);
              const ctx = document.createElement("canvas").getContext("2d");
              ctx.font = style.fontSize + " " + style.fontFamily;
              w.push(
                ctx.measureText(el.placeholder).width +
                  parseFloat(style.paddingLeft) +
                  parseFloat(style.paddingRight) -
                  el.clientWidth,
              );
            }
          }
          openPlanner("trip");
          const m = document.querySelector("#month-grid");
          w.push(
            m.scrollWidth - m.clientWidth,
            planner.scrollWidth - planner.clientWidth,
          );
          planner.close();
          return w;
        }, lang);
        if (Math.max(...v) > 1) errors.push([width, lang, v]);
      }
    }
    // A confirmed stay alone is enough to browse, even beyond forecast dates.
    await p.setViewportSize({width:320,height:640});
    await p.evaluate(()=>{
      personal={saved:[],trips:[],stays:[{id:"hotel",confirmed:true,name:"Green Leaf",
        pin:[42.8467177,140.6761153],start:japanDate(59),end:japanDate(62)}]};
      localStorage.setItem(storageKey,JSON.stringify(personal));
      journeys.home(true);
    });
    await p.locator("#trip-entry").click();
    assert.equal(await p.evaluate(()=>calendarDay===japanDate(59)),true);
    const days = p.locator("#trip-days button");
    assert.equal(await days.count(),21);
    assert.ok(await days.evaluateAll(buttons=>buttons.every(b=>
      b.getAttribute("aria-label").startsWith(Array.from(b.children,c=>c.textContent).join(" ")))));
    await p.locator("#trip-days [aria-pressed=true] + button").click();
    assert.equal(await p.evaluate(()=>calendarDay===japanDate(60)),true);
    await p.locator("#trip-month-toggle").click();
    assert.ok(await p.locator("#month-grid").isVisible());
    await p.locator("#trip-month-toggle").click();
    assert.equal(await p.locator("#manage-stays").count(),1);
    await p.locator("#journey-choices .pick-settings summary").click();
    await p.locator('#journey-choices [data-daily="radius"]').selectOption("10");
    await p.locator('#journey-choices [data-daily="mode"]').selectOption("transit");
    const times=p.locator(".travel-times");
    assert.match(await times.locator("summary").innerText(),/JST/);
    assert.equal(await times.locator("input").first().isVisible(),false);
    await times.locator("summary").click();
    await times.locator('[data-daily="start"]').fill("09:30");
    assert.ok(await times.locator('[data-daily="end"]').isVisible());
    assert.match(await times.locator("summary").innerText(),/09:30/);
    await p.locator("[data-apply-mode]").click();
    assert.ok(await p.evaluate(()=>personal.flexTravel[japanDate(61)].mode==="transit"));
    await p.locator("#trip-days [aria-pressed=true] + button").click();
    assert.equal(await p.locator('[data-daily="mode"]').inputValue(),"transit");
    await p.locator('[data-daily="mode"]').selectOption("driving");
    await p.locator('#trip-days [aria-pressed=true]').evaluate(e=>e.previousElementSibling.click());
    assert.equal(await p.locator('[data-daily="mode"]').inputValue(),"transit");
    await p.locator("[data-nearby]").click();
    assert.ok(await p.locator(".route-tier").count());
    const candidates=p.locator(".flex-resort");
    assert.ok(await candidates.count()>1);
    assert.ok(await p.evaluate(()=>planner.scrollWidth<=planner.clientWidth+1));
    const candidate=candidates.first();
    assert.equal(await candidate.locator(".candidate-metrics dt").count(),3);
    assert.match(await candidate.locator(".candidate-metrics").innerText(),/Both rides/);
    assert.match(await candidate.locator(".candidate-metrics").innerText(),/Ski time/);
    const id=await candidate.locator("[data-pick]").getAttribute("data-pick");
    for(const item of [candidate,candidates.nth(1)]) await item.locator("[data-shortlist]").click();
    assert.equal(await p.locator(".day-compare [data-visit]").count(),2);
    assert.ok(await p.evaluate(()=>planner.scrollWidth<=planner.clientWidth+1));
    const previewDay=await p.evaluate(()=>calendarDay);
    await p.locator(".day-compare [data-visit]").first().click();
    await p.evaluate(()=>personalDashboard.render());
    assert.deepEqual(await p.evaluate(()=>[state.selectedId,state.tripDate,readPlans().trips.length]),[id,previewDay,0]);
    await p.locator("#trip-entry").click();
    assert.equal(await p.evaluate(()=>calendarDay),previewDay);
    assert.equal(await p.locator(".day-compare [data-visit]").count(),2);
    await candidate.locator("[data-heart]").click();
    assert.deepEqual(await p.evaluate(()=>readPlans().saved),[id]);
    await candidate.locator("[data-pick]").click();
    assert.equal(await p.evaluate(()=>readPlans().trips.length),0);
    assert.ok(await p.locator("#plan-travel-review").isVisible());
    assert.match(await p.locator("#plan-travel-review").innerText(),/Public transport/i);
    await p.locator("#plan-submit").click();
    assert.deepEqual(await p.evaluate(()=>{
      const data=readPlans(),trip=data.trips[0];
      return [data.trips.length,trip.resort,data.transport[trip.date+"/"+trip.resort].mode];
    }),[1,id,"transit"]);
    await p.evaluate(async()=>{
      planner.close();
      setOpeningFilter(false);
      selectResort("sapporo_kokusai",false);
      await mediaRequest;
    });
    assert.equal(await p.locator("#region-tabs").getAttribute("role"),"group");
    assert.ok(await p.locator("#region-tabs button").evaluateAll(buttons=>
      buttons.length>0 && buttons.every(b=>b.getAttribute("aria-pressed")===String(b.classList.contains("active")))));
    assert.equal(await p.evaluate(()=>Object.keys(GERENDE_MAPS).length),343);
    for(const [id,match] of [["hakuba_cortina","hakunori_gelande"],["hakuba_tsugaike","/snow/slopes/"],
        ["katashina_kogen",".jpeg"],["oze_hinoemata","oze-info.jp/news/"],["sahoro","/ski/course-info"]]){
      await p.evaluate(k=>selectResort(k,false),id);
      assert.ok((await p.locator("#btn-gerende-map").getAttribute("href")).includes(match),id);
      if(id==="hakuba_tsugaike"){
        assert.match(await p.locator("#map-language-options").innerText(),/Past season 2024-2025/);
        assert.equal(await p.locator('#map-language-options a[href$="/course-map.pdf"]').count(),1);
      }
    }
    await p.evaluate(()=>selectResort("sapporo_kokusai",false));
    for(const [lang,path] of [["zh","/tw/slopes/"],["ja","/slopes/"],["en","/en/slopes/"]]){
      await p.evaluate(l=>applyLanguage(l),lang);
      assert.equal(await p.locator("#btn-gerende-map").evaluate(e=>e.pathname),path);
      assert.equal(await p.locator("#map-language-options a").count(),3);
      assert.ok(await p.locator('#map-language-options a[href*="/cn/"]').count());
    }
    await p.evaluate(()=>{
      personal={trips:[],saved:[],stays:[{id:"draft",start:japanDate(1),end:japanDate(3),name:"Sahoro Resort Hotel",pin:[43.166868,142.813247],confirmed:false}]};
      localStorage.setItem(storageKey,JSON.stringify(personal));
      journeys.home(true);
    });
    assert.match(await p.locator("#trip-entry").innerText(),/draft/i);
    await p.locator("#trip-entry").click();
    await p.locator("#trip-lodging .stay-pending").first().click();
    await p.locator("#confirm-pin").click();
    await p.locator("#stay-save").click();
    assert.ok(await p.evaluate(()=>readPlans().stays[0].confirmed));
    // The rental owns pickup and return, but daily flight limits must still save.
    assert.equal(await p.evaluate(()=>calendarDay===readPlans().stays[0].start),true);
    await p.locator("#manage-rentals").click();
    const rental=p.locator("#rental-editor");
    await rental.locator("[name=pickup]").fill("09:00");
    await rental.locator("[name=drop]").fill("19:15");
    await rental.locator("[name=destination]").selectOption("ctsRental");
    await rental.locator(".plan-submit").click();
    await p.locator(".car-controls summary").click();
    await p.locator("[data-car=flight]").fill("17:15");
    await p.locator("[data-car-save]").click();
    assert.deepEqual(await p.evaluate(()=>[readPlans().driveDays[calendarDay].flight,drivePlan.forDate(calendarDay,-1).ctx.due]),["17:15",855]);
    // Round 4. Preferences must survive reloading a built site with deferred models.
    await p.evaluate(async () => {
      if (planner.open) planner.close();
      applyLanguage("zh");
      document.getElementById("unit-imperial").click();
      await setWeatherSource("ecmwf");
    });
    await p.reload();
    await p.waitForFunction(() => state.weatherSource === "ecmwf");
    assert.deepEqual(await p.evaluate(() => [state.unit,t("elevation").freezing]),["imperial","結冰線 (32°F)"]);
    const refreshLabel = await p.evaluate(async () => {
      applyLanguage("ja");
      const pending = refreshLiveFromOpenMeteo();
      const text = document.getElementById("refresh-label").textContent;
      await pending;
      return text;
    });
    assert.equal(refreshLabel,"更新中…");
    // Synthetic rankings isolate the tie rule from live snow and opening data.
    const peaks = await p.evaluate(() => {
      setOpeningFilter(false);
      state.forecastExpired=false;
      state.posterMode="7day";
      return ["all","regions"].flatMap(scope => {
        state.posterScope=scope;
        return [0,1].map(amount => {
          for (const r of state.allResorts) r.raw_all_17d_cm=state.allDates.map(()=>amount);
          const data=getPosterData();
          return [data.rows.length>1,data.scope.peak];
        });
      });
    });
    assert.deepEqual(peaks, Array(4).fill([true,"Fuji"]));
    console.log(errors);
    assert.equal(errors.length, 0);
  } finally {
    await b.close();
  }
})();
