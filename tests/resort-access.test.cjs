const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const access = require("../data/resort-access.js");
const { readCoverage } = require("../data/trail-forecast.js");
const { resorts } = require("../snow_data.json");

test("MAP-001 map pins lie on their own terrain, routing never uses a fallback trail centre", () => {
  const grid = readCoverage(fs.readFileSync(require.resolve("../data/terrain/coverage.csv"), "utf8"));
  let moved = 0;
  for (const r of resorts) {
    const [lat, lon] = access.pin(r);
    const b = grid.get(r.id);
    if (!b) continue;
    const u = (lon+180)/360*2**b.z - b.x;
    const v = (1-Math.asinh(Math.tan(lat*Math.PI/180))/Math.PI)/2*2**b.z - b.y;
    assert.ok(u>=0 && u<=b.width && v>=0 && v<=b.width, r.id);
    if (!access.hasAreaPin(r.id)) continue;
    moved++;
    const query = new URL(access.search(r)).searchParams.get("query");
    assert.ok(query.includes(r.name_ja) && !query.includes(lat+",") && !query.includes(r.lat+","), r.id);
  }
  assert.equal(moved,6);
});
test("Hidaka uses the town's named place and street address, keeping the weather sample separate",()=>{
  const r=resorts.find(r=>r.id==="hidaka_kokusai");
  const original=[r.lat,r.lon];
  assert.deepEqual(access.pin(r), [42.870501,142.44653]);
  assert.match(access.destination(r), /日高国際スキー場 北海道沙流郡日高町富岡444-1/);
  assert.deepEqual([r.lat,r.lon],original);
});
