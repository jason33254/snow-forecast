// A map result is a candidate until the traveller explicitly confirms it.
const stayLocation=(()=>{
  const valid=p=>Array.isArray(p)&&p.length===2&&p.every(Number.isFinite)&&
    p[0]>=20&&p[0]<=46&&p[1]>=122&&p[1]<=154;
  const confirmed=s=>s?.confirmed===true&&valid(s.pin);
  // OSM entrance nodes belong to a specific property, never to the nearest hotel.
  const entrances=[
    {property:[42.8631544,140.6982861],point:[42.863265,140.6981981],node:12672506712,main:true},
    {property:[42.8632418,140.7012474],point:[42.8634894,140.7011782],node:11749206200},
    {property:[39.8218231,140.9378797],point:[39.8213509,140.9379626],node:12491893693}
  ];
  const distance=(a,b)=>111195*Math.hypot(a[0]-b[0],(a[1]-b[1])*Math.cos(a[0]*Math.PI/180));
  const entranceFor=pin=>valid(pin) && entrances.find(e=>distance(pin,e.property)<1 || distance(pin,e.point)<1);
  const validDoor=(pin,door)=>valid(pin)&&valid(door)&&distance(pin,door)<=250;
  function walkingStay(stay){
    if(!confirmed(stay))return stay;
    const known=entranceFor(stay.pin);
    const own=validDoor(stay.pin,stay.walkPin);
    if(!own && !known?.main)return {...stay,propertyPin:stay.pin,doorKind:null};
    return {...stay,propertyPin:stay.pin,pin:own?stay.walkPin:known.point,doorKind:own?"personal":"main"};
  }
  function displayName(name,address,pin,fallback){
    return (name.trim()||address.trim()||(valid(pin)?fallback:"")).slice(0,120);
  }
  const searchUrl=q=>"https://photon.komoot.io/api/?"+new URLSearchParams({
    q,limit:10,bbox:"122,20,154,46"
  });
  function results(data,areas){
    if(!Array.isArray(data?.features))throw new Error("Invalid search response");
    return data.features.flatMap(f=>{
      const a=f?.properties,xy=f?.geometry?.coordinates;
      if(a?.countrycode!=="JP"||f.geometry?.type!=="Point"||!Array.isArray(xy))return [];
      const pin=[xy[1],xy[0]];
      if(!valid(pin))return [];
      const address=[...new Set([a.state,a.city,a.district,a.locality,a.street,a.housenumber,a.postcode].filter(Boolean))].join(" ");
      if(!a.name&&!address)return [];
      const hotel=a.osm_key==="tourism"&&["hotel","guest_house","hostel","motel","chalet","apartment"].includes(a.osm_value);
      return [{name:a.name||address,address:a.name?address:"",pin,local:areas.has(a.state),hotel}];
    }).sort((a,b)=>Number(b.local)-Number(a.local));
  }

  // Google Maps often shows a local name followed by an English title.
  // Never send text from a different OCR suggestion to the search provider.
  function nameVariants(input){
    const q=input.normalize("NFKC").trim().replace(/\s+/gu," ");
    const japanese=/[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}]/u;
    const english=/[a-z]{3}/i;
    const names=new Set([q]);
    const parts=q.split(/\s*[()|/·]\s*|(?<=[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}ー])\s+(?=[a-z])|(?<=[a-z])\s+(?=[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}])/iu);
    if(japanese.test(q)&&english.test(q)){
      for(const part of parts){
        if(part.length>=3&&!/\.{2,}$/.test(part)&&!/^(hotel|ホテル)$/i.test(part))names.add(part);
      }
    }
    // OCR often splits Japanese characters, includes a postal code or adds a brand suffix.
    const compact=q.replace(/(?<=[一-龥ぁ-んァ-ヶー]) +(?=[一-龥ぁ-んァ-ヶー])/gu,"")
      .replace(/^〒?\s*\d{3}[-ー−]?\d{4}\s*(?=[一-龥])/u,"").replace(/(?<=\d)[−ー–](?=\d)/gu,"-");
    if(compact.length>=3)names.add(compact);
    const base=q.split(/,\s+(?:a |an |by |tapestry |autograph |curio )|\s+by\s+(?:hilton|marriott|ihg|hyatt)\b/i)[0];
    if(base.length>=5&&english.test(base))names.add(base);
    const short=compact.match(/^.{2,}[温溫]泉((?:ホテル|旅館|民宿|ペンション|ロッジ).{2,}|[ぁ-んァ-ヶー一-龥]{4,})$/u);
    if(short)names.add(short[1]);
    const kana=compact.replace(/[ぁ-ゖ]/gu,c=>String.fromCharCode(c.charCodeAt(0)+96));
    if(kana!==compact&&!/\d/.test(kana))names.add(kana);
    return [...names].slice(0,3);
  }
  // Only exact normalized aliases resolve locally. The Niseko Village hotel,
  // its United shuttle stop and Hilton Niseko Village have distinct pins.
  const hotels=[
    // Map pin for 3-25 Moriokaekimaedori, https://www.hotelscombined.com/Hotel/Hotel_Route_Inn_Morioka_Ekimae.htm
    {pref:"岩手県",name:"ホテルルートイン盛岡駅前",address:"〒020-0034 岩手県盛岡市盛岡駅前通3番25号",
      pin:[39.70069,141.1385],url:"https://www.route-inn.co.jp/hotel_list/iwate/index_hotel_id_239/",
      aliases:["盛岡站前 Route-Inn","盛岡駅前 Route-Inn","盛岡駅前 ルートイン","ルートイン盛岡駅前",
        "Hotel Route-Inn Morioka Ekimae","Route Inn Morioka Ekimae","Route Inn Morioka Station",
        "岩手県盛岡市盛岡駅前通3番25号","岩手県盛岡市盛岡駅前通3-25","盛岡駅前通3番25号"]},
    {pref:"岩手県",name:"雫石南網張ありね温泉 ゆこたんの森",
      address:"〒020-0585 岩手県岩手郡雫石町長山猫沢3-6",
      pin:[39.794563,140.951055],url:"https://www.yu-kotan.jp/access/index.html",
      // On-device OCR can misread 雫石 as 堆石 on dark booking screenshots.
      aliases:["ゆこたんの森","堆石南網張ありね温泉ゆこたんの森","南網張ありね温泉 ゆこたんの森","Yukotan no Mori","Yukotan no Mori Shizukuishi",
        "岩手県岩手郡雫石町長山猫沢3-6","岩手県雫石町長山猫沢3-6","〒020-0585 岩手県雫石町長山猫沢3-6"]},
    {pref:"北海道",name:"Hotel KANRONOMORI",address:"ニセコ昆布温泉ホテル甘露の森 · 北海道虻田郡ニセコ町ニセコ415番地",
      pin:[42.846507,140.622952],url:"https://www.kanronomori.com/",
      aliases:["kanronomori","ホテル甘露の森","ニセコ昆布温泉ホテル甘露の森","甘露の森"]},
    {pref:"北海道",name:"The Green Leaf Niseko Village, Tapestry Collection by Hilton",
      address:"ザ・グリーンリーフ・ニセコビレッジ · 北海道虻田郡ニセコ町東山温泉 048-1592",
      pin:[42.8467177,140.6761153],url:"https://www.hilton.com/en/hotels/ctsglup-the-green-leaf-niseko-village/",
      aliases:["greenleaf","the green leaf","greenleaf niseko","the green leaf niseko","niseko green leaf",
        "green leaf niseko village","the green leaf niseko village","green leaf hotel niseko","green leaf hotel",
        "ザ・グリーンリーフ・ニセコビレッジ タペストリー・コレクション by ヒルトン",
        "グリーンリーフ","ザ・グリーンリーフ・ニセコビレッジ","グリーンリーフニセコビレッジ",
        "二世古綠葉酒店","二世谷綠葉酒店","二世古綠葉","二世谷綠葉","綠葉酒店"]}
  ];
  // Property candidates only. See tools/reviews/recovery02/HOTELS.csv.
  // OSM contributors (ODbL). Keep the Japanese name used by shuttleGuide.
  const properties=[
    // Building centroid and property pin from the hotel's route link, not entrances.
    ["北海道","サホロリゾートホテル","Sahoro Resort Hotel",[43.166868,142.813247],"https://www.openstreetmap.org/way/327569031",["十勝サホロリゾートホテル","Tokachi Sahoro Resort Hotel","佐幌度假村酒店"]],
    ["岩手県","リブマックスリゾート八幡平フォレスト","LiVEMAX Resort Hachimantai Forest",[39.8969006,140.9676586],"https://www.livemax-resort.com/iwate/hachimantai-forest/access/",["八幡平フォレスト","八幡平 Forest","LiVEMAX Hachimantai Forest","岩手県八幡平市松尾寄木第一地割590-5"]],
    ["岩手県","休暇村岩手網張温泉","Kyukamura Iwate Amihari Onsen",[39.8218231,140.9378797],"https://www.openstreetmap.org/way/737877688",["休暇村岩手網張溫泉","Kyukamura Amihari Onsen","休暇村網張温泉"]],
    ["北海道","ヒルトンニセコビレッジ","Hilton Niseko Village",[42.8465144,140.6847529],"https://www.openstreetmap.org/way/616199591",["Hilton Niseko","Niseko Hilton","二世古希爾頓酒店","二世谷希爾頓酒店"]],
    ["北海道","綾ニセコ","AYA Niseko",[42.857653,140.7028337],"https://www.openstreetmap.org/way/1092609217",[]],
    ["北海道","木ニセコ","Ki Niseko",[42.8632418,140.7012474],"https://www.openstreetmap.org/way/624244848",[]],
    ["北海道","雪ニセコ","Setsu Niseko",[42.8614308,140.7069788],"https://www.openstreetmap.org/way/942466150",[]],
    ["北海道","スカイニセコ","Skye Niseko",[42.863265,140.6981981],"https://www.openstreetmap.org/node/12672506712",[]],
    ["北海道","ザ・ヴェール・ニセコ","The Vale Niseko",[42.8580386,140.7034619],"https://www.openstreetmap.org/way/193442797",[]],
    ["北海道","MUWA NISEKO","MUWA NISEKO",[42.8633915,140.6997041],"https://www.openstreetmap.org/way/1262545519",["MUWA"]],
    ["北海道","チャトリウムニセコジャパン","Chatrium Niseko Japan",[42.8601607,140.705882],"https://www.chatrium.com/chatriumniseko/facilities",[]],
    ["北海道","ヒノデヒルズ・ニセコビレッジ","Hinode Hills Niseko Village, Curio Collection by Hilton",[42.8445251,140.6756747],"https://www.openstreetmap.org/way/1106776580",["Hinode Hills Niseko Village","Hinode Hills"]],
    ["北海道","ニセコ昆布温泉 鶴雅別荘 杢の抄","Niseko Konbu Onsen Tsuruga Besso Moku no Sho",[42.8394239,140.6223305],"https://www.mokunosho.com/access/",["Mokunosho","杢の抄"]],
    ["北海道","ニセコモイワロッジ","Niseko Moiwa Lodge",[42.8481922,140.6273611],"https://www.openstreetmap.org/way/194602151",["Moiwa Lodge"]],
    ["北海道","ラビスタ富良野ヒルズ","La Vista Furano Hills",[43.3490504,142.3894479],"https://dormy-hotels.com/dormyinn/hotels/furano/access/",[]],
    ["北海道","フェニックス富良野","Fenix Furano",[43.3437531,142.3608239],"https://www.openstreetmap.org/way/1550180184",[]],
    ["北海道","ノゾホテル","Nozo Hotel",[43.3427835,142.3618269],"https://nozohotel.com/access/",["Nozo Hotel Furano"]],
    ["北海道","ホテルムニン富良野","Hotel Munin Furano",[43.3426865,142.364441],"https://www.hotelmunin.com/access/",[]],
    ["北海道","ホテルエーデルヴェルメ","Furano Resort Hotel Edel Warme",[43.3428083,142.3653499],"https://www.openstreetmap.org/way/530026442",[]],
    ["北海道","JRタワーホテル日航札幌","JR Tower Hotel Nikko Sapporo",[43.0682182,141.3523816],"https://www.openstreetmap.org/way/1107957976",["JR Tower Nikko Sapporo","JR Tower Hotel Nikko"]],
    ["北海道","京王プラザホテル札幌","Keio Plaza Hotel Sapporo",[43.0664894,141.3454413],"https://www.keioplaza-sapporo.co.jp/location/",[]],
    ["北海道","札幌グランドホテル","Sapporo Grand Hotel",[43.062813,141.35088],"https://grand1934.com/faq/",[]],
    ["北海道","定山渓ビューホテル","Jozankei View Hotel",[42.9693589,141.167419],"https://www.jozankeiview.com/access/",["定山溪景觀酒店"]],
    ["岩手県","ANAホリデイ・インリゾート安比高原 ヒルズ","ANA Holiday Inn Resort Appi Kogen Hills",[39.9972132,140.9739869],"https://www.appi.co.jp/access-winter/",["Appi Hills","Holiday Inn Appi Kogen Hills"]],
    ["岩手県","八幡平ライジングサンホテル","Hachimantai Rising Sun Hotel",[39.901937,140.9743366],"https://www.rising-sun-hotel.com/access/",[]],
    ["岩手県","ホテル紫苑","Hotel Shion",[39.6786397,141.0255754],"https://www.hotel-shion.com/access/",["Hotel Shion Tsunagi","盛岡つなぎ温泉ホテル紫苑"]],
    ["岩手県","湯守 ホテル大観","Hotel Taikan (Morioka Tsunagi Onsen)",[39.676182,141.022663],"https://www.itoenhotel.com/taikan/access/",["Hotel Taikan","ホテル大観"]],
    ["岩手県","ホテルメトロポリタン盛岡","Hotel Metropolitan Morioka",[39.7027715,141.1357542],"https://morioka.metropolitan.jp/access/",[]],
    ["岩手県","リッチモンドホテル盛岡駅前","Richmond Hotel Morioka Ekimae",[39.7022911,141.1371534],"https://richmondhotel.jp/morioka/access/",[]],
    ["岩手県","天然温泉 さんさの湯 ドーミーイン盛岡","Dormy Inn Morioka (Natural Hot Spring Sansa no Yu)",[39.7053217,141.1445866],"https://dormy-hotels.com/dormyinn/hotels/morioka/access/",["Dormy Inn Morioka"]],
    ["岩手県","コンフォートホテル北上","Comfort Hotel Kitakami",[39.2813407,141.1231401],"https://www.choice-hotels.jp/hotel/kitakami/access/",[]],
    ["岩手県","ANAホリデイ・イン岩手北上","ANA Holiday Inn Iwate Kitakami",[39.2774035,141.1228117],"https://www.openstreetmap.org/way/399449480",["ANAホリデイ・イン岩手北上（旧：ホテルシティプラザ北上）","ANA Holiday Inn Iwate Kitakami (formerly Hotel City Plaza Kitakami)","ホテルシティプラザ北上","Hotel City Plaza Kitakami"]],
    ["秋田県","田沢湖ローズパークホテル","Tazawako Rose Park Hotel",[39.7129166,140.6347584],"https://tazawako-hotel.jp/access/",[]],
    ["秋田県","亀の井ホテル 田沢湖","Kamenoi Hotel Tazawako",[39.7820829,140.7656393],"https://kamenoi-hotels.com/tazawako/access/",["亀の井ホテル 田沢湖（旧 プラザホテル山麓荘）","KAMENOI HOTEL TAZAWAKO (formerly Plaza Hotel Sanrokuso)","プラザホテル山麓荘","Plaza Hotel Sanrokuso"]],
    ["秋田県","乳頭温泉郷 鶴の湯温泉","Nyuto Onsenkyo Tsurunoyu Onsen",[39.805206,140.7798727],"https://www.openstreetmap.org/way/457381823",["鶴の湯温泉"]],
    ["秋田県","乳頭温泉郷 妙乃湯","Nyuto Onsenkyo Taenoyu",[39.8034553,140.7975158],"https://taenoyu.com/access/",["妙乃湯","Taenoyu"]],
    ["山形県","蔵王四季のホテル","Zao Shiki no Hotel",[38.1604772,140.3923484],"https://www.zao-shikinohotel.jp/access/",[]],
    ["山形県","名湯リゾート ルーセントタカミヤ","Hotel Lucent Takamiya",[38.1649644,140.3942517],"https://www.meito-lucent.com/access/",[]],
    ["山形県","和歌（うた）の宿 わかまつや","Wakamatsuya",[38.1671156,140.3965503],"https://www.wakamatuya.co.jp/access/",[]],
    ["山形県","深山荘 高見屋","Miyamaso Takamiya",[38.1688808,140.3977633],"https://www.miyamaso-takamiya.com/access/",[]],
    ["福島県","猪苗代観光ホテル","Inawashiro Kanko Hotel",[37.5731322,140.0901895],"https://inakan.jp/access/",[]],
    ["長野県","THE ALPS HOTEL HAKUBA","Hakuba Alps Hotel",[36.7643634,137.8767082],"https://www.openstreetmap.org/way/673847158",["THE ALPS HOTEL HAKUBA（旧・白馬アルプスホテル）","白馬アルプスホテル"]],
    ["長野県","白馬サンバレーホテル","Hakuba Sun Valley Hotel",[36.6689613,137.8392798],"https://www.hakuba-sunvalleyhotel.jp/",[]],
    ["長野県","ホテルオークフォレスト","Hotel Oak Forest Hakuba",[36.691167,137.833637],"https://www.oak-forest.jp/",[]],
    ["長野県","マリレンホテル","Marillen Hotel Hakuba",[36.7000938,137.8392069],"https://www.openstreetmap.org/way/771616923",[]],
    ["長野県","白馬八方温泉 ホテル五龍館","Hotel Goryukan Hakuba",[36.6986839,137.8430338],"https://goryukan.jp/access/",["ホテル五龍館","Hotel Goryukan"]],
    ["長野県","志賀パレスホテル","Shiga Palace Hotel",[36.6854116,138.4967925],"https://shigapalace.co.jp/access/",[]],
    ["長野県","ホテル一乃瀬","Hotel Ichinose",[36.7360143,138.513204],"https://www.shigakogen.jp/ichinose/access/",[]],
    ["長野県","野沢ビューホテル嶋田屋","View Hotel Shimataya",[36.9247954,138.4455864],"https://www.openstreetmap.org/node/9963863260",[]],
    ["長野県","旅館さかや","Ryokan SAKAYA",[36.9230806,138.4485944],"https://www.ryokan-sakaya.co.jp/access.html",[]],
    ["長野県","アドレス野沢","Address Nozawa",[36.922615,138.447486],"https://nozawahospitality.com/accommodations/address-nozawa",[]],
    ["長野県","ハウスサンアントン","Haus St.Anton Hotel & Jam Factory",[36.9227816,138.4476337],"https://st-anton.jp/en/location/",[]],
    ["新潟県","ライムリゾート妙高","LIME RESORT MYOKO",[36.8640298,138.1772816],"https://www.openstreetmap.org/way/802370357",[]],
    ["新潟県","赤倉温泉 ホテル太閤","Hotel Taiko",[36.893852,138.179507],"https://h-taiko.net/access.html",["Hotel Taiko Akakura","ホテル太閤"]],
    ["新潟県","赤倉わく井ホテル","Akakura Wakui Hotel",[36.895301,138.1759461],"https://www.openstreetmap.org/way/1113243985",[]],
    ["長野県","アクティブライフ斑尾","Active Life Madarao",[36.8532043,138.2928607],"https://www.openstreetmap.org/way/998086950",[]],
    ["長野県","黒姫高原ホテル","Kurohime Kogen Hotel",[36.8268815,138.165999],"https://www.openstreetmap.org/way/666564160",["黒姫ライジングサンホテル"]],
    ["新潟県","越後湯沢温泉 ホテル双葉","Hotel Futaba Yuzawa",[36.9375385,138.804162],"https://www.openstreetmap.org/way/1301335832",[]],
    ["新潟県","越後湯澤 HATAGO井仙","Echigo Yuzawa HATAGO Isen",[36.9355924,138.8082212],"https://hatago-isen.jp/access/",[]],
    ["新潟県","湯沢グランドホテル","Yuzawa Grand Hotel",[36.9354704,138.8074408],"https://yuzawagrandhotel.jp/access/",[]],
    ["新潟県","リブマックスリゾート越後湯沢","LiVEMAX Resort Echigo Yuzawa",[36.9377248,138.8054199],"https://www.livemax-resort.com/niigata/echigoyuzawa/access/",["湯沢ニューオータニ","Yuzawa New Otani"]],
    ["新潟県","松泉閣 花月","Shosenkaku Kagetsu",[36.9374948,138.8070777],"https://www.shousenkaku-kagetsu.com/access/",[]],
    ["新潟県","かぐらホワイトホースイン","Kagura White Horse Inn",[36.891713,138.775628],"https://www.whitehorse-inn.com/access/",[]],
    ["新潟県","ロッヂ丘","Lodge Oka Naeba",[36.7861453,138.7869214],"https://naebaoka.sakura.ne.jp/",[]],
    ["群馬県","宝川温泉 汪泉閣","Takaragawa Onsen Osenkaku",[36.8479785,139.0467912],"https://www.takaragawa.com/access/",[]],
    ["長野県","軽井沢マリオットホテル","Karuizawa Marriott Hotel",[36.3397162,138.5777664],"https://www.karuizawa-marriott.com/",["Karuizawa Marriott"]],
    ["長野県","星のや軽井沢","HOSHINOYA Karuizawa",[36.3582555,138.5909134],"https://hoshinoresorts.com/en/hotels/hoshinoyakaruizawa/access/",[]],
    ["長野県","ホテルインディゴ軽井沢","Hotel Indigo Karuizawa",[36.3242777,138.6278451],"https://karuizawa.hotelindigo.com/access/",[]],
    ["岩手県","愛真館","Aishinkan",[39.6729578,141.0219439],"https://www.aishinkan.co.jp/access/",[]],
    // Official booking destination, not a verified door.
    // https://www.appi.co.jp/wp-content/themes/appi-2025-revmap/asset-revamp/js/reservation.js
    ["岩手県","ANAクラウンプラザリゾート安比高原","ANA Crowne Plaza Resort Appi Kogen",[40.002261,140.9681863],"https://www.openstreetmap.org/way/261303587",["Hotel Appi Grand","安比グランドホテル","岩手県八幡平市安比高原117-17"]],
    ["岩手県","ANAホリデイ・インリゾート安比高原 温泉","ANA Holiday Inn Resort Appi Kogen Onsen",[40.000948,140.974503],"https://www.openstreetmap.org/node/5426230742",["安比高原温泉ホテル"]],
    // Official street address, OSM property location only (not an entrance).
    ["東京都","西鉄イン日本橋","Nishitetsu Inn Nihonbashi",[35.6854266,139.7795677],"https://inn-nihombashi.nnr-h.com/access",["Nishitetsu Inn Nihombashi","西鐵Inn日本橋"],"東京都中央区日本橋小舟町15-18"],
    ["岩手県","ホテルメトロポリタン盛岡 ニューウイング","Hotel Metropolitan Morioka New Wing",[39.704418,141.136852],"https://morioka.metropolitan.jp/access/",[]]
  ];
  for(const [pref,name,en,pin,url,other,address] of properties)
    hotels.push({pref,name,address:address||pref+" · "+en,pin,url,aliases:[en,...other],property:true});
  const normalize=s=>s.normalize("NFKC").toLowerCase().replace(/[ァ-ヶ]/gu,c=>String.fromCharCode(c.charCodeAt(0)-96)).replace(/(?<=\d)[−ー–](?=\d)/gu,"-").replace(/[\s・,·]+|(?<!\d)-|-(?!\d)/gu,"").replace("溫泉","温泉");
  const aliases=new Map(hotels.flatMap(h=>[h.name,...(h.property?[]:[h.address]),...h.aliases].map(n=>[normalize(n),h])));
  function savedMatches(q,stays){
    const key=normalize(q);
    const found=new Map();
    for(const s of stays){
      if(!key||!confirmed(s)||typeof s.name!=="string"||!s.name.trim())continue;
      const address=typeof s.address==="string"?s.address:"";
      if(![s.name,address].some(value=>normalize(value)===key))continue;
      found.set(s.pin.join(","),{name:s.name,address,pin:[...s.pin],source:"saved",hotel:true,...(validDoor(s.pin,s.walkPin)?{walkPin:[...s.walkPin]}:{})});
    }
    return [...found.values()];
  }
  // These are search hints only. Do not treat an abbreviated branch name
  // as an exact address, or imply that the property pin is an entrance.
  const shortNames=new Map([
    ["Route Inn Morioka","Hotel Route-Inn Morioka Ekimae"],
    ["盛岡站前路線酒店","Hotel Route-Inn Morioka Ekimae"],
    ["Yukotan","Yukotan no Mori"],["悠森溫泉酒店","Yukotan no Mori"],
    ["八幡平森林度假酒店","LiVEMAX Resort Hachimantai Forest"],
    ["Sahoro Hotel","Sahoro Resort Hotel"],
    ["安比高原皇冠假日酒店","ANA Crowne Plaza Resort Appi Kogen"]
  ].map(([q,name])=>[normalize(q),aliases.get(normalize(name))]));
  const appiBrand=["ANA Holiday Inn Resort Appi Kogen","Holiday Inn Resort Appi Kogen","ANAホリデイ・インリゾート安比高原","安比高原假日度假酒店"].map(normalize);
  const branches=hotels.filter(h=>h.name.startsWith("ANAホリデイ・インリゾート安比高原 "));
  // Hotel websites publish some shared locality addresses without a street number.
  // https://sahoro-resort.com/hotel · https://www.appi.co.jp/contact-info/
  // https://www.hilton.com/en/hotels/ctsnvhi-hilton-niseko-village/hotel-location/
  const localities=new Map([
    ["北海道上川郡新得町狩勝高原",[aliases.get("sahororesorthotel")]],
    ["北海道虻田郡ニセコ町東山温泉",[aliases.get("greenleaf"),aliases.get("hiltonnisekovillage")]],
    ["岩手県八幡平市安比高原",[aliases.get("hotelappigrand"),...branches]],
    ["岩手県八幡平市安比高原605-227",branches]
  ].map(([address,options])=>[normalize(address),options]));
  function nearName(a,b){
    // One edit in a long romanized name. Never approximate a room number,
    // a Japanese address or a truncated OCR snippet.
    if(a.length<9||!(/^[a-z]+$/.test(a)&&/^[a-z]+$/.test(b))||Math.abs(a.length-b.length)>1)return false;
    let i=0;
    while(i<a.length&&a[i]===b[i])i++;
    return a.slice(i+Number(a.length>=b.length))===b.slice(i+Number(b.length>=a.length));
  }
  function suggestions(key){
    if(shortNames.has(key))return [shortNames.get(key)];
    if(appiBrand.some(name=>nearName(key,name)))return branches;
    const matches=new Set();
    for(const [alias,hotel] of aliases)if(nearName(key,alias))matches.add(hotel);
    return [...matches];
  }
  async function findPlaces(q,areas,byName,signal,fetcher=fetch,stays=[]){
    const queries=byName?nameVariants(q):[q];
    if(byName){
      const key=normalize(q);
      const result=(hotel,approximate=false)=>({
        name:hotel.name,address:hotel.address,pin:[...hotel.pin],local:areas.has(hotel.pref),
        hotel:true,source:hotel.property?"property":"official",...(approximate?{approximate:true}:{})
      });
      if(appiBrand.includes(key))return branches.map(h=>result(h));
      const saved=savedMatches(q,stays);
      if(saved.length)return saved;
      const hotel=queries.map(part=>aliases.get(normalize(part))).find(Boolean);
      if(hotel)return [result(hotel)];
      const locality=queries.map(part=>localities.get(normalize(part))).find(Boolean);
      if(locality)return locality.map(h=>({...result(h,true),locality:true}));
      const options=suggestions(key);
      if(options.length)return options.map(h=>result(h,true));
    }
    const found=new Map(), keys=new Set(queries.map(normalize));
    const rank=item=>Number(keys.has(normalize(item.name)))*4+Number(item.local)*2+Number(item.hotel);
    for(const query of queries){
      try{
        const response=await fetcher(searchUrl(query),{signal,referrerPolicy:"no-referrer"});
        if(!response.ok)throw new Error("Search unavailable");
        for(const item of results(await response.json(),areas)){
          const key=item.pin.join(",");
          if(!found.has(key)||rank(item)>rank(found.get(key)))found.set(key,item);
        }
      }catch(error){
        if(!found.size||signal?.aborted)throw error;
        break;
      }
      if([...found.values()].some(item=>item.hotel&&keys.has(normalize(item.name))))break;
    }
    return [...found.values()].sort((a,b)=>rank(b)-rank(a)).slice(0,10);
  }

  // Keep map links (including malformed share text) out of the geocoder.
  function classify(raw){
    const q=raw.normalize("NFKC").trim();
    const coords=q.match(/^([+-]?\d+(?:\.\d+)?)(?:\s*,\s*|\s+)([+-]?\d+(?:\.\d+)?)$/);
    if(coords)return {kind:"coords",point:coords.slice(1).map(Number)};
    const linkLike=/(?:\/\/|\b(?:https?|geo|mailto|tel|javascript|data):|[?#=]|\S+@\S+|[-+]?\d+\.\d+\s*,\s*[-+]?\d+)/i;
    const host=/\b(?:[a-z0-9-]+\.)+(?:[a-z]{2,}(?=[:/]|$)|com|org|net|jp|gl|app|hotel|travel)\b/i;
    if(linkLike.test(q)||host.test(q))return {kind:"link"};
    return {kind:q.length>0 && q.length<=240?"text":"invalid"};
  }

  function linkHtml(){
    return `<div id="stay-link-box">
      <label for="stay-link">${wording("搜尋住宿","Find lodging","宿泊先を検索")}</label>
      <div><input id="stay-link" type="search" enterkeyhint="search" autocomplete="off" autocapitalize="off" spellcheck="false"
        placeholder="${wording("名稱、地址或連結","Name or address","名称・住所・リンク")}">
        <button id="read-link" class="icon-btn" type="button">${wording("搜尋","Search","検索")}</button></div>
      <small>${wording("可貼上 Google Maps 分享連結或座標。","You can paste a Google Maps link or coordinates.","Google マップの共有リンクや座標も貼り付けられます。")}</small>
      <div id="link-status" role="status"></div>
    </div>`;
  }

  function html(){
    return `<section id="location-box">
      <p id="find-message" role="status"></p><div id="find-results"></div>
      <a id="find-maps" target="_blank" rel="noopener noreferrer" hidden>${wording("在 Google Maps 搜尋並複製地點連結","Find in Google Maps and copy the place link","Google マップで検索して共有リンクをコピー")} ↗</a>
      <a id="stay-official" hidden target="_blank" rel="noopener noreferrer">${wording("酒店官網","Hotel website","ホテル公式サイト")} ↗</a>
      <small id="find-credit" hidden>Photon · <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener noreferrer">© OpenStreetMap contributors</a></small>
      <div id="pin-review" hidden>
        <strong id="pin-name"></strong><small id="pin-address"></small>
        <div id="pin-distance"></div>
        <a id="pin-preview" target="_blank" rel="noopener noreferrer">${wording("用 Google Maps 核對位置","Check in Google Maps","Google マップで確認")} ↗</a>
        <button type="button" class="icon-btn" id="clear-pin">${wording("移除","Clear","削除")}</button>
        <button type="button" class="plan-submit" id="confirm-pin">${wording("我已核對住宿位置","I checked the location","位置を確認しました")}</button>
      </div>
      <details id="stay-pin"><summary>${wording("核對地圖位置","Review map","地図で位置を確認")}</summary>
        <small id="stay-map-help">${wording("移動地圖，再點選出入口或停車場。不必填寫名稱。","Move the map, then tap an entrance or parking area. No name needed.","地図を動かして入口や駐車場をタップ。名称は不要です。")}</small>
        <div id="stay-map"></div>
        <div id="door-edit" hidden>
          <small id="door-tip" role="status"></small>
          <button type="button" class="plan-submit" id="door-use">${wording("確認步行入口","Use walking entrance","徒歩入口を確定")}</button>
          <button type="button" class="icon-btn" id="door-cancel">${wording("取消","Cancel","キャンセル")}</button>
        </div>
      </details>
      <div id="door-box" hidden>
        <small id="door-status"></small>
        <a id="door-source" target="_blank" rel="noopener noreferrer"></a>
        <button type="button" class="icon-btn" id="door-mark">${wording("標記步行入口","Pin walking entrance","徒歩入口を指定")}</button>
        <button type="button" class="icon-btn" id="door-reset">${wording("還原","Reset","元に戻す")}</button>
      </div>
      <div id="pin-status" role="status"></div>
      <div id="stay-preview"></div>
    </section>
    <details class="stay-more"><summary>${wording("搜尋及私隱說明","Search and privacy","検索とプライバシー")}</summary>
      <small>${wording("截圖只在本機辨認。搜尋文字可能傳送至 Photon。Google Maps 短碼或地點編號會經本站服務向 Google 查詢。住宿只儲存在此瀏覽器，開啟導航時會將起點和終點交給 Google Maps。",
      "Screenshots stay on device. Text searches may use Photon. Maps codes or place IDs go to Google via our service. Stays are saved in this browser. Directions share endpoints with Google Maps.",
      "画像は端末内で認識します。検索語は Photon、地図の短縮コードや地点 ID は当サービス経由で Google に送信される場合があります。宿泊先はブラウザに保存し、経路を開くと出発地と目的地を Google マップに送信します。")}</small>
    </details>`;
  }

  function setup(dialog,day,journey,stay,mark,preview){
    const el=id=>dialog.querySelector("#"+id);
    const field=key=>el("stay-"+key);
    const message=el("find-message");
    const visits=personal.trips.filter(v=>v.date===day);
    const local=state.allResorts.filter(r=>visits.some(v=>v.resort===r.id) || (journey&&tripAreas.includes(journey.areas,r)));
    const areas=new Set(local.map(r=>r.pref_ja));
    const center=local.find(r=>r.id===visits[0]?.resort)||local[0];
    let pin=valid(stay?.pin)?stay.pin:null, checked=confirmed(stay), match=stay?.match||"";
    let map, marker, request, source=stay?.source||"";
    let walkPin=validDoor(pin,stay?.walkPin)?stay.walkPin:null;
    let editingDoor=false, draftDoor=null, doorMarker;
    function showDoor(){
      const known=entranceFor(pin);
      const point=editingDoor?draftDoor:walkPin;
      el("door-box").hidden=!checked||editingDoor;
      el("door-edit").hidden=!editingDoor;
      el("stay-map-help").hidden=editingDoor;
      field("save").disabled=editingDoor;
      el("door-use").disabled=!point;
      el("door-reset").hidden=!walkPin;
      el("door-status").textContent=walkPin?
        wording("自訂步行入口","Your walking entrance","指定した徒歩入口")+" · "+walkPin.map(v=>v.toFixed(6)).join(", "):
        known?.main?wording("步行使用酒店正門","Walk via mapped main entrance","正面玄関を使用"):
        wording("步行使用住宿標記，未核實正門。","Walking uses the lodging pin. Main entrance unverified.","宿の位置を使用。正面玄関は未確認です。");
      const sourceLink=el("door-source");
      sourceLink.hidden=!known;
      if(known){
        sourceLink.href="https://www.openstreetmap.org/node/"+known.node;
        sourceLink.textContent=(known.main?wording("正門","Main entrance","正面玄関"):wording("候選入口，請核對","Possible entrance, check first","入口候補・要確認"))+" · © OpenStreetMap ↗";
      }
      doorMarker?.remove();
      if(!editingDoor)return;
      const candidate=known&&!known.main&&point===known.point;
      el("door-tip").textContent=(candidate?wording("候選入口，未確認為正門。","Candidate only. Check the door.","正面玄関か要確認。"):"")+
        wording("點選紫色住宿標記 250 米內的步行入口，只用於步行及選站。","Tap within 250 m of the purple lodging pin. Used only for walking and stop selection.","紫の宿ピンから250m以内の入口をタップ。徒歩・停留所選択専用です。")+
        (point?" · "+point.map(v=>v.toFixed(6)).join(", "):"");
      if(map && point)doorMarker=L.circleMarker(point,{radius:7,color:"#fff",weight:2,fillColor:"#007c64",fillOpacity:1,interactive:false}).addTo(map);
    }
    el("door-mark").onclick=()=>{
      if(!checked)return;
      cancelSearch();
      editingDoor=true;
      draftDoor=walkPin||entranceFor(pin)?.point||null;
      field("pin").open=true;
      if(map)map.setView(draftDoor||pin,18);
      showDoor();
      field("pin").scrollIntoView({block:"center"});
    };
    function finishDoor(){
      editingDoor=false;draftDoor=null;field("pin").open=false;show();
    }
    el("door-use").onclick=()=>{
      if(!editingDoor||!validDoor(pin,draftDoor))return;
      walkPin=[...draftDoor];finishDoor();
    };
    el("door-cancel").onclick=finishDoor;
    el("door-reset").onclick=()=>{walkPin=null;show();};
    const link=field("link"),linkStatus=el("link-status");
    let address=stay?.address||"";
    link.value=stay?.name||address;
    const label=()=>displayName(pin||classify(link.value).kind==="text"?link.value:"",address,pin,wording("我的住宿","My stay","宿泊先"));
    const coords=()=>pin?.map(v=>v.toFixed(6)).join(", ")||"";
    const searching=busy=>{el("read-link").disabled=busy;};
    function officialLink(point){
      const hotel=hotels.find(h=>point && h.pin[0]===point[0] && h.pin[1]===point[1]);
      const anchor=el("stay-official");
      anchor.hidden=!hotel;
      if(hotel){
        anchor.href=hotel.url;
        anchor.textContent=(hotel.url.startsWith("https://www.openstreetmap.org/") ?
          "© OpenStreetMap contributors" : wording("酒店官網","Hotel website","ホテル公式サイト"))+" ↗";
      }
      else anchor.removeAttribute("href");
    }
    function cancelSearch(){
      request?.abort();
      request=null;
      searching(false);
      message.textContent="";
      linkStatus.textContent="";
      el("find-results").replaceChildren();
      el("find-maps").hidden=true;
      el("find-credit").hidden=!match||source==="google"||source==="saved"||source==="official"||source==="property";
      officialLink(["official","property"].includes(source)?pin:null);
    }
    function show(){
      const title=label();
      showDoor();
      el("pin-status").hidden=!pin&&!link.value.trim();
      el("pin-review").hidden=!pin;
      el("pin-status").dataset.ready=String(checked);
      el("pin-status").textContent=checked?
        wording("✓ 已確認住宿位置。出發前請核對路線。","✓ Location confirmed. Check your route before departure.","✓ 位置確認済み。出発前に経路をご確認ください。"):
        wording("位置未確認。暫存後仍需確認位置，先可以查看附近雪場及導航。","⚠ Location unconfirmed. Draft only, directions unavailable.","⚠ 位置未確認。下書きのみで経路は使えません。");
      field("save").textContent=checked?(stay?t("saveChanges"):wording("新增住宿","Add stay","宿泊先を追加")):
        wording("暫存未確認住宿","Save as draft","下書き保存");
      el("confirm-pin").hidden=checked;
      field("save").classList.toggle("draft-save",!checked);
      field("save").setAttribute("aria-describedby","pin-status");
      field("preview").innerHTML=checked?preview({
        start:field("start").value,end:field("end").value,name:title,pin,walkPin,confirmed:true
      }):"";
      marker?.remove();
      if(pin){
        el("pin-name").textContent=match||title;
        el("pin-address").textContent=(source==="google"?"Google Maps · ":"")+coords();
        const far=local.length && local.every(r=>Math.hypot((r.lat-pin[0])*111,(r.lon-pin[1])*111*Math.cos(pin[0]*Math.PI/180))>80);
        el("pin-distance").textContent=far?wording("⚠ 距離行程區內雪場超過約 80 公里，請核對地區。","⚠ Over 80 km from planned ski areas. Check the region.","⚠ 予定エリアのスキー場から約80 km以上離れています。地域を確認してください。"):"";
        el("pin-preview").href="https://www.google.com/maps/search/?"+new URLSearchParams({api:"1",query:pin.join(",")});
        if(map)marker=mark(map,{pin,name:title});
      }
    }
    function pick(point,description="",provider="",savedDoor=null){
      if(point&&!valid(point)){
        message.textContent=wording("請輸入日本境內的緯度、經度。","Enter latitude and longitude in Japan.","日本国内の緯度・経度を入力してください。");
        return;
      }

      editingDoor=false;draftDoor=null;walkPin=validDoor(point,savedDoor)?savedDoor:null;
      match=description;pin=point;checked=false;source=provider;
      cancelSearch();
      if(pin){
        field("error").textContent="";
        if(classify(link.value).kind!=="text")link.value=displayName("",address,pin,wording("我的住宿","My stay","宿泊先"));
        field("pin").open=true;
        if(map)map.setView(pin,Math.max(16,map.getZoom()));
      }
      show();
    }
    function invalidate(){
      address="";
      field("error").textContent="";
      field("pin").open=false;
      pick(null);
    }
    link.oninput=invalidate;
    link.onpaste=event=>{
      const text=event.clipboardData?.getData("text/plain");
      if (!text || !/[\r\n]/.test(text)) return;
      event.preventDefault();
      link.value=text.replace(/[\r\n]+/g," ");
      invalidate();
    };
    field("start").onchange=field("end").onchange=show;
    el("clear-pin").onclick=()=>{link.value="";invalidate();link.focus();};
    const clearScan=placeScan.setup(dialog,(row,booking)=>{
      if(booking){
        for(const [key,value] of Object.entries(booking))field(key).value=value;
        if(booking.checkInTime)field("times").open=true;
        field("verify").hidden=false;
      }
      if(!row){field("start").scrollIntoView({block:"center"});return;}
      link.value=row;
      invalidate();
      link.scrollIntoView({block:"center"});
      link.focus();
    });
    el("pin-open").onclick=()=>{
      clearScan();
      cancelSearch();
      field("pin").open=true;
      field("pin").scrollIntoView({block:"start"});
    };
    el("confirm-pin").onclick=()=>{
      if(!valid(pin))return;
      checked=true;
      field("pin").open=false;
      show();
    };
    const picker=field("pin");
    picker.ontoggle=async()=>{
      if(!picker.open&&editingDoor)finishDoor();
      if(!field("pin")?.open||!dialog.open)return;
      if(map){map.invalidateSize();return;}
      try {
        await ensureLeaflet();
      } catch {
        if(!picker.isConnected||!picker.open||!dialog.open)return;
        field("map").textContent=wording("地圖載入失敗，可貼上座標並用 Google Maps 核對。","Map unavailable. Paste coordinates and check in Google Maps.","地図を表示できません。座標を入力し Google マップで確認してください。");
        return;
      }
      if(!picker.isConnected||!picker.open||!dialog.open||map)return;
      field("map").replaceChildren();
      map=L.map(field("map"),{maxZoom:20}).setView(draftDoor || pin || (center?[center.lat,center.lon]:[37.5,138.5]),editingDoor?18:pin?16:center?10:5);
      const topo=L.tileLayer("https://server.arcgisonline.com/ArcGIS/rest/services/World_Topo_Map/MapServer/tile/{z}/{y}/{x}",{attribution:"Tiles &copy; Esri",maxNativeZoom:18,maxZoom:20}).addTo(map);
      const aerial=L.tileLayer("https://cyberjapandata.gsi.go.jp/xyz/seamlessphoto/{z}/{x}/{y}.jpg",{
        attribution:'<a href="https://maps.gsi.go.jp/development/ichiran.html">国土地理院</a>',maxNativeZoom:18,maxZoom:20});
      L.control.layers({[wording("地圖","Map","地図")]:topo,[wording("航空相片","Aerial","航空写真")]:aerial}).addTo(map);
      map.on("click",e=>{
        const point=[e.latlng.lat,e.latlng.lng];
        if(!editingDoor)return pick(point);
        draftDoor=validDoor(pin,point)?point:null;
        showDoor();
        if(!draftDoor)el("door-tip").textContent=wording("距離過遠，請在住宿 250 米內選擇。","Too far. Choose within 250 m.","宿から250m以内を選んでください。");
      });
      show();
    };
    async function search(q){
      clearScan();
      pick(null);
      const controller=request=new AbortController();
      const timer=setTimeout(()=>controller.abort(),10000);
      searching(true);
      message.textContent=wording("搜尋中…","Searching…","検索中…");
      try{
        const items=await findPlaces(q,areas,true,controller.signal,fetch,personal.stays||[]);
        if(request!==controller)return;
        const official=["official","property"].includes(items[0]?.source);
        const saved=items[0]?.source==="saved";
        el("find-credit").hidden=official||saved;
        officialLink(official&&items.length===1?items[0].pin:null);
        message.textContent=saved?wording("來自已確認住宿，請再次核對位置。","Saved stay. Check the location again.","保存済みの宿泊先です。位置をご確認ください。"):items.length?
          (areas.size&&!items.some(item=>item.local)?
          wording("未找到符合行程地區的結果，請核對縣市再選擇。","No confirmed match in your trip area. Check the prefecture.","旅行先の地域に一致する結果がありません。都道府県を確認してください。"):
          wording("請核對地點和地址，再選擇位置。","Check the place and address before choosing.","場所と住所を照合して選んでください。")):
          wording("找不到相符位置。請核對拼寫、改用日文地址或手動標記。","No match. Check the spelling, try a Japanese address or pin the entrance.","該当なし。表記や住所を確認するか、地図で指定してください。");
        if(items[0]?.locality){
          message.textContent=wording("這個地址只可確認地區，請選擇酒店或分館並核對位置。","Address covers an area. Check the property or branch before choosing.","地域の住所です。施設・棟と位置をご確認ください。");
        }else if(items.some(item=>item.approximate)){
          message.textContent=wording("名稱未完全吻合，請核對酒店、分館及地址。","Similar name. Check the hotel, branch and address.","類似の名称です。施設名・棟・住所をご確認ください。")+
            (areas.size&&!items.some(item=>item.local)?wording("候選地點不在行程地區。"," Outside your trip area.","旅行先の地域外です。"):"");
        }
        for(const item of items){
          const btn=document.createElement("button");
          btn.type="button";
          btn.textContent=item.name;
          const small=document.createElement("small");
          small.textContent=(item.local?"★ ":"")+item.address+(item.source==="property"?
            wording(" · 酒店位置，請核對入口"," · Property pin, check entrance"," · 施設位置。入口を確認"):"");
          btn.append(small);
          btn.onclick=()=>{
            link.value=item.name.slice(0,120);
            address=item.address.slice(0,240);
            pick(item.pin,[item.name,item.address].filter(Boolean).join(" · "),item.source,item.walkPin);
            el("pin-review").scrollIntoView({block:"nearest"});
          };
          el("find-results").append(btn);
        }
      }catch{
        if(request===controller)message.textContent=wording("搜尋服務暫時無法使用。請重試或手動標記。","Search unavailable. Retry or pin manually.","検索できません。再試行または地図で指定してください。");
      }finally{
        clearTimeout(timer);
        if(request===controller){
          const maps=el("find-maps");
          maps.href="https://www.google.com/maps/search/?"+new URLSearchParams({api:"1",query:q});
          maps.hidden=false;
          message.scrollIntoView({block:"center"});
          request=null;searching(false);
        }
      }
    }
    async function readLink(){
      const input=link.value.trim();
      if(!input){link.focus();return;}
      const {kind,point}=classify(input);
      if(kind==="text")return search(input);
      clearScan();
      pick(null);
      if(kind==="coords"){
        pick(point);
        if(pin)el("pin-review").scrollIntoView({block:"nearest"});
        return;
      }
      if(kind==="invalid"){
        linkStatus.textContent=wording("請縮短搜尋文字。","Please shorten your search.","検索語を短くしてください。");
        return;
      }
      const controller=request=new AbortController();
      const timer=setTimeout(()=>controller.abort(),10000);
      searching(true);
      linkStatus.textContent=wording("正在讀取位置…","Locating…","位置を取得中…");
      const fallback=wording("無法確認住宿標記。請分享單一地點，或貼上座標、手動標記入口。",
        "No verified pin. Share a single place, paste coordinates or mark the entrance.",
        "地点を確認できません。施設単体のリンクか座標を入力するか、入口を指定してください。");
      try{
        const {parseLink}=await import("./maps-link.mjs");
        if(request!==controller)return;
        let item=parseLink(input);
        if(!item){linkStatus.textContent=fallback;return;}
        if(!item.pin){
          const endpoint=document.querySelector('meta[name="maps-resolver"]')?.content ||
            (location.origin==="http://127.0.0.1:3100"?"http://127.0.0.1:8787/maps-place":"");
          if(!endpoint){
            linkStatus.textContent=wording("此網站尚未啟用短連結查詢。請貼上包含地點座標的完整連結或手動標記。",
              "Link lookup is not enabled. Paste a full link with place coordinates or pin manually.",
              "短縮リンク検索は未設定です。地点の座標を含む完全なリンクを貼るか地図で指定してください。");
            return;
          }
          const res=await fetch(endpoint,{method:"POST",body:JSON.stringify(item),headers:{"Content-Type":"application/json"},
            credentials:"omit",referrerPolicy:"no-referrer",redirect:"error",signal:controller.signal});
          if(!res.ok)throw new Error("No place");
          item=await res.json();
        }
        if(request!==controller)return;
        if(!valid(item?.pin)){
          linkStatus.textContent=wording("請選擇日本境內的住宿位置。","Choose lodging in Japan.","日本国内の宿を選んでください。");
          return;
        }
        link.value=(item.name||"").slice(0,120);
        address=item.name && item.label?.startsWith(item.name+", ")?item.label.slice(item.name.length+2,item.name.length+242):"";
        pick(item.pin,item.label||item.name||"","google");
        el("pin-review").scrollIntoView({block:"nearest"});
      }catch{
        if(request===controller)linkStatus.textContent=fallback;
      }finally{
        clearTimeout(timer);
        if(request===controller){request=null;searching(false);}
      }
    }
    el("read-link").onclick=readLink;
    link.onkeydown=e=>{
      if(e.key==="Enter" && !e.isComposing){
        e.preventDefault();
        if(!el("read-link").disabled)readLink();
      }
    };
    el("find-credit").hidden=!match||source==="google"||source==="saved"||source==="official"||source==="property";
      officialLink(["official","property"].includes(source)?pin:null);
    show();
    return {value:()=>({name:label(),address,pin,confirmed:checked,match,source,...(checked&&walkPin?{walkPin}:{})}),dispose:()=>{
      clearScan();
      request?.abort();request=null;
      field("pin").ontoggle=null;
      map?.remove();
    }};
  }
  return {walkingStay,entranceFor,validDoor,classify,confirmed,displayName,results,searchUrl,findPlaces,setup,html,linkHtml};
})();
if(typeof module!=="undefined")module.exports=stayLocation;
