// Offline, deterministic coverage fault and high-wind PNG checks on a Pages build.
const pw=require("playwright"), fs=require("node:fs"), assert=require("node:assert/strict");
const [engine,root="_site"]=process.argv.slice(2);
(async()=>{
  const b=await pw[engine].launch({executablePath:engine==="chromium"?process.env.CHROMIUM_PATH:undefined});
  try {
    const p=await b.newPage({hasTouch:true,viewport:{width:393,height:852},serviceWorkers:"block"});
    const errors=[];
    p.on("pageerror",e=>errors.push(e.message));
    const html=fs.readFileSync(root+"/index.html","utf8");
    const meta=JSON.parse(html.match(/const SNAPSHOT_META = (.*);/)[1]);
    const now=Date.parse(meta.all_dates[meta.past_days]+"T23:45:00+09:00");
    await p.clock.setFixedTime(now);
    const ids=require("../snow_data.json").resorts.map(r=>r.id);
    const stamp=ms=>new Date(now-ms).toISOString();
    const snap=(ms,statuses)=>({as_of:stamp(ms),statuses,
      resort_ids:Object.keys(statuses).filter(k=>["open","partial"].includes(statuses[k]))});
    let body=snap(30000,Object.fromEntries(ids.slice(0,275).map(id=>[id,"open"])));
    await p.route("**/*",r=>{
      const url=new URL(r.request().url());
      if(url.host!=="site.test")return r.abort();
      if(url.pathname==="/data/open_resorts.json")return r.fulfill({json:body});
      const file=root+(url.pathname==="/"?"/index.html":url.pathname);
      return fs.existsSync(file)?r.fulfill({path:file}):r.abort();
    });
    await p.goto("https://site.test/");
    await p.waitForFunction(()=>!state.openingLoading);
    const read=()=>p.evaluate(()=>({
      count:document.getElementById("open-count").textContent,
      selected:document.querySelector('#resort-filter [aria-pressed="true"]').dataset.filter,
      visible:state.resorts.length,appi:openingStatus("appi"),sahoro:openingStatus("sahoro"),
      ranks:getPosterData().rows.length
    }));
    await p.evaluate(()=>{applyLanguage("zh");state.posterMode="7day";state.posterScope="all";});
    assert.equal((await read()).visible,275);
    body={...body,partial_report:snap(20000,{appi:"closed"})};
    await p.evaluate(()=>loadOpeningStatus());
    assert.deepEqual(await read(),{count:"(—)",selected:"all",visible:ids.length,appi:"closed",sahoro:"unknown",ranks:10});
    assert.match(await p.innerText("#opening-note"),/1\/343/);
    body=snap(15000,{appi:"suspended",sahoro:"partial"});
    await p.evaluate(()=>loadOpeningStatus());
    await p.tap('[data-filter="open"]');
    assert.equal((await read()).visible,1);
    body=snap(10000,Object.fromEntries(ids.map(id=>[id,"closed"])));
    await p.evaluate(()=>loadOpeningStatus());
    assert.equal((await read()).count,"(0)");
    await p.tap('[data-filter="all"]');
    // A legacy list can say a resort is operating without saying how many runs are open.
    body={as_of:stamp(8000),resort_ids:["appi","appi","not-a-resort"]};
    await p.evaluate(()=>loadOpeningStatus());
    await p.tap('[data-filter="open"]');
    await p.fill("#quick-search","appi");
    assert.deepEqual(await read(),{count:"(1)",selected:"open",visible:1,appi:"listed",sahoro:"unknown",ranks:1});
    assert.match(await p.innerText("#quick-results"),/列入開放名單/);
    assert.doesNotMatch(await p.innerText("#quick-results"),/未確認/);
    assert.equal(await p.evaluate(()=>needsCheck("appi")),false);
    await p.fill("#quick-search","");
    await p.tap('[data-filter="all"]');
    body=snap(5000,{appi:"open",sahoro:"partial"});
    await p.evaluate(()=>loadOpeningStatus());
    assert.equal((await read()).visible,ids.length);
    const results=await p.evaluate(()=>{
      state.view="poster";
      const results=[];
      // Force distinct signals for each region, independent of real weather.
      const day=state.allDates[state.pastDays];
      for(const r of state.allResorts){
        r.all_wind_kmh[state.pastDays]=24;
        const gust=r.pref==="Hokkaido"?118:15;
        elevationCache.set(r.id,{started:Date.now(),status:"ready",days:[{date:day,
          values:[10,18,59].map(speed=>({maximum:{speed},gust}))}]});
      }
      const captured=[];
      const proto=CanvasRenderingContext2D.prototype, original=proto.fillText;
      proto.fillText=function(text,...args){
        if(String(text).startsWith("⚠ "))captured.push(text.slice(2));
        return original.call(this,text,...args);
      };
      // Inspect the canvas without writing test downloads to the workstation.
      HTMLCanvasElement.prototype.toBlob=()=>{};
      for(const lang of ["zh","ja","en"])for(const unit of ["metric","imperial"])for(const scope of ["all","regions"]){
        applyLanguage(lang);
        state.unit=unit;
        state.posterScope=scope;
        renderPosterCard();
        captured.length=0;
        downloadRanking();
        const screen=Array.from(document.querySelectorAll("#poster-tbody .wind-grade"),x=>x.nextSibling.textContent.trim());
        results.push({scope,unit,lang,captured:captured.slice(),screen,expected:[fmtWind(118),fmtWind(59)]});
      }
      return results;
    });
    for(const {scope,captured,screen,expected} of results){
      assert.ok(screen.length);
      assert.deepEqual(captured,screen);
      if(scope==="regions")for(const speed of expected)assert.ok(screen.some(s=>s.endsWith(speed)),speed);
    }
    assert.deepEqual(errors,[]);
    console.log(engine,"opening recovery and",results.length,"ranking combinations PASS");
  } finally {await b.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
