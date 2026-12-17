import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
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
  coordId,
  cleanStopName,
  cleanPlaceNames,
  excludedProducts,
  productsFilter,
} from './transitous.js';
import { simplifyIndices, nearestIndex } from './polyline.js';

// Real responses captured from Transitous — see docs/data-sources.md.
const fixture = (name) =>
  JSON.parse(readFileSync(fileURLToPath(new URL(`../fixtures/${name}`, import.meta.url)), 'utf8'));

const departures = fixture('transitous-departures.json');
const journeys = fixture('transitous-journeys.json');
const locations = fixture('transitous-locations.json');
const iceTrip = fixture('transitous-trip.json');
const busTrip = fixture('transitous-trip-bus-nolive.json');
const sbahnTrip = fixture('transitous-trip-sbahn-live.json');

describe('normalizeDepartures', () => {
  it('the fixture really is the case that matters: 128 of 204 have no prediction, none with a null `when`', () => {
    const noPrediction = departures.departures.filter((d) => d.delay == null);
    expect(departures.departures).toHaveLength(204);
    expect(noPrediction).toHaveLength(128);
    expect(noPrediction.every((d) => d.when === d.plannedWhen)).toBe(true);
    expect(departures.departures.some((d) => d.when == null)).toBe(false);
  });

  it('turns "no prediction" into a null live time for all 128, and touches nothing else', () => {
    const out = normalizeDepartures(departures).departures;
    const before = departures.departures;

    for (let i = 0; i < before.length; i++) {
      if (before[i].delay == null) {
        expect(out[i].when).toBeNull();
      } else {
        // A delay of 0 is a real prediction: "on time" must stay on time.
        expect(out[i].when).toBe(before[i].when);
      }
      expect(out[i].plannedWhen).toBe(before[i].plannedWhen);
    }
    expect(out.filter((d) => d.when === null)).toHaveLength(128);
  });

  it('filters out excluded products', () => {
    const out = normalizeDepartures(departures, { exclude: ['bus', 'tram'] }).departures;
    expect(out).toHaveLength(204 - 54 - 60);
    expect(out.some((d) => d.line.product === 'bus' || d.line.product === 'tram')).toBe(false);
  });

  it('derives the excluded products from the false-flagged query params only', () => {
    expect(excludedProducts({ bus: 'false', tram: 'false', suburban: 'true', ferry: undefined })).toEqual([
      'tram',
      'bus',
    ]);
    expect(excludedProducts({})).toEqual([]);
  });
});

describe('normalizeLocations', () => {
  it('keeps only stations — drops OSM points of interest and places abroad', () => {
    expect(locations.some((l) => l.type !== 'station')).toBe(true);
    const out = normalizeLocations(locations);
    expect(out.length).toBeGreaterThan(0);
    expect(out.every((l) => l.type === 'station')).toBe(true);
    expect(out[0].name).toBe('Berlin Hbf');
  });

  it('respects the limit and tolerates a non-array', () => {
    expect(normalizeLocations(locations, { limit: 0 })).toEqual([]);
    expect(normalizeLocations(null)).toEqual([]);
  });
});

describe('normalizeJourneys', () => {
  const out = normalizeJourneys(journeys).journeys;

  it('adds a duration in seconds, which this source does not send', () => {
    expect(journeys.journeys.every((j) => j.duration === undefined)).toBe(true);
    for (const journey of out) {
      const first = journey.legs[0];
      const last = journey.legs[journey.legs.length - 1];
      const expected = Math.round(
        (Date.parse(last.arrival ?? last.plannedArrival) - Date.parse(first.departure ?? first.plannedDeparture)) /
          1000
      );
      expect(journey.duration).toBeGreaterThan(0);
      expect(journey.duration).toBe(expected);
    }
    // Berlin 18:43 → Frankfurt 22:44, a direct ICE: a little over four hours.
    expect(out[0].duration).toBeGreaterThan(4 * 3600);
    expect(out[0].duration).toBeLessThan(4.2 * 3600);
  });

  it('leaves walking legs alone — their times are real, not unpredicted', () => {
    const walking = journeys.journeys.flatMap((j) => j.legs).filter((l) => l.walking);
    expect(walking.length).toBeGreaterThan(0);
    const outWalking = out.flatMap((j) => j.legs).filter((l) => l.walking);
    expect(outWalking).toEqual(walking);
    expect(outWalking.every((l) => l.departure && l.arrival)).toBe(true);
  });

  it('nulls the live time of a transit leg only when its delay is null', () => {
    const transit = out.flatMap((j) => j.legs).filter((l) => !l.walking);
    const original = journeys.journeys.flatMap((j) => j.legs).filter((l) => !l.walking);
    expect(transit.length).toBe(original.length);
    transit.forEach((leg, i) => {
      expect(leg.departure).toBe(original[i].departureDelay == null ? null : original[i].departure);
      expect(leg.plannedDeparture).toBe(original[i].plannedDeparture);
    });
  });
});

describe('normalizeTrip — no-prediction rule', () => {
  it('a bus trip with no real-time data comes out with null live times on every stopover', () => {
    const before = busTrip.trip.stopovers;
    expect(before.every((s) => s.departureDelay === null && s.arrivalDelay === null)).toBe(true);
    // ...and before normalising, the live time just repeats the planned one.
    expect(before[1].departure).toBe(before[1].plannedDeparture);

    const out = normalizeTrip(busTrip).trip;
    expect(out.stopovers).toHaveLength(before.length + 2); // + origin and destination
    expect(out.stopovers.every((s) => s.departure === null && s.arrival === null)).toBe(true);
    expect(out.stopovers.slice(1, -1).every((s, i) => s.plannedDeparture === before[i].plannedDeparture)).toBe(true);
    expect(out.departure).toBeNull();
    expect(out.arrival).toBeNull();
  });

  it('an S-Bahn trip with predictions keeps its live times, including a real delay of 0', () => {
    const before = sbahnTrip.trip.stopovers;
    const out = normalizeTrip(sbahnTrip).trip.stopovers.slice(1, -1); // without the added endpoints
    expect(before.some((s) => s.departureDelay === 0)).toBe(true);
    expect(before.some((s) => s.departureDelay === 60)).toBe(true);
    out.forEach((s, i) => {
      expect(s.departure).toBe(before[i].departure);
      expect(s.arrival).toBe(before[i].arrival);
    });
  });

  it('does not disturb cancelled stopovers on a trip that is not itself cancelled', () => {
    const cancelled = iceTrip.trip.stopovers.filter((s) => s.cancelled);
    expect(cancelled).toHaveLength(3);
    const out = normalizeTrip(iceTrip).trip;
    expect(out.cancelled).toBe(false);
    expect(out.stopovers.filter((s) => s.cancelled)).toHaveLength(3);
  });

  it('passes a body with no trip through untouched', () => {
    expect(normalizeTrip({ error: 'x' })).toEqual({ error: 'x' });
  });
});

describe('normalizeTrip — origin and destination', () => {
  // On this source, trip.stopovers holds only the stops in between.
  it('the real trips really do leave the endpoints out of stopovers', () => {
    for (const { trip } of [iceTrip, sbahnTrip, busTrip]) {
      expect(trip.stopovers[0].stop.id).not.toBe(trip.origin.id);
      expect(trip.stopovers[trip.stopovers.length - 1].stop.id).not.toBe(trip.destination.id);
    }
  });

  it('adds the origin first, with only a departure, taken from the trip-level fields', () => {
    const { trip } = iceTrip;
    const out = normalizeTrip(iceTrip).trip.stopovers;
    expect(out).toHaveLength(trip.stopovers.length + 2);

    const origin = out[0];
    expect(origin.stop.id).toBe(trip.origin.id);
    expect(origin.stop.name).toBe('München Hbf');
    expect(origin.stop.location.latitude).toBeTypeOf('number');
    expect(origin.plannedDeparture).toBe(trip.plannedDeparture);
    expect(origin.departureDelay).toBe(trip.departureDelay);
    expect(origin.plannedArrival).toBeNull();
    expect(origin.arrival).toBeNull();
  });

  it('adds the destination last, with only an arrival', () => {
    const { trip } = iceTrip;
    const out = normalizeTrip(iceTrip).trip.stopovers;

    const destination = out[out.length - 1];
    expect(destination.stop.id).toBe(trip.destination.id);
    expect(destination.stop.name).toBe('Hamburg-Altona');
    expect(destination.plannedArrival).toBe(trip.plannedArrival);
    expect(destination.arrivalDelay).toBe(trip.arrivalDelay);
    expect(destination.plannedDeparture).toBeNull();
    expect(destination.departure).toBeNull();
  });

  it('leaves the real intermediate stops in order between them', () => {
    const names = (s) => s.map((x) => x.stop.name);
    const out = normalizeTrip(iceTrip).trip.stopovers;
    expect(names(out).slice(1, -1)).toEqual(names(iceTrip.trip.stopovers));
  });

  it('does not add an endpoint that is already the first or last stopover', () => {
    const origin = { id: 'o', name: 'Origin', location: { latitude: 1, longitude: 1 } };
    const destination = { id: 'd', name: 'Destination', location: { latitude: 2, longitude: 2 } };
    const middle = { id: 'm', name: 'Middle', location: { latitude: 1.5, longitude: 1.5 } };
    const stop = (s) => ({ stop: s, plannedArrival: 'a', plannedDeparture: 'b', arrivalDelay: 0, departureDelay: 0 });
    const complete = {
      trip: { origin, destination, stopovers: [stop(origin), stop(middle), stop(destination)], departureDelay: 0, arrivalDelay: 0 },
    };
    expect(normalizeTrip(complete).trip.stopovers).toHaveLength(3);
  });

  it('gives the endpoints the same no-prediction treatment as the rest: null live times on a bus trip', () => {
    const out = normalizeTrip(busTrip).trip.stopovers;
    expect(out[0].departure).toBeNull();
    expect(out[0].plannedDeparture).toBe(busTrip.trip.plannedDeparture);
    expect(out[out.length - 1].arrival).toBeNull();
  });
});

describe('normalizeTrip — polyline downsampling', () => {
  const originalPoints = iceTrip.trip.polyline.features.map((f) => f.geometry.coordinates);
  const out = normalizeTrip(iceTrip);
  const simplified = out.trip.polyline.features.map((f) => f.geometry.coordinates);

  it('cuts the long-distance trip from ~12,000 points to a small fraction', () => {
    const rawBytes = Buffer.byteLength(JSON.stringify(iceTrip));
    const newBytes = Buffer.byteLength(JSON.stringify(out));
    console.log(
      `[polyline] points ${originalPoints.length} -> ${simplified.length} ` +
        `(${(100 - (simplified.length / originalPoints.length) * 100).toFixed(1)}% fewer) | ` +
        `response ${rawBytes} B -> ${newBytes} B (${(100 - (newBytes / rawBytes) * 100).toFixed(1)}% smaller)`
    );
    expect(originalPoints).toHaveLength(12110);
    expect(simplified.length).toBeLessThan(originalPoints.length * 0.1);
    expect(newBytes).toBeLessThan(rawBytes * 0.1);
  });

  it('keeps the first and last points, and the vertex nearest every stopover', () => {
    // Round exactly as the adapter does (Math.round, not toFixed — they
    // disagree on values sitting exactly half-way, like 13.365635).
    const r = (v) => (Math.round(v * 1e5) / 1e5).toFixed(5);
    const key = ([lon, lat]) => `${r(lon)},${r(lat)}`;
    const kept = new Set(simplified.map(key));
    expect(kept.has(key(originalPoints[0]))).toBe(true);
    expect(kept.has(key(originalPoints[originalPoints.length - 1]))).toBe(true);

    const stops = iceTrip.trip.stopovers.map((s) => [s.stop.location.longitude, s.stop.location.latitude]);
    for (const stop of stops) {
      const nearest = originalPoints[nearestIndex(originalPoints, stop)];
      expect(kept.has(key(nearest))).toBe(true);
    }
  });

  it('stays within the tolerance: no original point is further than ~30 m from the simplified line', () => {
    const cosLat = Math.cos((originalPoints[Math.floor(originalPoints.length / 2)][1] * Math.PI) / 180);
    const m = (p) => [p[0] * 111_320 * cosLat, p[1] * 111_320];
    const distToSegment = (p, a, b) => {
      const [px, py] = m(p), [ax, ay] = m(a), [bx, by] = m(b);
      const dx = bx - ax, dy = by - ay;
      const lenSq = dx * dx + dy * dy;
      const t = lenSq === 0 ? 0 : Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / lenSq));
      return Math.hypot(px - (ax + t * dx), py - (ay + t * dy));
    };

    let worst = 0;
    for (const p of originalPoints) {
      let best = Infinity;
      for (let i = 0; i < simplified.length - 1; i++) {
        best = Math.min(best, distToSegment(p, simplified[i], simplified[i + 1]));
      }
      worst = Math.max(worst, best);
    }
    console.log(`[polyline] worst-case deviation of any original point: ${worst.toFixed(1)} m`);
    // 30 m tolerance, plus slack for coordinate rounding (~1 m).
    expect(worst).toBeLessThan(32);
  });

  it('keeps the GeoJSON shape the frontend reads: Point features with [lon, lat]', () => {
    expect(out.trip.polyline.type).toBe('FeatureCollection');
    expect(out.trip.polyline.features.every((f) => f.geometry.type === 'Point')).toBe(true);
    expect(simplified[0]).toHaveLength(2);
  });

  it('never drops an anchor index, however loose the tolerance', () => {
    const line = [[0, 0], [1, 0.0001], [2, 0], [3, 0.0001], [4, 0]];
    const kept = simplifyIndices(line, { toleranceM: 1_000_000, anchors: [2] });
    expect(kept).toEqual([0, 2, 4]);
  });

  it('leaves a tiny polyline alone', () => {
    expect(simplifyIndices([[0, 0], [1, 1]], { toleranceM: 30 })).toEqual([0, 1]);
  });
});

// Captured live from Transitous on 2026-12-03 (Halifax): map/stops around
// downtown, one-to-all from downtown (30 min), one-to-all arriving by 9:00
// at Dalhousie, and a geocode search. The one-to-all captures were trimmed
// to the fields the adapter reads.
const mapStops = fixture('transitous-map-stops-halifax.json');
const reachable = fixture('transitous-one-to-all-halifax.json');
const arriveBy = fixture('transitous-one-to-all-arriveby-dal.json');
const geocode = fixture('transitous-geocode-halifax.json');

describe('productsFilter', () => {
  it('is undefined when nothing is excluded, so the client defaults apply', () => {
    expect(productsFilter({})).toBeUndefined();
    expect(productsFilter({ bus: 'true' })).toBeUndefined();
  });
  it('turns "false" flags into the client\'s products option', () => {
    expect(productsFilter({ bus: 'false', tram: 'false', suburban: 'true' })).toEqual({ bus: false, tram: false });
  });
});

describe('normalizeJourneys — leg polylines', () => {
  const longLine = {
    type: 'FeatureCollection',
    // 2,000 points along a straight east-west line: all but the ends are redundant.
    features: Array.from({ length: 2000 }, (_, i) => ({
      type: 'Feature',
      geometry: { type: 'Point', coordinates: [13 + i * 0.0005, 52.5] },
    })),
  };
  const body = {
    journeys: [{
      legs: [{
        origin: { location: { latitude: 52.5, longitude: 13 } },
        destination: { location: { latitude: 52.5, longitude: 13.9995 } },
        plannedDeparture: '2026-10-09T10:00:00Z', departure: '2026-10-09T10:00:00Z', departureDelay: 0,
        plannedArrival: '2026-10-09T11:00:00Z', arrival: '2026-10-09T11:00:00Z', arrivalDelay: 0,
        polyline: longLine,
      }],
    }],
  };

  it('downsamples each leg\'s shape before it is cached', () => {
    const leg = normalizeJourneys(body).journeys[0].legs[0];
    expect(leg.polyline.features.length).toBeLessThan(10);
    expect(leg.polyline.features[0].geometry.coordinates).toEqual([13, 52.5]);
  });

  it('leaves legs without a shape alone', () => {
    const out = normalizeJourneys(journeys);
    expect(out.journeys.every((j) => j.legs.every((l) => l.polyline === undefined))).toBe(true);
  });
});

describe('normalizeNearbyStops', () => {
  const stops = normalizeNearbyStops(mapStops);

  it('keeps one entry per station with an id, name, position and products', () => {
    expect(stops.length).toBeGreaterThan(20);
    for (const s of stops) {
      expect(typeof s.id).toBe('string');
      expect(typeof s.name).toBe('string');
      expect(typeof s.latitude).toBe('number');
      expect(Array.isArray(s.products)).toBe(true);
    }
  });

  it('drops the stop code from Halifax names and maps BUS to bus', () => {
    expect(stops.some((s) => /\(\d+\)$/.test(s.name))).toBe(false);
    expect(stops.every((s) => s.products.includes('bus') || s.products.length === 0 || s.products.length > 0)).toBe(true);
    expect(stops.find((s) => s.products.includes('bus'))).toBeTruthy();
  });

  it('puts the most important stops first', () => {
    for (let i = 1; i < stops.length; i++) expect(stops[i - 1].importance).toBeGreaterThanOrEqual(stops[i].importance);
  });

  it('merges a parent and its platforms into one stop, biggest mode first', () => {
    const out = normalizeNearbyStops([
      { name: 'A', stopId: 'a1', parentId: 'A', lat: 1, lon: 1, modes: ['BUS'] },
      { name: 'A', stopId: 'a2', parentId: 'A', lat: 1, lon: 1, modes: ['TRAM'] },
      { name: 'No position', stopId: 'x' },
    ]);
    expect(out).toHaveLength(1);
    expect(out[0].products).toEqual(['tram', 'bus']);
  });

  it('answers an empty list for a non-array body', () => {
    expect(normalizeNearbyStops(null)).toEqual([]);
  });
});

describe('normalizeReachable', () => {
  it('flattens one-to-all into points sorted by travel time, with transfers', () => {
    const out = normalizeReachable(reachable, { maxDuration: 30 });
    expect(out.maxDuration).toBe(30);
    expect(out.stops.length).toBeGreaterThan(100);
    for (let i = 1; i < out.stops.length; i++) expect(out.stops[i - 1].duration).toBeLessThanOrEqual(out.stops[i].duration);
    expect(out.stops.every((s) => s.transfers === null || s.transfers >= 0)).toBe(true);
    expect(out.stops.some((s) => /\(\d+\)$/.test(s.name))).toBe(false);
  });

  it('drops places beyond the limit', () => {
    const out = normalizeReachable(reachable, { maxDuration: 10 });
    expect(out.stops.length).toBeGreaterThan(0);
    expect(out.stops.every((s) => s.duration <= 10)).toBe(true);
  });

  it('reads an arrive-by answer the same way', () => {
    const out = normalizeReachable(arriveBy, { maxDuration: 30 });
    expect(out.stops.length).toBeGreaterThan(100);
  });

  it('keeps only the shortest time for a place listed twice, and counts changes as legs - 1', () => {
    const place = { name: 'S (1234)', stopId: 's', lat: 1, lon: 2, modes: ['BUS'] };
    const out = normalizeReachable({ all: [{ place, duration: 12, k: 2 }, { place, duration: 5, k: 1 }] });
    expect(out.stops).toEqual([{ id: 's', name: 'S', latitude: 1, longitude: 2, duration: 5, transfers: 0, products: ['bus'] }]);
  });
});

describe('normalizeGeocode', () => {
  it('keeps stops in the region\'s country only, shaped like stations', () => {
    const ca = normalizeGeocode(geocode, { region: 'ca' });
    expect(ca.length).toBeGreaterThan(0);
    expect(ca.every((s) => s.type === 'station' && s.location.latitude > 41)).toBe(true);
    expect(ca[0]).toMatchObject({ id: expect.any(String), name: expect.any(String) });
    expect(normalizeGeocode(geocode, { region: 'de' })).toEqual([]);
  });

  it('leaves places and addresses out when only stops are asked for', () => {
    expect(normalizeGeocode([{ type: 'PLACE', id: 'x', name: 'Park', lat: 1, lon: 1, country: 'CA' }], { region: 'ca', stopsOnly: true })).toEqual([]);
  });
});

// Captured live from Transitous on 2026-12-17: geocode searches for
// "Halifax Shopping Centre", "1333 South Park Street" (both near downtown
// Halifax) and "Brandenburger Tor" (near Berlin Hbf), and a journey between
// two coordinates in Halifax.
const places = fixture('transitous-geocode-places.json');
const fromPlace = fixture('transitous-journeys-from-place-halifax.json');
// And the reverse geocode of a point on South Park Street, Halifax.
const reverse = fixture('transitous-reverse-geocode-halifax.json');

describe('normalizeGeocode with places and addresses', () => {
  it('returns a place with a coordinate id and its neighbourhood and city', () => {
    const [mall] = normalizeGeocode(places['halifax-shopping-centre'], { region: 'ca' });
    expect(mall).toMatchObject({
      type: 'location',
      kind: 'place',
      name: 'Halifax Shopping Centre',
      area: 'West End, Halifax',
      id: coordId(mall.latitude, mall.longitude),
    });
    expect(mall.location).toMatchObject({ latitude: mall.latitude, longitude: mall.longitude });
  });

  it('collapses an address listed once per entrance, and drops other countries', () => {
    const out = normalizeGeocode(places['south-park-street'], { region: 'ca' });
    expect(out.filter((p) => p.name === '1333 South Park Street')).toHaveLength(1);
    expect(out[0]).toMatchObject({ kind: 'address', area: 'Downtown Halifax, Halifax' });
    expect(out.some((p) => p.name.includes('Park Hill'))).toBe(false);
  });

  it('keeps a stop and a landmark of the same name, but not the stop\'s map node', () => {
    const out = normalizeGeocode(places['brandenburger-tor'], { region: 'de' });
    expect(out[0]).toMatchObject({ type: 'station', name: 'S+U Brandenburger Tor (Berlin)', area: 'Mitte, Berlin' });
    expect(out.filter((p) => p.kind === 'place' && p.name === 'Brandenburger Tor' && p.area === 'Mitte, Berlin')).toHaveLength(1);
    expect(out.some((p) => p.kind === 'place' && p.name === 'S+U Brandenburger Tor')).toBe(false);
  });

  it('keeps one place when two sit on the exact same point', () => {
    const at = { lat: 44.6425079, lon: -63.5779747, country: 'CA', type: 'PLACE' };
    const out = normalizeGeocode([{ ...at, name: 'Spring Garden Place' }, { ...at, name: 'Food Court of Spring Garden Place' }], { region: 'ca' });
    expect(out.map((p) => p.name)).toEqual(['Spring Garden Place']);
  });

  it('respects the limit after duplicates are removed', () => {
    expect(normalizeGeocode(places['halifax-shopping-centre'], { region: 'ca', limit: 3 })).toHaveLength(3);
  });
});

describe('normalizeReverse', () => {
  it('names a point after the nearest address, not the café beside it', () => {
    expect(normalizeReverse(reverse)).toEqual({ name: '1333 South Park Street', area: 'Downtown Halifax, Halifax' });
  });
  it('falls back to a place, and to null', () => {
    expect(normalizeReverse([{ type: 'PLACE', name: 'Park', areas: [] }])).toEqual({ name: 'Park' });
    expect(normalizeReverse([])).toEqual({ name: null });
    expect(normalizeReverse(null)).toEqual({ name: null });
  });
});

describe('parseCoordId', () => {
  it('reads "lat,lon" and rejects stop ids and out-of-range values', () => {
    expect(parseCoordId('44.64866,-63.62055')).toEqual({ latitude: 44.64866, longitude: -63.62055 });
    expect(parseCoordId(coordId(52.5, 13.4))).toEqual({ latitude: 52.5, longitude: 13.4 });
    expect(parseCoordId('ca-Halifax-Transit_10000')).toBeNull();
    expect(parseCoordId('de-VBB_de:11000:900100025')).toBeNull();
    expect(parseCoordId('95,10')).toBeNull();
    expect(parseCoordId(undefined)).toBeNull();
  });
});

describe('normalizeJourneys from a place', () => {
  it('names the first and last walk after the chosen places and gives them a location', () => {
    const { journeys } = normalizeJourneys(fromPlace, { fromName: 'Halifax Shopping Centre', toName: 'Public Gardens' });
    const legs = journeys[0].legs;
    expect(legs[0].walking).toBe(true);
    expect(legs[0].origin).toMatchObject({ name: 'Halifax Shopping Centre', location: { latitude: 44.6489, longitude: -63.6188 } });
    expect(legs[0].destination.name).toBe('Mumford Terminal');
    expect(legs.at(-1).destination).toMatchObject({ name: 'Public Gardens', location: { latitude: 44.6427 } });
    expect(journeys[0].duration).toBeGreaterThan(0);
  });

  it('leaves the client\'s names when none are given, and stop endpoints untouched', () => {
    const { journeys } = normalizeJourneys(fromPlace);
    expect(journeys[0].legs[0].origin.name).toBe('START');
    expect(journeys[0].legs[1].origin.name).toBe('Mumford Terminal');
  });
});

describe('cleanStopName / cleanPlaceNames', () => {
  it('removes a trailing stop code only', () => {
    expect(cleanStopName('Barrington St Before Blowers St (6102)')).toBe('Barrington St Before Blowers St');
    expect(cleanStopName('Frankfurt (Main) Hbf')).toBe('Frankfurt (Main) Hbf');
  });

  it('cleans place names at any depth, never line names', () => {
    const out = cleanPlaceNames({ legs: [{ origin: { type: 'stop', name: 'A (12)' }, line: { type: 'line', name: 'RE3 (3313)' } }] });
    expect(out.legs[0].origin.name).toBe('A');
    expect(out.legs[0].line.name).toBe('RE3 (3313)');
  });
});
