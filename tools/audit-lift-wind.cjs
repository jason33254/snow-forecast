// Manual replay of Git snapshots. Never fetch from the network or execute historical JS.
const {execFileSync}=require("node:child_process");
const fs=require("node:fs");
const vm=require("node:vm");
const path=require("node:path");
const root=path.join(__dirname,"..");
const wind=vm.runInNewContext(fs.readFileSync(path.join(root,"data/pressure-wind.js"),"utf8")+"\nliftWind");
const minute=60000, hour=60*minute;
const jst=ms=>new Date(ms+9*hour).toISOString().slice(0,19);
const git=(...args)=>execFileSync("git",args,{cwd:root,encoding:"utf8",maxBuffer:32*1024*1024});
function history(ref,file,days){
  const log=git("log",ref,"--since="+days+" days ago","--format=%ct %H","--",file).trim();
  if(!log)return [];
  return log.split("\n").map(line=>{
    const [seconds,sha]=line.split(" ");
    const body=git("show",sha+":"+file);
    const data=JSON.parse(file.endsWith(".js")?body.slice(body.indexOf("{"),body.lastIndexOf("}")+1):body);
    return {at:Number(seconds)*1000,sha,data};
  });
}
function forecast(day,id,profiles,sites){
  const cutoff=Date.parse(day+"T06:00:00+09:00");
  const profile=profiles.find(v=>v.at<=cutoff);
  const issued=Date.parse(profile?.data.generated);
  if(!(issued<=cutoff && cutoff-issued<=36*hour))return null;
  const row=profile.data.rows[id]?.[profile.data.dates.indexOf(day)];
  if(!row)return null;
  const [base,mid,top,gust,mask]=row;
  const {levels,risk}=wind.assess([base,mid,top],gust,mask);
  const site=sites.find(v=>v.at<=cutoff && cutoff-v.at<=36*hour);
  const speed=site?.data[id]?.[day]??null;
  return {commit:profile.sha,siteCommit:site?.sha,issuedJST:jst(issued),base,mid,top,gust,levels,
    siteSpeed:speed,risk:Math.max(risk,wind.grade(speed,null))};
}
function classify(raw,note){
  if(/営業終了|営業時間外|営業期間外|Season Closed/i.test(raw+note))return "closed";
  if(/営業準備中|Opening Delayed|オープン日調整中/i.test(note))return "pending";
  if(/運休|運転見合わせ|運行見合わせ/.test(raw)){
    if(/強風|暴風|風の影響|風のため|high winds?|strong winds?/i.test(raw+note) &&
       !/可能性|場合|予報|予想|強風時|恐れなし|not due|no wind|強風ではなく|恐れ|おそれ|解除|再開|may |if |forecast/i.test(raw+note))return "wind";
    if(/点検|整備|故障|雪不足|積雪不足/.test(raw+note))return "other";
    return "unspecified";
  }
  if(/減速|一時運休|見合わせ|下山のみ/.test(raw+note))return "restricted";
  return raw==="運行中"?"running":"unknown";
}
function collect(feeds){
  const groups=new Map(),seen=new Set();
  for(const [feed,history] of Object.entries(feeds))for(const {sha,data} of history){
    const time=Date.parse(data.checked);
    if(!Number.isFinite(time))continue;
    const day=jst(time).slice(0,10);
    for(const area of data.areas||[]){
      const id=feed==="goryu"?"hakuba_goryu":area.id;
      if(!id)continue;
      for(const [name,raw,note] of area.rows){
        const key=[day,id,area.id||"",name].join("|");
        const stamp=Date.parse(id==="sahoro"?area.timestamps?.[name]:area.updated);
        const age=time-stamp;
        const hours=area.hours?.[name]||null;
        const clock=jst(time).slice(11,16);
        const fresh=age>=0 && age<=(area.asOfCheck && id!=="sahoro"?45:360)*minute &&
          jst(stamp).slice(0,10)===day;
        const status=!fresh?"stale":hours && (clock<hours[0]||clock>=hours[1])?"outside":classify(raw,note);
        const sample=key+"|"+time;
        if(seen.has(sample))continue;
        seen.add(sample);
        if(!groups.has(key))groups.set(key,{day,id,area:area.id,name,observations:[]});
        groups.get(key).observations.push({sha,time,checked:jst(time),updated:Number.isFinite(stamp)?jst(stamp):null,hours,raw,note,status});
      }
    }
  }
  return [...groups.values()];
}
// A non-event needs regular operating observations, including both ends of the shift.
function outcome(rows){
  const hit=rows.filter(r=>r.status==="wind").sort((a,b)=>a.time-b.time)[0];
  if(hit){
    const cutoff=hit.checked.slice(0,10)+"T06:00:00";
    if(hit.updated && hit.updated<=cutoff)return {kind:"unverified"};
    return {kind:"wind",firstObserved:hit.checked};
  }
  const hours=rows[0]?.hours;
  if(!hours || hours[1]<=hours[0] || rows.some(r=>String(r.hours)!==String(hours)))return {kind:"unverified"};
  const active=rows.filter(r=>r.status!=="outside");
  if(active.length<2 || active.some(r=>r.status!=="running"))return {kind:"unverified"};
  const day=active[0].checked.slice(0,10);
  const times=[Date.parse(day+"T"+hours[0]+":00+09:00"),...active.map(r=>r.time).sort((a,b)=>a-b),
    Date.parse(day+"T"+hours[1]+":00+09:00")];
  return {kind:times.slice(1).every((t,i)=>t-times[i]<=45*minute)?"running":"unverified"};
}
function score(records){
  let tp=0,fp=0,tn=0,fn=0;
  const lead=[];
  for(const {result,forecast:f,day} of records){
    if(!f || ![0,1,2].includes(f.risk) || !["running","wind"].includes(result.kind))continue;
    if(result.kind==="wind"){
      const minutes=(Date.parse(result.firstObserved+"+09:00")-Date.parse(day+"T06:00:00+09:00"))/minute;
      if(!(minutes>0))continue;
      if(f.risk>0){tp++;lead.push(Math.floor(minutes));}else fn++;
    }else if(f.risk>0)fp++;else tn++;
  }
  return {tp,fp,tn,fn,excluded:records.length-tp-fp-tn-fn,missRate:tp+fn?fn/(tp+fn):null,
    falsePositiveRate:fp+tn?fp/(fp+tn):null,falseAlarmRatio:fp+tp?fp/(fp+tp):null,
    minutesFromCutoffToFirstReport:lead};
}
if(require.main===module){
  const days=Number(process.argv[2]||14);
  if(!Number.isInteger(days)||days<1||days>90)throw Error("Specify 1–90 days");
  const profiles=history("HEAD","data/lift-wind-snapshot.js",days+2);
  const sites=history("HEAD","snow_data.json",days+2).map(({at,sha,data})=>({at,sha,
    data:Object.fromEntries(data.resorts.map(r=>[r.id,Object.fromEntries(data.all_dates.map((d,i)=>[d,r.all_wind_kmh[i]]))]))}));
  const feeds=Object.fromEntries(["goryu","hakuba","north"].map(key=>[key,history("origin/lift-reports",key+".json",days)]));
  const groups=collect(feeds);
  if(!groups.length)throw Error("No lift records in this period");
  const records=groups.map(g=>({...g,forecast:forecast(g.day,g.id,profiles,sites),result:outcome(g.observations)}));
  const ids=[...new Set(records.map(r=>r.id))].sort();
  const byResort=Object.fromEntries(ids.map(id=>{
    const subset=records.filter(r=>r.id===id);
    const counts={};
    for(const record of subset)for(const {status} of record.observations)counts[status]=(counts[status]||0)+1;
    return [id,{liftDays:subset.length,observations:counts,...score(subset)}];
  }));
  console.log(JSON.stringify({cutoff:"06:00 JST",unit:"resort forecast vs lift-day",summary:score(records),byResort,records}));
}
module.exports={classify,forecast,collect,outcome,score};
