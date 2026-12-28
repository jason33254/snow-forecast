// Keep the v1 primary readable by older tabs. Only the primary is authoritative
// when present, including an intentionally empty plan after deleting a trip.
const planBackup = (() => {
  const el = (id) => document.getElementById(id),
    w = (...args) => wording(...args);
  const key = () => storageKey + "-versions";
  let last,
    blocked = false,
    db,
    mirrorFailed = false,
    restored = false;
  const box = () => el("plan-backups");
  function notify(msg) {
    let node = el("backup-notice");
    if (!node) {
      node = document.createElement("div");
      node.id = "backup-notice";
      node.setAttribute("role", "status");
      node.className = "bus-alert";
      el("app").prepend(node);
    }
    node.textContent = msg;
  }
  function unavailable() {
    blocked = true;
    notify(
      w(
        "暫時讀不到行程。請重新載入，勿清除網站資料。",
        "Cannot read trips. Reload without clearing site data.",
        "旅程を読み込めません。サイトデータを消さずに再読み込みしてください。",
      ),
    );
  }
  function warn() {
    notify(
      w(
        "自動備份未完成，請到行程表匯出備份。",
        "Automatic backup incomplete. Export a copy in My Trips.",
        "自動バックアップ未完了。旅程表から書き出してください。",
      ),
    );
  }
  function valid(raw) {
    try {
      return typeof raw === "string" && !decodePlans(raw).damaged;
    } catch {
      return false;
    }
  }
  function history() {
    try {
      const list = JSON.parse(localStorage.getItem(key()) || "[]");
      return list
        .filter((v) => v && Number.isFinite(v.at) && valid(v.raw))
        .slice(0, 5);
    } catch {
      return [];
    }
  }
  // Older versions quarantined malformed data without offering a restore UI.
  // Show only the surviving rows, never replace a valid plan automatically.
  function salvage() {
    const copies = [];
    try {
      const prefix = storageKey + "-recovery-";
      for (const k of Object.keys(localStorage)
        .filter((k) => k.startsWith(prefix))
        .sort()
        .reverse()
        .slice(0, 10)) {
        try {
          const { data } = decodePlans(localStorage.getItem(k));
          if (
            ![
              data.journeys,
              data.trips,
              data.stays,
              data.saved,
              data.rentals,
            ].some((a) => a?.length)
          )
            continue;
          const raw = JSON.stringify(data),
            at = Number(k.slice(prefix.length));
          if (
            raw !== last &&
            Number.isFinite(at) &&
            valid(raw) &&
            safeImport(data)
          )
            copies.push({ raw, at, salvaged: true });
        } catch {}
      }
    } catch {}
    return copies;
  }
  function remember(raw) {
    blocked = false;
    if (raw === last) return;
    last = raw;
    if (raw === null) return;
    const list = history();
    if (list[0]?.raw !== raw) {
      const next = [
        { raw, at: Date.now() },
        ...list.filter((v) => v.raw !== raw),
      ];
      let count = Math.min(5, next.length);
      while (count) {
        try {
          localStorage.setItem(key(), JSON.stringify(next.slice(0, count)));
          break;
        } catch {
          count--;
        }
      }
      if (!count) warn();
    }
    mirror(raw);
  }
  // IndexedDB is independent of the localStorage quota, but clearing all
  // website data can remove both. Keep a portable file outside the browser.
  function mirror(raw) {
    if (!db) return;
    try {
      const tx = db.transaction("plans", "readwrite");
      tx.onabort = () => {
        mirrorFailed = true;
        warn();
      };
      tx.objectStore("plans").put(raw, "latest");
    } catch {
      mirrorFailed = true;
      warn();
    }
  }
  function connect() {
    let request;
    try {
      request = indexedDB.open("japan-snow-plans-backup", 1);
    } catch {
      mirrorFailed = true;
      return;
    }
    request.onupgradeneeded = () => request.result.createObjectStore("plans");
    request.onerror = request.onblocked = () => {
      mirrorFailed = true;
    };
    request.onsuccess = () => {
      db = request.result;
      db.onversionchange = () => {
        db.close();
        db = null;
        mirrorFailed = true;
      };
      const read = db.transaction("plans").objectStore("plans").get("latest");
      read.onerror = () => {
        mirrorFailed = true;
      };
      read.onsuccess = () => {
        try {
          const current = localStorage.getItem(storageKey);
          if (current === null && valid(read.result)) {
            recover(read.result);
            syncPlans();
            if (!blocked) busReminders.refresh();
          } else if (
            current === last &&
            current !== null &&
            current !== read.result
          )
            mirror(current);
        } catch {
          unavailable();
        }
      };
    };
  }
  function recover(fallback) {
    const current = localStorage.getItem(storageKey);
    if (current !== null) {
      try {
        const p = JSON.parse(current);
        // Partially valid records go through the existing row-by-row repair.
        if (
          p &&
          typeof p === "object" &&
          !Array.isArray(p) &&
          Object.keys(p).length
        )
          return;
      } catch {}
    }
    const raw = history()[0]?.raw ?? fallback;
    if (!raw) {
      if (current === null && last) throw Error("Missing primary");
      return;
    }
    if (current !== null)
      localStorage.setItem(storageKey + "-recovery-" + Date.now(), current);
    localStorage.setItem(storageKey, raw);
    restored = true;
    notify(
      w(
        "已從此裝置的自動備份還原行程。",
        "Trips restored from this device’s backup.",
        "この端末のバックアップから旅程を復元しました。",
      ),
    );
  }
  function ready() {
    return !blocked && last != null;
  }
  function guard() {
    if (blocked || (localStorage.getItem(storageKey) === null && last))
      throw Error("Reload first");
  }
  function save(data, previous) {
    const raw = JSON.stringify(data);
    if (localStorage.getItem(storageKey) !== previous)
      throw Error("Changed in another tab");
    if (previous !== null && previous !== last) remember(previous);
    try {
      localStorage.setItem(storageKey, raw);
    } catch (error) {
      // Free older snapshots before giving up. Never delete the primary.
      const versions = history();
      if (error.name !== "QuotaExceededError" || versions.length < 2)
        throw error;
      localStorage.setItem(key(), JSON.stringify(versions.slice(0, 1)));
      localStorage.setItem(storageKey, raw);
    }
    remember(raw);
  }
  function resume() {
    try {
      if (blocked || localStorage.getItem(storageKey) !== last) syncPlans();
    } catch {
      unavailable();
    }
  }
  function count(p) {
    const n = [
      p.journeys?.length || 0,
      p.trips.length,
      p.stays?.length || 0,
      p.saved.length,
    ];
    return w(
      n[0] +
        " 行程 · " +
        n[1] +
        " 滑雪日 · " +
        n[2] +
        " 住宿 · " +
        n[3] +
        " 收藏",
      n[0] +
        " trips · " +
        n[1] +
        " ski days · " +
        n[2] +
        " stays · " +
        n[3] +
        " favourites",
      "旅程 " +
        n[0] +
        " · 滑走日 " +
        n[1] +
        " · 宿泊 " +
        n[2] +
        " · お気に入り " +
        n[3],
    );
  }
  function restore(raw, expected) {
    const { data, damaged } = decodePlans(raw);
    if (damaged) throw Error("Invalid backup");
    if (
      !confirm(
        count(data) +
          "\n" +
          w(
            "還原會取代目前的行程、住宿及收藏。繼續？",
            "Replace current trips, stays and favourites?",
            "現在の旅程・宿泊・お気に入りを置き換えますか？",
          ),
      )
    )
      return;
    commit(data, expected);
  }
  function commit(data, expected, merged = false) {
    guard();
    save(data, expected);
    toggleCode(false);
    box().open = false;
    syncPlans();
    openPlanner("trip");
    personalDashboard.render();
    busReminders.refresh();
    alert(
      merged
        ? w(
            "已合併。請核對住宿、交通及提醒。",
            "Merged. Check stays, travel and reminders.",
            "統合しました。宿泊・交通・通知を確認してください。",
          )
        : w(
            "已還原。請重新核對班次及提醒。",
            "Restored. Check schedules and alerts.",
            "復元しました。時刻と通知を再確認してください。",
          ),
    );
  }
  function failed() {
    alert(
      w(
        "操作未完成。請核對備份檔、可用空間及其他分頁的變更。",
        "Could not complete. Check the file, storage and other tabs.",
        "操作できません。ファイル・空き容量・他のタブを確認してください。",
      ),
    );
  }
  function render() {
    const root = box();
    const toggle=el("plan-backup-toggle");
    toggle.textContent=w("備份","Backup","保存・復元");
    toggle.setAttribute("aria-expanded",String(root.open));
    root.querySelector("summary").textContent = w(
      "行程備份與還原",
      "Trip backup and restore",
      "旅程のバックアップと復元",
    );
    el("backup-help").textContent = w(
      "本機最多保留 5 個版本。清除網站資料可能會刪除備份。請將含住宿和備註的私人檔案儲存到「檔案」或 iCloud Drive。",
      "Up to 5 versions on this device. Clearing site data may erase them. Save a private copy including stays and notes to Files or iCloud Drive.",
      "この端末に最大5件保存。サイトデータを消すと失われます。宿泊・メモを含むファイルを安全に保管してください。",
    );
    el("backup-export").textContent = w(
      "匯出備份",
      "Export backup",
      "書き出す",
    );
    el("backup-import").textContent = w(
      "從檔案還原",
      "Restore file",
      "ファイルから復元",
    );
    el("backup-paste").textContent = w(
      "貼上行程代碼",
      "Paste trip code",
      "旅程コードを貼り付け",
    );
    el("backup-code").placeholder = w(
      "在此長按並貼上完整代碼",
      "Paste the full code here",
      "ここにコード全体を貼り付け",
    );
    el("backup-merge").textContent = w("合併行程", "Merge trips", "旅程を統合");
    if (!root.open) return;
    const list = el("backup-history");
    list.replaceChildren();
    const note = document.createElement("p");
    note.textContent = blocked ? t("storageError") : count(personal);
    if (mirrorFailed)
      note.textContent +=
        " · " +
        w(
          "額外副本不可用",
          "Secondary copy unavailable",
          "追加コピーは利用不可",
        );
    if (restored)
      note.textContent +=
        " · " + w("已自動還原", "Auto-restored", "自動復元済み");
    list.append(note);
    for (const { raw, at, salvaged } of [...history(), ...salvage()]) {
      const b = document.createElement("button");
      b.className = "icon-btn";
      b.type = "button";
      b.textContent =
        (salvaged
          ? w("舊紀錄（部分）", "Partial recovery", "旧データ（一部）")
          : raw === last
            ? w("目前", "Current", "現在")
            : w("還原", "Restore", "復元")) +
        " · " +
        new Date(at).toLocaleString() +
        " · " +
        count(JSON.parse(raw));
      b.disabled = raw === last;
      b.onclick = () => {
        try {
          restore(raw, last);
        } catch {
          failed();
        }
      };
      list.append(b);
    }
  }
  // Imported files are untrusted. Reject unsafe keys and markup in identifiers
  // before passing the data to the same decoder used on browser startup.
  function safeImport(p) {
    const record = (x) => x && typeof x === "object" && !Array.isArray(x);
    if (!record(p) || !Array.isArray(p.trips) || !Array.isArray(p.saved))
      return false;
    for (const k of ["stays", "journeys", "rentals", "lockedDays"])
      if (k in p && !Array.isArray(p[k])) return false;
    for (const k of ["transport", "flexTravel", "driveDays", "shortlists"])
      if (k in p && !record(p[k])) return false;
    if (p.rentals && drivePlan.rentals(p).length !== p.rentals.length)
      return false;
    if (
      p.journeys?.some(
        (j) =>
          !record(j) ||
          !Array.isArray(j.days) ||
          j.days.length > 366 ||
          !Array.isArray(j.areas),
      )
    )
      return false;
    if (
      p.trips.some(
        (t) => !record(t) || (t.notes != null && typeof t.notes !== "string"),
      )
    )
      return false;
    function check(value, key, depth) {
      if (depth > 12) return false;
      if (typeof value === "string")
        return (
          [
            "name",
            "notes",
            "address",
            "originName",
            "destinationName",
          ].includes(key) || !/[<>"'\x00]/.test(value)
        );
      if (!value || typeof value !== "object") return true;
      return Object.entries(value).every(
        ([k, v]) =>
          !["__proto__", "constructor", "prototype"].includes(k) &&
          !/[<>"'\x00]/.test(k) &&
          check(v, k, depth + 1),
      );
    }
    return check(p, "", 0);
  }
  function parseBackup(text) {
    if (text.length > 10 * 1024 * 1024) throw Error();
    const { format, plans } = JSON.parse(text.trim());
    if (format !== storageKey || !safeImport(plans)) throw Error();
    const { data, damaged } = decodePlans(JSON.stringify(plans));
    if (damaged) throw Error();
    return data;
  }
  function toggleCode(show) {
    el("backup-code-panel").hidden = !show;
    el("backup-paste").setAttribute("aria-expanded", String(show));
    el("backup-code-status").textContent = "";
    if (show) el("backup-code").focus();
    else el("backup-code").value = "";
  }
  function mergeCode() {
    const status = el("backup-code-status");
    let incoming;
    try {
      incoming = parseBackup(el("backup-code").value);
    } catch {
      status.textContent = w(
        "代碼無效或不完整，請重新複製整段。",
        "Invalid or incomplete code. Copy the entire block.",
        "コードが無効です。全体をコピーしてください。",
      );
      return;
    }
    try {
      const expected = localStorage.getItem(storageKey);
      if (expected !== last) {
        syncPlans();
        throw Error();
      }
      const { data, added, conflicts } = mergeTripPlans(personal, incoming);
      const skipped = conflicts.length
        ? "\n" +
          w(
            "已略過重複或重疊項目，開始日期為 ",
            "Skipped duplicate or overlapping entries starting ",
            "重複する項目の開始日 ",
          ) +
          conflicts.join(", ")
        : "";
      if (!added) {
        status.textContent =
          w(
            "沒有新項目，原有行程未變。",
            "Nothing new. Trips unchanged.",
            "追加なし。変更はありません。",
          ) + skipped;
        return;
      }
      if (!valid(JSON.stringify(data))) throw Error();
      const msg =
        w("合併後共 ", "After merging · ", "統合後 ") +
        count(data) +
        skipped +
        "\n" +
        w(
          "保留現有紀錄及收藏，確認合併？",
          "Keep existing records and favourites and merge?",
          "既存の記録とお気に入りを残して統合しますか？",
        );
      if (confirm(msg)) commit(data, expected, true);
    } catch {
      failed();
    }
  }
  function install() {
    el("backup-paste").onclick = () =>
      toggleCode(el("backup-code-panel").hidden);
    el("backup-merge").onclick = mergeCode;
    el("backup-code").oninput = () => {
      el("backup-code-status").textContent = "";
    };
    el("planner").addEventListener("close", () => toggleCode(false));
    connect();
    el("plan-backup-toggle").onclick=()=>{
      box().open=!box().open;
      el("planner").scrollTop=0;
    };
    el("planner").addEventListener("close",()=>{box().open=false});
    box().ontoggle = render;
    el("backup-export").onclick = () => {
      try {
        let raw = last;
        try {
          raw = localStorage.getItem(storageKey) ?? last;
        } catch {}
        if (!valid(raw)) throw Error();
        const a = document.createElement("a");
        a.href = URL.createObjectURL(
          new Blob(
            [JSON.stringify({ format: storageKey, plans: JSON.parse(raw) })],
            { type: "application/json" },
          ),
        );
        a.download =
          "snow-trips-" +
          new Date().toISOString().replace(/[:.]/g, "-") +
          ".json";
        a.click();
        setTimeout(() => URL.revokeObjectURL(a.href), 60000);
      } catch {
        failed();
      }
    };
    const input = el("backup-file");
    el("backup-import").onclick = () => input.click();
    input.onchange = async () => {
      const file = input.files[0],
        expected = last;
      if (!file) return;
      input.value = "";
      try {
        if (file.size > 10 * 1024 * 1024) throw Error();
        const plans = parseBackup(await file.text());
        restore(JSON.stringify(plans), expected);
      } catch {
        failed();
      }
    };
  }
  return {
    ready,
    install,
    render,
    save,
    remember,
    recover,
    guard,
    unavailable,
    resume,
  };
})();
