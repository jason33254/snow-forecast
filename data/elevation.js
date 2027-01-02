const elevationCache = new Map();
function resortHeights(r) {
  if (!Number.isFinite(r.base_m) || !Number.isFinite(r.summit_m) || r.base_m >= r.summit_m) return null;
  return [r.base_m, Math.round((r.base_m + r.summit_m) / 2), r.summit_m];
}

function parseElevationForecast(rows, heights, dates, windData) {
  const profiles=pressureWind.columns(windData), gusts=liftWind.gusts(windData);
  const snowValue=v=>Number.isFinite(v) && v>=0 ? v : null;
  if (!Array.isArray(rows) || rows.length !== heights.length) throw new Error("Incomplete elevation response");
  const levels = heights.map(height => {
    const row = rows.find(item => item?.elevation === height);
    const offset=row?.daily?.time?.indexOf(dates[0]);
    if (!row || !row.hourly?.time || !(offset>=0) || row.utc_offset_seconds !== 32400 ||
        !dates.every((date, i) => row.daily?.time?.[offset+i] === date)) {
      throw new Error("Unexpected elevation or dates");
    }
    return row;
  });
  const offset=levels[0].daily.time.indexOf(dates[0]);
  if(levels.some(row=>row.daily.time.indexOf(dates[0])!==offset))throw new Error("Unaligned dates");
  const days = dates.map((date, index) => {
    const d=index+offset;
    const values = levels.map(({daily}) => ({
      snow: snowValue(daily.snowfall_sum?.[d]), high: daily.temperature_2m_max?.[d],
      low: daily.temperature_2m_min?.[d], code:daily.weather_code?.[d], rain: false, rainComplete: true
    }));
    const freezing = [], frames = [], intervals = [];
    // Compare the same JST hourly slots. A wet morning and snowy evening
    // alone do not indicate simultaneous rain below and snow above.
    // Point observations use 00..23 JST. Gusts and precipitation are for
    // the preceding hour, so their daily window ends at the next midnight.
    const tomorrow=new Date(Date.parse(date+"T00:00Z")+86400000).toISOString().slice(0,10);
    for (let h = 0; h <= 24; h++) {
      const i = d * 24 + h;
      const stamp = h===24 ? tomorrow+"T00:00" : date + "T" + String(h).padStart(2,"0") + ":00";
      const hours = levels.map(({hourly}) => hourly?.time?.[i] === stamp ? hourly : null);
      const zero = hours[1]?.freezing_level_height?.[i];
      if (h<24 && Number.isFinite(zero)) freezing.push(zero);
      const frame = {date:stamp, freezing:Number.isFinite(zero)?[zero]:null, split:false};
      const gust=liftWind.peak([gusts.get(stamp),
        levels[0].hourly_units?.wind_gusts_10m==="km/h" ? hours[0]?.wind_gusts_10m?.[i] : null]);
      frame.values = hours.map((hour, level) => {
        const rain = hour?.rain?.[i], showers = hour?.showers?.[i];
        if (level===0 && (rain>0 || showers>0) && hour.snowfall?.[i]===0 &&
            hours[2]?.snowfall?.[i]>0 && hours[2].rain?.[i]===0 && hours[2].showers?.[i]===0)
          frame.split=true;
        const wind=level===0 ? windVector(hour?.wind_speed_10m?.[i],hour?.wind_direction_10m?.[i])
          : pressureWind.atHeight(profiles.get(stamp),heights[level]);
        return {...wind,gust,visibility:hour?.visibility?.[i],
          code:hour?.weather_code?.[i], isDay:hour?.is_day?.[i], snow:snowValue(hour?.snowfall?.[i]), high:hour?.temperature_2m?.[i],
          rain:rain>0 || showers>0, rainComplete:Number.isFinite(rain) && Number.isFinite(showers)};
      });
      if(h<24) frames.push(frame);
      if(h>0) intervals.push(frame);
    }
    // The map must show simultaneous vectors. The table reports individual
    // maxima so an earlier summit wind event is still visible.
    const peaks=values.map((v,k)=>frames.reduce((best,frame)=>{
      const {speed}=frame.values[k];
      return Number.isFinite(speed) && (!best || speed>best.values[k].speed) ? frame : best;
    },null));
    const peakLevel=[1,2,0].find(k=>peaks[k]);
    const peak=peaks[peakLevel];
    values.forEach((v,k)=>{
      v.gust=liftWind.peak(intervals.map(f=>f.values[k].gust));
      v.rain=intervals.some(f=>f.values[k].rain);
      v.rainComplete=intervals.every(f=>f.values[k].rainComplete);
      v.partial=intervals.some(f=>!Number.isFinite(f.values[k].gust)) || frames.some(({values})=>{
        const w=values[k];
        return w.surfaceFallback || !Number.isFinite(w.speed);
      });
      const wind=peak?.values[k];
      if(wind)Object.assign(v,windVector(wind.speed,wind.bearing),{surfaceFallback:wind.surfaceFallback});
      if(peaks[k])v.maximum={...peaks[k].values[k],time:peaks[k].date.slice(11)};
    });
    return {date, values, split:intervals.some(f=>f.split), peakLevel, windTime:peak?.date.slice(11), hours:frames, freezing: freezing.length === 24
      ? [Math.min(...freezing), Math.max(...freezing)] : null};
  });
  if (!days.some(day => day.values.some(v => Number.isFinite(v.snow)))) throw new Error("Missing snowfall");
  return skiForecast.enrich(days,levels);
}

async function loadElevationForecast(r, heights, dates, entry) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 15000);
  try {
    const query = new URLSearchParams({
      latitude: heights.map(() => r.lat).join(","),
      longitude: heights.map(() => r.lon).join(","),
      elevation: heights.join(","), cell_selection: "nearest", timezone: "Asia/Tokyo",
      forecast_days: "8", past_days:"1", daily: "snowfall_sum,temperature_2m_max,temperature_2m_min,weather_code",
      hourly: "freezing_level_height,snowfall,rain,showers,temperature_2m,weather_code,wind_gusts_10m,wind_speed_10m,wind_direction_10m,is_day,visibility"
    });
    // Weather remains usable if the extra profile endpoint is unavailable.
    const [rows,windData]=await Promise.all([
      fetch("https://api.open-meteo.com/v1/forecast?" + query, {signal:controller.signal}).then(response=>{
        if (!response.ok) throw new Error("Elevation HTTP " + response.status);
        return response.json();
      }),
      pressureWind.fetchProfile(r,controller.signal).catch(error=>{
        console.warn("GFS wind profile unavailable",error);
        return null;
      })
    ]);
    entry.days = parseElevationForecast(rows, heights, dates, windData);
    entry.profileUnavailable=!entry.days.some(day=>day.values.slice(1).some(v=>v.maximum));
    entry.status = "ready";
  } catch (error) {
    entry.status = "error";
    console.warn("Elevation forecast unavailable", error);
  } finally {
    clearTimeout(timer);
    controller.abort();
  }
  if (state.selectedId === r.id && elevationCache.get(r.id) === entry) {
    onElevationLoaded();
  }
}

function ensureElevationForecast(r) {
  const heights = resortHeights(r);
  if (!heights) return;
  const cached = elevationCache.get(r.id);
  const today = japanDate();
  if (cached?.date === today && Date.now() - cached.started < 30 * 60000) return;
  const entry = {resort:r, date:today, status:"loading", started:Date.now()};
  elevationCache.set(r.id, entry);
  loadElevationForecast(r, heights, Array.from({length:7}, (_, i) => japanDate(i)), entry);
}

function profileWarning() {
  return `<div class="elev-status">${wording("高空風資料不足","Upper winds unavailable","上空の風データなし")} <button data-elev-retry>${t("openRetry")}</button></div>`;
}

function elevationPanel(r, part="both") {
  const copy = t("elevation");
  const heights = resortHeights(r);
  if (!heights) return `<p class="elev-status">${copy.unavailable}</p>`;
  const entry = elevationCache.get(r.id);
  if (entry?.status === "error") return `<div class="elev-status" role="status">${copy.error}
    <button type="button" class="icon-btn" data-elev-retry>${t("openRetry")}</button></div>`;
  if (!entry?.days) return `<div class="elev-status" role="status" aria-busy="true">${copy.loading}</div>`;

  const initialDay = Math.max(0,entry.days.findIndex(day=>day.date===state.elevationStamp?.slice(0,10)));
  const windWarning=entry.profileUnavailable?profileWarning():"";
  const mountain=`<snow-mountain data-id="${r.id}" data-heights="${heights}" data-index="${initialDay}"${part==="map"?" data-matrix-link":""}></snow-mountain>${windWarning}`;
  if(part==="map")return mountain;

  const imperial = state.unit === "imperial";
  const unit = imperial ? "in" : "cm";
  const temp = value => Number.isFinite(value) ? Math.round(imperial ? value*9/5+32 : value) + "°" : "—";
  const order = [2,1,0];
  const header = order.map(i => `<th scope="col">${copy.levels[i]}<small>${fmtElev(heights[i])}</small></th>`).join("");
  const rows = entry.days.map(({date, values, freezing, split}) => {
    const info = parseDateInfo(date);
    const range = freezing ? [...new Set(freezing.map(m => Math.max(0,Math.round(imperial ? m*3.28084 : m))))]
      .map(m => m===0 && freezing[0]<0 ? "≤0" : m.toLocaleString()).join("–") + (imperial ? " ft" : " m") : "—";
    const cells = order.map(i => {
      const v = values[i];
      const peak=v.maximum, alert=windAlert(peak?.speed);
      const peakText=peak ? windText(peak)+(peak.surfaceFallback?' <small>'+wording('近地風估算','Surface estimate','地上風推定')+'</small>':'')+'<small>'+windAlertText(alert)+' '+peak.time+'</small>' : '—';
      return `<td><div class="elev-values"><strong data-grade="${snowGrade(v.snow, "day") ?? ""}">${skiAmount(v.snow)}</strong>
        <small>${temp(v.high)} / ${temp(v.low)}</small>
        <span class="elev-phase">${weatherIcon(v,true)}</span>
        <span class="elev-max" data-wind="${alert}">${peakText}</span>${riskBadge(liftWind.grade(peak?.speed,v.gust,!v.partial))}</div></td>`;
    }).join("");
    return `<tbody data-date="${date}"><tr><th scope="rowgroup">${info.short}<small>${getDowLabel(info)}</small></th>${cells}</tr>
      <tr><td colspan="4"><div class="elev-note"><span>${copy.freezing} ${range}</span><span>${gustLabel()} ${fmtWind(values[0].gust)}</span>
        ${split ? `<b>${copy.split}</b>` : ""}</div></td></tr></tbody>`;
  }).join("");
  return `${part==="both"?mountain:windWarning}
    <section class="elev-panel">
    <div class="elev-title"><strong>${copy.title}</strong><span>Open-Meteo · JST</span></div>
    <p>${t("compareSnow")} (${unit}) · ${t("planTemp")} (${imperial ? "°F" : "°C"})</p>
    <p>${wording("各高度的全日最大小時風速及時間","Peak hourly wind and time at each elevation","標高別の最大風速とその時刻")}</p>
    <table aria-label="${copy.title}"><thead><tr><th scope="col">${copy.date}</th>${header}</tr></thead>${rows}</table>
    <p>${copy.note}</p>
  </section>`;
}
