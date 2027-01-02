// Road estimates from OSRM /table/v1/driving with annotations=duration,distance.
// © OpenStreetMap contributors, ODbL. Static baseline, no traffic or closure feed.
const drivePlan=(()=>{
  const pins={
    route:[39.70069,141.1385], yuko:[39.794563,140.951055],
    forest:[39.8969006,140.9676586], hotel:[43.166868,142.813247],
    morioka:[39.700951,141.13821], // station rental area, OSM node 2459290090
    cts:[42.786209,141.675993], // international terminal, way 166681779
    ctsRental:[42.799476,141.697138] // rental area, node 5694008999
  };
  // Base access reference points, not weather stations or guaranteed parking.
  const bases={
    appi:[40.003298,140.970607], // way 261303572
    hachimantai:[39.894853,140.975165], // 1166007188
    hachimantai_shimokura:[39.899726,140.956464], // 613656066
    amihari_onsen:[39.820872,140.935747], // 1350315004
    iwate_kogen:[39.815096,140.964884], // 737877710
    shizukuishi:[39.775201,140.930233], // 737877722
    sahoro:[43.174619,142.808531], // 327561017
    tomamu:[43.064236,142.623886], // 434694443
    shintokuyama:[43.092195,142.831255] // 552267454
  };
  // [out minutes rounded up, return minutes rounded up, out km, return km]
  const times={
    appi:{route:[42,38,44.5,44.5],yuko:[51,50,49.4,49.4],forest:[25,25,24.0,24.0],morioka:[41,38,44.4,44.4]},
    hachimantai:{route:[42,39,40.7,39.4],yuko:[51,51,45.6,44.3],forest:[3,3,1.1,1.1],morioka:[42,39,40.7,39.3]},
    hachimantai_shimokura:{route:[42,39,41.4,40.4],yuko:[50,51,46.3,45.3],forest:[4,4,1.4,1.4],morioka:[41,39,41.3,40.3]},
    amihari_onsen:{route:[34,33,32.2,31.6],yuko:[9,9,7.0,7.0],forest:[49,49,43.6,44.6],morioka:[34,33,32.1,31.5]},
    iwate_kogen:{route:[31,31,29.3,28.7],yuko:[6,6,4.1,4.1],forest:[46,46,40.7,41.7],morioka:[31,30,29.2,28.6]},
    shizukuishi:{route:[29,29,27.9,28.1],yuko:[12,12,7.9,7.9],forest:[59,59,47.3,48.3],morioka:[29,29,27.8,28.0]},
    sahoro:{hotel:[2,2,1.2,1.2],cts:[112,127,134.0,138.6],ctsRental:[101,118,130.7,136.2]},
    tomamu:{hotel:[35,35,32.5,32.3],cts:[95,96,112.0,108.0],ctsRental:[84,87,108.6,105.6]},
    shintokuyama:{hotel:[9,9,10.0,10.0],cts:[111,124,141.4,159.3],ctsRental:[100,115,138.0,156.9]},
  };
  const clock=t=>typeof t==="string"&&/^([01]\d|2[0-3]):[0-5]\d$/.test(t)?+t.slice(0,2)*60 + +t.slice(3):null;
  const fmt=n=>n==null?"—":n<0?"< 00:00":n>=1440?"> 23:59":String(Math.floor(n/60)).padStart(2,"0")+":"+String(n%60).padStart(2,"0");
  const number=(v,f,max=720)=>(typeof v==="number"||typeof v==="string"&&/^\d+$/.test(v))&&Number.isInteger(+v)&&+v>=0&&+v<=max?+v:f;
  const dayOK=d=>typeof d==="string"&&/^20\d\d-\d\d-\d\d$/.test(d)&&Number.isFinite(Date.parse(d))&&new Date(d).toISOString().slice(0,10)===d;
  function validRental(r){
    return !!r&&typeof r.id==="string"&&dayOK(r.start)&&dayOK(r.end)&&
      clock(r.pickup)!=null&&clock(r.drop)!=null&&r.start+r.pickup<r.end+r.drop&&
      ["origin","destination"].every(k=>["morioka","cts","ctsRental","custom"].includes(r[k])&&
        (r[k]!=="custom"||typeof r[k+"Name"]==="string"&&r[k+"Name"].trim()&&r[k+"Name"].length<=150))&&
      Array.isArray(r.transit)&&r.transit.every(d=>dayOK(d)&&d>=r.start&&d<=r.end);
  }
  const rentals=data=>Array.isArray(data?.rentals)?data.rentals.filter(validRental):[];
  const rental=(date,data=personal)=>rentals(data).find(r=>r.start<=date&&date<=r.end);
  function saveRental(data,old,next){
    const list=rentals(data);
    if(old&&!list.some(r=>JSON.stringify(r)===JSON.stringify(old)))return false;
    const rest=list.filter(r=>r.id!==old?.id);
    if(next){
      if(!validRental(next)||rest.some(r=>r.start<=next.end&&next.start<=r.end))return false;
      rest.push(next);
    }
    data.rentals=rest.sort((a,b)=>a.start.localeCompare(b.start));
    return true;
  }
  function setMode(data,date,mode){
    const r=rental(date,data);
    if(!r)return false;
    r.transit=r.transit.filter(d=>d!==date);
    if(mode==="transit")r.transit.push(date);
    return true;
  }
  function travel(date,raw,data=personal){
    const r=rental(date,data);
    return r?{...raw,mode:r.transit.includes(date)?"transit":"driving"}:raw;
  }
  function daySettings(date,data=personal){
    const raw=data.driveDays?.[date],r=rental(date,data);
    if(!r){
      // Match the default CTS international terminal only for a recognised
      // Sahoro stay. Explicit rental points and manual endpoints take priority.
      if((raw?.flight||raw?.landing)&&typeof airportPlan!=="undefined"){
        const {s,guest}=airportPlan.calculate(date,raw,data.stays||[]);
        if(guest&&s.route==="intl"){
          const defaults={};
          if(s.flight&&guest.end===date&&!raw.destination)defaults.destination="cts";
          if(s.landing&&guest.start===date&&!raw.origin)defaults.origin="cts";
          return {...raw,...defaults};
        }
      }
      return raw;
    }
    const first=r.start===date,last=r.end===date;
    return {...raw,rental:r,origin:first?r.origin:"stay",destination:last?r.destination:"stay",
      pickup:first?r.pickup:"",drop:last?r.drop:""};
  }
  function settings(raw={}){
    const s={};
    for(const k of ["pickup","drop","landing","flight","start","end"])
      s[k]=clock(raw?.[k])==null?(k==="start"?"09:00":k==="end"?"16:00":""):raw[k];
    for(const k of ["origin","destination"])
      s[k]=["morioka","cts","ctsRental","custom"].includes(raw?.[k])?raw[k]:"stay";
    s.buffer=number(raw?.buffer,30,180);
    s.before=number(raw?.before,180);
    s.after=number(raw?.after,90);
    return s;
  }
  function endpoint(key,stay){
    if(key!=="stay")return {key,pin:pins[key],token:key};
    const pin=stay?.confirmed?stay.pin:null;
    const match=pin&&["route","yuko","forest","hotel"].find(k=>
      Math.hypot((pin[0]-pins[k][0])*111195,(pin[1]-pins[k][1])*84000)<100);
    return {key:match||"",pin,token:pin?.join(",")||""};
  }
  function context(raw,legs){
    const s=settings(raw);
    const from=endpoint(s.origin,legs.from),to=endpoint(s.destination,legs.to);
    const ready=Math.max(clock(s.pickup)??0,s.landing?clock(s.landing)+s.after:0);
    const due=Math.min(clock(s.drop)??Infinity,s.flight?clock(s.flight)-s.before:Infinity);
    for(const [key,point] of [["origin",from],["destination",to]]){
      if(raw?.rental&&point.key==="custom")point.token="custom:"+raw.rental[key+"Name"];
    }
    return {s,from,to,ready,due,manual:raw?.manual,rental:raw?.rental,
      autoStart:!!(raw?.rental&&s.pickup&&clock(raw.start)==null),
      autoEnd:!!(raw?.rental&&s.drop&&clock(raw.end)==null)};
  }
  function evaluate(ctx,r,i,now=0){
    const {s,from,to,ready,due,manual}=ctx;
    const legs=[from,to].map(({key,token},j)=>{
      const custom=manual?.[r.id]?.[j];
      if(token && custom?.token===token && number(custom.minutes,0,1439)>0)
        return {minutes:+custom.minutes,manual:true};
      const row=times[r.id]?.[key];
      return row?{minutes:row[j],km:row[j+2]}:null;
    });
    const [out,back]=legs;
    const snow=r.models?.consensus?.[i],wind=r.all_wind_kmh?.[i],low=r.all_tmin_c?.[i];
    const hazards=[];
    if(i<0||![snow,wind,low].every(Number.isFinite))hazards.push("unknown");
    if(snow>=20)hazards.push("snow");
    if(wind>=50 || (wind>=30&&snow>=5))hazards.push("wind");
    if(Number.isFinite(low)&&low<=0)hazards.push("ice");
    if(r.id==="akita_hachimantai" && [from.key,to.key].some(k=>["route","forest","yuko","morioka"].includes(k)))hazards.push("pass");
    const earliest=out?Math.max(ready,now)+out.minutes+s.buffer:null;
    const leave=back&&Number.isFinite(due)?due-back.minutes-s.buffer:null;
    let reason="";
    if(clock(s.start)>=clock(s.end))reason="window";
    else if(due<ready)reason="conflict";
    else if((s.landing&&s.origin==="stay")||(s.flight&&s.destination==="stay"))reason="airport";
    else if((s.pickup||s.landing||now)&&!out)reason="needOut";
    else if(Number.isFinite(due)&&!back)reason="needBack";
    else if(earliest!=null && earliest>clock(s.start)&&!ctx.autoStart)reason="late";
    else if(leave!=null&&leave<clock(s.end)&&!ctx.autoEnd)reason="early";
    // Include preparation at both ends even when default rental hours flex.
    else if(earliest!=null && Math.max(540,Math.max(earliest,clock(s.start))+15)>=
      Math.min(960,Math.min(leave??1440,clock(s.end))-15))reason="conflict";
    else if(hazards.includes("pass")&&!(out?.manual&&back?.manual))reason="pass";
    return {out,back,showArrival:!!(ready||now),earliest,leave,reason,hazards,total:out&&back?out.minutes+back.minutes:null};
  }
  // Suggest a feasible ski window without relaxing rental or flight limits.
  function adjustment(ctx,rows,now=0){
    const start=clock(ctx.s.start),end=clock(ctx.s.end);
    if(start>=end||ctx.due<=ctx.ready)return null;
    const options=[];
    for(const {drive:d} of rows){
      if(d?.total==null||!["late","early"].includes(d.reason))continue;
      const a=Math.max(start,Math.ceil(d.earliest/30)*30);
      const b=Math.min(end,d.leave==null?end:Math.floor(d.leave/30)*30);
      if(Math.min(960,b-15)-Math.max(540,a+15)<60)continue;
      const s={...ctx.s,start:fmt(a),end:fmt(b)};
      const count=rows.filter(({r,drive})=>drive?.total!=null&&!evaluate({...ctx,s},r,-1,now).reason).length;
      if(count)options.push({start:s.start,end:s.end,count,change:a-start+end-b});
    }
    return options.sort((a,b)=>b.count-a.count||a.change-b.change)[0]||null;
  }
  function forDate(date,i){
    const raw=daySettings(date);
    const ctx=context(raw,lodging.legs(personal.stays||[],date));
    // With no saved drive settings the default start is a target, not a deadline.
    // Use the same current departure for the timeline and the remaining ski window.
    if((!raw&&date===japanDate())||(ctx.s.landing&&!raw?.start))ctx.autoStart=true;
    if(ctx.s.flight&&!raw?.end)ctx.autoEnd=true;
    const now=date===japanDate()?clock(new Date(Date.now()+32400000).toISOString().slice(11,16)):0;
    const cache=new Map();
    const get=r=>{
      if(!cache.has(r.id))cache.set(r.id,evaluate(ctx,r,i>=state.pastDays?i:-1,now));
      return cache.get(r.id);
    };
    return {ctx,get,now};
  }
  const w=(...args)=>wording(...args);
  function locations(){
    return {stay:w("當日住宿","That day's lodging","当日の宿"),morioka:w("盛岡站租車區","Morioka Station rental area","盛岡駅レンタカー周辺"),
      cts:w("新千歲國際線","CTS international","新千歳国際線"),ctsRental:w("新千歲北面租車區","CTS north rental area","新千歳北側レンタカー周辺"),
      custom:w("其他（手填車程）","Other (enter times)","その他（時間入力）")};
  }
  function waypoint(key,stay,name){
    if(key==="custom"&&name)return {name,rentalQuery:name};
    if(key==="stay")return stay;
    return pins[key]?{name:locations()[key],confirmed:true,pin:pins[key]}:null;
  }
  function controls(ctx,applyMode=""){
    const {s,ready,due}=ctx,names=locations();
    const select=(k,label)=>`<label>${label}<select data-car="${k}">${Object.entries(names).map(([id,name])=>
      `<option value="${id}" ${id===s[k]?"selected":""}>${name}</option>`).join("")}</select></label>`;
    const field=(k,label,max)=>`<label>${label}<input data-car="${k}" value="${s[k]}" ${max?'type="number" min="0" required max="'+max+'"':'type="time"'+(["start","end"].includes(k)?" required":"")}></label>`;
    const limits=[(s.pickup||s.landing)&&w("最早開車 ","Drive from ","運転開始 ")+fmt(ready),
      Number.isFinite(due)&&w("最遲抵達終點 ","Destination by ","目的地着期限 ")+fmt(due)].filter(Boolean);
    if(s.flight||s.landing){
      if(s.landing)limits.push(w("抵達","Landing","到着便")+" "+s.landing+" · "+names[s.origin]);
      if(s.flight)limits.push(names[s.destination]+" · "+w("起飛","Flight","出発便")+" "+s.flight);
    }
    return `<details class="car-controls"><summary>${s.start} – ${s.end} JST
      ${limits.length?`<small>${limits.join(" · ")}</small>`:""}</summary>
      <div class="daily-controls">
      ${ctx.rental?"":`${select("origin",w("出發點","Start","出発地"))}${select("destination",w("終點","Finish","目的地"))}`}
      ${field("start",w("最遲到雪場","Arrive at resort by","スキー場着期限"))}${field("end",w("最早離開雪場","Leave resort from","スキー場出発可能時刻"))}
      ${ctx.rental&&(ctx.autoStart||ctx.autoEnd)?`<small>${w("已按取還車時間調整預設時段。","Default window adjusts for pickup and return.","貸出・返却に合わせて標準時間を調整します。")}</small>`:""}
      <strong style="grid-column:1/-1">${w("取還車及航班","Rental & flights","貸出返却とフライト")}</strong>
      ${ctx.rental?"":`${field("pickup",w("取車可開走時間","Car ready","貸出後の出発時刻"))}${field("drop",w("最遲還車到店","Reach rental office by","返却店到着期限"))}`}
      ${field("landing",w("航班抵達","Flight lands","到着便"))}${field("flight",w("航班起飛","Flight departs","出発便"))}
      ${field("after",w("落機至開車（分）","Landing to drive (min)","到着から運転まで（分）"),720)}
      ${field("before",w("還車至起飛預留（分）","Pre-flight buffer (min)","出発便前の余裕（分）"),720)}
      ${field("buffer",w("每程冬季預留（分）","Extra per leg (min)","冬季の余裕・片道（分）"),180)}
      </div><small>${w("只限當日。還車至起飛請計入接駁、寄艙及安檢；終點須自行選定。","Same day only. Select the finish and allow for rental return, shuttle, bags and security.","当日のみ。目的地を指定し、返却・送迎・荷物・保安検査の時間を含めてください。")}</small>
      <button class="icon-btn" type="button" data-car-save>${w("套用","Apply","適用")}</button>
      <button class="icon-btn" type="button" data-car-reset>${w("只重設自駕設定","Reset driving only","車の設定のみリセット")}</button>
      ${applyMode}
      <small class="pick-explain">${w("一般路網估算，另加每程","Road estimates plus","経路の目安＋片道")} ${s.buffer} ${w("分鐘。雪場天氣只供參考，非即時路況。請查封路。","min per leg. Resort weather only. Check closures.","分。スキー場予報のみ。通行規制を確認。")}</small></details>
      <small class="pick-explain road-source"><a target="_blank" rel="noreferrer" href="https://www.jartic.or.jp/">${w("查路況","Road alerts","道路情報")} ↗</a> · OSRM · <a target="_blank" rel="noreferrer" href="https://www.openstreetmap.org/copyright">© OpenStreetMap</a></small>`;
  }
  function notes(v){
    const labels={
      window:w("離場須晚於到場","Leave after arrival","出発時刻を確認"),
      airport:w("請設定機場或租車接駁點","Set an airport or rental transfer point","空港またはレンタカー拠点を設定"),
      conflict:w("時間限制衝突","Conflicting limits","時間指定が矛盾"),
      needOut:w("去程時間未核實","Outbound unknown","往路不明"),
      needBack:w("回程時間未核實","Return unknown","復路不明"),
      late:w("趕不及到場","Arrival too late","到着遅れ"),
      early:w("須提早離場","Leave earlier","早めの出発が必要"),
      pass:w("勿依賴八幡平冬季封路路段，請核對繞道","Verify winter detour around Hachimantai closures","八幡平の冬季通行止め・迂回路を確認"),
      snow:w("大雪","Heavy snow","大雪"),wind:w("強風或吹雪風險","Wind or drifting snow","強風・吹雪注意"),
      ice:w("可能結冰","Possible ice","凍結注意"),unknown:w("天氣資料不足","Weather incomplete","気象情報不足")
    };
    return [...new Set([v.reason,...v.hazards])].filter(Boolean).map(k=>"⚠ "+labels[k]).join(" · ");
  }
  function duration(leg){
    if(!leg)return "—";
    const dist=state.unit==="imperial"?(leg.km*.621371).toFixed(1)+" mi":leg.km+" km";
    return leg.minutes+w(" 分"," min","分")+" · "+(leg.manual?w("手填","entered","入力値"):dist);
  }
  function timing(v){
    if(v.reason==="conflict")return "";
    return [v.earliest!=null&&v.showArrival&&w("最早到場 ","Earliest arrival ","最早着 ")+fmt(v.earliest),
      v.leave!=null&&w("最遲離場 ","Leave by ","出発期限 ")+fmt(v.leave)].filter(Boolean).join(" · ");
  }
  function card(r,drive){
    const {ctx}=drive,v=drive.get(r);
    const fields=[ctx.from,ctx.to].map(({token,pin},j)=>{
      const label=j?w("回程","Return","復路"):w("去程","Out","往路");
      const resort=bases[r.id]?.join(",") || r.name_ja+" "+r.pref_ja+" 日本";
      const point=pin?.join(",")||(token.startsWith("custom:")?token.slice(7):"");
      const url=point&&lodging.directions(...(j?[resort,point]:[point,resort]));
      const leg=j?v.back:v.out;
      return `<label>${label} ${url?`<a target="_blank" rel="noreferrer" href="${url}">Maps ↗</a>`:""}
        <input type="number" min="1" max="1439" data-mins="${j}" ${token?"":"disabled"} value="${leg?.manual?leg.minutes:""}"></label>`;
    }).join("");
    return `<div class="car-trip"><small>${w("去程","Out","往路")} ${duration(v.out)} / ${w("回程","Return","復路")} ${duration(v.back)}</small>
      <b>${timing(v)}</b><small>${notes(v)}</small>
      <details><summary>${w("核對或填寫車程","Check or enter drive time","経路・時間入力")}</summary>
      <small>${w("按地圖填分鐘，留空用估算。缺少住宿請先選起終點。開啟 Maps 會傳送兩端位置。","Minutes from Maps. Blank restores estimates. Set missing endpoints above. Maps receives both locations on opening.","分単位。空欄で推定値に戻ります。地点未設定時は上で選択。Mapsに両地点を送信します。")}</small>
      <div class="daily-controls">${fields}</div><button type="button" class="icon-btn" data-car-time="${r.id}">${w("儲存車程","Save times","時間を保存")}</button></details></div>`;
  }
  return {rentals,rental,saveRental,travel,setMode,daySettings,locations,adjustment,settings,waypoint,context,evaluate,forDate,controls,notes,timing,duration,card};
})();
if(typeof module!=="undefined")module.exports=drivePlan;
