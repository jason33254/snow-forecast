// The explorer and Matrix share the dashboard selection and one forecast cache.
// Changes to the ranking model do not change the source of the three elevations.
const dashboardMountain = (() => {
  const byId=id=>document.getElementById(id);
  const map=byId("mountain-view");
  const table=byId("elevation-data");
  const card=byId("mountain-card");
  const trails=byId("resort-trail-section");
  const terrain=byId("mountain-3d");
  const switcher=byId("resort-map-switch");
  let mode="2d";
  const section=byId("matrix-elevation");
  const mapSelect=byId("mountain-resorts");
  const tableSelect=byId("elevation-resorts");
  const toggle=byId("elevation-toggle");
  const details=byId("mountain-details");
  const selected=()=>state.resorts.find(r=>r.id===state.selectedId);
  const scroll=target=>target.scrollIntoView({block:"start",behavior:"smooth"});
  let expanded=false, currentId=null;
  const surface=byId("map-surface"),layers=byId("trail-layer-switcher"),notice=byId("aerial-status");
  // Opt in for this resort only. Keep a single texture across scene and
  // language changes, separate from the shared, longer-lived terrain cache.
  let aerial=false,failed=false,texture=null,download=null,winterPhoto=null;
  // The history entry belongs to this tab. Never store stays, dates from
  // My Trips, search terms or GPS positions with the map.
  let recorded;
  function rememberMap(){
    try{
      const id=state.view==="explorer"?currentId:null;
      if(!id&&recorded===null)return;
      const layer=layers.querySelector('[aria-pressed="true"]')?.dataset.layer||"topo";
      const scene=layer==="winter"?resortWinter.lookup(id)?.scene:null;
      const openOnly=state.openOnly;
      if(recorded&&id===recorded.id&&mode===recorded.mode&&layer===recorded.layer&&
         scene===recorded.scene&&openOnly===recorded.openOnly)return;
      const resortMap=id?{id,mode,layer,scene,openOnly}:null;
      if(id||history.state?.resortMap)history.replaceState({...history.state,resortMap},"");
      recorded=resortMap;
    }catch{} // Browser privacy settings may restrict history writes.
  }
  const returnEntry=(()=>{
    try{
      const nav=performance.getEntriesByType("navigation")[0];
      if(nav?.type!=="back_forward" || new URLSearchParams(location.search).has("open"))return;
      return history.state?.resortMap;
    }catch{return;}
  })();
  function restoreMap(){
    const entry=returnEntry;
    if(!entry||!state.allResorts.some(r=>r.id===entry.id))return;
    if(entry.openOnly===false || !state.openIds.has(entry.id))setOpeningFilter(false);
    selectResort(entry.id);
    const winter=resortWinter.lookup(entry.id);
    const can3d=!!resortHeights(selected());
    if(can3d&&["3d","lifts"].includes(entry.mode))showMode(entry.mode);
    if((entry.layer==="winter"&&winter&&entry.scene===winter.scene)||
       (entry.layer==="aerial"&&!winter)||
       (mode==="2d"&&(["topo","dark"].includes(entry.layer)||(!winter&&entry.layer==="satellite")))){
      chooseSurface(entry.layer);
    }
    requestAnimationFrame(()=>{
      if(currentId===entry.id&&state.view==="explorer")card.scrollIntoView({block:"start",behavior:"instant"});
    });
  }
  function cancelPhoto(){
    download?.abort();
    download=null;
  }
  function resetPhoto(){
    cancelPhoto();
    winterPhoto?.release();
    winterPhoto=null;
    texture=null;
    aerial=failed=false;
  }
  function aerialFailed(){
    if(!aerial)return;
    resetPhoto();
    failed=true;
    syncSurface();
  }
  async function loadPhoto(bounds,winter){
    const request=download=new AbortController();
    try{
      if(winter){
        const photo=await resortWinter.load(currentId,winter,bounds,request);
        if(download!==request){photo.release();return;}
        winterPhoto=photo;
      }else{
        const pixels=await resortAerial.load(bounds,resortAerial.quality(),request);
        if(download!==request)return;
        texture=pixels;
      }
      download=null;
      syncSurface();
    }catch{
      if(download===request)aerialFailed();
    }
  }
  function syncSurface(){
    const flat=card.dataset.mode!=="3d";
    const mountain=map.querySelector("snow-mountain");
    const ready=!!mountain?.setSurface;
    const winter=resortWinter.lookup(currentId);
    const photoKey=winter?"winter":"aerial";
    surface.hidden=!currentId;
    // A satellite selection from a different resort must not request summer
    // tiles under a winter image or on a failed winter download.
    if(winter&&trailMapCtrl.activeLayerKey==="satellite"){
      trailMapCtrl.activeLayerKey=state.theme==="dark"?"dark":"topo";
      trailMapCtrl.layerChosen=false;
    }
    trailMapCtrl.aerial=aerial&&flat&&!winter;
    applyTrailBase(trailMapCtrl.map);
    const loading=aerial&&(winter ? !winterPhoto : !flat&&!texture);
    if(!loading)cancelPhoto();
    else if(!download&&(winter||ready))loadPhoto(mountain?.mapBounds,winter);
    if(winterPhoto){
      try{
        winterPhoto.showOn(flat?trailMapCtrl.map:null);
        if(!flat&&ready)texture??=winterPhoto.pixels(resortAerial.quality());
      }catch{return aerialFailed();}
    }
    mountain?.setSurface?.(aerial&&!loading,flat?null:texture);
    const selected=aerial?photoKey:flat?trailMapCtrl.activeLayerKey:"topo";
    const exterior=winter&&currentId==="sayama";
    const photoLabel=exterior?wording("冬季外景","Winter exterior","冬の外観")
      :winter?wording("冬季實景","Winter view","冬の衛星画像"):wording("航拍","Aerial","航空写真");
    const terrainLabel=wording("地形","Terrain","地形");
    layers.setAttribute("aria-label",wording("地圖底圖","Base map","背景地図"));
    for(const button of layers.children){
      const key=button.dataset.layer;
      button.hidden=(key==="winter"&&!winter)||(key==="aerial"&&!!winter)||
        (key==="satellite"&&(!flat||!!winter))||(key==="dark"&&!flat);
      button.disabled=key===photoKey&&!flat&&!ready&&!aerial;
      if(key==="topo")button.textContent=terrainLabel;
      if(key===photoKey)button.textContent=photoLabel;
      button.classList.toggle("active",key===selected);
      button.setAttribute("aria-pressed",String(key===selected));
    }
    rememberMap();
    const unavailable=winter?wording("冬季實景未能載入","Winter view unavailable","冬の衛星画像を読み込めません")
      :wording("航拍未能載入","Aerial imagery unavailable","航空写真を読み込めません");
    const message=failed?unavailable+wording("，已還原底圖。點選「"+photoLabel+"」重試。",". Base map restored. Tap "+photoLabel+" to retry.","。元の地図に戻しました。再試行できます。")
      :loading?wording("正在載入"+photoLabel+"…","Loading "+photoLabel+"…",photoLabel+"を読み込み中…")
      :!aerial?""
      :winter?"Sentinel-2 · "+winter.date+wording(" 拍攝 · 非即時雪況"," · Not live"," 撮影 · 現在の積雪状況ではありません")
        +(exterior?wording(" · 只顯示場館外圍，室內雪道不可見。"," · Exterior only. The indoor slope is under the roof."," · 施設周辺の画像です。屋内ゲレンデは写っていません。"):"")
      :wording("航拍並非即時雪況。","Season may vary. Imagery is not live.","現在の積雪状況ではありません。");
    notice.hidden=!message;
    if(notice.dataset.value!==message){
      notice.dataset.value=message;
      notice.replaceChildren(message);
      if(aerial&&!loading){
        const credit=document.createElement("a");
        credit.href=winter?.credit??resortAerial.credit;
        credit.target="_blank";
        credit.rel="noopener";
        credit.textContent=winter?.attribution??wording("日本國土地理院影像加工","Imagery adapted from GSI Japan","国土地理院の写真を加工");
        notice.append(" ",credit);
      }
    }
    const full=mountain?.querySelector(".mt-aerial-full");
    if(full){
      full.setAttribute("aria-pressed",String(aerial));
      full.textContent=loading?photoLabel+"…":photoLabel;
      full.title=message||photoLabel;
      full.nextElementSibling.textContent=failed?unavailable:!aerial||loading?""
        :winter?winter.date+wording(" · 非即時"," · Not live"," 撮影 · 過去の画像")
        :wording("國土地理院 · 非即時","GSI · Not live","国土地理院 · 撮影画像");
    }
  }
  function chooseSurface(key){
    if(key==="aerial"||key==="winter"){
      aerial=true;
      failed=false;
    }else{
      resetPhoto();
      if(card.dataset.mode==="2d"&&key!=="restore"){
        trailMapCtrl.activeLayerKey=key;
        trailMapCtrl.layerChosen=key!==(state.theme==="dark"?"dark":"topo");
      }
    }
    syncSurface();
  }
  layers.onclick=event=>{
    const button=event.target.closest("button");
    if(button&&!button.hidden)chooseSurface(button.dataset.layer);
  };
  map.addEventListener("click",event=>{
    if(event.target.closest(".mt-aerial-full"))chooseSurface(aerial?"restore":resortWinter.lookup(currentId)?"winter":"aerial");
  });

  // Keep the floating search shortcut clear of timeline controls and forecast cells.
  const observer=new IntersectionObserver(entries=>{
    for(const entry of entries)entry.target.classList.toggle("forecast-visible",entry.isIntersecting);
  });
  observer.observe(map);
  observer.observe(trails);
  observer.observe(table);


  function picker(select,list,resort){
    const pool=list.filter(r=>select===mapSelect||resortHeights(r));
    // Keep an explicit selection even if a search narrows the table afterwards.
    if(resort && !pool.includes(resort))pool.unshift(resort);
    const key=state.lang+'|'+pool.map(r=>r.id).join(',');
    if(select.dataset.key!==key){
      select.dataset.key=key;
      const placeholder=new Option(pool.length
        ? wording("選擇雪場","Select resort","スキー場を選択")
        : wording("暫無可選雪場","No resorts available","対象なし"),"");
      placeholder.disabled=true;
      select.replaceChildren(placeholder,...pool.map(r=>new Option(
        getResortTitle(r)+" · "+getPrefName(r.pref,r.pref_ja),r.id)));
      select.disabled=!pool.length;
    }
    select.value=resort?.id||"";
  }

  function rowControl(r){
    const levels=resortHeights(r);
    if(!levels)return '<span class="num">—</span>';
    const label=wording("山頂 / 山腰 / 山腳","Summit / Mid / Base","山頂 / 中腹 / 山麓");
    const unit=state.unit==="imperial"?"ft":"m";
    const heights=levels.reverse().map(z=>Math.round(unit==="ft"?z*3.28084:z).toLocaleString()).join(" / ");
    return `<button type="button" class="row-elevation num" data-elevation-for="${r.id}"
      title="${label}" aria-controls="elevation-data" aria-label="${label} · ${heights} ${unit}">
      <span aria-hidden="true">△</span> ${heights} ${unit} <span aria-hidden="true">›</span></button>`;
  }

  function syncMatrixLink(r){
    const bar=map.querySelector(".mt-matrix");
    if(!bar || !r || !state.elevationStamp)return;
    const date=state.elevationStamp.slice(0,10);
    const index=state.allDates.indexOf(date);
    const amount=r.models?.[state.weatherSource]?.[index];
    const snow=Number.isFinite(amount)?fmtSnow(amount):"—";
    const title=wording("海拔預報","Elevation forecast","標高別予報");
    bar.innerHTML=`<button type="button" data-show-matrix>
      <span>▦ ${t("navMatrix")} · ${title}
      <small>${parseDateInfo(date).short} ${wording("全日","daily","日計")} · ${getSourceShort(state.weatherSource)} · ${fmtElev(r.forecast_elev_m)}</small>
      </span><strong>${snow} ›</strong></button>`;
  }

  let lastFrame=null;
  const syncNote=byId("mountain-sync");
  function mapTime(stamp){
    if(stamp===lastFrame)return;
    lastFrame=stamp;
    syncNote.hidden=true;
    if(!stamp)return;
    if(stamp.slice(0,10)<japanDate()||stamp.slice(0,10)>japanDate(6)){
      syncNote.hidden=!state.selectedId;
      syncNote.textContent=wording("所選日期超出雪場的 7 天預報範圍，保留原時段。",
        "Outside the 7-day resort forecast. The previous time is shown.",
        "ゲレンデの7日間予報の範囲外です。元の時間を表示しています。");
      return;
    }
    if(state.elevationStamp===stamp)return;
    state.elevationStamp=stamp;
    map.querySelector("snow-mountain")?.showDate?.(stamp,true);
    highlightDate();
  }

  function highlightDate(){
    const date=state.elevationStamp?.slice(0,10);
    const header=byId("day-subheader-row");
    if(header.dataset.currentDay!==(date||"")){
      header.dataset.currentDay=date||"";
      document.querySelectorAll("[data-matrix-date]").forEach(cell=>{
        cell.classList.toggle("matrix-focus",cell.dataset.matrixDate===date);
      });
    }
    table.querySelectorAll("tbody[data-date]").forEach(row=>{
      row.classList.toggle("selected-day",row.dataset.date===date);
    });
  }

  let period="snow";
  function addSnowPeriods(panel,days){
    const controls=document.createElement("div");
    controls.className="snow-periods";
    const note=document.createElement("p");
    const periods=snowPeriods();
    for(const [key,label] of Object.entries(periods)){
      const button=document.createElement("button");
      button.type="button";
      button.dataset.period=key;
      button.innerHTML=`${label}<small>${periodTimes[key]}</small>`;
      button.onclick=()=>{period=key;refresh();};
      controls.append(button);
    }
    function refresh(){
      for(const btn of controls.children)btn.setAttribute("aria-pressed",btn.dataset.period===period);
      note.hidden=period==="snow";
      note.textContent=(period==="night"?wording("前一天 16:00 至當天 08:00。","16:00 previous day to 08:00. ","前日16時～当日8時。"):"")+
        wording("僅切換降雪量，其他資料為全日預報。","Only snowfall changes. Other fields remain daily.","降雪量のみ切替。他は日別です。");
      panel.querySelectorAll("tbody[data-date]").forEach((row,i)=>{
        row.querySelectorAll("td .elev-values strong").forEach((cell,j)=>{
          const cm=days[i].values[2-j][period];
          cell.textContent=skiAmount(cm);
          cell.dataset.grade=period==="snow"?snowGrade(cm,"day")??"":"";
        });
      });
    }
    panel.querySelector("table").before(controls,note);
    refresh();
  }

  function draw(target,r,part){
    const entry=elevationCache.get(r.id);
    const liftOnly=part==="map"&&mode==="lifts"&&!entry?.days;
    const key=[r.id,state.lang,state.unit,openingStatus(r.id),entry?.started,entry?.status,liftOnly].join("|");
    if(target.dataset.key===key)return;
    target.dataset.key=key;
    const mountain=part==="map" && target.querySelector("snow-mountain");
    if(mountain && mountain.dataset.id===r.id && entry?.days && mountain.forecastEntry===entry && mountain.refreshLabels){
      mountain.refreshLabels();
      const warning=target.querySelector(".elev-status");
      if(warning)warning.outerHTML=profileWarning();
      return;
    }
    // A slow forecast fills the existing cache entry in place. Rebuild a
    // geometry-only viewer with real frames and keep the selected lift.
    const carry=mountain && mountain.dataset.id===r.id && mode==="lifts"
      ? mountain.querySelector(".mt-lift-picker")?.value : "";
    const fallback=liftOnly?`<snow-mountain data-lift-only data-id="${r.id}" data-heights="${resortHeights(r)}"></snow-mountain>`:"";
    target.innerHTML=fallback+elevationPanel(r,part);
    const created=target.querySelector("snow-mountain");
    if(created){
      if(!liftOnly)created.forecastEntry=entry;
      if(carry)created.dataset.initialLift=carry;
    }
    if(part==="table" && entry?.days){
      table.querySelectorAll('tbody[data-date] th').forEach(cell=>{
        const button=document.createElement("button");
        button.type="button";
        button.className="elev-day";
        button.append(...cell.childNodes);
        button.append("3D ›");
        cell.append(button);
      });
      const note=document.createElement("p");
      note.className="elev-source";
      note.textContent=wording(
        "降雪和氣溫採用 Best Match。山頂及山腰為 GFS 高空風估算（模型地形過高時以 ICON 補充），山腳為近地風。點選日期查看 3D 地圖。",
        "Snow and temperature use Best Match. Summit and mid winds are GFS estimates aloft, with ICON fallback over high model terrain. Base uses 10 m wind. Tap a date for the 3D map.",
        "降雪・気温はBest Match。山頂と中腹はGFS上空風（モデル地形が高い場合はICONで補完）の推定値、山麓は地上10m風です。日付を選ぶと3D地図に移動します。");
      table.querySelector(".elev-panel table").before(note);
      addSnowPeriods(table.querySelector(".elev-panel"),entry.days);
    }
  }

  function render(list){
    const r=selected();
    if(currentId!==(r?.id||null) || state.view!=="explorer")terrain.style.removeProperty("--terrain-reserve");
    if(currentId!==(r?.id||null)){
      resetPhoto();
      currentId=r?.id||null;
      if(!currentId)syncNote.hidden=true;
      map.replaceChildren();
      table.replaceChildren();
      delete map.dataset.key;
      delete table.dataset.key;
    }
    if(state.view!=="explorer"){
      map.querySelector("snow-mountain")?.pauseTimeline?.();
      resetPhoto();
      syncSurface();
    }
    if(state.view==="poster")return;
    if(state.view==="matrix"){
      picker(tableSelect,list||getFilteredResorts(),r);
      byId("elevation-title").textContent=wording("海拔預報","Elevation forecast","標高別予報");
      toggle.hidden=!r;
      toggle.textContent=expanded?wording("收起","Hide","閉じる"):wording("查看","Show","表示");
      toggle.setAttribute("aria-expanded",String(!!r && expanded));
      table.hidden=!r || !expanded;
      const hint=byId("elevation-hint");
      hint.hidden=!table.hidden;
      hint.textContent=wording(
        "點選下方海拔數字，查看山頂、山腰、山腳的 7 天預報。",
        "Tap the heights in a row for a 7-day forecast at the summit, mid-mountain and base.",
        "一覧の標高を選ぶと山頂・中腹・山麓の7日間予報を表示します。");
      if(table.hidden)return;
      ensureElevationForecast(r);
      draw(table,r,"table");
      highlightDate();
      return;
    }
    picker(mapSelect,getActiveMapScope()?.resorts||state.resorts,r);
    byId("mountain-title").textContent=wording("雪場地圖","Resort map","ゲレンデマップ");
    details.textContent=wording("雪場詳情","Details","詳細");
    details.hidden=!r;
    switcher.hidden=!r;
    const can3d=!!r&&!!resortHeights(r);
    const show3d=mode!=="2d"&&can3d;
    trails.hidden=!r||show3d;
    terrain.hidden=!can3d;
    card.dataset.mode=show3d?"3d":"2d";
    paintModes(can3d);
    if(!can3d){syncSurface();return;}
    ensureElevationForecast(r);
    draw(map,r,"map");
    syncView();
    syncMatrixLink(r);
  }

  function paintModes(can3d){
    const labels={"2d":wording("2D 雪道圖","2D trails","2D コース"),
      "3d":wording("3D 海拔預報","3D forecast","3D 予報"),lifts:wording("3D 纜車","3D lifts","3D リフト")};
    for(const btn of switcher.children){
      const key=btn.dataset.resortMap,active=key===(can3d?mode:"2d");
      btn.textContent=labels[key];
      btn.disabled=key!=="2d"&&!can3d;
      btn.setAttribute("aria-pressed",String(active));
      btn.classList.toggle("active",active);
    }
  }
  function syncView(){
    const mountain=map.querySelector("snow-mountain");
    if(!mountain?.setFlat){syncSurface();return;}
    if(!trails.hidden && !trailMapCtrl.map)renderResortTrailMap();
    mountain.setFlat(!trails.hidden,trailMapCtrl.map);
    syncSurface();
    if(mode==="lifts"&&mountain.dataset.scene!=="lifts")mountain.setScene("lifts");
    if(mode==="3d"&&mountain.dataset.scene==="lifts")mountain.setScene("weather");
    if(!trails.hidden)fitTrailNetwork(mountain);
  }
  map.addEventListener("mountain-ready",syncView);
  map.addEventListener("mountain-scene",event=>{
    mode=event.detail==="lifts"?"lifts":"3d";
    paintModes(true);
    rememberMap();
  });

  function openElevation(id){
    expanded=true;
    if(id!==state.selectedId)selectResort(id,false,"matrix");
    if(state.view!=="matrix"){
      state.view="matrix";
      syncViewTabs();
    }else render();
    scroll(section);
  }

  function showDay(date){
    state.matrixScrollY=pageScroll().scrollTop || window.scrollY;
    state.detailReturnTarget="matrix";
    state.elevationStamp=date;
    mode="3d";
    state.view="explorer";
    syncViewTabs();
    renderDetailPanels();
    map.querySelector("snow-mountain")?.showDate?.(date,true);
    followMountainTime(date);
    scroll(card);
  }

  function showMode(next){
    // Reserve the current trail panel while the forecast and terrain load in sequence.
    // Otherwise scroll anchoring follows the cameras as the panel briefly collapses.
    if(next!=="2d" && !map.querySelector(".mt-view") && !trails.hidden && trails.offsetHeight){
      terrain.style.setProperty("--terrain-reserve",trails.offsetHeight+"px");
    }else if(next==="2d"){
      terrain.style.removeProperty("--terrain-reserve");
    }
    mode=next==="lifts"?"lifts":next==="3d"?"3d":"2d";
    render();
    if(!trails.hidden){
      renderResortTrailMap();
      trailMapCtrl.map?.invalidateSize(false);
    }
  }
  switcher.onclick=event=>{
    const btn=event.target.closest("[data-resort-map]");
    if(btn&&!btn.disabled)showMode(btn.dataset.resortMap);
  };
  mapSelect.onchange=()=>{
    selectResort(mapSelect.value,false);
    scroll(card);
  };
  tableSelect.onchange=()=>openElevation(tableSelect.value);
  toggle.onclick=()=>{expanded=!expanded;render();};
  details.onclick=()=>scroll(byId("detail-panel-desktop"));
  map.addEventListener("mountain-time",event=>{
    if(event.target.dataset.id!==state.selectedId)return;
    state.elevationStamp=event.detail.stamp;
    if(!event.detail.following){
      syncNote.hidden=true;
      followMountainTime(event.detail.stamp);
    }
    syncMatrixLink(selected());
    highlightDate();
  });
  for(const target of [map,table]){
    target.addEventListener("click",event=>{
      if(event.target.closest("[data-elev-retry]")){
        elevationCache.delete(state.selectedId);
        delete map.dataset.key;
        delete table.dataset.key;
        render();
      }else if(event.target.closest("[data-show-matrix]")){
        openElevation(state.selectedId);
      }else{
        const row=event.target.closest("tbody[data-date]");
        if(row)showDay(row.dataset.date);
      }
    });
  }
  return {render,restoreMap,openElevation,rowControl,mapTime,highlightDate,showMode,syncSurface,aerialFailed};
})();

function onElevationLoaded(){
  renderDetailPanels();
  if(comparison.open)renderComparison();
  if(planner.open)journeys.refreshPicks();
  if(state.view==="poster")renderPosterCard();
  personalDashboard.render();
}
