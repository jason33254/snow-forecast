const {test}=require("node:test");
const assert=require("node:assert/strict");
const {itinerary,meanSnow}=require("../data/trip-overview.js");

test("consecutive independent stops stay together without including a later trip",()=>{
  const stops=["2026-12-31","2027-01-01","2027-01-01","2027-01-20"].map(date=>({date}));
  const standalone=()=>undefined;
  assert.deepEqual(itinerary(stops,stops[0],standalone),stops.slice(0,3));
  assert.deepEqual(itinerary(stops,stops[2],standalone),stops.slice(0,3));
  assert.deepEqual(itinerary(stops,stops[3],standalone),stops.slice(3));
  assert.deepEqual(itinerary([],null,standalone),[]);
});

test("calendar trips span rest days and include unassigned dates but stop at a different trip",()=>{
  const j={id:"hakuba",days:["2027-01-02","2027-01-04"]};
  const trips=[{date:"2027-01-01"},{date:"2027-01-02",j},{date:"2027-01-04",r:{id:"hakuba47"}},{date:"2027-01-05",j:{id:"other"}}];
  const forDay=day=>j.days.includes(day)?j:undefined;
  assert.deepEqual(itinerary(trips,trips[2],forDay),trips.slice(1,3));
  assert.deepEqual(itinerary(trips,trips[1],forDay),trips.slice(1,3));
  assert.deepEqual(itinerary(trips,trips[0],forDay),trips.slice(0,1));
});

test("reference snow averages exclude incomplete totals while preserving real zeros",()=>{
  const resorts=[[0,0,0,1],[1,2,3,4],[10,null,20,5],[8,2]].map(raw_all_17d_cm=>({raw_all_17d_cm}));
  assert.equal(meanSnow(resorts,0,3),3);
  assert.equal(meanSnow(resorts,1,3),5);
  assert.equal(meanSnow(resorts,0,7),null);
  assert.equal(meanSnow([],0,3),null);
  assert.equal(meanSnow(resorts,-1,3),null);
});
