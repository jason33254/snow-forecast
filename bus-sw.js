self.addEventListener("push", (e) => {
  const { at, id, kind, lang } = e.data.json();
  const names = {
    zh: ["去程", "回程", "尾班車", "回程尾班車"],
    en: ["Outbound", "Return", "Last bus", "Last return"],
    ja: ["往路", "復路", "最終便", "復路最終便"],
  };
  const time = new Date(at + 9 * 3600000).toISOString().slice(11, 16);
  e.waitUntil(
    (async () => {
      let body = id.replaceAll("_", " ").toUpperCase();
      try {
        const cache = await caches.open("snow-bus-labels-v1");
        const response = await cache.match(new URL("bus-labels.json", self.registration.scope));
        if (response) body = (await response.json())[[id,at,kind,lang].join("/")] || body;
      } catch { /* Still deliver the scheduled alert if storage was cleared. */ }
      return self.registration.showNotification(
        names[lang][["out", "back", "last", "both"].indexOf(kind)] +
          " · " +
          time +
          " JST",
        {
          body,
          data: { day: new Date(at + 32400000).toISOString().slice(0, 10) },
          tag: id + at,
          icon: "bus-icon.png",
        },
      );
    })(),
  );
});
self.addEventListener("notificationclick", (e) => {
  e.notification.close();
  e.waitUntil(
    clients.openWindow(
      new URL(
        "./?open=my-trips&day=" + e.notification.data.day,
        self.registration.scope,
      ).href,
    ),
  );
});

// Only the Pages builder fills in this public shell manifest. Never cache
// arbitrary request URLs, location searches, routes, push payloads or API data.
const tripShell = null;
if (tripShell) {
  const root = self.registration.scope;
  const prefix = "snow-trips-shell:" + new URL(root).pathname + ":";
  const cacheName = prefix + tripShell.id;
  const assets = tripShell.assets.map(path => new URL(path, root).href);
  const documentURL = new URL("index.html", root).href;
  const load = url => fetch(url, {cache:"reload",credentials:"omit",redirect:"error"});
  // Some WebKit storage configurations acknowledge cache.put but return no
  // entry on the next read. Keep a separate, atomic public bundle there.
  // This database has no access to the user's plan archive.
  function disk(url, bundle) {
    return new Promise((resolve,reject)=>{
      const open=indexedDB.open(prefix+"public",1);
      open.onupgradeneeded=()=>open.result.createObjectStore("files");
      open.onerror=()=>reject(open.error);
      open.onsuccess=()=>{
        const db=open.result;
        const tx=db.transaction("files",bundle?"readwrite":"readonly");
        const store=tx.objectStore("files");
        let request;
        if(bundle){
          store.clear();
          for(const [path,body] of bundle)store.put(body,[tripShell.id,path]);
        }else request=store.get([tripShell.id,url]);
        tx.onabort=()=>reject(tx.error);
        tx.oncomplete=()=>resolve(request?.result);
        db.close();
      };
    });
  }
  const cached=async url=>{
    try { return await caches.match(url,{cacheName}); } catch { return null; }
  };
  const response=(url,bytes)=>new Response(bytes,{headers:{"Content-Type":
    (url===documentURL?"text/html":url.endsWith(".css")?"text/css":"text/javascript")+";charset=utf-8"}});
  async function read(url){
    const hit=await cached(url);
    if(hit)return hit;
    try {
      const body=await disk(url);
      if(body)return response(url,body);
    } catch {}
  }
  self.addEventListener("install", event => {
    event.waitUntil((async () => {
      const page = await load(documentURL);
      if (!page.ok) throw Error("Offline page unavailable");
      const html = await page.text();
      if (!tripShell.assets.every(path => html.includes('"' + path + '"')) ||
          !html.includes('data-trip-shell="' + tripShell.id + '"'))
        throw Error("Deployment changed during installation");
      const files = await Promise.all(assets.map(load));
      if (files.some(file => !file.ok || file.headers.get("content-type")?.includes("text/html")))
        throw Error("Incomplete dashboard");
      const fallback = html.replace("<html ", '<html data-trip-offline="true" ');
      const bundle=await Promise.all(files.map(async(file,i)=>[assets[i],await file.arrayBuffer()]));
      bundle.push([documentURL,new TextEncoder().encode(fallback).buffer]);
      try {
        const cache = await caches.open(cacheName);
        for(const [url,bytes] of bundle)await cache.put(url,response(url,bytes));
        const verified=await Promise.all(bundle.map(([url])=>cached(url)));
        if(!verified.every(file=>file?.ok))throw Error("Cache readback failed");
      } catch {
        await disk(null,bundle);
        const copies=await Promise.all(bundle.map(([url])=>disk(url)));
        if(!copies.every((body,i)=>body?.byteLength===bundle[i][1].byteLength))
          throw Error("Offline storage unavailable");
      }
      await self.skipWaiting();
    })());
  });
  self.addEventListener("activate", event => {
    event.waitUntil((async () => {
      try {
        for (const key of await caches.keys())
          if (key.startsWith(prefix) && key !== cacheName) await caches.delete(key);
      } catch {}
      await self.clients.claim();
    })());
  });
  // Inspect the serving worker's own cache. A just-activated worker can see
  // files before WebKit exposes the same entries in the page process.
  self.addEventListener("message", event => {
    if(event.data?.type !== "check-trip-shell" || !event.ports[0]) return;
    event.waitUntil((async()=>{
      let ready=false;
      try {
        const files=await Promise.all([documentURL,...assets].map(read));
        ready=files.every(file=>file?.ok);
      } finally {
        event.ports[0].postMessage({id:tripShell.id,ready});
      }
    })());
  });
  self.addEventListener("fetch", event => {
    const req = event.request;
    if (req.method !== "GET") return;
    if (assets.includes(req.url)) {
      event.respondWith(read(req.url).then(file=>file || fetch(req)));
      return;
    }
    if (req.mode !== "navigate") return;
    const url = new URL(req.url);
    url.search = "";
    if (url.href !== root && url.href !== documentURL) return;
    event.respondWith((async () => {
      const controller = new AbortController();
      const timer = setTimeout(()=>controller.abort(), 8500);
      let response;
      try {
        response = await fetch(req,{signal:controller.signal});
        if (response.ok) return response;
      } catch {} finally { clearTimeout(timer); }
      return await read(documentURL) || response || Response.error();
    })());
  });
}
