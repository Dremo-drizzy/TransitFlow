import { describe, it, expect } from 'vitest';
import { rankNeighbourhoods, commuteColor, destinationStop, nextWeekdayMorning, NO_COMMUTE_COLOR } from './live';

const stop = (id, lat, lon, duration, transfers = 0) => ({ id, name: id, latitude: lat, longitude: lon, duration, transfers });
// Arrive-by answer: minutes from each stop to the destination.
const stops = [stop('campus', 44.6366, -63.5917, 1), stop('north', 44.66, -63.59, 18, 0), stop('far', 44.70, -63.60, 40, 2)];
const hoods = [
  { name: 'North', lat: 44.6605, lon: -63.59 },
  { name: 'Far', lat: 44.7005, lon: -63.60 },
  { name: 'Nowhere', lat: 45.5, lon: -63.0 },
  { name: 'Campus', lat: 44.6368, lon: -63.5915 },
];

describe('rankNeighbourhoods', () => {
  it('ranks by walk + trip, quickest first, and puts unreachable last', () => {
    const { ok, rest } = rankNeighbourhoods(hoods, stops);
    expect(ok.map((r) => r.hood.name)).toEqual(['Campus', 'North', 'Far']);
    expect(ok[1].commute).toBe(19); // 18 min ride + ~1 min walk
    expect(rest.map((r) => r.hood.name)).toEqual(['Nowhere']);
    expect(rest[0].commute).toBeNull();
  });

  it('applies the commute and transfer limits', () => {
    expect(rankNeighbourhoods(hoods, stops, { maxCommute: 30 }).ok.map((r) => r.hood.name)).toEqual(['Campus', 'North']);
    const direct = rankNeighbourhoods(hoods, stops, { maxTransfers: 0 });
    expect(direct.ok.map((r) => r.hood.name)).not.toContain('Far');
    expect(direct.rest.map((r) => r.hood.name)).toContain('Far');
  });
});

describe('helpers', () => {
  it('colours commutes by band', () => {
    expect(commuteColor(15)).not.toBe(commuteColor(45));
    expect(commuteColor(null)).toBe(NO_COMMUTE_COLOR);
  });
  it('finds the destination stop', () => {
    expect(destinationStop(stops).id).toBe('campus');
    expect(destinationStop([])).toBeNull();
  });
});

describe('nextWeekdayMorning', () => {
  it('is today before 9, tomorrow after, and skips the weekend', () => {
    expect(nextWeekdayMorning('2026-12-03', 7)).toBe('2026-12-03T09:00'); // Thursday morning
    expect(nextWeekdayMorning('2026-12-03', 10)).toBe('2026-12-04T09:00'); // Thursday after 9 -> Friday
    expect(nextWeekdayMorning('2026-12-04', 12)).toBe('2026-12-07T09:00'); // Friday afternoon -> Monday
    expect(nextWeekdayMorning('2026-12-05', 8)).toBe('2026-12-07T09:00'); // Saturday -> Monday
  });
});
