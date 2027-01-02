// Optional regression against a local Pages build. No external requests.
const pw=require("playwright"),fs=require("node:fs"),assert=require("node:assert/strict");
const [engine,root="_site"]=process.argv.slice(2);
const stay=(name,start,end,pin)=>({id:name,name,start,end,pin,confirmed:true});
const trips=[
  {start:"2027-01-16",count:8,selected:"2027-01-18",resort:"amihari_onsen",stays:[
    stay("Route Inn","2027-01-16","2027-01-17",[39.70069,141.1385]),
    stay("ゆこたんの森","2027-01-17","2027-01-20",[39.794563,140.951055]),
    stay("八幡平","2027-01-20","2027-01-23",[39.8969006,140.9676586])]},
  {start:"2027-02-19",count:5,selected:"2027-02-21",resort:"sahoro",stays:[
    stay("Sahoro Resort Hotel","2027-02-19","2027-02-23",[43.166868,142.813247])]}
];
(async()=>{
  const b=await pw[engine].launch({executablePath:engine==="chromium"?process.env.CHROMIUM_PATH:undefined});
  try{
    const q=await b.newPage({viewport:{width:390,height:844},hasTouch:true});
    const errors=[];
    q.on("pageerror",e=>errors.push(e.message));
    const archive={};
    for(const {selected:d,resort:id} of trips){
      const prev=new Date(Date.parse(d)-86400000).toISOString().slice(0,10);
      archive[d]={evening:{stamp:prev+"T18:30",rows:{[id]:[9,12,28,0]}},
        afternoon:{stamp:d+"T12:01",rows:{[id]:[4,15,75,2]}}};
    }
    await q.route("**/*",r=>{
      const u=new URL(r.request().url());
      if(u.host!=="site.test")return r.abort();
      if(u.pathname==="/data/trip-outlook.json")return r.fulfill({json:archive});
      const path=root+(u.pathname==="/"?"/index.html":u.pathname);
      return fs.existsSync(path)?r.fulfill({path}):r.abort();
    });
    for(const trip of trips){
      const morning=trip.resort==="amihari_onsen";
      if(morning)archive[trip.selected].morning={
        stamp:trip.selected+"T06:15",rows:{[trip.resort]:[8,13,30,0]}};
      await q.clock.setFixedTime(new Date(trip.selected+"T12:15:00+09:00"));
      await q.goto("https://site.test/");
      for(const mode of ["transit","driving"]){
        const count=await q.evaluate(({trip,mode})=>{
          const {start,count,selected,resort,stays}=trip;
          const days=Array.from({length:count},(_,i)=>new Date(Date.parse(start)+86400000*i).toISOString().slice(0,10));
          const iwate=resort==="amihari_onsen";
          const rental={id:"car",start:iwate?days[1]:start,end:days.at(-1),pickup:"09:00",drop:iwate?"19:15":"14:15",
            origin:iwate?"morioka":"ctsRental",destination:iwate?"morioka":"ctsRental",transit:[]};
          personal={saved:[],stays,trips:[],rentals:mode==="driving"?[rental]:[],
            driveDays:iwate?{}:{[days.at(-1)]:{flight:"17:15"}},
            flexTravel:Object.fromEntries(days.map(d=>[d,{mode}]))};
          localStorage.setItem(storageKey,JSON.stringify(personal));
          applyLanguage(iwate?"zh":"ja");
          openPlanner("trip");
          for(const day of days){
            calendarDay=day;
            renderPlans();
            if(calendarDay!==day||personal.trips.length||planner.scrollWidth>planner.clientWidth+1)throw Error(day+" layout or mutation");
            if(journeys.travelFor(day).mode!==mode)throw Error(day+" mode");
            if(mode==="driving"&&day===days.at(-1)&&drivePlan.forDate(day,-1).ctx.due!==(iwate?1155:855))throw Error(day+" deadline");
          }
          personal.trips=[{id:"one",resort,date:selected}];
          personal.transport={[selected+"/"+resort]:{mode}};
          localStorage.setItem(storageKey,JSON.stringify(personal));
          calendarDay=selected;
          renderPlans();
          return days.length;
        },{trip,mode});
        const panel=q.locator(".morning-review article");
        await panel.waitFor({timeout:10000});
        const text=await panel.innerText();
        assert.match(text,/18:30/);
        assert.match(text,morning?/今早/:/午後/);
        assert.match(text,morning?/06:15/:/12:01/);
        if(morning)assert.doesNotMatch(text,/12:01/);
        assert.equal(await q.evaluate(()=>readPlans().trips[0].resort),trip.resort);
        if(mode==="driving"){
          // A rental exception must never rewrite the visit's own travel preference.
          await q.locator('[data-rental-mode="transit"]').click();
          assert.equal(await q.locator('[data-rental-mode="transit"]').getAttribute("aria-pressed"),"true");
          await q.locator("#manage-rentals").click();
          q.once("dialog",dialog=>dialog.accept());
          await q.locator("#rental-editor [data-remove]").click();
          const restored=await q.evaluate(()=>{
            const data=readPlans(), visit=data.trips[0];
            return [drivePlan.rentals(data).length,data.transport[visit.date+"/"+visit.resort].mode];
          });
          assert.deepEqual(restored,[0,"driving"]);
        }
        await q.evaluate(()=>planner.close());
        if(mode==="driving"){
          const result=await q.evaluate(async()=>{
            const previous=state.generatedAt;
            await refreshLiveFromOpenMeteo(); // External requests are blocked.
            const banner=document.querySelector("#forecast-age");
            return [state.refreshFailed,state.generatedAt===previous,!banner.hidden,banner.textContent];
          });
          assert.deepEqual(result.slice(0,3),[true,true,true]);
          assert.match(result[3],/即時更新失敗|取得に失敗/);
        }
        console.log(engine,mode,trip.start,count,"days OK");
      }
    }
    // Exercise the home card with a fresh forecast, independent of the season of the build.
    const issued=JSON.parse(fs.readFileSync("snow_data.json")).generated_at_jst;
    await q.clock.setFixedTime(new Date(issued.slice(0,16).replace(" ","T")+":00+09:00"));
    await q.goto("https://site.test/");
    const card=q.locator("#tomorrow-card");
    for(const trip of trips)for(const mode of ["driving","transit"]){
      await q.evaluate(({trip,mode})=>{
        const d=japanDate(1),hotel=trip.stays[trip.stays.length===1?0:1];
        personal={trips:[],saved:[],stays:[{...hotel,start:d,end:japanDate(3)}],flexTravel:{[d]:{mode}}};
        localStorage.setItem(storageKey,JSON.stringify(personal));
        applyLanguage("zh");
        journeys.home(true);
      },{trip,mode});
      if(mode==="driving")await q.reload();
      await card.waitFor({timeout:5000});
      assert.match(await card.innerText(),mode==="driving"?/自駕/:/公共交通/);
      assert.ok(await card.evaluate(e=>e.scrollWidth<=e.clientWidth+1));
      await card.tap({timeout:5000});
      assert.ok(await q.evaluate(()=>calendarDay===japanDate(1)&&!personal.trips.length));
      await q.evaluate(()=>planner.close());
    }
    // Isolate display semantics from changing resort opening reports and wind.
    const samples=await q.evaluate(()=>{
      applyLanguage("en");
      const card=document.getElementById("tomorrow-card"),date=japanDate(1);
      const r=state.allResorts.find(r=>r.id==="sahoro");
      const out={out:true,ride:["08:20","08:40"]};
      const row={r,status:"open",risk:1,window:{minutes:360,start:540,end:900},
        service:{legs:[out,{out:false,ride:["15:30","15:50"]}]}};
      const original=dailyPicks.compare;
      dailyPicks.compare=(pool,d,travel,anchor,drives,review)=>{review.push(row);return [row]};
      const read=()=>{journeys.home(true);return card.innerText};
      try{
        const board=read();
        out.leave=480;
        const leave=read();
        personal.trips=[{id:"one",date,resort:r.id}];
        row.risk=2;
        read();
        const high=!!card.querySelector('[data-risk="2"]');
        state.refreshFailed=true;
        read();
        return {board,leave,high,stale:!!card.querySelector(".tomorrow-metrics")};
      }finally{dailyPicks.compare=original}
    });
    assert.match(samples.board,/Board JST\s+08:20/);
    assert.match(samples.leave,/Leave by JST\s+08:00/);
    assert.match(samples.leave,/6h 00m/);
    assert.ok(samples.high&&!samples.stale);
    console.log(engine,"tomorrow card OK");
    await q.clock.setFixedTime(new Date(issued.slice(0,10)+"T10:12:00+09:00"));
    const result=await q.evaluate(({stays})=>{
      const date=japanDate(),stamp=new Date().toISOString(),name="サホロゴンドラ";
      state.refreshFailed=state.forecastExpired=state.forecastDelayed=false;
      personal={saved:[],trips:[{id:"visit",resort:"sahoro",date}],liftFocus:"summit",
        stays:[{...stays[0],start:japanDate(-1),end:japanDate(2)}]};
      const r=state.allResorts.find(r=>r.id==="sahoro");
      const alt=state.allResorts.find(r=>r.id==="tomamu");
      const original=dailyPicks.compare;
      const card=document.getElementById("tomorrow-card");
      try{
        dailyPicks.compare=(pool,d,travel,anchor,drives,review)=>{
          const plan=dailyPicks.liftPlan(r.id,d,"summit");
          const drive={total:30,earliest:540,out:{minutes:15},back:{minutes:15}};
          const row={r,drive,status:"open",risk:0,liftBlocked:plan.blocked,
            window:dailyPicks.windowFor(null,drive,drives.ctx.s,"10:12",plan)};
          const backup={...row,r:alt,liftBlocked:false,window:{minutes:180}};
          review.push(row,backup);
          return plan.blocked?[backup]:[row,backup];
        };
        const show=raw=>{
          dailyPicks.setReport({checked:stamp,areas:[{id:r.id,updated:stamp,
            timestamps:{[name]:stamp},rows:[[name,raw,""]]}]});
          journeys.home(true);
          return card.innerText;
        };
        return [show("運行中"),show("運休"),personal.trips[0].resort,card.dataset.skiDate===date];
      }finally{dailyPicks.compare=original}
    },trips[1]);
    assert.match(result[0],/Running/);
    assert.match(result[0],/Depart JST\s+10:12/);
    assert.match(result[1],/Stopped/);
    assert.match(result[1],/Compare alternative/);
    assert.deepEqual(result.slice(2),["sahoro",true]);
    console.log(engine,"departure card OK");
    const riskPanels=await q.evaluate(()=>{
      const date=japanDate(),stamp=new Date(Date.now()-120000).toISOString();
      const read=()=>{journeys.home(true);return document.getElementById("tomorrow-card").innerText};
      state.openingTime=null;
      state.statuses={};
      state.openIds=new Set();
      const reports=[];
      for(const [resort,name] of [["appi","安比ゴンドラ"],["sahoro","サホロゴンドラ"]]){
        personal={saved:[],trips:[{id:"visit",resort,date}],stays:[],liftFocus:"summit"};
        const show=(time,raw,note="")=>{
          dailyPicks.setReport({checked:time,areas:[{id:resort,updated:time,
            timestamps:{[name]:time},rows:[[name,raw,note]]}]});
          return read();
        };
        const stopped=show(stamp,"運休");
        state.forecastExpired=true;
        const staleWeather=read();
        state.forecastExpired=false;
        const conflict=show(stamp,"運行中","強風のため運休中");
        const blocked=dailyPicks.liftPlan(resort,date,"summit").blocked;
        const expired=show(new Date(Date.now()-3600000).toISOString(),"運休");
        reports.push({stopped,staleWeather,conflict,blocked,expired});
      }
      const resort=state.allResorts.find(r=>r.id==="sahoro");
      const summary=days=>{
        renderSmart(days.map(date=>({trip:{date,resort:resort.id},resort})));
        const box=document.querySelector("#smart-plan .trip-summary");
        return [box.querySelector(".trip-stats div:last-child b").textContent,box.textContent];
      };
      const outside=japanDate(60);
      const unknown=summary([outside]);
      const risk=liftRisk;
      try{
        liftRisk=(_,i)=>i<0?-1:0;
        const calm=summary([date,outside]);
        liftRisk=(_,i)=>i<0?-1:2;
        const warning=summary([date,outside]);
        return {reports,unknown,calm,warning};
      }finally{liftRisk=risk}
    });
    for(const report of riskPanels.reports){
      for(const text of [report.stopped,report.staleWeather]){
        assert.match(text,/Opening status unconfirmed/);
        assert.match(text,/Stopped · 10:10 JST/);
        assert.doesNotMatch(text,/Ski time|Suggested/);
      }
      assert.match(report.stopped,/Forecast lift wind risk/);
      assert.doesNotMatch(report.staleWeather,/Forecast lift wind risk/);
      assert.match(report.conflict,/Conflicting lift report/);
      assert.ok(report.blocked);
      assert.doesNotMatch(report.expired,/Stopped|10:10 JST/);
    }
    assert.equal(riskPanels.unknown[0],"Unknown");
    assert.equal(riskPanels.calm[0],"0");
    assert.equal(riskPanels.warning[0],"1");
    assert.match(riskPanels.warning[1],/Wind assessed 1\/2/);
    console.log(engine,"independent lift alerts and wind coverage OK");
    assert.deepEqual(errors,[]);
  }finally{await b.close()}
})();
