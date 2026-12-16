// 2026/27 reference services. Coverage dates are deliberately limited to the
// sampled timetable windows. Times are JST, with no transfer or prep margin.
const tripTransport = (() => {
  const w = (zh, en, ja) =>
    typeof wording === "function" ? wording(zh, en, ja) : zh;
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
      const A = i < j;
      const starts = A
        ? [
            740, 820, 900, 940, 1040, 1140, 1240, 1340, 1440, 1520, 1600, 1700,
            1800, 1900, 2000,
          ]
        : [
            804, 904, 1004, 1104, 1204, 1304, 1404, 1504, 1534, 1604, 1634,
            1704, 1804, 1904, 2004,
          ];
      const offset = A ? [0, 20, 50, 67] : [69, 46, 21, 0];
      return starts
        .filter((_, k) => peak || (k < 11 && (A || ![7, 9].includes(k))))
        .map((x) =>
          [i, j].map((n) =>
            fmt(Math.floor(x / 100) * 60 + (x % 100) + offset[n]),
          ),
        );
    }
    const holidays = [
      "2027-01-01",
      "2027-01-11",
      "2027-02-11",
      "2027-02-23",
      "2027-03-21",
      "2027-03-22",
    ];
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
      nids = ["niseko_hanazono", "niseko", "niseko_village", "niseko_annupuri"],
      stops = [
        "花園 HANAZONO",
        w(
          "比羅夫 Welcome Centre",
          "Hirafu Welcome Centre",
          "ひらふウェルカムセンター",
        ),
        "Hilton Niseko Village",
        w("安努普利 Ski Resort", "Annupuri Ski Resort", "アンヌプリ"),
      ],
      eids = {
        gala_yuzawa: "gala",
        yuzawa_kogen: "kogen",
        ishiuchi_maruyama: "ishi",
        naspa: "naspa",
        yuzawa_nakazato: "naka",
      };
    const clock = (list) => list.map(([a, b, l]) => [fmt(a), fmt(b), l]);
    function route(id, name, d, station = -1, free = false) {
      const h = hids.indexOf(id),
        i = iids.indexOf(id),
        n = nids.indexOf(id),
        e = eids[id];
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
        const k = station === n || station < 0 ? (n === 1 ? 0 : 1) : station,
          dual = k + n === 1,
          fr = dual && free;
        const controls =
          "<label>" +
          w("接駁車出發站", "Shuttle stop", "乗車バス停") +
          '<select data-field="station">' +
          stops
            .map((x, j) =>
              j === n
                ? ""
                : "<option value=" +
                  j +
                  (k === j ? " selected" : "") +
                  ">" +
                  x +
                  "</option>",
            )
            .join("") +
          "</select></label>" +
          (dual
            ? "<label>" +
              w("服務", "Service", "路線") +
              '<select data-field="service"><option>United</option><option ' +
              (fr ? "selected" : "") +
              ">" +
              w("花園免費車", "Free Hanazono", "花園無料バス") +
              "</option></select></label>"
            : "");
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
                "免費車 · 到達時間依首末班車程推算",
                "Free shuttle · arrivals estimated from first/last runs",
                "無料・始発と最終の所要時間から到着を推定",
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
      const r = id === "ryuoo";
      if (r || id === "shiga_kogen")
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
    }
    return route;
  }
  const cache = new Map();
  function lookup(...args) {
    const lang = w("zh", "en", "ja");
    if (!cache.has(lang)) cache.set(lang, schedules());
    return cache.get(lang)(...args);
  }
  function match([out, back], start, end, missed = "", returned = "") {
    const left = out.filter((x) => x[0] > missed);
    return {
      go: left.filter((x) => x[1] <= start).pop() || left[0],
      ret: back.find((x) => x[0] >= end && x[0] > returned),
      last: back.at(-1)[0],
    };
  }
  const key = (day, id) => day + "/" + id;
  function preferences(day, id) {
    const raw = personal.transport?.[key(day, id)] || {};
    const time = (v, f) => (/^([01]\d|2[0-3]):[0-5]\d$/.test(v) ? v : f);
    return {
      mode: raw.mode === "transit" ? "transit" : "driving",
      start: time(raw.start, "09:00"),
      end: time(raw.end, "16:00"),
      station: [0, 1, 2, 3].includes(raw.station) ? raw.station : -1,
      free: raw.free === true,
      miss: [time(raw.miss?.[0], ""), time(raw.miss?.[1], "")],
      manualOut: time(raw.manualOut, ""),
      manualBack: time(raw.manualBack, ""),
      manualLast: time(raw.manualLast, ""),
    };
  }
  function timetable(date, r, p, miss = p.miss) {
    const info = lookup(r.id, getResortTitle(r), date, p.station, p.free);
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
    const head =
      controls +
      "<p>" +
      note +
      ' · <a href="' +
      src +
      '" target="_blank" rel="noreferrer">' +
      w("官方班表", "Timetable", "公式時刻表") +
      " ↗</a></p>";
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
    if (p.start >= p.end)
      return (
        head +
        w("請核對來回時間", "Check the time range", "時刻を確認してください")
      );
    const { go, ret, last } = match(runs, p.start, p.end, ...miss);
    const est = approx ? "≈ " : "";
    const button = (act, label) =>
      '<button type="button" data-bus="' + act + '">' + label + "</button>";
    const line = ([a, b, l, exit], j) => {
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
    };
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
    if (!miss[1]) {
      if (go) {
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
    if (ret)
      html +=
        "<p>" +
        line(ret, 1) +
        "</p>" +
        button("ret", w("錯過回程？查下一班", "Next return", "次の復路便"));
    const tail =
      w("本線回程尾班車", "Last return on this service", "この路線の復路最終") +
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
    if (!ret && !miss[1] && last > p.start)
      html += button(
        "fix",
        w("改為尾班車時間", "Use last departure", "最終便に変更"),
      );
    if (go && ret && go[1] >= ret[0])
      html += alert(
        w(
          "到達與回程時間重疊",
          "Return overlaps arrival",
          "到着と復路が重複しています",
        ),
      );
    if (miss.some(Boolean))
      html += button("reset", w("還原班次", "Reset times", "時刻を戻す"));
    return (
      html +
      "<details><summary>" +
      w("查看本線班次", "All scheduled trips", "時刻表") +
      "</summary>" +
      runs
        .map(
          (arr, j) => "<p>" + arr.map((x) => line(x, j)).join("<br>") + "</p>",
        )
        .join("") +
      "</details>"
    );
  }
  function card(day, r, miss) {
    const p = preferences(day, r.id),
      bus = p.mode === "transit";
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
 ${bus ? '<div class="bus-times">' + field("start", w("最遲到達雪場", "Arrive by", "到着期限")) + field("end", w("最早回程發車", "Return from", "帰りの出発")) + "</div>" : ""}
 ${lodging.routes(day, r, undefined, true)}
 ${bus ? "<small>" + day + " JST · " + w("請在 Google Maps 再設定日期和時間。部分接駁車可能未列出。", "Set date and time in Google Maps. Some shuttles may be missing.", "Google Maps で日時を設定してください。送迎バスが表示されない場合があります。") + '</small><div class="bus-info" aria-live="polite">' + timetable(day, r, p, miss) + "</div>" + busReminders.panel(day, r.id, p) : ""}</div>`;
  }
  function bind(box, day, visits) {
    box.querySelectorAll(".trip-transport").forEach((node) => {
      const r = visits.find((x) => x.id === node.dataset.id);
      let miss = preferences(day, r.id).miss;
      busReminders.bind(node, day, r);
      function save(changes) {
        const next = { ...preferences(day, r.id), miss: ["", ""], ...changes };
        if (
          changePlans((plan) => {
            plan.transport ??= {};
            plan.transport[key(day, r.id)] = next;
            for (const k of Object.keys(plan.transport))
              if (!plan.trips.some((v) => key(v.date, v.resort) === k))
                delete plan.transport[k];
            return true;
          })
        )
          personalDashboard.render();
        miss = preferences(day, r.id).miss;
        if (Object.keys(changes).some((k) => k.startsWith("manual"))) return;
        const holder = document.createElement("div");
        holder.innerHTML = card(day, r);
        // Keep the active native time picker mounted while the user edits.
        if (changes.start || changes.end || changes.miss) {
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
        save(
          k === "station"
            ? { station: +x.value, free: false }
            : k === "service"
              ? { free: !!x.selectedIndex }
              : { [k]: x.value },
        );
        if (k !== "start" && k !== "end")
          node
            .querySelector('[data-field="' + k + '"]')
            ?.focus({ preventScroll: true });
      };
      node.onclick = (e) => {
        const action = e.target.dataset.bus;
        if (!action) return;
        const p = preferences(day, r.id);
        const { go, ret, last } = match(
          lookup(r.id, getResortTitle(r), day, p.station, p.free)[4],
          p.start,
          p.end,
          ...miss,
        );
        if (action === "fix") return save({ end: last });
        if (action === "go") miss[0] = go[0];
        if (action === "ret") miss[1] = ret[0];
        if (action === "reset") miss = ["", ""];
        save({ miss });
      };
    });
  }
  return { card, bind, preferences, match, lookup };
})();
if (typeof module !== "undefined") module.exports = tripTransport;
