import { describe, it, expect, afterEach } from 'vitest';
import { setDisplayTimezone, getDisplayTimezone, formatTime, toDatetimeLocalValue, fromDatetimeLocalValue, GERMAN_TIMEZONE } from './transportUtils';

afterEach(() => setDisplayTimezone(GERMAN_TIMEZONE));

describe('display timezone', () => {
  it('shows the same moment in the city that is selected', () => {
    const moment = '2026-12-03T13:00:00Z';
    expect(formatTime(moment)).toBe('14:00'); // Berlin, winter (UTC+1)
    setDisplayTimezone('America/Halifax');
    expect(getDisplayTimezone()).toBe('America/Halifax');
    expect(formatTime(moment)).toBe('09:00'); // Halifax, winter (UTC-4)
    setDisplayTimezone('America/Toronto');
    expect(formatTime(moment)).toBe('08:00'); // Toronto, winter (UTC-5)
  });

  it('reads a picked wall-clock time in the city\'s own offset, summer and winter', () => {
    setDisplayTimezone('America/Halifax');
    expect(fromDatetimeLocalValue('2026-12-03T09:00')).toBe('2026-12-03T13:00:00.000Z'); // AST
    expect(fromDatetimeLocalValue('2026-07-01T09:00')).toBe('2026-07-01T12:00:00.000Z'); // ADT
    setDisplayTimezone('Europe/Berlin');
    expect(fromDatetimeLocalValue('2026-07-01T09:00')).toBe('2026-07-01T07:00:00.000Z'); // CEST
  });

  it('round-trips through the date picker in either city', () => {
    for (const zone of ['America/Halifax', 'America/Toronto', 'Europe/Berlin']) {
      setDisplayTimezone(zone);
      const iso = '2026-10-31T22:15:00.000Z';
      expect(fromDatetimeLocalValue(toDatetimeLocalValue(iso))).toBe(iso);
    }
  });

  it('ignores an empty zone', () => {
    setDisplayTimezone('');
    expect(getDisplayTimezone()).toBe(GERMAN_TIMEZONE);
  });
});
