const el=id=>document.getElementById(id);
const state={lang:"zh",unit:"metric",selectedId:"appi",detailChartMode:"elevation"};
let mode="appi";
function renderDetailPanels(){
 const r=resorts.find(x=>x.id===state.selectedId);
 for (const id of ['appi','kiroro','live']) el(id).setAttribute('aria-pressed',mode===id)
 el('resorts').hidden=mode!=='live'
 el('source').textContent=getResortTitle(r)+(mode==='live'?' · 即時查詢':' · 2026/12/15–12/21 預報範例')
 if(mode==='live'){
   ensureElevationForecast(r)
   el('panel').innerHTML=elevationPanel(r)
 } else {
   const real=elevationCache.get(r.id)
   const rows=samples[r.id]
   elevationCache.set(r.id,{status:'ready',days:parseElevationForecast(rows,resortHeights(r),rows[0].daily.time)})
   el('panel').innerHTML=elevationPanel(r)
     .replace('<snow-mountain ', '<snow-mountain data-start="'+Date.parse(rows[0].daily.time[0]+'T15:00+09:00')+'" ').replace('data-index="0"', 'data-index="3"')
   if(real)elevationCache.set(r.id,real)
   else elevationCache.delete(r.id)
 }
 const btn=el('panel').querySelector('[data-elev-retry]')
 if(btn)btn.onclick=()=>{elevationCache.delete(r.id);renderDetailPanels()}
}
function resortOptions(){
 el('resorts').replaceChildren(...resorts.map(r=>new Option(getResortTitle(r)+' · '+r.name_ja,r.id)))
 el('resorts').value=state.selectedId
}
for(const id of ['appi','kiroro','live']) el(id).onclick=()=>{mode=id;if(id!=='live')state.selectedId=id;resortOptions();renderDetailPanels()}
el('lang').onchange=e=>{state.lang=e.target.value;resortOptions();renderDetailPanels()}
el('units').onclick=()=>{state.unit=state.unit==='metric'?'imperial':'metric';el('units').textContent=state.unit==='metric'?'cm / °C':'in / °F';renderDetailPanels()}
el('theme').onclick=()=>{const d=document.documentElement.dataset;d.theme=d.theme==='light'?'dark':'light';el('theme').textContent=d.theme==='light'?'深色':'淺色'}
el('resorts').onchange=e=>{state.selectedId=e.target.value;renderDetailPanels()}
renderDetailPanels()
