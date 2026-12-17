/**
 * Normalises Transitous (via motis-fptf-client) responses into the shape the
 * frontend already reads. Pure functions, no I/O — tested against the real
 * responses saved in Backend/fixtures/.
 *
 * The central rule: Transitous marks "no real-time prediction" with a null
 * delay, while still filling the live time field with the planned time
 * (`when === plannedWhen`). The frontend's contract is the older one — a
 * null live time means "no prediction", a cancelled trip has a null live time
 * too, and `getDepartureStatus` keys on that. If the live time were passed
 * through unchanged, every unpredicted departure (over half of a Berlin Hbf
 * board) would read as a confident, on-time, green departure. So the adapter
 * converts one encoding to the other, in one place.
 */
import { simplifyFeatureCollection, roundCoord } from './polyline.js';

// A delay of 0 is a real prediction ("on time"); only null means none.
const hasPrediction = (delay) => delay !== null && delay !== undefined;

/* ------------------------------ locations ------------------------------ */

// /locations mixes in OSM points of interest and places abroad (a search
// for "berlin" returns one in Ontario). Only stations can be used as a
// from/to for journeys or as a departure board, so only they are kept.
export function normalizeLocations(locations, { limit = 10 } = {}) {
  if (!Array.isArray(locations)) return [];
  return cleanPlaceNames(locations.filter((l) => l?.type === 'station').slice(0, limit));
}

/* ------------------------------ stop names ----------------------------- */

// Some feeds put the stop's code in its name: Halifax Transit's stops read
// "Barrington St Before Blowers St (6102)". Riders don't need the code, and
// it makes every card and map label longer. Only a trailing all-digits
// group is removed; names like "Frankfurt (Main) Hbf" are left alone.
export const cleanStopName = (name) =>
  typeof name === 'string' ? name.replace(/\s*\(\d{2,}\)\s*$/, '') : name;

const PLACE_TYPES = new Set(['station', 'stop', 'location']);

// Every place name in a response (stations, stops, a leg's origin and
// destination, a trip's stopovers), at any depth. Lines and other objects
// keep their names untouched.
export function cleanPlaceNames(value) {
  if (Array.isArray(value)) return value.map(cleanPlaceNames);
  if (!value || typeof value !== 'object') return value;
  const out = {};
  for (const [k, v] of Object.entries(value)) out[k] = cleanPlaceNames(v);
  if (PLACE_TYPES.has(value.type) && typeof out.name === 'string') out.name = cleanStopName(out.name);
  return out;
}

/* ------------------------------- geocode ------------------------------- */

const COUNTRY_OF_REGION = { ca: 'CA', de: 'DE' };
export const isRegion = (r) => Object.hasOwn(COUNTRY_OF_REGION, r);

/**
 * Search for a region: stops, places (landmarks, shops, campuses) and street
 * addresses, kept only when they're in the region's country — MOTIS geocode
 * answers worldwide. Stops are shaped like motis-fptf-client's stations, so
 * departure boards and the planner read them unchanged. Places and addresses
 * are `type: 'location'`, with a "lat,lon" id the planner can route from.
 * `stopsOnly` limits the result to stops, for callers that need a station.
 */
export function normalizeGeocode(raw, { region, limit = 10, stopsOnly = false } = {}) {
  if (!Array.isArray(raw)) return [];
  const country = COUNTRY_OF_REGION[region];
  const kept = [];
  for (const p of raw) {
    if (!p || typeof p.lat !== 'number' || typeof p.lon !== 'number' || typeof p.name !== 'string') continue;
    if (country && p.country !== country) continue;
    const kind = GEOCODE_KINDS[p.type];
    if (!kind || (kind === 'stop' && !p.id) || (stopsOnly && kind !== 'stop')) continue;
    const key = matchKey(p.name);
    if (kept.some((k) => k.key === key && distanceM(k.p, p) < DUPLICATE_WITHIN_M)) continue;
    // Two places on one exact point (a mall and its food court) would share
    // a "lat,lon" id; the first, better-ranked one stands for both.
    if (kind !== 'stop' && kept.some((k) => k.kind !== 'stop' && coordId(roundCoord(k.p.lat), roundCoord(k.p.lon)) === coordId(roundCoord(p.lat), roundCoord(p.lon)))) continue;
    kept.push({ key, p, kind });
    if (kept.length >= limit) break;
  }
  return kept.map(({ p, kind }) => {
    const area = areaLabel(p);
    const latitude = roundCoord(p.lat);
    const longitude = roundCoord(p.lon);
    if (kind === 'stop') {
      return {
        type: 'station',
        id: p.id,
        name: cleanStopName(p.name),
        location: { type: 'location', id: p.id, latitude, longitude },
        products: modesToProducts(p.modes),
        ...(area ? { area } : {}),
        ...(p.tz ? { tz: p.tz } : {}),
      };
    }
    const id = coordId(latitude, longitude);
    return {
      type: 'location',
      kind,
      id,
      name: p.name,
      latitude,
      longitude,
      location: { type: 'location', id, latitude, longitude },
      ...(area ? { area } : {}),
    };
  });
}

const GEOCODE_KINDS = { STOP: 'stop', PLACE: 'place', ADDRESS: 'address' };

// The same building or stop often comes back several times (an address per
// entrance, a stop and the OSM node drawn for it), so a result whose name
// matches an earlier one close by is dropped.
const DUPLICATE_WITHIN_M = 300;
const matchKey = (name) => name.toLowerCase().replace(/\s*\([^)]*\)\s*/g, ' ').trim();

function distanceM(a, b) {
  const rad = Math.PI / 180;
  const x = (b.lon - a.lon) * rad * Math.cos(((a.lat + b.lat) / 2) * rad);
  const y = (b.lat - a.lat) * rad;
  return Math.sqrt(x * x + y * y) * 6371000;
}

// "West End, Halifax": the neighbourhood (admin level 9 or 10) and the city
// MOTIS marks as the default area. Repeats of the result's own name, and of
// each other, are skipped.
function areaLabel(p) {
  const areas = Array.isArray(p.areas) ? p.areas : [];
  const city = areas.find((a) => a.default)?.name;
  const hood = areas.find((a) => (a.adminLevel === 9 || a.adminLevel === 10) && a.name !== p.name && a.name !== city)?.name;
  return [hood, city].filter(Boolean).join(', ') || undefined;
}

/**
 * A name for a point someone tapped on the map: the nearest street address
 * if there is one (a nearby café is a less useful label for a trip's start),
 * else the nearest place. Null when MOTIS knows nothing there.
 */
export function normalizeReverse(raw) {
  if (!Array.isArray(raw)) return { name: null };
  const usable = raw.filter((p) => p && typeof p.name === 'string' && p.name);
  const best = usable.find((p) => p.type === 'ADDRESS') ?? usable.find((p) => p.type === 'PLACE');
  if (!best) return { name: null };
  const area = areaLabel(best);
  return { name: best.name, ...(area ? { area } : {}) };
}

/* ----------------------------- coordinates ----------------------------- */

// A place or address travels through URLs and the journeys route as
// "lat,lon", five decimals (about a metre).
export const coordId = (latitude, longitude) => `${latitude.toFixed(5)},${longitude.toFixed(5)}`;

const COORD_RE = /^(-?\d{1,2}(?:\.\d+)?),(-?\d{1,3}(?:\.\d+)?)$/;

export function parseCoordId(value) {
  const m = typeof value === 'string' ? COORD_RE.exec(value) : null;
  if (!m) return null;
  const latitude = Number(m[1]);
  const longitude = Number(m[2]);
  if (Math.abs(latitude) > 90 || Math.abs(longitude) > 180) return null;
  return { latitude, longitude };
}

/* ------------------------------ departures ----------------------------- */

const PRODUCT_KEYS = [
  'nationalExpress', 'national', 'regionalExpress', 'regional',
  'suburban', 'subway', 'tram', 'bus', 'ferry', 'taxi',
];

// The old API excluded a product when its flag was sent as false; the client
// has no such option, so the filter chips are applied here instead.
export const excludedProducts = (query) =>
  PRODUCT_KEYS.filter((key) => String(query?.[key]) === 'false');

// The same flags, in the shape the client's own `products` option takes
// (journeys and one-to-all filter upstream, unlike departures). Undefined
// when nothing is excluded, so the client's defaults apply untouched.
export function productsFilter(query) {
  const excluded = excludedProducts(query);
  if (!excluded.length) return undefined;
  return Object.fromEntries(excluded.map((key) => [key, false]));
}

export function normalizeDepartures(body, { exclude = [] } = {}) {
  const departures = (body?.departures ?? [])
    .filter((d) => !exclude.includes(d?.line?.product))
    .map((d) => (hasPrediction(d.delay) ? d : { ...d, when: null }));
  return { ...body, departures };
}

/* ------------------------------- journeys ------------------------------ */

// A journey has no `duration` field on this source; the journey card reads
// one, in seconds.
function journeyDurationSeconds(legs) {
  if (!legs.length) return undefined;
  const first = legs[0];
  const last = legs[legs.length - 1];
  const start = Date.parse(first.departure ?? first.plannedDeparture);
  const end = Date.parse(last.arrival ?? last.plannedArrival);
  if (Number.isNaN(start) || Number.isNaN(end) || end < start) return undefined;
  return Math.round((end - start) / 1000);
}

// A leg's shape, downsampled like a trip's: the planner draws every leg of
// every result on its map, so a raw long-distance leg (~10,000 points) would
// make a journeys response several megabytes. The leg's own endpoints are
// kept as anchors so the drawn line still meets its stops.
function simplifyLegPolyline(leg) {
  if (!leg.polyline) return leg;
  const ends = [leg.origin?.location, leg.destination?.location]
    .filter((loc) => typeof loc?.longitude === 'number' && typeof loc?.latitude === 'number')
    .map((loc) => [loc.longitude, loc.latitude]);
  return { ...leg, polyline: simplifyFeatureCollection(leg.polyline, ends, { toleranceM: 30 }) };
}

function normalizeLeg(rawLeg) {
  const leg = simplifyLegPolyline(rawLeg);
  // Walking legs have no schedule and so never carry a delay; their times
  // are real, not "unpredicted", and must be left alone.
  if (leg.walking) return leg;
  return {
    ...leg,
    departure: hasPrediction(leg.departureDelay) ? leg.departure : null,
    arrival: hasPrediction(leg.arrivalDelay) ? leg.arrival : null,
  };
}

// A journey from or to a place or address starts and ends at a bare
// coordinate the client names "START" and "END". It gets the name the person
// picked, and the nested `location` every other stop carries.
function nameEndpoint(point, name) {
  if (point?.type !== 'location' || typeof point.latitude !== 'number') return point;
  const location = { type: 'location', latitude: point.latitude, longitude: point.longitude };
  return { ...point, name: name || point.name, location };
}

export function normalizeJourneys(body, { fromName, toName } = {}) {
  const journeys = (body?.journeys ?? []).map((journey) => {
    const raw = journey.legs ?? [];
    // Duration first: it needs the original live-or-planned times, before
    // the unpredicted ones are nulled out below.
    const duration = journeyDurationSeconds(raw);
    const legs = raw.map((leg, i) => ({
      ...leg,
      origin: i === 0 ? nameEndpoint(leg.origin, fromName) : leg.origin,
      destination: i === raw.length - 1 ? nameEndpoint(leg.destination, toName) : leg.destination,
    }));
    return { ...journey, duration, legs: legs.map(normalizeLeg) };
  });
  return { ...body, journeys };
}

/* --------------------------------- trips ------------------------------- */

function normalizeStopover(stopover) {
  return {
    ...stopover,
    arrival: hasPrediction(stopover.arrivalDelay) ? stopover.arrival : null,
    departure: hasPrediction(stopover.departureDelay) ? stopover.departure : null,
  };
}

const stopCoordinates = (stopovers) =>
  stopovers
    .map((s) => s.stop?.location)
    .filter((loc) => typeof loc?.longitude === 'number' && typeof loc?.latitude === 'number')
    .map((loc) => [loc.longitude, loc.latitude]);

// On this source `stopovers` holds only the stops in between: the trip's
// origin and destination are carried separately (trip.origin / trip.destination,
// with the trip-level departure and arrival). The vehicle-position maths
// treats the first stopover as where the trip starts and the last as where
// it ends, so without the endpoints the vehicle would wait at the first
// intermediate stop, never travel the first or last leg, and the timeline
// would be missing its first and last rows. They are rebuilt here as ordinary
// stopovers — origin with only a departure, destination with only an arrival.
function withEndpoints(stopovers, trip, { departure, arrival }) {
  const first = stopovers[0]?.stop;
  const last = stopovers[stopovers.length - 1]?.stop;

  const origin =
    trip.origin && trip.origin.id !== first?.id
      ? [{
          stop: trip.origin,
          arrival: null,
          plannedArrival: null,
          arrivalDelay: null,
          departure,
          plannedDeparture: trip.plannedDeparture,
          departureDelay: trip.departureDelay,
          departurePlatform: trip.departurePlatform,
          plannedDeparturePlatform: trip.plannedDeparturePlatform,
          cancelled: false,
          remarks: [],
        }]
      : [];

  const destination =
    trip.destination && trip.destination.id !== last?.id
      ? [{
          stop: trip.destination,
          arrival,
          plannedArrival: trip.plannedArrival,
          arrivalDelay: trip.arrivalDelay,
          arrivalPlatform: trip.arrivalPlatform,
          plannedArrivalPlatform: trip.plannedArrivalPlatform,
          departure: null,
          plannedDeparture: null,
          departureDelay: null,
          cancelled: false,
          remarks: [],
        }]
      : [];

  return [...origin, ...stopovers, ...destination];
}

export function normalizeTrip(body, { toleranceM = 30 } = {}) {
  const trip = body?.trip;
  if (!trip) return body;

  const departure = hasPrediction(trip.departureDelay) ? trip.departure : null;
  const arrival = hasPrediction(trip.arrivalDelay) ? trip.arrival : null;
  const stopovers = withEndpoints((trip.stopovers ?? []).map(normalizeStopover), trip, { departure, arrival });

  // Simplified here, before the response is cached or sent: the raw polyline
  // is ~1 MB for a long-distance trip, nearly all of it invisible on a map.
  const polyline = trip.polyline
    ? simplifyFeatureCollection(trip.polyline, stopCoordinates(stopovers), { toleranceM })
    : trip.polyline;

  return {
    ...body,
    trip: {
      ...trip,
      arrival,
      departure,
      stopovers,
      polyline,
    },
  };
}

/* ------------------------------ nearby stops --------------------------- */

// MOTIS transport modes -> the app's product ids (the same ids the line
// pills, filter chips and colour tokens use).
const MODE_TO_PRODUCT = {
  HIGHSPEED_RAIL: 'nationalExpress',
  LONG_DISTANCE: 'national',
  NIGHT_RAIL: 'national',
  REGIONAL_FAST_RAIL: 'regionalExpress',
  REGIONAL_RAIL: 'regional',
  RAIL: 'regional',
  SUBURBAN: 'suburban',
  SUBWAY: 'subway',
  METRO: 'subway',
  TRAM: 'tram',
  BUS: 'bus',
  COACH: 'bus',
  FERRY: 'ferry',
};

// Ordered from the "biggest" mode down; a stop's marker takes the colour of
// the first product it serves in this list.
export const PRODUCT_RANK = [
  'nationalExpress', 'national', 'regionalExpress', 'regional',
  'suburban', 'subway', 'tram', 'bus', 'ferry',
];

function modesToProducts(modes) {
  return [...new Set((modes ?? []).map((m) => MODE_TO_PRODUCT[m]).filter(Boolean))]
    .sort((a, b) => PRODUCT_RANK.indexOf(a) - PRODUCT_RANK.indexOf(b));
}

// The other way round, for one-to-all's transitModes filter: every MOTIS
// mode whose product hasn't been excluded. Undefined when nothing is.
export function allowedModes(query) {
  const excluded = new Set(excludedProducts(query));
  if (!excluded.size) return undefined;
  return Object.entries(MODE_TO_PRODUCT)
    .filter(([, product]) => !excluded.has(product))
    .map(([mode]) => mode);
}

const MAX_NEARBY_STOPS = 400;

/**
 * map/stops answers with raw MOTIS places. They are reduced to what the map
 * draws — id, name, position, products — one entry per station (a grouped
 * request can still list a parent and its platforms), most important first,
 * and capped so a dense city centre doesn't send thousands of markers.
 */
export function normalizeNearbyStops(places) {
  if (!Array.isArray(places)) return [];
  const byStation = new Map();
  for (const p of places) {
    if (typeof p?.lat !== 'number' || typeof p?.lon !== 'number' || !p?.name) continue;
    const id = p.stopId || p.id;
    if (!id) continue;
    const key = p.parentId || id;
    const products = modesToProducts(p.modes);
    const existing = byStation.get(key);
    if (existing) {
      existing.products = [...new Set([...existing.products, ...products])]
        .sort((a, b) => PRODUCT_RANK.indexOf(a) - PRODUCT_RANK.indexOf(b));
      existing.importance = Math.max(existing.importance, p.importance ?? 0);
      continue;
    }
    byStation.set(key, {
      id,
      name: cleanStopName(p.name),
      latitude: roundCoord(p.lat),
      longitude: roundCoord(p.lon),
      products,
      importance: p.importance ?? 0,
    });
  }
  return [...byStation.values()]
    .sort((a, b) => b.importance - a.importance)
    .slice(0, MAX_NEARBY_STOPS);
}

/* ------------------------------- reachable ----------------------------- */

const MAX_REACHABLE_STOPS = 3000;

/**
 * MOTIS one-to-all answers with every stop reachable from (or, arriving by,
 * to) one point: { one, all: [{ place, duration, k }] }, duration in
 * minutes and k the number of transit legs used. The maps want a flat list
 * of points: one per place at its shortest time, within the asked-for
 * limit, with the number of changes (k - 1) for "no transfers" filters.
 */
export function normalizeReachable(body, { maxDuration = 60 } = {}) {
  const best = new Map();
  for (const entry of body?.all ?? []) {
    const p = entry?.place;
    const duration = Number(entry?.duration);
    if (!p || typeof p.lat !== 'number' || typeof p.lon !== 'number') continue;
    if (!Number.isFinite(duration) || duration > maxDuration) continue;
    const name = cleanStopName(p.name ?? '');
    const key = `${name}|${roundCoord(p.lat, 3)}|${roundCoord(p.lon, 3)}`;
    const prev = best.get(key);
    if (prev && prev.duration <= duration) continue;
    const legs = Number(entry.k);
    best.set(key, {
      id: p.stopId,
      name,
      latitude: roundCoord(p.lat),
      longitude: roundCoord(p.lon),
      duration,
      transfers: Number.isFinite(legs) ? Math.max(0, legs - 1) : null,
      products: modesToProducts(p.modes),
    });
  }
  const stops = [...best.values()].sort((a, b) => a.duration - b.duration).slice(0, MAX_REACHABLE_STOPS);
  return { maxDuration, stops };
}
