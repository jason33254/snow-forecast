// Weather sample points are kept on the forecast rows. These six are outside
// their terrain tiles, so the map and directions need separate locations.
const resortAccess = (() => {
  // Hidaka town's ski-area access map (place centre, not a surveyed entrance):
  // https://www.town.hidaka.hokkaido.jp/culture/?content=1160
  // Name and address: https://www.town.hidaka.hokkaido.jp/ski/#access
  const areaPins = {
    hidaka_kokusai: [42.870501, 142.44653],
    // Centres of the mapped run envelopes from terrain/routes.json. Never
    // send these to a routing app as a car park or a boarding point.
    iwanai: [42.943979, 140.515162],
    northern_arc: [43.871245, 143.918592],
    greenpia_onuma: [42.008223, 140.598158],
    owani_onsen: [40.501748, 140.571359],
    inakawa_ski: [39.164702, 140.540274]
  };
  const hasAreaPin = id => Object.hasOwn(areaPins, id);
  const pin = r => hasAreaPin(r.id) ? areaPins[r.id] : [r.lat, r.lon];
  function destination(r) {
    if (r.id === "hidaka_kokusai") return "日高国際スキー場 北海道沙流郡日高町富岡444-1 日本";
    return [r.name_ja, r.pref_ja, "日本"].join(" ");
  }
  function search(r) {
    const query = hasAreaPin(r.id) ? destination(r) : pin(r).join(",");
    return "https://www.google.com/maps/search/?" + new URLSearchParams({api:"1", query});
  }
  return {pin, hasAreaPin, destination, search};
})();
if (typeof module !== "undefined") module.exports = resortAccess;
