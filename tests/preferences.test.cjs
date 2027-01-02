const {test}=require("node:test");
const assert=require("node:assert/strict");
const vm=require("node:vm");
const html=require("node:fs").readFileSync(require.resolve("../index.html"),"utf8");
const source=html.slice(html.indexOf("function decodePlans("),html.indexOf("function applyPlans("));
function load(raw) {
  const db=new Map([["plans",raw]]);
  const localStorage={getItem:key=>db.get(key),setItem:(key,val)=>db.set(key,val)};
  const read=vm.runInNewContext(source+"\nreadPlans",{localStorage,storageKey:"plans",tripTransport:require("../data/trip-transport.js"),stayLocation:require("../data/stay-location.js")});
  return {db,read};
}
test("malformed plans are backed up once and no longer block saving",()=>{
  for(const raw of ["{broken","null",'{"saved":42,"trips":[null]}']) {
    const {db,read}=load(raw);
    const next=read();
    assert.equal(JSON.stringify(next),'{"saved":[],"trips":[]}');
    assert.equal([...db.values()][1],raw);
    next.saved.push("appi");
    db.set("plans",JSON.stringify(next));
    assert.equal(read().saved[0],"appi");
    assert.equal(db.size,2);
  }
});
test("preserve healthy stays and favourites if a trip entry is damaged",()=>{
  const {read}=load('{"saved":["appi"],"trips":[null],"stays":[{"start":"2027-01-17","end":"2027-01-18"}]}');
  const plan=read();
  assert.equal(plan.saved[0],"appi");
  assert.equal(plan.stays.length,1);
  assert.equal(plan.trips.length,0);
});

test("recover invalid pins, dates, duplicate ids and orphaned transport without losing valid rows",()=>{
  const date="2027-01-17",ref=date+"/appi";
  const raw=JSON.stringify({saved:[],trips:[{date,resort:"appi"},{date:"2027-02-30",resort:"appi"}],
    stays:[{id:"h",start:date,end:"2027-01-18",confirmed:true,pin:[0,0]},
      {id:"h",start:"2027-01-18",end:"2027-01-19",confirmed:true,pin:[39,141]},
      {start:date,end:date}],transport:{bad:{},[ref]:{mode:"transit",start:"25:00",end:"16:00"}}});
  const {read,db}=load(raw), next=read();
  assert.equal(next.trips.length,1);
  assert.equal(next.stays.length,2);
  assert.notEqual(next.stays[0].id,next.stays[1].id);
  assert.equal(next.stays[0].confirmed,false);
  assert.equal(next.stays[1].confirmed,true);
  assert.deepEqual(next.transport,{[ref]:{mode:"transit",end:"16:00"}});
  assert.equal([...db.values()][1],raw);
  assert.equal(JSON.stringify(read()),JSON.stringify(next));
  assert.equal(db.size,2);
});

test("recover malformed daily shortlists without losing valid dates",()=>{
  const {read}=load(JSON.stringify({saved:[],trips:[],shortlists:{
    "2027-01-20":["appi"],"2027-02-30":["x"],bad:[], "2027-02-19":["a","a"],"2027-02-20":[null]
  }}));
  assert.equal(JSON.stringify(read().shortlists),'{"2027-01-20":["appi"]}');
});

const backupSource=require("node:fs").readFileSync(require.resolve("../data/plan-backup.js"),"utf8");
function storageFixture(overrides={}){
  const db=new Map();
  const localStorage={
    getItem:k=>db.get(k)??null,
    setItem:(k,v)=>db.set(k,v)
  };
  const vault=vm.runInNewContext(source+"\n"+backupSource+"\nplanBackup",{
    storageKey:"plans",localStorage,wording:s=>s,document:{getElementById:()=>({})},...overrides
  });
  return {db,vault,localStorage};
}
test("a missing key recovers the last good snapshot but a deliberate deletion survives",()=>{
  const {db,vault}=storageFixture();
  const plan={saved:["appi"],trips:[]};
  vault.save(plan,null);
  db.delete("plans");
  vault.recover();
  assert.deepEqual(JSON.parse(db.get("plans")),plan);
  const empty={saved:[],trips:[]};
  vault.save(empty,db.get("plans"));
  vault.recover();
  assert.deepEqual(JSON.parse(db.get("plans")),empty);
  db.set("plans","{broken");
  vault.recover();
  assert.deepEqual(JSON.parse(db.get("plans")),empty);
  assert.ok([...db.values()].includes("{broken"));
});
test("a resumed tab recovers its itinerary if both local keys were evicted before the mirror finished",()=>{
  const {db,vault}=storageFixture();
  const plan={saved:[],trips:[],journeys:[{id:"x",days:["2027-01-16"],areas:["Iwate"]}]};
  vault.save(plan,null);
  db.clear();
  assert.throws(()=>vault.save({saved:[],trips:[]},null));
  vault.recover();
  assert.deepEqual(JSON.parse(db.get("plans")),plan);
});
test("five distinct versions survive reloads and stale restore cannot overwrite a newer save",()=>{
  const {db,vault}=storageFixture();
  for(let i=0;i<8;i++){
    vault.save({saved:[String(i)],trips:[]},db.get("plans")??null);
    vault.remember(db.get("plans"));
  }
  assert.deepEqual(JSON.parse(db.get("plans-versions")).map(v=>JSON.parse(v.raw).saved[0]),["7","6","5","4","3"]);
  const latest=db.get("plans");
  assert.throws(()=>vault.save({saved:[],trips:[]},null));
  assert.equal(db.get("plans"),latest);
});
test("storage failures keep the original and block edits until a successful read",()=>{
  const {db,vault,localStorage}=storageFixture();
  vault.save({saved:["appi"],trips:[]},null);
  const original=db.get("plans");
  vault.unavailable();
  assert.throws(()=>vault.guard());
  vault.remember(original);
  vault.guard();
  localStorage.setItem=()=>{throw new Error("quota")};
  assert.throws(()=>vault.save({saved:[],trips:[]},original));
  assert.equal(db.get("plans"),original);
});

test("a journey with no selected resort is retained beyond five favourite-only saves",()=>{
  const {db,vault}=storageFixture();
  const plan={saved:[],trips:[],journeys:[{id:"week",areas:["Iwate"],days:["2027-01-17"]}]};
  vault.save(plan,null);
  for(let i=0;i<7;i++){
    vault.save({saved:[String(i)],trips:[],driveDays:{"2027-02-23":{flight:"17:15"}}},db.get("plans"));
  }
  assert.deepEqual(JSON.parse(db.get("plans-protected")).raw,JSON.stringify(plan));
  assert.ok(JSON.parse(db.get("plans-versions")).every(v=>!JSON.parse(v.raw).journeys));
  vault.recover();
  assert.deepEqual(JSON.parse(db.get("plans")).saved,["6"]);
  db.delete("plans");
  db.delete("plans-versions");
  vault.recover();
  assert.deepEqual(JSON.parse(db.get("plans")),plan);
});

test("the first edit waits for IndexedDB and a late connection cannot replace an unread copy",()=>{
  const req={}, nodes={};
  let timeout;
  const {db,vault}=storageFixture({
    indexedDB:{open:()=>req},
    document:{getElementById:id=>nodes[id]??={addEventListener(){},classList:{toggle(){}}}},
    planCloud:{install(){},saved(){}},
    setTimeout:callback=>{timeout=callback},clearTimeout(){},
    syncPlans:()=>{vault.recover();vault.remember(db.get("plans")??null)}
  });
  vault.install();
  const saved={saved:["appi"],trips:[]};
  assert.equal(vault.loading(),true);
  assert.throws(()=>vault.save(saved,null),/Reload/);
  assert.throws(()=>vault.remember(JSON.stringify(saved)),/Reading/);
  assert.equal(db.size,0);
  timeout();
  assert.equal(vault.loading(),false);
  vault.save(saved,null);
  let closed=false;
  req.result={close:()=>{closed=true},transaction:()=>assert.fail("late database used")};
  req.onsuccess();
  assert.equal(closed,true);
  assert.deepEqual(JSON.parse(db.get("plans")),saved);
  assert.match(nodes["backup-state"].textContent,/額外副本不可用/);
});

test("QA-099: a newer in-memory itinerary beats stale local history after quota failure",()=>{
  const {db,vault,localStorage}=storageFixture();
  const older={saved:[],trips:[{id:"iwate",date:"2027-01-18",resort:"appi"}]};
  const newer={...older,trips:[...older.trips,{id:"hkd",date:"2027-02-21",resort:"sahoro"}]};
  vault.save(older,null);
  const write=localStorage.setItem;
  localStorage.setItem=(k,v)=>{
    if(k==="plans-versions") throw new Error("quota");
    write(k,v);
  };
  vault.save(newer,db.get("plans"));
  assert.equal(JSON.parse(db.get("plans-versions"))[0].raw, JSON.stringify(older));
  db.delete("plans");
  vault.recover();
  assert.deepEqual(JSON.parse(db.get("plans")),newer);
});

test("QA-099: a deliberate deletion gets a new revision even with a frozen clock",()=>{
  const {db,vault}=storageFixture({Date:class extends Date{static now(){return 12000;}}});
  const plan={saved:["appi"],trips:[]};
  vault.save(plan,null);
  const before=JSON.parse(db.get("plans-versions"))[0];
  vault.save({saved:[],trips:[]},db.get("plans"));
  const after=JSON.parse(db.get("plans-versions"))[0];
  assert.equal(before.at,after.at);
  assert.ok(after.revision>before.revision);
  db.delete("plans");
  vault.recover();
  assert.deepEqual(JSON.parse(db.get("plans")),{saved:[],trips:[]});
});

test("QA-099: a clear still wins if its history write fails before the mirror catches up",()=>{
  const {db,vault,localStorage}=storageFixture({Date:class extends Date{static now(){return 12000;}}});
  const plan={saved:[],trips:[{id:"iwate",date:"2027-01-18",resort:"appi"}]};
  vault.save(plan,null);
  const write=localStorage.setItem;
  localStorage.setItem=(key,value)=>{
    if(key==="plans-versions")throw new Error("quota");
    write(key,value);
  };
  const empty={saved:[],trips:[]};
  vault.save(empty,db.get("plans"));
  db.delete("plans");
  vault.recover();
  assert.deepEqual(JSON.parse(db.get("plans")),empty);
  assert.deepEqual(JSON.parse(JSON.parse(db.get("plans-protected")).raw),plan);
});
