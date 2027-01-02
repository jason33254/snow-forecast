// Offline checks for localized control names and transport conditions before saving a resort.
const pw = require("playwright"), fs = require("node:fs"), assert = require("node:assert/strict");
const [engine, root = "_site"] = process.argv.slice(2);

(async () => {
  const browser = await pw[engine].launch({executablePath: engine === "chromium" ? process.env.CHROMIUM_PATH : undefined});
  try {
    const p = await browser.newPage({viewport:{width:390,height:844},hasTouch:true,serviceWorkers:"block"});
    const errors = [];
    p.on("pageerror", e => errors.push(e.message));
    await p.route("**/*", route => {
      const url = new URL(route.request().url());
      if (url.host !== "site.test") return route.abort();
      const file = root + (url.pathname === "/" ? "/index.html" : url.pathname);
      return fs.existsSync(file) ? route.fulfill({path:file}) : route.abort();
    });
    await p.clock.setFixedTime(new Date("2027-01-02T19:45:00+09:00"));
    await p.goto("https://site.test/");
    await p.waitForFunction(() => !state.openingLoading);
    await p.click("#source-toggle");
    for (const [lang,nav,pref,units] of [
      ["zh","導覽","選擇都道府縣以放大地圖","顯示單位"],
      ["ja","ナビゲーション","都道府県を選んで拡大","表示単位"],
      ["en","Navigation","Select prefecture to zoom","Units"]
    ]) {
      await p.click('[data-lang="'+lang+'"]');
      assert.equal(await p.locator("#mobile-nav").getAttribute("aria-label"),nav);
      assert.equal(await p.locator("#pref-select").getAttribute("aria-label"),pref);
      assert.equal(await p.locator("#display-options [role=group]").getAttribute("aria-label"),units);
      assert.deepEqual(await p.evaluate(() => [...document.querySelectorAll("[data-i18n-aria]")]
        .filter(el=>!el.ariaLabel || el.ariaLabel==="undefined").map(el=>el.id)),[]);
      const button=p.locator("#btn-theme");
      for (let n=0;n<2;n++) {
        const name=await button.getAttribute("aria-label");
        assert.ok(name.includes((await button.innerText()).trim()));
        assert.equal(await button.getAttribute("title"),name);
        await button.click();
        assert.notEqual(await button.getAttribute("aria-label"),name);
      }
    }
    await p.click("#source-toggle");
    for (const mode of ["saved","trip"]) {
      await p.evaluate(mode => openPlanner(mode),mode);
      for (const lang of ["zh","ja","en"]) {
        // The native modal blocks background clicks. Trigger the normal language handler.
        const title=await p.evaluate(({lang,mode})=>{
          document.querySelector('[data-lang="'+lang+'"]').click();
          return t(mode==="trip"?"navTrip":"navSaved");
        },{lang,mode});
        assert.equal(await p.getByRole("dialog",{name:title,exact:true}).count(),1);
        assert.equal(await p.locator("#month-next").getAttribute("aria-label"),await p.evaluate(()=>t("nextMonth")));
      }
      await p.evaluate(()=>planner.close());
    }
    async function review(id, date, lang="zh", mode="transit") {
      await p.evaluate(({id,date,lang,mode})=>{
        if(planner.open) planner.close();
        applyLanguage(lang);
        const hotel=(name,start,end,pin)=>({id:name,name,start,end,pin,confirmed:true});
        const stays=id==="iwate_kogen" ? [
          hotel("Route Inn","2027-01-16","2027-01-17",[39.70069,141.1385]),
          hotel("ゆこたんの森","2027-01-17","2027-01-20",[39.794563,140.951055])
        ] : [hotel("Sahoro Resort Hotel","2027-02-19","2027-02-23",[43.166868,142.813247])];
        personal={trips:[],saved:[],stays,flexTravel:{[date]:{mode,start:"10:00",end:"16:00"}}};
        openPlanner("trip",id,date);
      },{id,date,lang,mode});
      assert.equal(await p.evaluate(()=>personal.trips.length),0);
      assert.ok(await p.locator("#planner").evaluate(e=>e.scrollWidth<=e.clientWidth+1));
      return p.innerText("#plan-travel-review");
    }
    const route=await review("tomamu","2027-02-21");
    assert.match(route,/08:25 帶廣站南口（十勝廣場前） → 09:35 Tomamu/);
    assert.match(route,/17:00 Tomamu.* → 18:10 帶廣站南口/);
    assert.equal(route.split("須預約").length,2);
    assert.match(route,/9日前.*成團及餘位.*3日前18時.*致電/);
    assert.match(route,/未確認住宿與車站之間的交通/);
    assert.match(await review("tomamu","2027-02-21","ja"),/帯広駅南口.*\n.*帯広駅南口.*\n.*要予約.*9日前/);
    assert.match(await review("tomamu","2027-02-21","en"),/Obihiro Station.*\n.*Obihiro Station.*\n.*booking required.*9 days/);
    assert.doesNotMatch(await review("tomamu","2027-02-22"),/08:25|帶廣站|須預約/);
    assert.doesNotMatch(await review("tomamu","2027-02-21","zh","driving"),/08:25|帶廣站|須預約/);
    assert.match(await review("iwate_kogen","2027-01-17"),/盛岡站西口[\s\S]*預約期限 2027-01-15 JST/);
    const free=await review("teine","2027-02-21");
    assert.match(free,/免預約/);
    assert.doesNotMatch(free,/預約期限|須預約/);
    assert.deepEqual(errors,[]);
    console.log(engine,"control names, dialog titles, booking terms, non-operating day and driving OK");
  } finally { await browser.close(); }
})().catch(error=>{console.error(error);process.exitCode=1;});
