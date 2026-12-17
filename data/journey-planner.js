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
  function reset(date) {
    draft=null;
    const next=plans().filter(j=>j.days.some(d=>d>=japanDate())).sort((a,b)=>nextDay(a).localeCompare(nextDay(b)))[0];
    const day=date || [next && nextDay(next), ...personal.trips.map(t=>t.date)].filter(d=>d>=japanDate()).sort()[0] || japanDate();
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
  function render() {
    const j=current();
    el("agenda-add").textContent=t("chooseResort");
    const destinations=draft?.step==="areas";
    grid.classList.toggle("selecting",!!draft);
    el("journey-month").hidden=destinations;
    el("journey-agenda").hidden=!!draft;
    choices.replaceChildren();
    if(destinations) return areaForm();
    if(draft){
      tools.innerHTML=`<div class="journey-row">${button("cancel",t("planCancel"))}
        <strong id="journey-count"></strong>${button("next",wording("選擇目的地","Destinations","行き先")+" ›",true)}</div>
        <p class="trip-muted">${wording("點選首尾兩日或拖曳選取，再點個別日期可加減。","Tap the first and last day or drag. Tap individual days to adjust.","初日と最終日をタップ、またはドラッグ。日付をタップして追加・解除できます。")}</p>`;
      paint(draft.days);
      return;
    }
    tools.innerHTML=`<div class="journey-row">
      ${plans().length?`<select id="journey-select" aria-label="${t("navTrip")}"></select>`:""}
      ${j?button("edit",wording("編輯","Edit","編集")):""}
      ${button("new","＋ "+wording("新行程","New trip","新しい旅程"),true)}</div>`;
    if(plans().length){
      const select=el("journey-select");
      select.add(new Option(wording("所有行程","All trips","すべての旅程"),""));
      for(const item of plans())select.add(new Option(title(item)+" · "+item.days[0],item.id));
      select.value=j?.id||"";
      select.onchange=()=>{
        active=select.value;
        chooseDay(current()?nextDay(current()):japanDate());
      };
    }
    if(j)tools.insertAdjacentHTML("beforeend",`<p class="trip-muted">${j.days[0]} – ${j.days.at(-1)} · ${count(j.days.length)} · ${resorts(j.areas).length} ${wording("個雪場","resorts","スキー場")}</p>`);
    paint(j?.days||plans().flatMap(x=>x.days));
    const dayPlan=forDay(calendarDay);
    lodging.calendar(calendarDay);
    if(dayPlan) recommend(dayPlan);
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
      if(!remove)data.journeys.push({id,days,areas});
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
    const i=state.allDates.indexOf(date);
    if(i<state.pastDays || date<japanDate())return [];
    return resorts(j.areas).filter(r=>!needsCheck(r.id)&&!personal.trips.some(v=>v.resort===r.id&&v.date===date))
      .map(r=>({r,score:skiScore(r,date)})).filter(v=>v.score!==null && liftRisk(v.r,i)<2)
      .sort((a,b)=>b.score-a.score).slice(0,3);
  }
  function recommend(j){
    const date=calendarDay, i=state.allDates.indexOf(date);
    const candidates=picks(j,date);
    const pool=resorts(j.areas);
    const rows=pool.map(r=>`<button class="journey-pick" data-pick="${r.id}"><span>${getResortTitle(r)}<small>${getPrefName(r.pref,r.pref_ja)}</small></span>${i>=state.pastDays?skiBadge(r):""} ＋</button>`).join("");
    choices.innerHTML=`<strong>${wording("區內推薦","Area picks","エリアの候補")} · ${title(j)}</strong>
      ${candidates.map(({r,score})=>`<button class="journey-pick" data-pick="${r.id}"><span>${getResortTitle(r)} ${skiBadge(r)}
      <small>${getPrefName(r.pref,r.pref_ja)} · ${fmtSnow(r.models.consensus[i])} · ${fmtWind(r.all_wind_kmh[i])}</small></span>${scoreTag(score)} ＋</button>`).join("") ||
      `<p class="trip-muted">${i<state.pastDays?t("planOutside"):t("noBackup")}</p>`}
      <details ${j.areas.length===1?"open":""}><summary>${wording("瀏覽區內所有雪場","Browse all resorts in these areas","エリア内の全スキー場")} (${pool.length})</summary>${rows}</details>`;
    choices.onclick=e=>{
      const id=e.target.closest("[data-pick]")?.dataset.pick;
      if(id){calendarEditing=true;fillPlan(id,null,date);renderPlans();}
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
  return {reset,render,select,allowed,populate,forDay,title,picks,unassigned,editing:()=>!!draft};
})();
