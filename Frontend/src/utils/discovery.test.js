import { describe, it, expect } from 'vitest';
import { timeToPlace, reachablePlaces, wheelSlices, landingRotation } from './discovery';

// Two stops ~110 m and ~1.1 km north of a place at (44.64, -63.57).
const near = { id: 'near', name: 'Near', latitude: 44.641, longitude: -63.57, duration: 20, transfers: 1 };
const far = { id: 'far', name: 'Far', latitude: 44.65, longitude: -63.57, duration: 5, transfers: 0 };
const place = { name: 'Park', category: 'nature', lat: 44.64, lon: -63.57 };

describe('timeToPlace', () => {
  it('rides to the best stop within walking distance and walks the rest', () => {
    const t = timeToPlace(place, [near, far]);
    expect(t.stop.id).toBe('near');
    expect(t.ride).toBe(20);
    expect(t.walk).toBe(1); // ~111 m
    expect(t.total).toBe(21);
    expect(t.transfers).toBe(1);
  });

  it('is null when no reached stop is close enough', () => {
    expect(timeToPlace(place, [far])).toBeNull();
    expect(timeToPlace(place, [])).toBeNull();
  });
});

describe('reachablePlaces', () => {
  const museum = { name: 'Museum', category: 'culture', lat: 44.6505, lon: -63.57 };
  it('keeps places within the time budget, quickest first', () => {
    const out = reachablePlaces([place, museum], [near, far], 30);
    expect(out.map((x) => x.place.name)).toEqual(['Museum', 'Park']);
    expect(reachablePlaces([place, museum], [near, far], 10).map((x) => x.place.name)).toEqual(['Museum']);
  });

  it('filters by category', () => {
    const out = reachablePlaces([place, museum], [near, far], 30, { categories: new Set(['nature']) });
    expect(out.map((x) => x.place.name)).toEqual(['Park']);
  });
});

describe('wheelSlices', () => {
  const c = (name) => ({ place: { name } });
  const all = ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H', 'I', 'J'].map(c);

  it('caps the wheel and skips places already landed on', () => {
    const out = wheelSlices(all, new Set(['A', 'B']), { random: () => 0.3 });
    expect(out).toHaveLength(8);
    expect(out.map((x) => x.place.name)).not.toContain('A');
  });

  it('reuses old places once almost everything has been seen', () => {
    const out = wheelSlices(all.slice(0, 3), new Set(['A', 'B']), { random: () => 0.3 });
    expect(out).toHaveLength(3);
  });
});

describe('landingRotation', () => {
  it('brings the chosen slice to the top, spinning forward', () => {
    for (const [current, index, count] of [[0, 0, 8], [1234, 5, 8], [90, 2, 3]]) {
      const r = landingRotation(current, index, count);
      expect(r).toBeGreaterThan(current + 360 * 4);
      // The slice centre ends at 0° (the pointer): (index + .5) * seg + r ≡ 0.
      const seg = 360 / count;
      expect((((index + 0.5) * seg + r) % 360 + 360) % 360).toBeCloseTo(0, 5);
    }
  });
});
