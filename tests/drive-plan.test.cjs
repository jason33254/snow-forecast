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
