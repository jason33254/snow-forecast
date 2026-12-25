// Store opt-in per trip on this device. Only send the subscription and timed departures.
const busReminders = (() => {
  const endpoint = "https://snow-forecast-reminders.ming30257814.workers.dev/";
  const key = "snow-bus-push-v1";
  const w = (...args) => wording(...args);
  const stamp = (day, time) => Date.parse(day + "T" + time + ":00+09:00");
  const clock = (at) => new Date(at + 32400000).toISOString().slice(11, 16);
  const valid = (t) =>
    typeof t === "string" && /^([01]\d|2[0-3]):[0-5]\d$/.test(t);
  function departures(date, id, p, transport = tripTransport) {
    if (p.returnPlan && p.start >= p.end) return {};
    if (p.returnPlan) {
      const first = departures(date, id, { ...p, returnPlan: null }, transport);
      const second = departures(date, id, p.returnPlan, transport);
      const merged = { ...first, ...second };
      if (merged.manual)
        merged.manualFields = [
          ...(first.manual ? ["out"] : []),
          ...(second.manual ? ["back", "last"] : []),
        ];
      return merged;
    }
    const out = p.direction !== "back",
      back = p.direction !== "out";
    if (p.unavailable) return {};
    const info = transport.lookup(id, id, date, p.station, p.free);
    if (transport.guestsOnly?.(id) || !info || date < info[0] || date > info[1])
      return {
        manual: true,
        ...(out ? { out: p.manualOut } : {}),
        ...(back ? { back: p.manualBack, last: p.manualLast } : {}),
      };
    if (p.needsConfirmation || (out && back && p.start >= p.end)) return {};
    const [a, b] = p.miss || [];
    const { go, ret, last } = transport.match(info[4], p.start, p.end, a, b, p);
    const arrival = out ? go?.[1] : p.arrival;
    return {
      ...(out ? { out: b ? undefined : go?.[0] } : {}),
      ...(back ? { back: ret?.[0], last: b >= last || arrival >= last ? undefined : last } : {}),
    };
  }
  function events(day, id, values, opt, lang, now = Date.now()) {
    const list = [];
    for (const kind of ["out", "back", "last"]) {
      if (!(kind === "last" ? opt.last : opt.rides) || !valid(values[kind]))
        continue;
      const at = stamp(day, values[kind]),
        lead = opt.lead;
      if (at - lead * 60000 <= now) continue;
      if (
        kind === "last" &&
        list.at(-1)?.kind === "back" &&
        list.at(-1).at === at
      )
        list.at(-1).kind = "both";
      else list.push({ id, kind, at, lang, lead });
    }
    return list;
  }
  function pushBatch(rows, now = Date.now()) {
    return rows.filter(e => e.at <= now + 365 * 86400000 && e.at - e.lead * 60000 > now)
      .sort((a,b) => (a.at - b.at) - (a.lead - b.lead) * 60000).slice(0,150);
  }
  function acceptedCount(count, rows, now = Date.now()) {
    // The Worker drops alerts that expire in transit. Allow one minute of clock skew.
    const future = rows.filter(e => e.at - e.lead * 60000 > now + 60000);
    return Number.isInteger(count) && count >= future.length && count <= rows.length;
  }
  function describe(rows, day, r, plan) {
    const name = getResortTitle(r);
    for (const e of rows) {
      const leg = e.kind === "out" ? plan : plan.returnPlan || plan;
      const info = tripTransport.lookup(r.id, name, day, leg.station, leg.free);
      let stop = "";
      if (!tripTransport.guestsOnly?.(r.id) && info && day >= info[0] && day <= info[1]) {
        const ride = info[4][e.kind === "out" ? 0 : 1].find(x => x[0] === clock(e.at));
        stop = e.kind === "out" ? (ride?.[4] ? ride[2] : info[2])
          : tripTransport.returnStopName?.(r.id, info[2]) || info[2];
      }
      e.label = !stop ? name : e.kind === "out" ? stop+" → "+name : name+" → "+stop;
    }
    return rows;
  }
  async function saveLabels(rows) {
    // Keep localized stop names on this device, outside the push server payload.
    const cache = await caches.open("snow-bus-labels-v1");
    const path = new URL("bus-labels.json",document.baseURI);
    if (!rows.length) return cache.delete(path);
    const names = Object.fromEntries(rows.map(e=>[[e.id,e.at,e.kind,e.lang].join("/"),e.label]));
    await cache.put(path, new Response(JSON.stringify(names)));
  }
  const labels = () => ({
    out: w("去程", "Outbound", "往路"),
    back: w("回程", "Return", "復路"),
    last: w("尾班車", "Last bus", "最終便"),
    both: w("回程尾班車", "Last return", "復路最終便"),
  });
  function read() {
    try {
      const data=JSON.parse(localStorage.getItem(key));
      if (!data || typeof data!=="object" || Array.isArray(data)) return {};
      return Object.fromEntries(Object.entries(data).filter(([ref,opt])=>
        /^\d{4}-\d{2}-\d{2}\/[\w-]+$/.test(ref) && opt &&
        typeof opt.rides==="boolean" && typeof opt.last==="boolean" &&
        [10,15,30].includes(opt.lead)));
    } catch {
      return {};
    }
  }
  const field = (k, label, val) =>
    "<label>" +
    label +
    '<input type="time" data-field="' +
    k +
    '" value="' +
    (valid(val) ? val : "") +
    '"></label>';
  function panel(day, id, p) {
    const ref = day + "/" + id,
      saved = read()[ref],
      opt = saved || { rides: true, last: true, lead: 15 };
    const values = departures(day, id, p),
      names = labels();
    const rides = ["out", "back"].filter((k) => k in values);
    if (!rides.length && !saved) return "";
    const showLast = "last" in values;
    return `<details class="bus-reminders" data-ref="${ref}"><summary>${w("班次與尾班車提醒", "Bus reminders", "バス通知")} ${saved ? " · " + w("已設定", "Saved", "設定済み") : ""}</summary>
 ${values.manual ? "<p>" + w("請按官方班表填寫發車時間（日本時間）", "Enter published departures in JST", "時刻表の出発時刻を入力（日本時間）") + '</p><div class="bus-times">' + (values.manualFields ?? ["out", "back", "last"].filter((k) => k in values)).map((k) => field("manual" + k[0].toUpperCase() + k.slice(1), names[k], values[k])).join("") + "</div>" : ""}
 <label><input type=checkbox data-alert="rides" ${opt.rides ? "checked" : ""}>${rides.map((k) => names[k]).join(" / ")}</label>
 ${showLast ? '<label><input type=checkbox data-alert="last" ' + (opt.last ? "checked" : "") + ">" + names.last + "</label>" : ""}
 <label>${w("提前通知", "Notify before departure", "出発前に通知")}<select data-alert="lead">${[10, 15, 30].map((n) => '<option value="' + n + '" ' + (opt.lead === n ? "selected" : "") + ">" + n + w(" 分鐘", " min", " 分") + "</option>").join("")}</select></label>
 <div data-preview></div>
 <small>${w("僅提醒未過通知時間的班次。iPhone 請先加入主畫面並從主畫面開啟。啟用後會傳送推送訂閱、語言、雪場代號和班次時間。", "Only upcoming alerts. On iPhone, add to Home Screen and launch there. Enabling sends your subscription, language, resort ID and schedule.", "今後の通知のみ。iPhone はホーム画面に追加して起動してください。通知登録情報、言語、スキー場IDと時刻を送信します。")}</small>
 <button type="button" data-push="save">${saved ? w("更新推送", "Update alerts", "通知を更新") : w("開啟手機推送", "Enable push", "通知を許可")}</button>
 ${saved ? '<button type="button" data-push="off">' + w("取消推送", "Cancel alerts", "通知を解除") + "</button>" : ""}
 <button type="button" data-push="ics">${w("匯出日曆提醒", "Export alerts (.ics)", "カレンダー出力")}</button>
 <small role="status" data-message></small></details>`;
  }
  const utc = (ms) =>
    new Date(ms)
      .toISOString()
      .replaceAll("-", "")
      .replaceAll(":", "")
      .slice(0, 15) + "Z";
  function calendar(rows, names) {
    const lines = [
      "BEGIN:VCALENDAR",
      "VERSION:2.0",
      "PRODID:-//Japan Snow//Bus//EN",
    ];
    for (const e of rows) {
      const title = names[e.kind] + " " + clock(e.at) + " JST · " +
        (e.label || e.id).replace(/([\\,;])/g,"\\$1").replace(/\r?\n/g,"\\n");
      lines.push(
        "BEGIN:VEVENT",
        "UID:" + e.id + "-" + e.at + "-" + e.kind + "@japan-snow",
        "DTSTAMP:" + utc(Date.now()),
        "DTSTART:" + utc(e.at),
        "DURATION:PT1M",
        "SUMMARY:" + title,
        "BEGIN:VALARM",
        "ACTION:DISPLAY",
        "TRIGGER:-PT" + e.lead + "M",
        "DESCRIPTION:" + title,
        "END:VALARM",
        "END:VEVENT",
      );
    }
    return [...lines, "END:VCALENDAR", ""].join("\r\n");
  }
  let queue = Promise.resolve(),
    warning = "";
  function report(msg) {
    warning = msg;
    const el = document.getElementById("bus-sync-status");
    if (el) el.textContent = msg;
  }
  async function requestJson(ms, options = {}) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), ms);
    try {
      const response = await fetch(endpoint, { ...options, signal: controller.signal });
      if (!response.ok) throw Error("Push HTTP " + response.status);
      return await response.json();
    } finally {
      clearTimeout(timer);
    }
  }
  function forgetSubscription() {
    localStorage.removeItem(key);
    report(w("此裝置的推送已停用。如需提醒，請重新開啟通知或匯出日曆。",
      "Push is off on this device. Enable notifications again or export calendar alerts.",
      "この端末の通知は無効です。通知を再設定するかカレンダーに出力してください。"));
  }
  let revision=0;
  async function sync(options, enable) {
    const started=revision;
    if (globalThis.Notification?.permission === "denied") return forgetSubscription();
    const pending = [],
      next = {};
    for (const { date, resort: id } of personal.trips) {
      const ref = date + "/" + id,
        p = tripTransport.preferences(date, id),
        opt = options[ref];
      if (!opt || p.mode !== "transit") continue;
      const list = events(date, id, departures(date, id, p), opt, state.lang);
      if (list.length) {
        const r = state.allResorts.find(item=>item.id===id);
        pending.push(...(r ? describe(list,date,r,p) : list));
        next[ref] = opt;
      }
    }
    const reg = await navigator.serviceWorker.register("bus-sw.js");
    await navigator.serviceWorker.ready;
    let sub = await reg.pushManager.getSubscription();
    if (!sub && enable) {
      const { key } = await requestJson(8000);
      const applicationServerKey = Uint8Array.from(
        atob(key.replaceAll("-", "+").replaceAll("_", "/")),
        (c) => c.charCodeAt(0),
      );
      sub = await reg.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey,
      });
    }
    if (!sub && !enable) return forgetSubscription();
    if (!sub) throw Error();
    const rows = pushBatch(pending);
    let partial = pending.length !== rows.length;
    if (sub) {
      const { count } = await requestJson(10000, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ subscription: sub, events: rows.map(({label,...event})=>event) }),
      });
      if (!acceptedCount(count, rows)) throw Error();
      partial ||= count !== rows.length;
      try { await saveLabels(rows); } catch { /* Notifications can fall back to the ID. */ }
      if (!pending.length) await sub.unsubscribe();
    }
    // A newer edit has already moved these alerts to another date.
    if(started!==revision)return;
    localStorage.setItem(key, JSON.stringify(next));
    report(partial ? w("只同步未來 365 日內最早 150 個未到期提醒。",
      "Only the next 150 unexpired alerts within 365 days are synced.",
      "365日以内の未通知の先着150件のみ同期します。") : "");
  }
  function update(change, clear=false) {
    queue = queue
      .catch(() => {})
      .then(async () => {
        const opts = read();
        if (change) opts[change.ref] = change.value;
        if (!clear && !Object.keys(opts).length) return;
        try {
          await sync(opts, !!change?.value);
        } catch (e) {
          report(
            w(
              "推送未同步，舊提醒可能仍有效。請重試或匯出日曆。",
              "Push sync failed. Previous alerts may remain. Retry or export calendar.",
              "通知の同期に失敗。以前の通知が残る場合があります。再試行またはカレンダー出力を。",
            ),
          );
          throw e;
        }
      });
    return queue;
  }
  function refresh(before, after) {
    const opts=read();
    if(!Object.keys(opts).length)return;
    if(before){
      const moved=tripTransport.remap(opts,before,after);
      if(JSON.stringify(moved)!==JSON.stringify(opts)){
        try {
          localStorage.setItem(key,JSON.stringify(moved));
          revision++;
        } catch {
          report(w("提醒未能儲存。","Could not save reminders.","通知を保存できませんでした。"));
          return;
        }
      }
    }
    return update(null,true).catch(() => {});
  }
  function bind(node, day, r) {
    const box = node.querySelector(".bus-reminders");
    if (!box) return;
    const get = (k) => box.querySelector("[data-" + k + "]");
    const message = (msg) => (get("message").textContent = msg);
    const options = () => ({
      rides: get("alert=rides").checked,
      last: get("alert=last")?.checked ?? false,
      lead: +get("alert=lead").value,
    });
    function preview() {
      const rows = events(
        day,
        r.id,
        departures(day, r.id, tripTransport.preferences(day, r.id)),
        options(),
        state.lang,
      );
      describe(rows, day, r, tripTransport.preferences(day,r.id));
      get("preview").innerHTML = rows.length
        ? "<div><b>JST</b><b>" +
          w("通知", "Alert", "通知") +
          "</b><b>" +
          w("發車", "Bus", "発車") +
          "</b></div>" +
          rows
            .map(
              (e) =>
                "<div><span>" +
                labels()[e.kind] +
                "</span><b>" +
                clock(e.at - leadMs(e)) +
                "</b><span>" +
                clock(e.at) +
                "</span></div>",
            )
            .join("")
        : w("沒有待提醒班次", "No upcoming alerts", "通知予定なし");
      return rows;
    }
    const leadMs = (e) => e.lead * 60000;
    box.addEventListener("change", () => queueMicrotask(preview));
    preview();
    box.onclick = async (e) => {
      const action = e.target.dataset.push;
      if (!action) return;
      const rows = preview();
      if (action !== "off" && !rows.length) return;
      if (action === "ics") {
        const link = document.createElement("a");
        link.href = URL.createObjectURL(
          new Blob([calendar(rows, labels())], {
            type: "text/calendar;charset=utf-8",
          }),
        );
        link.download = "ski-bus-" + day + ".ics";
        link.click();
        setTimeout(() => URL.revokeObjectURL(link.href), 30000);
        message(
          w(
            "匯入後請核對日曆通知。班次有變時需自行更新。",
            "Verify alarms after import. Update manually after changes.",
            "取り込み後に通知を確認し、変更時は手動で更新してください。",
          ),
        );
        return;
      }
      const ios = /iPhone|iPad|iPod/.test(navigator.userAgent) ||
        (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
      if (action === "save" && ios && !navigator.standalone && !matchMedia("(display-mode: standalone)").matches)
        return message(w("請用 Safari 分享 → 加入主畫面，再從主畫面開啟以設定推送。",
          "In Safari, tap Share → Add to Home Screen, then open from there to enable alerts.",
          "Safariの共有からホーム画面に追加し、ホーム画面から開いて通知を設定してください。"));
      if (
        !("serviceWorker" in navigator) ||
        !window.PushManager ||
        !window.Notification
      )
        return message(
          w(
            "此瀏覽器未支援推送，請使用日曆。",
            "Push unavailable. Use calendar.",
            "通知非対応。カレンダーをご利用ください。",
          ),
        );
      e.target.disabled = true;
      try {
        if (
          action === "save" &&
          (await Notification.requestPermission()) !== "granted"
        ) {
          if (Notification.permission === "denied") forgetSubscription();
          return message(
            w(
              "未獲通知權限",
              "Notifications not allowed",
              "通知の許可が必要です",
            ),
          );
        }
        await update({
          ref: box.dataset.ref,
          value: action === "off" ? null : options(),
        });
        const wrap = document.createElement("div");
        wrap.innerHTML = panel(day, r.id, tripTransport.preferences(day, r.id));
        box.replaceWith(wrap.firstElementChild);
        bind(node, day, r);
        node.querySelector(".bus-reminders").open = true;
        node.querySelector("[data-message]").textContent =
          action === "off"
            ? w("已取消", "Cancelled", "解除済み")
            : warning || w("已同步", "Synced", "同期済み");
      } catch {
        message(
          warning ||
            w("未能設定通知", "Unable to set alerts", "通知設定に失敗"),
        );
      } finally {
        e.target.disabled = false;
      }
    };
  }
  return {
    events,
    calendar,
    pushBatch,
    acceptedCount,
    departures,
    panel,
    bind,
    refresh,
    get warning() {
      return warning;
    },
  };
})();
if (typeof module !== "undefined") module.exports = busReminders;
