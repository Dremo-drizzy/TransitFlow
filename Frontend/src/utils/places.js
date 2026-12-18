import { haversine } from './geo';
import { coordsOf } from './stations';

/**
 * Places and addresses. A stop is identified by its feed id; anything else
 * someone can start or end a trip at (a landmark, a street address, their
 * own position, a point tapped on the map) is identified by its coordinates,
 * written "lat,lon" — the backend routes from it, walking to the nearest stops.
 */

export const coordId = (lat, lon) => `${lat.toFixed(5)},${lon.toFixed(5)}`;

const COORD_RE = /^(-?\d{1,2}(?:\.\d+)?),(-?\d{1,3}(?:\.\d+)?)$/;

export function parseCoordId(id) {
  const m = typeof id === 'string' ? COORD_RE.exec(id) : null;
  if (!m) return null;
  const lat = Number(m[1]);
  const lon = Number(m[2]);
  return Math.abs(lat) <= 90 && Math.abs(lon) <= 180 ? { lat, lon } : null;
}

export const isCoordId = (id) => parseCoordId(id) !== null;

// A place in the same shape the search returns, so every consumer reads
// `id`, `name` and `location` the same way for stops and places alike.
export function placeAt({ lat, lon }, name, kind = 'place') {
  const id = coordId(lat, lon);
  return {
    type: 'location',
    kind,
    id,
    name,
    latitude: lat,
    longitude: lon,
    location: { type: 'location', id, latitude: lat, longitude: lon },
  };
}

// What a search result is, in words, for its second line.
export function kindLabel(loc) {
  if (!loc) return '';
  if (loc.type === 'station' || loc.type === 'stop') return 'Stop';
  if (loc.kind === 'address') return 'Address';
  if (loc.kind === 'here') return 'Your location';
  if (loc.kind === 'pin') return 'Point on the map';
  return 'Place';
}

export const iconKind = (loc) =>
  loc?.type === 'station' || loc?.type === 'stop' ? 'stop' : loc?.kind === 'address' ? 'address' : 'place';

// Two ends close enough that walking is the answer: the straight-line
// distance stretched by a third for real streets, at 80 m a minute. Null
// when either end has no position or they're further apart than `maxM`.
export function shortWalk(from, to, maxM = 1500) {
  const a = coordsOf(from);
  const b = coordsOf(to);
  if (!a || !b) return null;
  const metres = haversine(a, b);
  if (metres > maxM) return null;
  return { metres: Math.round(metres), minutes: Math.max(1, Math.ceil((metres * 1.3) / 80)) };
}
