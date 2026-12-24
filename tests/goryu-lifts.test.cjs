const test=require("node:test");
const assert=require("node:assert/strict");
const vm=require("node:vm");
const code=require("node:fs").readFileSync("data/goryu-lifts.js","utf8");
const {fresh,status}=vm.runInNewContext(code+"\ngoryuLifts",{
  HTMLElement:class {},customElements:{define(){}},wording:(zh,en)=>en,
  japanDate:(_,n)=>new Date(n+9*3600000).toISOString().slice(0,10)
});
test("lift checks expire independently from official updates and reset at JST midnight",()=>{
  const now=Date.parse("2026-12-24T13:30:00+09:00");
  assert.ok(fresh("2026-12-24T11:56:00+09:00",360,now));
  assert.ok(!fresh("2026-12-24T11:56:00+09:00",45,now));
  assert.ok(!fresh("2026-12-24T23:55:00+09:00",45,Date.parse("2026-12-24T15:02Z")));
  assert.ok(!fresh(null,360,now));
  assert.ok(!fresh("2026-12-24T14:00:00+09:00",45,now));
});
test("preparing does not imply a closure and unfamiliar official labels survive",()=>{
  assert.equal(status("準備中"),"Preparing");
  assert.equal(status("運行中"),"Running");
  assert.equal(status("運休中"),"Suspended");
  assert.equal(status("下山のみ"),"下山のみ");
});
