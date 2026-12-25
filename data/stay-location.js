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
    // OCR often splits Japanese characters, includes a postal code or adds a brand suffix.
    const compact=q.replace(/(?<=[一-龥ぁ-んァ-ヶー]) +(?=[一-龥ぁ-んァ-ヶー])/gu,"")
      .replace(/^〒?\s*\d{3}[-ー−]?\d{4}\s*(?=[一-龥])/u,"").replace(/(?<=\d)[−ー–](?=\d)/gu,"-");
    if(compact.length>=3)names.add(compact);
    const base=q.split(/,\s+(?:a |an |by |tapestry |autograph |curio )|\s+by\s+(?:hilton|marriott|ihg|hyatt)\b/i)[0];
    if(base.length>=5&&english.test(base))names.add(base);
    const short=compact.match(/^.{2,}[温溫]泉((?:ホテル|旅館|民宿|ペンション|ロッジ).{2,}|[ぁ-んァ-ヶー一-龥]{4,})$/u);
    if(short)names.add(short[1]);
    const kana=compact.replace(/[ぁ-ゖ]/gu,c=>String.fromCharCode(c.charCodeAt(0)+96));
    if(kana!==compact&&!/\d/.test(kana))names.add(kana);
    return [...names].slice(0,3);
  }
  // Only exact normalized aliases resolve locally. The Niseko Village hotel,
  // its United shuttle stop and Hilton Niseko Village have distinct pins.
  const hotels=[
    // Map pin for 3-25 Moriokaekimaedori, https://www.hotelscombined.com/Hotel/Hotel_Route_Inn_Morioka_Ekimae.htm
    {pref:"岩手県",name:"ホテルルートイン盛岡駅前",address:"〒020-0034 岩手県盛岡市盛岡駅前通3番25号",
      pin:[39.70069,141.1385],url:"https://www.route-inn.co.jp/hotel_list/iwate/index_hotel_id_239/",
      aliases:["盛岡站前 Route-Inn","盛岡駅前 Route-Inn","盛岡駅前 ルートイン","ルートイン盛岡駅前",
        "Hotel Route-Inn Morioka Ekimae","Route Inn Morioka Ekimae","Route Inn Morioka Station",
        "岩手県盛岡市盛岡駅前通3番25号","岩手県盛岡市盛岡駅前通3-25","盛岡駅前通3番25号"]},
    {pref:"岩手県",name:"雫石南網張ありね温泉 ゆこたんの森",
      address:"〒020-0585 岩手県岩手郡雫石町長山猫沢3-6",
      pin:[39.794563,140.951055],url:"https://www.yu-kotan.jp/access/index.html",
      // On-device OCR can misread 雫石 as 堆石 on dark booking screenshots.
      aliases:["ゆこたんの森","堆石南網張ありね温泉ゆこたんの森","南網張ありね温泉 ゆこたんの森","Yukotan no Mori","Yukotan no Mori Shizukuishi",
        "岩手県岩手郡雫石町長山猫沢3-6","岩手県雫石町長山猫沢3-6","〒020-0585 岩手県雫石町長山猫沢3-6"]},
    {pref:"北海道",name:"Hotel KANRONOMORI",address:"ニセコ昆布温泉ホテル甘露の森 · 北海道虻田郡ニセコ町ニセコ415番地",
      pin:[42.846507,140.622952],url:"https://www.kanronomori.com/",
      aliases:["kanronomori","ホテル甘露の森","ニセコ昆布温泉ホテル甘露の森","甘露の森"]},
    {pref:"北海道",name:"The Green Leaf Niseko Village, Tapestry Collection by Hilton",
      address:"ザ・グリーンリーフ・ニセコビレッジ · 北海道虻田郡ニセコ町東山温泉 048-1592",
      pin:[42.8467177,140.6761153],url:"https://www.hilton.com/en/hotels/ctsglup-the-green-leaf-niseko-village/",
      aliases:["greenleaf","the green leaf","greenleaf niseko","the green leaf niseko","niseko green leaf",
        "green leaf niseko village","the green leaf niseko village","green leaf hotel niseko","green leaf hotel",
        "ザ・グリーンリーフ・ニセコビレッジ タペストリー・コレクション by ヒルトン",
        "グリーンリーフ","ザ・グリーンリーフ・ニセコビレッジ","グリーンリーフニセコビレッジ",
        "二世古綠葉酒店","二世谷綠葉酒店","二世古綠葉","二世谷綠葉","綠葉酒店"]}
  ];
  const normalize=s=>s.normalize("NFKC").toLowerCase().replace(/[ァ-ヶ]/gu,c=>String.fromCharCode(c.charCodeAt(0)-96)).replace(/(?<=\d)[−ー–](?=\d)/gu,"-").replace(/[\s・,·]+|(?<!\d)-|-(?!\d)/gu,"").replace("溫泉","温泉");
  const aliases=new Map(hotels.flatMap(h=>[h.name,h.address,...h.aliases].map(n=>[normalize(n),h])));
  function savedMatches(q,stays){
    const key=normalize(q);
    const found=new Map();
    for(const s of stays){
      if(!key||!confirmed(s)||typeof s.name!=="string"||!s.name.trim())continue;
      const address=typeof s.address==="string"?s.address:"";
      if(![s.name,address].some(value=>normalize(value)===key))continue;
      found.set(s.pin.join(","),{name:s.name,address,pin:[...s.pin],source:"saved",hotel:true});
    }
    return [...found.values()];
  }
  async function findPlaces(q,areas,byName,signal,fetcher=fetch,stays=[]){
    const queries=byName?nameVariants(q):[q];
    if(byName){
      const hotel=queries.map(part=>aliases.get(normalize(part))).find(Boolean);
      if(hotel)return [{name:hotel.name,address:hotel.address,pin:[...hotel.pin],local:areas.has(hotel.pref),hotel:true,source:"official"}];
      const saved=savedMatches(q,stays);
      if(saved.length)return saved;
    }
    const found=new Map(), keys=new Set(queries.map(normalize));
    const rank=item=>Number(keys.has(normalize(item.name)))*4+Number(item.local)*2+Number(item.hotel);
    for(const query of queries){
      try{
        const response=await fetcher(searchUrl(query),{signal,referrerPolicy:"no-referrer"});
        if(!response.ok)throw new Error("Search unavailable");
        for(const item of results(await response.json(),areas)){
          const key=item.pin.join(",");
          if(!found.has(key)||rank(item)>rank(found.get(key)))found.set(key,item);
        }
      }catch(error){
        if(!found.size||signal?.aborted)throw error;
        break;
      }
      if([...found.values()].some(item=>item.hotel&&keys.has(normalize(item.name))))break;
    }
    return [...found.values()].sort((a,b)=>rank(b)-rank(a)).slice(0,10);
  }

  // Keep map links (including malformed share text) out of the geocoder.
  function classify(raw){
    const q=raw.normalize("NFKC").trim();
    const coords=q.match(/^([+-]?\d+(?:\.\d+)?)(?:\s*,\s*|\s+)([+-]?\d+(?:\.\d+)?)$/);
    if(coords)return {kind:"coords",point:coords.slice(1).map(Number)};
    const linkLike=/(?:\/\/|\b(?:https?|geo|mailto|tel|javascript|data):|[?#=]|\S+@\S+|[-+]?\d+\.\d+\s*,\s*[-+]?\d+)/i;
    const host=/\b(?:[a-z0-9-]+\.)+(?:[a-z]{2,}(?=[:/]|$)|com|org|net|jp|gl|app|hotel|travel)\b/i;
    if(linkLike.test(q)||host.test(q))return {kind:"link"};
    return {kind:q.length>0 && q.length<=240?"text":"invalid"};
  }

  function linkHtml(){
    return `<div id="stay-link-box">
      <label for="stay-link">${wording("搜尋住宿","Find lodging","宿泊先を検索")}</label>
      <div><input id="stay-link" type="search" enterkeyhint="search" autocomplete="off" autocapitalize="off" spellcheck="false"
        placeholder="${wording("名稱、地址或連結","Name or address","名称・住所・リンク")}">
        <button id="read-link" class="icon-btn" type="button">${wording("搜尋","Search","検索")}</button></div>
      <small>${wording("可貼上 Google Maps 分享連結或座標。","You can paste a Google Maps link or coordinates.","Google マップの共有リンクや座標も貼り付けられます。")}</small>
      <div id="link-status" role="status"></div>
    </div>`;
  }

  function html(){
    return `<section id="location-box">
      <p id="find-message" role="status"></p><div id="find-results"></div>
      <a id="find-maps" target="_blank" rel="noopener noreferrer" hidden>${wording("在 Google Maps 搜尋並複製地點連結","Find in Google Maps and copy the place link","Google マップで検索して共有リンクをコピー")} ↗</a>
      <a id="stay-official" hidden target="_blank" rel="noopener noreferrer">${wording("酒店官網","Hotel website","ホテル公式サイト")} ↗</a>
      <small id="find-credit" hidden>Photon · <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener noreferrer">© OpenStreetMap contributors</a></small>
      <details id="stay-pin"><summary>${wording("核對地圖位置","Review map","地図で位置を確認")}</summary>
        <small>${wording("移動地圖，再點選出入口或停車場。不必填寫名稱。","Move the map, then tap an entrance or parking area. No name needed.","地図を動かして入口や駐車場をタップ。名称は不要です。")}</small>
        <div id="stay-map"></div>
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
    </section>
    <details class="stay-more"><summary>${wording("搜尋及私隱說明","Search and privacy","検索とプライバシー")}</summary>
      <small>${wording("截圖只在本機辨認。搜尋文字可能傳送至 Photon。Google Maps 短碼或地點編號會經本站服務向 Google 查詢。住宿只儲存在此瀏覽器，開啟導航時會將起點和終點交給 Google Maps。",
      "Screenshots stay on device. Text searches may use Photon. Maps codes or place IDs go to Google via our service. Stays are saved in this browser. Directions share endpoints with Google Maps.",
      "画像は端末内で認識します。検索語は Photon、地図の短縮コードや地点 ID は当サービス経由で Google に送信される場合があります。宿泊先はブラウザに保存し、経路を開くと出発地と目的地を Google マップに送信します。")}</small>
    </details>`;
  }

  function setup(dialog,day,journey,stay,mark,preview){
    const el=id=>dialog.querySelector("#"+id);
    const field=key=>el("stay-"+key);
    const message=el("find-message");
    const visits=personal.trips.filter(v=>v.date===day);
    const local=state.allResorts.filter(r=>visits.some(v=>v.resort===r.id) || (journey&&tripAreas.includes(journey.areas,r)));
    const areas=new Set(local.map(r=>r.pref_ja));
    const center=local.find(r=>r.id===visits[0]?.resort)||local[0];
    let pin=valid(stay?.pin)?stay.pin:null, checked=confirmed(stay), match=stay?.match||"";
    let map, marker, request, source=stay?.source||"";
    const link=field("link"),linkStatus=el("link-status");
    let address=stay?.address||"";
    link.value=stay?.name||address;
    const label=()=>displayName(pin||classify(link.value).kind==="text"?link.value:"",address,pin,wording("我的住宿","My stay","宿泊先"));
    const coords=()=>pin?.map(v=>v.toFixed(6)).join(", ")||"";
    const searching=busy=>{el("read-link").disabled=busy;};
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
      el("find-credit").hidden=!match||source==="google"||source==="saved"||source==="official";
      officialLink(source==="official"?pin:null);
    }
    function show(){
      const title=label();
      el("pin-status").hidden=!pin;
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

      match=description;pin=point;checked=false;source=provider;
      cancelSearch();
      if(pin){
        field("error").textContent="";
        if(classify(link.value).kind!=="text")link.value=displayName("",address,pin,wording("我的住宿","My stay","宿泊先"));
        field("pin").open=true;
        if(map)map.setView(pin,Math.max(16,map.getZoom()));
      }
      show();
    }
    function invalidate(){
      address="";
      field("error").textContent="";
      field("pin").open=false;
      pick(null);
    }
    link.oninput=invalidate;
    link.onpaste=event=>{
      const text=event.clipboardData?.getData("text/plain");
      if (!text || !/[\r\n]/.test(text)) return;
      event.preventDefault();
      link.value=text.replace(/[\r\n]+/g," ");
      invalidate();
    };
    field("start").onchange=field("end").onchange=show;
    el("clear-pin").onclick=()=>{link.value="";invalidate();link.focus();};
    const clearScan=placeScan.setup(dialog,(row,booking)=>{
      if(booking){
        for(const [key,value] of Object.entries(booking))field(key).value=value;
        if(booking.checkInTime)field("times").open=true;
        field("verify").hidden=false;
      }
      if(!row){field("start").scrollIntoView({block:"center"});return;}
      link.value=row;
      invalidate();
      link.scrollIntoView({block:"center"});
      link.focus();
    });
    el("pin-open").onclick=()=>{
      clearScan();
      cancelSearch();
      field("pin").open=true;
      field("pin").scrollIntoView({block:"start"});
    };
    el("confirm-pin").onclick=()=>{
      if(!valid(pin))return;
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
    async function search(q){
      clearScan();
      pick(null);
      const controller=request=new AbortController();
      const timer=setTimeout(()=>controller.abort(),10000);
      searching(true);
      message.textContent=wording("搜尋中…","Searching…","検索中…");
      try{
        const items=await findPlaces(q,areas,true,controller.signal,fetch,personal.stays||[]);
        if(request!==controller)return;
        const official=items[0]?.source==="official";
        const saved=items[0]?.source==="saved";
        el("find-credit").hidden=official||saved;
        officialLink(official?items[0].pin:null);
        message.textContent=saved?wording("來自已確認住宿，請再次核對位置。","Saved stay. Check the location again.","保存済みの宿泊先です。位置をご確認ください。"):items.length?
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
            link.value=item.name.slice(0,120);
            address=item.address.slice(0,240);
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
          message.scrollIntoView({block:"center"});
          request=null;searching(false);
        }
      }
    }
    async function readLink(){
      const input=link.value.trim();
      if(!input){link.focus();return;}
      const {kind,point}=classify(input);
      if(kind==="text")return search(input);
      clearScan();
      pick(null);
      if(kind==="coords"){
        pick(point);
        if(pin)el("pin-review").scrollIntoView({block:"nearest"});
        return;
      }
      if(kind==="invalid"){
        linkStatus.textContent=wording("請縮短搜尋文字。","Please shorten your search.","検索語を短くしてください。");
        return;
      }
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
        link.value=(item.name||"").slice(0,120);
        address=item.name && item.label?.startsWith(item.name+", ")?item.label.slice(item.name.length+2,item.name.length+242):"";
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
    link.onkeydown=e=>{
      if(e.key==="Enter" && !e.isComposing){
        e.preventDefault();
        if(!el("read-link").disabled)readLink();
      }
    };
    el("find-credit").hidden=!match||source==="google"||source==="saved"||source==="official";
      officialLink(source==="official"?pin:null);
    show();
    return {value:()=>({name:label(),address,pin,confirmed:checked,match,source}),dispose:()=>{
      clearScan();
      request?.abort();request=null;
      field("pin").ontoggle=null;
      map?.remove();
    }};
  }
  return {classify,confirmed,displayName,results,searchUrl,findPlaces,setup,html,linkHtml};
})();
if(typeof module!=="undefined")module.exports=stayLocation;
