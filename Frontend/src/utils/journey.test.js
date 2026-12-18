import { describe, it, expect } from 'vitest';
import { timelineSegments, legPath, transferPoints, mergeJourneys, journeyKey, firstRideLeg, walkToFirstStop } from './journey';

const t = (min) => new Date(Date.UTC(2026, 11, 2, 10, min)).toISOString();
const place = (name, lat, lon) => ({ name, location: { latitude: lat, longitude: lon } });

// 10:00 walk 5 min, wait 5, ride 10:10-10:40 (S7), ride 10:40-11:00 (bus).
const journey = {
  refreshToken: 'j1',
  legs: [
    { walking: true, origin: place('Home', 52.5, 13.3), destination: place('Hbf', 52.52, 13.37), plannedDeparture: t(0), departure: t(0), plannedArrival: t(5), arrival: t(5) },
    { tripId: 's7', line: { name: 'S7', product: 'suburban' }, origin: place('Hbf', 52.52, 13.37), destination: place('Ostkreuz', 52.5, 13.47), plannedDeparture: t(10), departure: null, plannedArrival: t(40), arrival: null },
    { tripId: 'b1', line: { name: '194', product: 'bus' }, origin: place('Ostkreuz', 52.5, 13.47), destination: place('Work', 52.48, 13.5), plannedDeparture: t(40), departure: t(41), plannedArrival: t(60), arrival: t(61) },
  ],
};

describe('timelineSegments', () => {
  const segs = timelineSegments(journey);

  it('gives each leg a segment placed and sized by its share of the journey', () => {
    expect(segs).toHaveLength(3);
    // 61 minutes in all (the bus arrives a minute late).
    expect(segs[0]).toMatchObject({ walking: true, left: 0, product: 'walk' });
    expect(segs[1]).toMatchObject({ name: 'S7', product: 'suburban', minutes: 30 });
    expect(segs[1].left).toBeCloseTo((10 / 61) * 100, 0);
    expect(segs[1].width).toBeCloseTo((30 / 61) * 100, 0);
  });

  it('leaves waiting time as a gap between segments', () => {
    expect(segs[1].left).toBeGreaterThan(segs[0].left + segs[0].width);
  });

  it('answers nothing for a journey with no usable times', () => {
    expect(timelineSegments({ legs: [] })).toEqual([]);
    expect(timelineSegments({ legs: [{ plannedDeparture: 'x', plannedArrival: 'y' }] })).toEqual([]);
  });
});

describe('legPath', () => {
  it('uses the leg shape when there is one ([lon, lat] in, [lat, lng] out)', () => {
    const leg = { polyline: { features: [{ geometry: { coordinates: [13, 52] } }, { geometry: { coordinates: [14, 53] } }] } };
    expect(legPath(leg)).toEqual([[52, 13], [53, 14]]);
  });

  it('falls back to stopovers, then to a straight line between the ends', () => {
    const viaStops = { stopovers: [{ stop: place('a', 1, 2) }, { stop: place('b', 3, 4) }] };
    expect(legPath(viaStops)).toEqual([[1, 2], [3, 4]]);
    expect(legPath(journey.legs[1])).toEqual([[52.52, 13.37], [52.5, 13.47]]);
  });
});

describe('transferPoints', () => {
  it('lists each place a rider changes once', () => {
    expect(transferPoints(journey).map((p) => p.name)).toEqual(['Hbf', 'Ostkreuz']);
  });
});

describe('firstRideLeg', () => {
  it('skips the walk to the platform', () => {
    expect(firstRideLeg(journey).tripId).toBe('s7');
  });
});

describe('mergeJourneys', () => {
  const a = { refreshToken: 'a' };
  const b = { refreshToken: 'b' };
  const c = { refreshToken: 'c' };

  it('puts earlier pages first and later pages last, without duplicates', () => {
    expect(mergeJourneys([b], [a, b], 'before').map(journeyKey)).toEqual(['a', 'b']);
    expect(mergeJourneys([a, b], [b, c], 'after').map(journeyKey)).toEqual(['a', 'b', 'c']);
  });

  it('keys a journey without a refresh token by its legs', () => {
    const { refreshToken: _omit, ...noToken } = journey;
    expect(journeyKey(noToken)).toContain('s7@');
  });
});

describe('walkToFirstStop', () => {
  const walk = (from, to, name) => ({ walking: true, departure: from, arrival: to, destination: { name } });
  const ride = { walking: false, line: { name: '9A' } };

  it('describes the walk before the first ride', () => {
    const journey = { legs: [walk('2026-12-17T20:00:00Z', '2026-12-17T20:03:20Z', 'Mumford Terminal'), ride] };
    expect(walkToFirstStop(journey)).toEqual({ minutes: 4, stop: 'Mumford Terminal' });
  });

  it('is null when the journey starts by boarding, or is only a walk', () => {
    expect(walkToFirstStop({ legs: [ride] })).toBeNull();
    expect(walkToFirstStop({ legs: [walk('2026-12-17T20:00:00Z', '2026-12-17T20:10:00Z', 'End')] })).toBeNull();
    expect(walkToFirstStop(null)).toBeNull();
  });

  it('counts a very short walk as a minute', () => {
    const journey = { legs: [walk('2026-12-17T20:00:00Z', '2026-12-17T20:00:20Z', 'Stop'), ride] };
    expect(walkToFirstStop(journey).minutes).toBe(1);
  });
});
