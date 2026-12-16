import { describe, it, expect } from 'vitest';
import { FUN_PLACES, NEIGHBOURHOODS, CATEGORIES, placesFor, neighbourhoodsFor } from './cityContent';
import { REGIONS } from '../utils/regions';
import { haversine } from '../utils/geo';

const cities = Object.values(REGIONS).flatMap((r) => r.cities);
const ids = new Set(CATEGORIES.map((c) => c.id));

describe('city content', () => {
  it('covers every city in the region switch', () => {
    for (const city of cities) {
      expect(placesFor(city.id).length).toBeGreaterThanOrEqual(12);
      expect(neighbourhoodsFor(city.id).length).toBeGreaterThanOrEqual(10);
    }
    expect(placesFor('nowhere')).toEqual([]);
  });

  it('keeps every place and neighbourhood within its city (25 km of the centre)', () => {
    for (const city of cities) {
      const centre = { lat: city.center[0], lon: city.center[1] };
      for (const p of [...FUN_PLACES[city.id], ...NEIGHBOURHOODS[city.id]]) {
        expect(haversine(centre, { lat: p.lat, lon: p.lon }), `${city.id}: ${p.name}`).toBeLessThan(25_000);
      }
    }
  });

  it('gives every place a known category, a reason to go, and a unique name', () => {
    for (const city of cities) {
      const names = new Set();
      for (const p of FUN_PLACES[city.id]) {
        expect(ids.has(p.category), `${p.name}: ${p.category}`).toBe(true);
        expect(p.why.length).toBeGreaterThan(10);
        expect(names.has(p.name)).toBe(false);
        names.add(p.name);
      }
    }
  });

  it('describes every neighbourhood', () => {
    for (const city of cities) {
      for (const n of NEIGHBOURHOODS[city.id]) expect(n.about.length).toBeGreaterThan(5);
    }
  });
});
