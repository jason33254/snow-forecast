// A separate, public report branch keeps lift checks independent of forecast builds.
const goryuLifts = (() => {
  const source = "https://www.hakubagoryu.jp/ski/gelande/lift-and-gondola-status/";
  const feed = "https://raw.githubusercontent.com/jason33254/snow-forecast/lift-reports/goryu.json";
  const minute = 60000;
  let pending, last, attempt = 0;
  async function load() {
    if (pending) return pending;
    if (Date.now()-attempt < (fresh(last?.checked,45,Date.now()) ? 3 : 1)*minute) return last;
    attempt = Date.now();
    const controller = new AbortController();
    const timer = setTimeout(()=>controller.abort(),8000);
    // A cached raw response can outlive a newer lift-reports commit.
    const url=feed+"?window="+Math.floor(attempt/(3*minute));
    pending = fetch(url,{signal:controller.signal,credentials:"omit",referrerPolicy:"no-referrer",cache:"no-store"})
      .then(r=>r.ok?r.json():null).then(report=>{
        if (report?.areas?.length===2 && fresh(report.checked,45,Date.now()) &&
          (!last || Date.parse(report.checked)>Date.parse(last.checked))) last=report;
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
  // OpenSkiMap lifts.geojson, © OpenStreetMap contributors (ODbL).
  // Way vertices projected into hakuba_goryu's coverage.csv square, units 1/10000.
  const routes=[
    ["とおみ第1ペアリフト","way/309911072",[7970,5468,7854,5453,7637,5425,7420,5397,7232,5373,7065,5351,6887,5328]],
    ["五竜テレキャビン","way/309911071",[7793,5287,7651,5288,7126,5290,6764,5297,6327,5299,6252,5300,6193,5301,5866,5305,5280,5314,5138,5324,4738,5327,4608,5320,4324,5333,4017,5324,3342,5339,3199,5333,2855,5335,2423,5341,2213,5341,2183,5341,2061,5343]],
    ["ミルキーフォーリフト","way/309911076",[8129,3394,8060,3494,7991,3594,7885,3747,7748,3943,7626,4119,7512,4284,7390,4460,7270,4632,7217,4707]],
    ["いいもり第1高速ペアリフト","way/309911078",[8906,3570,8774,3688,8643,3806,8478,3954,8235,4172,8046,4342,7831,4534,7674,4684]],
    ["とおみスカイフォーリフト","way/309911074",[8143,5855,7998,5831,7874,5810,7735,5787,7495,5747,7313,5716,7172,5693,7023,5668,6866,5642,6607,5598,6434,5569,6095,5512,5864,5474,5556,5422,5382,5393]],
    ["とおみ第2ペアリフト","way/309911073",[7065,5391,6684,5326,6506,5295,6058,5218,5596,5139,5398,5105,5218,5075,5068,5049,4858,5013]],
    ["アルプス第2・第4ペアリフト","way/309911080",[3233,6222,3076,6263,2941,6301,2831,6339,2598,6396,2399,6454,2224,6513,2078,6556,1963,6596,1689,6682,1633,6701,1584,6717]],
    ["アルプス第2・第4ペアリフト","way/309911079",[3220,6196,3056,6244,2914,6285,2811,6315,2604,6381,2405,6444,2233,6498,2110,6537,1959,6585,1681,6673,1503,6730,1393,6764,1094,6859]],
    ["LAND ROVER コスモフォーリフト","way/309911075",[7886,3251,7763,3294,7620,3343,7379,3427,7317,3448,7168,3500,6958,3573,6729,3652,6442,3752,6325,3792,6228,3826,6117,3864,5912,3935,5694,4011,5481,4085,5414,4108]],
    ["いいもり第6ペアリフト","way/309911077",[7912,4808,7560,4864,7356,4897,7129,4934,6885,4973,6811,4985,6766,4992,6648,5011,6430,5046,6284,5070,6100,5099,5996,5116]],
    ["アルプス第3ペアリフト","way/309911081",[3250,5878,2787,5980,2464,6051,2129,6124,2007,6151,1805,6195,1637,6232,1501,6261,1321,6301]],
    ["アルプス第1ペアリフト","way/309911070",[2105,4765,2036,4883,1975,4987,1916,5089,1866,5175,1800,5288,1729,5411,1644,5557,1573,5679,1486,5829,1336,6087,1272,6196,1168,6375]],
  ];
  function reading(report,[name,way],now) {
    const unknown={name,kind:"unknown",raw:"",note:""};
    if(!fresh(report?.checked,45,now))return unknown;
    const hour=new Date(now+540*minute).getUTCHours();
    if(hour>=18 && /^とおみ(スカイフォー|第2ペア)/.test(name))name+="（ナイター営業時）";
    if(hour<8 && name.startsWith("とおみスカイ"))name+="（早朝営業時）";
    for(const area of report.areas){
      if(!fresh(area.updated,360,now))continue;
      const found=area.rows.find(row=>row[0]===name);
      if(!found)continue;
      const [,raw,note]=found;
      let kind=raw==="運行中"?"running":raw==="準備中"?"waiting":
        raw.includes("運休")||raw==="営業終了"?"stopped":"unknown";
      if(/一時運休|下山のみ/.test(note))kind="restricted";
      if(name.includes("第2・第4") && kind!=="stopped"){
        const number=way==="way/309911080"?2:4;
        if(!note.normalize("NFKC").includes("第"+number+"営業"))return {...unknown,note,updated:area.updated};
      }
      return {name,kind,raw,note,updated:area.updated};
    }
    return unknown;
  }
  const styles={
    running:["#39f5ac","✓",[]],waiting:["#ffd256","Ⅱ",[6,3]],
    stopped:["#ff657c","×",[3,4]],restricted:["#ffab47","!",[5,3]],unknown:["#c0cedc","?",[1,4]]
  };
  function paint(view,ctx,project,dpr){
    view.liftHits=[];
    view.liftMarkers=[];
    if(!view.lifts?.enabled)return;
    ctx.save();
    ctx.scale(dpr,dpr);
    const markers=[];
    for(const line of view.lifts.lines){
      const gondola=line.route[1]==="way/309911071";
      if(view.zoom<.9&&!gondola)continue;
      const [color,icon,dash]=styles[line.info.kind];
      const path=new Path2D(),points=[];
      let started=false;
      for(const vertex of line.xyz){
        const pt=project(...vertex);
        if(!pt){started=false;continue;}
        const [x,y]=pt;
        if(started)path.lineTo(x,y);else path.moveTo(x,y);
        started=true;
        points.push(pt);
        view.liftHits.push([x,y,line]);
      }
      ctx.setLineDash([]);ctx.strokeStyle="#071526";ctx.lineWidth=gondola?6:4.5;ctx.stroke(path);
      ctx.setLineDash(dash);ctx.strokeStyle=color;ctx.lineWidth=gondola?4:2.5;ctx.stroke(path);
      for(const ratio of [.5,.3,.7,.15,.85]){
        const p=points[Math.floor(points.length*ratio)];
        if(!p||markers.some(([x,y])=>Math.hypot(x-p[0],y-p[1])<20))continue;
        markers.push([...p,color,icon]);
        view.liftMarkers.push([...p,line]);break;
      }
    }
    ctx.setLineDash([]);ctx.textAlign="center";ctx.textBaseline="middle";ctx.font="bold 14px sans-serif";
    for(const [x,y,color,icon] of markers){
      ctx.beginPath();ctx.arc(x,y,9,0,2*Math.PI);
      ctx.fillStyle="#071526";ctx.fill();ctx.strokeStyle=color;ctx.lineWidth=2;ctx.stroke();
      ctx.fillStyle=color;
      if(icon==="Ⅱ"){
        ctx.fillRect(x-4,y-4,3,8);ctx.fillRect(x+1,y-4,3,8);
      }else ctx.fillText(icon,x,y+.5);
    }
    ctx.restore();
  }
  function attach(host,view,lines,draw){
    const toggle=host.querySelector(".mt-cables"), tip=host.querySelector(".mt-cable-info");
    const clock=stamp=>new Date(stamp).toLocaleTimeString("en-GB",{timeZone:"Asia/Tokyo",hour:"2-digit",minute:"2-digit"});
    const layer=view.lifts={lines,enabled:true};
    let picked=null;
    function select(line){
      picked=line;
      tip.hidden=!line;
      if(!line)return;
      const {name,kind,raw,note,updated}=line.info;
      tip.textContent=[name,raw?status(raw):wording("未確認","Unconfirmed","未確認"),note,updated&&clock(updated)+" JST"].filter(Boolean).join(" · ");
    }
    layer.select=select;
    function update(){
      const now=Date.now();
      for(const line of lines)line.info=reading(last,line.route,now);
      const recent=fresh(last?.checked,45,now) && lines.some(l=>l.info.updated);
      toggle.textContent=recent ? "🚡 "+wording("現況","Now","現在")+" "+clock(last.checked)+" JST"
        : "🚡 "+wording("待更新","Pending","更新待ち");
      const link=host.querySelector(".mt-lift-tools a");
      if(link)link.textContent=recent?"↗":wording("官網 ↗","Official ↗","公式 ↗");
      toggle.title=wording("查核時間 · 點纜車查看公告","Check time · Tap a lift for its report","取得時刻 · リフトをタップ");
      toggle.setAttribute("aria-pressed",layer.enabled);
      select(picked);
      draw();
    }
    toggle.onclick=()=>{layer.enabled=!layer.enabled;select(null);update();};
    tip.onclick=()=>select(null);
    layer.update=update;
    const refresh=async()=>{
      if(document.hidden||view.flat||!host.isConnected)return;
      await load();
      if(view.lifts===layer)update();
    };
    layer.refresh=refresh;
    update();refresh();
    const timer=setInterval(refresh,minute);
    document.addEventListener("visibilitychange",refresh);
    return ()=>{
      clearInterval(timer);
      document.removeEventListener("visibilitychange",refresh);
      view.lifts=null;
    };
  }
  return {fresh,status,routes,reading,paint,attach,source};
})();
