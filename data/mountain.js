// Orthographic heightfield renderer. Coordinates inside a tile are east/south in [0,1].
// All DEM and track files are static. Only the forecast changes with the timeline.
(() => {
  const terrainURL=new URL("terrain/", document.currentScript.src);
  // Tracks, bounds and elevation sheets must use the same projection revision.
  const terrainFile=name=>new URL(name+(name==="lifts.json"?"?v=lift2":"?v=lift1"),terrainURL);
  let liftCatalog;
  function loadLiftCatalog(){
    return liftCatalog??=fetch(terrainFile("lifts.json")).then(response=>{
      if(!response.ok)throw Error("Lift catalog unavailable");
      return response.json();
    }).catch(error=>{liftCatalog=null;throw error;});
  }
  const N = 161, last = N - 1, clamp = (v, lo, hi) => Math.min(hi, Math.max(lo,v));
  const labels = {
    zh: {
      title:"3D 雪場預報", day:"7 天", hour:"72 小時", hint:"拖動可旋轉及調整視角，雙指可縮放", pick:"點選雪道查看預報",
      trails:"雪道", all:"全部雪道", none:"暫無可配對的雪道路線", unnamed:"未命名雪道", shared:"二世谷聯合雪場",
      estimate:"沿線預測降雪量", caveat:"雪道開放情況及實際雪況請以雪場公告為準。",
      terrain:"立體地形已放大高度差", loading:"正在載入地形…", fail:"地形暫時無法載入。",
      older:"上一個時段", later:"下一個時段", help:"以方向鍵旋轉和調整仰角", bands:"單日降雪量", hourly:"每小時降雪量",
      source:"日本國土地理院標高資料加工", unknown:"資料不足", zoom:"還原視角"
    },
    ja: {
      title:"3Dゲレンデ予報", day:"7日間", hour:"72時間", hint:"ドラッグで回転・傾斜、ピンチで拡大", pick:"コースを選んで予報を表示",
      trails:"コース", all:"全コース", none:"対応するコースデータがありません", unnamed:"名称不明", shared:"ニセコ全山",
      estimate:"標高別の推定降雪量", caveat:"営業状況や実際の雪質はスキー場の発表をご確認ください。",
      terrain:"地形の高低差を強調", loading:"地形を読み込み中…", fail:"地形を読み込めません。",
      older:"前へ", later:"次へ", help:"矢印キーで回転・傾斜", bands:"日降雪量", hourly:"1時間降雪量",
      source:"国土地理院の標高タイルを加工", unknown:"データ不足", zoom:"視点をリセット"
    },
    en: {
      title:"3D mountain forecast", day:"7 days", hour:"72 hours", hint:"Drag to rotate or tilt · Pinch to zoom", pick:"Select a trail for its forecast",
      trails:"Trails", all:"All trails", none:"No matched trail lines", unnamed:"Unnamed trail", shared:"Niseko United",
      estimate:"Estimated snowfall by elevation", caveat:"Check resort reports for trail openings and actual surface conditions.",
      terrain:"Vertical relief exaggerated", loading:"Loading terrain…", fail:"Terrain unavailable.",
      older:"Previous", later:"Next", help:"Arrow keys rotate and tilt", bands:"Daily snow", hourly:"Hourly snow",
      source:"Adapted from GSI Japan DEM", unknown:"Insufficient data", zoom:"Reset view"
    }
  };
  let routes, lastTrail;
  // Keep only a few static meshes. Forecast, camera and selections stay per view.
  const meshes = new Map();
  // Each sheet contains 20 resorts. Share pending decodes and bound retained pixels.
  const sheets = new Map();
  function terrainSheet(url) {
    let result = sheets.get(url);
    if (result) sheets.delete(url);
    else {
      const image = new Image();
      image.src = url;
      result = image.decode().then(()=>image).catch(error=>{
        if (sheets.get(url) === result) sheets.delete(url);
        throw error;
      });
    }
    sheets.set(url,result);
    if (sheets.size > 4) sheets.delete(sheets.keys().next().value);
    return result;
  }
  function terrainMesh(id) {
    let result = meshes.get(id);
    if (result) meshes.delete(id);
    else result = loadTerrain(id).then(buildMesh).catch(error => {
      if (meshes.get(id) === result) meshes.delete(id);
      throw error;
    });
    meshes.set(id,result);
    if (meshes.size > 12) meshes.delete(meshes.keys().next().value);
    return result;
  }
  async function loadTerrain(id) {
    const files = window.mountainPreview;
    if (!routes) routes = files ? Promise.resolve(files.routes) : fetch(terrainFile("routes.json"))
      .then(r => r.json()).catch(err => { routes = null; throw err; });
    const [tile, size, paths] = (await routes)[id];
    const sheet = Math.floor(tile/20);
    const img = await terrainSheet(files ? files.sheets[sheet] : terrainFile(sheet+".png").href);
    const tmp = document.createElement("canvas");
    tmp.width = tmp.height = N;
    const ctx = tmp.getContext("2d");
    ctx.drawImage(img, -(tile%5)*N,-(Math.floor(tile/5)%4)*N);
    const raw = ctx.getImageData(0,0,N,N).data;
    const heights = Float32Array.from({length:N*N}, (_,i)=>raw[i*4]*256+raw[i*4+1]-1000);
    return {heights, paths, size};
  }

  function sample(field,u,v) {
    const x = clamp(u*last,0,last-.0001), y = clamp(v*last,0,last-.0001);
    const i = (y|0)*N + (x|0), a=x%1, b=y%1;
    return (field[i]*(1-a)+field[i+1]*a)*(1-b)+(field[i+N]*(1-a)+field[i+N+1]*a)*b;
  }

  function buildMesh({heights,paths,size}) {
    const low = Math.min(...heights), high = Math.max(...heights);
    const relief = clamp(.36*size/(high-low),1.2,4);
    const shade = heights.map((h,i)=>{
      const x=i%N, y=Math.floor(i/N), k=last/size*relief*.5;
      const dx=(heights[i+(x<last?1:0)]-heights[i-(x?1:0)])*k;
      const dy=(heights[i+(y<last?N:0)]-heights[i-(y?N:0)])*k;
      return clamp((.83+dx*.59+dy*.38)/Math.hypot(1,dx,dy),-.5,1);
    });
    // Subdivide sparse OSM segments before sampling heights so lines follow gullies.
    let east=0, south=0, count=0;
    const lines = paths.map(([name,difficulty,coords])=>{
      const xyz = [];
      let min=Infinity,max=-Infinity;
      for(let k=2;k<coords.length;k+=2) {
        const u=coords[k-2]/10000,v=coords[k-1]/10000;
        const du=coords[k]/10000-u,dv=coords[k+1]/10000-v;
        const steps=Math.ceil(Math.hypot(du,dv)*320)||1;
        for(let j=k===2?0:1;j<=steps;j++) {
          const x=u+du*j/steps,y=v+dv*j/steps,h=sample(heights,x,y);
          min=Math.min(min,h);max=Math.max(max,h);
          xyz.push([x,y,h]);
        }
      }
      if (xyz.length) {
        const a=xyz[0], b=xyz.at(-1), fall=a[2]-b[2];
        east+=(b[0]-a[0])*fall; south+=(b[1]-a[1])*fall; count++;
      }
      return {name,difficulty,xyz,min,max};
    }).filter(l=>l.xyz.length>1).sort((a,b)=>b.max-b.min-(a.max-a.min));
    if(!count) {
      const peak=heights.indexOf(high), trough=heights.indexOf(low);
      east=trough%N-peak%N; south=Math.floor(trough/N)-Math.floor(peak/N);
    }
    return {heights,shade,lines,low,high,scale:relief/size,yaw:Math.atan2(east,south)+.20};
  }

  function forecastAt(z,levels,values,field="snow") {
    const i=z<=levels[1]?0:1;
    const f=clamp((z-levels[i])/(levels[i+1]-levels[i]),0,1);
    const a=values[i][field], b=values[i+1][field];
    if(f===0)return a;
    if(f===1)return b;
    return Number.isFinite(a)&&Number.isFinite(b)?a+(b-a)*f:null;
  }

  // Reuse the map's snowfall thresholds as stops on a continuous color scale.
  function snowScale(hourly,field="snow") {
    const stops=[0,...SNOW_BANDS[hourly?"hour":"day"]];
    const ramp=[[38,132,144],[94,174,236],[155,137,249],[212,126,229],[255,174,193]];
    if (!hourly) ramp.splice(3,1);
    if(field==="high"){
      stops.splice(0,stops.length,-15,-5,0,5,12);
      ramp.splice(0,ramp.length,[90,96,220],[38,161,217],[120,223,206],[243,175,78],[214,76,95]);
    }else if(field==="speed"){
      stops.splice(0,stops.length,0,15,30,50,75);
      ramp.splice(0,ramp.length,[34,117,149],[59,178,165],[224,191,73],[228,99,53],[204,57,124]);
    }
    return {
      stops, ramp,
      color(amount) {
        if(!Number.isFinite(amount))return [130,130,130];
        const i=stops.findIndex(stop=>stop>amount);
        if(i<0)return ramp.at(-1);
        if(i===0)return ramp[0];
        const fraction=(amount-stops[i-1])/(stops[i]-stops[i-1]);
        return ramp[i].map((v,k)=>ramp[i-1][k]+fraction*(v-ramp[i-1][k]));
      }
    };
  }

  // Sample front to back along each screen column. Keep the visible depth for
  // trail occlusion, so a piste behind a ridge cannot be picked through the hill.
  function paint(view, mesh, frame, levels, hourly, coarse) {
    const {canvas,yaw,pitch,zoom,selected,showLines}=view;
    const {heights,shade,low,high,scale,lines}=mesh;
    const photo=view.texture,side=photo?.width,small=side<=480;
    const dpr=small ? (coarse ? (side===256 ? .5 : .58) : side===256?1.25:1.65)
      : coarse ? 1 : Math.min(2, Math.max(1.5,window.devicePixelRatio));
    const W=Math.round(canvas.clientWidth*dpr),H=Math.round(canvas.clientHeight*dpr);
    if(!W||!H)return;
    const ctx=canvas.getContext("2d");
    if (!view.image || view.image.width!==W || view.image.height!==H) {
      canvas.width=W;
      canvas.height=H;
      view.image=ctx.createImageData(W,H);
      view.depth=new Float32Array(W*H);
    }
    const image=view.image, pixels=image.data, depth=view.depth;
    pixels.fill(0);
    depth.fill(-2);
    const s=Math.sin(yaw), c=Math.cos(yaw), st=Math.sin(pitch),ct=Math.cos(pitch);
    const extent=Math.abs(s)+Math.abs(c), mid=(high+low)*.5;
    const unit=Math.min(W*.97/extent,H*.81/(st*extent+(high-low)*scale*ct))*zoom;
    let ox=W*.5,oy=H*.54;
    // Orbit the selected lift around its midpoint, including when zooming.
    const focus=view.lifts?.picked;
    if(focus){
      const a=focus.xyz[0], b=focus.xyz.at(-1);
      const u=(a[0]+b[0]-1)/2,v=(a[1]+b[1]-1)/2;
      ox-=(u*c-v*s)*unit;
      oy-=((u*s+v*c)*st-((a[2]+b[2])/2-mid)*scale*ct)*unit;
    }
    const interval=high-low>450?100:high-low>150?50:20;
    const colors=[], palette=snowScale(hourly,view.field);
    const blend=photo&&view.mode==="weather" ? .4 : 0;
    for(let z=low;z<=high&&(!photo||blend);z++){
      colors.push(view.mode==="weather" ? palette.color(forecastAt(z,levels,frame.values,view.field))
        : [142,178,201].map(v=>v+48*(z-low)/Math.max(1,high-low)));
    }

    const step=(coarse?1.5:.72)/unit;
    for(let X=0;X<W;X++) {
      const p=(X-ox)/unit;
      let near=1,far=-1;
      if(Math.abs(s)>.00001){
        const a=(-.5-p*c)/s,b=(.5-p*c)/s;
        near=Math.min(near,Math.max(a,b));far=Math.max(far,Math.min(a,b));
      } else if(Math.abs(p)>.5)continue;
      if(Math.abs(c)>.00001){
        const a=(-.5+p*s)/c,b=(.5+p*s)/c;
        near=Math.min(near,Math.max(a,b));far=Math.max(far,Math.min(a,b));
      } else if(Math.abs(p)>.5)continue;
      if(near<far)continue;
      let top=Math.min(H,Math.round(oy+(near*st+((mid-low)*scale+.045)*ct)*unit));
      let previous=null;
      for(let q=near;q>=far;q-=step) {
        const u=.5+p*c+q*s, v=.5-p*s+q*c;
        const z=sample(heights,u,v);
        const y=Math.max(0,Math.round(oy+(q*st-(z-mid)*scale*ct)*unit));
        const wall=q===near;
        const contour=previous!==null && Math.floor(previous/interval)!==Math.floor(z/interval);
        previous=z;
        if(y>=top)continue;
        const light=sample(shade,u,v);
        const shadeFactor=.57+.54*light;
        const rgb=(!photo||blend)&&colors[clamp(Math.round(z-low),0,colors.length-1)];
        // Sample the same north-up grid as the relief and lift corridors.
        // Compute once per visible surface sample, not for every wall pixel.
        const offset=photo&&4*(clamp(Math.floor(v*side),0,side-1)*side+clamp(Math.floor(u*side),0,side-1));
        for(let yy=y;yy<top;yy++){
          const i=yy*W+X,j=i*4;
          if(wall && yy>y+1) {
            const b=.52+.48*(top-yy)/(top-y);
            pixels[j]=29*b;pixels[j+1]=75*b;pixels[j+2]=101*b;
          } else if(photo){
            const f=(.69+.40*light)*(1-blend);
            pixels[j]=photo.data[offset]*f+(blend?rgb[0]*blend:0);
            pixels[j+1]=photo.data[offset+1]*f+(blend?rgb[1]*blend:0);
            pixels[j+2]=photo.data[offset+2]*f+(blend?rgb[2]*blend:0);
            depth[i]=q;
          } else {
            const f=shadeFactor*(contour && yy===y ? .76 : 1);
            pixels[j]=rgb[0]*f;pixels[j+1]=rgb[1]*f;pixels[j+2]=rgb[2]*f;
            depth[i]=q;
          }
          pixels[j+3]=255;
        }
        top=y;
        if(!top)break;
      }
    }
    ctx.putImageData(image,0,0);
    ctx.lineJoin="round";ctx.lineCap="round";
    view.hits=[];
    if(showLines) {
      const paths=Object.fromEntries(Object.keys(trailColors).map(key=>[key,new Path2D()]));
      const highlight=new Path2D();
      lines.forEach((l,id)=>{
        const path=id===selected?highlight:paths[trailClass(l.difficulty)];
        let draw=false;
        for(const [u,v,z] of l.xyz){
          const q=(u-.5)*s+(v-.5)*c;
          const x=Math.round(ox+((u-.5)*c-(v-.5)*s)*unit);
          const y=Math.round(oy+(q*st-(z-mid)*scale*ct)*unit);
          if(x<0||x>=W||y<0||y>=H||depth[y*W+x]>q+3/unit){draw=false;continue;}
          if(draw)path.lineTo(x,y);else path.moveTo(x,y);
          draw=true;
          view.hits.push([x/dpr,y/dpr,id]);
        }
      });
      const stroke=(p,color,w)=>{ctx.strokeStyle=color;ctx.lineWidth=w*dpr;ctx.stroke(p);};
      for(const [key,path] of Object.entries(paths)){
        stroke(path,key==="hard"?"#e7f4ff":"#082642dd",3.3);
        stroke(path,trailColors[key],1.8);
      }
      if(selected>=0){
        stroke(highlight,"#192535",5);
        stroke(highlight,"#ffce54",3);
      }
    }
    if(view.lifts)goryuLifts.paint(view,ctx,(u,v,z)=>{
      const q=(u-.5)*s+(v-.5)*c;
      const x=Math.round(ox+((u-.5)*c-(v-.5)*s)*unit);
      const y=Math.round(oy+(q*st-(z-mid)*scale*ct)*unit);
      if(x<0||x>=W||y<0||y>=H||depth[y*W+x]>q+3/unit)return null;
      return [x/dpr,y/dpr];
    },dpr,coarse&&small);
    if(zoom>=1.55 && !coarse){
      const labels=[];
      if(view.mode==="trails"){
        let previous=-1;
        for(const [x,y,id] of view.hits){
          if(labels.length>=80)break;
          if(previous===id)continue;
          previous=id;
          const name=trailNames.display(lines[id].name,state.lang,"");
          if(name)labels.push({name,x,y});
        }
      }else if(view.mode==="lifts"&&!focus){
        for(const [x,y,line] of view.liftMarkers||[]){
          const name=goryuLifts.displayName(line.route,line.range);
          if(name)labels.push({name,x,y:y-14});
        }
      }
      // Labels use screen pixels and stay outside the control strips.
      ctx.save();ctx.scale(dpr,dpr);ctx.font="600 11px sans-serif";ctx.textAlign="center";
      const used=[],seen=new Set();
      for(const {x,y,name} of labels){
        if(seen.has(name)||y<56||y>H/dpr-48)continue;
        const w=ctx.measureText(name).width+12;
        if(x<w/2+4||x+w/2>W/dpr-4||used.some(b=>Math.abs(y-b.y)<23&&Math.abs(x-b.x)<(w+b.w)/2+4))continue;
        ctx.fillStyle="#071b30eb";ctx.fillRect(x-w/2,y-16,w,19);
        ctx.fillStyle="#fff";ctx.fillText(name,x,y-2);
        used.push({x,y,w});seen.add(name);
        if(used.length>=Math.floor(zoom*3))break;
      }
      ctx.restore();
    }
    view.projection={W,H,dpr,s,c,st,ct,unit,mid,ox,oy,depth,values:frame.values,
      moving:!(small&&coarse)&&view.mode==="weather" && !view.windBlocked && frame.values.some(v=>v.speed>=.5)};
    view.wind.schedule();
    view.needle.style.transform="rotate("+yaw+"rad)";
  }

  // Draw moving streaks on a transparent layer. The expensive heightfield and
  // depth buffer are reused until the user changes the time or camera.
  function attachWind(view, mesh, levels, layer) {
    const context=layer.getContext("2d");
    const windButton=layer.closest("snow-mountain").querySelector(".mt-wind");
    // The standalone preview has no regional map and retains its own switch.
    if(!state.mapAnim && state.wind===undefined)state.wind=!matchMedia("(prefers-reduced-motion: reduce)").matches;
    const enabled=()=>state.mapAnim ? state.mapAnim.active && state.mapAnim.windy : state.wind;
    // At street-scale zoom only a small part of the terrain is visible.
    const reset=p=>{
      const b=view.projection?.bounds;
      p.u=b ? b.left+Math.random()*b.width : Math.random();
      p.v=b ? b.top+Math.random()*b.height : Math.random();
      p.age=0;p.life=1.7+Math.random()*1.8;
      return p;
    };
    const particles=Array.from({length:150},()=>reset({}));
    particles.forEach(p=>p.age=Math.random()*p.life);
    let request=0, lastTime=0, visible=false;
    const dialog=document.getElementById("matrix");
    const running=()=>visible && !document.hidden && !dialog?.open && enabled() && view.projection?.moving;
    function schedule(){
      if(!running()){
        cancelAnimationFrame(request);
        request=0;
        lastTime=0;
        context.clearRect(0,0,layer.width,layer.height);
      } else if(!request)request=requestAnimationFrame(tick);
    }
    function tick(time){
      request=0;
      if(!running())return;
      if(time-lastTime<32){schedule();return;}
      const dt=lastTime?Math.min(.075,(time-lastTime)/1000):0;
      lastTime=time;
      const {W,H,dpr,s,c,st,ct,unit,mid,ox,oy,values,depth}=view.projection;
      if(layer.width!==W || layer.height!==H){layer.width=W;layer.height=H;}
      context.clearRect(0,0,W,H);
      context.lineCap="round";
      const bounds=view.projection.bounds;
      for(const p of particles){
        if(bounds && (p.u<bounds.left || p.u>bounds.left+bounds.width ||
          p.v<bounds.top || p.v>bounds.top+bounds.height))reset(p);
        const z=sample(mesh.heights,p.u,p.v);
        const east=forecastAt(z,levels,values,'east'),south=forecastAt(z,levels,values,'south');
        if(!Number.isFinite(east)||!Number.isFinite(south)){reset(p);continue;}
        const speed=Math.hypot(east,south);
        if(speed<.5)continue;
        // Motion speed is illustrative. Direction comes from interpolated vectors.
        const factor=Math.min(.36,.018+speed*.0035)/speed*(bounds?Math.min(1,Math.max(W,H)/unit):1);
        const du=east*factor,dv=south*factor;
        p.u+=dt*du;p.v+=dt*dv;p.age+=dt;
        if(p.u<0||p.u>1||p.v<0||p.v>1||p.age>p.life){reset(p);continue;}
        const opacity=Math.min(1,p.age*3,(p.life-p.age)*3);
        let prev;
        for(let j=0;j<=5;j++){
          const u=p.u-du*(5-j)*.083,v=p.v-dv*(5-j)*.083;
          if(u<0||u>1||v<0||v>1)continue;
          const h=sample(mesh.heights,u,v);
          const q=(u-.5)*s+(v-.5)*c;
          const x=ox+((u-.5)*c-(v-.5)*s)*unit;
          const y=oy+(q*st-((h-mid)*mesh.scale+.012)*ct)*unit;
          if(x<0||x>=W||y<0||y>=H||(depth && depth[Math.floor(y)*W+Math.floor(x)]>q+3/unit)){
            prev=null;continue;
          }
          if(prev){
            context.globalAlpha=opacity*j*.174;
            context.strokeStyle=speed>=50?"#ffd9aa":speed>=30?"#fff7ce":"#dcffff";
            context.lineWidth=dpr*(.45+.17*j);
            context.beginPath();context.moveTo(prev.x,prev.y);context.lineTo(x,y);context.stroke();
          }
          prev={x,y};
        }
      }
      schedule();
    }
    function sync(){
      const value=String(enabled());
      if(windButton.getAttribute("aria-pressed")===value)return;
      windButton.setAttribute("aria-pressed",value);
      schedule();
    }
    windButton.onclick=()=>{
      if(state.mapAnim)toggleMapWind();
      else {state.wind=!state.wind;sync();}
    };
    const visibility=new IntersectionObserver(([entry])=>{visible=entry.isIntersecting;schedule();});
    visibility.observe(layer);
    document.addEventListener("visibilitychange",schedule);
    dialog?.addEventListener("close",schedule);
    sync();
    return {schedule,sync,dispose(){
      visibility.disconnect();
      document.removeEventListener("visibilitychange",schedule);
      dialog?.removeEventListener("close",schedule);
      cancelAnimationFrame(request);
    }};
  }

  function hourlyFrames(days,from) {
    const all=days.flatMap(day=>day.hours || []);
    const start=all.findIndex(hour=>Date.parse(hour.date+"+09:00")>from);
    return start>=0 && all.length>=start+72 ? all.slice(start,start+72) : [];
  }

  const trailColors={easy:"#65ff9f",mid:"#ff675e",hard:"#111521",unknown:"#f2f6ff"};
  const trailClass=d=>["novice","easy"].includes(d)?"easy":d==="intermediate"?"mid":
    ["advanced","expert"].includes(d)?"hard":"unknown";
  function trailName(d){
    return {
      easy:wording("初級","Easy","初級"),mid:wording("中級","Intermediate","中級"),
      hard:wording("高級","Advanced","上級"),unknown:wording("未分類","Other","その他")
    }[trailClass(d)];
  }
  class Mountain extends HTMLElement {
    disconnectedCallback(){
      this.setSurface?.(false,null);
      this.detachLifts?.();
      this.flatLayer?.show(false);
      clearInterval(this.timer);
      cancelAnimationFrame(this.pending);
      this.observer?.disconnect();
      this.wind?.dispose();
      this.cleanup?.();
    }
    async connectedCallback() {
      const id=this.dataset.id;
      let copy=labels[state.lang], e=t("elevation");
      const standalone=this.hasAttribute("data-lift-only");
      const {days=[],resort}=elevationCache.get(id)||{};
      const levels=this.dataset.heights.split(",").map(Number);
      if(!days.length&&!standalone)return;
      const now=()=>Number(this.dataset.start)||Date.now();
      let hours=hourlyFrames(days,now());
      this.innerHTML=`<span class="mt-status" aria-busy="true">${copy.loading}</span>`;
      let mesh, bounds;
      try {
        const coverage=this.hasAttribute("data-matrix-link")||standalone
          ? trailForecast.loadCoverage(terrainURL).catch(()=>null) : null;
        mesh=await terrainMesh(id);
        bounds=(await coverage)?.get(id);
      }
      catch(error) {
        this.innerHTML=`<span class="mt-status">${copy.fail} <button>${t("openRetry")}</button></span>`;
        if(this.hasAttribute("data-matrix-link")){
          const link=document.createElement("button");
          link.dataset.showMatrix="";
          link.textContent=t("navMatrix")+" ›";
          this.querySelector(".mt-status").append(" ",link);
        }
        this.querySelector("button").onclick=()=>this.connectedCallback();
        return;
      }
      if(!this.isConnected)return;
      copy=labels[state.lang];
      e=t("elevation");
      const {lines}=mesh;
      const liftRoutes=goryuLifts.routesFor(id);
      const initial={yaw:mesh.yaw,pitch:.63,zoom:1};
      const markup=()=>`
        <div class="mt-head"><strong>${copy.title}</strong><div>
          <button class="mt-day">${copy.day}</button>
          <button class="mt-hour" ${hours.length?"":"hidden"}>${copy.hour}</button>
        </div></div>
        <div class="mt-modes">
          <button data-mode="weather">${wording("天氣","Weather","天気")}</button>
          <button data-mode="trails">${copy.trails}</button>
          <button data-mode="lifts">${wording("纜車","Lifts","リフト")}</button>
        </div>
        <div class="mt-breeze">
          <button type="button" class="mt-wind"><svg viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M2 8h10a3 3 0 1 0-3-3M2 12h17a3 3 0 1 0-3-3M3 16h11a3 3 0 1 1-3 3"/></svg>${state.mapAnim?t("animWindy"):"Windy"}</button>
          <span></span>
        </div>
        <div class="mt-layers">
          <div class="mt-fields">
            <button data-field="snow">${wording("降雪","Snow","降雪")}</button>
            <button data-field="high">${wording("氣溫","Temp","気温")}</button>
            <button data-field="speed">${wording("風速","Wind","風速")}</button>
          </div>
          <button class="mt-level-toggle" aria-pressed="true">${wording("海拔","Levels","標高")}</button>
          <button class="mt-expand"></button>
        </div>
        <div class="mt-view">
          <canvas tabindex="0" aria-label="${copy.title} · ${copy.help}"></canvas>
          <svg class="mt-vehicles" aria-hidden="true" preserveAspectRatio="none"></svg>
          <canvas class="mt-flow" aria-hidden="true"></canvas>
          <div class="mt-buttons">
            <button class="mt-minus" aria-label="${t("zoomOut")}">−</button>
            <button class="mt-plus" aria-label="${t("zoomIn")}">+</button>
            <button class="mt-reset" aria-label="${copy.zoom}">↺</button>
          </div>
          <div class="mt-scale">${[2,1,0].map(k=>`<div class="mt-level" style="--band:${["#75ead6","#89d5ff","#e5efff"][k]}">
            <b>${e.levels[k]}<i></i></b> <small>${fmtElev(levels[k])}</small><strong></strong><span></span><span></span><em></em>
          </div>`).join("")}</div>
          <div class="mt-lift-tools" hidden>
            <button class="mt-cables" type="button"></button>
            <a href="${goryuLifts.official(id)}" target="_blank" rel="noopener noreferrer" aria-label="${wording("官方公告","Official reports","公式情報")}">↗</a>
          </div>
          <div class="mt-compass"><i>↑</i>N</div>
          <div class="mt-surface-full"><button type="button" class="mt-aerial-full"></button><small></small></div>
        </div>
        <section class="mt-lift-panel" hidden>
          <div class="mt-lift-filters" role="group" aria-label="${wording('纜車類型','Lift type','リフトの種類')}">
            <button type="button" data-type="all"></button>
            <button type="button" data-type="gondola"></button>
            <button type="button" data-type="chair"></button>
            <button type="button" data-type="surface"></button>
          </div>
          <div class="mt-lift-row"><select class="mt-lift-picker"></select>
            <button type="button" class="mt-motion" hidden></button></div>
          <small class="mt-ring-key"></small>
          <div class="mt-lift-detail" hidden>
            <div class="mt-stations"><span></span><span></span><span class="mt-middle" hidden></span></div>
            <div class="mt-lift-state" aria-live="polite"></div>
            <small class="mt-lift-note"></small>
            <div class="mt-route-risk"></div>
          </div>
        </section>
        <div class="mt-sheet">
          <button class="mt-grip" type="button" aria-expanded="true"></button>
          <div class="mt-body"></div>
        </div>
        <div class="mt-empty"></div>
        <div class="mt-wind-note"></div>
        <div class="mt-lift-risk"></div>
        <div class="mt-map-tip">${copy.hint}</div>
        <div class="mt-legend"><span></span><div></div></div>
        <div class="mt-info"><span></span><b>${e.split}</b></div>
        <div class="mt-line">
          <div class="mt-clock"><strong></strong><div>
            <button class="mt-prev" aria-label="${copy.older}">◀︎</button>
            <button class="mt-play">${t("animPlay")}</button>
            <button class="mt-next" aria-label="${copy.later}">▶︎</button>
          </div></div>
          <div class="mt-days forecast-days"></div>
          <input class="mt-slider" type="range" min="0" step="1" aria-label="${t("timelineLabel")}">
          <div class="forecast-times"></div>
          <div class="mt-key">${wording("時間軸圖示為山腰天氣","Timeline icons show mid-mountain weather","時間軸のアイコンは中腹の天気")}</div>
        </div>
        <div class="mt-plan"></div>
        <div class="mt-matrix"></div>
        <div class="mt-options" ${lines.length?"":"hidden"}>
          <button class="mt-trails" aria-pressed="true">${copy.trails}</button>
          <select aria-label="${copy.trails}"></select>
        </div>
        <div class="mt-grade" ${lines.length?"":"hidden"}>${["easy","intermediate","advanced",null].map(d=>`<span><i style="background:${trailColors[trailClass(d)]}"></i>${trailName(d)}</span>`).join("")}</div>
        <div class="mt-description"><strong></strong><span></span> ${copy.caveat}</div>
        <details class="mt-notes"><summary>${wording("風速提示及資料說明","Wind thresholds and data notes","風速の目安とデータについて")}</summary>
        <div class="mt-thresholds">
          <b data-wind="watch">${windAlertText('watch')} ≥ ${state.unit==='metric'?'30 km/h':'19 mph'}</b>
          <b data-wind="high">${windAlertText('high')} ≥ ${state.unit==='metric'?'50 km/h':'31 mph'}</b>
          <div>${wording('網站風速提示，纜車運行以雪場公告為準。','Planning thresholds only. Check resort lift reports.','サイトの目安です。リフト運行は公式情報をご確認ください。')}</div>
        </div>
        </details>
        <div class="mt-foot"><span>${copy.terrain} · <a href="https://open-meteo.com/" target="_blank" rel="noopener">Open-Meteo</a></span>
          <span><a href="https://maps.gsi.go.jp/development/ichiran.html#dem" target="_blank" rel="noopener">${copy.source}</a> ·
          <a href="https://openskimap.org/" target="_blank" rel="noopener">OpenSkiMap</a> ·
          <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">© OpenStreetMap contributors</a></span>
          <span>${wording("海拔差異反映氣溫與雨雪分界，未計地形增雪。","Elevation estimates use temperature and precipitation phase. Terrain-driven snow enhancement is excluded.","標高差は気温と雨雪判別を反映し、地形による降雪増加は含みません。")}</span>
        </div>`;
      this.innerHTML=markup();
      const $=s=>this.querySelector(s);
      const viewport=$(".mt-view");
      const canvas=$("canvas"), picker=$(".mt-options select"), slider=$(".mt-slider");
      const view={...initial,field:"snow",mode:"weather",canvas,needle:$(".mt-compass i"),hits:[],showLines:true,selected:-1,
        labels:[...this.querySelectorAll(".mt-level")].reverse()};
      view.wind=this.wind=attachWind(view,mesh,levels,$(".mt-flow"));
      const populateTrails=()=>{
        picker.replaceChildren();
        $(".mt-head strong").textContent=getResortTitle(resort);
        const combined=["niseko","niseko_annupuri","niseko_hanazono","niseko_village"].includes(id);
        picker.add(new Option(combined?copy.shared:copy.all,"-1"));
        const unnamed=document.createElement("optgroup");
        unnamed.label=wording("未有名稱資料的路段","Segments without name data","名称データのない区間");
        const groups=new Map();
        lines.forEach((line,i)=>{
          const name=trailNames.display(line.name,state.lang,"");
          const label=name || wording("路段","Segment","区間")+" "+(i+1);
          const option=new Option(`${label} · ${trailName(line.difficulty)} · ${fmtElev(Math.round(line.max))} → ${fmtElev(Math.round(line.min))}`,i);
          if(!name)unnamed.append(option);
          else {
            if(!groups.has(name))groups.set(name,[]);
            groups.get(name).push(option);
          }
        });
        for(const [name,options] of groups){
          if(options.length===1)picker.add(options[0]);
          else {
            const group=document.createElement("optgroup");
            group.label=name+" ("+options.length+")";
            group.append(...options);
            picker.append(group);
          }
        }
        if(unnamed.children.length)picker.append(unnamed);
        picker.value=String(view.selected);
      };
      populateTrails();
      let frames=days, index=clamp(Number(this.dataset.index)||0,0,6);
      const draw=(fast=false)=>{
        cancelAnimationFrame(this.pending);
        this.pending=requestAnimationFrame(()=>{
          if(!this.isConnected)return;
          if(view.flat)this.flatLayer?.paint(frames[index],frames===hours);
          else paint(view,mesh,frames[index]||{values:[]},levels,frames===hours,fast);
        });
      };
      this.mapBounds=bounds;
      this.setSurface=(enabled,texture)=>{
        this.toggleAttribute("data-aerial",!!texture||(enabled&&view.flat));
        if(view.aerial===enabled&&view.texture===texture)return;
        view.aerial=enabled;
        view.texture=texture;
        if(this.isConnected)draw();
      };
      const fmtSnowfall=v=>{
        if(!Number.isFinite(v))return "—";
        const amount=state.unit==="imperial"?v/2.54:v, unit=state.unit==="imperial"?" in":" cm";
        const min=frames===hours ? .01 : .1;
        return (amount>0 && amount<min?"<"+min:Number(amount.toFixed(frames===hours?2:1)))+unit;
      };
      const range=(vals,format)=>{
        if(!vals.every(Number.isFinite))return "—";
        return [...new Set([Math.min(...vals),Math.max(...vals)].map(format))].join(" – ");
      };
      function updateTrail(){
        const track=view.showLines&&lines[view.selected];
        const title=$(".mt-description strong"), msg=$(".mt-description span");
        title.hidden=!track;
        $(".mt-map-tip").hidden=!!track;
        if(!track){msg.textContent=lines.length?copy.pick+" · ":copy.none+" · ";return;}
        const values=frames[index].values;
        const samples=[track.min,track.max,...levels.filter(z=>z>track.min&&z<track.max)];
        const along=field=>samples.map(z=>forecastAt(z,levels,values,field));
        const temps=frames===hours ? [range(along("high"),fmtTemp)]
          : [range(along("high"),fmtTemp),range(along("low"),fmtTemp)];
        title.textContent=picker.selectedOptions[0].textContent;
        msg.textContent=copy.estimate+" "+range(along("snow"),fmtSnowfall)+"\n"+
          (frames===hours?t("snowTemp"):t("planTemp"))+" "+temps.join(" / ")+" · "+
          wording("風速","Wind","風速")+" "+range(along("speed"),fmtWind)+"\n";
      }
      let following=true;
      let liftForecast;
      const update=()=>{
        const f=frames[index], hourly=frames===hours;
        const stamp=f.date.slice(5).replace("-","/").replace("T"," ")+(hourly?"":" "+getDowLabel(parseDateInfo(f.date)));
        $(".mt-clock strong").textContent=stamp+" JST";
        forecastTimeline.draw({strip:$(".mt-days"),slider,times:frames.map(f=>f.date),index,hourly,
          pick:i=>{pause();step(i);},values:hourly?[]:days.map(d=>d.values[1].snow),
          icons:hourly?[]:days.map(d=>weatherIcon(d.values[1])),format:v=>Number(fmtSnow(v,false))});
        const unit=state.unit==="imperial"?"in":"cm";
        $(".mt-key").textContent=hourly?wording("日本時間 · 每小時","Hourly · Japan time","日本時間 · 1時間ごと"):
          wording("山腰天氣及每日新雪","Mid-mountain weather and daily snow","中腹の天気と日別降雪量")+" ("+unit+")";
        const hourIndex=forecastTimeline.closest(hours.map(h=>h.date),f.date.slice(0,10));
        $(".mt-hour").disabled=!hourly && hourIndex<0;
        $(".mt-hour").title=hourIndex<0?wording("超出 72 小時","Outside 72 hours","72時間の範囲外"):"";
        view.labels.forEach((el,k)=>{
          const v=f.values[k], [temp,phase]=el.querySelectorAll("span");
          const snow=fmtSnowfall(v.snow);
          el.querySelector("em").textContent=(hourly?"":"09h · ")+qualityText(v.quality);
          el.classList.toggle("mt-risk",["ice","rain","mixed"].includes(v.quality));
          const temperature=hourly?fmtTemp(v.high):[fmtTemp(v.high),fmtTemp(v.low)].join(" / ");
          const chill=hourly ? windChillLabel(v.high,v.speed) : "";
          if(chill)el.querySelector("em").textContent+=" · "+chill;
          el.querySelector("i").innerHTML=weatherIcon(v);
          const risk=windAlert(v.speed);
          phase.dataset.wind=view.field==="speed"?"":risk;
          el.querySelector("strong").dataset.wind=view.field==="speed"?risk:"";
          const [main,second,third]=view.field==="high"?[fmtTemp(v.high),snow,windText(v)]:
            view.field==="speed"?[windText(v),temperature,snow]:[snow,temperature,windText(v)];
          el.querySelector("strong").textContent=main;
          temp.textContent=second;
          phase.textContent=(risk&&view.field!=="speed"?'⚠︎ ':'')+third;
          phase.setAttribute("aria-label",phase.textContent);
        });
        const lift=hourly ? liftWind.assess(f.values.map(v=>v.speed),f.values[0].gust,
          f.values.reduce((mask,v,k)=>mask | (v.surfaceFallback?1<<k:0),0))
          : liftDetails(resort,state.allDates.indexOf(f.date),f);
        liftForecast=[lift,levels,stamp+" JST"+(hourly?"":" · "+wording("每日最高","Daily peaks","日最大"))];
        view.lifts?.forecast(...liftForecast);
        $(".mt-lift-risk").innerHTML=`<strong>${t("liftRisk")} · ${hourly?stamp:wording("每日最高","Daily peaks","日最大")}</strong>
          ${liftBreakdown(lift,levels)}`;
        const available=f.values.map(v=>Number.isFinite(v.speed));
        view.windBlocked=!available[1] || (!available[0] && !available[2]);
        $(".mt-wind").disabled=view.windBlocked;
        const peakName=e.levels[f.peakLevel]||'';
        $(".mt-breeze span").textContent=hourly ? wording('每小時風向及風速','Hourly wind','時間別の風')
          : f.windTime ? wording(peakName+'風速最高時','Peak wind · '+peakName,peakName+'の最大風速時')+' · '+f.windTime+' JST'
          : wording('暫無風場資料','Wind unavailable','風データなし');
        const missing=e.levels.filter((_,i)=>!available[i]).join(' / ');
        const surface=e.levels.filter((_,i)=>f.values[i].surfaceFallback).join(" / ");
        const source=surface ? surface+wording(" 採用 GFS 近地風估算"," uses GFS surface wind"," はGFS地上風推定") :
          wording('山頂・山腰為高空風估算，山腳為近地風','Summit & mid: winds aloft · Base: 10 m wind','山頂・中腹は上空の推定風、山麓は地上10m風');
        $(".mt-wind-note").textContent=source+(missing?' · '+missing+wording(' 缺資料',' unavailable',' 欠測'):'');
        const day=days.find(d=>f.date.startsWith(d.date));
        const plan=$(".mt-plan");
        const nextDay=days[days.indexOf(day)+1];
        const target=hourly && Number(f.date.slice(11,13))>=16 && nextDay?nextDay:day;
        const planKey=[target.date,state.lang,state.unit,Math.floor(now()/60000)].join(":");
        if(plan.dataset.key!==planKey){
          plan.dataset.key=planKey;
          plan.innerHTML=planningCard(target,resort,now(),hours);
        }
        this.dispatchEvent(new CustomEvent("mountain-time",{bubbles:true,
          detail:{date:f.date.slice(0,10),stamp:f.date,hourly,following}}));
        $(".mt-info span").textContent=e.freezing+" "+(f.freezing?[...new Set(f.freezing.map(m=>m<0?"≤"+fmtElev(0):fmtElev(m)))].join(" – "):"—");
        $(".mt-info b").hidden=!f.split;
        updateTrail();draw();
      };
      const pause=()=>{
        clearInterval(this.timer);this.timer=null;$(".mt-play").textContent=t("animPlay");
      };
      const step=next=>{index=(next+frames.length)%frames.length;update();};
      function legend(){
        const hourly=frames===hours, {stops,ramp}=snowScale(hourly,view.field);
        const imperial=state.unit==="imperial";
        $(".mt-legend span").textContent=view.field==="speed"?
          (hourly?wording("風速","Wind","風速"):wording("峰值時段風速","Wind at peak hour","ピーク時の風"))+(imperial?" (mph)":" (km/h)"):
          view.field==="high"?(hourly?wording("氣溫","Temp","気温"):wording("最高氣溫","High","最高気温"))+(imperial?" (°F)":" (°C)"):
          (hourly?copy.hourly:copy.bands)+(imperial?" (in)":" (cm)");
        for(const btn of $(".mt-fields").children)btn.setAttribute("aria-pressed",btn.dataset.field===view.field);
        const key=$(".mt-legend div");
        key.style.backgroundImage="linear-gradient(to right,"+ramp.map(rgb=>"rgb("+rgb+")").join(",")+")";
        key.replaceChildren(...stops.map((v,i)=>{
          const label=document.createElement("small");
          const number=view.field==="speed"?Math.round(imperial?v/1.609344:v):
            view.field==="high"?Math.round(imperial?v*1.8+32:v):Number(fmtSnow(v,false));
          label.textContent=number+(i===stops.length-1?"+":"");
          return label;
        }));
      }
      const period=next=>{
        pause();frames=next;
        $(".mt-day").setAttribute("aria-pressed",frames===days);
        $(".mt-hour").setAttribute("aria-pressed",frames===hours);
        legend();
        step(index);
      };
      $(".mt-day").onclick=()=>{index=Math.max(0,days.findIndex(d=>frames[index].date.startsWith(d.date)));period(days);};
      $(".mt-hour").onclick=()=>{
        if(frames!==hours){
          const date=frames[index].date;
          const next=forecastTimeline.closest(hours.map(h=>h.date),date);
          if(next<0)return;
          index=next;
        }
        period(hours);
      };
      $(".mt-play").onclick=()=>{
        if(this.timer)return pause();
        $(".mt-play").textContent=t("animPause");
        this.timer=setInterval(()=>{
          if(document.hidden || !viewport.clientWidth)return pause();
          step(index+1);
        },frames===days?1700:850);
      };
      $(".mt-prev").onclick=()=>{pause();step(index-1);};
      $(".mt-next").onclick=()=>{pause();step(index+1);};
      slider.oninput=()=>{pause();step(Number(slider.value));};
      const choose=i=>{
        lastTrail={id,index:i};
        view.selected=i;picker.value=i;
        if(i>=0)view.showLines=true;
        if(view.flat)flatLines=view.showLines;
        else if(view.mode==="trails")trailLines=view.showLines;
        $(".mt-trails").setAttribute("aria-pressed",view.showLines);
        updateTrail();draw();
      };
      // A new forecast for the same resort keeps its selected trail.
      if(!standalone&&lastTrail?.id===id && lines[lastTrail.index])choose(lastTrail.index);
      else if(lastTrail?.id!==id)lastTrail=null;
      picker.onchange=()=>{
        choose(Number(picker.value));
        if(view.flat)this.flatLayer?.focusLine();
      };
      $(".mt-trails").onclick=()=>{view.showLines=!view.showLines;choose(-1);};
      const zoom=(ratio,drag=false)=>{view.zoom=clamp(view.zoom*ratio,.7,3);draw(drag);};
      $(".mt-minus").onclick=()=>zoom(1/1.25);
      $(".mt-plus").onclick=()=>zoom(1.25);
      $(".mt-reset").onclick=()=>{view.lifts?.select(null);Object.assign(view,initial);draw();};
      const rotate=(a,b)=>{view.yaw+=a;view.pitch=clamp(view.pitch+b,.12,1.5);draw(true);};
      const pointers=new Map();
      const distance=()=>{
        const [a,b]=pointers.values();
        return Math.max(1,Math.hypot(a.clientX-b.clientX,a.clientY-b.clientY));
      };
      let moved=0;
      canvas.onpointerdown=ev=>{
        canvas.setPointerCapture(ev.pointerId);
        pointers.set(ev.pointerId,ev);moved=pointers.size>1?10:0;
      };
      canvas.onpointermove=ev=>{
        const last=pointers.get(ev.pointerId);
        if(!last)return;
        const dist=pointers.size>1?distance():0;
        pointers.set(ev.pointerId,ev);
        const dx=ev.clientX-last.clientX,dy=ev.clientY-last.clientY;
        moved+=Math.hypot(dx,dy);
        if(dist)zoom(distance()/dist,!!view.texture);else rotate(-dx*.009,dy*.006);
      };
      canvas.onlostpointercapture=ev=>{
        if(pointers.delete(ev.pointerId))draw();
      };
      canvas.onpointerup=canvas.onpointercancel=ev=>{
        pointers.delete(ev.pointerId);
        if(moved<6&&ev.type==="pointerup"&&(view.showLines||view.lifts?.enabled)) {
          const box=canvas.getBoundingClientRect();
          let closest=null, distance=10;
          for(const [x,y,line] of view.liftHits||[]){
            const d=Math.hypot(ev.clientX-box.left-x,ev.clientY-box.top-y);
            if(d<distance){closest=line;distance=d;}
          }
          for(const [x,y,line] of view.liftMarkers||[]){
            if(Math.hypot(ev.clientX-box.left-x,ev.clientY-box.top-y)<=10){closest=line;break;}
          }
          if(view.lifts?.enabled)view.lifts.select(closest);
          if(closest||!view.showLines){draw();return;}
          let best=13,hit=-1;
          for(const [x,y,id] of view.hits){
            const d=Math.hypot(ev.clientX-box.left-x,ev.clientY-box.top-y);
            if(d<best){best=d;hit=id;}
          }
          choose(hit);
        }
        draw();
      };
      canvas.onkeydown=ev=>{
        if(!["ArrowLeft","ArrowRight","ArrowUp","ArrowDown"].includes(ev.key))return;
        ev.preventDefault();ev.stopPropagation();
        rotate(ev.key==="ArrowLeft"?-.2:ev.key==="ArrowRight" ? .2 : 0,ev.key==="ArrowUp" ? .1 : ev.key==="ArrowDown" ? -.1 : 0);draw();
      };
      $(".mt-fields").onclick=event=>{
        const field=event.target.dataset.field;
        if(!field)return;
        view.field=field;legend();
        following=true;update();following=false;
      };
      $(".mt-level-toggle").onclick=()=>{
        const scale=$(".mt-scale");
        scale.hidden=!scale.hidden;
        $(".mt-level-toggle").setAttribute("aria-pressed",!scale.hidden);
        draw();
      };
      const grip=$(".mt-grip"), body=$(".mt-body"), scale=$(".mt-scale");
      const setSheet=open=>{
        body.hidden=!open;
        grip.setAttribute("aria-expanded",open);
        grip.textContent=wording("山頂・山腰・山腳","Summit · Mid · Base","山頂・中腹・山麓");
      };
      let startY,swiped,drawerPreference=true;
      grip.onpointerdown=ev=>{
        swiped=false;
        startY=ev.clientY;
        grip.setPointerCapture(ev.pointerId);
      };
      grip.onpointerup=ev=>{
        if(Math.abs(ev.clientY-startY)<15)return;
        drawerPreference=ev.clientY<startY;
        setSheet(drawerPreference);
        swiped=true;
      };
      grip.onclick=ev=>{
        if(swiped&&ev.detail)return;
        drawerPreference=body.hidden;
        setSheet(drawerPreference);
      };
      let mode=standalone?"lifts":view.selected>=0?"trails":"weather",flatLines=true,trailLines=true;
      let catalogState="idle";
      const fetchLifts=async()=>{
        catalogState="loading";
        try{
          const catalog=await loadLiftCatalog();
          if(!this.isConnected||$("canvas")!==canvas)return;
          catalogState="ready";
          if(catalog[id]?.length)mountLifts(catalog[id]);
        }catch{
          if(!this.isConnected||$("canvas")!==canvas)return;
          catalogState="error";
        }
        syncMode();
      };
      const syncMode=()=>{
        const flat=view.flat;
        const oldMode=view.mode;
        view.mode=flat?"flat":mode;
        this.dataset.scene=view.mode;
        const toolbar=flat?$(".mt-layers"):$(".mt-modes");
        if($(".mt-expand").parentNode!==toolbar)toolbar.append($(".mt-expand"));
        const windBar=flat?$(".mt-breeze"):$(".mt-layers");
        if($(".mt-wind").parentNode!==windBar)windBar.prepend($(".mt-wind"));
        for(const button of this.querySelectorAll(".mt-modes [data-mode]"))
          button.setAttribute("aria-pressed",button.dataset.mode===mode);
        view.showLines=flat?flatLines:mode==="trails"&&trailLines;
        $(".mt-trails").setAttribute("aria-pressed",view.showLines);
        if(view.lifts){
          if(oldMode!==view.mode||!view.lifts.initialized){
            view.lifts.enabled=!flat&&mode==="lifts";
            view.lifts.initialized=true;
            view.lifts.select(null);
            if(view.lifts.enabled)view.lifts.refresh();
          }
          view.lifts.update();
          if(view.lifts.enabled&&this.dataset.initialLift){
            const selected=view.lifts.lines.find(line=>line.route[1]===this.dataset.initialLift);
            delete this.dataset.initialLift;
            if(selected)view.lifts.select(selected);
          }
        }
        const empty=$(".mt-empty");
        empty.textContent=mode==="trails"&&!lines.length?copy.none:"";
        if(view.mode==="lifts"&&!view.lifts){
          if(catalogState==="idle")fetchLifts();
          if(catalogState==="error"){
            empty.textContent=wording("纜車路線載入失敗。","Lift routes failed to load. ","リフト路線の読み込み失敗。");
            const retry=document.createElement("button");
            retry.type="button";
            retry.textContent=t("openRetry");
            retry.onclick=()=>{catalogState="idle";syncMode();};
            empty.append(retry);
          }else empty.textContent=catalogState==="loading"
            ? wording("正在載入纜車路線…","Loading lifts…","リフト路線を読み込み中…")
            : wording("暫無纜車路線資料","Lift routes unavailable","リフト路線データなし");
          if(id==="kunimidaira"&&catalogState!=="loading"){
            // The operator confirms both lifts but all three OSM ways are
            // marked abandoned. Never turn a schedule into a route or live state.
            const map=getGerendeMapInfo(id),schedule=liftHours.schedule(id,japanDate());
            const link=document.createElement("a");
            link.className="icon-btn primary-outline mt-unmapped-link";
            link.href=map?.primaryUrl||liftHours.sources[id];
            link.target="_blank";link.rel="noopener noreferrer";
            link.textContent=(map?.shortLabel||wording("官方資訊","Official info","公式情報"))+" ↗";
            empty.append(document.createElement("br"),link);
            for(const [i,name] of liftHours.kunimidaira.entries()){
              const row=document.createElement("div");
              const label=i===0?wording("國見第 1 雙人吊椅","Kunimi No. 1 Pair","国見"+name):
                wording("國見第 2 纜車","Kunimi No. 2 Lift","国見"+name);
              const hours=schedule.find(r=>r.name===name)?.hours;
              row.textContent=label+(hours?" · "+wording("預定 ","Scheduled ","予定 ")+hours.join("–")+" JST":"");
              empty.append(row);
            }
            const note=document.createElement("small");
            note.textContent=wording("位置及即時運行狀態待確認","Routes and live service unconfirmed","位置・運行状況は未確認");
            empty.append(note);
          }
        }
        updateTrail();
        draw();
      };

      this.setScene=next=>{
        if(!next||standalone)return;
        mode=next;
        if(mode==="lifts")pause();
        syncMode();
      };
      $(".mt-modes").onclick=ev=>{
        if(!ev.target.dataset.mode)return;
        this.setScene(ev.target.dataset.mode);
        this.dispatchEvent(new CustomEvent("mountain-scene",{bubbles:true,detail:mode}));
      };
      $(".mt-notes").append($(".mt-wind-note"));
      body.append(scale);
      viewport.after($(".mt-sheet"),$(".mt-empty"),$(".mt-options"),$(".mt-grade"));
      $(".mt-grade").after($(".mt-legend"),$(".mt-line"));
      // Keep the time scrubber within reach on short fullscreen displays.
      const shortScreen=matchMedia("(max-height: 710px)");
      const fitDrawer=()=>setSheet(drawerPreference && !(this.classList.contains("mt-full")&&shortScreen.matches));
      this.setupScreen(fitDrawer);
      shortScreen.addEventListener("change",fitDrawer);
      const cleanup=this.cleanup;
      this.cleanup=()=>{
        shortScreen.removeEventListener("change",fitDrawer);
        cleanup();
      };
      this.showDate=(date,fromMap=false)=>{
        if(date.includes("T")&&hours[0]?.date!==hourlyFrames(days,now())[0]?.date){
          const fresh=hourlyFrames(days,now());
          if(fresh.some(h=>h.date===date))hours=fresh;
        }
        const list=date.includes("T")?hours:days;
        const i=list.findIndex(d=>d.date===date);
        if(i<0)return false;
        following=fromMap;
        if(frames===list){pause();step(i);}else{index=i;period(list);}
        following=false;
        return true;
      };
      $(".mt-plan").onclick=event=>{
        const stamp=event.target.closest("[data-ski-time]")?.dataset.skiTime;
        if(stamp&&this.showDate(stamp))$(".mt-view").scrollIntoView({block:"center"});
      };
      this.pauseTimeline=pause;
      this.setFlat=(flat,map)=>{
        if(view.flat===flat && (!flat || this.flatLayer))return;
        if(flat && map && bounds && !this.flatLayer){
          this.flatLayer=trailForecast.create({host:this,map,bounds,mesh,levels,view,choose,draw,
            forecastAt,snowScale,trailColor:d=>trailColors[trailClass(d)]});
        }
        if(view.flat)flatLines=view.showLines;
        view.flat=flat;
        (flat?viewport:body).append(scale);
        scale.hidden=flat&&$(".mt-level-toggle").getAttribute("aria-pressed")==="false";
        syncMode();
        if(view.lifts){
          $(".mt-lift-tools").hidden=flat;
        }
        if(flat && !this.flatLayer){view.projection=null;view.wind.schedule();}
        this.classList.toggle("mt-no-projection",flat && !this.flatLayer);
        this.flatLayer?.show(flat);
        if(flat)this.flatLayer?.focusLine();
        refreshHint();
        draw();
      };
      const refreshHint=()=>{
        const flat=view.flat;
        $(".mt-foot span").firstChild.textContent=flat?"":copy.terrain+" · ";
        $(".mt-map-tip").textContent=flat
          ? this.flatLayer ? wording("拖動地圖，點選雪道查看預報","Pan the map and tap a run for its forecast","地図を動かしてコースを選択")
            : wording("暫無法疊加預報，請查看下方雪道圖。","Overlay unavailable. See the trail map below.","予報を重ねられません。下の地図をご覧ください。")
          : copy.hint;
      };
      // Only replace static labels. Keep the canvas, projection, controls and timer alive.
      this.refreshLabels=()=>{
        copy=labels[state.lang];
        e=t("elevation");
        const template=document.createElement("template");
        template.innerHTML=markup();
        const fresh=template.content;
        for(const selector of ["canvas",".mt-minus",".mt-plus",".mt-reset",".mt-prev",".mt-next",".mt-slider",".mt-options select"]){
          $(selector).setAttribute("aria-label",fresh.querySelector(selector).getAttribute("aria-label"));
        }
        for(const selector of [".mt-day",".mt-hour",".mt-wind",".mt-level-toggle",".mt-info b",
          ".mt-trails",".mt-grade",".mt-notes summary",".mt-thresholds",".mt-foot","[data-field=snow]","[data-field=high]","[data-field=speed]"]){
          $(selector).replaceChildren(...fresh.querySelector(selector).childNodes);
        }
        $(".mt-description").lastChild.textContent=fresh.querySelector(".mt-description").lastChild.textContent;
        fresh.querySelectorAll(".mt-level").forEach((level,i)=>{
          const current=view.labels[2-i];
          current.querySelector("b").firstChild.textContent=level.querySelector("b").firstChild.textContent;
          current.querySelector("small").textContent=level.querySelector("small").textContent;
        });
        $(".mt-play").textContent=t(this.timer?"animPause":"animPlay");
        $(".mt-expand").textContent=this.classList.contains("mt-full")?wording("退出","Exit","戻る"):wording("全螢幕","Full","全画面");
        populateTrails();
        for(const button of this.querySelectorAll(".mt-modes [data-mode]"))
          button.textContent=fresh.querySelector('[data-mode="'+button.dataset.mode+'"]').textContent;
        setSheet(!body.hidden);
        syncMode();
        refreshHint();
        legend();
        following=true;
        update();
        following=false;
      };
      if(this.hasAttribute("data-matrix-link")){
        viewport.after($(".mt-description"));
        $(".mt-description").setAttribute("aria-live","polite");
      }
      const mountLifts=routes=>{
        const cables=routes.map(route=>{
          const xyz=[],coords=route[2];
          for(let i=2;i<coords.length;i+=2){
            const x=coords[i-2],y=coords[i-1],dx=coords[i]-x,dy=coords[i+1]-y;
            const steps=Math.max(1,Math.ceil(Math.hypot(dx,dy)/20));
            for(let j=0;j<=steps;j++){
              const u=(x+dx*j/steps)/10000,v=(y+dy*j/steps)/10000;
              xyz.push([u,v,sample(mesh.heights,u,v)]);
            }
          }
          const elevations=xyz.map(p=>p[2]);
          const middle=route[6]?.mid;
          const mid=middle&&xyz.find(([x,y])=>x===middle[0]/10000&&y===middle[1]/10000);
          return {route,xyz,mid,range:[Math.min(...elevations),Math.max(...elevations)]};
        });
        this.detachLifts=goryuLifts.attach(this,view,cables,draw,id);
        $(".mt-lift-tools").hidden=!!view.flat;
        $(".mt-lift-panel").hidden=false;
        if(liftForecast)view.lifts.forecast(...liftForecast);
      };
      if(liftRoutes)mountLifts(liftRoutes);
      syncMode();
      this.observer=new ResizeObserver(()=>draw());
      this.observer.observe(viewport);
      // Matrix and daily table selections carry a date only. Fresh views start at +1h.
      const dailySelection=days.some(day=>day.date===state.elevationStamp);
      if(dailySelection)index=days.findIndex(day=>day.date===state.elevationStamp);
      if(hours.length && !dailySelection){
        index=Math.max(0,hours.findIndex(h=>h.date===state.elevationStamp));
        period(hours);
      }else if(!standalone)period(days);
      following=false;
      this.dispatchEvent(new CustomEvent("mountain-ready",{bubbles:true}));
    }

    setupScreen(fitDrawer){
      const btn=this.querySelector(".mt-expand");
      const show=on=>{
        this.classList.toggle("mt-full",on);
        fitDrawer();
        btn.setAttribute("aria-pressed",on);
        btn.textContent=on?wording("退出","Exit","戻る"):wording("全螢幕","Full","全画面");
      };
      const close=()=>{
        if(document.fullscreenElement===this)document.exitFullscreen().catch(()=>{});
        show(false);
      };
      const change=()=>show(document.fullscreenElement===this);
      const escape=event=>{
        if(this.classList.contains("mt-full")&&event.key==="Escape"){
          event.stopPropagation();close();
        }
      };
      // iPhone Safari can lack fullscreen for non-video elements.
      btn.onclick=()=>{
        if(this.classList.contains("mt-full"))return close();
        show(true);
        if(document.fullscreenEnabled)this.requestFullscreen().catch(()=>{});
      };
      document.addEventListener("fullscreenchange",change);
      document.addEventListener("keydown",escape,true);
      this.cleanup=()=>{
        document.removeEventListener("fullscreenchange",change);
        document.removeEventListener("keydown",escape,true);
      };
      show(false);
    }
  }
  customElements.define("snow-mountain",Mountain);
})();
