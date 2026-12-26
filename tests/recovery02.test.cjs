const test = require("node:test");
const assert = require("node:assert/strict");
const {readFileSync} = require("node:fs");
const {join} = require("node:path");
const tr = require("../data/trip-transport.js");
const guide = require("../data/shuttle-guide.js");
const {findPlaces} = require("../data/stay-location.js");
const {departures} = require("../data/bus-reminders.js");
const gtfs = require("../data/hotel-gtfs.js");
const records = file => readFileSync(join(__dirname,"../tools/reviews/recovery02",file+".csv"),"utf8")
  .trim().split(/\r?\n/).slice(1).map(line=>line.split(","));
const hotels = records("HOTELS");
const find = async (name,stays=[]) => (await findPlaces(name,new Set(),true,null,
  ()=>assert.fail("unexpected remote search "+name),stays))[0];
const day="2027-01-17";
const stay = item => ({...item,confirmed:true,start:"2027-01-16",end:"2027-01-18"});

test("Recovery 02 properties resolve offline with the verified Skye entrance update",async()=>{
  assert.equal(hotels.length,68);
  assert.equal(new Set(hotels.map(r=>r[0])).size,68);
  for (const [,name,a,b,,url] of hotels) {
    const item=await find(name);
    assert.equal(item.source,"property");
    // Recovery 05B supersedes the historic Skye building centre only.
    const expected=name==="スカイニセコ"?[42.863265,140.6981981]:[+a,+b];
    assert.deepEqual(item.pin,expected,name);
    assert.ok(!item.confirmed);
    assert.match(url,/^https:\/\/[^?@#]+$/);
  }
  assert.deepEqual((await find("Hotel Taiko")).pin,[36.893852,138.179507]);
  assert.ok((await find("Active Life Madarao")).pin[0]>36.85);
  const custom=stay({name:"Hotel Taiko",pin:[36.8939,138.1795]});
  assert.deepEqual((await find(custom.name,[custom])).pin,custom.pin);
});

test("Morioka platform links are for boarding only and stay specific",async()=>{
  for(const [name,n] of [["Hotel Shion",28],["Aishinkan",28],["Hotel Taikan",28],["Hotel Appi Grand",26]]){
    const hotel=stay(await find(name));
    const link=guide.moriokaBays[n].pin.join(",");
    assert.ok(guide.transfer(hotel.start,hotel).includes(link),name);
    assert.ok(!guide.transfer(hotel.end,hotel).includes(link));
  }
  assert.notDeepEqual((await find("Hotel Shion")).pin,(await find("Aishinkan")).pin);
  assert.notDeepEqual((await find("Hotel Appi Grand")).pin,(await find("ANA Holiday Inn Resort Appi Kogen Hills")).pin);
  assert.equal(tr.returnStopName("appi","26"),"盛岡站西口");
});

test("Each reviewed pole pair follows its own active GTFS days and variants",()=>{
  const pairs=records("SERVICE_DAYS");
  assert.equal(pairs.length,42);
  assert.equal(new Set(pairs.map(r=>r.slice(0,4).join("/"))).size,42);
  for(const [h,id,a,b,start,end,count,m,n] of pairs){
    const row=gtfs.rows[id].find(r=>r.poles[0]===a && r.poles[3]===b);
    const calendar=gtfs.calendars[row.calendarIndex],days=Object.keys(calendar).sort();
    assert.deepEqual([days[0],days.at(-1),days.length],[start,end,+count]);
    const [,,x,y]=hotels.find(r=>r[0]===h);
    for(const [[lat,lon],expected] of [[row.pin,m],[row.returnPin,n]]){
      const d=Math.hypot((lat-x)*111195,(lon-y)*111195*Math.cos((lat+Number(x))*Math.PI/360));
      assert.ok(Math.abs(d-expected)<1,h);
    }
    for(const date of days)assert.ok(row.variants[calendar[date]].every(r=>r.length));
  }
});

test("Confirmed hotel uses current service, distance gate and the correct return hotel",async t=>{
  const id="sapporo_kokusai",raw={mode:"transit"};
  const a=stay(await find("Keio Plaza Hotel Sapporo")),b=stay(await find("Jozankei View Hotel"));
  global.personal={stays:[a]};
  t.after(()=>delete global.personal);
  assert.ok(tr.preferences(day,id,raw).near.m<30);
  a.end=b.start=day;
  personal.stays.push(b);
  const p=tr.preferences(day,id,raw);
  assert.notEqual(p.station,p.returnPlan.station);
  assert.equal(tr.lookup(id,id,day,p.returnPlan.station)[2],"定山渓神社前");
  const far=stay(await find("Hakuba Sun Valley Hotel"));
  personal.stays=[far];
  const plan=tr.preferences(day,"hakuba_goryu",raw);
  assert.ok(plan.near.m>1000 && plan.needsConfirmation);
  assert.deepEqual(departures(day,"hakuba_goryu",plan,tr),{});
  far.start="2026-12-10";
  assert.equal(tr.preferences("2026-12-25","hakuba_goryu",raw).near,null);
});

test("Holiday Inn brand lists two distinct buildings and Nihonbashi uses the hotel address",async()=>{
  const find=q=>require("../data/stay-location.js").findPlaces(q,new Set(),true,null,()=>{throw Error("unexpected network")});
  const choices=await find("ANA Holiday Inn Resort Appi Kogen");
  assert.equal(choices.length,2);
  assert.notDeepEqual(choices[0].pin,choices[1].pin);
  assert.deepEqual(choices.map(x=>x.name.split(" ").pop()),["ヒルズ","温泉"]);
  for(const q of ["西鉄イン日本橋","Nishitetsu Inn Nihonbashi"])
    assert.equal((await find(q))[0].address,"東京都中央区日本橋小舟町15-18");
});
