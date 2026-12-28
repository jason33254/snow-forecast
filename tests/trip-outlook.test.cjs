const test=require("node:test");
const assert=require("node:assert/strict");
const {capture}=require("../tools/trip-outlook.cjs");
const {morningReview}=require("../data/daily-picks.js");
const day="2027-01-18",prev="2027-01-17";
const at=t=>Date.parse(t+"+09:00");
function save(archive,time,cm=9,gust=22){
  const snow={generated_at_jst:time.replace("T"," ")+" JST",all_dates:[prev,day],past_days:0,
    resorts:[{id:"amihari_onsen",models:{consensus:[30,cm]},all_wind_kmh:[55,15]}]};
  const wind={generated:new Date(at(time)+60000).toISOString(),dates:[day],rows:{amihari_onsen:[[9,11,13,gust,0]]}};
  capture(archive,snow,wind,at(time)+120000);
}
const review=(archive,flags=[],risk=0,usable=true)=>morningReview(archive,day,"amihari_onsen",at(day+"T08:00"),flags,risk,usable);
test("archive aligns by ski date, ignores afternoon and prioritizes a real evening over midnight",()=>{
  const days={};
  save(days,prev+"T18:15");
  save(days,prev+"T18:01",20);
  save(days,day+"T00:30",3);
  save(days,day+"T06:12");
  save(days,day+"T12:01",1);
  const v=review(days);
  assert.equal(v.before.time,"18:15");
  assert.equal(v.before.snow,9);
  assert.equal(v.after.time,"06:12");
  assert.equal(v.action,"keep");
  assert.equal(review(days,["conditional"]).action,"check");
  assert.equal(review(days,[],0,false).action,"check");
  assert.equal(review(days,["stopped"]).action,"reconsider");
  delete days[day].evening;
  assert.equal(review(days).before.key,"overnight");
});
test("missing, future and other-resort records cannot establish improvement",()=>{
  const a={};
  save(a,prev+"T20:15");
  save(a,day+"T09:00");
  assert.equal(review(a).action,"pending");
  assert.equal(morningReview(a,day,"sahoro",at(day+"T10:00"),[],0,true).action,"pending");
  assert.equal(morningReview(a,day,"sahoro",at(prev+"T23:59"),[],0,true),null);
});
test("deterioration, missing winds and high risk prevent a keep verdict",()=>{
  const a={};
  save(a,prev+"T20:15");
  save(a,day+"T06:30",4);
  assert.equal(review(a).action,"check");
  save(a,day+"T06:35",9,null);
  assert.equal(review(a).action,"check");
  save(a,day+"T06:40",9,75);
  assert.equal(review(a,[],2).action,"reconsider");
  assert.equal(review(a).after.risk,2);
});

test("A delayed afternoon forecast fills a missing morning, never displacing an actual morning",()=>{
  const archive={};
  save(archive,prev+"T19:00");
  save(archive,day+"T12:00",4,75);
  const read=time=>morningReview(archive,day,"amihari_onsen",at(day+"T"+time),[],2,true);
  assert.equal(read("11:59").action,"pending");
  assert.equal(read("12:02").after?.key,"afternoon");
  assert.equal(read("12:02").action,"reconsider");
  save(archive,day+"T06:30");
  assert.equal(read("15:00").after.key,"morning");
  save(archive,day+"T18:00");
  assert.equal(read("18:30").after.time,"06:30");
});
