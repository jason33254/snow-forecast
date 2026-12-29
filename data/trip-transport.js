// 2026/27 reference services. Coverage dates are deliberately limited to the
// sampled timetable windows. Times are JST, with no transfer or prep margin.
const tripTransport = (() => {
  const w = (zh, en, ja) =>
    typeof wording === "function" ? wording(zh, en, ja) : zh;
  const guide = typeof module==="undefined" ? (typeof shuttleGuide==="undefined"?null:shuttleGuide) : require("./shuttle-guide.js");
  const walkingStay = stay => (typeof module==="undefined" ? stayLocation : require("./stay-location.js")).walkingStay(stay);
  const nids = [
    "niseko_hanazono",
    "niseko",
    "niseko_village",
    "niseko_annupuri",
  ];
  // Niseko Bus GTFS (HODA, CC BY 4.0), routes 1074 and 1073.
  // [latitude, longitude, A minutes, B minutes, opposite platform if different].
  // Keep saved station indexes stable. Index 10 is the private hotel shuttle.
  const points = [
    [42.893041, 140.70026, 0, 69],
    [42.86254558, 140.6987636, 20, 46],
    [42.84716668, 140.6848744, 50, 21],
    [42.84904075, 140.6454149, 67, 0],
    [42.85018229, 140.6442389, 70, -3],
    [42.86407545, 140.7194188, 11, 53, [42.8642664, 140.7193146]],
    [42.8635982, 140.7231685, 10, 54, [42.86378048, 140.7235157]],
    [42.85058701, 140.7037613, 32, 33, [42.85017039, 140.7037267]],
    [42.84585579, 140.6760559, 45, 16],
    [42.86405789, 140.7130305, 12, 52],
    null,
    [42.849712, 140.64122, 73, -4],
  ];
  // Walk to the mapped passenger platform, keeping the GTFS stop and
  // timetable indexes intact. These are not verified lobby entrances.
  const nisekoPlatforms = {
    2: {pin:[42.8471078,140.6848419],node:10151978731},
    8: {pin:[42.8460581,140.6755945],node:10151978733},
  };
  function platform(i, n, back) {
    if (nisekoPlatforms[i]) return nisekoPlatforms[i].pin;
    const point = points[i];
    const towardAnnupuri = point[2] < points[n][2];
    return point[4] && towardAnnupuri === back ? point[4] : point.slice(0,2);
  }
  // GTFS-data.jp (CC BY 4.0). Use only known departure platforms.
  const naganoEast = [36.642884, 138.189706]; // Nagaden EX28 uses 9_24, not co-located 9_1
  // Chikuma Bus S17_01 ↔ S10_01. This is not the JR hotel shuttle.
  const miyota = [36.3185435642285,138.50672427639];
  const kogetsubara = [36.2940734940749,138.491850470366];
  const departurePins = {
    appi: guide?.moriokaBays?.[26].pin,
    saku_parada: miyota,
    myoko_suginohara: naganoEast, ikenotaira: naganoEast,
    akakura: naganoEast, akakura_onsen: naganoEast,
    togakushi: [36.6434954868274, 138.186988908339], // Nagano 358_07
    sugadaira: [36.3969938761751, 138.249486421661], // Ueda UBC100_03
    nyuto: [39.6998374116981, 140.722073973736], // Ugo Kotsu 001_01
    hagurosan: [38.739615, 139.836266], // Shonai Kotsu 4_1
    yonezawa_ski: [37.909013, 140.128138], // Yonezawa 26_01
  };
  // STOP GEO 04. Only matched boarding points, never a resort centroid.
  // MLIT National Land Numerical Information P11-22 stop locations.
  const chinoWest = [35.99419805, 138.15177062];
  const mlitPins = {
    pilatus_tateshina: chinoWest, shirakabako_royal_hill: chinoWest,
    shirakaba_ikenotaira: chinoWest, kurumayama: chinoWest,
    teine: [43.11990004, 141.24367543],
    iwanai: [42.98334551, 140.51628131],
    joetsu_kokusai: [37.02750897, 138.83003995],
    skijam: [36.0614029, 136.22461865],
    tateyama: [36.58302024, 137.44534464],
  };
  Object.assign(departurePins, mlitPins, {
    takamine: [36.277963821763, 138.465305682672], // Chikuma Bus S222_01
    nakayama_toge: [43.064733, 141.350809], // Donan Bus GTFS 20261221, 2060_10
  });
  const sapporoReturn = [43.06415261, 141.352722]; // 2061_32, alighting only
  // Furano Bus GTFS 202611251804. Nishitappu uses 1010_03 both ways.
  // Lavender boards at 1010_01 and returns to 1010_04.
  const furanoStops = {
    minamifurano: { out: [43.346643,142.390721], back: [43.346643,142.390721],
      dropPin: [43.162076,142.569353], pickupPin: [43.162076,142.569353] // 3071_01
     },
    nakafurano_hokusei: { out: [43.346985,142.390897], back: [43.346599,142.390721],
      dropPin: [43.405501,142.422531], pickupPin: [43.405439,142.422673] // 9012_01 / 9012_02
     },
  };
  // STOP GEO 05, MLIT P11-22. Reference locations only, never inputs to ride selection.
  const kanazawa = [36.57894202,136.64623321,"金澤站西口 3 號","Kanazawa West Bay 3","金沢駅西口3番"];
  const referenceStops = {
    nakafurano_hokusei: [[43.7640778,142.35992364,"旭川站前","Asahikawa Station","旭川駅前"]],
    hakusan_seymour: [kanazawa],
    ichirino: [kanazawa,[36.28743392,136.65159248,"瀨女","Sena","瀬女"]],
    up_kannabe: [
      [35.46940103,134.77648874,"江原站","Ebara Station","江原駅"],
      [35.49968696,134.68917999,"太田神鍋","Ota Kannabe","太田神鍋"],
      [35.49973875,134.67359869,"神鍋溫泉 Yutorogi 前","Kannabe Onsen Yutorogi-mae","神鍋温泉ゆとろぎ前"],
    ],
    hyonosen_kokusai: [
      [35.41463045,134.78054773,"八鹿站","Yoka Station","八鹿駅"],
      [35.37439911,134.53074991,"鉢伏","Hachibuse","鉢伏"],
      [35.37095556,134.53566948,"冰之山鉢伏口","Hyonosen Hachibuseguchi","氷ノ山鉢伏口"],
    ],
  };
  function stopMap(id) {
    const stops = referenceStops[id];
    if (!stops) return "";
    const links = stops.map(([lat,lon,...names]) =>
      '<a target="_blank" rel="noreferrer" href="https://www.google.com/maps/search/?api=1&query=' +
      lat + ',' + lon + '">' + w(...names) + ' ↗</a>');
    return "<details><summary>" + w("其他站位參考","Other stop locations","その他の停留所") +
      "</summary><small>" + w("只供定位，請另查停站及班次。","Locations only. Check service separately.","位置のみ。停車便は別途ご確認ください。") +
      "<br>" + links.join("<br>") + "<br>国土数値情報（バス停留所）国土交通省・加工</small></details>";
  }
  const hotel = 10;
  const hotelPin = [42.846507, 140.622952];
  const hotelSchedule =
    "https://www.kanronomori.com/pdf-file/2027_bus_schedule.pdf";
  function metres([a, b], [x, y]) {
    return Math.round(
      111195 * Math.hypot(a - x, (b - y) * Math.cos(((a + x) * Math.PI) / 360)),
    );
  }
  // Both United directions call at Green Leaf before Hilton. Only offer
  // stop pairs that work in both directions, including the return journey.
  const compatible = (i, n) => n >= 0 && i !== n && !(i === 8 && n === 2);
  // Negative station indexes below -1 identify a generated alternative on this feed.
  // Never persist them: a different date, stay or timetable may change the choice.
  function stationFeed(base, station) {
    return base?.alternatives?.[-station - 2] || base;
  }
  // Supplemental routes follow the original alternatives. They can use
  // a different operator or resort entrance and have their own calendar.
  // Default hubs use the same directional poles and daily variants as hotel matches.
  const hubs = {ushidake:["101_01","130_01"], doshojidaira:["27_01"], heavens_sonohara:["2509_01"]};
  function supplemental(id, station, day) {
    if (station === -1 && hubs[id]) {
      for (const pole of hubs[id]) {
        const service = hotelOptions.get(id)?.find(f => f.poles[0] === pole && day in f.calendar);
        if (service) return service;
      }
    }
    return hotelOptions.get(id)?.[-station - 2 - (feeds[id]?.alternatives?.length || 0)];
  }
  // Compare the original request, not the "next bus" cursor. Moving that
  // cursor must never silently move the rider to another boarding point.
  const clockMinutes = t => Number(t.slice(0,2))*60 + Number(t.slice(3));
  const boardingMargin = 10;
  const estimatedWalk = m => Math.max(1, Math.ceil(m*1.3/45));
  const winterShortcutClosed = pin => metres(pin,[36.691167,137.833637]) <= 1;
  function approach(pin, stop, estimate) {
    if (!pin || !stop || winterShortcutClosed(pin)) return;
    const direct = metres(pin,stop);
    if (direct > 1000) return;
    const [length,seconds,a,b] = estimate || [];
    if (estimate && !(seconds > 0 && length >= direct && Math.max(a,b) <= 50)) return;
    // Without a routed walk allow 30% extra distance at 45 m/min with gear.
    const walk = estimate ? Math.max(1, Math.ceil(seconds/60)) : estimatedWalk(direct);
    return {walk, routed:!!estimate};
  }
  function leaveHint(departure, path) {
    if (!path) return "";
    const mins = clockMinutes(departure)-path.walk-boardingMargin;
    const time = new Date((mins+1440)*60000).toISOString().slice(11,16);
    const when = (mins<0 ? w("前一日 ","Previous day ","前日 ") : "")+time+" JST";
    return '<div class="leave-by"><b>'+w("預計最遲離店","Estimated leave-by","出発目安")+
      " · "+when+"</b><small>"+w("上車","Board","乗車")+" "+departure+" − "+
      (path.routed?w("步行","walk","徒歩"):w("直線距離估算步程","walk estimated from straight-line distance","直線距離からの徒歩推定"))+
      " "+path.walk+w(" 分鐘"," min","分")+" − "+w("預留 ","buffer ","余裕 ")+boardingMargin+
      w(" 分鐘。請核對冬季路況。"," min. Check winter access.","分。冬道を要確認。")+"</small></div>";
  }
  function stopFit(runs, p, path, distance) {
    const {go,ret} = match(runs, p.start, p.end, "", "", p);
    const out = p.direction !== "back", back = p.direction !== "out";
    const usable = (!out || !!go) && (!back || !!ret);
    const result = {usable, fits:usable && (!out || go[1] <= p.start)};
    if (out && go) {
      result.arrive = clockMinutes(go[1]);
      result.leave = clockMinutes(go[0])-(path?.walk ?? estimatedWalk(distance))-boardingMargin;
    }
    return result;
  }
  function rankStops(a,b) {
    const priority = Number(b.fits)-Number(a.fits) || Number(b.usable)-Number(a.usable);
    if (priority) return priority;
    if (a.usable && a.arrive != null && b.arrive != null) {
      if (!a.fits && a.arrive !== b.arrive) return a.arrive-b.arrive;
      // Small time gains should not send skiers on a long walk with equipment.
      const score = x => x.leave == null ? -Infinity : x.leave - x.m/100;
      if (score(a) !== score(b)) return score(b)-score(a);
    }
    return a.m-b.m;
  }
  function hotelStop(day, id, stay, direction, p) {
    const base = feeds[id];
    if (!stay?.confirmed || !Array.isArray(stay.pin) ||
        stay.pin.length !== 2 || !stay.pin.every(Number.isFinite)) return;
    // Include the established terminal in the distance comparison, even
    // when its schedule comes from an operator PDF rather than winterGtfs.
    const extras = hotelOptions.get(id) || [];
    let primary = base;
    if (!primary && extras.length) {
      const pins = furanoStops[id] || (hakubaPoles[id] && {out:spicy, back:spicy});
      const pin = pins?.out || departurePins[id];
      if (pin && !extras.some(f => day in f.calendar && metres(pin, f.pin) < 5)) {
        const info = lookup(id, id, day);
        if (info && day >= info[0] && day <= info[1])
          primary = {pin, returnPin:pins?.back, runs:info[4]};
      }
    }
    const options = [primary, ...(base?.alternatives || []), ...extras].flatMap((f, index) => {
      if (!f?.pin) return [];
      const runs = f.runs || f.variants[f.calendar[day]];
      if (!runs) return [];
      const out = direction !== "back", back = direction !== "out";
      if (back && !f.returnPin && (!out || f.runs)) return [];
      const m = metres(stay.pin, out ? f.pin : f.returnPin);
      const distance = back && f.returnPin ? Math.max(m, metres(stay.pin, f.returnPin)) : m;
      // Longer approaches are reference-only until the rider confirms.
      if (distance > (extras.includes(f) ? 2500 : 1000)) return [];
      const walkBack=back&&approach(stay.pin,f.returnPin||f.pin,walkEstimate(id,day,f,stay.pin,true))?.walk;
      return [{ i: -1 - index, m: distance, walkBack, ...stopFit(runs,p,out && approach(stay.pin,f.pin,walkEstimate(id,day,f,stay.pin,false)),m), gtfs: true }];
    });
    const local = options.filter(x => x.m <= 1000);
    return (local.length ? local : options).sort(rankStops)[0];
  }
  function nearby(day, id, stay, p) {
    const n = nids.indexOf(id);
    if (
      n < 0 ||
      !stay?.confirmed ||
      !Array.isArray(stay.pin) ||
      stay.pin.length !== 2 ||
      !stay.pin.every(Number.isFinite)
    )
      return null;
    const guest =
      day >= "2026-12-17" &&
      day <= "2027-03-22" &&
      metres(stay.propertyPin || stay.pin, hotelPin) <= 100 &&
      /甘露の森|kanro\s*no\s*mori/i.test(stay.name || "");
    if (guest) return { i: hotel, m: metres(stay.pin, hotelPin) };
    const choices = points.flatMap((pt,i) => {
      if (!pt || !compatible(i,n)) return [];
      const out = p.direction !== "back", back = p.direction !== "out";
      const m = Math.max(out ? metres(stay.pin,platform(i,n,false)) : 0,
                         back ? metres(stay.pin,platform(i,n,true)) : 0);
      if (m > 10000) return [];
      const free = chooseFree(day,id,{...p,station:i,miss:["",""]});
      const [min,max,,,runs] = lookup(id,id,day,i,free);
      if (day < min || day > max) return [];
      return [{i,m,walkBack:back&&approach(stay.pin,platform(i,n,true))?.walk,...stopFit(runs,p,out && !free && approach(stay.pin,platform(i,n,false)),m)}];
    });
    // Never promote a distant transfer ahead of a local stop.
    const local = choices.filter(x => x.m <= 1000);
    return local.length ? local.sort(rankStops)[0] : choices.sort((a,b)=>a.m-b.m)[0] || null;
  }
  // Hotel timetable distinguishes the main entrance and Ski Centre.
  function guestRuns(n, united) {
    const out = [
      ["07:51", "08:05"],
      ["08:30", "08:45"],
      ["09:15", "09:30"],
      ["10:15", "10:27"],
      ["11:15", "11:30"],
      ["12:45", "13:00"],
      ["13:45", "14:00"],
      ["14:30", "14:45"],
      ["15:15", "15:30"],
    ].map(([a, b]) => [
      a,
      b,
      ["07:51", "10:15"].includes(a)
        ? w("酒店門口", "Hotel", "ホテル")
        : w("酒店滑雪中心", "Hotel Ski Centre", "ホテルスキーセンター"),
    ]);
    const back = [
      ["11:30", "11:45"],
      ["13:00", "13:15"],
      ["13:36", "13:46"],
      ["14:00", "14:15"],
      ["14:45", "15:00"],
      ["15:30", "15:45"],
      ["15:56", "16:06"],
      ["18:07", "18:17"],
      ["20:27", "20:37"],
    ];
    if (n === 3) return [out, back];
    const connect = (first, second) =>
      first.flatMap(([a, b, label]) => {
        // Separate buses at Annupuri. Allow at least five minutes to change.
        const onward = second.find(([c]) => clockMinutes(c)-clockMinutes(b)>=5);
        if (!onward) return [];
        const [c, d] = onward;
        return [[a, d, label, undefined, [b, c]]];
      });
    return [connect(out, united(3, n)), connect(united(n, 3), back)];
  }
  // STOP GEO 08. Match the direction from SPICY by stop_times, not pole suffix.
  const spicy = [36.692155,137.844945];
  const hakubaPoles = {
    hakuba_goryu: [[36.66323,137.83677]], hakuba47: [[36.6850705,137.8289101]],
    hakuba_cortina: [[36.7752688,137.8883698]], hakuba_happo: [[36.697494,137.839073]],
    hakuba_iwatake: [[36.7165921,137.8589812]], hakuba_norikura: [[36.7634071,137.876604]],
    hakuba_sanosaka: [[36.630045,137.844596],[36.63009,137.844388]],
    hakuba_tsugaike: [[36.7490731,137.8715938],[36.748725,137.871806]],
    jiigatake: [[36.55815,137.803763]], kashimayari: [[36.59364,137.83744]],
  };
  const access = {
    kamoidake: "https://www.chuo-bus.co.jp/",
    ipponsugi: "https://www.ipponsugi.net/",
    tayama: "https://www.city.hachimantai.lg.jp/soshiki/shisho-a/2021.html",
    kuma_ski: "https://kumax.co.jp/page/access.html",
    oze_iwakura: "https://kan-etsu.net/publics/index/82/",
    palcall_tsumagoi: "https://palcallresort.com/about-shuttle-bus/",
    yuda_ski: "https://www.town.nishiwaga.lg.jp/material/files/group/24/R8jikoku.pdf",
    saku_parada: "https://www.saku-parada.jp/ski/shuttlebus.html",
    owani_onsen: "https://www.town.owani.lg.jp/kurashi/sumai/kotsu/",
    hida_kawai: "https://www.city.hida.gifu.jp/site/koukyoukoutsuu/",
    oirase_onsen: "https://www.toutetsu.co.jp/jikoku.htm",
    orofure: "https://www.donanbus.co.jp/",
    lotte_arai: "https://www.lottehotel.com/arai-resort/en/facilities/shuttle-bus.html",
    urabandai: "https://www.urabandai-ski.jp/access/",
    iwappara: "https://iwa-ppara.com/access/",
    "spring_valley_izumi": "https://www.springvalley.co.jp/news_w/4731",
    "ichirino": "https://www.sam-hakusan.com/bus/",
    "akakura": "https://akr-ski.com/access",
    "amihari_onsen": "https://www.qkamura.or.jp/iwate/access/",
    "appi": "https://www.appi.co.jp/snow-mountain-resort/access/",
    "asahi_shizenkan": "https://www.shizenkan.jp/access/",
    "biwako": "https://www.biwako-valley.com/all_season/access",
    "canmore": "https://www.canmore-ski.jp/access/",
    "charmant_hiuchi": "https://charmant-hiuchi.jp/access/",
    "chateau_shiozawa": "https://chateau-shiozawa.jp/access",
    "chateraise_koumi": "https://koumi.chateraiseski.jp/access/",
    "chateraise_nobeyama": "https://nobeyama.chateraiseski.jp/access/",
    "consadole_niki": "https://www.niki-kanko.jp/access/",
    "daikura": "https://daikura.net/access/",
    "dorogawa": "https://zaisanku.weebly.com/access.html",
    "dynaland": "https://www.dynaland.co.jp/access/",
    "fujimi_panorama": "https://www.fujimipanorama.com/snow/access/",
    "fujiten": "https://www.fujiten.net/access/",
    "gala_yuzawa": "https://gala.co.jp/winter/access/",
    "gassan": "https://mt-gassan.com/snow/access/",
    "geto": "https://www.getokogen.com/winter/05access/index.html",
    "gorinzaka": "https://ugokanko.com/access/",
    "gozaisho": "https://www.gozaisho.co.jp/access/",
    "grandeco": "https://grandecoresort.co.jp/snow/access/",
    "hachikita": "https://www.hachi-hachikita.co.jp/hachikita/access.html",
    "hachimantai": "https://www.hachimantai.co.jp/winter/shuttle-bus/",
    "hachimantai_shimokura": "https://www.hachimantai.co.jp/winter/shuttle-bus/",
    "hagurosan": "https://www.qkamura.or.jp/haguro/access/",
    "hakkaisan": "https://www.princehotels.co.jp/ski/hakkaisan/winter/access/",
    "hakodate_nanae": "https://hakodate-nanae.jp/",
    "hakuba_happo": "https://www.happo-one.jp/access/shuttle-bus/",
    "hakuba_iwatake": "https://iwatake-mountain-resort.com/access/",
    "hakuba_tsugaike": "https://www.tsugaike.gr.jp/access",
    "honokidaira": "https://hounoki-daira.com/access/",
    "hunter_mt": "https://www.hunter.co.jp/winter/access/",
    "ibukinosato": "https://www.ibukinosato.co.jp/access-ski",
    "ikenotaira": "https://alpenblick-resort.com/access",
    "inawashiro": "https://www.inawashiro-ski.com/access/",
    "inawashiro_minowa": "https://inawashiro-minowa.com/access/",
    "ishiuchi_maruyama": "https://ishiuchi.or.jp/winter/access",
    "iwaki": "https://aomorispring.com/ja/access",
    "jiigatake": "https://jiigatake.com/access/",
    "joetsu_kokusai": "https://jkokusai.co.jp/ski/access/",
    "jungle_jungle": "https://jxj.co.jp/access/",
    "kagura": "https://www.princehotels.co.jp/ski/kagura/winter/access/",
    "kamui": "https://www.kamui-skilinks.com/access/",
    "kandatsu": "https://www.kandatsu.com/access",
    "karuizawa": "https://www.princehotels.co.jp/ski/karuizawa/winter/access/",
    "kashimayari": "https://www.kashimayari.net/snow/access/",
    "katashina_kogen": "https://katashinakogen.co.jp/access-way/",
    "kawaba": "https://www.kawaba.co.jp/access/",
    "kijima_snow_park": "https://kijima.snowpark.jp/snow/access/",
    "kiroro": "https://www.access-n.jp/winter2026/skibus/detail/otaru_kiroro.html",
    "kuju_forest": "https://www.kujyuski.co.jp/facility/access",
    "kunimidaira": "https://www.kunimidaira.com/05access/index.html",
    "kusatsu": "https://www.932-onsen.com/common/access/",
    "maiko": "https://www.maiko-resort.com/hotel/access.html",
    "marunuma": "https://www.marunuma.jp/winter/access/",
    "minakami_kogen": "https://www.minakami-ski.jp/access/",
    "mineyama": "https://mineyama-kogen-resort.com/access/",
    "miyagi_zao_shiroishi": "https://nposki.com/access/",
    "muica": "https://www.muikamachi.com/access.php",
    "naeba": "https://www.princehotels.co.jp/naeba/access/",
    "meiho": "https://www.meihoski.co.jp/winter/access/",
    "nakayama_toge": "https://nakayama-ski.com/access",
    "nakazato_snow_wood": "https://www.angel-g.co.jp/snowinformation/bus/index.html",
    "nekoma": "https://www.aizubus.com/sightseeing/bus/nekoma-line",
    "niseko_hanazono": "https://hanazononiseko.com/ja/winter/resort/access",
    "nozawa": "https://nozawaski.com/winter/access/bus/",
    "ogna_hotaka": "https://k-hotaka.jp/ogna/access",
    "ojiro": "https://www.ojiro.or.jp/access/",
    "okuibuki": "https://www.okuibuki.co.jp/access/public_transport/",
    "okunakayama": "https://www.okunakayamakogen.jp/access/%e7%84%a1%e6%96%99%e5%b7%a1%e5%9b%9e%e3%83%90%e3%82%b9%ef%bc%88%e4%b8%80%e6%88%b8%e7%94%ba%e3%83%bb%e5%b2%a9%e6%89%8b%e7%94%ba%ef%bc%89/",
    "ontake": "https://ontakeskijo.com/access/",
    "osorakan": "https://osorakan.co.jp/winter/bus",
    "otaru_tenguyama": "https://tenguyama.ckk.chuo-bus.co.jp/access/",
    "moya_hills": "https://moyahills.jp/acces/pg155.html",
    "pippu": "https://pippu.ski/access/",
    "romance_no_kamisama": "https://resortkijimadaira.jp/access/",
    "rusutsu": "https://rusutsu.com/access-shuttle-bus-new-chitose-airport/",
    "ryuoo": "https://ryuoo.com/access/",
    "sahoro": guide?.sahoroRail?.url,
    "sapporo_bankei": "https://bankei-bus.com/route_bus/",
    "sapporo_kokusai": "https://www.access-n.jp/winter2026/skibus/detail/sapporo_kokusaiski.html",
    "sapporo_moiwa": "https://sapporo-moiwa.jp/access",
    "shiga": "https://www.nagadenbus.co.jp/express/winter/shigakogen/",
    "shiga_central": "https://shigakogen.co.jp/access/",
    "shiga_kogen": "https://yokoteyama2307.com/shuttle_bus/",
    "shiga_shibutoge": "https://yokoteyama2307.com/shuttle_bus/",
    "shirakaba_2in1": "https://whitebirch.co.jp/winter-season/menu-winter/",
    "shirakaba_ikenotaira": "https://www.shirakabaresort.jp/access/index.html",
    "shizukuishi": "https://www.princehotels.co.jp/ski/shizukuishi/winter/access/",
    "soma_romantopia": "https://www.hyakuzawa-ski.com/soma/soma-access.html",
    "sugadaira": "https://sugadaira-snowresort.com/access/",
    "takamine": "https://asama2000.com/access.html",
    "takasu": "https://www.takasu.gr.jp/access/",
    "takatsue": "https://www.takatsue.jp/access/",
    "tambara": "https://www.tambara.co.jp/winter/access/",
    "tangram": "https://www.tangram.jp/ski/access/train.php",
    "tateshina_tokyu": "https://www.tateshinatokyuhotel.com/access/",
    "teine": "https://sapporo-teine.com/snow/school/junior-lesson/bus-map",
    "togari_onsen": "https://togari.jp/winter/access/",
    "washigatake": "https://ski.washigatake.jp/access/",
    "yamaboku": "https://yamaboku.co.jp/access/",
    "yudonosan": "https://yudonosan.com/access/",
    "yunomaru": "https://yunomaru.co.jp/access/",
    "yuzawa_kogen": "https://www.yuzawakogen.com/topics/4shuttle_bus/",
    "yuzawa_nakazato": "https://www.yuzawa-nakazato.com/winter/access/",
    "yuzawa_park": "https://www.park-resort.com/access/",
    "zao": "https://zaomountainresort.com/parking/",
    "zao_sarukura": "https://www.zao-sarukura.co.jp/access/index.html"
  };
  const additions = typeof module === "undefined" ? winterImports : require("./transport-imports.js");
  const feeds = typeof module === "undefined" ? winterGtfs : require("./winter-gtfs.js");
  const hotelData = typeof module === "undefined"
    ? (typeof hotelGtfs === "undefined" ? null : hotelGtfs) : require("./hotel-gtfs.js");
  const hotelOptions = new Map();
  for (const [id, rows] of Object.entries(hotelData?.rows || {})) {
    hotelOptions.set(id, rows.map(row => ({
      ...row, ...hotelData.services[row.serviceIndex], calendar: hotelData.calendars[row.calendarIndex]
    })));
  }
  for (const [id, feed] of Object.entries(feeds)) {
    if (feed.pin) departurePins[id] = feed.pin;
    access[id] ??= feed.home;
  }
  // Maruyama line: Bankei Bus GTFS for stop locations only. The winter PDF
  // is authoritative for times, including the first arrival and 19:42 return.
  const bankeiStops = {
    pin: [43.0559341458676, 141.317218361155], bay: "4",
    returnPin: [43.0559341458676, 141.317218361155],
    dropPin: [43.0314220712242, 141.278229778913],
    pickupPin: [43.0314220712242, 141.278229778913],
    source: "https://ckan.hoda.jp/dataset/24d1dd70-5395-4d6b-b41f-0d83e8eabdb9/resource/889906b8-eb1a-41c3-a7b3-75cd69aa891f/download/bankei_bus.zip", operator: "Bankei Bus"
  };
  const imported = new Map(additions.map(row => [row.id,row]));
  for (const row of additions) access[row.id] = row.url;

  // Yellow service dates on the 2026/27 Wakasa express calendar.
  const wakasaExpress = new Set([
    "12-30","12-31","01-02","01-03","01-04","01-05","01-09","01-10","01-11",
    "01-16","01-17","01-23","01-24","01-25","01-30","01-31","02-02","02-06",
    "02-07","02-11","02-12","02-13","02-14","02-15","02-20","02-21","02-22",
    "02-23","02-27","02-28","03-04","03-05","03-06","03-07","03-10"
  ]);
  const snowLiners = {
    megahira: {page:"megahira",start:"1219",end:"0314",regular:["08451030","16301810"],peak:["08000945","16151750"]},
    utopia_saioto: {page:"saioto",start:"1219",end:"0314",regular:["08451100","16401845"],peak:["07451000","16301835"]},
    mizuho_highland: {page:"mizuho",start:"1224",end:"0314",regular:["08451050","17001850"],peak:["07450950","16301815"]},
    osa_ski: {page:"oosa",start:"1226",end:"0228",peakOnly:true,peak:["08001010","16151810"]},
    osorakan: {page:"osorakan",start:"0109",end:"0314",peakOnly:true,peak:["08001030","16201840"]},
  };
  const saiotoClosed = new Set(["2027-01-05","2027-01-06","2027-01-22","2027-01-29","2027-02-03","2027-02-18","2027-03-05"]);
  const holidays = [
    "2027-01-01",
    "2027-01-11",
    "2027-02-11",
    "2027-02-23",
    "2027-03-21",
    "2027-03-22",
  ];
  function schedules() {
    const fmt = (m) =>
      [Math.floor(m / 60), m % 60]
        .map((n) => String(n).padStart(2, "0"))
        .join(":");
    const east = w("東口 5 號站", "East exit #5", "東口5番"),
      west = w("西口 いなもと前", "West exit (Inamoto)", "西口いなもと前");
    function echigo(id) {
      const out = [],
        back = [];
      if (id === "naka") {
        for (const [arr, first, last] of [
          [out, 490, 710],
          [out, 850, 990],
          [back, 600, 680],
          [back, 820, 1040],
        ]) {
          for (let t = first; t <= last; t += 20)
            arr.push([
              fmt(t),
              fmt(t + 15),
              w("中里免費車", "Nakazato free shuttle", "中里無料バス"),
              w(
                "西口 エンゼルグランディア 接駁處",
                "West exit · Angel Grandia",
                "西口 エンゼルグランディア案内所",
              ),
            ]);
        }
      } else {
        for (const blue of [true, false]) {
          const times = blue
            ? [480, 510, 540, 570, 600, 630, 720, 810, 930, 960, 990, 1020]
            : [495, 525, 555, 585, 615, 645, 765, 855, 945, 975, 1005, 1035];
          const line = blue
            ? w("藍線 BLUE", "Blue line", "ブルーライン")
            : w("橙線 ORANGE", "Orange line", "オレンジライン");
          const [start, finish] = blue ? [2, 40] : [5, 42];
          const [arr, dep] = {
            gala: [7, 35],
            kogen: [3, 37],
            ishi: [20, 20],
            naspa: [45, 0],
          }[id];
          for (const t of times) {
            const run = (a, b, exit) => [fmt(t + a), fmt(t + b), line, exit];
            const first = blue ? west : east,
              second = blue ? east : west;
            if (id === "naspa") {
              out.push(run(finish, 45, second));
              back.push(run(0, start, first));
            } else {
              out.push(
                run(start, arr + (blue ? 0 : id === "kogen" ? 5 : 4), first),
              );
              back.push(run(dep + (blue ? 0 : 4), finish, second));
            }
          }
        }
      }
      return [out, back].map((a) => a.sort((x, y) => x[0].localeCompare(y[0])));
    }
    function niseko(d, i, j, free) {
      const peak = d >= "2026-12-12" && d <= "2027-03-22";
      if (free) {
        const first = i === 1 ? 480 : 508;
        return Array.from({ length: peak ? 36 : 28 }, (_, k) => [
          fmt(first + k * 20),
          fmt(first + k * 20 + (i === 1 ? 28 : 32)),
        ]);
      }
      const A = points[i][2] < points[j][2];
      const starts = A
        ? [
            740, 820, 900, 940, 1040, 1140, 1240, 1340, 1440, 1520, 1600, 1700,
            1800, 1900, 2000,
          ]
        : [
            804, 904, 1004, 1104, 1204, 1304, 1404, 1504, 1534, 1604, 1634,
            1704, 1804, 1904, 2004,
          ];
      const offset = points.map((pt) => pt?.[A ? 2 : 3]);
      return starts
        .filter((_, k) => peak || (k < 11 && (A || ![7, 9].includes(k))))
        .map((x) =>
          [i, j].map((n) =>
            fmt(Math.floor(x / 100) * 60 + (x % 100) + offset[n]),
          ),
        );
    }
    function yuda(d, ryu) {
      if (!ryu) return [[["09:00", "09:40"]], [["16:00", "16:40"]]];
      const go = [
        ["08:30", "09:00"],
        ["09:30", "10:00"],
        ["11:00", "11:30"],
        ["12:30", "13:00"],
        ["14:00", "14:30"],
        ["15:30", "16:00"],
        ["16:30", "17:15"],
      ];
      if (
        d <= "2027-03-22" &&
        ([0, 6].includes(new Date(d + "T00:00:00Z").getUTCDay()) ||
          holidays.includes(d))
      )
        go.splice(2, 0, ["10:10", "10:40"]);
      return [
        go,
        [
          ["09:00", "09:30"],
          ["10:00", "10:30"],
          ["11:30", "12:00"],
          ["13:00", "13:30"],
          ["14:30", "15:00"],
          ["16:00", "16:30"],
          ["17:15", "17:45"],
        ],
      ];
    }
    const t = (s) => +s.slice(0, 2) * 60 + +s.slice(-2);
    const routes = (s, line = "V2") =>
      s.split(" ").map((x) => [t(x.slice(0, 4)), t(x.slice(4)), line]);
    // Peak-season V2 columns only (omit 7-2/27-2 south and 20-2/27-2 north). A dash skips the stop.
    const v2Source = "https://www.hakubavalley.com/cms/wp-content/themes/hv_themes/common/img/shuttlebus/timetable/v2.png";
    const north = "- - 737 757 - 817 827 837 847 857 - 927 947 1017 1047 1117 1147 1217 1247 1317 1347 1417 1447 1517 1547 1607 1627 1657 1727";
    const south = "741 821 833 912 933 1012 1033 1112 1133 1222 1233 1312 1333 1412 1423 1443 1512 1523 1532 1543 1602 1612 1622 1632 1642 1652 1712 1732 - 1812";
    function v2Pairs(start, end) {
      const arrivals = end.split(" ");
      return start.split(" ").flatMap((x,i) => x==="-" || arrivals[i]==="-" ? [] :
        routes(x.padStart(4,"0")+arrivals[i].padStart(4,"0")));
    }
    const v2Stops = {
      hakuba_happo: [w("八方尾根・名木山","Happo Nakiyama","八方尾根・名木山"),
        "- - 745 805 - 825 - 845 855 905 - 935 955 1025 1055 1125 1155 1225 1255 1325 1355 1425 1455 1525 1555 1615 1635 1705 1735",
        "733 813 825 904 925 1004 1025 1104 1125 1214 1225 1304 1325 1404 1415 1435 1504 1515 1524 1535 1554 1604 1614 1624 1634 1644 1704 1724 - 1804"],
      hakuba_iwatake: [w("白馬岩岳","Hakuba Iwatake","白馬岩岳"),
        "726 746 806 826 836 846 855 906 908 926 936 948 1016 1038 1108 1138 1208 1238 1308 1338 1408 1438 1508 1538 1608 1628 1656 1728 -",
        "- - 812 842 912 942 1012 1042 1112 1152 1212 1242 1312 1342 1402 1422 1442 1502 1502 1522 1532 1542 1552 1602 1612 1622 1642 1702 1722 1742"],
      hakuba_tsugaike: [w("栂池纜車","Tsugaike Gondola","栂池ゴンドラ"),
        "741 801 821 841 851 901 906 921 923 941 951 1003 1031 1053 1131 1153 1231 1253 1331 1353 1431 1453 1531 1601 1631 1651 - 1741 -",
        "- - 757 827 857 927 957 1027 1057 1137 1157 1227 1257 1327 1347 1407 1427 1447 1447 1507 1517 1527 - 1547 1557 1607 1627 1647 1707 1727"],
      hakuba_norikura: [w("白馬乘鞍溫泉","Hakuba Norikura Onsen","白馬乗鞍温泉"),
        "748 808 828 848 858 908 913 928 - 948 958 - 1038 - 1138 - 1238 - 1338 - 1438 - 1538 - 1638 1658 - 1748 -",
        "- - - 820 - 920 - 1020 - 1130 - 1220 - 1320 - - 1420 - 1440 - - 1520 - 1540 - 1600 - 1640 - 1720"],
      hakuba47: ["Hakuba47 Mountain Resort",
        "756 836 848 927 948 1027 - 1127 - 1237 - 1327 - 1427 - - 1527 - 1547 - - 1627 - 1647 - 1707 - - - -",
        "- - - - - - - - - - - - - - 1020 - 1120 - 1220 - 1320 - 1420 1450 1520 1540 1600 1630 1700"],
    };
    const hakuba = [
      [
        w("白馬 Cortina", "Hakuba Cortina", "白馬コルチナ"),
        "北行 · 往 Cortina",
        "南行 · 往五龍方向",
        routes(
          "07370838 07570858 08170918 08270923 08370938 08570958 09471048 10471148 11471248 12471348 13471448 14471548 15471648 16071708 16571758",
        ),
        routes(
          "08100912 09101012 10101112 11201222 12101312 13101412 14101512 14301532 15101612 15301632 15501652 16301732 17101812",
        ),
      ],
      [
        w("白馬五龍 ESCAL PLAZA", "Goryu Escal Plaza", "五竜エスカルプラザ"),
        "南行 · 往五龍",
        "北行 · 往白馬八方方向",
        [
          ...routes(
            "07410803 08210843 08330855 09120934 09330955 10121034 11121134 12221244 13121334 14121434 15121534 15321554 16121634 16221637 16321654 16421657 16521714 17121727 17321747 18121827",
          ),
          ...routes("11251140", "V1"),
        ].sort((a, b) => a[0] - b[0]),
        [
          ...routes(
            "07570817 08170837 08370857 09070927 09270947 10271047 11271147 12271247 13271347 14271447 14571517 15271547 15471607 16071627 16371657 17071727",
          ),
          ...routes("16501705", "V1"),
        ].sort((a, b) => a[0] - b[0]),
      ],
      ...[
        w("白馬 Sanosaka", "Hakuba Sanosaka", "白馬さのさか"),
        w("鹿島槍 · 中綱", "Kashimayari Nakatsuna", "鹿島槍 中綱"),
        w("爺岳", "Jiigatake", "爺ガ岳"),
      ].map((name, i) => [
        name,
        "南行 · 往爺岳",
        "北行 · 往白馬八方",
        routes(
          ["08050828 11251148", "08050843 11251203", "08050908 11251228"][i],
          "V1",
        ),
        routes(["16421705", "16271705", "15451705"][i], "V1"),
      ]),
    ];

    function iwate(date, i) {
      const m = t;
      const sh = Array.from({ length: 8 }, (_, i) => [
          530 + 60 * i,
          540 + 60 * i,
        ]),
        rev = Array.from({ length: 8 }, (_, i) =>
          i === 7 ? [995, 1005] : [570 + 60 * i, 580 + 60 * i],
        );
      const trips = (s) =>
        s.split(" ").map((x) => [m(x.slice(0, 4)), m(x.slice(4))]);
      let [from, to, go, back] = [
        [
          w("盛岡站西口 26 號", "Morioka West #26", "盛岡駅西口26番"),
          w("安比高原滑雪場", "Appi Kogen", "安比高原スキー場"),
          trips(
            "07400906 09000956 10051101 11151211 12201316 13101406 14101506 16001656",
          ),
          trips(
            date === "2027-01-17"
              ? "09461120 10211130 11261235 12361345 14061515 15061615 16061715 16211755 17061815"
              : "09461120 11261235 14061515 15061615 16061715 16211755 17061815",
          ),
        ],
        ["Panorama", w("下倉", "Shimokura", "下倉"), sh, rev],
        [w("下倉", "Shimokura", "下倉"), "Panorama", rev, sh],
      ][i];

      return [from, to, go, back];
    }
    const hids = [
        "hakuba_cortina",
        "hakuba_goryu",
        "hakuba_sanosaka",
        "kashimayari",
        "jiigatake",
      ],
      iids = ["appi", "hachimantai_shimokura", "hachimantai"],
      stops = [
        w("花園", "Hanazono", "花園"),
        w(
          "比羅夫 Welcome Centre",
          "Hirafu Welcome Centre",
          "ひらふウェルカムセンター",
        ),
        w("二世古希爾頓酒店", "Hilton Niseko Village", "ヒルトンニセコビレッジ"),
        w("安努普利 Ski Resort", "Annupuri Ski Resort", "アンヌプリ"),
        w("二世古北方安努普利度假酒店", "Niseko Northern Resort Annupuri", "ニセコノーザンリゾート・アンヌプリ"),
        w("二世古 Midtown", "Midtown Niseko", "ミッドタウンニセコ"),
        w("山田十字路口", "Yamada Intersection", "山田十字街"),
        w("樺山北", "Kabayama Kita", "樺山北"),
        w("二世古綠葉酒店", "The Green Leaf Niseko Village", "ザ・グリーンリーフ・ニセコビレッジ"),
        w("泉鄉", "Izumikyo", "泉郷"),
        w("甘露之森酒店", "Hotel KANRONOMORI", "ホテル甘露の森"),
        w("二世古湯宿 Iroha", "Ikoi no Yuyado Iroha", "いこいの湯宿いろは"),
      ],
      eids = {
        gala_yuzawa: "gala",
        yuzawa_kogen: "kogen",
        ishiuchi_maruyama: "ishi",
        naspa: "naspa",
        yuzawa_nakazato: "naka",
      };
    const clock = (list) => list.map(([a, b, l]) => [fmt(a), fmt(b), l]);
    function route(id, name, d, station = -1, free = false, suggested = -1) {
      const extra = supplemental(id, station, d);
      if (extra) {
        const runs = extra.variants[extra.calendar[d]];
        if (!runs) return;
        const local = ([ja,en,zh]) => w(zh,en,ja);
        return [d,d,local(extra.origin),local(extra.destination),runs,extra.home,
          extra.operator + (id === "ushidake"
            ? w(" · 臨時班次視雪場開放情況而定。"," · Seasonal service depends on resort opening."," · スキー場の営業に合わせて運行。")
            : ["doshojidaira","heavens_sonohara","kamifurano_hinode","shiga_kogen","shiga_okushiga","zao","hida_nagareha"].includes(id)
            ? w(" · 只到附近站牌，請先確認前往雪場的接駁或步行路線。"," · Nearby stop only. Check onward transport or walking access."," · 最寄りの停留所まで。降車後の交通手段をご確認ください。")
            : w(" · 請確認下車站至雪場的步行路線。"," · Check winter access from the stop."," · 降車後の経路をご確認ください。"))];
      }
      const h = hids.indexOf(id),
        i = iids.indexOf(id),
        n = nids.indexOf(id),
        e = eids[id];
      if (Object.hasOwn(v2Stops, id)) {
        const [to, out, back] = v2Stops[id];
        const runs = id === "hakuba47"
          ? [v2Pairs(south, out), v2Pairs(back, north)]
          : [v2Pairs(north, out), v2Pairs(back, south)];
        return ["2026-12-23", "2027-03-08", "Echoland SPICY", to, runs.map(clock), v2Source,
          w("白馬谷接駁車", "Hakuba Valley Shuttle", "白馬バレーシャトル")];
      }
      if (h >= 0) {
        const [to, , , a, b] = hakuba[h];
        return [
          "2026-12-26",
          "2027-03-08",
          "Echoland SPICY",
          to,
          [clock(a), clock(b)],
          "https://www.hakubavalley.com/cms/wp-content/uploads/2026/12/shuttlebus-hv-94.pdf",
          w("白馬谷接駁車", "Hakuba Valley Shuttle", "白馬バレーシャトル"),
        ];
      }
      if (i >= 0) {
        const [from, to, a, b] = iwate(d, i);
        return [
          "2027-01-17",
          "2027-01-22",
          from,
          to,
          [clock(a), clock(b)],
          i
            ? "https://www.hachimantai.co.jp/winter/shuttle-bus/"
            : "https://www.appi.co.jp/snow-mountain-resort/access/",
          i
            ? w("免費場間接駁", "Free resort shuttle", "無料連絡バス")
            : w("盛岡直達巴士", "Morioka direct bus", "盛岡直通バス"),
        ];
      }
      if (e)
        return [
          "2026-12-24",
          "2027-03-22",
          w("越後湯澤站", "Echigo-Yuzawa", "越後湯沢駅"),
          e === "ishi"
            ? w("石打丸山中央口", "Ishiuchi Maruyama Central", "石打丸山中央口")
            : name,
          echigo(e),
          e === "naka"
            ? "https://www.yuzawa-nakazato.com/winter/access/"
            : "https://gala.co.jp/winter/wp-content/themes/gala_winter/img/access/2027shuttlebus.pdf",
          e === "naka"
            ? w("中里免費車", "Nakazato free shuttle", "中里無料バス")
            : w(
                "四場共用車 · 網購每日 ¥100，車上每程 ¥100",
                "Online ¥100/day · onboard ¥100/ride",
                "Web 1日100円・車内1回100円",
              ),
        ];
      if (n >= 0) {
        const k =
            !compatible(station, n) || !stops[station]
              ? n === 1
                ? 0
                : 1
              : station,
          dual = k + n === 1,
          fr = dual && free;
        const controls =
          "<label>" +
          w("接駁車出發站", "Shuttle stop", "乗車バス停") +
          '<select data-field="station">' +
          (suggested >= 0
            ? '<option value="-1"' +
              (station === suggested ? " selected" : "") +
              ">" +
              w("自動", "Auto", "自動") +
              " · " +
              stops[suggested] +
              "</option>"
            : "") +
          stops
            .map((x, j) =>
              !compatible(j, n) || j === suggested || j === hotel
                ? ""
                : "<option value=" +
                  j +
                  (k === j && k !== suggested ? " selected" : "") +
                  ">" +
                  x +
                  "</option>",
            )
            .join("") +
          "</select></label>";
        if (k === hotel)
          return [
            "2026-12-17",
            "2027-03-22",
            stops[k],
            stops[n],
            guestRuns(n, (i, j) => niseko(d, i, j, false)),
            hotelSchedule,
            w(
              "只限住客，請向酒店確認當日服務",
              "Guests only. Confirm service with the hotel.",
              "宿泊者限定。当日の運行はホテルにご確認ください。",
            ) +
              (n === 3
                ? ""
                : ' · <a target="_blank" rel="noreferrer" href="https://www.niseko.ne.jp/en/niseko/getting-to-niseko3/#shuttle">' +
                  w(
                    "安努普利轉 United（另計車費或用適用通票）",
                    "Transfer at Annupuri · United fare or eligible pass",
                    "アンヌプリで乗換・United 別料金または対象パス",
                  ) +
                  " ↗</a>"),
            controls,
          ];
        const stop = (j) =>
          fr && j === 0 ? w("花園 308", "Hanazono 308", "花園308") : stops[j];
        return [
          "2026-11-28",
          fr ? "2027-04-11" : "2027-04-04",
          stop(k),
          stop(n),
          [niseko(d, k, n, fr), niseko(d, n, k, fr)],
          fr
            ? "https://hanazononiseko.com/en/winter/resort/access"
            : "https://www.niseko.ne.jp/en/niseko/getting-to-niseko3/#shuttle",
          fr
            ? w(
                "花園免費接駁車 · 到達時間依首末班車程推算",
                "Hanazono free shuttle · arrivals estimated from first/last runs",
                "花園無料バス・始発と最終の所要時間から到着を推定",
              )
            : w(
                "Niseko United · 可付車費或使用適用全山票",
                "Niseko United · fare or eligible pass",
                "ニセコユナイテッド・運賃または対象パス",
              ),
          controls,
          fr,
        ];
      }
      if (id === "saku_parada" && d >= "2026-12-25" && d <= "2027-03-31" &&
          (d < "2026-12-29" || d > "2027-01-03") && !holidays.includes(d) &&
          ![0,6].includes(new Date(d+"T00:00:00Z").getUTCDay())) {
        return [d,d,w("御代田站","Miyota Station","御代田駅"),w("皎月原","Kogetsuhara","皎月原"),
          [[["07:35","07:43"]],[["16:51","16:59"]]],
          "https://chikuma-bus.com/rosen/pdf/sakumiyota_t1.pdf",
          w("千曲巴士只到皎月原站，距雪場直線約 1.66 公里。請另行安排接駁。",
            "Chikuma Bus to Kogetsuhara only. Arrange onward travel to the resort, 1.66 km away in a straight line.",
            "千曲バスは皎月原まで。スキー場まで直線約1.66km、別途移動手段が必要です。")];
      }
      const r = id === "ryuoo";
      if (r || id === "shiga_kogen" || (id === "shiga_shibutoge" && d >= "2026-12-19" && d <= "2027-05-09"))
        return [
          "2026-12-19",
          r ? "2027-03-28" : "2027-05-09",
          w("湯田中站", "Yudanaka Station", "湯田中駅"),
          r
            ? w("龍王 Ski Park", "Ryuoo Ski Park", "竜王スキーパーク")
            : w("橫手山 あかり前", "Yokoteyama Akari", "横手山 あかり前"),
          yuda(d, r),
          r
            ? "https://ryuoo.com/access/"
            : "https://yokoteyama2307.com/shuttle_bus/",
          r
            ? w("免費車", "Free shuttle", "無料バス")
            : w(
                "雪場使用者免費 · 預約優先，抵達時間約數",
                "Free for skiers · reservations first, arrival approximate",
                "利用者無料・予約優先、到着は目安",
              ),
          "",
          !r,
        ];
      const builtIn = winterRoute(id, name, d);
      if (builtIn) return builtIn;
      const feed = feeds[id];
      if (feed) {
        const boarding = stationFeed(feed, station);
        const runs = boarding.variants[boarding.calendar[d]];
        if (!runs) return;
        const local = stop => w(stop.zh,stop.en,stop.ja);
        const note = id === "shari_unabetsu"
          ? w("峰濱東距雪場直線約 1.1 公里，請先確認冬季通行路線。","Minehama Higashi is 1.1 km from the resort in a straight line. Check winter access.","峰浜東から直線約1.1km。冬季の移動経路をご確認ください。")
          : id === "abira_anpeizan" || id === "bifuka" || id === "kamoidake"
          ? w("站牌距雪場超過 1 公里，請確認冬季通行路線。","Stop over 1 km from resort. Check winter access.","停留所から1km以上。冬季の移動経路をご確認ください。")
          : feed.phoneBooking
          ? w("須電話預約。站牌距雪場約 250 米（直線）。","Phone reservation required. Stop about 250 m from resort in a straight line.","電話予約必須。停留所からスキー場まで直線約250m。")
          : id === "oirase_onsen"
          ? w("只到燒山，距雪場直線約 1 公里。請先確認雪地步行路線。","Bus ends at Yakeyama for this trip, about 1 km from the resort as the crow flies. Check winter access.","焼山からスキー場まで直線約1km。冬季の移動経路をご確認ください。")
          : id === "hida_kawai"
          ? w("宮之脇距雪場直線約 1.75 公里，請另安排接駁。","Miyanowaki is 1.75 km from the slopes in a straight line. Arrange onward transport.","宮ノ脇から直線約1.75km。別途移動手段が必要です。")
          : id === "sapporo_moiwa"
          ? w("南98 路線巴士，只到南坡附近，請確認步行路線。","South 98 local bus. Check the walk to the south slope.","南98路線バス。南斜面への徒歩経路をご確認ください。")
          : feed.poles
          ? w("只到附近站牌，請確認冬季步行路線。","Nearby stop only. Check winter walking access.","最寄りの停留所まで。冬季の徒歩経路をご確認ください。")
          : w("只列直達班次，請確認下車站至雪場的路線。", "Direct buses only. Check access from the stop to the slopes.", "直通便のみ。下車後の移動手段をご確認ください。");
        return [d,d,local(boarding.origin),local(feed.destination),runs,feed.extension && d >= feed.extension.start ? feed.extension.pdf : access[id],note,"",false];
      }
      const row = imported.get(id);
      // Meishi Bus 2026/27 holiday notice: only the third round trip is cancelled on Dec 31.
      // https://www.meishibus.com/library/5e7ac2ed2558f9f26b1dc42e/6b10f6acee310470f3dd9fbe.pdf
      const shortened = id === "nayoro_piyashiri" && d === "2026-12-31";
      if (!row) return;
      const local = value => typeof value==="string" ? value : w(value.zh,value.en,value.ja);
      // Shonai Kotsu publishes a separate schedule for the first three days of January.
      if (id === "hagurosan" && ["2027-01-01","2027-01-02","2027-01-03"].includes(d)) {
        return ["2027-01-01","2027-01-03",local(row.origin),local(row.destination),[
          [["09:43","10:29"],["10:43","11:29"],["11:43","12:29"],["12:58","13:44"],["14:43","15:29"]],
          [["11:35","12:24"],["12:05","12:54"],["13:05","13:54"],["14:40","15:29"],["16:05","16:54"]]
        ],"https://www.shonaikotsu.jp/file/local_bus/t008_haguro_shogatsu.pdf",local(row.note),"",false];
      }
      if (!shortened && !row.days.includes(d)) return;
      // Batch 18 variants use explicit operator service dates, including holiday exceptions.
      const variant = row.variants?.find(v => v.days.includes(d));
      if (variant) return [row.days[0],row.days.at(-1),local(row.origin),local(row.destination),
        variant.runs,row.url,local(row.note),"",row.approx];
      // Funaoka Line runs only the first and last ski-area trips on the Sunday schedule.
      const kyowaReduced = id === "kyowa_ski" && (
        [0, 6].includes(new Date(d + "T00:00:00Z").getUTCDay()) ||
        holidays.includes(d) || (d >= "2026-12-29" && d <= "2027-01-03")
      );
      let runs = shortened ? row.runs.map(list=>list.slice(0,2))
        : kyowaReduced ? row.runs.map(list=>[list[0], list.at(-1)]) : row.runs;
      const weekday = new Date(d + "T00:00:00Z").getUTCDay();
      const holiday = holidays.includes(d) || (d >= "2026-12-29" && d <= "2027-01-03");
      if (id === "togakushi" && (holiday || weekday === 0 || weekday === 6)) {
        runs = [runs[0], runs[1].map(t => t[0] === "10:00" ? ["10:00","11:18"] : t)];
      }
      // Ueda Bus: unmarked 06:35 excludes Sundays/holidays, ▲07:00 also excludes Saturdays.
      if (id === "sugadaira" && !holidays.includes(d) && !(d >= "2026-12-31" && d <= "2027-01-03") && weekday !== 0) {
        const early = [["06:35","07:45"]];
        if (weekday !== 6) early.push(["07:00","08:10"]);
        runs = [runs[0], early.concat(runs[1])];
      }
      const weekendOrHoliday = weekday === 0 || weekday === 6 || holiday ||
        ["2026-11-03", "2026-11-23", "2027-04-29"].includes(d);
      // Mineyama's parking lot departs five minutes before Teramae Station.
      if (id === "mineyama" && weekendOrHoliday && d !== "2026-12-29") {
        runs = [
          [["08:55","09:40"],["09:30","10:15"],["11:20","12:05"],["12:25","13:10"],["15:25","16:10"]],
          [["10:10","10:55"],["11:20","12:05"],["14:10","14:55"],["15:05","15:50"],["16:25","17:10"],["17:00","17:45"]]
        ];
      }
      if (id === "wakasa_hyonosen" && wakasaExpress.has(d.slice(5))) {
        const add = (base, extra) => base.concat(extra).sort(([a],[b])=>a.localeCompare(b));
        runs = [
          add(runs[0],[["08:24","08:49"],["10:48","11:13"],["14:10","14:35"]]),
          add(runs[1],[["09:31","09:56"],["12:49","13:14"],["15:27","15:52"],["16:50","17:15"]])
        ];
      }
      if (id === "miyagi_zao_shichikashuku" && !weekendOrHoliday)
        runs = [[...runs[0],["16:29","16:53"]],[runs[1][0],["08:33","08:57"],...runs[1].slice(1)]];
      if (id === "ibukinosato" && weekendOrHoliday) {
        const sunday = weekday === 0;
        runs = [
          [[ "12:05",sunday?"13:01":"13:06"],sunday?["13:08","14:04"]:["13:06","14:07"],["16:20","17:16"],["17:28","18:24"]],
          [["07:00","07:56"],["13:35","14:31"],["14:20","15:16"],["17:30","18:20"]]
        ];
      }
      if (id === "komagane" && (d <= "2026-12-06" || (d >= "2027-01-27" && d <= "2027-02-04"))) {
        const hourly = (h, min) => String(h).padStart(2,"0") + ":" + min;
        runs = [[...runs[0],["16:00","16:12"]],Array.from({length:9},(_,i)=>[hourly(i+8,"25"),hourly(i+8,"38")])];
      }
      if (id === "up_kannabe" || id === "manba") {
        const manba = id === "manba";
        const out = [...runs[0]], back = [...runs[1]];
        if (weekday === 0 || holiday) {
          out.push(["18:00",manba?"18:27":"18:30"]);
          back.push([manba?"18:50":"18:47","19:18"]);
        } else {
          if (!manba) out.unshift(["06:38","07:03"]);
          const winter = d < "2027-03-01";
          if (manba) back.unshift(winter?["06:35","06:57"]:["06:40","07:02"]);
          back.push([manba?"07:20":"07:17","07:50"]);
          if (weekday !== 6) {
            out.push(["11:40",manba?"12:07":"12:10"],["15:55",manba?"16:24":"16:27"],["19:00",manba?"19:24":"19:27"]);
            back.push([manba?"12:28":"12:25","12:56"],[manba?"16:45":"16:42","17:13"]);
          }
          const early = weekday === 6 || winter;
          out.push([early?"17:00":"18:00",(early?"17":"18")+(manba?":27":":30")]);
          back.push([(early?"17":"18")+(manba?":50":":47"),early?"18:18":"19:18"]);
        }
        runs = [out.sort(),back.sort()];
      }
      // Only the triangle-marked first trip in each direction skips holidays.
      if ((id === "seki_onsen" || id === "kyukamura_myoko") && weekday !== 0 && weekday !== 6 &&
          !holidays.includes(d) && !(d >= "2026-12-31" && d <= "2027-01-03")) {
        const seki = id === "seki_onsen";
        runs = [[["06:15",seki ? "06:30" : "06:26"],...runs[0]],[[seki ? "06:43" : "06:47","07:09"],...runs[1]]];
      }
      if (id === "okunakayama" && weekendOrHoliday)
        runs = [[...runs[0],["14:40","14:54"]],[...runs[1],["15:38","15:52"]]];
      if (id === "daisen" && weekday !== 0 && weekday !== 6 && !holidays.includes(d) &&
          !(d >= "2027-01-01" && d <= "2027-01-03"))
        runs = [runs[0],[["07:10","08:04"],...runs[1]]];
      // Iwateken Kotsu Yuguchi Line, including the operator's Dec 30–Jan 3 schedule.
      if (id === "namari_onsen" && weekendOrHoliday && d !== "2026-12-29") {
        runs = [
          [["08:05","08:35"],["10:30","11:00"],["13:00","13:30"],["15:00","15:30"],["17:30","18:00"]],
          [["07:21","07:53"],["09:01","09:34"],["11:31","12:04"],["14:01","14:34"],["16:31","17:04"]],
        ];
      }
      // Rokko R01–R06. Skip × trips, which bypass the park. New Year's Day is separate.
      if (id === "rokko" && d !== "2027-01-01" && d !== "2026-12-31" &&
          (weekendOrHoliday || ["2026-12-25","2026-12-28","2027-01-04","2027-01-05","2027-01-06"].includes(d))) {
        runs = [
          runs[0].concat([["16:45","16:54"],["17:15","17:24"],["17:45","17:54"],["18:15","18:24"],
            ["18:45","18:54"],["19:15","19:24"],["19:45","19:54"],["20:35","20:44"]]),
          runs[1].slice(0,-1).concat([["17:51","18:01"],["18:18","18:26"],["18:38","18:46"],
            ["19:18","19:26"],["19:38","19:46"],["20:18","20:26"],["20:48","20:56"]]),
        ];
      }
      // Seibu winter calendar. Return timetable: https://www.seibubus.co.jp/docs/rosen/karuizawa/onsen.pdf
      if (id === "manza_onsen" && !weekendOrHoliday) {
        runs = [runs[0].slice(0,1), runs[1].slice(0,2)];
      }
      // JR Hokkaido Bus No. 4, p. 2. All listed trips serve Olympia, only some continue to Highland.
      if (id === "teine") {
        const [out, back] = runs;
        if (d <= "2026-12-11" || d >= "2027-03-15") {
          // Calendar C
          runs = [out.filter(([t]) => ["08:15","09:35","10:20","12:30","15:20"].includes(t)),
                  back.filter(([t]) => ["13:15","15:45","16:40","17:20","20:10"].includes(t))];
        } else if (d >= "2027-03-01" ||
                   (!weekendOrHoliday && (d < "2026-12-21" || d > "2027-01-11"))) {
          // Calendar B
          runs = [out.filter(([t]) => !["08:55","09:55","10:50","11:50"].includes(t)),
                  back.filter(([t]) => !["14:50","16:25","17:45","19:15"].includes(t))];
        } else if (d === "2026-12-31") {
          runs = [out, back.filter(([t]) => t <= "18:25")];
        }
      }
      // Alpico ● services include Jan 4. Resort access pages identify different lake stops:
      // https://royalhill.co.jp/access/ and https://www.shirakabaresort.jp/access/train.html
      if (weekendOrHoliday || d === "2027-01-04") {
        const extra = {
          kurumayama: [[["10:35","11:33"],["15:25","16:23"]],[["11:55","12:55"],["16:35","17:35"]]],
          pilatus_tateshina: [[["10:40","11:31"],["14:30","15:21"]],[["12:00","12:52"],["15:45","16:37"]]],
          shirakabako_royal_hill: [[["10:35","11:12"],["15:25","16:02"]],[["12:11","12:55"],["16:51","17:35"]]],
          shirakaba_ikenotaira: [[["10:35","11:17"],["15:25","16:07"]],[["12:08","12:55"],["16:48","17:35"]]],
        }[id];
        if (extra) runs = runs.map((list, leg) => list.concat(extra[leg]).sort());
      }
      // Kaida line red columns run on weekdays except Dec 29 – Jan 3.
      if (id === "kiso_fukushima" && !weekendOrHoliday) {
        runs = [
          runs[0].concat([["09:35","09:58"],["12:40","13:03"],["17:12","17:35"],["19:40","20:00"]]).sort(),
          runs[1].concat([["07:02","07:25"],["11:17","11:40"],["14:22","14:45"]]).sort(),
        ];
      }
      // Hodaigi yellow dates start on Dec 26. Feb 11 has the blue schedule.
      if (id === "hodaigi" && d >= "2026-12-26" && (weekday === 0 || weekday === 6 ||
          (d >= "2026-12-26" && d <= "2027-01-03") ||
          ["2027-01-11","2027-02-23","2027-03-22"].includes(d))) {
        runs = [runs[0].concat([["10:55","12:20"]]), [["13:35","15:00"]].concat(runs[1])];
      }
      // Numata shuttle: special timetable on weekends, holidays and Dec 28–31.
      if (id === "tambara" && !weekendOrHoliday && d !== "2026-12-28") {
        runs = [[["09:30","10:20"]],[["15:00","16:00"]]];
      }
      return [row.days[0],row.days.at(-1),local(row.origin),local(row.destination),runs,row.url,local(row.note),"",row.approx];
    }
    // Selected direct stop pairs only. Each HHMMHHMM is departure and arrival
    // on the same run, JST. Bounds are the supported 2026–27 winter window.
    function winterRoute(id, name, d) {
      const weekend = [0, 6].includes(new Date(d + "T00:00:00Z").getUTCDay()) || holidays.includes(d);
      const peak = weekend || (d >= "2026-12-29" && d <= "2027-01-03");
      const free = w("免費", "Free", "無料");
      const paid = w("付費", "Paid", "有料");
      const reserve = w("須預約", "Reservation required", "要予約");
      const operating = w("只限雪場營業日", "Resort operating days only", "スキー場営業日のみ");
      const date = s => (s.startsWith("12") || s.startsWith("11") ? "2026-" : "2027-") + s.slice(0,2) + "-" + s.slice(2);
      const parse = s => s.split(" ").filter(Boolean).map(p => [p.slice(0,2)+":"+p.slice(2,4),p.slice(4,6)+":"+p.slice(6)]);
      const pair = (start,end,from,to,out,back,source,note) => [
        date(start), date(end), from, to, [parse(out),parse(back)], access[source], note,
      ];
      // Hiroko Snow Liner, 2026/27 brochure p.2. Both directions use the
      // Shinkansen exit, not the later Hiroshima Bus Center time.
      const liner = snowLiners[id];
      if (liner && d>=date(liner.start) && d<=date(liner.end)) {
        if (liner.peakOnly && !peak) return;
        if (id==="megahira" && !peak && new Date(d+"T00:00:00Z").getUTCDay()===2) return;
        if (id==="utopia_saioto" && saiotoClosed.has(d)) return;
        const [out,back]=peak ? liner.peak : liner.regular;
        const fare=id==="osorakan" ? "8,000" : "7,500";
        const terms=w("來回車費，不含纜車票。25 人成團，須確認成行。信用卡最遲兩日前 24:00，便利店付款三日前 12:00。",
          "Round trip without lift pass. Minimum 25, confirm operation. Book by 24:00 two days before by card or noon three days before for convenience store payment.",
          "往復バスのみ。最少催行25名、催行要確認。カードは2日前24時、コンビニは3日前12時まで。");
        return [date(liner.start),date(liner.end),
          w("廣島站新幹線口","Hiroshima Station Shinkansen Exit","広島駅新幹線口"),
          name,[parse(out),parse(back)],"https://www.hiroko-group.co.jp/kanko/ski-bus/"+liner.page+"/index.html",
          reserve+" · ¥"+fare+" · "+terms];
      }
      // Lake Resort has a consistent stop in both directions. Kogen Station does not.
      if (id==="urabandai" && d>="2026-12-18" && d<="2027-03-22") {
        const regular=[5,6,0,1].includes(new Date(d+"T00:00:00Z").getUTCDay());
        if (!regular && !(d>="2026-12-25" && d<="2027-01-11") && !holidays.includes(d)) return;
        // The official opening was delayed. Do not assume service from the calendar alone.
        if (typeof state==="undefined" || !state.openIds?.has(id) || !state.openingTime) return;
        const age=Date.now()-state.openingTime;
        if (!(age>=0 && age<86400000) || d<new Date(state.openingTime+32400000).toISOString().slice(0,10)) return;
        return pair("1218","0322",w("裏磐梯湖畔度假村","Urabandai Lake Resort","裏磐梯レイクリゾート"),name,
          "08300845 09250940 10251040 11251140 13451400","13151335 14151435 15151535 16151630",id,free+" · "+operating);
      }
      // The opening was postponed. Gate lookups (including automatic alerts) on a fresh report.
      if (id === "iwappara" && d >= "2026-12-25" && d <= "2027-03-28") {
        if (typeof state === "undefined" || !state.openIds?.has(id) || !state.openingTime) return;
        const age = Date.now() - state.openingTime;
        if (!(age >= 0 && age < 86400000) ||
            d < new Date(state.openingTime + 32400000).toISOString().slice(0,10)) return;
        const extra = weekend || (d >= "2026-12-28" && d <= "2027-01-01") ||
          d === "2027-02-12" || d === "2027-02-22";
        return pair("1225","0328",w("越後湯澤站東口案內所","Echigo-Yuzawa East Information","越後湯沢駅東口案内所"),
          w("岩原山麓（中心 1）","Iwappara Base (Center 1)","岩原山麓（リゾートセンター1）"),
          extra ? "07400749 08000809 08300839 09000909 09200929 09400949 10001009 10401049 11101119 12001209 12401249 13401349 14401449 15401549 16401649 17401749"
            : "07450751 08150821 08450851 09150921 10001006 13001306 14001406 15001506 17151721",
          extra ? "09440955 10241035 11041115 11441155 12241235 13241335 14041415 14241435 15041515 15241535 16041615 16241635 17041715 17241735 18241835"
            : "09440955 13341345 14341445 15341545 16041615 16341645 17041715 17341745",
          id, free + " · " + operating);
      }
      // Minami Echigo, Dec 11 revision. Only columns stopping at BOTH endpoints.
      if ((id === "kagura" || id === "naeba") && d >= "2026-12-11" && d <= "2027-03-31") {
        const kagura = id === "kagura";
        const url = "https://www.minamiechigo.co.jp/pdf/muikamachi/jikoku/" +
          (peak ? "holiday/crystalR8-12-all-h.pdf" : "weekday/crystalR8-12-all-w.pdf");
        const localOnly = d > "2027-03-22";
        const runs = (weekday, holiday, weekdayLocal, holidayLocal) =>
          parse(localOnly ? (peak ? holidayLocal : weekdayLocal) : (peak ? holiday : weekday));
        const trips = kagura ? [
          runs(
            "05350553 07400800 08200838 08400858 09150933 09400958 11001118 11501208 13101328 15301548 17151733 18401858",
            "05350553 07400758 08000818 08200838 08400858 09150933 09400958 10001018 10351053 11001118 11501208 13101328 13351353 14151433 14251443 15301548 16451703 17151733 18401858",
            "05350553 08200838 09400958 11501208 13101328 15301548 17151733 18401858",
            "05350553 08000818 08200838 09400958 10351053 11501208 13101328 14251443 15301548 16451703 17151733 18401858"),
          runs(
            "06390703 09441008 09591020 10341055 11041128 12191240 13141338 14341458 14541515 16341655 16591720 17091733 18391903 19562020",
            "06390703 08590920 09190943 09441008 09591020 10341055 11041128 11191140 11591223 12191240 13141338 14341458 14541515 15341555 16041628 16341655 16591720 17091733 17441805 18091833 18391903 19562020",
            "06390703 09441008 11041128 13141338 14341458 17091733 18391903 19562020",
            "06390703 09190943 09441008 11041128 11591223 13141338 14341458 16041628 17091733 18091833 18391903 19562020"),
        ] : [
          runs(
            "08200858 08400925 09151000 09401018 11001145 11501228 13101348 15301608 17151753 18401918",
            "07400825 08000838 08200858 08400925 09151000 09401018 10001045 10351113 11001145 11501228 13101348 13351420 14151500 14251503 15301608 16451723 17151753 18401918",
            "08200858 09401018 11501228 13101348 15301608 17151753 18401918",
            "08000838 08200858 09401018 10351113 11501228 13101348 14251503 15301608 16451723 17151753 18401918"),
          runs(
            "09251008 09351020 10101055 10451128 11551240 12551338 14151458 16101655 16351720 16501733 18201903 19372020",
            "08350920 09000943 09251008 09351020 10101055 10451128 10551140 11401223 11551240 12551338 14151458 14301515 15101555 15451628 16101655 16351720 16501733 17201805 17501833 18201903 19372020",
            "09251008 10451128 12551338 14151458 16501733 18201903 19372020",
            "09000943 09251008 10451128 11401223 12551338 14151458 15451628 16501733 17501833 18201903 19372020"),
        ];
        const stop = kagura
          ? w("神樂三俣滑雪場前","Kagura Mitsumata Ski Resort","かぐら三俣スキー場前")
          : w("苗場王子酒店前","Naeba Prince Hotel","苗場プリンスホテル前");
        return ["2026-12-11","2027-03-31",w("越後湯澤站前","Echigo-Yuzawa Station","湯沢駅前"),
          stop,trips,url,paid+" · "+(localOnly ? w("只限普通班次","Local buses only","普通便のみ")
            : peak ? w("假日班表","Holiday timetable","休日型") : w("平日班表","Weekday timetable","平日型"))];
      }
      const jr = w("豬苗代站","Inawashiro Station","猪苗代駅");
      const nagano = w("長野站東口","Nagano Station East","長野駅東口");
      const iiyama = w("飯山站","Iiyama Station","飯山駅");
      const lake = w("白樺湖湖畔廣場","Lake Shirakaba Lakeside Plaza","白樺湖畔広場") + " ⑥";
      const pass = w("付費或持適用共通券","Fare or eligible joint pass","有料・対象共通券利用可");
      const yunohira = w("湯之平溫泉","Yunohira Onsen","湯の平温泉");
      const friday = d >= "2027-01-08" && d <= "2027-03-19" && new Date(d+"T00:00:00Z").getUTCDay() === 5;
      const ex23 = (stop, out, back, late) => pair("1205","0405",nagano,stop,
        out + (friday ? " 2100"+late : ""),back,"shiga","Ex23 · "+paid+(friday ? " · 21:00 "+reserve : ""));
      switch (id) {
        case "sapporo_bankei": {
          // Maruyama line, operator revision 2026-10-20. Use the ski area
          // stop, not the tennis courts where the last three returns start.
          const special = d === "2026-12-31" || d === "2027-01-01";
          return pair("1220","0331",w("圓山公園站前","Maruyama Koen Station","円山公園駅前"),
            w("札幌盤溪滑雪場","Sapporo Bankei Ski Area","さっぽろばんけいスキー場"),
            special ? "08400853 09400953 10401053 14401453 16401653 18401853" :
              "07440757 08100823 08400853 09100923 09400953 10101023 10401053 11101123 11401153 12401253 14101423 14401453 15101523 15401553 16101623 16401653 17101723 17401753 18101823 18401853 19101923",
            special ? "08130826 09130926 10131026 14131426 16131626 18131826" :
              "07140727 07440757 08130826 08440857 09130926 09440957 10131026 10441057 11131126 12131226 13441357 14131426 14441457 15131526 15441557 16131626 16441657 17131726 17441757 18131826 18441857 19421955 20422055 21322145",
            id,w("圓山線 · 成人 ¥240，兒童 ¥120","Maruyama line · Adult ¥240, child ¥120","円山線・大人240円、小人120円") +
              (special ? w(" · 年末年初特別班表"," · New Year timetable","・年末年始特別ダイヤ") : ""));
        }
        case "nekoma":
          // Aizu Bus public route to the south base, not the reserved Koriyama shuttle.
          return pair("1212","0404",w("會津若松站前（去程公園側，回程站內）","Aizu-Wakamatsu Station (depart park side, return inside terminal)","会津若松駅前（往路は公園側、復路は構内）"),
            w("貓魔山南區","Nekoma Mountain South Area","ネコマ マウンテン南エリア"),
            "08000845 15301615","09531037 17051813",id,
            w("會津巴士 · 成人單程 ¥1,000，現金下車付款。免預約，先到先得。",
              "Aizu Bus · ¥1,000 per adult each way. Pay cash on exit. No booking, first come first served.",
              "会津バス・大人片道1,000円。降車時に現金払い。予約不要・先着順座席定員制。"));
        case "pippu":
          return pair("0101","0228",w("JR 比布站（地域交流館）","JR Pippu Station (Fureai Hall)","JR比布駅（地域ふれあい館）"),name,
            "08500905 11001115 13501405","13001350 16101630 17251805",id,free+" · "+operating);
        case "sapporo_kokusai":
          return pair("1202","0331",w("札幌新大谷 Inn","New Otani Inn Sapporo","ニューオータニイン札幌"),name,
            "08401030","16001750",id,"407 / 408 · "+paid+" · "+reserve+" · "+operating);
        case "kiroro": {
          // Use only runs serving both the Hokuriku Bank stop and Mountain Center.
          const early = d < "2026-12-19";
          const a = d >= "2027-03-01" || [0,2,4,6].includes(new Date(d+"T00:00:00Z").getUTCDay());
          return pair("1201","0314",w("小樽站中央通北陸銀行前","Otaru Station Chuo-dori (Hokuriku Bank)","小樽駅中央通り北陸銀行前"),
            w("Kiroro 山麓中心","Kiroro Mountain Center","キロロマウンテンセンター"),
            early ? "08000920" : "07350825 08000915 08400957"+(a?" 09451050":""),
            early ? "15451640" : a ? "15101605 15301635 16101705 17201815" : "15301635 16101705 17051800",
            id,"Kiroro Liner · "+paid+" · "+w("前一天 18:00 前網上預約","Book online by 18:00 the previous day","前日18時までにウェブ予約"));
        }
        case "inawashiro_minowa":
          if (!weekend && (d < "2026-12-26" || d > "2027-01-03")) return;
          return [...pair("1212","0322",w("福島站西口","Fukushima Station West","福島駅西口"),
            w("箕輪休息站前","Minowa Rest House","箕輪レストハウス前"),"08550950","17101805",id,
            free+" · "+w("前一天 16:00 前網上預約，雪板須入袋","Book online by 16:00 the previous day. Bag skis and boards.","前日16時までにウェブ予約・板はケースに収納")),"",true];
        case "moya_hills":
          if (d >= "2026-12-29" && d <= "2027-01-03") return;
          return [...pair("1201","0331",w("青森站","Aomori Station","青森駅"),name,
            weekend ? "09301011 13341413 15121551" : "07480840 09251007 13401422 15301612 16001648",
            weekend ? "14481531 16251708" : "10351120 14511536 16441729 17051756",id,
            paid+" · "+w("回程只列青森站為終點的班次","Only returns terminating at Aomori Station","復路は青森駅終着便のみ")),"",true];
        case "geto": {
          // Kitakami shuttle uses a published date list, not weekend rules.
          const c = d > "2027-03-28";
          if (c && !["2027-04-03","2027-04-04","2027-04-10","2027-04-11"].includes(d)) return;
          const a = (d >= "2026-12-26" && d <= "2027-01-03") ||
            ["01-09","01-10","01-11","01-16","01-17","01-23","01-24","01-30","01-31",
             "02-06","02-07","02-11","02-12","02-13","02-14","02-20","02-21","02-22","02-23"].includes(d.slice(5));
          return pair("1205","0411",w("北上站東口","Kitakami Station East","北上駅東口"),name,
            c ? "06400730 07400830 09101000" : a ? "06400730 07100800 07400830 08400930 09101000 10001050 15401630" : "06400730 07400830 09101000 10001050 15401630",
            c ? "08100900 14301520 16451735" : a ? "07400830 08400930 14001450 14301520 15151605 16151705 16451735 17151805" : "07400830 08400930 14301520 15151605 16451735 17151805",
            id,(c?"C":a?"A":"B")+" · "+w("北上站單程 ¥1,000，部分短途 ¥500。只收現金。","Kitakami ¥1,000 each way. Selected shorter sections ¥500. Cash only.","北上駅から片道1,000円・一部短区間500円。現金のみ。"));
        }
        case "spring_valley_izumi":
          if (d >= "2026-12-29" && d <= "2027-01-03") return;
          return [...pair("1219","0328",w("仙台站東口觀光巴士站","Sendai Station East tour bus stop","仙台駅東口観光送迎バス乗降場"),name,
            "08100910",d < "2027-03-07" ? "17301830" : "16401740",id,
            w("滑雪巴士連雪票套票 · 前一天中午前預約 · 08:00 集合","Ski bus + lift ticket package · reserve by noon the day before · meet at 08:00","リフト券付きプラン限定・前日正午までに予約・8時集合")),"",true];
        case "ichirino":
          if (d >= "2027-01-01" && d <= "2027-01-03") return;
          return pair("1201","0331",w("小松站","Komatsu Station","小松駅"),w("一里野溫泉","Ichirino Onsen","一里野温泉"),
            "09351035 14451545","11001200 16001700",id,"White Ring · "+paid+" · "+operating+" · "+
            w("提前 5 日預約","Reserve 5 days ahead","5日前までに予約"));
        case "zao":
          return pair("1219","0314",w("仙台站東口","Sendai Station East","仙台駅東口")+" #76",
            w("藏王溫泉巴士總站","Zao Onsen Bus Terminal","蔵王温泉バスターミナル"),
            (peak?"07000825 ":"")+"08000925 09001025 10001125",
            (peak?"10301155 ":"")+"15301655 16301755 17301855","zao","¥2,800 · "+reserve);
        case "grandeco":
          return pair("1128","0411",jr,"Grandeco Mountain Center","09201005 12101255 17001745","08050850 11051150 15501635",
            id,free+" · "+w("前一天 17:00 前預約","Reserve by 17:00 the day before","前日17時までに予約"));
        case "inawashiro":
          return pair("1218","0322",jr,name,"09150935 10101030 11001120 12101230","15201540 16201640 17201740",id,operating);
        case "jungle_jungle": {
          if (!weekend) return null;
          const march = d >= "2027-03-06";
          return pair(march?"0306":"1219",march?"0328":"0228",w("櫻桃東根站","Sakuranbo Higashine Station","さくらんぼ東根駅"),name,
            march?"08100835":"08100835 09401010",march?"16101640":"15401610 17001730",id,free+" · "+w("週末及日本假期","Weekends and Japanese holidays","土日祝"));
        }
        case "tangram":
          return pair("1219","0331",iiyama,"Hotel Tangram","10051050 12451330 15151600","11001145 12501335 16051650",id,paid);
        case "madarao":
          return pair("1219","0331",iiyama,w("斑尾高原","Madarao Kogen","斑尾高原"),"10051027 12451307 15151537","11201145 13101335 16251650","tangram",paid);
        case "shiga_central":
          return ex23("S25 "+w("一之瀨滑雪場","Ichinose Ski Resort","一の瀬スキー場"),
            "09101041 10301211 11151246 13201451 14301611 17051836","08000944 09551145 11551339 14101554 15001644 16151759 17351919","2234");
        case "shiga_yakebitaiyama":
          return ex23("S29 "+w("王子酒店東館","Prince Hotel East","プリンスホテル東館"),
            "09101046 10301216 11151251 13201456 14301616 17051841","07550944 09501145 11501339 14051554 14551644 16101759 17301919","2239");
        case "shiga_okushiga":
          return ex23("S32 "+w("奧志賀纜車","Okushiga Gondola","奥志賀ゴンドラ"),
            "09101053 10301223 11151258 13201503 14301623 17051848","07500944 09451145 11451339 14001554 14501644 16051759 17251919","2246");
        case "shiga_kumanoyu":
          return pair("1205","0405",nagano,"K25 "+name,"13101441","15061644","shiga","Ex22 · "+paid);
        case "takasu":
          return pair("1219","0322","Dynaland",name,"08000820 09401000 11301150 13001320 14101430 15001520 16001620 17001720",
            "10101030 11101130 13451405 14301445 15401555 16201635 17201740","takasu","Dainichi · "+free);
        case "hirugano":
          return pair("1219","0322","Dynaland",name,"08000835 09401015 13001335 14101445 15001535 16001635 17001735",
            "09551030 10551120 14151445 15251555","takasu","Dainichi · "+free);
        case "dynaland":
          return pair("1219","0322",yunohira,name,"08150835 10151035 13151335 15151535","09000920 11001120 14001420 16001620","takasu","Washigatake 2 · "+free);
        case "washigatake":
          return pair("1219","0322",yunohira,name,"09200935 11201135 14201435 16201635","08000815 10001015 13001315 15001515","takasu","Washigatake 2 · "+free);
        case "whitepia":
          return pair("1219","0322","Washigatake / Hotel Rainbow",name,"08450925 11001125 13451410 15051530","10251050 12201245 16301705","takasu","Washigatake 1 · "+free);
        case "shirakaba_kokusai":
          return pair("1219","0328",lake,name+" ③","08200828 09220930 11181126 13171325 15151523 16181626",
            "08410849 09470955 11451153 13381346 15301538 16411649","shirakaba_2in1",pass);
        case "shirakaba_2in1":
          return pair("1219","0328",lake,"2in1 Core House ⑧","08540859 10051010 10271032 13041309 13481353 14411446 15401545",
            "09150920 10201025 11081113 13111316 14241429 15081513 16111616",id,pass);
        case "kamui":
        case "santa_present_park": {
          const kamui = id === "kamui";
          const series = (a,b) => clock(Array.from({length:8},(_,i)=>[a+30*i,b+30*i]));
          return [date("1219"),date("0331"),w("旭川站","Asahikawa Station","旭川駅")+" #22",name,
            [series(450,kamui?490:468),series(kamui?800:822,837)],access.kamui,"455 · "+paid+" · "+operating];
        }
        case "hakodate_nanae":
          return pair("1212","0331",w("大沼公園站","Onuma Koen Station","大沼公園駅"),name,
            "09300945 10451100 12051220","13401355 15001515 16001615",id,free+" · "+operating);
        case "rusutsu":
          return pair("1219","0330",w("新千歲機場國內線","New Chitose Airport Domestic","新千歳空港国内線"),"Rusutsu Resort Hotel & Convention",
            "10151215 11151315 12301430 13151515 14151615 15151715 17001900","09001100 10001200 11301330 13001500 14001600 16001800 17301930",
            id,"Big Runs · "+paid+" · "+w("網上預約須提前 7 天","Book online 7 days ahead","オンライン予約は7日前まで"));
        case "hunter_mt":
          return pair("1212","0328",w("那須鹽原站","Nasushiobara Station","那須塩原駅"),name,
            weekend?"08100930 09501110":"08301000","16301745",id,free+" · "+reserve);
        case "minakami_kogen": {
          const liner=guide?.minakami(d);
          if (!liner) return null;
          return pair("1218","0404",w("上毛高原站","Jomo Kogen Station","上毛高原駅"),"Minakami Kogen Hotel",
            liner.out,liner.back,id,liner.fare+" · "+w("須網上預約","Book online","WEB予約制"));
        }
        case "tateshina_tokyu":
          return pair("1201","0331",w("茅野站東口","Chino Station East","茅野駅東口"),"Tateshina Tokyu Hotel",
            "10401121 13201401 14301511 17201801","09080950 11431225 12381320 15431625",id,w("酒店站下車","Hotel stop","ホテル下車"));
        case "fujimi_panorama":
          return pair("0101","0228",w("富士見站","Fujimi Station","富士見駅"),name,"09150925 10001010","15001510 17001710",id,operating);
        case "sahoro":
          if(!guide?.sahoroRail)return;
          return pair("1201","0401",w("新得站","Shintoku Station","新得駅"),"Sahoro Resort Hotel",
            d===date("0401")?"":guide.sahoroRail.inbound,guide.sahoroRail.outbound,id,
            w("只限酒店住客，前一天 17:00 前預約","Hotel guests only. Reserve by 17:00 the day before","宿泊者限定・前日17時までに予約"));
      }
    }
    return route;
  }
  const cache = new Map();
  function lookup(...args) {
    const lang = w("zh", "en", "ja");
    if (!cache.has(lang)) cache.set(lang, schedules());
    return cache.get(lang)(...args);
  }
  function match([out, back], start, end, missed = "", returned = "", plan = {}) {
    const left = out.filter((x) => x[0] > missed);
    // Keep both boarding points in the timetable. Prefer less waiting
    // when two departures connect to the same onward bus.
    const earliest = left.reduce(
      (a, b) => (!a || b[1] < a[1] || (b[1] === a[1] && b[0] > a[0]) ? b : a),
      undefined,
    );
    const go = left.filter(x => x[1] <= start).reduce((best,x) =>
      !best || x[0] > best[0] || (x[0] === best[0] && x[1] < best[1]) ? x : best, null) || earliest;
    const arrival = plan.direction === "back" ? plan.arrival : go?.[1];
    return {
      go,
      ret: back.find((x) => x[0] >= end && x[0] > returned && (!arrival || x[0] > arrival)),
      last: back.at(-1)?.[0],
    };
  }
  const key = (day, id) => day + "/" + id;
  // The two services overlap only between Hirafu and Hanazono. Keep one
  // round-trip service so the displayed last bus and alerts refer to the same stop.
  function chooseFree(day, id, p) {
    const n = nids.indexOf(id);
    if (
      p.mode !== "transit" ||
      (n !== 0 && n !== 1) ||
      (p.station !== -1 && p.station !== 1 - n)
    )
      return false;
    const options = [];
    for (const free of [true, false]) {
      const [min, max, , , runs] = lookup(id, id, day, p.station, free);
      if (day < min || day > max) continue;
      // Advancing a return must not switch the outbound service.
      const { go, ret } = match(
        runs,
        p.start,
        p.end,
        p.miss[0],
        p.direction === "back" ? p.miss[1] : "",
        p,
      );
      const needsGo = p.direction !== "back";
      const needsBack = p.direction !== "out";
      const score =
        (needsGo && !go ? 8 : 0) +
        (needsBack && (!ret || (needsGo && go && ret[0] <= go[1])) ? 4 : 0) +
        (needsGo && go && go[1] > p.start ? 2 : 0);
      options.push({ free, score, time: needsGo ? go?.[1] : ret?.[0] });
    }
    // Prefer a free ride if both meet the requested times. Otherwise show
    // the earliest alternative when the requested arrival is impossible.
    options.sort(
      (a, b) =>
        a.score - b.score ||
        (a.score || (p.direction === "back" ? p.miss[1] : p.miss[0])
          ? (a.time || "").localeCompare(b.time || "")
          : 0),
    );
    return options[0]?.free ?? false;
  }
  // Resolve all moves from one snapshot so swaps never overwrite each other.
  function remap(records, before, after, transport=false) {
    const old = new Map(before.map(t=>[t.id,t]));
    const result = {};
    for (const trip of after) {
      const previous = old.get(trip.id) || trip;
      const dest = key(trip.date,trip.resort);
      const src = key(previous.date,previous.resort);
      const value = records[src];
      if (!value) continue;
      // Stop choices, missed rides and manual times belong to the old route.
      result[dest] = transport && src!==dest
        ? {mode:value.mode,start:value.start,end:value.end} : value;
    }
    return result;
  }

  function cleanTransport(records,trips) {
    const validTime=v=>typeof v==="string" && /^(?:[01]\d|2[0-3]):[0-5]\d$/.test(v);
    const result={};
    for(const trip of trips){
      const ref=key(trip.date,trip.resort), value=records?.[ref];
      if(!value || !["transit","driving"].includes(value.mode))continue;
      const item={mode:value.mode};
      for(const field of ["start","end","manualOut","manualBack","manualLast"])
        if(validTime(value[field]) || value[field]==="")item[field]=value[field];
      for(const field of ["station","returnStation"])
        if(Number.isInteger(value[field]) && value[field]>=-1 && value[field]<points.length)item[field]=value[field];
      for(const field of ["confirmStop","confirmReturn"])
        if(typeof value[field]==="string" && /^[-\d.,:]{3,90}$/.test(value[field]))item[field]=value[field];
      if(Array.isArray(value.miss))item.miss=[0,1].map(i=>validTime(value.miss[i])?value.miss[i]:"");
      // Preserve field order so healthy records do not trigger recovery.
      result[ref]=Object.fromEntries(Object.keys(value).filter(k=>Object.hasOwn(item,k)).map(k=>[k,item[k]]));
    }
    return result;
  }
  function preferences(day, id, raw = personal.transport?.[key(day, id)] || {}) {
    if(typeof drivePlan!=="undefined")raw=drivePlan.travel(day,raw);
    let { from, to } = (
      typeof module === "undefined" ? lodging : require("./lodging.js")
    ).legs(personal.stays || [], day);
    // Airport transfers connect via the hotel, including the checkout morning.
    const flights=personal.driveDays?.[day];
    const airport=raw.mode==="transit"&&(flights?.flight||flights?.landing)&&typeof airportPlan!=="undefined"
      ?airportPlan.forDate(day):null;
    if(airport?.s.landing&&!from)from=to;
    if(airport?.s.flight&&!to)to=from;
    const first=direction=>({...leg(day,id,raw,from||to,direction),...(airport?.rows.length?{airport}:{})});
    if (from === to) return first("both");
    if (!from) return first("back");
    const out = first("out");
    if (to) {
      const info = out.mode === "transit" && lookup(id, id, day, out.station, out.free);
      const arrival = info && day >= info[0] && day <= info[1]
        ? match(info[4], out.start, out.end, ...out.miss).go?.[1] : undefined;
      out.returnPlan = leg(day, id, raw, to, "back", arrival);
    }
    return out;
  }
  function leg(day, id, raw, stay, direction, arrival) {
    stay=walkingStay(stay);
    const selected = direction === "back" ? raw.returnStation : raw.station;
    const manual =
      Number.isInteger(selected) &&
      points[selected] &&
      compatible(selected, nids.indexOf(id))
        ? selected
        : -1;
    const time = (v, f) => (/^([01]\d|2[0-3]):[0-5]\d$/.test(v) ? v : f);
    const p = {
      mode: raw.mode === "transit" ? "transit" : "driving",
      start: time(raw.start, "09:00"),
      end: time(raw.end, "16:00"),
      station: manual,
      direction, arrival,
      manual,
      miss: [time(raw.miss?.[0], ""), time(raw.miss?.[1], "")],
      manualOut: time(raw.manualOut, ""),
      manualBack: time(raw.manualBack, ""),
      manualLast: time(raw.manualLast, ""),
    };
    p.near = nearby(day,id,stay,p);
    if (manual < 0) p.station = p.near?.i ?? -1;
    p.unavailable = direction === "back" && nids.includes(id) && !p.near && manual < 0;
    if (p.mode === "transit" && (feeds[id] || hotelOptions.has(id))) {
      p.near = hotelStop(day, id, stay, direction, p) || null;
      p.station = p.near?.i ?? -1;
      if (direction === "back" && stay?.confirmed && !p.near) p.unavailable = true;
    }
    if (p.mode === "transit" && stay?.confirmed && Array.isArray(stay.pin) &&
        !p.unavailable && manual < 0 && !(p.near?.m <= 1000)) {
      const fixed = id === "appi" && direction === "back" ? null : furanoStops[id]?.[direction === "back" ? "back" : "out"] ||
        (hakubaPoles[id] ? spicy : departurePins[id]);
      if (p.near || !fixed || metres(stay.pin, fixed) > 1000) {
        const field = direction === "back" ? "confirmReturn" : "confirmStop";
        const token = stay.pin.join(",") + ":" + p.station;
        p.confirmation = {field, token};
        p.needsConfirmation = raw[field] !== token;
      }
    }
    return { ...p, free: chooseFree(day, id, p) };
  }
  function rideLine([a, b, l, exit, via], j, from, to, approx) {
    const est = approx ? "≈ " : "";
      if (via) {
        const transfer = w("安努普利", "Annupuri", "アンヌプリ");
        return (
          "<b>" +
          a +
          "</b> " +
          (j ? to : l) +
          " → <b>" +
          via[0] +
          "</b> " +
          transfer + " · " + w("等候 ", "Wait ", "待ち時間 ") +
          (clockMinutes(via[1])-clockMinutes(via[0])) + w(" 分鐘"," min","分") +
          "<br><b>" +
          via[1] +
          "</b> " +
          transfer +
          " → <b>" +
          b +
          "</b> " +
          (j ? from : to)
        );
      }
      const station = from + (exit ? " " + exit : "");
      return (
        "<b>" +
        a +
        "</b> " +
        (j ? to : station) +
        " → <b>" +
        est +
        b +
        "</b> " +
        (j ? station : to) +
        (l ? " · " + l : "")
      );
    }
  const walks = typeof module === "undefined"
    ? (typeof hotelWalks === "undefined" ? [] : hotelWalks) : require("./hotel-walks.js");
  // Match both platforms and the confirmed property. Never transfer a walking
  // estimate to a different hotel, a manual pin down the road or another service.
  function walkEstimate(id, day, feed, pin, back) {
    if (!feed?.variants?.[feed.calendar?.[day]] || !feed.returnPin) return;
    const row = walks.find(([resort, hotel, board, alight]) =>
      resort === id && metres(hotel,pin) <= 1 &&
      metres(board,feed.pin) <= 1 && metres(alight,feed.returnPin) <= 1);
    return row?.[back ? 5 : 4];
  }
  function walkHint(stay, stop, back, niseko, id, estimate) {
    const {pin,doorKind}=stay;
    // The hotel warns that its summer shortcut is impassable in winter.
    // A route generated by an external planner may still include that path.
    if (winterShortcutClosed(stay.propertyPin || pin))
      return '<small>'+w("冬季後方小路封閉，請向 Oak Forest 確認步行路線。","Winter shortcut closed. Ask Oak Forest for a walking route.","裏道は冬季通行不能。徒歩経路はオークフォレストへご確認ください。")+'</small>';
    const direct = metres(pin, stop);
    const [length,seconds,startGap,endGap] = estimate || [];
    // A path shorter than the separation of the pins may omit the entire
    // approach to the road. Never present that as a door-to-stop duration.
    const routed = seconds > 0 && length >= direct && Math.max(startGap,endGap) <= 50;
    const m = routed ? Math.round(length) : direct;
    const dist = typeof state !== "undefined" && state.unit === "imperial"
      ? (m < 305 ? Math.round(m * 3.28084) + " ft" : (m / 1609.344).toFixed(1) + " mi")
      : m < 1000 ? m + " m" : (m / 1000).toFixed(1) + " km";
    const destination=(back ? pin : stop).join(",");
    const walk = lodging.directions((back ? stop : pin).join(","), destination, "walking");
    // Omit the origin so the Maps app can use its own location permission.
    const live="https://www.google.com/maps/dir/?"+new URLSearchParams({api:"1",destination,travelmode:"walking",dir_action:"navigate"});
    const originLabel=doorKind==="personal"?w("自訂入口","Your entrance","指定入口"):
      doorKind==="main"?w("酒店正門","Main entrance","正面玄関"):
      w("住宿標記，請核對入口","Lodging pin, check entrance","宿のピン・入口要確認");
    const navigate=back?w("由目前位置行返住宿","Walk to lodging from here","現在地から宿へ"):
      w("由目前位置行去站牌","Walk to stop from here","現在地から乗り場へ");
    let credit = feeds[id] || id === "sapporo_bankei" ? "GTFS" : niseko
      ? '<a href="https://ckan.hoda.jp/dataset/24d1dd70-5395-4d6b-b41f-0d83e8eabdb9" target="_blank" rel="noreferrer">Niseko Bus / HODA</a>'
      : '<a href="https://gtfs-data.jp/" target="_blank" rel="noreferrer">GTFS-data.jp</a>';
    if (id === "appi") credit = '<a href="https://www.openstreetmap.org/node/14188768690" target="_blank" rel="noreferrer">© OpenStreetMap</a>';
    else if (furanoStops[id]) credit = '<a href="https://ckan.hoda.jp/dataset/24d1dd70-5395-4d6b-b41f-0d83e8eabdb9" target="_blank" rel="noreferrer">Furano Bus / HODA</a> · <a href="https://creativecommons.org/licenses/by/4.0/" target="_blank" rel="noreferrer">CC BY 4.0</a>';
    else if (mlitPins[id]) credit = '<a href="https://nlftp.mlit.go.jp/ksj/gml/datalist/KsjTmplt-P11-v3_0.html" target="_blank" rel="noreferrer">国土数値情報（バス停留所）国土交通省・加工</a>';
    else if (id === "nakayama_toge") credit = '<a href="https://developer.odpt.org/terms/data_basic_license.html" target="_blank" rel="noreferrer">道南バス · ODPT</a>';
    else credit += ' <a href="https://creativecommons.org/licenses/by/4.0/" target="_blank" rel="noreferrer">CC BY 4.0</a>';
    const minutes = Math.max(1, Math.round(seconds / 60));
    const detail = routed
      ? w("步行約 "+minutes+" 分鐘", "About "+minutes+" min on foot", "徒歩約"+minutes+"分") + " · " + dist
      : w("約直線距離", "Approx. straight-line distance", "直線距離 約") + " " + dist;
    const gaps = estimate && !routed;
    const warning = gaps
      ? w("路線未接到入口或站牌，請核對實際走法。","Path may miss the entrance or stop. Check access.","入口や停留所までの経路を確認してください。")
      : routed ? w("由道路估算，未確認冬季通行。","Road-based estimate. Winter access unconfirmed.","道路上の推定です。冬季通行は未確認です。") : "";
    const label = back ? w("步行回住宿", "Walk back to lodging", "宿まで歩く") : w("步行到車站", "Walk to stop", "乗り場まで歩く");
    const attribution = routed ? ' · <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">OSRM · © OpenStreetMap</a>' : "";
    return '<div class="walk-links"><small>'+originLabel+" · "+detail+'</small>'+
      '<a href="'+walk+'" target="_blank" rel="noreferrer">'+label+' ↗</a>'+
      '<a href="'+live+'" target="_blank" rel="noreferrer">'+navigate+' ↗</a></div>'+
      '<small>'+credit+attribution+'</small>'+
      (warning ? "<small>"+warning+"</small>" : "") +
      (direct > 1000 ? "<small>" + w("距離較遠，請確認前往車站的交通。","Check transport to this stop before leaving.","停留所までの交通手段をご確認ください。") + "</small>" : "");
  }
  // Display only. These departures must never enter arrival matching or reminders.
  // References to transfer hubs must not enter lookup(), daily picks or automatic alerts.
  // Kuma lists departure times only. The route via Yokodori remains a separate option.
  const kumaDay = new Set(["12-29","12-30","01-02","01-03","01-09","01-10","01-11","01-16",
    "01-17","01-23","01-24","01-30","01-31","02-06","02-13","02-14","02-20","02-21","02-27","02-28"]);
  function referenceAccess(id, day, viaHub = false) {
    if(id==="sky_valley"&&day>="2026-12-26"&&day<="2027-03-14")return {
      title:w("新大阪站南側巴士停車場 ↔ Sky Valley","Shin-Osaka south bus park ↔ Sky Valley","新大阪駅南側バス駐車場 ↔ スカイバレイ"),
      note:w("預約制即日來回 ¥6,300–8,500，不包雪票。請先確認當日有團及有位。",
        "Reserved day tour ¥6,300–8,500 excluding lift pass. Check the departure calendar and seats.",
        "日帰りバスのみ・要予約 ¥6,300～8,500。設定日・空席をご確認ください。"),
      out:"07:30 → "+w("約","around ","約")+"10:20",back:"16:20 → "+w("約","around ","約")+"19:30",
      url:"https://www.limonbus.com/booking_proc_snk_sh/limon/main/detail?XCD=757883&amp;CODE1=HS&amp;CODE2=2026&amp;CODE3=B00000"
    };
    if(id==="eniwa"&&day>="2027-01-04"&&day<="2027-02-14"){
      const runs=day<="2027-01-13"||[0,6].includes(new Date(day+"T00:00Z").getUTCDay())||day==="2027-02-11";
      return {
        title:w("恵庭市學生接駁車","Eniwa student shuttle","恵庭市学生シャトル"),
        note:runs?w("雪場開放後，只限學生及帶隊人員。","Only for students and their chaperones once the resort opens.","開設後、児童・生徒・学生と引率者が対象。"):
          w("當日沒有學生接駁車。","No student shuttle on this date.","この日は学生シャトルの運行なし。"),
        url:"https://www.city.eniwa.hokkaido.jp/kurashi/kosodate_kyoiku/sports/sportsshisetsu/7967.html"
      };
    }
    if(id==="ishikari_heigen"&&day>="2026-12-01"&&day<="2027-03-31")return {
      title:w("石狩平原滑雪學校接送","Ishikari Heigen ski school shuttle","石狩平原スキー学校送迎"),
      note:w("只限滑雪學校學生，免費，須預約，限 8 人。","Ski school students only. Free, 8 seats, advance booking required.","スキー学校生限定。無料・定員8名・完全予約制。"),
      url:"https://www.ishikari-heigen-ski.net/bus"
    };
    if(id==="wing_hills" && !departureTable(id,day))return {
      title:w("名古屋來回套票","Nagoya day return","名古屋発日帰り"),
      note:w("未確認當日有車，請查出發日曆。","No confirmed trip for this date. Check the calendar.","この日の運行は未確認です。出発日をご確認ください。"),
      url:"https://winghills.net/access/"
    };
    if (id === "sanlaiva" && day >= "2027-02-02" && day <= "2027-02-24") {
      const closed = new Date(day+"T00:00:00Z").getUTCDay() === 1;
      return {
        title:w("登別溫泉 ↔ Sanlaiva 滑雪場","Noboribetsu Onsen ↔ Sanlaiva","登別温泉 ↔ サンライバスキー場"),
        note:closed ? w("星期一停駛。","No Monday service.","月曜運休。") :
          w("免費，每班 10 位。1 月 3 日起接受預約，來回須於前一日 15:00 前分開預約。","Free, 10 seats per trip. Bookings open Jan 3. Reserve each direction separately by 15:00 the previous day.","無料・各便10名。1月3日受付開始。前日15時までに往復それぞれ要予約。"),
        out:closed ? "" : "08:50 → 09:10 · 09:50 → 10:10",
        back:closed ? "" : "14:10 → 14:30 · 15:10 → 15:30",
        url:"https://www.city.noboribetsu.lg.jp/article/2026120100039/"
      };
    }
    if (id==="unazuki") return {
      title:w("宇奈月溫泉站步行約 5 分鐘至第 1 雙人纜車","About 5 min on foot from Unazuki Onsen Station to Pair Lift 1","宇奈月温泉駅から第1ペアリフトまで徒歩約5分"),
      note:w("請先確認雪場開放及纜車運行狀況。","Check opening and lift status before travel.","営業状況とリフト運行をご確認ください。"),
      url:"https://www.unazuki-snowpark.com/"
    };
    if (id==="sayama") return {
      title:w("由西武球場前站步行到雪場","Walk from Seibu-Kyujomae Station","西武球場前駅から徒歩"),
      url:"https://www.seibu-leisure.co.jp/ski_web/access/index.html"
    };
    if (day>="2026-12-01" && day<="2027-03-31") {
      if (id==="shichinohe") return {
        title:w("七戶町社區巴士 · 左組待機所","Shichinohe community bus · 左組待機所","七戸町コミュニティバス · 左組待機所"),
        note:w("只限部分星期一、三、五。下午沒有返回七戶廳舍的班次，請另安排回程。",
          "Selected Mondays, Wednesdays and Fridays only. No afternoon return to Shichinohe Town Office. Arrange other transport.",
          "月・水・金の一部のみ。午後は役場七戸庁舎方面への復路便がありません。別途お帰りの手段が必要です。"),
        url:"https://www.town.shichinohe.lg.jp/"
      };
      if (id==="hida_takayama") return {
        title:w("高山濃飛巴士中心 ↔ 乘鞍青少年交流之家","Takayama Nohi Bus Center ↔ Norikura Youth Center","高山濃飛バスセンター ↔ 乗鞍青少年交流の家"),
        note:w("岩滝線來回班次只相隔 2 分鐘，請另安排回程。","The Iwataki bus turns back after only 2 minutes. Arrange a separate return.","岩滝線は到着から折り返しまで2分のみ。別途お帰りの手段が必要です。"),
        url:"https://www.city.takayama.lg.jp/kurashi/1000023/1000126/1001162.html"
      };
      if (id==="miyagi_zao_shiroishi") {
        // Opening postponed on Dec 16. No automatic trips until dates are confirmed.
        const weekday=new Date(day+"T00:00:00Z").getUTCDay();
        const scheduled=[0,6].includes(weekday) || holidays.includes(day) ||
          (day>="2026-12-28" && day<="2027-01-05") ||
          (day.startsWith("2027-03") && [2,3,5].includes(weekday));
        return {
          title:w("JR 白石藏王站免費接駁（參考）","JR Shiroishi-Zao free shuttle (provisional)","JR白石蔵王駅無料送迎（参考）"),
          note:w("開業延期，請先確認運行日。提前兩星期開始電話預約。","Opening delayed. Confirm operation. Phone bookings open two weeks ahead.","オープン延期。運行日要確認。2週間前から電話予約。")+" 0224-24-8111",
          out:scheduled?"08:50 → 09:40":"",back:scheduled?"15:30 → 16:30":"",url:access[id]
        };
      }
      if (id==="romance_no_kamisama" || id==="takahata" || (id==="ushidake" && !supplemental(id,-1,day))) {
        const delayed=w("開業日期有變，請先向雪場確認。以下為參考班次。","Opening dates changed. Confirm service with the resort. Provisional times only.","営業開始日変更。運行状況はスキー場にご確認ください。参考時刻です。");
        if(id==="romance_no_kamisama")return {
          title:w("飯山站千曲川口 4 號站","Iiyama Station Chikumagawa Exit Bay 4","飯山駅千曲川口4番"),note:delayed,
          out:"08:40 → 09:00 · 10:05 → 10:25 · 11:00 → 11:20 · 15:30 → 15:50",
          back:"07:50 → 08:10 · 08:50 → 09:10 · 09:45 → 10:05 · 14:20 → 14:40 · 16:20 → 16:40 · 17:20 → 17:40",
          url:"https://kijimadaira-ski.com/access/"
        };
        if(id==="takahata")return {
          title:w("會津田島站前 ↔ 高畑","Aizu-Tajima Station ↔ Takahata","会津田島駅前 ↔ 高畑"),note:delayed,
          out:"10:00 → 11:15 · 14:20 → 15:35",back:"07:37 → 09:00 · 12:47 → 14:10",url:"https://aizu.busget.fukushima-koutu.co.jp/fromto/result/387/536/"
        };
        return {title:w("越中八尾站 ↔ 牛岳（星期日及假日）","Etchu-Yatsuo ↔ Ushidake (Sundays and holidays)","八尾駅 ↔ 牛岳（日祝）"),
          note:w("請查當日臨時班表及雪場營業狀況。","Check the special timetable and opening status.","臨時便と営業状況をご確認ください。"),
          out:"",back:"",url:"https://www.city.toyama.lg.jp/_res/projects/default_project/_page_/001/014/152/r8usidake.pdf"};
      }
      if (id==="yogo_yap") {
        // Planned only. Dec 24 notice defers bookings until opening is confirmed.
        const holiday=[0,6].includes(new Date(day+"T00:00:00Z").getUTCDay()) || holidays.includes(day);
        return {
          title:w("JR 木之本站西口 ↔ YAP（參考班次）","JR Kinomoto West Exit ↔ YAP (provisional)","JR木ノ本駅西口 ↔ YAP（予定）"),
          note:w("開業日確定後才接受預約。請先確認當日班次及座位。","Bookings open after the opening date is confirmed. Check service and seats for your date.","オープン日確定後に予約開始。運行日と空席を要確認。"),
          out:holiday?"08:45 → 09:25":"09:15 → 09:55", back:holiday?"15:00 → 15:40":"15:25 → 16:05",
          url:"https://yogo-resort.ticket.smarthello.jp/bdce3a9fab2040078abcc9969824254d"
        };
      }
      if (id==="snow_cruise_onze") return {
        title:w("JR 錢函站 ↔ OnZe 免費接駁","JR Zenibako ↔ OnZe free shuttle","JR銭函駅 ↔ オーンズ無料送迎"),
        note:w("營業日約每 15–20 分鐘一班，滿座或停業時未必有車。","About every 15–20 min on operating days, subject to capacity.","営業日のみ約15〜20分間隔。満車時は乗車不可。"),
        out:"09:00 – 20:30", back:w("尾班車 22:00","Last departure 22:00","最終 22:00"),
        url:"https://onze.jp/bus/"
      };
      if (id==="iwaki") return {
        title:w("新青森站／青森機場 ↔ 青森 Spring","Shin-Aomori Station / Aomori Airport ↔ Aomori Spring","新青森駅・青森空港 ↔ 青森スプリング"),
        note:w("滑雪旅遊接駁車須預約。","Ski tour shuttle requires advance booking.","スキーツアーバスは完全事前予約制です。"),
        url:access[id]
      };
    }
    if (id==="yunomaru") return {
      title:w("佐久平站定期巴士已取消，雪場建議乘搭的士。","The scheduled bus from Sakudaira Station has ended. The resort recommends a taxi.","佐久平駅からの定期バスは廃止。タクシーをご利用ください。"),
      url:access[id]
    };
    if (id==="ipponsugi" || id==="tayama") return {
      title: id==="ipponsugi"
        ? w("越後湯澤站步行約 3 分鐘","About 3 min on foot from Echigo-Yuzawa Station","越後湯沢駅から徒歩約3分")
        : w("JR 田山站步行約 15 分鐘","About 15 min on foot from JR Tayama Station","JR田山駅から徒歩約15分"),
      url: access[id]
    };
    if (day<"2026-12-01" || day>"2027-03-31") return;
    if (["oze_iwakura","ogna_hotaka"].includes(id) && day>="2026-12-19" && day<="2027-03-28") return {
      title: w("巴士總站新宿 ↔ 道之驛尾瀨片品","Busta Shinjuku ↔ Oze Katashina roadside station","バスタ新宿 ↔ 道の駅尾瀬かたしな"),
      note: w("只到轉車站。前一天 15:00 前購票，購票時須分別預約來回免費接駁。雪場休業日沒有接駁。",
        "Transfer required. Buy by 15:00 the previous day and book each free shuttle leg at purchase. No shuttle on closed days.",
        "乗換が必要です。前日15時までの購入時に往復の送迎を別々に予約。休業日は送迎なし。"),
      out:"07:35 → 11:15", back:"16:00 → 19:45", url:"https://kan-etsu.net/publics/index/82/"
    };
    if (id==="kuma_ski") {
      const md=day.slice(5);
      if(!viaHub && kumaDay.has(md)){
        const night=["01-09","01-23","02-13","02-27"].includes(md);
        return {title:w("松山市站 ↔ 久萬（只有開車時間）","Matsuyama City Station ↔ Kuma (departures only)","松山市駅 ↔ 久万（発車時刻のみ）"),
          note:w("來回須分別網上預約，單程 ¥500。","Book each leg separately online. ¥500 one way.","往復別々にウェブ予約。片道500円。"),
          out:night?"07:00 · 10:00 · 17:00":"07:00 · 10:00",back:night?"15:00 · 18:00 · 21:30":"15:00 · 18:00",
          url:"https://kumax.co.jp/page/topics/topics-2.html",alternative:true};
      }
      const weekday=![0,6].includes(new Date(day+"T00:00:00Z").getUTCDay()) && !holidays.includes(day)
        && !(day>="2026-12-29" && day<="2027-01-03");
      return {
        title:w("JR 松山站 ↔ 橫通","JR Matsuyama ↔ Yokodori (横通)","JR松山駅 ↔ 横通"),
        note:w("僅列巴士路段。到橫通致電 0892-21-0100 安排免費接駁，回程請另約。",
          "Bus leg only. Call 0892-21-0100 at Yokodori for free pickup. Arrange the return shuttle separately.",
          "路線バス区間のみ。横通で0892-21-0100へ電話して無料送迎を依頼。復路も要確認。"),
        out:"06:30 → 07:36 · 08:10 → 09:16 · 10:00 → 11:06 · 12:00 → 13:06 · 14:00 → 15:06 · 15:20 → 16:26 · 18:00 → 19:06"+(weekday?" · 19:00 → 20:06":""),
        back:"06:39 → 07:50 · 08:29 → 09:40 · 09:59 → 11:10 · 11:49 → 13:00 · 13:49 → 15:00 · 15:59 → 17:10 · 17:09 → 18:20"+(weekday?" · 19:49 → 21:00":""),
        pickup:true,url:"https://www.jr-shikokubus.co.jp/businfo/rosen/timetable_kumakogen.pdf"
      };
    }
  }
  function accessCard(row,p) {
    const link=(url,label)=>' <a target="_blank" rel="noreferrer" href="'+url+'">'+label+' ↗</a>';
    return '<section class="departures-only"><strong>'+row.title+'</strong>'+
      (row.note?'<p>'+row.note+'</p>':'')+
      (row.out && p.direction!=="back"?'<p>'+w("去程","Outbound","往路")+' · '+row.out+'</p>':'')+
      (row.back && (p.direction!=="out"||p.returnPlan)?'<p>'+w("回程","Return","復路")+' · '+row.back+'</p>':'')+
      link(row.url,w("官方資料","Official details","公式情報"))+
      (row.pickup?link(access.kuma_ski,w("接駁","Pickup","送迎")):"")+'</section>';
  }
  function muicaPublic(day){
    return [0,6].includes(new Date(day+"T00:00:00Z").getUTCDay()) || holidays.includes(day) ||
      (day>="2026-12-26" && day<="2027-01-06");
  }
  function departureTable(id, day) {
    if(id==="amihari_onsen")return guide?.amihari(day);
    if(id==="muica" && day>="2026-12-24" && day<="2027-03-28")return {
      title:w("六日町站東口 ↔ Muica 溫泉酒店","Muikamachi East ↔ Muica Onsen Hotel","六日町駅東口 ↔ むいか温泉ホテル"),
      note:muicaPublic(day)?w("免費，當日毋須預約。","Free. No booking needed today.","無料・この日は予約不要。"):
        w("只限 Muica 溫泉酒店住客，前一天或之前電話預約。","Muica Onsen Hotel guests only. Call by the previous day.","むいか温泉ホテル宿泊者限定・前日までに電話予約。"),
      out:"08:50 09:40 11:10 12:50 13:50 14:50 15:50",
      back:"08:25 09:10 10:30 12:10 13:05 14:20 15:05 16:05 17:00",
      url:access.muica
    };
    if(id==="wing_hills" && day.startsWith("2027-02-") &&
        [1,2,3,4,5,8,9,10,12,15,16,17,18,19,22,24,25,26].includes(Number(day.slice(-2))))return {
      title:w("名古屋站太閤通口 ↔ Wing Hills","Nagoya Taiko-dori exit ↔ Wing Hills","名古屋駅太閤通口 ↔ ウイングヒルズ"),
      note:w("須網上預訂即日來回套票 ¥3,000，07:10 集合。","Book the ¥3,000 day return online. Meet at 07:10.","日帰り往復 ¥3,000・事前WEB予約限定・07:10集合。"),
      out:"07:30",back:"16:00",booking:true,url:"https://www.sanq-tripal.com/item/ski/daytrip/ski_bus.php?eid=00378"
    };
    if (id==="karuizawa" && day>="2026-10-31" && day<="2027-03-31") {
      const autumn=day<="2026-11-29";
      if (autumn && ![0,6].includes(new Date(day+"T00:00:00Z").getUTCDay()) &&
          !["2026-11-03","2026-11-23"].includes(day)) return;
      if (!autumn && day<"2026-12-05") return;
      return {
        title:w("輕井澤站南口 ↔ 輕井澤王子滑雪場","Karuizawa Station South Exit ↔ Prince Hotel Ski Resort","軽井沢駅南口 ↔ 軽井沢プリンスホテルスキー場"),
        note:w("免費接駁車","Free shuttle","無料シャトルバス"),
        out:(autumn?"":"07:40 ")+"08:15 08:50 09:10 10:00 10:20 10:40 11:10",
        back:day>="2026-12-19"?"14:00 14:30 14:40 15:00 15:20 15:40 16:00 16:20 16:40 17:00 17:20 17:40":
          "15:00 15:20 15:40 16:00 16:20 16:40 17:00"+(autumn?"":" 17:20"),
        url:"https://www.princehotels.co.jp/ski/karuizawa/files/shuttlebus.pdf"
      };
    }
    if (id==="palcall_tsumagoi" && day>="2026-12-23" && day<="2027-03-31") return {
      title:w("輕井澤站 ↔ Palcall 酒店","Karuizawa Station ↔ Palcall Hotel","軽井沢駅 ↔ パルコールホテル"),
      note:w("只限住客，至少提前 48 小時預約，以確認電郵為準。請核對當日班次。",
        "Hotel guests only. Book at least 48 hours ahead. Check date and confirmation email.",
        "宿泊者限定。48時間前までに予約し、運行日と確認メールをご確認ください。"),
      out:"09:10 10:30 12:00 13:00 14:30 15:00 16:30 18:10", back:"07:30",url:access[id]
    };
    if (id === "kusatsu" && day >= "2026-12-18" && day <= "2027-04-04") return {
      title: w("草津溫泉巴士總站 9 號旁 ↔ 雪場 P4","Kusatsu Onsen Terminal beside bay 9 ↔ Ski area P4","草津温泉バスターミナル9番線横 ↔ スキー場第4駐車場"),
      note: w("免費，惡劣天氣可能停駛。","Free. May be suspended in bad weather.","無料・悪天候時は運休の場合あり。"),
      out: "09:00 09:30 10:00 10:30 11:00 11:30 12:00 13:00 13:30 14:00 14:30 15:00 15:30 16:00 16:30",
      back: "09:15 09:45 10:15 10:45 11:15 11:45 12:45 13:15 13:45 14:15 14:45 15:15 15:45 16:15 16:45",
      url: "https://www.932-onsen.com/bea75ada8489132bbceb99f00999859ebc3c4cd2.pdf",
    };
    if (day < "2026-12-01" || day > "2027-03-31") return;
    const weekday = new Date(day + "T00:00:00Z").getUTCDay();
    const weekend = weekday === 6 || weekday === 0 || holidays.includes(day);
    // Sendai Route 10 publishes both departures but not stop-to-stop arrivals.
    if (id === "izumigatake" && day >= "2026-12-19" && day <= "2027-03-28" && day !== "2027-01-01") {
      const extended = weekend || (day >= "2026-12-29" && day <= "2027-01-03");
      return {
        title:w("泉中央站 2 號站 ↔ 泉岳自然交流館","Izumi-Chuo bay 2 ↔ Izumigatake Shizen Fureai-kan","泉中央駅2番 ↔ 泉岳自然ふれあい館"),
        note:extended
          ? w("10 號線，來回均用縣道臨時站。","Route 10. Use the temporary road stop in both directions.","10系統。往復とも県道の臨時停留所。")
          : w("10 號線，使用大停車場出入口站。","Route 10. Use the main car park entrance stop.","10系統。大駐車場出入口の停留所。"),
        out:extended ? "07:15 08:20 10:30 13:30" : "07:15 10:10 13:50 15:55",
        back:extended ? "08:50 11:05 12:55 16:05 17:05" : "08:30 11:15 15:10 17:05",
        url:"https://www.navi.kotsu.city.sendai.jp/dia/bustime/bus/result.cgi?FreeSelectCode=1155&FreeSelectSeq=*&FreeNoribaName="
      };
    }
    if (id === "greenpia_onuma") return {
      title:w("新函館北斗站北口 ↔ 綠色廣場大沼","Shin-Hakodate-Hokuto North Exit ↔ Greenpia Onuma","新函館北斗駅北口 ↔ グリーンピア大沼"),
      out:"11:00 12:25 14:05 15:30", back:"10:00 13:20 16:30",
      note:w("只限住客，接車須於前一日 18:00 前預約。","Guests only. Book pickup by 18:00 the day before.","宿泊者専用。迎えは前日18時までに要予約。"),
      url:"https://www.gp-onuma.com/access/",
    };
    if (id === "maiko" && day >= "2026-12-25" && day <= "2027-03-28") {
      const extra = weekend || (day >= "2026-12-29" && day <= "2027-01-01");
      const spring = day >= "2027-03-23";
      return {
        title:w("越後湯澤站 ↔ 舞子即日滑雪中心","Echigo-Yuzawa Station ↔ Maiko Day Ski Center","越後湯沢駅 ↔ 舞子日帰りスキーセンター"),
        out:spring?"08:10 08:40 09:10 09:40 10:10 11:00":(extra?"07:50 ":"")+"08:10 08:30 08:50 09:10 09:30 09:50 10:30 11:30",
        back:spring?"14:00 15:00 15:30 16:00 16:30 17:00":"13:30 14:30 15:30 16:00 16:20 16:40 17:00 17:20 17:40"+(extra?" 18:10":""),
        note:w("B 線，往吊車站。","Route B to the gondola.","B便・ゴンドラ方面。"),
        url:"https://www.maiko-resort.com/pdf/bus_b_2026.pdf",
      };
    }
    if (id === "fujiten" && day >= "2026-12-25" && day <= "2027-02-28") return {
      title: w("河口湖站前富士觀光開發大樓 ↔ Fujiten","Fuji Kanko Kaihatsu building opposite Kawaguchiko Station ↔ Fujiten","河口湖駅前・富士観光開発ビル ↔ ふじてん"),
      out:"09:50 11:15", back:"15:45 16:45",
      note:w("當日 08:30 前預約，視雪場營業情況運行。","Book by 08:30 on the day. Subject to resort opening.","当日8:30までに予約。営業状況により変更あり。"),
      url:"https://www.fujikanko-travel.jp/en/fujiten-shuttle_bus/",
    };
    if (id === "saku_parada" && day >= "2026-12-19" && day <= "2027-03-22") {
      const extra = weekend || (day >= "2026-12-30" && day <= "2027-01-03");
      return {
        title:w("JR 佐久平站 ↔ 北 Parada","JR Sakudaira Station ↔ North Parada","JR佐久平駅 ↔ 北パラダ"),
        out:extra ? "08:00 08:35 09:20 10:10" : "08:35 09:20",
        back:extra ? "15:00 16:00 17:00" : "16:00 17:00",
        note:w("免費車站接駁車。","Free station shuttle.","無料駅シャトル。"),url:access[id],
      };
    }
    if (id === "listel" && day <= "2027-03-15") return {
      title:w("豬苗代站 ↔ Listel 酒店 Wing Tower","Inawashiro Station ↔ Listel Wing Tower","猪苗代駅 ↔ リステル・ウイングタワー"),
      out:"09:15 10:05 11:00 12:05 14:05 15:00 16:05 17:00",back:"08:35 09:35 10:30 11:30 13:30 14:30 15:30 16:30",
      note:w("免費，前日 17:00 前預約。無預約或酒店休館日停駛。","Free. Reserve by 17:00 the day before. No service without bookings or on hotel closure days.","無料・前日17時までに要予約。予約なし・休館日は運休。"),
      url:"https://www.listel-inawashiro.jp/access/",
    };
    if (id === "kawaba" && day >= "2026-12-19" && day <= "2027-03-22") return {
      title: w("川場田園廣場 P4 ↔ 川場滑雪場","Kawaba Denen Plaza P4 ↔ Kawaba Ski Resort","川場田園プラザ第4駐車場 ↔ 川場スキー場"),
      note: w("免費停車場接駁車，上毛高原站接駁須另訂套票。","Free parking shuttle. Book the Jomo-Kogen Station package separately.","無料駐車場シャトル。上毛高原駅発は別途プラン予約が必要です。"),
      out: weekend ? "08:00 09:00 10:00 11:00 12:00 13:00" : "08:00 09:00 10:00 11:00 13:00",
      back: weekend ? "13:00 14:00 15:00 15:30 16:00 16:30 17:00" : "14:00 15:30 17:00",
      url: access[id],
    };
    if (id === "biwako" && day >= "2026-12-07") {
      const peak = weekend || (day >= "2026-12-29" && day <= "2027-01-03");
      return {
        title: w("JR 志賀站 ↔ 琵琶湖 Valley","JR Shiga Station ↔ Biwako Valley","志賀駅 ↔ びわ湖バレイ"),
        note: w("只限營業日，07:39 只限滑雪場開放日。","Operating days only. 07:39 runs only when skiing is open.","営業日のみ。7:39はスキー場営業日のみ。"),
        out: peak ? "07:39 08:11 08:28 08:57 09:21 09:43 09:58 10:26 10:50 11:10 11:43 12:13 12:46 13:23 14:13 14:46 15:13" : "08:10 09:00 09:44 10:26 11:10 11:46 12:46 13:46 14:46 15:29",
        back: peak ? "09:17 09:41 10:03 10:18 10:46 11:10 11:28 12:01 12:31 13:04 13:43 14:31 14:46 15:06 15:33 16:02 16:15 16:34 16:49 17:17 17:35" : "10:04 10:46 11:28 12:06 13:06 14:06 15:06 16:05 16:47 17:35",
        url: "https://www.biwako-valley.com/wordpress/wp-content/uploads/2026/12/2026～2027W_江若バス時刻表.pdf",
      };
    }
    if (id === "yuzawa_park") return {
      title: w("越後湯澤站東口 ↔ 湯澤 Park 酒店","Echigo-Yuzawa East ↔ Yuzawa Park Hotel","越後湯沢駅東口 ↔ 湯沢パークホテル"),
      note: w("冬季參考班表，請確認當日運行。免費，毋須預約。","Winter reference. Confirm service for your date. Free, no booking.","冬季参考時刻。運行日をご確認ください。無料・予約不要。"),
      out: "08:20 09:15 09:50 10:30 11:00 11:40 13:05 14:05 15:05 16:05 17:00 17:30 18:05",
      back: "08:00 09:00 09:30 10:10 10:45 11:25 12:45 13:45 14:45 15:45 16:45 17:15 17:45",
      url: access[id],
    };
    if (id === "nakazato_snow_wood" && day >= "2026-12-19") {
      const md = day.slice(5);
      const late = weekday === 5 || weekday === 6 || md >= "12-20" || md <= "01-05" ||
        ["01-10","02-11","02-21","03-21"].includes(md);
      const peak = md >= "12-25" || md <= "01-05" || (md >= "01-08" && md <= "01-11") ||
        (md >= "01-15" && md <= "02-28") || (md >= "03-05" && md <= "03-07") ||
        (md >= "03-12" && md <= "03-14") || (md >= "03-20" && md <= "03-22");
      const times = (normal,extra,last) =>
        [normal, peak && extra, late && last].filter(Boolean).join(" ").split(" ").sort().join(" ");
      return {
        title: w("越後湯澤站西口案內所 ↔ Angel Grandia 酒店","Echigo-Yuzawa West information office ↔ Angel Grandia Hotel","越後湯沢駅西口案内所 ↔ エンゼルグランディア"),
        note: w("酒店接駁車，先到先得。非住客請先確認乘車資格。","Hotel shuttle, first come first served. Non-guests should confirm eligibility.","ホテル送迎・先着順。ご宿泊以外の方は利用条件をご確認ください。"),
        out: times("08:30 09:00 09:30 10:00 10:30 11:00 11:30 12:00 13:30 14:00 14:30 15:00 15:30 16:00 16:30 17:00 18:00 18:30 19:30 20:30","10:15 11:15 12:15 13:15 16:15 17:15","21:30"),
        back: times("08:30 09:30 10:00 10:30 11:00 11:30 13:00 13:30 14:00 14:30 15:00 15:30 16:00 16:30 17:30 18:00 19:00 20:00","09:45 10:45 11:45 12:45 13:45 15:45 16:45 17:45","21:00"),
        url: "https://www.angel-g.co.jp/access/",
      };
    }
    const seymour = id === "hakusan_seymour";
    if ((seymour || id === "ichirino") && day >= "2026-12-26" && day <= "2027-03-14" &&
        (day < "2026-12-30" || day > "2027-01-03") &&
        (weekday === 0 || weekday === 6 || ["2027-01-11","2027-02-11","2027-02-23"].includes(day))) {
      return {
        title: w("北陸鐵道 · 金澤站西口 3 號 ↔ ","Hokutetsu · Kanazawa West Bay 3 ↔ ","北陸鉄道・金沢駅西口③ ↔ ") +
          (seymour ? w("白山 Seymour","Seymour","セイモア") : w("一里野","Ichirino","一里野")),
        note: w("請確認雪場營業及巴士運行狀況。","Check resort opening and service status.","営業・運行状況をご確認ください。"),
        out: seymour ? "07:55" : "07:30", back: "16:30",
        url: "https://www.sam-hakusan.com/common/pdf/bus-tour2026-2027.pdf",
      };
    }
  }
  function departuresOnly(row, outbound, returning) {
    const label = w("只有開車時間","Departures only","発車時刻のみ");
    const last = row.back.split(" ").at(-1);
    return '<section class="departures-only"><strong>' + label + '</strong><p>' + row.title +
      '</p><small>' + row.note + ' <a target="_blank" rel="noreferrer" href="' + row.url + '">' +
      (row.booking?w("前往預約","Book with operator","予約サイト"):w("官方班表","Timetable","公式時刻表")) + ' ↗</a></small>' +
      (outbound ? '<p>' + w("去程","Outbound","往路") + ' · ' + row.out + '</p>' : '') +
      (returning ? '<p>' + w("回程","Return","復路") + ' · ' + row.back + '</p><b>' +
        w("本線尾班回程","Last return on this service","この路線の復路最終便") + ' · ' + last + '</b>' : '') +
      '</section>';
  }
  function returnStopName(id, from, station, day) {
    if (day && supplemental(id,station,day)) return from;
    if (id === "appi") return w("盛岡站西口","Morioka West","盛岡駅西口");
    const stop = imported.get(id)?.returnStop;
    if (stop) return w(stop.zh, stop.en, stop.ja);
    if (id === "nakayama_toge") return w("札幌站前（北2西3）","Sapporo Station (Kita 2 Nishi 3)","札幌駅前（北2西3）");
    return from;
  }
  // Show partial timetables even before a ski day is committed. Never
  // fabricate arrival times to make these eligible for ranking.
  function referenceOnly(id,day,p){
    const access=referenceAccess(id,day);
    if(access) return {reason:"reference",html:accessCard(access,p)};
    const row=departureTable(id,day);
    if(!row) return;
    const back=p.direction!=="out" || !!p.returnPlan;
    return {reason:"departures",time:back?row.back.split(" ").at(-1):"",
      html:departuresOnly(row,p.direction!=="back",back)};
  }
  function timetable(date, r, p, miss = p.miss) {
    const reference=referenceAccess(r.id,date);
    if(reference)return accessCard(reference,p) +
      (reference.alternative ? accessCard(referenceAccess(r.id,date,true),p) : "");
    const partial = departureTable(r.id, date);
    if (partial && !lookup(r.id,r.id,date,p.station))
      return departuresOnly(partial,p.direction !== "back",p.direction !== "out" || !!p.returnPlan);
    if (p.returnPlan && p.start >= p.end)
      return w(
        "請核對來回時間",
        "Check the time range",
        "時刻を確認してください",
      );
    if (p.returnPlan)
      return (
        timetable(date, r, { ...p, returnPlan: null }, miss) +
        "<hr>" +
        timetable(date, r, p.returnPlan, miss)
      );
    const outbound = p.direction !== "back",
      returning = p.direction !== "out";
    const heading =
      p.direction === "both"
        ? ""
        : "<b>" +
          (outbound
            ? w("去程", "To resort", "往路")
            : w("回程", "Return", "復路")) +
          "</b>";
    if (p.unavailable && !nids.includes(r.id))
      return heading + "<p>" + w("未能確認新住宿的回程站，請查看 Google Maps。",
        "Return stop unconfirmed. Check Google Maps.", "復路の停留所未確認。Google Maps で確認してください。") + "</p>";
    const info = lookup(
      r.id,
      getResortTitle(r),
      date,
      p.station,
      p.free,
      p.near?.i,
    );
    if (!info && Object.hasOwn(access, r.id)) {
      if (r.id === "oirase_onsen" && ["2026-12-31","2027-01-01"].includes(date))
        return "<small>" + w("燒山線當日停駛。","No Yakeyama service on this date.","この日は焼山便運休。") + "</small>";
      if (r.id === "oirase_onsen" && date >= "2026-12-01" && date <= "2027-03-31")
        return "<small>" + w("此日燒山回程 08:55，早於去程 14:53，無法即日來回。","Yakeyama return at 08:55 precedes the 14:53 outbound. No same-day round trip.","焼山発8:55は往路14:53より早く、日帰り不可。") + "</small>";
      if (r.id === "lotte_arai")
        return '<small>' + w("請向酒店核對接駁車預約資格及時間。","Confirm shuttle eligibility and departure times with the hotel.","送迎バスの利用条件と時刻をホテルにご確認ください。") +
          ' <a target="_blank" rel="noreferrer" href="' + access[r.id] + '">Lotte Arai ↗</a></small>';
      if (r.id === "iwappara")
        return '<small>' + w("接駁車由雪場開放日起運行。請確認當日營業及班表。","Shuttles start when the resort opens. Check opening and service for your date.","送迎は営業開始日から。営業状況と運行日をご確認ください。") +
          ' <a href="' + access[r.id] + '" target="_blank" rel="noreferrer">' + w("官方公告","Official updates","公式情報") + ' ↗</a></small>';
      if (r.id === "yuda_ski")
        return '<small>' + w("官方未列雪場站發車時間。","The ski stop has no published departure time.","スキー場前の発車時刻は未掲載です。") +
          ' <a href="' + access[r.id] + '" target="_blank" rel="noreferrer">' + w("町營巴士","Town bus","町民バス") + ' ↗</a></small>';
      if (r.id === "orofure") {
        const gap = "2.58";
        const stop = w("上久保內","Kami-Kubonai","上久保内");
        return "<small>" + stop + w("距目的地直線約 "," is about ","から目的地まで直線約") + gap +
          w(" 公里，未確認接駁，請另安排交通。"," km away in a straight line. Onward service unconfirmed. Arrange a transfer.","km。接続便未確認。別途移動手段が必要です。") +
          ' <a href="' + access[r.id] + '" target="_blank" rel="noreferrer">' + w("營運商","Operator","運行会社") + ' ↗</a></small>';
      }
      const tokachi = ["churui_hakugindai","makubetsu_akenogaoka"].includes(r.id);
      const holiday = (tokachi || r.id === "nukabira") && date >= "2026-12-31" && date <= "2027-01-03";
      const noService = (r.id === "chateraise_koumi" && ["2027-01-01","2027-01-02"].includes(date)) ||
        (date === "2027-01-01" && ["nayoro_piyashiri","kamifurano_hinode"].includes(r.id)) ||
        ["minakami_kogen","spring_valley_izumi","ichirino"].includes(r.id) ||
        (r.id === "geto" && date >= "2027-03-29" && date <= "2027-04-11") ||
        (r.id === "inawashiro_minowa" && date >= "2026-12-12" && date <= "2027-03-22");
      const earlyReturn = r.id === "fus_snow" && ["2026-12-31","2027-01-01"].includes(date);
      if (tokachi || holiday) {
        const url = holiday ? "https://www.tokachibus.jp/2026/12/09/64386/" : "https://www.tokachibus.jp/route/";
        const note = holiday ? w("年末年初特別班表，請核對停站。","New Year schedule. Check stops.","年末年始特別ダイヤ。停留所をご確認ください。")
          : w("本站只收錄今冬週末及假日班表。","Only winter weekend and holiday schedules are on file.","冬季の土日祝ダイヤのみ収録しています。");
        return '<small>' + note + ' <a target="_blank" rel="noreferrer" href="' + url + '">' +
          w("官方班表","Timetable","公式時刻表") + ' ↗</a></small>';
      }
      if (r.id === "meiho" && date >= "2026-12-19" && date <= "2027-03-31") {
        return "<small>" + w(
          "12 月下旬至 3 月下旬參考班次：郡上八幡 08:35 → 明寶 09:30，回程 16:45 → 17:40。須提前兩日 15:00 前預約，如前一日無人預約會停駛。",
          "Late Dec–late Mar reference only. Gujo Hachiman 08:35 → Meiho 09:30, return 16:45 → 17:40. Book by 15:00 two days ahead as the bus is cancelled without bookings the day before.",
          "12月下旬〜3月下旬の参考時刻。郡上八幡 08:35 → めいほう 09:30、復路 16:45 → 17:40。前々日15:00までに要予約。前日予約ゼロの場合は運休。"
        ) + "</small>";
      }
      const message = earlyReturn
        ? w("特別班表：尾班車提前至 15:15，未公布到站時間。",
            "Special schedule. Last return at 15:15. Arrival time not published.",
            "特別ダイヤ。最終便は15:15発、到着時刻は未公表です。")
        : noService
        ? w("此班車當日停駛。","This service does not run on this date.","当日は運休です。")
        : r.id === "jungle_jungle"
          ? w("只收錄週末及日本假期班次。","Only weekends and Japanese holidays are covered.","土日祝のみ収録しています。")
          : w("本站未收錄當日班次。","No schedule on file for this date.","この日の時刻表は未収録です。");
      return '<small>' + message + ' <a target="_blank" rel="noreferrer" href="' +
        access[r.id] + '">' + w("交通資訊","Access information","アクセス") + ' ↗</a></small>';
    }
    if (!info)
      return (
        "<small>" +
        w(
          "本站尚未收錄此雪場的班表，請向雪場確認接駁安排。",
          "No timetable on file. Check shuttles with the resort.",
          "時刻表未収録。送迎はスキー場にご確認ください。",
        ) +
        "</small>"
      );
    const [min, max, from, to, runs, src, note, controls = "", approx] = info;
    const selector = outbound
      ? controls
      : controls
          .replace('data-field="station"', 'data-field="returnStation"')
          .replace(
            w("接駁車出發站", "Shuttle stop", "乗車バス停"),
            w("回程下車站", "Return stop", "降車バス停"),
          );
    if (p.unavailable)
      return (
        heading +
        "<p>" +
        w(
          "未能確認新住宿的回程站，請查看 Google Maps。",
          "Return stop unconfirmed. Check Google Maps.",
          "復路の停留所未確認。Google Maps で確認してください。",
        ) +
        "</p>" +
        (selector
          ? selector.replace(
              'data-field="returnStation">',
              'data-field="returnStation"><option value="" selected disabled>—</option>',
            )
          : "")
      );
    let hint = "", path;
    const extra = supplemental(r.id, p.station, date);
    const furano = !extra && date >= "2026-12-01" && date <= "2027-03-31" && furanoStops[r.id];
    const base = extra || (r.id === "sapporo_bankei" ? bankeiStops : feeds[r.id]);
    const feed = stationFeed(base, p.station);
    const myokoPin = {
      myoko_suginohara: [36.8501259,138.1644416], ikenotaira: [36.87177,138.17945],
      akakura: [36.8866022,138.1783759], akakura_onsen: [36.8907257,138.1771969],
    }[r.id];
    const myoko = !extra && myokoPin && date >= "2026-12-05" && date <= "2027-04-05"
      ? {dropPin:myokoPin,pickupPin:myokoPin,returnPin:[36.642997,138.189855]} : null;
    const hv = !extra && from === "Echoland SPICY" && hakubaPoles[r.id];
    const fixed = outbound && (hv ? spicy : furano?.out || feed?.pin || departurePins[r.id]);
    const returnStop = extra ? from : returnStopName(r.id, from);
    if ((p.near || fixed) && date >= min && date <= max) {
      const legs = (typeof module === "undefined" ? lodging : require("./lodging.js")).legs(personal.stays || [], date);
      const stay = walkingStay(outbound ? legs.from : legs.to);
      const i = p.manual >= 0 ? p.manual : p.near?.i;
      const n = nids.indexOf(r.id);
      if (fixed && stay?.confirmed && Array.isArray(stay.pin) && stay.pin.length === 2 &&
          stay.pin.every(Number.isFinite) && metres(stay.pin, fixed) <= 10000) {
        path = !winterShortcutClosed(stay.propertyPin || stay.pin) && approach(stay.pin,fixed,walkEstimate(r.id,date,extra,stay.pin,false));
        hint = "<p><b>" + (p.near?.gtfs
          ? w("建議上車站", "Suggested stop", "おすすめの乗り場")
          : w("此班車上車站", "Board at", "乗車停留所")) + " · " + from + "</b></p>" +
          walkHint(stay, fixed, false, false, r.id, walkEstimate(r.id,date,extra,stay.pin,false));
      } else if (p.near && !p.near.gtfs) {
        const name = from;
        hint = "<p><b>" + (i === hotel
          ? w("酒店接駁站", "Hotel shuttle", "ホテル送迎")
          : p.manual >= 0 ? w("已選車站", "Selected stop", "選択した停留所")
          : w("建議車站", "Suggested stop", "おすすめの停留所")) +
          " · " + name + "</b></p>";
        if (i !== hotel && !p.free) {
          if (outbound) path = !winterShortcutClosed(stay.propertyPin || stay.pin) && approach(stay.pin,platform(i,n,false));
          const pole = nisekoPlatforms[i];
          if (outbound) hint += walkHint(stay, platform(i,n,false), false, true);
          if (returning)
            hint += walkHint(stay, platform(i,n,true), true, true);
          if (pole) hint += '<small><a href="https://www.openstreetmap.org/node/'+pole.node+
            '" target="_blank" rel="noreferrer">'+w("候車位置","Boarding platform","乗り場")+
            ' · © OpenStreetMap ↗</a> · '+w("冬季請核對入口及步道。","Check winter access from the entrance.","冬季は入口からの経路をご確認ください。")+'</small>';
        }
      }
      if (p.near && p.manual >= 0 && p.near.i !== p.manual)
        hint +=
          '<button type="button" data-bus="' +
          (outbound ? "auto" : "autoBack") +
          '">' +
          w("使用建議站", "Use suggested stop", "おすすめの停留所を使う") +
          "</button>";
    }
    if (fixed === naganoEast && date >= min && date <= max)
      hint += "<small>" + w("EX28 去程：長野站東口 24 號乘車處", "EX28 outbound · Nagano East Exit, bay 24", "EX28 往路・長野駅東口24番のりば") + "</small>";
    const arrivalPin = r.id === "saku_parada" ? miyota : hv ? spicy : r.id === "nakayama_toge" ? sapporoReturn : (furano?.back || myoko?.returnPin || feed?.returnPin);
    if (arrivalPin && returning && date >= min && date <= max) {
      const stay = walkingStay((typeof module === "undefined" ? lodging : require("./lodging.js")).legs(personal.stays || [], date).to);
      if (stay?.confirmed && Array.isArray(stay.pin) && stay.pin.length === 2 &&
          stay.pin.every(Number.isFinite) && metres(stay.pin, arrivalPin) <= 10000)
        hint += "<p>" + (p.near?.gtfs ? w("回程落車站","Return stop","復路の降車停留所") + " · " : "") + returnStop + "</p>" + walkHint(stay, arrivalPin, true, false, r.id, walkEstimate(r.id,date,extra,stay.pin,true));
    }
    const resortPoles = r.id === "saku_parada" ? {dropPin:kogetsubara,pickupPin:kogetsubara} : hv ? {dropPin:hv[0],pickupPin:hv[1] || hv[0]} : furano || myoko || feed;
    if (resortPoles?.dropPin && date >= min && date <= max) {
      const map = (pin, label) => '<a target="_blank" rel="noreferrer" href="https://www.google.com/maps/search/?api=1&query=' +
        pin.join(",") + '">' + label + ' ↗</a>';
      hint += "<small>" + [outbound && map(resortPoles.dropPin,w("去程落車站","Outbound drop-off","往路降車")),
        returning && map(resortPoles.pickupPin,w("回程上車站","Return boarding","復路乗車"))].filter(Boolean).join(" · ") + "</small>";
    }
    if (feed?.bay && outbound && date >= min && date <= max)
      hint += "<small>" + from + w(" · " + feed.bay + " 號乘車處", " · Bay " + feed.bay, " · " + feed.bay + "番のりば") + "</small>";
    const sourceLabel = feed ? w("交通資訊","Access","アクセス") : w("官方班表","Timetable","公式時刻表");
    const attribution = hv
      ? '<small><a href="https://api.gtfs-data.jp/v2/organizations/hakubavalley/feeds/bus-hakubavalley-nagano-jp/files/feed.zip" target="_blank" rel="noreferrer">HAKUBAVALLEY GTFS</a> · <a href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a></small>'
      : myoko
      ? '<small><a href="https://api.gtfs-data.jp/v2/organizations/nagadenbus/feeds/nagadenbus-exp/files/feed.zip" target="_blank" rel="noreferrer">Nagaden Bus GTFS</a> · <a href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a></small>'
      : feed
      ? '<small><a href="' + (base.extension && date >= base.extension.start ? base.extension.source : base.source) + '" target="_blank" rel="noreferrer">' + base.operator +
        ' · GTFS</a> · <a href="https://creativecommons.org/licenses/by/4.0/" target="_blank" rel="noreferrer">CC BY 4.0</a></small>'
      : "";
    if (p.confirmation && date >= min && date <= max && !guestsOnly(r.id)) {
      const back = p.direction === "back";
      const stop = back ? returnStop : from;
      const label = back ? w("確認回程站","Confirm return stop","降車停留所を確認")
        : w("確認上車站","Confirm boarding stop","乗車停留所を確認");
      hint += (p.needsConfirmation ? '<p class="bus-alert">' +
        (p.near?.gtfs ? w("車站距住宿超過 1 公里，確認交通後先可設定提醒。",
          "Over 1 km from lodging. Confirm access before enabling reminders.",
          "宿から1 km以上です。交通手段を確認してから通知を設定してください。") :
        w("住宿附近未配對到車站。以下班次只供參考，確認車站後先可設定提醒。",
          "No nearby stop matched. Confirm this stop before setting reminders.",
          "宿泊先付近の停留所が見つかりません。通知の設定前に停留所をご確認ください。")) + "</p>" : "") +
        '<button type="button" data-bus="' + p.confirmation.field + '">' +
        (p.needsConfirmation ? label : w("取消確認","Undo confirmation","確認を取り消す")) +
        " · " + stop + "</button>";
    }
    const head =
      heading +
      hint +
      selector +
      "<p>" +
      note +
      ' · <a href="' +
      src +
      '" target="_blank" rel="noreferrer">' +
      sourceLabel + " ↗</a></p>" + attribution;
    if (date < min || date > max)
      return (
        head +
        "<small>" +
        w("收錄日期", "Timetable coverage", "収録期間") +
        " " +
        min +
        " – " +
        max +
        "</small>"
      );
    if (p.direction === "both" && p.start >= p.end)
      return (
        head +
        w("請核對來回時間", "Check the time range", "時刻を確認してください")
      );
    const { go, ret, last } = match(runs, p.start, p.end, miss[0], miss[1], p);
    const arrival = outbound ? go?.[1] : p.arrival;
    const est = approx ? "≈ " : "";
    const button = (act, label) =>
      '<button type="button" data-bus="' + act + '">' + label + "</button>";
    const line = (ride,j) => {
      const change = r.id === "yeti" && ride[0] === (j ? "18:08" : "15:00");
      return rideLine(ride,j,j ? returnStop : from,to,approx) +
        (change ? w(" · 十里木轉車"," · Change at Jurigi"," · 十里木乗換") : "");
    };
    const allTrips = () => (
      "<details><summary>" +
      w("查看本線班次", "All scheduled trips", "時刻表") +
      "</summary>" +
      runs
        .map((arr, j) =>
          (j ? !returning : !outbound)
            ? ""
            : "<p>" + arr.map((x) => line(x, j)).join("<br>") + "</p>",
        )
        .join("") +
      "</details>"
    );
    if (guestsOnly(r.id)) return head + allTrips();
    const alert = (msg) => '<p class="bus-alert">' + msg + "</p>";
    let html =
      head +
      "<small>" +
      w(
        "只列指定站點的預定班次，未計住宿步程。",
        "Scheduled stops only. Walking from lodging is excluded.",
        "指定停留所の予定時刻です。宿からの徒歩時間は含みません。",
      ) +
      "</small>";
    if (outbound) {
      if (go) {
        if (!p.needsConfirmation && path) html += leaveHint(go[0],path);
        else if (!p.needsConfirmation && (p.near || fixed)) html += "<small>"+
          w("請核對到站步程，暫未能估算離店時間。","Check access to the stop. Leave time unavailable.","乗り場までの経路を確認してください。出発目安は未算出です。")+"</small>";
        if (go[1] > p.start)
          html += alert(
            (miss[0]
              ? w("下一班預計抵達", "Next arrival", "次の到着")
              : w("首班車預計抵達", "First arrival", "始発の到着")) +
              " " +
              est +
              go[1],
          );
        html +=
          "<p>" +
          line(go, 0) +
          "</p>" +
          button("go", w("錯過去程？查下一班", "Next outbound", "次の往路便"));
      } else
        html += alert(
          w(
            "今日已無下一班去程車。",
            "No later outbound service.",
            "本日の往路は終了しました。",
          ),
        );
    }
    if (returning) {
      if (ret)
        html +=
          "<p>" +
          line(ret, 1) +
          "</p>" +
          button("ret", w("錯過回程？查下一班", "Next return", "次の復路便"));
      const tail =
        (p.station === hotel && r.id !== "niseko_annupuri"
          ? w(
              "最後可轉車返酒店的雪場班次",
              "Last departure with hotel connection",
              "ホテル接続の最終出発",
            )
          : w(
              "本線回程尾班車",
              "Last return on this service",
              "この路線の復路最終",
            )) +
        " " +
        last;
      html +=
        ret && ret[0] !== last
          ? "<p>" + tail + "</p>"
          : alert(
              !ret && miss[1]
                ? tail +
                    w(
                      " 已開出，請向雪場查詢其他回程交通。",
                      " missed. Ask the resort for alternatives.",
                      " は出発済みです。現地でご相談ください。",
                    )
                : tail,
            );
      if (!ret && !miss[1] && last > p.start && (!arrival || last > arrival))
        html += button(
          "fix",
          w("改為尾班車時間", "Use last departure", "最終便に変更"),
        );
    }
    if (returning && arrival && last <= arrival && !miss[1])
      html += alert(
        w(
          "到達時已無較後的回程車。",
          "No return after arrival.",
          "到着後の復路便はありません。",
        ),
      );
    if ((outbound && miss[0]) || (returning && miss[1]))
      html += button("reset", w("還原班次", "Reset times", "時刻を戻す"));
    return html + allTrips();
  }
  function alternativeBus(day,id,p) {
    if (id !== "saku_parada" && id !== "ichirino" && id !== "hakusan_seymour" && id !== "listel") return "";
    const row = departureTable(id,day);
    if (!row || !lookup(id,id,day)) return "";
    return "<hr>" + departuresOnly(row,p.direction !== "back",p.direction !== "out" || !!p.returnPlan);
  }
  function card(day, r, miss) {
    const p = preferences(day, r.id),
      bus = p.mode === "transit";
    const stays = bus && (typeof module==="undefined"?lodging:require("./lodging.js")).legs(personal.stays||[],day);
    const guidance = bus && guide ? guide.render(day,r.id,stays,muicaPublic(day)) : "";
    const only = bus && (referenceAccess(r.id,day) || (departureTable(r.id,day) && !lookup(r.id,r.id,day,p.station)));
    const field = (name, label) =>
      "<label>" +
      label +
      '<input type="time" data-field="' +
      name +
      '" value="' +
      p[name] +
      '"></label>';
    return `<div class="trip-transport" data-id="${r.id}" data-day-trip="${day}">
 <strong>${getResortTitle(r)}</strong>
 <label>${w("交通方式", "Travel mode", "交通手段")}<select data-field="mode"><option value="driving">${w("自駕", "Driving", "車")}</option><option value="transit" ${bus ? "selected" : ""}>${w("公共交通", "Public transport", "公共交通")}</option></select></label>
 ${bus && !only ? '<div class="bus-times">' + (p.direction === "back" ? "" : field("start", (r.id === "saku_parada" || p.near?.gtfs || furanoStops[r.id] || feeds[r.id]?.poles || ["akan_utara","akan_royal_valley"].includes(r.id)) ? w("最遲到達站牌","Arrive at stop by","バス停到着期限") : w("最遲到達雪場", "Arrive by", "到着期限"))) + (p.direction === "out" && !p.returnPlan ? "" : field("end", w("最早回程發車", "Return from", "帰りの出発"))) + "</div>" : ""}
 ${lodging.routes(day, r, undefined, true)}
 ${bus ? "<small>" + day + " JST · " + w("請在 Google Maps 再設定日期和時間。部分接駁車可能未列出。", "Set date and time in Google Maps. Some shuttles may be missing.", "Google Maps で日時を設定してください。送迎バスが表示されない場合があります。") + '</small><div class="bus-info" aria-live="polite">' + guidance + timetable(day, r, p, miss) + alternativeBus(day,r.id,p) + stopMap(r.id) + "</div>" + (["ipponsugi","tayama","sayama","unazuki","shichinohe","hida_takayama"].includes(r.id)?"":busReminders.panel(day, r.id, p)) : ""}</div>`;
  }
  function bind(box, day, visits) {
    box.querySelectorAll(".trip-transport").forEach((node) => {
      const r = visits.find((x) => x.id === node.dataset.id);
      let miss = preferences(day, r.id).miss;
      busReminders.bind(node, day, r);
      function save(changes) {
        const prev = preferences(day, r.id);
        const { mode, start, end, manualOut, manualBack, manualLast } = prev;
        const next = {
          mode,
          start,
          end,
          manualOut,
          manualBack,
          manualLast,
          station: prev.direction === "back" ? -1 : prev.manual,
          returnStation:
            prev.direction === "back"
              ? prev.manual
              : (prev.returnPlan?.manual ?? -1),
          ...Object.fromEntries(Object.entries(personal.transport?.[key(day,r.id)] || {})
            .filter(([k])=>k==="confirmStop"||k==="confirmReturn")),
          miss: ["", ""],
          ...changes,
        };
        if (
          changePlans((plan) => {
            plan.transport ??= {};
            if(typeof drivePlan!=="undefined"&&drivePlan.rental(day))
            next.mode=plan.transport[key(day,r.id)]?.mode||"driving";
          plan.transport[key(day, r.id)] = next;
            for (const k of Object.keys(plan.transport))
              if (!plan.trips.some((v) => key(v.date, v.resort) === k))
                delete plan.transport[k];
            return true;
          })
        ) {
          personalDashboard.render();
          journeys.refreshPicks();
        }
        miss = preferences(day, r.id).miss;
        if (Object.keys(changes).some((k) => k.startsWith("manual"))) return;
        const expanded = node.querySelector(".bus-reminders")?.open;
        const holder = document.createElement("div");
        holder.innerHTML = card(day, r);
        // Keep the active native time picker mounted while the user edits.
        if (changes.start || changes.end || (changes.miss && !("confirmStop" in changes || "confirmReturn" in changes))) {
          for (const selector of [
            ".stay-routes",
            ".bus-info",
            ".bus-reminders",
          ]) {
            const updated = holder.querySelector(selector);
            if (updated) node.querySelector(selector)?.replaceWith(updated);
          }
          if (changes.end)
            node.querySelector('[data-field="end"]').value = preferences(
              day,
              r.id,
            ).end;
        } else node.replaceChildren(...holder.firstElementChild.childNodes);
        const reminders = node.querySelector(".bus-reminders");
        if (expanded && reminders) reminders.open = true;
        busReminders.bind(node, day, r);
      }
      node.onchange = (e) => {
        const x = e.target,
          k = x.dataset.field;
        if (!k) return;
        if (!x.value && !k.startsWith("manual")) {
          x.value = preferences(day, r.id)[k];
          return;
        }
        if(k==="mode"&&typeof drivePlan!=="undefined"&&drivePlan.rental(day)){
          if(changePlans(data=>drivePlan.setMode(data,day,x.value)))renderPlans();
          return;
        }
        save({
          [k]: k === "station" || k === "returnStation" ? +x.value : x.value,
        });
        if (k !== "start" && k !== "end")
          node
            .querySelector('[data-field="' + k + '"]')
            ?.focus({ preventScroll: true });
      };
      node.onclick = (e) => {
        const action = e.target.dataset.bus;
        if (!action) return;
        if (action === "auto") return save({ station: -1 });
        if (action === "autoBack") return save({ returnStation: -1 });
        const plan = preferences(day, r.id);
        if (action === "confirmStop" || action === "confirmReturn") {
          const leg = action === "confirmReturn" && plan.returnPlan ? plan.returnPlan : plan;
          if (leg.confirmation?.field !== action) return;
          return save({[action]:leg.needsConfirmation ? leg.confirmation.token : undefined,miss});
        }
        const p =
          (action === "ret" || action === "fix") && plan.returnPlan
            ? plan.returnPlan
            : plan;
        const { go, ret, last } = match(
          lookup(r.id, getResortTitle(r), day, p.station, p.free)[4],
          p.start,
          p.end,
          miss[0], miss[1], p,
        );
        if (action === "fix") return save({ end: last });
        if (action === "go") miss[0] = go[0];
        if (action === "ret") miss[1] = ret[0];
        if (action === "reset") miss = ["", ""];
        save({ miss });
      };
    });
  }
  // A lodging pin cannot establish guest eligibility or a confirmed booking.
  const guestsOnly = id => id==="greenpia_onuma" || id==="palcall_tsumagoi" || id==="shizukuishi" || id==="sahoro";
  return { muicaPublic, referenceOnly, approach, leaveHint, rankStops, guestsOnly, returnStopName, card, rideLine, bind, preferences, match, lookup, remap, cleanTransport };
})();
if (typeof module !== "undefined") module.exports = tripTransport;
