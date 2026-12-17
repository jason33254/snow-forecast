const test=require("node:test");
const assert=require("node:assert/strict");
const parser=import("../data/maps-link.mjs");
const worker=import("../server/maps.mjs");
const example="https://www.google.com/maps/place/Snow+Hotel/@38,142,16z/data=!3d39.80!4d141.01!16sabc";
const fixture='[["0x5:0x2a","Snow Hotel, Iwate",[39.8,141.01],"42"],"Snow Hotel",[]]';
const expected={name:"Snow Hotel",pin:[39.8,141.01]};

test("full links prefer a pin to the camera centre and support coordinates",async()=>{
  const {parseLink}=await parser;
  assert.deepEqual(parseLink(example),expected);
  assert.deepEqual(parseLink("https://maps.google.co.jp/?q=39.8%2C141.01"),{pin:expected.pin,name:""});
  assert.equal(parseLink(example.split("/data=")[0]),null);
  assert.equal(parseLink(example+"!3d40!4d140"),null);
});
test("no guessing from directions, unrelated sites or malformed links",async()=>{
  const {parseLink}=await parser;
  for(const link of ["http://maps.app.goo.gl/abcde","https://maps.app.goo.gl.other.test/abcde",
    "https://maps.app.goo.gl/abcde/extra","https://google.com/maps/dir/?q=39,141",
    "https://www.google.com/maps/place/%ff","https://maps.google.com/?q=Hotel",
    "https://example.test/?q=39,141","https://google.com/maps/?cid=18446744073709551616"]){
    assert.equal(parseLink(link),null);
  }
});
test("short links discard share metadata and place IDs preserve 64-bit precision",async()=>{
  const {parseLink}=await parser;
  assert.deepEqual(parseLink("https://maps.app.goo.gl/Example123?g_st=ic&name=demo"),{short:"maps.app.goo.gl",token:"Example123"});
  assert.deepEqual(parseLink("https://goo.gl/maps/Example123"),{short:"goo.gl",token:"Example123"});
  assert.deepEqual(parseLink("https://maps.google.com/?ftid=0x5:0xffffffffffffffff"),{cid:"18446744073709551615"});
});
test("resolve a mobile place link from the exact embed record only",async()=>{
  const {resolve,embedPlace}=await worker;
  const calls=[];
  const result=await resolve({short:"maps.app.goo.gl",token:"Example123"},async(url,opts)=>{
    calls.push(url);
    assert.equal(opts.redirect,"manual");
    if(calls.length===1)return Response.redirect("https://maps.google.com/?q=Hotel&ftid=0x5:0x2a");
    return new Response(fixture,{headers:{"content-type":"text/html"}});
  });
  assert.deepEqual(result,{...expected,label:"Snow Hotel, Iwate"});
  assert.equal(calls.length,2);
  assert.equal(new URL(calls[1]).hostname,"www.google.com");
  assert.equal(embedPlace(fixture,"41"),null);
  assert.equal(embedPlace(fixture.replace("0x2a","0x2b"),"42"),null);
  assert.equal(embedPlace("Map centre [39.8,141.01]","42"),null);
});
test("only approved short hosts, tokens and redirect targets are handled",async()=>{
  const {resolve}=await worker;
  const noFetch=()=>assert.fail("no request expected");
  assert.equal(await resolve({short:"other.test",token:"Example123"},noFetch),null);
  assert.equal(await resolve({short:"goo.gl",token:"abcde/other"},noFetch),null);
  assert.equal(await resolve({pin:[39,141]},noFetch),null);
  let calls=0;
  assert.equal(await resolve({short:"goo.gl",token:"Example123"},async()=>{
    calls++;
    return Response.redirect("https://other.test/maps/?cid=42");
  }),null);
  assert.equal(calls,1);
});
test("service accepts preflight only on the configured origin and route",async()=>{
  const {default:service}=await worker;
  const origin="https://snow.test";
  const check=(site,path)=>service.fetch(new Request("https://api.test/"+path,
    {method:"OPTIONS",headers:{origin:site}}),{SITE_ORIGIN:origin});
  assert.equal((await check("https://elsewhere.test","maps-place")).status,403);
  assert.equal((await check(origin,"other")).status,403);
  assert.equal((await check(origin,"maps-place")).status,204);
});

test("accept one mobile share link and reject lookalikes or multiple places",async()=>{
  const {parseLink}=await parser;
  for(const domain of ["de","com.au","ca","com.sg","co.kr","fr"]) {
    assert.deepEqual(parseLink("雪場\n"+example.replace("google.com","google."+domain)+"\nJapan"),expected);
  }
  assert.deepEqual(parseLink("ホテル： https://maps.app.goo.gl/Example123。"),{short:"maps.app.goo.gl",token:"Example123"});
  assert.equal(parseLink(example+" "+example),null);
  assert.equal(parseLink(example.replace("google.com","google.de.fake")),null);
});

test("accept JSON with charset and enforce the byte limit without Content-Length",async()=>{
  const {default:service}=await worker,origin="https://snow.test";
  const post=body=>service.fetch(new Request("https://api.test/maps-place",{method:"POST",
    headers:{origin,"Content-Type":"application/json; charset=utf-8"},body}),{SITE_ORIGIN:origin});
  assert.equal((await post("{}")).status,422);
  assert.equal((await post(JSON.stringify("雪".repeat(171)))).status,413);
});
