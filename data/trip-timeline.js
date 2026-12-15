// Map frames are hour-ending timestamps in Japan, starting at the next full hour.
function tripTimeline(date, dates, now, hours = 72) {
  const hour = 3600000;
  const jst = ms => new Date(ms + 9 * hour).toISOString().slice(0,16);
  const today = jst(now).slice(0,10);
  if (!date || date < today || !dates.includes(date)) return {mode:"forecast", stamp:null};
  const tomorrow = jst(now + 24 * hour).slice(0,10);
  const mode = date === today ? "today" : date === tomorrow ? "tomorrow" : "trip";
  const first = (Math.floor(now / hour) + 1) * hour;
  const target = Math.max(first, Date.parse(date + "T09:00+09:00"));
  const stamp = jst(target);
  return {mode, stamp:target < first + hours * hour && stamp.startsWith(date) ? stamp : null};
}
if (typeof module !== "undefined") module.exports = tripTimeline;
