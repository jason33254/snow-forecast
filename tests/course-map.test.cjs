const test=require("node:test");
const assert=require("node:assert/strict");
const {select}=require("../data/course-map.js");
const {resorts,season,stats}=require("../data/course_maps.json");
const zh=id=>select(resorts[id],"zh",season);

test("the map audit covers every resort and uses explicit editions and scripts",()=>{
  assert.deepEqual(Object.keys(resorts).sort(),require("../snow_data.json").resorts.map(r=>r.id).sort());
  assert.equal(Object.values(resorts).filter(r=>r.maps?.length).length,stats.mapped);
  for(const entry of Object.values(resorts)){
    const urls=new Set();
    for(const m of entry.maps||[]){
      assert.ok(m.languages.length && m.languages.every(l=>["zh-Hant","zh-Hans","ja","en"].includes(l)));
      assert.ok(m.season===null || /^20\d\d-20\d\d$/.test(m.season));
      assert.ok(!urls.has(m.url));
      urls.add(m.url);
    }
    for(const u of [...urls,entry.sourcePage].filter(Boolean)){
      assert.match(u,/^https?:\/\//);
      assert.doesNotMatch(u,/["<>\n]|x-amz-|[?&](token|signature|key)=/i);
      assert.equal(new URL(u).username,"");
    }
  }
});
test("prefer Traditional and label Simplified explicitly even on a Traditional site",()=>{
  assert.equal(zh("tomamu").badge,"繁體中文");
  const map=zh("sapporo_kokusai");
  assert.match(map.primaryUrl,/\/tw\//);
  assert.equal(map.alternatives.length,3);
  assert.ok(map.alternatives.some(m=>m.url.includes("/cn/") && m.label.includes("简体中文")));
  const only=select({maps:[{languages:["zh-Hans"],url:"s"}]},"zh",season);
  assert.match(only.notice,/只有簡體中文/);
  assert.match(only.notice,/雪季未核實/);
  assert.equal(zh("niseko").badge,"English");
  assert.equal(select(resorts.niseko,"ja",season).badge,"日本語");
});
test("do not inherit language from URLs or present past editions as current",()=>{
  assert.equal(select({zh:{pdf:"a"}},"zh",season),null);
  assert.match(select({sourcePage:"a"},"zh",season).notice,/未核實/);
  const old={url:"old",languages:["zh-Hant"],season:"2020-2021"};
  const entry={sourcePage:"site",maps:[old]};
  assert.equal(select(entry,"zh",season).primaryUrl,"site");
  entry.maps.push({url:"now",languages:["ja"],season});
  const selected=select(entry,"zh",season);
  assert.equal(selected.primaryUrl,"now");
  assert.match(selected.alternatives[0].label,/舊版 2020-2021/);
});
