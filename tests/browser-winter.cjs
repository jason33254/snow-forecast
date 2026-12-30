// Exercise the built, real JPEG and capture dates with the lift-map fixture.
const assert=require("node:assert/strict");
module.exports=async function testWinter(page,mountain,tab,open){
  const layer=key=>page.locator('#trail-layer-switcher [data-layer="'+key+'"]');
  const winter=layer("winter"),terrain=layer("topo"),notice=page.locator("#aerial-status");
  const image=page.locator("#resort-trail-map .trail-winter");
  const path="**/terrain/winter/*.jpg";
  const requests=[],summer=[];
  let fail=false,delayed;
  const track=request=>{
    if(/seamlessphoto|World_Imagery/.test(request.url()))summer.push(request.url());
  };
  page.on("request",track);
  await page.route(path,async route=>{
    requests.push(route.request().url());
    if(delayed)await delayed;
    return fail?route.abort():route.fallback();
  });
  const size=async()=>assert.deepEqual(await page.evaluate(()=>
    ["map-surface","trail-layer-switcher","mountain-card"].filter(id=>{
      const el=document.getElementById(id);
      return el.scrollWidth>el.clientWidth+1;
    })),[]);
  assert.equal(await page.evaluate(()=>performance.getEntriesByType("resource")
    .some(e=>/terrain\/winter|seamlessphoto|World_Imagery/.test(e.name))),false);
  assert.equal(await terrain.getAttribute("aria-pressed"),"true");
  assert.equal(await winter.textContent(),"冬季實景");
  assert.equal(await layer("aerial").isVisible(),false);
  await mountain.locator('.mt-lift-filters [data-type="all"]').click();
  await winter.click();
  await notice.filter({hasText:"2026-02-25"}).waitFor();
  assert.equal(await mountain.getAttribute("data-aerial"),"");
  assert.match(await notice.textContent(),/非即時雪況/);
  assert.match(await notice.locator("a").textContent(),/Contains modified Copernicus Sentinel data 2026/);
  assert.match(await mountain.locator(".mt-surface-full small").textContent(),/2026-02-25/);
  await size();
  if(process.env.WINTER_SHOT){
    await page.setViewportSize({width:390,height:1440});
    await page.locator("#mountain-card").screenshot({path:process.env.WINTER_SHOT+"-3d.png"});
    await page.setViewportSize({width:320,height:568});
  }
  await tab("3d").click();
  await mountain.locator('[data-mode="trails"]').click();
  await page.evaluate(()=>applyLanguage("ja"));
  await tab("2d").click();
  await image.waitFor();
  assert.equal(await layer("satellite").isVisible(),false);
  assert.equal(await layer("aerial").isVisible(),false);
  assert.match(await notice.textContent(),/2026-02-25 撮影/);
  assert.equal(await image.evaluate(img=>img.naturalWidth===329&&img.complete),true);
  await size();
  await page.evaluate(()=>applyLanguage("en"));
  await image.waitFor();
  assert.match(await notice.textContent(),/2026-02-25 · Not live/);
  if(process.env.WINTER_SHOT){
    await page.setViewportSize({width:390,height:1440});
    await page.locator(".mt-view").scrollIntoViewIfNeeded();
    await page.locator(".mt-view").screenshot({path:process.env.WINTER_SHOT+"-2d.png"});
    await page.setViewportSize({width:320,height:568});
  }
  await tab("lifts").click();
  await mountain.locator(".mt-lift-picker").waitFor();
  assert.equal(await image.count(),0);
  assert.equal(requests.length,1);
  assert.match(requests[0],/sahoro-20260225.jpg$/);
  await terrain.click();
  assert.equal(await notice.isVisible(),false);
  assert.equal(await mountain.getAttribute("data-aerial"),null);
  // Browsers can reuse a decoded JPEG from their memory cache even with
  // network interception. Use a cold resort for each network failure.
  await tab("3d").click();
  await open("shizukuishi");
  fail=true;
  await winter.click();
  await notice.filter({hasText:"unavailable"}).waitFor();
  assert.equal(await terrain.getAttribute("aria-pressed"),"true");
  await tab("2d").click();
  await open("niseko");
  await winter.click();
  await notice.filter({hasText:"unavailable"}).waitFor();
  assert.equal(await image.count(),0);
  fail=false;
  await winter.click();
  await image.waitFor();
  await terrain.click();
  assert.equal(await image.count(),0);
  await open("teine");
  let release;
  delayed=new Promise(resolve=>{release=resolve;});
  const start=page.waitForRequest(path);
  await winter.click();
  await start;
  await open("amihari_onsen");
  release();
  assert.equal(await winter.getAttribute("aria-pressed"),"false");
  await winter.click();
  await notice.filter({hasText:"2025-01-06"}).waitFor();
  await image.waitFor();
  assert.match(requests.at(-1),/amihari_onsen-20250106.jpg$/);
  await tab("3d").click();
  await page.waitForSelector('#mountain-view snow-mountain[data-id="amihari_onsen"][data-aerial]');
  // Switch between regions while the previous resort's winter view is active.
  for(const id of ["tomamu","geto","moya_hills","zao","nekoma","kagura","hakuba_goryu","daisen"]){
    const scene=require("../data/winter").lookup(id);
    const before=requests.length;
    const next=await open(id);
    assert.equal(await terrain.getAttribute("aria-pressed"),"true");
    assert.equal(await layer("aerial").isVisible(),false);
    await tab("2d").click();
    assert.equal(await layer("satellite").isVisible(),false);
    assert.equal(requests.length,before);
    await winter.click();
    await image.waitFor();
    await notice.filter({hasText:scene.date}).waitFor();
    assert.ok(requests.at(-1).endsWith("/"+scene.url));
    await tab("3d").click();
    await page.waitForSelector(`#mountain-view snow-mountain[data-id="${id}"][data-aerial]`);
    await next.locator(".mt-surface-full small").filter({hasText:scene.date}).waitFor({state:"attached"});
    assert.equal(requests.length,before+1);
  }
  // Sayama is covered. Its satellite image is for orientation outdoors.
  const beforeIndoor=requests.length;
  await open("sayama");
  assert.equal(await tab("3d").isDisabled(),true);
  assert.equal(await tab("lifts").isDisabled(),true);
  assert.equal(await terrain.getAttribute("aria-pressed"),"true");
  assert.equal(await layer("satellite").isVisible(),false);
  assert.equal(await layer("aerial").isVisible(),false);
  assert.equal(requests.length,beforeIndoor);
  await winter.click();
  await image.waitFor();
  for(const [lang,caption,note] of [
    ["en","Winter exterior","Exterior only"],
    ["ja","冬の外観","屋内ゲレンデ"],
    ["zh","冬季外景","室內雪道不可見"]
  ]){
    await page.evaluate(lang=>applyLanguage(lang),lang);
    await notice.filter({hasText:note}).waitFor();
    assert.equal(await winter.textContent(),caption);
    assert.match(await notice.textContent(),/2018-01-23/);
    await size();
  }
  assert.equal(requests.length,beforeIndoor+1);
  assert.deepEqual(summer,[]);
  page.off("request",track);
  await page.unroute(path);
  console.log("Winter on demand, dates, 2D/3D reuse, failure, retry and resort cancellation OK");
};
