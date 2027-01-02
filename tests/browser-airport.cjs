// Offline mobile interaction test against a Pages build. Uses only synthetic trips.
const pw=require("playwright"),fs=require("node:fs"),assert=require("node:assert/strict");
const [engine,root="_site"]=process.argv.slice(2);
const checkout="2027-02-23";
const stay=(name,start,end,pin)=>({id:name,name,start,end,pin,confirmed:true});
const plans={saved:[],trips:[],stays:[
  stay("Hotel Route-Inn Morioka","2027-01-16","2027-01-17",[39.70069,141.1385]),
  stay("ゆこたんの森","2027-01-17","2027-01-20",[39.794563,140.951055]),
  stay("Hachimantai Forest","2027-01-20","2027-01-23",[39.8969006,140.9676586]),
  stay("サホロリゾートホテル","2027-02-19",checkout,[43.166868,142.813247])
],driveDays:{[checkout]:{flight:"17:15"}},
rentals:[{id:"car",origin:"morioka",destination:"morioka",start:"2027-01-17",end:"2027-01-23",
  pickup:"09:00",drop:"19:15",transit:[]}],
flexTravel:Object.fromEntries(["2027-01-16","2027-02-19",checkout].map(day=>[day,{mode:"transit"}]))};
(async()=>{
  const b=await pw[engine].launch({executablePath:engine==="chromium"?process.env.CHROMIUM_PATH:undefined});
  try{
    const q=await b.newPage({viewport:{width:390,height:844},hasTouch:true});
    const errors=[];
    q.setDefaultTimeout(20000);
    q.on("pageerror",e=>errors.push(e.message));
    await q.route("**/*",r=>{
      const u=new URL(r.request().url());
      const path=root+(u.pathname==="/"?"/index.html":u.pathname);
      return u.host==="site.test"&&fs.existsSync(path)?r.fulfill({path}):r.abort();
    });
    await q.clock.setFixedTime(new Date("2026-12-29T10:15:00+09:00"));
    await q.goto("https://site.test/");
    await q.evaluate(data=>localStorage.setItem(storageKey,JSON.stringify(data)),plans);
    await q.reload();
    const open=day=>q.evaluate(day=>{applyLanguage("zh");openPlanner("trip","",day);chooseDay(day);},day);
    const select=day=>q.evaluate(d=>chooseDay(d),day);
    const notice=()=>q.innerText(".flight-notice");
    const field=k=>q.locator('[data-air="'+k+'"]');
    const edit=()=>q.locator(".air-controls summary").tap();
    const save=()=>q.locator("[data-air-save]").tap();
    const fits=()=>q.evaluate(()=>planner.scrollWidth<=planner.clientWidth+1);
    await open(checkout);
    assert.match(await notice(),/SAH06.*08:10/);
    assert.match(await notice(),/14:15/);
    assert.match(await notice(),/14:50/);
    assert.match(await notice(),/2027-02-13/);
    assert.match(await notice(),/佐幌日滑時間不足/);
    await edit();
    assert.ok(await fits());
    await field("before").fill("120");
    await field("local").fill("30");
    await save();
    assert.match(await notice(),/SAH10.*12:20/);
    assert.match(await notice(),/11:35/);
    await q.locator("[data-daily=mode]").selectOption("driving");
    assert.equal(await q.locator(".flight-notice").count(),0);
    assert.deepEqual(await q.evaluate(()=>{
      const d=drivePlan.forDate(calendarDay,-1),r=d.get({id:"sahoro"});
      return [d.ctx.s.destination,d.ctx.s.flight,d.ctx.due,r.leave,r.reason];
    }),["cts","17:15",855,698,""]);
    const mode=value=>q.locator("[data-daily=mode]").selectOption(value);
    const manual=async (id,leg,minutes)=>{
      const card=q.locator('.flex-resort:has([data-pick="'+id+'"]) .car-trip');
      await card.locator("summary").tap();
      await card.locator('[data-mins="'+leg+'"]').fill(String(minutes));
      await card.locator("[data-car-time]").tap();
    };
    const checkReturn=async()=>{
      assert.deepEqual(await q.evaluate(()=>{
        const d=drivePlan.forDate(calendarDay,-1),v=d.get({id:"sahoro"});
        return [d.ctx.s.destination,d.ctx.s.before,v.back.minutes,v.leave];
      }),["cts",180,155,670]); // 11:10 JST
    };
    await manual("sahoro",1,155);
    await checkReturn();
    await q.reload();
    await open(checkout);
    await checkReturn();
    await mode("transit");
    assert.match(await notice(),/SAH10.*12:20/);
    await edit();
    await field("route").selectOption("domestic");
    await save();
    await mode("driving");
    await q.locator(".car-controls summary").tap();
    await q.locator("[data-car-reset]").tap();
    await mode("transit");
    await q.reload();
    await open(checkout);
    await edit();
    for(const [key,v] of Object.entries({flight:"17:15",route:"domestic",before:"120",local:"30"})){
      assert.equal(await field(key).inputValue(),v);
    }
    assert.equal(await q.evaluate(()=>readPlans().driveDays[calendarDay].manual),undefined);
    await field("route").selectOption("intl");
    await save();
    await select("2027-02-19");
    await edit();
    await field("landing").fill("10:45");
    await save();
    assert.match(await notice(),/SAH03.*14:55/);
    await mode("driving");
    await manual("sahoro",0,125);
    assert.deepEqual(await q.evaluate(()=>{
      const d=drivePlan.forDate(calendarDay,-1);
      return [d.ctx.s.origin,d.get({id:"sahoro"}).out.minutes];
    }),["cts",125]);
    await select("2027-01-16");
    await edit();
    await field("landing").fill("12:00");
    await field("inbound").fill("120");
    await save();
    assert.match(await notice(),/15:30/);
    assert.doesNotMatch(await notice(),/SAH0/);
    await select("2027-01-17");
    assert.equal(await q.evaluate(()=>drivePlan.forDate(calendarDay,-1).ctx.ready),540);
    await manual("amihari_onsen",0,45);
    assert.equal(await q.evaluate(()=>drivePlan.forDate(calendarDay,-1).ctx.autoStart),true);
    await select("2027-01-23");
    await manual("appi",1,58);
    assert.equal(await q.evaluate(()=>drivePlan.forDate(calendarDay,-1).ctx.autoEnd),true);
    assert.equal(await q.evaluate(()=>drivePlan.forDate(calendarDay,-1).ctx.due),1155);
    await q.reload();
    await open(checkout);
    assert.match(await notice(),/SAH10.*12:20/);
    for(const language of ["en","ja","zh"]){
      await q.evaluate(lang=>{applyLanguage(lang);renderPlans();},language);
      assert.ok(await fits());
      assert.match(await notice(),/17:15/);
    }
    assert.deepEqual(errors,[]);
    console.log(engine,"airport transfers PASS");
  }finally{await b.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
