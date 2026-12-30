const test = require("node:test");
const assert = require("node:assert/strict");
const vm = require("node:vm");
const fs = require("node:fs");
const terrain = require("../data/terrain/routes.json");
const catalog = require("../data/terrain/lifts.json");
const code = ["north-lifts","hakuba-lifts","goryu-lifts","lift-hours"]
  .map(name=>fs.readFileSync("data/"+name+".js","utf8")).join("\n");
const {api,hours,bindings}=vm.runInNewContext(code+"\n({api:goryuLifts,hours:liftHours,bindings:northLiftBindings})",{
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
    if(bindings[id])assert.match(api.official(id),/^https:\/\//);
    else assert.equal(api.official(id),"");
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

test("seven Hokkaido boards bind only reviewed ways, regardless of display language",()=>{
  const checked="2027-02-21T10:00:00+09:00", now=Date.parse(checked);
  let total=0;
  for(const [id,names] of Object.entries(bindings)){
    const rows=Object.values(names).map(n=>[n,"運行中",""]);
    const area={id,updated:checked,rows,hours:Object.fromEntries(rows.map(([name])=>[name,["09:00","15:00"]]))};
    assert.equal(new Set(rows.map(r=>r[0])).size,rows.length);
    let matched=0;
    for(const [,way] of catalog[id]){
      const info=api.reading({checked,areas:[area]},["different label",way],now,id);
      if(!names[way]){
        assert.equal(info.kind,"mapped");
        continue;
      }
      assert.equal(info.kind,"running",id+" "+way);
      assert.equal(info.name,names[way]);
      matched++;
    }
    assert.equal(matched,rows.length);
    total+=matched;
  }
  assert.equal(Object.keys(bindings).length,7);
  assert.equal(total,59);
});

test("no animation for plans, weather holds, conflicting reports or overnight open icons",()=>{
  const checked="2027-01-20T09:00:00+09:00",now=Date.parse(checked);
  const way="way/207179786", area={id:"rusutsu",updated:checked,rows:[["イゾラゴンドラ","運行予定",""]]};
  const read=()=>api.reading({checked,areas:[area]},["Isola",way],now,area.id);
  for(const raw of ["運行予定","天候調査中","天候調査中/一時運休中"]){
    area.rows[0][1]=raw;
    assert.equal(read().kind,"waiting");
  }
  area.rows.push(["イゾラゴンドラ","運行中",""]);
  assert.equal(read().kind,"unknown");
  const midnight="2027-01-21T00:01:00+09:00";
  const prince={id:"furano",asOfCheck:true,updated:midnight,rows:[["富良野ロープウェー","運行中",""]]};
  const checkIcon=()=>api.reading({checked:midnight,areas:[prince]},["","way/475431614"],Date.parse(midnight),"furano");
  assert.equal(checkIcon().kind,"unknown");
  prince.hours={"富良野ロープウェー":["08:30","15:20"]};
  assert.equal(checkIcon().kind,"unknown");
});

test("Iwate whole-resort summaries never become lift status and expire at JST midnight",()=>{
  const checked="2027-01-20T23:56:00+09:00",now=Date.parse(checked);
  const area={id:"geto",updated:checked,summary:"全リフト可",rows:[]};
  const report={checked,areas:[area]};
  assert.equal(api.areaReading(report,"geto",now).summary,"全リフト可");
  assert.equal(api.areaReading(report,"namari_onsen",now),null);
  assert.equal(api.areaReading(report,"geto",now+5*60000).expired,true);
  for(const line of api.routesFor("geto")){
    area.rows=[[line[0],"運行中",""]];
    assert.equal(api.reading(report,line,now,"geto").kind,"mapped");
  }
  area.summary="不明";
  assert.equal(api.areaReading(report,"geto",now),null);
});

test("Amihari retains named reports and never applies a fallback to a chair",()=>{
  const id="amihari_onsen",checked="2027-01-18T10:04:00+09:00",now=Date.parse(checked);
  const line=api.routesFor(id)[0],area={id,updated:checked,rows:[[line[0],"運行中",""]]};
  const report={checked,areas:[area]};
  assert.equal(api.reading(report,line,now,id).kind,"running");
  assert.equal(api.areaReading(report,id,now),null);
  report.areas=[{id,updated:checked,summary:"一部リフト可",rows:[]}];
  assert.equal(api.areaReading(report,id,now).summary,"一部リフト可");
  assert.equal(api.reading(report,line,now,id).kind,"mapped");
  assert.match(api.official(id),/qkamura/);
});

test("Akita Hachimantai's one lift belongs only in the chairlift filter",()=>{
  const rows=catalog.akita_hachimantai.map(route=>({route}));
  assert.equal(rows.length,1);
  assert.equal(rows[0].route[1],"way/438255238");
  assert.equal(api.displayName(rows[0].route),"Romance Pair");
  assert.equal(api.filtered(rows,"chair").length,1);
  assert.equal(api.filtered(rows,"gondola").length,0);
});

test("Kunimidaira's revised opening is planning only, with no reused abandoned ways",()=>{
  const id="kunimidaira";
  assert.equal(hours.schedule(id,"2026-12-30").length,0);
  assert.deepEqual([...hours.schedule(id,"2026-12-31")].map(row=>row.name),["第1ペアリフト","第2リフト"]);
  assert.equal(hours.schedule(id,"2027-03-22").length,2);
  assert.equal(hours.schedule(id,"2027-03-23").length,0);
  assert.equal(catalog[id],undefined);
  assert.equal(api.routesFor(id),undefined);
});

test("Hanazono mid-station is an interior Symphony vertex and the beginner exit",()=>{
  const id="niseko_hanazono",route=api.routesFor(id).find(r=>r[1]==="way/1109178099");
  assert.equal(hours.targets[id].green,route[0]);
  const mid=route[6].mid;
  const i=route[2].findIndex((v,i,list)=>!(i%2)&&v===mid[0]&&list[i+1]===mid[1]);
  assert.ok(i>0&&i<route[2].length-2);
  // OSM station node 10148686683 projected with the same XYZ coverage as the way.
  const grid=fs.readFileSync("data/terrain/coverage.csv","utf8").split("\n").find(row=>row.startsWith(id+","));
  const [,z,x,y,w]=grid.split(",").map(Number);
  const [lon,lat]=[140.6896627,42.890386];
  const a=(lon+180)/360*2**z,b=(1-Math.asinh(Math.tan(lat*Math.PI/180))/Math.PI)/2*2**z;
  assert.deepEqual([...mid],[Math.round((a-x)*10000/w),Math.round((b-y)*10000/w)]);
});
