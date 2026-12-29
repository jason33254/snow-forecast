// The device's file provider handles Drive/iCloud authentication. The site sees
// only the chosen file and never sends a trip or its password to a server.
const planCloud = (() => {
  const prefix = "snow-trips-encrypted-v1.";
  const maxSize = 16 * 1024 * 1024;
  const enc = new TextEncoder();
  const random = n => crypto.getRandomValues(new Uint8Array(n));
  async function derive(password, salt = random(16)) {
    if (password.trim().length < 10 || password.length > 256) throw Error("Password length");
    const material = await crypto.subtle.importKey("raw", enc.encode(password), "PBKDF2", false, ["deriveKey"]);
    const key = await crypto.subtle.deriveKey(
      {name:"PBKDF2", salt, iterations:600000, hash:"SHA-256"}, material,
      {name:"AES-GCM", length:256}, false, ["encrypt", "decrypt"]
    );
    return {key, salt};
  }
  async function seal(text, {key, salt}) {
    const iv = random(12);
    const cipher = await crypto.subtle.encrypt(
      {name:"AES-GCM", iv, additionalData:enc.encode(prefix)}, key, enc.encode(text)
    );
    const bytes = new Uint8Array(28 + cipher.byteLength);
    bytes.set(salt);
    bytes.set(iv, 16);
    bytes.set(new Uint8Array(cipher), 28);
    let binary = "";
    for (let i=0; i<bytes.length; i+=8192)
      binary += String.fromCharCode(...bytes.subarray(i, i+8192));
    const file = prefix + btoa(binary);
    if (file.length > maxSize) throw Error("File too large");
    return file;
  }
  async function unseal(file, password) {
    if (file.length > maxSize || !file.trim().startsWith(prefix)) throw Error("Invalid format");
    const bytes = Uint8Array.from(atob(file.trim().slice(prefix.length)), c => c.charCodeAt(0));
    if (bytes.length < 45) throw Error("Incomplete");
    const {key} = await derive(password, bytes.subarray(0,16));
    const original = await crypto.subtle.decrypt(
      {name:"AES-GCM", iv:bytes.subarray(16,28), additionalData:enc.encode(prefix)}, key, bytes.subarray(28)
    );
    return new TextDecoder("utf-8", {fatal:true}).decode(original);
  }

  const el = id => document.getElementById("cloud-" + id);
  const w = (...words) => wording(...words);
  const labels = {
    title:["雲端備份與還原","Cloud backup and restore","クラウド保存・復元"],
    help:["先加密，再選「儲存到檔案」→ iCloud Drive 或 Google Drive。還原時輸入相同密碼，再選雲端檔案。密碼不會上傳，遺失無法重設。","Encrypt, then choose Save to Files → iCloud Drive or Google Drive. To restore, enter the same password and choose the file. The password stays on this device and cannot be reset.","暗号化後に「ファイルに保存」から iCloud Drive または Google Drive を選択。復元時は同じパスワードを入力してファイルを選びます。パスワードは送信されず、再設定できません。"],
    label:["備份密碼（最少 10 個字元）","Backup password (10+ characters)","保存用パスワード（10文字以上）"],
    confirm:["我已確認雲端存有這個版本","I verified this copy in my cloud drive","クラウドへの保存を確認しました"],
    prepare:["加密行程","Encrypt trips","旅程を暗号化"],
    open:["選取雲端備份","Choose cloud file","クラウドから選択"],
    share:["儲存到檔案或雲端","Save to Files or Drive","ファイル・クラウドに保存"],
    download:["下載加密檔","Download encrypted file","暗号化ファイルをダウンロード"],
    copy:["複製加密文字","Copy encrypted text","暗号文をコピー"],
    paste:["貼上加密備份","Paste encrypted backup","暗号化バックアップを貼り付け"],
    read:["解密及預覽","Decrypt and preview","復号して確認"],
    merge:["合併並保留現有行程","Merge and keep existing trips","現在の旅程と統合"],
    replace:["取代現有行程","Replace existing trips","現在の旅程を置き換え"],
    folder:["自動備份至同步資料夾","Auto-backup to a synced folder","同期フォルダに自動保存"],
    folderHelp:["可選擇電腦上的雲端硬碟資料夾。只在此頁開啟期間，修改後另存加密版本。雲端同步狀態請到硬碟應用程式查看。","Choose a cloud drive folder on this computer. While this page stays open, changes create encrypted versions. Check sync in your drive app.","パソコンのクラウド同期フォルダを選ぶと、このページを開いている間のみ変更ごとに暗号化した別ファイルを保存します。同期状況はドライブアプリで確認してください。"],
    stop:["停止自動備份","Stop auto-backup","自動保存を停止"],
  };
  let vault, prepared, encryptedText, incoming, expected, session, timer, generation = 0;
  const report = text => { el("status").textContent = text; };
  const serialize = raw => '{"format":"' + storageKey + '","plans":' + raw + '}';
  function translate() {
    for (const [id, words] of Object.entries(labels)) el(id).textContent = w(...words);
  }
  function clearPreview() {
    generation++;
    prepared = encryptedText = incoming = expected = null;
    el("confirm").hidden = el("save").hidden = el("preview").hidden = true;
    report("");
  }
  function reset() {
    clearPreview();
    el("password").value = el("code").value = el("file").value = "";
    el("panel").open = el("text").open = false;
  }
  function passwordOK() {
    if (el("password").value.trim().length >= 10) return true;
    report(w(...labels.label));
    el("password").focus();
    return false;
  }
  const name = () => "snow-trips-" + new Date().toISOString().replace(/[:.]/g,"-") + "-" +
    Array.from(random(6), b => b.toString(16).padStart(2,"0")).join("") + ".txt";
  const changed = () => w("行程有變，請重新操作。","Trips changed. Please try again.","旅程が変更されました。やり直してください。");
  function currentFile() {
    if (!prepared || expected !== vault.current()) {
      clearPreview();
      report(changed());
      return;
    }
    return prepared;
  }
  async function processFile(source) {
    clearPreview();
    if (!passwordOK()) return;
    const run = generation;
    const password = el("password").value;
    try {
      const raw = source ? vault.current() : vault.read();
      if (!source && !raw) {
        report(w("沒有可備份的行程或收藏。","No trips or favourites to back up.","保存できる旅程やお気に入りがありません。"));
        return;
      }
      report(w("處理中…","Working…","処理中…"));
      if (source) {
        if (source.size > maxSize) throw Error();
        const parsed = vault.parse(await unseal(await source.text(), password));
        if (run !== generation) return;
        const summary = vault.count(parsed);
        incoming = parsed;
        el("preview").hidden = false;
        report(summary);
      } else {
        const text = await seal(serialize(raw), await derive(password));
        if (run !== generation) return;
        encryptedText = text;
        prepared = new File([text], name(), {type:"text/plain"});
        el("share").hidden = !navigator.canShare?.({files:[prepared]});
        el("copy").hidden = !navigator.clipboard?.writeText;
        el("save").hidden = false;
        report(w("已加密，請選擇儲存位置。","Encrypted. Choose where to save.","暗号化しました。保存先を選択してください。"));
      }
      expected = raw;
      if (expected !== vault.current()) { clearPreview(); report(changed()); }
    } catch {
      if (run !== generation) return;
      report(source
        ? w("密碼不符或備份無效，原有行程未變。","Wrong password or invalid file. Trips unchanged.","パスワードまたはファイルが不正です。旅程は変更されていません。")
        : w("未能加密。請確認行程已儲存後再試。","Encryption failed. Check local storage and try again.","暗号化できません。端末の保存状態を確認してください。"));
    }
  }
  // Share must run directly in a tap handler. Safari may discard the user
  // gesture if we wait for password derivation before opening the share sheet.
  async function send(action) {
    const file = currentFile();
    if (!file) return;
    const run = generation;
    try {
      if (action === "share") await navigator.share({files:[file]});
      else if (action === "copy") await navigator.clipboard.writeText(encryptedText);
      else {
        const a = document.createElement("a");
        a.href = URL.createObjectURL(file);
        a.download = file.name;
        a.click();
        setTimeout(() => URL.revokeObjectURL(a.href), 60000);
      }
      if (run === generation) el("confirm").hidden = false;
      if (run === generation) report(action === "copy"
        ? w("已複製，請貼到私人雲端備忘錄。","Copied. Paste into a private synced note.","コピーしました。非公開の同期メモに貼り付けてください。")
        : w("請在雲端硬碟確認檔案已同步。","Check your cloud drive to confirm sync.","クラウドで同期を確認してください。"));
    } catch (error) {
      if (run === generation) report(error.name === "AbortError"
        ? w("已取消儲存。","Save cancelled.","保存を取り消しました。")
        : w("未儲存，請嘗試其他方式。","Not saved. Try another option.","保存できません。別の方法をお試しください。"));
    }
  }

  // Desktop users can grant write access to a Drive-synced folder for this
  // page only. Neither its handle nor the non-exportable key is persisted.
  function stop() {
    session = null;
    clearTimeout(timer);
    el("stop").hidden = true;
    el("folder").hidden = false;
    el("activity").textContent = "";
  }
  async function writeVersion(active) {
    const message = el("activity");
    try {
      const raw = vault.read();
      if (!raw || !vault.tripCopy(raw)) {
        message.textContent = w("未寫入空白行程。","Skipped an empty itinerary.","空の旅程は保存しません。");
        return;
      }
      const file = await seal(serialize(raw), active.keys);
      if (active !== session || raw !== vault.current()) return;
      const handle = await active.folder.getFileHandle(name(), {create:true});
      const stream = await handle.createWritable();
      if (active !== session) { await stream.abort(); return; }
      try {
        await stream.write(file);
        await stream.close();
      } catch (error) {
        await stream.abort().catch(()=>{});
        throw error;
      }
      if (active === session) message.textContent = w("已寫入資料夾 ","Saved to folder ","フォルダ保存済み ") + new Date().toLocaleTimeString();
    } catch {
      if (active === session) message.textContent = w("未能寫入，請檢查資料夾權限。","Write failed. Check folder permissions.","フォルダへの書き込み権限を確認してください。");
    }
  }
  function saved() {
    if (prepared || incoming) { clearPreview(); report(changed()); }
    if (!session) return;
    clearTimeout(timer);
    timer = setTimeout(() => { if (session) writeVersion(session); }, 900);
  }
  function install(api) {
    vault = api;
    document.getElementById("planner").addEventListener("close", reset);
    el("panel").ontoggle = () => { if (!el("panel").open) reset(); };
    el("password").oninput = el("code").oninput = clearPreview;
    el("confirm").onclick = async () => {
      if (!currentFile()) return;
      try {
        if (!await tripHealth.acknowledge(expected)) throw Error();
        reset();
      } catch { report(changed()); }
    };
    el("prepare").onclick = () => processFile();
    el("open").onclick = () => { if (passwordOK()) el("file").click(); };
    el("file").onchange = () => {
      const file = el("file").files[0];
      el("file").value = "";
      if (file) processFile(file);
    };
    el("read").onclick = () => processFile(new Blob([el("code").value]));
    for (const action of ["share","download","copy"]) el(action).onclick = () => send(action);
    for (const action of ["merge","replace"]) el(action).onclick = () => {
      try {
        if (!incoming || expected !== vault.current()) throw Error();
        if (action === "merge") vault.merge(incoming, el("status"));
        else vault.replace(JSON.stringify(incoming), expected);
      } catch { report(changed()); }
    };
    el("auto").hidden = !window.showDirectoryPicker;
    el("stop").onclick = stop;
    el("folder").onclick = async () => {
      if (!passwordOK()) return;
      const run = generation;
      try {
        const folder = await window.showDirectoryPicker({mode:"readwrite"});
        const keys = await derive(el("password").value);
        if (run !== generation) return;
        clearPreview();
        session = {folder, keys};
        el("folder").hidden = true;
        el("stop").hidden = false;
        el("password").value = "";
        await writeVersion(session);
      } catch {
        report(w("未啟用自動備份。","Auto-backup not enabled.","自動保存は無効です。"));
      }
    };
  }
  return {install, reset, translate, saved, derive, seal, unseal};
})();
if (typeof module !== "undefined") module.exports = planCloud;
