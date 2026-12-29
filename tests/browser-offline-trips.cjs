// Run with a local Pages build. The loopback server only exposes built assets.
// A new tab must load without the network or any intercepted application URL.
const http=require("node:http"),fs=require("node:fs"),path=require("node:path");
const assert=require("node:assert/strict"),pw=require("playwright");
const [engine="chromium",root="_site"]=process.argv.slice(2);
let disconnected=false;
const server=http.createServer((req,res)=>{
  if(disconnected){req.socket.destroy();return;}
  const target=new URL(req.url,"http://localhost").pathname;
  const file=target.slice("/snow-forecast/".length)||"index.html";
  if(!target.startsWith("/snow-forecast/") || !/^(?:index\.html|bus-sw\.js|manifest\.webmanifest|bus-(icon|small)\.png|data\/[\w.-]+)$/.test(file)
    || !fs.existsSync(path.join(root,file))){res.writeHead(404);res.end();return;}
  res.writeHead(200,{"Cache-Control":"no-store","Content-Type":({js:"text/javascript",css:"text/css",html:"text/html",png:"image/png"})[file.split(".").pop()]||"application/json"});
  fs.createReadStream(path.join(root,file)).pipe(res);
});
const plans=process.env.TRIP_TEST_FILE?JSON.parse(fs.readFileSync(process.env.TRIP_TEST_FILE)).plans:{
  trips:[],saved:[],journeys:[
    {id:"a",days:["2027-01-16","2027-01-17"],areas:["Iwate"]},
    {id:"b",days:["2027-02-19","2027-02-23"],areas:["Hokkaido"],travel:{"2027-02-23":{mode:"transit"}}}
  ],
  stays:[{id:"x",name:"Test Inn",start:"2027-01-16",end:"2027-01-17",address:"Example address"},
    {id:"y",name:"Sahoro Resort Hotel",start:"2027-02-19",end:"2027-02-23",confirmed:true,pin:[43.166868,142.813247]}],
  driveDays:{"2027-02-23":{flight:"17:15"}}
};
(async()=>{
  await new Promise(done=>server.listen(0,"127.0.0.1",done));
  const url="http://127.0.0.1:"+server.address().port+"/snow-forecast/";
  const profile=fs.mkdtempSync(path.join(require("node:os").tmpdir(),"snow-offline-"));
  let ctx;
  async function launch(){
    ctx=await pw[engine].launchPersistentContext(profile,{
      executablePath:engine==="chromium"?process.env.CHROMIUM_PATH:undefined,
      viewport:{width:390,height:844},hasTouch:true
    });
    await ctx.route("**/*",r=>r.request().url().startsWith(url)?r.continue():r.abort());
  }
  try{
    await launch();
    const errors=[];
    const open=async()=>{
      const p=await ctx.newPage();
      p.on("pageerror",e=>errors.push(e.name));
      p.on("dialog",d=>d.accept());
      p.setDefaultTimeout(60000);
      await p.clock.setFixedTime(new Date("2026-12-30T10:00:00+09:00"));
      await p.goto(url);
      await p.waitForFunction(()=>!planBackup.loading());
      return p;
    };
    let q=await open();
    await q.evaluate(data=>{
      applyLanguage("zh");
      if(!changePlans(o=>{Object.assign(o,data);return true}))throw Error("save");
      openPlanner("trip");
    },plans);
    await q.waitForFunction(()=>navigator.serviceWorker.controller &&
      document.getElementById("trip-offline-status").textContent.includes("可離線"));
    console.log(engine,"public shell ready");
    await q.tap("#trip-overview-title");
    assert.equal(await q.locator(".trip-summary").count(),2);
    assert.ok(await q.evaluate(()=>planner.scrollWidth<=planner.clientWidth+1));
    await q.tap("#trip-reminder");
    await q.fill("#cloud-password","synthetic example");
    await q.evaluate(()=>{
      Object.defineProperty(navigator,"canShare",{value:()=>true});
      Object.defineProperty(navigator,"share",{value:async()=>{}});
    });
    await q.tap("#cloud-prepare");await q.tap("#cloud-share");
    assert.ok(await q.isVisible("#trip-reminder"));
    await q.tap("#cloud-confirm");
    await q.waitForSelector("#trip-cloud-time");
    assert.ok(!await q.isVisible("#trip-reminder"));
    await ctx.close();
    disconnected=true;
    await launch();
    // WebKit's protocol offline switch can cancel navigation before worker
    // dispatch. The server tears down every connection on both engines.
    if(engine==="chromium")await ctx.setOffline(true);
    q=await open();
    assert.equal(await q.getAttribute("html","data-trip-offline"),"true");
    await q.evaluate(()=>openPlanner("trip"));
    await q.waitForSelector("#trip-offline-notice");
    await q.tap("#trip-overview-title");
    assert.ok(await q.evaluate(()=>document.querySelector(".summary-stay").textContent.includes(personal.stays[0].address)));
    await q.locator(".trip-jump").last().tap();
    assert.equal(await q.evaluate(()=>calendarDay),"2027-02-19");
    await q.evaluate(()=>chooseDay("2027-02-23"));
    assert.match(await q.innerText(".flight-notice"),/SAH06.*08:10/);
    assert.ok(!await q.isVisible("#trip-reminder"));
    await q.evaluate(()=>{changePlans(p=>{p.saved.push("appi");return true});renderPlans()});
    await q.waitForSelector("#trip-reminder");
    const log=await q.textContent("#trip-log");
    assert.ok(!plans.stays.some(s=>log.includes(s.name)));
    assert.deepEqual(errors,[]);
    console.log(engine,"offline reopen, stay, flight timetable, backup reminder and private diagnostics PASS");
    disconnected=false;
    if(engine==="chromium")await ctx.setOffline(false);
    await q.reload();await q.waitForFunction(()=>!planBackup.loading());
    assert.equal(await q.getAttribute("html","data-trip-offline"),null);
    assert.equal(await q.evaluate(()=>personal.saved.includes("appi")),true);
    console.log(engine,"reconnected with offline edits PASS");
  } finally {
    await ctx?.close();
    fs.rmSync(profile,{recursive:true,force:true});
  }
})().catch(e=>{console.error(e.stack.slice(0,650));process.exitCode=1}).finally(()=>{server.close();server.closeAllConnections()});
