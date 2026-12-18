import { legProduct } from './modes';
import { toLatLng } from './geo';

// Live time when there is one, planned otherwise — the same pair the backend
// measures a journey's duration from.
const legStart = (leg) => leg?.departure ?? leg?.plannedDeparture;
const legEnd = (leg) => leg?.arrival ?? leg?.plannedArrival;

export function journeyBounds(journey) {
  const legs = journey?.legs ?? [];
  if (!legs.length) return null;
  const start = Date.parse(legStart(legs[0]));
  const end = Date.parse(legEnd(legs[legs.length - 1]));
  if (Number.isNaN(start) || Number.isNaN(end) || end <= start) return null;
  return { start, end };
}

// The first leg you actually board: "leaves in 6 min" is about the train,
// not about the two-minute walk to the platform before it.
export const firstRideLeg = (journey) => (journey?.legs ?? []).find((l) => !l.walking) ?? journey?.legs?.[0];

// The walk before the first ride — "Walk 4 min to Mumford Terminal" — or
// null when the journey starts by boarding. Minutes are rounded up, and a
// walk under a minute still reads as one.
export function walkToFirstStop(journey) {
  const legs = journey?.legs ?? [];
  const [first] = legs;
  if (!first?.walking || legs.length < 2) return null;
  const stop = first.destination?.name;
  if (!stop) return null;
  const start = Date.parse(first.departure ?? first.plannedDeparture);
  const end = Date.parse(first.arrival ?? first.plannedArrival);
  const minutes = Number.isNaN(start) || Number.isNaN(end) ? null : Math.max(1, Math.ceil((end - start) / 60000));
  return { minutes, stop };
}

/**
 * The proportional timeline bar: one segment per leg, placed and sized by
 * its share of the whole journey, so a 3-minute walk reads as short and a
 * 20-minute wait for a connection shows as an empty stretch of track. Pure;
 * percentages are rounded to one decimal.
 */
export function timelineSegments(journey) {
  const bounds = journeyBounds(journey);
  if (!bounds) return [];
  const total = bounds.end - bounds.start;
  const pct = (ms) => Math.round((ms / total) * 1000) / 10;
  return (journey.legs ?? [])
    .map((leg) => {
      const s = Date.parse(legStart(leg));
      const e = Date.parse(legEnd(leg));
      if (Number.isNaN(s) || Number.isNaN(e)) return null;
      return {
        product: legProduct(leg),
        name: leg.walking ? 'Walk' : leg.line?.name ?? '',
        walking: !!leg.walking,
        left: Math.max(0, pct(s - bounds.start)),
        width: Math.max(0, pct(e - s)),
        minutes: Math.round((e - s) / 60_000),
      };
    })
    .filter(Boolean);
}

const pointOf = (place) => {
  const loc = place?.location ?? place;
  return typeof loc?.latitude === 'number' && typeof loc?.longitude === 'number'
    ? [loc.latitude, loc.longitude]
    : null;
};

/**
 * The line a leg is drawn as on the map, in [lat, lng] pairs: its real shape
 * when the backend sent one, its stopovers when not, and a straight line
 * between its two ends as a last resort — some feeds carry no geometry.
 */
export function legPath(leg) {
  const features = leg?.polyline?.features;
  if (Array.isArray(features) && features.length > 1) {
    return features
      .filter((f) => Array.isArray(f?.geometry?.coordinates))
      .map((f) => toLatLng(f.geometry.coordinates))
      .map((p) => [p.lat, p.lon]);
  }
  const stops = (leg?.stopovers ?? []).map((s) => pointOf(s.stop)).filter(Boolean);
  if (stops.length > 1) return stops;
  return [pointOf(leg?.origin), pointOf(leg?.destination)].filter(Boolean);
}

// The places a rider changes vehicles: every leg boundary except the
// journey's own start and end. Walking legs within a station would add the
// same point twice, so they're de-duplicated by position.
export function transferPoints(journey) {
  const legs = journey?.legs ?? [];
  const seen = new Set();
  const out = [];
  for (let i = 0; i < legs.length - 1; i++) {
    const p = pointOf(legs[i].destination);
    if (!p) continue;
    const key = p.map((n) => n.toFixed(4)).join(',');
    if (seen.has(key)) continue;
    seen.add(key);
    out.push({ position: p, name: legs[i].destination?.name ?? '' });
  }
  return out;
}

export const journeyEnds = (journey) => {
  const legs = journey?.legs ?? [];
  return {
    origin: pointOf(legs[0]?.origin),
    destination: pointOf(legs[legs.length - 1]?.destination),
  };
};

// A stable identity for a journey across pages and refreshes.
export const journeyKey = (journey) =>
  journey?.refreshToken ??
  (journey?.legs ?? []).map((l) => `${l.tripId ?? 'walk'}@${l.plannedDeparture}`).join('|');

// Earlier results go on top, later ones underneath, and a journey that
// appears on two pages (they overlap at the edges) is only listed once.
export function mergeJourneys(current, incoming, where = 'after') {
  const seen = new Set(current.map(journeyKey));
  const fresh = incoming.filter((j) => !seen.has(journeyKey(j)));
  return where === 'before' ? [...fresh, ...current] : [...current, ...fresh];
}
