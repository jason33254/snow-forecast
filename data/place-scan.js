// A screenshot stays in this tab. Only an explicitly chosen line enters the form.
const placeScan=(()=>{
  const privateLine=/@|https?:|www\.|\b(?:e-?mail|phone|tel|guest name|reservation|booking(?!\s+(?:lodge|inn|hotel|villa|resort)\s*$)|confirmation|invoice|password|passcode|pin|payment|receipt|order|card)\b|[訂订][單单]|預約|確認碼|確認代碼|確認番[号號]|予約|[電电][話话]|姓名|氏名|住客|聯絡|郵件|支払|付款|(?:\d[\s().+-]*){9}|\b[A-Z]{2,6}\d{5,}\b/iu;
  const other=/^(?!.*\bbed\s*(?:&|and)\s*breakfast$).*\bbreakfast\b|check[ -]?(in|out)|\b(?:room(?!\s+(?:lodge|hotel|inn|resort)\s*$)|bed(?!\s*(?:&|and)\s*breakfast\s*$)|night[s]?|details|cancel\w*|sunday|monday|tuesday|wednesday|thursday|friday|saturday)\b|入住|退房|宿泊日|キャンセル|保障|保證|房間|房型|床型|取消|日[期付]|來源|\d{1,2}:\d\d|\d+月\d+日/iu;
  const prefix=/^(?:stay at\s+|(?:place|location|property|hotel name|address|地點|住宿名稱|酒店名稱|飯店名稱|地址|地点|住所|所在地|宿泊施設名)\s*[:：]\s*)/iu;
  const place=/ホテル|旅館|民宿|民泊|ペンション|コテージ|温泉|溫泉|ゲストハウス|山荘|山莊|ロッジ|マンション|アパート|飯店|酒店|客棧|旅店|車站|公寓|大廈|駅|スキー場|滑雪場|\b(?:guest house|bed\s*(?:&|and)\s*breakfast|inn|hotel|resort|lodge|villa|hostel|apartment[s]?|chalet|guesthouse|ryokan|cabin|cottage|house|station|airport|residence|onsen|street|road)\b/iu;
  const address=/[都道府県縣市区區郡町村丁目路街巷號].{2,}|\p{L}{3,}.*\d+[-−ー]\d+/u;
  const clean=line=>line.normalize("NFKC").replace(/^[•·|_\s]+/u,"").trim()
    .replace(/([\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}ー])[\s_]+(?=[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}ー])/gu,"$1")
    .replace(/\s+/g," ");
  function candidates(text){
    const lines=text.split(/\r?\n/).map(clean).filter(Boolean);
    const options=[];
    const safe=s=>s.length>=2&&s.length<=120&&/\p{L}/u.test(s)&&!privateLine.test(s)&&!other.test(s);
    for(const [i,line] of lines.entries()){
      let value=line.replace(prefix,"").trim();
      if(!safe(value)||/^(日本|住所|所在地|地點|地址|酒店|旅館|hotel|address|location|japan)$/iu.test(value))continue;
      const labelled=value!==line;
      value=value.replace(/([温溫]泉)\s*[,、]\s*/u,"$1");
      const next=lines[i+1];
      if(labelled&&next&&/^[ぁ-んァ-ヶー]{1,6}[一-龥ぁ-ん]{0,6}$/u.test(next)&&safe(next)&&value.length+next.length<=120)value+=next;
      const score=labelled?4:place.test(value)?3:address.test(value)?2:lines.length===1?1:0;
      if(score)options.push({value,score});
      // An onsen area sometimes precedes the actual property name.
      const short=value.match(/^.{2,}[温溫]泉([ぁ-んァ-ヶー一-龥]{4,})$/u);
      if(short)options.push({value:short[1],score:1});
    }
    const ranked=options.sort((a,b)=>b.score-a.score).map(o=>o.value);
    return [...new Set(ranked)].filter(v=>!ranked.some(longer=>longer!==v&&longer.startsWith(v))).slice(0,5);
  }

  function html(){
    return `<div class="stay-shortcuts">
      <button id="scan-open" class="icon-btn" type="button">${wording("從截圖找地點","Find in screenshot","画像から探す")}</button>
      <button id="pin-open" class="icon-btn" type="button">${wording("在地圖標記","Drop a pin","地図で指定")}</button>
    </div>
    <input id="scan-file" type="file" accept="image/png,image/jpeg,image/webp" hidden>
    <div id="scan-panel" hidden>
      <div id="scan-state" role="status"></div>
      <div id="scan-choices"></div>
      <button id="scan-clear" type="button" class="icon-btn">${t("planClose")}</button>
    </div>`;
  }

  // Bound canvas size on mobile, including long scrolling screenshots.
  async function recognise(file,signal,progress){
    if(!["image/png","image/jpeg","image/webp"].includes(file.type)||file.size>20*1024*1024)throw Error("Unsupported image");
    const img=new Image(),url=URL.createObjectURL(file);
    const canvas=document.createElement("canvas");
    let worker;
    const stop=()=>{worker?.terminate();worker=null;};
    signal.addEventListener("abort",stop,{once:true});
    try{
      img.src=url;
      await img.decode();
      if(signal.aborted)return [];
      const scale=Math.min(1,840/img.width,2400/Math.max(img.width,img.height),Math.sqrt(2200000/(img.width*img.height)));
      canvas.width=Math.max(1,Math.round(img.width*scale));
      canvas.height=Math.max(1,Math.round(img.height*scale));
      const ctx=canvas.getContext("2d");
      ctx.imageSmoothingQuality="high";
      ctx.fillStyle="white";
      ctx.fillRect(0,0,canvas.width,canvas.height);
      ctx.drawImage(img,0,0,canvas.width,canvas.height);
      const base=new URL("data/place-ocr/",document.baseURI).href;
      const {default:ocr}=await import(base+"tesseract.esm.min.js");
      if(signal.aborted)return [];
      worker=await ocr.createWorker("jpn+chi_tra+eng",1,{
        workerPath:base+"worker.min.js",workerBlobURL:false,corePath:base,langPath:base,
        logger:m=>{if(m.status==="recognizing text")progress(Math.round(m.progress*100));}
      });
      if(signal.aborted)return [];
      await worker.setParameters({tessedit_pageseg_mode:ocr.PSM.SPARSE_TEXT});
      if(signal.aborted)return [];
      const {data}=await worker.recognize(canvas);
      return candidates(data.text);
    }finally{
      stop();
      signal.removeEventListener("abort",stop);
      URL.revokeObjectURL(url);
      canvas.width=canvas.height=0;
    }
  }

  function setup(dialog,choose){
    const el=id=>dialog.querySelector("#scan-"+id);
    const file=el("file"),panel=el("panel"),status=el("state"),choices=el("choices");
    let job;
    function clear(){
      job?.abort();
      job=null;
      panel.hidden=true;
      status.textContent="";
      choices.replaceChildren();
      file.value="";
    }
    el("open").onclick=()=>file.click();
    el("clear").onclick=clear;
    file.onchange=async()=>{
      const selected=file.files[0];
      if(!selected)return;
      clear();
      job=new AbortController();
      const {signal}=job;
      panel.hidden=false;
      status.textContent=wording("正在載入裝置端辨認工具，首次約 10 MB…","Loading on-device reader, about 10 MB on first use…","端末内の認識機能を準備中（初回約10 MB）…");
      const failure=wording("無法辨認。請裁剪至地點名稱或地址後重試，或直接在地圖標記。","Try cropping to the place name or address, or drop a pin.","地名・住所だけに切り抜いて再試行するか、地図で指定してください。");
      const timer=setTimeout(()=>{if(!signal.aborted){job.abort();status.textContent=failure;}},60000);
      try{
        const rows=await recognise(selected,signal,n=>{
          if(!signal.aborted)status.textContent=wording("正在裝置上辨認","Reading on this device","端末内で認識中")+" "+n+"%";
        });
        if(signal.aborted)return;
        status.textContent=rows.length?wording("選擇地點，核對文字後再搜尋。","Pick a place and check the text before searching.","候補を選び、文字を確認してから検索してください。"):failure;
        for(const row of rows){
          const button=document.createElement("button");
          button.type="button";
          button.textContent=row;
          button.onclick=()=>{clear();choose(row);};
          choices.append(button);
        }
      }catch{
        if(!signal.aborted)status.textContent=failure;
      }finally{clearTimeout(timer);}
    };
    return clear;
  }
  return {candidates,html,setup};
})();
if(typeof module!=="undefined")module.exports=placeScan;
