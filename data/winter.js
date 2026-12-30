// Historical, single-scene Sentinel-2 crops. The catalog contains identifiers
// only. One opt-in request serves both Leaflet and the terrain renderer.
const resortWinter = (() => {
  const scenes = {
    niseko: "S2A_54TVN_20230120_0_L2A",
    niseko_hanazono: "S2A_54TVN_20230120_0_L2A",
    niseko_village: "S2A_54TVN_20230120_0_L2A",
    niseko_annupuri: "S2A_54TVN_20230120_0_L2A",
    niseko_moiwa: "S2A_54TVN_20230120_0_L2A",
    rusutsu: "S2A_54TVN_20230120_0_L2A",
    kiroro: "S2C_54TVN_20250228_0_L2A",
    iwanai: "S2A_54TVN_20230120_0_L2A",
    kutchan_asahigaoka: "S2A_54TVN_20230120_0_L2A",
    consadole_niki: "S2A_54TVN_20230120_0_L2A",
    teine: "S2B_54TWN_20230112_0_L2A",
    sapporo_kokusai: "S2B_54TWN_20230112_0_L2A",
    sapporo_bankei: "S2B_54TWN_20250220_0_L2A",
    sapporo_moiwa: "S2B_54TWN_20250220_0_L2A",
    fus_snow: "S2B_54TWN_20260225_0_L2A",
    takino: "S2B_54TWN_20250220_0_L2A",
    asarigawa: "S2B_54TWN_20230112_0_L2A",
    otaru_tenguyama: "S2B_54TVN_20230112_0_L2A",
    snow_cruise_onze: "S2B_54TWN_20230112_0_L2A",
    nakayama_toge: "S2B_54TWN_20260205_0_L2A",
    dynasty: "S2B_54TWN_20230112_0_L2A",
    ishikari_heigen: "S2B_54TWN_20250220_0_L2A",
    eniwa: "S2B_54TWN_20260225_0_L2A",
    mount_racey: "S2C_54TWN_20250225_0_L2A",
    haginoyama: "S2B_54TWN_20250220_0_L2A",
    greenland_white_park: "S2B_54TWN_20250220_0_L2A",
    bibai: "S2B_54TWN_20250220_0_L2A",
    katsurazawa: "S2B_54TWN_20260225_0_L2A",
    kamoidake: "S2B_54TWP_20250121_0_L2A",
    kita_naganuma: "S2B_54TWN_20250220_0_L2A",
    abira_anpeizan: "S2B_54TWN_20260225_0_L2A",
    sanlaiva: "S2B_54TWN_20230112_0_L2A",
    orofure: "S2C_54TVN_20250225_0_L2A",
    danpara: "S2B_54TVM_20230112_0_L2A",
    hidaka_kokusai: "S2C_54TXN_20260220_0_L2A",
    furano: "S2B_54TXP_20260106_0_L2A",
    kamui: "S2C_54TWP_20250126_0_L2A",
    pippu: "S2B_54TXP_20260225_0_L2A",
    canmore: "S2B_54TXP_20260225_0_L2A",
    santa_present_park: "S2B_54TXP_20260225_0_L2A",
    minamifurano: "S2B_54TXN_20260205_0_L2A",
    kamifurano_hinode: "S2B_54TXP_20260225_0_L2A",
    nakafurano_hokusei: "S2B_54TXP_20260225_0_L2A",
    asahidake: "S2A_54TXP_20240218_0_L2A",
    kurodake: "S2A_54TXP_20230305_0_L2A",
    sahoro: "S2B_54TXN_20260225_0_L2A",
    appi: "S2A_54TVK_20230308_0_L2A",
    amihari_onsen: "S2A_54TVK_20250106_0_L2A",
    shizukuishi: "S2A_54TVK_20250106_0_L2A"
  };
  function lookup(id){
    if(!Object.hasOwn(scenes,id))return null;
    const scene=scenes[id];
    const stamp=scene.split("_")[2];
    return {
      scene,
      date:stamp.slice(0,4)+"-"+stamp.slice(4,6)+"-"+stamp.slice(6),
      url:"data/terrain/winter/"+id+"-"+stamp+".jpg",
      credit:"https://earth-search.aws.element84.com/v1/collections/sentinel-2-l2a/items/"+scene,
      attribution:"Contains modified Copernicus Sentinel data "+stamp.slice(0,4)
    };
  }

  function corners({x,y,width,z},map){
    return [[x,y],[x+width,y+width]].map(([u,v])=>map.unproject([u*256,v*256],z));
  }

  async function load(id,scene,bounds,controller){
    const {signal}=controller;
    const timer=setTimeout(()=>controller.abort(),15000);
    const img=new Image();
    const clear=()=>img.removeAttribute("src");
    signal.addEventListener("abort",clear,{once:true});
    try{
      // The 2D map can open before the elevation forecast or 3D mesh.
      bounds??=(await trailForecast.loadCoverage("data/terrain/coverage.csv?v=lift1")).get(id);
      if(!bounds||signal.aborted)throw Error("Winter extent unavailable");
      // Reuse one same-origin image element. No additional Blob or data URL
      // copy is needed, including when moving it into Leaflet on WebKit.
      img.src=scene.url;
      await img.decode();
      if(signal.aborted||!img.naturalWidth||img.naturalWidth!==img.naturalHeight)
        throw Error("Invalid winter image");
      let layer;
      return {
        showOn(map){
          if(!map){layer?.remove();return;}
          // Keep the terrain tiles around the photo. Pistes, resort markers
          // and the forecast canvas must all stay above it when zooming.
          layer??=L.imageOverlay(img,corners(bounds,map),{
            pane:"tilePane",className:"trail-winter",zIndex:2,interactive:false
          });
          if(!map.hasLayer(layer))layer.addTo(map);
        },
        pixels(limit){
          const side=Math.min(limit,img.naturalWidth);
          const canvas=document.createElement("canvas");
          canvas.width=canvas.height=side;
          try{
            const ctx=canvas.getContext("2d");
            ctx.drawImage(img,0,0,side,side);
            return ctx.getImageData(0,0,side,side);
          }finally{canvas.width=canvas.height=0;}
        },
        release(){
          layer?.remove();
          clear();
        }
      };
    }catch(error){
      clear();
      throw error;
    }finally{
      signal.removeEventListener("abort",clear);
      clearTimeout(timer);
    }
  }
  return {lookup,corners,load};
})();
if(typeof module!=="undefined")module.exports=resortWinter;
