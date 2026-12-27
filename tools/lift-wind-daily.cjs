// Use only completed JST dates. Keep the raw evidence in Git, not in the dashboard.
const {replay,score}=require("./audit-lift-wind.cjs");
const fs=require("node:fs");
const dayMs=86400000;
const date=ms=>new Date(ms+9*3600000).toISOString().slice(0,10);
const pct=n=>n===null?"—":(100*n).toFixed(1)+"%";

function summarize(rows){
  const excluded={noForecast:0,unknownCause:0,otherCause:0,incomplete:0};
  const winds=new Map();
  let runningSeen=0;
  for(const r of rows){
    const statuses=new Set(r.observations.map(o=>o.status));
    if(statuses.has("running"))runningSeen++;
    for(const {observed,checked} of r.observations){
      if(observed && checked.slice(11,16)>="06:00" && checked.slice(11,16)<"18:00")
        winds.set(r.id+"|"+observed.at,observed.kmh);
    }
    if(![0,1,2].includes(r.forecast?.risk))excluded.noForecast++;
    else if(r.result.kind==="unverified"){
      if(statuses.has("unspecified"))excluded.unknownCause++;
      else if(["lowSnow","mechanical","maintenance","heavySnow"].some(s=>statuses.has(s)))excluded.otherCause++;
      else excluded.incomplete++;
    }
  }
  const counts=score(rows);
  return {liftDays:rows.length,scored:rows.length-counts.excluded,...counts,excludedByReason:excluded,
    runningSeen,surfaceSamples:winds.size,surfacePeakKmh:winds.size?Math.round(Math.max(...winds.values())*10)/10:null};
}

function report(records,now=Date.now()){
  const days=Array.from({length:7},(_,i)=>date(now-(7-i)*dayMs));
  const rows=records.filter(r=>days.includes(r.day));
  const ids=[...new Set(rows.map(r=>r.id))].sort();
  const resorts=list=>Object.fromEntries(ids.map(id=>[id,summarize(list.filter(r=>r.id===id))]));
  const daily=days.map(day=>{
    const list=rows.filter(r=>r.day===day);
    return {day,summary:summarize(list),byResort:resorts(list)};
  });
  const evidence=rows.map(({day,id,area,name,forecast,result,observations})=>({
    day,id,area,name,forecast,result,
    checks:observations.map(({sha,checked,status,updated,observed})=>({sha,checked,status,updated,observed}))
  }));
  return {cutoff:"06:00 JST",unit:"resort warning (risk >= 1) vs lift-day",summary:summarize(rows),byResort:resorts(rows),daily,evidence};
}

function markdown(r){
  const line=([label,v])=>[label,v.liftDays,v.scored,v.tp,v.fp,v.tn,v.fn,pct(v.falsePositiveRate),pct(v.missRate),v.excluded].join(" | ");
  return ["## Lift wind audit · "+r.daily[0].day+" – "+r.daily.at(-1).day+" JST",
    "At 06:00 JST, watch or high counts as a warning. Each lift counts once per day.",
    "Only explicit wind suspensions or consistently observed operation qualify. A dash means no denominator.",
    "", "Day / resort | Lift-days | Scored | Hits | False alarms | Correct negatives | Misses | FP/(FP+TN) | FN/(FN+TP) | Excluded",
    "---|---:|---:|---:|---:|---:|---:|---:|---:|---:",
    line(["Total",r.summary]),...r.daily.map(d=>line([d.day,d.summary])),...Object.entries(r.byResort).map(line),
    "", "Exclusions in priority order · "+Object.entries(r.summary.excludedByReason).map(([k,n])=>k+" "+n).join(" · "),
    "Nearby ground wind is context only. The JSON includes per-day resort results, forecast commits and lift report references.",""].join("\n");
}
if(require.main===module){
  const r=report(replay(8));
  fs.writeFileSync("lift-wind-week.json",JSON.stringify(r));
  const output=markdown(r);
  if(process.env.GITHUB_STEP_SUMMARY)fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY,output);
  console.log(output);
}
module.exports={report,markdown};
