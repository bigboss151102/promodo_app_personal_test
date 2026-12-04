import { describe, it, expect } from 'vitest';
import { toLunar, canChi } from '../src/lib/lunar.js';

const lunar = (y, m, d) => toLunar(new Date(y, m - 1, d));

describe('toLunar', () => {
  it('Lunar New Year across several years', () => {
    expect(lunar(2024, 2, 10)).toEqual({ day: 1, month: 1, year: 2024, leap: false });
    expect(lunar(2025, 1, 29)).toEqual({ day: 1, month: 1, year: 2025, leap: false });
    expect(lunar(2026, 2, 17)).toEqual({ day: 1, month: 1, year: 2026, leap: false });
    expect(lunar(2027, 2, 6)).toEqual({ day: 1, month: 1, year: 2027, leap: false });
  });
  it('the last days of the lunar year belong to the previous year', () => {
    expect(lunar(2026, 2, 16)).toEqual({ day: 29, month: 12, year: 2025, leap: false });
  });
  it('leap month (2023 has a leap 2nd month)', () => {
    expect(lunar(2023, 3, 22)).toEqual({ day: 1, month: 2, year: 2023, leap: true });
    expect(lunar(2023, 4, 19)).toMatchObject({ month: 2, leap: true });
  });
});

describe('canChi', () => {
  it('year name', () => {
    expect(canChi(2024)).toBe('Giáp Thìn');
    expect(canChi(2025)).toBe('Ất Tỵ');
    expect(canChi(2026)).toBe('Bính Ngọ');
  });
});
