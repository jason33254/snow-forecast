const test=require("node:test");
const assert=require("node:assert/strict");
const {dates,closest,interval}=require("../data/timeline.js");

const times=Array.from({length:72},(_,i)=>new Date(Date.UTC(2026,11,30,17+i)).toISOString().slice(0,16));
test("72 hours use actual calendar days including partial days over New Year",()=>{
  assert.deepEqual(dates(times),["2026-12-30","2026-12-31","2027-01-01","2027-01-02"]);
  assert.deepEqual(interval(times,0),[0,6]);
  assert.deepEqual(interval(times,7),[7,30]);
  assert.deepEqual(interval(times,71),[55,71]);
});
test("hour selection preserves a clock hour or clamps within the requested day",()=>{
  assert.equal(closest(times,"2026-12-30"),0);
  assert.equal(closest(times,"2026-12-31"),16);
  assert.equal(closest(times,"2027-01-02",21),71);
  assert.equal(closest(times,"2027-01-03"),-1);
});
