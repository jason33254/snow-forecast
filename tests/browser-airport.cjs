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
    await q.locator("[data-daily=mode]").selectOption("transit");
    assert.match(await notice(),/SAH10.*12:20/);
    await select("2027-02-19");
    await edit();
    await field("landing").fill("10:45");
    await save();
    assert.match(await notice(),/SAH03.*14:55/);
    await select("2027-01-16");
    await edit();
    await field("landing").fill("12:00");
    await field("inbound").fill("120");
    await save();
    assert.match(await notice(),/15:30/);
    assert.doesNotMatch(await notice(),/SAH0/);
    await select("2027-01-17");
    assert.equal(await q.evaluate(()=>drivePlan.forDate(calendarDay,-1).ctx.ready),540);
    await select("2027-01-23");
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
