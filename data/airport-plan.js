// Same-day airport connections in JST. A hotel transfer is not a ski bus.
const airportPlan=(()=>{
  const guide=typeof module==="undefined"?shuttleGuide:require("./shuttle-guide.js");
  const express=guide.sahoroExpress;
  const time=s=>typeof s==="string"&&/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(s)?+s.slice(0,2)*60 + +s.slice(3):null;
  const fmt=n=>n<0?"< 00:00":n>=1440?"> 23:59":String(Math.floor(n/60)).padStart(2,"0")+":"+String(n%60).padStart(2,"0");
  const minutes=(v,fallback=null,min=1)=>["string","number"].includes(typeof v)&&/^\d+$/.test(v)&&
    +v>=min&&+v<=1439?+v:fallback;
  const w=(...args)=>wording(...args);

  function settings(raw={}){
    const a=raw?.airport;
    return {landing:time(raw?.landing)==null?"":raw.landing,flight:time(raw?.flight)==null?"":raw.flight,
      route:["intl","domestic","manual"].includes(a?.route)?a.route:"intl",
      after:minutes(a?.after,90,0),before:minutes(a?.before,180,0),
      inbound:minutes(a?.inbound),outbound:minutes(a?.outbound),local:minutes(a?.local)};
  }
  function calculate(day,raw,stays,now="",today=""){
    const s=settings(raw);
    const guest=stays.find(h=>(h.start===day||h.end===day)&&guide.identify(h)==="sahoro");
    const rows=[];
    const current=time(now)??0;
    for(const dir of ["inbound","outbound"]){
      const incoming=dir==="inbound",flight=time(incoming?s.landing:s.flight);
      if(flight==null)continue;
      const line=express[dir];
      const direct=!!guest&&s.route!=="manual"&&(incoming?guest.start:guest.end)===day;
      const buffer=Math.max(incoming?s.after:s.before,direct?line.minGap:0);
      const limit=flight+(incoming?buffer:-buffer);
      const row={incoming,direct,flight,buffer,limit};
      rows.push(row);
      if(direct){
        const domestic=s.route==="domestic";
        if(day<line.start||day>line.end){row.reason="season";continue;}
        row.runs=line.runs.map(([code,first,second,last])=>{
          const depart=time(incoming&&!domestic?second:first);
          const arrive=time(!incoming&&!domestic?second:last);
          const meet=depart-line.meet;
          const gap=incoming?depart-flight:flight-arrive;
          return {code,depart,arrive,meet,gap,missed:meet<current,ok:gap>=buffer&&meet>=current};
        });
        // Maximise time at the hotel without sacrificing the traveller's buffer.
        row.selected=incoming?row.runs.find(r=>r.ok):row.runs.filter(r=>r.ok).at(-1);
        if(!row.selected){row.reason="conflict";continue;}
        row.hotel=incoming?row.selected.arrive:row.selected.meet;
        row.cutoff=new Date(Date.parse(day)-express.bookDays*86400000).toISOString().slice(0,10);
        row.expired=today>row.cutoff;
      }else{
        if(s[dir]==null){row.reason="unknown";continue;}
        row.hotel=limit+(incoming?s[dir]:-s[dir]);
        if(row.hotel>=1440||row.hotel<0||(!incoming&&row.hotel<current))row.reason="conflict";
      }
    }
    const ready=rows.find(x=>x.incoming)?.hotel;
    const due=rows.find(x=>!x.incoming)?.hotel;
    const impossible=ready!=null&&due!=null&&ready>=due;
    const reason=impossible||rows.some(x=>x.reason==="conflict")?"airportConflict":
      rows.some(x=>x.reason)?"airportUnknown":"";
    return {s,guest,rows,ready,due,reason,impossible,current};
  }
  function forDate(day){
    const today=japanDate();
    return calculate(day,personal.driveDays?.[day],personal.stays||[],
      day===today?new Date(Date.now()+32400000).toISOString().slice(11,16):"",today);
  }
  function summary(plan){
    const {s,rows}=plan;
    const text=[s.landing&&w("降落","Landing","到着便")+" "+s.landing,
      s.flight&&w("起飛","Departure","出発便")+" "+s.flight].filter(Boolean);
    if(!text.length)return "";
    const details=rows.map(row=>{
      const label=row.incoming?w("到酒店","At hotel","ホテル着"):row.direct?w("前台集合","Reception","フロント集合"):w("最遲離店","Leave hotel by","ホテル出発期限");
      if(row.reason==="season")return w("未有當日班表","No timetable for this date","対象日の時刻表なし");
      if(row.reason==="conflict")return w("時間不足","No connection fits","接続不可");
      if(row.reason)return w("請填交通時間","Enter transfer time","移動時間を入力");
      return (row.selected?row.selected.code+" · ":"")+label+" "+fmt(row.hotel);
    });
    if(plan.impossible)details.push(w("時間衝突","Times conflict","時刻が矛盾しています"));
    return text.join(" · ")+" JST · "+w("機場交通","Airport transfer","空港アクセス")+" · "+details.join(" · ");
  }

  // No individual departures are published for the hotel–slope shuttle.
  // A guest can budget that leg, including time waiting or collecting bags.
  function hotelWindow(plan,lift){
    if(!plan.guest||plan.reason||!plan.rows.length)return null;
    const {local}=plan.s;
    const first=Math.max(plan.ready??0,plan.current);
    const last=plan.due??1440;
    const start=Math.max(540,time(lift?.hours?.[0])??0,first+(local??0)+15);
    const finish=Math.min(960,time(lift?.hours?.[1])??1440,time(lift?.last)??1440,last-(local??0)-15);
    if(lift?.blocked||finish<=start)return {minutes:0};
    return local?{start,finish,minutes:finish-start}:null;
  }
  function detail(plan,day){
    const {rows,s,guest}=plan;
    if(!rows.length)return "";
    const min=w(" 分"," min","分");
    const lines=rows.map(row=>{
      const label=row.incoming?w("機場最早出發","Earliest airport departure","空港出発下限"):w("最遲抵達機場","Airport by","空港着期限");
      const parts=[label+" "+fmt(row.limit)+" · "+w("預留 ","Buffer ","余裕 ")+row.buffer+min];
      if(row.direct)parts.push(s.route==="intl"?w("新千歲國際線","CTS international","新千歳国際線"):w("新千歲國內線","CTS domestic","新千歳国内線"));
      const rides=(row.runs||[]).map(r=>{
        const status=r.missed?w("已過集合時間","Meeting time passed","集合時刻経過"):
          r.gap<row.buffer?w("比預留少 ","Short by ","不足 ")+(row.buffer-r.gap)+min:
          w("相隔 ","Gap ","間隔 ")+r.gap+min;
        return '<div class="flight-run"><span>'+(r===row.selected?w("建議 ","Suggested ","候補 "):"")+r.code+" · "+fmt(r.depart)+" → "+fmt(r.arrive)+"</span><span>"+status+"</span></div>";
      }).join("");
      const chosen=row.selected;
      const note=chosen?[row.incoming?w("機場報到","Airport check-in","空港集合")+" "+fmt(chosen.meet):"",
        w("車程 ","Ride ","乗車 ")+(chosen.arrive-chosen.depart)+min,
        row.expired?w("預約期限已過，只限已預約","Booking closed. Existing reservations only","予約期限経過・予約済みの方のみ"):
          w("住客須預約，截止日 ","Guests must book by ","宿泊者限定・予約期限 ")+row.cutoff].filter(Boolean).join(" · "):"";
      return "<small>"+parts.join(" · ")+"</small>"+rides+(note?"<small>"+note+"</small>":"");
    });
    if(rows.some(r=>r.direct))lines.push('<a href="'+express.url+'" target="_blank" rel="noreferrer">'+w("官方班表及預約","Timetable and booking","公式時刻表・予約")+" ↗</a>");
    if(guest&&!plan.reason){
      const focus=dailyPicks.liftFocus(personal.liftFocus,prefs().mode);
      const slot=hotelWindow(plan,dailyPicks.liftPlan("sahoro",day,focus));
      const result=slot?.minutes===0?w("佐幌日滑時間不足","No daytime ski window at Sahoro","サホロの日中滑走時間なし"):
        slot?w("佐幌日滑估算","Estimated Sahoro skiing","サホロ滑走目安")+" "+fmt(slot.start)+"–"+fmt(slot.finish)+" · "+slot.minutes+min:
        w("填酒店至雪場單程時間，試算佐幌日滑時段。","Enter hotel–slope time to estimate skiing at Sahoro.","ホテルとゲレンデの片道時間を入力してください。");
      lines.push("<small>"+result+"</small>");
    }
    return '<aside class="trip-risk flight-notice" role="status"><strong>'+summary(plan)+'</strong>'+lines.join("")+'</aside>';
  }

  function controls({s,guest}){
    const field=(key,label,type="number")=>'<label>'+label+'<input data-air="'+key+'" type="'+type+
      '" value="'+(s[key]??"")+'" '+(type==="number"?'min="'+(["before","after"].includes(key)?0:1)+'" max="1439" step="1" inputmode="numeric"':"")+'></label>';
    const routes={intl:w("新千歲國際線","CTS international","新千歳国際線"),
      domestic:w("新千歲國內線","CTS domestic","新千歳国内線"),manual:w("自行填寫","Enter manually","手動入力")};
    const route=guest?'<label class="air-wide">'+w("佐幌機場接駁","Sahoro airport transfer","サホロ空港送迎")+
      '<select data-air="route">'+Object.entries(routes).map(([k,v])=>'<option value="'+k+'" '+(k===s.route?"selected":"")+'>'+v+'</option>').join("")+'</select></label>':"";
    return '<details class="air-controls"><summary>'+w("航班及機場交通","Flights & airport transfers","航空便・空港アクセス")+
      ' · JST</summary><div class="daily-controls">'+route+
      field("landing",w("航班抵達","Flight lands","到着便"),"time")+field("flight",w("航班起飛","Flight departs","出発便"),"time")+
      field("after",w("落機後預留（分）","After landing (min)","到着後の余裕（分）"))+
      field("before",w("起飛前預留（分）","Before flight (min)","出発前の余裕（分）"))+
      '<div class="air-wide daily-controls" data-air-manual '+(guest&&s.route!=="manual"?"hidden":"")+'>'+
      field("inbound",w("機場到酒店（分）","Airport to hotel (min)","空港→宿（分）"))+
      field("outbound",w("酒店到機場（分）","Hotel to airport (min)","宿→空港（分）"))+
      '<small class="air-wide">'+w("請計入等車、轉乘及步程。","Include waiting, transfers and walking.","待ち時間・乗換・徒歩を含めてください。")+'</small></div>'+
      (guest?field("local",w("酒店至雪場單程（分）","Hotel–slope one way (min)","宿とゲレンデの片道（分）"))+
        '<small>'+w("含等車及行李時間，另計兩端各 15 分鐘準備。","Include waiting and luggage. Allow 15 extra min at each end.","待ち時間・荷物込み。別途前後各15分。")+'</small>':"")+
      '</div><small>'+w("只計當日。航班時間與自駕共用，預留時間分開設定。請確認航空公司要求。",
        "Same day only. Flight times carry over to driving. Buffers are separate. Check airline deadlines.",
        "当日分のみ。便の時刻は車と共通、余裕時間は別設定。航空会社の締切をご確認ください。")+
      '</small><button type="button" class="icon-btn" data-air-save>'+w("套用","Apply","適用")+'</button></details>';
  }
  function save(data,day,values){
    const days=data.driveDays??={};
    const raw=days[day]||{};
    const {landing,flight,...airport}=settings({...values,airport:values});
    days[day]={...raw,landing,flight,airport};
    return true;
  }
  return {calculate,forDate,settings,hotelWindow,summary,detail,controls,save};
})();
if(typeof module!=="undefined")module.exports=airportPlan;
