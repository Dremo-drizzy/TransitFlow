import { haversine } from './geo';

// Warm near the origin, cool at the edge of reach.
export const BANDS = [
  { minutes: 15, color: '#ffb302' },
  { minutes: 30, color: '#ff7a45' },
  { minutes: 45, color: '#e0457b' },
  { minutes: 60, color: '#7c5cff' },
];

// The usual planning walking speed, and the most walking anyone is assumed
// to do from the last stop.
export const WALK_M_PER_MIN = 80;
export const MAX_WALK_MIN = 12;

/**
 * Travel-time bands from one-to-all results. A band of T minutes is the
 * union of circles around every stop reached in d < T minutes, each as big
 * as the walk the remaining T − d minutes allows (capped). Bands are
 * returned largest first, the order they're drawn in, so nearer bands sit
 * on top. Pure: the map only draws what this returns.
 */
export function isochroneBands(stops, maxMinutes) {
  return BANDS.filter((b) => b.minutes <= maxMinutes)
    .map((band) => ({
      ...band,
      circles: (stops ?? [])
        .filter((s) => s.duration < band.minutes)
        .map((s) => ({
          lat: s.latitude,
          lon: s.longitude,
          radius: Math.min(band.minutes - s.duration, MAX_WALK_MIN) * WALK_M_PER_MIN,
        })),
    }))
    .reverse();
}

/** How many places fall in each band (each counted in its own band only). */
export function bandCounts(stops, maxMinutes) {
  const bands = BANDS.filter((b) => b.minutes <= maxMinutes);
  return bands.map((band, i) => {
    const lower = i === 0 ? -Infinity : bands[i - 1].minutes;
    return { ...band, count: (stops ?? []).filter((s) => s.duration > lower && s.duration <= band.minutes).length };
  });
}

export const bandColor = (minutes) => (BANDS.find((b) => minutes <= b.minutes) ?? BANDS[BANDS.length - 1]).color;

/** The places furthest from the origin (as the crow flies) still in reach. */
export function furthest(stops, origin, n = 8) {
  const seen = new Set();
  return (stops ?? [])
    .map((s) => ({ ...s, distance: haversine(origin, { lat: s.latitude, lon: s.longitude }) }))
    .sort((a, b) => b.distance - a.distance)
    .filter((s) => (seen.has(s.name) ? false : seen.add(s.name)))
    .slice(0, n);
}
