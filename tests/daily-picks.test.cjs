const {test}=require("node:test");
const assert=require("node:assert/strict");
const picks=require("../data/daily-picks.js");
const transport=require("../data/trip-transport.js");
const date="2027-01-17";
const stay={id:"a",confirmed:true,name:"Hotel KANRONOMORI",pin:[42.846507,140.622952],start:"2027-01-16",end:"2027-01-19"};
const travel={mode:"transit",start:"09:00",end:"16:00"};
function service(id,settings=travel,now){
  return picks.service(transport,date,{id},transport.preferences(date,id,settings),now);
}
test("no-car powder day filters late transfers and missed or expired rides",t=>{
  global.personal={stays:[stay]};
  t.after(()=>delete global.personal);
  const direct=service("niseko_annupuri");
  assert.equal(direct.check,false);
  assert.deepEqual(direct.legs.map(v=>v.ride[0]),["08:30","18:07"]);
  assert.equal(direct.duration,25);
  assert.equal(service("niseko_hanazono"),null);
  const later=service("niseko_hanazono",{...travel,start:"10:13"});
  assert.equal(later.legs[0].ride[0],"08:30");
  assert.equal(service("niseko_annupuri",travel,"08:31"),null);
  assert.equal(service("niseko_annupuri",{...travel,miss:["08:30",""]}),null);
  assert.equal(service("niseko_annupuri",{...travel,end:"20:38"}),null);
});
test("checkout, hotel move, check-in and unmatched boarding stops",t=>{
  const old={...stay,end:date}, next={...stay,start:date,pin:[42.862594,140.698137],name:"Hirafu"};
  global.personal={stays:[old]};
  t.after(()=>delete global.personal);
  assert.deepEqual(service("niseko_annupuri").legs.map(l=>l.out),[true]);
  personal.stays.push(next);
  const both=service("niseko_annupuri").legs;
  assert.notEqual(both[0].from,both[1].from);
  personal.stays.shift();
  assert.deepEqual(service("niseko_annupuri").legs.map(l=>l.out),[false]);
  personal.stays=[];
  assert.ok(service("takasu").check);
  assert.equal(service("unlisted"),null);
});
test("exclude high wind, missing data, closed resorts and out-of-radius trips",()=>{
  const row=(id,extra)=>({r:{id},risk:0,status:"open",score:85,km:5,...extra});
  const result=picks.rank([row("a",{risk:2}),row("b",{score:null}),row("c",{status:"unknown"}),
    row("d",{km:51}),row("e",{transit:true}),row("f",{risk:1}),row("g",{status:"partial"}),
    row("h",{km:2}),row("i",{status:"closed"}),row("j",{risk:-1})],50);
  assert.deepEqual(result.map(v=>v.r.id),["h","g","f"]);
});
test("visible reasons distinguish wind, snow and travel without claiming ties",()=>{
  const make=(snow,wind,duration)=>({r:{models:{consensus:[snow]},all_wind_kmh:[wind]},service:{duration},km:5});
  const a=make(11,21,40),b=make(10,13,30);
  const reasons=picks.highlights([a,b],0);
  assert.deepEqual(reasons.get(a),["snow"]);
  assert.deepEqual(reasons.get(b),["wind","duration"]);
  assert.deepEqual(picks.highlights([a],0).get(a),[]);
});

test("daily transit uses the translated resort title on both legs",t=>{
  global.personal={stays:[]};
  t.after(()=>{delete global.personal;delete global.getResortTitle});
  for(const name of ["高鷲滑雪公園","Takasu Snow Park"]){
    global.getResortTitle=()=>name;
    const result=service("takasu");
    assert.deepEqual(result.legs.map(l=>l.to),[name,name]);
  }
});
test("flexible days use the departure hotel until checkout and skip unconfirmed pins",t=>{
  global.personal={stays:[stay,{...stay,id:"next",start:stay.end,end:"2027-01-23"}]};
  global.lodging=require("../data/lodging.js");
  global.stayLocation=require("../data/stay-location.js");
  t.after(()=>{delete global.personal;delete global.lodging;delete global.stayLocation;});
  assert.equal(picks.base(stay.start),stay);
  assert.equal(picks.base(stay.end),stay);
  assert.equal(picks.base("2027-01-20").id,"next");
  personal.stays[0]={...stay,confirmed:false};
  assert.equal(picks.base(stay.end),null);
  assert.equal(picks.base("2027-01-25"),null);
});

test("five candidates per day without creating visits or changing favourites",()=>{
  const data={saved:["appi"],trips:[]};
  for(const id of ["a","b","c","d","e"]) assert.ok(picks.toggleCandidate(data,date,id));
  assert.equal(picks.toggleCandidate(data,date,"f"),false);
  picks.toggleCandidate(data,"2027-02-20","sahoro");
  picks.toggleCandidate(data,date,"a");
  assert.deepEqual(data.shortlists[date],["b","c","d","e"]);
  assert.deepEqual(data.shortlists["2027-02-20"],["sahoro"]);
  picks.toggleCandidate(data,"2027-02-20","sahoro");
  assert.equal(data.shortlists["2027-02-20"],undefined);
  assert.deepEqual(data.saved,["appi"]);
  assert.deepEqual(data.trips,[]);
});

test("explain shuttle exclusions without promoting guest or distant services",t=>{
  global.personal={stays:[stay]};
  t.after(()=>delete global.personal);
  const explain=(id,raw=travel,now="")=>picks.assess(transport,date,{id},transport.preferences(date,id,raw),now);
  assert.equal(explain("sahoro").reason,"guests");
  assert.equal(explain("unlisted").reason,"missing");
  assert.deepEqual(explain("niseko_hanazono"),{reason:"late",time:"10:13"});
  assert.equal(explain("niseko_annupuri",{...travel,end:"20:38"}).reason,"early");
  assert.equal(explain("niseko_annupuri",{...travel,end:"08:00"}).reason,"window");
  assert.equal(explain("niseko_annupuri").reason,"");
  personal.stays=[];
  assert.equal(explain("takasu").reason,"check");
});

test("a bus that has not yet departed may already be unreachable on foot",()=>{
  const plan={...travel,direction:"out",miss:["",""],manual:-1,near:{m:600,leave:465}};
  const mock={match:transport.match,lookup:()=>[date,date,"A","B",[[["08:10","08:50"]],[]]]};
  const check=now=>picks.assess(mock,date,{id:"r"},plan,now);
  assert.ok(check("07:45").service);
  assert.equal(check("07:46").reason,"walk");
  assert.equal(check("08:11").reason,"missed");
});

test("Amihari's partial schedule is visible but cannot qualify as an on-time ride",t=>{
  global.personal={stays:[]};
  t.after(()=>delete global.personal);
  const id="amihari_onsen";
  const result=picks.assess(transport,date,{id},transport.preferences(date,id,travel));
  assert.equal(result.reason,"departures");
  assert.equal(result.time,"15:45");
  assert.match(result.html,/09:30/);
  assert.equal(result.service,undefined);
});

test("tonight uses the selected day's freezing level and never infers powder from missing data",()=>{
  const r={models:{consensus:[12,0,3,3,8]},all_tmax_c:[-7,-7,4,-1,-9],
    all_tmin_c:[-10,-10,1,-4,-11],all_freezing_level_m:[300,300,2000,800,null],forecast_elev_m:800};
  assert.deepEqual([0,1,2,3,4].map(i=>picks.texture(r,i)),["dry","little","wet","fresh","unknown"]);
});
test("only paired rides yield ski time, allowing equipment changes before each leg",()=>{
  const out={out:true,ride:["08:30","08:55"]},back={out:false,ride:["16:00","16:25"]};
  assert.equal(picks.windowFor({legs:[out]}),null);
  assert.deepEqual(picks.windowFor({legs:[out,back]}),{start:550,end:945,minutes:395});
  assert.equal(picks.windowFor({legs:[out,{out:false,ride:["09:20","09:45"]}]}).minutes,0);
});
test("ski time respects driving deadlines, winter margin and the current JST clock",()=>{
  const drive={total:120,earliest:0,out:{minutes:30},leave:707};
  const config={start:"09:00",end:"11:47",buffer:30};
  assert.deepEqual(picks.windowFor(null,drive,config),{start:555,end:692,minutes:137});
  assert.equal(picks.windowFor(null,drive,config,"11:00").minutes,0);
  assert.equal(picks.windowFor(null,{total:null},config),null);
});
test("decision ranking weighs snow texture and time on snow while excluding unsafe or impossible visits",()=>{
  const row=(id,texture,minutes,risk=0)=>({r:{id},score:65,status:"open",risk,texture,window:{minutes}});
  const result=picks.rank([row("wet","wet",390),row("short","dry",60),row("best","dry",390),
    row("wind","dry",420,2),row("none","fresh",0)],50);
  assert.deepEqual(result.map(v=>v.r.id),["best","wet","short"]);
});
test("real Niseko timetable qualifies for a round trip when both stops match",t=>{
  global.personal={stays:[stay]};
  t.after(()=>delete global.personal);
  const ride=service("niseko_annupuri");
  assert.equal(ride.check,false);
  assert.ok(picks.windowFor(ride).minutes>0);
});

test("only paired services without connection warnings get the round trip label",()=>{
  assert.equal(picks.tier({service:{legs:[{out:true},{out:false}]}}),0);
  assert.equal(picks.tier({service:{legs:[{out:true}]}}),1);
  assert.equal(picks.tier({service:{check:true,legs:[{},{}]}}),1);
  for(const reason of ["guests","departures","late","early"])assert.equal(picks.tier({reason}),1);
  for(const reason of ["missing","season","missed"])assert.equal(picks.tier({reason}),2);
});

test("shortlist shows all joint leaders and distinguishes lower-is-better metrics",()=>{
  assert.deepEqual(picks.leaders([0,12,12]),[1,2]);
  assert.deepEqual(picks.leaders([1,0,0,2],true),[1,2]);
  assert.deepEqual(picks.leaders([42,31,58],true),[1]);
  assert.deepEqual(picks.leaders([315,330,270]),[1]);
});
test("shortlist suppresses incomplete, identical or single-resort comparisons",()=>{
  for(const values of [[1],[0,0],[2,2],[null,0,1],[2,-1,1],[15,NaN,10],[15,undefined,5]]){
    assert.deepEqual(picks.leaders(values,true),[]);
    assert.deepEqual(picks.leaders(values),[]);
  }
});

test("lift reminders respect explicit terrain choices without assuming powder means expert",()=>{
  assert.equal(picks.liftFocus("auto","family"),"green");
  assert.equal(picks.liftFocus(undefined,"beginner"),"green");
  assert.equal(picks.liftFocus("summit","beginner"),"summit");
  assert.equal(picks.liftFocus("auto","powder"),"");
  assert.equal(picks.liftPlan("shizukuishi",date,"green").name,"初級ロマンスリフト");
  assert.equal(picks.liftPlan("shizukuishi",date,"summit").name,"サンシャインリフト");
  assert.equal(picks.liftPlan("sahoro",date,"green").hours,null);
});
test("Appi daytime hours change in February and do not leak outside published dates",()=>{
  const hours=d=>picks.liftPlan("appi",d,"summit").hours;
  assert.equal(hours("2026-12-11"),null);
  assert.deepEqual(hours("2026-12-12"),["08:30","15:00"]);
  assert.deepEqual(hours("2027-01-31"),["08:30","15:00"]);
  assert.deepEqual(hours("2027-02-01"),["08:30","15:30"]);
  assert.deepEqual(hours("2027-03-28"),["08:30","15:30"]);
  assert.equal(hours("2027-03-29"),null);
});
