const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const tr = require("../data/trip-transport.js");
const gtfs = require("../data/hotel-gtfs.js");
const walks = require("../data/hotel-walks.js");
const calendars = require("../tools/reviews/recovery03/CALENDARS.json");

function rows(file) {
  const [header,...lines] = fs.readFileSync(path.join(__dirname,"../tools/reviews",file),"utf8").trim().split(/\r?\n/);
  return lines.map(line=>{
    const fields=line.split(",");
    return Object.fromEntries(header.split(",").map((name,i)=>[name,fields[i]]));
  });
}

test("Recovery 03 retains every service variant, both directions and exact walking endpoints",()=>{
  const hotels = new Map(rows("recovery02/HOTELS.csv").map(h=>[h.hotel_id,[+h.latitude,+h.longitude]]));
  const pairs = rows("recovery03/ROUTES.csv");
  assert.equal(pairs.length,42);
  assert.equal(walks.length,42);
  assert.equal(new Set(pairs.map(p=>p.calendar)).size,10);
  const matched = new Set();
  for(const p of pairs){
    const feed = gtfs.rows[p.resort_id].find(f=>f.poles.join("|")===[p.board,p.drop,p.pickup,p.return].join("|"));
    const {active_days_count,by_date}=calendars[p.calendar];
    assert.deepEqual(by_date,gtfs.calendars[feed.calendarIndex]);
    assert.equal(Object.keys(by_date).length,active_days_count);
    for(const variant of Object.values(by_date)) assert.ok(feed.variants[variant].every(leg=>leg.length));
    for(const dir of ["outbound","return"]){
      const routes=p[dir+"_routes"].split("|");
      assert.ok(routes.every(Boolean));
      assert.equal(routes.length,p[dir+"_examples"].split("|").filter(Boolean).length);
    }
    const walk=walks.find(([id,hotel,board,back])=>id===p.resort_id &&
      hotel.join()===hotels.get(p.hotel_id).join() && board.join()===feed.pin.join() && back.join()===feed.returnPin.join());
    assert.ok(walk,p.hotel_id);
    matched.add(walk);
    for(const [m,seconds,start,end] of walk.slice(4)){
      assert.ok(seconds>0 && m>0 && m*3.6/seconds<6);
      assert.ok(start>=0 && end>=0);
    }
  }
  assert.equal(matched.size,42);
  assert.equal(calendars.nyuto_7.active_days_count,121);
  assert.equal(calendars.sapporo_kokusai_42.by_date["2026-12-24"],0);
  assert.equal(calendars.sapporo_kokusai_42.by_date["2026-12-31"],2);
  assert.ok(pairs.filter(p=>p.resort_id==="zao").every(p=>p.outbound_routes!==p.return_routes));
});

test("My Trips only shows routed estimates for matching hotel pins and active poles",t=>{
  const date="2027-01-17", id="sapporo_kokusai";
  const stay={confirmed:true,start:"2027-01-16",end:"2027-01-18",pin:[43.0682182,141.3523816]};
  global.personal={stays:[stay],transport:{}};
  global.lodging={...require("../data/lodging.js"),routes:()=>""};
  global.getResortTitle=r=>r.id;
  global.busReminders={panel:()=>""};
  t.after(()=>{for(const k of ["personal","lodging","getResortTitle","busReminders"])delete global[k]});
  function render(resort=id,day=date){
    personal.transport[day+"/"+resort]={mode:"transit"};
    return decodeURIComponent(tr.card(day,{id:resort},["",""]));
  }
  const card=render();
  assert.match(card,/未確認冬季通行/);
  assert.equal(card.match(/步行約 13 分鐘/g).length,2);
  assert.ok(card.includes("origin="+stay.pin) && card.includes("destination="+stay.pin));
  stay.start="2026-12-10";
  assert.doesNotMatch(render(id,"2026-12-23"),/OSRM/);
  stay.pin=[43.0683,141.3524];
  assert.doesNotMatch(render(),/OSRM/);
  stay.pin=[39.8034553,140.7975158];
  assert.match(render("nyuto"),/直線距離.*路線未接到/);
  assert.doesNotMatch(render("nyuto"),/步行約/);
  stay.pin=[43.0682182,141.3523816];
  stay.end=date;
  personal.stays.push({...stay,start:date,end:"2027-01-19",pin:[42.9693589,141.167419]});
  const move=render();
  assert.ok(move.includes("origin="+stay.pin) && move.includes("destination="+personal.stays[1].pin));
  assert.equal(move.match(/步行約/g).length,1);
  assert.match(move,/路線未接到/);
  assert.ok(!move.includes("destination="+stay.pin));
});

test("walking navigation uses the corresponding entrance on hotel moves and preserves opposite poles",t=>{
  const date="2027-01-17", id="tengendai";
  const [a,b]=require("../data/winter-gtfs.js")[id].alternatives;
  const old={start:"2027-01-16",end:date,confirmed:true,pin:a.pin,walkPin:[a.pin[0]+.0001,a.pin[1]]};
  const next={start:date,end:"2027-01-19",confirmed:true,pin:b.returnPin,walkPin:[b.returnPin[0]+.0001,b.returnPin[1]]};
  global.personal={stays:[old,next],transport:{[date+"/"+id]:{mode:"transit",start:"10:00"}}};
  global.lodging={...require("../data/lodging.js"),routes:()=>""};
  global.getResortTitle=r=>r.id;
  global.busReminders={panel:()=>""};
  t.after(()=>{for(const k of ["personal","lodging","getResortTitle","busReminders"])delete global[k]});
  const card=tr.card(date,{id},["",""]);
  const links=[...card.matchAll(/href="(https:\/\/www.google.com\/maps\/dir\/\?[^"]+)"/g)]
    .map(m=>new URL(m[1]).searchParams).filter(p=>p.get("travelmode")==="walking");
  assert.deepEqual(links.map(p=>[p.get("origin"),p.get("destination")]),[
    [old.walkPin.join(","),a.pin.join(",")],[null,a.pin.join(",")],
    [b.returnPin.join(","),next.walkPin.join(",")],[null,next.walkPin.join(",")]
  ]);
  assert.equal(links.filter(p=>p.get("dir_action")==="navigate").length,2);
  assert.match(card,/自訂入口/);
  assert.doesNotMatch(card,/OSRM/);
});
