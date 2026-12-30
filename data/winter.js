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
    sapporo_kokusai: "S2C_54TWN_20250126_0_L2A",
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
    nayoro_piyashiri: "S2B_54TXQ_20250101_0_L2A",
    shibetsu_hinata: "S2A_54TXQ_20230107_1_L2A",
    wassamu_higashiyama: "S2B_54TXP_20260106_0_L2A",
    horotachi: "S2B_54TWP_20260106_1_L2A",
    bifuka: "S2A_54TXQ_20230107_1_L2A",
    otoifuji: "S2A_54TXQ_20230107_1_L2A",
    wakkanai_komadori: "S2C_54TWR_20250225_0_L2A",
    toyotomi_onsen: "S2C_54TWQ_20260220_0_L2A",
    tomamu: "S2A_54TXN_20230305_0_L2A",
    sahoro: "S2B_54TXN_20260225_0_L2A",
    nukabira: "S2A_54TXP_20230305_0_L2A",
    shintokuyama: "S2B_54TXN_20260225_0_L2A",
    memuro: "S2B_54TXN_20260225_0_L2A",
    makubetsu_akenogaoka: "S2B_54TXN_20260225_0_L2A",
    churui_hakugindai: "S2B_54TXN_20260225_0_L2A",
    akan_utara: "S2C_54TYP_20260217_0_L2A",
    akan_royal_valley: "S2C_54TYN_20260207_0_L2A",
    northern_arc: "S2C_54TYP_20260217_0_L2A",
    kitami_wakamatsu: "S2C_54TYP_20260217_0_L2A",
    abashiri_lake_view: "S2C_54TYP_20260217_0_L2A",
    engaru_rock_valley: "S2A_54TXP_20230305_1_L2A",
    mombetsu_oyama: "S2A_54TXQ_20230107_1_L2A",
    shari_unabetsu: "S2B_55TCJ_20240213_0_L2A",
    hakodate_nanae: "S2B_54TVM_20230112_0_L2A",
    greenpia_onuma: "S2C_54TVM_20260302_0_L2A",
    imakane_pirika: "S2A_54TVN_20230120_0_L2A",
    yakumo: "S2C_54TVM_20260302_0_L2A",
    usujiri: "S2C_54TVM_20250215_0_L2A",
    shiriuchi: "S2C_54TVM_20260302_0_L2A",
    hakkoda: "S2B_54TVL_20250111_0_L2A",
    iwaki: "S2B_54TVL_20230211_0_L2A",
    owani_onsen: "S2C_54TVK_20250215_0_L2A",
    moya_hills: "S2C_54TVL_20260302_0_L2A",
    iwaki_hyakuzawa: "S2C_54TVK_20260302_0_L2A",
    soma_romantopia: "S2C_54TVK_20250215_0_L2A",
    oirase_onsen: "S2B_54TVK_20250111_0_L2A",
    kamafuseyama: "S2B_54TWL_20230112_0_L2A",
    shichinohe: "S2C_54TWL_20260302_0_L2A",
    yogoshiyama: "S2C_54TVL_20260302_0_L2A",
    soyumura_229: "S2C_54TWK_20260302_0_L2A",
    appi: "S2A_54TVK_20230308_0_L2A",
    hachimantai: "S2C_54TVK_20260302_0_L2A",
    hachimantai_shimokura: "S2B_54TVK_20250111_0_L2A",
    amihari_onsen: "S2A_54TVK_20250106_0_L2A",
    iwate_kogen: "S2A_54TVK_20230206_0_L2A",
    shizukuishi: "S2A_54TVK_20250106_0_L2A",
    geto: "S2A_54SVJ_20230308_0_L2A",
    okunakayama: "S2C_54TWK_20260220_0_L2A",
    kunimidaira: "S2A_54SVJ_20230308_0_L2A",
    namari_onsen: "S2A_54SVJ_20230308_0_L2A",
    tayama: "S2C_54TVK_20250215_0_L2A",
    hiraniwa: "S2B_54TWK_20260314_0_L2A",
    akabane: "S2C_54SWJ_20260220_0_L2A",
    yuda_ski: "S2A_54SVJ_20230308_0_L2A",
    shigarai: "S2A_54SVJ_20230308_0_L2A",
    matsurube: "S2A_54SVJ_20230308_0_L2A",
    ani: "S2B_54TVK_20250111_0_L2A",
    nyuto: "S2B_54TVK_20250312_0_L2A",
    akita_hachimantai: "S2A_54TVK_20230308_0_L2A",
    jeunesse_kurikoma: "S2A_54SVJ_20230308_0_L2A",
    chokai_yashima: "S2A_54SVJ_20230308_0_L2A",
    taiheizan_opas: "S2B_54TVK_20230211_0_L2A",
    kyowa_ski: "S2A_54SVJ_20230308_0_L2A",
    odai_ski: "S2B_54SVJ_20250111_0_L2A",
    inakawa_ski: "S2A_54SVJ_20230308_0_L2A",
    tengamori: "S2A_54SVJ_20230308_0_L2A",
    hanawa_ski: "S2C_54TVK_20260302_0_L2A",
    suishozan: "S2C_54TVK_20260302_0_L2A",
    takkonomori: "S2C_54TVK_20250215_0_L2A",
    yakushiyama: "S2C_54TVK_20250215_0_L2A",
    gosannen: "S2A_54SVJ_20230308_0_L2A",
    gorinzaka: "S2A_54SVJ_20230308_0_L2A",
    gassan: "S2A_54SVH_20230308_0_L2A",
    zao: "S2A_54SVH_20230308_0_L2A",
    zao_liza: "S2B_54SVH_20260215_0_L2A",
    zao_sarukura: "S2A_54SVH_20230308_0_L2A",
    jungle_jungle: "S2B_54SVH_20260215_0_L2A",
    tendo_kogen: "S2B_54SVH_20260215_0_L2A",
    hanagasa_kogen: "S2B_54SVH_20260215_0_L2A",
    asahi_shizenkan: "S2A_54SVH_20230308_0_L2A",
    nishikawa_ski: "S2B_54SVH_20260215_0_L2A",
    yunodai: "S2A_54SVH_20230308_0_L2A",
    kamuro: "S2A_54SVJ_20230308_0_L2A",
    yamagata_akakura: "S2B_54SVH_20260215_0_L2A",
    shinjo_ski: "S2A_54SVH_20230308_0_L2A",
    akiyama_ski: "S2A_54SVJ_20230308_0_L2A",
    tengendai: "S2A_54SVG_20230308_0_L2A",
    yonezawa_ski: "S2B_54SVG_20260215_0_L2A",
    onogawa_onsen: "S2B_54SVG_20260215_0_L2A",
    yokone_ski: "S2B_54SUH_20260215_0_L2A",
    tenoko_ski: "S2B_54SVH_20260215_0_L2A",
    doshojidaira: "S2B_54SVH_20260215_0_L2A",
    kawanishi_komatsu: "S2B_54SVH_20260215_0_L2A",
    hagurosan: "S2A_54SVH_20230308_0_L2A",
    yudonosan: "S2B_54SVH_20260215_0_L2A",
    taranokidai: "S2B_54SVH_20260215_0_L2A",
    matsuyama_ski: "S2C_54SVJ_20250215_0_L2A",
    miyagi_zao_eboshi: "S2A_54SVH_20230308_0_L2A",
    miyagi_zao_sumikawa: "S2A_54SVH_20230308_0_L2A",
    miyagi_zao_shiroishi: "S2B_54SVH_20260215_0_L2A",
    miyagi_zao_shichikashuku: "S2B_54SVH_20260215_0_L2A",
    spring_valley_izumi: "S2B_54SVH_20260215_0_L2A",
    izumigatake: "S2B_54SVH_20260215_0_L2A",
    onikobe: "S2B_54SVH_20260215_0_L2A",
    uenono: "S2B_54SVH_20260215_0_L2A",
    nekoma: "S2A_54SVG_20230308_0_L2A",
    grandeco: "S2A_54SVG_20230308_0_L2A",
    inawashiro: "S2B_54SVG_20260215_1_L2A",
    inawashiro_minowa: "S2B_54SVG_20260215_1_L2A",
    numajiri: "S2B_54SVG_20260215_1_L2A",
    urabandai: "S2A_54SVG_20230308_0_L2A",
    listel: "S2B_54SVG_20260215_1_L2A",
    takatsue: "S2B_54SUG_20260215_1_L2A",
    daikura: "S2B_54SUG_20260215_1_L2A",
    nango: "S2B_54SUG_20260215_1_L2A",
    takahata: "S2B_54SUG_20260215_1_L2A",
    tadami: "S2B_54SUG_20260215_1_L2A",
    oze_hinoemata: "S2A_54SUG_20230308_0_L2A",
    sannokura: "S2B_54SUG_20260215_1_L2A",
    kaneyama: "S2B_54SUG_20260215_1_L2A",
    adatara: "S2B_54SVG_20260215_1_L2A",
    nihonmatsu_shiozawa: "S2A_54SVG_20230308_0_L2A",
    myoko_suginohara: "S2B_54STF_20260215_1_L2A",
    ikenotaira: "S2B_54STF_20260215_1_L2A",
    akakura: "S2B_54STF_20260215_1_L2A",
    akakura_onsen: "S2B_54STF_20260215_1_L2A",
    seki_onsen: "S2B_54STF_20260215_1_L2A",
    kyukamura_myoko: "S2B_54STF_20260215_1_L2A",
    lotte_arai: "S2B_54STG_20230306_0_L2A",
    charmant_hiuchi: "S2A_54STF_20240214_0_L2A",
    kagura: "S2B_54STF_20260215_1_L2A",
    naeba: "S2B_54STF_20260215_1_L2A",
    gala_yuzawa: "S2B_54SUF_20260215_1_L2A",
    yuzawa_kogen: "S2B_54SUF_20260215_1_L2A",
    kandatsu: "S2B_54SUF_20260215_1_L2A",
    iwappara: "S2B_54SUF_20260215_1_L2A",
    yuzawa_nakazato: "S2B_54SUF_20260215_1_L2A",
    nakazato_snow_wood: "S2B_54SUF_20260215_1_L2A",
    yuzawa_park: "S2B_54SUF_20260215_1_L2A",
    ipponsugi: "S2B_54SUF_20260215_1_L2A",
    naspa: "S2B_54SUF_20260215_1_L2A",
    ishiuchi_maruyama: "S2B_54SUF_20260215_1_L2A",
    maiko: "S2B_54SUF_20260215_1_L2A",
    joetsu_kokusai: "S2B_54STG_20230306_0_L2A",
    muica: "S2B_54SUG_20260215_1_L2A",
    chateau_shiozawa: "S2B_54SUG_20260215_1_L2A",
    hakkaisan: "S2B_54SUG_20260215_1_L2A",
    hakkaisanroku: "S2B_54SUG_20260215_1_L2A",
    hakuba_happo: "S2A_54STF_20240214_0_L2A",
    hakuba_iwatake: "S2A_54STF_20240214_0_L2A",
    hakuba_goryu: "S2A_54STF_20240214_0_L2A",
    hakuba47: "S2A_54STF_20240214_0_L2A",
    hakuba_sanosaka: "S2A_54STF_20240214_0_L2A",
    hakuba_tsugaike: "S2A_54STF_20240214_0_L2A",
    hakuba_norikura: "S2A_54STF_20240214_0_L2A",
    hakuba_cortina: "S2A_54STF_20240214_0_L2A",
    kashimayari: "S2A_54STF_20240214_0_L2A",
    jiigatake: "S2A_54STF_20240214_0_L2A",
    shiga_okushiga: "S2B_54STF_20260215_1_L2A",
    shiga_yakebitaiyama: "S2B_54STF_20260215_1_L2A",
    shiga_central: "S2B_54STF_20260215_1_L2A",
    shiga_kumanoyu: "S2B_54STF_20260215_1_L2A",
    shiga_kogen: "S2B_54STF_20260215_1_L2A",
    shiga_shibutoge: "S2B_54STF_20260215_1_L2A",
    nozawa: "S2B_54STF_20260215_1_L2A",
    togari_onsen: "S2B_54STF_20260215_1_L2A",
    madarao: "S2B_54STF_20260215_1_L2A",
    tangram: "S2B_54STF_20260215_1_L2A",
    kurohime: "S2B_54STF_20260215_1_L2A",
    togakushi: "S2B_54STF_20260215_1_L2A",
    iizuna_resort: "S2B_54STF_20260215_1_L2A",
    romance_no_kamisama: "S2B_54STF_20260215_1_L2A",
    kijima_snow_park: "S2B_54STF_20260215_1_L2A",
    sakae_club: "S2B_54STF_20260215_1_L2A",
    ryuoo: "S2B_54STF_20260215_1_L2A",
    kitashiga_komaruyama: "S2B_54STF_20260215_1_L2A",
    yomase_onsen: "S2B_54STF_20260215_1_L2A",
    xjam_takaifuji: "S2B_54STF_20260215_1_L2A",
    yamaboku: "S2B_54STF_20260215_1_L2A",
    sugadaira: "S2B_54STF_20260215_1_L2A",
    minenohara: "S2B_54STF_20260215_1_L2A",
    yunomaru: "S2B_54STF_20260215_1_L2A",
    takamine: "S2B_54STF_20260215_1_L2A",
    karuizawa: "S2A_54STF_20240214_0_L2A",
    saku_parada: "S2A_54STF_20240214_0_L2A",
    yachiho: "S2A_54STE_20260215_0_L2A",
    chateraise_koumi: "S2C_54STE_20260213_0_L2A",
    chateraise_nobeyama: "S2A_54STE_20240214_0_L2A",
    takeshi_banshogahara: "S2A_54STF_20240214_0_L2A",
    pilatus_tateshina: "S2C_54STE_20260213_0_L2A",
    tateshina_tokyu: "S2A_54STE_20260215_0_L2A",
    shirakaba_kokusai: "S2A_54STF_20240214_0_L2A",
    shirakaba_2in1: "S2A_54STE_20260215_0_L2A",
    shirakabako_royal_hill: "S2A_54STE_20260215_0_L2A",
    shirakaba_ikenotaira: "S2B_54STF_20260215_1_L2A",
    kurumayama: "S2B_54STF_20260215_1_L2A",
    kirigamine: "S2A_54STE_20260215_0_L2A",
    fujimi_panorama: "S2C_54STE_20260213_0_L2A",
    fujimi_kogen: "S2C_54STE_20260305_0_L2A",
    norikura_mt: "S2A_53SQA_20240214_0_L2A",
    nomugi_toge: "S2C_54STE_20260305_0_L2A",
    asahi_prime: "S2A_54STF_20240214_0_L2A",
    ontake: "S2B_53SQV_20250124_0_L2A",
    kiso_fukushima: "S2C_53SQV_20260213_0_L2A",
    ina_ski: "S2A_54STE_20240214_0_L2A",
    komagane: "S2A_54STE_20240214_0_L2A",
    heavens_sonohara: "S2C_53SQV_20260213_0_L2A",
    jibuzaka: "S2C_53SQV_20260213_0_L2A",
    hiraya: "S2C_53SQV_20250215_0_L2A",
    chausuyama: "S2C_53SQV_20260213_0_L2A",
    sayama: "S2A_54SUE_20180123_0_L2A"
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
      bounds??=(await trailForecast.loadCoverage()).get(id);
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
