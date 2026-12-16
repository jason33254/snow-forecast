const { test } = require("node:test");
const assert = require("node:assert/strict");
const { events, departures, calendar } = require("../data/bus-reminders.js");
const transport = require("../data/trip-transport.js");
const day = "2027-01-17",
  id = "hakuba_cortina",
  opt = { rides: true, last: true, lead: 15 };
const p = { start: "09:00", end: "16:00" };
test("JST reminders leave scheduled times untouched and handle the previous UTC day", () => {
  const v = departures(day, id, p, transport);
  assert.deepEqual(v, { out: "07:57", back: "16:30", last: "17:10" });
  const rows = events(day, id, v, opt, "zh", 0);
  assert.equal(rows.length, 3);
  const ics = calendar(rows, { out: "GO", back: "BACK", last: "LAST" });
  assert.match(ics, /DTSTART:20270116T225700Z/);
  assert.match(ics, /TRIGGER:-PT15M/);
  assert.equal(events(day, id, v, opt, "zh", rows[0].at - 900000).length, 2);
});
test("last return only alerts once, missed departures disappear", () => {
  const v = departures(day, id, { ...p, miss: ["", "16:30"] }, transport);
  assert.deepEqual(
    events(day, id, v, opt, "en", 0).map((e) => e.kind),
    ["both"],
  );
  assert.deepEqual(
    events(day, id, v, { ...opt, rides: false }, "ja", 0).map((e) => e.kind),
    ["last"],
  );
  assert.equal(
    events(
      day,
      id,
      departures(day, id, { ...p, miss: ["", "17:10"] }, transport),
      opt,
      "zh",
      0,
    ).length,
    0,
  );
});
test("no guessed departure for missing or out-of-season schedules", () => {
  assert.equal(departures("2027-04-12", id, p, transport).manual, true);
  const v = departures(day, "takasu", { ...p, manualLast: "17:22" }, transport);
  assert.deepEqual(
    events(day, "takasu", v, opt, "zh", 0).map((e) => e.kind),
    ["last"],
  );
});
