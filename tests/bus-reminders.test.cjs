const { test } = require("node:test");
const assert = require("node:assert/strict");
const { events, departures, calendar } = require("../data/bus-reminders.js");
const transport = require("../data/trip-transport.js");
const day = "2027-01-17",
  id = "hakuba_cortina",
  opt = { rides: true, last: true, lead: 15 };
const p = { start: "09:00", end: "16:00" };
test("JST reminders leave scheduled times untouched and handle the previous UTC day", () => {
  const v = departures(day, id, p, transport);
  assert.deepEqual(v, { out: "07:57", back: "16:30", last: "17:10" });
  const rows = events(day, id, v, opt, "zh", 0);
  assert.equal(rows.length, 3);
  const ics = calendar(rows, { out: "GO", back: "BACK", last: "LAST" });
  assert.match(ics, /DTSTART:20270116T225700Z/);
  assert.match(ics, /TRIGGER:-PT15M/);
  assert.equal(events(day, id, v, opt, "zh", rows[0].at - 900000).length, 2);
});
test("last return only alerts once, missed departures disappear", () => {
  const v = departures(day, id, { ...p, miss: ["", "16:30"] }, transport);
  assert.deepEqual(
    events(day, id, v, opt, "en", 0).map((e) => e.kind),
    ["both"],
  );
  assert.deepEqual(
    events(day, id, v, { ...opt, rides: false }, "ja", 0).map((e) => e.kind),
    ["last"],
  );
  assert.equal(
    events(
      day,
      id,
      departures(day, id, { ...p, miss: ["", "17:10"] }, transport),
      opt,
      "zh",
      0,
    ).length,
    0,
  );
});
test("no guessed departure for missing or out-of-season schedules", () => {
  assert.equal(departures("2027-04-12", id, p, transport).manual, true);
  const v = departures(day, "unlisted", { ...p, manualLast: "17:22" }, transport);
  assert.deepEqual(
    events(day, "unlisted", v, opt, "zh", 0).map((e) => e.kind),
    ["last"],
  );
});

test("push sync enforces a rolling year, earliest 150 due alerts and bounded clock skew",()=>{
  const {pushBatch,acceptedCount}=require("../data/bus-reminders.js");
  const alert=at=>({at,lead:10});
  const year=365*86400000, now=0;
  assert.deepEqual(pushBatch([alert(year+1),alert(year),alert(600000)],now),[alert(year)]);
  const batch=pushBatch(Array.from({length:160},(_,i)=>alert((170-i)*60000)),now);
  assert.equal(batch.length,150);
  assert.equal(batch[0].at,660000);
  assert.equal(batch.at(-1).at,160*60000);
  assert.equal(acceptedCount(149,batch,now),true);
  assert.equal(acceptedCount(148,batch,now),false);
  assert.equal(acceptedCount(151,batch,now),false);
});

test("Check-in and move days keep fixed-stop return and last buses",t=>{
  const stay={start:day,end:"2027-01-18",confirmed:true};
  global.personal={stays:[stay]};
  t.after(()=>delete global.personal);
  const plan=()=>departures(day,id,transport.preferences(day,id),transport);
  assert.deepEqual(plan(),{back:"16:30",last:"17:10"});
  personal.stays.push({start:"2027-01-15",end:day,confirmed:true});
  assert.deepEqual(plan(),{out:"07:57",back:"16:30",last:"17:10"});
});
test("calendar uses localized routes and escapes calendar metacharacters",()=>{
  const rows=events(day,id,{out:"08:00"},opt,"zh",0);
  rows[0].label="盛岡站 → 安比, 岩手";
  const ics=calendar(rows,{out:"去程"});
  assert.ok(ics.includes("SUMMARY:去程 08:00 JST · 盛岡站 → 安比\\, 岩手"));
});

test("service worker displays the local route and opens the JST trip on tap",async()=>{
  const handlers={};
  const at=Date.parse(day+"T07:57:00+09:00");
  const label="Echoland SPICY → 白馬 Cortina";
  let notification,url,done;
  const self={
    registration:{scope:"https://example.org/snow/",showNotification:(title,data)=>{notification=data}},
    addEventListener:(type,fn)=>handlers[type]=fn
  };
  const caches={open:async()=>({match:async()=>({json:async()=>({[id+"/"+at+"/out/zh"]:label})})})};
  require("node:vm").runInNewContext(require("node:fs").readFileSync(require.resolve("../bus-sw.js"),"utf8"),
    {self,caches,URL,clients:{openWindow:target=>{url=target}}});
  handlers.push({data:{json:()=>({id,at,kind:"out",lang:"zh"})},waitUntil:p=>done=p});
  await done;
  assert.equal(notification.body,label);
  handlers.notificationclick({notification:{...notification,close(){}},waitUntil:()=>{}});
  assert.equal(url,"https://example.org/snow/?open=my-trips&day="+day);
});

test("revoked or missing push subscriptions clear local alerts once, transient errors retain them", async()=>{
  const src=require("node:fs").readFileSync(require.resolve("../data/bus-reminders.js"),"utf8");
  for(const status of ["denied","missing","offline"]){
    let stored='{"2027-01-17/appi":{"rides":true,"last":false,"lead":15}}', notices=0;
    const ctx={
      wording:(_,en)=>en, personal:{trips:[]},
      Notification:{permission:status==="denied"?"denied":"granted"},
      localStorage:{getItem:()=>stored,removeItem:()=>{stored=null;}},
      document:{getElementById:()=>({set textContent(msg){notices++;}})},
      navigator:{serviceWorker:{register:async()=>({pushManager:{getSubscription:async()=>{
        if(status==="offline")throw Error("offline");
        return null;
      }}})}},
    };
    const api=require("node:vm").runInNewContext(src+"\nbusReminders",ctx);
    await api.refresh();
    if(status==="offline"){
      assert.ok(stored);
      assert.match(api.warning,/sync failed/);
    }else{
      assert.equal(stored,null);
      assert.match(api.warning,/Push is off/);
      await api.refresh();
      assert.equal(notices,1);
    }
  }
});

test("move reminders immediately on consecutive edits even when offline, prune on deletion",async()=>{
  const src=require("node:fs").readFileSync(require.resolve("../data/bus-reminders.js"),"utf8");
  const opts={rides:true,last:false,lead:15};
  let stored=JSON.stringify({"2027-01-17/appi":opts});
  const ctx={wording:(_,en)=>en, personal:{trips:[]},tripTransport:require("../data/trip-transport.js"),
    localStorage:{getItem:()=>stored,setItem:(_,v)=>{stored=v;}},
    document:{getElementById:()=>null},navigator:{serviceWorker:{register:async()=>{throw Error("offline");}}}};
  const api=require("node:vm").runInNewContext(src+"\nbusReminders",ctx);
  const [a,b,c]=[17,18,19].map(n=>[{id:"visit",date:"2027-01-"+n,resort:"appi"}]);
  const pending=[api.refresh(a,b),api.refresh(b,c)];
  assert.deepEqual(JSON.parse(stored),{"2027-01-19/appi":opts});
  await Promise.all(pending);
  await api.refresh(c,[]);
  assert.deepEqual(JSON.parse(stored),{});
});

test("Takasu reminders use Dainichi departures only within the published season", () => {
  const v = departures(day, "takasu", p, transport);
  assert.deepEqual(v, {out:"08:00", back:"16:20", last:"17:20"});
  assert.equal(departures("2027-03-23", "takasu", p, transport).manual, true);
});

test("Kanronomori reminders follow the feasible connection, never a zero-minute change",()=>{
  const settings={station:10,start:"10:30",end:"17:20",miss:["",""]};
  const runs=transport.lookup("niseko","",day,10)[4];
  const ret=transport.match(runs,settings.start,settings.end).ret;
  assert.deepEqual(ret[4],["18:07","20:27"]);
  assert.equal(departures(day,"niseko",settings,transport).back,ret[0]);
});
