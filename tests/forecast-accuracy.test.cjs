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
    "markWindyDirty","setWeatherSource","fmtSnow","hourlyFresh","ensureHourlyForecastData","getMapScaleMax","rankRegions","getPosterData","fmtTemp","snowLimit","windChillLabel","windowDepth","windowGain","forecastZones"]) {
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

test("hour-ending JST intervals retain fractional snowfall and expire on refresh, rollover or TTL", async()=>{
  const d=dashboard(), resort={id:"appi"};
  let now=Date.parse("2026-12-17T23:20+09:00"), requests=0;
  d.Date={now:()=>now};
  d.state.trialData={};
  d.japanDate=(offset=0,anchor=now)=>new Date(anchor+32400000+offset*86400000).toISOString().slice(0,10);
  d.renderDetailPanels=()=>{};
  d.fetch=async url=>{
    assert.match(url,/forecast_days=4/);
    requests++;
    const time=Array.from({length:96},(_,i)=>d.japanDate(Math.floor(i/24))+"T"+String(i%24).padStart(2,"0")+":00");
    const snow=time.map((_,i)=>i===0 ? 100 : i%24 ? 0.04 : 1);
    return {ok:true,json:async()=>({hourly:{time,snowfall_jma_seamless:snow,
      snowfall_gfs_seamless:snow.map(v=>v+0.02),temperature_2m_best_match:time.map((_,i)=>i)}})};
  };
  const load=()=>d.ensureHourlyForecastData(resort);
  await load();
  const h=d.state.trialData.appi.hourly;
  assert.equal(h.times[0],"2026-12-17T01:00");
  assert.equal(h.times.at(-1),"2026-12-20T00:00");
  assert.equal(h.temp[0],1);
  for(const start of [0,24,48]){
    assert.equal(d.snowTotal(h.models.jma.slice(start,start+24)),1.9);
    assert.equal(d.snowTotal(h.models.consensus.slice(start,start+24)),2.2);
  }
  now+=29*60000;
  await load();
  assert.equal(requests,1);
  now+=60000;
  await load();
  assert.equal(requests,2);
  now+=10*60000;
  await load();
  assert.equal(requests,3);
  d.state.trialData={};
  const obsolete=load();
  d.state.trialData={};
  await obsolete;
  assert.equal(d.state.trialData.appi,undefined);
});

test("cumulative scale only uses continuous readings inside the playback period",()=>{
  const d=dashboard(),s=d.state;
  s.mapAnim={active:true,mode:"cum"};
  s.resorts=[{raw_all_17d_cm:[10,20,30,1,2,3,4,5,6,7,8,null,90]}];
  d.playbackDays=()=>s.allDates.slice(3,10);
  assert.equal(d.getMapScaleMax(),28);
  d.playbackDays=()=>s.allDates.slice(3);
  assert.equal(d.getMapScaleMax(),36);
  d.playbackDays=()=>s.allDates.slice(0,3);
  assert.equal(d.getMapScaleMax(),60);
});

test("seven-day poster uses complete totals and includes actual zero",()=>{
  const d=dashboard(),s=d.state;
  s.posterMode="7day";
  const list=[0,null,.14].map(v=>({raw_all_17d_cm:Array(17).fill(v)}));
  Object.assign(d,{posterScopes:()=>[{list}],getWindowTitleShort:()=>"",nightLabel:()=>"",
    wording:x=>x,parseDateInfo:()=>({short:""}),liftRisk:()=>0,getSourceShort:()=>""});
  assert.deepEqual(Array.from(d.getPosterData().rows,x=>x.amount),[1,0]);
});

test("overnight leaderboard includes today before 08:00 JST and advances at 08:00",()=>{
  const d=dashboard();
  d.skiForecast=require("../data/ski-forecast.js");
  d.nightRank={totals:new Map()};
  d.setTimeout=()=>0;
  d.clearTimeout=()=>{};
  const start=Date.parse("2026-12-31T16:00Z");
  const time=Array.from({length:128},(_,i)=>new Date(start+i*3600000).toISOString().slice(0,16));
  const data={time,resorts:{appi:{snowfall:time.map((_,i)=>i<=16?1:2)}}};
  vm.runInContext(html.match(/function updateNights\(data\)[\s\S]*?\n    }/)[0],d);
  d.Date={parse:Date.parse,now:()=>Date.parse("2027-01-01T04:00+09:00")};
  d.updateNights(data);
  assert.equal(d.nightRank.day,"2027-01-01");
  assert.equal(d.nightRank.totals.get("appi"),16);
  d.Date.now=()=>Date.parse("2027-01-01T08:00+09:00");
  d.updateNights(data);
  assert.equal(d.nightRank.day,"2027-01-02");
  assert.equal(d.nightRank.totals.get("appi"),32);
});

test("extended chart follows actual model coverage and depth window",()=>{
  const d=dashboard();
  const r={base_depth_cm:10,depth_7d_max_cm:14,depth_14d_max_cm:22,
    models:{jma:Array(12).fill(0),metno:Array(13).fill(1)}};
  assert.equal(d.forecastZones(r,14).last,"Days 11–14");
  r.models.metno[12]=null;
  assert.equal(d.forecastZones(r,14).first,"Days 1–9");
  assert.equal(d.windowDepth(r),22);
  assert.equal(d.windowGain(r),12);
  d.state.timeframe="forecast";
  assert.equal(d.windowDepth(r),14);
});

test("round signed values, snow thresholds and wind chill in the selected unit",()=>{
  const d=dashboard();
  d.state.unit="metric";
  assert.equal(d.fmtTemp(0.2),"0°C");
  assert.equal(d.windChillLabel(-20,50),"Wind chill -35°C");
  assert.equal(d.windChillLabel(null,50),"");
  d.state.unit="imperial";
  assert.equal(d.fmtSnow(0),"0 in");
  assert.equal(d.snowLimit(3),d.fmtSnow(3));
  assert.match(d.windChillLabel(-20,50),/°F$/);
});
test("use marked surface wind below model terrain only with a real surface observation",()=>{
  const ctx=dashboard();
  const wind=vm.runInContext(fs.readFileSync(require.resolve("../data/pressure-wind.js"),"utf8")+"\npressureWind",ctx);
  const ground={z:910,speed:20,bearing:90,surface:true};
  assert.equal(wind.atHeight([ground],650).surfaceFallback,true);
  assert.equal(wind.atHeight([{...ground,surface:false}],650).speed,undefined);
  assert.equal(wind.atHeight([ground],1200).speed,undefined);
});

test("JMA mixed precipitation and blowing snow translate as phrases", () => {
  const translate = vm.runInNewContext("("+html.slice(html.indexOf("function translateJmaWeather("),html.indexOf("function renderJmaBulletinHtml("))+")");
  assert.match(translate("所により 雨か雪","en"),/Locally rain or snow/);
  assert.equal(translate("雪か雨","en"),"Snow or rain");
  assert.equal(translate("雪 で ふぶく","zh"),"降雪伴吹雪");
  assert.equal(translate("雪 で ふぶく","ja"),"雪 で ふぶく");
});

test("region ranking groups the entire eligible list before truncating, excluding missing values but retaining zero",()=>{
  const d=dashboard(),s=d.state;
  const resort=(region,v)=>({region,raw_all_17d_cm:Array(17).fill(v)});
  const list=[...Array.from({length:11},()=>resort("Hokkaido",5)),resort("Nagano / Hakuba",4),resort("Hokkaido",0),resort("Nagano / Hakuba",null)];
  Object.assign(d,{posterPeaks:require("../data/poster-peaks.js"),posterScopes:()=>[{regional:true,list,peak:"Fuji",national:true}],getWindowTitleShort:()=>"",nightLabel:()=>"",
    wording:x=>x,parseDateInfo:()=>({short:""}),liftRisk:()=>0,getSourceShort:()=>"",
    getRegionDisplayLabel:r=>r.id,REGIONS:[{id:"Hokkaido"},{id:"Nagano / Hakuba"}]});
  s.posterMode="day";
  s.regionalDay=s.allDates[4];
  list[11].raw_all_17d_cm[4]=8;
  const {rows,badge,scope}=d.getPosterData();
  assert.equal(scope.peak,"Shirouma");
  assert.equal(scope.national,false);
  assert.equal(badge,s.regionalDay);
  assert.deepEqual(Array.from(rows,x=>[x.region,x.amount,x.count]),[["Nagano / Hakuba",8,1],["Hokkaido",5,12]]);
  assert.match(rows[1].stats,/4\.6 cm/);
  s.posterMode="7day";
  assert.deepEqual(Array.from(d.getPosterData().rows,x=>x.amount),[35,32]);
  assert.equal(d.getPosterData().scope.peak,"Yotei");
  d.posterScopes=()=>[{id:"all",list,peak:"Fuji",national:true}];
  const national=d.getPosterData();
  assert.equal(national.scope,national.scopes[0]);
  assert.equal(national.scope.peak,"Yotei");
  assert.equal(national.scope.national,false);
  assert.equal(national.rows.length,10);
  list[11].raw_all_17d_cm.fill(5);
  for(const mode of [{id:"all"},{regional:true}]){
    d.posterScopes=()=>[{...mode,list,peak:"Fuji",national:true}];
    list[0].raw_all_17d_cm.fill(5);
    assert.equal(d.getPosterData().scope.peak,"Fuji");
    assert.equal(d.getPosterData().scope.national,false);
    list[0].raw_all_17d_cm.fill(6);
    assert.equal(d.getPosterData().scope.peak,"Yotei");
  }
  for(const r of list)r.raw_all_17d_cm.fill(0);
  assert.equal(d.getPosterData().scope.peak,"Fuji");
  list.length=0;
  assert.equal(d.getPosterData().scope.peak,"Fuji");
  assert.equal(d.getPosterData().scope.national,true);
});

test("JST rollover keeps dated forecasts, leaves gaps, then expires stale readings",()=>{
  const d=dashboard(), s=d.state, notice={};
  d.document={getElementById:()=>notice};
  d.wording=(_,en)=>en;
  let today=5;
  d.japanDate=(delta=0,anchor=Date.UTC(2027,0,today))=>new Date(anchor+32400000+delta*86400000).toISOString().slice(0,10);
  for(const name of ["alignMetnoDates","hydrateResort","updateForecastNotice","alignForecastWindow"])
    vm.runInContext(html.match(new RegExp("function "+name+"\\([\\s\\S]*?\\n    }"))[0],d);
  s.forecastOrigin=s.allDates[3];
  const r={models:{consensus:Array.from({length:17},(_,i)=>i)}};
  s.allResorts=[r];
  d.alignForecastWindow();
  assert.equal(s.allDates[3],"2027-01-05");
  assert.equal(r.models.consensus[2],null);
  assert.equal(r.models.consensus[3],4);
  assert.equal(r.models.consensus[16],null);
  today=24;
  d.alignForecastWindow();
  assert.ok(s.forecastExpired && !notice.hidden);
  assert.ok(r.models.consensus.every(x=>x===null));
});

test("forecast age uses JST generation time, independent of resort status refresh",()=>{
  const d=dashboard(), notice={};
  d.document={getElementById:()=>notice};
  d.wording=(_,en)=>en;
  vm.runInContext(html.match(/function updateForecastNotice\([\s\S]*?\n    }/)[0],d);
  const today="2027-01-01", now=Date.parse("2027-01-01T18:00:00+09:00");
  Object.assign(d.state,{forecastOrigin:today,generatedAt:today+" 00:00 JST"});
  d.updateForecastNotice(today,now-10*3600000-1);
  assert.ok(notice.hidden);
  d.updateForecastNotice(today,now-10*3600000);
  assert.match(notice.textContent,/06:00 JST forecast is overdue/);
  assert.ok(d.state.forecastDelayed);
  d.state.generatedAt=today+" 07:15 JST";
  d.updateForecastNotice(today,now+2*3600000-1);
  assert.ok(notice.hidden);
  d.updateForecastNotice(today,now+2*3600000);
  assert.match(notice.textContent,/18:00 JST forecast is overdue/);
  d.state.generatedAt=today+" 00:00 JST";
  d.updateForecastNotice(today,now);
  assert.match(notice.textContent,/18 hours old.*00:00 JST/);
  d.state.generatedAt=today+" 18:00 JST";
  d.updateForecastNotice(today,now);
  assert.ok(notice.hidden);
  assert.equal(d.state.forecastDelayed,false);
  d.state.refreshFailed=true;
  d.updateForecastNotice(today,now);
  assert.match(notice.textContent,/Live refresh failed.*18:00 JST/);
  d.state.refreshFailed=false;
  d.state.generatedAt="";
  d.updateForecastNotice(today,now);
  assert.match(notice.textContent,/verified/);
  d.state.forecastExpired=true;
  d.updateForecastNotice(today,now);
  assert.match(notice.textContent,/expired/);
});
