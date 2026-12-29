// Public resort booking actions and stay-specific guidance. Reference only:
// these links never create a reservation, a public route or a reminder.
const shuttleGuide = (() => {
  const w = (zh,en,ja) => typeof wording==="function" ? wording(zh,en,ja) : zh;
  const isKamenoi=name=>/^(田澤湖龜之井飯店|亀の井ホテル田沢湖(\(旧プラザホテル山麓荘\))?|プラザホテル山麓荘|kamenoihoteltazawako(\(formerlyplazahotelsanrokuso\))?|plazahotelsanrokuso)$/.test(name);
  const marriottPDF="https://www.karuizawa-marriott.com/access/pdf/timetable_202612.pdf";
  const karuizawaWinter=day=>day>="2026-12-01"&&day<="2027-03-31";
  function karuizawaHotel(name){
    if(/^(軽井沢マリオットホテル|karuizawamarriott(hotel)?|輕井澤萬豪酒店)$/.test(name))return "marriott";
    if(/^(ホテルインディゴ軽井沢|(hotel)?indigokaruizawa|輕井澤英迪格酒店)$/.test(name))return "indigo";
  }
  const sources = {
    marriott:"https://www.karuizawa-marriott.com/access.html",
    indigo:"https://karuizawa.hotelindigo.com/access/",
    kamenoi:"https://kamenoi-hotels.com/tazawako/access/",
    route:"https://www.route-inn.co.jp/hotel_list/iwate/index_hotel_id_239/",
    yukotan:"https://www.yu-kotan.jp/q_a/index.html",
    village:"https://www.niseko-village.com/wp-content/uploads/2026/10/NV-Shuttle-Winter-26-27.pdf",
    kanro:"https://www.kanronomori.com/pdf-file/2027_bus_schedule.pdf"
  };
  const link=(url,label)=>'<a href="'+url+'" target="_blank" rel="noopener noreferrer">'+label+' ↗</a>';
  const phone=n=>'<a href="tel:+81'+n.slice(1).replaceAll("-","")+'">☎ '+n+'</a>';
  // The access diagram documents pickup only. No reverse timetable or fixed departures.
  const yukotanPickup=()=>w("住客可預約由 JR 雫石站北口免費接送到酒店，車程約 20 分鐘。",
    "Free guest pickup from JR Shizukuishi Station (North Exit) to the hotel, about 20 min. Advance booking required.",
    "宿泊者はJR雫石駅北口から宿まで無料送迎あり（約20分・要事前予約）。");
  const yukotanPhone=()=>w("請提前致電預約及確認時間","Call ahead to book and confirm times","電話で事前予約・時刻確認")+" "+phone("019-693-3600");
  function amihariEntrance(){
    // OSM node 12491893693, entrance=yes only. Never substitute for a pickup pin.
    return "<p>"+link("https://www.openstreetmap.org/node/12491893693#map=19/39.8213509/140.9379626",
      w("酒店入口候選位置","Possible hotel entrance","ホテル入口候補"))+
      " · © OpenStreetMap<br>"+w("未確認為正門或接駁車站。","Not confirmed as the main entrance or shuttle stop.","正面玄関・送迎バス乗り場かは未確認です。")+"</p>";
  }
  // Historical hotel_appi_grand inventory ID belongs to Hills. The old
  // hotel NAME "Hotel Appi Grand" instead refers to today's Crowne Plaza.
  function appiBuilding(name){
    const crown=/^(ana)?(hotelappigrand|安比グランドホテル|crowneplaza(resort)?appikogen(resort)?|クラウンプラザリゾート安比高原)$/.test(name);
    const hills=/^(ana)?(appihills|holidayinn(resort)?appikogenhills|ホリデイインリゾート安比高原ヒルズ)$/.test(name);
    const onsen=/^(ana)?(holidayinn(resort)?appikogenonsen|ホリデイインリゾート安比高原温泉)$/.test(name);
    const unspecified=/^(ana)?(holidayinn(resort)?appikogen|ホリデイインリゾート安比高原(\(旧安比グランドヴィラ\))?)$/.test(name);
    return crown?"crown":hills?"hills":onsen?"onsen":unspecified?"unspecified":null;
  }
  const appiAccess="https://www.appi.co.jp/access-winter/";
  const nozoAccess="https://nozohotel.com/en/snow-report/";
  // No reliable daily Kitanomine opening flag. Reference only, never feed
  // these times into the ordinary route matcher, last bus or push alarms.
  // The official early-season schedule expects Kitanomine to open in late December.
  const nozoSeason=day=>day>="2026-11-28"&&day<="2026-12-31";
  function nozo(out,back,station){
    const title=station?w("富良野站夜車","Furano Station evening","富良野駅夜便"):w("富良野雪區","Furano Zone","富良野ゾーン");
    let body="";
    if(out)body+="<p>Nozo / LYRA → "+title+"<br>"+(station?
      "16:00 → 16:15 · 16:45 → 17:00 · 17:15 → 17:30 · 17:45 → 18:00 · 18:15 → 18:30 · 18:45 → 19:00 · 19:15 → 19:30 · 19:45 → 20:00 · 20:15 → 20:30":
      "08:00 → 08:15 · 08:30 → 08:45 · 09:00 → 09:15 · 09:30 → 09:45 · 10:00 → 10:15 · 10:30 → 10:45 · 11:30 → 11:45<br>11:00 → Furano Marche 11:15")+"</p>";
    if(back)body+="<p>"+title+" → Nozo / LYRA<br>"+(station?
      "16:15 → 16:45 · 17:00 → 17:15 · 17:30 → 17:45 · 18:00 → 18:15 · 18:30 → 18:45 · 19:00 → 19:15 · 19:30 → 19:45 · 20:00 → 20:15 · 20:30 → 20:50<br>"+
      w("第二停車場","2nd parking","第2駐車場")+" 21:00 → Nozo 21:10":
      "13:00 → 13:15 · 13:30 → 13:45 · 14:00 → 14:15 · 14:30 → 14:45 · 15:00 → 15:15 · 15:30 → 15:45")+"</p>";
    return '<details class="stay-shuttle"><summary>Nozo · '+title+" · "+
      w("只限北之峰開放前","Before Kitanomine opens only","北の峰開業前限定")+"</summary><p>"+
      w("2026/27 季初限定，請先向酒店確認當日運行。","Early 2026/27 season only. Check the date with the hotel.","2026/27シーズン初期限定。運行日はホテルへご確認ください。")+"</p>"+
      '<details><summary>'+w("已確認北之峰尚未開放，查看班次","Kitanomine has not opened yet — show times","北の峰開業前の時刻を表示")+"</summary>"+body+"</details>"+link(nozoAccess,w("官方雪況及班表","Official snow report and timetable","公式運行情報"))+" "+
      link("https://nozohotel.com/wp-content/uploads/2026/12/Nozo_Parking_Sign_H2_old-1.pdf",w("停車場地圖","Parking map","駐車場地図"))+"</details>";
  }
  function towerWalk(arriving){
    const steps=[
      w("到一樓東閘口","Go to the 1F east ticket gates","1階東改札へ"),
      w("出閘右轉往大通、薄野","Turn right for Odori and Susukino","改札を出て大通・すすきの方面へ右折"),
      w("直行往南口","Continue to the South Exit","南口へ直進"),
      w("出南口即左轉，短暫途經戶外","Step outside the South Exit and turn left","南口から外へ出てすぐ左折"),
      w("經自動門進入東商場","Enter East Mall through the automatic doors","自動ドアから東モールへ"),
      w("沿通道直行","Follow the corridor straight ahead","館内通路を直進"),
      w("盡頭左側是酒店入口","Hotel entrance on the left at the end","突き当たり左手がホテル入口")
    ];
    const base="https://www.jrhotels.co.jp/tower/access/";
    return (arriving?"":"<p>"+w("回車站請按 7 至 1 反向行。","For the station, retrace steps 7 to 1.","駅へは7から1の逆順です。")+"</p>")+
      link(base+"img/img_map_jr.webp",w("JR 札幌站 → 酒店路線圖","JR Sapporo to hotel map","JR札幌駅からの地図"))+
      "<ol>"+steps.map((label,i)=>"<li>"+link(base+"img/img_pict_jr_0"+(i+1)+".jpg",label)+"</li>").join("")+"</ol>";
  }
  function identify(stay){
    if(!stay?.confirmed || !Array.isArray(stay.pin) || stay.pin.length!==2 || !stay.pin.every(Number.isFinite))return;
    const [lat,lon]=stay.pin;
    const near=(a,b)=>111195*Math.hypot(lat-a,(lon-b)*Math.cos(a*Math.PI/180))<=220;
    const name=String(stay.name||"").normalize("NFKC").replace(/[\s・.ー\-]/g,"").toLowerCase();
    if(near(43.3427835,142.3618269)&&/^(ノゾホテル|nozohotel(furano)?)$/.test(name))return "nozo";
    const building=appiBuilding(String(stay.name||"").normalize("NFKC").toLowerCase().replace(/[\s・.\-]/g,""));
    if((building==="hills"&&near(39.9972132,140.9739869))||
       (building==="crown"&&near(40.002261,140.9681863)))return building;
    const skiHotel=karuizawaHotel(name);
    if(skiHotel)return skiHotel;
    if(isKamenoi(name))return "kamenoi";
    if(near(39.70069,141.1385)&&/routeinn|ルトイン/.test(name)&&/盛岡|morioka/.test(name))return "route";
    if(near(43.166868,142.813247)&&/^(十勝|tokachi)?(サホロリゾトホテル|sahororesorthotel|佐幌度假村酒店)$/.test(name))return "sahoro";
    if(near(39.8969006,140.9676586)&&/^(リブマックスリゾト八幡平フォレスト|livemaxresorthachimantaiforest)$/.test(name))return "forest";
    if(near(39.794563,140.951055)&&/ゆこたんの森|yukotannomori/.test(name))return "yukotan";
    if(near(42.846507,140.622952)&&/甘露の森|kanronomori/.test(name))return "kanro";
    // City bounds disambiguate aliases only. Never use these as navigation pins.
    if(lat>43.04&&lat<43.08&&lon>141.32&&lon<141.37&&/^(札幌プリンス(ホテル)?|sapporoprince(hotel)?|札幌王子(大飯店|飯店|酒店))$/.test(name))return "sapporo";
    if(lat>43.17&&lat<43.20&&lon>141.01&&lon<141.04&&/^(グランドパク小樽|grandparkotaru|otarugrandpark|小樽豪景酒店|小樽君樂酒店|小樽格蘭公園酒店)$/.test(name))return "park";
    if(near(42.858039,140.703462)&&/^(thevaleniseko|ザヴェルニセコ)$/.test(name))return "vale";
    if(near(42.861431,140.706979)&&/^(setsuniseko|雪ニセコ|雪二世古)$/.test(name))return "setsu";
    if(near(42.863265,140.698198)&&/^(skyeniseko|スカイニセコ)$/.test(name))return "skye";
    if(near(42.863242,140.701247)&&/^(kiniseko|木ニセコ)$/.test(name))return "ki";
    if(near(42.848192,140.627361)&&/^((niseko)?moiwalodge|ニセコモイワロッジ)$/.test(name))return "moiwa";
    if(near(42.839424,140.622331)&&/杢の抄|mokunosho/.test(name))return "moku";
    if(near(42.844525,140.675675)&&/hinodehills|ヒノデヒルズ/.test(name))return "hinode";
    if(near(42.863392,140.699704)&&/^muwa(niseko)?$/.test(name))return "muwa";
    // Test Green Leaf first: its full name includes "by Hilton".
    if(near(42.846718,140.676115)&&/greenleaf|グリンリフ/.test(name))return "green";
    if(near(42.847167,140.684874)&&/hilton|ヒルトン|希爾頓/.test(name))return "hilton";
  }
  const moiwaPDF="https://moiwalodge.com/assets/MoiwaLodgeInformationPack.pdf";
  const mokuURL="https://www.mokunosho.com/access/";
  // Hotel endpoints only. A skipped stop is omitted in that direction.
  const mokuTrips={
    niseko:["Hirafu Welcome Center","08:15 → 08:55 · 10:30 → 11:10 · 12:15 → 12:55","11:15 → 11:55 · 13:00 → 13:40 · 16:00 → 16:40"],
    niseko_village:["Hilton Niseko Village","08:15 → 08:40 · 10:30 → 10:55 · 12:15 → 12:40","11:30 → 11:55 · 13:15 → 13:40 · 16:15 → 16:40"],
    niseko_annupuri:["Nook Annupuri","08:15 → 08:25 · 10:30 → 10:40 · 12:15 → 12:25","11:45 → 11:55 · 13:30 → 13:40 · 16:30 → 16:40"],
    niseko_moiwa:["Niseko Moiwa","08:15 → 08:20 · 12:15 → 12:20","11:50 → 11:55 · 13:35 → 13:40"]
  };
  function door(ki){
    const node=ki?"11749206200#map=19/42.8634894/140.7011782":"12672506712#map=19/42.863265/140.6981981";
    return "<p>"+link("https://www.openstreetmap.org/node/"+node,ki?
      w("入口候選位置，未確認為正門","Possible entrance, main door unconfirmed","入口候補・正面玄関は未確認"):
      w("酒店正門","Hotel main entrance","ホテル正面玄関"))+" · © OpenStreetMap<br>"+
      w("上車點請參閱官方路線圖。","See the official route map for boarding.","乗り場は公式路線図でご確認ください。")+"</p>";
  }
  function hotel(key,id,day,out,back,stay){
    if(!key)return "";
    if(key==="nozo" && id==="furano" && nozoSeason(day))
      return nozo(out,back,false);
    if((key==="hills"||key==="crown")&&id==="appi"&&day>="2026-12-05"&&day<="2027-03-31"){
      const hills=key==="hills", label=hills?"Holiday Inn Hills":"Crowne Plaza";
      return '<details class="stay-shuttle"><summary>'+label+' · Appi Plaza</summary>'+
        (hills?"<p>"+w("區內循環巴士","Area shuttle","エリアシャトル")+"</p>":"<p>"+w("Tower 正門上車。去程繞經 JR 安比高原站。","Board at the Tower entrance. Outbound via JR Appi Kogen.","タワー館玄関前から、往路は安比高原駅経由。")+"</p>")+
        (out?"<p>"+label+" → Appi Plaza<br>"+(hills?appiTimes(0,8):appiTimes(11,48))+"</p>":"")+
        (back?"<p>Appi Plaza → "+label+"<br>"+(hills?appiTimes(48,56):appiTimes(8,11)+" · 21:48 → 22:00")+"</p>":"")+
        link(appiAccess,w("官方資料","Official info","公式情報"))+"</details>";
    }
    const direction=out&&back?w("來回","Both ways","往復"):out?w("去程","Outbound","往路"):w("回程","Return","復路");
    let title,note,more="",url=sources[key];
    if((key==="marriott"||key==="indigo") && id==="karuizawa" && karuizawaWinter(day)){
      const m=key==="marriott";
      title=(m?"Marriott":"Indigo")+" · "+w("輕井澤王子滑雪場","Karuizawa Prince Ski Resort","軽井沢プリンスホテルスキー場");
      note=m?w("免費，車站早上只落客。","Free. Morning station calls are drop-off only.","無料。午前の駅停車は降車のみ。"):
        w("經輕井澤站，請向酒店確認車費及預約。","Via Karuizawa Station. Confirm fare and booking with hotel.","軽井沢駅経由。料金と予約はホテルに確認。");
      if(out)more+=w("酒店開出","From hotel","ホテル発")+(m?" · 09:00 10:00":" · 10:00")+"<br>";
      if(back)more+=w("雪場開出","From ski area","スキー場発")+(m?" · 16:45":" · 16:25")+"<br>";
      if(m)url=marriottPDF;
    }else if(key==="kamenoi" && id==="nyuto" && day>="2026-12-01" && day<="2027-03-31"){
      title="Kamenoi · "+w("田澤湖滑雪場","Tazawako Ski Resort","たざわ湖スキー場");
      note=w("冬季免費接送，只有開車時間。請電話確認運行日及預約。","Free winter shuttle, departures only. Call to confirm dates and book.","冬季無料送迎、発車時刻のみ。運行日は電話確認・要予約。");
      if(out)more+=w("酒店開出","From hotel","ホテル発")+" · 08:00 09:00<br>";
      if(back)more+=w("雪場開出","From ski area","スキー場発")+" · 16:10<br>";
      more+=by(day,1,"17:00")+" "+phone("0187-46-2131");
    }else if(key==="route" && ["appi","iwate_kogen","shizukuishi"].includes(id)){
      title="Route-Inn · "+w("盛岡站西口 · 步行","Morioka West · On foot","盛岡駅西口・徒歩");
      note=w("經車站 2 樓東西通道。","Use the station’s second-floor passage.","駅2階の東西自由通路を利用。");
      if(id==="appi")note+=w("安比巴士喺 26 號站。"," Appi bus at bay 26.","安比行きは26番乗り場。");
      if(id==="shizukuishi")note+=w("住 Route-Inn 並不符合王子酒店住客專車資格。"," A Route-Inn stay does not qualify for the Prince guest bus.","プリンスホテル宿泊者専用バスは対象外です。");
    }else if(key==="yukotan" && ["appi","iwate_kogen","shizukuishi","amihari_onsen","hachimantai","hachimantai_shimokura","geto"].includes(id)){
      title=w("ゆこたんの森 · 住客接送","Yukotan no Mori · Guest transfer","ゆこたんの森・宿泊者送迎");
      note=yukotanPickup()+" "+w("往雪場需另安排交通。","Arrange separate transport to the slopes.","スキー場へは別途交通手段が必要です。");
      more=yukotanPhone();
    }else if(key==="kanro" && day>="2026-12-17" && day<="2027-03-22" && ["niseko","niseko_annupuri","niseko_village","niseko_hanazono","niseko_moiwa"].includes(id)){
      title=w("甘露之森 · 住客專車","Kanronomori · Guests only","甘露の森・宿泊者限定");
      note=w("毋須預約。按班次在酒店或 Ski Centre 上車。","No booking. Check Hotel vs Ski Centre for each departure.","予約不要。便によりホテルまたはスキーセンター発。");
      if(id==="niseko_moiwa"){
        if(out)more+=w("去程","Outbound","往路")+" · Hotel 07:51 / 10:15 · Ski Centre 08:30 / 09:15 / 11:15 / 12:45<br>";
        if(back)more+=w("回程","Return","復路")+" · 14:10 / 14:55 / 15:40";
      }else if(id!=="niseko_annupuri")note+=w("經安努普利轉車。"," Change at Annupuri.","アンヌプリで乗換。");
    }else if((key==="setsu"||key==="vale")&&id==="niseko_hanazono"&&day>="2026-11-28"&&day<="2027-04-11"){
      const setsu=key==="setsu";
      title=(setsu?"Setsu":"The Vale")+" · Park Hyatt";
      url="https://setsuniseko.com/en/park-hyatt-shuttle/";
      note=w("晚間循環線，先到先得。請勿穿雪靴或帶大型行李。","Evening loop, first come first served. No ski boots or large luggage.","夜間循環便・先着順。スキーブーツ・大型荷物不可。");
      if(out)more+="→ Park Hyatt · "+(setsu?"17:50 → 18:20 · 19:20 → 19:50 · 20:50 → 21:20 · 22:20 → 22:50 · 23:50":"17:40 → 18:20 · 19:10 → 19:50 · 20:40 → 21:20 · 22:10 → 22:50 · 23:40")+" → "+w("翌日","Next day","翌日")+" 00:20<br>";
      if(back)more+="HANAZONO 308 → "+(setsu?"Setsu · 17:10 → 17:50 · 18:40 → 19:20 · 20:10 → 20:50 · 21:40 → 22:20 · 23:10 → 23:50":"The Vale · 17:10 → 17:40 · 18:40 → 19:10 · 20:10 → 20:40 · 21:40 → 22:10 · 23:10 → 23:40");
    }else if(key==="setsu" && id==="niseko" && day>="2026-12-01" && day<="2027-04-15"){
      title="Setsu Niseko · Hirafu";
      url="https://setsuniseko.com/en/ski-shuttle/";
      note="Ski Lockers → Mountain Centre → Hirafu Welcome Centre → Setsu";
      if(out){
        more+=w("雪具櫃入口開出","From ski lockers","スキーロッカー発")+" · 08:00–10:00 "+
          w("循環行駛","continuous loop","随時運行")+" · 10:00–17:00 "+w("每 20 分鐘","every 20 min","20分間隔")+"<br>";
        if(day>="2026-12-12"&&day<="2027-03-22")
          more+=w("只限夜滑日","Night skiing only","ナイター営業日のみ")+" · 17:20 17:40 18:00 18:20 18:40 19:00 19:20 19:40<br>";
      }
      if(back)more+=w("回程在 Mountain Centre 或 Welcome Centre 上車，未公布各站開車時間。",
        "Return from Mountain Centre or Welcome Centre. Stop times unpublished.",
        "復路はマウンテンセンターまたはウェルカムセンターから。各停留所の発時刻は非公表。");
    }else if((key==="ki"||key==="skye")&&id==="niseko"&&day>="2026-12-01"&&day<="2027-04-06"){
      const ki=key==="ki";
      title=(ki?"Ki Niseko":"Skye Niseko")+" · Hirafu";
      url=ki?"https://www.kiniseko.com/shuttle":"https://www.skyeniseko.com/hotel/shuttle";
      note=ki?"Ki → Hirafu 188 → Hirafu Koban → Welcome Center → Skye → Ki":
        "Skye → Hirafu 188 → Hirafu Koban → Ki → King Gondola → Skye";
      more=w("酒店開出，每 20 分鐘","Hotel departures every 20 min","ホテル発・20分間隔")+
        (ki?" · 11:40–21:40":" · 11:50–21:50")+door(ki);
      if(!ki&&out)more+="Gondola Express · 08:30–10:00 · "+w("GoSnow 兒童團體班報到及未能滑到纜車站的新手適用","For GoSnow kids group check-in and first-timers unable to ski to the gondola","GoSnowキッズグループ受付・ゴンドラまで滑れない初心者向け");
    }else if(key==="moiwa"&&id==="niseko_annupuri"&&day>="2026-12-01"&&day<="2027-03-31"){
      title="Moiwa Lodge · Nook Annupuri";
      url=moiwaPDF;
      note=w("免費，先到先得。季初季末請確認班次。","Free, first come first served. Confirm early/late season service.","無料・先着順。シーズン初期と終盤は要確認。");
      if(out)more+="Moiwa Lodge → Annupuri · 07:45 → 07:52 · 08:30 → 08:37 · 09:45 → 09:52 · 16:35 → 16:45<br>";
      if(back)more+="Annupuri → Moiwa Lodge · 07:52 → 08:00 · 08:37 → 08:45 · 09:52 → 10:00 · 16:45 → 16:55<br>"+
        w("尾班車不等候延誤轉車。","Last shuttle does not wait for connections.","最終便は接続待ちなし。");
    }else if(key==="moku"&&Object.hasOwn(mokuTrips,id)&&day>="2026-11-28"&&day<="2027-04-16"){
      const [stop,go,ret]=mokuTrips[id];
      title="杢の抄 · "+stop;
      url=mokuURL;
      note=w("免費，僅限雪場營業期間，請電話確認。","Free during ski area operation only. Call to confirm.","無料・スキー場営業期間のみ。電話で要確認。")+" "+
        by(stay.start,1,"19:00")+" "+phone("0136-59-2323");
      if(out)more+="杢の抄 → "+stop+" · "+go+"<br>";
      if(back)more+=stop+" → 杢の抄 · "+ret;
    }else if((key==="green"||key==="hilton"||key==="hinode") && id==="niseko" && day>="2026-12-01" && day<="2027-03-31"){
      url=sources.village;
      title=(key==="green"?"Green Leaf":key==="hinode"?"Hinode Hills":"Hilton")+" · "+w("免費專車，住客優先","Free shuttle, guests first","無料バス・宿泊者優先");
      note=w("比羅夫 Welcome Center，與 Niseko United 公共巴士分開。","Hirafu Welcome Center. Separate from Niseko United buses.","ひらふウェルカムセンター。ニセコユナイテッドバスとは別便。");
      if(out)more+=w("酒店 → 比羅夫","Hotel → Hirafu","ホテル → ひらふ")+" · "+pairs(villageOut,key==="hinode"?2:key==="green"?1:0,3)+"<br>";
      if(back)more+=w("比羅夫 → 酒店","Hirafu → Hotel","ひらふ → ホテル")+" · "+pairs(villageBack,0,key==="hinode"?1:key==="green"?2:3);
    }else return "";
    return '<details class="stay-shuttle"'+(key==="yukotan"?" open":"")+'><summary>'+title+' · '+direction+'</summary><p>'+note+'</p>'+more+' '+link(url,w("官方資料","Official info","公式情報"))+'</details>';
  }
  // Separate operator services. Do not mix hotel departures into the airport
  // or Morioka public route, including the last-return alert.
  const book=url=>link(url,w("前往預約","Book with operator","予約サイト"));
  // An operator may give a date without a cutoff time. In that case use a
  // planning reminder at 09:00 the previous day, never an invented deadline.
  function bookingStatus(date,time,now=Date.now()){
    const midnight=Date.parse(date+"T00:00:00+09:00");
    if(!time){
      const days=Math.ceil((midnight-now)/86400000);
      const preferred=midnight-15*3600000;
      // A late import can still remind the traveller before the cutoff date.
      const at=preferred>now ? preferred : Math.ceil((now+5*60000)/60000)*60000;
      return {at,lead:0,enabled:at<midnight,urgent:days<=1,
        text:days<0?w("期限已過","Deadline passed","期限切れ"):
          days===0?w("今日截止，請確認時間","Due today, check time","本日締切・時刻要確認"):
          w("距截止日 "+days+" 日，時間待確認",days+"d to deadline, check time","締切まで"+days+"日・時刻要確認")};
    }
    const at=Date.parse(date+"T"+time+":00+09:00");
    const minutes=Math.ceil((at-now)/60000);
    const lead=[1440,60,5,1].find(m=>minutes>m);
    const days=Math.floor(minutes/1440),hours=Math.floor(minutes%1440/60);
    const remaining=(days?days+w(" 日 ","d ","日 "):"")+(hours?hours+w(" 小時 ","h ","時間 "):"")+
      (minutes%60||!hours&&!days?minutes%60+w(" 分鐘","m","分"):"");
    return {at,lead,enabled:!!lead,urgent:minutes<=1440,
      text:minutes<=0?w("期限已過","Deadline passed","期限切れ"):w("尚餘 ","Time left ","残り ")+remaining.trim()};
  }
  function by(day,days,time="",route=""){
    const date=new Date(Date.parse(day+"T00:00:00Z")-days*86400000).toISOString().slice(0,10);
    const status=bookingStatus(date,time);
    return w("預約期限","Book by","予約期限")+" · "+date+(time?" "+time:"")+" JST"+
      '<span class="booking-clock" data-date="'+date+'" data-time="'+time+'" data-trip-day="'+day+'" data-route="'+route+'">'+
      '<strong>'+status.text+'</strong><button type="button" data-booking-alarm'+(status.enabled?"":" hidden")+'>'+
      w("加入日曆提醒","Calendar reminder","カレンダー通知")+'</button><small></small></span>';
  }
  function updateBooking(el){
    const {date,time}=el.dataset;
    const s=bookingStatus(date,time);
    const title=el.querySelector("strong");
    if(title.textContent!==s.text)title.textContent=s.text;
    const summary=el.closest(".stay-shuttle")?.querySelector("summary");
    if(summary){
      const deadlines=Array.from(summary.parentElement.querySelectorAll(".booking-clock"));
      const next=deadlines.map(x=>x.dataset).sort((a,b)=>
        (a.date+a.time).localeCompare(b.date+b.time)).map(x=>bookingStatus(x.date,x.time));
      const status=next.find(x=>x.enabled) || next.at(-1);
      summary.dataset.due=w("預約","Booking","予約")+" · "+status.text;
    }
    const list=el.closest(".stay-upcoming");
    if(list){
      const dates=Array.from(list.querySelectorAll(".booking-clock"),node=>node.dataset)
        .filter(d=>bookingStatus(d.date,d.time).at>Date.now() || (!d.time && Date.now()<Date.parse(d.date+"T23:59:59+09:00")))
        .map(d=>d.date).sort();
      const hint=list.querySelector("summary span");
      const text=dates.length?w("最近預約期限","Next booking deadline","次の予約期限")+" · "+dates[0]+" JST":"";
      if(hint.textContent!==text)hint.textContent=text;
    }
    el.classList.toggle("due-soon",s.urgent);
    const button=el.querySelector("button");
    button.hidden=!s.enabled;
    const when=new Date(s.at-(s.lead||0)*60000+32400000).toISOString().slice(0,16).replace("T"," ");
    const hint=el.querySelector("small");
    const message=s.enabled?
      w("提醒時間 ","Alert ","通知 ")+when+" JST":"";
    if(!el.dataset.exported && hint.textContent!==message)hint.textContent=message;
    return s;
  }
  // Fold long multilingual iCalendar lines on character boundaries (RFC 5545).
  function foldCalendar(text){
    const encoder=new TextEncoder();
    return text.split("\r\n").map(line=>{
      let bytes=0, result="";
      for(const c of line){
        const size=encoder.encode(c).length;
        if(bytes+size>75){ result+="\r\n "; bytes=1; }
        result+=c;
        bytes+=size;
      }
      return result;
    }).join("\r\n");
  }
  function bookingSummary(root){
    const box=root.querySelector("#trip-alerts");
    if(!box)return;
    const today=new Date(Date.now()+32400000).toISOString().slice(0,10);
    const items=[...root.querySelectorAll("#stay-summary .booking-clock")].map(el=>{
      const {date,time,tripDay,route}=el.dataset;
      const title=el.closest(".stay-shuttle")?.querySelector("summary")?.textContent.trim()||route||w("接駁車","Transfer","送迎");
      const due=Date.parse(date+"T"+(time?time+":00":"23:59:59")+"+09:00");
      return {el,tripDay,title,date,time,due};
    }).filter(x=>x.tripDay>=today).sort((a,b)=>a.due-b.due);
    const urgent=items.filter(x=>x.due<=Date.now()+86400000);
    const visible=urgent.length?urgent:items.slice(0,1);
    const key=JSON.stringify(visible.map(({title,date,time,tripDay,due})=>[title,date,time,tripDay,due<=Date.now(),document.documentElement.lang]));
    if(box.dataset.key===key&&box._first===items[0]?.el)return;
    box.dataset.key=key;
    box._first=items[0]?.el;
    box.replaceChildren();
    for(const {el,title,tripDay,date,time,due} of visible){
      const button=document.createElement("button");
      button.type="button";
      button.className=urgent.length?"urgent":"";
      const label=due<=Date.now()?w("已截止，請核對預約","Closed · check booking","締切済み・予約確認"):w("預約截止","Book by","予約期限");
      const line=document.createElement("strong");
      line.textContent=(urgent.length?"⚠ ":"")+label+" · "+date.slice(5)+(time?" "+time:"")+" JST ›";
      button.append(line,tripDay.slice(5)+" · "+title);
      button.onclick=()=>{
        for(let node=el.parentElement;node&&node!==root;node=node.parentElement)
          if(node.tagName==="DETAILS")node.open=true;
        el.tabIndex=-1;
        el.focus({preventScroll:true});
        el.scrollIntoView({block:"center"});
      };
      box.append(button);
    }
  }
  function installBookingAlerts(root){
    const refresh=()=>{
      if(!document.hidden){root.querySelectorAll(".booking-clock").forEach(updateBooking);bookingSummary(root);}
    };
    // Update only newly rendered clocks, without replacing or reopening cards.
    new MutationObserver(changes=>{
      for(const change of changes)for(const node of change.addedNodes){
        if(node.nodeType!==1)continue;
        if(node.matches(".booking-clock"))updateBooking(node);
        node.querySelectorAll(".booking-clock").forEach(updateBooking);
      }
      if(changes.some(c=>c.target.id==="stay-summary"||c.target.closest?.("#stay-summary")))bookingSummary(root);
    }).observe(root,{childList:true,subtree:true});
    refresh();
    setInterval(refresh,30000);
    document.addEventListener("visibilitychange",refresh);
    root.addEventListener("click",event=>{
      const el=event.target.closest("[data-booking-alarm]")?.closest(".booking-clock");
      if(!el)return;
      const {at,lead,enabled}=updateBooking(el);
      if(!enabled)return;
      const {date,time,tripDay,route}=el.dataset;
      const name=el.closest("details")?.querySelector("summary")?.textContent.trim() ||
        el.closest(".trip-transport")?.dataset.id || "";
      const label=[name,route,tripDay,w("截止 ","Due ","締切 ")+date+(time?" "+time:"")+" JST"].filter(Boolean).join(" · ");
      const id="booking-"+encodeURIComponent(label);
      const ics=busReminders.calendar([{id,kind:"booking",at,lead,label}],
        {booking:time?w("接駁車預約截止","Shuttle booking deadline","送迎予約締切"):w("提醒預約接駁車","Book shuttle","送迎予約リマインダー")});
      const a=document.createElement("a");
      a.href=URL.createObjectURL(new Blob([foldCalendar(ics)],{type:"text/calendar;charset=utf-8"}));
      a.download="shuttle-booking-"+date+".ics";
      a.click();
      setTimeout(()=>URL.revokeObjectURL(a.href),30000);
      el.dataset.exported="1";
      el.querySelector("small").textContent=w("匯入後請核對通知。仍須向營運商預約。","Check alarms after import. Book separately with the operator.","取込後に通知を確認し、別途ご予約ください。");
    });
  }
  // The liner may serve different hotels on the two legs of a moving day.
  // Keep it separate from the default city stop and its reminder times.
  function liner(day,id,a,b){
    const panel=(title,body)=>'<details class="stay-shuttle"><summary>'+title+'</summary>'+body+'</details>';
    const direction=(label,times)=>'<p>'+label+'<br>'+times+'</p>';
    const info=slug=>link("https://www.access-n.jp/winter2026/skibus/detail/"+slug+".html",w("官方班表","Official schedule","公式時刻表"));
    const reserve=(code,label)=>link("https://www.access-n.jp/rsv_e/sel-date.php?k_cd=2026G&amp;f="+code,label);
    const out=w("預約去程","Book outbound","往路予約"),back=w("預約回程","Book return","復路予約");
    const prince=w("札幌王子酒店","Sapporo Prince Hotel","札幌プリンスホテル");
    const furano=id==="furano"&&day>="2027-01-04"&&day<="2027-03-14";
    const kokusai=id==="sapporo_kokusai"&&day>="2026-12-02"&&day<="2027-03-31";
    if((a==="sapporo"||b==="sapporo")&&(furano||kokusai)){
      const destination=furano?w("富良野","Furano","富良野"):w("札幌國際","Sapporo Kokusai","札幌国際");
      const base=w("北之峰纜車","Kitanomine Gondola","北の峰ゴンドラ");
      const newPrince=w("新富良野王子酒店","New Furano Prince Hotel","新富良野プリンスホテル");
      const fares=furano?"¥6,000 / ¥5,000":"¥4,000 / ¥3,000";
      let body='<p>'+w("須預約 · 12 歲起 / 3–11 歲","Book ahead · Ages 12+ / 3–11","要予約 · 12歳以上 / 3～11歳")+' · '+fares+'</p>';
      if(a==="sapporo")body+=direction(prince+" → "+destination,furano?
        "821 · 08:50 → "+base+" 11:20 → "+newPrince+" 11:35":"407 · 08:50 → 10:30")+reserve(furano?"100S":"1008",out)+" ";
      if(b==="sapporo")body+=direction(destination+" → "+prince,furano?
        "822 · "+newPrince+" 16:05 → "+base+" 16:20 → 18:50":
        "408 · 16:00 · "+w("酒店到站時間未公布","Hotel arrival time not listed","ホテル到着時刻の記載なし"))+reserve(furano?"100T":"1009",back)+" ";
      if(furano)body+='<p>'+w("北之峰集合點在纜車站 2 樓停車場。即日來回遇纜車停駛，改在新富良野王子酒店上落。",
        "Meet at Kitanomine Gondola 2F parking. Day trippers use New Furano Prince Hotel if the gondola is suspended.",
        "北の峰ゴンドラ2階駐車場集合。日帰りでゴンドラ運休時は新富良野プリンスホテルで乗降。")+'</p>';
      return panel(prince+" · "+destination,body+info(furano?"sapporo_furano":"sapporo_kokusaiski"));
    }
    if(id==="kiroro"&&(a==="park"||b==="park")&&day>="2026-12-01"&&day<="2027-03-14"){
      const early=day<"2026-12-19";
      const scheduleA=day>="2027-03-01"||[0,2,4,6].includes(new Date(day+"T00:00Z").getUTCDay());
      const title=w("小樽豪景酒店","Grand Park Otaru","グランドパーク小樽");
      const center=w("Kiroro 山麓中心","Kiroro Mountain Center","キロロマウンテンセンター");
      let body="";
      if(a==="park")body+=direction(title+" → "+center,early?"08:25 → 09:20":"07:20 → 08:25 · 08:22 → 09:15 · 09:02 → 09:57");
      if(b==="park")body+=direction(center+" → "+title,early?"15:45 → 17:00":scheduleA?
        "15:30 → 16:55 · 16:10 → 17:25 · 17:20 → 18:35":"15:30 → 16:55 · 16:10 → 17:25");
      return panel(title+" · Kiroro Liner",body+w("酒店正門外集合，預約見下方。","Meet outside the main entrance. Booking below.","正面玄関前集合。予約は下記へ。")+" "+info("otaru_kiroro"));
    }
    return "";
  }
  // Both JR directions use the same 21 loops, hourly to 14:00 then half-hourly.
  function appiTimes(from,to){
    const clock=m=>String(Math.floor(m/60)).padStart(2,"0")+":"+String(m%60).padStart(2,"0");
    return Array.from({length:21},(_,i)=>{
      const base=480+Math.min(i,6)*60+Math.max(0,i-6)*30;
      return clock(base+from)+(to==null?"":" → "+clock(base+to));
    }).join(to==null?" ":" · ");
  }
  function regional(day,id){
    const info=url=>link(url,w("官方資料","Official info","公式情報"));
    const panel=(title,body)=>'<details class="stay-shuttle"><summary>'+title+'</summary>'+body+'</details>';
    if(id==="inawashiro"&&day>="2026-12-18"&&day<="2027-03-22")
      return panel(w("郡山西口 ↔ 豬苗代滑雪場 · 免費預約車","Koriyama West ↔ Inawashiro Ski Resort · Free, booking required","郡山駅西口 ↔ 猪苗代スキー場・無料要予約"),
        "<p>"+w("團體巴士站","Group bus stop","団体バス用停留所")+" 09:00 → ≈10:20<br>"+
        w("磐梯中心屋","Bandai Center House","センターハウスばんだい")+" 17:00 → ≈18:20</p>"+
        w("雪板須入袋，官網預約","Bag skis and boards. Reserve online","板はケースに収納、ウェブ予約")+" · "+by(day,1,"16:00")+" "+info("https://www.inawashiro-ski.com/access/"));
    if(id==="greenpia_onuma"&&day>="2026-12-01"&&day<="2027-03-31")
      return panel(w("大沼公園站 · 住客免費接送","Onuma Koen Station · Free guest pickup","大沼公園駅・宿泊者無料送迎"),
        '<p>'+w("車站開出","Station departures","駅発")+" · 11:20 12:45 14:25 15:50<br>"+
        w("酒店開出","Hotel departures","ホテル発")+" · 10:00 13:20 16:30</p>"+
        w("回程請洽前台。到站接送","Request return at reception. Pickup","帰りはフロントで申込。迎え")+" · "+by(day,1,"18:00")+" "+book("https://www.gp-onuma.com/courtesybus/"));
    if(id==="iwappara"&&day>="2026-12-25"&&day<="2027-03-28")
      return panel(w("岩原 ↔ 上越國際滑雪場站 · 免費","Iwappara ↔ Joetsu Kokusai Ski Station · Free","岩原 ↔ 上越国際スキー場駅・無料"),
        '<p>'+w("雪場開放後運行。越後湯澤站線毋須預約，以下跨場線須預約。",
        "From opening day. Reserve this inter-resort bus only. No booking for the Echigo-Yuzawa shuttle.",
        "オープン日から。岩原・上国間は要予約。越後湯沢駅線は予約不要。")+'</p>'+
        '<p>RC2 → RC1 → JR<br>09:45 → 09:47 → 10:30<br>16:10 → 16:14 → 16:44</p>'+
        '<p>JR → RC1 → RC2<br>09:10 → 09:40 → 09:44<br>15:30 → 16:00 → 16:05</p>'+
        w("RC1 山腳 · RC2 山腰","RC1 Base · RC2 Mid-mountain","RC1 山麓・RC2 中腹")+"<br>"+
        by(day,1,"17:00")+" "+phone("025-782-1030")+" "+info("https://iwa-ppara.com/access/"));
    if(id==="rusutsu" && day>="2026-11-28" && day<="2027-03-31"){
      const hotels=[["Rusutsu Resort Hotel & Convention","09:45","17:00"],
        ["The Westin Rusutsu","09:55","16:50"],["The Vale Rusutsu","10:05","16:40"]];
      return panel(w("札幌","Sapporo","札幌")+" ↔ Rusutsu Express · ¥3,000",
        '<p>'+w("札幌加森大樓③附近 08:00 開出，回程 18:45 抵達札幌。","Near Sapporo Kamori Building 3. Depart 08:00, arrive back 18:45.","札幌・加森ビル③周辺 08:00 発、復路 18:45 着。")+'</p>'+
        hotels.map(([name,a,b])=>'<p><b>'+name+'</b><br>'+w("抵達","Arrive","着")+' '+a+' · '+w("回程開出","Return departs","復路発")+' '+b+'</p>').join("")+
        '<p>'+w("單程每座 ¥3,000，網上預付。滿 4 歲須訂座，3 歲或以下不佔座免費。K-Winter Pass 持有人免費。須預約。",
          "Prepay online. ¥3,000 per seat each way. Ages 4+ need a seat. Free with K-Winter Pass or for children under 4 on a lap. Reservation required.",
          "要予約・事前決済。片道1席 ¥3,000。4歳以上は座席必須。3歳以下の膝上乗車とK-ウィンターパス所持者は無料。")+'</p>'+
        by(day,1,"15:00")+'<br>'+book("https://cs.kamori-ticket.com/tabs/home")+' '+info("https://rusutsu.com/access-shuttle-bus-sapporo/"));
    }
    if(id==="kiroro" && day>="2026-12-01" && day<="2027-03-14"){
      const base="https://www.access-n.jp/rsv_e/sel-date.php?k_cd=2026G&amp;f=";
      return panel("Kiroro Liner · "+w("小樽來回預約","Otaru reservations","小樽線予約"),
        '<p>'+w("每位 13 歲起 ¥2,200，3–12 歲 ¥1,600，未滿 3 歲不佔座免費。",
          "Per person, ages 13+ ¥2,200, ages 3–12 ¥1,600. Under 3 free without a seat.",
          "1名13歳以上 ¥2,200、3～12歳 ¥1,600、3歳未満は座席なしで無料。")+'</p>'+
        by(day,1,"18:00")+'<br>'+link(base+"1010",w("小樽 → 雪場","Otaru → Kiroro","小樽 → キロロ"))+' '+
        link(base+"1011",w("雪場 → 小樽","Kiroro → Otaru","キロロ → 小樽"))+'<br>'+
        link("https://www.kiroro.co.jp/access-winter/",w("Club Med 住客交通","Club Med guest access","クラブメッド宿泊者の交通案内")));
    }
    if(id==="appi" && day>="2026-12-05" && day<="2027-03-31"){
      return panel(w("安比高原站 · 酒店區接駁","Appi Kogen Station · Hotel loop","安比高原駅・エリアシャトル"),
        '<p>'+w("JR 安比高原站開出","JR Appi Kogen departures","JR安比高原駅発")+'<br>'+appiTimes(27)+'</p>'+
        '<p>'+w("經 ANA Crowne Plaza、Appi Plaza 前往 ANA Holiday Inn Hills。","Via ANA Crowne Plaza and Appi Plaza to ANA Holiday Inn Hills.","ANAクラウンプラザ・安比プラザ経由、ホリデイインヒルズ行き。")+'</p>'+
        '<p>'+w("往車站 · ANA Holiday Inn Hills 開出","To station · ANA Holiday Inn Hills departures","駅行き・ホリデイインヒルズ発")+'<br>'+appiTimes(0)+'</p>'+
        '<p>'+w("往車站 · ANA Crowne Plaza 開出","To station · ANA Crowne Plaza departures","駅行き・ANAクラウンプラザ発")+'<br>'+appiTimes(11)+'</p>'+
        info("https://www.appi.co.jp/access-winter/"));
    }
    if(id==="tomamu" && day>="2026-12-01" && day<="2027-03-31")
      return panel(w("JR Tomamu 站接送","JR Tomamu Station pickup","JRトマム駅送迎"),
        '<p>'+w("如站前未有接駁車，可用 2 號月台專用電話聯絡酒店。","If no shuttle is waiting outside, call using the dedicated phone on platform 2.","駅前に送迎バスがいない場合は2番ホームの専用電話でお呼び出しください。")+'</p>'+info("https://www.snowtomamu.jp/winter/access/"));
    return "";
  }
  // Station transfers and ski cards share the same operator facts. The
  // Amihari timetable has no scheduled arrival times or fixed boarding bay.
  function amihari(day){
    if(day<"2026-12-01"||day>"2027-03-31")return;
    return {
      title:w("盛岡站西口 ↔ 休暇村岩手網張溫泉","Morioka West ↔ Kyukamura Iwate Amihari Onsen","盛岡駅西口 ↔ 休暇村岩手網張温泉"),
      out:"09:30 11:30 14:45 16:45",back:"08:30 10:30 13:45 15:45",
      note:w("免費，住客及滑雪季雪場使用者須預約。西口 27 號附近停車位不固定，認明「休暇村岩手網張温泉」車身，向司機報名。",
        "Free with reservation for guests and, in ski season, skiers. Look near West Exit bay 27 for 休暇村岩手網張温泉. The bay varies. Give the driver your name.",
        "無料・要予約。宿泊者とスキーシーズンのスキー場利用者対象。西口27番付近の空き区画で「休暇村岩手網張温泉」の車を探し、運転手にお名前をお伝えください。"),
      url:"https://www.qkamura.or.jp/iwate/access/",
      contact:phone("019-693-2211")+" · "+by(day,1,"17:00")+'<br><a href="mailto:yoyaku_iwate@qkamura.or.jp">yoyaku_iwate@qkamura.or.jp</a> · '+by(day,2)
    };
  }
  function minakami(day){
    if(day<"2026-12-18"||day>"2027-04-04"||["2027-01-13","2027-01-18","2027-01-21","2027-01-28"].includes(day))return;
    const peak=[0,6].includes(new Date(day+"T00:00Z").getUTCDay())||
      (day>="2026-12-30"&&day<="2027-01-03")||["2027-01-11","2027-02-11","2027-02-23","2027-03-22"].includes(day);
    return {
      out:"08100920 11351245 15001610",back:"10001110 13401450 17001810",
      fare:w("網上預購單程（13 歲起 / 1–12 歲）","Online advance fare each way (13+ / ages 1–12)","片道WEB事前購入（13歳以上 / 1～12歳）")+
        (peak?" ¥1,200 / ¥600":" ¥1,000 / ¥500"),
      reserve:by(day,1,"17:00")+" "+book("https://secure.j-bus.co.jp/hon/Route/Highway?gpcd=100017&amp;rocd=0001")
    };
  }
  function booking(day,id,publicDay){
    const within=(start,end)=>start<=day&&day<=end;
    if(id==="amihari_onsen")return amihari(day)?.contact||"";
    if(id==="minakami_kogen")return minakami(day)?.reserve||"";
    if(id==="iwate_kogen"&&within("2026-12-26","2027-03-28"))return by(day,2)+" "+phone("019-693-4000");
    if(id==="muica"&&within("2026-12-24","2027-03-28")&&!publicDay)return by(day,1)+" "+phone("025-773-3311");
    if(id==="iwaki"&&within("2026-12-01","2027-03-31"))return "Aomori Spring Liner · "+phone("03-5627-7878");
    if(id==="meiho"&&within("2026-12-19","2027-03-31"))return by(day,2,"15:00")+" "+book("https://rental.meihoski.co.jp/bus/");
    if(id==="fujiten"&&within("2026-12-25","2027-02-28"))return by(day,0,"08:30")+" "+book("https://fujikanko-travel.rezio.shop/ja-JP/product/FK42401");
    if(id==="okuibuki"&&within("2026-12-24","2027-03-31"))return book("https://www.okuibuki.co.jp/web_reserve/#reserve_bus");
    return "";
  }
  function render(day,id,{from,to},publicDay){
    const a=identify(from),b=identify(to);
    const cards=a===b?hotel(a,id,day,true,true,from):hotel(a,id,day,true,false,from)+hotel(b,id,day,false,true,to);
    const action=booking(day,id,publicDay);

    return cards+liner(day,id,a,b)+regional(day,id)+(action?'<div class="shuttle-booking">'+action+'</div>':"");
  }
  // Niseko Village winter PDF, direct Hirafu runs only. Columns are in travel order.
  // Hilton → Green Leaf → Hinode → Hirafu; reverse on return.
  const villageOut = [
    "11:50 11:58 12:01 12:13","13:10 13:18 13:21 13:33","14:10 14:18 14:21 14:33",
    "15:30 15:38 15:41 15:53","16:00 16:08 16:11 16:23","16:30 16:38 16:41 16:52",
    "17:00 17:08 17:11 17:23","17:30 17:38 17:41 17:53","18:10 18:18 18:21 18:33",
    "18:40 18:48 18:51 19:03","19:10 19:18 19:21 19:33","20:00 20:08 20:11 20:23",
    "20:20 20:28 20:31 20:43","20:30 20:38 20:41 20:53","21:30 21:38 21:41 21:53",
    "22:00 22:08 22:11 22:23","22:30 22:38 22:41 22:53","23:30 23:38 23:41 23:53"
  ];
  const villageBack = [
    "11:40 11:52 11:55 12:03","13:00 13:12 13:15 13:23","14:25 14:37 14:40 14:48",
    "15:50 16:02 16:05 16:13","16:00 16:12 16:15 16:23","16:40 16:52 16:55 17:03",
    "17:10 17:22 17:25 17:33","17:40 17:52 17:55 18:03","18:10 18:22 18:25 18:33",
    "18:40 18:52 18:55 19:03","19:10 19:22 19:25 19:33","19:40 19:52 19:55 20:03",
    "19:50 20:02 20:05 20:13","20:30 20:42 20:45 20:53","21:00 21:12 21:15 21:23",
    "21:35 21:47 21:50 21:58","22:00 22:12 22:15 22:23","22:30 22:42 22:45 22:53",
    "23:00 23:12 23:15 23:23","00:00 00:12 00:15 00:23"
  ];
  function pairs(rows,start,end){
    return rows.map(row=>{
      const t=row.split(" ");
      return (t[0]==="00:00"?w("翌日","Next day","翌日")+" ":"")+t[start]+" → "+t[end];
    }).join(" · ");
  }

  // Station transfers are separate from resort trips. No generated stop pins,
  // reservations or reminders. Only display a leg on the relevant stay boundary.
  // OSM platform local_ref, not a GTFS stop ID. Never use bay 27 as a fallback.
  const moriokaBays={
    26:{pin:[39.701627,141.1348723],node:14188768690},
    28:{pin:[39.701923,141.1346577],node:14188768687},
    29:{pin:[39.7020491,141.1344205],node:14188768688}
  };
  const oakName=/^((ホテル)?オークフォレスト(白馬)?|(hotel)?oakforest(hakuba)?)$/;
  const wakamatsuya=/^((和歌(\(うた\))?の宿)?わかまつや|(zao)?wakamatsuya(zao)?)$/;
  // Keep safety notes visible even between arrival and checkout or without a ski day.
  function stayAdvice(day,stay){
    if(!stay?.confirmed||day<stay.start||day>stay.end||day<"2026-11-28"||day>"2027-04-16")return "";
    const name=String(stay.name||"").normalize("NFKC").toLowerCase().replace(/[\s・.\-]/g,"");
    const notice=(url,message)=>'<p class="bus-info">'+link(url,message)+'</p>';
    if(/^(志賀パレスホテル|shigapalacehotel)$/.test(name))
      return notice("https://shigapalace.co.jp/faq/",w(
        "橫手山・澀峠雪場有免費接駁，班次、回程同預約請問前台。",
        "Free shuttle to Yokoteyama & Shibutoge. Ask reception about times, return and booking.",
        "横手山・渋峠スキー場へ無料送迎あり。時刻・帰り・予約はフロントへ。"));
    if(/^(アドレス野沢|addressnozawa)$/.test(name))
      return notice("https://nozawahospitality.com/accommodations/address-nozawa",w(
        "酒店估計步行時間（分鐘）｜中央巴士總站 2、遊路 5、長坂纜車 9、日影纜車 10。冬季路況請先確認。",
        "Hotel walking estimates in minutes · Chuo terminal 2, Yu Road 5, Nagasaka gondola 9, Hikage gondola 10. Check winter conditions.",
        "宿の徒歩目安（分）・中央ターミナル2、遊ロード5、長坂ゴンドラ9、日影ゴンドラ10。冬の通行状況は要確認。"));
    if(oakName.test(name))return notice("https://www.oak-forest.jp/",w(
      "Oak Forest 往跳台及八方尾根嘅後方小路冬季封閉。請向酒店確認替代路線。",
      "Oak Forest’s shortcut to the ski jumping stadium and Happo-One is closed in winter. Ask the hotel for an alternative.",
      "オークフォレストからジャンプ競技場・八方尾根への裏道は冬季通行不能。迂回路はホテルにご確認ください。"));
    if(/^(深山荘高見屋|miyamasotakamiya)$/.test(name))return notice("https://www.miyamaso-takamiya.com/access/",w(
      "深山莊高見屋門前約 20 級石梯，車輛不能直達正門。帶雪板或大件行李請先聯絡旅館。",
      "Miyamaso Takamiya has about 20 stone steps and no vehicle access to the door. Call ahead about skis or luggage.",
      "深山荘高見屋の玄関まで石段約20段。車は玄関まで入れません。スキー板や大きな荷物は事前に宿へご相談ください。"));
    if(wakamatsuya.test(name))return '<details class="stay-shuttle"><summary>Wakamatsuya · '+
      w("免費雪場接送","Free ski shuttle","スキー場無料送迎")+'</summary><p>'+
      w("可安排前往藏王 Sky Cable 或藏王 Ropeway。出發時間、回程及集合點請先向旅館確認。",
        "On request to Zao Sky Cable or Zao Ropeway. Ask the hotel about departure, pickup and return.",
        "蔵王スカイケーブル・蔵王ロープウェイへ随時送迎。時間・乗り場・帰りは宿にご確認ください。")+
      " "+phone("023-694-9525")+"</p>"+link("https://www.wakamatuya.co.jp/access/img/sec03_img_04.png",w("接送圖","Shuttle diagram","送迎図"))+"</details>";
    return "";
  }
  // Operator timetable, winter 2026/27. The final day is hotel departures only.
  const sahoroRail={
    url:"https://sahoro-resort.com/access/sougei_bus",
    inbound:"09200935 10151030 11251138 13051320 14001415 16001615 18101825 19451958 20502103 21552210",
    outbound:"06500705 08000815 08550910 09400955 11051120 12501305 13351350 15101525 17501805"
  };
  // [service, first departure, intermediate stop, final arrival] in route order.
  const sahoroExpress={
    url:"https://sahoro-resort.com/access/bus_chitose",bookDays:10,
    inbound:{start:"2026-12-05",end:"2027-03-30",meet:30,minGap:45,
      runs:[["SAH03","12:00","12:15","14:55"],["SAH07","16:00","16:15","18:55"]]},
    outbound:{start:"2026-12-06",end:"2027-03-31",meet:10,minGap:50,
      runs:[["SAH06","08:20","10:40","10:50"],["SAH10","12:30","14:50","15:00"]]}
  };
  function sahoroAccess(day,arriving,card){
    const hotel=w("佐幌度假村酒店","Sahoro Resort Hotel","サホロリゾートホテル");
    const title=stop=>arriving?stop+" → "+hotel:hotel+" → "+stop;
    const contact=phone("0156-64-5151");
    let html="";
    const line=arriving?sahoroExpress.inbound:sahoroExpress.outbound;
    if(day>=line.start&&day<=line.end){
      const times=line.runs;
      const columns=arriving?w("國內線發 → 國際線發 → 酒店到","Domestic → International → Hotel","国内線発 → 国際線発 → ホテル着"):
        w("酒店發 → 國際線到 → 國內線到","Hotel → International → Domestic","ホテル発 → 国際線着 → 国内線着");
      const meet=arriving?w("提前 30 分鐘到機場 Club Med 櫃位報到。航班抵達至巴士開出至少相隔 45 分鐘。",
        "Check in at the airport Club Med desk 30 min early. Allow at least 45 min after landing.",
        "空港のクラブメッドカウンターに30分前集合。飛行機到着から45分以上必要。"):
        w("提前 10 分鐘到酒店前台集合。巴士到達機場至航班起飛至少相隔 50 分鐘，另請核對航空公司要求。",
          "Meet at reception 10 min early. Allow at least 50 min before departure and check airline deadlines.",
          "10分前にフロント集合。航空便出発まで50分以上必要。航空会社の締切も確認。");
      html+=card(title(w("新千歲機場","New Chitose Airport","新千歳空港")),sahoroExpress.url,
        w("單程每座 成人 ¥11,300，11 歲或以下 ¥9,100","One way per seat ¥11,300 adult, ¥9,100 age 11 and under","片道1席 大人 ¥11,300、11歳以下 ¥9,100"),
        '<p>'+columns+'</p>'+times.map(([code,...row])=>'<div><b>'+code+'</b> '+row.join(" → ")+'</div>').join("")+
        '<p>'+meet+'</p>'+by(day,sahoroExpress.bookDays,"",arriving?"CTS → Sahoro":"Sahoro → CTS")+contact+" ",
        w("機場直達 · 提前 10 日","Airport express · 10 days ahead","空港直行・10日前まで"));
    }
    if(day>="2026-12-01" && day<=(arriving?"2027-03-31":"2027-04-01")){
      const rides=(arriving?sahoroRail.inbound:sahoroRail.outbound).split(" ").map(s=>
        '<div>'+s.slice(0,2)+':'+s.slice(2,4)+' → '+s.slice(4,6)+':'+s.slice(6)+'</div>').join("");
      html+=card(title(w("JR 新得站","JR Shintoku","JR新得駅")),sahoroRail.url,
        w("住客免費，無預約班次停駛。","Free for guests. No service without bookings.","宿泊者無料・予約のない便は運休。"),
        '<p>'+ (arriving?w("新得站前迴旋處上車","Board at the station rotary","駅前ロータリー発"):
          w("酒店正門上車。15:10 班次由雪場 15:05 開出。","Board at the main entrance. The 15:10 starts at the ski area at 15:05.","ホテル正面玄関前。15:10便はスキー場15:05発。"))+
        '</p><div class="hotel-runs">'+rides+'</div>'+by(day,1,"17:00",arriving?"JR → Sahoro":"Sahoro → JR")+contact+" ",
        w("住客接駁","Guest shuttle","宿泊者送迎"));
    }
    return html;
  }
  function transfer(day,stay){
    if(!stay?.confirmed || !Array.isArray(stay.pin) || stay.pin.length!==2 || !stay.pin.every(Number.isFinite))return "";
    const arriving=day===stay.start, leaving=day===stay.end;
    if(!(arriving||leaving)||day<"2026-11-28"||day>"2027-04-16")return "";
    const name=String(stay.name||"").normalize("NFKC").toLowerCase().replace(/[\s・.\-]/g,"");
    const within=(a,b)=>day>=a&&day<=b;
    const free=w("免費","Free","無料");
    const ask=w("車費請向酒店確認","Confirm fare with hotel","料金はホテルに確認");
    const advance=w("須預約","Book ahead","要予約");
    const noBook=w("毋須預約","No booking","予約不要");
    const verify=w("出發前確認當日安排","Confirm service before travel","運行日は要確認");
    const hotel=/^([蔵藏]王[国國]際(飯店|酒店|ホテル)|zaokokusaihotel)$/.test(name)?w("藏王溫泉","Zao Onsen","蔵王温泉"):w("酒店","Hotel","ホテル");
    const service=(station,inbound,outbound,stop=hotel)=>'<p>'+(arriving?station+" → "+stop:stop+" → "+station)+'<br>'+(arriving?inbound:outbound)+'</p>';
    const bayMap=n=>arriving ? '<p>'+link("https://www.google.com/maps/search/?api=1&query="+moriokaBays[n].pin.join(","),
      n===29 ? w("後備 29 號地圖（只限通知改站時）","Bay 29 map (only if advised)","予備の29番地図（変更案内時のみ）") :
      w("查看 "+n+" 號站","Map · bay "+n,n+"番の地図"))+" · "+
      link("https://www.openstreetmap.org/node/"+moriokaBays[n].node,"© OpenStreetMap")+"</p>" : "";
    const publicBus=w("公共巴士","Public bus","路線バス");
    function card(title,url,terms,body,kind=w("住宿交通","Hotel access","宿泊先への交通")){
      return '<details class="stay-shuttle"><summary>'+title+' · '+kind+'</summary>'+
        '<p>'+day+' JST · '+terms+'</p>'+body+link(url,w("官方資料","Official info","公式情報"))+'</details>';
    }
    // Batch 31. Only named hotels with an identified boarding point get a timetable.
    const guests=w("住客限定","Guests only","宿泊者限定");
    const dep=w("只有開車時間","Departures only","出発時刻のみ");
    const kutchan=w("俱知安站","Kutchan Station","倶知安駅");
    const property=identify(stay);
    if(property==="sahoro")return sahoroAccess(day,arriving,card);
    if(property==="route")return card("Route-Inn Morioka",sources.route,
      w("JR 盛岡站南出口步行約 1 分鐘。巴士西口站牌需另預時間。","About 1 min on foot from JR Morioka South Exit. Allow extra time for West Exit bus stops.","JR盛岡駅南出口から徒歩約1分。西口のバス乗り場へは余裕を。"),"",w("步行","Walk","徒歩"));
    if(property==="forest")return card("LiVEMAX Hachimantai Forest","https://www.livemax-resort.com/iwate/hachimantai-forest/access/",
      arriving?w("盛岡站乘巴士至八幡平溫泉鄉約 90 分鐘，再步行約 9 分鐘。","About 90 min by bus from Morioka Station to Hachimantai Onsenkyo, then a 9 min walk.","盛岡駅から八幡平温泉郷までバス約90分、徒歩約9分。"):
      w("回程請向酒店確認八幡平溫泉鄉上車位置及班次。","Confirm the Hachimantai Onsenkyo return stop and timetable with the hotel.","復路の八幡平温泉郷の乗り場と時刻はホテルに確認。"),
      "<p>"+w("冬季步行路況未核實","Winter foot access unverified","冬の歩行状況は要確認")+"</p>"+phone("0195-71-1100")+" ",publicBus);
    if(property==="nozo"&&nozoSeason(day))return nozo(leaving,arriving,true);
    if(/^(jrタワーホテル日航札幌|jrtowerhotelnikko(sapporo)?)$/.test(name))
      return card("JR Tower Hotel Nikko Sapporo","https://www.jrhotels.co.jp/tower/access/",
        w("JR 札幌站步行指引 · 點按各步驟看照片","JR Sapporo walk · tap each step for photos","JR札幌駅から徒歩・各手順で写真を表示"),towerWalk(arriving));
    if(property==="muwa"){
      const pickup=w("抵達前至少 24 小時向酒店預約，名額有限，車程約 15 分鐘。",
        "Book with Guest Service at least 24 hours before arrival. Limited seats, about 15 min.",
        "到着の24時間前までに要予約。定員あり、約15分。");
      return card("MUWA Niseko","https://www.muwaniseko.com/about-us/access",free+" · "+guests,
        service("JR "+kutchan,pickup,w("請向酒店確認送站時間及預約期限。","Confirm drop-off time and booking deadline with Guest Service.","駅への送りの時間と予約期限はホテルへご確認ください。"))+
        phone("0136-23-0955")+' · <a href="mailto:contact_niseko@muwa.com">contact_niseko@muwa.com</a><br>');
    }
    if(property==="yukotan"){
      const station=w("JR 雫石站北口","JR Shizukuishi North Exit","JR雫石駅北口");
      return card(w("ゆこたんの森","Yukotan no Mori","ゆこたんの森"),sources.yukotan,guests+" · "+advance,
        service(arriving?station:w("JR 雫石站","JR Shizukuishi","JR雫石駅"),
          free+" · "+w("約 20 分鐘","About 20 min","約20分"),
          w("請向酒店確認送站安排、費用及下車位置。","Confirm return availability, fare and drop-off with the hotel.","駅への送りの可否・料金・降車場所は宿にご確認ください。"))+
        "<p>"+yukotanPhone()+"</p>"+link("https://www.yu-kotan.jp/access/img/access_root01.gif",w("官方交通圖","Official access diagram","公式アクセス図"))+" ",
        arriving?free+" · "+advance:w("送站查詢","Return enquiry","送りの確認"));
    }
    if((property==="green"||property==="hilton")&&within("2026-12-01","2027-03-31")){
      const green=property==="green";
      // JR columns in NV-Shuttle-Winter-26-27.pdf, separate from Hirafu services.
      const toHotel=["09:30 10:05 10:13","11:20 11:55 12:03","12:40 13:15 13:23","14:05 14:40 14:48",
        "15:30 16:05 16:13","19:30 20:05 20:13","21:15 21:50 21:58"];
      const toStation=["08:30 08:38 09:10","10:30 10:38 11:10","11:50 11:58 12:33","13:10 13:18 13:53",
        "14:10 14:18 14:53","18:20 18:28 19:00","20:20 20:28 21:03"];
      return card(green?"Green Leaf":"Hilton",sources.village,verify,
        service(kutchan,pairs(toHotel,0,green?1:2),pairs(toStation,green?1:0,2))+
        (leaving?service("JR Niseko","",green?"06:08 → 06:20":"06:00 → 06:20"):""));
    }
    const walk=w("步行指引","On foot","徒歩案内");
    const snow=w("積雪時請預留時間，未確認除雪情況。","Allow extra time in snow. Snow clearance unconfirmed.","積雪時は余裕を持ってください。除雪状況は未確認です。");
    if(/^(ホテルメトロポリタン盛岡(ニューウイング|ニューウィング|newwing)|(hotel)?metropolitan(morioka)?newwing|盛岡大都會酒店新翼)$/.test(name))
      return card("Hotel Metropolitan Morioka NEW WING","https://morioka.metropolitan.jp/access/",snow,
        "<p>"+w("盛岡站步行約 3 分鐘，需過馬路。FESAN 專用通道只通往本館。",
          "About 3 min on foot from Morioka Station. Cross the road to NEW WING. The FESAN passage serves the main building only.",
          "盛岡駅から徒歩約3分。道路を渡ってニューウイングへ。フェザンの専用通路は本館用です。")+"</p>"+
        link("https://morioka.metropolitan.jp/common/img/access/map1.jpg",w("新翼位置","NEW WING map","ニューウイングの地図"))+" ",walk);
    if(/^(ホテルメトロポリタン盛岡(本館)?|hotelmetropolitanmorioka(mainbuilding)?|盛岡大都會酒店)$/.test(name)){
      const base="https://morioka.metropolitan.jp/";
      const jst=new Date(Date.now()+9*3600000).toISOString();
      const time=jst.slice(11,16);
      const outside=jst.startsWith(day)&& (time<"07:00"||time>="22:40");
      const hint=outside?"<p>"+time+" JST · "+w("現時兩條通道已過開放時段，請向酒店查詢其他入口。","Both passages are outside listed hours. Ask the hotel for another entrance.","両通路の利用時間外です。別の入口はホテルにご確認ください。")+"</p>":"";
      return card("Hotel Metropolitan Morioka",base+"access/",
        w("只適用本館，NEW WING 在街對面。","Main building only. NEW WING is across the street.","本館のみ。NEW WINGは道路の向かいです。"),
        service(w("盛岡站 2 樓北改札口","Morioka Station 2F North Gate","盛岡駅2階北改札口"),
          w("落到 1 樓，經 FESAN 前往本館。","Descend to 1F and follow FESAN to the hotel.","1階へ降り、フェザン経由で本館へ。"),
          w("經 FESAN 1 樓，再上 2 樓。","Through FESAN 1F, then up to 2F.","フェザン1階経由で2階へ。"))+
        w("藍線","Blue","青")+" 07:00–22:40 · "+w("紅線","Red","赤")+" 10:00–20:30 JST<br>"+hint+
        link(base+"common/img/access/map2.gif",w("室內路線圖","Indoor map","館内経路図"))+" "+
        link(base+"common/img/access/map1.jpg",w("本館位置","Main building map","本館の位置"))+"<br>",walk);
    }
    const walkingHotels=[
      [/^(リッチモンドホテル盛岡駅前|richmondhotelmorioka(ekimae)?)$/,"Richmond Hotel Morioka","https://richmondhotel.jp/morioka/access/",
        w("盛岡站北口，迴旋處對面，約 3 分鐘","Morioka North Exit, across the rotary, about 3 min","盛岡駅北口・ロータリー向かい、約3分")],
      [/^((天然温泉さんさの湯)?ドーミーイン盛岡|dormyinnmorioka(\(naturalhotspringsansanoyu\))?)$/,"Dormy Inn Morioka","https://dormy-hotels.com/dormyinn/hotels/morioka/access/",
        w("盛岡站南口，約 12 分鐘","Morioka South Exit, about 12 min","盛岡駅南口、約12分")],
      [/^(コンフォートホテル北上|comforthotelkitakami)$/,"Comfort Hotel Kitakami","https://www.choice-hotels.jp/hotel/kitakami/access/",
        w("北上站旁","Beside Kitakami Station","北上駅すぐ")]
    ];
    for(const [match,title,url,station] of walkingHotels)
      if(match.test(name))return card(title,url,snow,service(station,walk,walk),walk);
    if(/^(ホテル紫苑|盛岡つなぎ温泉ホテル紫苑|hotelshion(tsunagi(onsen)?)?|紫苑酒店|愛真館|aishinkan)$/.test(name)){
      const ai=/^(愛真館|aishinkan)$/.test(name);
      const station=w("盛岡西口 2 樓 28 號（或改 29 號）","Morioka West 2F bay 28 (may change to 29)","盛岡駅西口2階28番（29番の場合あり）");
      return card(ai?"Aishinkan":"Hotel Shion",ai?"https://www.aishinkan.co.jp/access/":"https://www.hotel-shion.com/access/",
        guests+" · "+w("單程中學生起 ¥500、小學生 ¥250、學前免費","One way ¥500, elementary ¥250, preschool free","片道 中学生以上 ¥500、小学生 ¥250、未就学児無料")+
        "<br>"+by(day,3,"17:00")+" "+phone(ai?"019-689-2111":"019-689-2288")+
        (ai?"<br>"+w("額滿即止，當日於前台付款。","Subject to capacity. Pay at reception on the day.","満席の場合は乗車不可。当日フロントで精算。"):""),
        service(station,ai?"15:00 → 15:30":"15:00 → 15:25",ai?"09:45 → 10:15":"09:50 → 10:15")+bayMap(28)+bayMap(29)+
        (!ai&&arriving?"<p>"+publicBus+" · "+link("https://www.hotel-shion.com/img/access/access04.png",
          w("盛岡東口 10 號 → 繫溫泉約 30 分鐘，再步行約 10 分鐘","Morioka East bay 10 → Tsunagi Onsen about 30 min, then walk about 10 min","盛岡駅東口10番 → つなぎ温泉約30分、徒歩約10分"))+"<br>"+snow+"</p>":""));
    }
    const building=appiBuilding(name);
    const crown=building==="crown", hills=building==="hills", onsen=building==="onsen";
    if(building==="unspecified")
      return card("ANA Holiday Inn Appi","https://www.appi.co.jp/access-winter/",verify,
        w("請先確認入住 Hills 或溫泉館，兩館車站不同。","Confirm Hills or Onsen before travelling. The stops differ.","ヒルズと温泉では停留所が異なります。宿泊棟をご確認ください。"));
    if(crown||hills||onsen){
      const title=crown?"ANA Crowne Plaza Appi":hills?"ANA Holiday Inn Hills":"ANA Holiday Inn Onsen";
      const url="https://www.appi.co.jp/access-winter/";
      let body="";
      if((crown||hills) && within("2026-12-05",hills?"2027-03-31":"2027-04-04")){
        if(hills)body+="<p>"+w("預約專車只到 Crowne Plaza。先確認入住資格，另乘區內車，並非直達 Hills。",
          "Charters serve Crowne Plaza only. Confirm eligibility and transfer separately for Hills.",
          "貸切便はクラウンプラザ発着。宿泊条件を確認し、ヒルズへは乗換。")+"</p>"+
          service("Crowne Plaza",appiTimes(43,56),appiTimes(0,11)+" · 21:56 → 22:00",title);
        body+=service(arriving?w("盛岡西口 26 號","Morioka West bay 26","盛岡駅西口26番"):w("盛岡西口","Morioka West","盛岡駅西口"),
          "12:00 → 13:15 · 15:15 → 16:30 · 18:30 → 19:45","09:00 → 10:15 · 13:30 → 14:45 · 16:45 → 18:00","Crowne Plaza")+
          bayMap(26)+guests+" · 13+ ¥2,200 / 4–12 ¥1,100 / 0–3 ¥0<br>"+by(day,1,"23:59","Morioka")+" · "+
          w("提前 10 分鐘集合","Meet 10 minutes before departure","出発10分前集合")+" "+book("https://www.tablecheck.com/shops/appihotel-shuttlebus/reserve");
        body+=service(w("花卷機場預約專車","Hanamaki Airport charter","花巻空港貸切便"),
          "13:45 → 15:15 · 16:30 → 18:00 · 18:45 → 20:15","11:30 → 13:00 · 13:30 → 15:00 · 15:45 → 17:15","Crowne Plaza")+
          guests+" · 13+ ¥3,500 / 4–12 ¥1,750 / 0–3 ¥0<br>"+by(day,4,"","Hanamaki") + " "+book("https://www.tablecheck.com/shops/appihotel-shuttlebus/reserve");
      }
      if(!onsen && within("2026-12-05","2027-03-31")){
        body+=service(w("JR 安比高原站","JR Appi Kogen","JR安比高原駅"),
          appiTimes(27,crown?43:56),appiTimes(crown?11:0,27));
      }
      if(within("2026-12-19","2027-03-22")){
        body+=service(w("花卷機場","Hanamaki Airport","花巻空港"),"09:30 → "+(crown?"10:50":hills?"10:57":"11:05"),
          (crown?"16:00":hills?"15:47":"15:45")+" → 17:20")+noBook+" · ¥3,000 / "+w("小學生","Elementary","小学生")+" ¥1,500";
      }
      if(within("2026-12-05","2027-03-31")){
        body+="<p>"+(onsen?w("區內循環巴士停白樺之湯，未列溫泉館正門。請向酒店確認上車點。",
          "The loop lists Shirakaba-no-Yu. Confirm the stop with the hotel before leaving the Onsen building.",
          "エリアシャトルの停留所は白樺の湯です。温泉館玄関からの乗車はホテルにご確認ください。"):
          w("Crowne Plaza 站設於 Tower 館入口前。","The Crowne Plaza stop is in front of the Tower entrance.","クラウンプラザの乗り場はタワー館玄関前です。"))+" "+
          link("https://www.appi.co.jp/wp-content/uploads/2026/12/26-27冬エリアシャトルバス-1205-0328.pdf",w("循環巴士班表","Loop timetable","エリア時刻表"))+"</p>";
      }
      if(within("2026-12-18","2027-03-22")){
        body+="<p>"+publicBus+" · "+w("盛岡西口 26 號，毋須預約。單程 ¥1,650，兒童 ¥830。部分星期五晚班另計，請核對當日班表。",
          "Morioka West bay 26. No booking. One way ¥1,650, child ¥830. Check dates and special Friday evening fares.",
          "盛岡駅西口26番・予約不要。片道1,650円、こども830円。金曜夜の特別便は別料金。運行日をご確認ください。")+"</p>";
      }
      return body?card(title,url,verify,body):"";
    }
    if(/^(定山[渓溪]ビューホテル|jozankeiviewhotel|定山溪景觀酒店)$/.test(name))
      return card("Jozankei View Hotel","https://www.jozankeiview.com/access/",guests+" · "+free+" · "+
        w("請提前致電，額滿即止","Call ahead, subject to availability","要電話予約・満席次第締切")+" 09:00–19:00 JST "+phone("011-598-3339"),
        service(w("札幌站北口","Sapporo North","札幌駅北口"),w("13:45 集合","Meet 13:45","13:45 集合")+" · 14:00 → 14:50","10:00 → 10:50")+
        (arriving?"<p>"+w("施工期間由東側出口前往東側迴旋處，請用行人過路處。","During construction use the east doors and crosswalk to the east rotary.","工事中は東側出入口から横断歩道で東側ロータリーへ。")+"</p>"+
          link("https://www.jozankeiview.com/access/images/241031/station_map.png",w("集合位置圖","Meeting point map","集合場所"))+" "+
          link("https://www.jozankeiview.com/access/images/241031/station_bus.png",w("車輛示意","Bus example","車両例"))+"<br>":""));
    if(/^(setsuniseko|雪ニセコ|雪二世古)$/.test(name)&&within("2026-12-01","2027-04-15")){
      const april=day>="2027-04-01";
      return card("Setsu Niseko","https://setsuniseko.com/en/kutchan-shuttle/",guests+" · "+free,
        service(kutchan,april?"09:30 → 09:50 · 11:30 → 11:50 · 12:30 → 12:50":
          "11:30 → 11:50 · 12:40 → 13:00 · 14:00 → 14:20 · 15:30 → 15:50 · 17:05 → 17:25 · 18:10 → 18:30 · 19:15 → 19:35 · 20:30 → 20:50",
          dep+" · "+(april?"09:00 11:00 12:00":"11:00 12:10 13:25 15:00 16:35 17:40 18:45 20:00")));
    }
    if(/^(kiniseko|木ニセコ|skyeniseko|スカイニセコ)$/.test(name)&&within("2026-12-01","2027-04-06")){
      const ki=/^(kiniseko|木ニセコ)$/.test(name);
      const pickup=ki&&arriving?link("https://www.kiniseko.com/contact/access",w("比羅夫 Welcome Center 接送另需提供到達時間及巴士編號","For Hirafu Welcome Center pickup provide arrival time and bus number","ひらふウェルカムセンター送迎は到着時刻とバス便名を連絡"))+" ":"";
      return card(ki?"Ki Niseko":"Skye Niseko","https://www.kiniseko.com/shuttle",free+" · "+w("不可預約","Not bookable","予約不可")+" · "+dep,
        door(ki)+service(kutchan,"12:30 13:30 14:30 15:30 16:45 18:15 19:30 20:30 21:30",
          ki?"12:00 13:00 14:00 15:00 16:00 17:30 19:00 20:00 21:00":"12:03 13:03 14:03 15:03 16:03 17:33 19:03 20:03 21:03")+pickup);
    }
    if(/^(hinodehills(nisekovillage)?(,?curiocollectionbyhilton)?|ヒノデヒルズ(ニセコビレッジ)?)$/.test(name)&&within("2026-12-01","2027-03-31"))
      return card("Hinode Hills",sources.village,ask,
        service(kutchan,"09:30 → 10:02 · 11:20 → 11:52 · 12:40 → 13:12 · 14:05 → 14:37 · 15:30 → 16:02 · 19:30 → 20:02 · 21:15 → 21:47",
        "08:41 → 09:10 · 10:41 → 11:10 · 12:01 → 12:33 · 13:21 → 13:53 · 14:21 → 14:53 · 18:31 → 19:00 · 20:31 → 21:03")+
        (leaving?service("JR Niseko","","06:11 → 06:20"):""));
    if(/^(杢の抄|(ニセコ昆布温泉)?鶴雅別荘杢の抄|(nisekokonbuonsen)?(tsurugabesso)?mokunosho)$/.test(name))
      return card("Moku no Sho",mokuURL,guests+" · "+free+" · "+by(stay.start,2,"19:00")+" "+phone("0136-59-2323"),
        service("JR Niseko",w("配合以下列車到站時間","Connecting train arrivals","接続列車の到着時刻")+" · 12:35 15:58 17:10 17:52 19:29",dep+" · 08:15 10:50")+
        (within("2026-12-01","2027-03-31")?service("ニセコいこいの湯宿いろは",w("配合中央巴士到站","Connecting Chuo bus arrivals","中央バス到着接続")+" · 13:44 16:44",dep+" · 09:45"):""));
    if(/^(thevaleniseko|ザヴェールニセコ)$/.test(name))
      return card("The Vale Niseko","https://www.thevaleniseko.com/quickfacts",free,service("Hirafu Welcome Center",verify,verify));
    if(/^(chatriumniseko(japan)?|チャトリウムニセコジャパン)$/.test(name))
      return card("Chatrium Niseko","https://www.chatrium.com/chatriumniseko/facilities/shuttle-bus-service",free,
        w("區內接駁服務時段 08:00–17:00，班次及上車點請向酒店確認。","Local service hours 08:00–17:00. Ask the hotel for departures and stops.","エリア内送迎 08:00～17:00。発車時刻と乗り場はホテルにご確認ください。"));
    if(/^(hachimantairisingsunhotel|八幡平ライジングサンホテル)$/.test(name))
      return card("Hachimantai Rising Sun","https://www.rising-sun-hotel.com/access/",ask,
        w("團體接送請聯絡酒店","Contact hotel for group transfers","団体送迎のお問い合わせ")+" "+phone("0195-78-2170"));
    if(/^((niseko)?moiwalodge|ニセコモイワロッジ)$/.test(name))
      return card("Moiwa Lodge",moiwaPDF,ask,
        service("Northern Resort Annupuri / Kanro no Mori",w("至少提前 24 小時通知。10:00–15:30 及 22:00 後不接送，車站不設接送。","Notify at least 24 hours ahead. No pickup 10:00–15:30 or after 22:00. No train station pickup.","24時間前までに連絡。10:00～15:30と22:00以降は送迎不可。駅送迎なし。"),
          w("向酒店確認送車。10:00–15:30 及 22:00 後不送車，不送往火車站。","Confirm drop-off with the lodge. No service 10:00–15:30 or after 22:00. No train station transfers.","送りは宿へ確認。10:00～15:30と22時以降は送迎不可。駅送迎なし。")));
    const hakuba=w("白馬站或八方巴士總站","Hakuba Station or Happo Bus Terminal","白馬駅・八方バスターミナル");
    if(/^(休暇村(岩手)?網張[温溫]泉|kyukamura(iwate)?amiharionsen)$/.test(name)){
      const bus=amihari(day);
      return bus?card(w("網張溫泉","Amihari Onsen","網張温泉"),bus.url,bus.note,
        service(w("盛岡站西口","Morioka West","盛岡駅西口"),bus.out,bus.back)+amihariEntrance()+bus.contact+" "):"";
    }
    const ina=w("猪苗代站","Inawashiro Station","猪苗代駅");
    if(/^(enresortgrandecohotel|urabandaigrandecotokyuhotel|grandecohotel|裏磐梯グランデコ東急ホテル|グランデコホテル|enresortグランデコホテル)$/.test(name)&&within("2026-11-28","2027-04-11"))
      return card("EN Resort Grandeco Hotel","https://grandecoresort.co.jp/hotel/access/",free+" · "+by(day,1,"17:00"),
        service(ina,"09:20 → 10:10 · 12:10 → 13:00 · 17:00 → 17:50","08:00 → 08:50 · 11:00 → 11:50 · 15:45 → 16:35")+
        book("https://inquiry.talkappi.com/?f=en-hotel-grandeco-hp&amp;id=f2d692ee153ac848")+" ");
    if(/^(裏磐梯レイクリゾート|urabandailakeresort)(五色の森|迎賓館猫魔離宮)?$/.test(name)){
      const wings=w("貓魔離宮 / 五色之森","Nekoma Rikyu / Goshiki no Mori","猫魔離宮 / 五色の森");
      return card("Urabandai Lake Resort","https://www.lakeresort.jp/access/",free+" · "+
        w("10 人或以上須預約，其餘毋須預約","Book for groups of 10+ only","10名以上のみ要予約")+" "+phone("0241-37-1111"),
        service(ina,wings+"<br>10:10 → 10:40 / 10:45<br>12:10 → 12:40 / 12:45<br>14:10 → 14:40 / 14:45<br>16:10 → 16:40 / 16:45",
          wings+"<br>09:10 / 09:15 → 09:45<br>11:10 / 11:15 → 11:45<br>13:00 / 13:05 → 13:35<br>15:00 / 15:05 → 15:35"));
    }
    if(/^(メルキュール裏磐梯リゾート&スパ|mercureurabandairesort(&|and)spa|activeresorts裏磐梯)$/.test(name))
      return card("Mercure Urabandai","https://mercure-urabandai-resortandspa.jp/access/",ask,
        w("由猪苗代站乘路線巴士約 25 分鐘。","Public bus from Inawashiro Station, about 25 min.","猪苗代駅から路線バスで約25分。"),publicBus);
    if(/^(anaホリデイインリゾート信濃大町くろよん|(ana)?holidayinnresortshinanoomachikuroyon)$/.test(name))
      return card("ANA Holiday Inn Kuroyon","https://kuroyon.holidayinnresorts.com/location/",free+" · "+by(day,1,"17:00"),
        service(w("信濃大町站","Shinano-Omachi Station","信濃大町駅")+" · "+w("拉麺げん屋門前","Outside 拉麺げん屋","拉麺げん屋前"),"11:25 14:15 15:20","10:45 13:30 14:45")+
        book("https://kuroyon.holidayinnresorts.com/location-bus/")+" "+phone("0261-22-1530")+" ");
    if(/^(クラブメッド(北海道)?トマム|clubmed(hokkaido)?tomamu)$/.test(name))
      return card("Club Med Tomamu","https://www.clubmed.co.jp/r/tomamu-hokkaido/w",free+" · "+verify,
        service("JR Tomamu","08:30 09:45 10:50 12:35 13:25 15:30 17:45 19:15 20:25 21:30","07:20 08:40 09:30 10:30 11:55 13:40 14:30 16:00")+
        w("只接駁札幌／千歲方向列車，抵達後在月台找 Club Med 職員。","Sapporo/Chitose trains only. Meet Club Med staff on the platform.","札幌・千歳方面の列車のみ。到着ホームで係員と合流。")+
        w("建議出發 5 日前在會員頁登記列車，無預約視乎空位。","Register the train in your account 5 days before departure if possible. Walk-ups subject to capacity.","出発5日前までに会員ページで列車登録推奨。未予約は空席次第。")+
        link("https://www.clubmed.co.jp/auth/signin?returnTo=%2Faccount",w("會員頁","My account","会員ページ"))+" "+
        link("https://assets.dream.clubmed/pm_7531_992_992712-i8iisyp7pa.pdf","PDF")+" ");
    if(/^(白馬ハイランドホテル|hakubahighlandhotel)$/.test(name))
      return card("Hakuba Highland","https://www.hakuba-highland.net/access/",free+" · "+phone("0261-72-3450"),
        service(hakuba,"09:00–17:00","09:00–17:00")+(arriving?w("到白馬站後致電酒店。","Call upon arrival at Hakuba Station.","白馬駅に着いてから電話してください。"):""));
    if(/^(白馬樅の木ホテル|hakubamominokihotel|mominokihotel)$/.test(name))
      return card("Hakuba Mominoki","https://www.mominokihotel.com/access/",ask,hakuba+" · "+w("酒店建議搭的士。","The hotel recommends a taxi.","ホテルはタクシー利用を案内。"),w("的士","Taxi","タクシー"));
    if(/^(ホテルシェラリゾート白馬|シェラリゾート白馬|(hotel)?sierraresorthakuba)$/.test(name)&&within("2026-12-18","2027-04-16"))
      return card("Sierra Resort Hakuba","https://sierraresort.jp/hakuba/access/",ask+" · "+phone("0261-72-3250"),
        service(w("白馬站","Hakuba Station","白馬駅"),"≈ 12:05 14:25 15:20 16:10 17:10 19:15 21:15","≈ 08:55 09:50 10:50 11:40 14:00 14:55 15:45 16:40 18:40 20:40")+
        w("最少一小時前向前台或電話預約。","Book at reception or call at least an hour ahead.","1時間前までにフロントまたは電話で予約。")+
        link("https://sierraresort.jp/hakuba/access/images/time_table.pdf?20260316","PDF")+" ");
    if(/^(minakamikogenhotel200|水上高原ホテル200|水上高原hotel200)$/.test(name)){
      const bus=minakami(day);
      const schedule=runs=>runs.split(" ").map(run=>run.replace(/(\d{2})(\d{2})(\d{2})(\d{2})/g,"$1:$2 → $3:$4")).join(" · ");
      return bus?card("Minakami Kogen Hotel 200","https://www.minakami-ski.jp/access/#liner",bus.fare,
        service(w("上毛高原站","Jomo-Kogen Station","上毛高原駅"),schedule(bus.out),schedule(bus.back))+
        service(w("水上站","Minakami Station","水上駅"),"08:30 → 09:20","17:00 → 17:50")+bus.reserve+" ",publicBus):"";
    }
    if(/^(舞子高原ホテル|舞子高原酒店|maikokogenhotel)$/.test(name)&&within("2026-12-25","2027-03-28")){
      const weekday=new Date(day+"T00:00Z").getUTCDay();
      let extra="";
      if(within("2026-12-29","2027-01-01"))extra=" 19:15";
      if(within("2027-01-02","2027-03-13")){
        if(weekday===0)extra=" 19:15";
        if(weekday===6||day==="2027-01-10")extra=" 20:15";
        if(day==="2027-03-13")extra=" 20:45";
      }
      const terms=arriving?w("只有 18:20 直達班次限住客預約","18:20 direct service only for booked guests","18:20直行便は宿泊者限定・要予約")+" · "+by(day,0,"12:00")+" "+phone("025-783-3511"):
        extra?w("夜班視乎夜滑或煙花安排","Evening run subject to night skiing or fireworks","夜便はナイター・花火開催による"):verify;
      return card("Maiko Kogen Hotel · A","https://www.maiko-resort.com/shuttle_bus_a.html",free+" · "+terms,
        service(w("越後湯澤站","Echigo-Yuzawa Station","越後湯沢駅"),"08:20 09:40 11:00 12:10 14:20 15:40 17:00 18:20","09:00 10:20 11:40 13:50 15:00 16:20 17:40"+extra));
    }
    if(/^(奥志賀高原ホテル|okushigakogenhotel|ホテルグランフェニックス奥志賀|hotelgrandphenixokushiga)$/.test(name)&&within("2026-12-05","2027-04-05")){
      const phenix=/phenix|フェニックス/.test(name);
      const terminal=w("奧志賀高原酒店站","Okushiga Kogen Hotel stop","奥志賀高原ホテル停留所");
      const late=within("2027-01-08","2027-03-19")&&new Date(day+"T00:00Z").getUTCDay()===5;
      return card(phenix?"Grand Phenix Okushiga":"Okushiga Kogen Hotel",phenix?"https://www.hotelgrandphenix.co.jp/access/":"https://okushigakogenhotel.com/access/",
        w("長電急行 · 一般班次 ¥3,000","Nagaden Express · standard runs ¥3,000","長電急行・通常便3,000円"),
        service(w("長野站東口","Nagano East","長野駅東口"),"09:10 → 11:03 · 10:30 → 12:33 · 11:15 → 13:08 · 13:20 → 15:13 · 14:30 → 16:33 · 17:05 → 18:58"+
          (late?" · 21:00 → 22:56 ("+advance+")":""),"07:45 → 09:44 · 09:40 → 11:45 · 11:40 → 13:39 · 13:55 → 15:54 · 14:45 → 16:44 · 16:00 → 17:59 · 17:20 → 19:19",terminal)+
        (phenix?w("由車站步行約 2 分鐘。","About 2 min on foot from the stop.","停留所から徒歩約2分。"):"")+
        link("https://www.nagadenbus.co.jp/news/f0a0983aa23d3262936e82a23ed5cb10b2e6f838.pdf","PDF")+" ",publicBus);
    }
    if(/^(madaraokogenhotel|斑尾高原ホテル|斑尾高原酒店)$/.test(name)&&within("2026-12-12","2027-03-31")){
      const station=w("飯山站千曲川口 1 號","Iiyama Chikumagawa Exit bay 1","飯山駅千曲川口1番");
      const weekday=new Date(day+"T00:00Z").getUTCDay();
      const early=day<="2027-03-17"&&weekday!==0&&weekday!==6&&!within("2026-12-28","2027-01-06")&&!["2027-01-11","2027-02-11","2027-02-23"].includes(day);
      return card("Madarao Kogen Hotel","https://www.madarao.jp/hotel/access",w("單程，兒童半價","One way, half price for children","片道・小人半額"),
        service(station+" · "+w("社區巴士","Community bus","コミュニティバス")+" ¥500",
          "09:00 → 09:32 · 10:50 → 11:22 · 12:40 → 13:12 · 16:20 → 16:52 · 17:45 → 18:17 · 19:15 → 19:47",
          (early?"07:20 → 07:50 · ":"")+"09:45 → 10:15 · 11:35 → 12:05 · 13:25 → 13:55 · 17:05 → 17:35 · 18:30 → 19:00")+
        (day<="2027-03-28"?service(station+" · "+w("急行","Express","急行")+" ¥800","08:35 → 09:05 · 11:20 → 11:50 · 13:15 → 13:45 · 16:30 → 17:00","09:15 → 09:40 · 13:55 → 14:25 · 14:30 → 15:00 · 17:20 → 17:50"):"")+
        (day>="2026-12-19"?service(station+" · Tangram ¥800","10:05 → 10:27 · 12:45 → 13:07 · 15:15 → 15:37","11:20 → 11:45 · 13:10 → 13:35 · 16:25 → 16:50"):""),publicBus);
    }
    if(/^((宝川温泉)?汪泉閣|(takaragawaonsen)?osenkaku|寶川溫泉汪泉閣)$/.test(name)){
      const jomo=w("上毛高原站","Jomo-Kogen Station","上毛高原駅"),mina=w("水上站","Minakami Station","水上駅");
      const depart=within("2026-12-01","2027-03-31")?"09:15":"09:30";
      return card("Takaragawa Onsen Osenkaku","https://www.takaragawa.com/access/",guests+" · "+free+" · "+advance+" "+phone("0278-75-2611")+" "+
        w("電話受理","Phone hours","電話受付")+" 10:00–16:00 JST · "+verify+
        (arriving?"<br>"+w("車站接送額滿即止","Station pickup subject to capacity","駅送迎は定員制")+" "+book("https://www.takaragawa.com/reservationform"):""),
        arriving?service(jomo,"13:00 → 13:45 · 15:00 → 15:45","")+service(mina,"15:15 → 15:40","")+
          "<p>"+w("請到水上站，勿在「水上温泉」落車。如改由「宝川入口」巴士站接送，只接受電話預約。",
            "Use Minakami Station, not the Minakami Onsen bus stop. Pickup at Takaragawa Iriguchi (宝川入口) requires a phone reservation.",
            "「水上温泉」ではなく水上駅へ。「宝川入口」バス停からの送迎は電話予約のみ。")+"</p>":
        '<p>'+hotel+" "+depart+" → "+mina+" ≈10:00 → "+jomo+" ≈10:30</p>");
    }
    if(!within("2026-12-01","2027-04-04"))return "";
    if(/^(斑尾東急渡假村tangram飯店|hoteltangram\(tangrammadarao\)|ホテルタングラム(\(タングラム斑尾\))?|hoteltangram(madarao)?|tangrammadaraotokyuhotel)$/.test(name)&&within("2026-12-12","2027-03-31"))
      return card("Tangram","https://www.tangram.jp/ski/access/train.php",free+" · "+by(day,1,"17:00"),
        service(w("黑姬站","Kurohime Station","黒姫駅"),"10:05 → 10:30 · 17:10 → 17:35","08:40 → 09:05 · 16:10 → 16:35")+
        service(w("長野站東口","Nagano East","長野駅東口")+" · Yumeria Bus Park","13:30 → 14:50","11:50 → 13:10")+
        book("https://inquiry.talkappi.com/?f=tangram-madarao-tokyu-hp&id=46ea5973c8080212"));
    if(/^(豬苗代listel飯店|ホテルリステル猪苗代|hotellistelinawashiro|listelinawashiro)(wingtower|ウイングタワー)?$/.test(name)&&day<="2027-03-15")
      return card("Listel Inawashiro · Wing Tower","https://www.listel-inawashiro.jp/access/",free+" · "+by(day,1,"17:00")+" "+phone("0242-66-2233"),
        service(w("猪苗代站","Inawashiro Station","猪苗代駅"),"09:15 10:05 11:00 12:05 14:05 15:00 16:05 17:00","08:35 09:35 10:30 11:30 13:30 14:30 15:30 16:30")+
        w("休館或無預約時停駛。","No service on closure days or without bookings.","休館日・予約なしの場合は運休。"));
    if(/^(赤倉[観觀]光(酒店|飯店)|赤倉観光ホテル|akakurakankohotel)$/.test(name))
      return card("Akakura Kanko","https://www.akr-hotel.com/access/",free+" · "+advance+" "+phone("0255-87-2501")+" · "+verify,
        service(w("妙高高原站","Myoko Kogen Station","妙高高原駅"),"08:40 09:20 10:15 10:55 11:45 13:05 14:10 15:00 15:40 16:15 17:00","08:10 08:40 09:40 10:20 11:15 12:30 14:10 15:10 16:10 17:00"));
    if(/^([蔵藏]王[国國]際(飯店|酒店|ホテル)|zaokokusaihotel)$/.test(name)&&within("2026-12-12","2027-03-15"))
      return card("Zao Kokusai","https://www.zao-kokusaihotel.jp/access/#bus",free+" · "+by(day,3)+" "+phone("023-694-2111")+" (09:00–20:00)",
        service(w("山形站西口","Yamagata West","山形駅西口"),"10:30 → 11:10 · 14:00 → 14:40","09:30 → 10:10 · 13:00 → 13:40"));
    if(/^(白馬東急(飯店|ホテル|酒店)|hakubatokyuhotel)$/.test(name))
      return card("Hakuba Tokyu","https://www.tokyuhotels.co.jp/hakuba-h/access/",free+" · "+phone("0261-72-3001"),
        service(hakuba,"08:00–20:00","08:00–20:00")+w("抵達前最少一小時預約，回程請洽前台。","Reserve at least an hour before arrival. Ask reception for the return.","到着1時間前までに予約。帰りはフロントへ。"));
    if(/^(白馬萬怡酒店|コートヤードバイマリオット白馬|courtyard(bymarriott)?hakuba)$/.test(name))
      return card("Courtyard Hakuba","https://www.cyhakuba.com/access/",free+" · "+advance+" "+phone("0261-72-3511"),service(hakuba,"09:30–18:30","09:30–18:30"));
    if(/^(naspa新大谷飯店|naspaニューオータニ|naspanewotani)$/.test(name)&&within("2026-12-24","2027-03-31"))
      return card("NASPA New Otani","https://www.naspa.co.jp/access/",ask+" · "+verify,
        service(w("越後湯澤站","Echigo-Yuzawa Station","越後湯沢駅"),"","")+link("https://www.naspa.co.jp/media-download/5376/b68e482f8047dd27/PDF/",w("藍色接駁車班表","Blue shuttle timetable","青い送迎バス時刻表"))+" ");
    const prince=name.match(/^(?:輕井澤王子大飯店|軽井沢プリンスホテル|karuizawaprincehotel)(東館|西館|イースト|ウエスト|east|west)$/);
    if(prince){
      const freq=w("08:00–21:00 約每 30 分鐘","08:00–21:00 about every 30 min","08:00–21:00 約30分間隔");
      const east=["東館","east","イースト"].includes(prince[1]);
      return card("Karuizawa Prince "+(east?"East":"West"),"https://www.princehotels.co.jp/karuizawa-"+(east?"east":"west")+"/access/",free+" · "+verify,
        service(w("輕井澤站南口","Karuizawa South","軽井沢駅南口"),freq,freq));
    }
    if(/^(白馬綠色廣場飯店|ホテルグリーンプラザ白馬|(hotel)?greenplazahakuba)$/.test(name)&&within("2026-12-12","2027-03-29"))
      return card("Green Plaza Hakuba","https://www.hgp.co.jp/hakuba/access/",free+" · "+noBook,
        service(w("南小谷站","Minami-Otari Station","南小谷駅"),"08:20 10:05 12:15 13:20 14:30 16:30 18:30 20:10 21:25","09:30 11:35 13:55 15:00 15:55 17:55 19:20 20:40"));
    if(/^(上越綠色廣場飯店|ホテルグリーンプラザ上越|(hotel)?greenplazajoetsu)$/.test(name)&&day>="2026-12-19"){
      const weekday=new Date(day+"T00:00Z").getUTCDay();
      const inbound="08:30 10:00 11:15 12:10 14:10 15:10 16:10 17:10".split(" ");
      const outbound="09:00 10:00 11:00 13:00 14:00 15:00 16:00 17:00".split(" ");
      const holiday=["2027-01-11","2027-03-22"].includes(day);
      if((day<="2027-03-21"&&[0,6].includes(weekday))||within("2026-12-28","2027-01-04")||holiday){
        inbound.push("09:15","13:10");
        outbound.push("12:00");
      }
      if((within("2026-12-27","2027-03-21")&&weekday===0)||within("2026-12-28","2026-12-31")||within("2027-01-02","2027-01-03")||holiday)
        outbound.push("15:30","16:30","17:30");
      if(within("2026-12-25","2027-03-19")&&weekday===5)inbound.push("20:30","22:00");
      return card("Green Plaza Joetsu","https://jkokusai.co.jp/access/",ask+" · "+by(day,1,"12:00")+" "+phone("025-782-1030")+" · "+verify,
        service(w("越後湯澤站東口停車場","Echigo-Yuzawa East parking","越後湯沢駅東口駐車場"),inbound.sort().join(" "),outbound.sort().join(" ")));
    }
    // Undated timetables are reference information, never reminder inputs.
    const reference=w("參考班次，請向酒店確認當日運行","Reference times. Confirm your date with the hotel","参考時刻。運行日は宿に要確認");
    const tazawa=w("田澤湖站","Tazawako Station","田沢湖駅");
    if(/^((湯守)?ホテル大[観觀]|(盛岡繫溫泉)?大觀酒店|(yumori)?hoteltaikan(\(moriokatsunagionsen\))?)$/.test(name))
      return card("Hotel Taikan","https://www.itoenhotel.com/taikan/access/",guests+" · "+free+" · "+dep+" · "+reference,
        service(w("盛岡西口 28 號","Morioka West bay 28","盛岡駅西口28番"),"14:10 16:10","09:10 10:30")+
        bayMap(28)+w("車程約 25 分鐘，無預約當日停駛。","About 25 min. No service on days without bookings.","約25分。予約のない日は運休。")+"<br>"+by(stay.start,3)+' <a href="tel:0570072780">0570-072-780</a><br>'+
        w("入住前 3 日或之前電話預約，開車前 10 分鐘集合。","Call at least three days before check-in. Meet 10 minutes before departure.","宿泊日の3日前までに電話予約。出発10分前集合。"));
    if(/^(田[沢澤]湖ローズパークホテル|tazawakoroseparkhotel|田澤湖玫瑰公園酒店)$/.test(name)){
      const returnTime=day<="2027-03-30"?"09:10 → 10:00 · "+w("經滑雪場，官網只列至 3/30，年份未註明","Via ski area. Listed through Mar 30, year unspecified","スキー場経由、3/30まで（年の記載なし）"):verify;
      return card("Tazawako Rose Park", "https://tazawako-hotel.jp/access/",guests+" · "+free+" · "+reference,
        service(tazawa,dep+" · 16:20 17:20",returnTime)+advance+" · "+by(day,1)+" "+phone("0187-47-2211"));
    }
    if(isKamenoi(name))
      return card("Kamenoi Tazawako",sources.kamenoi,free+" · "+dep+" · "+reference,
        service(tazawa+(arriving?" · "+w("出站後左邊迴旋處，無固定站號","Station rotary on the left as you exit, no fixed bay","駅を出て左側のロータリー・番号指定なし"):""),"15:30 16:30 17:30","08:00 09:00 10:00")+
        (arriving?link("https://kamenoi-hotels.com/tazawako/access/img/route/free-bus_sp.png",
          w("車站集合位置（紅星）","Station pickup (red star)","駅乗り場（赤い星）"))+"<br>":
          w("冬季只有 08:00、09:00 途經雪場，請先確認運行日。","Only 08:00 and 09:00 call at the ski resort in winter. Confirm dates.","冬季のスキー場経由は8時・9時便のみ。運行日は要確認。")+"<br>")+
        advance+" · "+by(day,1,"17:00")+" "+phone("0187-46-2131"));
    if(leaving && /^(乳頭温泉郷)?鶴の湯(温泉)?$|^(nyutoonsen(kyo)?)?tsurunoyu(onsen)?$/.test(name))
      return card("Tsurunoyu","https://www.tsurunoyu.com/FONDMENT/t-ko-tu.html",verify,
        w("請向旅館確認送站安排及班次，勿直接套用去程。","Ask the inn about return transport and times.","帰りの送迎と時刻は宿にご確認ください。")+" "+phone("0187-46-2139"));
    if(leaving && /^(乳頭温泉郷)?妙乃湯$|^(nyutoonsen(kyo)?)?taenoyu$/.test(name))
      return card("Taenoyu","https://taenoyu.com/access/",verify,
        w("往田澤湖站請確認妙乃湯温泉前回程站牌及時間。","Check the Taenoyu Onsen-mae boarding point and times for Tazawako Station.","田沢湖駅方面の妙乃湯温泉前の乗り場・時刻は要確認。")+" "+phone("0187-46-2740"),publicBus);
    if(arriving && /^(乳頭温泉郷)?鶴の湯(温泉)?$|^(nyutoonsen(kyo)?)?tsurunoyu(onsen)?$/.test(name))
      return card("Tsurunoyu","https://www.tsurunoyu.com/FONDMENT/t-ko-tu.html",ask,
        w("到田澤湖站先致電酒店告知乘搭邊班乳頭溫泉巴士。酒店車只喺 Alpa Komakusa 站接人。",
          "Call from Tazawako Station with your Nyuto Onsen bus departure. Hotel pickup only at Alpa Komakusa.",
          "田沢湖駅で乳頭温泉行きの乗車便を電話連絡。お迎えはアルパこまくさバス停のみ。")+" "+phone("0187-46-2139"));
    if(arriving && /^(乳頭温泉郷)?妙乃湯$|^(nyutoonsen(kyo)?)?taenoyu$/.test(name))
      return card("Taenoyu","https://taenoyu.com/access/",w("酒店列明單程 ¥820，請核對最新車費","Hotel lists ¥820 one way. Check current fare","宿の案内は片道820円。最新運賃を要確認"),
        w("田澤湖站乘乳頭溫泉線，妙乃湯温泉前落車步行 1 分鐘。車站無免費接送。",
          "From Tazawako Station take the Nyuto Onsen bus to Taenoyu Onsen-mae, then walk one minute. No free station pickup.",
          "田沢湖駅から乳頭温泉行き、妙乃湯温泉前下車徒歩1分。駅から無料送迎なし。"),publicBus);
    const terminal=w("藏王溫泉巴士總站","Zao Onsen Bus Terminal","蔵王温泉バスターミナル");
    const call=w("抵達後致電酒店","Call on arrival","到着時に電話");
    if(/^([蔵藏]王四季のホテル|[蔵藏]王四季酒店|zaoshikinohotel)$/.test(name)){
      const pickup=arriving && within("2026-12-12","2027-03-15")?
        w("霞城 Central 前右邊樓梯落，認明「のぞみ観光」","Take the right stairs before Kajo Central. Look for のぞみ観光","霞城セントラル手前の右階段を下り「のぞみ観光」へ"):"";
      return card("Zao Shiki no Hotel","https://www.zao-shikinohotel.jp/access/",guests+" · "+free+" · "+verify,
        service(w("山形站西口","Yamagata Station West","山形駅西口"),"10:30 → 11:10 · 14:00 → 14:40","09:30 → 10:10 · 13:00 → 13:40")+
        (pickup?"<p>"+pickup+"</p><ol>"+[
          w("出閘左轉往西口","Turn left for West Exit","改札を出て左へ"),
          w("霞城 Central 前右邊樓梯","Right stairs before Kajo Central","霞城セントラル手前の右階段"),
          w("上車位置","Boarding point","乗車場所")
        ].map((step,i)=>"<li>"+link("https://www.zao-shikinohotel.jp/access/images/img_way02-"+(i+1)+".jpg",step)+"</li>").join("")+"</ol>":"")+
        by(day,3)+" "+phone("023-693-1211")+" "+w("電話受理","Phone hours","電話受付")+" 09:00–20:00 JST"+
        (arriving?service(terminal,call+" · "+w("約 3 分鐘","About 3 min","約3分"),""):""));
    }
    if(arriving){
      const pickups=[
        [/^((名湯リゾート)?ルーセントタカミヤ|(hotel)?lucenttakamiya)$/,"Lucent Takamiya","https://www.meito-lucent.com/access/","023-694-9135"],
        [wakamatsuya,"Wakamatsuya","https://www.wakamatuya.co.jp/access/","023-694-9525"],
        [/^(深山荘高見屋|miyamasotakamiya)$/,"Miyamaso Takamiya","https://www.miyamaso-takamiya.com/access/","023-694-9333"]
      ];
      const pickup=pickups.find(([pattern])=>pattern.test(name));
      if(pickup)return card(pickup[1],pickup[2],free,service(terminal,call+" "+phone(pickup[3]),""));
    }
    if(oakName.test(name))
      return card("Hotel Oak Forest","https://www.oak-forest.jp/faq/",ask+" · "+reference+"<br>"+by(day,1)+" "+phone("0261-85-2135"),
        service(w("JR 白馬站","JR Hakuba","JR白馬駅"),"16:10 → 16:25 · 17:10 → 17:25","09:00 → 09:15 · 10:00 → 10:15")+
        service(w("八方巴士總站","Happo Bus Terminal","八方バスターミナル"),"16:17 → 16:25 · 17:17 → 17:25","09:00 → 09:07 · 10:00 → 10:07")+
        w("請喺候車室等候。","Wait in the waiting room.","待合室でお待ちください。"));
    if(/^(マリレンホテル|marillenhotel(hakuba)?)$/.test(name)){
      const window=w("接送時段","Transfer window","送迎時間")+" 07:00–22:00";
      return card("Marillen Hotel","https://www.hakubahospitalitygroup.com/winter/concierge-services/resort-and-restaurant-shuttles/",
        guests+" · "+free,service(hakuba,window,window)+
        w("最少提前 24 小時預約，提供火車或巴士抵達／開出時間及人數。",
          "Book at least 24 hours ahead with train or bus arrival/departure time and party size.",
          "24時間前までに要予約。列車・バスの到着または出発時刻と人数をお伝えください。"));
    }
    if(/^((白馬八方温泉)?(ホテル)?五龍館|(hotel)?goryukan(hakuba)?)$/.test(name)&&within("2026-12-01","2027-03-31"))
      return card("Hotel Goryukan","https://goryukan.jp/access/",guests+" · "+free+" · "+verify,
        service(hakuba+" / Hakuba Base Camp",
          w("接送時段 12:00–21:00，乘 11:40 到站嘅梓號可提早接。抵達前兩日或之前網上申請","Pickup window 12:00–21:00. Earlier pickup for the 11:40 Azusa only. Apply online two days before arrival","迎え 12:00～21:00（11:40着あずさのみ早迎え可）。到着2日前までに公式フォームから予約")+" · "+by(stay.start,2),
          w("送站時段 08:00–10:00，入住後向前台預約","Drop-off window 08:00–10:00. Book at reception after check-in","送り 08:00～10:00、チェックイン後フロントで予約")));
    if(/^(志賀パレスホテル|shigapalacehotel)$/.test(name))
      return card("Shiga Palace","https://shigapalace.co.jp/faq/",verify,
        w("長電巴士「ほたる温泉」站喺酒店正門。湯田中直達橫手山嘅雪場車不設中途上落。",
          "Nagaden buses stop at Hotaru Onsen outside the hotel. The Yudanaka–Yokoteyama ski shuttle makes no intermediate stops.",
          "ホテル正面は長電バス「ほたる温泉」。湯田中駅直通の横手山シャトルは途中乗降不可。")+" "+
        link("https://yokoteyama2307.com/shuttle_bus/",w("雪場班表","Ski shuttle","スキー場シャトル"))+" ",publicBus);
    // Batch 33. A station drop-off is not a boarding opportunity.
    const stationHotel=karuizawaHotel(name);
    if(stationHotel && karuizawaWinter(day)){
      const marriott=stationHotel==="marriott";
      const station=w("輕井澤站南口","Karuizawa Station South","軽井沢駅南口");
      const terms=marriott?free+" · "+w("黑色巴士，無固定月台。繁忙期可能改到中輕井澤站南口，座位有限。","Black bus, no fixed bay. Limited seats. At peak times confirm whether to use Naka-Karuizawa South instead.","黒いバス。乗り場は固定せず、繁忙期は中軽井沢駅南口に変更の場合あり。定員制。"):
        noBook+" · "+ask+" · "+(arriving?w("樓梯下的士站附近搵酒店職員","Meet staff near the taxi rank below the stairs","階段下のタクシー乗り場付近で係員へ"):w("請向前台登記","Ask reception","フロントで受付"));
      const times=marriott?
        service(station,"14:30 15:30 17:00 18:00 19:00","09:00 10:00 11:00 12:00 14:00 15:00 16:00 17:30 18:30"):
        service(station,"14:50 15:40 16:40 17:30 18:20 19:00","09:00 10:00 11:00 12:00 17:10 18:00");
      return card(marriott?"Karuizawa Marriott":"Hotel Indigo Karuizawa",sources[stationHotel],dep+" · "+terms,times+
        (marriott?link(marriottPDF,w("冬季班表","Winter timetable","冬季時刻表"))+" ":verify+" "));
    }
    if(/^(星のや軽井沢|hoshinoyakaruizawa|星野輕井澤)$/.test(name))
      return card("HOSHINOYA Karuizawa","https://hoshinoresorts.com/en/hotels/hoshinoyakaruizawa/access/",
        free+" · "+advance+" · "+w("只限入住及退房，班次隨季節調整。","Check-in and checkout only. Times vary by season.","チェックイン・アウト時限定。季節により時刻変更あり。"),
        service(w("中輕井澤站南口","Naka-Karuizawa Station South","中軽井沢駅南口"),verify,verify)+
        link("https://hoshinoresorts.com/reservations/#/"+w("JA","EN","JA")+"/hotels/0000000001",w("預約接駁","Reserve shuttle","シャトル予約"))+" ");
    const yuzawa=w("越後湯澤站","Echigo-Yuzawa Station","越後湯沢駅");
    // Recovery 05G. Access notes do not establish a winter route or a pickup pin.
    const winterWalk=w("積雪時請先確認路況","Check snow conditions before walking","積雪時は路面状況をご確認ください");
    if(/^(赤倉(ワクイ|わく井)ホテル|akakurawakuihotel)$/.test(name))
      return card("Akakura Wakui Hotel","https://wakui0425.sakura.ne.jp/entry8.htm",
        w("冬季接送未確認","Winter shuttle unconfirmed","冬季送迎は未確認"),
        w("妙高高原站乘的士約 8 分鐘。如需接送請事先聯絡酒店。","About 8 min by taxi from Myoko-Kogen Station. Ask the hotel in advance about transfers.","妙高高原駅からタクシー約8分。送迎は事前にホテルへご相談ください。")+phone("0255-87-3100"));
    if(/^(activelifemadarao|アクティブライフ斑尾)$/.test(name))
      return card("Active Life Madarao","https://beactive.life/faqs/",publicBus,
        w("酒店不提供入住、退房或雪場接駁。飯山站往返斑尾可乘巴士或的士。","No hotel or ski lift shuttle. Take the local bus or a taxi between Iiyama Station and Madarao.","送迎・リフト行き専用バスなし。飯山駅と斑尾の間は路線バスまたはタクシーをご利用ください。"));
    if(/^(湯沢ニューオータニ(ホテル)?|yuzawanewotani(hotel)?|リブマックスリゾート越後湯沢|livemaxresortechigoyuzawa)$/.test(name))
      return card("LiVEMAX Resort Echigo Yuzawa","https://www.livemax-resort.com/niigata/echigoyuzawa/access/",winterWalk,
        w("原湯澤 New Otani，越後湯澤站步行約 7 分鐘。","Formerly Yuzawa New Otani. About 7 min on foot from Echigo-Yuzawa Station.","旧湯沢ニューオータニ。越後湯沢駅から徒歩約7分。"));
    if(/^(松泉閣花月|sho[u]?senkakukagetsu)$/.test(name))
      return card("Shosenkaku Kagetsu","https://www.shousenkaku-kagetsu.com/access/",winterWalk,
        w("越後湯澤站步行約 5 分鐘。","About 5 min on foot from Echigo-Yuzawa Station.","越後湯沢駅から徒歩約5分。"));
    if(/^((越後湯沢温泉)?ホテル双葉|hotelfutaba(yuzawa)?|雙葉酒店)$/.test(name))
      return card("Hotel Futaba","https://hotel-futaba.com/access/",ask+" · "+phone("025-784-3357"),
        service(yuzawa,w("接送時段 08:00–21:00，可即日安排","Pickup window 08:00–21:00, same-day requests accepted","迎え 08:00～21:00、当日手配可"),
        w("送站時段 08:00–12:00，請向前台預約","Drop-off window 08:00–12:00. Ask reception","送り 08:00～12:00、フロントで申込")));
    if(/^(湯沢グランドホテル|yuzawagrandhotel)$/.test(name))
      return card("Yuzawa Grand Hotel","https://yuzawagrandhotel.jp/access/",ask,
        w("越後湯澤站西口步行約 3 分鐘，酒店前斜路陡峭。","About 3 min on foot from Echigo-Yuzawa West. Steep slope at hotel.","越後湯沢駅西口から徒歩約3分。ホテル前は急坂です。")+
        (arriving ? service(yuzawa,call+" "+phone("025-785-5050"),"") :
          w("送站時間未公布，請向前台確認。","Ask reception about return service. No published times.","駅への送り時間は未公表。フロントにご確認ください。")));
    if(/^(越後湯[澤沢]|echigoyuzawa)?hatago(井仙|isen)$/.test(name))
      return card("HATAGO Isen","https://hatago-isen.jp/access/",w("越後湯澤站西口對面，步行 1 分鐘","One minute on foot opposite Echigo-Yuzawa West","越後湯沢駅西口正面、徒歩1分"),
        "<p>"+w("免費姊妹酒店接駁，來回均須預約","Free sister-hotel shuttle. Book each direction","姉妹宿間の無料送迎・往復とも要予約")+" · "+by(day,1,"18:00")+
        "<br>HATAGO 15:15 → ryugon 15:45<br>ryugon 11:00 → HATAGO 11:30</p>"+link("https://hatago-isen.jp/activity/","ryugon")+" ");
    const myoko=w("妙高高原站","Myoko-Kogen Station","妙高高原駅");
    if(arriving && /^(ライムリゾート妙高|limeresortmyoko)$/.test(name))
      return card("Lime Resort Myoko","https://limeresorts.com/myoko/access/",free,service(myoko,"09:00–18:00 · "+w("約 8 分鐘","About 8 min","約8分")+" · "+by(day,1)+" "+phone("0255-75-5115"),"")+
        link("https://limeresorts.com/myoko/wp-content/themes/myoko/img/pages/access/transfer.png",
          w("冬季滑雪巴士轉車點・Landmark 妙高高原溫泉 Café（約 2 分鐘）","Winter ski bus pickup · Landmark Myoko Kogen Onsen Cafe (about 2 min)","冬季スキーバス・ランドマーク妙高高原温泉かふぇ（約2分）"))+
        "<p>"+w("此接送點嘅預約安排同回程請另向酒店確認。","Confirm booking for this pickup and return arrangements with the hotel.","こちらの予約方法と帰りの送迎は宿へご確認ください。")+"</p>");
    if(arriving && /^((赤倉温泉)?ホテル太閤|hoteltaiko(akakura)?)$/.test(name))
      return card("Hotel Taiko","https://h-taiko.net/access.html",free+" · "+w("必須預約，截止時間請向酒店確認","Advance booking required. Ask the hotel for the cutoff.","要事前予約。締切は宿に確認。"),
        service(myoko,w("接送時段","Pickup window","迎え対応時間")+" 09:00–18:00 "+phone("0255-70-4195"),""));
    if(/^(黒姫高原ホテル|kurohimekogenhotel)$/.test(name))
      return card("Kurohime Kogen Hotel","https://kurohimekogen-hotel.jp/access/",ask,
        w("JR 黑姬站，限 10 人或以上團體，須預約","JR Kurohime, groups of 10+ only. Book ahead","JR黒姫駅、10名以上の団体のみ・要予約")+" "+phone("026-255-3211"));
    if(arriving && /^(かぐらホワイトホースイン|kagurawhitehorseinn)$/.test(name))
      return card("Kagura White Horse Inn","https://www.whitehorse-inn.com/access/",publicBus,
        w("酒店不提供車站接送。越後湯澤站東口 1 號乘車約 20 分鐘，かぐら三俣スキー場前落車後順行車方向步行 100 米。","No hotel pickup. Ride about 20 min from Echigo-Yuzawa East stop 1. Get off at Kagura Mitsumata Ski Area and walk 100 m in the bus direction.","駅送迎なし。越後湯沢駅東口1番から約20分、かぐら三俣スキー場前下車、進行方向へ100m。"));
    if(arriving && /^(ホテル一乃瀬|hotelichinose)$/.test(name))
      return card("Hotel Ichinose","https://www.shigakogen.jp/ichinose/access/",publicBus,
        w("湯田中站乘往奧志賀高原巴士，一の瀬站落車。","From Yudanaka take the Okushiga Kogen bus to Ichinose.","湯田中駅から奥志賀高原行き、一の瀬下車。")+"<p>"+
          w("另有付費團體包車，一般 15 人起，少於 15 人可查詢。須預約，高速公路費另計。",
            "Paid group charter by reservation, normally 15+ people. Ask for smaller groups. Tolls extra.",
            "有料貸切送迎は原則15名から。少人数は応相談。要予約・高速料金別途。")+"</p>");
    if(arriving && /^(野沢ビューホテル嶋田屋|(nozawa)?viewhotelshimataya)$/.test(name))
      return card("View Hotel Shimataya","https://www.viewhotelshimataya.com/contact",publicBus,
        w("飯山站乘長電巴士到野澤 Grand Hotel，旅館喺站對面。乘 Nozawa Liner 到中央總站後須上坡步行 4 分鐘。",
          "From Iiyama take Nagaden to Nozawa Grand Hotel, opposite Shimataya. The Nozawa Liner stops at Chuo Terminal, a four-minute uphill walk.",
          "飯山駅から長電バスで野沢グランドホテル下車、宿は向かい側。野沢温泉ライナーは中央ターミナルから上り坂を徒歩4分。"));
    if(/^(ハウスサンアントン|hausstanton(hotel(&jamfactory)?)?)$/.test(name))
      return card("Haus St. Anton","https://st-anton.jp/location/",snow,
        service(w("野澤溫泉巴士站","Nozawa Onsen bus stop","野沢温泉バス停"),walk,walk)+
        link("https://st-anton.jp/img/access/img_01.png",w("步行約 2 分鐘","About 2 minutes on foot","徒歩約2分")),walk);
    if(arriving && /^(旅館さかや|ryokansakaya(nozawa)?)$/.test(name))
      return card("Ryokan Sakaya","https://www.ryokan-sakaya.co.jp/access.html",publicBus,
        w("飯山站乘 Nozawa Liner，野澤溫泉總站落車後步行 3 分鐘。","From Iiyama take the Nozawa Liner to the last stop, Nozawa Onsen. Walk three minutes.","飯山駅から野沢温泉ライナー終点「野沢温泉」下車、徒歩3分。"));
    if(arriving && /^(ロッ[ヂジ]丘|lodgeoka(naeba)?)$/.test(name))
      return card("Lodge Oka","https://naebaoka.sakura.ne.jp/Jaccess.html",publicBus,
        w("越後湯澤站東口乘苗場方向巴士到苗場王子酒店，從 4 號館出口步行約 250 米。",
          "Take the Naeba bus from Echigo-Yuzawa East to Naeba Prince Hotel. Walk about 250 m from Building 4.",
          "越後湯沢駅東口から苗場行きで苗場プリンスホテル下車。4号館出口から約250m。")+"<br>"+
        w("或於西武ヴィラ落車，沿行車方向到交通燈右轉，約 300 米後酒店在左邊。",
          "Alternatively, get off at Seibu Villa. Follow the bus direction, turn right at the lights and walk about 300 m to the lodge on the left.",
          "西武ヴィラ下車の場合は進行方向の信号を右折し、約300m先の左側です。")+" · "+winterWalk);
    if(/^(水上聚樂飯店|みなかみホテルジュラク|みなかみホテル聚楽|minakamihoteljuraku)$/.test(name))
      return card("Minakami Juraku","https://www.hotel-juraku.co.jp/minakami/access/",verify,
        service(w("水上站","Minakami Station","水上駅")+" · "+noBook,w("抵達後致電酒店，車費請查詢","Call hotel on arrival and confirm fare","到着後に電話、料金要確認"), "08:00 08:30 09:20 10:20")+
        service(w("上毛高原站","Jomo-Kogen Station","上毛高原駅")+" · "+free+" · "+by(day,4),"10:30 → 11:00 · 15:00 → 15:30","10:00 → 10:30 · 14:30 → 15:00")+phone("0278-72-2521")+" ");
    return "";
  }
  return {sahoroRail,sahoroExpress,identify,bookingStatus,foldCalendar,installBookingAlerts,render,transfer,stayAdvice,amihari,minakami,moriokaBays};
})();
if(typeof module!=="undefined")module.exports=shuttleGuide;
