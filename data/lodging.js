// A stay covers nights [check-in, check-out) in Japanese civil dates.
// The morning after a night belongs to the departing hotel, even on a move day.
const lodging = (() => {
  const legs=(stays,day)=>({
    from:stays.find(s=>s.start<day && day<=s.end),
    to:stays.find(s=>s.start<=day && day<s.end)
  });
  const overlaps=(a,b)=>a.start<b.end && b.start<a.end;
  const locationCheck=typeof module==="undefined"?stayLocation:require("./stay-location.js");
  const access=typeof module==="undefined"?resortAccess:require("./resort-access.js");
  const transfers=typeof module==="undefined"?shuttleGuide:require("./shuttle-guide.js");
  const place=s=>locationCheck.confirmed(s)?s.pin.join(","):null;
  const directions=(origin,destination,travelmode="driving")=>!origin||!destination?null:"https://www.google.com/maps/dir/?"+new URLSearchParams({
    api:"1",origin,destination,travelmode
  });
  const escape=s=>String(s).replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
  const stays=()=>personal.stays||[];
  const byId=id=>document.getElementById(id);
  const hotelLabel=()=>wording("住宿","Lodging","宿泊先");
  const format=s=>s.start.slice(5).replace("-","/")+" – "+s.end.slice(5).replace("-","/");
  function pending(date,s){
    return `<button type="button" class="stay-pending" data-check-stay="${escape(s.id)}" data-check-day="${date}">⚠ ${escape(s.name)} · ${wording("確認位置後才能導航","Confirm location to get directions","経路には位置の確認が必要です")} ›</button>`;
  }
  function routes(date,r,list=stays(),plannerView=false,travel){
    let {from,to}=legs(list,date);
    const {mode,start,end}=travel||tripTransport.preferences(date,r.id);
    const transit=mode==="transit";
    const car=!transit && typeof drivePlan!=="undefined" && typeof personal!=="undefined" && drivePlan.daySettings(date);
    const config=car && drivePlan.settings(car);
    if(config){
      from=drivePlan.waypoint(config.origin,from,car.rental?.originName);
      to=drivePlan.waypoint(config.destination,to,car.rental?.destinationName);
    }
    if(!from&&!to&&!plannerView)return "";
    // A weather station may be on the summit. Let Maps resolve the ski area by its official name.
    const resort=access.destination(r);
    const link=(label,stay,url)=>!url?pending(date,stay):`<a href="${escape(url)}" rel="noopener noreferrer" target="_blank">
      <span>${label} ↗</span><b>${escape(stay.name)}</b></a>`;
    if(from&&from===to&&!place(from))return pending(date,from);
    const current="https://www.google.com/maps/dir/?"+new URLSearchParams({api:"1",destination:resort,travelmode:mode});
    const title=transit?wording("公共交通","Public transport","公共交通"):wording("自駕","Driving","車");
    return `<div class="stay-routes"><small>Google Maps · ${title}</small>
      <div>${from||(plannerView&&config?.origin!=="custom")?link(wording("前往雪場","To resort","ゲレンデへ")+(transit?" · "+start:""),from||{name:wording("目前位置","Current location","現在地")},from?directions(from.rentalQuery||place(from),resort,mode):current):""}
      ${to?link((config&&config.destination!=="stay"?wording("前往終點","To destination","目的地へ"):from&&from!==to?wording("前往新住宿","To new stay","次の宿へ"):wording("回住宿","To lodging","宿泊先へ"))+(transit?" · "+end:""),to,directions(resort,to.rentalQuery||place(to),mode)):""}</div>
      ${transit&&!plannerView?'<small>'+wording("請在地圖設定日期和時間","Set date and time in Maps","地図で日時を設定")+'</small>':""}
    </div>`;
  }

  function preview(stay){
    if(!place(stay)||!stay.start||!stay.end||stay.start>=stay.end)return "";
    const rows=personal.trips.filter(v=>stay.start<=v.date&&v.date<=stay.end)
      .sort((a,b)=>a.date.localeCompare(b.date))
      .map(v=>{
        const resort=state.allResorts.find(r=>r.id===v.resort);
        if(!resort)return "";
        return `<strong class="stay-resort">${escape(v.date)} · ${escape(getResortTitle(resort))}</strong>`+routes(v.date,resort,[stay]);
      }).filter(Boolean);
    if(!rows.length)return `<small>${wording("為住宿期間安排雪場後，即可預覽交通路線。","Schedule a resort during this stay to preview routes.","宿泊期間中のスキー場を選ぶと経路を確認できます。")}</small>`;
    if(rows.length===1)return rows[0];
    return rows[0]+`<details><summary>${wording("其他交通路線","More routes","その他の経路")} (${rows.length-1})</summary>${rows.slice(1).join("")}</details>`;
  }

  // Show both ends of a stay before a resort is chosen, including deadlines
  // that fall before the trip. Keep the selected day's transfers visible.
  // Unplanned hotel stays form a trip only when the nights touch.
  function segment(day,list,journey){
    if(journey)return [journey.days[0],journey.days.at(-1)];
    let first=day,last=day;
    const sorted=[...list].sort((a,b)=>a.start.localeCompare(b.start));
    for(const s of sorted)if(s.start<=last&&s.end>last)last=s.end;
    for(const s of sorted.reverse())if(s.end>=first&&s.start<first)first=s.start;
    return [first,last];
  }
  function accessPanel(date,list,today,journey){
    const [first,last]=segment(date,list,journey);
    list=list.filter(s=>s.start<=last&&s.end>=first);
    const entries=[];
    for(const stay of list){
      if(!place(stay))continue;
      for(const day of [stay.start,stay.end]){
        if(day<today && date!==day)continue;
        const html=transfers.transfer(day,stay);
        if(html)entries.push({day,html,arriving:day===stay.start,active:stay.start<=date && date<=stay.end});
      }
    }
    entries.sort((a,b)=>a.day.localeCompare(b.day)||Number(a.arriving)-Number(b.arriving));
    const group=e=>`<div class="stay-leg"><strong>${e.day} · ${e.arriving?wording("入住","Check-in","チェックイン"):wording("退房","Check-out","チェックアウト")}</strong>${e.html}</div>`;
    const current=entries.filter(e=>e.day===date);
    // When browsing a later trip, put its own transfers above unrelated stays.
    const upcoming=entries.filter(e=>e.day!==date).sort((a,b)=>Number(b.active)-Number(a.active));
    if(!entries.length)return "";
    const title=wording("住宿交通及預約","Hotel transfers & booking","宿の交通・予約");
    return '<div class="bus-info stay-access">'+current.map(group).join("")+
      (upcoming.length?'<details class="stay-upcoming"><summary>'+title+' ('+upcoming.length+')<span></span></summary>'+
        upcoming.map(group).join("")+'</details>':"")+'</div>';
  }
  function calendar(date){
    const box=byId("stay-summary");
    const {from,to}=legs(stays(),date);
    const active=[...new Set([from,to].filter(Boolean))];
    const visits=personal.trips.filter(v=>v.date===date).map(v=>state.allResorts.find(r=>r.id===v.resort)).filter(Boolean);
    box.innerHTML=`<button id="manage-stays" type="button"><strong>${hotelLabel()}</strong>
      <span>${active.map(s=>(place(s)?"":wording("草稿 · ","Draft · ","下書き · "))+escape(s.name)).join(" → ")||wording("加入住宿","Add lodging","宿泊先を追加")}</span> ›</button>
      ${active.filter(place).map(s=>transfers.stayAdvice(date,s)).join("")}
      ${accessPanel(date,stays(),japanDate(),journeys.forDay(date))}
      ${!visits.length?active.filter(s=>!place(s)).map(s=>pending(date,s)).join(""):""}
      ${visits.map(r=>tripTransport.card(date,r)).join("")}`;
    tripTransport.bind(box,date,visits);
    byId("manage-stays").onclick=()=>open(date,active.find(s=>!place(s))||active[0]);
  }
  function pinOn(map,s){
    const label=document.createElement("span");
    label.textContent=s.name;
    return L.circleMarker(s.pin,{radius:9,color:"#fff",weight:2,fillColor:"#9434c7",fillOpacity:1})
      .bindTooltip(label,{permanent:true,direction:"top",offset:[0,-8]}).addTo(map);
  }
  function markers(layer,r){
    const dates=personal.trips.filter(v=>v.resort===r.id&&v.date>=japanDate()).map(v=>v.date).sort();
    const selected=state.elevationStamp?.slice(0,10);
    const day=dates.includes(selected)?selected:dates[0];
    if(!day)return;
    for (const s of new Set(Object.values(legs(stays(),day)))) if(s&&place(s))pinOn(layer,s);
  }

  let locationEditor;
  function dispose(){locationEditor?.dispose();locationEditor=null;}
  if(typeof document!=="undefined")document.addEventListener("click",e=>{
    const button=e.target.closest("[data-check-stay]");
    if(!button)return;
    const stay=stays().find(s=>s.id===button.dataset.checkStay);
    if(stay)open(button.dataset.checkDay,stay);
  });
  function stayWindow(day,trips,forDay,list) {
    const shift=(date,n)=>new Date(Date.parse(date)+n*86400000).toISOString().slice(0,10);
    const journey=forDay(day);
    let first=journey?.days[0]||day, last=journey?.days.at(-1)||day;
    if(!journey && trips.some(t=>t.date===day)){
      const skiDays=new Set(trips.map(t=>t.date));
      const adjacent=date=>skiDays.has(date)&&!forDay(date);
      while(adjacent(shift(first,-1)))first=shift(first,-1);
      while(adjacent(shift(last,1)))last=shift(last,1);
    }
    const group=list.filter(s=>s.start<=last && s.end>=first);
    const {from,to}=legs(list,day);
    const start=to?.end || (!from && first===day && !journey && trips.some(t=>t.date===day) ? shift(day,-1) : day);
    const nextCheckIn=list.map(s=>s.start).filter(date=>date>start).sort()[0];
    const proposed=last>start?last:shift(start,1);
    return {journey,group,start,end:nextCheckIn && nextCheckIn<proposed?nextCheckIn:proposed};
  }
  function parseStays(text){
    const date=d=>/^20\d\d-\d\d-\d\d$/.test(d)&&Number.isFinite(Date.parse(d))&&new Date(d).toISOString().slice(0,10)===d;
    const rows=text.trim().split(/\r?\n/);
    if(rows.length>50)return null;
    const list=[];
    for(const line of rows){
      const [start,end,lat,lon,...words]=line.trim().split(/\s+/);
      const name=words.join(" ");
      const item={start,end,name,pin:[Number(lat),Number(lon)],confirmed:true,notes:"",address:"",checkInTime:"",checkOutTime:""};
      if(!date(start)||!date(end)||start>=end||!name||name.length>128||/[<>]/.test(name)||
        !locationCheck.confirmed(item)||list.some(s=>overlaps(s,item)))return null;
      list.push(item);
    }
    return list;
  }
  function open(day,stay){
    dispose();
    const dialog=byId("stay-editor");
    const {journey:j,group,start,end:suggestedEnd}=stayWindow(day,personal.trips,journeys.forDay,stays());
    const add=wording("新增住宿","Add stay","宿泊先を追加");
    dialog.innerHTML=`<div class="stay-top"><h2 id="stay-title">${hotelLabel()}</h2><button class="icon-btn" id="stay-close">${t("planClose")}</button></div>
      <div class="stay-list">${group.map((s,i)=>`<button class="icon-btn" data-stay="${i}" aria-pressed="${s.id===stay?.id}">${place(s)?"":"⚠ "}${escape(s.name)} · ${format(s)}</button>`).join("")}
      ${stay?`<button id="stay-add" class="icon-btn">＋ ${add}</button>`:""}</div>
      <details class="stay-import"><summary>${wording("批量加入住宿","Add multiple stays","宿泊先を一括追加")}</summary>
        <label>${wording("每行填入住日、退房日、緯度、經度及名稱，以空格分隔。重疊日期會跳過。","One stay per line. Separate dates, latitude, longitude and name with spaces. Overlaps are skipped.","宿泊ごとに開始日、終了日、緯度、経度、名称をスペース区切りで入力。重複はスキップします。")}
        <textarea id="stay-bulk" maxlength="12000" rows="4" placeholder="YYYY-MM-DD YYYY-MM-DD 43.0 141.0 Hotel"></textarea></label>
        <button type="button" id="stay-merge" class="icon-btn">${wording("核對住宿","Review stays","確認する")}</button>
        <small id="stay-result" role="status"></small>
      </details>
      <form id="stay-form">
        ${locationCheck.linkHtml()}
        ${placeScan.html()}
        ${locationCheck.html()}
        <div class="stay-dates">
          <label>${wording("入住","Check-in","チェックイン")}<input id="stay-start" type="date" required></label>
          <label>${wording("退房","Check-out","チェックアウト")}<input id="stay-end" type="date" required></label>
        </div>
        <details class="stay-more" id="stay-times">
          <summary>${wording("入住及退房時間（選填）","Check-in and check-out times (optional)","チェックイン・アウト時刻（任意）")}</summary>
          <div class="stay-dates">
            <label>${wording("入住時間","Check-in time","チェックイン時刻")}<input id="stay-checkInTime" type="time"></label>
            <label>${wording("退房時間","Check-out time","チェックアウト時刻")}<input id="stay-checkOutTime" type="time"></label>
          </div>
        </details>
        <small id="stay-verify" hidden>${wording("請核對截圖辨識結果，未讀到的欄位保留原值。","Check the scanned details. Unread fields keep their previous values.","読み取り結果をご確認ください。未読の項目は元のままです。")}</small>
        <details class="stay-more" ${stay?.notes?"open":""}>
          <summary>${wording("備註（選填）","Notes (optional)","メモ（任意）")}</summary>
          <textarea id="stay-notes" aria-label="${wording("備註","Notes","メモ")}" rows="2" maxlength="400"></textarea>
        </details>
        <div id="stay-error" role="alert"></div>
        <div class="stay-actions">${stay?`<button type="button" id="stay-delete" class="icon-btn">${t("planRemove")}</button>`:""}
        <button class="plan-submit" id="stay-save">${stay?t("saveChanges"):add}</button></div>
      </form>`;
    const field=id=>byId("stay-"+id);
    field("start").value=stay?.start||start;
    field("end").value=stay?.end||suggestedEnd;
    for(const key of ["checkInTime","checkOutTime"])field(key).value=stay?.[key]||"";
    field("times").open=!!(field("checkInTime").value||field("checkOutTime").value);
    field("notes").value=stay?.notes||"";
    locationEditor=locationCheck.setup(dialog,day,j,stay,pinOn,preview);
    dialog.onclose=()=>{if(!dialog.open)dispose();};
    field("close").onclick=()=>dialog.close();
    dialog.querySelectorAll("[data-stay]").forEach(button=>button.onclick=()=>open(day,group[button.dataset.stay]));
    if(stay)field("add").onclick=()=>open(day);
    field("merge").onclick=()=>{
      const list=parseStays(field("bulk").value),result=field("result");
      if(!list){result.textContent=wording("請核對日期、座標及名稱，日期不可重疊。","Check names, coordinates and non-overlapping dates.","日付の重複、位置、名称を確認してください。");return;}
      let skipped=false;
      const ok=changePlans(data=>{
        const old=data.stays||[];
        const fresh=list.filter(v=>!old.some(s=>overlaps(s,v)));
        const skip=wording("跳過重疊住宿","Overlaps skipped","重複を除外")+" × "+(list.length-fresh.length);
        result.textContent=skip;
        skipped=true;
        if(!fresh.length||!confirm(wording("確認位置及加入住宿？","Confirm locations and add stays?","位置を確認して追加しますか？")+"\n"+skip+"\n"+fresh.map(s=>s.start+" → "+s.end+" "+s.name+" ("+s.pin.join(", ")+")").join("\n")))return false;
        skipped=false;
        for(const item of fresh)item.id=crypto.getRandomValues(new Uint32Array(4)).join("-");
        data.stays=[...old,...fresh].sort((a,b)=>a.start.localeCompare(b.start));
        return true;
      });
      if(ok){dialog.close();if(planner.open)renderPlans();}
      else if(!skipped)result.textContent=t("storageError");
    };
    function save(remove) {
      const error=field("error");
      const item={id:stay?.id||crypto.getRandomValues(new Uint32Array(4)).join("-"),start:field("start").value,end:field("end").value,
        checkInTime:field("checkInTime").value,checkOutTime:field("checkOutTime").value,
        notes:field("notes").value.trim(),...locationEditor.value()};
      if(!remove&&!item.name){
        error.textContent=wording("請先標記位置，或輸入名稱或地址暫存。","Select a location or enter a name or address for a draft.","位置を指定するか、下書き用に名前または住所を入力してください。");
        return;
      }
      if(!remove&&item.start>=item.end){
        error.textContent=wording("退房日期須在入住日期之後。","Check-out must be after check-in.","チェックアウトはチェックインより後にしてください。");
        return;
      }
      if(!changePlans(data=>{
        const list=data.stays||[];
        if(stay && JSON.stringify(list.find(s=>s.id===stay.id))!==JSON.stringify(stay)){
          error.textContent=t("changedTrip");return false;
        }
        const others=list.filter(s=>s.id!==item.id);
        if(!remove && others.some(s=>overlaps(s,item))){
          error.textContent=wording("住宿日期重疊，請調整入住或退房日期。","Stays overlap. Adjust your dates.","宿泊日が重複しています。");return false;
        }
        data.stays=(remove?others:[...others,item]).sort((a,b)=>a.start.localeCompare(b.start));
        return true;
      })){
        if(!error.textContent)error.textContent=t("storageError");
        return;
      }
      dialog.close();
      if(planner.open){
        if(remove)renderPlans();
        else {
          journeys.select(item.start);
          chooseDay(item.start);
          const status=document.createElement("div");
          status.setAttribute("role","status");
          status.textContent=wording("已儲存住宿","Lodging saved","宿泊先を保存しました")+" · "+item.start+" → "+item.end;
          status.className="stay-confirmation";
          byId("trip-lodging").prepend(status);
          planner.scrollTop=0;
          byId("manage-stays").focus({preventScroll:true});
          byId("manage-stays").scrollIntoView({block:"nearest",behavior:"instant"});
        }
      }
    }
    if(stay)field("delete").onclick=()=>{
      if(confirm(t("planRemove")+" · "+stay.name+"?"))save(true);
    };
    field("form").onsubmit=e=>{e.preventDefault();save(false);};
    if(!dialog.open)dialog.showModal();
    dialog.scrollTop=0;
  }
  return {parseStays,segment,accessPanel,legs,overlaps,place,directions,calendar,routes,markers,stayWindow};
})();
if(typeof module!=="undefined")module.exports=lodging;
