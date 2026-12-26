const test = require("node:test");
const assert = require("node:assert/strict");
const guide = require("../data/shuttle-guide.js");
const tr = require("../data/trip-transport.js");
const lodging = require("../data/lodging.js");
const stay = (name,pin,start="2027-01-16",end="2027-01-20") => ({name,pin,confirmed:true,start,end});
const inn = stay("Route-Inn Morioka",[39.70069,141.1385],"2027-01-16","2027-01-17");
const forest = stay("ゆこたんの森",[39.794563,140.951055],"2027-01-17");
function card(id,day,mode="transit"){
  global.personal={stays:[inn,forest],transport:{[day+"/"+id]:{mode}}};
  global.lodging={directions:lodging.directions,routes:()=>""};
  global.getResortTitle=r=>r.id;
  global.busReminders={panel:()=>""};
  return tr.card(day,{id},["",""]);
}
test("guest guidance follows check-in and checkout, with separate booking numbers",()=>{
  const h=card("iwate_kogen","2027-01-17");
  for(const s of ["Route-Inn","去程","回程","tel:+81196933600","tel:+81196934000","2027-01-15"])assert.ok(h.includes(s),s);
  assert.doesNotMatch(h,/26 號站/);
  assert.match(card("appi","2027-01-17"),/26 號站/);
  assert.doesNotMatch(card("appi","2027-01-18"),/26 號站/);
  assert.doesNotMatch(card("iwate_kogen","2027-01-17","drive"),/stay-shuttle|shuttle-booking/);
  for(const from of [{...inn,confirmed:false},{...inn,pin:forest.pin}])assert.equal(guide.render("2027-01-17","appi",{from}),guide.render("2027-01-17","appi",{}));
});
test("Niseko guest departures exclude station-only runs and respect each hotel",()=>{
  const from=stay("The Green Leaf by Hilton",[42.846718,140.676115]);
  const to=stay("Hilton",[42.847167,140.684874]);
  const h=guide.render("2027-01-17","niseko",{from,to});
  assert.match(h,/Green Leaf.*11:58 → 12:13.*Hilton.*19:40 → 20:03.*19:50 → 20:13.*翌日 00:00 → 00:23/);
  assert.doesNotMatch(h,/08:38|11:50|18:28/);
  assert.match(guide.render("2027-03-31","niseko",{from,to}),/11:58 → 12:13/);
  assert.equal(guide.render("2027-04-01","niseko",{from,to}),"");
  assert.match(guide.render("2027-01-17","niseko_moiwa",{to:stay("甘露の森",[42.846507,140.622952])}),/14:10/);
});
test("Muica weekday guest restrictions and holiday exceptions",()=>{
  assert.match(card("muica","2027-01-18"),/2027-01-17.*tel:\+81257733311.*08:50.*17:00/s);
  for(const day of ["2027-01-06","2027-01-11","2027-01-17"])assert.match(card("muica",day),/毋須預約/);
  assert.doesNotMatch(card("muica","2027-03-29"),/08:50/);
});
test("Wing Hills tour dates, reservation cutoffs and Geto fares",()=>{
  assert.match(card("wing_hills","2027-02-01"),/07:10.*07:30.*16:00/s);
  assert.doesNotMatch(card("wing_hills","2027-02-11"),/07:30/);
  assert.match(card("meiho","2027-01-01"),/2026-12-30 15:00 JST/);
  assert.match(card("fujiten","2027-01-01"),/2027-01-01 08:30 JST/);
  assert.match(card("okuibuki","2027-01-01"),/reserve_bus/);
  assert.match(card("geto","2027-01-18"),/¥1,000.*¥500.*現金/);
});
test("Rusutsu Express stays distinct from Big Runs, including price and hotel stops",()=>{
  const h=card("rusutsu","2027-01-01");
  for(const s of ["Big Runs","Rusutsu Express","¥3,000","K-Winter Pass","2026-12-31 15:00 JST","https://cs.kamori-ticket.com/tabs/home"])assert.ok(h.includes(s),s);
  assert.match(h,/18:45.*Convention.*09:45.*17:00.*Westin.*09:55.*16:50.*Vale.*10:05.*16:40/s);
  for(const day of ["2026-11-28","2027-03-31"])assert.match(card("rusutsu",day),/Rusutsu Express/);
  for(const day of ["2026-11-27","2027-04-01"])assert.doesNotMatch(card("rusutsu",day),/Rusutsu Express/);
});
test("Kiroro directional bookings, Tomamu platform and Appi area loop",()=>{
  assert.match(card("kiroro","2027-03-14"),/2027-03-13 18:00 JST.*1010.*小樽 → 雪場.*1011.*雪場 → 小樽/s);
  assert.doesNotMatch(card("kiroro","2027-03-15"),/sel-date/);
  assert.match(card("tomamu","2027-01-16"),/2 號月台/);
  const h=guide.render("2026-12-05","appi",{});
  assert.match(h,/08:27.*13:27 14:27 14:57.*21:27.*08:00.*21:00.*08:11.*21:11/s);
  assert.equal(guide.render("2026-12-04","appi",{}),"");
  assert.equal(guide.render("2027-04-01","appi",{}),"");
});
test("Village shuttle pairs preserve irregular intervals and each direction",()=>{
  const from=stay("Hilton",[42.847167,140.684874]);
  const to=stay("Green Leaf",[42.846718,140.676115]);
  const h=guide.render("2027-01-17","niseko",{from,to});
  assert.match(h,/Hilton.*11:50 → 12:13.*16:30 → 16:52.*23:30 → 23:53.*Green Leaf.*11:40 → 11:55.*翌日 00:00 → 00:15/);
  assert.equal(h.match(/\d\d:\d\d → \d\d:\d\d/g).length,38);
});
test("guest transfers are directional on moving day, never on drafts or unrelated dates",()=>{
  const a=stay("ホテルリステル猪苗代",[37.5,140.2],"2027-01-15","2027-01-17");
  const b=stay("Hotel Tangram",[36.8,138.2],"2027-01-17","2027-01-19");
  const d="2027-01-17";
  assert.match(guide.transfer(d,a),/2027-01-16 17:00 JST.*08:35.*16:30/);
  assert.doesNotMatch(guide.transfer(d,a),/09:15/);
  assert.match(guide.transfer(d,b),/10:05 → 10:30.*13:30 → 14:50.*talkappi/);
  for(const s of [{...a,confirmed:false},{...a,name:"Hotel Green Plaza"},{...a,pin:null},stay(a.name,a.pin)])assert.equal(guide.transfer(d,s),"");
});
test("station shuttle winter windows, extra dates and booking cutoffs",()=>{
  const show=(name,day,out=false)=>guide.transfer(day,stay(name,[36.9,138.8],out?"2026-11-30":day,out?day:"2027-04-05"));
  const jo="Hotel Green Plaza Joetsu";
  assert.match(show(jo,"2027-01-01"),/2026-12-31 12:00 JST.*09:15.*22:00/);
  assert.doesNotMatch(show(jo,"2027-01-01",true),/17:30/);
  assert.match(show(jo,"2027-03-22",true),/17:30/);
  assert.doesNotMatch(show(jo,"2027-03-28",true),/17:30/);
  assert.equal(show(jo,"2026-12-18"),"");
  assert.match(show("ホテルグリーンプラザ白馬","2027-03-29"),/21:25/);
  assert.equal(show("ホテルグリーンプラザ白馬","2027-03-30"),"");
  assert.match(show("Minakami Hotel Juraku","2027-01-01"),/2026-12-28.*15:00 → 15:30/);
  assert.match(show("蔵王国際ホテル","2027-01-01"),/2026-12-29.*14:00 → 14:40/);
});
test("Prince liner uses only confirmed Sapporo stays on the correct legs",()=>{
  const from=stay("札幌プリンスホテル",[43.055,141.34]);
  const to=stay("Sapporo Prince Hotel",from.pin);
  const d="2027-01-16";
  const show=(date,stays)=>guide.render(date,"furano",stays);
  assert.match(show(d,{from,to}),/821 · 08:50.*11:20.*11:35.*100S.*822.*16:05.*16:20.*18:50.*100T/);
  assert.doesNotMatch(show(d,{from}),/100T/);
  assert.doesNotMatch(show(d,{to}),/100S/);
  for(const day of ["2027-01-03","2027-03-15"]) assert.equal(show(day,{from}),"");
  for(const s of [{...from,pin:forest.pin},{...from,confirmed:false},{...from,name:"New Furano Prince Hotel"}])
    assert.equal(show(d,{from:s}),"");
  const h=guide.render(d,"sapporo_kokusai",{from,to});
  assert.match(h,/4,000.*407 · 08:50 → 10:30.*408 · 16:00.*未公布/);
  assert.doesNotMatch(h,/17:10|17:50|6,000/);
});
test("Grand Park only shows Mountain Center trips calling at the hotel",()=>{
  const from=stay("グランドパーク小樽",[43.18,141.02]);
  const render=d=>guide.render(d,"kiroro",{from,to:from});
  assert.match(render("2026-12-18"),/08:25 → 09:20.*15:45 → 17:00/);
  assert.match(render("2027-01-16"),/07:20 → 08:25.*09:02 → 09:57.*17:20 → 18:35/);
  assert.doesNotMatch(render("2027-01-18"),/17:20|17:05|09:45|15:10/);
  assert.match(render("2027-03-01"),/17:20 → 18:35/);
  assert.doesNotMatch(render("2027-03-15"),/17:20/);
});
test("guest and inter-resort reservations are distinct from public shuttles",()=>{
  assert.match(card("greenpia_onuma","2027-01-01"),/11:20.*15:50.*2026-12-31 18:00.*courtesybus/);
  assert.match(card("iwappara","2027-01-18"),/毋須預約.*09:45.*10:30.*2027-01-17 17:00.*025-782-1030/);
  assert.doesNotMatch(card("iwappara","2027-03-29"),/025-782-1030/);
  assert.match(card("iwaki","2027-01-18"),/03-5627-7878/);
  assert.match(card("sky_valley","2027-01-18"),/6,300.*07:30.*10:20.*16:20.*19:30/);
  assert.match(card("ishikari_heigen","2027-01-18"),/只限滑雪學校學生/);
  assert.match(card("eniwa","2027-01-18"),/當日沒有學生接駁車/);
  assert.match(card("eniwa","2027-02-11"),/只限學生及帶隊人員/);
});
const boundary=(name,date,leaving=false)=>guide.transfer(date,stay(name,[39,140],leaving?"2026-11-20":date,leaving?date:"2027-04-20"));
test("Amihari has two reservation cutoffs and variable pickup near 27, no invented arrivals",()=>{
  const h=card("amihari_onsen","2027-01-01");
  for(const term of ["2026-12-31 17:00 JST","2026-12-30 JST","yoyaku_iwate@qkamura.or.jp","019-693-2211","27 號附近","只有開車時間","15:45"])assert.ok(h.includes(term),term);
  assert.doesNotMatch(h,/17:45|12:30|09:30 → 10:30/);
  const a=boundary("休暇村岩手網張温泉","2027-01-16");
  assert.match(a,/09:30 11:30 14:45 16:45/);
  assert.doesNotMatch(a,/08:30/);
  assert.match(boundary("Kyukamura Iwate Amihari Onsen","2027-01-17",true),/08:30 10:30 13:45 15:45/);
});
test("Grandeco uses bus columns, Lake Resort has two different wing calls",()=>{
  const a=boundary("EN Resort Grandeco Hotel","2027-01-16");
  assert.match(a,/09:20 → 10:10.*17:00 → 17:50.*talkappi/);
  assert.doesNotMatch(a,/09:10/);
  assert.equal(boundary("裏磐梯グランデコ東急ホテル","2027-04-12"),"");
  assert.match(boundary("裏磐梯レイクリゾート","2027-01-16",true),/10 人.*09:10 \/ 09:15 → 09:45/);
});
test("Maiko night exceptions and reserved direct bus",()=>{
  const back=d=>boundary("Maiko Kogen Hotel",d,true);
  assert.match(boundary("舞子高原ホテル","2027-01-09"),/2027-01-09 12:00.*08:20.*18:20/);
  assert.match(back("2027-01-10"),/20:15/);
  assert.doesNotMatch(back("2027-01-10"),/19:15/);
  assert.match(back("2027-01-17"),/19:15/);
  assert.match(back("2027-03-13"),/20:45/);
  assert.doesNotMatch(back("2027-03-13"),/20:15/);
  assert.doesNotMatch(back("2027-03-14"),/19:15/);
});
test("Minakami holiday price and suspended services apply to ski and hotel views",()=>{
  for(const day of [13,18,21,28]){
    const date="2027-01-"+day;
    assert.equal(boundary("水上高原ホテル200",date),"");
    assert.doesNotMatch(card("minakami_kogen",date),/gpcd=100017/);
  }
  assert.match(boundary("Minakami Kogen Hotel 200","2027-01-11"),/1,200.*08:10 → 09:20.*08:30.*100017/);
  assert.match(boundary("Minakami Kogen Hotel 200","2027-01-12",true),/1,000.*17:00 → 17:50/);
});
test("public hotel stops, seasonal exceptions and private pickups remain separate",()=>{
  assert.match(boundary("斑尾高原ホテル","2027-01-16"),/08:35 → 09:05/);
  assert.doesNotMatch(boundary("斑尾高原ホテル","2027-01-16"),/08:00 → 08:56/);
  assert.doesNotMatch(boundary("斑尾高原ホテル","2027-01-11",true),/07:20/);
  assert.match(boundary("斑尾高原ホテル","2027-01-12",true),/07:20/);
  assert.match(boundary("Hotel Grand Phenix Okushiga","2027-01-15"),/21:00 → 22:56.*2 分鐘/);
  assert.doesNotMatch(boundary("奥志賀高原ホテル","2027-01-16"),/21:00/);
  assert.match(boundary("Club Med Hokkaido Tomamu","2027-01-16"),/21:30.*5 日/);
  assert.match(boundary("ANA Holiday Inn Resort Shinano-Omachi Kuroyon","2027-01-16"),/11:25.*location-bus/);
  assert.match(boundary("Hotel Sierra Resort Hakuba","2027-01-16"),/12:05.*21:15/);
  assert.match(boundary("白馬ハイランドホテル","2027-01-16"),/09:00–17:00/);
  assert.match(boundary("白馬樅の木ホテル","2027-01-16"),/的士/);
  assert.match(boundary("メルキュール裏磐梯リゾート＆スパ","2027-01-16"),/路線巴士/);
});

test("Tsunagi is two hotels, with separate calls, deadlines and phones",()=>{
  const shion=boundary("ホテル紫苑","2027-01-02");
  assert.match(shion,/2026-12-30 17:00 JST.*019-689-2288.*28.*29.*15:00 → 15:25/);
  assert.doesNotMatch(shion,/09:50|15:30|27 號/);
  assert.match(boundary("Hotel Shion","2027-01-20",true),/09:50 → 10:15/);
  assert.match(boundary("愛真館","2027-01-20",true),/019-689-2111.*09:45 → 10:15/);
  assert.match(boundary("Aishinkan","2027-01-16"),/15:00 → 15:30/);
  assert.equal(boundary("Hotel Shion / Aishinkan","2027-01-16"),"");
});
test("Appi coach, JR loop and airport calls respect building, direction and calendar",()=>{
  const crown="ANA Crowne Plaza Resort Appi Kogen", hills="ANA Holiday Inn Resort Appi Kogen Hills";
  const a=boundary(crown,"2027-01-16");
  assert.match(a,/12:00 → 13:15.*2027-01-15 23:59 JST.*tablecheck.*08:27 → 08:43.*21:27 → 21:43.*09:30 → 10:50/);
  assert.equal(a.match(/\d{2}:\d{2} → \d{2}:\d{2}/g).length,28); // 21 loop + 6 charter + 1 public
  assert.match(boundary(hills,"2027-01-16"),/08:27 → 08:56.*21:27 → 21:56.*10:57/);
  assert.match(boundary(hills,"2027-01-20",true),/08:00 → 08:27.*21:00 → 21:27.*15:47 → 17:20/);
  assert.doesNotMatch(boundary("ANA Holiday Inn Resort Appi Kogen","2027-01-16"),/→|26 號/);
  assert.match(boundary("ANA Holiday Inn Resort Appi Kogen Onsen","2026-12-19"),/11:05/);
  assert.doesNotMatch(boundary(crown,"2027-03-23"),/10:50/);
  assert.equal(boundary(hills,"2027-04-01"),"");
  assert.doesNotMatch(boundary(crown,"2027-04-04"),/08:27/);
  assert.equal(boundary(crown,"2027-04-05"),"");
});
test("Kutchan guest schedules separate departures, arrivals and seasonal changes",()=>{
  const d="2027-01-16";
  assert.match(boundary("Setsu Niseko",d),/20:30 → 20:50/);
  assert.match(boundary("雪ニセコ","2027-04-01"),/09:30 → 09:50/);
  assert.equal(boundary("Setsu Niseko","2027-04-16"),"");
  assert.match(boundary("Ki Niseko",d,true),/16:00 17:30/);
  assert.match(boundary("Skye Niseko",d,true),/16:03 17:33/);
  assert.match(boundary("Skye Niseko",d),/16:45 18:15/);
  assert.equal(boundary("Ki Niseko","2027-04-07"),"");
  assert.match(boundary("Hinode Hills Niseko Village, Curio Collection by Hilton",d),/09:30 → 10:02/);
  assert.match(boundary("Hinode Hills",d,true),/06:11 → 06:20/);
  assert.match(boundary("Jozankei View Hotel",d),/13:45.*14:00 → 14:50/);
  assert.match(boundary("杢の抄",d),/列車到站時間.*12:35/);
  assert.match(guide.transfer("2027-01-20",stay("Moku no Sho",[42,140])),/2027-01-14 19:00 JST.*08:15 10:50/);
  assert.match(boundary("Niseko Moiwa Lodge",d),/24 小時/);
  assert.match(boundary("Chatrium Niseko Japan",d),/08:00–17:00/);
  assert.match(boundary("Hachimantai Rising Sun Hotel",d),/團體/);
  assert.match(boundary("The Vale Niseko",d),/Welcome Center/);
  for(const name of ["Fenix Furano","Nozo Hotel","Hotel Munin Furano"])assert.equal(boundary(name,d),"");
});

test("Taikan booking is relative to check-in, not return, with no assumed arrival",()=>{
  const s=stay("湯守 ホテル大観",[39.68,141],"2027-01-02","2027-01-06");
  assert.match(guide.transfer(s.start,s),/28.*14:10 16:10.*2026-12-30 JST.*0570-072-780/);
  assert.match(guide.transfer(s.end,s),/09:10 10:30.*2026-12-30 JST/);
  assert.equal(guide.transfer("2027-01-03",s),"");
  assert.equal(guide.transfer(s.start,{...s,confirmed:false}),"");
  assert.doesNotMatch(guide.transfer(s.start,s),/14:35|16:35|17:00/);
});
test("Nyuto and Tazawako distinguish bus transfers, station and ski stops",()=>{
  const d="2027-01-16",k=stay("亀の井ホテル 田沢湖",[39.75,140.76]);
  assert.match(boundary("Tazawako Rose Park Hotel",d),/16:20 17:20.*2027-01-15 JST/);
  assert.match(boundary("田沢湖ローズパークホテル","2027-03-30",true),/09:10 → 10:00/);
  assert.doesNotMatch(boundary("田沢湖ローズパークホテル","2027-03-31",true),/09:10/);
  assert.match(boundary("乳頭温泉郷 鶴の湯温泉",d),/Alpa Komakusa.*0187-46-2139/);
  assert.match(boundary("Taenoyu",d),/820.*妙乃湯温泉前/);
  assert.match(boundary("Plaza Hotel Sanrokuso",d,true),/08:00 09:00 10:00/);
  assert.match(guide.render(d,"nyuto",{from:k,to:k}),/08:00 09:00.*16:10.*2027-01-15 17:00/);
  assert.doesNotMatch(guide.render(d,"nyuto",{from:k}),/10:00|16:10/);
  assert.doesNotMatch(guide.render(d,"nyuto",{to:k}),/08:00/);
  assert.doesNotMatch(guide.render("2027-04-01","nyuto",{to:k}),/16:10/);
});
test("Zao winter pickup changes location, terminal pickup only on arrival",()=>{
  for(const d of ["2026-12-12","2027-03-15"])
    assert.match(boundary("蔵王四季のホテル",d),/14:00 → 14:40.*のぞみ観光.*023-693-1211/);
  for(const d of ["2026-12-11","2027-03-16"])
    assert.doesNotMatch(boundary("Zao Shiki no Hotel",d),/のぞみ観光/);
  assert.match(boundary("Zao Shiki no Hotel","2027-01-03",true),/13:00 → 13:40.*2026-12-31 JST/);
  for(const [name,n] of [["Hotel Lucent Takamiya","9135"],["Wakamatsuya","9525"],["深山荘 高見屋","9333"]]){
    assert.ok(boundary(name,"2027-01-16").includes("023-694-"+n));
    assert.equal(boundary(name,"2027-01-16",true),"");
  }
});
test("Hakuba calls and Koriyama booking stay separate from ski resort hotel pins",()=>{
  const d="2027-01-16";
  assert.match(boundary("Hotel Oak Forest Hakuba",d),/16:10 → 16:25.*16:17 → 16:25/);
  assert.match(boundary("ホテルオークフォレスト",d,true),/09:00 → 09:15.*09:00 → 09:07/);
  assert.match(boundary("白馬八方温泉 ホテル五龍館",d),/12:00–21:00.*2027-01-14 JST/);
  assert.match(boundary("Hotel Goryukan Hakuba",d,true),/08:00–10:00/);
  assert.equal(boundary("Hotel Goryukan","2027-04-01"),"");
  assert.equal(boundary("Inawashiro Kanko Hotel",d),"");
  assert.match(guide.render(d,"inawashiro",{}),/09:00 → ≈10:20.*17:00 → ≈18:20.*2027-01-15 16:00/);
  assert.equal(guide.render("2027-03-23","inawashiro",{}),"");
});
test("Long-form booking names and Shiga public stop remain distinct",()=>{
  assert.match(boundary("Hotel Taikan (Morioka Tsunagi Onsen)","2027-01-16"),/14:10/);
  assert.match(boundary("和歌（うた）の宿 わかまつや","2027-01-16"),/9525/);
  const s=boundary("Shiga Palace Hotel","2027-01-16");
  assert.match(s,/ほたる温泉/);
  assert.doesNotMatch(s,/09:00|16:00/);
});

test("Karuizawa station stops never turn morning drop-offs into pickups",()=>{
  const d="2027-01-17", m="軽井沢マリオットホテル", i="Hotel Indigo Karuizawa";
  for(const date of ["2026-12-01","2027-03-31"]){
    assert.match(boundary(m,date),/14:30 15:30 17:00 18:00 19:00/);
    assert.doesNotMatch(boundary(m,date),/09:00|10:00|16:45/);
    assert.match(boundary(i,date),/14:50 15:40 16:40 17:30 18:20 19:00/);
  }
  assert.match(boundary(m,d,true),/09:00 10:00 11:00 12:00 14:00 15:00 16:00 17:30 18:30/);
  assert.match(boundary(i,d,true),/09:00 10:00 11:00 12:00 17:10 18:00/);
  assert.match(boundary("星のや軽井沢",d),/中輕井澤站南口/);
  for(const date of ["2026-11-30","2027-04-01"])for(const name of [m,i])assert.equal(boundary(name,date),"");
});
test("hotel change uses only the relevant ski legs and does not create reminder departures",()=>{
  const d="2027-01-17",m=stay("Karuizawa Marriott Hotel",[36.34,138.57]),i=stay("ホテルインディゴ軽井沢",[36.32,138.62]);
  const out=guide.render(d,"karuizawa",{from:m,to:i});
  assert.match(out,/Marriott.*09:00 10:00.*Indigo.*16:25/);
  assert.doesNotMatch(out,/16:45|16:40/);
  assert.match(guide.render(d,"karuizawa",{from:i,to:m}),/Indigo.*10:00.*Marriott.*16:45/);
  assert.equal(guide.render(d,"karuizawa",{from:{...m,confirmed:false},to:{...i,pin:null}}),guide.render(d,"karuizawa",{}));
  assert.doesNotMatch(guide.render("2027-04-01","karuizawa",{from:m,to:i}),/Marriott|Indigo/);
  const reminders=require("../data/bus-reminders.js");
  const deps=reminders.departures(d,"karuizawa",{start:"09:00",end:"16:00"},tr);
  assert.ok(!Object.values(deps).some(x=>["16:25","16:45"].includes(x)));
});
test("Takaragawa uses a single seasonal return and Isen is a sister property shuttle",()=>{
  const name="宝川温泉 汪泉閣";
  assert.match(boundary(name,"2027-01-17"),/13:00 → 13:45.*15:00 → 15:45.*15:15 → 15:40/);
  for(const [date,time] of [["2026-11-30","09:30"],["2026-12-01","09:15"],["2027-03-31","09:15"],["2027-04-01","09:30"]]){
    const x=boundary(name,date,true);
    assert.equal(x.split(time).length,2);
    assert.match(x,/水上站 ≈10:00 → 上毛高原站 ≈10:30/);
  }
  assert.match(boundary("越後湯澤 HATAGO井仙","2027-01-01"),/步行 1 分鐘.*2026-12-31 18:00.*15:15 → ryugon 15:45.*11:00 → HATAGO 11:30/);
});
test("On-demand, public and restricted services stay distinct",()=>{
  const d="2027-01-17";
  for(const [name,part] of [["Hotel Futaba Yuzawa","08:00–21:00"],["湯沢グランドホテル","025-785-5050"],["LIME RESORT MYOKO","2027-01-16"],["赤倉温泉 ホテル太閤","09:00–18:00"],["黒姫高原ホテル","10 人"],["Kagura White Horse Inn","100 米"],["ホテル一乃瀬","一の瀬"],["旅館さかや","3 分鐘"],["View Hotel Shimataya","4 分鐘"],["Lodge Oka Naeba","250 米"]]){
    const x=boundary(name,d);
    assert.ok(x.includes(part),name);
    assert.doesNotMatch(x,/http:\/\//);
  }
  assert.match(boundary("ホテル双葉",d,true),/08:00–12:00/);
  for(const name of ["Hotel Family Oze","HATAGO","Kurohime Rising Sun"])assert.equal(boundary(name,d),"");
});

test("Pickup landmarks and alternative phone transfers only appear on arrival",()=>{
  for (const [name,detail] of [["亀の井ホテル 田沢湖",/左邊迴旋處/],["宝川温泉 汪泉閣",/水上温泉.*宝川入口.*電話預約/]]) {
    assert.match(boundary(name,"2027-01-17"),detail);
    assert.doesNotMatch(boundary(name,"2027-01-17",true),detail);
  }
});

test("Morioka bay 29 is an arrival fallback only for Shion and Aishinkan",()=>{
  for(const name of ["Hotel Shion","Aishinkan"]){
    assert.match(boundary(name,"2027-01-17"),/39.701923,141.1346577.*39.7020491,141.1344205/);
    assert.doesNotMatch(boundary(name,"2027-01-18",true),/39.7020491/);
  }
  assert.doesNotMatch(boundary("Hotel Taikan","2027-01-17"),/39.7020491/);
});

test("Yukotan offers free reserved pickup only from the north exit, no invented departure",()=>{
  const pickup=guide.transfer(forest.start,forest);
  assert.match(pickup,/免費.*須預約.*JR 雫石站北口 → 酒店.*20 分鐘.*tel:\+81196933600.*access_root01.gif/);
  assert.doesNotMatch(pickup,/\d\d:\d\d/);
  const back=guide.transfer(forest.end,forest);
  assert.match(back,/酒店 → JR 雫石站.*確認送站安排/);
  assert.doesNotMatch(back,/免費|北口|20 分鐘/);
  for(const wrong of [{...forest,confirmed:false},{...forest,pin:inn.pin}])assert.equal(guide.transfer(forest.start,wrong),"");
  assert.equal(guide.transfer("2027-01-18",forest),"");
});
test("Amihari candidate entrance is distinct from the hotel and shuttle pins",async()=>{
  const [hotel]=await require("../data/stay-location.js").findPlaces("Kyukamura Iwate-Amihari Onsen",new Set(["岩手県"]),true,null,()=>assert.fail());
  const s=stay(hotel.name,hotel.pin);
  const h=guide.transfer(s.start,s);
  assert.match(h,/12491893693#map=19\/39.8213509\/140.9379626.*未確認為正門或接駁車站/);
  assert.deepEqual(s.pin,[39.8218231,140.9378797]);
});
test("Niseko Village station columns stay distinct from Hirafu and expire after March",()=>{
  for(const [name,pin,first,last,early] of [
    ["Green Leaf",[42.846718,140.676115],"10:05","20:28","06:08"],
    ["Hilton Niseko Village",[42.8465144,140.6847529],"10:13","20:20","06:00"]
  ]){
    const s=stay(name,pin,"2026-12-01","2027-03-31");
    const a=guide.transfer(s.start,s), b=guide.transfer(s.end,s);
    assert.ok(a.includes("09:30 → "+first)&&b.includes(last+" → 21:03")&&b.includes(early+" → 06:20"));
    assert.equal(a.match(/\d\d:\d\d →/g).length,7);
    assert.equal(b.match(/\d\d:\d\d →/g).length,8);
    assert.doesNotMatch(a,/JR Niseko/);
    assert.equal(guide.transfer("2027-04-01",{...s,end:"2027-04-01"}),"");
  }
  assert.match(boundary("Hinode Hills","2027-01-17"),/15:30 → 16:02/);
});

test("Skye main entrance and Ki candidate remain distinct from shuttle boarding",async()=>{
  const lookup=require("../data/stay-location.js").findPlaces;
  for(const [q,pin,label] of [
    ["Skye Niseko",[42.863265,140.6981981],/12672506712.*酒店正門/],
    ["Ki Niseko",[42.8632418,140.7012474],/11749206200.*入口候選位置/]
  ]){
    const [hit]=await lookup(q,new Set(["北海道"]),true,null,()=>assert.fail());
    assert.deepEqual(hit.pin,pin);
    const from=stay(hit.name,pin);
    assert.match(guide.transfer(from.start,from),label);
    assert.match(guide.render("2027-01-17","niseko",{from}),label);
  }
});
test("Setsu splits Kutchan, night skiing, and Park Hyatt overnight loops",()=>{
  const from=stay("雪ニセコ",[42.8614308,140.7069788],"2026-11-28","2027-04-16");
  const ski=d=>guide.render(d,"niseko",{from,to:from});
  for(const d of ["2026-12-12","2027-03-22"])assert.match(ski(d),/17:20.*19:40/);
  for(const d of ["2026-12-11","2027-03-23","2027-04-15"]){
    assert.match(ski(d),/08:00–10:00.*10:00–17:00/);
    assert.doesNotMatch(ski(d),/19:40/);
  }
  assert.doesNotMatch(ski("2027-04-16"),/Ski Lockers/);
  assert.match(boundary("雪ニセコ","2027-03-31"),/20:30 → 20:50/);
  assert.doesNotMatch(boundary("雪ニセコ","2027-04-01"),/20:30/);
  assert.match(boundary("雪ニセコ","2027-04-01",true),/09:00 11:00 12:00/);
  assert.match(guide.render("2027-04-11","niseko_hanazono",{from,to:from}),/23:50 → 翌日 00:20.*23:10 → 23:50/);
});
test("Moku no Sho skipped stops, separate deadlines and directional Moiwa Lodge transfers",()=>{
  const from=stay("杢の抄",[42.8394239,140.6223305]);
  const to=stay("Moiwa Lodge",[42.8481922,140.6273611],"2027-01-20","2027-01-22");
  const day=to.start;
  const move=guide.render(day,"niseko_annupuri",{from,to});
  assert.match(move,/2027-01-15 19:00 JST.*08:15 → 08:25.*16:45 → 16:55/);
  assert.doesNotMatch(move,/07:45 → 07:52|16:30 → 16:40/);
  const h=guide.render("2027-01-17","niseko_moiwa",{from,to:from});
  assert.match(h,/08:15 → 08:20.*12:15 → 12:20.*13:35 → 13:40/);
  assert.doesNotMatch(h,/10:30|16:00/);
  assert.match(guide.transfer(day,from),/2027-01-14 19:00 JST.*09:45/);
  assert.match(guide.transfer(to.end,to),/10:00–15:30/);
});
test("MUWA pickup requires 24 hours, Hinode ski returns exclude JR-only columns",()=>{
  const s=stay("MUWA NISEKO",[42.8633915,140.6997041]);
  assert.match(guide.transfer(s.start,s),/免費.*24 小時.*tel:\+81136230955.*mailto:/);
  assert.doesNotMatch(guide.transfer(s.end,s),/24 小時/);
  assert.equal(guide.transfer(s.start,{...s,confirmed:false}),"");
  const from=stay("ヒノデヒルズ・ニセコビレッジ",[42.8445251,140.6756747]);
  const html=guide.render("2027-01-17","niseko",{from,to:from});
  assert.match(html,/12:01 → 12:13.*11:40 → 11:52.*翌日 00:00 → 00:12/);
  assert.doesNotMatch(html,/08:41|18:31/);
});

test("Appi Japanese building names and legacy Grand alias select distinct loop stops",()=>{
  const hills=stay("ANAホリデイ・インリゾート安比高原 ヒルズ",[39.9972132,140.9739869]);
  const crown=stay("ANAクラウンプラザリゾート安比高原",[40.002261,140.9681863]);
  const route=(from,to,day="2027-01-17")=>guide.render(day,"appi",{from,to});
  const move=route(hills,crown);
  assert.match(move,/08:00 → 08:08.*21:48 → 22:00/);
  assert.doesNotMatch(move,/21:48 → 21:56/);
  assert.match(route(crown,hills),/08:11 → 08:48.*21:48 → 21:56/);
  assert.equal(route({...crown,name:"Hotel Appi Grand"},hills),route(crown,hills));
  assert.equal(route({...hills,name:"Hotel Appi Grand"}),route());
  assert.equal(route(crown,hills,"2027-04-01"),"");
  assert.match(guide.transfer(hills.start,hills),/08:43 → 08:56.*13:45 → 15:15.*¥3,500.*2027-01-12/);
});

test("Nozo reference excludes regular season and separates evening station and ski services",()=>{
  const n=stay("ノゾホテル",[43.3427835,142.3618269],"2026-12-01","2026-12-03");
  const ski=guide.render("2026-12-02","furano",{from:n,to:n});
  assert.match(ski,/北之峰.*<details>.*11:30 → 11:45.*Furano Marche.*15:30 → 15:45/);
  assert.doesNotMatch(ski,/20:30 → 20:50/);
  assert.match(guide.transfer(n.start,n),/20:30 → 20:50.*21:00 → Nozo 21:10/);
  assert.doesNotMatch(guide.transfer(n.end,n),/20:30 → 20:50/);
  assert.doesNotMatch(guide.render("2027-01-01","furano",{from:n}),/Nozo/);
});

test("Jozankei arrival map, return times and JR Tower walking photos follow stay boundaries",()=>{
  const j=stay("定山渓ビューホテル",[42.9693589,141.167419]);
  const t=stay("JRタワーホテル日航札幌",[43.0682182,141.3523816]);
  assert.match(guide.transfer(j.start,j),/09:00–19:00.*tel:\+81115983339.*13:45.*14:50.*station_map.png/);
  assert.match(guide.transfer(j.end,j),/10:00 → 10:50/);
  assert.doesNotMatch(guide.transfer(j.end,j),/13:45/);
  assert.equal(guide.transfer(t.start,t).match(/img_pict_jr_0[1-7].jpg/g).length,7);
  assert.match(guide.transfer(t.end,t),/7 至 1/);
  assert.equal(guide.transfer(t.start,{...t,confirmed:false}),"");
});

test("Morioka indoor route and nearby station walks stay specific to the property",t=>{
  const day="2027-01-16";
  t.mock.method(Date,"now",()=>Date.parse(day+"T22:40:00+09:00"));
  const hotel="ホテルメトロポリタン盛岡";
  assert.match(boundary(hotel,day),/07:00–22:40.*10:00–20:30.*現時.*map2.gif/);
  assert.doesNotMatch(boundary(hotel,"2027-01-17"),/現時/);
  assert.match(boundary(hotel+" NEW WING",day),/3 分鐘.*過馬路.*map1.jpg/);
  assert.match(boundary("Richmond Hotel Morioka Ekimae",day),/北口.*3 分鐘/);
  assert.match(boundary("天然温泉 さんさの湯 ドーミーイン盛岡",day),/南口.*12 分鐘/);
  assert.match(boundary("コンフォートホテル北上",day),/北上站旁/);
});

test("Separate public alternative, arrival maps and winter ski detours",()=>{
  const day="2027-01-16";
  assert.match(boundary("Hotel Shion",day),/access04.png.*東口 10/);
  assert.doesNotMatch(boundary("Hotel Shion",day,true),/access04.png/);
  assert.match(boundary("Hotel Taikan",day),/無預約當日停駛/);
  assert.doesNotMatch(boundary("Hotel Taikan",day),/29 號|access04/);
  assert.match(boundary("Kamenoi Hotel Tazawako",day),/free-bus_sp.png/);
  assert.match(boundary("Kamenoi Hotel Tazawako",day,true),/只有 08:00、09:00 途經/);
});

test("Recovery 05E keeps all eight scheduled journeys and winter photo directions",()=>{
  const d="2027-01-16";
  const zao=boundary("蔵王四季のホテル",d);
  assert.match(zao,/10:30 → 11:10.*14:00 → 14:40.*img_way02-1.jpg.*img_way02-2.jpg.*img_way02-3.jpg/);
  assert.match(boundary("Zao Shiki no Hotel",d,true),/09:30 → 10:10.*13:00 → 13:40/);
  assert.doesNotMatch(boundary("Zao Shiki no Hotel",d,true),/img_way/);
  assert.doesNotMatch(boundary("Zao Shiki no Hotel","2027-03-16"),/img_way02-/);
  assert.match(boundary("Hotel Oak Forest Hakuba",d),/2027-01-15 JST.*16:10 → 16:25.*17:10 → 17:25.*16:17 → 16:25.*17:17 → 17:25/);
  assert.match(boundary("ホテルオークフォレスト",d,true),/09:00 → 09:15.*10:00 → 10:15.*09:00 → 09:07.*10:00 → 10:07/);
});
test("Stay safety guidance persists between transfer days, without speculative returns",()=>{
  const d="2027-01-18";
  const advice=name=>guide.stayAdvice(d,stay(name,[36.691167,137.833637]));
  assert.match(advice("Hotel Oak Forest Hakuba"),/冬季封閉/);
  assert.match(advice("深山荘 高見屋"),/20 級石梯/);
  assert.match(advice("和歌（うた）の宿 わかまつや"),/Sky Cable.*Ropeway.*9525/);
  assert.equal(advice("Hotel Oak Forest Annex"),"");
  assert.equal(guide.stayAdvice("2027-01-21",stay("Wakamatsuya",[38,140])),"");
  assert.match(boundary("Nyuto Onsenkyo Tsurunoyu Onsen",d,true),/確認送站安排.*2139/);
  assert.match(boundary("乳頭温泉郷 妙乃湯",d,true),/回程站牌.*2740/);
});

test("05F station pickups keep direction-specific booking terms separate",()=>{
  const day="2027-01-16";
  for(const leaving of [true,false])
    assert.match(boundary("Marillen Hotel Hakuba",day,leaving),/07:00–22:00.*24 小時/);
  assert.match(boundary("白馬八方温泉 ホテル五龍館",day),/抵達前兩日.*2027-01-14 JST/);
  assert.doesNotMatch(boundary("Hotel Goryukan",day,true),/抵達前兩日/);
  assert.match(boundary("Lime Resort Myoko",day),/09:00–18:00.*8 分鐘.*2027-01-15.*transfer.png.*Landmark/);
  assert.match(boundary("Hotel Taiko",day),/必須預約.*09:00–18:00/);
  assert.doesNotMatch(boundary("Hotel Taiko",day),/2027-01-15|Landmark/);
});
test("05F resort and walking guidance remains separate from hotel shuttles",()=>{
  const d="2027-01-18";
  assert.match(boundary("Hotel Ichinose",d),/一の瀬.*15 人.*高速公路費/);
  assert.match(guide.stayAdvice(d,stay("志賀パレスホテル",[36,138])),/澀峠.*免費接駁/);
  assert.match(guide.stayAdvice(d,stay("Address Nozawa",[36,138])),/總站 2.*遊路 5.*長坂纜車 9.*日影纜車 10/);
  assert.match(boundary("Haus St.Anton Hotel & Jam Factory",d),/img_01.png.*2 分鐘/);
});

test("05G access notes distinguish unconfirmed, unavailable and scheduled transfers",()=>{
  const d="2027-01-16";
  assert.match(boundary("Akakura Wakui Hotel",d),/冬季接送未確認.*的士/);
  assert.match(boundary("Active Life Madarao",d),/不提供.*飯山/);
  assert.match(boundary("松泉閣 花月",d),/5 分鐘/);
  assert.match(boundary("Yuzawa New Otani",d),/LiVEMAX.*7 分鐘/);
  assert.match(boundary("Lodge Oka",d),/250 米.*300 米.*積雪/);
  assert.match(boundary("Kagura White Horse Inn",d),/不提供.*20 分鐘.*100 米/);
  assert.match(boundary("Yuzawa Grand Hotel",d,true),/3 分鐘.*斜路.*未公布/);
  assert.doesNotMatch(boundary("Yuzawa Grand Hotel",d,true),/025-785/);
  for(const leaving of [false,true])
    assert.match(boundary("HATAGO Isen",d,leaving),/來回均須預約.*2027-01-15 18:00.*15:15.*15:45.*11:00.*11:30/);
});

test("05H station reservations and winter guidance stay hotel-specific",()=>{
  const d="2027-01-16";
  assert.match(boundary("宝川温泉 汪泉閣",d),/10:00–16:00.*reservationform.*15:15/);
  assert.doesNotMatch(boundary("宝川温泉 汪泉閣",d,true),/reservationform/);
  assert.match(boundary("軽井沢マリオットホテル",d),/中輕井澤.*14:30 15:30 17:00 18:00 19:00/);
  assert.match(boundary("Hotel Indigo Karuizawa",d,true),/09:00 10:00 11:00 12:00 17:10 18:00/);
  assert.match(boundary("星のや軽井沢",d),/入住及退房.*中輕井澤.*reservations/);
  assert.match(boundary("愛真館",d),/2027-01-13 17:00.*前台付款/);
  assert.match(boundary("ANA Crowne Plaza Resort Appi Kogen",d),/Tower.*0328.pdf.*公共巴士/);
  const onsen=boundary("ANA Holiday Inn Resort Appi Kogen Onsen",d,true);
  assert.match(onsen,/15:45 → 17:20.*白樺.*公共巴士/);
  assert.doesNotMatch(onsen,/08:27|tablecheck/);
  const wing=boundary("ホテルメトロポリタン盛岡 ニューウイング",d);
  assert.match(wing,/NEW WING.*3 分鐘/);
  assert.doesNotMatch(wing,/07:00|22:40/);
});

test("JST booking alerts roll over year boundaries and never invent date-only deadlines",()=>{
  const now=Date.parse("2026-12-31T16:30:00+09:00");
  const s=guide.bookingStatus("2027-01-01","17:00",now);
  assert.equal(s.lead,1440);
  assert.match(s.text,/1 日 30 分鐘/);
  assert.equal(guide.bookingStatus("2027-01-01","17:00",s.at-7200000).lead,60);
  assert.equal(guide.bookingStatus("2027-01-01","17:00",s.at).enabled,false);
  assert.match(guide.bookingStatus("2027-01-01","17:00",s.at).text,/期限已過/);
  const pending=guide.bookingStatus("2027-01-02","",now);
  assert.equal(pending.at,Date.parse("2027-01-01T09:00:00+09:00"));
  assert.match(guide.bookingStatus("2026-12-31","",now).text,/今日截止/);
  assert.match(guide.bookingStatus("2026-12-30","",now).text,/期限已過/);
  const h=boundary("ANA Crowne Plaza Resort Appi Kogen","2027-01-16");
  assert.match(h,/data-date="2027-01-15" data-time="23:59".*Morioka.*data-date="2027-01-12" data-time="".*Hanamaki/);
});

test("date-only booking reminders stay before the date and preserve long multilingual calendar text",()=>{
  const now=Date.parse("2027-01-15T17:00+09:00");
  const reminder=guide.bookingStatus("2027-01-16","",now);
  assert.equal(reminder.enabled,true);
  assert.equal(reminder.at,now+300000);
  assert.equal(guide.bookingStatus("2027-01-16","",now+7*3600000).enabled,false);
  const text="SUMMARY:"+"預約酒店送迎バス".repeat(9)+"\r\nEND:VEVENT\r\n";
  const folded=guide.foldCalendar(text);
  assert.ok(folded.split("\r\n").every(x=>Buffer.byteLength(x)<=75));
  assert.equal(folded.replaceAll("\r\n ",""),text);
});

test("Sahoro separates airport and station deadlines, fares and directions",()=>{
  const s=stay("サホロリゾートホテル",[43.166868,142.813247],"2027-02-19","2027-02-23");
  const a=guide.transfer(s.start,s),b=guide.transfer(s.end,s);
  assert.match(a,/SAH03.*12:15.*SAH07.*18:55.*2027-02-09 JST.*09:20 → 09:35.*2027-02-18 17:00 JST/);
  assert.match(b,/11,300.*SAH06.*SAH10.*12:30 → 14:50 → 15:00.*2027-02-13 JST.*09:40 → 09:55.*2027-02-22 17:00 JST/);
  assert.doesNotMatch(a,/SAH10|SAH06/);
  assert.doesNotMatch(b,/SAH03|SAH07/);
  assert.equal(guide.transfer(s.start,{...s,confirmed:false}),"");
  assert.equal(guide.transfer(s.start,{...s,pin:[39,140]}),"");
  assert.equal(guide.transfer(s.start,{...s,name:"Club Med Sahoro"}),"");
  assert.doesNotMatch(guide.transfer("2027-03-31",{...s,start:"2027-03-31",end:"2027-04-01"}),/SAH03/);
  const last=tr.lookup("sahoro","","2027-04-01")[4];
  assert.deepEqual(last[0],[]);
  assert.equal(last[1].length,9);
  assert.equal(guide.transfer("2027-04-01",{...s,start:"2027-04-01",end:"2027-04-02"}),"");
});

test("hotel transfers can be reviewed in advance without ski days or duplicate cards",t=>{
  global.wording=zh=>zh;
  t.after(()=>delete global.wording);
  const h=stay("LiVEMAX Resort Hachimantai Forest",[39.8969006,140.9676586],"2027-01-20","2027-01-23");
  const html=lodging.accessPanel("2027-01-20",[h,inn,forest],"2027-01-10");
  assert.match(html,/送站查詢.*LiVEMAX.*90 分鐘.*9 分鐘.*Route-Inn/);
  assert.equal(html.split("90 分鐘").length,2);
  const during=lodging.accessPanel("2027-01-21",[h,inn,forest],"2027-01-21");
  assert.doesNotMatch(during,/Route-Inn|ゆこたん|90 分鐘/);
  assert.match(during,/回程/);
});

test("local hotel aliases match a property pin and its transfer card",async()=>{
  const location=require("../data/stay-location.js");
  for(const name of ["八幡平 Forest","リブマックスリゾート八幡平フォレスト","Sahoro Resort Hotel","サホロリゾートホテル"]){
    const [item]=await location.findPlaces(name,new Set(),true,null,()=>assert.fail("unexpected request"));
    assert.equal(item.source,"property");
    assert.ok(guide.transfer("2027-02-19",stay(item.name,item.pin,"2027-02-19","2027-02-23")));
  }
});
