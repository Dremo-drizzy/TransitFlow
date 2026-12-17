/**
 * The complete set of calls this proxy is willing to make.
 *
 * Each entry declares:
 *   path     – the Express route mounted on this server
 *   query    – the only query parameters read (everything else is dropped)
 *   defaults – values applied when the caller didn't send one
 *   ttlMs    – how long a successful response may be cached
 *   run      – validates the inputs and fetches the data through source.js,
 *              which runs it through the Transitous adapter. The response
 *              returned here is what gets cached, so the cache only ever
 *              holds normalised, downsampled data.
 *
 * There is no URL to build from caller input any more: the data comes from a
 * client library called with typed arguments, so there is no path to walk out
 * of, and no way to use this server as an open relay. The allowlist still
 * matters — it is what stops arbitrary parameters reaching those calls.
 */
import { source } from './source.js';
import { isRegion } from './adapters/transitous.js';

const MINUTE = 60_000;

/** A caller mistake — answered with 400, never retried or logged as a fault. */
export class BadRequest extends Error {
  constructor(message) {
    super(message);
    this.status = 400;
  }
}

const PRODUCT_FLAGS = [
  'nationalExpress', 'national', 'regionalExpress', 'regional',
  'suburban', 'subway', 'tram', 'bus', 'ferry', 'taxi',
];

// Integer within [min, max]; `fallback` (possibly undefined) when absent.
function int(name, value, { min, max, fallback }) {
  if (value === undefined || value === '') return fallback;
  const n = Number(value);
  if (!Number.isInteger(n) || n < min || n > max) {
    throw new BadRequest(`"${name}" must be a whole number between ${min} and ${max}`);
  }
  return n;
}

function isoDate(name, value) {
  if (value === undefined || value === '') return undefined;
  if (Number.isNaN(Date.parse(value))) throw new BadRequest(`"${name}" must be a valid date/time`);
  return value;
}

function number(name, value, { min, max }) {
  const n = Number(value);
  if (value === undefined || value === '' || !Number.isFinite(n) || n < min || n > max) {
    throw new BadRequest(`"${name}" must be a number between ${min} and ${max}`);
  }
  return n;
}

// The largest area /api/stops/nearby will look up: about 30 km across. The
// map only asks from street-level zoom up, so a real viewport is far
// smaller; the cap is what stops the endpoint being used to list a country.
const MAX_BBOX_LAT_SPAN = 0.3;
const MAX_BBOX_LON_SPAN = 0.45;

function bbox(value) {
  const parts = String(required('bbox', value)).split(',').map(Number);
  if (parts.length !== 4 || parts.some((n) => !Number.isFinite(n))) {
    throw new BadRequest('"bbox" must be minLat,minLon,maxLat,maxLon');
  }
  const [minLat, minLon, maxLat, maxLon] = parts;
  if (minLat < -90 || maxLat > 90 || minLon < -180 || maxLon > 180 || minLat >= maxLat || minLon >= maxLon) {
    throw new BadRequest('"bbox" corners are out of range or in the wrong order');
  }
  if (maxLat - minLat > MAX_BBOX_LAT_SPAN || maxLon - minLon > MAX_BBOX_LON_SPAN) {
    throw new BadRequest('"bbox" is too large — zoom in');
  }
  // Rounded to ~100 m so nearly identical viewports share a cache entry.
  const r = (n) => Math.round(n * 1000) / 1000;
  return { minLat: r(minLat), minLon: r(minLon), maxLat: r(maxLat), maxLon: r(maxLon) };
}

function latLon(name, value) {
  const [lat, lon] = String(value).split(',').map(Number);
  if (!Number.isFinite(lat) || !Number.isFinite(lon) || Math.abs(lat) > 90 || Math.abs(lon) > 180) {
    throw new BadRequest(`"${name}" must be lat,lon`);
  }
  return { latitude: lat, longitude: lon };
}

function required(name, value) {
  if (!value) throw new BadRequest(`"${name}" is required`);
  return value;
}

export const ROUTES = [
  {
    path: '/api/locations',
    query: ['query', 'results', 'region', 'near', 'kind'],
    defaults: {},
    ttlMs: 10 * MINUTE,
    run: ({ params }) => {
      const query = required('query', params.query);
      if (query.length < 2) throw new BadRequest('"query" must be at least 2 characters');
      if (params.region && !isRegion(params.region)) throw new BadRequest('"region" must be ca or de');
      if (params.kind !== undefined && params.kind !== 'stop') throw new BadRequest('"kind" must be stop');
      return source.locations({
        query,
        results: int('results', params.results, { min: 1, max: 20, fallback: 10 }),
        region: params.region || undefined,
        near: params.near ? latLon('near', params.near) : undefined,
        // Without it, places and addresses come back too (regional search only).
        stopsOnly: params.kind === 'stop' || undefined,
      });
    },
  },
  {
    path: '/api/stops/:id/departures',
    query: ['when', 'duration', 'results', ...PRODUCT_FLAGS],
    defaults: { duration: 60 },
    // Live data — short TTL, just enough to absorb a burst of viewers.
    ttlMs: 20_000,
    run: ({ params, pathParams }) =>
      source.departures({
        id: pathParams.id,
        duration: int('duration', params.duration, { min: 1, max: 360, fallback: 60 }),
        results: int('results', params.results, { min: 1, max: 500, fallback: undefined }),
        when: isoDate('when', params.when),
        // The product flags themselves are read by the adapter's filter.
        query: params,
      }),
  },
  {
    path: '/api/journeys',
    query: ['from', 'to', 'fromName', 'toName', 'departure', 'results', 'transfers', 'accessibility', 'earlierThan', 'laterThan', ...PRODUCT_FLAGS],
    defaults: { results: 6 },
    ttlMs: 30_000,
    run: ({ params }) => {
      const accessibility = params.accessibility;
      if (accessibility !== undefined && !['none', 'partial', 'complete'].includes(accessibility)) {
        throw new BadRequest('"accessibility" must be none, partial or complete');
      }
      if (params.earlierThan && params.laterThan) {
        throw new BadRequest('"earlierThan" and "laterThan" cannot both be given');
      }
      return source.journeys({
        from: required('from', params.from),
        to: required('to', params.to),
        // A "lat,lon" from or to is a place or address; its name labels the
        // walk to and from it.
        fromName: params.fromName || undefined,
        toName: params.toName || undefined,
        departure: isoDate('departure', params.departure),
        results: int('results', params.results, { min: 1, max: 10, fallback: 6 }),
        transfers: int('transfers', params.transfers, { min: 0, max: 10, fallback: undefined }),
        accessibility,
        earlierThan: params.earlierThan || undefined,
        laterThan: params.laterThan || undefined,
        query: params,
      });
    },
  },
  {
    path: '/api/places/reverse',
    query: ['at'],
    defaults: {},
    // Addresses don't move. The point is rounded to about 10 m, so taps
    // close together share one lookup.
    ttlMs: 24 * 60 * MINUTE,
    run: ({ params }) => {
      const { latitude, longitude } = latLon('at', required('at', params.at));
      return source.reverse({ latitude: Number(latitude.toFixed(4)), longitude: Number(longitude.toFixed(4)) });
    },
  },
  {
    path: '/api/stops/nearby',
    query: ['bbox'],
    defaults: {},
    // Stops barely change; an hour keeps panning back and forth free.
    ttlMs: 60 * MINUTE,
    run: ({ params }) => source.nearbyStops(bbox(params.bbox)),
  },
  {
    path: '/api/reachable',
    query: ['latitude', 'longitude', 'maxDuration', 'when', 'arriveBy', ...PRODUCT_FLAGS],
    defaults: { maxDuration: 30 },
    // one-to-all is one of the endpoints Transitous names as heavy, so the
    // answer is kept for a while, the area is capped at an hour's travel,
    // and this route has its own, much lower, per-client rate limit.
    ttlMs: 10 * MINUTE,
    // Meet in the Middle asks twice per search, so 10 rather than 6.
    rateLimitPerMinute: 10,
    run: ({ params }) =>
      source.reachable({
        latitude: number('latitude', params.latitude, { min: -90, max: 90 }),
        longitude: number('longitude', params.longitude, { min: -180, max: 180 }),
        maxDuration: int('maxDuration', params.maxDuration, { min: 5, max: 60, fallback: 30 }),
        when: isoDate('when', params.when),
        arriveBy: params.arriveBy === 'true',
        query: params,
      }),
  },
  {
    path: '/api/trips/:id',
    query: ['stopovers', 'polyline'],
    defaults: { stopovers: 'true', polyline: 'true' },
    ttlMs: 20_000,
    run: ({ params, pathParams }) =>
      source.trip({
        id: pathParams.id,
        stopovers: params.stopovers !== 'false',
        polyline: params.polyline !== 'false',
      }),
  },
];
