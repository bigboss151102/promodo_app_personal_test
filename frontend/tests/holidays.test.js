import { describe, it, expect } from 'vitest';
import { holidaysOn, isDayOff, withoutDuplicates } from '../src/lib/holidays.js';

const names = s => holidaysOn(s).map(h => h[1]);

describe('holidaysOn', () => {
  it('ngày lễ dương lịch', () => {
    expect(names('2026-09-02')).toEqual(['Quốc khánh']);
    expect(names('2026-10-20')).toEqual(['Phụ nữ Việt Nam']);
  });
  it('ngày lễ âm lịch tính đúng theo từng năm', () => {
    expect(names('2026-02-17')).toEqual(['Tết Nguyên Đán']);
    expect(names('2026-04-26')).toEqual(['Giỗ Tổ Hùng Vương']);
    expect(names('2026-09-25')).toEqual(['Tết Trung thu']);
  });
  it('Giao thừa là ngày cuối tháng Chạp (29 hoặc 30)', () => {
    expect(names('2026-02-16')).toEqual(['Giao thừa']);
    expect(names('2027-02-05')).toEqual(['Giao thừa']);
  });
  it('Ngày Văn hóa Việt Nam 24/11 chỉ áp dụng từ 2026', () => {
    expect(isDayOff('2026-11-24')).toBe(true);
    expect(isDayOff('2025-11-24')).toBe(false);
  });
  it('ngày thường không có lễ', () => {
    expect(holidaysOn('2026-12-03')).toEqual([]);
    expect(isDayOff('2026-10-20')).toBe(false); // ngày lễ nhưng không được nghỉ
  });
});

describe('withoutDuplicates', () => {
  it('bỏ ngày lễ trùng tên với sự kiện (kể cả tên khác)', () => {
    expect(withoutDuplicates(holidaysOn('2027-01-01'), [{ name: 'Năm mới' }])).toEqual([]);
    expect(withoutDuplicates(holidaysOn('2026-12-25'), [{ name: ' giáng sinh ' }])).toEqual([]);
    expect(withoutDuplicates(holidaysOn('2026-12-25'), [{ name: 'Tiệc' }])).toHaveLength(1);
  });
});
