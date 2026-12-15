const {test} = require("node:test");
const assert = require("node:assert/strict");
const {distance, compare} = require("../data/nearby-resorts.js");
const resorts = new Map(require("../snow_data.json").resorts.map(r => [r.id, r]));

test("Nozawa and Akakura Onsen qualify in either direction within the selected radius", () => {
  const a = resorts.get("nozawa"), b = resorts.get("akakura_onsen");
  const km = distance(a,b,50);
  assert.ok(km > 26 && km < 27);
  assert.equal(distance(b,a,30),km);
  assert.equal(distance(a,b,20),null);
});

test("the cross-border cap is inclusive and cannot be widened by the user radius", () => {
  const a = {pref:"Nagano",lat:0,lon:0};
  const b = {pref:"Niigata",lat:30 / 6371 * 180 / Math.PI,lon:0};
  assert.ok(Math.abs(distance(a,b,100)-30)<1e-8);
  b.lat += .001;
  assert.equal(distance(a,b,100),null);
  b.pref = "Nagano";
  assert.ok(distance(a,b,50)>30);
  assert.equal(distance(a,b,20),null);
});

test("no crossing the strait or skipping over a prefecture, even at short distances", () => {
  const a = resorts.get("kamafuseyama"), b = resorts.get("shiriuchi");
  assert.equal(distance(a,b,100),null);
  assert.equal(distance(b,a,100),null);
  assert.equal(distance(a,{...a,pref:"Hokkaido"},100),null);
  assert.equal(distance(a,{...a,pref:"Miyagi"},100),null);
  assert.equal(distance(a,{...a,pref:null},100),null);
  assert.equal(distance(a,{...a,lat:null},100),null);
});

test("local candidates take precedence, then suitability and distance break ties", () => {
  const choices = [
    {local:false,rank:95,km:8}, {local:true,rank:50,km:22},
    {local:true,rank:60,km:40}, {local:true,rank:50,km:9}
  ];
  assert.deepEqual(choices.sort(compare).map(c=>c.km),[40,9,22,8]);
});
