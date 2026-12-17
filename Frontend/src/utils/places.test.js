import { describe, it, expect } from 'vitest';
import { coordId, parseCoordId, isCoordId, placeAt, kindLabel, iconKind, shortWalk } from './places';

describe('coordId / parseCoordId', () => {
  it('round-trips a position at five decimals', () => {
    expect(coordId(44.648661, -63.620553)).toBe('44.64866,-63.62055');
    expect(parseCoordId('44.64866,-63.62055')).toEqual({ lat: 44.64866, lon: -63.62055 });
  });

  it('treats stop ids as stop ids', () => {
    expect(isCoordId('ca-Halifax-Transit_10000')).toBe(false);
    expect(isCoordId('de-VBB_de:11000:900100025')).toBe(false);
    expect(isCoordId('8011160')).toBe(false);
    expect(isCoordId(undefined)).toBe(false);
    expect(isCoordId('95,10')).toBe(false);
  });
});

describe('placeAt', () => {
  it('builds a place shaped like a search result', () => {
    const here = placeAt({ lat: 44.6, lon: -63.6 }, 'My location', 'here');
    expect(here).toMatchObject({
      type: 'location',
      kind: 'here',
      id: '44.60000,-63.60000',
      name: 'My location',
      location: { latitude: 44.6, longitude: -63.6 },
    });
  });
});

describe('kindLabel / iconKind', () => {
  it('names each kind of result', () => {
    expect(kindLabel({ type: 'station' })).toBe('Stop');
    expect(kindLabel({ type: 'location', kind: 'place' })).toBe('Place');
    expect(kindLabel({ type: 'location', kind: 'address' })).toBe('Address');
    expect(kindLabel({ type: 'location', kind: 'here' })).toBe('Your location');
    expect(kindLabel({ type: 'location', kind: 'pin' })).toBe('Point on the map');
    expect(iconKind({ type: 'station' })).toBe('stop');
    expect(iconKind({ type: 'location', kind: 'address' })).toBe('address');
    expect(iconKind({ type: 'location', kind: 'pin' })).toBe('place');
  });
});

describe('shortWalk', () => {
  const mall = placeAt({ lat: 44.64866, lon: -63.62055 }, 'Halifax Shopping Centre');
  const terminal = { type: 'station', id: 'ca-1', name: 'Mumford Terminal', location: { latitude: 44.64832, longitude: -63.62125 } };
  const gardens = placeAt({ lat: 44.6427, lon: -63.5821 }, 'Public Gardens');

  it('gives minutes and metres for two ends a short walk apart', () => {
    expect(shortWalk(mall, terminal)).toEqual({ metres: 67, minutes: 2 });
  });

  it('is null when they are far apart or one has no position', () => {
    expect(shortWalk(mall, gardens)).toBeNull();
    expect(shortWalk(mall, { id: 'ca-1', name: 'Mumford Terminal' })).toBeNull();
  });
});
