const test=require("node:test");
const assert=require("node:assert/strict");
const {classify,collect,forecast,outcome,score}=require("../tools/audit-lift-wind.cjs");
const day="2026-12-26";
const at=t=>Date.parse(day+"T"+t+":00+09:00");
test("only explicit wind stops qualify and missing reasons do not become false alarms",()=>{
  assert.equal(classify("一時運休","強風のため"),"wind");
  assert.equal(classify("運休中","強風時は運休"),"unspecified");
  assert.equal(classify("運休",""),"unspecified");
  assert.equal(classify("運休中","今季営業終了"),"closed");
  assert.equal(classify("運休中","Opening Delayed"),"pending");
  assert.equal(classify("運休","整備中"),"maintenance");
  assert.equal(classify("減速運転","強風"),"restricted");
  assert.equal(score([]).falsePositiveRate,null);
});
test("morning replay never uses later commits or stale profiles",()=>{
  const profile={at:at("05:00"),data:{generated:new Date(at("04:50")).toISOString(),dates:[day],rows:{appi:[[10,20,30,40,0]]}}};
  assert.equal(forecast(day,"appi",[{at:at("06:01")},profile],[]).risk,1);
  assert.equal(forecast(day,"appi",[profile],[{at:at("05:10"),data:{appi:{[day]:60}}}]).risk,2);
  assert.equal(forecast(day,"appi",[{...profile,at:at("06:01")}],[]),null);
  assert.equal(forecast(day,"appi",[{...profile,data:{...profile.data,generated:"2026-12-20T01:00Z"}}],[]),null);
});
test("deduplicate repeated checks and respect Sahoro lift timestamps",()=>{
  const data={checked:day+"T12:00:00+09:00",areas:[{id:"sahoro",updated:day+"T12:00:00+09:00",timestamps:{A:day+"T03:00:00+09:00"},rows:[["A","運休","強風"]]}]};
  const [g]=collect({north:[{data},{data}]});
  assert.equal(g.observations.length,1);
  assert.equal(g.observations[0].status,"stale");
});
test("incomplete shifts excluded and confirmed episodes counted once per lift-day",()=>{
  const rows=["09:01","09:30","10:01","10:40"].map(t=>({hours:["09:00","11:00"],time:at(t),checked:day+"T"+t+":00",status:"running"}));
  assert.equal(outcome(rows.slice(1,3)).kind,"unverified");
  const running=outcome(rows);
  assert.equal(running.kind,"running");
  rows[1].status=rows[2].status="wind";
  const stopped=outcome(rows.reverse());
  const result=score([stopped,running].flatMap(result=>[0,1,-1].map(risk=>({day,result,forecast:{risk}}))));
  assert.equal(result.excluded,2);
  assert.equal(result.missRate,0.5);
  assert.equal(result.falsePositiveRate,0.5);
  assert.deepEqual(result.minutesFromCutoffToFirstReport,[210]);
});

test("only operator-confirmed stops get causes; surface observations expire independently",()=>{
  const {nearby}=require("../data/lift-evidence.js");
  for(const [note,cause] of [["積雪不足","lowSnow"],["大雪","heavySnow"],["設備故障","mechanical"],["大雪の可能性","unspecified"]]){
    assert.equal(classify("運休",note),cause);
    assert.equal(classify("運行中",note),"running");
  }
  const obs={station:"48141",at:day+"T09:30:00+09:00",ms:5};
  assert.equal(nearby("hakuba_goryu",obs,at("10:00")).kmh,18);
  assert.equal(nearby("hakuba_goryu",obs,at("10:15")),null);
  assert.equal(nearby("sahoro",obs,at("10:00")),null);
  assert.equal(nearby("hakuba_goryu",{...obs,ms:null},at("10:00")),null);
});

test("stale checks outside the shift do not invalidate well-observed running hours",()=>{
  const checks=["07:00","09:05","09:30","09:55","22:00"].map(t=>({data:{
    checked:new Date(at(t)).toISOString(),areas:[{id:"appi",hours:{A:["09:00","10:00"]},
    updated:new Date(at("09:00")).toISOString(),rows:[["A","運行中",""]]}]}}));
  const [g]=collect({north:checks});
  assert.equal(outcome(g.observations).kind,"running");
  checks[2].data.areas[0].updated=null;
  assert.equal(outcome(collect({north:checks})[0].observations).kind,"unverified");
});

test("weekly audit excludes the open JST day and deduplicates shared weather observations",()=>{
  const {report,markdown}=require("../tools/lift-wind-daily.cjs");
  const row={id:"appi",day,forecast:{risk:1},result:{kind:"running"},
    observations:[{status:"running",checked:day+"T09:00:00",observed:{at:day+"T08:50:00+09:00",kmh:16}}]};
  const records=[row,{...row,forecast:null},{...row,result:{kind:"wind",firstObserved:day+"T09:00:00"}},
    {...row,result:{kind:"unverified"},observations:[{status:"unspecified"}]}];
  const midnight=at("00:00")+86400000;
  const today=report(records,midnight-1);
  assert.equal(today.summary.liftDays,0);
  assert.match(markdown(today),/—/);
  const week=report(records,midnight);
  assert.equal(week.daily.length,7);
  const v=week.daily.at(-1).byResort.appi;
  assert.equal(v.scored,2);
  assert.equal(v.tp,1);
  assert.equal(v.fp,1);
  assert.equal(v.surfaceSamples,1);
  assert.equal(v.excludedByReason.noForecast,1);
  assert.equal(v.excludedByReason.unknownCause,1);
  assert.equal(report(records,midnight+7*86400000).summary.liftDays,0);
});

test("Negated wind causes and pending restart times stay distinct",()=>{
  for(const [note,cause] of [
    ["強風が原因ではない","unspecified"],["強風が原因ではありません","unspecified"],
    ["強風の影響はありません。設備故障のため運休","mechanical"],
    ["強風ではなく設備故障","mechanical"],["強風のため運休。再開未定","wind"],
    ["強風のため運休。運転再開の時刻は未定","wind"],["強風のため運休。再開しました","unspecified"],
    ["強風と設備故障","unspecified"],["強風のため運休の可能性","unspecified"]
  ])assert.equal(classify("運休",note),cause,note);
});
