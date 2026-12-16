import { haversine } from './geo';
import { WALK_M_PER_MIN } from './isochrone';

// The furthest anyone is assumed to walk from a stop to a place.
export const MAX_WALK_M = 900;

const walkMins = (m) => Math.max(1, Math.round(m / WALK_M_PER_MIN));

/**
 * How long it takes to get to a place, given the stops reached by transit
 * (one-to-all results: { latitude, longitude, duration, transfers, … }):
 * the best of "ride to a stop near it, then walk the rest". Null when no
 * reached stop is within walking distance. Pure.
 */
export function timeToPlace(place, stops, { maxWalkM = MAX_WALK_M } = {}) {
  let best = null;
  const at = { lat: place.lat, lon: place.lon };
  for (const s of stops ?? []) {
    const m = haversine(at, { lat: s.latitude, lon: s.longitude });
    if (m > maxWalkM) continue;
    const walk = walkMins(m);
    const total = s.duration + walk;
    if (!best || total < best.total) {
      best = { total, ride: s.duration, walk, walkM: Math.round(m), stop: s, transfers: s.transfers ?? null };
    }
  }
  return best;
}

/**
 * Every place reachable within `budget` minutes door to door, optionally
 * only in some categories, quickest first.
 */
export function reachablePlaces(places, stops, budget, { categories } = {}) {
  return (places ?? [])
    .filter((p) => !categories || categories.size === 0 || categories.has(p.category))
    .map((p) => ({ place: p, trip: timeToPlace(p, stops) }))
    .filter((x) => x.trip && x.trip.total <= budget)
    .sort((a, b) => a.trip.total - b.trip.total);
}

/**
 * The wheel: up to `size` candidates, preferring places not landed on yet
 * this session, in a random order. `random` is injectable for tests.
 */
export function wheelSlices(candidates, seen = new Set(), { size = 8, random = Math.random } = {}) {
  const fresh = candidates.filter((c) => !seen.has(c.place.name));
  const pool = fresh.length >= 2 ? fresh : candidates;
  const shuffled = [...pool];
  for (let i = shuffled.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
  }
  return shuffled.slice(0, size);
}

/**
 * The wheel's next rotation, in degrees, so slice `index` of `count` comes
 * to rest under the pointer at the top — always spinning forward a few
 * full turns from where it is, never backwards. `jitter` (−0.5…0.5) moves
 * the stop point within the slice so it doesn't always land dead centre.
 */
export function landingRotation(current, index, count, { turns = 5, jitter = 0 } = {}) {
  const seg = 360 / count;
  const target = ((360 - (index + 0.5 + jitter * 0.7) * seg) % 360 + 360) % 360;
  const from = ((current % 360) + 360) % 360;
  return current + turns * 360 + ((target - from + 360) % 360);
}
