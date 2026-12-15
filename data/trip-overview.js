// Calendar trips can include rest days. Older visits have only a date and
// resort, so group adjacent ski dates until a gap or a calendar trip.
const tripOverview = (() => {
  function itinerary(visits, selected, forDay) {
    if (!visits.length) return [];
    const group = visit => visit.j || forDay(visit.date);
    const trip = group(selected);
    if (trip) return visits.filter(v=>group(v)?.id===trip.id);
    const adjacent = (a,b) => !group(b) && Math.abs(Date.parse(a.date)-Date.parse(b.date))<=86400000;
    let start=visits.indexOf(selected), end=start;
    while (start>0 && adjacent(visits[start],visits[start-1])) start--;
    while (end+1<visits.length && adjacent(visits[end],visits[end+1])) end++;
    return visits.slice(start,end+1);
  }

  // Average complete totals only. Missing model days must not become zero snow.
  function meanSnow(pool, start, length) {
    if (start<0 || !length) return null;
    let count=0, sum=0;
    for (const r of pool) {
      const days=r.raw_all_17d_cm.slice(start,start+length);
      if (days.length!==length || !days.every(v=>Number.isFinite(v)&&v>=0)) continue;
      sum+=days.reduce((a,b)=>a+b,0);
      count++;
    }
    return count ? sum/count : null;
  }
  return {itinerary,meanSnow};
})();
if(typeof module!=="undefined")module.exports=tripOverview;
