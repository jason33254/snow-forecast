// A map result is a candidate until the traveller explicitly confirms it.
const stayLocation=(()=>{
  const valid=p=>Array.isArray(p)&&p.length===2&&p.every(Number.isFinite)&&
    p[0]>=20&&p[0]<=46&&p[1]>=122&&p[1]<=154;
  const confirmed=s=>s?.confirmed===true&&valid(s.pin);
  function displayName(name,address,pin,fallback){
    return (name.trim()||address.trim()||(valid(pin)?fallback:"")).slice(0,120);
  }
  const searchUrl=q=>"https://photon.komoot.io/api/?"+new URLSearchParams({
    q,limit:10,bbox:"122,20,154,46"
  });
  function results(data,areas){
    if(!Array.isArray(data?.features))throw new Error("Invalid search response");
    return data.features.flatMap(f=>{
      const a=f?.properties,xy=f?.geometry?.coordinates;
      if(a?.countrycode!=="JP"||f.geometry?.type!=="Point"||!Array.isArray(xy))return [];
      const pin=[xy[1],xy[0]];
      if(!valid(pin))return [];
      const address=[...new Set([a.state,a.city,a.district,a.locality,a.street,a.housenumber,a.postcode].filter(Boolean))].join(" ");
      if(!a.name&&!address)return [];
      const hotel=a.osm_key==="tourism"&&["hotel","guest_house","hostel","motel","chalet","apartment"].includes(a.osm_value);
      return [{name:a.name||address,address:a.name?address:"",pin,local:areas.has(a.state),hotel}];
    }).sort((a,b)=>Number(b.local)-Number(a.local));
  }

  // Google Maps often shows a local name followed by an English title.
  // Never send text from a different OCR suggestion to the search provider.
  function nameVariants(input){
    const q=input.normalize("NFKC").trim().replace(/\s+/gu," ");
    const japanese=/[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}]/u;
    const english=/[a-z]{3}/i;
    const names=new Set([q]);
    const parts=q.split(/\s*[()|/·]\s*|(?<=[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}ー])\s+(?=[a-z])|(?<=[a-z])\s+(?=[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}])/iu);
    if(japanese.test(q)&&english.test(q)){
      for(const part of parts){
        if(part.length>=3&&!/\.{2,}$/.test(part)&&!/^(hotel|ホテル)$/i.test(part))names.add(part);
      }
    }
    const short=q.match(/^.{2,}[温溫]泉(ホテル.{2,})$/u);
    if(short)names.add(short[1]);
    return [...names].slice(0,3);
  }
  // Only exact normalized aliases resolve locally. The Niseko Village hotel,
  // its United shuttle stop and Hilton Niseko Village have distinct pins.
  const hotels=[
    {name:"Hotel KANRONOMORI",address:"ニセコ昆布温泉ホテル甘露の森 · 北海道虻田郡ニセコ町ニセコ415番地",
      pin:[42.846507,140.622952],url:"https://www.kanronomori.com/",
      aliases:["kanronomori","ホテル甘露の森","ニセコ昆布温泉ホテル甘露の森","甘露の森"]},
    {name:"The Green Leaf Niseko Village, Tapestry Collection by Hilton",
      address:"ザ・グリーンリーフ・ニセコビレッジ · 北海道虻田郡ニセコ町東山温泉 048-1592",
      pin:[42.8467177,140.6761153],url:"https://www.hilton.com/en/hotels/ctsglup-the-green-leaf-niseko-village/",
      aliases:["greenleaf","the green leaf","greenleaf niseko","the green leaf niseko","niseko green leaf",
        "green leaf niseko village","the green leaf niseko village","green leaf hotel niseko","green leaf hotel",
        "ザ・グリーンリーフ・ニセコビレッジ タペストリー・コレクション by ヒルトン",
        "グリーンリーフ","ザ・グリーンリーフ・ニセコビレッジ","グリーンリーフニセコビレッジ",
        "二世古綠葉酒店","二世谷綠葉酒店","二世古綠葉","二世谷綠葉","綠葉酒店"]}
  ];
  const normalize=s=>s.normalize("NFKC").toLowerCase().replace(/[\s・,·-]+/gu,"").replace("溫泉","温泉");
  const aliases=new Map(hotels.flatMap(h=>[h.name,...h.aliases].map(n=>[normalize(n),h])));
  async function findPlaces(q,areas,byName,signal,fetcher=fetch){
    const queries=byName?nameVariants(q):[q];
    if(byName){
      const hotel=queries.map(part=>aliases.get(normalize(part))).find(Boolean);
      if(hotel)return [{name:hotel.name,address:hotel.address,pin:[...hotel.pin],local:areas.has("北海道"),hotel:true,source:"official"}];
    }
    for(const query of queries){
      const response=await fetcher(searchUrl(query),{signal,referrerPolicy:"no-referrer"});
      if(!response.ok)throw new Error("Search unavailable");
      const items=results(await response.json(),areas);
      if(items.length)return items;
    }
    return [];
  }

  function linkHtml(){
    return `<div id="stay-link-box">
      <label for="stay-link">${wording("搜尋住宿或貼上 Google Maps 連結","Find lodging or paste a Google Maps link","宿泊先を検索・Google マップのリンク")}</label>
      <div><input id="stay-link" type="text" enterkeyhint="search" autocomplete="off" autocapitalize="off" spellcheck="false"
        placeholder="${wording("酒店名稱或分享連結","Hotel name or link","宿泊先名またはリンク")}">
        <button id="read-link" class="icon-btn" type="button">${wording("搜尋","Search","検索")}</button></div>
      <small>${wording("輸入名稱，例如 Greenleaf Niseko，或貼上 Google Maps 分享連結。搜尋名稱時可能查詢 Photon，短碼或地點編號會經本站服務向 Google 查詢。",
        "Enter a name like Greenleaf Niseko or paste a Google Maps share link. Name searches may use Photon. Short codes or place IDs go to Google via our service.",
        "宿名（例 Greenleaf Niseko）または Google マップの共有リンクを入力。名称検索は Photon、短縮コードや地点 ID は当サービス経由で Google に照会します。")}</small>
      <div id="link-status" role="status"></div>
    </div>`;
  }

  function html(){
    return `<section id="location-box">
      <div class="stay-find">
        <button class="icon-btn" id="find-name" type="button">${wording("搜尋地點","Find place","場所を検索")}</button>
        <button class="icon-btn" id="find-address" type="button">${wording("搜尋地址","Find address","住所を検索")}</button>
      </div>
      <small>${wording("按搜尋才會將該欄文字傳送至 Photon。優先顯示行程地區的結果。","Search sends only the chosen field to Photon. Trip areas appear first.","検索時に選んだ欄だけを Photon に送信します。旅行先の地域を優先します。")}</small>
      <p id="find-message" role="status"></p><div id="find-results"></div>
      <a id="find-maps" target="_blank" rel="noopener noreferrer" hidden>${wording("在 Google Maps 搜尋並複製地點連結","Find in Google Maps and copy the place link","Google マップで検索して共有リンクをコピー")} ↗</a>
      <a id="stay-official" hidden target="_blank" rel="noopener noreferrer">${wording("酒店官網","Hotel website","ホテル公式サイト")} ↗</a>
      <small id="find-credit" hidden>Photon · <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener noreferrer">© OpenStreetMap contributors</a></small>
      <details id="stay-pin"><summary>${wording("在地圖標記或貼上座標","Drop a pin or paste coordinates","地図で指定・座標を入力")}</summary>
        <small>${wording("移動地圖，再點選出入口或停車場。不必填寫名稱。","Move the map, then tap an entrance or parking area. No name needed.","地図を動かして入口や駐車場をタップ。名称は不要です。")}</small>
        <div id="stay-map"></div>
        <label>${wording("或貼上緯度、經度","Or paste latitude, longitude","または緯度、経度を入力")}
          <input id="stay-coords" placeholder="39.70276, 141.13573" autocomplete="off"></label>
        <button type="button" class="icon-btn" id="use-coords">${wording("使用座標","Use coordinates","座標を使用")}</button>
      </details>
      <div id="pin-review" hidden>
        <strong id="pin-name"></strong><small id="pin-address"></small>
        <div id="pin-distance"></div>
        <a id="pin-preview" target="_blank" rel="noopener noreferrer">${wording("用 Google Maps 核對位置","Check in Google Maps","Google マップで確認")} ↗</a>
        <button type="button" class="icon-btn" id="clear-pin">${wording("移除","Clear","削除")}</button>
        <button type="button" class="plan-submit" id="confirm-pin">${wording("我已核對住宿位置","I checked the location","位置を確認しました")}</button>
      </div>
      <div id="pin-status" role="status"></div>
      <div id="stay-preview"></div>
    </section>`;
  }

  function setup(dialog,day,journey,stay,mark,preview){
    const el=id=>dialog.querySelector("#"+id);
    const field=key=>el("stay-"+key);
    const name=field("name"), address=field("address"), message=el("find-message");
    const visits=personal.trips.filter(v=>v.date===day);
    const local=state.allResorts.filter(r=>visits.some(v=>v.resort===r.id) || (journey&&tripAreas.includes(journey.areas,r)));
    const areas=new Set(local.map(r=>r.pref_ja));
    const center=local.find(r=>r.id===visits[0]?.resort)||local[0];
    let pin=valid(stay?.pin)?stay.pin:null, checked=confirmed(stay), match=stay?.match||"";
    let map, marker, request, source=stay?.source||"";
    const link=field("link"),linkStatus=el("link-status");
    let automaticName=false;
    const label=()=>displayName(name.value,address.value,pin,wording("我的住宿","My stay","宿泊先"));
    const coords=()=>pin?.map(v=>v.toFixed(6)).join(", ")||"";
    const searching=busy=>{el("read-link").disabled=el("find-name").disabled=el("find-address").disabled=busy;};
    function officialLink(point){
      const hotel=hotels.find(h=>point && h.pin[0]===point[0] && h.pin[1]===point[1]);
      const anchor=el("stay-official");
      anchor.hidden=!hotel;
      if(hotel)anchor.href=hotel.url;
      else anchor.removeAttribute("href");
    }
    function cancelSearch(){
      request?.abort();
      request=null;
      searching(false);
      message.textContent="";
      linkStatus.textContent="";
      el("find-results").replaceChildren();
      el("find-maps").hidden=true;
      el("find-credit").hidden=!match||source==="google"||source==="official";
      officialLink(source==="official"?pin:null);
    }
    function show(){
      const title=label();
      name.placeholder=title;
      el("pin-review").hidden=!pin;
      el("pin-status").dataset.ready=String(checked);
      el("pin-status").textContent=checked?
        wording("✓ 已確認住宿位置。出發前請核對路線。","✓ Location confirmed. Check your route before departure.","✓ 位置確認済み。出発前に経路をご確認ください。"):
        wording("⚠ 位置未確認，只可暫存，導航尚未啟用。","⚠ Location unconfirmed. Draft only, directions unavailable.","⚠ 位置未確認。下書きのみで経路は使えません。");
      field("save").textContent=checked?(stay?t("saveChanges"):wording("新增住宿","Add stay","宿泊先を追加")):
        wording("暫存未確認住宿","Save as draft","下書き保存");
      el("confirm-pin").hidden=checked;
      field("preview").innerHTML=checked?preview({
        start:field("start").value,end:field("end").value,name:title,pin,confirmed:true
      }):"";
      marker?.remove();
      if(pin){
        el("pin-name").textContent=match||title;
        el("pin-address").textContent=(source==="google"?"Google Maps · ":"")+coords();
        const far=local.length && local.every(r=>Math.hypot((r.lat-pin[0])*111,(r.lon-pin[1])*111*Math.cos(pin[0]*Math.PI/180))>80);
        el("pin-distance").textContent=far?wording("⚠ 距離行程區內雪場超過約 80 公里，請核對地區。","⚠ Over 80 km from planned ski areas. Check the region.","⚠ 予定エリアのスキー場から約80 km以上離れています。地域を確認してください。"):"";
        el("pin-preview").href="https://www.google.com/maps/search/?"+new URLSearchParams({api:"1",query:pin.join(",")});
        if(map)marker=mark(map,{pin,name:title});
      }
    }
    function pick(point,description="",provider=""){
      if(point&&!valid(point)){
        message.textContent=wording("請輸入日本境內的緯度、經度。","Enter latitude and longitude in Japan.","日本国内の緯度・経度を入力してください。");
        return;
      }
      if(!point&&automaticName)name.value="";
      automaticName=false;
      match=description;pin=point;checked=false;source=provider;
      cancelSearch();
      field("coords").value=coords();
      if(pin){
        field("error").textContent="";
        if(!name.value.trim()){name.value=label();automaticName=true;}
        field("pin").open=true;
        if(map)map.setView(pin,Math.max(16,map.getZoom()));
      }
      show();
    }
    function invalidate(){
      cancelSearch();
      if(pin)pick(null);
      else show();
    }
    name.oninput=()=>{
      automaticName=false;
      cancelSearch();
      show();
    };
    address.oninput=invalidate;
    link.oninput=invalidate;
    link.onpaste=event=>{
      const text=event.clipboardData?.getData("text/plain");
      if (!text || !/[\r\n]/.test(text)) return;
      event.preventDefault();
      link.value=text.replace(/[\r\n]+/g," ");
      invalidate();
    };
    field("start").onchange=field("end").onchange=show;
    field("coords").value=coords();
    field("coords").oninput=()=>{
      const text=field("coords").value;
      invalidate();
      field("coords").value=text;
    };
    el("use-coords").onclick=()=>{
      const values=field("coords").value.trim().split(/[,，\s]+/).map(Number);
      pick(values);
    };
    el("clear-pin").onclick=()=>pick(null);
    const clearScan=placeScan.setup(dialog,row=>{
      automaticName=false;
      name.value=row;
      address.value=link.value="";
      pick(null);
      field("pin").open=false;
      field("error").textContent="";
      name.scrollIntoView({block:"center"});
    });
    el("pin-open").onclick=()=>{
      clearScan();
      cancelSearch();
      field("pin").open=true;
      field("pin").scrollIntoView({block:"start"});
    };
    el("confirm-pin").onclick=()=>{
      if(!valid(pin))return;
      if(!name.value.trim())name.value=label();
      checked=true;
      field("pin").open=false;
      show();
    };
    const picker=field("pin");
    picker.ontoggle=async()=>{
      if(!field("pin")?.open||!dialog.open)return;
      if(map){map.invalidateSize();return;}
      try {
        await ensureLeaflet();
      } catch {
        if(!picker.isConnected||!picker.open||!dialog.open)return;
        field("map").textContent=wording("地圖載入失敗，可貼上座標並用 Google Maps 核對。","Map unavailable. Paste coordinates and check in Google Maps.","地図を表示できません。座標を入力し Google マップで確認してください。");
        return;
      }
      if(!picker.isConnected||!picker.open||!dialog.open||map)return;
      field("map").replaceChildren();
      map=L.map(field("map")).setView(pin || (center?[center.lat,center.lon]:[37.5,138.5]),pin?16:center?10:5);
      L.tileLayer("https://server.arcgisonline.com/ArcGIS/rest/services/World_Topo_Map/MapServer/tile/{z}/{y}/{x}",{attribution:"Tiles &copy; Esri",maxZoom:18}).addTo(map);
      map.on("click",e=>pick([e.latlng.lat,e.latlng.lng]));
      show();
    };
    async function search(input){
      const q=input.value.trim();
      if(!q){input.focus();return;}
      clearScan();
      pick(null);
      const controller=request=new AbortController();
      const timer=setTimeout(()=>controller.abort(),10000);
      searching(true);
      message.textContent=wording("搜尋中…","Searching…","検索中…");
      try{
        const items=await findPlaces(q,areas,input!==address,controller.signal);
        if(request!==controller)return;
        const official=items[0]?.source==="official";
        el("find-credit").hidden=official;
        officialLink(official?items[0].pin:null);
        message.textContent=items.length?
          (areas.size&&!items.some(item=>item.local)?
          wording("未找到符合行程地區的結果，請核對縣市再選擇。","No confirmed match in your trip area. Check the prefecture.","旅行先の地域に一致する結果がありません。都道府県を確認してください。"):
          wording("請核對地點和地址，再選擇位置。","Check the place and address before choosing.","場所と住所を照合して選んでください。")):
          wording("找不到相符位置。請核對拼寫、改用日文地址或手動標記。","No match. Check the spelling, try a Japanese address or pin the entrance.","該当なし。表記や住所を確認するか、地図で指定してください。");
        for(const item of items){
          const btn=document.createElement("button");
          btn.type="button";
          btn.textContent=item.name;
          const small=document.createElement("small");
          small.textContent=(item.local?"★ ":"")+item.address;
          btn.append(small);
          btn.onclick=()=>{
            if(input===link)link.value="";
            if(input===link||item.source==="official")address.value=item.address.slice(0,address.maxLength);
            if(input===link||!name.value.trim()||(input===name&&item.hotel))name.value=item.name.slice(0,name.maxLength);
            pick(item.pin,[item.name,item.address].filter(Boolean).join(" · "),item.source);
            el("pin-review").scrollIntoView({block:"nearest"});
          };
          el("find-results").append(btn);
        }
      }catch{
        if(request===controller)message.textContent=wording("搜尋服務暫時無法使用。請重試或手動標記。","Search unavailable. Retry or pin manually.","検索できません。再試行または地図で指定してください。");
      }finally{
        clearTimeout(timer);
        if(request===controller){
          const maps=el("find-maps");
          maps.href="https://www.google.com/maps/search/?"+new URLSearchParams({api:"1",query:q});
          maps.hidden=false;
          if(input===link)message.scrollIntoView({block:"center"});
          request=null;searching(false);
        }
      }
    }
    async function readLink(){
      const input=link.value.trim();
      if(!input){link.focus();return;}
      // Never forward URLs, pasted share payloads or coordinates to Photon.
      if(input.length<=120 && /\p{L}/u.test(input) &&
          !/(?:[:：/@?#=]|\.[a-z]{2,}\b|[-+]?\d+\.\d+\s*[,，]\s*[-+]?\d+)/i.test(input)){
        return search(link);
      }
      clearScan();
      pick(null);
      const controller=request=new AbortController();
      const timer=setTimeout(()=>controller.abort(),10000);
      searching(true);
      linkStatus.textContent=wording("正在讀取位置…","Locating…","位置を取得中…");
      const fallback=wording("無法確認住宿標記。請分享單一地點，或貼上座標、手動標記入口。",
        "No verified pin. Share a single place, paste coordinates or mark the entrance.",
        "地点を確認できません。施設単体のリンクか座標を入力するか、入口を指定してください。");
      try{
        const {parseLink}=await import("./maps-link.mjs");
        if(request!==controller)return;
        let item=parseLink(input);
        if(!item){linkStatus.textContent=fallback;return;}
        if(!item.pin){
          const endpoint=document.querySelector('meta[name="maps-resolver"]')?.content ||
            (location.origin==="http://127.0.0.1:3100"?"http://127.0.0.1:8787/maps-place":"");
          if(!endpoint){
            linkStatus.textContent=wording("此網站尚未啟用短連結查詢。請貼上包含地點座標的完整連結或手動標記。",
              "Link lookup is not enabled. Paste a full link with place coordinates or pin manually.",
              "短縮リンク検索は未設定です。地点の座標を含む完全なリンクを貼るか地図で指定してください。");
            return;
          }
          const res=await fetch(endpoint,{method:"POST",body:JSON.stringify(item),headers:{"Content-Type":"application/json"},
            credentials:"omit",referrerPolicy:"no-referrer",redirect:"error",signal:controller.signal});
          if(!res.ok)throw new Error("No place");
          item=await res.json();
        }
        if(request!==controller)return;
        if(!valid(item?.pin)){
          linkStatus.textContent=wording("請選擇日本境內的住宿位置。","Choose lodging in Japan.","日本国内の宿を選んでください。");
          return;
        }
        if(item.name){
          name.value=item.name.slice(0,name.maxLength);
          address.value=item.label?.startsWith(item.name+", ")?item.label.slice(item.name.length+2, item.name.length+2+address.maxLength):"";
        }
        link.value="";
        pick(item.pin,item.label||item.name||"","google");
        el("pin-review").scrollIntoView({block:"nearest"});
      }catch{
        if(request===controller)linkStatus.textContent=fallback;
      }finally{
        clearTimeout(timer);
        if(request===controller){request=null;searching(false);}
      }
    }
    el("read-link").onclick=readLink;
    el("find-name").onclick=()=>search(name);
    el("find-address").onclick=()=>search(address);
    field("form").addEventListener("keydown",e=>{
      if(e.key==="Enter" && [link,name,address,field("coords")].includes(e.target)){
        e.preventDefault();
        if(e.target===link)readLink();
        else if(e.target===name&&pin)name.blur();
        else if(e.target===field("coords"))el("use-coords").click();
        else search(e.target);
      }
    });
    el("find-credit").hidden=!match||source==="google"||source==="official";
      officialLink(source==="official"?pin:null);
    show();
    return {value:()=>({name:label(),pin,confirmed:checked,match,source}),dispose:()=>{
      clearScan();
      request?.abort();request=null;
      field("pin").ontoggle=null;
      map?.remove();
    }};
  }
  return {confirmed,displayName,results,searchUrl,findPlaces,setup,html,linkHtml};
})();
if(typeof module!=="undefined")module.exports=stayLocation;
