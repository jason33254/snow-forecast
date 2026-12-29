// Review civil days, not forecast offsets. An undecided resort is intentional.
const tripChecks = (() => {
  const w = (...args) => wording(...args);
  const date = day => day.slice(5).replace("-","/");
  const time = t => /^([01]\d|2[0-3]):[0-5]\d$/.test(t) ? Number(t.slice(0,2))*60 + Number(t.slice(-2)) : null;
  const labels = {
    missing:["未安排住宿","Night without lodging","宿泊先が未登録"],
    overlap:["住宿日期重疊","Overlapping stays","宿泊日が重複"],
    pin:["請確認住宿位置","Confirm hotel location","宿泊場所を確認"],
    rental:["租車日期重疊","Overlapping rentals","レンタカー期間が重複"],
    pickup:["取車早過落機及入境預留時間","Pickup before arrival buffer ends","到着後の余裕時間内に貸出"],
    drop:["還車遲過航班報到期限","Car return after airport deadline","空港到着期限より返却が遅い"],
    flight:["航班及接駁時間有衝突","Flight or transfer conflict","航空便と乗り継ぎの時間が重複"],
    transfer:["請確認機場交通時間","Check airport transfer time","空港への移動時間を確認"],
    window:["結束時間早於或等於開始時間","End must follow start","終了時刻は開始より後に設定"],
    transit:["當日選了公共交通，請確認取還車安排","Transit selected on pickup or return day","貸出・返却日の公共交通を確認"],
    route:["請確認可用班次及車站","Check stops and timetables","停留所と時刻を確認"],
    road:["請確認自駕時間及路線","Check driving times and route","車の所要時間と経路を確認"],
    tight:["車程與滑雪或取還車時間有衝突","Drive conflicts with skiing or rental times","滑走・貸出時間と車移動が重複"],
    visit:["同一日已安排多個雪場，請核對轉場時間","Multiple resorts today. Check transfer time","同日の複数スキー場間の移動を確認"],
  };
  function audit(p,j,drive,airport,visitCheck,today="",now="") {
    const first=j.days[0], last=j.days.at(-1);
    const stays=(p.stays||[]).filter(s=>s.start<=last&&s.end>=first).sort((a,b)=>a.start.localeCompare(b.start));
    const rentals=drive.rentals(p).filter(r=>r.start<=last&&r.end>=first);
    const issues=[], flights=[], modes=new Set();
    function issue(day,code,info="") {
      if(!issues.some(v=>v.day===day&&v.code===code&&v.info===info))issues.push({day,code,info});
    }
    for (const s of stays) {
      if (!s.confirmed || !s.pin) issue(s.start<first?first:s.start,"pin",s.name);
    }
    // Include rest nights and same-day changes, excluding the departure night.
    const days=new Set(j.days);
    const span=(Date.parse(last)-Date.parse(first))/86400000;
    if(span<=366)for(let i=0;i<span;i++)
      days.add(new Date(Date.parse(first)+i*86400000).toISOString().slice(0,10));
    for(const day of [...days].sort()) {
      const nights=stays.filter(s=>s.start<=day&&s.end>day);
      if(!nights.length && day<last)issue(day,"missing");
      if(nights.length>1)issue(day,"overlap");
      const cars=rentals.filter(r=>r.start<=day&&day<=r.end);
      if(cars.length>1)issue(day,"rental");
      const car=cars[0];
      const visits=p.trips.filter(v=>v.date===day);
      const base=j.travel?.[day] || p.flexTravel?.[day];
      const raw=visits.length?p.transport?.[day+"/"+visits[0].resort]:base;
      const mode=drive.travel(day,raw,p)?.mode==="transit"?"transit":"driving";
      if(j.days.includes(day))modes.add(mode);
      if(visits.length>1)issue(day,"visit");
      if(raw?.start && raw?.end && raw.start>=raw.end)issue(day,"window");
      if(car && [car.start,car.end].includes(day) && car.transit.includes(day))issue(day,"transit");
      const s=drive.settings(drive.daySettings(day,p));
      const ready=s.landing?time(s.landing)+s.after:null;
      const due=s.flight?time(s.flight)-s.before:null;
      if(s.pickup && s.drop && s.pickup>=s.drop)issue(day,"window");
      if(s.pickup && ready!=null && time(s.pickup)<ready)issue(day,"pickup");
      if(s.drop && due!=null && time(s.drop)>due)issue(day,"drop");
      if(s.landing||s.flight) {
        const connection=airport.calculate(day,p.driveDays?.[day],stays,day===today?now:"",today);
        flights.push({day,mode,connection,s});
        if(mode==="transit" && connection.reason)
          issue(day,connection.reason==="airportConflict"?"flight":"transfer");
        if(mode==="driving" && (ready>=1440 || (due!=null && (due<0 || ready!=null && due<=ready))))issue(day,"flight");
      }
      for(const visit of visits) {
        const check=visitCheck?.(visit,day===today?now:"");
        if(check)issue(day,check.code,check.info);
      }
    }
    return {first,last,stays,rentals,issues,flights,modes:[...modes]};
  }
  function checkVisit(v,now) {
    const r=state.allResorts.find(x=>x.id===v.resort);
    if(!r)return {code:"route"};
    const raw=personal.transport?.[v.date+"/"+v.resort];
    if(drivePlan.travel(v.date,raw)?.mode==="transit"){
      const check=dailyPicks.assess(tripTransport,v.date,r,tripTransport.preferences(v.date,r.id,raw),now);
      if(check.reason || check.service?.check)
        return {code:"route",info:journeys.transitReasons(w)[check.reason] || getResortTitle(r)};
    } else {
      const result=drivePlan.forDate(v.date,state.allDates.indexOf(v.date)).get(r);
      if(result.reason || result.total==null)
        return {code:["early","late","window","conflict"].includes(result.reason)?"tight":"road",info:getResortTitle(r)};
    }
  }
  // Stays, rentals and individual visits can be saved before a region is
  // chosen. Show those plans too, without creating new trips in storage.
  function summaries(p,drive) {
    const items=[...(p.journeys||[])];
    const ranges=[...(p.stays||[]),...drive.rentals(p),
      ...p.trips.map(t=>({start:t.date,end:t.date}))].sort((a,b)=>a.start.localeCompare(b.start));
    const extra=[];
    for(const {start,end} of ranges){
      if(items.some(j=>j.days[0]<=end && j.days.at(-1)>=start))continue;
      const prev=extra.at(-1);
      if(prev && start<=prev.end){
        if(end>prev.end)prev.end=end;
      }else extra.push({start,end});
    }
    for(const {start,end} of extra){
      const n=(Date.parse(end)-Date.parse(start))/86400000;
      const days=n>366?[start,end]:Array.from({length:n+1},(_,i)=>new Date(Date.parse(start)+86400000*i).toISOString().slice(0,10));
      items.push({days,areas:[]});
    }
    return items.sort((a,b)=>a.days[0].localeCompare(b.days[0]));
  }
  function render() {
    const panel=document.getElementById("trip-overview-panel");
    const items=summaries(personal,drivePlan);
    panel.hidden=journeys.editing()||!items.length;
    if(panel.hidden)return;
    const list=document.getElementById("trip-overview-list");
    list.replaceChildren();
    const node=(parent,type,text,cls)=>{
      const n=document.createElement(type);
      if(cls)n.className=cls;
      n.textContent=text;
      parent.append(n);
      return n;
    };
    let alerts=0;
    const today=japanDate(), now=new Date(Date.now()+32400000).toISOString().slice(11,16);
    for(const item of items) {
      const row=audit(personal,item,drivePlan,airportPlan,checkVisit,today,now);
      alerts+=row.issues.length;
      const card=node(list,"article","","trip-summary");
      card.classList.toggle("is-active",item.days.includes(calendarDay));
      function jump(day) {
        panel.open=false;
        journeys.reset(day);
        chooseDay(day);
        planner.scrollTop=0;
        document.querySelector("#trip-days [aria-pressed=true]")?.focus({preventScroll:true});
      }
      const start=item.days.find(d=>d>=today)||row.first;
      const region=journeys.title(item)||row.stays[0]?.name||w("行程","Trip","旅程");
      const link=node(card,"button",region+"  ›","trip-jump");
      link.type="button";
      link.onclick=()=>jump(start);
      const period=row.first===row.last?row.first:row.first+" – "+(row.last.slice(0,4)===row.first.slice(0,4)?date(row.last):row.last);
      node(card,"strong",period+" · "+row.modes.map(m=>m==="transit"?w("公共交通","Transit","公共交通"):w("自駕","Drive","車")).join(" / "));
      for(const stay of row.stays) {
        const place=node(card,"details","","summary-stay");
        node(place,"summary",date(stay.start)+"–"+date(stay.end)+"  "+(stay.name||stay.address||w("住宿","Stay","宿泊")));
        node(place,"div",[stay.address,stay.checkInTime&&w("入住 ","Check-in ","到着 ")+stay.checkInTime,stay.checkOutTime&&w("退房 ","Check-out ","出発 ")+stay.checkOutTime,stay.notes].filter(Boolean).join(" · ")||"—");
      }
      for(const r of row.rentals) {
        const names=drivePlan.locations();
        const place=k=>r[k]==="custom"?r[k+"Name"]:names[r[k]];
        node(card,"p",w("租車 ","Rental ","レンタカー ")+date(r.start)+" "+r.pickup+" "+place("origin")+" → "+date(r.end)+" "+r.drop+" "+place("destination"));
      }
      for(const f of row.flights) node(card,"p",date(f.day)+" · "+(f.mode==="transit"?airportPlan.summary(f.connection):
        [f.s.landing&&w("抵達 ","Land ","到着 ")+f.s.landing,f.s.flight&&w("起飛 ","Fly ","出発 ")+f.s.flight].filter(Boolean).join(" · ")+" JST"));
      if(!row.issues.length)node(card,"small",w("已填資料未見時間衝突","No conflicts found in entered times","入力した時刻に矛盾なし"));
      for(const {day,code,info} of row.issues) {
        const button=node(card,"button",date(day)+" · "+w(...labels[code])+(info?" · "+info:"")+" ›","trip-issue");
        button.type="button";
        button.onclick=()=>jump(day);
      }
    }
    document.getElementById("trip-overview-title").textContent=w("行程總覽","Trip overview","旅程一覧")+
      " ("+items.length+") · "+(alerts?w(alerts+" 項待核對",alerts+" to check",alerts+"件要確認"):w("查看安排","View plans","予定を確認"));
  }
  return {audit,render,summaries};
})();
if(typeof module!=="undefined")module.exports=tripChecks;
