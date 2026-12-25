const test=require("node:test");
const assert=require("node:assert/strict");
const vm=require("node:vm");
const code=require("node:fs").readFileSync("data/goryu-lifts.js","utf8");
const {fresh,status,routes,reading}=vm.runInNewContext(code+"\ngoryuLifts",{
  HTMLElement:class {},customElements:{define(){}},wording:(zh,en)=>en,
  japanDate:(_,n)=>new Date(n+9*3600000).toISOString().slice(0,10)
});
test("lift checks expire independently from official updates and reset at JST midnight",()=>{
  const now=Date.parse("2026-12-24T13:30:00+09:00");
  assert.ok(fresh("2026-12-24T11:56:00+09:00",360,now));
  assert.ok(!fresh("2026-12-24T11:56:00+09:00",45,now));
  assert.ok(!fresh("2026-12-24T23:55:00+09:00",45,Date.parse("2026-12-24T15:02Z")));
  assert.ok(!fresh(null,360,now));
  assert.ok(!fresh("2026-12-24T14:00:00+09:00",45,now));
});
test("preparing does not imply a closure and unfamiliar official labels survive",()=>{
  assert.equal(status("準備中"),"Preparing");
  assert.equal(status("運行中"),"Running");
  assert.equal(status("運休中"),"Suspended");
  assert.equal(status("下山のみ"),"下山のみ");
});
test("12 distinct OSM ways are inside the Goryu terrain",()=>{
  assert.equal(new Set(routes.map(r=>r[1])).size,12);
  for(const [,,coords] of routes){
    assert.ok(coords.length>=4 && coords.length%2===0);
    assert.ok(coords.every(v=>v>=0 && v<=10000));
  }
});
test("lift colours respect JST service variants, combined Alps reports and staleness",()=>{
  const snapshot=hour=>{
    const checked="2026-12-24T"+hour+":10:00+09:00";
    return {checked,areas:[{updated:checked,rows:[
      ["とおみスカイフォーリフト","運行中",""],
      ["とおみスカイフォーリフト（ナイター営業時）","運休中",""],
      ["アルプス第2・第4ペアリフト","運行中","アルプス第2営業"],
      ["五竜テレキャビン","準備中","強風のため一時運休"]
    ]}]};
  };
  const day=snapshot(12),night=snapshot(19),now=Date.parse(day.checked);
  assert.equal(reading(day,routes[4],now).kind,"running");
  assert.equal(reading(night,routes[4],Date.parse(night.checked)).kind,"stopped");
  assert.equal(reading(day,routes[6],now).kind,"running");
  assert.equal(reading(day,routes[7],now).kind,"unknown");
  assert.equal(reading(day,routes[1],now).kind,"restricted");
  assert.equal(reading(day,routes[4],now+45*60000).kind,"unknown");
});

test("expired reports do not replace current data and the cache key rotates",async()=>{
  const clock=Date.parse("2026-12-25T11:00:00+09:00");
  let now=clock,checked=clock;
  const urls=[];
  const load=vm.runInNewContext(code.replace("return {fresh,status","return {load,fresh,status")+"\ngoryuLifts.load",{
    Date:class extends Date{static now(){return now}},AbortController,setTimeout,clearTimeout,
    japanDate:(_,n)=>new Date(n+9*3600000).toISOString().slice(0,10),
    fetch:async url=>{urls.push(url);return {ok:true,json:async()=>({checked:new Date(checked).toISOString(),areas:[{},{}]})}}
  });
  const report=await load();
  now+=180000;checked-=3600000;
  assert.equal((await load()).checked,report.checked);
  assert.notEqual(urls[0],urls[1]);
});

test("official hours and platform identity constrain live operation",()=>{
  const checked="2026-12-25T16:00:00+09:00", now=Date.parse(checked);
  const name=routes[1][0];
  const area={id:"toomi",updated:checked,rows:[[name,"運行中",""]],hours:{[name]:["08:15","16:00"]}};
  const report={checked,areas:[area]};
  const read=()=>reading(report,routes[1],now);
  assert.equal(read().kind,"unknown");
  assert.equal(read().raw,"");
  area.hours[name][1]="16:01";
  assert.equal(read().kind,"running");
  area.rows[0][2]="下山のみ";
  assert.equal(read().kind,"restricted");
  area.id="iimori";
  assert.equal(read().kind,"unknown");
  area.id="toomi";
  area.rows.push(area.rows[0]);
  assert.equal(read().kind,"unknown");
});
test("focused lift draws both terminals and excludes adjacent runs",()=>{
  const {paint,displayName}=vm.runInNewContext(code+"\ngoryuLifts",{
    Path2D:class {moveTo(){} lineTo(){}},wording:(_,en)=>en
  });
  assert.equal(new Set(routes.map(displayName)).size,12);
  const lines=routes.map(route=>({route,xyz:[[1,2],[3,4],[5,6]],info:{kind:"unknown"}}));
  const view={zoom:1,lifts:{enabled:true,lines}};
  const letters=[];
  const ctx=new Proxy({fillText:(...args)=>letters.push(args)},{get:(o,k)=>o[k]||(()=>{})});
  for(const line of lines){
    view.lifts.picked=line;
    letters.length=0;
    paint(view,ctx,(x,y)=>[x,y],1);
    assert.deepEqual(letters,[["A",1,6],["B",5,10]]);
    assert.equal(view.liftHits.length,3);
    assert.ok(view.liftHits.every(p=>p[2]===line));
  }
});
