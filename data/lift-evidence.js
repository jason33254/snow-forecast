// The board alone determines the cause. AMeDAS measures nearby surface wind.
const liftEvidence=(()=>{
  const stations={
    hakuba_goryu:["48141","白馬","Hakuba",701],
    niseko_annupuri:["16206","蘭越","Rankoshi",38],
    appi:["33226","岩手松尾","Iwate-Matsuo",272],
    sahoro:["20356","新得","Shintoku",177]
  };
  const labels={
    wind:["強風","Strong wind","強風"],
    heavySnow:["大雪","Heavy snow","大雪"],
    mechanical:["設備故障","Equipment failure","設備故障"],
    lowSnow:["積雪不足","Insufficient snow","積雪不足"],
    maintenance:["維修檢查","Maintenance","点検・整備"],
    unspecified:["原因未確認","Cause unconfirmed","理由未確認"],
    pending:["準備中","Opening pending","準備中"],
    closed:["營業已結束或營業時間外","Closed or outside hours","営業終了・時間外"]
  };
  function classify(raw,note=""){
    const text=raw+" "+note;
    if(/営業終了|営業時間外|営業期間外|Season Closed/i.test(text))return "closed";
    if(/営業準備中|Opening Delayed|オープン日調整中/i.test(note))return "pending";
    if(/運休|運転見合わせ|運行見合わせ/.test(raw)){
      // A pending restart time does not invalidate a confirmed stop.
      const report=text.normalize("NFKC").replace(/(?:運転|運行)?再開(?:の)?(?:予定|時刻|時間|日時|見通し)?(?:は|が)?(?:未定|不明|未確定|立っていません)/g,"");
      if(/可能性|場合|予報|予想|強風時|大雪時|恐れ|おそれ|解除|再開|ことがあります|ことがございます|may |if |forecast/i.test(report))return "unspecified";
      const causes=new Set();
      for(const sentence of report.split(/[。！？;\n]/)){
        const clause=sentence.split(/ではなく(?:て)?/).at(-1);
        if(/ではない|ではありません|ではございません|ありません|なし|によらず|ないため|not due|no wind/i.test(clause))continue;
        if(/強風|暴風|風の影響|風のため|high winds?|strong winds?/i.test(clause))causes.add("wind");
        if(/積雪不足|雪不足|insufficient snow/i.test(clause))causes.add("lowSnow");
        if(/大雪|豪雪|heavy snow/i.test(clause))causes.add("heavySnow");
        if(/故障|機械トラブル|mechanical failure/i.test(clause))causes.add("mechanical");
        if(/点検|整備|maintenance/i.test(clause))causes.add("maintenance");
      }
      return causes.size===1?[...causes][0]:"unspecified";
    }
    if(/減速|一時運休|見合わせ|下山のみ/.test(text))return "restricted";
    return raw==="運行中"?"running":"unknown";
  }
  function nearby(id,obs,now){
    const row=stations[id];
    const age=now-Date.parse(obs?.at);
    if(!row||obs?.station!==row[0]||!(age>=0&&age<2700000)||
       !Number.isFinite(obs.ms)||obs.ms<0||obs.ms>120)return null;
    return {local:row[1],en:row[2],alt:row[3],kmh:obs.ms*3.6,at:obs.at};
  }
  return {classify,labels,nearby};
})();
if(typeof module!=="undefined")module.exports=liftEvidence;
