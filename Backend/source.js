/**
 * The upstream data source: Transitous, via motis-fptf-client run in-process.
 *
 * It exposes a hafas-client-shaped API (locations, departures, journeys,
 * trip) over MOTIS, so the response shapes match what the frontend already
 * reads. Running it inside this server — rather than as a second service —
 * means one deployment and one cold start; a second free-tier service waking
 * up behind this proxy's upstream timeout would fail the first request after
 * every idle period.
 *
 * Transitous asks every client to send a User-Agent that identifies the app
 * and a way to contact its author, and to keep request volume light: this
 * proxy only ever makes user-driven requests, and the cache collapses repeats.
 */
import { createClient } from '@motis-project/motis-fptf-client';
import { profile } from '@motis-project/motis-fptf-client/p/transitous/index.js';

import {
  normalizeLocations,
  normalizeDepartures,
  normalizeJourneys,
  normalizeTrip,
  normalizeNearbyStops,
  normalizeReachable,
  normalizeGeocode,
  normalizeReverse,
  parseCoordId,
  cleanPlaceNames,
  excludedProducts,
  productsFilter,
  allowedModes,
} from './adapters/transitous.js';

const USER_AGENT =
  process.env.USER_AGENT || 'TransitFlow/3.0 (+https://github.com/Dremo-drizzy/TransitFlow)';
const UPSTREAM_TIMEOUT_MS = Number(process.env.UPSTREAM_TIMEOUT_MS || 12_000);

// enrichStations would attach DB station data (including EVA numbers) to
// stops, at a cost of ~50 MB of memory and a 6-9 s one-time load on the first
// request. Nothing here uses it — places are identified by name and
// coordinates, not EVA numbers — so it stays off.
let client;
const getClient = () => (client ??= createClient(profile, USER_AGENT, { enrichStations: false }));

// A few MOTIS endpoints are called directly rather than through
// motis-fptf-client: map/stops has no wrapper there; one-to-all's wrapper
// can't ask "arriving by", and drops the transfer count and timezone; and
// geocode's can't rank results around a point. Same base URL, same
// identifying User-Agent.
async function motisGet(path, params) {
  const url = new URL(path, profile.baseUrl);
  for (const [k, v] of Object.entries(params)) {
    if (v !== undefined && v !== null) url.searchParams.set(k, String(v));
  }
  const res = await fetch(url, { headers: { 'User-Agent': USER_AGENT } });
  if (!res.ok) {
    const body = await res.json().catch(() => ({}));
    throw { error: body?.error || `${path} answered ${res.status}` };
  }
  return res.json();
}

// MOTIS names the corners "max = upper left" and "min = lower right".
const fetchMapStops = ({ minLat, minLon, maxLat, maxLon }) =>
  motisGet('/api/v6/map/stops', { max: `${maxLat},${minLon}`, min: `${minLat},${maxLon}`, grouped: true });

/** An error that already knows which HTTP status the proxy should answer with. */
export class SourceError extends Error {
  constructor(status, message, code) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

// Node's fetch rejects with a TypeError("fetch failed") when Transitous can't
// be reached at all (DNS, refused connection, TLS); the real reason is in
// `cause`. It has to be told apart from the client's own argument-check
// TypeErrors before those are mapped to 400 below.
const isNetworkFailure = (err) =>
  err instanceof TypeError && (err.message === 'fetch failed' || err.cause !== undefined);

// The client rejects with plain `{ error: "…" }` objects taken from the
// Transitous response body (not Error instances), and with real Errors for
// network failures and argument validation. Collapse both into a SourceError.
export function toSourceError(err) {
  if (err instanceof SourceError) return err;
  // Checked before the 400 below: an outage answered as 400 told the frontend
  // the request was wrong — so it never retried — and, being under 500, was
  // never logged either.
  if (isNetworkFailure(err)) {
    console.error('[source] Transitous unreachable:', err.cause?.code || err.cause?.message || err.message);
    return new SourceError(502, 'Upstream request failed');
  }
  if (err instanceof TypeError) return new SourceError(400, err.message);

  const text = typeof err?.error === 'string' ? err.error : '';
  if (/unknown feed id|invalid tripid|not found|unknown stop/i.test(text)) {
    return new SourceError(404, 'Unknown station or trip', 'UNKNOWN_ID');
  }
  if (err?.name === 'TimeoutError' || err?.name === 'AbortError') {
    return new SourceError(504, 'Upstream request timed out');
  }
  console.error('[source] upstream failure:', text || err?.message || err);
  return new SourceError(502, 'Upstream request failed');
}

async function call(fn) {
  let timer;
  const timeout = new Promise((_, reject) => {
    timer = setTimeout(() => reject(new SourceError(504, 'Upstream request timed out')), UPSTREAM_TIMEOUT_MS);
  });
  try {
    return await Promise.race([fn(getClient()), timeout]);
  } catch (err) {
    throw toSourceError(err);
  } finally {
    clearTimeout(timer);
  }
}

const toDate = (value) => (value ? new Date(value) : undefined);

// The client merges options with Object.assign, which copies keys whose value
// is undefined — silently overwriting its own defaults (e.g. accessibility:
// 'none'). Only pass what was actually given.
// A stop id goes to the client as it is; a "lat,lon" place or address goes
// as a location the client routes from, walking to the nearest stops.
function endpoint(value, name) {
  const point = parseCoordId(value);
  return point ? { type: 'location', address: name || value, ...point } : value;
}

const defined = (obj) => Object.fromEntries(Object.entries(obj).filter(([, v]) => v !== undefined));

export const source = {
  locations: ({ query, results, region, near, stopsOnly }) =>
    region
      ? // Ranked around the city the app is showing, and limited to its
        // country — see normalizeGeocode.
        call(() =>
          motisGet('/api/v1/geocode', {
            text: query,
            type: stopsOnly ? 'STOP' : undefined,
            place: near ? `${near.latitude},${near.longitude}` : undefined,
            placeBias: near ? 5 : undefined,
          })
        ).then((raw) => normalizeGeocode(raw, { region, limit: results, stopsOnly }))
      : // Ask for extra: points of interest and places abroad are dropped
        // below, and the caller still wants `results` stations.
        call((c) => c.locations(query, { results: Math.min(results * 3, 30) })).then((list) =>
          normalizeLocations(list, { limit: results })
        ),

  departures: ({ id, duration, when, results, query }) =>
    call((c) => c.departures(id, defined({ duration, when: toDate(when), results }))).then((body) =>
      cleanPlaceNames(normalizeDepartures(body, { exclude: excludedProducts(query) }))
    ),

  journeys: ({ from, to, fromName, toName, departure, results, transfers, accessibility, earlierThan, laterThan, query }) =>
    call((c) =>
      c.journeys(
        endpoint(from, fromName),
        endpoint(to, toName),
        defined({
          results,
          // A page cursor and a departure time are mutually exclusive.
          departure: earlierThan || laterThan ? undefined : toDate(departure),
          earlierThan,
          laterThan,
          transfers,
          accessibility,
          products: productsFilter(query),
          // The request reads `polyline`, the parser reads `polylines`.
          polyline: true,
          polylines: true,
        })
      )
    ).then((body) => cleanPlaceNames(normalizeJourneys(body, { fromName, toName }))),

  reverse: ({ latitude, longitude }) =>
    call(() => motisGet('/api/v1/reverse-geocode', { place: `${latitude},${longitude}` })).then(normalizeReverse),

  nearbyStops: (bbox) => call(() => fetchMapStops(bbox)).then(normalizeNearbyStops),

  // Everywhere reachable from a point within maxDuration minutes — or, with
  // arriveBy, everywhere you could start from and still arrive at the
  // point by `when` (Where Should I Live? asks the second question).
  reachable: ({ latitude, longitude, maxDuration, when, arriveBy, query }) =>
    call(() =>
      motisGet('/api/v1/one-to-all', {
        one: `${latitude},${longitude}`,
        maxTravelTime: maxDuration,
        time: (when ? new Date(when) : new Date()).toISOString(),
        arriveBy: arriveBy ? true : undefined,
        maxTransfers: 5,
        transitModes: allowedModes(query)?.join(','),
      })
    ).then((body) => normalizeReachable(body, { maxDuration })),

  trip: ({ id, stopovers, polyline }) =>
    call((c) => c.trip(id, defined({ stopovers, polyline }))).then((body) => cleanPlaceNames(normalizeTrip(body))),
};
