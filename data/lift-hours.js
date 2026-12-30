// Official daytime planning windows, Japan time. A scheduled end is only a
// conservative cutoff unless the operator explicitly calls it last boarding.
const liftHours=(()=>{
  const sources={
    shizukuishi:"https://www.princehotels.co.jp/ski/shizukuishi/winter/coursemap/",
    kunimidaira:"https://www.kunimidaira.com/",
    niseko_moiwa:"https://niseko-moiwa.jp/ja/slope/",
    pippu:"https://pippu.ski/lift/",
    appi:"https://www.appi.co.jp/snow-mountain-resort/course/",
    geto:"https://www.getokogen.com/winter/02service/index.html",
    tomamu:"https://www.snowtomamu.jp/winter/ski/ski-slope/",
    kiroro:"https://www.kiroro.co.jp/ja/operating_hours/",
    teine:"https://sapporo-teine.com/snow/lift-time",
    hachimantai:"https://www.hachimantai.co.jp/winter/panorama/status/",
    hachimantai_shimokura:"https://www.hachimantai.co.jp/winter/shimokura/status/",
    amihari_onsen:"https://www.qkamura.or.jp/iwate/ski/",
    iwate_kogen:"https://iwatekogen.jp/gelande/",
    niseko:"https://www.grand-hirafu.jp/snow/maps/",
    niseko_annupuri:"https://annupuri.info/gelande/",
    niseko_village:"https://www.niseko-village.com/ja/white/lift-passes/",
    niseko_hanazono:"https://hanazononiseko.com/en/winter/resort/lift-tickets",
    sahoro:"https://sahoro-resort.com/winter/ski/course-info"
  };
  const sahoro=["サホロゴンドラ","サホロエクスプレス","第1高速リフト","第2高速リフト","第6リフト","第6ペアリフト","第7リフト","第8高速リフト"];
  // Never infer a beginner route from proximity or select the latest lift
  // at a resort. These are specific runs or upper-mountain access lines.
  const targets={
    appi:{green:"安比ゴンドラ",summit:"安比ゴンドラ"}, // Yamabato from summit
    geto:{green:"第2ペアリフト",summit:"第1ゴンドラ"},
    tomamu:{green:"ニポチェア",summit:"雲海ゴンドラ"},
    kiroro:{green:"ファミリーリフト",summit:"キロロゴンドラ"},
    teine:{green:"パラダイスリフト",summit:"サミットエクスプレス"},
    // South Road along No.1: /download/g_map.pdf (legacy layout).
    // Both remain listed on the current lift/course board. Require same-day hours.
    sahoro:{green:"第1高速リフト",summit:"サホロゴンドラ"},
    // The Sunshine chair is the top chair on the East side.
    shizukuishi:{green:"初級ロマンスリフト",summit:"サンシャインリフト"},
    niseko_moiwa:{green:"第2ペアリフト",summit:"クワッドリフト"},
    pippu:{green:"第2リフト"},
    hachimantai:{green:"ファミリーリフト"},
    hachimantai_shimokura:{summit:"第3ペアリフト"},
    amihari_onsen:{summit:"第3ペアリフト"},
    iwate_kogen:{summit:"ゴンドラ"},
    niseko:{green:"エースファミリークワッド",summit:"キング第４シングル"},
    niseko_annupuri:{green:"ドリーム第1クワッド",summit:"ジャンボ第4ペア"},
    niseko_hanazono:{green:"HANAZONOシンフォニーゴンドラ",summit:"花園第3クワッド フード付"},
    niseko_village:{green:"バンザイチェア",summit:"ワンダーランドチェアA・B"}
  };
  // General operating windows are context only. Never feed these or the
  // night-only intervals into the selected lift's daytime ski estimate.
  function context(id,date){
    const within=(a,b)=>date>=a&&date<=b;
    const night=within("2026-12-12","2027-03-22");
    if(id==="sahoro"&&within("2026-12-01","2027-04-04")){
      const extended=within("2026-12-19","2027-03-22")&&
        ([0,6].includes(new Date(date).getUTCDay())||
        ["2027-01-01","2027-01-11","2027-02-11","2027-02-23","2027-03-22"].includes(date));
      return {area:extended?"09:00–18:00":"09:00–16:00"};
    }
    if(id==="iwate_kogen"&&within("2026-12-12","2027-03-31"))
      return {area:"08:30–17:00",night:within("2026-12-26","2027-03-07")?"17:00–21:00":null};
    if(id==="amihari_onsen"&&within("2026-12-26","2027-03-28"))return {};
    if(["hachimantai","hachimantai_shimokura"].includes(id)&&within("2026-12-28","2027-03-22"))
      return {area:"08:40–16:00",reference:id==="hachimantai"?
        {"センタークワッド":"08:40–16:00","ファミリーリフト":"08:40–16:00","第2ペアリフト":"09:00–15:30","第1ペアリフト":"10:00–15:00"}:
        {"第1トリプルリフト":"08:40–16:00","第2ペアリフト":"08:40–16:00","第3ペアリフト":"08:40–16:00"}};
    if(id==="niseko_village"&&within("2026-11-28","2027-04-04"))
      return {area:"08:30–16:00",night:night?"16:00–19:00":null};
    if(id==="niseko_annupuri"&&within("2026-11-28","2027-05-05"))
      return {area:night?"08:30–19:30":date<"2026-12-12"?"08:30–16:00":date<"2027-04-05"?"08:30–16:30":"09:00–16:00"};
    if(id==="niseko"&&night){
      const lifts=["エースゴンドラ(10人乗り)","エースファミリークワッド","キングホリデーペア"];
      if(date<="2027-03-07")lifts.push("キングゴンドラ(8人乗り)");
      return {night:"16:00–19:00",lifts};
    }
    if(id==="niseko_hanazono"&&night)return {nightEnd:"19:00",lifts:["HANAZONOシンフォニーゴンドラ"]};
    return null;
  }
  const kunimidaira=["第1ペアリフト","第2リフト"];
  function schedule(id,date){
    const rows=[];
    const between=(a,b)=>date>=a&&date<=b;
    const add=(name,start,end,last)=>rows.push({name,hours:[start,end],last});
    if(id==="amihari_onsen"&&date==="2026-12-26")add("第1ペアリフトA","08:30","16:00");
    // Opening-day bulletin supersedes the regular rotation.
    if(id==="hachimantai"&&date==="2026-12-27")add("センタークワッド","08:40","15:30","15:30");
    // https://niseko-moiwa.jp/ja/lift-pass/ and /wp-content/themes/moiwa-ja/images/slopemap.pdf
    if(id==="niseko_moiwa"&&between("2026-11-28","2027-04-04")){
      add("第1ペアリフト","08:30","15:30");
      add("第2ペアリフト","08:30","15:30");
      if(between("2026-12-19","2027-03-21"))add("クワッドリフト","09:00","15:00");
    }
    // Prince's 2026–27 mountain_map.jpg supplies the dates. All close by sundown.
    // Prince Lift has no published hours. Do not copy its neighbours' times.
    if(id==="shizukuishi"&&between("2026-12-19","2027-03-22")){
      // The R lift's last uphill boarding is earlier than its last descent.
      rows.push({name:"ロープウェー",hours:["08:30","16:00"],last:"15:30",lastDown:"16:00"});
      add("雫石高速リフト","08:30","16:30");
      add("初級ロマンスリフト","08:35","16:30");
      add("サンシャインリフト","09:00","16:30");
      add("パラダイスリフト","08:40","16:30");
    }
    // The Kunimidaira opening bulletin supersedes the original December dates.
    if(id==="kunimidaira"&&between("2026-12-31","2027-03-22")){
      for(const name of kunimidaira)add(name,"08:30","16:30");
    }
    // https://pippu.ski/course/ and /news/2026/12/553/ (night skiing from 12/28).
    if(id==="pippu"&&between("2026-12-23","2027-02-28")){
      add("第2リフト","09:00",date<"2026-12-28"?"16:00":"20:30");
      add("第6リフト","09:00","15:45");
    }
    if(id==="appi"&&between("2026-12-12","2027-03-28")){
      const early=date<"2026-12-19";
      add("安比ゴンドラ","08:30",date<"2027-02-01"?"15:00":"15:30");
      add("セントラルクワッドリフト","08:30",early?"16:00":"17:00");
      for(const n of ["セントラル第2","セントラル第5"])add(n,"08:50",early?"15:00":"15:30");
      if(!early){
        add("ザイラークワッドリフト","08:50","15:30");
        add("ビスタクワッド","08:50","15:00");
      }
    }
    if(id==="geto"&&between("2026-11-28","2027-05-05")){
      const holiday=[0,6].includes(new Date(date).getUTCDay())||
        between("2026-12-26","2027-01-03")||["2027-01-11","2027-02-11","2027-02-23","2027-03-22"].includes(date);
      const spring=date>="2027-04-05";
      const line=(name,start,end)=>add(name,start,end,end);
      line("第1ゴンドラ",spring?"08:30":"09:00",spring||date<="2027-01-08"?"15:45":"16:00");
      if(between("2026-12-05","2027-04-04"))
        line("第1ペアリフト","08:30",holiday&&between("2026-12-12","2027-02-28")?"20:00":"16:30");
      if(spring||between("2026-12-12","2027-02-28")||(holiday&&between("2027-03-06","2027-03-22")))
        line("第2ペアリフト","08:30",spring||date<="2027-01-08"?"16:00":"16:30");
      if(holiday&&between("2026-12-05","2027-03-22"))line("第2ゴンドラ","09:15","15:15");
      if(between("2026-12-05","2027-03-28"))line("クワッドリフト","09:30","15:30");
    }
    if(id==="tomamu"&&between("2026-12-01","2027-04-05")){
      const early=date<"2026-12-26",spring=date>"2027-03-31";
      // 07:45 rides in Jan/Feb exclude skiers.
      add("雲海ゴンドラ","09:00",early||spring?"15:00":"15:30");
      if(!spring){
        add("トマムエキスプレス","09:00","15:30");
        add("パウダーエキスプレス","09:30","15:30");
        add("ロマンスチェア","09:00",early?"16:00":"16:30");
      }
      add("タワーエクスプレス","08:45",early||spring?"15:30":"18:00");
      add("ニポチェア","09:00",early?"16:00":spring?"15:30":"17:00");
    }
    if(id==="kiroro"&&between("2026-11-28","2027-05-05")){
      const early=date<"2026-12-12",spring=date>"2027-04-11",late=date>="2027-02-13";
      const end=spring?"15:00":late?"16:00":"15:30";
      for(const n of ["長峰第1エクスプレス","余市第1エクスプレス"])add(n,spring?"08:30":"09:00",end);
      if(!early&&(!spring||date==="2027-04-12"||[0,6].includes(new Date(date).getUTCDay())||
         ["2027-04-29","2027-05-03","2027-05-04","2027-05-05"].includes(date)))
        add("長峰第2エクスプレス",spring?"08:40":"09:10",end);
      if(!spring)add("センターエクスプレス","09:00",early?"15:30":date<"2027-04-01"?"19:00":"16:00");
      if(!early&&!spring){
        add("余市第2リフト","09:15",end);
        add("朝里第2リフト","09:10",late?"15:40":"15:10");
        add("キロロゴンドラ","09:00",late?"15:30":"15:00");
      }
      add("ファミリーリフト",spring?"08:30":"09:00",spring?"15:00":early?"15:30":"16:00");
      add("ゲートウェイエクスプレス (Gondola)",spring?"08:00":"08:30",spring?"15:30":late?"16:30":"16:15");
    }
    // Restrict to full winter months; the operator gives approximate opening/closing dates.
    if(id==="teine"&&between("2027-01-01","2027-02-28")){
      const early=date<"2027-01-19",feb=date>="2027-02-01";
      const end=feb?"16:00":early?"15:30":"15:45";
      add("サミットエクスプレス",date==="2027-01-01"?"06:30":"09:00",end);
      add("パラダイスリフト","09:00","16:00",early?"15:45":undefined);
      for(const n of ["パノラマ1号リフト","パノラマ2号リフト"])add(n,"09:00",end);
      add("エイトゴンドラ","09:00",feb?"16:00":"15:30");
      add("白樺第1リフト","09:00","20:00","19:40");
      for(const n of ["白樺第2リフト","白樺第3リフト","聖火台第1リフト"])add(n,"09:00","16:00");
    }
    return rows;
  }
  return {context,schedule,targets,sources,sahoro,kunimidaira};
})();
if(typeof module!=="undefined")module.exports=liftHours;
