const test=require("node:test");
const assert=require("node:assert/strict");
const p=require("../data/daily-picks.js");
const lodging=require("../data/lodging.js");
const out={out:true,leave:465,ride:["08:00","08:45"]};
const back={out:false,last:"17:00",ride:["16:00","16:45"]};
const service={legs:[out,back]};
test("Feasibility distinguishes missing evidence from conflicts and last buses",()=>{
  const type=(a,b)=>p.feasibility({service:{legs:[a,b]}});
  assert.equal(type(out,back),"matched");
  assert.equal(type({...out,approx:true},back),"conditional");
  assert.equal(type(out,{...back,last:"16:00"}),"risk");
  assert.equal(type({...out,far:true},back),"risk");
  assert.equal(p.feasibility({service:{legs:[out]}}),"unknown");
  assert.equal(p.feasibility({reason:"missing"}),"unknown");
  assert.equal(p.feasibility({reason:"early"}),"blocked");
});
test("Timeline includes transfers and respects the lift and return cutoff",()=>{
  const ride={legs:[{...out,ride:["08:00","08:45",null,null,["08:10","08:15"]]},back]};
  const lift={last:"15:00"};
  assert.equal(p.feasibility({service:ride}),"risk");
  const events=p.timeline(ride,null,null,p.windowFor(ride,null,null,"",lift),lift);
  assert.deepEqual(events.map(v=>v.at),[465,480,490,495,525,540,900,960,1005]);
  assert.equal(events[6].key,"cutoff");
  assert.equal(p.timeline(service,null,null,null).some(v=>v.key==="start"),false);
});
test("Driving timeline budgets both buffers and respects the flight",()=>{
  const drive={earliest:490,total:70,out:{minutes:30},back:{minutes:40},leave:960};
  const s={start:"09:00",end:"16:00",buffer:20,pickup:"07:20",drop:"17:00",flight:"19:30"};
  const lines=p.timeline(null,drive,s,p.windowFor(null,drive,s));
  assert.deepEqual(lines.map(v=>v.at),[440,490,540,555,945,960,1020,1020,1170]);
  assert.deepEqual(p.timeline(null,{...drive,reason:"late"},s,null),[]);
});
test("Stay paste checks dates, coordinates, adjacent stays and malformed input",()=>{
  const row="2027-01-01 2027-01-03 39.8 141.2 Hotel A";
  assert.equal(lodging.parseStays(row+"\n2027-01-03 2027-01-04 43 142 B").length,2);
  for(const input of ["",row+"\n"+row,row.replace("01-01","02-30"),row.replace("39.8","-80"),row.replace("Hotel","<b>")])
    assert.equal(lodging.parseStays(input),null);
});

const option=(id,rank,more={})=>({r:{id},risk:0,rank,window:{minutes:300},...more});
const days=(...lists)=>lists.map((ranked,i)=>({day:"2027-01-"+(17+i),ranked}));
test("Multi-day plan looks ahead, keeps chosen days and allows a clear winner twice",()=>{
  const list=days([option("A",91),option("B",90)],[option("A",92)],[option("A",99),option("B",80)]);
  list[1].fixed={id:"A"};
  const result=p.strategy(list);
  assert.deepEqual(result.map(d=>d.option.r.id),["B","A","A"]);
  assert.ok(result[1].option.fixed);
  assert.equal(list[0].ranked[0].r.id,"A");
});
test("No recommendations for high wind, closed lift, insufficient travel or one way",()=>{
  for(const flag of [{risk:2},{liftBlocked:true},{drive:{reason:"late"}},{window:null},
    {transit:true,service:{legs:[out]}},{transit:true,service:{legs:[out,back],check:true}}]){
    assert.equal(p.strategy(days([option("X",99,flag)]))[0].option,null);
  }
});
test("Warnings distinguish current stops, higher wind and a last return",()=>{
  const flags=p.tripRisks({lift:{blocked:true,live:{kind:"stopped"}},forecast:true,risk:1,windUp:true,transit:true,
    info:{service:{legs:[out,{...back,last:"16:00"}]}}});
  assert.deepEqual(flags,["stopped","rising","risk","last"]);
  assert.deepEqual(p.tripRisks({drive:{reason:"late"},forecast:true,risk:2}),["wind","drive"]);
  assert.deepEqual(p.tripRisks({forecast:false,risk:2,drive:{total:10}}),[]);
});

test("Iwate wind backups use the move day's two hotels, omit hazards and prefer lower risk",()=>{
  const drive=require("../data/drive-plan.js");
  const day="2027-01-20";
  const stays=[
    {pin:[39.794563,140.951055],start:"2027-01-17",end:day,confirmed:true},
    {pin:[39.8969006,140.9676586],start:day,end:"2027-01-23",confirmed:true}
  ];
  const ctx=drive.context({},lodging.legs(stays,day));
  const r={id:"shizukuishi",models:{consensus:[4]},all_wind_kmh:[14],all_tmin_c:[-4]};
  const car=drive.evaluate(ctx,r,0);
  assert.equal(car.total,71);
  const row=option(r.id,80,{drive:car,status:"open"});
  const other=option("iwate_kogen",90,{drive:car,status:"partial",risk:1});
  const choose=(rows,risk=2)=>p.windBackups(rows,risk,new Set(["appi"]));
  assert.deepEqual(choose([other,row]),[row,other]);
  assert.deepEqual(choose([other,row],1),[row]);
  assert.deepEqual(choose([row],0),[]);
  for(const bad of [{r:{id:"appi"}},{risk:-1},{risk:2},{incompleteWind:true},{window:null},
    {liftBlocked:true},{status:"closed"},{drive:{...car,total:null}},{drive:{...car,reason:"early"}},
    ...["snow","wind","unknown","pass"].map(h=>({drive:{...car,hazards:[h]}}))])
    assert.deepEqual(choose([{...row,...bad}]),[]);
});

test("Sahoro wind backups cannot promise one-way, last-bus or conditional transfers",()=>{
  const choose=legs=>p.windBackups([option("shintokuyama",80,{
    status:"open",transit:true,service:{legs}})],2,new Set(["sahoro"]));
  assert.equal(choose([out,back]).length,1);
  for(const legs of [[out],[back],[out,out],[out,{...back,last:"16:00"}],
    [{...out,confirm:true},back],[{...out,approx:true},back],[{...out,note:"要予約"},back]])
    assert.equal(choose(legs).length,0);
});

test("Explicit booking waivers preserve guest, exception and return requirements",()=>{
  const check=(note,extra={})=>p.feasibility({service:{legs:[{...out,note,...extra},back]}});
  for(const note of ["予約不要","事前予約は不要","No reservation required","No booking needed today.","毋須預約"])
    assert.equal(check(note),"matched",note);
  for(const note of ["要予約","宿泊者限定・予約不要","予約不要（土日を除く）","Guests only. No reservation required",
    "No reservation required except on weekends","No reservation required. Book return.","住客免預約","予約不要・先着順座席定員制"])
    assert.equal(check(note),"conditional",note);
  assert.equal(check("予約不要",{confirm:true}),"conditional");
});
