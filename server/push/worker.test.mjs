import { test } from "node:test";
import assert from "node:assert/strict";
import { keys, validate, Device } from "./worker.mjs";
const pair = await crypto.subtle.generateKey(
  { name: "ECDH", namedCurve: "P-256" },
  true,
  ["deriveBits"],
);
const subscription = {
  endpoint: "https://web.push.apple.com/example",
  keys: {
    p256dh: Buffer.from(
      await crypto.subtle.exportKey("raw", pair.publicKey),
    ).toString("base64url"),
    auth: Buffer.from(crypto.getRandomValues(new Uint8Array(16))).toString(
      "base64url",
    ),
  },
};
const now = Date.now(),
  event = {
    at: Math.floor(now / 60000) * 60000 + 600000,
    kind: "out",
    lead: 10,
    id: "appi",
    lang: "en",
  };
test("validate subscriptions, reject untrusted endpoints and strip extras", () => {
  assert.throws(() =>
    validate({
      subscription: { ...subscription, endpoint: "https://example.org" },
      events: [],
    }),
  );
  assert.equal(validate({ subscription, events: [event] }, now).jobs.length, 0);
  assert.equal(
    validate({ subscription, events: [{ ...event, hotel: "x" }] }, now - 61000)
      .jobs[0].hotel,
    undefined,
  );
});
test("alarm encrypts payload, delivers once and removes completed jobs", async (t) => {
  const vapid = await keys("https://example.org");
  const state = new Map();
  const ctx = {
    storage: {
      get: (k) => state.get(k),
      put: (k, v) => state.set(k, v),
      delete: (k) => state.delete(k),
      setAlarm: (n) => state.set("alarm", n),
      deleteAlarm: () => state.delete("alarm"),
    },
    blockConcurrencyWhile: (fn) => fn(),
  };
  const device = new Device(ctx, {
    DEVICES: {
      idFromName: (x) => x,
      get: () => ({ fetch: () => Response.json(vapid) }),
    },
  });
  let called = 0;
  t.mock.method(globalThis, "fetch", async (url, opts) => {
    called++;
    assert.equal(url, subscription.endpoint);
    assert.equal(opts.headers["content-encoding"], "aes128gcm");
    assert.equal(Buffer.from(opts.body).includes("appi"), false);
    return new Response("", { status: 201 });
  });
  await device.replace(
    validate({ subscription, events: [event] }, now - 61000),
  );
  await device.alarm();
  await device.alarm();
  assert.equal(called, 1);
  assert.equal(state.size, 0);
});
