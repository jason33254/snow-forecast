// Only an explicit place pin or a coordinate query can locate the stay.
// The @lat,lng part of a place URL is the viewport, sometimes kilometres away.
const point = /^(?:loc:)?\s*(-?\d+(?:\.\d+)?)\s*,\s*(-?\d+(?:\.\d+)?)\s*$/i;
const cidPattern = /^[1-9]\d{0,19}$/;
export function validCid(id) {
  return typeof id === "string" && cidPattern.test(id) && BigInt(id) < 2n**64n;
}

export function parseLink(input) {
  if (typeof input !== "string" || input.length > 4096) return null;
  let url, path;
  try {
    const links = input.match(/https:\/\/[^\s<>「」【】]+/gi);
    if (links?.length !== 1) return null;
    const before = input.slice(0,input.indexOf(links[0]));
    if (before && !/[\s(<「【：]$/.test(before)) return null;
    let link = links[0].replace(/[.,。。，、）]+$/u,"");
    if (before.endsWith("(")) link = link.replace(/\)$/, "");
    url = new URL(link);
    path = decodeURIComponent(url.pathname);
  } catch { return null; }
  if (url.protocol !== "https:" || url.port || url.username || url.password) return null;
  const host = url.hostname;
  if (host === "maps.app.goo.gl" || host === "goo.gl") {
    const match = host === "goo.gl" ? /^\/maps\/([a-zA-Z0-9_-]{5,100})\/?$/.exec(path)
      : /^\/([a-zA-Z0-9_-]{5,100})\/?$/.exec(path);
    return match ? {short:host,token:match[1]} : null;
  }
  if (!/^(?:(?:maps|www)\.)?google\.(?:com|co\.jp|com\.hk|com\.tw|co\.uk|com\.au|co\.nz|com\.sg|com\.my|co\.kr|co\.th|co\.in|co\.id|com\.ph|com\.vn|ca|de|fr|it|es|nl|ch|at|pl|se|no|fi|dk|ie|be|pt|cz|com\.br|com\.mx)$/.test(host)) return null;
  if (!(host.startsWith("maps.") && path === "/") && !/^\/maps(?:\/|$)/.test(path)) return null;
  const q = url.searchParams;
  if (/^\/maps\/(?:dir|embed|preview|d)(?:\/|$)/i.test(path) ||
      ["origin","destination","saddr","daddr","waypoints"].some(k=>q.has(k))) return null;
  const place = path.match(/^\/maps\/place\/([^/]+)/)?.[1]?.replace(/\+/g," ").trim();
  const data = path.split("/data=")[1] || q.get("data") || "";
  const pins = [...data.matchAll(/!3d(-?\d+(?:\.\d+)?)!4d(-?\d+(?:\.\d+)?)(?=!|\/|$)/g)];
  if (pins.length > 1) return null;
  if (place && pins.length === 1) return {pin:pins[0].slice(1).map(Number),name:point.test(place)?"":place};
  const ftid = q.get("ftid") || data.match(/!1s(0x[\da-f]+:0x[\da-f]+)(?=!|$)/i)?.[1];
  const hex = ftid?.match(/^0x[\da-f]{1,16}:(0x[\da-f]{1,16})$/i)?.[1];
  const cid = hex ? BigInt(hex).toString() : q.get("cid");
  if (validCid(cid)) return {cid};
  if (ftid || q.has("cid") || q.has("query_place_id") || q.has("place_id")) return null;
  const value = q.get("query") || q.get("q") || place || path.match(/^\/maps\/search\/([^/]+)/)?.[1];
  const match = value?.match(point);
  return match ? {pin:match.slice(1).map(Number),name:""} : null;
}
