const el=id=>document.getElementById(id);
const state={lang:"zh",unit:"metric",selectedId:"appi",detailChartMode:"elevation",
  model:"consensus",date:japanDate(),timestamp:null};
let mode="live";

function selectForecast(id,date){
  state.selectedId=id;
  state.date=date;
  state.timestamp=null;
  mode='live';
  el('resorts').value=id;
  renderDetailPanels();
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
  el('source').textContent=live?'Open-Meteo Best Match · JST':
    wording('範例','Demo','サンプル')+' · '+samples[r.id][0].daily.time[0]+' – '+samples[r.id][0].daily.time.at(-1)+' JST';
  el('notes').textContent=wording(
    'Windy 流線按三個高度的預報風向及風速推算，無法呈現局部陣風。每日模式顯示山腰風速最高時的風場。Matrix 使用正式網站的每日降雪量，預報海拔及更新時間可能不同。',
    'Windy interpolates winds at three elevations. Daily mode shows the hour of peak mid-mountain wind. Local gusts may differ. Matrix uses daily totals from the main site at its reference elevation and update time.',
    'Windyは3地点の標高別予報を補間しています。日別は中腹の風速が最大の時刻を表示。局地的な突風は反映されません。Matrixは本サイトの日別降雪量で、標高や更新時刻が異なります。');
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
    elevationCache.set(r.id,{status:'ready',days:parseElevationForecast(rows,resortHeights(r),rows[0].daily.time)});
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
  state.timestamp=event.detail.stamp;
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
  state.date=samples[id][0].daily.time[3];
  state.timestamp=null;
  renderDetailPanels();
};
el('live').onclick=()=>selectForecast(state.selectedId,japanDate());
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
el('resorts').onchange=e=>selectForecast(e.target.value,mode==='live'?state.date:japanDate());
resortOptions();
matrix.init();
renderDetailPanels();
