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
  assert.equal(paths.size, 44);
});

test("use geographic scope, not the resort currently ranked first", () => {
  const mixed = prefs => scope(prefs, resorts.filter(r => prefs.includes(r.pref)));
  assert.equal(scope(["Hokkaido"], resorts).peak, "Yotei");
  assert.equal(scope(["shiga"], []).peak, "Yokote");
  assert.equal(scope(["Shiga"], []).peak, "Ibuki");
  assert.equal(scope(["Aichi"], []).peak, "Chausu");
  assert.equal(mixed(["Aichi"]).peak, "Chausu");
  assert.equal(mixed(["Akita","Iwate"]).peak, "Iwate");
  assert.equal(mixed(["Niigata","Nagano"]).peak, "Ontake");
  assert.deepEqual(mixed(["Hokkaido","Nagano"]), {peak:"Fuji",national:true});
  assert.deepEqual(mixed(["Yamanashi"]), {peak:"Fuji",national:false});
});

test("summit labels translate and follow the selected elevation unit", () => {
  assert.equal(caption("Yotei", "en", true), "Mt. Yotei · 6,227 ft");
  assert.equal(caption("Shirouma", "zh"), "白馬三山 · 白馬岳 · 2,932 m");
  assert.equal(caption("Iwate", "ja"), "岩手山 · 2,038 m");
  assert.equal(caption("Chausu", "en"), "Mt. Chausu · 1,415 m");
  assert.equal(caption("Chausu", "ja"), "茶臼山 · 1,415 m");
  assert.equal(caption("Chausu", "zh"), "茶臼山 · 1,415 m");
});

test("single-day exports omit the redundant date and format wind dates consistently", () => {
  const vm = require("node:vm");
  const source = require("node:fs").readFileSync(require.resolve("../data/poster-peaks.js"),"utf8");
  const labels=[];
  const ctx={fillText:s=>labels.push(s)};
  const canvas={getContext:()=>new Proxy(ctx,{get:(target,name)=>target[name]||(()=>{})}),toBlob:()=>{}};
  const env={
    document:{createElement:()=>canvas}, getComputedStyle:()=>({getPropertyValue:()=>"white"}),
    Path2D:class {}, state:{lang:"en",posterMode:"day",allDates:["2026-12-19"]},
    getPosterData:()=>({scope:{peak:"Yotei"},rows:[{r:{all_wind_kmh:[60]},amount:1,peak:"2026-12-19",wind:0,windLabel:"12/19 · Regional gust 118 km/h"}]}),
    getResortTitle:()=>"Resort",getPrefName:()=>"Hokkaido",fmtWind:()=>"60 km/h",t:()=>"Source"
  };
  vm.runInNewContext(source,env);
  for(const mode of ["day","night","7day"]){
    labels.length=0;
    env.state.posterMode=mode;
    env.downloadRanking();
    const note=labels.find(s=>s?.startsWith("Hokkaido"));
    assert.equal(note.includes("12/19"),mode==="7day");
    assert.deepEqual(labels.filter(v=>v?.includes("⚠")),["⚠ 12/19 · Regional gust 118 km/h"]);
    assert.ok(!note.includes("12-19"));
  }
});
