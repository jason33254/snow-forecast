const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const vm = require("node:vm");
const src = ["weather","pressure-wind","elevation","lift-wind-snapshot"].map(n =>
  fs.readFileSync("data/"+n+".js","utf8")).join("\n");
const html = fs.readFileSync("index.html","utf8");
const api = vm.runInNewContext(src+"\n"+html.slice(html.indexOf("function fmtWind("),html.indexOf("function riskBadge"))+
  "\n({elevationCache,fmtWind,liftWind,liftRisk,liftDetails,parseElevationForecast,liftWindSnapshot})",
  {skiForecast:{enrich:days=>days},state:{pastDays:1,allDates:["past","today","next"]}});
const {liftWind:w,liftWindSnapshot:s} = api;

test("Wind and shared gust bands, including calm base and exposed summit",()=>{
  assert.equal(w.grade(29.9,44.9),0);
  assert.equal(w.grade(30,0),1);
  assert.equal(w.grade(50,0),2);
  assert.equal(w.grade(0,45),1);
  assert.equal(w.grade(0,65),2);
  assert.equal(w.grade(null,0),-1);
  assert.equal(w.grade(20,null),-1);
  const a=w.assess([21.5,32,52],28);
  assert.deepEqual([...a.levels],[0,1,2]);
  assert.equal(a.risk,2);
  assert.equal(w.assess([20,20,20],15,2).risk,-1);
  assert.equal(w.assess([20,20,null],68,4).risk,2);
});

test("GFS snapshot has aligned rows for all mapped elevations",()=>{
  assert.equal(s.dates.length,7);
  for (const r of require("../snow_data.json").resorts) {
    if(!Number.isFinite(r.base_m)||!Number.isFinite(r.summit_m))continue;
    assert.equal(s.rows[r.id]?.length,7,r.id);
    for (const row of s.rows[r.id]) {
      assert.equal(row.length,5);
      assert.ok(row.every(v=>v===null || Number.isFinite(v)&&v>=0));
    }
  }
});

test("Live refresh matches the JST date, ignores stale profiles and retains strong site warnings",()=>{
  const r={id:"demo",all_wind_kmh:[70,21.5,20]};
  s.generated=new Date().toISOString();
  s.dates=["next","today"];
  s.rows.demo=[[5,6,7,10,0],[21.5,30,52,40,0]];
  assert.equal(api.liftRisk(r,0),-1);
  assert.equal(api.liftRisk(r,1),2);
  assert.equal(api.liftRisk(r,2),0);
  s.generated="2020-01-01";
  assert.equal(api.liftRisk(r,1),-1);
  r.all_wind_kmh[1]=55;
  assert.equal(api.liftRisk(r,1),2);
});

test("Hourly gusts use exact JST stamps and daily gust peak is independent of wind peak",()=>{
  const d="2026-12-24", hours=Array.from({length:24},(_,i)=>d+"T"+String(i).padStart(2,"0")+":00");
  const heights=[750,1213,1676];
  const rows=heights.map(elevation=>({elevation,utc_offset_seconds:32400,
    daily:{time:[d],snowfall_sum:[0]},hourly:{time:hours,wind_speed_10m:hours.map((_,i)=>i===9?21.5:10),wind_direction_10m:hours.map(()=>90)}}));
  const data={utc_offset_seconds:32400,hourly_units:{wind_gusts_10m:"km/h"},
    hourly:{time:[hours[12],hours[11]],wind_gusts_10m:[70,32]}};
  const [day]=api.parseElevationForecast(rows,heights,[d],data);
  assert.equal(day.values[0].maximum.time,"09:00");
  assert.equal(day.values[0].gust,70);
  assert.equal(day.hours[12].values[2].gust,70);
  assert.equal(day.hours[10].values[0].gust,null);
  assert.equal(day.values[2].partial,true);
  data.hourly_units.wind_gusts_10m="m/s";
  assert.equal(w.gusts(data).size,0);
});

test("Daily Appi risk follows fresh summit maximum, expires and preserves thresholds",()=>{
  const r={id:"appi-test"}, entry={status:"ready",started:Date.now(),days:[{date:"today",
    values:[20,30,50.97].map(speed=>({maximum:{speed},gust:20}))}]};
  api.elevationCache.set(r.id,entry);
  assert.equal(api.liftDetails(r,1).risk,2);
  entry.started-=31*60000;
  assert.equal(api.liftDetails(r,1).risk,-1);
  assert.equal(api.fmtWind(49.9),"<50 km/h");
  assert.equal(api.fmtWind(50),"50 km/h");
});

test("ICON only fills terrain-blocked levels with an aligned, bracketed profile",()=>{
  const wind=vm.runInNewContext(src+"\npressureWind");
  const time="2026-12-28T11:00";
  const profile=elevation=>({latitude:36.61,longitude:137.83,elevation,utc_offset_seconds:32400,
    hourly_units:{surface_pressure:"hPa",wind_speed_10m:"km/h",wind_direction_10m:"°",
      wind_speed_850hPa:"km/h",wind_direction_850hPa:"°",geopotential_height_850hPa:"m"},
    hourly:{time:[time],surface_pressure:[880],wind_speed_10m:[10],wind_direction_10m:[0],
      wind_speed_850hPa:[30],wind_direction_850hPa:[0],geopotential_height_850hPa:[1480]}});
  const g=profile(1354);
  g.icon=profile(1070);
  const read=(height=1213)=>wind.atHeight(wind.columns(g).get(time),height);
  assert.equal(read().model,"ICON");
  assert.ok(Math.abs(read().speed-16.65)<0.01);
  assert.equal(read(1400).model,undefined);
  assert.equal(read(900).surfaceFallback,true);
  g.icon.hourly.time=["2026-12-28T12:00"];
  assert.equal(read().surfaceFallback,true);
  g.icon.hourly.time=[time];
  g.icon.hourly.geopotential_height_850hPa=[1800];
  assert.equal(read().surfaceFallback,true);
});

test("daily gusts and rain/snow split include the ending midnight, instant wind belongs to the new day",()=>{
  const dates=["2026-12-31","2027-01-01"],heights=[750,1213,1676];
  const time=Array.from({length:49},(_,i)=>new Date(Date.parse(dates[0]+"T00:00Z")+i*3600000).toISOString().slice(0,16));
  const values=(normal,midnight)=>time.map((_,i)=>i===24?midnight:normal);
  const rows=heights.map((elevation,k)=>({elevation,utc_offset_seconds:32400,
    daily:{time:dates,snowfall_sum:[k===2?3:0,0]},hourly_units:{wind_gusts_10m:"km/h"},
    hourly:{time,wind_speed_10m:values(8,45),wind_direction_10m:values(90,90),
      wind_gusts_10m:values(25,90),rain:values(0,k===0?5:0),showers:values(0,0),snowfall:values(0,k===2?3:0)}}));
  const [day,next]=api.parseElevationForecast(rows,heights,dates,rows[0]);
  assert.equal(day.hours.length,24);
  assert.equal(day.values[0].maximum.speed,8);
  assert.equal(next.values[0].maximum.speed,45);
  assert.equal(day.values[0].gust,90);
  assert.equal(next.values[0].gust,25);
  assert.equal(day.split,true);
  assert.equal(next.split,false);
  assert.equal(next.values[0].rain,false);
  assert.equal(next.values[0].partial,false);
  time.pop();
  const last=api.parseElevationForecast(rows,heights,dates,rows[0])[1];
  assert.equal(last.values[0].partial,true);
  assert.equal(last.values[0].rainComplete,false);
});
