import { describe, it, expect } from 'vitest';
import { requestBbox, byDistance, formatDistance, walkMinutes, stopMatches, markerStyle, MAX_LAT_SPAN, MAX_LON_SPAN } from './explore';

describe('requestBbox', () => {
  it('snaps a small view outward onto a grid', () => {
    const [s, w, n, e] = requestBbox({ south: 52.5101, west: 13.3801, north: 52.5299, east: 13.4199 });
    expect(s).toBeLessThanOrEqual(52.5101);
    expect(n).toBeGreaterThanOrEqual(52.5299);
    expect(w).toBeLessThanOrEqual(13.3801);
    expect(e).toBeGreaterThanOrEqual(13.4199);
  });

  it('trims a view wider than the backend allows to a box around its centre', () => {
    const [s, w, n, e] = requestBbox({ south: 52, west: 12, north: 53, east: 14 });
    expect(n - s).toBeLessThanOrEqual(MAX_LAT_SPAN + 1e-9);
    expect(e - w).toBeLessThanOrEqual(MAX_LON_SPAN + 1e-9);
    expect((s + n) / 2).toBeCloseTo(52.5, 1);
  });
});

describe('byDistance', () => {
  it('sorts nearest first and adds the distance', () => {
    const stops = [{ id: 'far', latitude: 52.6, longitude: 13.4 }, { id: 'near', latitude: 52.521, longitude: 13.4 }];
    const out = byDistance(stops, { lat: 52.52, lon: 13.4 });
    expect(out.map((s) => s.id)).toEqual(['near', 'far']);
    expect(out[0].distance).toBeLessThan(200);
  });
});

describe('formatting', () => {
  it('reads metres then kilometres', () => {
    expect(formatDistance(234)).toBe('230 m');
    expect(formatDistance(1530)).toBe('1.5 km');
  });
  it('turns distance into walking minutes, never zero', () => {
    expect(walkMinutes(10)).toBe(1);
    expect(walkMinutes(800)).toBe(10);
  });
});

describe('stopMatches / markerStyle', () => {
  const hbf = { products: ['nationalExpress', 'bus'] };
  const busStop = { products: ['bus'] };
  it('shows everything with no chips, and only matching modes otherwise', () => {
    expect(stopMatches(busStop, new Set())).toBe(true);
    expect(stopMatches(busStop, new Set(['suburban']))).toBe(false);
    expect(stopMatches(hbf, new Set(['bus']))).toBe(true);
  });
  it('draws rail stations larger than bus stops', () => {
    expect(markerStyle(hbf).radius).toBeGreaterThan(markerStyle(busStop).radius);
    expect(markerStyle(hbf).product).toBe('nationalExpress');
  });
});
