const {test}=require("node:test");
const assert=require("node:assert/strict");
const {display}=require("../data/trail-names.js");
const names=raw=>["zh","en","ja"].map(lang=>display(raw,lang,"Unnamed"));
test("localized names and bilingual aliases follow the page language",()=>{
  assert.deepEqual(names({ja:"日本語",en:"English",zh:"繁中"}),["繁中","English","日本語"]);
  assert.deepEqual(names("ファミリーコース, Family"),["家庭雪道","Family","ファミリーコース"]);
  assert.deepEqual(names("ヤマバト, Yamabato"),["Yamabato","Yamabato","ヤマバト"]);
  assert.deepEqual(names("Gigi, ジジ"),["Gigi","Gigi","ジジ"]);
  assert.deepEqual(names("望羊コース"),Array(3).fill("望羊コース"));
  assert.deepEqual(names("260万ダラー, $2,600,000"),["$2,600,000","$2,600,000","260万ダラー"]);
  assert.equal(display("第2ザイラーB, Second Sailer A, 第2ザイラーB, Second Sailer B","en"),"Second Sailer B");
});
test("preserve codes and show a localized fallback for missing names",()=>{
  for(const n of [null,"","*"])assert.deepEqual(names(n),Array(3).fill("Unnamed"));
  for(const n of ["α350","Champion, Utopia","A-1"])assert.deepEqual(names(n),Array(3).fill(n));
  for(const [, , paths] of Object.values(require("../data/terrain/routes.json")))
    for(const [raw] of paths)assert.ok(names(raw).every(s=>s.trim()));
});
