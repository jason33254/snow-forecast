// Draw the same elevation grid and runs as the 3D renderer on Leaflet's Web Mercator map.
const trailForecast = (() => {
  let coverage;
  function readCoverage(csv) {
    const result=new Map();
    for(const row of csv.trim().split(/\r?\n/).slice(1)){
      const [id,...columns]=row.split(",");
      const [z,x,y,width]=columns.slice(0,4).map(Number);
      if(!id || ![z,x,y,width].every(Number.isFinite) || width<=0)continue;
      result.set(id,{z,x,y,width});
    }
    return result;
  }
  function loadCoverage(terrainRoot="data/terrain/"){
    // Either view can request the shared extent index first.
    if(!coverage)coverage=fetch(terrainRoot+"coverage.csv?v=winter1").then(response=>{
      if(!response.ok)throw new Error("Terrain coverage unavailable");
      return response.text();
    }).then(readCoverage).catch(error=>{coverage=null;throw error;});
    return coverage;
  }

  // Units in coverage.csv are fractional XYZ tiles at the listed zoom.
  function project(bounds,zoom,origin){
    const scale=256*2**(zoom-bounds.z);
    return {left:bounds.x*scale-origin.x,top:bounds.y*scale-origin.y,size:bounds.width*scale};
  }

  function nearest(lines,x,y,tolerance){
    let best=tolerance*tolerance,hit=-1;
    lines.forEach(({xyz},id)=>{
      for(let i=1;i<xyz.length;i++){
        const [a,b]=xyz[i-1],dx=xyz[i][0]-a,dy=xyz[i][1]-b;
        const t=Math.max(0,Math.min(1,((x-a)*dx+(y-b)*dy)/(dx*dx+dy*dy||1)));
        const d=(x-a-t*dx)**2+(y-b-t*dy)**2;
        if(d<best){best=d;hit=id;}
      }
    });
    return hit;
  }

  // Keep the measured trail extent independent of the selected resort marker.
  function runExtent(bounds,lines){
    const {left,top,size}=project(bounds,bounds.z,{x:0,y:0});
    let west=Infinity,north=Infinity,east=-Infinity,south=-Infinity;
    for(const line of lines)for(const [u,v] of line.xyz){
      const x=left+u*size,y=top+v*size;
      west=Math.min(west,x);east=Math.max(east,x);
      north=Math.min(north,y);south=Math.max(south,y);
    }
    return west<=east && north<=south ? [[west,north],[east,south]] : null;
  }

  function create({host,map,bounds,mesh,levels,view,choose,draw,forecastAt,snowScale,trailColor}){
    const el=map.getContainer(),parent=el.parentNode,next=el.nextSibling;
    const viewport=host.querySelector(".mt-view");
    const flat=document.createElement("canvas");
    flat.className="mt-plan-layer";
    flat.setAttribute("aria-hidden","true");
    const raster=document.createElement("canvas");
    raster.width=raster.height=Math.sqrt(mesh.heights.length);
    const source=raster.getContext("2d");
    let lastFrame, lastField, active=false, zooming=false;
    const position=()=>project(bounds,map.getZoom(),map.getPixelOrigin().add(map.containerPointToLayerPoint([0,0])));
    const refresh=()=>draw();
    function pick({containerPoint:p}){
      if(!view.showLines || zooming)return;
      const {left,top,size}=position();
      choose(nearest(mesh.lines,(p.x-left)/size,(p.y-top)/size,12/size));
    }
    function zoomStart(){zooming=true;flat.hidden=true;view.projection=null;view.wind.schedule();}
    function zoomEnd(){zooming=false;flat.hidden=false;draw();}
    const events={move:refresh,resize:refresh,click:pick,zoomstart:zoomStart,zoomend:zoomEnd};

    function show(on){
      if(active===on)return;
      active=on;
      host.classList.toggle("mt-flat",on);
      view.projection=null;
      view.wind.schedule();
      if(on){
        viewport.prepend(el,flat);
        map.zoomControl.setPosition("topright");
        map.on(events);
        map.invalidateSize(false);
      }else{
        map.off(events);
        parent.insertBefore(el,next);
        flat.remove();
        zooming=false;
        flat.hidden=false;
      }
    }

    function focusResort(pin){
      if(!active)return false;
      const extent=runExtent(bounds,mesh.lines);
      if(!extent)return false;
      map.invalidateSize(false);
      const {x,y}=map.getSize();
      if(x<120||y<120)return false;
      // Leave room for the full 34px favourite/trip marker, also on phones.
      const margin=21,scale=viewport.querySelector(".mt-scale");
      const left=(scale?scale.offsetLeft+scale.offsetWidth:0)+margin;
      const bottom=(el.querySelector(".leaflet-control-attribution")?.offsetHeight||0)+margin;
      if(x<=left+margin||y<=bottom+margin)return false;
      const points=extent.map(p=>map.unproject(p,bounds.z));
      points.push(pin);
      const fit=top=>map.fitBounds(points,{
        paddingTopLeft:[left,top],paddingBottomRight:[margin,bottom],maxZoom:16,animate:false
      });
      fit(margin);
      // Only spend extra vertical space when the pin meets the top-right zoom buttons.
      const zoom=el.querySelector(".leaflet-control-zoom")?.getBoundingClientRect();
      if(zoom){
        const rect=el.getBoundingClientRect(),point=map.latLngToContainerPoint(pin);
        const top=zoom.bottom-rect.top+margin;
        if(point.x>=zoom.left-rect.left-margin && point.y<top && y>top+bottom)fit(top);
      }
      return true;
    }

    function focusLine(){
      const track=mesh.lines[view.selected];
      if(!track)return;
      const {left,top,size}=project(bounds,bounds.z,{x:0,y:0});
      const points=track.xyz.map(([u,v])=>map.unproject([
        left+u*size,top+v*size
      ],bounds.z));
      if(!points.some(point=>map.getBounds().contains(point))){
        map.fitBounds(points,{maxZoom:16,padding:[36,36],animate:false});
      }
    }

    function paint(frame,hourly){
      if(zooming || !flat.clientWidth || !flat.clientHeight)return;
      const dpr=Math.min(view.aerial?1.5:2,window.devicePixelRatio||1);
      const W=Math.round(flat.clientWidth*dpr),H=Math.round(flat.clientHeight*dpr);
      if(flat.width!==W||flat.height!==H){flat.width=W;flat.height=H;}
      const ctx=flat.getContext("2d");
      ctx.setTransform(1,0,0,1,0,0);
      ctx.clearRect(0,0,W,H);
      const {left,top,size}=position();
      const unit=size*dpr;
      if(lastFrame!==frame || lastField!==view.field){
        lastFrame=frame;lastField=view.field;
        const palette=snowScale(hourly,view.field),colors=new Map();
        const pixels=source.createImageData(raster.width,raster.height);
        mesh.heights.forEach((h,i)=>{
          if(!colors.has(h)){
            const value=forecastAt(h,levels,frame.values,view.field);
            colors.set(h,Number.isFinite(value)?[...palette.color(value),135]:[0,0,0,0]);
          }
          pixels.data.set(colors.get(h),i*4);
        });
        source.putImageData(pixels,0,0);
      }
      ctx.scale(dpr,dpr);
      if(view.aerial)ctx.globalAlpha=.62;
      ctx.drawImage(raster,left,top,size,size);
      ctx.globalAlpha=1;
      host.classList.toggle("mt-hide-runs",!view.showLines);
      if(view.showLines){
        ctx.lineJoin=ctx.lineCap="round";
        function stroke(line,selected){
          ctx.beginPath();
          for(const [u,v] of line.xyz)ctx.lineTo(left+size*u,top+size*v);
          const color=trailColor(line.difficulty);
          ctx.lineWidth=selected?7:3.4;
          ctx.strokeStyle=color==="#111521"&&!selected?"#f2f9ff":"#092035";
          ctx.stroke();
          ctx.lineWidth=selected?4:1.8;
          ctx.strokeStyle=selected?"#ffcc40":color;
          ctx.stroke();
        }
        mesh.lines.forEach(line=>stroke(line,false));
        if(mesh.lines[view.selected])stroke(mesh.lines[view.selected],true);
      }
      // North-up orthographic projection for the shared particle renderer.
      const x=Math.max(0,-left/size),y=Math.max(0,-top/size);
      const width=Math.min(1,(W/dpr-left)/size)-x,height=Math.min(1,(H/dpr-top)/size)-y;
      view.projection={W,H,dpr,unit,s:0,c:1,st:1,ct:0,mid:0,
        bounds:{left:x,top:y,width,height},
        ox:left*dpr+unit/2,oy:top*dpr+unit/2,values:frame.values,
        moving:width>0 && height>0 && !view.windBlocked && frame.values.some(v=>v.speed>=.5)};
      view.wind.schedule();
    }
    return {show,paint,focusLine,focusResort};
  }
  return {loadCoverage,create,readCoverage,project,nearest,runExtent};
})();
if(typeof module!=="undefined")module.exports=trailForecast;
