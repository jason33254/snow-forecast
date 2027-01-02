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
      console.log(e.stack||e.message);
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
    const checked="2027-02-21T10:00:00+09:00";
    await p.clock.setFixedTime(new Date(checked));
    p.setDefaultTimeout(30000);
    await p.goto("https://site.test/", {waitUntil:"domcontentloaded",timeout:60000});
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
    const names=await p.evaluate(()=>liftHours.sahoro);
    const rows=names.map(n=>[n,"運行中",""]);
    const timestamps=Object.fromEntries(names.map((n,i)=>[n,i===0?checked:"2027-02-20T10:00:00+09:00"]));
    const area={id:"sahoro",rows,updated:checked,timestamps,asOfCheck:true};
    const regional=[
      {id:"rusutsu",updated:checked,rows:[["イゾラゴンドラ","運行中",""],["羊蹄ゴンドラ","運休",""]]},
      {id:"geto",updated:checked,rows:[],summary:"一部リフト可"}
    ];
    await p.route("**/lift-reports/north.json*",r=>r.fulfill({json:{checked,areas:[area],regional}}));
    let attempts=0;
    await p.route("**/terrain/lifts.json*",r=>++attempts===1?r.abort():r.fallback());
    const open=async id=>{
      await p.evaluate(id=>selectResort(id,false),id);
      return p.locator('#mountain-view snow-mountain[data-id="'+id+'"]');
    };
    const tab=mode=>p.locator('[data-resort-map="'+mode+'"]');
    const panel=(m,n)=>m.locator(".mt-lift-picker option").nth(n).waitFor({state:"attached"});
    const width=async m=>assert.deepEqual(await m.evaluate(el=>{
      const controls=[el,el.querySelector(".mt-lift-panel"),document.querySelector("#resort-map-switch")];
      return controls.filter(e=>e.scrollWidth>e.clientWidth+1).map(e=>e.className);
    }),[]);
    await p.evaluate(()=>{setOpeningFilter(false);applyLanguage("zh");});
    let m=await open("sahoro");
    await tab("lifts").click();
    await panel(m,8);
    await m.locator(".mt-vehicles animateMotion").first().waitFor({state:"attached"});
    assert.equal(await m.locator(".mt-vehicles animateMotion").count(),1);
    assert.equal(attempts,0);
    await width(m);
    await m.locator(".mt-lift-picker").selectOption("way/327561018");
    assert.equal(await m.locator(".mt-lift-state").getAttribute("data-kind"),"running");
    assert.match(await m.locator(".mt-route-risk").textContent(),/強風/);
    if(process.env.LIFT_SCREENSHOT){
      await p.setViewportSize({width:320,height:1400});
      await p.locator("#mountain-card").screenshot({path:process.env.LIFT_SCREENSHOT});
      await p.setViewportSize({width:320,height:568});
    }
    await m.locator(".mt-lift-filters [data-type=surface]").click();
    assert.equal(await m.locator(".mt-lift-picker option").count(),2);
    await m.locator(".mt-lift-picker").selectOption("way/967692900");
    assert.match(await m.locator(".mt-lift-state").textContent(),/過期.*2027-02-20 10:00 JST/);
    await tab("3d").click();
    assert.equal(await m.getAttribute("data-scene"),"weather");
    await m.locator(".mt-modes [data-mode=lifts]").click();
    assert.equal(await tab("lifts").getAttribute("aria-pressed"),"true");
    console.log("Sahoro fresh, expired and independent tow OK");
    await require("./browser-winter.cjs")(p,m,tab,open);
    // Keep testing the summer fallback for a resort without a winter scene.
    // The real Hakuba Goryu entry is exercised in the winter test above.
    const originalLookup=await p.evaluateHandle(()=>resortWinter.lookup);
    try{
      await p.evaluate(lookup=>{
        resortWinter.lookup=id=>id==="hakuba_goryu"?null:lookup(id);
      },originalLookup);
      m=await open("hakuba_goryu");
      await tab("lifts").click();
      await panel(m,1);
      await require("./browser-aerial.cjs")(p,m,tab);
    }finally{
      await p.evaluate(lookup=>{resortWinter.lookup=lookup;},originalLookup);
      await originalLookup.dispose();
    }
    await p.setViewportSize({width:390,height:844});
    // Fail the first catalog request on the completed forecast viewer.
    // The transient lift-only viewer can be replaced before Retry is tapped.
    await tab("3d").click();
    m=await open("rusutsu");
    await m.locator(".mt-view").waitFor();
    await tab("lifts").click();
    assert.equal(await p.locator('[data-layer="aerial"]').getAttribute("aria-pressed"),"false");
    await m.locator(".mt-empty button").click();
    await panel(m,18);
    await m.locator(".mt-lift-picker").selectOption("way/207179786");
    await m.locator('.mt-lift-state[data-kind="running"]').waitFor();
    assert.match(await m.locator(".mt-lift-tools a").getAttribute("href"),/rusutsu\.com/);
    await m.locator(".mt-lift-picker").selectOption("way/207464652");
    assert.match(await m.locator(".mt-lift-state").textContent(),/未接入/);
    await p.waitForFunction(()=>!document.querySelector("#mountain-view .mt-vehicles animateMotion"));
    assert.equal(await m.locator(".mt-vehicles animateMotion").count(),0);
    await width(m);
    await p.evaluate(()=>applyLanguage("en"));
    assert.match(await m.locator(".mt-cables").textContent(),/Checked/);
    await tab("2d").click();
    await tab("lifts").click();
    assert.equal(await m.getAttribute("data-scene"),"lifts");
    console.log("Rusutsu individual report, unbound route, retry, language, 2D round trip OK");
    m=await open("geto");
    await m.locator(".mt-lift-bulletin").filter({hasText:"Some lifts available"}).waitFor();
    await m.locator(".mt-lift-picker").selectOption({index:1});
    assert.match(await m.locator(".mt-lift-state").textContent(),/No individual/);
    assert.equal(await m.locator(".mt-vehicles animateMotion").count(),0);
    console.log("Geto resort-wide advisory without inferred vehicles OK");
    await tab("2d").click();
    for (const id of ["hidaka_kokusai","iwanai","northern_arc","greenpia_onuma","owani_onsen","inakawa_ski"]) {
      await open(id);
      await p.waitForFunction(id => trailMapCtrl.fittedResortId===id, id);
      const located=await p.evaluate(id=>{
        const r=state.resorts.find(x=>x.id===id);
        const point=resortAccess.pin(r);
        const layer=trailMapCtrl.markersLayer.getLayers().find(m=>m.getLatLng().equals(point));
        const query=new URL(document.querySelector('#trail-ext-links a[href*="google.com/maps"]').href).searchParams.get("query");
        return !!layer && trailMapCtrl.map.getBounds().contains(point) && query.includes(r.name_ja)
          && (id!=="hidaka_kokusai" || query.includes("富岡444-1"));
      },id);
      assert.equal(located,true,id);
    }
    console.log("Six area markers and named Google Maps destinations OK");
    await tab("lifts").click();
    await p.setViewportSize({width:1280,height:900});
    let release;
    const delayed=new Promise(resolve=>{release=resolve;});
    await p.route("https://api.open-meteo.com/v1/forecast?*",async route=>{
      await delayed;
      await route.fallback();
    });
    m=await open("hunter_mt");
    await panel(m,7);
    assert.match(await m.locator(".mt-cables").textContent(),/Routes only/);
    const [choice]=await m.locator(".mt-lift-picker").selectOption({index:1});
    assert.equal(await m.getAttribute("data-lift-only"),"");
    release();
    await p.waitForFunction(way=>{
      const host=document.querySelector('#mountain-view snow-mountain[data-id=hunter_mt]:not([data-lift-only])');
      return host?.querySelector(".mt-lift-picker")?.value===way && !!host.querySelector(".mt-route-risk").textContent;
    },choice);
    assert.equal(attempts,2);
    m=await open("kunimidaira");
    await m.locator(".mt-empty").filter({hasText:"Lift routes unavailable"}).waitFor();
    assert.equal(await m.locator(".mt-lift-panel").isVisible(),false);
    const fallback=m.locator(".mt-empty");
    assert.match(await fallback.textContent(),/Kunimi No. 1 Pair.*Scheduled 08:30–16:30.*Kunimi No. 2 Lift.*unconfirmed/);
    assert.equal(await fallback.locator("a").getAttribute("href"),"https://www.kunimidaira.com/assets/images/map.png");
    assert.equal(await m.locator(".mt-vehicles animateMotion").count(),0);
    await p.evaluate(()=>applyLanguage("ja"));
    assert.match(await fallback.textContent(),/国見第1ペアリフト.*国見第2リフト/);
    await p.evaluate(()=>applyLanguage("zh"));
    assert.match(await fallback.textContent(),/國見第 1 雙人吊椅.*國見第 2 纜車/);
    await p.route("https://api.open-meteo.com/v1/forecast?*",r=>r.abort());
    m=await open("akita_hachimantai");
    await panel(m,1);
    for(const [lang,label] of [["zh",/Romance 雙人吊椅/],["ja",/ロマンスリフト（ペアリフト）/],["en",/Romance Pair.*Chairlift/]]){
      await p.evaluate(l=>applyLanguage(l),lang);
      await m.locator(".mt-lift-picker").selectOption("way/438255238");
      assert.match(await m.locator(".mt-lift-picker option:checked").textContent(),label);
      assert.equal(await m.locator(".mt-lift-state").getAttribute("data-kind"),"mapped");
    }
    console.log("Kunimidaira unlocated list and Akita pair chair in three languages OK");
    m=await open("appi");
    await m.locator(".mt-lift-picker").waitFor();
    await panel(m,8);
    await m.locator(".mt-lift-picker").selectOption({index:1});
    assert.equal(await m.getAttribute("data-lift-only"),"");
    assert.equal(await m.locator(".mt-route-risk").textContent(),"");
    await width(m);
    console.log("Hunter, missing geometry and Appi without weather OK");
    await p.setViewportSize({width:320,height:568});
    // Replay the overnight Hakuba Valley conflict in a fresh report window.
    const morning="2027-02-22T04:08:30+09:00";
    const jiiga={id:"jiigatake",updated:"2027-02-22T03:08:00+09:00",
      rows:[["第1ペアリフト","運行中",""],["第2ペアリフト","運行中",""],["第3ペアリフト","運休中",""]]};
    await p.clock.setFixedTime(new Date("2027-02-22T04:33:31+09:00"));
    await p.route("**/lift-reports/hakuba.json*",r=>r.fulfill({json:{checked:morning,areas:[jiiga]}}));
    m=await open("jiigatake");
    await panel(m,4);
    await m.locator(".mt-lift-picker").selectOption("way/324162816");
    await m.locator(".mt-lift-state").filter({hasText:/Check boarding hours.*03:08 JST/}).waitFor();
    assert.match(await m.locator(".mt-lift-note").textContent(),/運行中/);
    assert.equal(await m.locator(".mt-lift-state").getAttribute("data-kind"),"unknown");
    await m.locator(".mt-lift-picker").selectOption("way/324162818");
    assert.equal(await m.locator(".mt-lift-state").getAttribute("data-kind"),"stopped");
    await m.locator(".mt-lift-picker").selectOption("");
    assert.equal(await m.locator(".mt-vehicles animateMotion").count(),0);
    console.log("Jiigatake overnight bulletin without service hours OK");
    // Exercise an older snapshot containing only the generic time range.
    const afternoon="2027-02-22T15:40:00+09:00";
    const shiz={id:"shizukuishi",updated:afternoon,asOfCheck:true,
      rows:[["ロープウェー","運行中",""]],hours:{"ロープウェー":["08:30","16:00"]}};
    await p.clock.setFixedTime(new Date(afternoon));
    await p.route("**/lift-reports/north.json*",r=>r.fulfill({json:{checked:afternoon,areas:[shiz]}}));
    m=await open("shizukuishi");
    await panel(m,1);
    for(const [lang,label] of [["en",/departure passed.*Last uphill 15:30.*Last downhill 16:00/],
        ["ja",/上り最終終了.*上り最終 15:30.*下り最終 16:00/],
        ["zh",/上行末班已過.*上行末班 15:30.*下行末班 16:00/]]){
      await p.evaluate(l=>applyLanguage(l),lang);
      await m.locator(".mt-lift-picker").selectOption("way/737877718");
      await m.locator(".mt-lift-state").filter({hasText:label}).waitFor();
      assert.equal(await m.locator(".mt-lift-state").getAttribute("data-kind"),"restricted");
      assert.equal(await m.locator(".mt-vehicles animateMotion").count(),0);
      await width(m);
    }
    console.log("Shizukuishi directional boarding times and no return animation OK");
    await p.evaluate(()=>{
      const date=japanDate(1);
      personal={saved:[],trips:[{id:"hanazono",resort:"niseko_hanazono",date}],stays:[],liftFocus:"green"};
      localStorage.setItem(storageKey,JSON.stringify(personal));
      openPlanner("trip","",date);
      chooseDay(date);
    });
    const hint=p.locator('[data-lift-id="niseko_hanazono"]').first();
    await hint.filter({hasText:/中途站落車.*Juicy Fruit/}).waitFor();
    await p.locator('dialog[open] [data-visit="niseko_hanazono"][data-trip-date]:visible').first().click();
    await tab("lifts").click();
    m=p.locator('#mountain-view snow-mountain[data-id="niseko_hanazono"]');
    await panel(m,4);
    await m.locator(".mt-lift-picker").selectOption("way/1109178099");
    const middle=m.locator(".mt-stations .mt-middle");
    await middle.filter({hasText:/^M · 中途站下車.*Juicy Fruit/}).waitFor();
    await width(m);
    await p.evaluate(()=>applyLanguage("ja"));
    assert.match(await middle.textContent(),/中間駅下車.*Juicy Fruit/);
    await p.evaluate(()=>applyLanguage("en"));
    assert.match(await middle.textContent(),/Exit at mid-station.*Juicy Fruit/);
    await m.locator(".mt-lift-picker").selectOption("way/22650115");
    assert.equal(await middle.isVisible(),false);
    console.log("Beginner My Trips to Hanazono exit-only mid-station OK");
    const conflict="2027-02-23T10:00:00+09:00",name="サホロゴンドラ";
    await p.clock.setFixedTime(new Date(conflict));
    await p.route("**/lift-reports/north.json*",r=>r.fulfill({json:{checked:conflict,areas:[
      {id:"sahoro",updated:conflict,timestamps:{[name]:conflict},rows:[[name,"運行中","強風のため運休中"]]}
    ]}}));
    m=await open("sahoro");
    await panel(m,8);
    await m.locator(".mt-lift-picker").selectOption("way/327561018");
    await m.locator('.mt-lift-state[data-kind="restricted"]').filter({hasText:/Conflicting lift report/}).waitFor();
    assert.match(await m.locator(".mt-lift-note").textContent(),/運行中.*強風のため運休中/);
    assert.equal(await m.locator(".mt-vehicles animateMotion").count(),0);
    await width(m);
    console.log("Sahoro conflicting report blocks the gondola signal and animation OK");
    assert.deepEqual(errors,[]);
  } finally {
    await b.close();
  }
})();
