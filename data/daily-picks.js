// Compare scheduled times in Japanese civil time. Never infer a walking route
// from a stop's proximity or count a missed departure as available.
const dailyPicks = (() => {
  function settings(raw) {
    const time = (s,f) => typeof s==="string" && /^([01]\d|2[0-3]):[0-5]\d$/.test(s) ? s : f;
    return {mode:raw?.mode==="transit"?"transit":"driving",
      start:time(raw?.start,"09:00"), end:time(raw?.end,"16:00")};
  }

  function toggleCandidate(data,date,id){
    const lists=data.shortlists??={};
    const ids=lists[date]||[];
    if(ids.includes(id)){
      lists[date]=ids.filter(v=>v!==id);
      if(!lists[date].length) delete lists[date];
    }else if(ids.length<5) lists[date]=[...ids,id];
    else return false;
    return true;
  }
  function service(...args){ return assess(...args).service || null; }
  function assess(transport, date, r, plan, now="") {
    if (transport.guestsOnly?.(r.id)) return {reason:"guests"};
    if ((plan.direction==="both" || plan.returnPlan) && plan.start>=plan.end) return {reason:"window"};
    const title = typeof getResortTitle==="function" ? getResortTitle(r) : r.name_ja || r.id;
    const legs = [];
    for (const direction of ["out","back"]) {
      const out = direction==="out";
      const p = out ? plan : plan.returnPlan || plan;
      if (p.direction!=="both" && p.direction!==direction) continue;
      if (p.unavailable) return {reason:"stop"};
      const info = transport.lookup(r.id,title,date,p.station,p.free);
      if (!info) return transport.referenceOnly?.(r.id,date,plan) || {reason:"missing"};
      if(date<info[0] || date>info[1]) return {reason:"season"};
      const [,,from,to,runs,src,note,,approx] = info;
      const available = runs.map(list=>list.filter(([dep])=>dep>=now));
      const {go,ret,last} = transport.match(available,p.start,p.end,...p.miss,p);
      const ride = out ? go : ret;
      if(!runs[out?0:1].length) return {reason:out?"noOut":"noBack"};
      if (!ride) return {reason:out?"missed":"early",time:out?"":runs[1].at(-1)?.[0]};
      if (out && ride[1]>p.start) return {reason:"late",time:ride[1]};
      if (out && now && p.near?.leave!=null && p.near.leave < Number(now.slice(0,2))*60+Number(now.slice(3)) && p.manual<0)
        return {reason:"walk"};
      legs.push({out,ride,from,to,src,note,approx,last,
        check:p.manual<0 && (!p.near || p.near.m>1000)});
    }
    if (!legs.length) return {reason:"missing"};
    const minutes=t=>Number(t.slice(0,2))*60+Number(t.slice(3));
    const duration=legs.reduce((sum,{ride})=>sum+minutes(ride[1])-minutes(ride[0]),0);
    const check=legs.some(l=>l.check);
    return {service:{legs,duration,check},reason:check?"check":""};
  }

  function rank(rows, radius) {
    return rows.filter(v=>Number.isFinite(v.score) && v.risk>=0 && v.risk<2 &&
      ["open","partial"].includes(v.status) && (v.km==null || v.km<=radius) &&
      (!v.transit || v.service) && !v.drive?.reason)
      .map(v=>({...v,rank:v.score + (v.saved?3:0)
        - (v.service ? Math.min(18,v.service.duration/12) : v.drive?.total!=null ? Math.min(18,v.drive.total/8) : v.km==null?0:12*v.km/radius)
        - (v.status==="partial"?4:0) - (v.risk===1?10:0)}))
      .sort((a,b)=>Number(!!a.service?.check)-Number(!!b.service?.check) ||
        b.rank-a.rank || a.r.id.localeCompare(b.r.id));
  }

  function base(date) {
    const {from,to}=lodging.legs(personal.stays||[],date);
    // A move day starts at the old hotel. Never substitute a return-only pin.
    const stay=from||to;
    return stayLocation.confirmed(stay)?stay:null;
  }
  function hotelDistance(pin,r,radius) {
    return nearbyResorts.distance({lat:pin[0],lon:pin[1],pref:r.pref},r,radius);
  }
  function compare(pool,date,travel,anchor,drives) {
    const i=state.allDates.indexOf(date), today=japanDate();
    if (i<state.pastDays || date<today) return [];
    const now=date===today ? new Date(Date.now()+9*3600000).toISOString().slice(11,16) : "";
    const pin=base(date)?.pin;
    const radius=prefs().radius;
    const transit=travel.mode==="transit";
    if(!transit && !drives && typeof drivePlan!=="undefined") drives=drivePlan.forDate(date,i);
    const rows=[];
    for(const r of pool){
      if(needsCheck(r.id)) continue;
      const km=pin ? hotelDistance(pin,r,radius) : anchor ? nearbyResorts.distance(anchor,r,radius) : null;
      if((pin||anchor) && km===null) continue;
      const plan=transit && tripTransport.preferences(date,r.id,personal.transport?.[date+"/"+r.id]||travel);
      rows.push({r,km,drive:drives?.get(r),fromHotel:!!pin,score:skiScore(r,date),risk:liftRisk(r,i),
        status:openingStatus(r.id),saved:personal.saved.includes(r.id),transit,
        service:transit ? service(tripTransport,date,r,plan,now) : null});
    }
    return rank(rows,radius);
  }
  // Only claim a relative advantage within the visible shortlist.
  function highlights(rows,i) {
    const reasons=new Map(rows.map(v=>[v,[]]));
    if(rows.length<2) return reasons;
    const metrics={
      snow:v=>-v.r.models.consensus[i],
      wind:v=>v.r.all_wind_kmh[i],
      duration:v=>v.service?.duration,
      distance:v=>v.km
    };
    for(const [key,read] of Object.entries(metrics)){
      const values=rows.map(read);
      if(!values.every(Number.isFinite))continue;
      const best=Math.min(...values);
      if(values.indexOf(best)===values.lastIndexOf(best))
        reasons.get(rows[values.indexOf(best)]).push(key);
    }
    return reasons;
  }
  return {settings,assess,toggleCandidate,service,rank,compare,highlights,base,hotelDistance};
})();
if(typeof module!=="undefined") module.exports=dailyPicks;
