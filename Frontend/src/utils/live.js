import { timeToPlace } from './discovery';

// A neighbourhood point is an approximate centre, so people are assumed to
// live within ~1 km of a stop they'd use.
const HOME_WALK_M = 1000;

export const COMMUTE_BANDS = [
  { max: 20, color: '#34d399', label: 'Under 20 min' },
  { max: 35, color: '#ffb302', label: '20–35 min' },
  { max: 50, color: '#fb923c', label: '35–50 min' },
  { max: Infinity, color: '#f87171', label: 'Over 50 min' },
];
export const NO_COMMUTE_COLOR = '#4b5260';

export const commuteColor = (minutes) =>
  minutes == null ? NO_COMMUTE_COLOR : COMMUTE_BANDS.find((b) => minutes <= b.max).color;

/**
 * Neighbourhoods ranked by commute to one destination. `stops` is an
 * arrive-by one-to-all answer: for each stop, how long the trip from there
 * to the destination takes when arriving on time. A neighbourhood's commute
 * is the walk to its best stop plus that trip. Filters: the longest commute
 * and the most changes someone will put up with. Reachable ones first,
 * quickest first; the rest after, marked as such. Pure.
 */
export function rankNeighbourhoods(hoods, stops, { maxCommute = 60, maxTransfers = Infinity } = {}) {
  const rows = (hoods ?? []).map((h) => {
    const t = timeToPlace(h, stops, { maxWalkM: HOME_WALK_M });
    return { hood: h, commute: t ? t.total : null, walk: t?.walk ?? null, transfers: t?.transfers ?? null, stop: t?.stop ?? null };
  });
  const fits = (r) =>
    r.commute != null && r.commute <= maxCommute && (r.transfers == null || r.transfers <= maxTransfers);
  const ok = rows.filter(fits).sort((x, y) => x.commute - y.commute);
  const rest = rows.filter((r) => !fits(r)).sort((x, y) => (x.commute ?? 1e9) - (y.commute ?? 1e9));
  return { ok, rest };
}

/** The destination's own stop in an arrive-by answer: the quickest one. */
export const destinationStop = (stops) =>
  (stops ?? []).reduce((best, s) => (!best || s.duration < best.duration ? s : best), null);

/**
 * The next weekday morning at `hour` in the displayed city's time, as a
 * datetime-local value ("2026-12-04T09:00"), from that city's current
 * wall-clock date `today` ("2026-12-03") and `hourNow`. After the hour has
 * passed, it's tomorrow; Saturday and Sunday roll on to Monday.
 */
export function nextWeekdayMorning(today, hourNow, hour = 9) {
  const [y, m, d] = today.split('-').map(Number);
  const date = new Date(Date.UTC(y, m - 1, d));
  if (hourNow >= hour) date.setUTCDate(date.getUTCDate() + 1);
  while (date.getUTCDay() === 0 || date.getUTCDay() === 6) date.setUTCDate(date.getUTCDate() + 1);
  return `${date.toISOString().slice(0, 10)}T${String(hour).padStart(2, '0')}:00`;
}
