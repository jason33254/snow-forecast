const test = require("node:test");
const assert = require("node:assert/strict");
const vm = require("node:vm");
const fs = require("node:fs");
const terrain = require("../data/terrain/routes.json");
const catalog = require("../data/terrain/lifts.json");
const code = ["north-lifts","hakuba-lifts","goryu-lifts","lift-hours"]
  .map(name=>fs.readFileSync("data/"+name+".js","utf8")).join("\n");
const {api,hours}=vm.runInNewContext(code+"\n({api:goryuLifts,hours:liftHours})",{
  wording:(zh,en)=>en, japanDate:(_,n)=>new Date(n+9*3600000).toISOString().slice(0,10)
});

test("lift catalog fills unmapped resorts without overwriting live bindings or crossing terrain edges",()=>{
  const missing=[], ways=new Set();
  let count=0;
  for(const id of Object.keys(terrain)){
    const routes=api.routesFor(id);
    if(routes){
      assert.ok(!catalog[id],id);
      count+=routes.length;
      for(const route of routes)ways.add(route[1].split("#")[0]);
    }else if(!catalog[id])missing.push(id);
  }
  assert.equal(count,174);
  assert.deepEqual(missing.sort(),["kunimidaira","otoifuji","usujiri","yunodai"]);
  assert.equal(Object.keys(catalog).length,310);
  assert.deepEqual(catalog.kijima_snow_park.map(row=>row[1]).sort(),["way/955280980","way/955280981"]);
  for(const [id,rows] of Object.entries(catalog)){
    assert.ok(terrain[id]&&rows.length,id);
    assert.equal(api.official(id),"");
    const lines=rows.map(route=>({route}));
    const groups=["gondola","chair","surface"].flatMap(type=>api.filtered(lines,type));
    assert.equal(new Set(groups).size,rows.length);
    for(const route of rows){
      const [name,way,xy,en]=route;
      assert.ok(!ways.has(way),id+" "+way);
      ways.add(way);
      assert.match(way,/^way\/\d+$/);
      assert.ok(xy.length>=4 && xy.length%2===0 && xy.every(x=>Number.isInteger(x)&&x>=0&&x<=10000),id);
      assert.notDeepEqual(xy.slice(0,2),xy.slice(-2));
      assert.equal(api.displayName(route),en||name||"Unnamed lift");
      count++;
    }
  }
  assert.equal(count,1475);
});

test("Sahoro uses the operator names, with separate tow and chair 6 and per-lift freshness",()=>{
  const routes=api.routesFor("sahoro");
  assert.deepEqual(routes.map(r=>r[0]),hours.sahoro);
  const lines=routes.map(route=>({route}));
  assert.equal(api.filtered(lines,"surface")[0].route[0],"第6リフト");
  assert.equal(api.filtered(lines,"chair").length,6);
  assert.equal(api.filtered(lines,"gondola")[0].route[0],"サホロゴンドラ");
  const checked="2027-02-21T10:00:00+09:00";
  const area={id:"sahoro",updated:checked,asOfCheck:true,timestamps:{
    "第6リフト":"2027-02-20T12:00:00+09:00","第6ペアリフト":checked
  },rows:routes.map(([name])=>[name,"運行中",""])};
  const read=i=>api.reading({checked,areas:[area]},routes[i],Date.parse(checked),"sahoro");
  assert.equal(read(4).expired,true);
  assert.equal(read(4).expiredAt,area.timestamps["第6リフト"]);
  assert.equal(read(4).raw,"");
  assert.equal(read(5).kind,"running");
  assert.equal(read(0).kind,"unknown");
  area.updated="2027-02-21T09:12:00+09:00";
  assert.equal(read(5).kind,"unknown");
});
