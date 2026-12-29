const {test}=require("node:test");
const assert=require("node:assert/strict");
const checks=require("../data/trip-checks.js"),review=require("../data/plan-review.js");
const drive=require("../data/drive-plan.js"),airport=require("../data/airport-plan.js");
const days=["2027-01-17","2027-01-18","2027-01-19","2027-01-20"];
const j={id:"week",days,areas:["Iwate"]};
const stays=[
  {id:"a",name:"A",start:days[0],end:days[1],confirmed:true,pin:[40,141]},
  {id:"b",name:"B",start:days[1],end:days[3],confirmed:true,pin:[40.1,141.1]}
];
const car={id:"c",start:days[0],end:days[3],origin:"morioka",destination:"morioka",pickup:"09:00",drop:"19:15",transit:[]};
const sample=()=>({trips:[],saved:[],journeys:[j],stays,rentals:[car]});
const inspect=p=>checks.audit(p,j,drive,airport);
test("a hotel-only itinerary and its rental share one card before a resort or area is chosen",()=>{
  const p=sample();
  delete p.journeys;
  assert.deepEqual(checks.summaries(p,drive),[{days,areas:[]}]);
  assert.equal(p.journeys,undefined);
  assert.deepEqual(checks.summaries(sample(),drive),[j]);
});
test("flexible days and an adjacent hotel change need no warning on the final checkout",()=>{
  const {issues,modes}=inspect(sample());
  assert.deepEqual(issues,[]);
  assert.deepEqual(modes,["driving"]);
});
test("check intervening rest nights, overlaps and incomplete pins on the relevant day",()=>{
  const p=sample();
  p.stays=[stays[0],{...stays[1],start:days[2],confirmed:false}];
  const issues=checks.audit(p,{...j,days:[days[0],days[3]]},drive,airport).issues;
  assert.deepEqual(issues.map(v=>v.code).sort(),["missing","pin"]);
  assert.equal(issues.find(v=>v.code==="missing").day,days[1]);
  p.stays=[{...stays[0],end:days[2]},stays[1]];
  assert.equal(inspect(p).issues[0].code,"overlap");
});
test("airport buffers are applied at both ends of a rental without losing the transit override",()=>{
  const p=sample();
  p.driveDays={[days[0]]:{landing:"08:45"},[days[3]]:{flight:"20:00"}};
  p.rentals=[{...car,transit:[days[2]]}];
  const {issues,modes}=inspect(p);
  assert.deepEqual(issues.map(i=>i.code),["pickup","drop"]);
  assert.deepEqual(modes,["driving","transit"]);
});
test("restore groups linked hotel nights and keeps local travel choices independently",()=>{
  const a=sample(), b=sample();
  b.stays=[{...stays[0],end:days[3],id:"one"}];
  b.rentals=[{...car,pickup:"10:00"}];
  b.saved=["sahoro"];
  const changes=review.groups(a,b);
  assert.equal(changes.length,3);
  const selected=new Set(changes.filter(c=>c.field!=="rentals"));
  const out=review.build(a,b,changes,selected);
  assert.equal(review.valid(out),true);
  assert.deepEqual(out.stays,b.stays);
  assert.equal(out.rentals[0].pickup,"09:00");
  assert.equal(a.stays.length,2);
  assert.deepEqual(review.build(a,b,changes,new Set(changes)),b);
  assert.deepEqual(review.build(a,b,changes,new Set()),a);
});
test("selecting only the first hotel preserves stay order and the other hotel",()=>{
  const a=sample(),b=sample();
  b.stays=stays.map(s=>({...s,name:s.name+" 2"}));
  const changes=review.groups(a,b);
  const out=review.build(a,b,changes,new Set([changes[0]]));
  assert.deepEqual(out.stays.map(s=>s.name),["A 2","B"]);
});
test("conflicting dates, orphaned transport and locks cannot be applied",()=>{
  const p=sample();
  assert.equal(review.valid({...p,transport:{"2027-01-18/a":{mode:"driving"}}}),false);
  assert.equal(review.valid({...p,lockedDays:[days[0]]}),false);
  assert.equal(review.valid({...p,journeys:[j,{...j,id:"bad"}]}),false);
  assert.equal(review.valid({...p,rentals:[car,{...car,id:"bad"}]}),false);
});
