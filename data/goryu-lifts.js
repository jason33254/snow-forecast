// A separate, public report branch keeps lift checks independent of forecast builds.
const goryuLifts = (() => {
  const source = "https://www.hakubagoryu.jp/ski/gelande/lift-and-gondola-status/";
  const feed = "https://raw.githubusercontent.com/jason33254/snow-forecast/lift-reports/goryu.json";
  const minute = 60000;
  function loader(address,valid,prepare=report=>report) {
    let pending, last, attempt = 0;
    return async function load() {
      if (pending) {await pending;return last;}
      if (Date.now()-attempt < (fresh(last?.checked,45,Date.now()) ? 3 : 1)*minute) return last;
      attempt = Date.now();
      const controller = new AbortController();
      const timer = setTimeout(()=>controller.abort(),8000);
      // A cached raw response can outlive a newer lift-reports commit.
      const url=address+"?window="+Math.floor(attempt/(3*minute));
      pending = fetch(url,{signal:controller.signal,credentials:"omit",referrerPolicy:"no-referrer",cache:"no-store"})
        .then(r=>r.ok?r.json():null).then(prepare).then(report=>{
          if(!Array.isArray(report?.areas)||!valid(report.areas))return;
          if(last&&!(Date.parse(report.checked)>Date.parse(last.checked)))return;
          if(fresh(report.checked,45,Date.now()))last=report;
          // Retain just the age of a stale initial download, never its status rows.
          else if(!last&&Date.parse(report.checked)<Date.now())last={checked:report.checked,areas:[]};
        }).catch(()=>{}).finally(()=>{clearTimeout(timer);pending=null;});
      await pending;
      return last;
    }
  }
  const load=loader(feed,areas=>areas.length===2);
  const valley=loader(feed.replace("goryu.json","hakuba.json"),areas=>
    areas.length>0 && areas.every(a=>a?.id) && new Set(areas.map(a=>a.id)).size===areas.length);
  const north=loader(feed.replace("goryu.json","north.json"),areas=>
    areas.length>0 && areas.every(a=>northern(a?.id)) && new Set(areas.map(a=>a.id)).size===areas.length,withRegional);
  const bindings=id=>typeof northLiftBindings!=="undefined"&&Object.hasOwn(northLiftBindings,id)?northLiftBindings[id]:null;
  const areaSource=id=>typeof northAreaBoards!=="undefined"&&Object.hasOwn(northAreaBoards,id)
    ?"https://www.iwate-ski.gr.jp/"+northAreaBoards[id]+"/index.html#snow_info":"";
  const northern=id=>!!bindings(id)||(typeof northLiftRoutes!=="undefined"&&Object.hasOwn(northLiftRoutes,id));
  // Older tabs validate the original area IDs strictly. New boards travel
  // separately, and can't replace a previously supported individual report.
  function withRegional(report){
    if(!Array.isArray(report?.areas)||!Array.isArray(report.regional))return report;
    const extra=report.regional.filter(a=>bindings(a?.id)||areaSource(a?.id));
    const unique=extra.filter(a=>extra.filter(b=>b.id===a.id).length===1&&!report.areas.some(b=>b?.id===a.id));
    return {...report,areas:report.areas.concat(unique)};
  }
  function useBulletin(report,id){
    if(!areaSource(id))return false;
    // Amihari also has its own named report whenever the resort is reachable.
    return id!=="amihari_onsen"||!!report?.areas?.some(a=>a?.id===id&&a.summary);
  }
  function areaReading(report,id,now){
    if(!areaSource(id))return null;
    const area=report?.areas?.find(a=>a.id===id);
    if(!area||!["全リフト可","一部リフト可","運行停止"].includes(area.summary))return null;
    if(!fresh(report.checked,45,now)||!fresh(area.updated,360,now))return {expired:true};
    return {summary:area.summary,updated:area.updated};
  }
  function official(id){
    if(northern(id))return northLiftSources[id.startsWith("niseko")?"niseko":id]||areaSource(id);
    if(id==="hakuba_goryu"||id==="hakuba47")return source+(id==="hakuba47"?"#hakuba47":"");
    if(id==="hakuba_iwatake")return "https://iwatake-mountain-resort.com/";
    if(typeof hakubaLiftRoutes==="undefined"||!Object.hasOwn(hakubaLiftRoutes,id))return "";
    return "https://www.hakubavalley.com/weather/detail_"+id.replace(/^hakuba_/,"")+"/";
  }
  function routesFor(id){
    return id==="hakuba_goryu"?routes:northern(id)?northLiftRoutes[id]:
      typeof hakubaLiftRoutes!=="undefined"&&Object.hasOwn(hakubaLiftRoutes,id)?hakubaLiftRoutes[id]:undefined;
  }
  const isGondola=route=>route[1]==="way/309911071"||["gondola","mixed_lift","ropeway"].includes(route[4]);
  const isSurface=route=>["platter","t-bar","j-bar","rope_tow","drag_lift","magic_carpet"].includes(route[4]);
  const group=route=>isGondola(route)?"gondola":isSurface(route)?"surface":"chair";
  function fresh(stamp, minutes, now) {
    const time=Date.parse(stamp);
    return Number.isFinite(time) && time<=now+5*minute && now-time<minutes*minute &&
      japanDate(0,time)===japanDate(0,now);
  }
  function status(raw) {
    switch(raw) {
      case "運行中": return wording("運行中","Running","運行中");
      case "未確認": return wording("未確認","Unconfirmed","未確認");
      case "営業時間外": return wording("非營運時間","Outside hours","営業時間外");
      case "運休":
      case "運休中": return wording("停駛","Suspended","運休中");
      case "準備中": return wording("準備中","Preparing","準備中");
      case "運行予定": return wording("預定運行","Scheduled","運行予定");
      case "天候調査中": return wording("評估天氣中","Weather check","天候調査中");
      case "天候調査中/一時運休中": return wording("評估天氣或暫停運行","Weather check or temporary hold","天候調査中／一時運休中");
      case "運休/営業終了": return wording("停駛或已結束營業","Suspended or closed for the day","運休／営業終了");
      case "運休/営業時間外": return wording("停駛或非營運時間","Suspended or outside hours","運休／営業時間外");
      case "全リフト可": return wording("全部纜車可用","All lifts available","全リフト可");
      case "一部リフト可": return wording("部分纜車可用","Some lifts available","一部リフト可");
      case "運行停止": return wording("纜車停駛","Lifts suspended","運行停止");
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
  const names={
    70:"Alps 1",71:"Goryu Telecabin",72:"Toomi 1",73:"Toomi 2",
    74:"Toomi Sky Four",75:"Cosmo Four",76:"Milky Four",77:"Iimori 6",
    78:"Iimori High Speed 1",79:"Alps 4",80:"Alps 2",81:"Alps 3"
  };
  function displayName([name,way,,english,type,suffix],range,typeLabel){
    if(!name&&!english&&range){
      // The measured cable range may differ from the two station heights.
      const label=type==="chair_lift"?wording("吊椅沿線","Chair range","リフト標高"):typeLabel;
      return label?label+" · ≈ "+range.map(n=>fmtElev(Math.round(n))).join(" – "):"";
    }
    if(way==="way/438255238")return wording("Romance 雙人吊椅",english,name);
    if(!name)return english||wording("未命名纜車","Unnamed lift","名称不明");
    if(english){
      const local=name+(suffix?" "+suffix:"");
      return wording(local,english,local);
    }
    if(!routes.some(r=>r[1]===way))return name;
    const id=Number(way.slice(-2));
    const ja=name.replace("第2・第4",id===80?"第2":"第4");
    return wording(id===71?"五龍 Gondola":ja,names[id],ja);
  }
  const validClock=t=>typeof t==="string"&&/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(t);
  function shizukuishiBoarding(area,name,hours,day){
    if(!hours)return null;
    let pair=area.lastBoarding?.[name];
    // Older reports contain only a service window. Fall back solely to the
    // published schedule for this season. A changed or incomplete note wins.
    if(!Object.hasOwn(area,"lastBoarding")&&typeof liftHours!=="undefined"){
      const row=liftHours.schedule(area.id,day).find(r=>r.name===name);
      if(row)pair=[row.last,row.lastDown];
    }
    if(!Array.isArray(pair)||pair.length!==2||!pair.every(validClock)||
        pair[0]>pair[1]||pair[0]<=hours[0])return null;
    // An earlier close overrides either published last ride.
    return pair.map(t=>t<hours[1]?t:hours[1]);
  }
  const conflictLabel=()=>wording("公告與備註不符，請向雪場確認","Conflicting lift report. Check with the resort.","運行表示と備考が異なります。現地でご確認ください");
  function suspensionNotice(note){
    // A positive code and a current suspension can arrive in the same row.
    // Do not treat a possible future stoppage or a resumption as a current one.
    if(!note?.includes("運休"))return false;
    const normalized=note.normalize("NFKC");
    if(/(?:解除|再開)(?:しました|いたしました|済|しています|しております)/.test(normalized))return false;
    return normalized.split(/[。!\n]/).some(sentence=>{
      const text=sentence.replace(/\s/g,"");
      return !/明日|翌日|昨日|前日/.test(text)&&
        /運休(?:中(?:です)?|しております|しています|となっております|です)?(?:$|[、,(])/.test(text);
    });
  }
  function reading(report,[name,way],now,id="hakuba_goryu") {
    // An area bulletin or an unbound way can never animate a vehicle.
    if(useBulletin(report,id))return {kind:"mapped"};
    const names=bindings(id);
    if(names&&way){
      if(!Object.hasOwn(names,way))return {kind:"mapped"};
      name=names[way];
    }
    if(!name)return {kind:"mapped"};
    const unknown={name,kind:"unknown",raw:"",note:""};
    if(!fresh(report?.checked,45,now))return Date.parse(report?.checked)<now?{...unknown,expired:true}:unknown;
    const jst=new Date(now+540*minute);
    const hour=jst.getUTCHours(),time=jst.toISOString().slice(11,16);
    if(hour>=18 && /^とおみ(スカイフォー|第2ペア)/.test(name))name+="（ナイター営業時）";
    if(hour<8 && name.startsWith("とおみスカイ"))name+="（早朝営業時）";
    for(const area of report.areas||[]){
      if(id!=="hakuba_goryu"){
        if(area?.id!==id)continue;
      }else if(area?.id && area.id!==(/いいもり|ミルキー|コスモ/.test(name)?"iimori":"toomi"))continue;
      if(!Array.isArray(area?.rows))continue;
      const updated=id==="sahoro"?area.timestamps?.[name]:area.updated;
      if((id==="sahoro"&&!fresh(area.updated,45,now))||!fresh(updated,area.asOfCheck&&id!=="sahoro"?45:360,now)){
        if(Date.parse(updated)<now && area.rows.some(row=>row?.[0]===name)){
          unknown.expired=true;
          if(!area.asOfCheck||id==="sahoro")unknown.expiredAt=updated;
        }
        continue;
      }
      const matching=area.rows.filter(row=>Array.isArray(row)&&row[0]===name);
      if(matching.length!==1||matching[0].length!==3||!matching[0].every(v=>typeof v==="string"))continue;
      const found=matching[0];
      const times=area.hours?.[name];
      const hours=Array.isArray(times)&&times.length===2&&times[0]<times[1]&&
        times.every(validClock) ? times:null;
      const details={updated,hours,...(area.asOfCheck&&id!=="sahoro"?{asOfCheck:true}:{})};
      const [,raw,note]=found;
      const ropeway=id==="shizukuishi"&&name==="ロープウェー";
      if(ropeway)details.boarding=shizukuishiBoarding(area,name,hours,japanDate(0,now));
      // Preserve the source text separately when it conflicts with boarding.
      const uncertain=reason=>({...unknown,...details,note,reported:raw,reason});
      let kind=raw==="運行中"?"running":raw==="準備中"?"waiting":
        raw.includes("運休")||raw==="営業終了"||raw==="営業時間外"?"stopped":"unknown";
      if(kind==="running"&&suspensionNotice(note))return {...uncertain("conflict"),kind:"restricted"};
      if(raw==="運行予定"||raw.startsWith("天候調査中"))kind="waiting";
      else if(kind!=="stopped"&&/一時運休|下山のみ|減速|見合わせ|輸送用|遊覧運行/.test(raw+note))kind="restricted";
      if(kind==="running"||kind==="restricted"){
        if(!hours&&["jiigatake","furano","shizukuishi"].includes(id))return uncertain("noHours");
        if(hours&&(time<hours[0]||time>=hours[1]))return uncertain("outside");
        // Overnight valley reports can remain fresh well after opening.
        if(id==="jiigatake"&&new Date(Date.parse(updated)+540*minute).toISOString().slice(11,16)<hours[0])
          return uncertain("beforeOpen");
        if(ropeway){
          if(!details.boarding)return uncertain("noHours");
          const [up,down]=details.boarding;
          if(time>=down)return uncertain("outside");
          if(kind==="running"&&time>=up)
            return {...uncertain(time===up?"lastUp":"afterUp"),kind:"restricted"};
        }
      }
      if(id==="hakuba_goryu"&&name.includes("第2・第4") && kind!=="stopped"){
        const number=way==="way/309911080"?2:4;
        if(!new RegExp("第"+number+"営業").test(note.normalize("NFKC").replace(/\s/g,""))||/営業終了|営業休止|運休/.test(note))return {...unknown,...details,note};
      }
      return {name,kind,raw,note,...details};
    }
    return unknown;
  }
  const styles={
    mapped:["#80eaff","·",[]],
    running:["#39f5ac","✓",[]],waiting:["#ffd256","Ⅱ",[6,3]],
    stopped:["#ff657c","×",[3,4]],restricted:["#ffab47","!",[5,3]],unknown:["#c0cedc","?",[1,4]]
  };
  // The wind profile is linear between the three forecast elevations.
  // Endpoints plus any intervening forecast levels bound the entire cable.
  function exposure([lo,hi],heights,wind){
    const speeds=[];
    let incomplete=false;
    for(const z of [lo,hi,...heights.filter(h=>h>lo&&h<hi)]){
      const k=z<=heights[1]?0:1;
      const span=heights[k+1]-heights[k];
      if(!Number.isFinite(z)||!(span>0)){incomplete=true;continue;}
      const t=Math.min(1,Math.max(0,(z-heights[k])/span));
      const mask=(t<1?1<<k:0)|(t>0?1<<(k+1):0);
      const a=wind.speeds[k],b=wind.speeds[k+1];
      if(mask&wind.incomplete)incomplete=true;
      if((t<1&&!Number.isFinite(a))||(t>0&&!Number.isFinite(b))){incomplete=true;continue;}
      speeds.push(t===0?a:t===1?b:a+(b-a)*t);
    }
    const speed=liftWind.peak(speeds);
    return {speed,gust:wind.gust,risk:liftWind.grade(speed,wind.gust,!incomplete),incomplete};
  }
  function filtered(lines,type){
    if(type==="all")return lines;
    return lines.filter(line=>group(line.route)===type);
  }
  // Project once per camera change. SVG moves independently of the DEM renderer.
  function vehicle(segment,gondola){
    if(segment.length<2)return "";
    const [a,b]=[segment[0],segment.at(-1)];
    if(Math.hypot(a[0]-b[0],a[1]-b[1])<36)return "";
    const body=gondola?'<rect x="-6" y="3" width="12" height="10" rx="3" fill="#39f5ac"/><path d="M-4 7h8" stroke-width="3"/>':
      '<path d="M-3 4v5h7" stroke-width="5"/><path d="M-3 4v5h7" stroke="#39f5ac"/>';
    return '<g stroke="#071526" stroke-width="2" fill="none" stroke-linejoin="round"><path d="M0 0v5"/>'+body+
      '<animateMotion path="M'+segment.map(p=>p.join(" ")).join(" L")+'" dur="24s" begin="-3s" calcMode="linear" keyPoints="0;1;0" keyTimes="0;0.5;1" rotate="0" repeatCount="indefinite"/></g>';
  }
  function paint(view,ctx,project,dpr,dragging=false){
    view.liftHits=[];
    view.liftMarkers=[];
    const motion=view.lifts?.motion;
    if(motion)motion.replaceChildren();
    if(!view.lifts?.enabled){
      if(view.lifts){view.lifts.pauseButton.hidden=true;}
      return;
    }
    let vehicles="",canMove=false;
    const compact=view.zoom<1.2;

    ctx.save();
    ctx.scale(dpr,dpr);
    const markers=[],picked=view.lifts.picked;
    for(const line of view.lifts.lines){
      const gondola=isGondola(line.route);
      if(picked && line!==picked)continue;
      const subtle=compact&&!picked&&!gondola;
      const [color,icon,dash]=styles[line.info.kind];
      const path=new Path2D(),points=[];
      let started=false,segment=[],longest=[];
      for(const vertex of line.xyz){
        const pt=project(...vertex);
        if(!pt){started=false;segment=[];continue;}
        const [x,y]=pt;
        if(started)path.lineTo(x,y);else path.moveTo(x,y);
        started=true;
        points.push(pt);
        segment.push(pt);
        if(segment.length>longest.length)longest=segment;
        view.liftHits.push([x,y,line]);
      }
      ctx.globalAlpha=subtle ? .84 : 1;
      ctx.setLineDash([]);ctx.strokeStyle="#071526";ctx.lineWidth=gondola?6:subtle?4:4.5;ctx.stroke(path);
      ctx.setLineDash(dash);ctx.strokeStyle=color;ctx.lineWidth=gondola?4:subtle?2:2.5;ctx.stroke(path);
      ctx.globalAlpha=1;
      if(!dragging&&line.info.kind==="running"&&!isSurface(line.route)){
        const symbol=vehicle(longest,gondola);
        if(symbol)canMove=true;
        if(!view.lifts.paused)vehicles+=symbol;
      }
      if(picked && line.wind?.risk>0){
        ctx.setLineDash([]);
        ctx.strokeStyle="#ffe552";ctx.lineWidth=2;
        const target=longest[Math.floor(longest.length/2)];
        if(target){
          ctx.beginPath();ctx.arc(...target,12,0,2*Math.PI);ctx.stroke();
          if(line.wind.risk===2){ctx.beginPath();ctx.arc(...target,16,0,2*Math.PI);ctx.stroke();}
        }
      }
      if(picked){
        ctx.setLineDash([]);
        const ends=[project(...line.xyz[0]),project(...line.xyz.at(-1))];
        const mid=line.mid&&project(...line.mid);
        const stops=[...ends,mid];
        // Offset the M label perpendicular to the cable so it cannot cover
        // the two terminals on a small display. The stem ends at the exit.
        if(mid&&ends.every(Boolean)){
          const dx=ends[1][0]-ends[0][0],dy=ends[1][1]-ends[0][1];
          const offset=(dx<0?-28:28)/(Math.hypot(dx,dy)||1);
          stops[2]=[mid[0]-dy*offset,mid[1]+dx*offset];
          ctx.beginPath();ctx.moveTo(...mid);ctx.lineTo(...stops[2]);
          ctx.strokeStyle="#092037";ctx.lineWidth=5;ctx.stroke();
          ctx.strokeStyle="#85ffd7";ctx.lineWidth=2;ctx.stroke();
        }
        for(const [index,pt] of stops.entries()){
          if(!pt)continue;
          const [x,y]=pt;
          ctx.fillStyle="#092037";ctx.strokeStyle=index===2?"#85ffd7":"#fff";ctx.lineWidth=2;
          ctx.beginPath();ctx.arc(x,y,11,0,2*Math.PI);ctx.fill();ctx.stroke();
          ctx.fillStyle=ctx.strokeStyle;ctx.font="bold 13px sans-serif";ctx.textAlign="center";
          ctx.fillText("ABM"[index],x,y+4);
          view.liftMarkers.push([x,y,line]);
        }
        continue;
      }
      // Keep the warning and status together on dense upper slopes.
      const radius=subtle?6:9;
      const risk=line.wind?.risk||0;
      const extent=radius+(risk>0?risk*2.5:0);
      for(const ratio of [.5,.3,.7,.15,.85,.05,.95]){
        const p=points[Math.floor(points.length*ratio)];
        if(!p||markers.some(([x,y,r])=>Math.hypot(x-p[0],y-p[1])<extent+r+2))continue;
        markers.push([...p,extent,color,icon,radius,risk]);
        view.liftMarkers.push([...p,line]);break;
      }
    }
    ctx.setLineDash([]);ctx.textAlign="center";ctx.textBaseline="middle";ctx.font="bold 14px sans-serif";
    for(const [x,y,,color,icon,radius,risk] of markers){
      ctx.font=radius<9?"bold 11px sans-serif":"bold 14px sans-serif";
      ctx.strokeStyle="#ffe552";ctx.lineWidth=1.5;
      for(let i=1;i<=risk;i++){
        ctx.beginPath();ctx.arc(x,y,radius+i*2.5,0,2*Math.PI);ctx.stroke();
      }
      ctx.strokeStyle=color;
      ctx.beginPath();ctx.arc(x,y,radius,0,2*Math.PI);
      ctx.fillStyle="#071526";ctx.fill();ctx.strokeStyle=color;ctx.lineWidth=2;ctx.stroke();
      ctx.fillStyle=color;
      if(icon==="Ⅱ"){
        ctx.fillRect(x-4,y-4,3,8);ctx.fillRect(x+1,y-4,3,8);
      }else ctx.fillText(icon,x,y+.5);
    }
    if(motion && vehicles){
      motion.setAttribute("viewBox","0 0 "+ctx.canvas.width/dpr+" "+ctx.canvas.height/dpr);
      motion.innerHTML=vehicles;
    }
    if(motion&&!dragging)view.lifts.pauseButton.hidden=!canMove;
    ctx.restore();
  }
  function attach(host,view,lines,draw,id="hakuba_goryu"){
    const getReport=id==="hakuba_goryu"?load:northern(id)?north:valley;
    const mapOnly=!official(id),summaryUrl=areaSource(id);
    const routesLabel=()=>wording("只供查看路線，未接入即時狀態","Routes only · No live status","路線のみ・運行情報なし");
    const expiredLabel=()=>wording("官方資料已過期","Report expired","公式情報の期限切れ");
    let last;
    const $=selector=>host.querySelector(selector);
    const toggle=$(".mt-cables"),picker=$(".mt-lift-picker"),detail=$(".mt-lift-detail");
    const bulletin=summaryUrl?document.createElement("div"):null;
    if(bulletin){
      bulletin.className="mt-lift-bulletin";
      bulletin.setAttribute("aria-live","polite");
      $(".mt-lift-panel").prepend(bulletin);
    }
    const clock=stamp=>new Date(stamp).toLocaleTimeString("en-GB",{timeZone:"Asia/Tokyo",hour:"2-digit",minute:"2-digit"});
    const layer=view.lifts={lines,enabled:true,picked:null,filter:"all",
      motion:$(".mt-vehicles"),pauseButton:$(".mt-motion"),
      paused:matchMedia("(prefers-reduced-motion: reduce)").matches};
    layer.pauseButton.title=wording("示意動畫，並非實時車廂位置","Illustration only. Vehicle positions are simulated.","車両の位置はイメージです");
    layer.pauseButton.onclick=()=>{layer.paused=!layer.paused;update();};
    layer.forecast=(wind,levels,stamp)=>{
      layer.stamp=stamp;
      for(const line of lines)line.wind=exposure(line.range,levels,wind);
      if(layer.enabled)update();
    };
    // These have an official row but no verified current-season geometry.
    const unmapped=id==="hakuba_tsugaike"?[["T3","T3"],["つが第1ペアリフト","Tsuga No.1 Pair"],["栂池ロープウェイ","Tsugaike Ropeway"]]:
      northern(id)?northLiftExtra[id]:null;
    const extra=unmapped?document.createElement("details"):null;
    if(extra){
      extra.append(document.createElement("summary"),document.createElement("div"));
      detail.after(extra);
    }
    const ordered=[...lines].sort((a,b)=>Number(isGondola(b.route))-Number(isGondola(a.route)));
    const filters=$(".mt-lift-filters");
    const groups={all:ordered,gondola:filtered(ordered,"gondola"),chair:filtered(ordered,"chair"),surface:filtered(ordered,"surface")};
    filters.hidden=Object.values(groups).filter(g=>g.length).length<=2;
    function setFilter(type){
      layer.filter=type;
      layer.lines=groups[type];
      picker.replaceChildren(new Option("",""));
      for(const line of layer.lines)picker.add(new Option("",line.route[1]));
    }
    setFilter("all");
    filters.onclick=event=>{
      const type=event.target.closest("button")?.dataset.type;
      if(!groups[type]?.length)return;
      setFilter(type);
      select(null);
      update();
    };
    let previous;
    function render(){
      const line=layer.picked;
      picker.value=line?.route[1]||"";
      detail.hidden=!line;
      if(!line)return;
      const {kind,raw,note,updated,hours}=line.info;
      const risk=$(".mt-route-risk");
      if(line.wind){
        const v=line.wind;
        risk.innerHTML=riskBadge(v.risk);
        risk.append(" "+wording("強風停駛風險","Wind hold risk","強風運休リスク")+" · "+layer.stamp,
          document.createElement("br"),wording("沿線估算","Route estimate","路線推定")+" "+fmtWind(v.speed)+
          " · "+wording("雪場陣風","Resort gust","エリア突風")+" "+fmtWind(v.gust)+
          (v.incomplete?" · "+wording("部分資料","Partial data","一部欠測"):""));
      }
      const [lower,upper,middle]=detail.querySelectorAll(".mt-stations span");
      const gondola=line.route[1]==="way/309911071";
      const elevation=p=>" ≈ "+fmtElev(Math.round(p[2]));
      lower.textContent="A · "+wording("下站","Lower","山麓駅")+elevation(line.xyz[0]);
      upper.textContent="B · "+wording("上站","Upper","山頂駅")+elevation(line.xyz.at(-1));
      middle.hidden=!line.mid;
      middle.textContent=line.mid?"M · "+wording("中途站下車","Exit at mid-station","中間駅下車")+
        elevation(line.mid).replaceAll(" ","\u00a0")+" → Juicy Fruit "+wording("初級道","(beginner)","（初級）"):"";
      if(gondola){
        lower.prepend(wording("とおみ","Toomi","とおみ"),document.createElement("br"));
        upper.prepend(wording("アルプス平","Alps Daira","アルプス平"),document.createElement("br"));
      }
      if(line.route[1].startsWith("way/309732711#")){
        const first=line.route[1].endsWith("#1");
        const mid=wording("白樺","Shirakaba","白樺");
        lower.prepend(first?wording("栂池高原","Tsugaike Kogen","栂池高原"):mid,document.createElement("br"));
        upper.prepend(first?mid:wording("栂之森","Tsuga no Mori","栂の森"),document.createElement("br"));
      }
      const badge=$(".mt-lift-state");
      badge.dataset.kind=kind;
      let label=raw?status(raw):wording("未確認","Unconfirmed","未確認");
      if(kind==="mapped")label=summaryUrl?wording("未有逐條運行公告","No individual lift report","個別の運行情報なし"):routesLabel();
      if(line.info.expired)label=expiredLabel();
      if(line.info.expiredAt){
        const stamp=line.info.expiredAt;
        label+=" · "+japanDate(0,Date.parse(stamp))+" "+clock(stamp)+" JST";
      }
      if(kind==="restricted")label=/一時運休/.test(raw+note)?status("一時運休"):wording("運行受限","Restricted","運行制限");
      const reasonLabel={
        conflict:conflictLabel(),
        outside:wording("已超出乘車時段","Outside boarding hours","乗車時間外"),
        noHours:wording("乘車時間待確認","Check boarding hours","乗車時刻要確認"),
        beforeOpen:wording("公告早於開車時間","Report predates opening","営業開始前の発表"),
        lastUp:wording("上行末班時間，請即場確認","Last uphill departure now. Check at the station","上り最終時刻・現地で確認"),
        afterUp:wording("上行末班已過，請確認下行","Last uphill departure passed. Check downhill service","上り最終終了・下りは要確認")
      }[line.info.reason];
      if(reasonLabel)label=reasonLabel;
      const boarding=line.info.boarding;
      const timing=boarding?wording("上行末班 ","Last uphill ","上り最終 ")+boarding[0]+" · "+
        wording("下行末班 ","Last downhill ","下り最終 ")+boarding[1]:hours?.join(" – ");
      badge.textContent=[label,timing,updated&&(line.info.asOfCheck?wording("查核 ","Checked ","確認 "):wording("官方更新 ","Updated ","公式更新 "))+clock(updated)+" JST"].filter(Boolean).join(" · ");
      const reason=kind==="stopped"&&/運休/.test(raw)?liftEvidence.labels[liftEvidence.classify(raw,note)]:null;
      if(reason)badge.textContent+=" · "+wording(...reason);
      const observed=liftEvidence.nearby(id,last?.amedas?.[id],Date.now());
      const station=observed && [
        wording("附近地面風速","Nearby surface wind","付近の地上風"),
        "AMeDAS "+wording(observed.local,observed.en,observed.local)+" ("+fmtElev(observed.alt)+")",
        fmtWind(observed.kmh),clock(observed.at)+" JST"
      ].join(" · ");
      const original=line.info.reported&&wording("公告原文「","Report “","発表「")+line.info.reported+wording("」","”","」");
      const earlyClose=boarding&&wording("日落或天候可令末班提早","Sunset or weather may shorten service","日没・天候により早まる場合あり");
      $(".mt-lift-note").textContent=[original,earlyClose,line.route[5]&&wording("A/B 線合併公告","Combined A/B report","A/B線の共通情報"),note==="遊覧運行"?wording("觀光運行","Sightseeing service","遊覧運行"):note,station,wording("站位及海拔為估算","Approximate stations and elevations","駅位置・標高は概算")].filter(Boolean).join(" · ");
    }
    function select(line){
      if(line!==layer.picked){
        if(line){
          if(!layer.picked)previous={yaw:view.yaw,pitch:view.pitch,zoom:view.zoom};
          const a=line.xyz[0],b=line.xyz.at(-1);
          view.yaw=Math.atan2(a[0]-b[0],a[1]-b[1])-.85;
          view.pitch=1.15;
          view.zoom=Math.min(3,.87/Math.hypot(a[0]-b[0],a[1]-b[1]));
        }else if(previous)Object.assign(view,previous);
        layer.picked=line;
      }
      render();
      draw();
    }
    layer.select=select;
    picker.onchange=()=>select(layer.lines.find(l=>l.route[1]===picker.value)||null);
    function update(){
      const now=Date.now();
      for(const line of lines)line.info=mapOnly?{kind:"mapped"}:reading(last,line.route,now,id);
      if(extra){
        extra.firstChild.textContent=wording("未標示路線的纜車","Lifts without mapped routes","地図未掲載のリフト");
        const rows=unmapped.map(([name,en])=>{
          const info=reading(last,[name],now,id);
          const row=document.createElement("div");
          row.textContent=[wording(name,en,name),status(info.raw||"未確認"),info.updated&&clock(info.updated)+" JST"].filter(Boolean).join(" · ");
          return row;
        });
        extra.lastChild.replaceChildren(...rows);
      }
      const summary=areaReading(last,id,now);
      if(bulletin){
        bulletin.hidden=!useBulletin(last,id);
        const label=wording("全場公告","Resort bulletin","全体情報");
        const source=document.createElement("a");
        source.href=summaryUrl;
        source.target="_blank";
        source.rel="noopener noreferrer";
        source.textContent=wording("岩手索道協會","Iwate lift association","東北索道協会 岩手地区部会")+" ↗";
        const message=summary?.updated?status(summary.summary)+" · "+clock(summary.updated)+" JST"
          :summary?.expired?expiredLabel():wording("暫無更新","No current update","更新待ち");
        bulletin.replaceChildren(label+" · "+message+"　",source);
      }
      const recent=fresh(last?.checked,45,now) && (summary?.updated||lines.some(l=>l.info.updated));
      const expired=summary?.expired||lines.some(l=>l.info.expired);
      toggle.textContent=mapOnly?wording("僅路線","Routes only","路線のみ"):recent ? "🚡 "+wording("查核","Checked","確認")+" "+clock(last.checked)+" JST"
        : expired?expiredLabel()
        : "🚡 "+wording("待更新","Pending","更新待ち");
      const link=host.querySelector(".mt-lift-tools a");
      if(link)link.hidden=!official(id)||official(id)===summaryUrl;
      if(link)link.textContent=wording("官網 ↗","Official ↗","公式 ↗");
      toggle.title=mapOnly?routesLabel():wording("查核時間 · 點纜車查看公告","Check time · Tap a lift for its report","取得時刻 · リフトをタップ");
      toggle.setAttribute("aria-pressed",layer.enabled);
      picker.disabled=!layer.enabled;
      picker.setAttribute("aria-label",wording("選擇纜車","Select lift","リフト選択"));
      layer.pauseButton.textContent=layer.paused?wording("播放動畫","Play motion","再生"):wording("暫停動畫","Pause motion","一時停止");
      filters.setAttribute("aria-label",wording("纜車類型","Lift type","リフトの種類"));
      const names={all:wording("全部","All","すべて"),gondola:wording("吊廂","Gondola","ゴンドラ"),chair:wording("吊椅","Chairlift","リフト"),surface:wording("拖牽／魔毯","Surface","地上式")};
      filters.classList.toggle("mt-four-types",Object.values(groups).every(g=>g.length));
      for(const button of filters.children){
        const type=button.dataset.type;
        button.hidden=!groups[type].length;
        button.textContent=names[type]+" · "+groups[type].length;
        button.setAttribute("aria-pressed",type===layer.filter);
        button.disabled=!layer.enabled;
      }
      $(".mt-ring-key").textContent=layer.enabled&&(layer.picked?[layer.picked]:layer.lines).some(l=>l.wind?.risk>0)?
        wording("黃圈 · 強風預測　單圈留意，雙圈高風險","Wind forecast · One yellow ring for caution, two for high risk","強風予測 · 黄色の一重丸は注意、二重丸は高リスク")+" · "+layer.stamp:"";
      picker.options[0].textContent=(layer.filter==="all"?wording("全部纜車","All lifts","全リフト"):names[layer.filter])+" · "+layer.lines.length;
      layer.lines.forEach((line,i)=>{
        const type=line.route[4]==="mixed_lift"?"Chondola":line.route[4]==="ropeway"?"Ropeway":names[group(line.route)];
        const title=displayName(line.route,line.range,type);
        picker.options[i+1].textContent=wording(title,line.route[0]?title+" · "+type:title,title)+
          (line.wind?.risk>0?" · "+(line.wind.risk===2?"◎ ":"○ ")+t(line.wind.risk===2?"windHigh":"windWatch"):"");
      });
      render();
      draw();
    }
    toggle.onclick=()=>{layer.enabled=!layer.enabled;select(null);update();};

    layer.update=update;
    const refresh=async()=>{
      if(mapOnly||document.hidden||view.mode!=="lifts"||!host.isConnected)return;
      update();
      last=await getReport();
      if(view.lifts===layer)update();
    };
    layer.refresh=refresh;
    update();
    const timer=mapOnly?null:setInterval(refresh,minute);
    if(!mapOnly)document.addEventListener("visibilitychange",refresh);
    return ()=>{
      clearInterval(timer);
      document.removeEventListener("visibilitychange",refresh);
      view.lifts=null;
    };
  }
  async function northernReading(id,name){
    if(!northern(id))return null;
    const route=northLiftRoutes[id]?.find(r=>r[0]===name);
    if(!route)return null;
    const report=await north();
    const now=Date.now(),info=reading(report,route,now,id);
    const day=ms=>new Date(ms+540*minute).toISOString().slice(0,10);
    return info.updated&&day(Date.parse(info.updated))===day(now)?info:null;
  }
  return {fresh,status,conflictLabel,north,northernReading,areaReading,exposure,filtered,vehicle,routes,reading,paint,attach,source,displayName,official,routesFor};
})();
