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
