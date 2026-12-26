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
