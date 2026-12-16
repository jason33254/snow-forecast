const test = require("node:test");
const assert = require("node:assert/strict");
const { lookup, match } = require("../data/trip-transport.js");
const { directions } = require("../data/lodging.js");
const resorts = require("../snow_data.json").resorts;
const date = "2027-01-17";
test("all resorts accept both Maps modes, with 19 reference timetables", () => {
  let count = 0;
  for (const r of resorts) {
    const dest = [r.name_ja, r.pref_ja, "日本"].join(" ");
    for (const mode of ["driving", "transit"]) {
      const url = new URL(directions("39,141", dest, mode));
      assert.equal(url.searchParams.get("destination"), dest);
      assert.equal(url.searchParams.get("travelmode"), mode);
    }
    const service = lookup(r.id, r.name_ja, date);
    if (!service) continue;
    count++;
    for (const runs of service[4]) {
      assert.ok(runs.length);
      runs.forEach(([a, b], i) => {
        assert.match(a, /^\d\d:\d\d$/);
        assert.ok(a < b);
        if (i) assert.ok(a >= runs[i - 1][0]);
      });
    }
  }
  assert.equal(count, 19);
});
test("Appi uses scheduled times with inclusive limits and no margins", () => {
  const runs = lookup("appi", "", date)[4];
  for (const start of ["08:00", "09:06", "09:20"]) {
    const { go, ret } = match(runs, start, "16:06");
    assert.deepEqual(go.slice(0, 2), ["07:40", "09:06"]);
    assert.equal(ret[0], "16:06");
  }
});
test("Cortina next service stops after the last return", () => {
  const runs = lookup("hakuba_cortina", "", date)[4];
  assert.equal(match(runs, "09:00", "16:00").ret[0], "16:30");
  assert.equal(match(runs, "09:00", "16:00", "", "16:30").ret[0], "17:10");
  assert.equal(match(runs, "09:00", "16:00", "", "17:10").ret, undefined);
});
test("Niseko seasonal service and estimated free shuttle stay separate", () => {
  const last = (d) => lookup("niseko_annupuri", "", d)[4][1].at(-1)[0];
  assert.equal(last("2027-03-22"), "20:04");
  assert.equal(last("2027-03-23"), "16:34");
  assert.equal(lookup("niseko_hanazono", "", date, 1, true)[8], true);
});
test("Echigo Kogen uses the orange line arrival and east exit", () => {
  const { go } = match(lookup("yuzawa_kogen", "", date)[4], "09:00", "16:00");
  assert.deepEqual(go, ["08:50", "08:53", "橙線 ORANGE", "東口 5 號站"]);
});
