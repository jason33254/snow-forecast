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
      serviceWorkers: "block",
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
      // Firefox downloads application/manifest+json. Serve the same file as
      // plain text so navigation commits a second document on every engine.
      if(u.pathname==="/manifest.webmanifest")return r.fulfill({path,contentType:"text/plain"});
      return r.fulfill({ path });
    });
    const checked=new Date().toISOString();
    p.setDefaultTimeout(30000);
    await p.goto("https://site.test/", {waitUntil:"domcontentloaded",timeout:60000});
    await p.route("**/lift-reports/*.json*", r=>r.fulfill({json:{checked,areas:[]}}));
    const photos=[];
    p.on("request",r=>{if(r.url().includes("/terrain/winter/"))photos.push(r.url());});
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
    await p.evaluate(()=>{setOpeningFilter(false);applyLanguage("zh");selectResort("sahoro",false)});
    const card=p.locator("#mountain-card");
    const tab=mode=>p.locator('[data-resort-map="'+mode+'"]');
    const winter=p.locator('#trail-layer-switcher [data-layer="winter"]');
    // Leaflet mounts on intersection. Enter the card before exercising its buttons.
    const ready=async()=>{
      await card.evaluate(el=>el.scrollIntoView({block:"start",behavior:"instant"}));
      await card.locator(".mt-view .leaflet-control-zoom-out").first().waitFor();
    };
    await ready();
    assert.deepEqual(photos,[]);
    await winter.click();
    await p.locator(".trail-winter").first().waitFor();
    const sizes=[[320,568],[393,852],[844,390],[375,667],[390,844],[430,932],[768,1024],[1024,768],[1440,900]];
    await tab("lifts").click();
    await p.locator(".mt-lift-picker").first().waitFor();
    const leave=async()=>{
      await p.goto("https://site.test/manifest.webmanifest",{waitUntil:"domcontentloaded"});
      await p.goBack({waitUntil:"domcontentloaded"});
    };
    const restored=()=>p.waitForFunction(()=>state.selectedId==="sahoro"&&
      document.querySelector('snow-mountain[data-id=sahoro][data-scene=lifts]')&&
      document.querySelector('#trail-layer-switcher [data-layer=winter][aria-pressed=true]'));
    // Preserve unrelated history data, and keep personal trip details out.
    const before=await p.evaluate(()=>history.state.resortMap);
    assert.deepEqual(Object.keys(before).sort(),["id","layer","mode","openOnly","scene"]);
    await leave();
    await restored();
    await p.waitForFunction(()=>document.querySelector("#aerial-status a"));
    await p.goForward({waitUntil:"domcontentloaded"});
    assert.match(p.url(),/manifest/);
    await p.goBack({waitUntil:"domcontentloaded"});
    await restored();
    await p.waitForFunction(()=>document.querySelector("#aerial-status a"));
    console.log("Back, forward and back restored the selected resort, lifts and winter image");
    const problems=[];
    let count=0;
    for(const [width,height] of sizes){
      await p.setViewportSize({width,height});
      for(const lang of ["zh","en","ja"]){
        await p.evaluate(lang=>{applyLanguage(lang);applyTheme(lang==="ja"?"dark":"light")},lang);
        for(const mode of ["2d","3d","lifts"]){
          await tab(mode).click();
          const target=mode==="lifts"?".mt-lift-picker":mode==="2d"?".leaflet-control-zoom-out":".mt-minus";
          await card.locator(target).first().waitFor();
          await card.evaluate(el=>el.scrollIntoView({block:"start",behavior:"instant"}));
          await p.waitForTimeout(150);
          const issues=await card.evaluate((el,selector)=>{
            const problems=[];
            if(el.scrollWidth>el.clientWidth+1||document.documentElement.scrollWidth>innerWidth+1)problems.push("layout");
            for(const node of el.querySelectorAll("button,select,input,summary,[role=button],a")){
              const {x,y,width,height}=node.getBoundingClientRect();
              if(!width||!height)continue;
              const id=node.id||node.className||node.tagName;
              if(x<-2||x+width>innerWidth+2)problems.push("overflow "+id);
              const hit=document.elementFromPoint(x+width/2,y+height/2);
              if(hit?.closest("#mobile-nav"))problems.push("nav "+id);
              if(node.matches(selector)&&!node.contains(hit))problems.push("unreachable "+id);
            }
            return problems;
          },target);
          if(issues.length)problems.push([width,lang,mode,...issues]);
          count++;
        }
      }
      console.log(width,height,count,"layouts checked");
    }
    console.log("Layout failures",JSON.stringify(problems));
    const total=photos.length;
    await p.reload({waitUntil:"domcontentloaded"});
    assert.equal(await p.evaluate(()=>state.selectedId),null);
    assert.equal(photos.length,total,"Reload must not fetch imagery");
    await p.evaluate(()=>{
      setOpeningFilter(false);
      const r=state.resorts.find(r=>r.id==="chausuyama");
      if(!["Aichi","愛知県","愛知縣"].every(q=>matchesResort(r,q)))throw Error("Aichi search");
      selectResort("sahoro");
    });
    // Allow the terrain requests to finish before emulating a catalogue update.
    await ready();
    await p.evaluate(()=>{
      history.replaceState({...history.state,other:1,resortMap:{...history.state.resortMap,layer:"winter",scene:"retired"}},"");
    });
    await leave();
    await p.waitForFunction(()=>state.selectedId==="sahoro");
    await ready();
    assert.equal(await p.evaluate(()=>history.state.other),1);
    assert.equal(photos.length,total,"Retired scene must not be downloaded");
    await p.evaluate(()=>history.replaceState({resortMap:{id:"retired",layer:"winter"}},""));
    await leave();
    assert.equal(await p.evaluate(()=>state.selectedId),null);
    assert.equal(photos.length,total);
    await require("./browser-map-panels.cjs")(p);
    await p.setViewportSize({width:320,height:568});
    await p.evaluate(()=>{
      applyLanguage("zh");
      lodging.calendar("2027-01-18");
      document.getElementById("manage-stays").click();
    });
    for(const [name,pattern] of [["Yukotan",/ゆこたん/],["Hotel Route-Inn Morioka Ekimax",/盛岡駅前/],["Hilton Niseko Villagx",/ヒルトン/]]){
      await p.locator("#stay-link").fill(name);
      await p.locator("#read-link").click();
      const result=p.locator("#find-results button").first();
      await result.waitFor();
      assert.match(await result.textContent(),pattern);
      assert.match(await p.locator("#find-message").textContent(),/名稱未完全吻合/);
      assert.equal(await p.locator("#pin-review").isVisible(),false);
    }
    await p.locator("#find-results button").first().click();
    assert.equal(await p.locator("#confirm-pin").isVisible(),true);
    console.log("Reload, retired scene, unknown resort, Aichi search and unconfirmed hotel suggestions OK");
    assert.deepEqual(problems,[]);
    assert.deepEqual(errors,[]);
  }finally{await b.close()}
})();
