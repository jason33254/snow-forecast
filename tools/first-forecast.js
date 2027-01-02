// The Pages build runs this small interactive forecast while downloading the
// full dashboard. Use the same rows, map geometry and translations in both.
let firstForecast = (() => {
  const el = id => document.getElementById(id);
  const controller = new AbortController();
  const options = {signal:controller.signal};
  const now = Date.now();
  const day = n => new Date(now + 9*3600000 + n*86400000).toISOString().slice(0,10);
  const dates = SNAPSHOT_META.all_dates;
  const byId = new Map(RAW_ROWS.map(row => [row[0],row]));
  // Honour a newer partial report on the first paint, before the app takes over.
  let report;
  for (const source of [OPENING_SNAPSHOT, OPENING_SNAPSHOT.partial_report]) {
    if (typeof source?.as_of !== "string") continue;
    const stamp = Date.parse(source.as_of);
    if (!(stamp <= now && now - stamp < 86400000) || stamp <= report?.stamp) continue;
    const parsed = readOpeningReport(source, byId);
    if (parsed) report = {...parsed, stamp, limited:parsed.limited ||
      (source !== OPENING_SNAPSHOT && parsed.count < byId.size)};
  }
  const open = report?.ids;
  const canFilter = !!report && (!report.limited || open.size > 0);
  let lang = "en", theme = matchMedia("(prefers-color-scheme: light)").matches ? "light" : "dark";
  let visit, tripDay, imperial=false;
  const amount = v => imperial ? Math.round(v/2.54*10)/10+" in" : v+" cm";
  try {
    imperial = localStorage.getItem("japan-snow-unit")==="imperial";
    const saved = localStorage.getItem("japan-snow-lang");
    if (["en","zh","ja"].includes(saved)) lang = saved;
    const style = localStorage.getItem("japan-snow-theme");
    if (["light","dark"].includes(style)) theme = style;
    const plans = JSON.parse(localStorage.getItem("japan-snow-plans-v1"));
    visit = plans?.trips?.filter(v => byId.has(v.resort) && /^\d{4}-\d{2}-\d{2}$/.test(v.date) && v.date >= day(0))
      .sort((a,b) => a.date.localeCompare(b.date))[0];
    // The next trip may have a stay but no selected resort.
    const today = day(0);
    tripDay = [visit?.date, ...(plans?.journeys || []).flatMap(j=>j.days),
      ...(plans?.stays || []).filter(s=>s.end>=today).map(s=>s.start<today?today:s.start)]
      .filter(d=>typeof d==="string" && /^\d{4}-\d{2}-\d{2}$/.test(d) && d>=today).sort()[0];
    if (visit && tripDay < visit.date) visit = null;
  } catch {}
  const t = I18N[lang];
  document.documentElement.lang = lang === "zh" ? "zh-Hant" : lang;
  document.documentElement.dataset.theme = theme;
  for (const node of document.querySelectorAll("[data-i18n]")) {
    const label = t[node.dataset.i18n];
    if (typeof label === "string") node.textContent = label;
  }
  for (const button of document.querySelectorAll("[data-lang]")) {
    button.classList.toggle("active-subtle",button.dataset.lang===lang);
  }
  labelControls(t, theme);
  el("quick-search").placeholder = t.shortSearch;
  el("data-timestamp").textContent = SNAPSHOT_META.generated_at_jst;
  el("opening-note").textContent = report?.limited ? t.limitedReports : report ? (open.size ? t.shortOpen : t.noneOpen) : t.openUnavailable;
  el("open-count").textContent = canFilter ? "(" + open.size + ")" : "(—)";
  el("resort-filter").querySelector('[data-filter="open"]').disabled = !canFilter;
  el("all-count").textContent = "(" + RAW_ROWS.length + ")";
  el("map-add-trip").hidden = !!visit;
  const entry = el("trip-entry");
  entry.querySelector("strong").textContent = tripDay ? t.navTrip : t.tripEntryTitle;
  entry.querySelector("small").textContent = tripDay || t.tripEntryHint;
  entry.hidden = false;
  const title = row => lang === "en" ? row[2] : lang === "zh" ? RESORT_NAMES_ZH[row[0]] || row[1] : row[1];
  const summary = document.createElement("div");
  summary.className = "card";
  summary.style.cssText = "padding:12px 16px;font-weight:700";
  if (visit) {
    const row = byId.get(visit.resort), i = dates.indexOf(visit.date);
    const name = title(row);
    entry.querySelector("small").textContent = visit.date + " · " + name;
    const snow = row[12][0][i], wind = row[17][i];
    summary.textContent = [visit.date, name, Number.isFinite(snow) && amount(snow),
      Number.isFinite(wind) && (imperial ? Math.round(wind/1.609344)+" mph" : wind+" km/h"), i<0 && t.planOutside].filter(Boolean).join(" · ");
    el("home-lead").append(summary);
  }

  const svg = el("japan-map-svg"), picker = el("pref-select");
  const first = SNAPSHOT_META.past_days;
  let openOnly = canFilter && !report.limited && (!visit || visit.date <= day(1));
  let date = dates.includes(visit?.date) ? visit.date : null;
  let pref = null, zoom = "all", pending;
  const actions = new Map();
  const prefecture = p => lang === "en" ? p.en : lang === "zh" ? PREF_NAMES_ZH[p.en] || p.ja : p.ja;
  // Keep search usable even if the main bundle is still in flight.
  const search = el("quick-search"), results = el("quick-results");
  function searchNow() {
    const query = search.value.trim().toLowerCase();
    results.replaceChildren();
    results.hidden = !query;
    if (!query) return;
    for (const row of RAW_ROWS) {
      if (openOnly && !open.has(row[0])) continue;
      const [id,ja,en,region,regionJa,area,areaJa] = row;
      if (![en,ja,RESORT_NAMES_ZH[id],region,regionJa,area,areaJa,PREF_NAMES_ZH[area]]
        .join(" ").toLowerCase().includes(query)) continue;
      const line = document.createElement("div"), button = document.createElement("button");
      line.className = "trip-line";
      button.className = "trip-name";
      button.type = "button";
      button.dataset.visit = id;
      button.textContent = title(row) + " · " + prefecture({en:area,ja:areaJa});
      const status = report?.statuses[id] || "unknown";
      const badge = document.createElement("span");
      badge.className = "ski-status " + status;
      badge.textContent = t["ski_" + status];
      line.append(button, badge);
      results.append(line);
      if (results.childElementCount === 10) break;
    }
    if (!results.childElementCount) results.textContent = t.noMatches;
  }
  search.addEventListener("input", searchNow, options);
  search.addEventListener("keydown", event => {
    if (event.isComposing) return;
    if (event.key === "Escape") { search.value = ""; searchNow(); }
    if (event.key === "Enter") { event.preventDefault(); results.querySelector("button")?.click(); }
  }, options);
  function draw() {
    const start = date ? dates.indexOf(date) : first;
    const end = date ? start+1 : first+7;
    const peaks = new Map(), areas = new Set();
    let count = 0;
    for (const row of RAW_ROWS) {
      if (openOnly && !open.has(row[0])) continue;
      areas.add(row[5]);
      count++;
      const values = row[12][0].slice(start,end);
      if (!values.every(Number.isFinite)) continue;
      const snow = Math.round(10*values.reduce((sum,v)=>sum+v,0))/10;
      peaks.set(row[5], Math.max(peaks.get(row[5]) || 0,snow));
    }
    const max = Math.max(1,...peaks.values());
    const selected = JAPAN_PREFECTURES.find(p => p.en === pref);
    const box = selected ? computeMultiPrefViewBox([pref]) : ZOOM_PRESETS[zoom];
    svg.setAttribute("viewBox",box.join(" "));
    el("map-legend-title").textContent = date || t.tfForecast;
    el("map-legend-max").textContent = amount(max);
    el("timeframe-summary-hint").textContent = date || dates[first].slice(5)+" – "+dates[end-1].slice(5)+" JST";
    picker.replaceChildren(new Option(t.allPrefectures,""));
    el("map-breadcrumb").textContent = selected ? prefecture(selected) : prefectureSummary(lang, areas.size, count);
    svg.innerHTML = JAPAN_PREFECTURES.map(p => {
      const snow = peaks.get(p.en);
      if (snow !== undefined) picker.add(new Option(prefecture(p)+(p.en===pref?"":" · "+amount(snow)),p.en,false,p.en===pref));
      const pct = snow ? Math.round(16+52*snow/max) : 11;
      const fill = snow === undefined ? "var(--map-land-muted)" : "color-mix(in srgb, var(--accent) "+pct+"%, var(--map-land))";
      return '<path class="pref-shape '+(snow===undefined?"no-resorts":"has-resorts")+'" data-pref="'+p.en+
        '" d="'+p.d+'" fill="'+fill+'" stroke="var(--map-land-stroke)" stroke-width="0.8"/>';
    }).join("");
    for (const button of document.querySelectorAll("[data-filter],[data-tf],[data-zoom]")) {
      const d = button.dataset;
      const active = d.filter ? (d.filter==="open")===openOnly :
        d.zoom ? !pref && d.zoom===zoom : d.tf===(date===day(0)?"today":date===day(1)?"tomorrow":!date?"forecast":"trip");
      button.setAttribute("aria-pressed",String(active));
      button.classList.toggle(d.zoom?"active-subtle":"active",active);
    }
  }
  function choose(name) {
    pref = name || null;
    zoom = "all";
    actions.set("area",()=>selectPrefecture(pref));
    draw();
  }
  picker.addEventListener("change",()=>choose(picker.value),options);
  svg.addEventListener("click",event=>{
    const p = event.target.closest(".has-resorts");
    if (p) choose(p.dataset.pref);
  },options);
  document.addEventListener("click",event=>{
    const button = event.target.closest("button");
    if (!button) return;
    const d = button.dataset;
    if (d.visit && results.contains(button)) {
      const row = byId.get(d.visit);
      search.value = "";
      searchNow();
      choose(row[5]);
      // The full app replaces the results. Replay through its normal visit handler.
      actions.set("area",()=>{
        el("quick-results").append(button);
        button.click();
      });
      return;
    }
    if (d.filter) {
      openOnly = d.filter==="open";
      searchNow();
      actions.set("filter",()=>button.click());
    } else if (d.zoom) {
      pref = null;
      zoom = d.zoom;
      actions.set("area",()=>button.click());
    } else if (["today","tomorrow","forecast"].includes(d.tf)) {
      const next = d.tf==="forecast" ? null : day(d.tf==="today"?0:1);
      if (next && !dates.includes(next)) return;
      date = next;
      actions.set("date",()=>button.click());
    } else {
      if (button.matches("[data-view],[data-panel],[data-lang],[data-tf],#more-dates,#source-toggle,#compare-start")) pending = button;
      return;
    }
    draw();
  },options);
  draw();
  // Keep the initial map available if a cached page links to an expired bundle.
  const retry = () => {
    const button = document.createElement("button");
    button.className = "icon-btn";
    button.textContent = t.openRetry;
    button.onclick = () => location.reload();
    el("home-lead").prepend(button);
  };
  window.addEventListener("error",e=>{
    if (e.target?.id==="dashboard-app") retry();
  },{capture:true,signal:controller.signal});
  return () => {
    controller.abort();
    summary.remove();
    queueMicrotask(()=>{
      for (const act of actions.values()) act();
      if (el("quick-search").value) el("quick-search").dispatchEvent(new Event("input"));
      if (pending?.isConnected) pending.click();
    });
  };
})();
