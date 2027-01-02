// Regression checks for QA-113 and QA-121–123. Uses browser-map-journey's local
// Leaflet and elevation fixtures. No live forecast or external site is needed.
const assert = require("node:assert/strict");

module.exports = async function checkMapPanels(p) {
  const card=p.locator("#mountain-card");
  const mode=kind=>p.locator('[data-resort-map="'+kind+'"]').click();
  const open=async id=>{
    await p.evaluate(id=>selectResort(id,false),id);
    await card.evaluate(el=>el.scrollIntoView({block:"start",behavior:"instant"}));
  };
  await p.setViewportSize({width:393,height:852});
  await p.evaluate(()=>{setOpeningFilter(false); applyLanguage("zh");});
  let release;
  const paused=new Promise(resolve=>{release=resolve;});
  const endpoint="https://api.open-meteo.com/v1/forecast?*";
  const fail=async route=>{
    if(!new URL(route.request().url()).searchParams.has("elevation"))return route.fallback();
    await paused;
    return route.abort();
  };
  await p.route(endpoint,fail);
  await open("appi");
  await mode("3d");
  release();
  const retry=card.locator("[data-elev-retry]");
  await retry.waitFor();
  const blank=await p.evaluate(()=>document.getElementById("mountain-3d").offsetHeight-
    document.getElementById("mountain-view").offsetHeight);
  assert.ok(blank<30,"Failed elevation panel left "+blank+"px blank");
  await p.unroute(endpoint,fail);
  // A terrain failure after a successful forecast must also release the placeholder.
  await p.route("**/terrain/*.png*",route=>route.abort(),{times:1});
  await retry.click();
  const terrainRetry=card.locator(".mt-status button").first();
  await terrainRetry.waitFor();
  assert.equal(await p.locator("#mountain-3d").evaluate(el=>parseFloat(getComputedStyle(el).minHeight)||0),0);
  await terrainRetry.click();
  await card.locator(".mt-view").waitFor();
  assert.equal(await p.locator("#mountain-3d").evaluate(el=>parseFloat(getComputedStyle(el).minHeight)||0),0);
  await mode("2d");
  console.log("Elevation error, retry and release of loading space OK");

  // The whole marker, including a larger saved pin, must fit beside the controls.
  for(const [width,height] of [[320,568],[430,932]]){
    await p.setViewportSize({width,height});
    for(const id of ["heavens_sonohara","hunter_mt","kamoidake","kurodake","kutchan_asahigaoka",
      "yunomaru","romance_no_kamisama","daisen","suishozan"]){
      await open(id);
      await p.waitForFunction(id=>trailMapCtrl.fittedResortId===id,id);
      const marker=await p.evaluate(id=>{
        const map=trailMapCtrl.map, el=map.getContainer();
        const box=el.getBoundingClientRect();
        const pin=resortAccess.pin(state.resorts.find(r=>r.id===id));
        const {x,y}=map.latLngToContainerPoint(pin);
        const covered=[...el.closest(".mt-view").querySelectorAll(".mt-level,.leaflet-control")].filter(control=>{
          const b=control.getBoundingClientRect();
          return b.width && x+17>b.left-box.left && x-17<b.right-box.left &&
            y+17>b.top-box.top && y-17<b.bottom-box.top;
        }).map(c=>c.className);
        return {id,x,y,width:box.width,height:box.height,covered};
      },id);
      const {x,y,covered}=marker;
      assert.ok(x>=17&&y>=17&&x<=marker.width-17&&y<=marker.height-17&&!covered.length,JSON.stringify(marker));
    }
    // UI refreshes must not undo manual zoom once the initial fit is complete.
    await p.evaluate(()=>trailMapCtrl.map.zoomOut(1,{animate:false}));
    const zoom=await p.evaluate(()=>trailMapCtrl.map.getZoom());
    await p.evaluate(()=>applyLanguage("ja"));
    assert.equal(await p.evaluate(()=>trailMapCtrl.map.getZoom()),zoom);
    await p.evaluate(()=>applyLanguage("zh"));
    console.log(width,"9 trail networks and resort pins fit");
  }
  await open("oirase_onsen");
  const jpg="https://oirase.or.jp/ski/images/gelaendemap.jpg";
  assert.equal(await p.locator("#btn-gerende-map").getAttribute("href"),jpg);
  for(const status of [404,200]){
    await p.route(jpg,route=>route.fulfill({status,contentType:"text/html",body:"<html>Not an image</html>"}),{times:1});
    await card.locator('[data-preview-course="oirase_onsen"]').first().click();
    const modal=p.locator(".course-preview");
    await modal.locator('a[href="https://oirase.or.jp/ski/ski.htm"]').waitFor();
    await modal.locator("header button").click();
    await modal.waitFor({state:"detached"});
  }
  console.log("Oirase official preview falls back to resort page for 404 and HTML responses");

  await mode("lifts");
  for(const [id,count] of [["yuda_ski",1],["tayama",2],["hiraniwa",3],["matsurube",2]]){
    await open(id);
    const picker=card.locator('snow-mountain[data-id="'+id+'"] .mt-lift-picker');
    await p.waitForFunction(id=>elevationCache.get(id)?.status==="ready",id);
    await picker.locator("option").nth(count).waitFor({state:"attached"});
    for(let index=1;index<=count;index++){
      const [way]=await picker.selectOption({index});
      for(const lang of ["en","ja","zh"]){
        await p.evaluate(lang=>applyLanguage(lang),lang);
        for(const unit of ["imperial","metric"]){
          await p.evaluate(unit=>document.getElementById("unit-"+unit).click(),unit);
          assert.equal(await picker.inputValue(),way);
          const texts=[await picker.locator("option:checked").textContent(),...await card.locator(".mt-stations span:visible").allTextContents()];
          assert.equal(texts.length,3);
          for(const label of texts){
            assert.match(label,unit==="imperial"?/\d ft\b/:/\d m\b/);
            assert.doesNotMatch(label,unit==="imperial"?/\d m\b/:/\d ft\b/);
          }
        }
      }
    }
  }
  console.log("8 selected chairlifts, 3 languages, both unit systems OK");
};
