import { describe, it, expect } from 'vitest';
import { countdownParts, shortCountdown } from './time';

const now = new Date('2026-12-02T12:00:00Z');
const at = (mins) => new Date(now.getTime() + mins * 60_000).toISOString();

describe('countdownParts', () => {
  it.each([
    [0, 'now', 'now'],
    [4, 'in 4 min', 'soon'],
    [25, 'in 25 min', 'later'],
    [60, 'in 1 h', 'later'],
    [95, 'in 1 h 35 min', 'later'],
    [-3, 'left 3 min ago', 'past'],
  ])('%i minutes away reads "%s"', (mins, text, tone) => {
    expect(countdownParts(at(mins), now)).toMatchObject({ text, tone });
  });

  it('answers null for a missing or invalid time', () => {
    expect(countdownParts(undefined, now)).toBeNull();
    expect(countdownParts('not a date', now)).toBeNull();
  });
});

describe('shortCountdown', () => {
  it('is compact for dense rows', () => {
    expect(shortCountdown(at(-1), now)).toBe('now');
    expect(shortCountdown(at(7), now)).toBe('7 min');
    expect(shortCountdown(at(130), now)).toBe('2 h');
  });
});
