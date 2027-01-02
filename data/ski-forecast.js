// JST has no daylight-saving changes. Hourly precipitation and gusts are labelled by
// interval END, whereas temperature, visibility and wind are point samples.
const skiForecast = (() => {
  const finite=Number.isFinite;
  const stamp=(day,h)=>new Date(Date.parse(day+"T00:00Z")+h*3600000).toISOString().slice(0,16);
  const bounds={night:[-8,8], morning:[8,12], afternoon:[12,16]};
  function total(day,period,read){
    const [start,end]=bounds[period];
    let sum=0;
    for(let h=start+1;h<=end;h++){
      const cm=read(stamp(day,h));
      if(!finite(cm)||cm<0)return null;
      sum+=cm;
    }
    return Math.round(sum*1000)/1000;
  }

  function quality(v,prior){
    if(!v || !finite(v.high)||!finite(v.snow)||!v.rainComplete)return "unknown";
    if(v.rain)return v.snow>0?"mixed":"rain";
    if(v.snow>0)return v.high>=0?"wet":v.high<=-5?"powder":"fresh";
    const wet=prior.some(p=>p && (p.rain || p.high>0));
    if(v.high<0 && wet)return "ice";
    if(v.high>0)return "thaw";
    return "dry";
  }

  // Compare 3-hour daytime windows. Gates and penalty weights are planning
  // heuristics, never an assessment of safety or a prediction of lift operation.
  function best(day,now){
    let choice=null, incomplete=false, future=false;
    for(let start=8;start<=13;start++){
      const hours=day.hours.slice(start,start+4);
      if(Date.parse(hours[0].date+"+09:00")<now)continue;
      future=true;
      const samples=hours.flatMap(h=>h.values);
      const mid=hours.map(h=>h.values[1]);
      const intervals=hours.slice(1).flatMap(h=>h.values);
      if(samples.some(v=>!finite(v.speed)||!finite(v.high)||!finite(v.code)) ||
          intervals.some(v=>!finite(v.snow)||!v.rainComplete)){
        incomplete=true;continue;
      }
      const peak=Math.max(...samples.map(v=>v.speed));
      const temps=mid.map(v=>v.high);
      const min=Math.min(...temps), max=Math.max(...temps);
      const vis=samples.filter(v=>finite(v.visibility)&&v.visibility>=0).map(v=>v.visibility);
      const visibility=vis.length===samples.length?Math.min(...vis):null;
      const gusts=intervals.map(v=>v.gust).filter(v=>finite(v)&&v>=0);
      const gust=gusts.length?Math.max(...gusts):null;
      const gustIncomplete=gusts.length!==intervals.length;
      if(peak>=50 || gust>=65 || vis.some(v=>v<500) || samples.some(v=>v.high<=-25 ||
          [56,57,66,67,95,96,99].includes(v.code)) ||
          intervals.some(v=>v.snow>=3||v.rain))continue;
      const snow=mid.slice(1).reduce((sum,v)=>sum+v.snow,0);
      const penalty=peak + (gustIncomplete?10:0) + (gust>=45?15:0) + Math.max(0,-12-min)*2 + Math.max(0,max)*3 +
        snow*2 + (visibility===null?10:Math.max(0,3000-visibility)/150);
      if(!choice||penalty<choice.penalty)choice={start,peak,gust,gustIncomplete,min,max,visibility,snow,penalty};
    }
    return choice || {reason:!future?"passed":incomplete?"missing":"weather"};
  }
  function enrich(days,rows){
    const indices=rows.map(row=>new Map(row.hourly.time.map((s,i)=>[s,i])));
    const frames=new Map(days.flatMap(d=>d.hours.map(frame=>[frame.date,frame])));
    for(const day of days){
      for(const [k,v] of day.values.entries()){
        for(const period of Object.keys(bounds)){
          v[period]=total(day.date,period,s=>rows[k].hourly.snowfall?.[indices[k].get(s)]);
        }
        day.hours.forEach((frame,h)=>{
          const prior=Array.from({length:6},(_,i)=>{
            const time=stamp(day.date,h-i-1);
            const previous=frames.get(time)?.values[k];
            if(previous)return previous;
            const j=indices[k].get(time), raw=rows[k].hourly;
            return {high:raw.temperature_2m?.[j],rain:raw.rain?.[j]>0||raw.showers?.[j]>0};
          });
          frame.values[k].quality=quality(frame.values[k],prior);
        });
        v.quality=day.hours[9].values[k].quality;
      }
    }
    return days;
  }
  return {total,best,quality,enrich};
})();
if(typeof module!=="undefined")module.exports=skiForecast;

function qualityText(key){
  const labels={
    powder:["乾粉雪條件","Powder possible","パウダーの可能性"],
    fresh:["新雪","Fresh snow","新雪"],wet:["濕雪","Wet snow","湿雪"],
    mixed:["雨雪混合","Rain + snow","みぞれ"],rain:["降雨","Rain","雨"],
    ice:["再結冰風險","Refreeze risk","再凍結注意"],thaw:["融雪風險","Thaw possible","融雪注意"],
    dry:["無新雪","No new snow","新雪なし"],unknown:["資料不足","No data","データ不足"]
  };
  return wording(...(labels[key]||labels.unknown));
}

function snowPeriods(){
  return {
    snow:wording("全日","Daily","日計"),
    night:wording("夜間新雪","Overnight","夜間の新雪"),
    morning:wording("上午","Morning","午前"),
    afternoon:wording("下午","Afternoon","午後")
  };
}
const periodTimes={snow:"00–24",night:"16–08",morning:"08–12",afternoon:"12–16"};

function skiAmount(cm){
  if(!Number.isFinite(cm))return "—";
  const amount=state.unit==="imperial"?cm/2.54:cm;
  return amount>0 && amount<.1?"<0.1":fmtSnow(cm,false);
}

function skiDaySummary(day,resort,now,hours){
  const choice=skiForecast.best(day,now);
  const status=typeof openingStatus==="function"?openingStatus(resort.id):"unknown";
  const time=h=>String(h).padStart(2,"0")+":00";
  const caution={
    passed:wording("今天已無完整的 3 小時時段","No full 3-hour window left today","本日の残りは3時間未満です"),
    missing:wording("資料不足，暫不建議時段","Insufficient data for a time suggestion","データ不足で時間帯を選べません"),
    weather:wording("未有符合天氣條件的時段","No window meets the weather criteria","条件に合う時間帯なし"),
    closed:wording("目前未開放","Currently closed","現在休業中"),
    suspended:wording("目前暫停營業","Currently suspended","現在営業見合わせ")
  };
  const reason=caution[status]||caution[choice.reason];
  const wind=fmtWind;
  const visibility=choice.visibility==null?wording("能見度未知","Visibility unknown","視程不明"):
    wording("三層最低能見度","Lowest visibility across 3 levels","3地点の最低視程")+" "+(state.unit==="imperial"?(choice.visibility/1609).toFixed(1)+" mi":(choice.visibility/1000).toFixed(1)+" km");
  const note=status==="unknown"?wording("開放狀態未確認","Opening unconfirmed","営業状況未確認"):
    status==="listed"?wording("已列入開放名單，開放範圍未明","Listed open, extent unknown","営業リスト掲載・滑走範囲不明"):
    status==="partial"?wording("部分開放","Partially open","一部営業"):"";
  const start=day.hours[choice.start]?.date;
  const label=reason || time(choice.start)+"–"+time(choice.start+3);
  const link=!reason && hours.some(h=>h.date===start);
  return `<div class="ski-slot">
    <div><span>${wording("建議滑雪時段","Suggested ski window","おすすめ時間帯")}</span>
      ${link?`<button type="button" data-ski-time="${start}">${label} ›</button>`:`<strong>${label}</strong>`}</div>
    ${reason?"":`<small>${choice.peak>=30||choice.gust>=45?"⚠ "+windAlertText('watch')+" · ":""}${wording("最大風速","Peak wind","最大風速")} ${wind(choice.peak)}${choice.gust>=45?" · "+gustLabel()+" "+wind(choice.gust):""}
      · ${wording("山腰","Mid","中腹")} ${fmtTemp(choice.min)} – ${fmtTemp(choice.max)} · ${visibility}${choice.gustIncomplete?" · ⚠ "+wording("陣風資料不足","Incomplete gust data","突風データ不足"):""}</small>`}
    <small>${note?note+" · ":""}${wording("僅按天氣估算，請確認纜車及雪道公告。","Weather estimate only. Check lift and trail reports.","気象予測のみ。リフト・コースの公式情報をご確認ください。")}</small>
  </div>`;
}

function planningCard(day,resort,now,hours){
  const levels=t("elevation").levels;
  const periods=snowPeriods();
  return `<div class="ski-heading"><b>${wording("滑雪日預報","Ski day","滑走日の予報")}</b>
    <span>${parseDateInfo(day.date).short} JST</span></div>
    <table class="ski-sums"><thead><tr><th>${state.unit==="metric"?"cm":"in"}</th>
    ${[2,1,0].map(i=>`<th>${levels[i]}</th>`).join("")}</tr></thead>
    <tbody>${["night","morning","afternoon","snow"].map(p=>`<tr><th>${periods[p]} <small>${periodTimes[p]}</small></th>
      ${[2,1,0].map(i=>`<td>${skiAmount(day.values[i][p])}</td>`).join("")}</tr>`).join("")}</tbody></table>
    ${skiDaySummary(day,resort,now,hours)}
    <details class="ski-info"><summary>${wording("時段及雪質估算方法","Time windows & snow estimates","時間帯・雪質の推定方法")}</summary>
    ${wording(
      "夜間為前一天 16:00 至當天 08:00，包含已過時段的模型數值。比較 08:00–16:00 內連續 3 小時的風速、山腰氣溫、降雪及可用的能見度。排除強風、雨、大雪、極低溫、雷暴及已知能見度低於 500 米的時段。乾粉雪條件指有降雪且氣溫不高於 −5°C。近 6 小時曾下雨或高於 0°C 後降至冰點以下，提示再結冰風險。雪質為推算，無法判斷實際積雪或壓雪情況。",
      "Overnight runs from 16:00 the previous day to 08:00 and includes modelled past hours. Three-hour windows between 08:00 and 16:00 compare wind, mid temperature, snow and available visibility. High winds, rain, heavy snow, extreme cold, storms and known visibility below 500 m are excluded. Powder is possible with snow at −5°C or colder. Freezing after rain or a thaw in the last 6 hours suggests refreeze risk. Estimates cannot establish actual surface or grooming.",
      "夜間は前日16時から当日8時までの過去分を含むモデル値です。8～16時の連続3時間を風・中腹の気温・雪・利用可能な視程で比較し、強風、雨、大雪、極低温、雷、視程500m未満を除きます。降雪時に−5°C以下でパウダーの可能性、過去6時間の雨やプラス気温の後に氷点下で再凍結に注意。雪質は推定で圧雪状況は反映されません。").replace(/−5°C|0°C/g,m=>state.unit==="imperial"?(m==="0°C"?"32°F":"23°F"):m)}
    </details>`;
}
