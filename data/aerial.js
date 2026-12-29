// GSI seamless aerial photography uses the same fractional XYZ coordinates
// as the terrain sheets. No requests or decoded images live at module scope.
const resortAerial = (() => {
  const tiles="https://cyberjapandata.gsi.go.jp/xyz/seamlessphoto/{z}/{x}/{y}.jpg";
  const credit="https://maps.gsi.go.jp/development/ichiran.html#seamlessphoto";
  function quality(){
    const limited=navigator.connection?.saveData||navigator.deviceMemory<=2||
      navigator.hardwareConcurrency<=2||/2g/.test(navigator.connection?.effectiveType||"");
    if(limited)return 256;
    return matchMedia("(pointer: coarse), (max-width: 800px)").matches||
      navigator.deviceMemory<=4||navigator.hardwareConcurrency<=4?480:960;
  }
  function plan(bounds,side){
    if(!bounds)throw Error("No terrain bounds");
    const {z,x,y,width}=bounds;
    if(![z,x,y,width].every(Number.isFinite)||width<=0||![256,480,960].includes(side))
      throw Error("Invalid terrain bounds");
    // A two-tile-wide area can straddle three tiles on each axis. Limit
    // requests even for unusually large ski areas and high-DPR phones.
    const limit=Math.ceil(side/256);
    const zoom=Math.min(18,Math.floor(z+Math.log2(limit/width)));
    const scale=2**(zoom-z),left=x*scale,top=y*scale,span=width*scale;
    const west=Math.floor(left),north=Math.floor(top);
    const cols=Math.ceil(left+span)-west,rows=Math.ceil(top+span)-north;
    if(zoom<2||!(span>0)||cols>limit+1||rows>limit+1||
       west<0||north<0||west+cols>2**zoom||north+rows>2**zoom)throw Error("Outside tile grid");
    const parts=[];
    for(let j=0;j<rows;j++)for(let i=0;i<cols;i++){
      parts.push({url:tiles.replace("{z}",zoom).replace("{x}",west+i).replace("{y}",north+j),
        x:i*256,y:j*256});
    }
    return {parts,cols,rows,zoom,sx:(left-west)*256,sy:(top-north)*256,size:span*256};
  }

  async function decode(blob){
    if(typeof createImageBitmap==="function")return createImageBitmap(blob);
    const img=new Image(),url=URL.createObjectURL(blob);
    try{img.src=url;await img.decode();return img;}
    finally{URL.revokeObjectURL(url);}
  }
  async function load(bounds,side,controller){
    const grid=plan(bounds,side);
    const {signal}=controller;
    const canvas=document.createElement("canvas"),crop=document.createElement("canvas");
    canvas.width=grid.cols*256;
    canvas.height=grid.rows*256;
    const ctx=canvas.getContext("2d");
    const timeout=setTimeout(()=>controller.abort(),15000);
    async function worker(){
      while(grid.parts.length){
        const tile=grid.parts.shift();
        const res=await fetch(tile.url,{signal,credentials:"omit",referrerPolicy:"no-referrer"});
        if(!res.ok)throw Error("Aerial tile unavailable");
        const img=await decode(await res.blob());
        try{
          if(signal.aborted||img.width!==256||img.height!==256)throw Error("Invalid aerial tile");
          ctx.drawImage(img,tile.x,tile.y);
        }finally{img.close?.();}
      }
    }
    try{
      await Promise.all(Array.from({length:side===256?2:3},worker));
      crop.width=crop.height=side;
      const output=crop.getContext("2d");
      output.drawImage(canvas,grid.sx,grid.sy,grid.size,grid.size,0,0,side,side);
      return output.getImageData(0,0,side,side);
    }catch(error){
      controller.abort();
      throw error;
    }finally{
      clearTimeout(timeout);
      canvas.width=crop.width=0;
    }
  }
  return {tiles,credit,quality,plan,load};
})();
if(typeof module!=="undefined")module.exports=resortAerial;
