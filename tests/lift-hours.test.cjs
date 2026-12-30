const {test}=require("node:test");
const assert=require("node:assert/strict");
const calendar=require("../data/lift-hours.js");
const picks=require("../data/daily-picks.js");
const drive={earliest:500,leave:1020,total:30,out:{minutes:15}};
const settings={start:"09:00",end:"16:30",buffer:0};
const slot=(id,date,focus)=>picks.windowFor(null,drive,settings,"",picks.liftPlan(id,date,focus));
test("Iwate in January: use the chosen lift and retain an earlier return bus",()=>{
  const date="2027-01-21";
  assert.equal(slot("appi",date,"summit").minutes,345);
  assert.equal(slot("appi",date,"green").end,900);
  const ride={legs:[{out:true,ride:["08:00","09:00"]},{out:false,ride:["14:00","14:45"]}]};
  assert.equal(picks.windowFor(ride,null,null,"",picks.liftPlan("appi",date,"summit")).end,825);
  assert.equal(slot("geto","2027-01-08","summit").end,945);
  assert.equal(slot("geto","2027-01-09","summit").end,960);
  assert.equal(slot("geto","2027-03-08","green").minutes,0);
  assert.equal(slot("geto","2027-03-22","green").end,960);
});
test("Hokkaido: lift changes, explicit last boarding and no extrapolation of daily reports",()=>{
  assert.equal(slot("teine","2027-01-18","green").end,945);
  assert.equal(slot("teine","2027-01-18","summit").end,930);
  assert.equal(slot("tomamu","2027-02-21","green").end,960);
  assert.equal(slot("tomamu","2027-02-21","summit").end,930);
  assert.equal(slot("kiroro","2027-02-12","summit").end,900);
  assert.equal(slot("kiroro","2027-02-13","summit").end,930);
  assert.equal(picks.liftPlan("sahoro","2027-02-21","summit").hours,null);
  assert.equal(picks.windowFor(null,drive,settings,"15:40",picks.liftPlan("tomamu","2027-02-21","summit")).minutes,0);
  assert.equal(picks.windowFor(null,drive,settings,"",{blocked:true}).minutes,0);
});
test("all dated rows have unique names, valid JST ranges and season limits",()=>{
  for(const id of Object.keys(calendar.sources)){
    for(let day=Date.parse("2026-11-01");day<Date.parse("2027-06-01");day+=86400000){
      const rows=calendar.schedule(id,new Date(day).toISOString().slice(0,10));
      assert.equal(new Set(rows.map(r=>r.name)).size,rows.length);
      for(const {hours:[a,b],last} of rows){
        assert.ok(a<b&&(!last||(last>=a&&last<=b)));
        for(const t of [a,b,last||b])assert.match(t,/^(?:[01]\d|2[0-3]):[0-5]\d$/);
      }
    }
    assert.deepEqual(calendar.schedule(id,"2028-01-18"),[]);
  }
});

test("Sahoro report affects today's selected lift only, even if a drive time is missing",()=>{
  const vm=require("node:vm"),fs=require("node:fs");
  const stamp="2027-02-21T10:00:00+09:00";
  const ctx=vm.createContext({japanDate:()=>"2027-02-21",Date:class extends Date{static now(){return Date.parse(stamp)}}});
  for(const file of ["lift-hours","goryu-lifts","daily-picks"])
    vm.runInContext(fs.readFileSync("data/"+file+".js","utf8"),ctx);
  const api=vm.runInContext("dailyPicks",ctx);
  const names=["サホロゴンドラ","第1高速リフト"];
  const area={id:"sahoro",updated:stamp,asOfCheck:true,timestamps:{[names[0]]:stamp,[names[1]]:stamp},
    hours:{[names[0]]:["09:00","15:30"],[names[1]]:["09:50","16:00"]}};
  for(const state of ["運行中","一時運休"]){
    api.setReport({checked:stamp,areas:[{...area,rows:names.map(name=>[name,state,""])}]});
    for(const focus of ["green","summit"]){
      const plan=api.liftPlan("sahoro","2027-02-21",focus);
      const result=api.windowFor(null,drive,settings,"10:00",plan);
      assert.equal(result.minutes,state==="運行中"?(focus==="green"?330:300):0);
      assert.equal(api.liftPlan("sahoro","2027-02-22",focus).hours,null);
    }
  }
  assert.equal(api.rank([{score:95,risk:0,status:"open",liftBlocked:true,window:null}],50).length,0);
});

test("Iwate opening bulletins and undated lift references are separate",()=>{
  assert.equal(calendar.schedule("hachimantai","2026-12-27")[0].last,"15:30");
  assert.equal(picks.liftPlan("hachimantai","2026-12-27","green").blocked,true);
  assert.equal(calendar.schedule("amihari_onsen","2026-12-26")[0].name,"第1ペアリフトA");
  assert.equal(calendar.context("iwate_kogen","2027-01-18").night,"17:00–21:00");
  for(const [id,focus,n] of [["hachimantai","green",4],["hachimantai_shimokura","summit",3]]){
    assert.equal(Object.keys(calendar.context(id,"2027-01-21").reference).length,n);
    const plan=picks.liftPlan(id,"2027-01-21",focus);
    assert.equal(plan.hours,null);
    assert.equal(plan.blocked,false);
  }
});
test("Sahoro weekend and Emperor's Birthday extensions never promise summit hours",()=>{
  for(const [day,end] of [[19,16],[20,18],[21,18],[22,16],[23,18]]){
    const date="2027-02-"+day;
    assert.equal(calendar.context("sahoro",date).area,"09:00–"+end+":00");
    for(const focus of ["green","summit"])assert.equal(picks.liftPlan("sahoro",date,focus).hours,null);
  }
  assert.equal(calendar.context("sahoro","2027-03-27").area,"09:00–16:00");
  assert.equal(calendar.context("sahoro","2027-04-05"),null);
});
test("Niseko night operations do not imply a daytime or summit schedule",()=>{
  assert.equal(calendar.context("niseko","2027-03-07").lifts.length,4);
  assert.equal(calendar.context("niseko","2027-03-08").lifts.length,3);
  assert.equal(calendar.context("niseko","2027-03-23"),null);
  assert.equal(calendar.context("niseko_hanazono","2027-02-21").nightEnd,"19:00");
  for(const id of ["niseko","niseko_hanazono","niseko_village","niseko_annupuri"]){
    const day="2027-02-21",green=picks.liftPlan(id,day,"green"),summit=picks.liftPlan(id,day,"summit");
    assert.notEqual(green.name,summit.name);
    assert.equal(green.hours,null);
    assert.equal(summit.blocked,false);
  }
});

test("Shizukuishi trip notes use the uphill cutoff and follow same-day exceptions",()=>{
  const vm=require("node:vm"),fs=require("node:fs");
  const date="2027-01-21",stamp=date+"T15:10:00+09:00";
  const ctx=vm.createContext({japanDate:()=>date,Date:class extends Date{static now(){return Date.parse(stamp)}}});
  for(const file of ["lift-hours","goryu-lifts","daily-picks"])
    vm.runInContext(fs.readFileSync("data/"+file+".js","utf8"),ctx);
  const api=vm.runInContext("dailyPicks",ctx);
  const id="shizukuishi",name="ロープウェー";
  const row=calendar.schedule(id,date).find(r=>r.name===name);
  const lift=()=>api.liftLine(id,date,name,row);
  assert.equal(lift().last,"15:30");
  assert.equal(lift().lastDown,"16:00");
  assert.equal(api.windowFor(null,drive,settings,"",lift()).end,15*60+30);
  const area={id,updated:stamp,asOfCheck:true,rows:[[name,"運行中",""]],
    hours:{[name]:["08:30","16:00"]},lastBoarding:{[name]:["15:00","15:45"]}};
  api.setReport({checked:stamp,areas:[area]});
  assert.equal(lift().last,"15:00");
  assert.equal(lift().lastDown,"15:45");
  assert.equal(lift().blocked,true);
  assert.equal(api.liftLine(id,"2027-01-22",name,row).last,"15:30");
  area.lastBoarding[name]=null;
  assert.equal(lift().last,undefined);
  assert.equal(lift().lastDown,undefined);
});
