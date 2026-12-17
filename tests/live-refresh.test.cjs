const { test } = require("node:test");
const assert = require("node:assert/strict");
const html = require("node:fs").readFileSync(
  require.resolve("../index.html"),
  "utf8",
);
const align = require("node:vm").runInNewContext(
  "(" + html.match(/function alignMetnoDates[\s\S]*?\n    }/)[0] + ")",
);
test("MET Norway dates shift across midnight without moving data onto another day", () => {
  const dates = Array.from({ length: 18 }, (_, i) =>
    new Date(Date.UTC(2026, 11, 24 + i)).toISOString().slice(0, 10),
  );
  const old = dates.slice(0, 17),
    values = old.map((_, i) => (i === 5 ? null : i));
  assert.deepEqual(align(old, dates.slice(1))(values), [
    ...values.slice(1),
    null,
  ]);
  assert.deepEqual(align(old, old)(values), values);
  assert.deepEqual(align(old, [old[5], old[0], "2027-03-01"])(values), [
    null,
    0,
    null,
  ]);
  assert.deepEqual(align(old, old)(undefined), Array(17).fill(null));
});
