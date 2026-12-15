const {test}=require("node:test");
const assert=require("node:assert/strict");
const tripTimeline=require("../data/trip-timeline.js");
const dates=["2026-12-30","2026-12-31","2027-01-01","2027-01-02","2027-01-03"];
const plan=(day,at)=>tripTimeline(day,dates,Date.parse(at+"+09:00"));

test("upcoming trips use 09:00 JST including the final available hourly frame",()=>{
  assert.deepEqual(plan("2026-12-31","2026-12-30T20:30"),{mode:"tomorrow",stamp:"2026-12-31T09:00"});
  assert.deepEqual(plan("2027-01-02","2026-12-30T09:00"),{mode:"trip",stamp:"2027-01-02T09:00"});
  assert.deepEqual(plan("2027-01-02","2026-12-30T08:59"),{mode:"trip",stamp:null});
});
test("today uses the next whole hour after 09:00 without spilling into tomorrow",()=>{
  for (const [time,stamp] of [["08:30","09:00"],["09:00","10:00"],["14:55","15:00"],["23:01",null]]) {
    assert.deepEqual(plan("2026-12-31","2026-12-31T"+time),{mode:"today",stamp:stamp && "2026-12-31T"+stamp});
  }
  assert.deepEqual(plan("2027-01-01","2027-01-01T00:00"),{mode:"today",stamp:"2027-01-01T09:00"});
});
test("no visit, past visits and unavailable dates leave the weekly overview",()=>{
  for(const date of ["","2026-12-30","2027-02-10"]) {
    assert.deepEqual(plan(date,"2026-12-31T21:45"),{mode:"forecast",stamp:null});
  }
});
