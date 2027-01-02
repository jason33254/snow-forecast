// Keep the v1 primary readable by older tabs. Only the primary is authoritative
// when present, including an intentionally empty plan after deleting a trip.
const planBackup = (() => {
  const el = (id) => document.getElementById(id),
    w = (...args) => wording(...args);
  const health = typeof tripHealth === "undefined" ? null : tripHealth;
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
    status();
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
  // A flexible journey has no fixed resort visits. Favourites alone must
  // never evict the last itinerary, even after many edits in an empty tab.
  const hasTrip = p => [p.journeys, p.trips, p.stays, p.rentals].some(a => a?.length);
  const tripCopy = raw => valid(raw) && hasTrip(JSON.parse(raw));
  function useful(raw) {
    if (!valid(raw)) return false;
    const data = JSON.parse(raw);
    return hasTrip(data) || data.saved.length > 0 ||
      ["driveDays", "flexTravel", "shortlists"].some(k => Object.keys(data[k] || {}).length);
  }
  const protectedKey = () => storageKey + "-protected";
  let installed = false, pending = false, archive = [], head = null, protectedCopy, savedAt, writing = 0;
  function snapshot(item) {
    return item && Number.isFinite(item.at) && valid(item.raw) ? item : null;
  }
  // Keep the v1 raw strings intact. Old snapshots have only a wall clock.
  // Increment even when the device clock is frozen or has moved backwards.
  let active, recovered, conflict = [], pinConflict = false;
  const revision = v => Number.isSafeInteger(v?.revision) && v.revision > 0
    ? v.revision : Number.isSafeInteger(v?.at) ? v.at : 0;
  function mirrorHead(raw, rows, meta) {
    if (!valid(raw)) return null;
    return rows.find(v => v.raw === raw)
      || { raw, at: Number.isFinite(meta?.at) ? meta.at : 0, revision: meta?.revision };
  }
  function itinerary(raw) {
    if (!tripCopy(raw)) return null;
    const data = JSON.parse(raw);
    delete data.saved;
    return JSON.stringify(data);
  }
  function retained() {
    try {
      return snapshot(JSON.parse(localStorage.getItem(protectedKey())));
    } catch { return null; }
  }
  function protect(item) {
    if (!item || !tripCopy(item.raw)) return;
    protectedCopy = item;
    health?.record("blank");
    try {
      localStorage.setItem(protectedKey(), JSON.stringify(item));
    } catch { warn(); }
  }
  function recoveryCopy() {
    if (conflict.length) return conflict.find(v => v.raw !== last);
    if (tripCopy(last)) return;
    return [protectedCopy, ...archive, ...history()].find(v => v && tripCopy(v.raw));
  }
  function remember(raw, edited = false) {
    if (pending) throw Error("Reading backup");
    blocked = false;
    const list = history();
    if (!edited && !recovered && raw === last && (!raw || list[0]?.raw === raw)) return;
    const previous = active;
    last = raw;
    health?.update(useful(raw) ? raw : null);
    if (!raw) return;
    if (!tripCopy(raw)) {
      const good = [previous, ...list, ...archive]
        .find(v => v && tripCopy(v.raw));
      if (good && good.raw !== protectedCopy?.raw) protect(good);
    }
    const at = Date.now();
    const known = !edited && [recovered, previous, list[0], head]
      .filter(v => v?.raw === raw).sort((a,b) => revision(b) - revision(a))[0];
    const item = active = known || {
      raw, at, revision: Math.max(at, 1 + Math.max(...[previous, head, ...list, ...archive].map(revision))),
    };
    recovered = null;
    savedAt = list[0]?.raw === raw && revision(list[0]) === revision(item) ? item.at : null;
    if (!savedAt) {
      const next = [item, ...list.filter(v => v.raw !== raw)];
      let count = Math.min(5, next.length);
      while (count) {
        try {
          localStorage.setItem(key(), JSON.stringify(next.slice(0, count)));
          savedAt = item.at;
          break;
        } catch { count--; }
      }
      if (!count) { health?.record("write"); warn(); }
    }
    mirror(item);
    status();
  }
  function mirrorError(error) {
    health?.record("mirror",error);
    mirrorFailed = true;
    status();
  }
  // Use one read/write transaction across tabs. Do not replace the legacy
  // mirror until its contents are preserved in the independent version list.
  function mirror(item) {
    if (!db || pending) return;
    let tx;
    try {
      tx = db.transaction("plans", "readwrite");
      const store = tx.objectStore("plans");
      const old = store.get("latest"), meta = store.get("latestMeta"), history = store.get("archive");
      let next, pinned;
      writing++;
      tx.onabort = () => { writing--; mirrorError(tx.error); };
      tx.oncomplete = () => {
        writing--;
        if (next) {
          if (pinned === conflict) pinConflict = false;
          archive = next;
          head = item;
          mirrorFailed = false;
          if (last === item.raw) savedAt = item.at;
        }
        status();
      };
      history.onsuccess = () => {
        if (localStorage.getItem(storageKey) !== item.raw) return;
        const rows = Array.isArray(history.result) ? history.result.filter(snapshot).slice(0,5) : [];
        const prior = mirrorHead(old.result, rows, meta.result);
        // A stale tab must not demote a newer mirror. Keep it available
        // for review even when localStorage has been evicted independently.
        if (prior && revision(prior) > revision(item)) {
          head = prior;
          archive = rows;
          if (!conflict.length && itinerary(prior.raw) !== itinerary(item.raw)) {
            conflict = [prior, item];
            store.put(conflict, "conflict");
          }
          return;
        }
        if (pinConflict) {
          pinned = conflict;
          store.put(pinned, "conflict");
        }
        // Favourites have their own rolling history. Only distinct itinerary
        // changes should consume slots in the independent trip archive.
        const seen = new Set();
        next = [item, prior, ...rows, protectedCopy].filter(v => {
          const id = v && itinerary(v.raw);
          if (!id || seen.has(id)) return false;
          seen.add(id);
          return true;
        }).slice(0, 5);
        if (next.some((v,i) => v.raw !== rows[i]?.raw || revision(v) !== revision(rows[i])) || next.length !== rows.length)
          store.put(next, "archive");
        if (item.raw !== old.result || revision(item) !== revision(meta.result))
          store.put({at:item.at, revision:revision(item)}, "latestMeta");
        if (item.raw !== old.result) store.put(item.raw, "latest");
      };
    } catch (error) { mirrorError(error); }
  }
  function connect() {
    pending = true;
    let request, timer;
    function finish(ok, error) {
      if (!pending) return;
      clearTimeout(timer);
      pending = false;
      if (!ok) {
        health?.record(error === "timeout" ? "timeout" : "mirror",error);
        db?.close();
        db = null;
        mirrorFailed = true;
      }
      syncPlans();
      if (!blocked && !restored) health?.record(ready() ? "load" : "empty");
      if (ready()) busReminders.refresh();
      status();
    }
    // A late open must never copy a new, empty plan over a database we
    // couldn't read. Fall back to local-only storage until the next reload.
    timer = setTimeout(() => finish(false,"timeout"), 8000);
    try {
      request = indexedDB.open("japan-snow-plans-backup", 1);
    } catch (e) {
      queueMicrotask(() => finish(false,e));
      return;
    }
    request.onupgradeneeded = () => request.result.createObjectStore("plans");
    request.onerror = () => finish(false,request.error);
    request.onblocked = () => finish(false);
    request.onsuccess = () => {
      if (!pending) { request.result.close(); return; }
      db = request.result;
      db.onversionchange = () => {
        db?.close();
        db = null;
        mirrorError();
      };
      try {
        const tx = db.transaction("plans"), store = tx.objectStore("plans");
        const latest = store.get("latest"), older = store.get("archive");
        const meta = store.get("latestMeta"), pinned = store.get("conflict");
        tx.onabort = () => finish(false,tx.error);
        tx.oncomplete = () => {
          if (!pending) return;
          if (Array.isArray(older.result)) archive = older.result.filter(snapshot).slice(0, 5);
          head = mirrorHead(latest.result, archive, meta.result);
          if (head && tripCopy(head.raw) && !archive.some(v => v.raw === head.raw))
            archive.unshift(head);
          if (Array.isArray(pinned.result)) conflict = pinned.result.filter(snapshot).slice(0, 2);
          finish(true);
        };
      } catch { finish(false); }
    };
  }
  function recover() {
    protectedCopy = retained() || protectedCopy;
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
    // A resumed tab may be the sole owner of a save when storage was
    // evicted before the independent transaction could finish.
    const local = history()[0];
    // Compare an intentional clear against older versions, but when both
    // stores are gone do not let favourites displace the protected trip.
    const memory = local || head || tripCopy(last) ? snapshot(active) : null;
    const candidates = [local, memory, head].filter(Boolean);
    // With legacy equal timestamps the archive order can break a tie.
    if (local && head && archive[0]?.raw === head.raw && archive.some(v => v.raw === local.raw))
      candidates.unshift(head);
    candidates.sort((a,b) => revision(b) - revision(a));
    recovered = candidates[0] ?? archive[0] ?? protectedCopy ?? active;
    const raw = recovered?.raw ?? last;
    const alternate = candidates.find(v => v.raw !== raw && itinerary(v.raw) !== itinerary(raw));
    if (alternate && !conflict.length) {
      // Preserve both original versions across edits and reloads. Never
      // infer recency from trip counts (a deletion can be the latest save).
      conflict = [alternate, recovered];
      pinConflict = true;
    }
    if (!raw) {
      if (current === null && last) throw Error("Missing primary");
      return;
    }
    if (current !== null)
      localStorage.setItem(storageKey + "-recovery-" + Date.now(), current);
    localStorage.setItem(storageKey, raw);
    restored = true;
    health?.record("recovered");
    notify(
      w(
        "已從此裝置的自動備份還原行程。",
        "Trips restored from this device’s backup.",
        "この端末のバックアップから旅程を復元しました。",
      ),
    );
  }
  function ready() {
    return !pending && !blocked && last != null;
  }
  function guard() {
    if (pending || blocked || (localStorage.getItem(storageKey) === null && last))
      throw Error("Reload first");
  }
  function save(data, previous) {
    guard();
    const raw = JSON.stringify(data);
    if (localStorage.getItem(storageKey) !== previous) {
      health?.record("clash");
      throw Error("Changed in another tab");
    }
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
    remember(raw, true);
    health?.record("stored");
    if (installed) planCloud.saved();
  }
  function resume() {
    if (pending) return;
    try {
      if (blocked || localStorage.getItem(storageKey) !== last) syncPlans();
    } catch {
      unavailable();
    }
  }
  function count(p) {
    const journeys = p.journeys?.length || 0, stays = p.stays?.length || 0;
    const rentals = drivePlan.rentals(p).length;
    const visits = p.trips.length, saved = p.saved.length;
    return w(
      `${journeys} 行程 · ${stays} 住宿 · ${rentals} 租車 · 已安排滑雪 ${visits} 次 · ${saved} 收藏`,
      `${journeys} trips · ${stays} stays · ${rentals} rentals · ${visits} resort visits · ${saved} favourites`,
      `旅程 ${journeys} · 宿泊 ${stays} · レンタカー ${rentals} · スキー場の予定 ${visits} · お気に入り ${saved}`,
    );
  }
  function restore(raw, expected) {
    const { data, damaged } = decodePlans(raw);
    if (damaged) throw Error("Invalid backup");
    review(data,expected,false);
  }
  function review(data,expected,merging) {
    guard();
    if (last !== expected || localStorage.getItem(storageKey)!==expected)
      throw Error("Changed in another tab");
    planReview.show(personal,data,merging,count,result=>{
      try {
        if (!valid(JSON.stringify(result))) throw Error("Invalid selection");
        if (!confirm(count(result)+"\n"+w("套用所選變更？","Apply these changes?","選択した変更を適用しますか？")))return false;
        commit(result,expected,merging);
        return true;
      } catch { failed(); return true; }
    });
  }
  function commit(data, expected, merged = false) {
    guard();
    save(data, expected);
    planCloud.reset();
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
  function status() {
    if (!installed) return;
    const indicator = el("backup-state");
    const copy = !pending && !blocked && recoveryCopy();
    const when = savedAt && new Date(savedAt).toLocaleString(undefined, {
      month:"numeric", day:"numeric", hour:"2-digit", minute:"2-digit"
    });
    const info = pending ? w("正在讀取備份，暫停儲存…", "Checking backups before saving…", "バックアップの確認中は保存できません…")
      : blocked ? t("storageError")
      : writing ? w("正在備份…", "Backing up…", "バックアップ中…")
      : when ? w("上次本機備份 ", "Last local backup ", "前回の端末内保存 ") + when
      : last ? w("已儲存，備份未完成", "Saved, backup incomplete", "保存済み・バックアップ未完了")
      : w("此瀏覽器沒有行程", "No trips in this browser", "このブラウザに旅程はありません");
    indicator.textContent = info + (mirrorFailed
      ? w(" · 額外副本不可用", " · Secondary copy unavailable", " · 追加コピーは利用不可") : "");
    indicator.classList.toggle("backup-warning", !!(blocked || mirrorFailed));
    const offer = el("backup-recover");
    offer.hidden = !copy;
    if (copy) {
      offer.textContent = conflict.length
        ? w("備份版本不同，查看差異", "Backup versions differ · Review copies", "バックアップに差異があります・確認")
        : w("行程已清空，查看保留版本", "Trips empty · Review saved copy", "旅程が空です・保存版を確認");
      offer.onclick = () => {
        box().open = true;
        render();
        el("backup-protected").scrollIntoView({block:"nearest"});
      };
    }
  }
  function render() {
    status();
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
      "本機保留最近 5 個版本，另存最多 5 個行程版本。清除網站資料可能會一併刪除。以下 JSON 檔含私人資料，未加密。",
      "5 recent versions and up to 5 separate trip copies on this device. Clearing site data may erase both. JSON files below contain unencrypted personal data.",
      "端末に直近5件と旅程の別コピーを最大5件保存。サイトデータの削除で両方失われる場合があります。下のJSONには暗号化されていない個人情報が含まれます。",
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
    health?.render();
    planCloud.translate();
    for (const id of ["backup-export", "backup-import", "backup-merge", "cloud-prepare", "cloud-open", "cloud-folder", "cloud-read"])
      el(id).disabled = pending;
    if (!root.open) return;
    const list = el("backup-history");
    list.replaceChildren();
    if (pending) return;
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
    const copies = [...history(), ...salvage()];
    const extra = el("backup-protected");
    extra.replaceChildren();
    const recovery = recoveryCopy();
    const seen = new Set(copies.map(v => v.raw).filter(raw => raw !== recovery?.raw));
    for (const item of [recovery, ...conflict, protectedCopy, ...archive]) {
      if (!item || seen.has(item.raw)) continue;
      seen.add(item.raw);
      copies.push({...item, separate:true});
    }
    const expected = last;
    if (conflict.length && !blocked) {
      const keep = document.createElement("button");
      keep.className = "icon-btn";
      keep.type = "button";
      keep.textContent = w("保留目前行程，解除版本保護", "Keep current trips and unpin copies", "現在の旅程を維持し、保存版の固定を解除");
      keep.onclick = () => {
        if (last !== expected || localStorage.getItem(storageKey) !== expected) return failed();
        if (!confirm(count(personal) + "\n" + keep.textContent + "?")) return;
        conflict = [];
        pinConflict = true;
        // An explicit choice of a previously older copy is a new revision.
        remember(expected, true);
        render();
      };
      list.append(keep);
    }
    for (const {raw, at, salvaged, separate} of copies) {
      if (!separate && raw === recovery?.raw) continue;
      const b = document.createElement("button");
      b.className = "icon-btn";
      b.type = "button";
      b.textContent =
        (separate ? w("還原保留版本", "Restore saved copy", "保存版を復元")
          : salvaged
          ? w("舊紀錄（部分）", "Partial recovery", "旧データ（一部）")
          : raw === last
            ? w("目前", "Current", "現在")
            : w("還原", "Restore", "復元")) +
        " · " +
        (at ? new Date(at).toLocaleString() : w("較早版本","Earlier version","以前の版")) +
        " · " +
        count(JSON.parse(raw));
      b.disabled = raw === last;
      b.onclick = () => {
        try {
          restore(raw, expected);
        } catch {
          failed();
        }
      };
      (separate ? extra : list).append(b);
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
    merge(incoming, status);
  }
  function merge(incoming, status) {
    try {
      const expected = localStorage.getItem(storageKey);
      if (expected !== last) {
        syncPlans();
        throw Error();
      }
      if (useful(last)) {
        review(incoming,expected,true);
        return;
      }
      const {data,added}=mergeTripPlans(personal,incoming);
      if (!added) {
        status.textContent=w("沒有新項目。","No new items.","新しい項目はありません。");
        return;
      }
      if (!valid(JSON.stringify(data)) || !planReview.valid(data)) throw Error();
      if (confirm(count(data)+"\n"+w("確認匯入？","Import trips?","旅程を取り込みますか？")))
        commit(data,expected,true);
    } catch {
      failed();
    }
  }
  function install() {
    planCloud.install({
      read() {
        guard();
        if (localStorage.getItem(storageKey) !== last || !useful(last)) return;
        return last;
      },
      parse: parseBackup, count, tripCopy,
      current: () => last,
      replace: restore,
      merge
    });
    el("backup-paste").onclick = () =>
      toggleCode(el("backup-code-panel").hidden);
    el("backup-merge").onclick = mergeCode;
    el("backup-code").oninput = () => {
      el("backup-code-status").textContent = "";
    };
    el("planner").addEventListener("close", () => toggleCode(false));
    installed = true;
    connect();
    status();
    el("plan-backup-toggle").onclick=()=>{
      box().open=!box().open;
      el("planner").scrollTop=0;
    };
    el("planner").addEventListener("close",()=>{box().open=false});
    box().ontoggle = render;
    el("backup-export").onclick = () => {
      try {
        if (pending) throw Error("Reading backup");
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
    loading: () => pending,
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
