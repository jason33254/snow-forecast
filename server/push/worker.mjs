import { buildPushPayload } from "@block65/webcrypto-web-push";

const b64 = (bytes) =>
  btoa(String.fromCharCode(...new Uint8Array(bytes)))
    .replaceAll("+", "-")
    .replaceAll("/", "_")
    .replace(/=+$/, "");
export async function keys(subject) {
  const pair = await crypto.subtle.generateKey(
    { name: "ECDSA", namedCurve: "P-256" },
    true,
    ["sign", "verify"],
  );
  return {
    subject,
    publicKey: b64(await crypto.subtle.exportKey("raw", pair.publicKey)),
    privateKey: (await crypto.subtle.exportKey("jwk", pair.privateKey)).d,
  };
}
export function validate({ subscription, events }, now = Date.now()) {
  const { endpoint, keys } = subscription;
  const u = new URL(endpoint);
  if (
    u.protocol !== "https:" ||
    u.port ||
    u.username ||
    u.password ||
    endpoint.length > 2048 ||
    !/^(fcm\.googleapis\.com|updates\.push\.services\.mozilla\.com|web\.push\.apple\.com|[a-z0-9-]+\.notify\.windows\.com)$/.test(
      u.hostname,
    ) ||
    !/^[\w-]{87}$/.test(keys.p256dh) ||
    !/^[\w-]{22}$/.test(keys.auth) ||
    !Array.isArray(events) ||
    events.length > 150
  )
    throw Error();
  const jobs = events
    .map(({ at, lead, kind, id, lang }) => {
      if (
        !Number.isSafeInteger(at) ||
        at % 60000 ||
        at > now + 366 * 86400000 ||
        ![10, 15, 30].includes(lead) ||
        !["out", "back", "last", "both"].includes(kind) ||
        !["zh", "ja", "en"].includes(lang) ||
        !/^[a-z0-9_-]{1,80}$/i.test(id)
      )
        throw Error();
      return { at, lead, kind, id, lang, due: at - lead * 60000 };
    })
    .filter((e) => e.due > now)
    .sort((a, b) => a.due - b.due);
  return {
    subscription: { endpoint, keys: { auth: keys.auth, p256dh: keys.p256dh } },
    jobs,
  };
}
export default {
  async fetch(req, env) {
    const headers = {
      "Access-Control-Allow-Origin": env.SITE_ORIGIN,
      "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
      "Access-Control-Allow-Headers": "Content-Type",
      "Cache-Control": "no-store",
    };
    const reply = (status, data) =>
      new Response(JSON.stringify(data), { status, headers });
    if (req.headers.get("Origin") !== env.SITE_ORIGIN) return reply(403, {});
    if (req.method === "OPTIONS") return reply(200, {});
    const store = (name) => env.DEVICES.get(env.DEVICES.idFromName(name));
    if (req.method === "GET")
      return reply(200, {
        key: await (await store("vapid").fetch("https://internal/key")).text(),
      });
    if (
      req.method !== "POST" ||
      req.headers.get("Content-Type") !== "application/json" ||
      Number(req.headers.get("Content-Length")) > 32768
    )
      return reply(400, {});
    let batch;
    try {
      batch = validate(await req.json());
    } catch {
      return reply(400, {});
    }
    const device = b64(
      await crypto.subtle.digest(
        "SHA-256",
        new TextEncoder().encode(batch.subscription.endpoint),
      ),
    );
    const res = await store(device).fetch("https://internal/update", {
      method: "POST",
      body: JSON.stringify(batch),
    });
    return reply(res.status, { count: batch.jobs.length });
  },
};
export class Device {
  constructor(ctx, env) {
    this.ctx = ctx;
    this.env = env;
    this.db = ctx.storage;
  }
  async fetch(req) {
    return this.ctx.blockConcurrencyWhile(async () => {
      if (req.method === "GET") {
        let vapid = await this.db.get("vapid");
        if (!vapid) {
          vapid = await keys(this.env.SITE_ORIGIN + "/snow-forecast/");
          await this.db.put("vapid", vapid);
        }
        return new Response(
          new URL(req.url).pathname === "/key"
            ? vapid.publicKey
            : JSON.stringify(vapid),
        );
      }
      const batch = await req.json();
      await this.replace(batch);
      return new Response("ok");
    });
  }
  async replace(batch) {
    if (batch.jobs.length) {
      await this.db.put("batch", batch);
      await this.db.setAlarm(batch.jobs[0].due);
    } else {
      await this.db.deleteAlarm();
      await this.db.delete("batch");
    }
  }
  async alarm() {
    return this.ctx.blockConcurrencyWhile(async () => {
      const batch = await this.db.get("batch");
      if (!batch) return;
      const vault = this.env.DEVICES.get(this.env.DEVICES.idFromName("vapid"));
      const vapid = await (
        await vault.fetch("https://internal/signing")
      ).json();
      while (batch.jobs.length && batch.jobs[0].due <= Date.now()) {
        const event = batch.jobs[0],
          ttl = Math.floor((event.at - Date.now()) / 1000);
        if (ttl > 0) {
          const payload = await buildPushPayload(
            { data: JSON.stringify(event), options: { ttl } },
            batch.subscription,
            vapid,
          );
          const result = await fetch(batch.subscription.endpoint, {
            ...payload,
            redirect: "manual",
            signal: AbortSignal.timeout(5000),
          });
          if (result.status === 429 || result.status >= 500)
            throw Error("Push service unavailable");
          if (!result.ok) {
            batch.jobs = [];
            break;
          }
        }
        batch.jobs.shift();
        await this.db.put("batch", batch);
      }
      await this.replace(batch);
    });
  }
}
