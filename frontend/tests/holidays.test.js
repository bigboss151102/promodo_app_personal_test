import { describe, it, expect } from 'vitest';
import { holidaysOn, isDayOff, withoutDuplicates } from '../src/lib/holidays.js';

const names = s => holidaysOn(s).map(h => h[1]);

describe('holidaysOn', () => {
  it('solar calendar holidays', () => {
    expect(names('2026-09-02')).toEqual(['Quốc khánh']);
    expect(names('2026-10-20')).toEqual(['Phụ nữ Việt Nam']);
  });
  it('lunar holidays are computed correctly for each year', () => {
    expect(names('2026-02-17')).toEqual(['Tết Nguyên Đán']);
    expect(names('2026-04-26')).toEqual(['Giỗ Tổ Hùng Vương']);
    expect(names('2026-09-25')).toEqual(['Tết Trung thu']);
  });
  it("Lunar New Year's Eve is the last day of the 12th lunar month (29th or 30th)", () => {
    expect(names('2026-02-16')).toEqual(['Giao thừa']);
    expect(names('2027-02-05')).toEqual(['Giao thừa']);
  });
  it('Vietnam Culture Day (24/11) only applies from 2026', () => {
    expect(isDayOff('2026-11-24')).toBe(true);
    expect(isDayOff('2025-11-24')).toBe(false);
  });
  it('ordinary days have no holidays', () => {
    expect(holidaysOn('2026-12-03')).toEqual([]);
    expect(isDayOff('2026-10-20')).toBe(false); // a holiday, but not a day off
  });
});

describe('withoutDuplicates', () => {
  it('drops holidays whose name matches an event (including alternative names)', () => {
    expect(withoutDuplicates(holidaysOn('2027-01-01'), [{ name: 'Năm mới' }])).toEqual([]);
    expect(withoutDuplicates(holidaysOn('2026-12-25'), [{ name: ' giáng sinh ' }])).toEqual([]);
    expect(withoutDuplicates(holidaysOn('2026-12-25'), [{ name: 'Tiệc' }])).toHaveLength(1);
  });
});
