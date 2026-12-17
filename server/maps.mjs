import {parseLink,validCid} from "../data/maps-link.mjs";

// The place tuple must carry the exact requested ID. Ignore camera positions,
// other places, scripts and any unrecognised response format.
export function embedPlace(html,cid) {
  if (!validCid(cid)) return null;
  const tuple = /\["0x[\da-f]+:0x([\da-f]{1,16})",("(?:[^"\\]|\\.)*"),\[(-?[\d.]+),(-?[\d.]+)\],"(\d+)"\],("(?:[^"\\]|\\.)*")/gi;
  for (const m of html.matchAll(tuple)) {
    if (m[5] !== cid || BigInt("0x"+m[1]).toString() !== cid) continue;
    const name = JSON.parse(m[6]).trim().slice(0,120);
    const label = JSON.parse(m[2]).slice(0,320);
    const pin = [Number(m[3]),Number(m[4])];
    if (name && pin.every(Number.isFinite)) return {pin,name,label};
  }
  return null;
}

// Never fetch a client-supplied URL or follow an arbitrary redirect.
export async function resolve(input, get=fetch) {
  const options = {redirect:"manual",signal:AbortSignal.timeout(7500)};
  let target = input;
  if (input?.short) {
    const base = {"maps.app.goo.gl":"https://maps.app.goo.gl/", "goo.gl":"https://goo.gl/maps/"};
    if (typeof input.short!=="string" || !Object.hasOwn(base,input.short) ||
        typeof input.token!=="string" || !/^[a-zA-Z0-9_-]{5,100}$/.test(input.token)) return null;
    const res = await get(base[input.short]+input.token,options);
    if (![301,302,303,307,308].includes(res.status)) return null;
    target = parseLink(res.headers.get("location"));
    if (target?.pin) return target;
  }
  if (!validCid(target?.cid)) return null;
  const res = await get("https://www.google.com/maps/embed?origin=mfe&pb=!1m3!3m2!1m1!4s"+target.cid,options);
  if (!res.ok || !res.headers.get("content-type")?.includes("text/html")) return null;
  return embedPlace(await res.text(),target.cid);
}

export default {
  async fetch(request, env={}) {
    const origin = request.headers.get("origin");
    const expected = env.SITE_ORIGIN || "https://jason33254.github.io";
    if (origin !== expected || new URL(request.url).pathname !== "/maps-place") return new Response(null,{status:403});
    const headers = {
      "Access-Control-Allow-Origin":expected, "Access-Control-Allow-Methods":"POST, OPTIONS",
      "Access-Control-Allow-Headers":"Content-Type", "Cache-Control":"no-store", "Vary":"Origin"
    };
    const fail = status => new Response(null,{status,headers});
    if (request.method==="OPTIONS") return fail(204);
    const type=request.headers.get("content-type")?.split(";")[0].trim().toLowerCase();
    if (request.method!=="POST" || type!=="application/json" || !request.body) return fail(400);
    if (Number(request.headers.get("content-length"))>512) return fail(413);
    // Enforce the byte limit even for streaming clients without Content-Length.
    let input;
    try {
      const reader=request.body.getReader(), bytes=new Uint8Array(512);
      let offset=0;
      while(true){
        const {value,done}=await reader.read();
        if(done)break;
        if(offset+value.length>bytes.length){
          reader.cancel().catch(()=>{});
          return fail(413);
        }
        bytes.set(value,offset);
        offset+=value.length;
      }
      input=JSON.parse(new TextDecoder("utf-8",{fatal:true}).decode(bytes.subarray(0,offset)));
    } catch { return fail(400); }
    try {
      const result = await resolve(input);
      return result ? Response.json(result,{headers}) : fail(422);
    } catch { return fail(502); }
  }
};
