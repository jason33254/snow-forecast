const test = require("node:test");
const assert = require("node:assert/strict");
const { scope, caption, layers } = require("../data/poster-peaks.js");
const { groups } = require("../data/trip-areas.js");
const { resorts } = require("../snow_data.json");

test("every prefecture, trip area and region has an explicit skyline, even with no open resorts", () => {
  const keys = new Set(["Central", ...groups.map(g => g.key), ...resorts.flatMap(r => [r.pref, r.region])]);
  const paths = new Set();
  for (const key of keys) {
    const { peak, national } = scope([key], []);
    assert.equal(national, false, key);
    for (const lang of ["zh", "ja", "en"]) {
      assert.match(caption(peak, lang, false), /^(?!.*undefined).+ · [\d,]+ m$/);
    }
    const shape = layers(peak);
    for (const [d] of shape) {
      assert.match(d, /^M/);
      assert.doesNotMatch(d, /undefined|NaN|Infinity/);
    }
    paths.add(shape[0][0]);
  }
  assert.equal(paths.size, 43);
});

test("use geographic scope, not the resort currently ranked first", () => {
  const mixed = prefs => scope(prefs, resorts.filter(r => prefs.includes(r.pref)));
  assert.equal(scope(["Hokkaido"], resorts).peak, "Yotei");
  assert.equal(scope(["shiga"], []).peak, "Yokote");
  assert.equal(scope(["Shiga"], []).peak, "Ibuki");
  assert.equal(mixed(["Akita","Iwate"]).peak, "Iwate");
  assert.equal(mixed(["Niigata","Nagano"]).peak, "Ontake");
  assert.deepEqual(mixed(["Hokkaido","Nagano"]), {peak:"Fuji",national:true});
  assert.deepEqual(mixed(["Yamanashi"]), {peak:"Fuji",national:false});
});

test("summit labels translate and follow the selected elevation unit", () => {
  assert.equal(caption("Yotei", "en", true), "Mt. Yotei · 6,227 ft");
  assert.equal(caption("Shirouma", "zh"), "白馬三山 · 白馬岳 · 2,932 m");
  assert.equal(caption("Iwate", "ja"), "岩手山 · 2,038 m");
});
