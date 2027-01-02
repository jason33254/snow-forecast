// QA-114, QA-115, QA-125. Run on a Pages build so both loading stages are exercised.
const pw = require("playwright"), fs = require("node:fs"), assert = require("node:assert/strict");
const [engine, root="_site"] = process.argv.slice(2);

(async () => {
  const browser = await pw[engine].launch({executablePath:engine==="chromium"?process.env.CHROMIUM_PATH:undefined});
  try {
    for (const plans of [
      null,
      {saved:["appi"], trips:[{id:"ski",date:"2027-02-21",resort:"sahoro"}]},
      {saved:[],trips:[],journeys:[{id:"loose",days:["2027-01-17"],areas:["Iwate"]}],
        stays:[{id:"base",start:"2027-01-17",end:"2027-01-20",name:"Long lodging name near Iwate mountain resort"}]}
    ]) {
      const p = await browser.newPage({viewport:{width:393,height:852},hasTouch:true,
        isMobile:engine!=="firefox",serviceWorkers:"block",colorScheme:"light"});
      const errors = [];
      p.on("pageerror",e=>errors.push(e.message));
      await p.clock.setFixedTime(Date.parse("2027-01-02T19:45:00+09:00"));
      if (plans) await p.addInitScript(data=>localStorage.setItem("japan-snow-plans-v1", JSON.stringify(data)),plans);
      // Hold the deferred app until the lightweight forecast has rendered.
      let release;
      const ready = new Promise(resolve=>{release=resolve});
      await p.route("**/*",async route=>{
        const u = new URL(route.request().url());
        if (u.host!=="site.test") return route.abort();
        if (u.pathname.startsWith("/data/app-")) await ready;
        const file=root+(u.pathname==="/"?"/index.html":u.pathname);
        return fs.existsSync(file)?route.fulfill({path:file}):route.abort();
      });
      const load=p.goto("https://site.test/");
      const targets=()=>p.evaluate(()=>["#quick-search","[data-filter=all]","[data-tf=forecast]"].map(selector=>{
        const el=document.querySelector(selector), r=el.getBoundingClientRect();
        const hit=document.elementFromPoint(r.x+r.width/2,r.y+r.height/2);
        return [Math.round(r.x),Math.round(r.y),el.contains(hit)];
      }));
      await p.locator("#open-count").waitFor();
      const before=await targets();
      const early=await p.locator("#trip-entry").innerText();
      release();
      await load;
      await p.waitForFunction(()=>!state.openingLoading&&!planBackup.loading());
      assert.ok(before.every(([, ,hit])=>hit));
      assert.deepEqual(await targets(),before);
      assert.match(early,plans?/My trips/:/Plan a ski trip/);
      if (plans) assert.match(await p.innerText("#trip-entry"),/Sahoro|Long lodging/);
      if (!plans) {
        const counts=await p.evaluate(()=>{
          const read=()=>[document.querySelector("#pref-select").selectedOptions[0].text,
            document.getElementById("map-breadcrumb").innerText];
          setOpeningFilter(false);
          const all=read();
          state.manualOpening=true;
          const statuses=Object.fromEntries(state.allResorts.map(r=>[r.id,"closed"]));
          function show(ids,offset) {
            applyOpeningSnapshot({as_of:new Date(Date.now()-offset).toISOString(),resort_ids:ids,
              statuses:{...statuses,...Object.fromEntries(ids.map(id=>[id,"open"]))}});
            setOpeningFilter(true);
            return read();
          }
          const one=show(["appi"],2000), closed=show([],1000);
          setOpeningFilter(false);
          return [all,one,closed];
        });
        assert.deepEqual(counts,["30 prefectures · 343 resorts","1 prefecture · 1 resort","0 prefectures · 0 resorts"]
          .map(text=>["All prefectures",text]));
      }
      for (const width of plans?[320]:[320,360,375,393]) {
        await p.setViewportSize({width,height:width===320?568:852});
        for (const lang of ["en","ja","zh"]) for (const theme of ["light","dark"]) {
          const failures=await p.evaluate(([lang,theme])=>{
            applyLanguage(lang); applyTheme(theme);
            const q=s=>document.querySelector(s), app=q("#app"), errors=[];
            app.scrollTo({top:0,behavior:"instant"});
            // Synthetic 200% text. Do not scale the icons or the viewport.
            const sizes=[...document.querySelectorAll("body *:not(svg,svg *)")].filter(el=>
              el.offsetWidth && el.offsetHeight && (el.matches("input,select,textarea") ||
                [...el.childNodes].some(n=>n.nodeType===3 && n.textContent.trim())))
              .map(el=>[el,el.style.cssText,parseFloat(getComputedStyle(el).fontSize)]);
            for (const [el,,px] of sizes) el.style.setProperty("font-size",2*px+"px","important");
            const toggle=q("#source-toggle"), box=toggle.getBoundingClientRect();
            if (box.width<44 || box.height<44 || box.right>innerWidth ||
                !toggle.contains(document.elementFromPoint(box.right-5,box.y+box.height/2))) errors.push("settings");
            if (app.scrollWidth>app.clientWidth+1) errors.push("scroll");
            for (const el of document.querySelectorAll(".masthead button,#trip-entry strong,#mobile-nav button,.brief-controls button")) {
              if (el.offsetWidth && (el.scrollWidth>el.clientWidth+1 || el.getBoundingClientRect().right>innerWidth+1))
                errors.push(el.id||el.textContent.trim());
            }
            const ctx=document.createElement("canvas").getContext("2d");
            for (const el of [q("#quick-search"), q("#pref-select")]) {
              const css=getComputedStyle(el);
              ctx.font=css.font||[css.fontWeight,css.fontSize,css.fontFamily].join(" ");
              const text=el.placeholder||el.selectedOptions[0].text;
              const gutter=el.tagName==="SELECT"?16:0;
              if (ctx.measureText(text).width+parseFloat(css.paddingLeft)+parseFloat(css.paddingRight)+gutter>el.clientWidth+1)
                errors.push(el.id);
            }
            for (const [el,css] of sizes) el.style.cssText=css;
            return errors;
          },[lang,theme]);
          assert.deepEqual(failures,[],[engine,width,lang,theme,failures.join("/")].join(" "));
        }
      }
      assert.deepEqual(errors,[]);
      await p.close();
    }
    console.log(engine,"mobile header, slow app handoff, zoom and prefecture counts OK");
  } finally {await browser.close()}
})();
