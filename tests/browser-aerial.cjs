// Invoked by browser-lift-map.cjs with a loaded Hakuba Goryu lift view.
const assert=require("node:assert/strict");
module.exports=async function testAerial(page,mountain,tab){
  const layer=key=>page.locator('#trail-layer-switcher [data-layer="'+key+'"]');
  const aerial=layer("aerial"),terrain=layer("topo");
  const status=page.locator("#aerial-status");
  const loaded=()=>page.waitForSelector("#mountain-view [data-aerial]");
  const size=async()=>assert.deepEqual(await page.evaluate(()=>
    ["map-surface","trail-layer-switcher","mountain-card"].filter(id=>{
      const el=document.getElementById(id);
      return el.scrollWidth>el.clientWidth+1;
    })),[]);
  const requests=[];
  const jpeg=Buffer.from(await page.evaluate(()=>{
    const t=document.createElement("canvas");
    t.width=t.height=256;
    const ctx=t.getContext("2d");
    ctx.fillStyle="#669944";
    ctx.fillRect(0,0,256,256);
    return t.toDataURL("image/jpeg").split(",")[1];
  }),"base64");
  let fail=false,delayed;
  await page.route("**/xyz/seamlessphoto/**",async route=>{
    const url=route.request().url();
    requests.push(url);
    if(delayed)await delayed;
    if(fail)return route.abort();
    const headers={"access-control-allow-origin":"*"};
    if(process.env.AERIAL_TILES){
      const name=url.split("/").slice(-3).join("-");
      const path=require("node:path").join(process.env.AERIAL_TILES,name);
      if(require("node:fs").existsSync(path))return route.fulfill({path,headers});
    }
    await route.fulfill({body:jpeg,contentType:"image/jpeg",headers});
  });
  assert.equal(await page.evaluate(()=>performance.getEntriesByType("resource")
    .some(entry=>entry.name.includes("/seamlessphoto/"))),false);
  assert.equal(await terrain.getAttribute("aria-pressed"),"true");
  await mountain.locator('.mt-lift-filters [data-type="all"]').click();
  await aerial.click();
  await loaded();
  const count=requests.length;
  assert.ok(count>0&&count<=9);
  assert.equal(new Set(requests).size,count);
  await size();
  assert.match(await status.textContent(),/並非即時/);
  if(process.env.AERIAL_SHOT){
    await page.setViewportSize({width:390,height:1450});
    await page.locator("#mountain-card").screenshot({path:process.env.AERIAL_SHOT});
    await page.setViewportSize({width:320,height:568});
  }
  await tab("3d").click();
  await mountain.locator('[data-mode="trails"]').click();
  await mountain.locator(".mt-plus").click();
  const canvas=mountain.locator(".mt-view>canvas").first();
  const drag=await canvas.evaluate(el=>{
    const event=(type,x)=>new PointerEvent(type,{pointerId:3,clientX:x,clientY:140});
    // Playwright's desktop mouse cannot synthesize two simultaneous touches.
    el.setPointerCapture=()=>{};
    el.dispatchEvent(event("pointerdown",110));
    el.dispatchEvent(event("pointerdown",170));
    el.dispatchEvent(event("pointermove",180));
    return new Promise(done=>requestAnimationFrame(()=>{
      const ratio=el.width/el.clientWidth;
      el.dispatchEvent(event("pointercancel",110));
      el.dispatchEvent(event("pointercancel",180));
      delete el.setPointerCapture;
      requestAnimationFrame(()=>done([ratio,el.width/el.clientWidth]));
    }));
  });
  assert.ok(drag[0]<.7&&drag[1]>1,JSON.stringify(drag));
  assert.equal(requests.length,count);
  await page.evaluate(()=>applyLanguage("ja"));
  assert.match(await status.textContent(),/現在の積雪/);
  await tab("2d").click();
  await page.waitForFunction(()=>!!document.querySelector(".trail-aerial .leaflet-tile-loaded"));
  // Leaflet fades each tile in over 200ms using Date. The lift fixture
  // freezes that clock, so make an actual rendered tile part of this check.
  await page.clock.setFixedTime(new Date(await page.evaluate(()=>Date.now()+300)));
  await page.waitForFunction(()=>[...document.querySelectorAll(".trail-aerial img")]
    .some(img=>img.naturalWidth===256&&getComputedStyle(img).opacity==="1"));
  await size();
  assert.equal(await aerial.getAttribute("aria-pressed"),"true");
  await page.evaluate(()=>applyLanguage("zh"));
  await terrain.click();
  assert.equal(await page.locator(".trail-aerial").count(),0);
  await layer("satellite").click();
  await page.evaluate(()=>applyTheme("dark"));
  assert.equal(await layer("satellite").getAttribute("aria-pressed"),"true");
  await page.evaluate(()=>applyTheme("light"));
  await terrain.click();
  // Reusing the first viewport may require no HTTP requests at all.
  await page.evaluate(()=>trailMapCtrl.map.panBy([940,0],{animate:false}));
  fail=true;
  await aerial.click();
  await status.filter({hasText:"未能載入"}).waitFor();
  console.log("2D failed tile restores base layer OK");
  assert.equal(await page.evaluate(()=>trailMapCtrl.map.hasLayer(trailMapCtrl.baseLayers.topo)),true);
  await tab("lifts").click();
  await aerial.click();
  await status.filter({hasText:"未能載入"}).waitFor();
  assert.equal(await terrain.getAttribute("aria-pressed"),"true");
  fail=false;
  let release;
  delayed=new Promise(resolve=>{release=resolve;});
  const started=page.waitForRequest("**/xyz/seamlessphoto/**");
  await aerial.click();
  await started;
  await terrain.click();
  release();
  assert.equal(await status.isVisible(),false);
  assert.equal(await mountain.getAttribute("data-aerial"),null);
  await aerial.click();
  await loaded();
  await page.evaluate(()=>document.querySelector("#tab-poster").click());
  assert.equal(await mountain.getAttribute("data-aerial"),null);
  await page.evaluate(()=>document.querySelector("#tab-explorer").click());
  await aerial.click();
  await loaded();
  console.log("On-demand aerial, shared texture, 2D/3D fallback, cancellation and retry OK",count);
};
