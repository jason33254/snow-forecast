// Compare scheduled times in Japanese civil time. Never infer a walking route
// from a stop's proximity or count a missed departure as available.
const dailyPicks = (() => {
  function settings(raw) {
    const time = (s,f) => typeof s==="string" && /^([01]\d|2[0-3]):[0-5]\d$/.test(s) ? s : f;
    return {mode:raw?.mode==="transit"?"transit":"driving",
      start:time(raw?.start,"09:00"), end:time(raw?.end,"16:00")};
  }

  function service(transport, date, r, plan, now="") {
    if (transport.guestsOnly?.(r.id)) return null;
    const title = typeof getResortTitle==="function" ? getResortTitle(r) : r.name_ja || r.id;
    const legs = [];
    for (const direction of ["out","back"]) {
      const out = direction==="out";
      const p = out ? plan : plan.returnPlan || plan;
      if (p.direction!=="both" && p.direction!==direction) continue;
      if (p.unavailable) return null;
      const info = transport.lookup(r.id,title,date,p.station,p.free);
      if (!info || date<info[0] || date>info[1]) return null;
      const [,,from,to,runs,src,note,,approx] = info;
      const available = runs.map(list=>list.filter(([dep])=>dep>=now));
      const {go,ret,last} = transport.match(available,p.start,p.end,...p.miss);
      const ride = out ? go : ret;
      if (!ride || (out && ride[1]>p.start)) return null;
      legs.push({out,ride,from,to,src,note,approx,last,
        check:p.manual<0 && (!p.near || p.near.m>1000)});
    }
    if (!legs.length || (legs.length===2 && plan.start>=plan.end)) return null;
    const minutes=t=>Number(t.slice(0,2))*60+Number(t.slice(3));
    const duration=legs.reduce((sum,{ride})=>sum+minutes(ride[1])-minutes(ride[0]),0);
    return {legs,duration,check:legs.some(l=>l.check)};
  }

  function rank(rows, radius) {
    return rows.filter(v=>Number.isFinite(v.score) && v.risk>=0 && v.risk<2 &&
      ["open","partial"].includes(v.status) && (v.km==null || v.km<=radius) &&
      (!v.transit || v.service))
      .map(v=>({...v,rank:v.score + (v.saved?3:0)
        - (v.service ? Math.min(18,v.service.duration/12) : v.km==null?0:12*v.km/radius)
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
  function compare(pool,date,travel,anchor) {
    const i=state.allDates.indexOf(date), today=japanDate();
    if (i<state.pastDays || date<today) return [];
    const now=date===today ? new Date(Date.now()+9*3600000).toISOString().slice(11,16) : "";
    const pin=base(date)?.pin;
    const radius=prefs().radius;
    const transit=travel.mode==="transit";
    const rows=[];
    for(const r of pool){
      if(needsCheck(r.id)) continue;
      const km=pin ? hotelDistance(pin,r,radius) : anchor ? nearbyResorts.distance(anchor,r,radius) : null;
      if((pin||anchor) && km===null) continue;
      const plan=transit && tripTransport.preferences(date,r.id,personal.transport?.[date+"/"+r.id]||travel);
      rows.push({r,km,fromHotel:!!pin,score:skiScore(r,date),risk:liftRisk(r,i),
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
  return {settings,service,rank,compare,highlights,base,hotelDistance};
})();
if(typeof module!=="undefined") module.exports=dailyPicks;
