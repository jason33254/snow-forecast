const el=id=>document.getElementById(id);
const state={lang:"zh",unit:"metric",selectedId:"appi",detailChartMode:"elevation",
  model:"consensus",date:japanDate(),elevationStamp:null};
let mode="live";

function selectForecast(id,stamp=null){
  state.selectedId=id;
  state.date=stamp?.slice(0,10)??japanDate();
  state.elevationStamp=stamp;
  mode='live';
  el('resorts').value=id;
  renderDetailPanels();
}
function onElevationLoaded(){
  if(mode==='live')renderDetailPanels();
}
function renderDetailPanels(){
  const r=matrix.resort(state.selectedId)||resorts.find(x=>x.id===state.selectedId);
  const live=mode==='live';
  for(const id of ['appi','kiroro','live'])el(id).setAttribute('aria-pressed',mode===id);
  document.documentElement.lang=state.lang==='zh'?'zh-Hant':state.lang;
  el('resorts').value=r.id;
  document.querySelector('h1').textContent=wording('3D 雪場預報','3D Forecast','3Dゲレンデ予報');
  el('live').textContent=wording('即時查詢','Live','最新予報');
  el('appi').textContent=wording('安比範例','APPI demo','安比の例');
  el('kiroro').textContent=wording('Kiroro 範例','Kiroro demo','キロロの例');
  el('theme').textContent=document.documentElement.dataset.theme==='light'
    ?wording('深色','Dark','ダーク'):wording('淺色','Light','ライト');
  el('source').textContent=live?'Open-Meteo · Best Match + GFS · JST':
    wording('範例','Demo','サンプル')+' · '+samples[r.id][0].daily.time[0]+' – '+samples[r.id][0].daily.time.at(-1)+' JST';
  el('notes').textContent=wording(
    '山腳採用 Best Match 離地 10 米風。山腰及山頂按 GFS 氣壓層估算同海拔的高空風，可能比雪道實際風速強，無法反映局部陣風。每日地圖取山腰風速最高時，資料不足時依次參考山頂、山腳。Matrix 的更新時間及海拔可能不同。',
    'Base uses Best Match 10 m wind. Mid and summit use GFS winds aloft at matching altitudes. Exposed-air winds may be stronger than trail winds and miss local gusts. Daily maps use the peak hour at mid, then summit or base if missing. Matrix times and elevations may differ.',
    '山麓はBest Matchの地上10m風、中腹・山頂はGFSの気圧面から推定した上空の風です。コース上より強い場合があり、局地的な突風は反映されません。日別は中腹（欠測時は山頂、山麓の順）の風が最大の時刻です。Matrixの更新時刻や標高は異なる場合があります。');
  if(live){
    ensureElevationForecast(r);
    el('panel').innerHTML=elevationPanel(r);
    if(!el('panel').querySelector('snow-mountain')){
      const fallback=document.createElement('div');
      fallback.className='mt-matrix';
      el('panel').append(fallback);
      matrix.sync();
    }
  }else{
    const real=elevationCache.get(r.id), rows=samples[r.id];
    elevationCache.set(r.id,{resort:r,status:'ready',days:parseElevationForecast(rows,resortHeights(r),rows[0].daily.time,sampleWinds[r.id])});
    el('panel').innerHTML=elevationPanel(r).replace('<snow-mountain ',
      '<snow-mountain data-start="'+Date.parse(rows[0].daily.time[0]+'T15:00+09:00')+'" ');
    if(real)elevationCache.set(r.id,real);
    else elevationCache.delete(r.id);
  }
  const retry=el('panel').querySelector('[data-elev-retry]');
  if(retry)retry.onclick=()=>{elevationCache.delete(r.id);renderDetailPanels();};
}

function resortOptions(){
  el('resorts').replaceChildren(...resorts.map(entry=>{
    const r=matrix.resort(entry.id)||entry,name=getResortTitle(r);
    return new Option(name===r.name_ja?name:name+' · '+r.name_ja,r.id);
  }));
  el('resorts').value=state.selectedId;
}

el('panel').addEventListener('mountain-time',event=>{
  state.date=event.detail.date;
  state.elevationStamp=event.detail.stamp;
  matrix.sync();
  for(const row of el('panel').querySelectorAll('tbody[data-date]')){
    row.classList.toggle('selected-day',row.dataset.date===state.date);
  }
});
el('panel').addEventListener('click',event=>{
  const row=event.target.closest('tbody[data-date]');
  if(row)document.querySelector('snow-mountain')?.showDate?.(row.dataset.date);
});
for(const id of ['appi','kiroro'])el(id).onclick=()=>{
  mode=state.selectedId=id;
  state.date=samples[id][0].daily.time[0];
  state.elevationStamp=null;
  renderDetailPanels();
};
el('live').onclick=()=>selectForecast(state.selectedId);
el('lang').onchange=e=>{state.lang=e.target.value;resortOptions();renderDetailPanels();};
el('units').onclick=()=>{
  state.unit=state.unit==='metric'?'imperial':'metric';
  el('units').textContent=state.unit==='metric'?'cm / °C':'in / °F';
  renderDetailPanels();
};
el('theme').onclick=()=>{
  const d=document.documentElement.dataset;
  d.theme=d.theme==='light'?'dark':'light';
  el('theme').textContent=d.theme==='light'?wording('深色','Dark','ダーク'):wording('淺色','Light','ライト');
};
el('resorts').onchange=e=>selectForecast(e.target.value,mode==='live'?state.elevationStamp:null);
resortOptions();
matrix.init();
renderDetailPanels();
