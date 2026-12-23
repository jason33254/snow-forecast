const test=require("node:test");
const assert=require("node:assert/strict");
const fs=require("node:fs");
const vm=require("node:vm");
const {audit,render}=require("../tools/import-transport.cjs");
const unused=require("../snow_data.json").resorts.find(r=>
  !require("../data/trip-transport.js").lookup(r.id,r.id,"2027-01-17") &&
  !require("../data/transport-imports.js").some(row=>row.id===r.id) &&
  !["kurumayama","shiga_shibutoge"].includes(r.id));
const route={
  resort_id:unused.id,official_source_url:"https://example.org/bus",
  applicable_season:"2026-2027",is_prior_season:false,
  operating_dates:{start:"2027-01-01",end:"2027-01-31"},
  service_dates:["2027-01-02","2027-01-04"],
  stops:{origin:"Test Station",destination:"Test Lodge"},
  outbound_trips:["08:00-08:45"],return_trips:["15:00-16:00","16:30-17:30"],
  last_bus_return:"16:30",approximate_arrivals:false,
  last_verified_date:"2026-01-01",fare_reservation_eligibility:"Test only"
};
test("staged routes feed lookup and last-bus selection on listed days only",()=>{
  const [row]=audit({phase1_new_42_resorts:[route]});
  assert.deepEqual(row.issues,[]);
  const transport=vm.runInNewContext(render([row.record])+fs.readFileSync(require.resolve("../data/winter-gtfs.js"),"utf8")+fs.readFileSync(require.resolve("../data/trip-transport.js"),"utf8")+"\ntripTransport");
  const times=transport.lookup(route.resort_id,"","2027-01-02");
  assert.equal(times[2],"Test Station");
  assert.equal(transport.match(times[4],"08:45","16:30").last,"16:30");
  assert.equal(transport.lookup(route.resort_id,"","2027-01-03"),undefined);
  assert.ok(transport.lookup("appi","","2027-01-17"));
});
test("reject incomplete, duplicate, rolled over, unsafe or disputed transport rows",()=>{
  for(const change of [{resort_id:"unknown"},{resort_id:"appi"},{resort_id:"shiga_shibutoge"},
    {resort_id:"kurumayama"},{return_trips:[]},{service_dates:["2027-01-32"]},
    {service_dates:[]},{last_bus_return:"15:00"},{outbound_trips:["08:00"]},
    {outbound_trips:["25:00-26:00"]},{outbound_trips:["09:00-08:00"]},
    {outbound_trips:["10:00-11:00","09:00-10:00"]},{is_prior_season:true},{verification_status:"postponed"},
    {official_source_url:"javascript:alert(1)"},{fare_reservation_eligibility:"<img>"}]){
    assert.ok(audit([{...route,...change}])[0].issues.length,JSON.stringify(change));
  }
  assert.ok(audit([route,route]).every(r=>r.issues.includes("duplicate resort")));
});
test("validate every localized label and stop pair",()=>{
  const origin={zh:"車站",en:"Station",ja:"駅"};
  const stops={origin,destination:"Hotel"};
  assert.deepEqual(audit([{...route,stops}])[0].issues,[]);
  for(const change of [
    {stops:{origin:{en:"Station"},destination:"Hotel"}},
    {stops:{origin,destination:"駅"}},
    {stops:{origin:{...origin,en:"A / B"},destination:"Hotel"}},
    {fare_reservation_eligibility:{...origin,ja:"<script>"}}
  ]) assert.ok(audit([{...route,...change}])[0].issues.length);
});
