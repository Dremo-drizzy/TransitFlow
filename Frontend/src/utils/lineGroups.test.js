import { describe, it, expect } from 'vitest';
import { groupByLine, sectionsByMode } from './lineGroups';

const at = (m) => new Date(Date.UTC(2026, 11, 2, 12, m)).toISOString();
const dep = (name, product, direction, m, extra = {}) => ({
  tripId: `${name}-${m}`,
  line: { name, product },
  direction,
  plannedWhen: at(m),
  when: at(m),
  ...extra,
});

const board = [
  dep('M41', 'bus', 'Sonnenallee', 5),
  dep('S7', 'suburban', 'Ahrensfelde', 2),
  dep('M41', 'bus', 'Sonnenallee', 15),
  dep('S7', 'suburban', 'Potsdam Hbf', 3),
  dep('M41', 'bus', 'Sonnenallee', 25),
  dep('M41', 'bus', 'Sonnenallee', 35),
  dep('100', 'bus', 'Zoo', 1),
  // Planned first, but 20 min late: it belongs after the 15-minute bus.
  dep('M41', 'bus', 'Sonnenallee', 4, { when: at(24) }),
];

describe('groupByLine', () => {
  const groups = groupByLine(board);

  it('makes one group per line and direction', () => {
    expect(groups.map((g) => `${g.name} → ${g.direction}`)).toEqual([
      'S7 → Ahrensfelde',
      'S7 → Potsdam Hbf',
      '100 → Zoo',
      'M41 → Sonnenallee',
    ]);
  });

  it('keeps each line\'s next three departures, in the order of the time they show', () => {
    const m41 = groups.find((g) => g.name === 'M41');
    expect(m41.departures.map((d) => d.tripId)).toEqual(['M41-5', 'M41-15', 'M41-4']);
  });

  it('puts rail before road and sorts line names naturally', () => {
    const names = groupByLine([dep('M100', 'bus', 'x', 1), dep('M41', 'bus', 'y', 2)]).map((g) => g.name);
    expect(names).toEqual(['M41', 'M100']);
  });
});

describe('sectionsByMode', () => {
  it('gathers groups under one heading per mode', () => {
    const sections = sectionsByMode(groupByLine(board));
    expect(sections.map((s) => [s.title, s.groups.length])).toEqual([['S-Bahn', 2], ['Bus', 2]]);
  });
});
