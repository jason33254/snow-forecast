const test=require("node:test");
const assert=require("node:assert/strict");
const fs=require("node:fs");
const vm=require("node:vm");
const html=fs.readFileSync("index.html","utf8");
const helpers=html.slice(html.indexOf("    function readOpeningReport"),html.indexOf("    const REGIONS ="))+
  html.slice(html.indexOf("    const openingPollMs"),html.indexOf("    function renderControls()",html.indexOf("    const openingPollMs")));
test("visible tab refreshes, retains valid reports on failure and expires on resume",async()=>{
  let now=Date.UTC(2027,0,1), calls=0, interval, fail=false;
  const state={requestedOpenOnly:true,allResorts:[{id:"a"},{id:"b"},{id:"iwappara"}]};
  const document={hidden:false};
  let updates=0;
  const ctx={state,document,planner:{open:false},busReminders:{refresh(){updates++}},Date:class extends Date{static now(){return now}},
    setInterval(fn,ms){assert.equal(ms,900000);interval=fn},clearInterval(){},
    setTimeout(){},clearTimeout(){},AbortController,console:{warn(){}},
    renderAll(){},renderOpeningFilter(){},setOpeningFilter(x){assert.equal(x,true)},
    fetch:async()=>{calls++;return {ok:!fail,json:async()=>({as_of:new Date(now).toISOString(),resort_ids:calls===1?["a"]:["b","iwappara"]})}}};
  vm.runInNewContext(helpers,ctx);
  const tick=async()=>{interval();await new Promise(setImmediate)};
  await ctx.loadOpeningStatus();
  assert.equal(state.openResorts[0].id,"a");
  now+=900000;document.hidden=true;await tick();assert.equal(calls,1);
  document.hidden=false;await tick();assert.equal(state.openResorts[0].id,"b");
  await tick();assert.equal(calls,2);assert.equal(updates,1);
  fail=true;now+=900000;await tick();assert.equal(state.openResorts.length,2);
  now+=86400000;await tick();assert.equal(state.openResorts.length,0);assert.ok(state.openingExpired);assert.equal(updates,2);
  fail=false;await tick();assert.equal(state.openingExpired,false);assert.equal(updates,3);
});

test("missing reports cannot replace current conditions, but actual closures can",()=>{
  const state={allResorts:[{id:"a"},{id:"b"}],openingTime:null,openIds:new Set()};
  const ctx={state,setTimeout(){},clearTimeout(){}};
  vm.runInNewContext(helpers,ctx);
  const stamp=ms=>new Date(Date.now()-ms).toISOString();
  const empty={as_of:stamp(1000),resort_ids:[],statuses:{},sources:{}};
  for(const report of [empty,{...empty,statuses:{a:"---"}},{...empty,statuses:{other:"closed"}},
      {...empty,statuses:{a:"partial"}},{...empty,resort_ids:["a"],statuses:{a:"closed"}}]){
    ctx.applyOpeningSnapshot(report);
    assert.equal(state.openingTime,null);
  }
  const current={as_of:stamp(5000),resort_ids:["b"],statuses:{a:"closed",b:"partial"},sources:{b:["/b"]}};
  ctx.applyOpeningSnapshot(current);
  ctx.applyOpeningSnapshot(empty);
  assert.equal(state.openingTime,Date.parse(current.as_of));
  assert.deepEqual([...state.openIds],["b"]);
  assert.equal(state.statuses.b,"partial");
  assert.equal(state.openingSources,current.sources);
  ctx.applyOpeningSnapshot({...empty,statuses:{a:"closed",b:"suspended"}});
  assert.equal(state.openingTime,Date.parse(empty.as_of));
  assert.equal(state.openIds.size,0);
});

test("outage shows every resort until recovery and preserves an explicit all selection",()=>{
  const ctx={setTimeout(){},clearTimeout(){}};
  const filter=html.slice(html.indexOf("      requestedOpenOnly: true,"),html.indexOf("      allResorts: RAW_ROWS.map"));
  vm.runInNewContext(helpers+'\nvar state={'+filter+'allResorts:[{id:"a"},{id:"b"}]};',ctx);
  const {state}=ctx;
  const empty={as_of:new Date(Date.now()-5000).toISOString(),resort_ids:[],statuses:{}};
  ctx.applyOpeningSnapshot(empty);
  assert.equal(state.openOnly,false);
  assert.equal(state.resorts,state.allResorts);
  const current={...empty,resort_ids:["a"],statuses:{a:"partial",b:"closed"}};
  ctx.applyOpeningSnapshot(current);
  assert.equal(state.openOnly,true);
  assert.deepEqual(Array.from(state.resorts,r=>r.id),["a"]);
  state.openingTime=Date.now()-86400000;
  ctx.setOpeningFilter=value=>{state.requestedOpenOnly=value;};
  ctx.expireOpeningStatus();
  assert.equal(state.openOnly,false);
  assert.equal(state.resorts,state.allResorts);
  assert.equal(state.requestedOpenOnly,true);
  state.requestedOpenOnly=false;
  ctx.applyOpeningSnapshot(current);
  assert.equal(state.openOnly,false);
  assert.equal(state.resorts,state.allResorts);
  assert.equal(state.openResorts.length,1);
});

test("sparse updates keep individual reports without emptying the default view",()=>{
  const ctx={setTimeout(){},clearTimeout(){}};
  const filter=html.slice(html.indexOf("      requestedOpenOnly: true,"),html.indexOf("      allResorts: RAW_ROWS.map"));
  vm.runInNewContext(helpers+'\nvar state={'+filter+'allResorts:[]};',ctx);
  const {state}=ctx;
  const all=Array.from({length:343},(_,id)=>({id:String(id)}));
  state.allResorts=all;
  const now=Date.now()-60000;
  const snap=(i,n,status)=>({
    as_of:new Date(now+1000*i).toISOString(),
    statuses:Object.fromEntries(all.slice(0,n).map(r=>[r.id,status])),
    resort_ids:status==="open"?all.slice(0,n).map(r=>r.id):[]
  });
  const national=snap(1,275,"open"), single=snap(2,1,"closed");
  ctx.applyOpeningSnapshot({...national,partial_report:single});
  assert.equal(state.openingTime,now+2000);
  assert.equal(state.statuses["0"],"closed");
  assert.equal(state.statuses["1"],undefined);
  assert.equal(state.resorts.length,343);
  assert.equal(state.openingLimited,true);
  ctx.applyOpeningSnapshot(snap(3,112,"open")); // still under half of 275
  assert.equal(state.openOnly,false);
  state.manualOpening=true;
  assert.equal(state.resorts.length,112);
  state.requestedOpenOnly=false;
  ctx.applyOpeningSnapshot(snap(4,275,"open"));
  assert.equal(state.openingLimited,false);
  assert.equal(state.resorts.length,343);
  state.manualOpening=false;
  state.requestedOpenOnly=true;
  assert.equal(state.resorts.length,275);
  ctx.applyOpeningSnapshot(snap(5,1,"suspended"));
  assert.equal(state.openOnly,false);
  ctx.applyOpeningSnapshot(snap(5,275,"open")); // corrected upload, same issue time
  assert.equal(state.openOnly,true);
  ctx.applyOpeningSnapshot(snap(7,342,"closed"));
  assert.equal(state.openOnly,false);
  ctx.applyOpeningSnapshot(snap(8,343,"closed"));
  assert.equal(state.openOnly,true);
  assert.equal(state.resorts.length,0);
});

test("legacy ID-only reports confirm membership without guessing full or partial opening",()=>{
  const ctx={};
  vm.runInNewContext(helpers,ctx);
  const known=new Set(["appi","sahoro","teine","yuda","goryu"]);
  const parse=s=>ctx.readOpeningReport(s,known);
  const report=parse({resort_ids:["appi","missing","appi"]});
  assert.deepEqual({...report.statuses},{appi:"listed"});
  assert.equal(report.limited,true);
  assert.equal(report.count,1);
  for(const resort_ids of [[],["missing"]])assert.equal(parse({resort_ids}),null);
  for(const statuses of [{appi:"invalid"},{appi:"closed"},{sahoro:"partial"}])
    assert.equal(parse({resort_ids:["appi"],statuses}),null);
  assert.equal(parse({resort_ids:["appi"],statuses:{appi:"partial"}}).statuses.appi,"partial");
});
