const test=require("node:test");
const assert=require("node:assert/strict");
const airport=require("../data/airport-plan.js");
const picks=require("../data/daily-picks.js");
const drive=require("../data/drive-plan.js");
const lodging=require("../data/lodging.js");

const hotel={start:"2027-02-19",end:"2027-02-23",name:"サホロリゾートホテル",
  confirmed:true,pin:[43.166868,142.813247]};
const inbound=(landing,options={},now="")=>airport.calculate(hotel.start,
  {landing,airport:options},[hotel],now);
const outbound=(options={},now="",flight="17:15")=>airport.calculate(hotel.end,
  {flight,airport:options},[hotel],now,"2027-02-23");

test("Sahoro checkout allows airport buffer, meeting time and guest booking deadline",()=>{
  const plan=outbound(), row=plan.rows[0];
  assert.deepEqual(row.runs.map(x=>[x.code,x.gap,x.ok]),[["SAH06",395,true],["SAH10",145,false]]);
  assert.equal(row.cutoff,"2027-02-13");
  assert.equal(row.expired,true);
  assert.equal(plan.due,490);
  assert.deepEqual(airport.hotelWindow(plan),{minutes:0});
  assert.equal(outbound({before:145}).rows[0].selected.code,"SAH10");
  assert.equal(outbound({before:146}).rows[0].selected.code,"SAH06");
  assert.equal(outbound({before:145,route:"domestic"}).rows[0].selected.code,"SAH06");
  assert.equal(outbound({before:120,route:"domestic"}).rows[0].selected.arrive,900);
  assert.equal(outbound({before:0},"","11:29").reason,"airportConflict");
  assert.equal(outbound({before:0},"","11:30").due,490);
  assert.equal(outbound({},"08:11").reason,"airportConflict");
  assert.equal(outbound({before:120},"12:21").reason,"airportConflict");
});

test("Sahoro hotel-to-slope estimate needs local allowance and respects lifts and current JST",()=>{
  const settings={before:120,local:30};
  assert.equal(airport.hotelWindow(outbound({before:120})),null);
  assert.deepEqual(airport.hotelWindow(outbound(settings)),{start:540,finish:695,minutes:155});
  assert.equal(airport.hotelWindow(outbound(settings),{blocked:true}).minutes,0);
  assert.equal(airport.hotelWindow(outbound(settings),{last:"11:00"}).finish,660);
  assert.equal(airport.hotelWindow(outbound(settings,"09:10")).start,595);
  assert.equal(airport.hotelWindow(outbound(settings,"11:20")).minutes,0);
});

test("Sahoro airport arrival uses terminal-specific gap and cannot catch a missed meeting",()=>{
  const plan=inbound("11:30",{after:0});
  const run=plan.rows[0].selected;
  assert.deepEqual([run.code,run.meet,run.depart,plan.ready],["SAH03",705,735,895]);
  assert.equal(inbound("11:31",{after:0}).ready,1135);
  assert.equal(inbound("11:30",{after:45,route:"domestic"}).ready,1135);
  assert.equal(inbound("10:30",{},"11:46").ready,1135);
  assert.equal(inbound("14:46").reason,"airportConflict");
  assert.equal(inbound("10:45").ready,895);
  assert.equal(airport.hotelWindow(inbound("11:00")).minutes,0);
});

test("No invented airport times from a text note, an unconfirmed or wrong property, or another season",()=>{
  assert.equal(airport.calculate(hotel.end,{note:"17:15"},[hotel]).rows.length,0);
  for(const patch of [{confirmed:false},{name:"Club Med"},{pin:[43,142]}]){
    const unknown=airport.calculate(hotel.end,{flight:"17:15"},[{...hotel,...patch}]);
    assert.equal(unknown.reason,"airportUnknown");
  }
  const end="2027-04-01";
  const missing=airport.calculate(end,{flight:"17:15"},[{...hotel,end}]);
  assert.equal(missing.rows[0].reason,"season");
  assert.equal(missing.due,undefined);
  assert.equal(outbound({route:"manual"}).reason,"airportUnknown");
  assert.equal(outbound({route:"manual",outbound:"120"}).due,735);
});

test("Manual airport transfers include both directions, separate driving buffers, and never wrap dates",()=>{
  const data={driveDays:{"2027-01-16":{before:140,manual:{appi:[]}}}},day="2027-01-16";
  airport.save(data,day,{landing:"08:00",flight:"21:00",before:"120",after:"60",inbound:"120",outbound:"90"});
  const raw=data.driveDays[day],plan=airport.calculate(day,raw,[]);
  assert.deepEqual([plan.ready,plan.due,plan.reason],[660,1050,""]);
  assert.equal(drive.settings(raw).before,140);
  assert.deepEqual(raw.manual,{appi:[]});
  assert.equal(airport.calculate(day,{...raw,flight:"01:20"},[]).reason,"airportConflict");
  assert.equal(airport.calculate(day,{...raw,landing:"23:30"},[]).reason,"airportConflict");
  assert.equal(airport.calculate(day,{...raw,flight:"12:00"},[]).impossible,true);
  assert.equal(airport.settings({landing:"25:68",airport:{outbound:-55}}).outbound,null);
  assert.equal(airport.settings({landing:"25:68"}).landing,"");
});

test("Iwate airport cutoffs include the hotel walk, with no recommendation for a missing link",()=>{
  const plan=airport.calculate("2027-01-18",{landing:"05:00",flight:"21:00",
    airport:{after:60,before:120,inbound:80,outbound:100}},[]);
  const transport={lookup:()=>["2027-01-01","2027-02-01","Morioka","Appi",
    [[["08:00","09:00"]],[["16:00","17:00"]]]],match:([go,back])=>({go:go[0],ret:back[0]})};
  const check=(airport,walkBack=20)=>picks.assess(transport,"2027-01-18",{id:"appi"},
    {airport,direction:"both",start:"09:00",end:"16:00",miss:["",""],manual:-1,
      near:{m:250,walkBack,leave:440,arrive:540}});
  const {service}=check(plan);
  assert.equal(picks.feasibility({service}),"conditional");
  const times=picks.timeline(service,null,null,picks.windowFor(service));
  assert.deepEqual(times.map(x=>x.at),[300,360,440,440,480,540,555,945,960,1020,1040,1140,1260]);
  assert.equal(check(plan,21).reason,"airportConflict");
  assert.equal(check(plan,null).reason,"airportUnknown");
  assert.equal(check({...plan,ready:441}).reason,"airportConflict");
  assert.equal(check({...plan,reason:"airportUnknown"}).service,undefined);
});

test("Switching to driving retains landing, rental, road time and flight limits",()=>{
  const flight={landing:"08:00",after:90,origin:"morioka",pickup:"09:00",
    destination:"morioka",drop:"19:15",flight:"20:00",before:180,start:"11:00",end:"15:00"};
  const ctx=drive.context(flight,{}),ride=drive.evaluate(ctx,{id:"appi"},-1);
  assert.deepEqual([ctx.ready,ctx.due,ride.earliest,ride.leave],[570,1020,641,952]);
  const items=picks.timeline(null,ride,ctx.s,picks.windowFor(null,ride,ctx.s));
  assert.equal(items.at(0).key,"landing");
  assert.equal(items.at(-1).key,"flight");
  const stay=lodging.legs([hotel],hotel.end);
  assert.equal(drive.evaluate(drive.context({flight:"17:15"},stay),{id:"sahoro"},-1).reason,"airport");
});
