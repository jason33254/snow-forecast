const {test}=require("node:test");
const assert=require("node:assert/strict");
const vm=require("node:vm");
const html=require("node:fs").readFileSync(require.resolve("../index.html"),"utf8");
const source=html.match(/function readPlans\(\) {[\s\S]*?\n    }/)[0];
function load(raw) {
  const db=new Map([["plans",raw]]);
  const localStorage={getItem:key=>db.get(key),setItem:(key,val)=>db.set(key,val)};
  const read=vm.runInNewContext("("+source+")",{localStorage,storageKey:"plans"});
  return {db,read};
}
test("malformed plans are backed up once and no longer block saving",()=>{
  for(const raw of ["{broken","null",'{"saved":42,"trips":[null]}']) {
    const {db,read}=load(raw);
    const next=read();
    assert.equal(JSON.stringify(next),'{"saved":[],"trips":[]}');
    assert.equal([...db.values()][1],raw);
    next.saved.push("appi");
    db.set("plans",JSON.stringify(next));
    assert.equal(read().saved[0],"appi");
    assert.equal(db.size,2);
  }
});
test("preserve healthy stays and favourites if a trip entry is damaged",()=>{
  const {read}=load('{"saved":["appi"],"trips":[null],"stays":[{"start":"2027-01-17","end":"2027-01-18"}]}');
  const plan=read();
  assert.equal(plan.saved[0],"appi");
  assert.equal(plan.stays.length,1);
  assert.equal(plan.trips.length,0);
});
