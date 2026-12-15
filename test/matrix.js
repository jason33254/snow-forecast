// Match the main Snowfall Matrix by resort ID and JST date. The reference
// elevation is independent of the three Open-Meteo Best Match requests.
const matrix = (() => {
  let data, status='loading';
  const byId=new Map();
  const models={consensus:'Consensus',jma:'JMA',ecmwf:'ECMWF',gfs:'GFS',metno:'MET Norway'};
  const modelName=()=>state.model==='consensus'?wording('綜合平均','Consensus','統合平均'):models[state.model];
  const dateIndex=date=>data?.all_dates.indexOf(date)??-1;
  function value(r,date){
    const i=dateIndex(date);
    const v=r?.models?.[state.model]?.[i];
    return i>=0 && Number.isFinite(v)?v:null;
  }
  function statusText(){
    return status==='loading'?wording('載入中…','Loading…','読込中…'):
      wording('暫時無法載入，點按重試','Unavailable · Retry','読込失敗・再試行');
  }
  function sync(){
    const slot=document.querySelector('.mt-matrix');
    if(!slot || !slot.isConnected)return;
    if(mode!=='live'){
      slot.hidden=true;
      return;
    }
    slot.hidden=false;
    const r=byId.get(state.selectedId);
    const v=value(r,state.date);
    const note=status!=='ready'?statusText():v===null?wording('此日暫無資料','No data on this date','この日のデータなし'):
      modelName()+' · '+fmtElev(r.forecast_elev_m);
    slot.innerHTML='<button type="button" aria-haspopup="dialog"><span>▦ Matrix · '+
      parseDateInfo(state.date).short+' '+wording('全日','daily','日計')+
      '<small>'+note+'</small></span><strong>'+(v===null?'—':fmtSnow(v))+' ›</strong></button>';
    slot.firstElementChild.onclick=open;
  }
  async function load(){
    status='loading';
    try{
      const res=await fetch('../snow_data.json',{cache:'no-cache'});
      if(!res.ok)throw Error(res.status);
      const snapshot=await res.json();
      if(!Array.isArray(snapshot.all_dates)||!Array.isArray(snapshot.resorts))throw Error('Invalid matrix');
      data=snapshot;
      byId.clear();
      for(const r of data.resorts)byId.set(r.id,r);
      status='ready';
      resortOptions();
    }catch(error){
      status='failed';
      console.warn('Matrix unavailable',error);
    }
    sync();
    if(el('matrix').open)draw();
  }
  function draw(){
    const grid=el('matrix-grid');
    grid.replaceChildren();
    el('matrix-stamp').textContent='';
    if(status!=='ready'){
      const retry=document.createElement('button');
      retry.textContent=statusText();retry.disabled=status==='loading';
      retry.onclick=()=>{load();draw();};
      grid.append(retry);
      return;
    }
    const dates=Array.from({length:7},(_,i)=>japanDate(i));
    const q=el('search').value.trim().toLowerCase();
    const items=resorts.map(r=>byId.get(r.id)).filter(r=>r&&
      [r.id,r.name_ja,r.name_en,getResortTitle(r),r.pref,r.pref_ja].join(' ').toLowerCase().includes(q))
      .map(r=>{
        const daily=dates.map(d=>value(r,d));
        return {r,daily,total:daily.every(Number.isFinite)?daily.reduce((a,b)=>a+b,0):null};
      });
    items.sort((a,b)=>(b.total??-1)-(a.total??-1));
    const active=mode==='live'?state.date:japanDate();
    const table=document.createElement('table');
    const head=table.createTHead().insertRow();
    const heading=(row,text,scope)=>{
      const th=document.createElement('th');th.scope=scope;th.textContent=text;row.append(th);return th;
    };
    heading(head,wording('雪場 · 7 天','Resort · 7d','スキー場 · 7日'),'col');
    dates.forEach(d=>heading(head,parseDateInfo(d).short,'col').classList.toggle('chosen',d===active));
    const body=table.createTBody();
    for(const {r,daily,total} of items){
      const row=body.insertRow(), name=getResortTitle(r);
      const selected=r.id===state.selectedId;
      row.classList.toggle('current',selected);
      const th=heading(row,name,'row');
      const sub=document.createElement('small');
      sub.textContent=fmtElev(r.forecast_elev_m)+' · '+(total===null?'—':fmtSnow(total));
      th.append(sub);
      daily.forEach((v,i)=>{
        const btn=document.createElement('button');
        btn.textContent=v===null?'—':fmtSnow(v,false);
        btn.dataset.id=r.id;btn.dataset.date=dates[i];
        btn.dataset.grade=snowGrade(v,'day')??'';
        btn.disabled=v===null;
        btn.setAttribute('aria-label',name+' '+dates[i]+' '+(v===null?'—':fmtSnow(v)));
        btn.setAttribute('aria-pressed',String(selected && dates[i]===active));
        row.insertCell().append(btn);
      });
    }
    grid.append(table);
    if(!items.length)grid.append(wording('找不到雪場','No resorts found','該当するスキー場なし'));
    el('matrix-stamp').textContent=items.length+' '+wording('個雪場','resorts','件')+' · '+data.generated_at_jst;
    grid.scrollTop=0;
    const chosen=grid.querySelector('[aria-pressed=true]');
    if(!q && chosen){
      const bounds=grid.getBoundingClientRect();
      const cell=chosen.getBoundingClientRect();
      grid.scrollTop+=cell.top-bounds.top-(grid.clientHeight-cell.height)/2;
      grid.scrollLeft+=cell.left-bounds.left-grid.clientWidth*.62;
    }else grid.scrollLeft=0;
  }
  function open(){
    document.querySelector('snow-mountain')?.pauseTimeline?.();
    el('matrix-name').textContent='Matrix · '+t('compareSnow')+(state.unit==='metric'?' (cm)':' (in)');
    el('search').placeholder=wording('搜尋雪場或地區','Resort or region','スキー場・地域');
    el('search').setAttribute('aria-label',el('search').placeholder);
    el('search').value='';
    el('close-matrix').setAttribute('aria-label',wording('關閉','Close','閉じる'));
    el('model').replaceChildren(...Object.entries(models).map(([k,v])=>
      new Option(k==='consensus'?wording('綜合平均','Consensus','統合平均'):v,k)));
    el('model').value=state.model;
    el('matrix-help').textContent=wording('點選每日降雪量查看 3D 預報。模型只影響 Matrix，分層風採用 Best Match 和 GFS。',
      'Tap a daily total for 3D. Model changes apply to Matrix only. Wind uses Best Match and GFS.',
      '日別の降雪量をタップして3Dへ。モデル選択は一覧表のみ。風はBest MatchとGFSです。');
    if(!el('matrix').open)el('matrix').showModal();
    draw();
  }
  function init(){
    el('open-matrix').onclick=open;
    el('close-matrix').onclick=()=>el('matrix').close();
    el('search').oninput=draw;
    el('model').onchange=()=>{state.model=el('model').value;draw();sync();};
    el('matrix-grid').onclick=event=>{
      const button=event.target.closest('button[data-date]');
      if(!button||button.disabled)return;
      el('matrix').close();
      const {id,date}=button.dataset;
      const mountain=document.querySelector('snow-mountain');
      if(mode==='live' && id===state.selectedId && mountain?.showDate?.(date))return;
      selectForecast(id,date);
    };
    load();
  }
  return {init,sync,resort:id=>byId.get(id)};
})();
