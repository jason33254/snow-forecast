const test=require("node:test");
const assert=require("node:assert/strict");
const drive=require("../data/drive-plan.js");
const lodging=require("../data/lodging.js");
const {rank}=require("../data/daily-picks.js");
const stay=(pin,start,end)=>({pin,start,end,confirmed:true});
const stays=[
  stay([39.794563,140.951055],"2027-01-17","2027-01-20"),
  stay([39.8969006,140.9676586],"2027-01-20","2027-01-23"),
  stay([43.166868,142.813247],"2027-02-19","2027-02-23")
];
const trip=(day,id,s)=>drive.evaluate(drive.context(s,lodging.legs(stays,"2027-"+day)),{id},-1);
test("Iwate pickup and move day use distinct morning and evening locations",()=>{
  const v=trip("01-17","amihari_onsen",{origin:"morioka",pickup:"09:00"});
  assert.equal(v.earliest,604);
  assert.equal(v.reason,"late");
  const move=trip("01-20","shizukuishi",{});
  assert.deepEqual([move.out.minutes,move.back.minutes,move.total],[12,59,71]);
  assert.equal(move.reason,"");
  const ret=trip("01-23","appi",{destination:"morioka",drop:"19:15"});
  assert.equal(ret.leave,1087);
});
test("CTS departure takes earlier of rental deadline and flight allowance",()=>{
  const s={destination:"ctsRental",flight:"17:15"};
  const v=trip("02-23","sahoro",s);
  assert.equal(v.leave,707);
  assert.equal(v.reason,"early");
  assert.equal(trip("02-23","tomamu",s).leave,738);
  assert.equal(trip("02-23","sahoro",{...s,end:"11:47"}).reason,"");
  assert.equal(trip("02-23","sahoro",{...s,drop:"13:00"}).leave,632);
  assert.equal(trip("02-23","other",s).reason,"needBack");
  const row={r:{id:"sahoro"},score:90,status:"open",risk:0};
  assert.equal(rank([{...row,drive:v}],50).length,0);
  assert.equal(rank([{...row,transit:true,service:{duration:50}}],50).length,1);
});
test("landing and pickup limits, invalid inputs and manual route changes",()=>{
  const s={landing:"10:00",pickup:"10:30",origin:"custom",manual:{sahoro:[{token:"custom",minutes:20}]}};
  assert.equal(trip("02-19","sahoro",s).earliest,740);
  assert.equal(trip("02-19","sahoro",{...s,origin:"ctsRental"}).out.minutes,101);
  assert.equal(trip("02-19","sahoro",{...s,drop:"11:00"}).reason,"conflict");
  assert.equal(drive.settings({buffer:false}).buffer,30);
  assert.equal(drive.settings({flight:"28:00"}).flight,"");
});
test("weather warnings and winter pass remain distinct from live road conditions",()=>{
  const v=drive.evaluate(drive.context({},lodging.legs(stays,"2027-01-20")),
    {id:"akita_hachimantai",models:{consensus:[23]},all_wind_kmh:[36],all_tmin_c:[-4]},0);
  assert.deepEqual(v.hazards,["snow","wind","ice","pass"]);
  assert.equal(v.reason,"pass");
  assert.deepEqual(trip("02-21","sahoro",{}).hazards,["unknown"]);
});
test("confirmed itinerary uses rental destination only in driving mode",()=>{
  const date="2027-02-23";
  global.drivePlan=drive;
  global.personal={driveDays:{[date]:{destination:"ctsRental"}}};
  global.wording=(_,en)=>en;
  global.tripTransport={preferences:()=>({mode:"driving"})};
  const render=()=>lodging.routes(date,{name_ja:"サホロ",pref_ja:"北海道"},stays);
  try{
    assert.match(render(),/destination=42.799476%2C141.697138/);
    global.tripTransport.preferences=()=>({mode:"transit"});
    assert.doesNotMatch(render(),/42.799476/);
  }finally{
    for(const key of ["drivePlan","personal","wording","tripTransport"])delete global[key];
  }
});

test("relax only ski hours for a Morioka pickup or a CTS departure",()=>{
  const context=drive.context({origin:"morioka",pickup:"09:00"},lodging.legs(stays,"2027-01-17"));
  const rows=(ctx,...ids)=>ids.map(id=>({r:{id},drive:drive.evaluate(ctx,{id},-1)}));
  const suggestion=drive.adjustment(context,rows(context,"amihari_onsen","shizukuishi","appi","unknown"));
  assert.deepEqual([suggestion.start,suggestion.end,suggestion.count],["10:30","16:00",3]);
  assert.equal(context.s.start,"09:00");
  const airport=drive.context({destination:"cts",flight:"17:15"},lodging.legs(stays,"2027-02-23"));
  assert.equal(drive.adjustment(airport,rows(airport,"sahoro")).end,"11:30");
  assert.equal(drive.adjustment(airport,rows(airport,"unknown")),null);
  assert.equal(airport.due,855);
});

test("linked hotel stays do not mix the Iwate and Hokkaido trips",()=>{
  const list=[...stays].reverse();
  assert.deepEqual(lodging.segment("2027-01-18",list),["2027-01-17","2027-01-23"]);
  assert.deepEqual(lodging.segment("2027-02-23",list),["2027-02-19","2027-02-23"]);
  assert.deepEqual(lodging.segment("2027-02-01",list),["2027-02-01","2027-02-01"]);
  assert.deepEqual(lodging.segment("2027-01-18",list,{days:["2027-01-18","2027-01-19"]}),["2027-01-18","2027-01-19"]);
});

const car={id:"rent",start:"2027-01-17",end:"2027-01-23",pickup:"09:00",drop:"19:15",
  origin:"morioka",destination:"morioka",transit:[]};
test("Iwate rental starts and ends at Morioka, uses stays in between and preserves daily data",()=>{
  const data={driveDays:{"2027-01-20":{pickup:"12:00",origin:"cts",flight:"21:00"}}};
  assert.ok(drive.saveRental(data,null,{...car}));
  const day=d=>"2027-01-"+d;
  const ctx=d=>drive.context(drive.daySettings(day(d),data),lodging.legs(stays,day(d)));
  for(let d=16;d<=24;d++)assert.equal(drive.travel(day(d),{mode:"transit"},data).mode,d>=17&&d<=23?"driving":"transit");
  const start=drive.evaluate(ctx(17),{id:"amihari_onsen"},-1);
  assert.equal(start.reason,"");
  assert.equal(start.earliest,604);
  assert.equal(ctx(18).ready,0);
  assert.equal(ctx(20).from.key,"yuko");
  assert.equal(ctx(20).to.key,"forest");
  assert.equal(ctx(20).s.flight,"21:00");
  assert.equal(drive.evaluate(ctx(23),{id:"appi"},-1).leave,1087);
  drive.setMode(data,day(19),"transit");
  assert.equal(drive.travel(day(19),{},data).mode,"transit");
  assert.equal(drive.travel(day(20),{},data).mode,"driving");
  assert.ok(drive.saveRental(data,data.rentals[0],null));
  assert.equal(drive.daySettings(day(20),data).origin,"cts");
  assert.equal(drive.travel(day(19),{mode:"driving"},data).mode,"driving");
});
test("Reject overlap, invalid times and reversed returns. Support a separate one-day rental",()=>{
  const data={rentals:[car]};
  for(const patch of [{start:"2027-01-23"},{pickup:"25:00"},{start:"2027-01-31"},{origin:"custom"},{end:"2027-02-30"}])
    assert.equal(drive.saveRental(data,null,{...car,id:"two",...patch}),false);
  const single={...car,id:"two",start:"2027-02-23",end:"2027-02-23",destination:"ctsRental"};
  assert.equal(drive.saveRental(data,null,{...single,drop:"09:00"}),false);
  assert.ok(drive.saveRental(data,null,single));
  const s=drive.daySettings(single.start,data);
  assert.deepEqual([s.pickup,s.drop,s.origin,s.destination],["09:00","19:15","morioka","ctsRental"]);
});

test("A 15 minute rental cannot produce a ski timeline, but a Sahoro flight permits a shorter morning",()=>{
  const short={...car,end:car.start,drop:"09:15"};
  const ctx=drive.context(drive.daySettings(short.start,{rentals:[short]}),{});
  const v=drive.evaluate(ctx,{id:"shizukuishi"},-1);
  assert.equal(v.reason,"conflict");
  assert.deepEqual(require("../data/daily-picks.js").timeline(null,v,ctx.s,null),[]);
  const rental={...car,start:"2027-02-19",end:"2027-02-23",destination:"ctsRental"};
  const raw=drive.daySettings(rental.end,{rentals:[rental],driveDays:{[rental.end]:{flight:"17:15"}}});
  const flight=drive.context(raw,lodging.legs(stays,rental.end));
  const ski=drive.evaluate(flight,{id:"sahoro"},-1);
  assert.deepEqual([flight.due,ski.leave,ski.reason],[855,707,""]);
});

test("default driving timeline starts now, without relaxing an explicit deadline",()=>{
  const day="2027-02-21", personal={stays}, r={id:"sahoro"};
  const source=require("node:fs").readFileSync(require.resolve("../data/drive-plan.js"),"utf8");
  const api=require("node:vm").runInNewContext(source+"\ndrivePlan",{
    personal, lodging, japanDate:()=>day, state:{pastDays:3},
    Date:class extends Date {static now(){return Date.parse(day+"T11:00:00+09:00")}}
  });
  const today=api.forDate(day,-1);
  const ride=today.get(r);
  assert.equal(ride.reason,"");
  assert.equal(ride.earliest,11*60+2+30);
  const picks=require("../data/daily-picks.js");
  const slot=picks.windowFor(null,ride,today.ctx.s,"11:00");
  const events=picks.timeline(null,ride,today.ctx.s,slot);
  assert.equal(events.find(e=>e.key==="depart").at,660);
  assert.equal(events.find(e=>e.key==="park").at,692);
  assert.equal(api.forDate("2027-02-22",-1).now,0);
  personal.driveDays={[day]:{start:"09:00"}};
  assert.equal(api.forDate(day,-1).get(r).reason,"late");
});
