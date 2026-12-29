const test = require("node:test");
const assert = require("node:assert/strict");
const vm = require("node:vm");
const fs = require("node:fs");
const code = ["north-lifts","hakuba-lifts","goryu-lifts"].map(n=>fs.readFileSync("data/"+n+".js","utf8")).join("\n");
const {routes,api}=vm.runInNewContext(code+"\n({routes:northLiftRoutes,api:goryuLifts})",{
  wording:(zh,en)=>en, japanDate:(_,n)=>new Date(n+9*3600000).toISOString().slice(0,10)
});

test("Hokkaido and Iwate paths belong to one resort and have two distinct stations",()=>{
  const ways=new Set();
  assert.equal(Object.keys(routes).length,18);
  for(const [id,lines] of Object.entries(routes)){
    assert.equal(api.routesFor(id),lines);
    assert.doesNotMatch(api.official(id),/hakuba/);
    for(const route of lines){
      const [,way,points]=route;
      assert.ok(!ways.has(way));
      ways.add(way);
      assert.ok(points.length>=4 && points.length%2===0 && points.every(x=>Number.isInteger(x)&&x>=0&&x<=10000));
      assert.notDeepEqual(points.slice(0,2),points.slice(-2));
      assert.ok(api.displayName(route));
    }
  }
  assert.equal(ways.size,85);
});

test("reports respect resort, scope of use, cache age and boarding hours",()=>{
  const checked="2026-12-25T10:00:00+09:00",now=Date.parse(checked);
  const route=routes.appi[0], name=route[0];
  const area={id:"appi",updated:checked,rows:[[name,"運行中","遊覧運行"]],hours:{[name]:["10:00","14:00"]}};
  const read=(id="appi")=>api.reading({checked,areas:[area]},route,now,id);
  assert.equal(read("niseko").kind,"unknown");
  assert.equal(read().kind,"restricted");
  area.rows[0][2]="";
  assert.equal(read().kind,"running");
  area.asOfCheck=true;
  area.updated="2026-12-25T09:00:00+09:00";
  assert.equal(read().kind,"unknown");
  area.updated=checked;
  area.hours[name]=["08:00","10:00"];
  assert.equal(read().kind,"unknown");
});
