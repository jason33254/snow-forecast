const test = require("node:test");
const assert = require("node:assert/strict");
const { lookup, match } = require("../data/trip-transport.js");
const { directions } = require("../data/lodging.js");
const resorts = require("../snow_data.json").resorts;
const date = "2027-01-17";
test("all resorts accept both Maps modes, with built-in and imported reference timetables", () => {
  let count = 0;
  for (const r of resorts) {
    const dest = [r.name_ja, r.pref_ja, "日本"].join(" ");
    for (const mode of ["driving", "transit"]) {
      const url = new URL(directions("39,141", dest, mode));
      assert.equal(url.searchParams.get("destination"), dest);
      assert.equal(url.searchParams.get("travelmode"), mode);
    }
    const service = lookup(r.id, r.name_ja, date);
    if (!service) continue;
    count++;
    assert.ok(service[0] <= date && date <= service[1], r.id);
    assert.match(service[5], /^https:/,r.id);
    for (const runs of service[4]) {
      assert.ok(runs.length);
      runs.forEach(([a, b], i) => {
        assert.match(a, /^\d\d:\d\d$/);
        assert.ok(a < b);
        if (i) assert.ok(a >= runs[i - 1][0]);
      });
    }
  }
  // Amihari publishes departures only and is checked separately.
  assert.equal(count, 69 + Object.values(require("../data/winter-gtfs.js")).filter(r=>date in r.calendar).length + require("../data/transport-imports.js").filter(r=>r.days.includes(date)).length);
});
test("Appi uses scheduled times with inclusive limits and no margins", () => {
  const runs = lookup("appi", "", date)[4];
  for (const start of ["08:00", "09:06", "09:20"]) {
    const { go, ret } = match(runs, start, "16:06");
    assert.deepEqual(go.slice(0, 2), ["07:40", "09:06"]);
    assert.equal(ret[0], "16:06");
  }
});
test("Cortina next service stops after the last return", () => {
  const runs = lookup("hakuba_cortina", "", date)[4];
  assert.equal(match(runs, "09:00", "16:00").ret[0], "16:30");
  assert.equal(match(runs, "09:00", "16:00", "", "16:30").ret[0], "17:10");
  assert.equal(match(runs, "09:00", "16:00", "", "17:10").ret, undefined);
});
test("Niseko seasonal service and estimated free shuttle stay separate", () => {
  const last = (d) => lookup("niseko_annupuri", "", d)[4][1].at(-1)[0];
  assert.equal(last("2027-03-22"), "20:04");
  assert.equal(last("2027-03-23"), "16:34");
  assert.equal(lookup("niseko_hanazono", "", date, 1, true)[8], true);
});
test("Echigo Kogen uses the orange line arrival and east exit", () => {
  const { go } = match(lookup("yuzawa_kogen", "", date)[4], "09:00", "16:00");
  assert.deepEqual(go, ["08:50", "08:53", "橙線 ORANGE", "東口 5 號站"]);
});

test("Niseko uses the confirmed morning pin, respecting overrides and checkout", (t) => {
  const { preferences } = require("../data/trip-transport.js");
  const id = "niseko_hanazono",
    stay = {
      name: "Hotel KANRONOMORI",
      pin: [42.846507, 140.622952],
      confirmed: true,
      start: "2027-01-16",
      end: date,
    };
  const raw = { mode: "transit" };
  global.personal = {
    transport: { [date + "/" + id]: raw },
    stays: [
      stay,
      { ...stay, pin: [42.864165, 140.719386], start: date, end: "2027-01-20" },
    ],
  };
  t.after(() => delete global.personal);
  const station = () => preferences(date, id).station;
  assert.equal(station(), 10);
  assert.equal(preferences("2027-01-18", id).station, 5);
  raw.station = 1;
  assert.equal(station(), 1);
  raw.station = -1;
  stay.confirmed = false;
  assert.equal(station(), -1);
  stay.confirmed = true;
  stay.name = "Another hotel";
  assert.notEqual(station(), 10);
  stay.pin = [42.862594, 140.698137];
  assert.equal(station(), 1);
  assert.notEqual(preferences(date, "niseko").station, 1);
  assert.equal(preferences(date, "appi").station, -1);
  stay.pin = [39, 141];
  assert.equal(station(), -1);
});
test("Kanronomori connections never board a departed bus and include the last leg", () => {
  const runs = lookup("niseko_hanazono", "", date, 10)[4];
  const { go, ret, last } = match(runs, "09:00", "16:00");
  assert.deepEqual(go.slice(0, 2), ["08:30", "10:13"]);
  assert.deepEqual(go[4], ["08:45", "09:04"]);
  assert.deepEqual(ret.slice(0, 2), ["16:00", "18:17"]);
  assert.deepEqual(ret[4], ["17:07", "18:07"]);
  assert.equal(last, "19:00");
  assert.equal(lookup("niseko_annupuri", "", date, 10)[4][0][0][1], "08:05");
  for (const id of [
    "niseko_hanazono",
    "niseko",
    "niseko_village",
    "niseko_annupuri",
  ])
    for (let i = 0; i <= 10; i++)
      for (const leg of lookup(id, "", date, i)[4])
        for (const [a, b, , , via] of leg) {
          assert.ok(a < b);
          if (via) assert.ok(a < via[0] && via[0] <= via[1] && via[1] < b);
        }
});

test("Service follows each ski day and bus reminders use the same timetable", (t) => {
  const { preferences } = require("../data/trip-transport.js");
  const { departures } = require("../data/bus-reminders.js");
  const id = "niseko_hanazono";
  const raw = { mode: "transit", free: false };
  global.personal = {
    stays: [
      {
        start: "2027-01-16",
        end: "2027-01-18",
        confirmed: true,
        pin: [42.862594, 140.698137],
      },
    ],
    transport: { [date + "/" + id]: raw },
  };
  t.after(() => delete global.personal);
  const choice = () => preferences(date, id);
  assert.equal(choice().free, true);
  assert.equal(departures(date, id, choice(), { lookup, match }).out, "08:20");
  assert.doesNotMatch(lookup(id, id, date, 1, true)[7], /data-field="service"/);
  raw.free = true;
  raw.end = "19:55";
  assert.equal(choice().free, true);
  raw.station = 3;
  assert.equal(choice().free, false);
  raw.station = 1;
  raw.miss = ["08:20", ""];
  assert.equal(choice().free, true);
  raw.miss = ["", "20:08"];
  assert.equal(
    departures(date, id, choice(), { lookup, match }).back,
    undefined,
  );
  raw.station = 0;
  global.personal.transport[date + "/niseko"] = {
    mode: "transit",
    station: 0,
    end: "20:00",
  };
  assert.equal(preferences(date, "niseko").free, false);
});

test("Move, checkout and check-in use independent stops and reminder legs", (t) => {
  const transport = require("../data/trip-transport.js");
  const { departures, events } = require("../data/bus-reminders.js");
  const day = "2026-12-19",
    id = "niseko_hanazono";
  const hotel = {
    name: "Hotel KANRONOMORI",
    pin: [42.846507, 140.622952],
    confirmed: true,
    start: "2026-12-16",
    end: day,
  };
  const hirafu = {
    name: "Hirafu",
    pin: [42.862594, 140.698137],
    confirmed: true,
    start: day,
    end: "2026-12-21",
  };
  const raw = { mode: "transit" };
  global.personal = { transport: { [day + "/" + id]: raw } };
  t.after(() => delete global.personal);
  function check(stays) {
    global.personal.stays = stays;
    return departures(day, id, transport.preferences(day, id), transport);
  }
  assert.deepEqual(check([hotel]), { out: "08:30" });
  assert.deepEqual(check([hirafu]), { back: "16:08", last: "20:08" });
  const moved = check([hotel, hirafu]);
  assert.deepEqual(moved, { out: "08:30", back: "16:08", last: "20:08" });
  assert.deepEqual(
    events(day, id, moved, { rides: true, last: true, lead: 10 }, "en", 0).map(
      (x) => x.kind,
    ),
    ["out", "back", "last"],
  );
  raw.station = 3;
  assert.equal(check([hotel, hirafu]).last, "20:08");
  raw.station = -1;
  assert.deepEqual(check([hotel, { ...hirafu, confirmed: false }]), {
    out: "08:30",
  });
  assert.deepEqual(
    check([
      { ...hirafu, end: day, start: hotel.start },
      { ...hotel, start: day, end: hirafu.end },
    ]),
    { out: "08:20", back: "16:00", last: "19:00" },
  );
});
test("Next return preserves the displayed outbound after Next outbound", (t) => {
  const transport = require("../data/trip-transport.js");
  const id = "niseko_hanazono",
    raw = { mode: "transit", miss: ["08:30", ""] };
  global.personal = {
    transport: { [date + "/" + id]: raw },
    stays: [
      {
        name: "Hotel KANRONOMORI",
        pin: [42.846507, 140.622952],
        confirmed: true,
        start: "2027-01-16",
        end: "2027-01-18",
      },
    ],
  };
  global.getResortTitle = () => id;
  global.lodging = { routes: () => "" };
  global.busReminders = { panel: () => "" };
  t.after(() => {
    delete global.personal;
    delete global.getResortTitle;
    delete global.lodging;
    delete global.busReminders;
  });
  const card = () => transport.card(date, { id }).split("<details>")[0];
  assert.match(card(), /09:15/);
  raw.miss[1] = "16:00";
  assert.match(card(), /09:15/);
  assert.match(card(), /17:00/);
});

test("swaps move preferences by visit id and drop obsolete route selections",()=>{
  const {remap}=require("../data/trip-transport.js");
  const a="2027-01-17", b="2027-01-18", ka=a+"/appi", kb=b+"/appi";
  const before=[a,b].map((date,id)=>({id,date,resort:"appi"}));
  const after=before.map((v,i)=>({...v,date:i?a:b}));
  const first={mode:"transit",start:"09:20",end:"16:00"};
  const second={mode:"driving",start:"09:00",end:"15:00"};
  const records={[ka]:{...first,station:3,manualBack:"16:10",miss:["09:00",""]},[kb]:second};
  assert.deepEqual(remap(records,before,after,true),{[ka]:second,[kb]:first});
  const opt={rides:true,lead:15,last:false};
  assert.deepEqual(remap({[ka]:opt},before,after),{[kb]:opt});
  assert.deepEqual(remap(records,before,[]),{});
});

test("Iroha terminus preserves the guest shuttle ID and United A/B offsets",()=>{
  const [out,back]=lookup("niseko_hanazono","",date,11)[4];
  assert.deepEqual(out[0],["08:00","09:13"]);
  assert.deepEqual(back.at(-1),["20:00","21:13"]);
  assert.deepEqual(lookup("niseko_annupuri","",date,11)[4][0][0],["08:00","08:04"]);
  assert.match(lookup("niseko_annupuri","",date,10)[2],/甘露/);
});

test("V2 pairs only columns serving both stops in the full service period", () => {
  for (const [id, first, arrival, last] of [
    ["hakuba_happo","07:37","07:45","18:04"],
    ["hakuba_iwatake","07:37","08:06","17:42"],
    ["hakuba_tsugaike","07:37","08:21","17:27"],
    ["hakuba_norikura","07:37","08:28","17:20"],
    ["hakuba47","07:41","07:56","17:00"],
  ]) {
    const [start,end,,, [out,back]] = lookup(id,"",date);
    assert.deepEqual([start,end],["2026-12-23","2027-03-08"]);
    assert.deepEqual(out[0],[first,arrival,"V2"]);
    assert.equal(back.at(-1)[0],last);
    assert.equal(new Set(out.map(row=>row[0])).size,out.length);
  }
  assert.ok(!lookup("hakuba_norikura","",date)[4][0].some(row=>row[0]==="08:47"));
});

test("winter routes respect service days, holiday exceptions and reservations", () => {
  const times = (id,d=date) => lookup(id,id,d)?.[4];
  assert.equal(times("jungle_jungle","2027-01-12"),undefined);
  assert.deepEqual(times("jungle_jungle","2027-01-11")[0][0],["08:10","08:35"]);
  assert.deepEqual(times("jungle_jungle","2027-03-22")[1],[["16:10","16:40"]]);
  assert.equal(times("minakami_kogen","2027-01-18"),undefined);
  assert.equal(times("zao")[0][0][0],"07:00");
  assert.equal(times("zao","2027-01-12")[0][0][0],"08:00");
  assert.equal(times("shiga_central","2027-01-15")[0].at(-1)[0],"21:00");
  assert.equal(times("shiga_central")[0].at(-1)[0],"17:05");
  assert.match(lookup("sahoro","",date)[6],/只限酒店住客/);
  assert.deepEqual(times("takasu")[1].at(-1),["17:20","17:40"]);
  assert.equal(times("kamui")[1].at(-1)[0],"16:50");
  assert.equal(times("santa_present_park")[1].at(-1)[0],"17:12");
});

test("winter buses respect New Year closures, March changes and estimated arrivals",()=>{
  const sendai=d=>lookup("spring_valley_izumi","Sendai",d);
  for(const day of ["2026-12-29","2027-01-03"])assert.equal(sendai(day),undefined);
  assert.deepEqual(sendai("2026-12-28")[4][0],[["08:10","09:10"]]);
  assert.deepEqual(sendai("2027-03-06")[4][1],[["17:30","18:30"]]);
  assert.deepEqual(sendai("2027-03-07")[4][1],[["16:40","17:40"]]);
  assert.ok(sendai(date)[8]);
  assert.equal(lookup("ichirino","", "2027-01-01"),undefined);
  assert.deepEqual(lookup("ichirino","","2027-01-04")[4][1].at(-1),["16:00","17:00"]);
  // Do not schedule matches or reminders using a synthesized one-hour arrival.
  assert.equal(lookup("amihari_onsen","",date),undefined);
});
test("Hokkaido direct runs respect Kiroro season changes and skipped stops", () => {
  const kiroro = d => lookup("kiroro","",d)[4];
  assert.deepEqual(kiroro("2026-12-18"),[[["08:00","09:20"]],[["15:45","16:40"]]]);
  assert.deepEqual(kiroro("2026-12-19")[0].at(-1),["09:45","10:50"]);
  // Monday uses B even on a Japanese holiday, then switches to A in March.
  assert.deepEqual(kiroro("2027-01-11")[1].at(-1),["17:05","18:00"]);
  assert.deepEqual(kiroro("2027-03-01")[1].at(-1),["17:20","18:15"]);
  assert.equal(match(kiroro(date),"09:15","16:10").go[0],"08:00");
  assert.deepEqual(lookup("sapporo_kokusai","",date)[4],[[["08:40","10:30"]],[["16:00","17:50"]]]);
  assert.deepEqual(lookup("pippu","",date)[4][1].at(-1),["17:25","18:05"]);
});
test("Geto uses its own A/B/C calendar including spring service gaps", () => {
  const runs = d => lookup("geto","",d)?.[4];
  assert.equal(runs("2027-02-12")[0].length,7);
  assert.equal(runs("2027-02-27")[0].length,5);
  assert.equal(runs("2027-03-29"),undefined);
  assert.equal(runs("2027-04-05"),undefined);
  assert.deepEqual(runs("2027-04-10")[1].at(-1),["16:45","17:35"]);
});
test("Minowa booking period and Aomori Station holiday returns", () => {
  const minowa = d => lookup("inawashiro_minowa","",d);
  assert.equal(minowa("2027-01-04"),undefined);
  assert.match(minowa("2026-12-28")[6],/16:00/);
  assert.deepEqual(minowa("2027-01-11")[4][1][0],["17:10","18:05"]);
  const moya = d => lookup("moya_hills","",d)?.[4];
  assert.equal(moya("2027-01-01"),undefined);
  assert.deepEqual(moya("2027-01-11")[1].at(-1),["16:25","17:08"]);
  assert.deepEqual(moya("2027-01-12")[1].at(-1),["17:05","17:56"]);
});

test("2026–27 Tohoku service windows, exact departures and last returns", () => {
  const hotel = lookup("shizukuishi", "", date);
  assert.match(hotel[6], /只限.*住客.*3 日/);
  assert.deepEqual(match(hotel[4],"09:00","16:30"), {
    go:["09:00","09:50"],ret:["16:30","17:25"],last:"16:30"
  });
  const jr = lookup("hakkoda", "", date);
  assert.match(jr[6], /1,290.*去程須預約/);
  assert.deepEqual(match(jr[4],"09:10","15:03"), {
    go:["08:10","09:10"],ret:["15:03","15:58"],last:"15:03"
  });
  assert.equal(match(jr[4],"09:10","15:04").ret,undefined);
  for(const [id,before,start,end,after] of [
    ["shizukuishi","2026-12-17","2026-12-18","2027-03-28","2027-03-29"],
    ["hakkoda","2026-11-11","2026-11-12","2027-03-31","2027-04-01"]
  ]) {
    for(const d of [before,after]) assert.equal(lookup(id,"",d),undefined);
    for(const d of [start,end]) assert.ok(lookup(id,"",d));
  }
});
test("hotel-only buses remain viewable without automatic picks or alerts",()=>{
  const transport=require("../data/trip-transport.js");
  const picks=require("../data/daily-picks.js");
  const alerts=require("../data/bus-reminders.js");
  const plan={direction:"both",start:"10:00",end:"16:00",miss:[]};
  for(const id of ["shizukuishi","sahoro"]){
    assert.ok(lookup(id,"",date));
    assert.equal(picks.service(transport,date,{id},plan),null);
    const values=alerts.departures(date,id,plan,transport);
    assert.equal(values.manual,true);
    assert.equal(values.last,undefined);
  }
});

test("Bankei Maruyama line uses ski stop times and the two New Year exceptions",()=>{
  for(const d of ["2026-12-20","2026-12-30","2027-01-02",date,"2027-03-31"]){
    const row=lookup("sapporo_bankei","",d);
    assert.deepEqual(row[4].map(list=>list.length),[21,24]);
    assert.deepEqual(row[4][0][0],["07:44","07:57"]);
    assert.deepEqual(match(row[4],"09:00","21:32"),{
      go:["08:40","08:53"],ret:["21:32","21:45"],last:"21:32"
    });
    assert.equal(match(row[4],"09:00","21:33").ret,undefined);
  }
  for(const d of ["2026-12-31","2027-01-01"]){
    const row=lookup("sapporo_bankei","",d);
    assert.deepEqual(row[4].map(list=>list.length),[6,6]);
    assert.deepEqual(match(row[4],"08:00","18:14"),{
      go:["08:40","08:53"],ret:undefined,last:"18:13"
    });
    assert.equal(require("../data/bus-reminders.js").departures(d,"sapporo_bankei",
      {direction:"both",start:"09:00",end:"16:00"},require("../data/trip-transport.js")).last,"18:13");
  }
});
test("Aizu-Wakamatsu public service serves Nekoma South and respects winter bounds",()=>{
  const row=lookup("nekoma","",date);
  assert.match(row[3],/南區/);
  assert.deepEqual(match(row[4],"09:00","16:00"),{
    go:["08:00","08:45"],ret:["17:05","18:13"],last:"17:05"
  });
  assert.deepEqual(row.slice(0,2),["2026-12-12","2027-04-04"]);
  const alerts=require("../data/bus-reminders.js");
  for(const [id,d] of [["nekoma","2027-04-05"],["sapporo_bankei","2026-12-19"]])
    assert.equal(alerts.departures(d,id,{direction:"both"},require("../data/trip-transport.js")).manual,true);
});

test("Hokkaido reference services use exact terminal pairs and last departures",()=>{
  const cases=[
    ["fus_snow",2,"08:45","09:30","16:15","17:00"],
    ["niseko_moiwa",6,"07:34","07:54","20:40","20:53"],
    ["mount_racey",10,"07:41","08:20","18:20","19:02"],
    ["furano",7,"09:55","11:55","15:55","17:55"]
  ];
  for(const [id,count,dep,arr,last,end] of cases){
    const row=lookup(id,"",date);
    assert.deepEqual(row[4].map(r=>r.length),[count,count]);
    assert.deepEqual(match(row[4],arr,last),{go:[dep,arr],ret:[last,end],last});
    assert.equal(match(row[4],arr,"22:00").ret,undefined);
    assert.equal(lookup(id,"","2027-04-01"),undefined);
  }
  assert.deepEqual(lookup("furano","",date)[4][1].map(r=>r[1]),
    ["08:30","10:00","11:05","12:30","14:20","15:20","17:55"]);
});
test("Fu’s special dates and out-of-calendar Sapporo trips never generate automatic reminders",()=>{
  const alerts=require("../data/bus-reminders.js"), transport=require("../data/trip-transport.js");
  for(const [id,d] of [["sapporo_moiwa","2026-11-30"], ...["2026-12-31","2027-01-01","2027-01-15"].map(d=>["fus_snow",d])]){
    assert.equal(lookup(id,"",d),undefined);
    const values=alerts.departures(d,id,{direction:"both",start:"10:00",end:"16:00"},transport);
    assert.equal(values.manual,true);
    assert.equal(values.last,undefined);
  }
  for(const d of ["2026-12-26","2027-01-02","2027-03-22"]) assert.ok(lookup("fus_snow","",d));
});

test("Hokkaido winter schedules distinguish New Year trips and cancellations",()=>{
  const eve="2026-12-31", holiday="2027-01-01";
  const runs=(id,d)=>lookup(id,"",d)?.[4];
  assert.deepEqual(match(runs("asahidake",holiday),"09:03","16:55"),{
    go:["07:15","09:03"],ret:["16:55","18:33"],last:"16:55"
  });
  assert.deepEqual(runs("nayoro_piyashiri",eve).map(v=>v.length),[2,2]);
  assert.equal(runs("nayoro_piyashiri",holiday),undefined);
  assert.equal(runs("kamifurano_hinode",holiday),undefined);
  assert.equal(runs("kamifurano_hinode",date)[0][0][0],"07:05");
  const alerts=require("../data/bus-reminders.js"), transport=require("../data/trip-transport.js");
  const plan={direction:"both",start:"10:00",end:"16:00"};
  const early=alerts.departures(eve,"nayoro_piyashiri",plan,transport);
  assert.equal(early.last,"13:50");
  assert.equal(early.back,undefined);
  assert.equal(alerts.departures("2027-01-02","nayoro_piyashiri",plan,transport).last,"17:00");
});

test("Tokachi uses correct terminal stops and only verified weekend timetable dates",()=>{
  for(const id of ["churui_hakugindai","makubetsu_akenogaoka"]){
    for(const day of ["2026-12-29","2026-12-30","2027-01-11",date])assert.ok(lookup(id,"",day));
    for(const day of ["2026-12-31","2027-01-02","2027-01-18"])assert.equal(lookup(id,"",day),undefined);
  }
  const south=lookup("churui_hakugindai","",date);
  assert.match(south[6],/11 號/);
  assert.deepEqual(south[4][0][4],["15:30","17:00"]);
  const east=lookup("makubetsu_akenogaoka","",date);
  assert.deepEqual(east[4][1].map(pair=>pair[1]),["08:21","09:41","11:16","12:56","14:56","16:56","21:01"]);
});

test("Iwate Kogen limits service to reviewed dates and shows the booking number", () => {
  assert.equal(lookup("iwate_kogen", "", "2026-12-19"), undefined);
  const service = lookup("iwate_kogen", "", date);
  assert.match(service[6], /019-693-4000/);
  assert.deepEqual(service[4][0][0], ["08:30", "09:15"]);
  assert.deepEqual(service[4][1].at(-1), ["16:30", "17:15"]);
});

test("Tazawako uses the ski stop on the Nyuto line", () => {
  const [out, back] = lookup("nyuto", "", date)[4];
  assert.deepEqual([out.length, back.length], [11, 12]);
  assert.deepEqual(out[0], ["06:55", "07:22"]);
  assert.deepEqual(back.at(-1), ["18:36", "19:01"]);
});

test("Kyowa skips two round trips on holidays without changing weekday results", () => {
  for (const day of ["2027-01-01", "2027-01-02", "2027-01-11", date, "2027-02-23"]) {
    const [out, back] = lookup("kyowa_ski", "", day)[4];
    assert.deepEqual(out, [["08:10","08:34"], ["15:26","15:50"]]);
    assert.deepEqual(back, [["08:40","09:04"], ["15:55","16:19"]]);
  }
  assert.deepEqual(lookup("kyowa_ski", "", "2027-01-18")[4].map(r => r.length), [4,4]);
  assert.equal(lookup("kyowa_ski", "", "2027-03-01"), undefined);
});

test("Yonezawa Bansei Line excludes Sundays, national holidays and New Year", () => {
  for (const day of [date, "2026-12-29", "2027-01-02", "2027-01-11", "2027-03-22"])
    assert.equal(lookup("yonezawa_ski", "", day), undefined);
  const [out,back] = lookup("yonezawa_ski", "", "2027-01-16")[4];
  assert.deepEqual(out[0], ["09:01","09:43"]);
  assert.deepEqual(back.at(-1), ["16:35","17:09"]);
});

test("Haguro New Year buses replace the winter schedule for three days", () => {
  for (const day of ["2027-01-01","2027-01-02","2027-01-03"]) {
    const service = lookup("hagurosan", "", day);
    assert.deepEqual(service[4].map(r=>r.length), [5,5]);
    assert.deepEqual(service[4][0][0], ["09:43","10:29"]);
    assert.deepEqual(service[4][1][0], ["11:35","12:24"]);
    assert.match(service[5], /shogatsu/);
  }
  for (const day of ["2026-12-31","2027-01-04"])
    assert.deepEqual(lookup("hagurosan", "", day)[4].map(r=>r.length), [3,3]);
});

test("Miyagi Zao reservation buses use distinct departure stations and season ends", () => {
  for (const [id, end, after, out, back] of [
    ["miyagi_zao_eboshi","2027-03-14","2027-03-15",["08:50","09:30"],["16:00","16:40"]],
    ["miyagi_zao_sumikawa","2027-03-22","2027-03-23",["09:10","10:40"],["16:10","17:40"]]
  ]) {
    assert.deepEqual(lookup(id,"",end)[4], [[out],[back]]);
    assert.match(lookup(id,"",date)[6], /reserv|予約|預約/i);
    assert.equal(lookup(id,"",after), undefined);
  }
});

test("EX28 uses the Nagano East Exit and four distinct Myoko stops", () => {
  for (const [id,arrival,last] of [
    ["myoko_suginohara","10:15","16:12"],["ikenotaira","10:22","16:06"],
    ["akakura","10:25","16:02"],["akakura_onsen","10:27","16:00"]
  ]) {
    const s=lookup(id,"",date);
    assert.match(s[2], /Nagano|長野/);
    assert.deepEqual(s[4][0][0],["08:50",arrival]);
    assert.deepEqual(s[4][1].at(-1),[last,"17:37"]);
    assert.equal(lookup(id,"","2027-04-01"),undefined);
  }
});

test("Yuzawa 07:40 terminates at Mitsumata on weekdays but reaches Naeba on holidays",()=>{
  for(const d of [date,"2027-01-11","2026-12-29","2027-03-22"]){
    const s=lookup("naeba","",d);
    assert.deepEqual(s[4][0][0],["07:40","08:25"]);
    assert.match(s[5],/holiday/);
    assert.deepEqual(s[4].map(a=>a.length),[18,21]);
  }
  for (const d of ["2026-12-28","2027-01-18"]) {
    const [out,back]=lookup("naeba","",d)[4];
    assert.deepEqual(out[0],["08:20","08:58"]);
    assert.deepEqual(back.slice(7,9),[["16:10","16:55"],["16:35","17:20"]]);
    const [ski,ret]=lookup("kagura","",d)[4];
    assert.deepEqual(ski[1],["07:40","08:00"]);
    assert.deepEqual(ret.slice(9,11),[["16:34","16:55"],["16:59","17:20"]]);
  }
});

test("Yuzawa local services continue after the express season",()=>{
  for(const id of ["naeba","kagura"]){
    for(const day of ["2027-03-23","2027-03-27","2027-03-31"]){
      const [out,back]=lookup(id,"",day)[4];
      assert.ok(!out.some(([t])=>["07:40","15:33","15:58","16:43"].includes(t)));
      assert.equal(back.at(-1)[1],"20:20");
    }
    assert.equal(lookup(id,"","2027-04-01"),undefined);
  }
});

test("Batch 6 winter endpoints, reservations and date limits", () => {
  const bus = (id, d = date) => lookup(id, "", d);
  assert.equal(bus("okutadami"), undefined);
  assert.match(bus("okutadami", "2027-01-03")[6], /15:00/);
  assert.equal(bus("romance_no_kamisama"), undefined);
  assert.deepEqual(bus("nozawa")[4].map(r => r.length), [10,10]);
  assert.deepEqual(bus("togari_onsen")[4][1].at(-1), ["17:00","17:30"]);
  assert.deepEqual(bus("takamine")[4][1].at(-1), ["16:18","17:20"]);
  assert.equal(bus("kijima_snow_park", "2027-01-18"), undefined);
  assert.deepEqual(bus("kijima_snow_park")[4][1].at(-1), ["17:18","17:48"]);
});

test("Togakushi and Sugadaira distinguish Saturdays, Sundays and holiday exceptions", () => {
  for (const [day,arrival,count] of [
    ["2026-12-30","11:18",11], ["2026-12-31","11:18",9],
    ["2027-01-11","11:18",9], ["2027-01-16","11:18",10],
    [date,"11:18",9], ["2027-01-18","11:23",11]
  ]) {
    assert.deepEqual(lookup("togakushi","",day)[4][1][1],["10:00",arrival]);
    assert.equal(lookup("sugadaira","",day)[4][1].length,count);
  }
});

test("walking links use direction-specific GTFS stops and confirmed lodging only", t => {
  const transport=require("../data/trip-transport.js");
  const stay={name:"Hotel",start:"2027-01-16",end:"2027-01-19",confirmed:true,pin:[42.85056,140.70376]};
  global.personal={stays:[stay],transport:{}};
  global.lodging={...require("../data/lodging.js"),routes:()=>""};
  global.getResortTitle=r=>r.id;
  global.busReminders={panel:()=>""};
  t.after(()=>{for(const key of ["personal","lodging","getResortTitle","busReminders"]) delete global[key]});
  const card=id=>{
    personal.transport[date+"/"+id]={mode:"transit"};
    return decodeURIComponent(transport.card(date,{id},["",""]));
  };
  const text=card("niseko_annupuri");
  assert.match(text,/destination=42.85058701,140.7037613/);
  assert.match(text,/origin=42.85017039,140.7037267/);
  stay.pin=[42.8467177,140.6761153];
  for(const [hotel,pole] of [
    [stay.pin,"42.8460581,140.6755945"],
    [[42.8465144,140.6847529],"42.8471078,140.6848419"],
  ]){
    stay.pin=hotel;
    const route=card("niseko_hanazono");
    assert.ok(route.includes("destination="+pole) && route.includes("origin="+pole));
  }
  stay.pin=[36.643,138.19];
  assert.match(card("akakura"),/destination=36.642884,138.189706/);
  assert.match(card("akakura"),/24 號/);
  stay.confirmed=false;
  assert.doesNotMatch(card("akakura"),/travelmode=walking/);
});
test("Chino buses use resort-specific stops and Alpico's Jan 4 timetable", () => {
  for (const [id,stop,arrival,last] of [
    ["shirakabako_royal_hill","南白樺湖","10:12","16:51"],
    ["shirakaba_ikenotaira","東白樺湖","10:17","16:48"],
    ["pilatus_tateshina","北八岳","10:39","15:45"],
  ]) {
    for (const day of ["2027-01-04","2027-04-29",date]) {
      const row = lookup(id,"",day);
      assert.ok(row[3].includes(stop));
      assert.equal(row[4][0][0][1],arrival);
      assert.equal(row[4][1].at(-1)[0],last);
      assert.equal(row[4][0].length,4);
    }
    assert.equal(lookup(id,"","2027-01-05")[4][0].length,2);
  }
});
test("Kiso weekday columns, Tambara special dates and Norikura stop limits", () => {
  const runs = (id,day) => lookup(id,"",day)[4];
  for (const day of ["2026-12-29","2027-01-11",date]) {
    const [out,back] = runs("kiso_fukushima",day);
    assert.equal(out.length,7);
    assert.deepEqual(back[0],["07:32","07:55"]);
    assert.equal(back.length,6);
  }
  assert.deepEqual(runs("kiso_fukushima","2027-01-04")[0].at(-1),["19:40","20:00"]);
  assert.equal(runs("tambara","2026-12-28")[1].at(-1)[0],"16:30");
  assert.deepEqual(runs("tambara","2027-01-04"),[[["09:30","10:20"]],[["15:00","16:00"]]]);
  assert.ok(!lookup("norikura_mt","","2026-12-11"));
  assert.deepEqual(runs("norikura_mt","2026-12-12")[1].at(-1),["14:01","15:03"]);
});
test("Teine Olympia calendars, Dec 31 cutoff and unmodified repeat lookups", () => {
  const runs = day => lookup("teine","",day)?.[4];
  assert.ok(!runs("2026-12-04"));
  assert.ok(!runs("2027-03-29"));
  for (const [day,count] of [["2026-12-11",5],["2026-12-12",13],["2026-12-14",9],
    ["2026-12-21",13],["2027-01-16",13],["2027-03-14",9],["2027-03-15",5]]) {
    assert.deepEqual(runs(day).map(leg => leg.length),[count,count],day);
  }
  assert.equal(runs("2026-12-31")[1].at(-1)[0],"18:25");
  assert.equal(runs("2027-01-01")[1].at(-1)[0],"20:10");
});
test("Batch 8 shuttle operating days and Manza weekday returns", () => {
  assert.ok(!lookup("tomamu","","2027-03-18"));
  assert.match(lookup("tomamu","","2027-03-22")[6],/預約/);
  assert.ok(!lookup("takatsue","","2027-01-11"));
  assert.deepEqual(lookup("takatsue","",date)[4][1],[["16:45","17:15"]]);
  assert.equal(lookup("zao_liza","","2027-03-28")[4][1].at(-1)[0],"16:00");
  for (const [day,last] of [["2026-12-28","14:30"],["2026-12-29","16:40"],["2027-01-04","14:30"]]) {
    assert.equal(lookup("manza_onsen","",day)[4][1].at(-1)[0],last);
  }
});
test("Kanetsu Kamata service follows the Numata column and Oze extension dates", () => {
  assert.ok(!lookup("oze_tokura","","2026-12-20"));
  assert.deepEqual(lookup("oze_tokura","","2026-12-21")[4][1].at(-1),["14:05","15:32"]);
  const [out,back] = lookup("katashina_kogen","",date)[4];
  assert.deepEqual(out[0],["07:20","08:32"]);
  assert.deepEqual(out.at(-1),["18:21","19:29"]);
  assert.deepEqual(back[0],["06:58","08:12"]);
  assert.deepEqual(back.at(-1),["18:18","19:35"]);
});

test("winter services respect resort-specific calendars and special days", () => {
  const runs = (id,d) => lookup(id,"",d)?.[4];
  assert.deepEqual(runs("kitashiga_komaruyama","2027-01-10")[1].at(-1),["15:20","16:00"]);
  assert.equal(runs("kitashiga_komaruyama","2027-01-18"),undefined);
  assert.equal(runs("hodaigi","2027-02-11")[0].length,1);
  assert.equal(runs("hodaigi","2027-02-23")[0].length,2);
  assert.equal(runs("chateraise_koumi","2027-01-01"),undefined);
  assert.equal(runs("nukabira","2027-01-03"),undefined);
  assert.deepEqual(runs("nukabira","2027-01-04")[0][0],["07:05","08:53"]);
  assert.deepEqual(runs("nikko_yumoto",date)[1].at(-1),["19:30","20:38"]);
});

test("GTFS stops use distinct boarding bays and don't repeat expired timetables", () => {
  const feeds = require("../data/winter-gtfs.js");
  assert.equal(feeds.otaru_tenguyama.bay,"4");
  assert.equal(feeds.asarigawa.bay,"2");
  assert.notDeepEqual(feeds.otaru_tenguyama.pin,feeds.asarigawa.pin);
  assert.equal(lookup("gozaisho","","2027-03-26"),undefined);
  for (const [id, feed] of Object.entries(feeds)) {
    assert.ok(resorts.some(r=>r.id===id),id);
    for (const [day, variant] of Object.entries(feed.calendar)) {
      const [out, back] = lookup(id,"",day)[4];
      assert.deepEqual([out,back],feed.variants[variant]);
      assert.ok(out.some(([,arrival])=>arrival<=back.at(-1)[0]));
    }
  }
});

test("Batch 9 respects operating exceptions and does not infer service from ski dates", () => {
  const runs = (id,d) => lookup(id,"",d)?.[4];
  assert.equal(runs("iwanai","2027-01-03"),undefined);
  assert.equal(runs("iwanai","2027-01-05"),undefined);
  assert.deepEqual(runs("iwanai","2027-01-04")[1].at(-1),["14:03","14:25"]);
  assert.equal(runs("skijam","2027-01-18"),undefined);
  for (const day of ["2026-12-28","2027-01-11","2027-02-01","2027-03-14"])
    assert.deepEqual(runs("skijam",day)[1],[["16:30","17:24"]]);
  assert.equal(runs("tateyama","2027-03-15"),undefined);
  assert.deepEqual(runs("tateyama",date)[1].at(-1),["17:00","17:10"]);
  for (const id of ["nakazato_snow_wood","meiho","iwappara"])
    assert.equal(runs(id,date),undefined);
});

test("Joetsu bus columns exclude JR train times and include last trips", () => {
  const [, , , , runs, , note] = lookup("joetsu_kokusai","",date);
  assert.match(note,/17:00/);
  assert.deepEqual(runs[0][0],["07:15","07:25"]);
  assert.deepEqual(runs[0].at(-1),["22:05","22:15"]);
  assert.deepEqual(runs[1].at(-1),["21:30","21:40"]);
  assert.equal(match(runs,"09:00","21:30").last,"21:30");
  assert.equal(lookup("joetsu_kokusai","","2027-04-05"),undefined);
});

test("Batch 10 Furano schedules use exact stop times within their own calendars", () => {
  const south = lookup("minamifurano","",date)[4];
  const north = lookup("nakafurano_hokusei","",date)[4];
  assert.deepEqual(south.map(r=>r.length),[6,6]);
  assert.deepEqual(north.map(r=>r.length),[7,7]);
  assert.deepEqual(match(south,"08:20","19:00").go,["07:16","08:20"]);
  assert.deepEqual(match(south,"08:20","19:00").ret,["19:00","20:05"]);
  assert.deepEqual(match(north,"08:32","20:46").go,["08:20","08:32"]);
  assert.deepEqual(match(north,"08:32","20:46").ret,["20:46","21:03"]);
  assert.equal(lookup("nakafurano_hokusei","","2027-04-01"),undefined);
  assert.ok(lookup("minamifurano","","2027-04-01"));
  assert.equal(lookup("minamifurano","","2027-05-06"),undefined);
});

test("STOP GEO 05 keeps boarding, alighting and reference stops separate", t => {
  const transport = require("../data/trip-transport.js");
  global.personal = { transport: {}, stays: [
    {start:"2027-01-16",end:date,confirmed:true,pin:[43.346,142.39]},
    {start:date,end:"2027-01-18",confirmed:true,pin:[43.347,142.391]},
  ] };
  global.getResortTitle = r => r.id;
  global.lodging = {directions, routes:()=>""};
  global.busReminders = {panel:()=>""};
  t.after(()=> {
    delete global.personal;
    delete global.getResortTitle;
    delete global.lodging;
    delete global.busReminders;
  });
  function card(id) {
    global.personal.transport[date+"/"+id]={mode:"transit"};
    return decodeURIComponent(transport.card(date,{id}));
  }
  const north=card("nakafurano_hokusei");
  assert.ok(north.includes("destination=43.346985,142.390897"));
  assert.ok(north.includes("origin=43.346599,142.390721"));
  assert.ok(north.includes("destination=43.347,142.391"));
  assert.ok(!north.includes("destination=43.7640778"));
  assert.ok(card("minamifurano").includes("destination=43.346643,142.390721"));
  assert.ok(card("up_kannabe").includes("query=35.46940103,134.77648874"));
  assert.deepEqual(transport.lookup("up_kannabe","",date)[4][0][0],["08:32","09:02"]);
});

test("Batch 11 calendar exceptions, loop departures and seasonal cutoffs", () => {
  const runs = (id,d=date)=>lookup(id,"",d)?.[4];
  assert.deepEqual(runs("kutchan_asahigaoka")[0][0],["10:12","10:18"]);
  assert.deepEqual(runs("abashiri_lake_view","2027-01-04")[1].at(-1),["19:54","20:10"]);
  for (const day of ["2027-01-05","2027-01-19","2027-01-20","2027-01-31"])
    assert.deepEqual(runs("abashiri_lake_view",day),runs("abashiri_lake_view","2027-01-04"));
  assert.equal(runs("abashiri_lake_view","2027-02-01"),undefined);
  assert.equal(runs("ontake"),undefined);
  assert.equal(runs("sapporo_moiwa")[1].at(-1)[0],"20:50");
  assert.equal(runs("sapporo_moiwa","2027-01-18")[1].at(-1)[0],"21:03");
  assert.deepEqual(runs("akan_utara")[0].map(x=>x[0]),["10:10","14:50","17:15"]);
  assert.deepEqual(runs("akan_royal_valley")[1].at(-1),["17:05","18:15"]);
  assert.equal(runs("yeti","2027-04-01"),undefined);
  for(const day of ["2026-12-30","2027-01-01","2027-01-11",date])
    assert.deepEqual(runs("namari_onsen",day)[1].at(-1),["16:31","17:04"]);
  assert.deepEqual(runs("namari_onsen","2026-12-29")[1].at(-1),["18:46","19:18"]);
  for(const day of ["2026-12-25","2027-01-04",date])
    assert.deepEqual(runs("rokko",day)[1].at(-1),["20:48","20:56"]);
  for(const day of ["2026-12-31","2027-01-01","2027-01-18"]) {
    assert.deepEqual(runs("rokko",day)[1].at(-1),["17:38","17:48"]);
    assert.equal(runs("rokko",day)[1][0][0],"09:58");
  }
});

test("departures-only cards never assume arrivals, issue automatic reminders or replace full services", t=>{
  const transport=require("../data/trip-transport.js"), reminders=require("../data/bus-reminders.js");
  global.personal={transport:{},stays:[]};
  global.getResortTitle=r=>r.id;
  global.lodging={routes:()=>"",directions};
  global.busReminders={panel:()=>""};
  t.after(()=>{
    delete global.personal;
    delete global.getResortTitle;
    delete global.lodging;
    delete global.busReminders;
  });
  function render(id,d=date){
    global.personal.transport[d+"/"+id]={mode:"transit"};
    return transport.card(d,{id});
  }
  for (const [id, time] of [["greenpia_onuma","16:30"],["maiko","18:10"],["kusatsu","16:45"],["kawaba","17:00"],["fujiten","16:45"],["saku_parada","17:00"],["yuzawa_park","17:45"],["nakazato_snow_wood","20:00"]]) {
    const html=render(id);
    assert.match(html,/只有開車時間/);
    assert.ok(html.includes(time));
    assert.doesNotMatch(html,/data-field="start"|data-bus="go"/);
    const plan=reminders.departures(date,id,{direction:"both",start:"09:00",end:"16:00"},transport);
    assert.equal(plan.manual,true);
    assert.equal(plan.last,undefined);
  }
  assert.match(render("hakuba_sanosaka"),/36.630045,137.844596.*36.63009,137.844388/);
  assert.match(render("hakuba_tsugaike"),/36.7490731,137.8715938.*36.748725,137.871806/);
  assert.match(render("listel"),/17:15[\s\S]*16:30/);
  assert.doesNotMatch(render("listel","2027-01-18"),/17:15/);
  assert.match(render("iwappara"),/開放日/);
  assert.doesNotMatch(render("saku_parada","2027-01-18"),/10:10/);
  assert.match(render("kawaba"),/田園廣場 P4/);
  assert.doesNotMatch(render("kawaba","2027-01-18"),/16:30/);
  assert.match(render("izumigatake"),/臨時站.*07:15 08:20 10:30 13:30.*08:50 11:05 12:55 16:05 17:05/);
  assert.match(render("izumigatake","2027-01-18"),/07:15 10:10 13:50 15:55/);
  assert.doesNotMatch(render("izumigatake","2027-01-01"),/只有開車時間/);
  assert.match(render("biwako","2026-12-29"),/07:39/);
  assert.match(render("biwako","2027-01-18"),/16:47[\s\S]*17:35/);
  assert.match(render("kusatsu","2027-04-04"),/16:45/);
  assert.doesNotMatch(render("kusatsu","2027-04-05"),/只有開車時間/);
  assert.match(render("oirase_onsen"),/08:55.*14:53/);
  assert.doesNotMatch(render("oirase_onsen","2027-01-01"),/08:55/);
  for (const id of ["orofure"]) {
    assert.match(render(id),/未確認接駁/);
    assert.equal(lookup(id,"",date),undefined);
  }
  assert.match(render("nakazato_snow_wood","2027-01-16"),/21:00/);
  assert.doesNotMatch(render("nakazato_snow_wood","2027-01-12"),/17:45/);
  assert.match(render("hakusan_seymour"),/07:55/);
  assert.match(render("ichirino"),/16:30/);
  assert.match(render("ichirino"),/09:35/);
  assert.doesNotMatch(render("ichirino","2027-01-02"),/只有開車時間/);
  assert.doesNotMatch(render("yuzawa_park","2027-06-01"),/只有開車時間/);
});

test("Batch 12 uses actual stop pairs, booking restrictions and service calendars",()=>{
  const weekday = "2027-01-18";
  const owani = lookup("owani_onsen","",date);
  assert.match(owani[6],/電話預約/);
  assert.deepEqual(owani[4][0][0],["08:02","08:07"]);
  assert.equal(owani[4][0].length,4);
  assert.equal(lookup("owani_onsen","",weekday)[4][0].length,5);
  assert.equal(lookup("oirase_onsen","",date),undefined);
  assert.equal(lookup("oirase_onsen","","2027-01-11"),undefined);
  const oirase=lookup("oirase_onsen","",weekday)[4];
  assert.deepEqual(oirase[0][0],["11:33","12:28"]);
  assert.deepEqual(oirase[1].at(-1),["18:06","18:55"]);
  assert.deepEqual(lookup("hida_kawai","",date)[4][1].at(-1),["18:15","18:55"]);
  assert.match(lookup("marunuma","",date)[6],/Katashina/);
  assert.equal(lookup("marunuma","","2027-03-22"),undefined);
});

test("STOP GEO 07 to 19 preserve distinct platform IDs and localized stop labels",()=>{
  const {feeds,labels}=require("../tools/winter-stop-labels.json");
  const stops=Object.values(feeds).flatMap(f=>Object.values(f.stops));
  assert.equal(stops.length,3129);
  for (const {ja,pin} of stops) {
    assert.ok(labels[ja].zh);
    assert.match(labels[ja].en,/^[a-z0-9 ()-]+$/i);
    if(pin) assert.ok(pin[0]>30 && pin[0]<46 && pin[1]>130 && pin[1]<146);
  }
  const nagano=feeds["Nagaden Bus"].stops;
  assert.notEqual(nagano["9_1"].platform,nagano["9_24"].platform);
  const g=require("../data/winter-gtfs.js");
  assert.deepEqual(g.oirase_onsen.poles,["6013_01","6196_01","6196_02","6013_01"]);
  assert.equal(g.sapporo_moiwa.bay,"6");
});

test("Batch 13 calendars, corrected poles and direct routes",()=>{
  const run=(id,d=date)=>lookup(id,"",d)?.[4];
  assert.deepEqual(run("toyotomi_onsen")[1].at(-1),["17:13","17:29"]);
  assert.deepEqual(run("shari_unabetsu")[0][0],["09:30","09:48"]);
  assert.deepEqual(run("shari_unabetsu")[1].at(-1),["17:50","18:10"]);
  assert.equal(run("kitami_wakamatsu","2027-01-01"),undefined);
  assert.equal(run("ani","2027-03-29"),undefined);
  assert.equal(run("listel","2027-02-11"),undefined);
  assert.deepEqual(run("listel")[1][0],["17:15","18:20"]);
  assert.deepEqual(run("okuibuki")[1].at(-1),["17:20","18:15"]);
  assert.equal(run("okunakayama")[1].at(-1)[0],"15:38");
  assert.equal(run("okunakayama","2027-01-18")[1].at(-1)[0],"14:13");
  assert.equal(run("daisen","2027-01-18")[1][0][0],"07:10");
  assert.equal(run("daisen")[1][0][0],"08:40");
  for (const id of ["seki_onsen","kyukamura_myoko"]) {
    assert.equal(run(id,"2026-12-30")[0][0][0],"06:15");
    for (const d of ["2026-12-31","2027-01-11",date]) assert.equal(run(id,d)[0][0][0],"07:46");
  }
});

test("Iwappara only offers service after opening, with special dates",t=>{
  t.mock.method(Date,"now",()=>Date.parse("2027-01-01T09:00:00+09:00"));
  global.state={openingTime:Date.now(),openIds:new Set()};
  t.after(()=>{delete global.state});
  const run=d=>lookup("iwappara","",d)?.[4];
  assert.equal(run(date),undefined);
  state.openIds.add("iwappara");
  assert.equal(run("2026-12-31"),undefined);
  assert.deepEqual(run("2027-01-18")[0][0],["07:45","07:51"]);
  for (const d of [date,"2027-02-12","2027-02-22"]) assert.deepEqual(run(d)[1].at(-1),["18:24","18:35"]);
  state.openingTime-=86400000;
  assert.equal(run(date),undefined);
});

test("Batch 14 uses station departures, calendar exceptions and service variants",()=>{
  const runs=(id,d=date)=>lookup(id,"",d)?.[4];
  assert.deepEqual(runs("mineyama")[0][0],["08:55","09:40"]);
  assert.deepEqual(runs("mineyama","2026-12-29")[1].at(-1),["16:25","17:10"]);
  assert.equal(runs("mineyama","2026-12-30")[1].length,6);
  assert.equal(runs("mineyama","2027-03-08"),undefined);
  assert.equal(runs("adatara"),undefined);
  assert.deepEqual(runs("adatara","2027-01-18")[0][0],["08:13","08:58"]);
  assert.equal(runs("charmant_hiuchi","2027-01-02"),undefined);
  assert.deepEqual(runs("charmant_hiuchi","2027-05-05")[1][0],["15:40","16:19"]);
  assert.deepEqual(runs("ibukinosato")[0][1],["13:08","14:04"]);
  assert.deepEqual(runs("ibukinosato","2027-01-16")[0][1],["13:06","14:07"]);
  assert.deepEqual(runs("komagane","2027-01-27")[1].at(-1),["16:25","16:38"]);
  assert.deepEqual(runs("komagane","2027-02-05")[1].at(-1),["16:45","16:58"]);
  assert.equal(runs("miyagi_zao_shichikashuku")[0].length,3);
  assert.equal(runs("miyagi_zao_shichikashuku","2027-01-18")[0].length,4);
  assert.deepEqual(runs("manba","2027-03-01")[1][0],["06:40","07:02"]);
  assert.deepEqual(runs("manba")[1].at(-1),["18:50","19:18"]);
  assert.equal(runs("abira_anpeizan"),undefined);
  assert.deepEqual(runs("consadole_niki")[0][0],["07:40","08:25"]);
  assert.equal(runs("bifuka")[1][0][0],"08:40");
  assert.equal(runs("bifuka","2027-01-18")[1][0][0],"07:20");
  let extra=0;
  for(let i=0;i<121;i++) {
    const [out,back]=runs("wakasa_hyonosen",new Date(Date.UTC(2026,11,1+i)).toISOString().slice(0,10));
    if(out.length===8) extra++;
    assert.equal(back.length,out.length===8?9:5);
  }
  assert.equal(extra,35);
});

test("Batch 15 uses directional GTFS poles and the Kamoidake holiday calendar",()=>{
  const feed=require("../data/winter-gtfs.js").kamoidake;
  assert.deepEqual(feed.poles,["S010200124400200","S010200142300200","S010200142300100","S010200124400200"]);
  assert.notDeepEqual(feed.dropPin,feed.pickupPin);
  assert.equal(lookup("kamoidake","","2026-12-10"),undefined);
  assert.equal(lookup("kamoidake","","2027-04-01"),undefined);
  assert.equal(lookup("kamoidake","","2027-01-18")[4][0][0][0],"06:20");
  assert.equal(lookup("kamoidake","",date)[4][0][0][0],"06:30");
  const {feeds}=require("../tools/winter-stop-labels.json");
  const ids=Object.values(feeds).flatMap(f=>Object.keys(f.stops));
  for(const pole of [...feed.poles,"S010800006700300","S010800006701100"])
    assert.equal(ids.filter(id=>id===pole).length,1);
});

test("Urabandai uses the same hotel both ways, respecting delayed opening and special dates",t=>{
  t.mock.method(Date,"now",()=>Date.parse("2026-12-24T09:00:00+09:00"));
  global.state={openingTime:Date.now(),openIds:new Set()};
  t.after(()=>{delete global.state});
  const run=day=>lookup("urabandai","ski",day);
  assert.equal(run(date),undefined);
  state.openIds.add("urabandai");
  assert.equal(run("2027-01-13"),undefined);
  assert.equal(run("2027-03-23"),undefined);
  assert.equal(run("2026-12-29")[4][0][1][0],"09:25");
  assert.deepEqual(run("2027-02-11")[4][1].at(-1),["16:15","16:30"]);
  state.openingTime-=86400000;
  assert.equal(run(date),undefined);
});

test("Transfer, guest and walking guidance stays outside automatic bus schedules",t=>{
  const transport=require("../data/trip-transport.js");
  global.personal={transport:{},stays:[]};
  global.getResortTitle=r=>r.id;
  global.lodging={directions,routes:()=>""};
  global.busReminders={panel:()=>"reminder-panel"};
  t.after(()=>{delete global.personal;delete global.getResortTitle;delete global.lodging;delete global.busReminders});
  const card=(id,d=date)=>{
    personal.transport[d+"/"+id]={mode:"transit"};
    assert.equal(lookup(id,"",d),undefined);
    return transport.card(d,{id});
  };
  for(const id of ["oze_iwakura","ogna_hotaka"]){
    assert.match(card(id),/07:35 → 11:15.*16:00 → 19:45/);
    assert.doesNotMatch(card(id,"2027-03-29"),/11:15/);
  }
  for(const d of [date,"2026-12-29","2027-02-23"])assert.doesNotMatch(card("kuma_ski",d),/19:49/);
  assert.match(card("kuma_ski","2027-01-18"),/19:49 → 21:00/);
  assert.match(card("palcall_tsumagoi"),/48.*18:10.*07:30/);
  assert.ok(transport.guestsOnly("palcall_tsumagoi"));
  assert.match(card("yunomaru"),/佐久平/);
  assert.match(card("ipponsugi"),/步行約 3/);
  assert.match(card("tayama"),/步行約 15/);
  assert.doesNotMatch(card("tayama"),/reminder-panel/);
});

test("Shibutoge shares the Akari stop and approximate arrival times only in season",()=>{
  const ride=d=>lookup("shiga_shibutoge","",d);
  assert.equal(ride("2026-12-18"),undefined);
  assert.equal(ride("2027-05-10"),undefined);
  for(const day of ["2026-12-19","2027-05-09"]){
    assert.deepEqual(ride(day),lookup("shiga_kogen","",day));
    assert.equal(ride(day)[8],true);
    assert.deepEqual(ride(day)[4],[[["09:00","09:40"]],[["16:00","16:40"]]]);
  }
});

test("Winter reference cards respect holidays and do not produce automatic trips",t=>{
  const transport=require("../data/trip-transport.js");
  global.personal={transport:{},stays:[]};
  global.getResortTitle=r=>r.id;
  global.lodging={directions,routes:()=>""};
  global.busReminders={panel:()=>"reminder-panel"};
  t.after(()=>{delete global.personal;delete global.getResortTitle;delete global.lodging;delete global.busReminders});
  const card=(id,d=date)=>{
    personal.transport[d+"/"+id]={mode:"transit"};
    assert.equal(lookup(id,"",d),undefined);
    const html=transport.card(d,{id});
    if (id==="sayama") assert.doesNotMatch(html,/reminder-panel/);
    const times=require("../data/bus-reminders.js").departures(d,id,{},transport);
    assert.equal(times.manual,true);
    assert.ok(!times.out && !times.back && !times.last);
    return html;
  };
  assert.match(card("yogo_yap","2027-01-01"),/08:45 → 09:25.*15:00 → 15:40/);
  assert.match(card("yogo_yap","2027-01-18"),/09:15 → 09:55.*15:25 → 16:05/);
  assert.match(card("snow_cruise_onze"),/15–20.*09:00.*20:30.*22:00/);
  assert.match(card("kuma_ski","2027-01-09"),/07:00.*10:00.*17:00.*21:30/);
  assert.doesNotMatch(card("kuma_ski","2027-01-10"),/21:30/);
  assert.match(card("takahata"),/10:00 → 11:15/);
  assert.match(card("romance_no_kamisama"),/17:40/);
  assert.doesNotMatch(card("ushidake","2027-01-03"),/08:35/);
  assert.match(card("iwaki"),/預約/);
  assert.match(card("miyagi_zao_shiroishi","2027-03-02"),/延期.*08:50.*16:30/);
  assert.doesNotMatch(card("miyagi_zao_shiroishi","2027-02-02"),/08:50/);
  for (let n=1;n<=25;n++) {
    const d="2027-02-"+String(n).padStart(2,"0");
    const view=card("sanlaiva",d);
    if (n===1 || n===25) assert.doesNotMatch(view,/08:50/);
    else if ([8,15,22].includes(n)) {
      assert.match(view,/星期一停駛/);
      assert.doesNotMatch(view,/08:50|15:10/);
    } else assert.match(view,/預約.*08:50 → 09:10.*15:10 → 15:30/);
    assert.equal(lookup("sanlaiva","",d),undefined);
  }
  assert.match(card("sayama"),/西武球場前/);
  assert.match(card("karuizawa","2026-11-03"),/08:15.*17:00/);
  assert.match(card("karuizawa","2026-12-18"),/07:40.*17:20/);
  assert.match(card("karuizawa","2026-12-19"),/14:00 14:30 14:40.*17:40/);
  assert.ok(transport.guestsOnly("greenpia_onuma"));
});

test("Snow Liner round trips use Hiroshima Station on both legs and follow the 2026/27 calendars",()=>{
  const service=(id,day)=>lookup(id,id,day);
  const counts={megahira:76,utopia_saioto:79,mizuho_highland:81,osa_ski:27,osorakan:23};
  for(const [id,expected] of Object.entries(counts)){
    let n=0;
    for(let ms=Date.parse("2026-12-01");ms<Date.parse("2027-04-01");ms+=86400000){
      const day=new Date(ms).toISOString().slice(0,10),r=service(id,day);
      if(!r)continue;
      n++;
      assert.match(r[2],/廣島站新幹線口/);
      assert.match(r[6],/預約.*25.*24:00.*12:00/);
      assert.ok(day>=r[0]&&day<=r[1]);
    }
    assert.equal(n,expected,id);
  }
  assert.deepEqual(service("megahira","2026-12-29")[4],[[["08:00","09:45"]],[["16:15","17:50"]]]);
  assert.equal(service("megahira","2027-02-16"),undefined);
  assert.equal(service("megahira","2027-02-23")[4][0][0][0],"08:00");
  assert.equal(service("utopia_saioto","2027-01-22"),undefined);
  assert.deepEqual(service("utopia_saioto","2027-01-21")[4][1][0],["16:40","18:45"]);
  assert.deepEqual(service("mizuho_highland","2027-01-01")[4][1][0],["16:30","18:15"]);
  assert.equal(service("osa_ski","2027-01-04"),undefined);
  assert.equal(service("osa_ski","2027-01-03")[4][1][0][1],"18:10");
  assert.equal(service("osorakan","2027-01-03"),undefined);
  assert.deepEqual(service("osorakan","2027-01-09")[4][1][0],["16:20","18:40"]);
});

test("STOP GEO 11 keeps separate subway, rail and neighborhood stops",()=>{
  const {labels}=require("../tools/winter-stop-labels.json");
  for(const [a,b] of [["南平岸駅","平岸駅"],["地下鉄白石駅","ＪＲ白石駅"],["新琴似駅前","新琴似駅通"]])
    for(const lang of ["zh","en"])assert.notEqual(labels[a][lang],labels[b][lang]);
});

test("Batch 18 operator calendars exclude closures and select holiday trips for reminders",()=>{
  const trips=(id,d)=>lookup(id,"",d)?.[4];
  for(const [id,d] of [
    ["hanawa_ski","2026-12-30"],["northern_arc","2027-01-01"],["odai_ski","2026-12-29"],
    ["kuju_forest","2026-12-22"],["yamaboku","2027-01-19"],["suishozan","2027-01-11"],
    ["yuda_ski","2027-01-02"],["akiyama_ski","2027-01-03"]
  ]) assert.equal(trips(id,d),undefined,id);
  const out=(id,d)=>trips(id,d)[0].map(pair=>pair[0]);
  assert.equal(out("kuju_forest","2026-12-23")[0],"09:50");
  assert.equal(out("yamaboku","2027-01-18")[0],"08:20");
  assert.equal(out("akiyama_ski","2027-01-04").at(-1),"20:00");
  assert.equal(out("hanawa_ski","2027-01-18").length,5);
  assert.equal(out("hanawa_ski","2027-01-11").length,4);
  assert.equal(out("onikobe","2027-01-11")[0],"08:25");
  assert.equal(out("takkonomori","2027-01-11").length,8);
  assert.equal(out("yakushiyama","2027-01-11").length,2);
  assert.ok(!out("haginoyama",date).includes("19:10"));
  assert.ok(out("haginoyama","2027-01-18").includes("19:10"));
  assert.ok(!out("yuda_ski","2027-02-11").includes("07:00"));
  assert.ok(out("yuda_ski","2027-02-12").includes("07:00"));
  assert.deepEqual(require("../data/bus-reminders.js").departures(date,"hanawa_ski",
    {start:"09:30",end:"14:00"},require("../data/trip-transport.js")),
    {out:"09:10",back:"14:15",last:"15:45"});
});

test("operator variants are disjoint subsets and override both directions together",()=>{
  for(const row of require("../data/transport-imports.js")){
    const seen=new Set();
    for(const variant of row.variants||[]) for(const d of variant.days){
      assert.ok(row.days.includes(d) && !seen.has(d),row.id+" "+d);
      seen.add(d);
      assert.deepEqual(lookup(row.id,"",d)[4],variant.runs);
      assert.ok(variant.runs[0][0][1]<variant.runs[1].at(-1)[0]);
    }
  }
});

test("Batch 19 uses the operator calendar for both the trip and the last bus alert",()=>{
  const transport=require("../data/trip-transport.js");
  const alerts=require("../data/bus-reminders.js");
  const departures=(id,d)=>alerts.departures(d,id,{start:"10:00",end:"14:00"},transport);
  const run=(id,d)=>lookup(id,"",d)?.[4];
  const sunday="2027-01-17", monday="2027-01-18", saturday="2027-01-16", holiday="2027-02-11";
  for(const d of [sunday,saturday,holiday]){
    assert.deepEqual(departures("taiheizan_opas",d),{out:"09:15",back:"15:18",last:"15:18"});
    assert.deepEqual(run("usujiri",d)[0][1],["10:55","11:26"]);
    assert.equal(run("horotachi",d)[0][0][0],"08:20");
    assert.equal(run("yunodai",d)[1].at(-1)[0],"16:08");
  }
  assert.equal(departures("taiheizan_opas",monday).last,"17:12");
  assert.equal(departures("usujiri",monday).last,"19:36");
  assert.equal(run("horotachi",monday)[0][0][0],"08:20");
  assert.equal(departures("imakane_pirika",monday).last,"18:35");
  assert.equal(departures("yogoshiyama",saturday).last,"19:33");
  assert.equal(departures("yogoshiyama",sunday).last,"17:41");
  assert.equal(run("inakawa_ski",saturday)[0].at(-1)[0],"16:45");
  assert.equal(run("inakawa_ski",sunday)[0].at(-1)[0],"15:45");
  assert.equal(run("inakawa_ski",monday)[0].at(-1)[0],"17:45");
  assert.deepEqual(run("kotobiki",monday)[1].at(-1),["18:45","19:09"]);
  assert.deepEqual(run("yawata191","2026-12-25")[0][0],["10:50","12:43"]);
  assert.equal(run("biwako","2026-12-29")[1].length,21);
  assert.equal(run("biwako",monday)[1].length,10);
  assert.equal(transport.returnStopName("nihonmatsu_shiozawa",lookup("nihonmatsu_shiozawa","",monday)[2]),"二本松站前");
  for(const [id,d] of [["taiheizan_opas","2026-12-29"],["horotachi","2026-12-26"],
    ["imakane_pirika","2027-01-01"],["yunodai",monday],["nihonmatsu_shiozawa",holiday],
    ["yawata191","2026-12-24"],["izumigatake",sunday],["kamui_misaka",sunday]]){
    assert.equal(run(id,d),undefined,id);
    assert.equal(departures(id,d).manual,true,id);
  }
});

test("Hotel suggestions use the active timetable and each hotel's correct platform",t=>{
  const id="tengendai", transport=require("../data/trip-transport.js");
  const alerts=require("../data/bus-reminders.js");
  const [a,b]=require("../data/winter-gtfs.js")[id].alternatives;
  const old={name:"Onogawa",start:"2027-01-16",end:"2027-01-18",confirmed:true,pin:a.pin};
  const raw={mode:"transit",start:"10:00",end:"16:00"};
  global.personal={stays:[old],transport:{[date+"/"+id]:raw}};
  global.lodging={...require("../data/lodging.js"),routes:()=>""};
  global.getResortTitle=r=>r.id;
  global.busReminders={panel:()=>""};
  t.after(()=>{for(const k of ["personal","lodging","getResortTitle","busReminders"]) delete global[k]});
  const plan=()=>transport.preferences(date,id);
  const card=()=>decodeURIComponent(transport.card(date,{id},["",""]));
  assert.equal(plan().station,-2);
  assert.match(card(),/建議上車站.*小野川溫泉/);
  assert.match(card(),/預計最遲離店.*08:44 JST.*08:55/);
  assert.ok(card().includes("destination="+a.pin));
  assert.ok(card().includes("origin="+a.returnPin));
  assert.deepEqual(alerts.departures(date,id,plan(),transport),{out:"08:55",back:"16:50",last:"16:50"});
  old.end=date;
  personal.stays.push({...old,pin:b.returnPin,start:date,end:"2027-01-19"});
  const move=plan();
  assert.equal(move.returnPlan.station,-3);
  assert.ok(card().includes("destination="+a.pin));
  assert.ok(card().includes("origin="+b.returnPin));
  assert.ok(!card().includes("origin="+a.returnPin));
  assert.equal(alerts.departures(date,id,move,transport).last,b.variants[b.calendar[date]][1].at(-1)[0]);
  personal.stays=[{...old,confirmed:false}];
  assert.equal(plan().near,null);
  assert.doesNotMatch(card(),/建議上車站/);
  personal.stays=[{...old,pin:[43,141]}];
  assert.equal(plan().near,null);
  assert.equal(transport.preferences(date,id,{mode:"driving"}).station,-1);
});

test("Every alternative has a dated direct trip in each direction to the original resort poles",()=>{
  let count=0;
  for(const [id,f] of Object.entries(require("../data/winter-gtfs.js"))){
    for(const [i,alt] of (f.alternatives||[]).entries()){
      count++;
      assert.deepEqual(alt.poles.slice(1,3),f.poles.slice(1,3));
      for(const [d,v] of Object.entries(alt.calendar)){
        assert.ok(d in f.calendar,id);
        const info=lookup(id,id,d,-2-i);
        assert.equal(info[2],alt.origin.zh);
        assert.deepEqual(info[4],alt.variants[v]);
        assert.ok(info[4][0][0][1]<=info[4][1].at(-1)[0]);
      }
    }
  }
  assert.equal(count,141);
});

test("Batch 20 differentiates Kikonai weekdays and Sendai departure-only service",()=>{
  const transport=require("../data/trip-transport.js");
  assert.equal(lookup("shiriuchi","","2027-01-03"),undefined);
  for(const d of [date,"2027-01-11","2027-02-23","2027-03-22"])
    assert.equal(lookup("shiriuchi","",d)[4][0][0][0],"09:00");
  assert.deepEqual(lookup("shiriuchi","","2027-01-04")[4][0][0],["06:20","06:39"]);
  assert.equal(lookup("shiriuchi","","2027-04-01"),undefined);
  assert.equal(require("../data/bus-reminders.js").departures(date,"izumigatake",{},transport).manual,true);
});

test("Batch 21 Abashiri hotel routing respects the intermediate stop calendar and return label", t => {
  const id = "abashiri_lake_view", transport = require("../data/trip-transport.js");
  const feed = require("../data/winter-gtfs.js")[id];
  const station = feed.alternatives.find(a => a.poles[0] === "71_2");
  const raw = { mode:"transit", start:"09:00", end:"16:00" };
  global.personal = {stays:[{confirmed:true, pin:station.pin, start:"2027-01-01", end:"2027-01-28"}]};
  t.after(() => {delete global.personal});
  for (const d of ["2027-01-04","2027-01-05","2027-01-19"]) {
    const p = transport.preferences(d,id,raw);
    assert.ok(p.near.fits);
    const info = lookup(id,id,d,p.station);
    assert.equal(info[2],"網走站前");
    assert.equal(transport.returnStopName(id,info[2]),"網走站前");
    assert.deepEqual(require("../data/bus-reminders.js").departures(d,id,p,transport),
      {out:"08:05",back:"17:59",last:"19:54"});
  }
  assert.equal(transport.preferences("2027-01-20",id,raw).near,null);
  assert.equal(lookup(id,id,"2027-01-20")[2],"網走巴士總站");
});

test("Hotel alternatives never duplicate boarding poles or expose malformed GTFS times",()=>{
  for(const f of Object.values(require("../data/winter-gtfs.js"))){
    const seen = new Set([f.poles?.[0]]);
    for(const a of f.alternatives || []){
      assert.ok(!seen.has(a.poles[0]));
      seen.add(a.poles[0]);
      for(const times of a.variants.flat(2)){
        assert.ok(times[0] < times[1]);
        for(const time of times) assert.match(time,/^([01]\d|2[0-3]):[0-5]\d$/);
      }
    }
  }
});

test("Batch 22 uses the actual hotel platform for each leg, timetable and alert", t => {
  const tr = require("../data/trip-transport.js");
  const {rows} = require("../data/hotel-gtfs.js");
  const alerts = require("../data/bus-reminders.js");
  const id = "hakuba_cortina";
  const spicy = rows[id].find(r => r.origin[1].includes("SPICY"));
  const jr = rows[id].find(r => r.origin[1] === "JR Hakuba Station");
  const raw = {mode:"transit",start:"09:00",end:"16:00"};
  const stay = {confirmed:true,pin:spicy.pin,start:"2027-01-16",end:"2027-01-19"};
  global.personal = {stays:[stay],transport:{[date+"/"+id]:raw}};
  global.getResortTitle = r=>r.id;
  global.lodging = {directions,routes:()=>""};
  global.busReminders = {panel:()=>""};
  t.after(()=>{for (const k of ["personal","getResortTitle","lodging","busReminders"]) delete global[k]});
  const plan = ()=>tr.preferences(date,id);
  const card = ()=>decodeURIComponent(tr.card(date,{id},["",""]));
  assert.equal(plan().near.m,0);
  assert.deepEqual(alerts.departures(date,id,plan(),tr),{out:"07:57",back:"16:30",last:"17:10"});
  assert.match(card(),/SPICY.*V2/);
  assert.equal(alerts.departures(date,id,{...plan(),miss:["","16:30"]},tr).back,"17:10");
  stay.pin=[spicy.pin[0]+0.0001,spicy.pin[1]];
  stay.end=date;
  personal.stays.push({...stay,start:date,end:"2027-01-19",pin:jr.returnPin});
  assert.notEqual(plan().station,plan().returnPlan.station);
  assert.ok(card().includes("destination="+spicy.pin));
  assert.ok(card().includes("origin="+jr.returnPin));
  assert.ok(!card().includes("origin="+spicy.returnPin));
  stay.confirmed=false;
  assert.equal(plan().near,null);
  assert.equal(tr.preferences(date,id,{mode:"driving"}).returnPlan.near,null);
});

test("Batch 22 through 25 supplemental pairs are unique and only return their own active daily trips",()=>{
  const {rows,calendars,services} = require("../data/hotel-gtfs.js");
  const feeds = require("../data/winter-gtfs.js");
  let count=0;
  for(const [id,options] of Object.entries(rows)){
    const f=feeds[id], existing=f?.alternatives || [];
    const seen=new Set([f,...existing].filter(x=>x?.poles).map(x=>f.source+"/"+x.poles[0]));
    for(const [i,r] of options.entries()){
      count++;
      const key=services[r.serviceIndex].source+"/"+r.poles[0];
      assert.ok(!seen.has(key),id);
      seen.add(key);
      const station=-2-existing.length-i;
      assert.equal(lookup(id,id,"2026-11-01",station),undefined);
      for(const [day,n] of Object.entries(calendars[r.calendarIndex])){
        const info=lookup(id,id,day,station);
        assert.equal(info[2],r.origin[2]);
        assert.equal(info[3],r.destination[2]);
        assert.deepEqual(info[4],r.variants[n]);
        const [go,back]=info[4];
        assert.ok(go.some(x=>x[1]<back.at(-1)[0]));
      }
    }
  }
  assert.equal(count,1815);
  assert.equal(Object.keys(rows).length,54);
});

test("missed outbound respects actual arrival and a new hotel's return stop",t=>{
  const tr=require("../data/trip-transport.js"),alerts=require("../data/bus-reminders.js");
  const {rows}=require("../data/hotel-gtfs.js");
  const id="hakuba_cortina",pin=rows[id].find(r=>r.origin[1].includes("SPICY")).pin;
  const stay={start:"2027-01-16",end:date,confirmed:true,pin};
  const next={...stay,start:date,end:"2027-01-19",pin:[36.642884,138.189706]};
  global.personal={stays:[stay,next]};
  t.after(()=>delete global.personal);
  const raw={mode:"transit",start:"09:00",end:"16:00"};
  const rides=(key,miss="")=>alerts.departures(date,key,tr.preferences(date,key,{...raw,miss:[miss,""]}),tr);
  assert.deepEqual(rides(id),{out:"07:57"});
  next.pin=[...pin];
  assert.equal(rides(id,"15:57").back,"17:10");
  personal.stays=[next];
  assert.equal(rides(id,"15:57").back,"16:30");
  next.start=stay.start;
  next.pin=rows.kashimayari.find(r=>r.origin[1].includes("Goryu")).pin;
  assert.deepEqual(rides("kashimayari","11:40"),{out:"17:45",back:undefined,last:undefined});
});

test("a distant hotel requires explicit stop confirmation before any bus or last alert",t=>{
  const tr=require("../data/trip-transport.js"),br=require("../data/bus-reminders.js");
  const stay={confirmed:true,start:"2027-01-16",end:"2027-01-18",pin:[39.794563,140.951055]};
  global.personal={stays:[stay]};
  t.after(()=>delete global.personal);
  const plan=raw=>tr.preferences(date,"appi",{mode:"transit",...raw});
  const alerts=raw=>br.departures(date,"appi",plan(raw),tr);
  assert.deepEqual(alerts(),{});
  const ref=date+"/appi",record={mode:"transit",confirmStop:plan().confirmation.token};
  const saved=tr.cleanTransport({[ref]:record},[{date,resort:"appi"}])[ref];
  assert.equal(alerts(saved).out,"07:40");
  stay.pin=[39.80,140.96];
  assert.deepEqual(alerts(saved),{});
});

test("Saku Miyota bus excludes holidays and keeps the separate JR departures",t=>{
  const tr=require("../data/trip-transport.js"), id="saku_parada";
  const day="2027-01-18";
  const info=lookup(id,"",day);
  assert.deepEqual(info[4],[[["07:35","07:43"]],[["16:51","16:59"]]]);
  for(const off of ["2026-12-29","2026-12-30","2026-12-31","2027-01-01","2027-01-11","2027-01-17","2027-02-11","2027-02-23","2027-03-22","2027-04-01"])
    assert.equal(lookup(id,"",off),undefined,off);
  global.personal={stays:[],transport:{[day+"/"+id]:{mode:"transit"}}};
  global.getResortTitle=r=>r.id;
  global.lodging={routes:()=>"",directions};
  global.busReminders={panel:()=>""};
  t.after(()=>{for(const k of ["personal","getResortTitle","lodging","busReminders"])delete global[k]});
  const card=tr.card(day,{id});
  assert.match(card,/皎月原.*1\.66/);
  assert.match(card,/16:51.*16:59/);
  assert.match(card,/只有開車時間.*佐久平站.*17:00/);
});

test("Batch 23 access-only stops cannot trigger automatic round-trip reminders",t=>{
  const tr=require("../data/trip-transport.js");
  global.personal={stays:[],transport:{}};
  global.getResortTitle=r=>r.id;
  global.lodging={routes:()=>"",directions};
  global.busReminders={panel:()=>assert.fail("no alert for onward access only")};
  t.after(()=>{for(const k of ["personal","getResortTitle","lodging","busReminders"])delete global[k]});
  for(const [id,label] of [["unazuki","5 分鐘"],["shichinohe","左組待機所"],["hida_takayama","2 分鐘"]]){
    personal.transport[date+"/"+id]={mode:"transit"};
    assert.equal(lookup(id,"",date),undefined);
    assert.ok(tr.card(date,{id}).includes(label));
  }
});

test("Batch 24 limits Ushidake to the city notice and uses the holiday hub",()=>{
  const run=d=>lookup("ushidake","",d)?.[4];
  for(const d of ["2026-12-25","2026-12-29","2027-01-03","2027-03-08","2027-03-21"])
    assert.equal(run(d),undefined);
  for(const d of ["2026-12-26","2027-01-12"])
    assert.deepEqual(run(d)[0][0],["08:20","08:31"]);
  for(const d of ["2026-12-27","2027-01-11","2027-03-07"]){
    assert.deepEqual(run(d)[0][0],["08:35","09:07"]);
    assert.deepEqual(run(d)[1].at(-1),["14:59","15:33"]);
  }
});

test("Batch 24 keeps Hirugami loop variants separate and does not combine weekday arrivals",()=>{
  const run=d=>lookup("heavens_sonohara","",d)?.[4];
  assert.equal(run("2027-01-10"),undefined);
  for(const [d,dep,arr] of [["2027-01-12","08:22","13:21"],["2027-01-13","08:05","13:46"]]){
    const [out,back]=run(d);
    assert.equal(out.length,3);
    assert.deepEqual(out[0],[dep,"08:53"]);
    assert.deepEqual(back.at(-1),["12:55",arr]);
  }
});

test("Batch 24 recommends the active hotel stop and keeps Nagai opposite platforms",t=>{
  const tr=require("../data/trip-transport.js");
  const {rows}=require("../data/hotel-gtfs.js");
  const id="doshojidaira",day="2027-01-12",hub=rows[id][0];
  global.lodging={directions,routes:()=>""};
  global.getResortTitle=r=>r.id;
  global.personal={stays:[{name:"Inn",start:"2027-01-10",end:"2027-01-14",confirmed:true,pin:hub.pin}],transport:{[day+"/"+id]:{mode:"transit"}}};
  global.busReminders={panel:()=>""};
  t.after(()=>{for(const k of ["personal","getResortTitle","lodging","busReminders"])delete global[k]});
  assert.deepEqual(hub.poles,["27_01","99_01","99_02","27_01"]);
  assert.notDeepEqual(hub.dropPin,hub.pickupPin);
  const p=tr.preferences(day,id);
  assert.equal(p.near.m,0);
  const card=decodeURIComponent(tr.card(day,{id},["",""]));
  for(const pin of [hub.dropPin,hub.pickupPin])assert.ok(card.includes(pin.join(",")));
  assert.deepEqual(lookup(id,"",day,p.station)[4][1].at(-1),["17:22","17:40"]);
  assert.equal(lookup(id,"","2027-01-11"),undefined);
});

test("Batch 25 matches a confirmed hotel to the correct Pippu boarding and return poles",t=>{
  const tr=require("../data/trip-transport.js");
  const id="pippu", day="2027-01-12";
  const row=require("../data/hotel-gtfs.js").rows[id].find(x=>x.poles[0]==="0050_01");
  const stay={confirmed:true,start:"2027-01-10",end:"2027-01-14",pin:row.pin};
  global.personal={stays:[stay],transport:{[day+"/"+id]:{mode:"transit",start:"10:14",end:"12:00"}}};
  t.after(()=>delete global.personal);
  const p=tr.preferences(day,id);
  assert.ok(p.near?.gtfs);
  const info=lookup(id,id,day,p.station);
  assert.equal(info[2],row.origin[2]);
  assert.deepEqual(info[4][0][0],["09:20","10:14"]);
  assert.equal(row.poles[3],"0050_02");
  assert.notDeepEqual(row.pin,row.returnPin);
  stay.confirmed=false;
  assert.equal(tr.preferences(day,id).near,null);
});

test("Batch 25 uses the actual Aokiya loop calls and filters off days",()=>{
  const id="heavens_sonohara";
  const i=require("../data/hotel-gtfs.js").rows[id].findIndex(x=>x.poles[0]==="2564_01");
  assert.ok(i>=0);
  assert.deepEqual(lookup(id,id,"2027-01-12",-2-i)[4],[
    [["07:24","07:30"],["08:43","08:53"]],[["12:55","13:05"]]
  ]);
  assert.equal(lookup(id,id,"2027-01-10",-2-i),undefined);
});

test("Niseko suggestions check both poles, active service and the confirmed lodging leg", t => {
  const {preferences} = require("../data/trip-transport.js");
  const day="2027-01-17", id="niseko_hanazono";
  const stay={confirmed:true,pin:[42.86407545,140.7194188],start:"2027-01-16",end:"2027-05-01"};
  global.personal={stays:[stay]};
  t.after(()=>delete global.personal);
  const plan=(date=day,extra={})=>preferences(date,id,{mode:"transit",start:"09:13",...extra});
  const round=plan();
  assert.equal(round.station,5);
  assert.ok(round.near.m>20 && round.near.m<30);
  assert.equal(round.near.fits,true);
  assert.equal(plan(day,{start:"09:12"}).near.fits,false);
  assert.deepEqual(plan(day,{miss:["08:57","20:00"]}).near,round.near);
  assert.equal(plan("2027-04-12").near,null);
  stay.pin=[42.86254558,140.6987636];
  assert.equal(plan("2027-04-06").free,true);
  stay.pin=[42.8642664,140.7193146];
  stay.end=day;
  assert.equal(plan().near.m,0);
  stay.confirmed=false;
  assert.equal(plan().near,null);
});

test("My Trips chooses feasible stops and budgets the walk before boarding",()=>{
  const {approach,leaveHint,rankStops}=require("../data/trip-transport.js");
  const near={m:45,usable:true,fits:true,leave:425,arrive:539};
  const later={m:260,usable:true,fits:true,leave:440,arrive:536};
  assert.equal([near,later].sort(rankStops)[0],later);
  assert.equal([near,{...later,fits:false}].sort(rankStops)[0],near);
  const pin=[43,141], stop=[43.001,141];
  const route=approach(pin,stop,[160,305,5,8]);
  assert.deepEqual(route,{walk:6,routed:true});
  assert.match(leaveHint("08:30",route),/08:14 JST.*6 分鐘.*10 分鐘/);
  assert.match(leaveHint("00:05",route),/前一日 23:49/);
  assert.match(leaveHint("08:30",approach(pin,stop)),/直線距離估算/);
  assert.equal(approach(pin,stop,[160,305,51,8]),undefined);
  assert.equal(approach(pin,[43.02,141]),undefined);
  assert.equal(approach([36.691167,137.833637],[36.691167,137.833637]),undefined);
});

test("South 98 holiday cancellations and Niki winter return times",()=>{
  const runs=(day,id="sapporo_moiwa")=>lookup(id,"",day)[4];
  for(const [day,first,last] of [
    ["2026-12-29","07:04","20:50"],["2026-12-30","07:04","20:50"],
    ["2026-12-31","07:04","17:35"],["2027-01-01","09:06","16:40"],
    ["2027-01-02","07:04","17:35"],["2027-01-03","07:04","17:35"],
    ["2027-01-04","07:33","21:03"]]){
    const [out,back]=runs(day);
    assert.equal(out[0][0],first,day);
    assert.equal(back.at(-1)[0],last,day);
  }
  assert.equal(match(runs("2027-01-01"),"10:00","18:00").ret,undefined);
  assert.deepEqual(runs(date,"consadole_niki")[1].at(-1),["18:27","19:12"]);
});
