// Count a resort only when at least one arrival permits a same-day return.
const {lookup, guestsOnly} = require("../data/trip-transport.js");
const {resorts} = require("../snow_data.json");
const gtfs = require("../data/winter-gtfs.js");
const season = new Set(), exact = new Set(), guest = new Set();
const daily = {};
for (let ms = Date.parse("2026-11-01"); ms <= Date.parse("2027-05-31"); ms += 86400000) {
  const day = new Date(ms).toISOString().slice(0,10);
  daily[day] = 0;
  for (const {id,name_ja} of resorts) {
    const route = lookup(id,name_ja,day);
    if (!route) continue;
    const [out, back] = route[4];
    if (!out.some(([,arr]) => back.some(([dep]) => dep >= arr))) continue;
    daily[day]++;
    season.add(id);
    if (!route[8]) exact.add(id);
    if (guestsOnly(id)) guest.add(id);
  }
}
console.log(JSON.stringify({
  total: resorts.length, season: season.size, exact: exact.size,
  guestOnly: [...guest], gtfsBoardingPins: Object.values(gtfs).filter(r=>r.pin).length,
  daily, missing: resorts.map(r=>r.id).filter(id=>!season.has(id))
}, null, 2));
