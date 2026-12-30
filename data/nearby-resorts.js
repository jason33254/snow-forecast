// Resorts in the current catalogue are on Honshu and Hokkaido. Keep each
// shared land border once. Prefectures across a strait are never neighbours.
const nearbyResorts = (() => {
  const borders = {
    Aomori: ["Akita", "Iwate"],
    Akita: ["Iwate", "Miyagi", "Yamagata"],
    Iwate: ["Miyagi"],
    Miyagi: ["Yamagata", "Fukushima"],
    Yamagata: ["Fukushima", "Niigata"],
    Fukushima: ["Niigata", "Gunma", "Tochigi"],
    Gunma: ["Tochigi", "Saitama", "Niigata", "Nagano"],
    Saitama: ["Nagano", "Yamanashi"],
    Nagano: ["Niigata", "Toyama", "Gifu", "Shizuoka", "Yamanashi"],
    Yamanashi: ["Shizuoka"],
    Toyama: ["Niigata", "Ishikawa", "Gifu"],
    Ishikawa: ["Gifu", "Fukui"],
    Fukui: ["Gifu", "Shiga"],
    Aichi: ["Nagano", "Shizuoka", "Gifu", "Mie"],
    Gifu: ["Shiga"],
    Hyogo: ["Tottori"]
  };
  const borderLimit = radius => Math.min(radius, 30);

  function distance(a, b, radius) {
    if (!a.pref || !b.pref || ![a.lat,a.lon,b.lat,b.lon,radius].every(Number.isFinite)) return null;
    const same = a.pref === b.pref;
    if (!same && !borders[a.pref]?.includes(b.pref) && !borders[b.pref]?.includes(a.pref)) return null;
    const rad = Math.PI / 180;
    const h = Math.sin((b.lat-a.lat)*rad/2)**2 +
      Math.cos(a.lat*rad)*Math.cos(b.lat*rad)*Math.sin((b.lon-a.lon)*rad/2)**2;
    const km = 12742 * Math.asin(Math.sqrt(Math.min(1,h)));
    return km <= (same ? radius : borderLimit(radius)) ? km : null;
  }

  function compare(a, b) {
    return Number(b.local) - Number(a.local) || b.rank - a.rank || a.km - b.km;
  }
  return {distance, borderLimit, compare};
})();
if (typeof module !== "undefined") module.exports = nearbyResorts;
