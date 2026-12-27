// Build a small, public, date-keyed archive. Never read historical JS as code.
const {execFileSync}=require("node:child_process");
const fs=require("node:fs");
const vm=require("node:vm");
const wind=vm.runInNewContext(fs.readFileSync("data/pressure-wind.js","utf8")+"\nliftWind");
const dayMs=86400000;
const jst=ms=>new Date(ms+9*3600000).toISOString().slice(0,16);
const valid=v=>Number.isFinite(v)&&v>=0?v:null;

function capture(days,snow,profile,committed){
  const issued=Date.parse(snow.generated_at_jst.replace(" JST","+09:00").replace(" ","T"));
  if(!Number.isFinite(issued)||issued>committed||committed-issued>2*3600000)return;
  const stamp=jst(issued),hour=Number(stamp.slice(11,13));
  if(hour>=12&&hour<18)return;
  const day=jst(issued+(hour>=18?dayMs:0)).slice(0,10);
  const i=snow.all_dates.indexOf(day);
  if(i<snow.past_days||i<0)return;
  const slot=hour>=18?"evening":hour<5?"overnight":"morning";
  const pair=days[day]??={};
  if(pair[slot]?.stamp>=stamp)return;
  const generated=Date.parse(profile?.generated);
  const k=generated>=issued&&generated<=committed+1000?profile.dates.indexOf(day):-1;
  const rows={};
  for(const r of snow.resorts){
    const [base,mid,top,gust,mask]=profile?.rows[r.id]?.[k]??[null,null,null,null,7];
    const speed=valid(r.all_wind_kmh[i]);
    const risk=Math.max(wind.grade(speed,null),wind.assess([base,mid,top],gust,mask).risk);
    rows[r.id]=[valid(r.models.consensus[i]),speed,valid(gust),risk];
  }
  pair[slot]={stamp,windStamp:k>=0?jst(generated):null,rows};
}
if(require.main===module){
  const git=(...args)=>execFileSync("git",args,{encoding:"utf8",maxBuffer:16*1024*1024});
  const days={};
  const log=git("log","-8","--format=%ct %H","--","snow_data.json").trim();
  for(const line of log.split("\n").filter(Boolean)){
    const [time,sha]=line.split(" ");
    if(Object.keys(days).length>=3)break;
    const snow=JSON.parse(git("show",sha+":snow_data.json"));
    let profile;
    try{
      const src=git("show",sha+":data/lift-wind-snapshot.js");
      profile=JSON.parse(src.slice(src.indexOf("{"),src.lastIndexOf("}")+1));
    }catch{console.warn("No matching lift snapshot",sha);}
    capture(days,snow,profile,Number(time)*1000);
  }
  const latest=Object.keys(days).sort().slice(-2);
  fs.writeFileSync(process.argv[2],JSON.stringify(Object.fromEntries(latest.map(d=>[d,days[d]]))));
}
module.exports={capture};
