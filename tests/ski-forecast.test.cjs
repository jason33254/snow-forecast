const {test}=require('node:test');
const assert=require('node:assert/strict');
const {total,quality,best}=require('../data/ski-forecast.js');

const date="2027-01-01";
const sample={snow:0,high:-5,rain:false,rainComplete:true,code:1,speed:15,visibility:8000};
const at=h=>Date.parse(date+'T'+h+':00+09:00');
function forecast(overrides={}){
  return {hours:Array.from({length:24},(_,h)=>({
    date:date+'T'+String(h).padStart(2,'0')+':00',
    values:Array.from({length:3},()=>({...sample,...overrides}))
  }))};
}

test("JST overnight, morning and afternoon use disjoint ending hours across New Year",()=>{
  const seen=[];
  const read=time=>{seen.push(time);return .25;};
  assert.equal(total(date,'night',read),4);
  assert.equal(seen[0],"2026-12-31T17:00");
  assert.equal(seen.at(-1),"2027-01-01T08:00");
  assert.equal(total(date,'morning',read),1);
  assert.equal(total(date,'afternoon',read),1);
  assert.equal(seen.at(-1),"2027-01-01T16:00");
  assert.equal(new Set(seen).size,24);
});
test("a missing hour never becomes zero new snow",()=>{
  assert.equal(total(date,'night',t=>t.endsWith('T04:00')?null:0),null);
  assert.equal(total(date,'night',()=>0),0);
});
test("snow estimates distinguish thaw, refreeze and precipitation",()=>{
  for(const [v,key] of [[{snow:1},'powder'],[{snow:1,high:-1},'fresh'],[{snow:1,high:0},'wet'],
      [{snow:1,rain:true},'mixed'],[{rain:true},'rain'],[{high:1},'thaw'],[{high:null},'unknown'],
      [{rainComplete:false},'unknown']]){
    assert.equal(quality({...sample,...v},[]),key);
  }
  assert.equal(quality(sample,[{high:1}]),'ice');
  assert.equal(quality(sample,[{rain:true}]),'ice');
  assert.equal(quality(sample,[]),'dry');
});
test("a 3-hour suggestion excludes past times and considers summit wind",()=>{
  const day=forecast();
  day.hours[9].values[2].speed=55;
  assert.equal(best(day,at('07')).start,10);
  assert.equal(best(day,at('12')).start,12);
  assert.equal(best(day,at('14')).reason,'passed');
});
test("low visibility, heavy snow, storms, ice, rain and high wind can rule out all slots",()=>{
  for(const v of [{speed:50},{visibility:480},{snow:3},{code:95},{code:66},{rain:true},{high:-27}]){
    assert.equal(best(forecast(v),at('07')).reason,'weather');
  }
  assert.equal(best(forecast({speed:undefined}),at('07')).reason,'missing');
  assert.equal(best(forecast({visibility:null}),at('07')).visibility,null);
});
test("gusts exclude high-risk windows and prefer a calmer slot",()=>{
  assert.equal(best(forecast({gust:65}),at("07")).reason,"weather");
  const day=forecast();
  // A gust labelled 09:00 is for 08:00–09:00. It should not veto 09:00–12:00.
  day.hours[9].values[2].gust=65;
  assert.equal(best(day,at("07")).start,9);
  day.hours[10].values[2].gust=45;
  assert.equal(best(day,at("07")).start,10);
});

test("Summit whiteout vetoes a clear mid station and missing gusts differ from calm",()=>{
  const day=forecast({gust:0});
  const calm=best(day,at("07")), missing=best(forecast(),at("07"));
  assert.equal(calm.gust,0);
  assert.equal(missing.gust,null);
  assert.ok(missing.gustIncomplete && missing.penalty>calm.penalty);
  for(const h of day.hours)h.values[2].visibility=400;
  assert.equal(best(day,at("07")).reason,"weather");
});
