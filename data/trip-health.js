// Diagnostics deliberately exclude trip dates, names, coordinates, URLs,
// raw error strings and backup contents. Local storage may itself be blocked.
const tripHealth = (() => {
  const el = id => document.getElementById(id);
  const w = (...args) => wording(...args);
  const build = document.documentElement.dataset.tripShell;
  const key = "japan-snow-storage-health-v1", receipt = key + "-confirmed";
  const known = new Set(["QuotaExceededError","InvalidStateError","NotAllowedError","SecurityError","AbortError","UnknownError"]);
  let entries = [], offlineReady = false, current = null, persist, lastEvent;
  let confirmed = null;
  function record(code, error) {
    const reason = known.has(error?.name) ? error.name : "";
    const row = {at:Date.now(),code,reason,version:build || "local"};
    if (lastEvent === code + reason) return;
    lastEvent = code + reason;
    entries = [row,...entries].slice(0,12);
    try { localStorage.setItem(key,JSON.stringify(entries)); } catch {}
    if (el("trip-diagnostic")?.open) diagnostics();
  }
  const messages = {
    load:["已讀取行程","Plans loaded","旅程を読み込みました"],
    empty:["未找到本機紀錄","No local record","端末に記録なし"],
    blank:["行程清空，已保留副本","Empty plan, copy retained","空の旅程・保存版あり"],
    read:["本機讀取失敗","Local read failed","端末の読み込み失敗"],
    mirror:["額外副本讀寫失敗","Secondary store failed","追加コピーの読み書き失敗"],
    timeout:["額外副本讀取逾時","Backup read timed out","追加コピーの読み込みタイムアウト"],
    busy:["讀取期間已阻止寫入","Write blocked during recovery","復元中の書き込みを防止"],
    clash:["分頁資料有變，已阻止覆寫","Stale tab write blocked","別タブの変更を保護"],
    recovered:["已從副本還原","Recovered from backup","保存版から復元"],
    repaired:["已隔離損壞資料","Damaged data isolated","破損データを隔離"],
    write:["本機寫入失敗","Local write failed","端末への保存失敗"],
    stored:["已寫入行程","Plans saved","旅程を保存しました"],
    offline:["離線頁面未就緒","Offline shell unavailable","オフライン準備未完了"],
    export:["已手動確認雲端備份","Cloud copy confirmed by you","クラウド保存を確認済み"]
  };
  try {
    const data = JSON.parse(localStorage.getItem(key));
    if (Array.isArray(data)) entries = data.filter(row => row && Number.isFinite(row.at) &&
      Object.hasOwn(messages,row.code) && (known.has(row.reason) || row.reason==="") &&
      /^(local|[a-f0-9]{16})$/.test(row.version)).slice(0,12);
  } catch {}
  const stamp = ms => new Date(ms).toLocaleString();
  function diagnostics() {
    const log = el("trip-log");
    if (!log) return;
    const db = persist == null ? "—" : persist ? w("已啟用","Granted","有効") : w("未啟用","Not granted","未許可");
    log.textContent = [
      w("網站版本 ","Site build ","サイト版 ") + (build || "local"),
      w("持久儲存 ","Persistent storage ","永続ストレージ ") + db,
      ...entries.map(v=>stamp(v.at)+" · "+w(...messages[v.code])+(v.reason?" · "+v.reason:"")+" · "+v.version)
    ].join("\n");
  }
  function offline() {
    const fallback = document.documentElement.dataset.tripOffline === "true";
    const out = !navigator.onLine || fallback;
    const banner = el("trip-offline-notice");
    banner.hidden = !out;
    if (out) banner.textContent = w(
      "離線資料 · 可以查看已儲存的行程及內置班表。天氣、路況和班次或有變動，請連線後重新載入。",
      "Offline copy · Saved plans and built-in timetables are available. Reconnect and reload for weather, road and service changes.",
      "オフライン · 保存済みの旅程と収録時刻表を表示できます。天気・道路・運行の変更は接続後に再読み込みしてください。");
    el("trip-offline-status").textContent = out ? w("離線 · 內置班表及天氣未能即時更新","Offline · Timetables and weather may be out of date","オフライン · 時刻表と天気の更新は停止中")
      : offlineReady ? w("行程及內置班表可離線查看","Trips and timetables ready offline","旅程と時刻表はオフライン対応")
      : w("離線副本未就緒","Offline copy not ready","オフライン準備中");
  }
  function checkShell() {
    const worker=navigator.serviceWorker.controller;
    if(!worker)return;
    const channel=new MessageChannel();
    const timer=setTimeout(()=>channel.port1.close(),10000);
    channel.port1.onmessage=event=>{
      clearTimeout(timer);
      channel.port1.close();
      if(worker!==navigator.serviceWorker.controller)return;
      offlineReady=event.data?.id===build && event.data?.ready===true;
      offline();
    };
    try {
      worker.postMessage({type:"check-trip-shell"},[channel.port2]);
    } catch (e) { record("offline",e); }
  }
  async function init() {
    const log = el("trip-diagnostic");
    log.ontoggle = diagnostics;
    el("trip-persist").hidden = !navigator.storage?.persist;
    el("trip-persist").onclick = async () => {
      try { persist = await navigator.storage.persist(); } catch { persist=false; }
      render();
    };
    el("trip-copy-log").hidden = !navigator.clipboard?.writeText;
    el("trip-copy-log").onclick = async () => {
      try {
        await navigator.clipboard.writeText(el("trip-log").textContent);
        el("trip-copy-log").textContent = w("已複製","Copied","コピー済み");
      } catch { el("trip-copy-log").textContent = w("請選取文字複製","Select text to copy","文字を選択してコピー"); }
    };
    el("trip-reminder").onclick = () => {
      el("plan-backups").open = true;
      el("cloud-panel").open = true;
      el("cloud-title").scrollIntoView({block:"nearest"});
    };
    window.addEventListener("offline",offline);
    window.addEventListener("online",offline);
    render();
    try { persist = await navigator.storage?.persisted?.(); render(); } catch {}
    if (!build || !navigator.serviceWorker) return;
    try {
      navigator.serviceWorker.addEventListener("controllerchange",checkShell);
      await navigator.serviceWorker.register("./bus-sw.js",{updateViaCache:"none"});
      await navigator.serviceWorker.ready;
      checkShell();
    } catch (e) { record("offline",e); }
  }
  // A file share, download or clipboard write is not evidence of cloud sync.
  // Mark only the exact version the user has explicitly checked.
  async function fingerprint(raw) {
    const digest = await crypto.subtle.digest("SHA-256",new TextEncoder().encode(raw));
    return Array.from(new Uint8Array(digest),v=>v.toString(16).padStart(2,"0")).join("");
  }
  async function update(raw) {
    current = raw;
    confirmed = null;
    render();
    if (!raw) return;
    try {
      const id = await fingerprint(raw);
      if (current !== raw) return;
      const item = JSON.parse(localStorage.getItem(receipt));
      if (item?.id===id && Number.isFinite(item.at)) confirmed=item.at;
      render();
    } catch {}
  }
  async function acknowledge(raw) {
    if (!raw || raw !== current || raw !== localStorage.getItem(storageKey)) return false;
    const id = await fingerprint(raw);
    if (raw !== current || raw !== localStorage.getItem(storageKey)) return false;
    const at = Date.now();
    localStorage.setItem(receipt,JSON.stringify({id,at}));
    confirmed = at;
    record("export");
    render();
    return true;
  }
  function render() {
    offline();
    el("trip-reminder").hidden = !current || !!confirmed;
    el("trip-reminder").textContent = w("未確認雲端備份 ›","Cloud copy unconfirmed ›","クラウド保存を確認 ›");
    el("trip-cloud-time").hidden = !confirmed;
    el("trip-cloud-time").textContent = confirmed ? w("已確認雲端備份 ","Cloud copy confirmed ","クラウド確認済み ") + stamp(confirmed) : "";
    el("trip-diagnostic-title").textContent = w("儲存診斷","Storage diagnostics","保存診断");
    el("trip-diagnostic-info").textContent = w("只在本機記錄最近 12 個事件，不含行程內容。","Last 12 events on this device. No trip details.","端末内の直近12件。旅程内容は含みません。");
    el("trip-copy-log").textContent = w("複製診斷","Copy diagnostics","診断をコピー");
    el("trip-persist").textContent = w("要求瀏覽器保留資料","Request persistent storage","データの保持をリクエスト");
    el("trip-persist").disabled = !!persist;
    diagnostics();
  }
  return {init,render,record,update,acknowledge};
})();
