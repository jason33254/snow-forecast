// Upcoming visits drive the initial map. Later manual browsing survives refreshes.
const personalDashboard = (() => {
  const root = document.getElementById("personal-dashboard");
  const highlights = document.getElementById("kpi-strip");
  const lead = document.getElementById("home-lead");
  const summary = document.getElementById("map-summary");
  const addTrip = document.getElementById("map-add-trip");
  const returnButtons = document.querySelectorAll(".return-trip");
  const foldKey = "japan-snow-dashboard-folded";
  let folded = false, section = "", firstVisit = "", selectedVisit = "", savedDay = null;
  try { folded = localStorage.getItem(foldKey) === "1"; } catch {}

  const labels = () => ({
    trip: t("navTrip"), saved: t("navSaved"),
    region: wording("雪況概覽","Highlights","雪情報")
  });
  const symbol = (path) => `<svg viewBox="0 0 24 24" width="17" height="17" fill="none"
    stroke="currentColor" stroke-width="1.8" stroke-linejoin="round" stroke-linecap="round"
    aria-hidden="true"><path d="${path}"/></svg>`;
  const mountain = symbol("M2 19 10 4l5 9 3-5 5 11H2ZM7 10l3 2 2-2");
  const calendar = symbol("M4 5h16v16H4zM4 10h16M8 3v4M16 3v4M8 15h2M14 15h2");
  const heartIcon = symbol("M12 21 4 13C-3 5 7 0 12 7c5-7 15-2 8 6Z");
  const arrow = symbol("m9 5 7 7-7 7");
  const profile = () => t(prefs().mode);
  const score = (r,date) => needsCheck(r.id) ? null : skiScore(r,date);
  const visitKey = item => item.date + "/" + (item.r?.id || item.j.id);

  function dayLabel(date) {
    const info = parseDateInfo(date);
    const days = (Date.parse(date)-Date.parse(japanDate())) / 86400000;
    const when = days===0 ? t("today") : days===1 ? t("tomorrow") :
      wording(`還有 ${days} 天`,`In ${days} days`,`あと${days}日`);
    const short = days>365 ? date : info.short;
    return `${short} (${getDowLabel(info)}) · ${when}`;
  }

  function mapButton(r,date) {
    return `<button class="brief-map" type="button" data-visit="${r.id}" data-trip-date="${date}"
      aria-label="${getResortTitle(r)} · ${date} · 2D / 3D">${mountain}${wording("雪場地圖","Resort map","ゲレンデマップ")}</button>`;
  }

  function weather(r,i) {
    if (i<state.pastDays) return `<p class="brief-unavailable">${t("planOutside")}</p>`;
    const risk=liftRisk(r,i);
    const snow=r.raw_all_17d_cm[i], high=r.all_tmax_c[i], low=r.all_tmin_c[i], wind=r.all_wind_kmh[i];
    if (![snow,high,low,wind].some(Number.isFinite)) return `<p class="brief-unavailable">${t("noForecast")}</p>`;
    const temp = v => Number.isFinite(v) ? fmtTemp(v) : "—";
    return `<div class="brief-weather">
      <div>${t("planSnow")}<b>${Number.isFinite(snow)?fmtSnow(snow):"—"}</b></div>
      <div>${t("planTemp")}<b>${temp(high)} / ${temp(low)}</b></div>
      <div>${t("planWind")}<b data-risk="${risk}">${risk>=1?liftSignal(r,i):fmtWind(wind)}</b></div>
    </div>`;
  }

  function advice(r,date,i) {
    if(i<state.pastDays)return "";
    const status = openingStatus(r.id);
    const risk = liftRisk(r,i);
    const warnings = [];
    if (needsCheck(r.id)) warnings.push(t("notice_"+status));
    if (risk>=1) warnings.push(windAlertText(risk===2?"high":"watch")+" · "+liftSignal(r,i));
    if (warnings.length) {
      const alternative = i>=state.pastDays && (risk>=1 || status==="closed" || status==="suspended")
        ? backups(r,date)[0] : null;
      const hint = needsCheck(r.id) ? t("checkOpening") : t("windWarning");
      let link = alternative ? "" : restDaySuggestion(r,i);
      if (alternative) {
        const {other,km,wind} = alternative;
        const distance = state.unit==="imperial"?(km*.621371).toFixed(1)+" mi":km.toFixed(1)+" km";
        link = `<button class="brief-backup" data-visit="${other.id}" ${date<=japanDate(6)?`data-forecast-day="${date}"`:""}>
          ${wording("備選","Backup","代替候補")} · ${getResortTitle(other)} ${skiBadge(other)}
          <small>${getPrefName(other.pref,other.pref_ja)} · ${t("directDistance")} ${distance} · ${risk>=1?t("liftRisk")+" "+riskBadge(alternative.risk):fmtWind(wind)} ›</small></button>`;
      }
      return `<div class="brief-warning"><strong>⚠ ${warnings.join(" · ")}</strong> ${hint}${link}</div>`;
    }
    return "";
  }

  function hourlyBrief(r,date) {
    const source = mapHours?.snapshot;
    const row = source?.resorts[r.id];
    const hour = tripTimeline(date,state.allDates,Date.now(),MAP_HOURS).stamp;
    if (!hour) return "";
    if (!row || !mapHours.times.some(stamp=>stamp.startsWith(date)))
      return `<div class="brief-hours"><button type="button" data-brief-hours="${hour}">${t("mapHours")} · Best Match ${arrow}</button></div>`;
    const read = stamp => row.snowfall[source.time.indexOf(stamp)];
    const amount = period => {
      const cm = skiForecast.total(date,period,read);
      return cm===null ? "—" : fmtSnow(cm);
    };
    const wind = row.wind_speed_10m[source.time.indexOf(hour)];
    const periods = snowPeriods();
    return `<div class="brief-hours">
      <button type="button" data-brief-hours>${t("mapHours")} · Best Match ${arrow}</button>
      <div class="brief-hour-values">
        <span>${periods.night}<b>${amount("night")}</b></span>
        <span>${hour.slice(11)} ${wording("風速","wind","風速")}<b>${Number.isFinite(wind)&&wind>=0?fmtWind(wind):"—"}</b></span>
        <span>${periods.morning} → ${periods.afternoon} · ${t("planSnow")}<b>${amount("morning")} → ${amount("afternoon")}</b></span>
      </div>
    </div>`;
  }

  function tripCard(visits) {
    const pos = Math.max(0,visits.findIndex(v=>visitKey(v)===selectedVisit));
    const {r,date,j}=visits[pos], i=state.allDates.indexOf(date);
    const step = delta => {
      const next = visits[(pos+delta+visits.length)%visits.length];
      return `<button type="button" data-shift="${delta}" data-next="${visitKey(next)}"
        aria-label="${next.date} · ${next.r?getResortTitle(next.r):journeys.title(next.j)}">${arrow}</button>`;
    };
    const heading=`<div class="brief-date">${calendar} ${dayLabel(date)}
          ${visits.length>1?`<div class="brief-pager">${step(-1)}${pos+1}/${visits.length}${step(1)}</div>`:""}
        </div>`;
    if(j){
      const picks=journeys.picks(j,date);
      return `<article class="brief-trip">
        <div class="brief-place">${heading}<h2>${journeys.title(j)}</h2>
          <small>${wording("尚未選定雪場","Resort undecided","スキー場は未定")}</small></div>
        <div class="brief-unavailable">${picks.length ? wording("區內推薦","Area picks","エリアの候補")+" · "+picks.map(v=>getResortTitle(v.r)).join(" / ")
          : i<state.pastDays?t("planOutside"):t("noBackup")}</div>
        <div class="brief-actions"><button class="brief-map" data-panel="trip" data-ski-date="${date}">${t("chooseResort")}${arrow}</button></div>
      </article>`;
    }
    const rating=score(r,date);
    const forecast=i>=state.pastDays?{code:r.all_weather_code[i],snow:r.raw_all_17d_cm[i]}:null;
    const changes = alerts.filter(a=>a.resort.id===r.id && a.date===date).length;
    return `<article class="brief-trip">
      <div class="brief-place">
        ${heading}
        <h2>${forecast&&condition(forecast)!=="unknown"?weatherIcon(forecast):""}<button class="brief-resort" data-visit="${r.id}" data-trip-date="${date}" data-show-prefecture>${getResortTitle(r)} ${arrow}</button></h2>
        <div class="brief-meta">${getPrefName(r.pref,r.pref_ja)}${i>=state.pastDays?" · "+t("planNow")+" "+skiBadge(r):""}
          ${rating==null?"":`<span title="${t("scoreLabel")}">${profile()} ${scoreTag(rating)}</span>`}
        </div>
      </div>
      <div class="brief-values">${weather(r,i)}
        ${i>=state.pastDays?`<small>${t("planSnow")} · ${getSourceShort(state.weatherSource)} · ${fmtElev(r.forecast_elev_m)} · JST</small>`:""}
      </div>
      ${hourlyBrief(r,date)}
      ${advice(r,date,i)}
      ${lodging.routes(date,r)}
      <div class="brief-actions">${mapButton(r,date)}
        <button data-panel="trip" data-ski-date="${date}" ${changes?"data-show-changes":""}>${changes?t("alerts")+" · "+changes:wording("查看行程","View trips","旅程を見る")}${arrow}</button>
      </div>
    </article>`;
  }

  function savedCard(saved) {
    const day = savedDay ?? (Date.now()>=Date.parse(japanDate()+"T16:00+09:00")?1:0);
    const date=japanDate(day), i=state.allDates.indexOf(date);
    const ranked = saved.map(r=>({r,rating:score(r,date)})).sort((a,b)=>
      Number(needsCheck(a.r.id))-Number(needsCheck(b.r.id)) || (b.rating??-1)-(a.rating??-1));
    const lines = ranked.slice(0,3).map(({r,rating})=>{
      const snow=i>=state.pastDays?r.raw_all_17d_cm[i]:null;
      const risk=liftRisk(r,i);
      return `<div class="brief-favourite">
        <button data-visit="${r.id}" data-forecast-day="${date}">
          <b>${getResortTitle(r)}</b>
          <small>${skiBadge(r)} ${rating===null?"":scoreTag(rating)}</small>
        </button>
        <span>${Number.isFinite(snow)?fmtSnow(snow):"—"}
          <small data-risk="${risk}">${risk>=1?"⚠ ":""}${risk>=1?liftSignal(r,i):fmtWind(r.all_wind_kmh[i])}</small>
        </span>
        <button data-plan="${r.id}" data-ski-date="${date}" aria-label="${t("addTrip")} · ${getResortTitle(r)} · ${date}">＋</button>
      </div>`;
    }).join("");
    return `<div class="brief-saved">
      <div class="brief-day">${[0,1].map(d=>`<button aria-pressed="${day===d}" data-brief-day="${d}">${t(d?"tomorrow":"today")}</button>`).join("")}
        <span>${parseDateInfo(date).short} JST · ${profile()}</span></div>
      ${lines}
      <div class="brief-footer"><small>${t("planSnow")} · ${getSourceShort(state.weatherSource)} / ${t("planWind")}</small>
        <button data-panel="saved">${t("navSaved")} (${saved.length}) ${arrow}</button></div>
    </div>`;
  }

  let overviewKeys=[];
  function snowOverview(visits) {
    const selected=visits.find(v=>visitKey(v)===selectedVisit) || visits[0];
    const stops=tripOverview.itinerary(visits,selected,journeys.forDay);
    const references=new Map();
    const amount=cm=>Number.isFinite(cm)?fmtSnow(cm):"—";
    overviewKeys=stops.map(visitKey);
    const rows=stops.map((v,index)=>{
      const {date,r,j}=v;
      const i=state.allDates.indexOf(date);
      const title=r?getResortTitle(r):journeys.title(j);
      const pool=r?[r]:state.allResorts.filter(other=>tripAreas.includes(j.areas,other));
      const available=i>=state.pastDays && pool.some(other=>Number.isFinite(other.raw_all_17d_cm[i]));
      const status=r&&i>=state.pastDays?`<small>${t("planNow")} ${skiBadge(r)}</small>`:"";
      let content;
      if (!available) {
        const key=r?r.pref:j.id;
        if(!references.has(key))references.set(key,{
          label:r?getPrefName(r.pref,r.pref_ja):title,
          pool:r?state.allResorts.filter(other=>other.pref===r.pref):pool,
          resorts:new Set()
        });
        if(r)references.get(key).resorts.add(r);
        content=`<small class="overview-pending">${wording("行程日預報尚未提供","Trip forecast not yet available","当日の予報は未発表です")}</small>`;
      } else if(r) {
        const risk=liftRisk(r,i);
        content=`<span class="overview-values">
          <span>${t("planSnow")}<b>${amount(r.raw_all_17d_cm[i])}</b></span>
          <span>${t("planWind")}<b data-risk="${risk}">${risk>=1?"⚠ ":""}${risk>=1?liftSignal(r,i):fmtWind(r.all_wind_kmh[i])}</b></span>
        </span>`;
      } else {
        const picks=journeys.picks(j,date);
        content=`<span class="overview-picks">${picks.length?`<small>${t("planSnow")} · ${t("planWind")} · ${t("compareNow")}</small>`:""}${picks.map(({r})=>
          `<span>${getResortTitle(r)} · ${amount(r.raw_all_17d_cm[i])} · ${fmtWind(r.all_wind_kmh[i])} ${skiBadge(r)}</span>`
        ).join("")||t("noBackup")}</span>`;
      }
      return `<button type="button" class="overview-stop" data-stop="${index}" ${r?`data-visit="${r.id}" data-trip-date="${date}" data-show-prefecture`:""}>
        <span class="overview-place"><small>${dayLabel(date)}</small><b>${title}</b>${status}</span>
        ${content}${arrow}</button>`;
    });
    const range=dates=>dates.length?parseDateInfo(dates[0]).short+"–"+parseDateInfo(dates.at(-1)).short:"";
    const past=getPastDates(), week=getForecastDates();
    const reference=[...references.values()].map(({label,pool,resorts})=>{
      const recent=(name,group)=>`<div><span>${name}</span>
        <b>${amount(tripOverview.meanSnow(group,state.pastDays-3,3))}</b>
        <b>${amount(tripOverview.meanSnow(group,state.pastDays,7))}</b></div>`;
      return `<section class="overview-reference">
        <strong>${wording("近期降雪參考","Recent snow and outlook","直近の降雪と見通し")} · ${label}</strong>
        <div><span>${t("planSnow")}</span><span>${t("tfPast72")}<small>${range(past.slice(-3))}</small></span>
        <span>${t("tfForecast")}<small>${range(week)}</small></span></div>
        ${[...resorts].map(r=>recent(getResortTitle(r),[r])).join("")}
        ${recent(wording("區內雪場平均","Area average","エリア平均"),pool)}</section>`;
    }).join("");
    return `<div class="brief-overview">
      <div class="overview-heading">${calendar} ${wording("行程雪況","Trip conditions","旅程の雪情報")}
        <small>${getSourceShort(state.weatherSource)} · JST</small></div>
      ${rows.join("")}${reference}</div>`;
  }

  let followedVisit="",autoResort="";
  function defaultOpening(date){
    if(state.manualOpening)return;
    const openOnly=!date||date<=japanDate(1);
    if(openOnly!==state.requestedOpenOnly)setOpeningFilter(openOnly);
  }

  let previewing=false;
  function focusTrip(id,date,preview=false){
    // A planner preview is not necessarily a saved visit. Do not let the
    // dashboard's first (or empty) visit take over the map during refresh.
    previewing=preview;
    if(preview) return;
    section="trip";
    selectedVisit=followedVisit=date+"/"+id;
    autoResort=id;
    defaultOpening(date);
  }

  function followVisit(visit){
    const key=visit?visitKey(visit):"";
    if(previewing || key!==selectedVisit||state.view!=="explorer")return;
    const resort=visit?.r;
    if(key!==followedVisit){
      defaultOpening(visit?.date);
      if(resort&&state.requestedOpenOnly&&!state.openingTime&&state.openingLoading){
        // Wait for the first request before focusing the visit on the fallback map.
        syncTripTimeline(visit.date);
        return;
      }
      followedVisit=key;
      if(resort&&state.resorts.includes(resort)){
        autoResort=state.selectedId=resort.id;
        selectPrefecture(resort.pref,false);
      }else if(autoResort&&state.selectedId===autoResort){
        autoResort="";
        state.selectedId=null;
        selectPrefecture(null,false);
      }
    }
    syncTripTimeline(visit?.date);
  }

  // Only a planned resort can be a return target. Browsing other resorts leaves it intact.
  let target;
  function updateReturn(stamp) {
    const r=target?.r;
    const date=target?.date;
    const away=!!r && !!(state.selectedId || state.selectedPref || state.resorts.includes(r)) && (
      state.selectedId!==r.id || state.selectedPref!==r.pref ||
      (state.allDates.includes(date) && stamp?.slice(0,10)!==date)
    );
    for(const button of returnButtons){
      if(button.hidden===away)button.hidden=!away;
      if(!away)continue;
      const key=state.lang+"/"+visitKey(target);
      if(button.dataset.key===key)continue;
      button.dataset.key=key;
      button.dataset.visit=r.id;
      button.dataset.tripDate=date;
      const label=wording("返回行程","Back to trip","旅程に戻る");
      button.textContent="↩︎ "+label+" · "+getResortTitle(r)+" · "+parseDateInfo(date).short;
    }
  }

  function render() {
    const onMap=state.view==="explorer";
    root.hidden=!onMap;
    journeys.home(onMap);
    highlights.classList.remove("hidden");
    if (!onMap) {
      if (highlights.parentNode===summary) document.getElementById("view-explorer").before(highlights);
      return;
    }
    const today=japanDate();
    const all=new Map(state.allResorts.map(r=>[r.id,r]));
    const visits=personal.trips.filter(trip=>all.has(trip.resort) && /^\d{4}-\d{2}-\d{2}$/.test(trip.date) && trip.date>=today)
      .map(trip=>({r:all.get(trip.resort),date:trip.date})).concat(journeys.unassigned(today)).sort((a,b)=>a.date.localeCompare(b.date));
    // Follow a new earliest trip, preserving manual paging on normal weather refreshes.
    const first=visits.length ? visitKey(visits[0]) : "";
    if (first!==firstVisit) {
      if (first && !firstVisit) section="trip";
      firstVisit=first;
      selectedVisit=first;
    }
    if (!visits.some(v=>visitKey(v)===selectedVisit)) selectedVisit=first;
    // Finish the current render before changing the global timeframe.
    const visit=visits.find(v=>visitKey(v)===selectedVisit);
    target=visit;
    updateReturn(selectedMapStamp());
    queueMicrotask(()=>followVisit(visit));
    addTrip.hidden=!!visit;
    const slot=visit ? lead : summary;
    if(root.parentNode!==slot) slot.append(root);
    if(highlights.parentNode!==summary) summary.append(highlights);
    const saved=personal.saved.map(id=>all.get(id)).filter(Boolean);
    root.setAttribute("aria-label",wording("我的滑雪預報","My ski forecast","マイ予報"));
    if (!visits.length && !saved.length) {
      section=selectedVisit="";
      root.hidden=true;
      root.replaceChildren();
      return;
    }
    const tabs = [visits.length && "trip",saved.length && "saved","region"].filter(Boolean);
    if (!tabs.includes(section)) section=tabs[0];
    const title=labels();
    const toggle=folded?wording("展開","Expand","開く"):wording("收起","Collapse","閉じる");
    const personalView=!folded && (section!=="region" || visits.length>0);
    highlights.classList.toggle("hidden",folded || personalView);
    const body=!personalView ? "" : section==="trip" ? tripCard(visits) :
      section==="region" ? snowOverview(visits) : savedCard(saved);
    root.innerHTML=`<div class="brief-controls">
      ${tabs.map(key=>`<button data-brief="${key}" aria-pressed="${section===key}">
        ${key==="trip"?calendar:key==="saved"?heartIcon:""}${title[key]}</button>`).join("")}
      <button class="brief-fold" aria-controls="brief-body kpi-strip" aria-expanded="${!folded}" aria-label="${toggle}">${arrow}</button>
      </div><div id="brief-body" aria-live="polite">${body}</div>`;
  }

  root.onclick=event=>{
    const btn=event.target.closest("button");
    if(!btn || !root.contains(btn))return;
    let selector;
    if(btn.hasAttribute("data-brief-hours")){
      if (btn.dataset.briefHours) {
        manualTimeline=true;
        followMountainTime(btn.dataset.briefHours);
      }
      document.getElementById("map-anim-bar").scrollIntoView({block:"center",behavior:"smooth"});
      return;
    }
    if(btn.hasAttribute("data-stop")){
      selectedVisit=overviewKeys[Number(btn.dataset.stop)];
      section="trip";
      selector='[data-brief="trip"]';
    }else if(btn.dataset.brief){
      section=btn.dataset.brief;
      folded=false;
      selector=`[data-brief="${section}"]`;
    }else if(btn.classList.contains("brief-fold")){
      folded=!folded;
      selector=".brief-fold";
    }else if(btn.dataset.next){
      selectedVisit=btn.dataset.next;
      selector=`[data-shift="${btn.dataset.shift}"]`;
    }else if(btn.dataset.briefDay){
      savedDay=Number(btn.dataset.briefDay);
      selector=`[data-brief-day="${savedDay}"]`;
    }else return;
    if(btn.dataset.next || btn.hasAttribute("data-stop") || btn.dataset.brief==="trip") previewing=false;
    try {localStorage.setItem(foldKey,folded?"1":"0");} catch {}
    render();
    root.querySelector(selector)?.focus({preventScroll:true});
  };
  return {render,focusTrip,updateReturn, currentVisit:()=>target};
})();
