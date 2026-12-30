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
    await p.route("https://api.open-meteo.com/v1/forecast?*",r=>r.abort());
    m=await open("appi");
    await m.locator(".mt-lift-picker").waitFor();
    await panel(m,8);
    await m.locator(".mt-lift-picker").selectOption({index:1});
    assert.equal(await m.getAttribute("data-lift-only"),"");
    assert.equal(await m.locator(".mt-route-risk").textContent(),"");
    await width(m);
    console.log("Hunter, missing geometry and Appi without weather OK");
    assert.deepEqual(errors,[]);
  } finally {
    await b.close();
  }
})();
