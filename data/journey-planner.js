// Loose plans live alongside dated resort visits, never replacing those visits.
const journeys=(()=>{
  const el=id=>document.getElementById(id);
  const tools=el("journey-tools"), grid=el("month-grid"), choices=el("journey-choices");
  let active="", draft=null, anchor="", drag=null;
  const plans=()=>personal.journeys||[];
  const current=()=>plans().find(j=>j.id===active);
  const forDay=date=>current()?.days.includes(date)?current():plans().find(j=>j.days.includes(date));
  const nextDay=j=>j.days.find(d=>d>=japanDate())||j.days[0];
  const label=key=>{
    const group=tripAreas.groups.find(g=>g.key===key);
    const r=state.allResorts.find(r=>r.pref===key);
    return group?.[state.lang] || (r?getPrefName(key,r.pref_ja):"");
  };
  const title=j=>j.areas.map(label).filter(Boolean).join(" + ");
  const count=n=>wording(n+" 天",n+(n===1?" day":" days"),n+"日間");
  const resorts=areas=>state.allResorts.filter(r=>tripAreas.includes(areas,r));
  const button=(action,text,primary=false)=>`<button type="button" class="${primary?"plan-submit":"icon-btn"}" data-journey="${action}">${text}</button>`;
  const allowed=(date,r)=>{
    const j=forDay(date);
    return !j || tripAreas.includes(j.areas,r);
  };
  function resumeDay(today){
    try{
      const day=localStorage.getItem("japan-snow-last-trip-day");
      if(!day||day<today||!/^\d{4}-\d{2}-\d{2}$/.test(day))return;
      const covers=s=>s.start<=day&&day<=s.end;
      if(forDay(day)||personal.trips.some(t=>t.date===day)||(personal.stays||[]).some(covers)||
        drivePlan.rentals(personal).some(covers)||personal.shortlists?.[day]?.length)return day;
    }catch{} // Storage can be disabled.
  }
  function flightNotice(date,transit){
    return transit?airportPlan.summary(airportPlan.forDate(date)):"";
  }
  // Both the home card and the planner use the same eligible resorts and travel window.
  function dayOptions(date,j,visits,anchor,hotel){
    const trip=visits[0],i=state.allDates.indexOf(date);
    const pool=j?resorts(j.areas):hotel?state.allResorts:state.allResorts.filter(r=>nearbyResorts.distance(anchor,r,prefs().radius)!==null);
    const travel=dailyPicks.settings(trip?drivePlan.travel(date,personal.transport?.[date+"/"+trip.resort]):travelFor(date));
    const transit=travel.mode==="transit";
    const drives=transit?null:drivePlan.forDate(date,i);
    const review=[];
    const ranked=dailyPicks.compare(pool.filter(r=>!visits.slice(1).some(v=>v.resort===r.id)),date,travel,anchor,drives,review);
    const top=ranked.filter(v=>!v.service?.check).slice(0,3);
    return {pool,travel,transit,drives,review,ranked,top};
  }

  function liveLiftText(live){
    const w=wording;
    const status={running:w("運行中","Running","運行中"),waiting:w("準備中","Preparing","準備中"),
      restricted:w("運行受限","Restricted","運行制限"),stopped:w("停駛","Stopped","運休")};
    const label=live.reason==="conflict"?goryuLifts.conflictLabel():status[live.kind]||w("狀態待確認","Check status","状況未確認");
    return label+" · "+new Date(Date.parse(live.updated)+32400000).toISOString().slice(11,16)+" JST";
  }

  function decisionCard(date){
    const today=date===japanDate();
    const card=el("tomorrow-card"),w=wording;
    const visits=personal.trips.filter(t=>t.date===date);
    const anchor=state.allResorts.find(r=>r.id===visits[0]?.resort);
    const j=forDay(date),stay=dailyPicks.base(date),i=state.allDates.indexOf(date);
    if(!anchor&&!stay&&!j)return;
    const legs=lodging.legs(personal.stays||[],date);
    const unconfirmed=[legs.from,legs.to].some(s=>s&&!stayLocation.confirmed(s));
    if(unconfirmed||(today&&!anchor&&!j&&!legs.from))return;
    card.hidden=false;
    card.dataset.skiDate=date;
    card.replaceChildren();
    const add=(parent,tag,text,cls)=>{
      const node=document.createElement(tag);
      if(cls)node.className=cls;
      node.textContent=text;
      parent.append(node);
      return node;
    };
    const heading=(today?t("today"):w("明天","Tomorrow","明日"))+" · "+date.slice(5).replace("-","/");
    const kicker=add(card,"span",heading,"tomorrow-date");
    const title=add(card,"strong",anchor?getResortTitle(anchor):today?w("今天去哪滑？","Where to ski today?","今日はどこで滑る？"):w("明天去哪滑？","Where to ski?","どこで滑る？"));
    const note=text=>add(card,"small",text);
    if(legs.from?.name)note(legs.from.name);
    const stale=i<state.pastDays||state.forecastExpired||state.forecastDelayed||state.refreshFailed;
    const {top=[],review=[],transit,drives}=stale?{}:dayOptions(date,j,visits,anchor,!anchor&&stay);
    if(today&&[anchor,...review.map(v=>v.r)].some(r=>r&&(r.id==="sahoro"||northLiftRoutes[r.id]))){
      goryuLifts.north().then(report=>{
        if(!card.hidden&&card.dataset.skiDate===date&&!planner.open&&dailyPicks.setReport(report))home(true);
      });
    }
    const pick=anchor?review.find(v=>v.r.id===anchor.id):top.find(v=>v.window?.minutes>0);
    // Resort opening, weather and the operator's lift board expire independently.
    // A selected lift warning remains relevant even when the resort can't be ranked.
    const target=anchor||pick?.r;
    const plan=target&&dailyPicks.liftPlan(target.id,date,dailyPicks.liftFocus(personal.liftFocus,prefs().mode));
    if(today&&anchor&&!pick){
      if(needsCheck(anchor.id))note(t("notice_"+openingStatus(anchor.id)));
      if(plan?.blocked&&plan.live)note(plan.name+" · "+liveLiftText(plan.live));
    }
    if(stale)return note(w("最新預報未確認，請更新後再決定","Check for a fresh forecast before deciding","最新予報を確認してから決めてください"));
    const mode=transit?w("公共交通","Transit","公共交通"):w("自駕","Driving","車");
    kicker.textContent+=" · "+mode;
    const flight=flightNotice(date,transit);
    if(flight)note(flight);
    const riskLabel=risk=>t(["windLow","windWatch","windHigh"][risk]||"windUnknown");
    if(!pick){
      if(anchor){
        note(w("預測強風停駛風險","Forecast lift wind risk","強風運休リスク予測")+" · "+riskLabel(liftRisk(anchor,i)));
        return note(w("請核對交通及纜車","Check transport and lifts","交通・運行を確認"));
      }
      if(review.length&&review.every(v=>v.risk===2))return note(w("強風停駛風險高，請查看其他選擇","High lift wind risk. Review alternatives.","強風による運休リスク高。別の候補を確認"));
      return note(transit?w("未能確認來回班次，查看交通限制","Round trip unconfirmed. Review travel limits.","往復便未確認。交通条件を確認"):
        w("未有合適推薦，查看車程及雪況","No suitable pick yet. Check travel and snow.","候補なし。移動時間と雪況を確認"));
    }
    const {r,drive,service,window:slot,risk}=pick;
    title.textContent=getResortTitle(r);
    kicker.textContent+=" · "+(anchor?w("已選","Planned","選択済み"):w("推薦","Suggested","おすすめ"));
    const events=dailyPicks.timeline(service,drive,drives?.ctx.s,slot,plan);
    const start=events.find(e=>e.key==="leave"||e.key==="depart")||events.find(e=>e.key==="board");
    const now=new Date(Date.now()+32400000);
    const minute=now.getUTCHours()*60+now.getUTCMinutes();
    const grid=add(card,"span","","tomorrow-metrics");
    const metric=(label,value)=>{
      const item=add(grid,"span","");
      add(item,"small",label);
      return add(item,"b",value);
    };
    const timing=start?.key==="board"?w("上車","Board","乗車"):start?.key==="leave"?w("最遲離店","Leave by","宿出発目安"):w("建議出發","Depart","出発目安");
    const clock=m=>String(Math.floor(m/60)).padStart(2,"0")+":"+String(m%60).padStart(2,"0");
    const departure=today&&start?.key==="depart"?Math.max(minute,start.at):start?.at;
    metric(timing+" JST",departure!=null&&(!today||slot?.minutes>0&&departure>=minute)?clock(departure):"—");
    const usable=slot?.minutes>0&&!service?.check&&!drive?.reason&&!pick.liftBlocked;
    metric(w("預計可滑","Ski time","滑走目安"),usable?Math.floor(slot.minutes/60)+"h "+String(slot.minutes%60).padStart(2,"0")+"m":"—");
    metric(w("停駛風險","Lift risk","運休リスク"),riskLabel(risk)).dataset.risk=risk;
    const flags=[];
    if(!["open","partial"].includes(pick.status))flags.push(w("請核對營業狀態","Check opening status","営業状況を確認"));
    if(today&&plan?.live){
      flags.push(plan.name+" · "+liveLiftText(plan.live));
    }else if(today)flags.push(w("纜車實況待確認","Check live lift status","リフト運行状況を確認"));
    if(today&&transit&&!service)flags.push(w("未能確認餘下來回班次","No confirmed remaining round trip","残りの往復便は未確認"));
    else if(pick.liftBlocked&&!plan?.live)flags.push(w("目標纜車未有服務","Target lift unavailable","対象リフト運休"));
    else if(!usable&&!pick.liftBlocked)flags.push(w("請核對來回交通","Check round trip","往復交通を確認"));
    else if(usable&&!plan?.hours)flags.push(w("只計交通，請核對末班纜車","Travel estimate only. Check last lift.","移動のみ。最終リフトを確認"));
    if(service&&dailyPicks.feasibility({service})!=="matched")flags.push(w("核對預約及班次","Check booking and buses","予約・時刻を確認"));
    if(drive?.hazards?.length)flags.push(drivePlan.notes(drive));
    if(pick.incompleteWind)flags.push(w("風況資料不完整","Wind data incomplete","風のデータ不足"));
    const snow=r.models.consensus[i];
    if(Number.isFinite(snow))flags.unshift(t("planSnow")+" "+fmtSnow(snow));
    if(flags.length)note(flags.join(" · "));
    if(today&&anchor&&(!usable||risk===2||!["open","partial"].includes(pick.status))){
      const backup=top.find(v=>v.r.id!==anchor.id&&v.window?.minutes>0&&!v.drive?.hazards?.length&&
        (!transit||dailyPicks.feasibility(v)==="matched"));
      note(backup?w("比較其他雪場","Compare alternative","別の候補を比較")+" · "+getResortTitle(backup.r)+" ›":
        w("暫未找到合適替代，請核對行程","No confirmed alternative. Check trip.","代替候補なし。旅程を確認"));
    }
  }

  function home(visible){
    const entry=el("trip-entry");
    const card=el("tomorrow-card");
    card.hidden=true;
    entry.hidden=!visible;
    if(!visible)return;
    const today=japanDate(),tomorrow=japanDate(1),w=wording;
    if(tripReturn){
      entry.dataset.skiDate="";
      entry.querySelector("strong").textContent=w("返回行程","Back to trip","旅程に戻る")+" · "+tripReturn.day;
      entry.querySelector("small").textContent=w("繼續查看候選雪場","Resume browsing resorts","候補の確認を続ける");
      return;
    }
    const dates=[...plans().flatMap(j=>j.days),...personal.trips.map(t=>t.date),
      ...drivePlan.rentals(personal).filter(r=>r.end>=today).map(r=>r.start<today?today:r.start),
      ...(personal.stays||[]).filter(s=>s.end>=today).map(s=>s.start<today?today:s.start)];
    const evening=new Date(Date.now()+9*3600000).getUTCHours()>=16;
    const visit=d=>personal.trips.find(t=>t.date===d);
    const day=resumeDay(today)||(evening&&(visit(tomorrow)||plans().some(j=>j.days.includes(tomorrow))||dailyPicks.base(tomorrow))
      ?tomorrow:dates.filter(d=>d>=today).sort()[0]);
    let heading=w("規劃滑雪旅程","Plan a ski trip","スキー旅行を計画");
    let note=w("先加住宿，出發前再揀雪場","Add a stay now, choose a resort later","宿を登録して、スキー場は後で選択");
    entry.dataset.skiDate=day||"";
    if(day){
      const r=state.allResorts.find(r=>r.id===visit(day)?.resort);
      const stay=dailyPicks.base(day),i=state.allDates.indexOf(day);
      const when=day===tomorrow?w("明天","Tomorrow","明日"):day===today?t("today"):day.slice(5).replace("-","/");
      const wind=r && i>=state.pastDays && liftRisk(r,i)>=2;
      heading=when+" · "+(r?getResortTitle(r):stay?.name||t("navTrip"));
      const days=Math.round((Date.parse(day)-Date.parse(today))/86400000);
      note=wind?w("⚠ 強風停駛風險高 · 查看替代雪場","⚠ High lift risk · See alternatives","⚠ 強風運休リスク高・他の候補を見る"):
        r?w("查看雪況及交通安排","Review snow and travel","雪況と交通を確認"):
        day===tomorrow?w("明天去哪滑？比較雪況及交通","Where to ski tomorrow? Compare options","明日はどこで滑る？雪況と交通を比較"):
        (days>1?w("還有 "+days+" 天 · ",days+" days to go · ","あと"+days+"日・"):"")+w("查看附近雪場","Explore nearby resorts","周辺のスキー場を見る");
    }
    const draftStay=day&&Object.values(lodging.legs(personal.stays||[],day)).find(s=>s&&!stayLocation.confirmed(s));
    if(draftStay){
      heading=day.slice(5)+" · "+draftStay.name;
      note=w("住宿草稿 · 請確認位置","Stay draft · Confirm location","宿の下書き · 位置を確認");
    }
    if(!evening)decisionCard(today);
    if(card.hidden)decisionCard(tomorrow);
    if(day===card.dataset.skiDate&&!card.hidden&&!draftStay)entry.hidden=true;
    entry.querySelector("strong").textContent=heading;
    entry.querySelector("small").textContent=note;
  }

  let expanded=false;
  const strip=el("trip-days"),earlier=el("trip-earlier"),later=el("trip-later");
  function dateEdges(){
    earlier.disabled=strip.scrollLeft<=1;
    later.disabled=strip.scrollLeft+strip.clientWidth>=strip.scrollWidth-1;
  }
  function centerDate(){
    const active=strip.querySelector('[aria-pressed=true]');
    if(!active||!strip.clientWidth)return;
    strip.scrollLeft+=active.getBoundingClientRect().left-strip.getBoundingClientRect().left-(strip.clientWidth-active.offsetWidth)/2;
    dateEdges();
  }
  strip.addEventListener("scroll",dateEdges,{passive:true});
  earlier.onclick=()=>strip.scrollBy({left:-strip.clientWidth});
  later.onclick=()=>strip.scrollBy({left:strip.clientWidth});
  if(typeof ResizeObserver==="function")new ResizeObserver(()=>requestAnimationFrame(centerDate)).observe(strip);
  else window.addEventListener("resize",centerDate);
  function dateStrip(){
    const month=el("journey-month");
    el("trip-date-nav").hidden=!!draft||expanded;
    earlier.setAttribute("aria-label",wording("顯示較早日期","Show earlier dates","前の日付を表示"));
    later.setAttribute("aria-label",wording("顯示較後日期","Show later dates","後の日付を表示"));
    if(draft)return;
    month.hidden=!expanded;
    const toggle=el("trip-month-toggle");
    toggle.setAttribute("aria-expanded",String(expanded));
    if(expanded){strip.replaceChildren();return;}
    const fmt=new Intl.DateTimeFormat(document.documentElement.lang,{weekday:"short",timeZone:"UTC"});
    strip.replaceChildren();
    for(let delta=-10;delta<=10;delta++){
      const value=new Date(Date.parse(calendarDay)+delta*86400000);
      if(value.getUTCFullYear()<1||value.getUTCFullYear()>9999)continue;
      const iso=value.toISOString().slice(0,10),btn=document.createElement("button");
      btn.type="button";
      const number=iso.slice(0,7)===calendarDay.slice(0,7)?value.getUTCDate():(value.getUTCMonth()+1)+"/"+value.getUTCDate();
      if(typeof number==="string")btn.classList.add("other-month");
      btn.setAttribute("aria-label",fmt.format(value)+" "+number+" · "+iso);
      btn.setAttribute("aria-pressed",String(!delta));
      btn.innerHTML=`<small>${fmt.format(value)}</small><b>${number}</b>`;
      if(personal.trips.some(v=>v.date===iso))btn.className="planned-day";
      if(drivePlan.rental(iso))btn.classList.add("rental-date");
      btn.onclick=()=>{select(iso);chooseDay(iso);el("trip-days").querySelector('[aria-pressed=true]').focus({preventScroll:true});};
      strip.append(btn);
    }
    requestAnimationFrame(centerDate);
  }
  function reset(date) {
    expanded=false;
    draft=null;
    const next=plans().filter(j=>j.days.some(d=>d>=japanDate())).sort((a,b)=>nextDay(a).localeCompare(nextDay(b)))[0];
    const today=japanDate();
    const stays=(personal.stays||[]).filter(stayLocation.confirmed).map(s=>s.start<today && today<=s.end?today:s.start);
    const tomorrow=new Date(Date.parse(today)+86400000).toISOString().slice(0,10);
    const suggestTomorrow=!date && new Date(Date.now()+9*3600000).getUTCHours()>=16 && (plans().some(j=>j.days.includes(tomorrow)) || dailyPicks.base(tomorrow)) &&
      !personal.trips.some(t=>t.date===today);
    stays.push(...drivePlan.rentals(personal).filter(r=>r.end>=today).map(r=>r.start<today?today:r.start));
    const day=date || resumeDay(today) || (suggestTomorrow && tomorrow) || [next && nextDay(next), ...stays, ...personal.trips.map(t=>t.date)].filter(d=>d>=japanDate()).sort()[0] || japanDate();
    active=plans().find(j=>j.days.includes(day))?.id||"";
    return day;
  }
  function paint(days) {
    for(const cell of grid.querySelectorAll("[data-day]")){
      const day=cell.dataset.day;
      const selected=days.includes(day);
      cell.classList.toggle("ski-date",selected);
      if(draft) cell.setAttribute("aria-pressed",String(selected));
      else cell.classList.toggle("other-ski-date",!selected&&plans().some(j=>j.days.includes(day)));
    }
    if(draft) {
      el("journey-count").textContent=count(days.length);
      tools.querySelector('[data-journey="next"]').disabled=!days.length;
    }
  }
  function rentalPanel(date){
    const box=el("trip-rentals"),w=wording,r=drivePlan.rental(date);
    const title=w("租車行程","Car rental","レンタカー");
    const names=drivePlan.locations();
    const location=(item,k)=>item[k]==="custom"?item[k+"Name"]:names[item[k]];
    const describe=item=>item.start+" "+item.pickup+" · "+location(item,"origin")+" → "+item.end+" "+item.drop+" · "+location(item,"destination");
    const transit=r?.transit.includes(date);
    box.replaceChildren();
    const manage=document.createElement("button");
    manage.type="button";
    manage.id="manage-rentals";
    manage.className="icon-btn";
    const caption=document.createElement("strong");
    caption.textContent=w("租車","Rental","レンタカー")+" ›";
    manage.append(caption);
    const summary=document.createElement("small");
    summary.textContent=r?describe(r):drivePlan.rentals(personal).length?w("查看或新增租車","View or add a rental","一覧・追加"):w("一次設定取車及還車","Set pickup and return once","貸出と返却を一括設定");
    manage.title=summary.textContent;
    manage.setAttribute("aria-label",title+" · "+summary.textContent);
    if(r) summary.textContent=r.start.slice(5).replace("-","/")+" "+r.pickup+" → "+r.end.slice(5).replace("-","/")+" "+r.drop;
    else summary.textContent=w("設定取還車","Pickup & return","貸出・返却");
    if(r&&(date===r.start||date===r.end))summary.textContent=describe(r);
    manage.append(summary);
    box.append(manage);
    if(r){
      const group=document.createElement("div");
      group.className="rental-day";
      const label=document.createElement("span");
      label.textContent=w("只改當日","This day only","当日のみ");
      group.append(label);
      for(const [mode,text] of [["driving",w("自駕","Drive","車")],["transit",w("公共交通","Transit","公共交通")]]){
        const b=document.createElement("button");
        b.type="button";b.className="icon-btn";b.dataset.rentalMode=mode;
        b.textContent=text;
        b.setAttribute("aria-pressed",String(transit===(mode==="transit")));
        b.onclick=()=>{
          if(changePlans(data=>drivePlan.setMode(data,date,mode)))renderPlans();
        };
        group.append(b);
      }
      box.append(group);
    }
    manage.onclick=()=>edit(r);
    function edit(old){
      const dialog=el("rental-editor");
      const part=(key,day,time,title)=>`<fieldset><legend>${title}</legend>
        <label>${w("日期","Date","日付")}<input required type="date" name="${day}" min="2000-01-01" max="2099-12-31"></label>
        <label>${w("時間","Time","時刻")} · JST<input required type="time" name="${time}"></label>
        <label>${w("地點","Location","場所")}<select name="${key}">${Object.entries(names).filter(([id])=>id!=="stay").map(([id,n])=>`<option value="${id}">${n}</option>`).join("")}</select></label>
        <label>${w("分店名稱或地址","Branch name or address","店舗名または住所")}<input name="${key}Name" maxlength="150"></label></fieldset>`;
      dialog.innerHTML=`<div class="stay-top"><h2 id="rental-title">${title}</h2><button type="button" class="icon-btn" data-close>${t("planClose")}</button></div>
        <div class="rental-list"></div>
        <form>${part("origin","start","pickup",w("取車","Pickup","貸出"))}
        ${part("destination","end","drop",w("還車","Return","返却"))}
        <small>${w("包括首尾兩日，預設自駕。中途跟當日住宿。租車區為估算位置，其他分店須另填車程。","Driving includes both dates. Intermediate days use lodging. Rental areas are approximate. Enter driving times for custom branches.","両日を含め車を使用。途中は当日の宿を利用。レンタカー周辺は概算、その他は所要時間を入力。")}</small>
        <p role="alert"></p><button class="plan-submit">${w("儲存租車行程","Save rental","保存")}</button>
        ${old?`<button class="icon-btn" type="button" data-remove>${w("刪除租車行程","Remove rental","レンタカーを削除")}</button>`:""}</form>`;
      const list=dialog.querySelector(".rental-list");
      const all=drivePlan.rentals(personal);
      if(all.length)for(const item of [...all,null]){
        const btn=document.createElement("button");
        btn.type="button";btn.className="icon-btn";
        btn.textContent=item?describe(item):w("＋ 新增租車","＋ Add rental","＋ 追加");
        btn.onclick=()=>edit(item);
        list.append(btn);
      }
      dialog.querySelector("[data-close]").onclick=()=>dialog.close();
      const f=dialog.querySelector("form"),fields=f.elements;
      for(const key of ["origin","destination","start","end","pickup","drop","originName","destinationName"])
        fields.namedItem(key).value=old?.[key]??(["start","end"].includes(key)?date:["origin","destination"].includes(key)?"morioka":"");
      for(const key of ["origin","destination"]){
        const menu=fields.namedItem(key),input=fields.namedItem(key+"Name");
        menu.onchange=()=>{input.required=menu.value==="custom";input.parentElement.hidden=!input.required;};
        menu.onchange();
      }
      function save(next){
        const msg=f.querySelector("[role=alert]");
        if(!changePlans(data=>drivePlan.saveRental(data,old,next))){
          msg.textContent=w("請確認還車時間較晚、日期沒有重疊及資料未被更改。","Return must be later. Check for overlaps or changed records.","返却日時、日程の重複、変更の有無を確認してください。");
          return;
        }
        dialog.close();
        const d=next&&(date<next.start||date>next.end)?next.start:date;
        select(d);chooseDay(d);
        personalDashboard.render();
      }
      f.onsubmit=e=>{
        e.preventDefault();
        const item=Object.fromEntries(new FormData(f));
        item.id=old?.id||crypto.getRandomValues(new Uint32Array(4)).join("-");
        item.transit=(old?.transit||[]).filter(d=>d>=item.start&&d<=item.end);
        for(const k of ["origin","destination"])if(item[k]!=="custom")delete item[k+"Name"];
        save(item);
      };
      if(old)f.querySelector("[data-remove]").onclick=()=>{if(confirm(t("planRemove")+" · "+describe(old)))save(null);};
      if(!dialog.open)dialog.showModal();
      dialog.scrollTop=0;
    }
  }
  function render() {
    const j=current();
    el("agenda-add").textContent=t("chooseResort");
    const destinations=draft?.step==="areas";
    grid.classList.toggle("selecting",!!draft);
    el("journey-month").hidden=destinations;
    el("journey-agenda").hidden=!!draft;
    choices.replaceChildren();
    if(draft)dateStrip();
    if(destinations) return areaForm();
    if(draft){
      tools.innerHTML=`<div class="journey-row">${button("cancel",t("planCancel"))}
        <strong id="journey-count"></strong>${button("next",wording("選擇目的地","Destinations","行き先")+" ›",true)}</div>
        <p class="trip-muted">${wording("點選首尾兩日或拖曳選取，再點個別日期可加減。","Tap the first and last day or drag. Tap individual days to adjust.","初日と最終日をタップ、またはドラッグ。日付をタップして追加・解除できます。")}</p>`;
      paint(draft.days);
      return;
    }
    const addTrip=button("new","＋ "+wording("新行程","New trip","新しい旅程"),!plans().length);
    tools.innerHTML=`<div class="journey-row trip-switcher">
      ${plans().length?`<select id="journey-select" aria-label="${t("navTrip")}"></select>`:addTrip}
      <button type="button" id="trip-month-toggle" class="icon-btn" aria-controls="journey-month" aria-expanded="${expanded}">${expanded?wording("收起","Close","閉じる"):wording("月曆","Calendar","月間")}</button>
      ${plans().length?`<details class="trip-manage"><summary>${wording("管理","Manage","管理")}</summary>
        <div>${j?button("edit",wording("編輯行程","Edit trip","旅程を編集")):""}${addTrip}</div></details>`:""}</div>`;
    if(plans().length){
      const select=el("journey-select");
      select.add(new Option(wording("所有行程","All trips","すべての旅程"),""));
      for(const item of plans())select.add(new Option(title(item)+" · "+item.days[0].slice(5).replace("-","/")+"–"+item.days.at(-1).slice(5).replace("-","/"),item.id));
      select.value=j?.id||"";
      select.onchange=()=>{
        active=select.value;
        chooseDay(current()?nextDay(current()):japanDate());
      };
    }
    if(j&&expanded)tools.insertAdjacentHTML("beforeend",`<p class="trip-muted">${j.days[0]} – ${j.days.at(-1)} · ${count(j.days.length)} · ${resorts(j.areas).length} ${wording("個雪場","resorts","スキー場")}</p>`);
    el("trip-month-toggle").onclick=()=>{expanded=!expanded;render();el("trip-month-toggle").focus({preventScroll:true});};
    dateStrip();
    paint(j?.days||plans().flatMap(x=>x.days));
    el("trip-lodging").replaceChildren();
    rentalPanel(calendarDay);
    lodging.calendar(calendarDay);
    el("trip-lodging").replaceChildren(el("manage-stays"));
    el("stay-summary").querySelectorAll(".stay-pending").forEach(node=>el("trip-lodging").append(node));
    refreshPicks();
  }
  function areaForm(){
    const prefs=[...new Set(state.allResorts.map(r=>r.pref))];
    const priority=pref=>draft.areas.some(a=>a===pref||tripAreas.groups.some(g=>g.key===a&&g.pref===pref)) ? 0 :
      ({Nagano:1,Niigata:2,Hokkaido:3})[pref] || 4;
    prefs.sort((a,b)=>priority(a)-priority(b));
    const box=(key,size)=>`<label><input type="checkbox" value="${key}" ${draft.areas.includes(key)?"checked":""}> ${label(key)} <small>${size}</small></label>`;
    tools.innerHTML=`<div class="journey-row">${button("back","‹ "+count(draft.days.length))}${button("cancel",t("planCancel"))}
      ${button("save",t("saveChanges"),true)}</div>
      <p class="trip-muted">${wording("可同時勾選多個縣或滑雪區，稍後再決定每日去向。","Mix prefectures and ski areas. Choose each day’s resort later.","複数の県やエリアを選択できます。各日のスキー場は後で決められます。")}</p>
      <input id="area-search" type="search" autocomplete="off" placeholder="${wording("搜尋目的地","Search destinations","行き先を検索")}" aria-label="${wording("搜尋目的地","Search destinations","行き先を検索")}">
      <div id="area-summary" aria-live="polite"></div><div id="area-list">
      ${prefs.map(pref=>`<section data-area="${pref}">${box(pref,resorts([pref]).length)}
        <div>${tripAreas.groups.filter(g=>g.pref===pref).map(g=>box(g.key,resorts([g.key]).length)).join("")}</div></section>`).join("")}</div>
      ${draft.original?button("remove",wording("刪除行程範圍","Remove trip dates and areas","日程とエリアを削除")):""}`;
    const list=el("area-list");
    function sync(){
      const n=resorts(draft.areas).length;
      el("area-summary").textContent=(draft.areas.map(label).join(" + ")||"—")+" · "+wording(n+" 個雪場",n+" resorts",n+" スキー場");
      tools.querySelector('[data-journey="save"]').disabled=!n;
      for(const input of list.querySelectorAll("input")){
        input.checked=draft.areas.includes(input.value);
        input.disabled=tripAreas.groups.some(g=>g.key===input.value&&draft.areas.includes(g.pref));
      }
    }
    list.onchange=e=>{
      const key=e.target.value;
      draft.areas=draft.areas.filter(a=>a!==key&&!tripAreas.groups.some(g=>g.pref===key&&g.key===a));
      if(e.target.checked)draft.areas.push(key);
      sync();
    };
    el("area-search").oninput=e=>{
      const q=e.target.value.trim().toLowerCase();
      for(const section of list.children){
        const pref=section.dataset.area;
        const names=tripAreas.groups.filter(g=>g.pref===pref).flatMap(g=>[g.en,g.ja,g.zh]);
        section.hidden=![pref,section.textContent,...names].some(s=>s.toLowerCase().includes(q));
      }
    };
    sync();
  }
  function save(remove){
    if(remove&&!confirm(wording("只刪除日期和地區設定，保留已安排的雪場？","Remove dates and areas? Scheduled resort visits will stay.","日程とエリアを削除しますか？登録済みのスキー場は残ります。")))return;
    const {id,days,areas,original}=draft;
    if(!changePlans(data=>{
      data.journeys ||= [];
      const existing=data.journeys.find(j=>j.id===id);
      if(JSON.stringify(existing)!==original){planMessage.textContent=t("changedTrip");return false;}
      const conflict=!remove && days.find(day=>data.journeys.some(j=>j.id!==id && j.days.includes(day)));
      if(conflict){
        let error=tools.querySelector("[role=alert]");
        if(!error){
          error=document.createElement("p");
          error.setAttribute("role","alert");
          tools.prepend(error);
        }
        error.textContent=conflict+" · "+wording("已屬於另一個行程，請修改日期。","Already in another trip. Choose a different date.","他の旅程と重複しています。日程を変更してください。");
        return false;
      }
      data.journeys=data.journeys.filter(j=>j.id!==id);
      if(!remove)data.journeys.push({id,days,areas,travel:Object.fromEntries(days.filter(d=>existing?.travel?.[d]).map(d=>[d,dailyPicks.settings(existing.travel[d])]))});
      return true;
    }))return;
    active=remove?"":id;
    draft=null;
    if(!remove&&!days.includes(calendarDay))calendarDay=nextDay(current());
    renderPlans();
    planner.scrollTop=0;
  }
  tools.onclick=e=>{
    const action=e.target.closest("[data-journey]")?.dataset.journey;
    if(!action)return;
    if(action==="save"||action==="remove")return save(action==="remove");
    anchor="";
    if(action==="new"||action==="edit"){
      const j=action==="edit"?current():undefined;
      draft={id:j?.id||crypto.getRandomValues(new Uint32Array(4)).join("-"),days:[...(j?.days||[])],areas:[...(j?.areas||[])],original:JSON.stringify(j),initial:calendarDay};
    }else if(action==="cancel"){calendarDay=draft.initial;draft=null;}
    else draft.step=action==="next"?"areas":"days";
    renderPlans();
    planner.scrollTop=0;
  };
  function select(day){
    if(!draft){active=forDay(day)?.id||active;return false;}
    if(draft.days.includes(day)){
      draft.days=draft.days.filter(d=>d!==day);
      anchor="";
    }else if(anchor){
      draft.days=[...new Set([...draft.days,...tripAreas.range(anchor,day)])].sort();
      anchor="";
    }else{
      anchor=draft.days.length?"":day;
      draft.days.push(day);
      draft.days.sort();
    }
    paint(draft.days);
    return true;
  }
  grid.onpointerdown=e=>{
    const start=e.target.closest("[data-day]")?.dataset.day;
    if(!draft||!start||e.button!==0)return;
    drag={start};
    e.target.setPointerCapture(e.pointerId);
  };
  grid.onpointermove=e=>{
    if(!drag)return;
    const day=document.elementFromPoint(e.clientX,e.clientY)?.closest("[data-day]")?.dataset.day;
    if(!day||day===drag.end)return;
    drag.end=day;
    paint([...draft.days,...tripAreas.range(drag.start,day)]);
  };
  grid.onpointerup=()=>{
    if(!drag)return;
    if(drag.end&&drag.end!==drag.start){
      draft.days=[...new Set([...draft.days,...tripAreas.range(drag.start,drag.end)])].sort();
      anchor="";
      const skip=e=>e.stopImmediatePropagation();
      grid.addEventListener("click",skip,{capture:true,once:true});
      setTimeout(()=>grid.removeEventListener("click",skip,true),0);
    }
    drag=null;
    paint(draft.days);
  };
  grid.onpointercancel=()=>{drag=null;if(draft)paint(draft.days);};
  function picks(j,date) {
    return dailyPicks.compare(resorts(j.areas),date,dailyPicks.settings(drivePlan.travel(date,j.travel?.[date])))
      .filter(v=>!v.service?.check).slice(0,3);
  }
  const baseTravel=date=>forDay(date)?.travel?.[date] ?? personal.flexTravel?.[date];
  const travelFor=date=>drivePlan.travel(date,baseTravel(date));
  function transitReasons(w){
    return {
      airportConflict:w("滑雪時段與機場交通有衝突","Airport connection conflicts with this trip","空港への接続時間が不足"),
      airportUnknown:w("機場至住宿或車站步程待確認","Check the airport transfer and hotel walk","空港送迎・徒歩時間を確認"),
      guests:w("住客專車，請向酒店確認資格及預約","Guest shuttle, confirm eligibility and booking","宿泊者専用・予約条件を確認"),
      reference:w("只供參考，請確認營運條件","Reference only, check service conditions","運行条件を要確認"),
      departures:w("只列開車時間，未能確認到達時間","Departures only, arrival unknown","出発時刻のみ・到着時刻不明"),
      missing:w("未收錄當日班表","No timetable on file for this date","この日の時刻表は未収録です"),
      season:w("未收錄當日班表，請查官方時間","Date not covered. Check the operator’s timetable","この日の時刻表は未収録です。公式情報をご確認ください"),
      window:w("回程須晚於到達時間","Return must follow arrival","復路は到着後に設定"),
      stop:w("未配對到回程站","Return stop unmatched","復路の停留所未確認"),
      noOut:w("未有去程班次","No outbound listed","往路の便なし"),
      noBack:w("未有回程班次","No return listed","復路の便なし"),
      missed:w("已無可搭去程","No remaining departure","往路は終了"),
      walk:w("已過預計離店時間","Estimated leave-by has passed","出発目安を過ぎました"),
      early:w("回程太早，尾班","Return too early, last bus","復路が早すぎます・最終"),
      late:w("未趕及，最早到達","Too late, earliest arrival","到着期限超過・最早着"),
      check:w("未確認住宿與車站之間的交通","Hotel–stop connection unconfirmed","宿と停留所の移動未確認")
    };
  }
  let watch,outlookRequest,outlookTime=0,expandedDate="";
  function outlook(){
    if(!outlookRequest||Date.now()-outlookTime>5*60000){
      outlookTime=Date.now();
      outlookRequest=fetch("data/trip-outlook.json",{cache:"no-cache"})
        .then(res=>res.ok?res.json():null).catch(()=>null);
    }
    return outlookRequest;
  }
  function updateVisible(){
    if(document.hidden||!planner.open||calendarEditing||draft||!choices.firstChild)return;
    const editing=choices.querySelector(".air-controls[open],.car-controls[open],.car-trip details[open],.travel-times[open],input:focus,select:focus");
    if(editing){clearTimeout(watch);watch=setTimeout(updateVisible,60000);return;}
    const open=[...choices.querySelectorAll("details[open]")].map(d=>[d.closest("[data-lift-id]")?.dataset.liftId,d.className,d.closest(".day-option")?.querySelector("[data-decision]")?.dataset.decision]);
    const scroll=planner.scrollTop;
    refreshPicks();
    for(const d of choices.querySelectorAll("details")){
      const id=d.closest("[data-lift-id]")?.dataset.liftId;
      const option=d.closest(".day-option")?.querySelector("[data-decision]")?.dataset.decision;
      if(open.some(([key,cls,target])=>key===id&&cls===d.className&&target===option&&(key||cls)))d.open=true;
    }
    planner.scrollTop=scroll;
  }
  document.addEventListener("visibilitychange",()=>{if(!document.hidden&&calendarDay===japanDate())updateVisible();});
  function refreshPicks(){
    clearTimeout(watch);
    const date=calendarDay, j=forDay(date), i=state.allDates.indexOf(date);
    const visits=personal.trips.filter(v=>v.date===date);
    const trip=visits[0], anchor=state.allResorts.find(r=>r.id===trip?.resort);
    const hotel=!trip && date>=japanDate() && dailyPicks.base(date);
    const rental=drivePlan.rental(date);
    if(!j && !anchor && !hotel) return;
    const w=wording;
    const {pool,travel,transit,drives,review,ranked,top}=dayOptions(date,j,visits,anchor,hotel);
    const [first,last]=lodging.segment(date,personal.stays||[],j);
    const scope=j?[...j.days]:[];
    if(!j && (hotel||anchor) && (Date.parse(last)-Date.parse(first))/86400000<366){
      for(let ms=Date.parse(first);ms<=Date.parse(last);ms+=86400000){
        const day=new Date(ms).toISOString().slice(0,10);
        if(!forDay(day))scope.push(day);
      }
    }
    const flexible=scope.filter(day=>day>=japanDate()&&!personal.trips.some(v=>v.date===day)&&!drivePlan.rental(day));
    const air=transit?airportPlan.forDate(date):null;
    const adjustment=drives&&!top.some(v=>v.window)&&drivePlan.adjustment(drives.ctx,
      review.filter(v=>Number.isFinite(v.score)&&v.risk>=0&&v.risk<2&&["open","partial"].includes(v.status)),drives.now);
    const mode=prefs().mode;
    const why=mode==="powder"?w("優先考慮新雪和低溫","Favors fresh snow and colder conditions","新雪と低い気温を優先"):
      mode==="family"||mode==="beginner"?w("優先考慮風勢較弱、降雪較少的天氣","Favors lighter winds and snowfall","弱い風と少なめの降雪を優先"):
      mode==="custom"?w("按自訂天氣比重","Uses your weather weights","指定した気象条件の重みを使用"):
      w("綜合降雪、風速及氣溫","Balances snow, wind and temperature","降雪・風・気温を総合評価");
    const check=ranked.filter(v=>v.service?.check).slice(0,3);
    const reasons=dailyPicks.highlights(top,i);
    const labels={
      snow:w("新雪最多","Most new snow","新雪最多"),
      wind:w("風速最低","Lightest wind","風が最も弱い"),
      duration:w("車程最短","Shortest ride","移動時間最短"),
      distance:w("距離最近","Closest","最も近い")
    };
    const canChange=trip && visits.length===1 && !locked(date);
    function rideSummary(service){
      if(!service)return "";
      const rides=service.legs.map(l=>`<div class="pick-ride">${tripTransport.rideLine(l.ride,!l.out,l.from,l.to,l.approx)}
        ${!l.out?`<small>${l.ride[0]===l.last?"⚠ ":""}${w("此線尾班","Last on route","この路線の最終")} ${l.last}</small>`:""}
        </div>`).join("")||"";
      const sources=[...new Map(service.legs.map(l=>[l.src,l.note])).entries()];
      return `${rides}
        ${sources.map(([src,note])=>`<small>${note} · <a href="${src}" target="_blank" rel="noreferrer">${w("班表","Timetable","時刻表")} ↗</a></small>`).join("")}`;
    }
    const show=(v,n)=>{
      const {r,score,km,service}=v;
      const current=trip?.resort===r.id;
      const label=!v.window&&!service?.check?w("來回時間待確認","Check round trip","往復時間未確認"):service?.check?w("核對上車站","Check stop","乗り場を確認"):
        n===0?w("首選","Top pick","おすすめ"):w("後備","Backup","予備候補")+" "+n;
      const distance=km==null?"":(v.fromHotel?w("住宿直線距離","From lodging, direct","宿から直線"):t("directDistance"))+" "+
        (state.unit==="imperial"?(km*.621371).toFixed(1)+" mi":km.toFixed(1)+" km");
      return `<article class="daily-pick" data-detail="${r.id}" tabindex="-1">
        ${transit?tierBadge(r):""}
        <div><strong>${label}</strong> ${current?t("navTrip"):""} <small>${t("scoreLabel")} ${scoreTag(score)}</small></div>
        <b>${getResortTitle(r)}</b> ${heart(r)} ${skiBadge(r)}
        ${transit&&connectionNote(r)?`<small class="route-reason">${connectionNote(r)}</small>`:""}
        ${metrics(r)}
        ${!v.window?timeline(r):""}
        ${reasons.get(v)?.length?`<small class="pick-reason">${w("推薦之中","Among picks","候補内")} · ${reasons.get(v).map(k=>labels[k]).join(" · ")}</small>`:""}
        ${distance?`<small>${distance}</small>`:""}
        ${drives?drivePlan.card(r,drives):rideSummary(service)}
        <button type="button" class="icon-btn" data-visit="${r.id}" data-trip-date="${date}">${w("查看雪場","View resort","詳細")}</button>
        ${toggle(r,true)}
        ${!current&&(!trip||canChange)?`<button type="button" class="icon-btn" data-pick="${r.id}">${trip?w("改去此雪場","Review switch","変更を確認"):t("addTrip")} ›</button>`:""}
      </article>`;
    };
    const options=Object.keys(profiles).concat(prefs().mode==="custom"?["custom"]:[]);
    const select=`<label>${t("preferences")}<select data-daily="profile">${options.map(k=>`<option value="${k}" ${prefs().mode===k?"selected":""}>${t(k)}</option>`).join("")}</select></label>`;
    const controls=trip?"":rental?"<strong>"+w("目標時段","Target hours","希望時間")+"</strong>":`<select aria-label="${w("交通方式","Travel mode","交通手段")}" data-daily="mode">
      <option value="driving">${w("自駕","Driving","車")}</option><option value="transit" ${transit?"selected":""}>${w("公共交通","Public transport","公共交通")}</option></select>`;
    const times=transit?`<label>${w("最遲到達","Arrive by","到着期限")}<input type="time" data-daily="start" value="${travel.start}"></label>
      <label>${w("最早回程","Return from","復路出発")}<input type="time" data-daily="end" value="${travel.end}"></label>`:"";
    const hasForecast=i>=state.pastDays && date>=japanDate();
    const radius=prefs().radius;
    const range=hotel?`<label>${t("radius")}<select data-daily="radius">${[10,20,30,50,75,100].map(k=>
      `<option value="${k}" ${k===radius?"selected":""}>${k} km</option>`).join("")}</select></label>`:"";
    const ids=personal.shortlists?.[date]||[];
    const shortlist=ids.map(id=>state.allResorts.find(r=>r.id===id)).filter(Boolean);
    const now=date===japanDate()?new Date(Date.now()+9*3600000).toISOString().slice(11,16):"";
    const results=new Map();
    function transitInfo(r){
      if(!transit) return {};
      if(!results.has(r.id)){
        const raw=personal.transport?.[date+"/"+r.id]||travel;
        results.set(r.id,dailyPicks.assess(tripTransport,date,r,tripTransport.preferences(date,r.id,raw),now));
      }
      return results.get(r.id);
    }
    const reasonsText=transitReasons(w);
    function tierBadge(r){
      const info=transitInfo(r),level=dailyPicks.feasibility(info);
      const titles={matched:w("來回班次可行","Round trip matched","往復便あり"),
        conditional:w("有條件 · 核對乘車要求","Conditional · check terms","条件付き・利用条件を確認"),
        risk:w("高風險","High risk","要注意"),blocked:w("時段不可行","Timing conflict","時間が合いません"),
        unknown:w("交通未核實","Travel unverified","交通未確認")};
      const legs=info.service?.legs||[];
      const flags=[legs.some(l=>l.far)&&w("步程逾 1 km","Walk over 1 km","徒歩1km超"),
        legs.some(l=>l.ride[4])&&w("需轉車","Transfer","乗換"),
        legs.some(l=>!l.out&&l.last===l.ride[0])&&w("回程尾班","Last bus","復路最終"),
        legs.length===1&&w("僅單程","One way","片道のみ")].filter(Boolean);
      return '<small class="route-tier tier-'+level+'">'+[titles[level],...flags].join(" · ")+'</small>';
    }
    function connectionNote(r){
      const {reason,time,service}=transitInfo(r);
      const notes=[];
      if(reason==="departures" && time){
        notes.push(reasonsText.departures+" · "+w("尾班回程","Last return","復路最終")+" "+time);
      }else if(r.id==="sahoro" && reason==="guests"){
        notes.push(w("新得站 ↔ 酒店，並非雪場接駁。前一日 17:00 JST 前預約","Shintoku ↔ hotel only, not a ski shuttle. Book by 17:00 JST the day before","新得駅とホテル間のみ。ゲレンデ行きではありません。前日17時までに予約"));
      }else if(reason)notes.push(reasonsText[reason]+(time?" "+time:""));
      else if(service?.legs.length===1)notes.push(service.legs[0].out?
        w("僅去程，請另安排回程","Outbound only. Arrange a return.","往路のみ。復路は別途手配"):
        w("僅回程，請另安排去程","Return only. Arrange the outbound ride.","復路のみ。往路は別途手配"));
      if(service&&dailyPicks.feasibility({service})==="conditional"){
        notes.push(w("請核對預約、乘車資格及轉乘條件","Check booking, eligibility and transfers","予約・利用条件・乗換を確認"));
      }
      return notes.join(" · ");
    }
    function explanation(r){
      const notes=[connectionNote(r)].filter(Boolean);
      if(hasForecast){
        const risk=liftRisk(r,i);
        if(risk>=2)notes.push(w("強風停駛風險高","High lift wind risk","強風運休リスク高"));
        else if(risk<0)notes.push(w("風險未明","Wind risk unknown","風リスク不明"));
        if(!Number.isFinite(skiScore(r,date)))notes.push(w("預報不足以評分","Incomplete forecast","予報不足"));
        if(needsCheck(r.id))notes.push(w("未確認開放","Opening not confirmed","営業未確認"));
      }
      return notes.join(" · ");
    }
    function toggle(r,jump=false){
      const on=ids.includes(r.id);
      return `<button type="button" class="icon-btn" data-shortlist="${r.id}" aria-pressed="${on}" ${!on&&ids.length>=5?"disabled":""}>${on?w("移除候選","Remove candidate","候補から外す"):w("＋ 候選","＋ Shortlist","＋ 候補")}</button>${jump&&on?`<button type="button" class="icon-btn" data-see-list>${w("比較","Compare","比較")} (${ids.length}) ↑</button>`:""}`;
    }
    const textures={
      dry:w("乾粉雪","Dry powder","乾雪"),fresh:w("新雪","Fresh","新雪"),
      wet:w("濕雪或雨夾雪","Wet or mixed","湿雪・みぞれ"),little:w("少新雪","Little new snow","新雪少"),
      unknown:w("雪質未知","Quality unknown","雪質不明")
    };
    const clock=m=>String(Math.floor(m/60)).padStart(2,"0")+":"+String(m%60).padStart(2,"0");
    const hours=slot=>slot?Math.floor(slot.minutes/60)+"h "+String(slot.minutes%60).padStart(2,"0")+"m":"—";
    const rideLabel=transit?w("來回乘車","Both rides","往復乗車"):w("來回自駕","Round trip","往復運転");
    const skiLabel=w("預計可滑（按交通）","Ski time by travel","移動からの滑走目安");
    const pendingTime=w("待確認","Unconfirmed","未確認");
    const focus=dailyPicks.liftFocus(personal.liftFocus,mode);
    const liftTitle=w("纜車提示","Lift reminders","リフト案内");
    const focusLabels={auto:w("跟隨滑雪偏好","Follow ski style","滑走スタイルに合わせる"),
      green:w("新手 · 綠線","Beginner · green runs","初級・緩斜面"),
      summit:w("高手 · 山頂","Advanced · summit","上級・山頂")};
    const liftSelect=`<label>${liftTitle}<select data-daily="liftFocus">${Object.entries(focusLabels).map(([k,label])=>
      `<option value="${k}" ${personal.liftFocus===k?"selected":""}>${label}</option>`).join("")}</select></label>`;
    const limitedLabel=w("預計可滑（計及纜車）","Ski time with lift","リフト考慮の目安");
    function lineText(line){
      const parts=[];
      if(line.hours)parts.push((line.live?.hours?w("當日 ","Today ","当日 "):w("預定 ","Scheduled ","予定 "))+line.hours.join("–")+" JST");
      if(line.lastDown)parts.push(w("上行末班 ","Last uphill ","上り最終 ")+line.last+" · "+
        w("下行末班 ","Last downhill ","下り最終 ")+line.lastDown+" · "+
        w("日落或天氣可令末班提早","Sunset or weather may shorten service","日没・天候により早まる場合あり"));
      else if(line.last)parts.push(w("最後上車 ","Last boarding ","最終乗車 ")+line.last);
      if(line.live){
        parts.push(liveLiftText(line.live));
      }else if(line.blocked)parts.push(w("當日未排班","Not scheduled","運行予定なし"));
      return parts.join(" · ")||w("時間待確認","Hours unconfirmed","時間未確認");
    }
    function liftHint(r,compact=false){
      const plan=dailyPicks.liftPlan(r.id,date,focus);
      const scheduled=liftHours.schedule(r.id,date);
      const context=liftHours.context(r.id,date);
      const current=[];
      if(context||date===japanDate()){
        if(r.id==="sahoro")current.push(...liftHours.sahoro);
        else if(northLiftSources[r.id]||r.id.startsWith("niseko")){
          for(const row of northLiftRoutes[r.id]||[])current.push(row[0]);
          for(const row of northLiftExtra[r.id]||[])current.push(row[0]);
        }
      }
      const lines=new Map(scheduled.map(row=>[row.name,dailyPicks.liftLine(r.id,date,row.name,row)]));
      for(const key of current){
        if(!lines.has(key)){
          const item=dailyPicks.liftLine(r.id,date,key);
          if(item.live||context)lines.set(key,item);
        }
      }
      if(!focus&&!plan&&!lines.size&&r.id!=="sahoro"&&!current.length)return "";
      const green=focus==="green";
      const target=green?w("綠線纜車","Green-run lift","初級リフト"):focus?w("山頂纜車","Summit lift","山頂リフト"):liftTitle;
      const routes=goryuLifts.routesFor(r.id);
      function nameOf(name){
        const route=routes?.find(row=>row[0]===name);
        return route?goryuLifts.displayName(route):name;
      }
      const name=plan?nameOf(plan.name):target;
      const run=green&&r.id==="niseko_hanazono"?w("中途站落車 → Juicy Fruit","Exit at mid-station → Juicy Fruit","中間駅下車 → Juicy Fruit")+" · ":
        green&&r.id==="niseko_village"?"Banzai · ":
        green&&r.id==="niseko_annupuri"?"Junior · ":
        green&&r.id==="sahoro"?w("南路（舊圖，須核對）","South Road (verify old map)","サウスロード（旧図・要確認）")+" · ":
        green&&r.id==="appi"?w("ヤマバト初級長線","Yamabato beginner run","ヤマバト初級コース")+" · ":"";
      const hours=plan?lineText(plan):w("只計交通","Travel only","移動のみ");
      if(compact)return plan||focus?`<small class="lift-short">${run}${name} · ${hours}</small>`:"";
      const source=liftHours.sources[r.id];
      const url=r.id==="shizukuishi"?source:routes?goryuLifts.official(r.id):source;
      const map=!url&&getGerendeMapInfo(r.id);
      const link=url||map?.primaryUrl;
      const season=r.id==="sahoro"?"https://sahoro-resort.com/winter/ski":source;
      const area=context?.area?w("全場營業","Resort hours","全体の営業時間")+" "+context.area+" JST · "+w("個別纜車可能提早收車","Lifts may close earlier","リフトごとに終了時刻が異なります"):"";
      const night=context?.night||context?.nightEnd&&w("至 ","until ","終了 ")+context.nightEnd;
      const nightLabel=w("夜滑","Night skiing","ナイター");
      const nightInfo=night?nightLabel+" "+night+" JST · "+w("不計入日間時數","Excluded from daytime estimates","日中の試算対象外"):"";
      function detail(line){
        const extra=context?.lifts?.includes(line.name)?" · "+nightLabel+" "+night:"";
        const ref=!line.live&&!line.hours&&context?.reference?.[line.name];
        if(ref)return '<small><b>'+nameOf(line.name)+'</b> · '+ref+' '+w("參考","reference","参考")+'</small>';
        return '<small><b>'+nameOf(line.name)+'</b> · '+lineText(line)+extra+'</small>';
      }
      const limit=r.id==="shizukuishi"?w("最遲日落前收車","Closes by sunset","日没まで")+" · ":"";
      const note=green?w("確認初級線開放及末班","Check green run and last ride","初級コース・最終乗車を確認"):
        focus?w("確認山頂末班及回程","Check summit and return rides","山頂の最終・帰りを確認"):
        w("請確認末班","Check last boarding","最終乗車を確認");
      return `<div class="lift-hint" data-lift-id="${r.id}"><b>${run}${name}</b> · ${hours}
        <small>${limit}${note} ${link?`<a href="${link}" target="_blank" rel="noopener noreferrer">${url?w("官方資訊","Official info","公式情報"):t("gerendeMapShort")} ↗</a>`:""}
        ${season&&season!==url?`<a href="${season}" target="_blank" rel="noopener noreferrer">${w("雪季資訊","Season info","シーズン情報")} ↗</a>`:""}</small>
        ${area?`<small>${area}</small>`:""}
        ${nightInfo?`<small>${nightInfo}</small>`:""}
        ${lines.size?`<details><summary>${w("逐條纜車時間","Hours by lift","リフト別時間")} (${lines.size})</summary>
          ${context?.reference?`<small>${w("參考時間來自 2026/12/26 公告板，未確認所選日期，計算時不採用。","Reference hours from the 2026/12/26 board are unconfirmed for this date and excluded from estimates.","参考は2026/12/26掲示分。選択日は未確認のため試算対象外。")}</small>`:""}
          ${Array.from(lines.values(),detail).join("")}</details>`:""}</div>`;
    }
    function timeSummary(r){
      const {service}=transitInfo(r);
      const drive=drives?.get(r);
      const both=service?.legs.some(l=>l.out)&&service.legs.some(l=>!l.out);
      const minutes=transit?(both?service.duration:null):drive?.total;
      // A timetable alone cannot establish a ski window without a usable connection.
      const plan=dailyPicks.liftPlan(r.id,date,focus);
      const slot=service?.check||drive?.reason||!Number.isFinite(minutes)?null:
        dailyPicks.windowFor(service,drive,drives?.ctx.s,now,plan);
      return {
        rideMinutes:service?.check||drive?.reason?null:minutes,
        limited:!!(plan?.hours||plan?.blocked),
        skiMinutes:focus&&!plan?.hours?null:slot?.minutes,
        ride:Number.isFinite(minutes)?minutes+w(" 分鐘"," min","分"):pendingTime,
        ski:slot?hours(slot):pendingTime,
        range:slot?.minutes?clock(slot.start)+"–"+clock(slot.end)+" JST":""
      };
    }
    function metrics(r){
      const {ride,ski,range,limited}=timeSummary(r);
      const field=(label,value,hint="")=>`<div><dt>${label}</dt><dd>${value}</dd>${hint?`<dd class="metric-note">${hint}</dd>`:""}</div>`;
      const snow=r.models.consensus[i],wind=r.all_wind_kmh[i];
      return `<dl class="candidate-metrics">
        ${hasForecast?
          field(t("planSnow"),Number.isFinite(snow)?fmtSnow(snow):"—")+
          field(w("預計雪質","Snow quality","予想雪質"),textures[dailyPicks.texture(r,i)])+
          field(w("停駛風險","Lift risk","運休リスク"),riskBadge(liftRisk(r,i)),Number.isFinite(wind)?fmtWind(wind):""):
          `<div class="forecast-gap"><dt>${t("planOutside")}</dt><dd></dd></div>`}
        ${field(rideLabel,ride)}
        ${field(limited?limitedLabel:skiLabel,ski,range)}
      </dl>${liftHint(r)}`;
    }
    const tomorrow=new Date(Date.parse(japanDate())+86400000).toISOString().slice(0,10);
    function timeline(r,open=false){
      const {service}=transitInfo(r),drive=drives?.get(r);
      const plan=dailyPicks.liftPlan(r.id,date,focus);
      const slot=service?.check||drive?.reason?null:dailyPicks.windowFor(service,drive,drives?.ctx.s,now,plan);
      const events=dailyPicks.timeline(service,drive,drives?.ctx.s,slot,plan);
      const title=w("行程時間線","Day timeline","行程表");
      if(!events.length)return open?'<small>'+title+' · '+(transit?explanation(r):drive?.reason?drivePlan.notes(drive):pendingTime)+'</small>':"";
      const label={
        leave:w("預計最遲離店","Leave lodging by (est.)","宿出発の目安"),
        board:w("上車","Board","乗車"),returnBus:w("回程上車","Return bus","復路乗車"),
        arrive:w("到達雪場","Arrive at resort","スキー場着"),stop:w("抵達回程站","Arrival at stop","停留所着"),
        transfer:w("到達轉車站","Transfer stop","乗換地点着"),connect:w("轉車出發","Connection","乗換便発"),
        depart:w("建議出發","Suggested departure","出発目安"),park:w("到場（含緩衝）","Arrival incl. buffer","到着（余裕込み）"),
        driveBack:w("開車離場","Drive back","車で出発"),destination:w("抵達目的地（含緩衝）","Destination incl. buffer","目的地着（余裕込み）"),
        atHotel:w("抵達酒店","At hotel","ホテル着"),reception:w("酒店前台集合","Meet at reception","フロント集合"),
        toAirport:w("最遲離店往機場","Leave hotel for airport by","ホテル出発期限"),
        airportCheck:w("機場巴士報到","Airport bus check-in","空港バス受付"),airportBus:w("機場巴士開出","Airport bus departs","空港バス発"),
        airportArrival:w("抵達機場","Airport arrival","空港着"),airportStart:w("最早離開機場","Leave airport from","空港出発可能時刻"),
        landing:w("航班抵達","Flight lands","到着便"),pickup:w("取車","Rental pickup","貸出"),drop:w("還車期限","Return car by","返却期限"),flight:w("航班起飛","Flight","出発便"),
        start:w("預計開始滑雪","Estimated ski start","滑走開始目安"),finish:w("建議結束滑雪","Finish skiing by","滑走終了目安"),
        cutoff:w("最後上車 · 結束滑雪","Last boarding · finish","最終乗車・滑走終了")
      };
      const back=service?.legs.find(l=>!l.out);
      const warning=back?.last&&back.last===back.ride[0];
      function stopLabel(key,leg){
        if(!leg)return "";
        if(key==="arrive"||key==="returnBus")return leg.to;
        if(key==="board"&&leg.ride[4])return leg.ride[2];
        return leg.from+(leg.ride[3]?" "+leg.ride[3]:"");
      }
      return `<details class="day-line" ${open?"open":""}><summary>${title} · JST</summary>
        <ol>${events.map(({at,key,leg})=>`<li><time>${clock(at)}</time><span>${label[key]}${leg?" · "+stopLabel(key,leg):""}</span></li>`).join("")}</ol>
        ${back?.last?`<small>${warning?w("⚠ 已選尾班，錯過須另安排交通","⚠ Last bus selected. Arrange alternatives if missed","⚠ 最終便。乗り遅れ時は別の移動手段が必要"):w("此線尾班","Last on route","この路線の最終")} · ${back.last}</small>`:""}
        ${service?rideSummary(service):""}
        ${drive?.hazards?.length?`<small>${drivePlan.notes(drive)}</small>`:""}
        ${slot?.minutes&&!plan?.hours?"<small>"+skiLabel+" · "+w("請確認末班","Check last lift","最終乗車を確認")+"</small>":""}
      </details>`;
    }
    function ranking(v){
      const keys={weather:t("scoreLabel"),quality:textures[v.texture],time:w("可滑時數","Ski time","滑走時間"),saved:w("收藏","Saved","お気に入り"),travel:rideLabel,
        partial:w("部分開放","Partial opening","一部営業"),wind:w("停駛風險","Lift risk","運休リスク")};
      const points=Object.entries(v.breakdown).filter(([,value])=>value).map(([key,value])=>
        keys[key]+" "+(value>0?"+":"")+Number(value.toFixed(1))).join(" · ");
      const best=reasons.get(v)?.map(k=>labels[k]).join(" · ");
      return `<details class="rank-why"><summary>${w("推薦原因","Why this pick","選定理由")} · ${best||textures[v.texture]}</summary>
        <small>${why}</small><small>${points}</small></details>`;
    }
    function decisions(){
      const title=date===tomorrow?w("明天去哪滑？","Where to ski tomorrow?","明日はどこで滑る？"):w("當日滑雪建議","Where to ski","この日のおすすめ");
      const rows=top.filter(v=>v.window);
      if(!hasForecast&&!transit&&!rows.length&&nearby&&fallback.length&&!trip){
        const names=fallback.slice(0,2).map(({r})=>getResortTitle(r)).join(" · ");
        return `<section class="ski-decisions"><strong>${w("附近雪場","Nearby resorts","周辺のスキー場")}</strong>
          <small>${t("planOutside")}</small><button type="button" data-nearby>${names}<br>${w("查看全部及車程 ↓","See all & drive times ↓","一覧・所要時間 ↓")}</button></section>`;
      }
      const windy=review.filter(v=>v.risk>=2).sort((a,b)=>a.km-b.km).slice(0,3);
      const pending=transit && !hotel && !rows.length ? dailyPicks.rank(review.filter(v=>!v.service)
        .map(v=>({...v,transit:false})),radius).slice(0,3) : [];
      return `<section class="ski-decisions" aria-label="${title}">
        <strong>${title}</strong>
        ${rows.map(({r,window:slot,texture,risk,service,drive},n)=>`
          <div class="day-option">
          <button type="button" data-decision="${r.id}">
            <b>${n+1}　${getResortTitle(r)} ›</b>
            <span>${fmtSnow(r.models.consensus[i])} · ${textures[texture]}</span>
            <span>${w("纜車停駛風險","Lift risk","運休リスク")} ${riskBadge(risk)}</span>
            <span>${timeSummary(r).limited?limitedLabel:skiLabel} <br><b>${hours(slot)}</b><small>${clock(slot.start)}–${clock(slot.end)}</small></span>
            <span>${transit?w("來回乘車","Both rides","往復乗車"):w("來回自駕","Round trip","往復運転")}<br>${service?.duration??drive.total} ${w("分鐘","min","分")}</span>
            ${liftHint(r,true)}
          </button>
          ${transit?tierBadge(r):""}
          ${ranking(rows[n])}
          ${trip?.resort===r.id?"":timeline(r)}
          <div class="day-actions">${toggle(r,true)}
          ${!trip||canChange&&trip.resort!==r.id?`<button type="button" class="icon-btn" data-pick="${r.id}">${trip?w("改去此雪場","Review switch","変更を確認"):t("addTrip")}</button>`:""}</div>
          </div>`).join("")}
        ${!hasForecast?`<small>${t("planOutside")}</small>`:!rows.length?w("暫無符合天氣、營業及來回交通條件的雪場。","No match with suitable weather, opening status and round trip.","天気・営業・往復条件を満たす候補なし。"):""}
        ${hotel&&!rows.length&&transit?fallback.map(({r})=>`<div class="weather-option"><b>${getResortTitle(r)}</b> ${tierBadge(r)}
          <small>${explanation(r)}</small>${timeline(r)}</div>`).join(""):""}
        ${hotel&&!rows.length&&nearby?`<button type="button" data-nearby>${w("查看附近雪場及交通限制 ↓","Nearby resorts & travel limits ↓","周辺のスキー場・交通条件 ↓")}</button>`:""}
        ${pending.length?`<strong>${w("僅供比較 · 未配對來回班次","Weather only · no matched round trip","気象比較のみ・往復未確認")}</strong>
          ${pending.map(({r,texture,risk})=>`<div class="weather-option"><b>${getResortTitle(r)}</b>
            <small>${fmtSnow(r.models.consensus[i])} · ${textures[texture]} · ${w("停駛風險","Lift risk","運休リスク")} ${riskBadge(risk)}</small>
            <small>${explanation(r)}</small></div>`).join("")}`:""}
        ${windy.length?`<small>⚠ ${w("強風停駛風險高","High wind suspension risk","強風運休リスク高")} · ${windy.map(v=>getResortTitle(v.r)).join(" / ")}</small>`:""}
        <details class="decision-help"><summary>${w("推薦條件及計算方法","How picks work","選定条件")}</summary><small>${w("高停駛風險不列入推薦。雪質按當日預報估算。可滑時間以 09:00–16:00 為限，到場及離場各預留 15 分鐘，按所選纜車末班或預定收車時間取較早者。未核實時只計交通。","High lift risk excluded. Snow quality is estimated. Ski time assumes 09:00–16:00 with 15 min at each end of your visit. The selected lift’s last boarding or scheduled close caps the estimate. Missing hours use travel only.","運休高リスクは除外。雪質は予報による推定。滑走は9〜16時の範囲で到着・出発時に各15分確保。対象リフトの最終乗車または運行終了まで。未確認時は移動のみ。")}</small></details>
      </section>`;
    }
    function comparison(){
      if(!shortlist.length)return "";
      const times=new Map(shortlist.map(r=>[r,timeSummary(r)]));
      function cell(label,fn,read,badge,lower=false){
        const best=read?dailyPicks.leaders(shortlist.map(read),lower):[];
        const tie=best.length>1?w("並列","Joint ","同率"):"";
        const cells=shortlist.map((r,index)=>best.includes(index)?
          `<td class="metric-leader">${fn(r)}<span class="leader-label">${tie}${badge}</span></td>`:
          `<td>${fn(r)}</td>`);
        return `<tr><th scope="row">${label}</th>${cells.join("")}</tr>`;
      }
      function displayedSnow(r){
        const snow=r.models.consensus[i];
        if(!Number.isFinite(snow))return null;
        return Number((state.unit==="imperial"?snow/2.54:snow).toFixed(1));
      }
      const actions=r=>!visits.some(v=>v.resort===r.id)&&allowed(date,r)&&(!trip||canChange)?
        `<button type="button" class="icon-btn" data-pick="${r.id}">${trip?w("改去此雪場","Review switch","変更を確認"):t("addTrip")}</button>`:"";
      const ride=(r,out)=>{
        const leg=transitInfo(r).service?.legs.find(l=>l.out===out);
        return leg?tripTransport.rideLine(leg.ride,!out,leg.from,leg.to,leg.approx):"—";
      };
      const base=dailyPicks.base(date);
      return `<section class="day-compare"><strong>${w("當日候選","Day shortlist","この日の候補")} · ${date} · ${ids.length}/5</strong>
        <small>${w("左右滑動比較，候選未加入行程。","Swipe to compare. Shortlisting does not book a ski day.","横にスクロールして比較。候補は旅程に未追加です。")}</small>
        <div tabindex="0"><table><thead><tr><th>${w("雪場","Resort","スキー場")}</th>${shortlist.map(r=>`<th scope="col"><button type="button" data-visit="${r.id}" data-trip-date="${date}">${getResortTitle(r)} ↗</button></th>`).join("")}</tr></thead>
        <tbody>
        ${cell(rideLabel,r=>times.get(r).ride,r=>times.get(r).rideMinutes,w("最短","Shortest","最短"),true)}
        ${cell(w("預計可滑","Ski time","滑走目安"),r=>times.get(r).ski+(times.get(r).limited||!times.get(r).range?"":`<small>${w("只計交通","Travel only","移動のみ")}</small>`),r=>times.get(r).skiMinutes,w("最長","Longest","最長"))}
        ${cell(w("注意","Check","注意"),r=>[explanation(r),drives&&drivePlan.notes(drives.get(r))].filter(Boolean).join(" · ")||"—")}
        ${hasForecast?cell(t("planSnow"),r=>fmtSnow(r.models.consensus[i]),displayedSnow,w("最多","Most snow","最多"))+
          cell(w("停駛風險","Lift risk","運休リスク"),r=>riskBadge(liftRisk(r,i)),r=>liftRisk(r,i),w("最低","Lowest risk","最低"),true):""}
        ${cell(w("操作","Actions","操作"),r=>actions(r)+toggle(r))}
        <tr><td colspan="${shortlist.length+1}"><button type="button" class="compare-expand" aria-expanded="false" aria-controls="compare-extra">${w("班次、纜車及雪況詳情","Travel, lifts and snow details","交通・リフト・雪況の詳細")}</button></td></tr>
        </tbody><tbody id="compare-extra" hidden>
        ${cell(t("planNow"),skiBadge)}
        ${base?cell(w("直線","Direct","直線"),r=>{
          const km=dailyPicks.hotelDistance(base.pin,r,20040);
          return km==null?"—":state.unit==="imperial"?(km*.621371).toFixed(1)+" mi":km.toFixed(1)+" km";
        }):""}
        ${hasForecast?cell(w("預計雪質","Snow quality","予想雪質"),r=>textures[dailyPicks.texture(r,i)])+
          cell(t("planWind"),r=>fmtWind(r.all_wind_kmh[i])):""}
        ${focus||shortlist.some(r=>liftHours.sources[r.id])?cell(liftTitle,r=>liftHint(r)||"—"):""}
        ${transit?cell(w("去程","Out","往路"),r=>ride(r,true))+cell(w("回程","Back","復路"),r=>ride(r,false)):""}
        ${drives?cell(w("去程","Out","往路"),r=>drivePlan.duration(drives.get(r).out))+
          cell(w("回程","Return","復路"),r=>drivePlan.duration(drives.get(r).back))+
          cell("JST",r=>drivePlan.timing(drives.get(r))||"—"):""}
</tbody></table></div></section>`;
    }
    const rows=j?pool.map(r=>`<div class="area-row"><button class="journey-pick" data-add-resort="${r.id}"><span>${getResortTitle(r)}<small>${getPrefName(r.pref,r.pref_ja)}</small></span>${hasForecast?skiBadge(r):""} ＋</button>${toggle(r)}</div>`).join(""):"";
    let nearby="",fallback=[];
    if(hotel){
      const shown=new Set([...top,...check].map(v=>v.r.id));
      const options=pool.map(r=>({r,km:dailyPicks.hotelDistance(hotel.pin,r,radius)}))
        .filter(v=>v.km!==null&&!shown.has(v.r.id)).sort((a,b)=>a.km-b.km);
      // Prefer usable schedules, never a distant reference stop over a local ride.
      const priority=r=>dailyPicks.tier(transitInfo(r));
      if(transit){
        const penalty=r=>hasForecast&&(needsCheck(r.id)||liftRisk(r,i)>=2)?1:0;
        options.sort((a,b)=>priority(a.r)-priority(b.r)||penalty(a.r)-penalty(b.r)||a.km-b.km);
      }
      if(drives)options.sort((a,b)=>{
        const x=drives.get(a.r),y=drives.get(b.r);
        return Number(!!x.reason)-Number(!!y.reason) || (x.total??Infinity)-(y.total??Infinity) || a.km-b.km;
      });
      fallback=[...check,...options].slice(0,3);
      const cards=options.map(({r,km})=>{
        const {service,html}=transitInfo(r);
        const note=explanation(r);
        const distance=state.unit==="imperial"?(km*.621371).toFixed(1)+" mi":km.toFixed(1)+" km";
        return `<article class="flex-resort">
          <div><button class="trip-name" type="button" data-visit="${r.id}" data-trip-date="${date}">${getResortTitle(r)}</button>${heart(r)}</div>
          ${transit?tierBadge(r):""}
          <small>${distance} · ${skiBadge(r)}</small>
          ${transit&&note?`<small class="route-reason">${note}</small>`:""}
          ${metrics(r)}
          ${drives?drivePlan.card(r,drives):""}
          ${timeline(r)}
          ${html?`<details><summary>${w("參考班表","Reference only","参考時刻")}</summary>${html}</details>`:""}
          ${transit&&priority(r)>0?`<details><summary>${w("查其他路線 · Google Maps","Other routes · Google Maps","別経路を検索 · Google Maps")}</summary>${lodging.routes(date,r,personal.stays,false,travel)}</details>`:""}
          ${toggle(r,true)}
          <button type="button" class="icon-btn" data-pick="${r.id}">${w("選擇此雪場","Choose resort","このスキー場を選択")} ›</button>
        </article>`;
      });
      const visible=shown.size?0:3;
      const extra=cards.length-visible;
      nearby=`<section class="flex-list"><strong>${shown.size?w("其他附近雪場","More nearby resorts","その他の周辺スキー場"):w("附近雪場","Nearby resorts","周辺のスキー場")} (${options.length})</strong>
        <small>${transit?w("先列已配對車站及時間的班次，再按住宿直線距離排列","Matched stops and times first, then direct distance","停留所・時刻が合う便を優先、次に直線距離順"):w("按時間限制及往返車程排列，未有車程按直線距離","Time limits and round-trip drive first, then direct distance","時間条件・往復所要時間順、不明は直線距離順")}</small>
        ${cards.slice(0,visible).join("")}
        ${extra>0?`<details class="more-resorts"><summary>${w("查看其餘雪場","Show more resorts","他のスキー場")} (${extra})</summary>${cards.slice(visible).join("")}</details>`:""}
        ${!cards.length&& !shown.size?w("此範圍內未找到雪場，試下擴大搜尋半徑。","No resorts nearby. Try a larger radius.","検索範囲を広げてください。"):""}</section>`;
      if(!cards.length&&shown.size)nearby="";
    }
    const today=japanDate();
    const days=scope.filter(d=>d>=today);
    const startIndex=Math.max(0,Math.min(days.indexOf(date)-2,days.length-10));
    const rangeDays=days.slice(startIndex,startIndex+10);
    const selected=visits.map(v=>state.allResorts.find(r=>r.id===v.resort)).filter(Boolean);
    const riskLabels={
      stopped:w("纜車停駛或已收車","Lift stopped or closed","運休・営業終了"),
      waiting:w("纜車準備中","Lift preparing","運転準備中"),
      restricted:w("纜車運行受限","Restricted lift service","運転制限"),
      unscheduled:w("指定纜車未排班","Selected lift not scheduled","指定リフト運行予定なし"),
      opening:w("目前未確認開放","Opening not confirmed now","現在の営業未確認"),
      watch:w("強風停駛風險中等","Moderate lift wind risk","強風運休リスク中"),
      wind:w("強風停駛風險高","High lift wind risk","強風運休リスク高"),
      rising:w("預報風速上升","Wind forecast increased","予報風速が上昇"),
      unknownWind:w("風險資料不足","Wind risk unknown","風リスク不明"),
      risk:w("上車距離、轉車或尾班風險","Check access, transfers or last bus","乗り場・乗換・最終便に注意"),
      conditional:w("核對乘車及預約條件","Check eligibility and booking","利用・予約条件を確認"),
      blocked:w("未能配合所選時段","No match for your times","時間が合いません"),
      unknown:w("來回交通未確認","Round trip unconfirmed","往復未確認"),
      last:w("回程已選尾班，預留落山時間","Last bus selected. Allow time to descend","最終便。下山は早めに"),
      drive:w("核對行車安排","Check driving plan","運転計画を確認"),
      empty:w("已無可滑時間","No ski time left","滑走時間なし")
    };
    function windOptions(risk){
      const options=dailyPicks.windBackups(ranked,risk,new Set(visits.map(v=>v.resort)));
      const heading=w("停駛風險較低的附近雪場","Nearby with lower wind risk","強風運休リスクが低い近隣候補");
      if(!options.length)return `<small class="wind-empty">${w(
        "附近暫無較低風險且來回交通可確認的雪場。請再查班次及纜車公告。",
        "No lower-risk option with a verified round trip nearby. Recheck transport and lift reports.",
        "往復可能でリスクが低い近隣候補は未確認です。交通と運行情報をご確認ください。")}</small>`;
      return `<div class="wind-options"><b>${heading}</b>
        ${options.map(v=>{
          const {ride,ski}=timeSummary(v.r);
          return `<details class="wind-option-${v.r.id}">
            <summary><b>${getResortTitle(v.r)}</b> ${riskBadge(v.risk)}
              <small>${rideLabel} ${ride} · ${skiLabel} ${ski}</small></summary>
            ${liftSignal(v.r,i)} · ${t("planSnow")} ${fmtSnow(v.r.models.consensus[i])}
            ${transit?tierBadge(v.r):drivePlan.notes(v.drive)}
            ${timeline(v.r,true)}
            <button type="button" data-visit="${v.r.id}" data-trip-date="${date}">${w("查看雪場","View resort","詳細")} ›</button>
            ${canChange?`<button type="button" data-pick="${v.r.id}">${w("改去此雪場","Review switch","変更を確認")} ›</button>`:""}
          </details>`;
        }).join("")}</div>`;
    }
    const reviews=[];
    function morningPanel(box,archive){
      if(!box.isConnected||date!==japanDate())return;
      box.innerHTML=reviews.map(({r,flags,risk,usable})=>{
        const result=dailyPicks.morningReview(archive,date,r.id,Date.now(),flags,risk,usable);
        if(!result)return "";
        const {before,after,action}=result;
        const title=getResortTitle(r);
        const period=key=>key==="evening"?w("昨晚","Last night","昨夜"):key==="overnight"?w("凌晨","Overnight","未明"):
          key==="afternoon"?w("下午","Afternoon","午後"):w("今早","Morning","今朝");
        if(!before||!after){
          const msg=!archive?w("暫時無法讀取預報紀錄","Forecast history unavailable","予報履歴を取得できません"):
            !after&&state.forecastDelayed?w("今早預報延遲，出發前請核對最新風況","Morning update overdue. Check winds before leaving.","朝の予報が遅れています。出発前に風を確認してください"):
            !after&&now<"12:00"?w("等候今早預報","Morning forecast pending","朝の予報待ち"):
            w("缺少可比較的預報","No comparable forecasts","比較できる予報がありません");
          const one=before||after;
          const available=one?` · ${period(one.key)} ${one.time} JST · ${t("planSnow")} ${fmtSnow(one.snow)} · ${gustLabel()} ${fmtWind(one.gust)}`:"";
          return `<small>${title} · ${msg}${available}</small>`;
        }
        const stale=state.forecastExpired||state.forecastDelayed||state.refreshFailed||after.at>Date.parse(state.generatedAt.replace(" JST","+09:00").replace(" ","T"));
        const verdict=stale?w("請重新載入以核對最新行程","Reload to review the latest plan","再読み込みして旅程を確認"):
          action==="reconsider"?w("建議重新考慮行程","Reconsider this plan","予定の見直しを推奨"):
          action==="keep"?w("可維持原定行程","Keep the plan","予定どおりで可"):
          w("出發前再核對","Check before leaving","出発前に再確認");
        const row=(label,render)=>`<tr><th scope="row">${label}</th><td>${render(before)}</td><td>${render(after)}</td></tr>`;
        const night=period(before.key);
        return `<article><strong>${title} · ${verdict}</strong>
          <table><thead><tr><th>JST</th><th>${night}<br>${before.time}</th><th>${period(after.key)}<br>${after.time}</th></tr></thead>
          <tbody>${row(t("planSnow"),v=>fmtSnow(v.snow))}${row(t("planWind"),v=>fmtWind(v.wind))}
          ${row(gustLabel(),v=>fmtWind(v.gust))}${row(w("停駛風險","Lift risk","運休リスク"),v=>riskBadge(v.risk))}</tbody></table>
          <small>${w("同一滑雪日的兩版預報。出發前請查官方運行公告。","Two forecasts for the same ski day. Check official lift reports.","同じ滑走日の予報比較。公式運行情報もご確認ください。")}</small></article>`;
      }).join("");
    }
    function riskPanel(){
      if(date<today)return "";
      const monitored=selected.length?selected:shortlist.length?shortlist:top.slice(0,1).map(v=>v.r);
      const entries=[];
      const windTarget=hasForecast&&selected.length===1&&liftRisk(selected[0],i)>0?selected[0]:null;
      for(const r of monitored){
        const info=transitInfo(r),drive=drives?.get(r);
        const lift=dailyPicks.liftPlan(r.id,date,focus)||(date===today&&dailyPicks.liftPlan(r.id,date,"summit"));
        const changed=alerts.find(a=>a.date===date&&a.resort.id===r.id&&a.field==="wind"&&a.value>a.start);
        const flags=dailyPicks.tripRisks({lift,risk:hasForecast?liftRisk(r,i):null,forecast:hasForecast,
          opening:openingStatus(r.id),transit,info,drive,windUp:!!changed,
          window:dailyPicks.windowFor(info.service,drive,drives?.ctx.s,now,lift)});
        if(date===today&&(selected.length||shortlist.length)){
          const usable=hasForecast&&openingStatus(r.id)==="open"&&timeSummary(r).skiMinutes>0&&
            !drive?.hazards?.length&&!lift?.blocked;
          reviews.push({r,flags,risk:liftRisk(r,i),usable});
        }
        const messages=flags.filter(k=>k!=="risk"||!flags.includes("last")).map(k=>riskLabels[k]);
        if(r===windTarget)messages.push(liftSignal(r,i));
        if(changed)messages.push(fmtWind(changed.start)+" → "+fmtWind(changed.value));
        if(flags.includes("drive"))messages.push(drivePlan.notes(drive)||pendingTime);
        if(transit&&info.reason)messages.push([reasonsText[info.reason],info.time].filter(Boolean).join(" "));
        const line=lift?.live;
        if(line&&lift.blocked)messages.unshift(lift.name+" · "+new Date(Date.parse(line.updated)+32400000).toISOString().slice(11,16)+" JST");
        if(messages.length)entries.push(`<div><b>${getResortTitle(r)}</b> · ${messages.join(" · ")}</div>`);
      }
      if(!entries.length)return "";
      const backup=ranked.find(v=>v.window?.minutes>0&&!v.service?.check&&v.risk===0&&
        (!transit||["matched","conditional"].includes(dailyPicks.feasibility({service:v.service})))&&
        !monitored.includes(v.r)&&!v.drive?.hazards?.some(h=>["wind","snow","pass"].includes(h)));
      return `<aside class="trip-risk" role="status"><strong>⚠ ${date.slice(5)} · ${w("出發前留意","Travel alerts","出発前の注意")}</strong>
        ${entries.join("")}
        ${windTarget?windOptions(liftRisk(windTarget,i)):backup&&top.includes(backup)?`<button type="button" data-decision="${backup.r.id}">${w("查看後備","Alternative","別の候補")} · ${getResortTitle(backup.r)} ›</button>`:""}</aside>`;
    }
    function multiDay(){
      const days=rangeDays.map(day=>{
        const visit=personal.trips.find(v=>v.date===day);
        const fixed=visit&&state.allResorts.find(r=>r.id===visit.resort);
        const mode=dailyPicks.settings(visit?drivePlan.travel(day,personal.transport?.[day+"/"+visit.resort]):travelFor(day));
        const index=state.allDates.indexOf(day);
        const base=dailyPicks.base(day);
        const candidates=forDay(day);
        const list=candidates?resorts(candidates.areas):base?state.allResorts:[];
        const review=[];
        const ranked=visit||index<state.pastDays?[]:dailyPicks.compare(list,day,mode,null,null,review);
        const nearest=base&&review.filter(v=>v.km!=null).sort((a,b)=>a.km-b.km)[0];
        const {from,to}=lodging.legs(personal.stays||[],day);
        return {day,fixed,mode,index,ranked,nearest,move:from&&to&&from!==to};
      });
      const result=dailyPicks.strategy(days);
      const best=Math.max(...result.map(({option},k)=>option&&!option.fixed?option.r.models.consensus[days[k].index]??0:0));
      return result.map(({day,option},k)=>{
        const {mode,index,move,ranked}=days[k];
        const transitDay=mode.mode==="transit";
        const bits=[transitDay?w("公共交通","Transit","公共交通"):w("自駕","Drive","車")];
        const airport=flightNotice(day,transitDay);
        if(airport)bits.push(airport);
        if(move)bits.push(w("換酒店","Hotel change","宿変更"));
        if(option?.fixed)bits.push(w("已選","Chosen","選択済み"));
        if(option&&!option.fixed){
          const snow=option.r.models.consensus[index];
          if(Number.isFinite(snow))bits.push(fmtSnow(snow)+(snow>0&&snow===best?w(" · 新雪最多"," · most snow","・新雪最多"):""));
          bits.push(hours(option.window));
          if(option.risk===1)bits.push(w("中等停駛風險","Moderate lift risk","運休リスク中"));
          if(option!==ranked[0])bits.push(w("兼顧前後日","Across days","前後日を考慮"));
          if(transitDay&&dailyPicks.feasibility({service:option.service})!=="matched")bits.push(w("核對班次","Check service","便を確認"));
        }
        const near=days[k].nearest;
        if(!option&&near){
          const r=near.r;
          const check=transitDay?dailyPicks.assess(tripTransport,day,r,tripTransport.preferences(day,r.id,personal.transport?.[day+"/"+r.id]||mode),day===today?new Date(Date.now()+32400000).toISOString().slice(11,16):""):null;
          const note=near.risk>=2?riskLabels.wind:near.liftBlocked?riskLabels.unscheduled:
            check?.reason?reasonsText[check.reason]:transitDay&&check?.service?.legs.length!==2?riskLabels.unknown:
            !transitDay&&near.drive?.reason?drivePlan.notes(near.drive):!near.window?pendingTime:"";
          if(note)bits.push(getResortTitle(r)+" · "+note);
        }
        const reason=index<state.pastDays?t("planOutside"):w("暫未能推薦","No match yet","該当候補なし");
        return `<button type="button" data-strategy-day="${day}" aria-current="${day===date?"date":"false"}">
          <time>${day.slice(5).replace("-","/")}</time><span>${option?getResortTitle(option.r):reason}<small>${bits.join(" · ")}</small></span>›</button>`;
      }).join("");
    }
    const applyMode=!rental&&controls&&flexible.length>1?`<button type="button" class="apply-mode" data-apply-mode>${transit?w("公共交通","Transit","公共交通"):w("自駕","Driving","車")} · ${w("套用至未定雪場日","Apply to flexible days","未決定日に適用")} (${flexible.length}) <span>${flexible[0].slice(5)} – ${flexible.at(-1).slice(5)}</span></button>`:"";
    const expandedStrategy=choices.querySelector(".multi-days")?.open;
    choices.innerHTML=`${riskPanel()}
      ${air&&date>=today?airportPlan.detail(air,date):""}
      ${hasForecast&&(state.forecastExpired||state.forecastDelayed||state.refreshFailed)?`<aside class="trip-risk forecast-notice" role="status">${w("最新預報未確認，請更新後再決定","Check for a fresh forecast before deciding","最新予報を確認してから決めてください")}</aside>`:""}
      ${reviews.length?'<section class="morning-review"></section>':""}
      ${date<japanDate()?"":`
      ${controls?`<div class="day-transport">${controls}
        ${transit?`<details class="travel-times"><summary>${travel.start} – ${travel.end} JST</summary>
          <div class="daily-controls">${times}</div>${applyMode}</details>`:drivePlan.controls(drives.ctx,applyMode)}
      </div>`:drives?drivePlan.controls(drives.ctx):""}
      ${air?airportPlan.controls(air):""}
      ${adjustment?`<aside class="drive-adjust">${w("目前時段與車程有衝突。保留取還車及航班限制，調整到場及離場時間。","Drive time conflicts with the ski window. Keep rental and flight limits.","移動時間と競合。レンタカー・航空便の制限は維持します。")}
        <button class="icon-btn" type="button" data-adjust-drive>${w("改為","Use","変更")} ${adjustment.start} – ${adjustment.end} · ${adjustment.count} ${w("個選擇","options","件")}</button></aside>`:""}
      ${anchor&&date>=japanDate()?`<section class="selected-day"><strong>${getResortTitle(anchor)}</strong>${transit?tierBadge(anchor):""}${liftHint(anchor)}${timeline(anchor,true)}</section>`:""}
      ${decisions()}
      <details class="pick-settings"><summary>${w("偏好","Preferences","設定")} · ${t(mode)}${focus?" · "+focusLabels[focus]:""}${hotel?" · "+radius+" km":""}</summary>
      <div class="daily-controls">${select}${range}${liftSelect}</div>
      <small class="pick-explain">${why} · ${transit?w("同時考慮車程","Includes journey time","乗車時間も考慮"):w("同時考慮車程及可滑時間","Includes drive and ski time","車移動と滑走時間も考慮")}</small>
      <small class="pick-explain">${w("綜合預報 · 營業狀態只反映目前","Consensus forecast · Current opening status only","総合予報・営業状況は現時点")} ${transit?w("· 預定班次 JST，未計步程","· Scheduled JST, walking excluded","・予定時刻 JST、徒歩を除く"):""}</small>
      ${hotel?'<small class="pick-explain" data-base></small>':""}
      </details>
      ${days.length>1?`<details class="multi-days" ${expandedStrategy?"open":""}>
        <summary>${w("多日滑雪策略","Multi-day strategy","複数日の提案")} · ${rangeDays[0].slice(5)} – ${rangeDays.at(-1).slice(5)}</summary>
        <small>${w("逐日按已設交通及預報試算。評分接近時優先轉場。點選日期查看，不會更改行程。","Uses each day’s travel settings and forecast. Close scores favour variety. Tap to view, without saving.","各日の交通設定と予報で試算。僅差なら別のスキー場を優先。タップで表示のみ。")}</small>
        <div data-days></div></details>`:""}
      ${drives&&anchor&&!top.some(v=>v.r.id===anchor.id)?`<div class="daily-pick"><b>${getResortTitle(anchor)}</b>${drivePlan.card(anchor,drives)}</div>`:""}
      ${comparison()}
      ${top.length?`<details class="pick-details" ${!top.some(v=>v.window)?"open":""}><summary>${w("推薦詳情及加入候選","Pick details & shortlist","詳細・候補に追加")} (${top.length})</summary>${top.map(show).join("")}</details>`:""}
      ${check.length?`<details ${!top.length?"open":""}><summary>${w("需自行核對住宿至車站交通","Check travel between lodging and stop","宿と停留所間の移動を要確認")} (${check.length})</summary>${check.map(show).join("")}</details>`:""}`}
      ${nearby}
      ${rows?`<details><summary>${w("瀏覽區內所有雪場","Browse all resorts in these areas","エリア内の全スキー場")} (${pool.length})</summary>${rows}</details>`:""}`;
    const expand=choices.querySelector(".compare-expand"),extra=choices.querySelector("#compare-extra");
    if(expand){
      const sync=()=>{
        extra.hidden=expandedDate!==date;
        expand.setAttribute("aria-expanded",String(!extra.hidden));
      };
      sync();
      expand.onclick=()=>{expandedDate=extra.hidden?date:"";sync();};
    }
    const box=choices.querySelector(".morning-review");
    if(box)outlook().then(data=>morningPanel(box,data));
    const panel=choices.querySelector(".multi-days");
    if(panel){
      const fill=()=>{if(panel.open)panel.querySelector("[data-days]").innerHTML=multiDay();};
      panel.ontoggle=fill;
      if(expandedStrategy)fill();
    }
    if(date===today){
      const first=choices.firstChild;
      watch=setTimeout(updateVisible,60000);
      if(selected.concat(shortlist).some(r=>r.id==="sahoro"||northLiftRoutes[r.id])||[...choices.querySelectorAll("[data-lift-id]")].some(node=>node.dataset.liftId==="sahoro"||northLiftRoutes[node.dataset.liftId])){
        goryuLifts.north().then(report=>{
          if(date===calendarDay&&date===japanDate()&&choices.firstChild===first&&dailyPicks.setReport(report))updateVisible();
        });
      }
    }
    const caption=choices.querySelector("[data-base]");
    if(caption){
      const {from,to}=lodging.legs(personal.stays,date);
      const label=s=>s.name||s.address||w("住宿","Lodging","宿");
      caption.textContent=w("距離由此計算","Distance from","距離の基準")+" · "+label(hotel)+
        (from&&to&&from!==to?" · "+w("回程","Return","復路")+" → "+label(to):"");
    }
    choices.onchange=e=>{
      if(e.target.dataset.air==="route"){
        choices.querySelector("[data-air-manual]").hidden=e.target.value!=="manual";
        return;
      }
      const k=e.target.dataset.daily, value=e.target.value;
      if(!k)return;
      if(changePlans(data=>{
        if(k==="liftFocus"){
          if(!Object.hasOwn(focusLabels,value))return false;
          data.liftFocus=value;
        }else if(k==="radius"){
          data.preferences={...prefs(),radius:Number(value)};
        }else if(k==="profile"){
          if(!profiles[value])return false;
          data.preferences={...prefs(),mode:value,weights:profiles[value]};
        }else{
          const item=data.journeys?.find(item=>item.id===j?.id && item.days.includes(date));
          const base=item?.travel?.[date] ?? data.flexTravel?.[date];
          const settings=dailyPicks.settings({...base,[k]:value});
          if(item)item.travel={...item.travel,[date]:settings};
          else if(hotel||rental)data.flexTravel={...data.flexTravel,[date]:settings};
          else return false;
        }
        return true;
      })){
        renderPlans();
        personalDashboard.render();
        if(k==="start"||k==="end"){
          const panel=choices.querySelector(".travel-times");
          if(panel){
            panel.open=true;
            panel.querySelector('[data-daily="'+k+'"]').focus({preventScroll:true});
          }
        }
      }
    };
    choices.onclick=e=>{
      const day=e.target.closest("[data-strategy-day]")?.dataset.strategyDay;
      if(day&&rangeDays.includes(day)){
        journeys.select(day);chooseDay(day);
        choices.scrollIntoView({block:"start"});
        return;
      }
      if(e.target.closest("[data-nearby]")){
        const list=choices.querySelector(".flex-list");
        const more=list.querySelector(".more-resorts");
        if(more)more.open=true;
        list.scrollIntoView({block:"start"});
        list.querySelector(".trip-name")?.focus({preventScroll:true});
        return;
      }
      const apply=e.target.closest("[data-apply-mode]");
      if(apply){
        if(changePlans(data=>{
          const item=j&&data.journeys?.find(x=>x.id===j.id);
          if(j&&!item)return false;
          const target=item?(item.travel??={}):(data.flexTravel??={});
          for(const day of flexible){
            if(data.trips.some(v=>v.date===day)||drivePlan.rental(day,data))continue;
            target[day]={...dailyPicks.settings(target[day]??data.flexTravel?.[day]),mode:travel.mode};
          }
          return true;
        })){
          apply.textContent="✓ "+w("已套用，個別日期可再調整","Applied. Change individual days as needed","適用済み・日別に変更可能");
          if(panel?.open)panel.querySelector("[data-days]").innerHTML=multiDay();
          personalDashboard.render();
        }
        return;
      }
      if(adjustment&&e.target.closest("[data-adjust-drive]")){
        if(changePlans(data=>{
          data.driveDays??={};
          data.driveDays[date]={...data.driveDays[date],start:adjustment.start,end:adjustment.end};
          return true;
        })){
          renderPlans();
          choices.querySelector(".ski-decisions")?.scrollIntoView({block:"center"});
        }
        return;
      }
      const targetId=e.target.closest("[data-decision]")?.dataset.decision;
      if(targetId){
        const item=choices.querySelector('[data-detail="'+targetId+'"]');
        item.closest("details").open=true;
        item.focus({preventScroll:true});
        item.scrollIntoView({block:"center"});
        return;
      }
      if(air&&e.target.closest("[data-air-save]")){
        const fields=[...choices.querySelectorAll("[data-air]")];
        if(fields.some(f=>!f.closest("[hidden]")&&!f.reportValidity()))return;
        const values=Object.fromEntries(fields.map(f=>[f.dataset.air,f.value]));
        if(changePlans(data=>airportPlan.save(data,date,values))){
          renderPlans();
          personalDashboard.render();
          choices.querySelector(".flight-notice,.air-controls")?.scrollIntoView({block:"nearest"});
        }
        return;
      }
      const button=e.target.closest("[data-car-save],[data-car-time],[data-car-reset]");
      if(drives && button){
        const reset=button.hasAttribute("data-car-reset"),id=button.dataset.carTime;
        const fields=[...button.closest("details").querySelectorAll(id?"[data-mins]":"[data-car]")];
        if(!reset && !id && !drives.ctx.rental){
          const get=k=>fields.find(f=>f.dataset.car===k);
          for(const [key,a,b] of [["origin","pickup","landing"],["destination","drop","flight"]]){
            const field=get(key);
            if(field.value==="stay" && (get(a).value||get(b).value)){
              field.setCustomValidity(w("請揀取還車或機場位置，其他地點可手填車程。","Choose a rental or airport location, or Other for manual times.","レンタカー・空港またはその他を選択してください。"));
              field.reportValidity();
              field.setCustomValidity("");
              return;
            }
          }
        }
        if(!reset && fields.some(field=>!field.reportValidity()))return;
        if(changePlans(data=>{
          const days=data.driveDays??={};
          const raw=days[date];
          if(reset){
            // Flights are shared across modes. The airport transfer is owned by transit.
            const shared={};
            for(const key of ["landing","flight","airport"])if(raw?.[key])shared[key]=raw[key];
            if(Object.keys(shared).length)days[date]=shared;
            else delete days[date];
            return true;
          }
          if(id){
            // Save only this route. Materialising defaults here would pin an
            // inferred airport to "stay" and disable automatic rental windows.
            const {from,to}=drives.ctx;
            const manual={...raw?.manual};
            const legs=fields.map((f,j)=>f.value?{token:(j?to:from).token,minutes:+f.value}:null);
            if(legs.some(Boolean))manual[id]=legs;
            else delete manual[id];
            days[date]={...raw,manual};
            return true;
          }
          const next=drivePlan.settings(Object.fromEntries(fields.map(f=>[f.dataset.car,f.value])));
          if(drivePlan.rental(date,data)){
            if(raw?.start==null&&next.start==="09:00")delete next.start;
            if(raw?.end==null&&next.end==="16:00")delete next.end;
            for(const field of ["origin","destination","pickup","drop"]){
              if(raw?.[field]!=null)next[field]=raw[field];
              else delete next[field];
            }
          }
          if(raw?.airport)next.airport=raw.airport;
          if(raw?.manual)next.manual=raw.manual;
          days[date]=next;
          return true;
        })){
          renderPlans();
          personalDashboard.render();
          const target=id?[...choices.querySelectorAll("[data-car-time]")].find(b=>b.dataset.carTime===id)?.closest(".car-trip"):choices.querySelector(".car-controls");
          target?.scrollIntoView({block:"center"});
        }
        return;
      }
      if(e.target.closest("[data-see-list]")){
        const table=choices.querySelector(".day-compare");
        table.scrollIntoView({block:"start"});
        table.querySelector("[tabindex]").focus({preventScroll:true});
        return;
      }
      const add=e.target.closest("[data-shortlist]");
      if(add){
        const id=add.dataset.shortlist;
        const was=add.closest(".daily-pick,.flex-resort,.area-row");
        const offset=add.getBoundingClientRect().top;
        const expanded=[...choices.querySelectorAll("details")].map(d=>d.open);
        if(changePlans(data=>dailyPicks.toggleCandidate(data,date,id))){
          refreshPicks();
          choices.querySelectorAll("details").forEach((d,i)=>d.open=expanded[i]);
          const next=[...choices.querySelectorAll("[data-shortlist]")].find(b=>b.dataset.shortlist===id && !!b.closest(".day-compare")===!was);
          if(next){
            planner.scrollTop+=next.getBoundingClientRect().top-offset;
            next.focus({preventScroll:true});
          }
        }
        return;
      }
      const b=e.target.closest("[data-pick],[data-add-resort]");
      if(!b)return;
      calendarEditing=true;
      fillPlan(b.dataset.pick||b.dataset.addResort,b.dataset.pick&&canChange?trip:null,date);
      renderPlans();
    };
  }
  function populate(date,id=""){
    const j=forDay(date)||current();
    const pool=j?resorts(j.areas):state.allResorts;
    planResort.replaceChildren(new Option(t("chooseResort"), ""));
    const groups=new Map();
    for(const r of pool){
      if(!groups.has(r.pref)){
        const group=document.createElement("optgroup");
        group.label=getPrefName(r.pref,r.pref_ja);
        groups.set(r.pref,group);
        planResort.append(group);
      }
      groups.get(r.pref).append(new Option(getResortTitle(r),r.id));
    }
    const extra=id && !pool.some(r=>r.id===id) && state.allResorts.find(r=>r.id===id);
    if(extra)planResort.add(new Option(getResortTitle(extra),id));
    planResort.value=id;
  }
  function unassigned(today) {
    const taken=new Set(personal.trips.map(v=>v.date));
    const loose=[];
    for(const j of plans())for(const date of j.days){
      if(date<today || taken.has(date))continue;
      taken.add(date);
      loose.push({j:forDay(date),date});
    }
    return loose;
  }
  return {transitReasons,home,reset,render,refreshPicks,baseTravel,travelFor,select,allowed,populate,forDay,title,picks,unassigned,editing:()=>!!draft};
})();
