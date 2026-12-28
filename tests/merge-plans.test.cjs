const {test}=require("node:test");
const assert=require("node:assert/strict");
const merge=require("../data/merge-plans.js");
const d=n=>"2027-01-"+n;
const a={saved:["a"],trips:[{id:"1",resort:"a",date:d(17)}],
  journeys:[{id:"j",days:[d(17)]}],stays:[{id:"s",start:d(17),end:d(20)}],
  rentals:[{id:"r",start:d(17),end:d(20)}],driveDays:{[d(23)]:{flight:"14:00"}}};
test("merge keeps current plans, transport and favourites and can be repeated",()=>{
 const before=JSON.stringify(a);
 const incoming={saved:["a","b"],trips:[{id:"2",date:d(17),resort:"a"},{id:"3",date:d(19),resort:"b"}],
   journeys:[{id:"k",days:[d(17),d(18)]},{id:"z",days:[d(22)]}],
   driveDays:{[d(23)]:{flight:"15:00"},[d(20)]:{end:"12:00"}}};
 const {data,conflicts}=merge(a,incoming);
 assert.equal(JSON.stringify(a),before);
 assert.deepEqual(data.saved,["a","b"]);
 assert.deepEqual(data.trips.map(t=>t.id),["1","3"]);
 assert.deepEqual(data.journeys.map(j=>j.id),["j","z"]);
 assert.equal(data.driveDays[d(23)].flight,"14:00");
 assert.deepEqual(conflicts,[d(17),d(23)]);
 assert.equal(merge(data,incoming).added,0);
});
test("checkout day can start another stay but rental dates are inclusive",()=>{
 const list=[{id:"x",start:d(19),end:d(21)},{id:"y",start:d(20),end:d(22)}];
 const {data}=merge(a,{stays:list,rentals:list});
 assert.deepEqual(data.stays,[...a.stays,list[1]]);
 assert.deepEqual(data.rentals,a.rentals);
});
