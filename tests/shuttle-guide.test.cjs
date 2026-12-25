const test = require("node:test");
const assert = require("node:assert/strict");
const guide = require("../data/shuttle-guide.js");
const tr = require("../data/trip-transport.js");
const lodging = require("../data/lodging.js");
const stay = (name,pin,start="2027-01-16",end="2027-01-20") => ({name,pin,confirmed:true,start,end});
const inn = stay("Route-Inn Morioka",[39.70069,141.1385],"2027-01-16","2027-01-17");
const forest = stay("ゆこたんの森",[39.794563,140.951055],"2027-01-17");
function card(id,day,mode="transit"){
  global.personal={stays:[inn,forest],transport:{[day+"/"+id]:{mode}}};
  global.lodging={directions:lodging.directions,routes:()=>""};
  global.getResortTitle=r=>r.id;
  global.busReminders={panel:()=>""};
  return tr.card(day,{id},["",""]);
}
test("guest guidance follows check-in and checkout, with separate booking numbers",()=>{
  const h=card("iwate_kogen","2027-01-17");
  for(const s of ["Route-Inn","去程","回程","tel:+81196933600","tel:+81196934000","2027-01-15"])assert.ok(h.includes(s),s);
  assert.doesNotMatch(h,/26 號站/);
  assert.match(card("appi","2027-01-17"),/26 號站/);
  assert.doesNotMatch(card("appi","2027-01-18"),/26 號站/);
  assert.doesNotMatch(card("iwate_kogen","2027-01-17","drive"),/stay-shuttle|shuttle-booking/);
  for(const from of [{...inn,confirmed:false},{...inn,pin:forest.pin}])assert.equal(guide.render("2027-01-17","appi",{from}),guide.render("2027-01-17","appi",{}));
});
test("Niseko guest departures exclude station-only runs and respect each hotel",()=>{
  const from=stay("The Green Leaf by Hilton",[42.846718,140.676115]);
  const to=stay("Hilton",[42.847167,140.684874]);
  const h=guide.render("2027-01-17","niseko",{from,to});
  assert.match(h,/Green Leaf.*11:58.*Hilton.*19:40 19:50.*翌日 00:00/);
  assert.doesNotMatch(h,/08:38|11:50|18:28/);
  assert.equal(guide.render("2027-04-01","niseko",{from,to}),"");
  assert.match(guide.render("2027-01-17","niseko_moiwa",{to:stay("甘露の森",[42.846507,140.622952])}),/14:10/);
});
test("Muica weekday guest restrictions and holiday exceptions",()=>{
  assert.match(card("muica","2027-01-18"),/2027-01-17.*tel:\+81257733311.*08:50.*17:00/s);
  for(const day of ["2027-01-06","2027-01-11","2027-01-17"])assert.match(card("muica",day),/毋須預約/);
  assert.doesNotMatch(card("muica","2027-03-29"),/08:50/);
});
test("Wing Hills tour dates, reservation cutoffs and Geto fares",()=>{
  assert.match(card("wing_hills","2027-02-01"),/07:10.*07:30.*16:00/s);
  assert.doesNotMatch(card("wing_hills","2027-02-11"),/07:30/);
  assert.match(card("meiho","2027-01-01"),/2026-12-30 15:00 JST/);
  assert.match(card("fujiten","2027-01-01"),/2027-01-01 08:30 JST/);
  assert.match(card("okuibuki","2027-01-01"),/reserve_bus/);
  assert.match(card("geto","2027-01-18"),/¥1,000.*¥500.*現金/);
});
test("Rusutsu Express stays distinct from Big Runs, including price and hotel stops",()=>{
  const h=card("rusutsu","2027-01-01");
  for(const s of ["Big Runs","Rusutsu Express","¥3,000","K-Winter Pass","2026-12-31 15:00 JST","https://cs.kamori-ticket.com/tabs/home"])assert.ok(h.includes(s),s);
  assert.match(h,/18:45.*Convention.*09:45.*17:00.*Westin.*09:55.*16:50.*Vale.*10:05.*16:40/s);
  for(const day of ["2026-11-28","2027-03-31"])assert.match(card("rusutsu",day),/Rusutsu Express/);
  for(const day of ["2026-11-27","2027-04-01"])assert.doesNotMatch(card("rusutsu",day),/Rusutsu Express/);
});
test("Kiroro directional bookings, Tomamu platform and Appi area loop",()=>{
  assert.match(card("kiroro","2027-03-14"),/2027-03-13 18:00 JST.*1010.*小樽 → 雪場.*1011.*雪場 → 小樽/s);
  assert.doesNotMatch(card("kiroro","2027-03-15"),/sel-date/);
  assert.match(card("tomamu","2027-01-16"),/2 號月台/);
  const h=guide.render("2026-12-05","appi",{});
  assert.match(h,/08:27.*13:27 14:27 14:57.*21:27.*08:00.*21:00.*08:11.*21:11/s);
  assert.equal(guide.render("2026-12-04","appi",{}),"");
  assert.equal(guide.render("2027-04-01","appi",{}),"");
});
