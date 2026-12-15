const {test}=require("node:test");
const assert=require("node:assert/strict");
const {legs,place,directions,overlaps}=require("../data/lodging.js");
const a={name:"Hotel A",start:"2026-12-30",end:"2027-01-02"};
const b={name:"Hotel B",start:"2027-01-02",end:"2027-01-05"};
test("use the previous night for departure and the current night after skiing",()=>{
  assert.deepEqual(legs([a,b],"2026-12-30"),{from:undefined,to:a});
  assert.deepEqual(legs([a,b],"2027-01-01"),{from:a,to:a});
  assert.deepEqual(legs([a,b],"2027-01-02"),{from:a,to:b});
  assert.deepEqual(legs([a,b],"2027-01-05"),{from:b,to:undefined});
});
test("same-day hotel changes work without booking two rooms for one night",()=>{
  assert.equal(overlaps(a,b),false);
  assert.equal(overlaps(a,{...b,start:"2027-01-01"}),true);
});
test("driving links send only route endpoints and prefer explicit coordinates",()=>{
  const from=place({...a,notes:"private",confirmed:true,pin:[42.9,140.7]});
  assert.equal(from,"42.9,140.7");
  const dest="Resort A&B 6 日本";
  const url=new URL(directions(from,dest));
  assert.equal(url.searchParams.get("destination"),"Resort A&B 6 日本");
  assert.equal(url.searchParams.get("origin"),from);
  assert.equal(url.searchParams.get("travelmode"),"driving");
  assert(!url.href.includes("private"));
});
const {results,searchUrl}=require("../data/stay-location.js");
test("no driving link from plain text, stale pins or invalid coordinates",()=>{
  for(const s of [a,{...a,pin:[39,141]},{...a,pin:[141,39],confirmed:true},{...a,confirmed:true,pin:[null,null]}]){
    assert.equal(place(s),null);
    assert.equal(directions(place(s),"Resort"),null);
    assert.equal(directions("Resort",place(s)),null);
  }
});
test("Japanese search candidates prefer the chosen area and never self-confirm",()=>{
  const feature=(name,state,code="JP",xy=[141,39])=>({properties:{name,state,countrycode:code},geometry:{type:"Point",coordinates:xy}});
  const rows=results({features:[
    feature("A","北海道"),feature("B","岩手県"),feature("C","岩手県","US"),
    feature("D","東京都","JP",[null,39]),feature("E","岩手県")
  ]},new Set(["岩手県"]));
  assert.deepEqual(rows.map(v=>v.name),["B","E","A"]);
  assert.deepEqual(rows[0].pin,[39,141]);
  assert.equal(place(rows[0]),null);
  assert.deepEqual(results({features:[]},new Set()),[]);
  assert.throws(()=>results({},new Set()));
  assert.equal(new URL(searchUrl("A&B 盛岡")).searchParams.get("q"),"A&B 盛岡");
});
