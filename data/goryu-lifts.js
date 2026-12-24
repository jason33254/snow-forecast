// A separate, public report branch keeps lift checks independent of forecast builds.
const goryuLifts = (() => {
  const source = "https://www.hakubagoryu.jp/ski/gelande/lift-and-gondola-status/";
  const feed = "https://raw.githubusercontent.com/jason33254/snow-forecast/lift-reports/goryu.json";
  const minute = 60000;
  let pending, last, attempt = 0;
  async function load() {
    if (pending) return pending;
    if (Date.now()-attempt < 3*minute) return last;
    attempt = Date.now();
    const controller = new AbortController();
    const timer = setTimeout(()=>controller.abort(),8000);
    pending = fetch(feed,{signal:controller.signal,credentials:"omit",referrerPolicy:"no-referrer",cache:"no-store"})
      .then(r=>r.ok?r.json():null).then(report=>{
        if (report?.areas?.length===2) last=report;
      }).catch(()=>{}).finally(()=>{clearTimeout(timer);pending=null;});
    await pending;
    return last;
  }
  function fresh(stamp, minutes, now) {
    const time=Date.parse(stamp);
    return Number.isFinite(time) && time<=now+5*minute && now-time<minutes*minute &&
      japanDate(0,time)===japanDate(0,now);
  }
  function status(raw) {
    switch(raw) {
      case "運行中": return wording("運行中","Running","運行中");
      case "運休中": return wording("停駛","Suspended","運休中");
      case "準備中": return wording("準備中","Preparing","準備中");
      case "一時運休": return wording("暫停運行","Temporarily suspended","一時運休");
      case "営業終了": return wording("已結束營業","Closed for the day","営業終了");
      default: return raw;
    }
  }
  function add(parent,tag,text) {
    const node=document.createElement(tag);
    node.textContent=text;
    parent.append(node);
    return node;
  }
  function render(host,report,now=Date.now()) {
    const open=host.querySelector("details")?.open;
    host.replaceChildren();
    add(host,"strong",wording("今日纜車 · 白馬五龍","Today's lifts · Hakuba Goryu","本日のリフト · 白馬五竜"));
    const unknown=wording("暫無近期公告，請查看官網","No recent report. Check the official site.","最新情報は公式サイトをご確認ください");
    const clock=s=>new Date(s).toLocaleTimeString("en-GB",{timeZone:"Asia/Tokyo",hour:"2-digit",minute:"2-digit"});
    if (fresh(report?.checked,45,now)) {
      const details=add(host,"details","");
      details.open=!!open;
      add(details,"summary",wording("各纜車狀態","All lift reports","運行状況一覧"));
      for(const id of ["toomi","iimori"]) {
        const area=report.areas.find(a=>a.id===id);
        const title=id==="toomi" ? wording("阿爾卑斯平／遠見","Alps Daira / Toomi","アルプス平／とおみ") :
          wording("飯森","Iimori","いいもり");
        const section=add(details,"section","");
        add(section,"b",title);
        if(!fresh(area?.updated,360,now)) {
          add(section,"small",unknown);
          continue;
        }
        const time=clock(area.updated)+" JST";
        add(section,"small",wording("官方更新 ","Official update ","公式更新 ")+time);
        for(const [name,raw,note] of area.rows) {
          const gondola=name==="五竜テレキャビン";
          const row=add(section,"div","");
          add(row,"span",gondola?wording("五龍纜車","Goryu Telecabin",name):name);
          const badge=add(row,"b",status(raw));
          badge.dataset.service=raw==="運行中"?"running":raw.includes("運休")?"stopped":"other";
          if(note) add(row,"small",note);
          if(gondola) {
            const main=row.cloneNode(true);
            main.querySelector("span").append(" · "+time);
            host.insertBefore(main,details);
          }
        }
      }
      add(host,"small",wording("本站查核 ","Checked ","取得 ")+clock(report.checked)+" JST");
    } else add(host,"small",unknown);
    const link=add(host,"a",wording("查看官方最新狀態 ↗","Latest official status ↗","公式の最新情報 ↗"));
    link.href=source;
    link.target="_blank";
    link.rel="noopener noreferrer";
  }
  class Report extends HTMLElement {
    connectedCallback() {
      add(this,"small",wording("查詢纜車狀態…","Checking lifts…","運行状況を確認中…"));
      this.refresh=async()=>{
        if(document.hidden) return;
        await load();
        if(this.isConnected) render(this,last);
      };
      this.refresh();
      this.timer=setInterval(this.refresh,minute);
      document.addEventListener("visibilitychange",this.refresh);
    }
    disconnectedCallback() {
      clearInterval(this.timer);
      document.removeEventListener("visibilitychange",this.refresh);
    }
  }
  customElements.define("goryu-lifts",Report);
  return {fresh,status,render};
})();
