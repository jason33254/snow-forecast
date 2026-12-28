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
    assert.deepEqual(errors,[]);
  }finally{await b.close()}
})();
