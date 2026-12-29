// Headless, local fixture only. Never send the optional private backup or write
// it into the repository, a test report, a screenshot or a trace.
const fs=require("node:fs"), assert=require("node:assert/strict"), pw=require("playwright");
const [from="webkit",to="chromium",root="_site"]=process.argv.slice(2);
const code=process.env.TRIP_TEST_FILE ? fs.readFileSync(process.env.TRIP_TEST_FILE,"utf8")
  : JSON.stringify({format:"japan-snow-plans-v1",plans:{
    saved:[],trips:[],
    journeys:[{id:"test",areas:["Iwate"],days:["2027-01-17","2027-01-18"]}],
    stays:[{id:"a",name:"A",start:"2027-01-17",end:"2027-01-19"}],
    rentals:[{id:"car",origin:"morioka",destination:"morioka",start:"2027-01-17",
      end:"2027-01-23",pickup:"09:00",drop:"19:15",transit:[]}]
  }});
const password="browser test only", errors=[];
const launch=engine=>pw[engine].launch({executablePath:engine==="chromium"?process.env.CHROMIUM_PATH:undefined});
async function page(browser, width) {
  const q=await browser.newPage({viewport:{width,height:844},hasTouch:true,serviceWorkers:"block"});
  q.on("pageerror",e=>errors.push(e.name));
  q.on("dialog", d=>d.accept());
  q.setDefaultTimeout(60000);
  await q.route("**/*",r=>{
    const u=new URL(r.request().url()), path=root+(u.pathname==="/"?"/index.html":u.pathname);
    return u.host==="site.test" && fs.existsSync(path)?r.fulfill({path}):r.abort();
  });
  await q.clock.setFixedTime(new Date("2026-12-29T10:15:00+09:00"));
  await q.goto("https://site.test/");
  await ready(q);
  return q;
}
const ready=q=>q.waitForFunction(()=>!planBackup.loading());
async function open(q) {
  await q.evaluate(()=>{applyLanguage("zh");openPlanner("trip")});
  if(!await q.locator("#plan-backups").evaluate(e=>e.open))await q.tap("#plan-backup-toggle");
  await q.waitForSelector("#backup-history p");
}
async function cloud(q) {
  await open(q);
  await q.tap("#cloud-title");
  await q.fill("#cloud-password",password);
  assert.ok(await q.evaluate(()=>planner.scrollWidth<=planner.clientWidth+1));
}
async function verify(q) {
  const result=await q.evaluate(text=>{
    const before=JSON.parse(text).plans;
    return {
      same:["journeys","stays","rentals","driveDays"].every(k=>JSON.stringify(personal[k])===JSON.stringify(before[k])),
      counts:[personal.journeys.length,personal.stays.length,personal.rentals.length],
      modes:personal.journeys.flatMap(j=>j.days.map(day=>journeys.travelFor(day).mode))
    };
  },code);
  assert.equal(result.same,true);
  if(process.env.TRIP_TEST_FILE){
    assert.deepEqual(result.counts,[2,5,1]);
    assert.deepEqual(result.modes,["transit",...Array(7).fill("driving"),...Array(5).fill("transit")]);
  }
}
(async()=>{
  const a=await launch(from);
  let text;
  try {
    const q=await page(a,390);
    await open(q);
    await q.tap("#backup-paste");
    await q.fill("#backup-code",code);
    await q.tap("#backup-merge");
    await q.waitForFunction(()=>personal.journeys?.length);
    await verify(q);
    await q.waitForFunction(()=>document.querySelector("#backup-state").textContent.includes("上次本機備份"));
    console.log(from,"loaded, saved and checked travel modes");
    // Recreate a late IndexedDB success event when localStorage is absent.
    await q.evaluate(()=>localStorage.clear());
    await q.addInitScript(()=>{
      const open=IDBFactory.prototype.open;
      IDBFactory.prototype.open=function(...args){
        const req=open.apply(this,args);
        if(args[0]==="japan-snow-plans-backup" && !sessionStorage.raceDone) {
          sessionStorage.raceDone="yes";
          req.addEventListener("success",e=>{
            e.stopImmediatePropagation();
            window.releaseBackup=()=>req.onsuccess(e);
          },{once:true});
        }
        return req;
      };
    });
    await q.reload();
    await q.waitForFunction(()=>window.releaseBackup);
    assert.deepEqual(await q.evaluate(()=>{
      const changed=changePlans(p=>{p.saved.push("appi");return true});
      const untouched=localStorage.getItem(storageKey)===null;
      window.releaseBackup();
      return [changed,untouched];
    }),[false,true]);
    await ready(q);
    await verify(q);
    console.log(from,"late read blocked writes and recovered");
    // Valid but empty storage must not evict the last flexible itinerary.
    await q.evaluate(()=>localStorage.setItem(storageKey,JSON.stringify({saved:[],trips:[]})));
    await q.reload();await ready(q);
    await q.evaluate(()=>{
      applyLanguage("zh");
      for(let i=0;i<7;i++)changePlans(p=>{p.saved=["fav"+i];return true});
    });
    await q.waitForFunction(()=>document.querySelector("#backup-state").textContent.includes("上次本機備份"));
    await q.evaluate(()=>localStorage.removeItem(storageKey+"-protected"));
    await q.reload();await ready(q);
    await open(q);
    await q.waitForSelector("#backup-recover");
    assert.equal(await q.locator("#backup-history button").count(),5);
    await q.locator("#backup-protected button").first().tap();
    await q.locator("#review-apply").tap();
    await verify(q);
    console.log(from,"restored independently protected itinerary after seven edits");
    await cloud(q);
    // Native share sheet boundary. No provider, clipboard or network is used.
    await q.evaluate(()=>{
      Object.defineProperty(navigator,"canShare",{value:()=>true});
      Object.defineProperty(navigator,"share",{value:async({files})=>{window.encrypted=await files[0].text()}});
    });
    await q.tap("#cloud-prepare");
    await q.tap("#cloud-share");
    await q.waitForFunction(()=>window.encrypted);
    text=await q.evaluate(()=>window.encrypted);
    assert.ok(text.startsWith("snow-trips-encrypted-v1.")&&!text.includes(password));
    console.log(from,"offline encrypted handoff");
  } finally {await a.close()}
  const b=await launch(to);
  try {
    const q=await page(b,320);
    await cloud(q);
    const upload=()=>q.setInputFiles("#cloud-file",{name:"backup.txt",mimeType:"text/plain",buffer:Buffer.from(text)});
    await q.fill("#cloud-password",password+"x");
    await upload();
    await q.waitForFunction(()=>document.querySelector("#cloud-status").textContent.includes("密碼不符"));
    assert.ok(await q.evaluate(()=>localStorage.getItem(storageKey)===null));
    await q.fill("#cloud-password",password);await upload();
    await q.waitForSelector("#cloud-preview");
    assert.ok(await q.evaluate(()=>planner.scrollWidth<=planner.clientWidth+1));
    await q.tap("#cloud-merge");
    await verify(q);
    await q.reload();await ready(q);
    await verify(q);
    assert.deepEqual(errors,[]);
    console.log(to,"wrong password safe, 320px preview, restore and reload PASS");
  } finally {await b.close()}
})().catch(e=>{console.error(e.stack.slice(0,1100));process.exitCode=1});
