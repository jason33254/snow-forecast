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
      assert.ok(m.languages.length && m.languages.every(l=>["zh-Hant","zh-Hans","ja","en","zxx"].includes(l)));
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

test("Round 4 official links reject unrelated maps, covers and transient previews",()=>{
  assert.match(zh("hakuba_cortina").primaryUrl,/hakunori_gelande/);
  assert.equal(zh("hakuba_cortina").primaryUrl,zh("hakuba_norikura").primaryUrl);
  assert.equal(zh("oze_hinoemata").primaryUrl,resorts.oze_hinoemata.sourcePage);
  assert.equal(zh("oze_hinoemata").alternatives.length,0);
  assert.match(zh("katashina_kogen").primaryUrl,/jpeg$/);
  assert.equal(zh("hakuba_tsugaike").primaryUrl,resorts.hakuba_tsugaike.sourcePage);
  assert.match(zh("hakuba_tsugaike").alternatives[0].url,/course-map\.pdf$/);
  assert.match(zh("sahoro").primaryUrl,/course-info$/);
  assert.equal(zh("kagura").badge,"English");
  assert.equal(stats.dated,Object.values(resorts).filter(r=>r.maps?.some(m=>m.season)).length);
  assert.equal(stats.current,Object.values(resorts).filter(r=>r.maps?.some(m=>m.season===season)).length);
});

test("Takasu opens the graded Takasu and Dyna map instead of the empty status base",()=>{
  for(const lang of ["zh","en","ja"]){
    const map=select(resorts.takasu,lang,season);
    assert.equal(map.primaryUrl,"https://www.takasu.gr.jp/assets/img/gelande/map26-27.jpg");
    assert.equal(map.pageUrl,"https://www.takasu.gr.jp/gelande/");
    assert.equal(map.editions[0].preview,true);
    assert.match(map.editions[0].label,/日本語.*2026-2027/);
    assert.ok(map.editions.every(m=>!m.url.includes("course_base.jpg")));
  }
});

test("Past Zao editions and bilingual legends do not imply a translated or current map",()=>{
  assert.equal(zh("zao").badge,"日本語");
  assert.match(zh("zao").notice,/雪季未核實/);
  assert.equal(zh("zao").alternatives.length,2);
  for(const item of zh("zao").alternatives)assert.match(item.label,/舊版 2025-2026/);
  assert.equal(zh("nayoro_piyashiri").badge,"日本語 · 圖例 日本語 / English");
});

test("distinguish symbol maps and winter safety PDFs from labelled piste maps",()=>{
  for(const id of ["nakazato_snow_wood","otaru_tenguyama"]){
    for(const lang of ["ja","zh","en"])assert.equal(select(resorts[id],lang,season).primaryUrl,resorts[id].maps[0].url);
    assert.equal(zh(id).badge,"圖示及路線標記");
    assert.equal(zh(id).notice,"雪季未核實");
  }
  assert.equal(zh("asahidake").title,"冬季安全路線圖");
  assert.match(zh("asahidake").primaryUrl,/_en\.pdf#page=2$/);
  assert.match(select(resorts.asahidake,"ja",season).primaryUrl,/_jp\.pdf#page=2$/);
});
test("verified editions and resort-specific fallbacks",()=>{
  for(const id of ["shintokuyama","imakane_pirika","numajiri"])assert.match(zh(id).notice,/2026-2027/);
  for(const id of ["fus_snow","okutadami","namari_onsen"])assert.match(zh(id).notice,/雪季未核實/);
  assert.match(zh("kita_naganuma").primaryUrl,/ski-kitanaganuma\.com\/img\/gelande-guide/);
  assert.match(zh("manza_onsen").primaryUrl,/\/ski\/manza\//);
  assert.match(zh("sapporo_moiwa").primaryUrl,/#lift-status$/);
});

test("archived PDF editions remain accessible without being promoted as current",()=>{
  for(const [id,edition] of [["niseko_moiwa","2023-2024"],["hakuba_tsugaike","2024-2025"]]){
    for(const lang of ["zh","en","ja"]){
      const info=select(resorts[id],lang,season);
      assert.equal(info.primaryUrl,resorts[id].sourcePage);
      assert.ok(info.alternatives.some(a=>a.label.includes(edition)));
    }
  }
});

test("dated course brochures take priority over undated images",()=>{
  assert.match(zh("hodaigi").primaryUrl,/FIX26-27.*pdf#page=2$/);
  assert.match(zh("hodaigi").alternatives[0].label,/雪季未核實/);
  assert.match(zh("myoko_suginohara").primaryUrl,/26-27_myoko_map\.pdf$/);
  assert.match(zh("kawaba").primaryUrl,/gelande\/#course$/);
  assert.match(zh("tateshina_tokyu").notice,/雪季未核實/);
  assert.equal(zh("kuju_forest").badge,"圖示及路線標記");
  assert.equal(zh("takanbo").badge,"未核實");
});

test("preview offers labelled editions and only embeds secure raster artwork",()=>{
  const maps=["https://site.test/map.jpg?v=1","http://site.test/map.png","https://site.test/map.pdf#page=2","https://site.test/map.svg","https://site.test/view"].map(url=>({url,languages:["ja"],season:null}));
  const info=select({maps},"zh",season);
  assert.deepEqual(info.editions.map(m=>m.preview),[true,false,false,false,false]);
  assert.match(info.editions[0].label,/日本語.*雪季未核實/);
  assert.equal(zh("kawaba").editions[0].preview,false);
  assert.ok(zh("zao").editions.some(m=>m.label.includes("舊版")));
  assert.deepEqual(zh("takanbo").editions,[]);
});
