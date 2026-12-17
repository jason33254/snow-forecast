// OpenSkiMap combines local names and aliases. Match complete names only:
// a trail number, branch or suffix is part of its identity on the mountain.
const trailNames = (() => {
  // Traditional Chinese display translations, not official signage.
  const glossary = new Map([
    ["ファミリーコース","Family","家庭雪道"],
    ["パノラマコース","Panorama","全景雪道"],
    ["チャンピオンコース","Champion","冠軍雪道"],
    ["チャレンジコース","Challenge","挑戰雪道"],
    ["林間コース","Forest Course","林間雪道"],
    ["白樺コース","Shirakaba","白樺雪道"],
    ["しらかばコース","Shirakaba","白樺雪道"],
    ["迂回コース","Detour Route","迂迴雪道"],
    ["迂回路","Bypass","迂迴道"],
    ["センターコース","Center","中央雪道"],
    ["グリーンコース","Green","綠色雪道"],
    ["シルバーコース","Silver","銀色雪道"],
    ["高原コース","Kogen","高原雪道"],
    ["粉雪コース","Konayuki","粉雪雪道"],
    ["パラダイスコース","Paradise","天堂雪道"],
    ["国体コース","Kokutai","國體雪道"],
    ["パラレルコース","Parallel","平行雪道"],
    ["キングエリア連絡通路","King Area Access Pass","King 區連接道"],
    ["HANAZONOパーク","Hanazono Park","花園滑雪公園"],
    ["朝里パノラマ","Asari Panorama","朝里全景雪道"],
    ["シルバードリーム","Silver Dream","銀色夢想"],
    ["ダイナミックコース","Dynamic"],
    ["ロマンスコース","Romance"],
    ["スカイラインコース","Skyline"]
  ].map(([ja,en,zh])=>[ja,{en,zh}]));
  const local = /[\p{Script=Han}\p{Script=Katakana}\p{Script=Hiragana}]/u;
  function parse(raw) {
    if (raw && typeof raw==="object") return raw;
    const name = raw?.trim();
    if (!name || name==="*") return {};
    // Conflicting A/B aliases for Appi. Both local labels specify B.
    if (name==="第2ザイラーB, Second Sailer A, 第2ザイラーB, Second Sailer B")
      return {ja:"第2ザイラーB",en:"Second Sailer B"};
    const parts=name.split(/,\s+/);
    const ja=parts.filter(s=>local.test(s)), en=parts.filter(s=>!local.test(s));
    // Route codes remain usable across languages.
    if (/^[A-Za-zΑ-ω]?[- ]?\d+[A-Za-z]?$/.test(name))return {ja:name,en:name};
    if (!ja.length) return {en:name};
    if (!en.length) return {ja:name};
    if (ja.length===2 && en.length===2) return {ja:ja.join(" / "),en:en.join(" / ")};
    return {ja:ja[0],en:en[0]};
  }
  function display(raw,lang,unnamed) {
    const entry=parse(raw);
    const ja=entry.ja?.trim();
    const translation=glossary.get(ja);
    const en=entry.en?.trim() || translation?.en;
    const zh=entry.zh?.trim() || translation?.zh;
    if(lang==="ja")return ja || unnamed;
    return (lang==="zh" && zh) || en || ja || unnamed;
  }
  return {display};
})();
if(typeof module!=="undefined")module.exports=trailNames;
