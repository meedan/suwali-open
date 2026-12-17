import { afterEach, describe, expect, it, vi } from 'vitest';

import { formatElapsedTime, isOlderThanHours, toDateInputValue } from './dates';

describe('isOlderThanHours', () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it('returns true when the date is older than the given number of hours', () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-01-01T12:00:00Z'));

    const date = new Date('2026-01-01T09:59:59Z');

    expect(isOlderThanHours(date, 2)).toBe(true);
  });

  it('returns false when the date is exactly the given number of hours old', () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-01-01T12:00:00Z'));

    const date = new Date('2026-01-01T10:00:00Z');

    expect(isOlderThanHours(date, 2)).toBe(false);
  });

  it('returns false when the date is newer than the given number of hours', () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-01-01T12:00:00Z'));

    const date = new Date('2026-01-01T10:30:00Z');

    expect(isOlderThanHours(date, 2)).toBe(false);
  });
});

describe('formatElapsedTime', () => {
  it('formats elapsed time correctly for hours, minutes, and seconds', () => {
    const locale = 'en';
    const seconds = 3661; // 1 hour, 1 minute, and 1 second
    const result = formatElapsedTime(locale, seconds);
    expect(result).toBe('1 hr, 1 min, 1 sec');
  });

  it('formats elapsed time correctly localized for hours, minutes, and seconds', () => {
    const locale = 'pt';
    const seconds = 72; // 1 minute, and 12 seconds
    const result = formatElapsedTime(locale, seconds);
    expect(result).toBe('1 min e 12 s');
  });
});

describe('toDateInputValue', () => {
  it('extracts the UTC date from a midnight UTC datetime string', () => {
    expect(toDateInputValue('2026-04-22T00:00:00.000Z')).toBe('2026-04-22');
  });

  it('does not shift the date for timezones behind UTC', () => {
    // Midnight UTC is e.g. 8pm the day before in UTC-4 — must still return the UTC date
    expect(toDateInputValue('2026-04-22T00:00:00Z')).toBe('2026-04-22');
  });

  it('pads single-digit months and days', () => {
    expect(toDateInputValue('2026-01-05T00:00:00Z')).toBe('2026-01-05');
  });
});
