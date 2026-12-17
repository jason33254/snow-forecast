const {test} = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const vm = require("node:vm");
const html = fs.readFileSync(require.resolve("../index.html"), "utf8");
function dashboard() {
  const state = {
    lang:"en", pastDays:3, allDates:Array.from({length:17}, (_,i)=> "2027-01-"+String(i+1).padStart(2,"0")),
    timeframe:"forecast14", windowMode:"all_active", mapAnim:{active:false}, allResorts:[]
  };
  const ctx = vm.createContext({state, t:key=>key, mapHours:null, windyCtrl:{},
    modelsReady:true, SOURCE_INFO:{jma:{}, metno:{}}, renderAll:()=>{}});
  vm.runInContext(fs.readFileSync(require.resolve("../data/weather.js"),"utf8"),ctx);
  for (const name of ["isSingleDay","getActiveDates","getActiveDayIndices","snowTotal",
    "applySourceToResort","getWindowSnow","getMapResortVal","getPowderQuality","weatherIconSvg",
    "markWindyDirty","setWeatherSource","fmtSnow"]) {
    vm.runInContext(html.match(new RegExp("(?:async )?function "+name+"\\([\\s\\S]*?\\n    }"))[0],ctx);
  }
  vm.runInContext(html.match(/function getForecastDates\(\)[\s\S]*?(?=function getActiveDates\()/)[0],ctx);
  return ctx;
}

test("partial model totals are unavailable while reported days and zero snow remain selectable", async()=>{
  const d=dashboard(), s=d.state;
  const r={models:{jma:Array(13).fill(2).concat(0,null,null,null),metno:Array(17).fill(0)}};
  s.allResorts=[r];
  await d.setWeatherSource("jma");
  assert.equal(d.windyCtrl.dirtyField,true);
  assert.equal(r.total_7d_cm,14);
  assert.equal(r.total_14d_cm,null);
  assert.equal(d.getWindowSnow(r),null);
  assert.equal(d.fmtSnow(d.getMapResortVal(r)),"—");
  assert.equal(d.getMapResortVal(r,16,"cum"),null);
  assert.equal(d.getWindowSnow(r,"day:10"),0);
  assert.equal(d.getWindowSnow(r,"day:11"),null);
  s.timeframe="trip";
  s.dayIndex=4;
  assert.equal(d.getWindowSnow(r),2);
  await d.setWeatherSource("metno");
  assert.equal(r.total_14d_cm,0);
  assert.equal(r.past_72h_cm,null);
  s.timeframe="past72";
  assert.equal(d.getMapResortVal(r),null);
});

test("powder rating requires forecast inputs, including a valid freezing level",()=>{
  const d=dashboard();
  const r={peak_day_idx:0,tmax_c:[-6],tmin_c:[-8],forecast_elev_m:900,total_7d_cm:10,freezing_level_m:[null]};
  assert.equal(d.getPowderQuality(r).label,"animNoData");
  r.freezing_level_m=[0];
  assert.equal(d.getPowderQuality(r).cls,"quality-primary");
  r.tmin_c=[null];
  assert.equal(d.getPowderQuality(r).label,"animNoData");
});

test("daily icons reflect snow and preserve hazardous WMO conditions",()=>{
  const d=dashboard();
  for (const [codes,label] of [[[95,96,99],"Storm"],[[56,57,66,67],"Freezing rain"],[[45,48],"Fog"]]) {
    for(const code of codes) assert.ok(d.weatherIconSvg(code).includes('aria-label="'+label+'"'));
  }
  assert.match(d.weatherIconSvg(0,17,2),/aria-label="Snow"/);
  assert.match(d.weatherIconSvg(95,17,2),/aria-label="Storm"/);
  assert.match(d.weatherIconSvg(null),/aria-label="Unknown"/);
});
