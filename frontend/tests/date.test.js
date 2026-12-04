import { describe, it, expect } from 'vitest';
import { ymd, toDate, addDays, toMin, fromMin, dm } from '../src/lib/date.js';
import { evDays, evEnd, isMulti, timeRange, sortEvents, byTime } from '../src/lib/event-time.js';
import { parseYT, fmtDur } from '../src/lib/youtube.js';
import { clampInt } from '../src/lib/number.js';
import { sameId } from '../src/lib/id.js';

describe('date', () => {
  it('ymd ⇄ toDate', () => {
    expect(ymd(new Date(2026, 0, 5))).toBe('2026-01-05');
    expect(ymd(toDate('2026-12-31'))).toBe('2026-12-31');
    expect(ymd(addDays(toDate('2026-12-31'), 1))).toBe('2027-01-01');
    expect(dm('2026-03-07')).toBe('07/03');
  });
  it('minutes ⇄ HH:MM', () => {
    expect(toMin('09:30')).toBe(570);
    expect(fromMin(570)).toBe('09:30');
  });
});

describe('event-time', () => {
  it('a timed event with no end time counts as 1 hour', () => {
    expect(evEnd({ time: '09:00' })).toBe(600);
    expect(timeRange({ time: '09:00' })).toBe('09:00–10:00');
    expect(timeRange({ time: '09:00', end: '10:30' })).toBe('09:00–10:30');
  });
  it('multi-day events', () => {
    const e = { date: '2026-12-30', endDate: '2027-01-02' };
    expect(isMulti(e)).toBe(true);
    expect(evDays(e)).toEqual(['2026-12-30', '2026-12-31', '2027-01-01', '2027-01-02']);
    expect(evDays({ date: '2026-12-30' })).toEqual(['2026-12-30']);
  });
  it('sort: upcoming first, past last', () => {
    const list = [
      { name: 'past', date: '2000-01-01' },
      { name: 'later', date: '2999-01-02' },
      { name: 'soon', date: '2999-01-01' },
    ];
    expect(sortEvents(list).map(e => e.name)).toEqual(['soon', 'later', 'past']);
    expect([{ time: '10:00' }, {}, { time: '08:00' }].sort(byTime).map(e => e.time)).toEqual([undefined, '08:00', '10:00']);
  });
});

describe('youtube', () => {
  it('parses the supported link formats', () => {
    expect(parseYT('https://www.youtube.com/watch?v=dQw4w9WgXcQ')).toEqual({ videoId: 'dQw4w9WgXcQ' });
    expect(parseYT('https://youtu.be/dQw4w9WgXcQ?t=10')).toEqual({ videoId: 'dQw4w9WgXcQ' });
    expect(parseYT('https://www.youtube.com/shorts/dQw4w9WgXcQ')).toEqual({ videoId: 'dQw4w9WgXcQ' });
    expect(parseYT('https://www.youtube.com/playlist?list=PL123')).toEqual({ list: 'PL123' });
    expect(parseYT('not a link')).toBeNull();
    expect(parseYT('')).toBeNull();
  });
  it('fmtDur', () => {
    expect(fmtDur(65)).toBe('1:05');
    expect(fmtDur(3725)).toBe('1:02:05');
  });
});

describe('misc', () => {
  it('clampInt', () => {
    expect(clampInt('7', 1, 5, 3)).toBe(5);
    expect(clampInt('abc', 1, 5, 3)).toBe(3);
  });
  it('sameId compares old numeric IDs with string IDs', () => {
    expect(sameId(12, '12')).toBe(true);
    expect(sameId(null, 'null')).toBe(false);
  });
});
