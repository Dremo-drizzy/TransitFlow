import { haversine } from './geo';
import { mainProduct } from './modes';

// The backend refuses boxes bigger than this (Backend/routes.js); a wide
// screen at street zoom can exceed it, so the request is trimmed to a box
// of at most this size around the view's centre rather than failing.
export const MAX_LAT_SPAN = 0.28;
export const MAX_LON_SPAN = 0.42;
export const MIN_STOPS_ZOOM = 13;

/** [minLat, minLon, maxLat, maxLon], clamped to the backend's limit and
 *  snapped to a ~200 m grid so small pans reuse the cached answer. */
export function requestBbox({ south, west, north, east }) {
  const cLat = (south + north) / 2;
  const cLon = (west + east) / 2;
  const halfLat = Math.min(north - south, MAX_LAT_SPAN) / 2;
  const halfLon = Math.min(east - west, MAX_LON_SPAN) / 2;
  const snap = (n, dir) => (dir < 0 ? Math.floor(n / 0.002) : Math.ceil(n / 0.002)) * 0.002;
  const box = [snap(cLat - halfLat, -1), snap(cLon - halfLon, -1), snap(cLat + halfLat, 1), snap(cLon + halfLon, 1)];
  // Snapping outward can push a box at the limit just over it.
  if (box[2] - box[0] > MAX_LAT_SPAN + 0.0001) box[2] = box[0] + MAX_LAT_SPAN;
  if (box[3] - box[1] > MAX_LON_SPAN + 0.0001) box[3] = box[1] + MAX_LON_SPAN;
  return box.map((n) => Math.round(n * 1000) / 1000);
}

/** Stops nearest a point first, each with its distance in metres. */
export function byDistance(stops, center) {
  return (stops ?? [])
    .map((s) => ({ ...s, distance: haversine(center, { lat: s.latitude, lon: s.longitude }) }))
    .sort((a, b) => a.distance - b.distance);
}

export const formatDistance = (m) => (m < 1000 ? `${Math.round(m / 10) * 10} m` : `${(m / 1000).toFixed(1)} km`);

// Walking at ~80 m a minute, the usual planning figure.
export const walkMinutes = (m) => Math.max(1, Math.round(m / 80));

/** Is a stop shown under the active mode chips? None active means all. */
export function stopMatches(stop, activeKeys) {
  if (!activeKeys || activeKeys.size === 0) return true;
  return (stop.products ?? []).some((p) => activeKeys.has(p));
}

// The stop's marker colour comes from the biggest mode it serves; rail
// stations are drawn larger than bus stops so a city map stays readable.
export function markerStyle(stop) {
  const product = mainProduct(stop.products ?? []);
  const rail = ['nationalExpress', 'national', 'regionalExpress', 'regional', 'suburban', 'subway'].includes(product);
  return { product, radius: rail ? 7 : 4.5 };
}
