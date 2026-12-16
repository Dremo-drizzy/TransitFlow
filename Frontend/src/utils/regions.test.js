import { describe, it, expect } from 'vitest';
import { REGIONS, DEFAULT_REGION, regionById, cityById, regionOfPoint, timeLabel } from './regions';

describe('regions', () => {
  it('defaults to Canada, with Halifax first', () => {
    expect(DEFAULT_REGION).toBe('ca');
    expect(regionById(DEFAULT_REGION).cities[0].id).toBe('halifax');
  });

  it('gives every city a real IANA timezone, a centre inside its country and a default station', () => {
    for (const region of Object.values(REGIONS)) {
      for (const city of region.cities) {
        expect(() => new Intl.DateTimeFormat('en', { timeZone: city.tz })).not.toThrow();
        expect(regionOfPoint(...city.center)).toBe(region.id);
        expect(regionOfPoint(city.station.latitude, city.station.longitude)).toBe(region.id);
        expect(city.station.name.length).toBeGreaterThan(2);
      }
    }
  });

  it('falls back to the first city, and to Canada, for unknown ids', () => {
    expect(cityById('de', 'nowhere').id).toBe('berlin');
    expect(regionById('fr').id).toBe('ca');
  });

  it('places points in their country, or nowhere', () => {
    expect(regionOfPoint(44.65, -63.57)).toBe('ca'); // Halifax
    expect(regionOfPoint(52.52, 13.4)).toBe('de'); // Berlin
    expect(regionOfPoint(48.85, 2.35)).toBeNull(); // Paris
  });

  it('names a city\'s clock', () => {
    expect(timeLabel(cityById('ca', 'halifax'))).toBe('Halifax time');
  });
});
