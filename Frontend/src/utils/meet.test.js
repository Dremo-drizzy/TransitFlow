import { describe, it, expect } from 'vitest';
import { meetingSpots, fairness } from './meet';

const stop = (id, lat, lon, duration) => ({ id, name: id, latitude: lat, longitude: lon, duration, transfers: 0 });

// A lives west, B lives east; "mid" is reached by both in similar time,
// "west" is close to A but far for B.
const stopsA = [stop('west', 44.64, -63.60, 3), stop('mid', 44.64, -63.58, 15), stop('east', 44.64, -63.56, 30)];
const stopsB = [stop('west', 44.64, -63.60, 31), stop('mid', 44.64, -63.58, 14), stop('east', 44.64, -63.56, 2)];

describe('fairness', () => {
  it('labels small gaps fair and large gaps uneven', () => {
    expect(fairness(15, 14).label).toBe('Very fair');
    expect(fairness(10, 20).label).toBe('Fair');
    expect(fairness(3, 31).label).toBe('Uneven');
  });
});

describe('meetingSpots', () => {
  it('puts the spot that is fair for both first', () => {
    const out = meetingSpots(stopsA, stopsB, []);
    expect(out[0].name).toBe('mid');
    expect(out[0].a.minutes).toBe(15);
    expect(out[0].b.minutes).toBe(14);
    expect(out[0].fairness.label).toBe('Very fair');
  });

  it('prefers a fun place near the middle over a plain stop', () => {
    const cafe = { name: 'Cafe', category: 'food', why: 'Coffee.', lat: 44.6405, lon: -63.58 };
    const out = meetingSpots(stopsA, stopsB, [cafe]);
    expect(out[0].name).toBe('Cafe');
    expect(out[0].kind).toBe('place');
    // The stop under the café is the same meeting point, so it isn't listed again.
    expect(out.map((s) => s.name)).not.toContain('mid');
  });

  it('answers nothing when the two can\'t reach a common place', () => {
    expect(meetingSpots([stop('a', 1, 1, 5)], [stop('b', 2, 2, 5)], [])).toEqual([]);
  });

  it('caps the list', () => {
    expect(meetingSpots(stopsA, stopsB, [], { limit: 2 })).toHaveLength(2);
  });
});

describe('meetingSpots — areas', () => {
  it('ranks a named neighbourhood in the middle above the bare stop there', () => {
    const area = { name: 'Midtown', about: 'Cafés.', lat: 44.6402, lon: -63.5802 };
    const out = meetingSpots(stopsA, stopsB, [], { areas: [area] });
    expect(out[0]).toMatchObject({ name: 'Midtown', kind: 'area' });
  });
});
