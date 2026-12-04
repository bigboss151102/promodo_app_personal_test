/* Tính toán thời gian của sự kiện (không phụ thuộc giao diện).
   Sự kiện: { id, emoji, name, date: 'YYYY-MM-DD', time?: 'HH:MM', end?: 'HH:MM', endDate?: 'YYYY-MM-DD' } */
import { toDate, ymd, daysLeft, toMin, fromMin } from './date.js';

// Thời điểm diễn ra: ngày + giờ (nếu có), không có giờ thì tính là cả ngày (00:00)
export const eventTime = e => {
  const d = toDate(e.date);
  if (e.time) {
    const [h, m] = e.time.split(':').map(Number);
    d.setHours(h, m);
  }
  return d;
};
export const isPast = e => (e.time ? eventTime(e) <= new Date() : daysLeft(e.date) < 0);
// Sắp xếp: sắp tới trước (gần nhất lên đầu), đã qua xuống cuối (mới qua lên trước)
export const sortEvents = list =>
  [...list].sort((a, b) => {
    const pa = isPast(a),
      pb = isPast(b);
    if (pa !== pb) return pa ? 1 : -1;
    return pa ? eventTime(b) - eventTime(a) : eventTime(a) - eventTime(b);
  });
// Trong cùng một ngày: sắp theo giờ
export const byTime = (a, b) => (a.time || '').localeCompare(b.time || '');
// Sự kiện có giờ mà chưa có giờ kết thúc thì tính 1 tiếng
export const evStart = e => toMin(e.time);
export const evEnd = e => {
  const st = evStart(e),
    en = e.end ? toMin(e.end) : 0;
  return en > st ? en : Math.min(st + 60, 1440);
};
export const timeRange = e => `${e.time}–${fromMin(evEnd(e))}`;
// Sự kiện nhiều ngày: có endDate sau ngày bắt đầu (loại có giờ thì luôn có cả giờ kết thúc)
export const isMulti = e => !!(e.endDate && e.endDate > e.date);
export const evEndDT = e => {
  const d = toDate(e.endDate || e.date);
  d.setHours(0, e.end ? toMin(e.end) : evStart(e) + 60);
  return d;
};
// Các ngày mà sự kiện chiếm (tối đa 1 năm)
export const evDays = e => {
  if (!isMulti(e)) return [e.date];
  const out = [],
    end = toDate(e.endDate);
  for (let d = toDate(e.date); d <= end && out.length < 366; d.setDate(d.getDate() + 1)) out.push(ymd(d));
  return out;
};
