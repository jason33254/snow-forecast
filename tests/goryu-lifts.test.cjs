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

const phase7=vm.runInNewContext(require("node:fs").readFileSync("data/pressure-wind.js","utf8")+"\n"+code+"\ngoryuLifts");
test("route risk follows terrain extremes, middle-level peaks and shared gusts",()=>{
  const check=(range,speeds,gust=20,mask=0)=>phase7.exposure(range,[500,1000,1500],{speeds,gust,incomplete:mask});
  assert.equal(check([500,750],[10,30,70]).speed,20);
  assert.equal(check([500,750],[10,30,70]).risk,0);
  assert.equal(check([750,1250],[10,30,70]).risk,2);
  assert.equal(check([700,1300],[10,55,5]).speed,55);
  assert.equal(check([500,650],[10,10,10],45).risk,1);
  assert.equal(check([500,650],[10,10,10],65).risk,2);
  assert.equal(check([500,1000],[10,10,null],20,4).risk,0);
  assert.equal(check([500,1050],[10,10,null]).risk,-1);
  assert.equal(check([500,1050],[10,10,20],20,4).risk,-1);
  assert.equal(check([500,700],[10,10,20],null).risk,-1);
  assert.equal(check([500,1500],[null,null,null],66).risk,2);
});
test("all mapped lifts appear by default and type filters partition the routes",()=>{
  const chairs=[1,2,3,4].map(n=>({route:[],xyz:Array(n)}));
  const gondola={route:[0,0,0,0,"gondola"]};
  const all=[...chairs,gondola];
  assert.deepEqual(phase7.filtered(all,"all"),all);
  assert.deepEqual(phase7.filtered(all,"gondola"),[gondola]);
  assert.deepEqual(phase7.filtered(all,"chair"),chairs);
  assert.equal(phase7.filtered(routes.map(route=>({route})),"chair").length,11);
  assert.equal(phase7.vehicle([[0,0],[5,0]],true),"");
  assert.match(phase7.vehicle([[0,0],[10,20],[100,100]],true),/animateMotion path="M0 0 L10 20 L100 100"/);
});

test("zoom, pause and official status gate vehicles independently of forecast rings",()=>{
  const {paint}=vm.runInNewContext(code+"\ngoryuLifts",{Path2D:class {moveTo(){} lineTo(){}}});
  const lines=["gondola","chair_lift"].map(type=>({
    route:["","",[],null,type],xyz:[[10,10],[40,40],[70,70]],info:{kind:"running"},wind:{risk:2}
  }));
  const motion={replaceChildren(){this.innerHTML=""},setAttribute(){}};
  const layer={enabled:true,lines,motion,pauseButton:{}};
  const view={zoom:1,lifts:layer};
  const rings=[];
  const ctx=new Proxy({canvas:{width:100,height:100},arc(x,y,r){if(ctx.strokeStyle==="#ffe552")rings.push(r)}},
    {get:(o,k)=>o[k]||(()=>{})});
  const render=()=>{
    rings.length=0;
    paint(view,ctx,(x,y)=>[x,y],1);
    return (motion.innerHTML.match(/animateMotion/g)||[]).length;
  };
  assert.equal(render(),2);
  assert.deepEqual(rings,[11.5,14,8.5,11]);
  assert.equal(view.liftHits.length,6);
  view.zoom=1.25;
  assert.equal(render(),2);
  assert.equal(view.liftHits.length,6);
  layer.paused=true;
  assert.equal(render(),0);
  layer.paused=false;
  layer.picked=lines[0];
  for(const kind of ["waiting","stopped","restricted","unknown"]){
    lines[0].info.kind=kind;
    assert.equal(render(),0);
    assert.deepEqual(rings,[12,16]);
  }
  layer.enabled=false;
  assert.equal(render(),0);
  assert.equal(view.liftHits.length,0);
});

test("trip lift reminders only use fresh reports for the matching resort and lift",async()=>{
  const checked="2027-01-18T09:00:00+09:00",name="安比ゴンドラ";
  let now=Date.parse(checked);
  const api=vm.runInNewContext(code+"\ngoryuLifts",{
    Date:class extends Date{static now(){return now}},AbortController,setTimeout,clearTimeout,
    japanDate:(_,n)=>new Date(n+9*3600000).toISOString().slice(0,10),
    northLiftRoutes:{appi:[[name,"way/261598058"]]},
    fetch:async()=>({ok:true,json:async()=>({checked,areas:[{id:"appi",updated:checked,
      hours:{[name]:["08:30","15:00"]},rows:[[name,"運行中","遊覧運行"]]}]})})
  });
  assert.equal((await api.northernReading("appi",name)).kind,"restricted");
  assert.equal(await api.northernReading("appi","other"),null);
  assert.equal(await api.northernReading("sahoro",name),null);
  now+=46*60000;
  assert.equal(await api.northernReading("appi",name),null);
});

test("a new Sahoro fetch cannot revive an old lift or imply operating from hours alone",()=>{
  const stamp="2027-02-21T10:00:00+09:00",now=Date.parse(stamp),name="サホロゴンドラ";
  const area={id:"sahoro",updated:stamp,asOfCheck:true,timestamps:{[name]:stamp},
    rows:[[name,"一時運休",""]],hours:{[name]:["09:00","15:30"]}};
  const read=()=>reading({checked:stamp,areas:[area]},[name],now,"sahoro");
  assert.equal(read().kind,"stopped");
  area.timestamps[name]="2027-02-20T10:00:00+09:00";
  assert.equal(read().hours,undefined);
});

test("a current suspension in a Sahoro note overrides the operating signal without hiding the source",()=>{
  const stamp="2027-02-21T10:00:00+09:00",name="サホロゴンドラ";
  const read=note=>reading({checked:stamp,areas:[{id:"sahoro",updated:stamp,asOfCheck:true,
    timestamps:{[name]:stamp},rows:[[name,"運行中",note]]}]},[name],Date.parse(stamp),"sahoro");
  for(const note of ["強風のため運休中","運休（強風）","強風のため一時運休中です。","運休しております","運休中、再開未定"]){
    const info=read(note);
    assert.equal(info.kind,"restricted");
    assert.equal(info.reason,"conflict");
    assert.equal(info.raw,"");
    assert.equal(info.reported,"運行中");
    assert.equal(info.note,note);
  }
  for(const note of [null,undefined])assert.equal(read(note).kind,"unknown");
  for(const note of ["強風のため運休する場合があります","明日は点検のため運休","運休を解除しました","現在運休していません","運休中。運行再開しました"])
    assert.equal(read(note).kind,"running",note);
});
