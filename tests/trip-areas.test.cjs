const {test}=require("node:test");
const assert=require("node:assert/strict");
const areas=require("../data/trip-areas.js");
const {resorts}=require("../snow_data.json");
const pool=keys=>resorts.filter(r=>areas.includes(keys,r));

test("all named areas contain existing resorts in their parent prefecture",()=>{
  assert.equal(new Set(areas.groups.map(a=>a.key)).size,areas.groups.length);
  for(const g of areas.groups){
    assert.deepEqual(pool([g.key]).map(r=>r.id).sort(),[...g.ids].sort(),g.key);
    assert.ok(pool([g.key]).every(r=>r.pref===g.pref));
  }
});
test("Hakuba and Niigata form one pool without other Nagano resorts or duplicates",()=>{
  assert.equal(pool(["hakuba"]).length,10);
  assert.ok(pool(["hakuba"]).some(r=>r.id==="jiigatake"));
  const both=pool(["hakuba","Niigata","myoko"]);
  assert.equal(both.length,10+pool(["Niigata"]).length);
  assert.ok(both.some(r=>r.id==="akakura_onsen"));
  assert.ok(!both.some(r=>r.id==="nozawa"));
  assert.deepEqual(pool(["Nagano","hakuba"]),pool(["Nagano"]));
});
test("calendar ranges include both endpoints across months, leap days and year boundaries",()=>{
  assert.deepEqual(areas.range("2028-03-01","2028-02-28"),["2028-02-28","2028-02-29","2028-03-01"]);
  assert.deepEqual(areas.range("2026-12-31","2027-01-01"),["2026-12-31","2027-01-01"]);
  assert.deepEqual(areas.range("2026-12-31","2026-12-31"),["2026-12-31"]);
});

test("Chausuyama is in Aichi and remains available in cross-border Nagano trips",()=>{
  const area=pool(["Aichi"]);
  const ski=area.find(r=>r.id==="chausuyama");
  assert.equal(ski.pref_ja,"愛知県");
  assert.equal(ski.region,"Kanto / Chubu");
  assert.ok(pool(["Nagano"]).includes(ski));
  assert.ok(!pool(["hakuba"]).includes(ski));
  assert.equal(pool(["Aichi","Nagano"]).filter(r=>r.id===ski.id).length,1);
});
