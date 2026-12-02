import { describe, it, expect } from 'vitest';
import { isochroneBands, bandCounts, bandColor, furthest, WALK_M_PER_MIN, MAX_WALK_MIN } from './isochrone';

const stops = [
  { name: 'Origin', latitude: 52.52, longitude: 13.37, duration: 0 },
  { name: 'Near', latitude: 52.53, longitude: 13.4, duration: 10 },
  { name: 'Mid', latitude: 52.55, longitude: 13.5, duration: 28 },
  { name: 'Far', latitude: 52.6, longitude: 13.8, duration: 44 },
];

describe('isochroneBands', () => {
  it('returns only bands within the limit, largest first', () => {
    expect(isochroneBands(stops, 30).map((b) => b.minutes)).toEqual([30, 15]);
    expect(isochroneBands(stops, 60).map((b) => b.minutes)).toEqual([60, 45, 30, 15]);
  });

  it('puts a circle around each stop reached before the band ends, sized by the walk left', () => {
    const fifteen = isochroneBands(stops, 15)[0];
    expect(fifteen.circles).toHaveLength(2);
    // Reached at 10 min: 5 minutes left to walk.
    expect(fifteen.circles[1].radius).toBe(5 * WALK_M_PER_MIN);
  });

  it('caps the walk from any one stop', () => {
    const sixty = isochroneBands(stops, 60)[0];
    expect(Math.max(...sixty.circles.map((c) => c.radius))).toBe(MAX_WALK_MIN * WALK_M_PER_MIN);
  });
});

describe('bandCounts', () => {
  it('counts each place in its own band only', () => {
    expect(bandCounts(stops, 45).map((b) => b.count)).toEqual([2, 1, 1]);
  });
});

describe('bandColor / furthest', () => {
  it('colours a time by the band it falls in', () => {
    expect(bandColor(12)).toBe(bandColor(15));
    expect(bandColor(16)).not.toBe(bandColor(15));
  });
  it('lists the furthest places first', () => {
    expect(furthest(stops, { lat: 52.52, lon: 13.37 }, 2).map((s) => s.name)).toEqual(['Far', 'Mid']);
  });
});
