const test=require("node:test");
const assert=require("node:assert/strict");
const vm=require("node:vm");
const fs=require("node:fs");
const api=vm.runInNewContext(["hakuba-lifts","goryu-lifts"].map(name=>
  fs.readFileSync("data/"+name+".js","utf8")).join("\n")+"\ngoryuLifts",{
  wording:(_,en)=>en,japanDate:(_,n)=>new Date(n+9*3600000).toISOString().slice(0,10)
});
const counts={hakuba_happo:21,hakuba_iwatake:9,hakuba47:5,hakuba_tsugaike:14,
  hakuba_norikura:9,hakuba_cortina:6,hakuba_sanosaka:4,jiigatake:4,kashimayari:5};
test("Hakuba routes fit their terrain and carry unique selection IDs",()=>{
  const ways=new Set();
  for(const [id,count] of Object.entries(counts)){
    const lines=api.routesFor(id);
    assert.equal(lines.length,count);
    assert.equal(new Set(lines.map(api.displayName)).size,count);
    for(const [,way,xy,,kind] of lines){
      assert.ok(!ways.has(way));ways.add(way);
      assert.ok(xy.length>=4&&xy.length%2===0&&xy.every(n=>Number.isInteger(n)&&n>=0&&n<=10000));
      assert.ok(["chair_lift","gondola"].includes(kind));
    }
  }
  assert.equal(ways.size,77);
  assert.equal(api.routesFor("appi"),undefined);
});
test("Eve changes sections at Shirakaba and each section has its own report",()=>{
  const [a,b]=api.routesFor("hakuba_tsugaike");
  assert.deepEqual(a[2].slice(-2),b[2].slice(0,2));
  assert.notEqual(a[0],b[0]);
});
test("nearby resort names cannot cross-match, stale announcements expire",()=>{
  const checked="2026-12-25T13:00:00+09:00",now=Date.parse(checked);
  const [line]=api.routesFor("hakuba_norikura");
  const report={checked,areas:[{id:"toomi",rows:[[line[0],"運行中",""]],updated:checked}]};
  const read=()=>api.reading(report,line,now,"hakuba_norikura").kind;
  assert.equal(read(),"unknown");
  report.areas.push({id:"hakuba_norikura",updated:checked,rows:[[line[0],"営業時間外",""]]});
  assert.equal(read(),"stopped");
  report.areas[1].updated="2026-12-25T07:00:00+09:00";
  assert.equal(read(),"unknown");
});
