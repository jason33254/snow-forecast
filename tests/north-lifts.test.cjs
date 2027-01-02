const test = require("node:test");
const assert = require("node:assert/strict");
const vm = require("node:vm");
const fs = require("node:fs");
const code = ["lift-hours","north-lifts","hakuba-lifts","goryu-lifts"].map(n=>fs.readFileSync("data/"+n+".js","utf8")).join("\n");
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

test("Shizukuishi ropeway separates last uphill and downhill, including old reports",()=>{
  const id="shizukuishi",name="ロープウェー";
  const route=routes[id].find(r=>r[0]===name);
  const area={id,rows:[[name,"運行中",""]],hours:{[name]:["08:30","16:00"]},asOfCheck:true};
  function read(t,day="2026-12-31"){
    const checked=area.updated=day+"T"+t+":00+09:00";
    return api.reading({checked,areas:[area]},route,Date.parse(checked),id);
  }
  assert.equal(read("15:29","2027-04-20").kind,"unknown");
  for(const legacy of [true,false]){
    if(!legacy)area.lastBoarding={[name]:["15:30","16:00"]};
    assert.equal(read("15:29").kind,"running");
    assert.equal(read("15:30").kind,"restricted");
    assert.equal(read("15:30").reason,"lastUp");
    assert.equal(read("15:40").reason,"afterUp");
    assert.deepEqual([...read("15:40").boarding],["15:30","16:00"]);
    assert.equal(read("16:00").kind,"unknown");
  }
  area.lastBoarding[name]=null;
  assert.equal(read("14:30").kind,"unknown");
  area.lastBoarding[name]=["14:30","15:30"];
  assert.equal(read("14:45").reason,"afterUp");
  area.hours[name][1]="15:00";
  assert.deepEqual([...read("14:45").boarding],["14:30","15:00"]);
  assert.equal(read("15:00").reason,"outside");
  area.rows[0][1]="運休";
  assert.equal(read("14:45").kind,"stopped");
});

test("unnamed Iwate chairs get display units from the terrain and no invented report key",()=>{
  let unit="m";
  const lifts=vm.runInNewContext(code+"\ngoryuLifts",{
    wording:(zh,en)=>en,fmtElev:n=>unit==="ft"?Math.round(n*3.28084)+" ft":n+" m"
  });
  let total=0;
  for(const id of ["yuda_ski","hiraniwa","matsurube","tayama"]){
    for(const route of lifts.routesFor(id)){
      const way=route[1];
      unit="m";
      assert.match(lifts.displayName(route,[260.9,453.8]),/261 m – 454 m/);
      unit="ft";
      assert.match(lifts.displayName(route,[260.9,453.8]),/856 ft – 1490 ft/);
      assert.equal(route[1],way);
      assert.equal(lifts.reading(null,route,Date.now(),id).kind,"mapped");
      total++;
    }
  }
  assert.equal(total,8);
});
