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
