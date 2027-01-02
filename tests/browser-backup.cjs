// Optional regression against a local Pages build. No external requests.
const pw = require("playwright"),
  fs = require("node:fs"),
  assert = require("node:assert/strict");
const [engine, root = "_site"] = process.argv.slice(2);
const stay = (name, start, end, pin) => ({
  id: name,
  name,
  start,
  end,
  pin,
  confirmed: true,
});
const trips = [
  {
    start: "2027-01-16",
    count: 8,
    selected: "2027-01-18",
    resort: "amihari_onsen",
    stays: [
      stay("Route Inn", "2027-01-16", "2027-01-17", [39.70069, 141.1385]),
      stay("ゆこたんの森", "2027-01-17", "2027-01-20", [39.794563, 140.951055]),
      stay("八幡平", "2027-01-20", "2027-01-23", [39.8969006, 140.9676586]),
    ],
  },
  {
    start: "2027-02-19",
    count: 5,
    selected: "2027-02-21",
    resort: "sahoro",
    stays: [
      stay(
        "Sahoro Resort Hotel",
        "2027-02-19",
        "2027-02-23",
        [43.166868, 142.813247],
      ),
    ],
  },
];
(async () => {
  const b = await pw[engine].launch({
    executablePath:
      engine === "chromium" ? process.env.CHROMIUM_PATH : undefined,
  });
  try {
    const q = await b.newPage({
      viewport: { width: 390, height: 844 },
      hasTouch: true,
    });
    let version = root;
    const errors = [];
    q.on("pageerror", (e) => errors.push(e.message));
    await q.route("**/*", (r) => {
      const u = new URL(r.request().url()),
        file = version + (u.pathname === "/" ? "/index.html" : u.pathname);
      return u.host === "site.test" && fs.existsSync(file)
        ? r.fulfill({ path: file })
        : r.abort();
    });
    await q.clock.setFixedTime(new Date("2026-12-28T15:00:00+09:00"));
    // Older builds don't expose a loading state. On the current build the
    // first save must wait for IndexedDB even if the page load already fired.
    const ready = () => q.waitForFunction(() => !planBackup.loading?.());
    await q.goto("https://site.test/");
    await ready();
    const raw = await q.evaluate((ts) => {
      if (
        !changePlans((p) => {
          p.saved = ["appi"];
          p.stays = ts.flatMap((t) => t.stays);
          p.journeys = ts.map((t, i) => ({
            id: "j" + i,
            days: Array.from({ length: t.count }, (_, j) =>
              new Date(Date.parse(t.start) + j * 86400000)
                .toISOString()
                .slice(0, 10),
            ),
            areas: [i ? "Hokkaido" : "Iwate"],
          }));
          p.trips = ts.map((t) => ({
            id: t.resort,
            resort: t.resort,
            date: t.selected,
          }));
          return true;
        })
      )
        throw Error("save");
      return localStorage.getItem(storageKey);
    }, trips);
    version = process.argv[4] || version;
    for (let i = 0; i < 3; i++) {
      await q.reload();
      await ready();
      const res = await q.evaluate(
        (old) => [
          localStorage.getItem(storageKey) === old,
          personal.journeys?.length,
          personal.stays?.length,
          personal.trips.length,
          personal.saved.length,
        ],
        raw,
      );
      console.log(engine, i, res);
      assert.deepEqual(res, [true, 2, 4, 2, 1]);
    }
    const status = () =>
      q.evaluate(() => [
        personal.trips.length,
        personal.stays.length,
        personal.journeys.length,
      ]);
    for (const corrupt of [null, "{broken"]) {
      await q.evaluate(
        (v) =>
          v === null
            ? localStorage.removeItem(storageKey)
            : localStorage.setItem(storageKey, v),
        corrupt,
      );
      await q.reload();
      await ready();
      assert.deepEqual(await status(), [2, 4, 2]);
    }
    const open = async () => {
      await q.evaluate(() => {
        applyLanguage("zh");
        openPlanner("trip");
      });
      const toggle = q.locator("#plan-backup-toggle");
      if (!(await q.locator("#plan-backups").evaluate(el => el.open))) await toggle.tap();
      await q.waitForSelector("#backup-history button");
      assert.ok(
        await q.evaluate(() => planner.scrollWidth <= planner.clientWidth + 1),
      );
    };
    await open();
    const download = q.waitForEvent("download");
    await q.locator("#backup-export").click();
    const json = fs.readFileSync(await (await download).path());
    assert.deepEqual(JSON.parse(json).plans, JSON.parse(raw));
    let allow = true;
    q.on("dialog", async (d) => {
      if (allow) await d.accept();
      else await d.dismiss();
    });
    await q.evaluate(() => {
      planner.close();
      for (let i = 0; i < 6; i++)
        changePlans((p) => {
          p.trips[0].notes = "note" + i;
          return true;
        });
      changePlans((p) => {
        p.trips = [];
        return true;
      });
    });
    await q.reload();
    await ready();
    assert.deepEqual(await status(), [0, 4, 2]);
    await open();
    assert.equal(await q.locator("#backup-history button").count(), 5);
    await q.locator("#backup-history button").nth(1).click();
    await q.locator("#review-apply").tap();
    await q.waitForFunction(() => personal.trips[0]?.notes === "note5");
    const upload = (buffer) =>
      q.setInputFiles("#backup-file", {
        name: "test.json",
        mimeType: "application/json",
        buffer,
      });
    const rejected = q.waitForEvent("dialog");
    await upload(
      Buffer.from(
        '{"format":"japan-snow-plans-v1","plans":{"trips":[null],"saved":[]}}',
      ),
    );
    await q.waitForFunction(
      () => !document.getElementById("backup-file").value,
    );
    assert.equal((await rejected).type(), "alert");
    assert.equal(await q.evaluate(() => personal.trips[0].notes), "note5");
    allow = false;
    const confirmation = q.waitForEvent("dialog");
    await upload(json);
    await q.locator("#review-apply").tap();
    assert.equal((await confirmation).type(), "confirm");
    await q.locator("#review-cancel").tap();
    assert.equal(await q.evaluate(() => personal.trips[0].notes), "note5");
    allow = true;
    // A newer save while the comparison is open must win.
    await upload(json);
    await q.waitForSelector("#review-apply");
    await q.evaluate(() => changePlans(p => {
      p.stays[0].notes = "newer";
      p.stays[1].notes = "keep";
      return true;
    }));
    await q.locator("#review-apply").tap();
    await q.waitForSelector("#trip-review", {state:"hidden"});
    assert.equal(await q.evaluate(() => personal.stays[0].notes), "newer");
    // Restore only the first stay. Keep the second stay and local ski notes.
    await upload(json);
    await q.waitForSelector("#review-apply");
    await q.locator('#review-rows [data-part="stays"] input').nth(1).uncheck();
    await q.locator('#review-rows [data-part="trips"] input').first().uncheck();
    await q.locator("#review-apply").tap();
    await q.waitForSelector("#trip-review", {state:"hidden"});
    assert.deepEqual(await q.evaluate(() => [
      personal.stays[0].notes || "", personal.stays[1].notes, personal.trips[0].notes,
    ]), ["", "keep", "note5"]);
    await open();
    await upload(json);
    await q.locator("#review-apply").tap();
    await q.waitForFunction(() => personal.trips[0]?.notes === undefined);
    assert.deepEqual(
      await q.evaluate(() => JSON.parse(localStorage.getItem(storageKey))),
      JSON.parse(raw),
    );
    // Losing localStorage leaves the independent IndexedDB copy.
    await q.evaluate(() => localStorage.clear());
    await q.reload();
    await ready();
    await q.waitForFunction(() => personal.stays?.length === 4);
    assert.deepEqual(await status(), [2, 4, 2]);
    const result = await q.evaluate(() => {
      openPlanner("trip");
      const original = Storage.prototype.setItem;
      const before = localStorage.getItem(storageKey);
      Storage.prototype.setItem = () => {
        throw new DOMException("quota", "QuotaExceededError");
      };
      const saved = changePlans((data) => {
        data.trips = [];
        return true;
      });
      Storage.prototype.setItem = original;
      return [
        saved,
        localStorage.getItem(storageKey) === before,
        personal.trips.length,
      ];
    });
    assert.deepEqual(result, [false, true, 2]);
    await q.evaluate(() => {
      const other = readPlans();
      other.saved = ["sahoro"];
      localStorage.setItem(storageKey, JSON.stringify(other));
      dispatchEvent(new PageTransitionEvent("pageshow", { persisted: true }));
    });
    assert.deepEqual(await q.evaluate(() => personal.saved), ["sahoro"]);
    assert.deepEqual(errors, []);
    await q.evaluate(() => {
      localStorage.setItem(
        storageKey + "-recovery-123456",
        JSON.stringify({
          saved: ["appi"],
          trips: [null],
          stays: personal.stays,
        }),
      );
      planner.close();
    });
    await open();
    await q.getByRole("button", { name: /舊紀錄/ }).click();
    await q.locator("#review-apply").tap();
    await q.waitForFunction(
      () =>
        personal.trips.length === 0 &&
        personal.stays.length === 4 &&
        personal.saved[0] === "appi",
    );
    assert.deepEqual(errors, []);
    // Paste a flexible itinerary into the recovered stays. A car takes
    // precedence over the underlying transit days, except on an opt-out date.
    const plans = JSON.parse(raw);
    plans.trips = [];
    plans.saved = [];
    plans.stays = [];
    plans.rentals = [{
      id: "rental", start: "2027-01-17", end: "2027-01-23",
      pickup: "09:00", drop: "19:15", origin: "morioka", destination: "morioka",
      transit: ["2027-01-18"],
    }];
    for (const j of plans.journeys)
      j.travel = Object.fromEntries(j.days.map(day => [day, { mode: "transit" }]));
    plans.driveDays = { "2027-02-23": { flight: "17:15" } };
    await open();
    await q.locator("#backup-paste").tap();
    await q.locator("#backup-code").fill(JSON.stringify({format:"japan-snow-plans-v1", plans}));
    await q.locator("#backup-merge").tap();
    await q.locator("#review-apply").tap();
    await q.reload();
    await ready();
    await open();
    assert.match(await q.innerText("#backup-history p"), /2 行程 · 4 住宿 · 1 租車/);
    const readback = await q.evaluate(() => {
      chooseDay("2027-01-16");
      const bulk = !!document.querySelector("[data-apply-mode]");
      const modes = personal.journeys[0].days.map(d => journeys.travelFor(d).mode);
      chooseDay("2027-02-23");
      const notice = document.querySelector(".flight-notice")?.innerText;
      return { bulk, modes, notice, saved: personal.saved };
    });
    assert.equal(readback.bulk, false);
    assert.deepEqual(readback.modes, ["transit", "driving", "transit", ...Array(5).fill("driving")]);
    assert.match(readback.notice, /17:15 JST.*機場/);
    assert.deepEqual(readback.saved, ["appi"]);
    assert.deepEqual(errors, []);
    // QA-099. A local history quota error must not cause rollback when
    // the primary goes missing. The fixed clock forces a revision tie by date.
    const snapshot = () => q.evaluate(() => new Promise((resolve, reject) => {
      const req = indexedDB.open("japan-snow-plans-backup", 1);
      req.onerror = () => reject(req.error);
      req.onsuccess = () => {
        const db = req.result, tx = db.transaction("plans"), store = tx.objectStore("plans");
        const latest = store.get("latest"), pinned = store.get("conflict");
        tx.onabort = () => reject(tx.error);
        tx.oncomplete = () => {
          db.close();
          const count = raw => JSON.parse(raw).journeys?.length || 0;
          resolve({
            visible: personal.journeys?.length || 0,
            primary: count(localStorage.getItem(storageKey)),
            local: count(JSON.parse(localStorage.getItem(storageKey + "-versions"))[0].raw),
            latest: count(latest.result),
            pinned: (pinned.result || []).map(v => count(v.raw)),
          });
        };
      };
    }));
    await q.evaluate(() => {
      planner.close();
      changePlans(p => { p.journeys.pop(); return true; });
    });
    assert.equal((await snapshot()).latest, 1);
    await q.evaluate(journey => {
      const write = Storage.prototype.setItem;
      Storage.prototype.setItem = function(key, value) {
        if (key === storageKey + "-versions") throw new DOMException("Test", "QuotaExceededError");
        return write.call(this, key, value);
      };
      try {
        changePlans(p => { p.journeys.push(journey); return true; });
      } finally {
        Storage.prototype.setItem = write;
      }
    }, plans.journeys[1]);
    assert.deepEqual(await snapshot(), { visible:2, primary:2, local:1, latest:2, pinned:[] });
    await q.evaluate(() => localStorage.removeItem(storageKey));
    await q.reload();
    await ready();
    const expected = { visible:2, primary:2, local:2, latest:2, pinned:[1,2] };
    assert.deepEqual(await snapshot(), expected);
    for (let i = 1; i <= 7; i++) {
      await q.evaluate(n => changePlans(p => { p.saved = ["favourite" + n]; return true; }), i);
      assert.deepEqual(await snapshot(), expected);
    }
    await q.reload();
    await ready();
    assert.deepEqual(await snapshot(), expected);
    await open();
    await q.locator("#backup-protected button").first().tap();
    await q.locator("#review-cancel").tap();
    assert.deepEqual(await snapshot(), expected);
    await q.getByRole("button", { name: /解除版本保護/ }).tap();
    assert.deepEqual(await snapshot(), { ...expected, pinned:[] });
    assert.deepEqual(errors, []);
    console.log(engine, "PASS");
  } finally {
    await b.close();
  }
})();
