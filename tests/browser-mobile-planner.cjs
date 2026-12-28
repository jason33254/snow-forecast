// Touch regression against the Pages build with disposable storage and offline lodging search.
const pw=require("playwright"),fs=require("node:fs"),assert=require("node:assert/strict");
const [engine,root="_site"]=process.argv.slice(2);
(async()=>{
  const browser=await pw[engine].launch({executablePath:engine==="chromium"?process.env.CHROMIUM_PATH:undefined});
  try{
    for(const [lang,width,hotel,start,end,day] of [
      ["zh",375,"ゆこたんの森","2027-01-17","2027-01-20","2027-01-18"],
      ["ja",390,"サホロリゾートホテル","2027-02-19","2027-02-23","2027-02-20"],
      ["en",320,"ゆこたんの森","2027-01-17","2027-01-20","2027-01-18"]
    ]){
      const page=await browser.newPage({hasTouch:true,viewport:{width,height:width===320?568:844}});
      const errors=[];
      page.on("pageerror",e=>errors.push(e.message));
      page.setDefaultTimeout(10000);
      await page.clock.setFixedTime(new Date("2026-12-28T09:45:00+09:00"));
      await page.route("**/*",r=>{
        const u=new URL(r.request().url());
        const path=root+(u.pathname==="/"?"/index.html":u.pathname);
        return u.host==="site.test"&&fs.existsSync(path)?r.fulfill({path}):r.abort();
      });
      const q=s=>page.locator(s).first(),tap=s=>q(s).tap();
      await page.goto("https://site.test/");
      await tap("[data-lang="+lang+"]");
      // The fixed test date can precede the bundled opening report. Test layout on all resorts.
      await tap('#resort-filter [data-filter=all]');
      await tap('[data-view=matrix]');
      await q("#resort-table tbody tr[data-resort-id]").waitFor();
      const matrix=await q("#view-matrix .table-scroll").evaluate(el=>{
        el.scrollLeft=el.scrollWidth;
        const name=el.querySelector("tbody td:nth-child(2)").getBoundingClientRect();
        return [el.scrollLeft,name.left-el.getBoundingClientRect().left,name.width/el.clientWidth];
      });
      assert.ok(matrix[0]>0&&Math.abs(matrix[1])<=1&&matrix[2]<0.5,JSON.stringify(matrix));
      await page.waitForFunction(()=>{
        const row=document.querySelector("#resort-tbody tr[data-resort-id]");
        const edge=row.cells[1].getBoundingClientRect().right;
        return [...row.cells].slice(2).every(c=>{
          const rect=c.getBoundingClientRect();
          return rect.left>=edge-1||rect.right<=edge||getComputedStyle(c).opacity==="0";
        })&&getComputedStyle(row.cells[row.cells.length-1]).opacity==="1";
      });
      await tap('[data-view=explorer]');
      await tap("#trip-entry");
      const checkStrip=async()=>{
        const widths=await q("#trip-days").evaluate(strip=>{
          const rect=strip.getBoundingClientRect();
          return [...strip.children].map(el=>el.getBoundingClientRect())
            .filter(r=>r.right>rect.left+1&&r.left<rect.right-1)
            .map(r=>Math.min(rect.right,r.right)-Math.max(rect.left,r.left));
        });
        assert.ok(widths.length>=3&&widths.every(w=>w>=43.9),JSON.stringify(widths));
      };
      await checkStrip();
      const selected=q("#trip-days [aria-pressed=true]");
      const before=await selected.getAttribute("aria-label");
      await tap("#trip-later");
      await page.waitForFunction(()=>document.getElementById("trip-days").querySelector("[aria-pressed=true]").getBoundingClientRect().right<=document.getElementById("trip-days").getBoundingClientRect().left+1);
      await checkStrip();
      assert.equal(await selected.getAttribute("aria-label"),before);
      await tap("#trip-earlier");
      await checkStrip();
      await tap("#manage-stays");
      await q("#stay-link").fill(hotel);
      await tap("#read-link");
      await q("#find-results button").waitFor();
      for(const selector of ["#stay-official","#find-maps","#stay-editor summary"]){
        // Firefox returns fractional screen coordinates even for a 44 CSS pixel box.
        assert.ok(await q(selector).evaluate(el=>el.offsetHeight>=44&&el.offsetWidth>=44),selector);
      }
      await tap("#find-results button");
      await tap("#confirm-pin");
      await q("#stay-start").fill(start);
      await q("#stay-end").fill(end);
      await tap("#stay-save");
      assert.match(await q("#trip-lodging .stay-confirmation").innerText(),new RegExp(start));
      assert.ok(await q("#manage-stays").evaluate(el=>el.getBoundingClientRect().bottom<=innerHeight));
      await tap("#trip-days [aria-pressed=true]+button");
      await q('[data-daily=mode]').selectOption("driving");
      assert.ok(await q(".road-source a").isVisible());
      assert.ok(await q(".car-controls .pick-explain").isHidden());
      await tap(".car-controls summary");
      assert.ok(await q(".car-controls .pick-explain").isVisible());
      assert.ok(await q(".car-controls [data-apply-mode]").isVisible());
      assert.ok(await q("#planner").evaluate(el=>el.scrollWidth<=el.clientWidth+1));
      await tap(".car-controls summary");
      await q('[data-daily=mode]').selectOption("transit");
      await tap(".travel-times summary");
      assert.ok(await q('[data-daily=start]').isVisible());
      await tap(".travel-times summary");
      await tap("[data-nearby]");
      const options=page.locator(".flex-resort");
      assert.ok(await options.count()>=2);
      assert.ok(await page.locator(".flex-resort .route-reason + .candidate-metrics").count());
      for(let i=0;i<2;i++)await options.nth(i).locator("[data-shortlist]").tap();
      assert.equal(await q("#compare-extra").isVisible(),false);
      await tap(".compare-expand");
      assert.ok(await q("#compare-extra").isVisible());
      await tap(".day-compare [data-visit]");
      await tap("#trip-entry");
      assert.match(await q("#trip-days [aria-pressed=true]").getAttribute("aria-label"),new RegExp(day));
      await page.reload();
      await tap("#trip-entry");
      assert.match(await q("#trip-days [aria-pressed=true]").getAttribute("aria-label"),new RegExp(day));
      assert.equal(await page.locator(".day-compare [data-visit]").count(),2);
      assert.equal(await q("[data-daily=mode]").inputValue(),"transit");
      assert.ok(await q("#planner").evaluate(el=>el.scrollWidth<=el.clientWidth+1));
      await page.evaluate(()=>chooseDay("2027-01-01"));
      await checkStrip();
      assert.ok(await page.locator("#trip-days .other-month").evaluateAll(days=>
        days.some(b=>b.innerText.includes("12/31"))&&days.every(b=>b.scrollWidth<=b.clientWidth)));
      assert.deepEqual(errors,[]);
      console.log(engine,width,lang,day,"OK");
      await page.close();
    }
  }finally{await browser.close()}
})();
