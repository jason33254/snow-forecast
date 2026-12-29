// Keep related conflicts together (one long stay can overlap several shorter
// ones). Each group has two internally consistent choices.
const planReview = (() => {
  const w=(...values)=>wording(...values);
  const labels={
    journeys:["行程","Trip","旅程"], stays:["住宿","Lodging","宿泊"],
    rentals:["租車","Rental","レンタカー"], trips:["雪場","Resort visit","スキー場"],
    lockedDays:["已鎖定日期","Locked date","固定日"], saved:["收藏","Favourite","お気に入り"],
    shortlists:["候選雪場","Shortlist","候補"], flexTravel:["交通","Travel","移動"],
    driveDays:["自駕及航班","Driving and flights","車とフライト"],
    transport:["班次設定","Transport","便の設定"], preferences:["偏好","Preferences","好み"],
    liftFocus:["纜車偏好","Lift preference","リフト設定"]
  };
  const overlap={
    journeys:(a,b)=>a.days.some(d=>b.days.includes(d)),
    trips:(a,b)=>a.date===b.date && a.resort===b.resort,
    stays:(a,b)=>a.start<b.end && b.start<a.end,
    rentals:(a,b)=>a.start<=b.end && b.start<=a.end,
    saved:(a,b)=>a===b,lockedDays:(a,b)=>a===b
  };
  const maps=["transport","driveDays","flexTravel","shortlists"];
  const copy=value=>JSON.parse(JSON.stringify(value));
  function groups(a,b) {
    const result=[];
    const add=(field,old,next,key)=>{
      if(JSON.stringify(old)!==JSON.stringify(next))result.push({field,old,next,key});
    };
    for(const [field,match] of Object.entries(overlap)){
      const clusters=(a[field]||[]).map(row=>({old:[row],next:[]}));
      for(const row of b[field]||[]){
        const item={old:[],next:[row]};
        for(let i=clusters.length-1;i>=0;i--){
          const group=clusters[i];
          if(group.old.some(x=>(x.id && x.id===row.id)||match(x,row))){
            item.old.unshift(...group.old);
            item.next.unshift(...group.next);
            clusters.splice(i,1);
          }
        }
        clusters.push(item);
      }
      for(const {old,next} of clusters)add(field,old,next);
    }
    for(const field of maps){
      for(const key of new Set([...Object.keys(a[field]||{}),...Object.keys(b[field]||{})]))
        add(field,a[field]?.[key],b[field]?.[key],key);
    }
    for(const field of ["preferences","liftFocus"])add(field,a[field],b[field]);
    return result;
  }
  const present=(field,v)=>field in overlap?v.length>0:v!=null;
  function build(a,b,rows,selected) {
    if(selected.size===rows.length)return copy(b);
    const data=copy(a);
    for(const row of selected){
      const {field,old,next,key}=row;
      if(field in overlap){
        const before=new Set(old);
        const remove=(a[field]||[]).filter(item=>before.has(item));
        data[field]=(data[field]||[]).filter(x=>!remove.some(y=>typeof y==="string"?y===x:y.id===x.id));
        data[field].push(...copy(next));
      }else if(maps.includes(field)){
        if(next===undefined)delete data[field][key];
        else (data[field]??={})[key]=copy(next);
      }else if(next===undefined)delete data[field];
      else data[field]=copy(next);
    }
    // Replacing the first hotel must not put it after the next trip.
    const first=v=>v.start||v.date||v.days?.[0];
    for(const field of new Set([...selected].map(row=>row.field))){
      if(["stays","rentals","trips","journeys"].includes(field))
        data[field].sort((x,y)=>first(x).localeCompare(first(y)));
    }
    return data;
  }
  function valid(p) {
    for(const field of ["stays","rentals","journeys","trips"]){
      const list=p[field]||[];
      if(list.some((row,i)=>list.slice(0,i).some(old=>old.id===row.id||overlap[field](old,row))))return false;
    }
    return Object.keys(p.transport||{}).every(key=>p.trips.some(t=>t.date+"/"+t.resort===key))
      && (p.lockedDays||[]).every(day=>p.trips.some(t=>t.date===day));
  }
  function describe(field,value){
    const resort=id=>{
      const r=state.allResorts.find(v=>v.id===id);
      return r?getResortTitle(r):id;
    };
    if(!present(field,value))return w("沒有","None","なし");
    if(field==="shortlists")return value.map(resort).join(" / ");
    if(field==="saved")return value.map(resort).join(" / ");
    if(field==="lockedDays")return value.join(", ");
    const mode=p=>p?.mode==="transit"?w("公共交通","Transit","公共交通"):
      p?.mode==="driving"?w("自駕","Drive","車"):"";
    if(field in overlap)return value.map(v=>{
      if(field==="trips")return [v.date,resort(v.resort),v.notes];
      if(field==="journeys")return [journeys.title(v),v.days.join(", "),...Object.entries(v.travel||{}).map(([k,p])=>k.slice(5)+" "+mode(p))];
      if(field==="rentals")return [v.originName||v.origin,v.start,v.pickup,"→",v.destinationName||v.destination,v.end,v.drop,...v.transit];
      return [v.name,v.start,v.checkInTime,"→",v.end,v.checkOutTime,v.address,v.notes,
        v.confirmed?v.pin?.join(", "):w("位置未確認","Unconfirmed pin","場所未確認")];
    }).map(parts=>parts.filter(Boolean).join(" ")).join("\n");
    return [mode(value),value?.landing&&w("降落 ","Land ","到着 ")+value.landing,
      value?.flight&&w("起飛 ","Fly ","出発 ")+value.flight,value?.start,value?.end,
      value?.pickup,value?.drop].filter(Boolean).join(" ") || JSON.stringify(value);
  }
  function show(a,b,merging,count,apply) {
    const rows=groups(a,b);
    if(!rows.length){alert(w("行程相同，沒有變更。","No differences found.","変更はありません。"));return;}
    const el=id=>document.getElementById(id);
    const dlg=el("trip-review"), list=el("review-rows");
    const selected=new Set();
    const node=(parent,type,text)=>{
      const n=document.createElement(type);
      n.textContent=text;
      parent.append(n);
      return n;
    };
    list.replaceChildren();
    el("review-title").textContent=w("比較行程","Compare trips","旅程を比較");
    el("review-cancel").textContent=t("planCancel");
    el("review-cancel").onclick=()=>dlg.close();
    el("review-help").textContent=merging?
      w("已勾選新項目。重疊項目預設保留本機版本，勾選即可改用備份。","New items are selected. Tick a conflict to use the backup instead of the local entry.","新規項目を選択済み。重複は端末のままです。チェックで保存版を使用します。"):
      w("已選用備份版本。取消勾選可保留本機項目。","Backup selected. Untick any item to keep its local version.","保存版を選択中。チェックを外すと端末の項目を維持します。");
    const button=el("review-apply");
    button.textContent=w("確認套用","Apply selection","選択を適用");
    const preview=()=>{
      const result=build(a,b,rows,selected);
      const ok=valid(result);
      button.disabled=!ok||!selected.size;
      el("review-count").textContent=ok?count(result):w("日期重疊或班次缺少對應的雪場，請調整選擇。","Check overlapping dates and visits required by transport settings.","重複や交通設定に必要なスキー場を確認してください。");
      return result;
    };
    for(const row of rows){
      const {field,old,next,key}=row;
      const label=node(list,"label","");
      label.dataset.part=field;
      const input=node(label,"input","");
      input.type="checkbox";
      input.checked=!merging||!present(field,old);
      if(input.checked)selected.add(row);
      input.onchange=()=>{if(input.checked)selected.add(row);else selected.delete(row);preview()};
      const box=node(label,"span","");
      node(box,"strong",w(...labels[field])+(key?" · "+key:""));
      const texts=[describe(field,old),describe(field,next)];
      if(texts[0]===texts[1]){
        texts[0]=JSON.stringify(old);
        texts[1]=JSON.stringify(next);
      }
      node(box,"span",w("本機","Device","端末")+" · "+texts[0]);
      node(box,"span",w("備份","Backup","保存版")+" · "+texts[1]);
    }
    preview();
    button.onclick=()=>{
      const result=preview();
      if(!button.disabled && apply(result))dlg.close();
    };
    dlg.onclose=()=>{ list.replaceChildren(); button.onclick=null; };
    dlg.showModal();
    dlg.scrollTop=0;
  }
  return {groups,valid,build,show};
})();
if(typeof module!=="undefined")module.exports=planReview;
