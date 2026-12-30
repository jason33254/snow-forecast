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

test("Jiigatake needs same-day operating hours and an in-window report",()=>{
  const id="jiigatake",[first,second,third]=api.routesFor(id);
  const stamp=t=>"2026-12-31T"+t+"+09:00";
  const area={id,rows:[[first[0],"運行中",""],[second[0],"運行中",""],[third[0],"運休中",""]]};
  function read(now,line=first,updated=now,checked=now){
    area.updated=stamp(updated);
    return api.reading({checked:stamp(checked),areas:[area]},line,Date.parse(stamp(now)),id);
  }
  for(const line of [first,second]){
    const value=read("04:33:31",line,"03:08:00","04:08:30");
    assert.equal(value.kind,"unknown");
    assert.equal(value.reason,"noHours");
    assert.equal(value.updated,stamp("03:08:00"));
    assert.equal(value.reported,"運行中");
  }
  assert.equal(read("04:33",third).kind,"stopped");
  area.hours={[first[0]]:["08:30","16:00"],[second[0]]:["18:00","20:00"]};
  assert.equal(read("08:29").reason,"outside");
  assert.equal(read("08:30",first,"03:08").reason,"beforeOpen");
  assert.equal(read("08:30").kind,"running");
  assert.equal(read("15:59").kind,"running");
  assert.equal(read("16:00").reason,"outside");
  assert.equal(read("18:00",second).kind,"running");
  assert.equal(read("18:45",second,"18:00","18:00").expired,true);
  area.rows[1][1]="運休";
  assert.equal(read("18:46",second).kind,"stopped");
});
