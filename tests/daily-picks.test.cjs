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
