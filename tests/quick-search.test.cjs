const {test} = require("node:test");
const assert = require("node:assert/strict");
const {readFileSync} = require("node:fs");
const {runInNewContext} = require("node:vm");

const html = readFileSync(require.resolve("../index.html"), "utf8");
const search = html.slice(html.indexOf("function renderQuickSearch()"), html.indexOf("function exportTripCalendar"));

test("larger searches build results in order, with no leftovers on a new query", () => {
  const resorts = Array.from({length: 27}, (_,i) => "resort " + i);
  const rows = [];
  const quickSearch = {value:"resort"};
  const box = {
    replaceChildren(){ rows.length=0; },
    append(more){ this.more=more; }
  };
  const document = {
    getElementById:()=>box,
    createElement:()=>({before:(...batch)=>rows.push(...batch),remove:()=>{box.more=null;}})
  };
  const render = runInNewContext(search+"\nrenderQuickSearch", {
    document, quickSearch, state:{resorts}, matchesResort:(r,q)=>r.includes(q),
    resortLine:r=>r, wording:(_,en)=>en
  });
  render();
  assert.deepEqual(rows,resorts.slice(0,12));
  box.more.onclick();
  assert.deepEqual(rows,resorts.slice(0,24));
  box.more.onclick();
  assert.deepEqual(rows,resorts);
  assert.equal(box.more,null);
  quickSearch.value="resort 26";
  render();
  assert.deepEqual(rows,["resort 26"]);
  quickSearch.value="";
  render();
  assert.equal(box.hidden,true);
  assert.deepEqual(rows,[]);
});

test("all resort names, mixed scripts, spelling and punctuation in quick search",()=>{
  const names=html.slice(html.indexOf("const PREF_NAMES_ZH ="),html.indexOf("};",html.indexOf("const RESORT_NAMES_ZH ="))+2);
  const logic=html.slice(html.indexOf("const resortSearchAliases"),html.indexOf("// The central shortcut"));
  const {matchesResort,RESORT_NAMES_ZH}=runInNewContext(names+"\n"+logic+"\n({matchesResort,RESORT_NAMES_ZH})");
  const {resorts}=require("../snow_data.json");
  for(const r of resorts)for(const q of [r.name_en,r.name_ja,RESORT_NAMES_ZH[r.id]])
    assert.ok(q&&matchesResort(r,q),r.id+" / "+q);
  for(const [id,query] of [["hakuba_goryu","白馬 五龍"],["hakuba_goryu","ＧＯＲＹＵ"],["hakuba47","hakuba 47"],
    ["appi","Iwate 安比"],["niseko_hanazono","二世古 花園"],["niseko_hanazono","にせこ hanazono"],
    ["hakuba_happo","HappoOne"],["hakuba_cortina","白馬 Cortina"]])
    assert.ok(matchesResort(resorts.find(r=>r.id===id),query),query);
  assert.ok(!resorts.some(r=>matchesResort(r,"---")));
});
