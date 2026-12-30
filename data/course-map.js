// Language is that of the piste labels/legend on the reviewed map.
// Never inherit a language or season from a landing page or the catalogue.
const courseMap=(()=>{
  const tags={"zh-Hant":"繁體中文","zh-Hans":"简体中文",en:"English",ja:"日本語"};
  const orders={zh:["zh-Hant","zh-Hans","en","ja"],en:["en","ja","zh-Hant","zh-Hans"],ja:["ja","en","zh-Hant","zh-Hans"]};
  function select(entry,lang,season){
    if(!entry)return null;
    const order=orders[lang]||orders.en;
    const versions=(entry.maps||[]).filter(m=>m.languages?.some(l=>(l==="zxx"||order.includes(l))));
    const parts=m=>[m.languages,m.facilityLanguages,m.legendLanguages,m.indexLanguages].filter(Boolean);
    function priority(m){
      // Prefer a full translation, then useful translated keys or facilities.
      // Numbered routes are language-neutral when the edition is current.
      if(m.languages.includes("zxx"))return m.season===season?0:order.length;
      const groups=parts(m);
      const i=order.findIndex(l=>groups.some(g=>g.includes(l)));
      return groups.every(g=>g.includes(order[i]))?i:i+0.5;
    }
    const old=m=>!!m.season && m.season<season;
    versions.sort((a,b)=>Number(old(a))-Number(old(b)) || (old(a)?b.season.localeCompare(a.season):0) || priority(a)-priority(b) ||
      Number(b.season===season)-Number(a.season===season));
    const pastOnly=versions.length>0 && old(versions[0]);
    const current=pastOnly && entry.sourcePage ? null : versions[0];
    const pageUrl=entry.sourcePage;
    if(!current&&!pageUrl)return null;
    const word=(zh,en,ja)=>lang==="zh"?zh:lang==="ja"?ja:en;
    const languages=list=>list.map(l=>tags[l]).join(" / ");
    function name(m){
      const mixed=parts(m).length>1;
      const trail=m.languages.includes("zxx")?word("圖示及路線標記","Route markings only","記号・ルートのみ"):
        (mixed?word("雪道 ","Trails ","コース "):"")+languages(m.languages);
      const labels=[trail];
      if(m.facilityLanguages)labels.push(word("設施 ","Facilities ","施設 ")+languages(m.facilityLanguages));
      if(m.legendLanguages)labels.push(word("圖例 ","Legend ","凡例 ")+languages(m.legendLanguages));
      if(m.indexLanguages)labels.push(word("索引 ","Index ","索引 ")+languages(m.indexLanguages));
      return labels.join(" · ");
    }
    const seasonText=m=>!m.season?word("雪季未核實","Season unverified","年度未確認"):
      (old(m)?word("舊版 ","Past season ","旧版 "):"")+m.season;
    const title=current?.kind==="winterSafety"?word("冬季安全路線圖","Winter safety map","冬山安全マップ"):
      current?.kind==="slopeProfile"?word("雪道坡度示意圖","Slope profile","ゲレンデ断面図"):
      current?word("官方雪道圖","Official trail map","公式ゲレンデマップ"):word("雪場相關網站","Resort information","スキー場情報");
    const unknown=word("地圖語言及雪季未核實","Map language and season unverified","マップの言語・年度未確認");
    const notes=[];
    if(pastOnly)notes.push(word("只核實到舊版，請向雪場確認最新雪道。","Only past editions verified. Check current trails with the resort.","旧版のみ確認済み。最新情報は施設にご確認ください。"));
    if(!current&&!pastOnly)notes.push(unknown);
    if(current){
      if(lang==="zh"&&!current.languages.includes("zxx")&&!current.languages.includes("zh-Hant")){
        const groups=parts(current);
        if(groups.some(g=>g.includes("zh-Hant")))notes.push("此圖僅部分內容為繁體中文。");
        else if(groups.some(g=>g.includes("zh-Hans")))notes.push(groups.length===1&&current.languages.length===1?"此圖只有簡體中文。":"此圖含簡體中文，未有繁體中文。");
        else notes.push(versions.some(m=>m.languages.includes("zh-Hant"))?"繁體中文圖為舊版。":"暫未核實到繁體中文地圖。");
      }
      notes.push(seasonText(current));
    }
    const badge=current?name(current):pastOnly?word("僅舊圖","Old maps only","旧版のみ"):word("未核實","Unverified","未確認");
    const shortLabel=title+" · "+badge;
    return {primaryUrl:current?.url||pageUrl,pageUrl,title,badge,shortLabel,tooltip:shortLabel+" · "+notes.join(" "),
      notice:notes.join(" "),badgeCls:current?"":"web",
      editions:versions.map(m=>({
        url:m.url,label:name(m)+" · "+seasonText(m),
        preview:!m.interactive && /^https:\/\/[^?#]+\.(?:png|jpe?g|gif|webp|avif)(?:[?#]|$)/i.test(m.url)
      })),
      alternatives:versions.slice(current?1:0).map(m=>({url:m.url,label:name(m)+(current && m.season===current.season?"":" · "+seasonText(m))}))};
  }
  return {select};
})();
if(typeof module!=="undefined")module.exports=courseMap;
