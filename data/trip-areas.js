// Named ski areas group resorts across municipalities. A prefecture includes
// every resort in its catalogue, even when no smaller area has been assigned.
const tripAreas = (() => {
  const groups = [
    ["Nagano","hakuba","白馬谷","Hakuba Valley","白馬バレー","hakuba_happo hakuba_iwatake hakuba_goryu hakuba47 hakuba_sanosaka hakuba_tsugaike hakuba_norikura hakuba_cortina kashimayari jiigatake"],
    ["Nagano","shiga","志賀高原","Shiga Kogen","志賀高原","shiga_okushiga shiga_yakebitaiyama shiga_central shiga_kumanoyu shiga_kogen shiga_shibutoge"],
    ["Nagano","nozawa","野澤・飯山・斑尾","Nozawa / Iiyama / Madarao","野沢・飯山・斑尾","nozawa togari_onsen madarao tangram romance_no_kamisama kijima_snow_park"],
    ["Nagano","kitashiga","北志賀","Kita Shiga","北志賀","ryuoo kitashiga_komaruyama yomase_onsen xjam_takaifuji"],
    ["Nagano","karuizawa","輕井澤・佐久","Karuizawa / Saku","軽井沢・佐久","karuizawa saku_parada takamine yunomaru"],
    ["Nagano","tateshina","蓼科・白樺湖","Tateshina / Shirakaba","蓼科・白樺湖","pilatus_tateshina tateshina_tokyu shirakaba_kokusai shirakaba_2in1 shirakabako_royal_hill shirakaba_ikenotaira kurumayama kirigamine"],
    ["Niigata","myoko","妙高・新井","Myoko / Arai","妙高・新井","myoko_suginohara ikenotaira akakura akakura_onsen seki_onsen kyukamura_myoko lotte_arai"],
    ["Niigata","yuzawa","越後湯澤・苗場","Yuzawa / Naeba","湯沢・苗場","kagura naeba gala_yuzawa yuzawa_kogen kandatsu iwappara yuzawa_nakazato nakazato_snow_wood yuzawa_park ipponsugi naspa"],
    ["Niigata","uonuma","南魚沼","Minamiuonuma","南魚沼","ishiuchi_maruyama maiko joetsu_kokusai muica chateau_shiozawa hakkaisan hakkaisanroku"],
    ["Hokkaido","niseko","二世谷・俱知安","Niseko / Kutchan","ニセコ・倶知安","niseko niseko_hanazono niseko_village niseko_annupuri niseko_moiwa kutchan_asahigaoka"],
    ["Hokkaido","sapporo","札幌・小樽・喜樂樂","Sapporo / Otaru / Kiroro","札幌・小樽・キロロ","teine sapporo_kokusai sapporo_bankei sapporo_moiwa fus_snow takino asarigawa otaru_tenguyama snow_cruise_onze kiroro"],
    ["Hokkaido","furano","富良野","Furano","富良野","furano kamifurano_hinode nakafurano_hokusei minamifurano"],
    ["Hokkaido","asahikawa","旭川・大雪山","Asahikawa / Daisetsuzan","旭川・大雪山","kamui pippu canmore santa_present_park asahidake kurodake"],
    ["Hokkaido","south","道南","Southern Hokkaido","道南","hakodate_nanae greenpia_onuma imakane_pirika yakumo usujiri shiriuchi"],
    ["Iwate","hachimantai","安比・八幡平","Appi / Hachimantai","安比・八幡平","appi hachimantai hachimantai_shimokura"],
    ["Iwate","shizukuishi","雫石","Shizukuishi","雫石","amihari_onsen iwate_kogen shizukuishi"],
    ["Yamagata","zao","藏王","Zao","蔵王","zao zao_liza zao_sarukura"],
    ["Fukushima","inawashiro","磐梯・豬苗代","Bandai / Inawashiro","磐梯・猪苗代","nekoma grandeco inawashiro inawashiro_minowa numajiri urabandai listel"],
    ["Akita","tazawa","田澤湖・八幡平","Tazawa / Hachimantai","田沢湖・八幡平","nyuto akita_hachimantai"],
    ["Aomori","iwaki","岩木山","Mount Iwaki","岩木山","iwaki iwaki_hyakuzawa soma_romantopia"]
  ].map(([pref,key,zh,en,ja,ids])=>({pref,key,zh,en,ja,ids:ids.split(" ")}));
  function includes(areas,resort) {
    return areas.includes(resort.pref) || groups.some(g=>g.pref===resort.pref && areas.includes(g.key) && g.ids.includes(resort.id));
  }
  function range(a,b){
    const [start,end]=[a,b].sort();
    const days=[];
    for(let ms=Date.parse(start);ms<=Date.parse(end);ms+=86400000) days.push(new Date(ms).toISOString().slice(0,10));
    return days;
  }
  return {groups,includes,range};
})();
if (typeof module !== "undefined") module.exports=tripAreas;
