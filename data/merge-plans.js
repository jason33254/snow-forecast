// Both inputs have passed the normal plan decoder. Never mutate the live plan
// while the confirmation dialog is open. A rental includes its return day,
// whereas adjacent hotels may share a checkout/check-in date.
function mergeTripPlans(current, incoming) {
  const data = JSON.parse(JSON.stringify(current));
  const conflicts = new Set();
  let added = 0;
  const overlaps = {
    journeys: (a, b) => a.days.some((d) => b.days.includes(d)),
    trips: (a, b) => a.date === b.date && a.resort === b.resort,
    stays: (a, b) => a.start < b.end && b.start < a.end,
    rentals: (a, b) => a.start <= b.end && b.start <= a.end,
  };
  for (const [field, overlapsExisting] of Object.entries(overlaps)) {
    for (const item of incoming[field] || []) {
      const list = (data[field] ??= []);
      if (
        list.some((old) => old.id === item.id || overlapsExisting(old, item))
      ) {
        conflicts.add(item.date || item.start || item.days[0]);
        continue;
      }
      list.push(item);
      added++;
    }
  }
  for (const field of ["saved", "lockedDays"]) {
    for (const id of incoming[field] || []) {
      const list = (data[field] ??= []);
      if (!list.includes(id)) {
        list.push(id);
        added++;
      }
    }
  }
  for (const field of ["transport", "driveDays", "flexTravel", "shortlists"]) {
    for (const [key, value] of Object.entries(incoming[field] || {})) {
      const map = (data[field] ??= {});
      if (Object.hasOwn(map, key)) {
        if (JSON.stringify(map[key]) !== JSON.stringify(value))
          conflicts.add(key.slice(0, 10));
        continue;
      }
      map[key] = value;
      added++;
    }
  }
  for (const field of ["preferences", "liftFocus"]) {
    if (incoming[field] != null && data[field] == null) {
      data[field] = incoming[field];
      added++;
    }
  }
  return { data, added, conflicts: [...conflicts].sort() };
}
if (typeof module !== "undefined") module.exports = mergeTripPlans;
