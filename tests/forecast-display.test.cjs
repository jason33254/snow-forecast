// QA-117–120. Exercise the dashboard calculations independently of the live snapshot.
const {test}=require("node:test");
const assert=require("node:assert/strict");
const fs=require("node:fs");
const vm=require("node:vm");
const html=fs.readFileSync(require.resolve("../index.html"),"utf8");
function dashboard(){
  const allDates=Array.from({length:17},(_,i)=>new Date(Date.UTC(2026,11,30+i)).toISOString().slice(0,10));
  const state={pastDays:3,allDates,lang:"en",timeframe:"forecast",weatherSource:"metno",posterMode:"7day"};
  const ctx=vm.createContext({state,JP_DAYS:[], EN_DAYS:[],wording:(zh,en,ja)=>({zh,en,ja})[state.lang],
    getSourceShort:()=> "MET Norway", nightInfo:()=> "Overnight unavailable",nightRank:{totals:new Map()}});
  vm.runInContext(html.slice(html.indexOf("    const I18N ="),html.indexOf("    function applyLanguage(")),ctx);
  vm.runInContext(html.slice(html.indexOf("    function getPastDates("),html.indexOf("    function getAll10Dates(")),ctx);
  for(const name of ["snowTotal","applySourceToResort","pastSnowRange","modelDepthLabel","fmtDepth","fmtDepthWindow","windowDepth","emptyRankingMessage"]){
    vm.runInContext(html.match(new RegExp("function "+name+"\\([\\s\\S]*?\\n    }"))[0],ctx);
  }
  vm.runInContext(html.match(/function parseDateInfo\(iso\)[\s\S]*?\n    }/)[0],ctx);
  return ctx;
}

test("model depth shows its JST midnight baseline, date and window in all three languages",()=>{
  const d=dashboard(),s=d.state;
  for(const [lang,model] of [["en","Model"],["zh","模型"],["ja","モデル"]]){
    s.lang=lang;
    assert.ok(d.modelDepthLabel().includes(model));
    assert.match(d.modelDepthLabel(),/1\/2/);
    s.timeframe="forecast";
    assert.match(d.t("baseToPeak"),/00:00 JST.*7/);
    s.timeframe="forecast14";
    assert.match(d.t("baseToPeak"),/00:00 JST.*14/);
  }
  s.allDates.shift();
  assert.match(d.modelDepthLabel(),/1\/3/);
  assert.equal(d.fmtDepth(190),"190 cm");
  s.unit="imperial";
  assert.equal(d.fmtDepth(190),"75 in");
  assert.equal(d.fmtDepthWindow({base_depth_cm:190,depth_14d_max_cm:null}),"75 in→—");
  assert.equal(d.fmtDepthWindow({base_depth_cm:null,depth_14d_max_cm:242}),"—→95 in");
  assert.equal(d.fmtDepthWindow({base_depth_cm:null,depth_14d_max_cm:null}),"—");
});

test("past snowfall refers to complete calendar days, including across New Year",()=>{
  const d=dashboard();
  assert.equal(d.pastSnowRange(),"12/30–1/1 JST");
  for(const [lang,estimate] of [["en",/est/i],["zh",/估/],["ja",/推定/]]){
    d.state.lang=lang;
    for(const key of ["tfPast72","sortPast72","posterPast72","past72hLabel","topPast72","freshSnow72","winPast72Total"]){
      assert.match(d.t(key),estimate);
      assert.doesNotMatch(d.t(key),/actual|実績|實測|72/i);
    }
  }
});

test("only a positive reported day can be the 14-day peak, including with partial forecasts",()=>{
  const d=dashboard(),s=d.state;
  for(const [series,idx,amount] of [
    [[null,...Array(13).fill(0)],-1,0],[Array(14).fill(null),-1,null],
    [Array(14).fill(0),-1,0],[[0,3,2,3],1,3],[[null,0,4.2],2,4.2]
  ]){
    const r={models:{metno:[null,null,null,...series]}};
    d.applySourceToResort(r,"metno",s.pastDays,s.allDates);
    assert.equal(r.peak_14d_idx,idx);
    assert.equal(r.peak_14d_date,idx<0?null:s.allDates[s.pastDays+idx]);
    assert.equal(r.peak_14d_cm,amount);
  }
});

test("empty rankings distinguish missing forecast, filters, opening reports and independent sources",()=>{
  const d=dashboard(),s=d.state;
  const eligible={list:[{}]};
  s.openOnly=true;
  assert.match(d.emptyRankingMessage({list:[]}),/confirmed open/);
  assert.match(d.emptyRankingMessage({list:[],noMatches:true}),/search/);
  assert.match(d.emptyRankingMessage(eligible),/MET Norway.*date or weather model/);
  s.posterMode="night";
  assert.equal(d.emptyRankingMessage(eligible),"Overnight unavailable");
  s.posterMode="snowpack";
  assert.match(d.emptyRankingMessage(eligible),/Snow depth/);
  s.forecastExpired=true;
  assert.match(d.emptyRankingMessage(eligible),/expired/);
});
