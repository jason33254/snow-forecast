// Public resort booking actions and stay-specific guidance. Reference only:
// these links never create a reservation, a timetable or a reminder.
const shuttleGuide = (() => {
  const w = (zh,en,ja) => typeof wording==="function" ? wording(zh,en,ja) : zh;
  const sources = {
    route:"https://www.route-inn.co.jp/hotel_list/iwate/index_hotel_id_239/",
    yukotan:"https://www.yu-kotan.jp/q_a/index.html",
    village:"https://www.niseko-village.com/wp-content/uploads/2026/10/NV-Shuttle-Winter-26-27.pdf",
    kanro:"https://www.kanronomori.com/pdf-file/2027_bus_schedule.pdf"
  };
  const link=(url,label)=>'<a href="'+url+'" target="_blank" rel="noopener noreferrer">'+label+' ↗</a>';
  const phone=n=>'<a href="tel:+81'+n.slice(1).replaceAll("-","")+'">☎ '+n+'</a>';
  function identify(stay){
    if(!stay?.confirmed || !Array.isArray(stay.pin) || stay.pin.length!==2 || !stay.pin.every(Number.isFinite))return;
    const [lat,lon]=stay.pin;
    const near=(a,b)=>111195*Math.hypot(lat-a,(lon-b)*Math.cos(a*Math.PI/180))<=220;
    const name=String(stay.name||"").normalize("NFKC").replace(/[\s・.ー\-]/g,"").toLowerCase();
    if(near(39.70069,141.1385)&&/routeinn|ルトイン/.test(name)&&/盛岡|morioka/.test(name))return "route";
    if(near(39.794563,140.951055)&&/ゆこたんの森|yukotannomori/.test(name))return "yukotan";
    if(near(42.846507,140.622952)&&/甘露の森|kanronomori/.test(name))return "kanro";
    // Test Green Leaf first: its full name includes "by Hilton".
    if(near(42.846718,140.676115)&&/greenleaf|グリンリフ/.test(name))return "green";
    if(near(42.847167,140.684874)&&/hilton|ヒルトン|希爾頓/.test(name))return "hilton";
  }
  function hotel(key,id,day,out,back){
    if(!key)return "";
    const direction=out&&back?w("來回","Both ways","往復"):out?w("去程","Outbound","往路"):w("回程","Return","復路");
    let title,note,more="",url=sources[key];
    if(key==="route" && ["appi","iwate_kogen","shizukuishi"].includes(id)){
      title="Route-Inn · "+w("盛岡站西口 · 步行","Morioka West · On foot","盛岡駅西口・徒歩");
      note=w("經車站 2 樓東西通道。","Use the station’s second-floor passage.","駅2階の東西自由通路を利用。");
      if(id==="appi")note+=w("安比巴士喺 26 號站。"," Appi bus at bay 26.","安比行きは26番乗り場。");
      if(id==="shizukuishi")note+=w("住 Route-Inn 並不符合王子酒店住客專車資格。"," A Route-Inn stay does not qualify for the Prince guest bus.","プリンスホテル宿泊者専用バスは対象外です。");
    }else if(key==="yukotan" && ["appi","iwate_kogen","shizukuishi","amihari_onsen","hachimantai","hachimantai_shimokura","geto"].includes(id)){
      title=w("ゆこたんの森 · 住客接送","Yukotan no Mori · Guest transfer","ゆこたんの森・宿泊者送迎");
      note=w("一般住客接送至 JR 雫石站，須預約並確認時間。往雪場需另安排交通。","Book ahead and confirm times for JR Shizukuishi Station. Arrange separate transport to the slopes.","JR雫石駅への送迎は事前予約制。時刻は宿へ確認。スキー場へは別途交通手段が必要です。");
      more=phone("019-693-3600");
    }else if(key==="kanro" && day>="2026-12-17" && day<="2027-03-22" && ["niseko","niseko_annupuri","niseko_village","niseko_hanazono","niseko_moiwa"].includes(id)){
      title=w("甘露之森 · 住客專車","Kanronomori · Guests only","甘露の森・宿泊者限定");
      note=w("毋須預約。按班次在酒店或 Ski Centre 上車。","No booking. Check Hotel vs Ski Centre for each departure.","予約不要。便によりホテルまたはスキーセンター発。");
      if(id==="niseko_moiwa"){
        if(out)more+=w("去程","Outbound","往路")+" · Hotel 07:51 / 10:15 · Ski Centre 08:30 / 09:15 / 11:15 / 12:45<br>";
        if(back)more+=w("回程","Return","復路")+" · 14:10 / 14:55 / 15:40";
      }else if(id!=="niseko_annupuri")note+=w("經安努普利轉車。"," Change at Annupuri.","アンヌプリで乗換。");
    }else if((key==="green"||key==="hilton") && id==="niseko" && day>="2026-12-01" && day<="2027-03-30"){
      url=sources.village;
      title=(key==="green"?"Green Leaf":"Hilton")+" · "+w("住客免費專車","Free guest shuttle","宿泊者無料バス");
      note=w("比羅夫 Welcome Center，與 Niseko United 公共巴士分開。","Hirafu Welcome Center. Separate from Niseko United buses.","ひらふウェルカムセンター。ニセコユナイテッドバスとは別便。");
      if(out)more+=w("酒店開出","Hotel departures","ホテル発")+" · "+(key==="green"?
        "11:58 13:18 14:18 15:38 16:08 16:38 17:08 17:38 18:18 18:48 19:18 20:08 20:28 20:38 21:38 22:08 22:38 23:38":
        "11:50 13:10 14:10 15:30 16:00 16:30 17:00 17:30 18:10 18:40 19:10 20:00 20:20 20:30 21:30 22:00 22:30 23:30")+"<br>";
      if(back)more+=w("比羅夫開出","Hirafu departures","ひらふ発")+" · 11:40 13:00 14:25 15:50 16:00 16:40 17:10 17:40 18:10 18:40 19:10 19:40 19:50 20:30 21:00 21:35 22:00 22:30 23:00 "+w("翌日","next day","翌日")+" 00:00";
    }else return "";
    return '<details class="stay-shuttle"'+(key==="yukotan"?" open":"")+'><summary>'+title+' · '+direction+'</summary><p>'+note+'</p>'+more+' '+link(url,w("官方資料","Official info","公式情報"))+'</details>';
  }
  // Separate operator services. Do not mix hotel departures into the airport
  // or Morioka timetable, including the last-return alert.
  const book=url=>link(url,w("前往預約","Book with operator","予約サイト"));
  function by(day,days,time=""){
    const date=new Date(Date.parse(day+"T00:00:00Z")-days*86400000).toISOString().slice(0,10);
    return w("預約期限","Book by","予約期限")+" · "+date+(time?" "+time:"")+" JST";
  }
  function regional(day,id){
    const info=url=>link(url,w("官方資料","Official info","公式情報"));
    const panel=(title,body)=>'<details class="stay-shuttle"><summary>'+title+'</summary>'+body+'</details>';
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
      // All 21 loops share the same minute offsets, including the change at 14:00.
      const times=offset=>Array.from({length:21},(_,i)=>{
        const m=480+Math.min(i,6)*60+Math.max(0,i-6)*30+offset;
        return String(Math.floor(m/60)).padStart(2,"0")+":"+String(m%60).padStart(2,"0");
      }).join(" ");
      return panel(w("安比高原站 · 酒店區接駁","Appi Kogen Station · Hotel loop","安比高原駅・エリアシャトル"),
        '<p>'+w("JR 安比高原站開出","JR Appi Kogen departures","JR安比高原駅発")+'<br>'+times(27)+'</p>'+
        '<p>'+w("經 ANA Crowne Plaza、Appi Plaza 前往 ANA Holiday Inn Hills。","Via ANA Crowne Plaza and Appi Plaza to ANA Holiday Inn Hills.","ANAクラウンプラザ・安比プラザ経由、ホリデイインヒルズ行き。")+'</p>'+
        '<p>'+w("往車站 · ANA Holiday Inn Hills 開出","To station · ANA Holiday Inn Hills departures","駅行き・ホリデイインヒルズ発")+'<br>'+times(0)+'</p>'+
        '<p>'+w("往車站 · ANA Crowne Plaza 開出","To station · ANA Crowne Plaza departures","駅行き・ANAクラウンプラザ発")+'<br>'+times(11)+'</p>'+
        info("https://www.appi.co.jp/access-winter/"));
    }
    if(id==="tomamu" && day>="2026-12-01" && day<="2027-03-31")
      return panel(w("JR Tomamu 站接送","JR Tomamu Station pickup","JRトマム駅送迎"),
        '<p>'+w("如站前未有接駁車，可用 2 號月台專用電話聯絡酒店。","If no shuttle is waiting outside, call using the dedicated phone on platform 2.","駅前に送迎バスがいない場合は2番ホームの専用電話でお呼び出しください。")+'</p>'+info("https://www.snowtomamu.jp/winter/access/"));
    return "";
  }
  function booking(day,id,publicDay){
    const within=(start,end)=>start<=day&&day<=end;
    if(id==="iwate_kogen"&&within("2026-12-26","2027-03-28"))return by(day,2)+" "+phone("019-693-4000");
    if(id==="muica"&&within("2026-12-24","2027-03-28")&&!publicDay)return by(day,1)+" "+phone("025-773-3311");
    if(id==="meiho"&&within("2026-12-19","2027-03-31"))return by(day,2,"15:00")+" "+book("https://rental.meihoski.co.jp/bus/");
    if(id==="fujiten"&&within("2026-12-25","2027-02-28"))return by(day,0,"08:30")+" "+book("https://fujikanko-travel.rezio.shop/ja-JP/product/FK42401");
    if(id==="okuibuki"&&within("2026-12-24","2027-03-31"))return book("https://www.okuibuki.co.jp/web_reserve/#reserve_bus");
    return "";
  }
  function render(day,id,{from,to},publicDay){
    const a=identify(from),b=identify(to);
    const cards=a===b?hotel(a,id,day,true,true):hotel(a,id,day,true,false)+hotel(b,id,day,false,true);
    const action=booking(day,id,publicDay);

    return cards+regional(day,id)+(action?'<div class="shuttle-booking">'+action+'</div>':"");
  }
  return {render};
})();
if(typeof module!=="undefined")module.exports=shuttleGuide;
