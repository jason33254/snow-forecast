// Compare scheduled times in Japanese civil time. Never infer a walking route
// from a stop's proximity or count a missed departure as available.
const dailyPicks = (() => {
  function operating(status) {
    return ["open","partial","listed"].includes(status);
  }
  function settings(raw) {
    const time = (s,f) => typeof s==="string" && /^([01]\d|2[0-3]):[0-5]\d$/.test(s) ? s : f;
    return {mode:raw?.mode==="transit"?"transit":"driving",
      start:time(raw?.start,"09:00"), end:time(raw?.end,"16:00")};
  }

  function tier(info){
    if(info.service&&!info.service.check&&info.service.legs.length===2)return 0;
    return info.service||["check","guests","reference","departures","late","early","window"].includes(info.reason)?1:2;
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
    const airport=plan.airport;
    if(airport?.reason)return {reason:airport.reason};
    if(airport?.due<=540||airport?.ready>=960)return {reason:"airportConflict"};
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
      const leave=out&&p.manual<0&&p.near?.arrive===minutesOf(ride[1])&&!p.miss[0]?p.near.leave:null;
      if (out && now && (leave??p.near?.leave) < minutesOf(now) && p.manual<0 && !p.miss[0])
        return {reason:"walk"};
      // Check at the hotel, never at a remote bus stop. Only use the walk
      // corresponding to the actual matched ride and direction.
      if(out&&airport?.ready!=null){
        if(minutesOf(ride[0])<airport.ready)return {reason:"airportConflict"};
        if(leave==null)return {reason:"airportUnknown"};
        if(leave<airport.ready)return {reason:"airportConflict"};
      }
      if(!out&&airport?.due!=null){
        const arrival=minutesOf(ride[1]);
        if(arrival>airport.due)return {reason:"airportConflict"};
        if(p.manual>=0||!Number.isInteger(p.near?.walkBack))return {reason:"airportUnknown"};
        if(arrival+p.near.walkBack>airport.due)return {reason:"airportConflict"};
      }
      const stop=out?from:transport.returnStopName?.(r.id,from,p.station,date)??from;
      legs.push({out,ride,from:stop,to,src,note,approx,last,leave,
        far:p.manual<0&&p.near?.m>1000,confirm:!!p.needsConfirmation,
        check:p.manual<0 && (!p.near || p.near.m>1000)});
    }
    if(airport&&legs.length!==2)return {reason:"airportUnknown"};
    if (!legs.length) return {reason:"missing"};
    const minutes=t=>Number(t.slice(0,2))*60+Number(t.slice(3));
    const duration=legs.reduce((sum,{ride})=>sum+minutes(ride[1])-minutes(ride[0]),0);
    const check=legs.some(l=>l.check);
    return {service:{legs,duration,check,...(airport?{airport}:{})},reason:check?"check":""};
  }

  // Day-specific new snow, never the weekly peak. A missing freezing level
  // cannot substantiate a powder forecast.
  function texture(r,i){
    const snow=r.models.consensus[i],hi=r.all_tmax_c?.[i],lo=r.all_tmin_c?.[i];
    const level=r.all_freezing_level_m?.[i],elev=r.forecast_elev_m;
    if(!Number.isFinite(snow))return "unknown";
    if(snow<0.5)return "little";
    if(![hi,lo,level,elev].every(Number.isFinite))return "unknown";
    if(hi<=-5 && level<=elev)return "dry";
    return hi<=0.5 || (lo<=-2 && level<=elev+200)?"fresh":"wet";
  }

  // Potential time on snow within an estimated 09:00–16:00 day, JST.
  // Leave 15 minutes for equipment and transfers at each end.
  function windowFor(service,drive,settings,now="",plan=null){
    const min=t=>/^([01]\d|2[0-3]):[0-5]\d$/.test(t)?Number(t.slice(0,2))*60+Number(t.slice(3)):null;
    let arrival,departure;
    if(service){
      arrival=min(service.legs.find(l=>l.out)?.ride[1]);
      departure=min(service.legs.find(l=>!l.out)?.ride[0]);
    }else if(drive?.total!=null && settings){
      arrival=Math.max(drive.earliest,min(settings.start), (min(now)??0)+drive.out.minutes+settings.buffer);
      departure=Math.min(drive.leave??1440,min(settings.end));
    }
    if(arrival==null||departure==null)return null;
    const start=Math.max(540,arrival+15,min(plan?.hours?.[0])??0);
    const cutoff=Math.min(min(plan?.hours?.[1])??1440,min(plan?.last)??1440);
    const end=plan?.blocked?start:Math.min(960,departure-15,cutoff);
    return {start,end,minutes:Math.max(0,end-start)};
  }

  function factors(v,radius){
    return {weather:v.score,quality:({dry:6,fresh:3,wet:-5}[v.texture]||0),
      time:v.window?(v.window.minutes-420)/20:0,saved:v.saved?3:0,
      travel:-(v.service?Math.min(18,v.service.duration/12):v.drive?.total!=null?Math.min(18,v.drive.total/8):v.km==null?0:12*v.km/radius),
      partial:v.status==="partial"?-4:0,wind:v.risk===1?-10:0};
  }
  function rank(rows, radius) {
    return rows.filter(v=>Number.isFinite(v.score) && v.risk>=0 && v.risk<2 &&
      operating(v.status) && (v.km==null || v.km<=radius) &&
      (!v.transit || v.service) && !v.drive?.reason && !v.liftBlocked && v.window?.minutes!==0)
      .map(v=>{
        const breakdown=factors(v,radius);
        return {...v,breakdown,rank:Object.values(breakdown).reduce((sum,n)=>sum+n,0)};
      })
      .sort((a,b)=>Number(!!a.service?.check)-Number(!!b.service?.check) || Number(!!b.window)-Number(!!a.window) ||
        b.rank-a.rank || a.r.id.localeCompare(b.r.id));
  }

  const minutesOf=t=>Number(t.slice(0,2))*60+Number(t.slice(3));
  function conditionalNote(note){
    const text=(note||"").normalize("NFKC");
    // Waiving reservations does not waive eligibility or capacity restrictions.
    const remaining=text.replace(/(?:事前)?予約(?:は|が)?(?:不要|必要ありません)|(?:毋須|無需|免)預約|\bno (?:advance )?(?:reservation|booking)s? (?:is |are )?(?:required|needed)\b|\b(?:reservation|booking)s? (?:is |are )?not (?:required|needed)\b/gi,"");
    if(remaining!==text&&/除く|除き|ただし|但し|限定|のみ|例外|平日|週末|土日|休日|祝日|只限|先着|定員|除外|except|unless|only|weekend|weekday|holiday|first.come|subject to/i.test(remaining))return true;
    return /予約|預約|住客|宿泊者|guest|reserv|book|要確認|核對|confirm/i.test(remaining);
  }
  function feasibility({service,reason}){
    if(!service){
      if(["missed","walk","window","early","late","airportConflict"].includes(reason))return "blocked";
      if(reason==="guests")return "conditional";
      return "unknown";
    }
    const legs=service.legs;
    if(legs.length!==2)return "unknown";
    if(legs.some(l=>l.far||(!l.out&&l.ride[0]===l.last)||
      (l.ride[4]&&minutesOf(l.ride[4][1])-minutesOf(l.ride[4][0])<10)))return "risk";
    if(service.check)return "unknown";
    if(service.airport||legs.some(l=>l.approx||l.ride[4]||l.confirm||conditionalNote(l.note)))return "conditional";
    return "matched";
  }
  // Keep event times numeric until rendering. Never fabricate hotel arrival from a stop.
  function timeline(service,drive,s,slot,plan){
    const events=[];
    const add=(at,key,leg)=>{if(Number.isInteger(at)&&at>=0&&at<1440)events.push({at,key,leg});};
    if(service){
      for(const row of service.airport?.rows||[]){
        add(row.flight,row.incoming?"landing":"flight");
        add(row.hotel,row.incoming?"atHotel":row.direct?"reception":"toAirport");
        if(row.selected){
          if(row.incoming)add(row.selected.meet,"airportCheck");
          add(row.selected.depart,"airportBus");
          if(!row.incoming)add(row.selected.arrive,"airportArrival");
        }else add(row.limit,row.incoming?"airportStart":"airportArrival");
      }
      for(const leg of service.legs){
        const [a,b,,,via]=leg.ride;
        if(leg.out)add(leg.leave,"leave");
        add(minutesOf(a),leg.out?"board":"returnBus",leg);
        if(via){
          add(minutesOf(via[0]),"transfer");
          add(minutesOf(via[1]),"connect");
        }
        add(minutesOf(b),leg.out?"arrive":"stop",leg);
      }
    }else if(drive?.total!=null&&!drive.reason&&s){
      const arrive=Math.max(drive.earliest,minutesOf(s.start));
      const depart=Math.min(drive.leave??1440,minutesOf(s.end));
      add(arrive-drive.out.minutes-s.buffer,"depart");
      add(arrive,"park");
      add(depart,"driveBack");
      add(depart+drive.back.minutes+s.buffer,"destination");
      if(s.landing)add(minutesOf(s.landing),"landing");
      if(s.pickup)add(minutesOf(s.pickup),"pickup");
      if(s.drop)add(minutesOf(s.drop),"drop");
      if(s.flight)add(minutesOf(s.flight),"flight");
    }
    if(slot?.minutes>0){
      add(slot.start,"start");
      add(slot.end,"finish");
      if(plan?.last&&minutesOf(plan.last)===slot.end)events.at(-1).key="cutoff";
    }
    return events.sort((a,b)=>a.at-b.at);
  }
  // Optimize the whole stretch, including already chosen days. Treat a gap
  // as a break, and allow a strong local favourite to win repeatedly.
  function strategy(days){
    let paths=[{score:0,choices:[]}];
    for(const {day,fixed,ranked} of days){
      const eligible=ranked.filter(v=>v.window?.minutes>0&&!v.service?.check&&!v.drive?.reason&&
        !v.liftBlocked&&v.risk>=0&&v.risk<2&&Number.isFinite(v.rank)&&
        (!v.transit||v.service?.legs.length===2));
      const options=fixed?[{r:fixed,fixed:true}]:eligible.length?eligible.slice(0,3):[null];
      paths=options.map(option=>{
        let best;
        for(const path of paths){
          const prev=path.choices.at(-1);
          const consecutive=prev&&Date.parse(day)-Date.parse(prev.day)===86400000;
          const repeat=option&&consecutive&&prev.option?.r.id===option.r.id;
          const score=path.score+(option?.rank??0)-(repeat?3:0);
          if(!best||score>best.score)best={score,choices:[...path.choices,{day,option}]};
        }
        return best;
      });
    }
    return paths.sort((a,b)=>b.score-a.score)[0].choices;
  }
  // Only offer usable round trips. Preserve the daily ranking within each risk band.
  function windBackups(ranked,risk,excluded){
    if(![1,2].includes(risk))return [];
    return ranked.filter(v=>{
      if(excluded.has(v.r.id)||![0,1].includes(v.risk)||v.risk>=risk||v.incompleteWind||
         !operating(v.status)||v.liftBlocked||!(v.window?.minutes>0))return false;
      if(v.transit){
        const legs=v.service?.legs;
        return legs?.some(l=>l.out)&&legs.some(l=>!l.out)&&feasibility(v)==="matched";
      }
      const d=v.drive;
      return Number.isFinite(d?.total)&&!d.reason&&!d.hazards?.some(h=>["unknown","snow","wind","pass"].includes(h));
    }).sort((a,b)=>a.risk-b.risk).slice(0,2);
  }
  function morningReview(archive,date,id,now,flags,currentRisk,usable){
    const start=Date.parse(date+"T00:00:00+09:00"),hour=3600000;
    if(!(now>=start&&now<start+24*hour))return null;
    function read(key,from,to){
      const v=archive?.[date]?.[key],row=v?.rows?.[id];
      const at=Date.parse(v?.stamp+"+09:00");
      if(!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(v?.stamp)||!(at>=start+from*hour&&at<start+to*hour&&at<=now)||
        !Array.isArray(row)||row.length!==4)return null;
      const [snow,wind,gust,risk]=row;
      if(v.windStamp&&!(Date.parse(v.windStamp+"+09:00")<=now))return null;
      return {key,at,time:v.stamp.slice(11),snow,wind,gust,risk:[0,1,2].includes(risk)?risk:-1};
    }
    const before=read("evening",-6,0)||read("overnight",0,5);
    const after=read("morning",5,12)||read("afternoon",12,18);
    if(!before||!after)return {before,after,action:"pending"};
    const complete=[before,after].every(v=>v.risk>=0&&[v.snow,v.wind,v.gust].every(n=>Number.isFinite(n)&&n>=0));
    const worse=complete&&(before.snow-after.snow>=5||after.wind-before.wind>=10||after.gust-before.gust>=10);
    const reconsider=currentRisk===2||flags.some(f=>["stopped","blocked","empty","unscheduled"].includes(f));
    const check=!complete||!usable||flags.length||currentRisk!==0||after.risk>0||worse;
    return {before,after,action:reconsider?"reconsider":check?"check":"keep"};
  }
  function tripRisks({lift,risk,opening,transit,info,drive,window,forecast,windUp}){
    const flags=[];
    if(lift?.blocked)flags.push(lift.live?.kind||"unscheduled");
    if(["closed","suspended","unknown"].includes(opening))flags.push("opening");
    if(forecast){
      if(risk>=2)flags.push("wind");
      else if(windUp)flags.push("rising");
      else if(risk===1)flags.push("watch");
      else if(risk<0)flags.push("unknownWind");
    }
    if(transit){
      const level=feasibility(info);
      if(level!=="matched")flags.push(level);
      if(info.service?.legs.some(l=>!l.out&&l.last===l.ride[0]))flags.push("last");
    }else if(drive?.reason||drive?.total==null||drive.hazards?.some(h=>["snow","wind","pass"].includes(h)))flags.push("drive");
    if(!lift?.blocked&&window?.minutes===0)flags.push("empty");
    return flags;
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
  function compare(pool,date,travel,anchor,drives,review) {
    const i=state.allDates.indexOf(date), today=japanDate();
    if (i<state.pastDays || date<today) return [];
    const now=date===today ? new Date(Date.now()+9*3600000).toISOString().slice(11,16) : "";
    const pin=base(date)?.pin;
    const radius=prefs().radius;
    const transit=travel.mode==="transit";
    if(!transit && !drives && typeof drivePlan!=="undefined") drives=drivePlan.forDate(date,i);
    const focus=liftFocus(personal.liftFocus,prefs().mode);
    const rows=[];
    for(const r of pool){
      if(needsCheck(r.id)) continue;
      const km=pin ? hotelDistance(pin,r,radius) : anchor ? nearbyResorts.distance(anchor,r,radius) : null;
      if((pin||anchor) && km===null) continue;
      const plan=transit && tripTransport.preferences(date,r.id,personal.transport?.[date+"/"+r.id]||travel);
      const drive=drives?.get(r);
      const ride=transit ? service(tripTransport,date,r,plan,now) : null;
      const lift=liftPlan(r.id,date,focus);
      const risk=liftRisk(r,i);
      // A moderate warning alone can come from a single available level.
      const profile=risk===1?liftDetails(r,i):null;
      const incompleteWind=profile&&(profile.incomplete||profile.levels.some(level=>level<0));
      rows.push({r,km,drive,texture:texture(r,i),liftBlocked:!!lift?.blocked,
        window:windowFor(ride,drive,drives?.ctx.s,now,lift),fromHotel:!!pin,score:skiScore(r,date),risk,incompleteWind,
        status:openingStatus(r.id),saved:personal.saved.includes(r.id),transit,
        service:ride});
    }
    if(review)review.push(...rows);
    return rank(rows,radius);
  }
  // Only claim a relative advantage within the visible shortlist.
  function highlights(rows,i) {
    const reasons=new Map(rows.map(v=>[v,[]]));
    if(rows.length<2) return reasons;
    const metrics={
      snow:v=>-v.r.models.consensus[i],
      wind:v=>v.r.all_wind_kmh[i],
      duration:v=>v.service?.duration??v.drive?.total,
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
  // Compare only complete rows. Equal values across the board give no advantage.
  function leaders(values,lower=false){
    if(values.length<2||!values.every(v=>Number.isFinite(v)&&v>=0))return [];
    const best=lower?Math.min(...values):Math.max(...values);
    if(values.every(v=>v===best))return [];
    return values.flatMap((v,index)=>v===best?[index]:[]);
  }
  function liftFocus(choice,mode){
    if(choice==="summit"||choice==="green")return choice;
    return mode==="beginner"||mode==="family"?"green":"";
  }
  const calendar=typeof liftHours==="undefined"?require("./lift-hours.js"):liftHours;
  let report=null;
  function setReport(next){
    if(!next||report===next)return false;
    report=next;
    return true;
  }
  function liftLine(id,date,name,row){
    const info=report&&date===japanDate()?goryuLifts.reading(report,[name],Date.now(),id):null;
    const live=info?.updated?info:null;
    const directed=live&&Object.hasOwn(live,"boarding");
    return {name,hours:live?.hours||row?.hours||null,last:directed?live.boarding?.[0]:row?.last,
      lastDown:directed?live.boarding?.[1]:row?.lastDown,live,
      blocked:["restricted","stopped","waiting"].includes(live?.kind)};
  }
  function liftPlan(id,date,focus){
    const name=calendar.targets[id]?.[focus]||(id==="appi"?"安比ゴンドラ":"");
    // With no terrain preference, surface a reported summit disruption today only.
    if(!name&&!focus&&report&&calendar.targets[id]?.summit&&date===japanDate()){
      const summit=liftPlan(id,date,"summit");
      return summit?.live?summit:null;
    }
    if(!name)return null;
    const rows=calendar.schedule(id,date);
    const line=liftLine(id,date,name,rows.find(row=>row.name===name));
    // An explicitly omitted service during a published season is not a usable lift.
    if(!line.hours&&rows.length&&!line.live)line.blocked=true;
    return line;
  }
  return {operating,conditionalNote,strategy,morningReview,windBackups,tripRisks,timeline,feasibility,liftLine,setReport,liftFocus,liftPlan,leaders,tier,texture,windowFor,settings,assess,toggleCandidate,service,rank,compare,highlights,base,hotelDistance};
})();
if(typeof module!=="undefined") module.exports=dailyPicks;
