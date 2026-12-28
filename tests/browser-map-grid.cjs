const pw=require("playwright"),fs=require("fs"),assert=require('node:assert/strict');
(async()=>{
const [k,root="_site"]=process.argv.slice(2),b=await pw[k].launch({executablePath:k==='chromium'?process.env.CHROMIUM_PATH:undefined});
try{
 const q=await b.newPage({colorScheme:'light'}),errors=[];
 q.on("pageerror",e=>errors.push(e.message));
 await q.route('**/*',r=>{
 const u=new URL(r.request().url()),f=root+(u.pathname==='/'?'/index.html':u.pathname);
 if(u.host==='site.test'&&fs.existsSync(f))return r.fulfill({path:f});
 return r.abort()});
 await q.goto('https://site.test/');
 const count=await q.evaluate(async()=>{
 await loadMediaDirectories();
 let count=0;
 for(const l of ['en','zh','ja'])for(const r of state.allResorts){
 const info=getGerendeMapInfo(r.id,l),v=GERENDE_MAPS[r.id];
 const urls=[v.sourcePage,...(v.maps||[]).map(m=>m.url)].filter(Boolean);
 if(!urls.length?info!==null:!urls.includes(info?.primaryUrl)||info.alternatives.some(a=>!urls.includes(a.url)))throw Error(r.id+" "+l);
 count++}
 return count});
 assert.equal(count,1029);
 for(let [width,height] of [[320,568],[390,844],[768,1024],[1366,768]]){
 await q.setViewportSize({width,height});
 for(const l of ['zh','ja','en']){
 const result=await q.evaluate(l=>{applyLanguage(l);return [document.documentElement.scrollWidth-innerWidth,document.querySelectorAll('#region-tabs [aria-pressed=true]').length]},l);
 assert.deepEqual(result,[0,1],width+' '+l+': '+result);
 }}
 assert.deepEqual(errors,[]);
 console.log(k,b.version(),count,'selections, 12 layouts OK')
}finally{await b.close()}
})()
