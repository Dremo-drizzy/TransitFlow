import { pickStation, coordsOf } from '../utils/stations';
import { regionOfPoint } from '../utils/regions';
import { isCoordId } from '../utils/places';

const BASE_URL = import.meta.env.VITE_API_BASE_URL || '/api';

const REQUEST_TIMEOUT_MS = 10000;

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

// Exponential backoff with jitter: ~1s, ~2s, ~4s (plus up to 50% extra,
// randomised), so retrying clients don't all hammer the upstream in lockstep.
function backoffDelayMs(attempt) {
  const base = 1000 * 2 ** (attempt - 1);
  return base + Math.random() * base * 0.5;
}

// The proxy answers errors with a JSON body like { error: "..." } (rate
// limited, CORS-rejected, upstream timeout, etc). Surface that message
// instead of a generic "status 429" — it's the difference between a user
// seeing "Too many requests, slow down" and just "something went wrong".
async function errorFromResponse(response) {
  let message = `API request failed with status ${response.status}`;
  try {
    const body = await response.json();
    if (body?.error) message = body.error;
  } catch {
    // Non-JSON error body (e.g. an HTML error page) — keep the generic message.
  }
  const error = new Error(message);
  // The message alone isn't a reliable way to detect a 429 — our own proxy's
  // rate limiter and a passed-through upstream 429 use different wording.
  // Attach the real status so callers (e.g. the departures board) can check
  // error.status === 429 instead of pattern-matching text.
  error.status = response.status;
  return error;
}

async function fetchFromApi(url, retries = 3) {
  let lastError;

  for (let attempt = 1; attempt <= retries; attempt++) {
    const isLastAttempt = attempt === retries;

    let response;
    try {
      response = await fetch(url, { signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS) });
    } catch (error) {
      // Network error, timeout, or abort — worth retrying.
      lastError = error;
      if (isLastAttempt) throw lastError;
      await sleep(backoffDelayMs(attempt));
      continue;
    }

    if (response.ok) {
      return await response.json();
    }

    const isNon429ClientError = response.status >= 400 && response.status < 500 && response.status !== 429;
    if (isNon429ClientError) {
      // A 404/400/etc won't fix itself on retry — fail fast.
      throw await errorFromResponse(response);
    }

    // 429 (rate limited) or a 5xx — worth retrying.
    lastError = await errorFromResponse(response);
    if (isLastAttempt) throw lastError;
    await sleep(backoffDelayMs(attempt));
  }

  // Unreachable in practice (every branch above returns or throws), but
  // guarantees fetchFromApi() can never silently resolve to undefined.
  throw lastError;
}

// With a region, results are limited to that country and ranked around
// `near` (the city the app is showing): see Backend/source.js.
export const searchLocations = async (query, { region, near, stopsOnly } = {}) => {
    if (!query || query.length < 2) return [];
    const params = new URLSearchParams({ query, fuzzy: 'true', results: '10'});
    if (region) params.set('region', region);
    if (stopsOnly) params.set('kind', 'stop');
    if (near) params.set('near', `${near.lat.toFixed(4)},${near.lon.toFixed(4)}`);
    const url = `${BASE_URL}/locations?${params}`;
    return await fetchFromApi(url);
}

// Looks a place up by name (and coordinates, if known) and returns the
// station the search most plausibly means, or null. Used wherever an id was
// saved under the old data source and has to be re-derived — see
// utils/stations.js for why ids are not trusted across sources.
export const resolveStation = async (place) => {
  if (!place?.name) return null;
  const coords = coordsOf(place);
  // A place with a position is searched for in its own country, ranked
  // around where it is; one without (an old saved commute) worldwide.
  const region = coords ? regionOfPoint(coords.lat, coords.lon) : null;
  const results = await searchLocations(place.name, region ? { region, near: coords, stopsOnly: true } : {});
  return pickStation(results, { name: place.name, coords });
};

// Boolean product-type filters the proxy allowlists. Omitted entirely means
// "show everything"; a product is only excluded when its param is explicitly
// sent as false (the proxy applies that filter to the departures it returns).
const PRODUCT_FILTER_KEYS = [
  'nationalExpress', 'national', 'regionalExpress', 'regional',
  'suburban', 'subway', 'tram', 'bus', 'ferry', 'taxi',
];

export const getDepartures = async (stopId, options = {}) => {
  if (!stopId) return [];
  // A default on the `options` PARAMETER only applies when the whole
  // argument is omitted — useDepartures always passes at least `{}`, so
  // that default never actually fired and options.duration was undefined.
  const duration = options.duration ?? 60;
  const params = new URLSearchParams({ duration: duration.toString() });
  if (options.when) params.append('when', options.when);
  for (const key of PRODUCT_FILTER_KEYS) {
    if (options[key] === false) params.append(key, 'false');
  }
  const url = `${BASE_URL}/stops/${encodeURIComponent(stopId)}/departures?${params}`;
  return await fetchFromApi(url);
};

export const getJourneys = async (params) => {
  if (!params.from || !params.to) return { journeys: [] };
  const queryParams = new URLSearchParams({
    from: params.from, 
    to: params.to,
    results: '5'
  });
  // A page cursor replaces the departure time: it already encodes one.
  if (params.earlierThan) queryParams.append('earlierThan', params.earlierThan);
  else if (params.laterThan) queryParams.append('laterThan', params.laterThan);
  else if (params.departure) queryParams.append('departure', params.departure);
  // A place or address ("lat,lon") is named after what the person picked.
  if (params.fromName && isCoordId(params.from)) queryParams.append('fromName', params.fromName);
  if (params.toName && isCoordId(params.to)) queryParams.append('toName', params.toName);
  if (params.transfers !== undefined) queryParams.append('transfers', params.transfers);
  if (params.accessibility) queryParams.append('accessibility', 'partial');
  for (const key of PRODUCT_FILTER_KEYS) {
    if (params.products?.[key] === false) queryParams.append(key, 'false');
  }
  const url = `${BASE_URL}/journeys?${queryParams}`;
  return await fetchFromApi(url);
};

export const getTripDetails = async (tripId) => {
  if (!tripId) return null;
  const params = new URLSearchParams({ stopovers: 'true', polyline: 'true' });
  const url = `${BASE_URL}/trips/${encodeURIComponent(tripId)}?${params}`;
  return await fetchFromApi(url);
};

// A name for a point on the map: its nearest address or place.
export const reversePlace = async ({ lat, lon }) => {
  const url = `${BASE_URL}/places/reverse?${new URLSearchParams({ at: `${lat.toFixed(5)},${lon.toFixed(5)}` })}`;
  return await fetchFromApi(url, 1);
};

// Stops inside a map viewport: [minLat, minLon, maxLat, maxLon].
export const getNearbyStops = async ([minLat, minLon, maxLat, maxLon]) => {
  const bbox = [minLat, minLon, maxLat, maxLon].map((n) => n.toFixed(3)).join(',');
  const url = `${BASE_URL}/stops/nearby?${new URLSearchParams({ bbox })}`;
  return await fetchFromApi(url);
};

// Everywhere reachable from a point within `maxDuration` minutes. One try
// only: this endpoint is rate-limited hard on purpose (see Backend/routes.js),
// so retrying a 429 would only spend more of the same budget.
export const getReachable = async ({ latitude, longitude, maxDuration = 30, when, products, arriveBy }) => {
  const params = new URLSearchParams({
    latitude: latitude.toFixed(5),
    longitude: longitude.toFixed(5),
    maxDuration: String(maxDuration),
  });
  if (when) params.append('when', when);
  if (arriveBy) params.append('arriveBy', 'true');
  for (const key of PRODUCT_FILTER_KEYS) {
    if (products?.[key] === false) params.append(key, 'false');
  }
  return await fetchFromApi(`${BASE_URL}/reachable?${params}`, 1);
};
