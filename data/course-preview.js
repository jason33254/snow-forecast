// Load third-party artwork only after a preview is requested.
const coursePreview=(()=>{
  const labels={
    zh:["預覽地圖","地圖版本","縮小","放大","重設","開啟原圖","關閉","正在載入地圖…","未能載入此版本的地圖。","此版本請到官方網站查看。","雪場官網"],
    ja:["地図をプレビュー","地図の版","縮小","拡大","リセット","公式版を開く","閉じる","読み込み中…","この地図を読み込めませんでした。","この版は公式サイトでご覧ください。","公式サイト"],
    en:["Preview map","Map edition","Zoom out","Zoom in","Reset","Open original","Close","Loading map…","Map preview unavailable.","Open this edition on the official site.","Resort website"]
  };
  function open(info,resort,lang){
    if(document.querySelector(".course-preview"))return;
    const [,edition,minus,plus,reset,original,close,loading,failed,external,website]=labels[lang]||labels.en;
    const modal=document.createElement("dialog");
    modal.className="course-preview";
    modal.setAttribute("aria-label",resort+" · "+info.title);
    modal.innerHTML=`<header><strong></strong><button type="button" aria-label="${close}">×</button></header>
      <select aria-label="${edition}"></select>
      <div class="course-viewport" tabindex="0"><span role="status"></span></div>
      <footer><button type="button" aria-label="${minus}">−</button>
      <button type="button" aria-label="${reset}">100%</button>
      <button type="button" aria-label="${plus}">+</button>
      <a target="_blank" rel="noopener noreferrer">${original} ↗</a></footer>`;
    const find=s=>modal.querySelector(s);
    find("strong").textContent=resort+" · "+info.title;
    const select=find("select"),box=find(".course-viewport"),status=find("span");
    const [dismiss,out,fit,zoom]=modal.querySelectorAll("button");
    const link=find("a");
    const editions=info.editions;
    editions.forEach((entry,i)=>select.add(new Option(entry.label,String(i))));
    select.selectedIndex=editions.findIndex(entry=>entry.preview);
    let scale=1,image;
    function resize(next){
      const cx=(box.scrollLeft+box.clientWidth/2)/scale;
      const cy=(box.scrollTop+box.clientHeight/2)/scale;
      scale=next;
      if(image){
        image.style.width=scale*100+"%";
        image.style.height=scale*100+"%";
      }
      box.scrollLeft=cx*scale-box.clientWidth/2;
      box.scrollTop=cy*scale-box.clientHeight/2;
      fit.textContent=scale*100+"%";
      fit.disabled=out.disabled=scale===1;
      zoom.disabled=!image || !image.naturalWidth || scale>=8;
    }
    function show(){
      const entry=editions[select.selectedIndex];
      link.href=entry.url;
      link.textContent=original+" ↗";
      image?.remove();
      image=null;
      resize(1);
      status.textContent=entry.preview?loading:external;
      if(!entry.preview)return;
      const img=new Image();
      image=img;
      img.alt=resort+" · "+entry.label;
      img.referrerPolicy="no-referrer";
      function unavailable(){
        if(image!==img)return;
        status.textContent=failed;
        if(info.pageUrl && info.pageUrl!==entry.url){
          link.href=info.pageUrl;
          link.textContent=website+" ↗";
        }
      }
      img.onload=()=>{
        if(image!==img)return;
        if(!img.naturalWidth||!img.naturalHeight)return unavailable();
        status.textContent="";
        box.append(img);
        resize(1);
      };
      img.onerror=unavailable;
      img.src=entry.url;
    }
    out.onclick=()=>resize(scale/2);
    zoom.onclick=()=>resize(scale*2);
    fit.onclick=()=>resize(1);
    select.onchange=show;
    dismiss.onclick=()=>modal.close();
    modal.onkeydown=e=>e.stopPropagation();
    modal.onclose=()=>{image=null;modal.remove();};
    document.body.append(modal);
    modal.showModal();
    show();
  }
  return {open,label:lang=>(labels[lang]||labels.en)[0]};
})();
