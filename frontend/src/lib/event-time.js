/* Event time calculations (UI-independent).
   Event:{ id, emoji, name, date: 'YYYY-MM-DD', time?: 'HH:MM', end?: 'HH:MM', endDate?: 'YYYY-MM-DD' } */
import { toDate, ymd, daysLeft, toMin, fromMin } from './date.js';

// When the event happens: date + time (if any); without a time it counts as all-day (00:00)
export const eventTime = e => {
  const d = toDate(e.date);
  if (e.time) {
    const [h, m] = e.time.split(':').map(Number);
    d.setHours(h, m);
  }
  return d;
};
export const isPast = e => (e.time ? eventTime(e) <= new Date() : daysLeft(e.date) < 0);
// Sort: upcoming first (soonest on top), past ones last (most recent first)
export const sortEvents = list =>
  [...list].sort((a, b) => {
    const pa = isPast(a),
      pb = isPast(b);
    if (pa !== pb) return pa ? 1 : -1;
    return pa ? eventTime(b) - eventTime(a) : eventTime(a) - eventTime(b);
  });
// Within the same day: sort by time
export const byTime = (a, b) => (a.time || '').localeCompare(b.time || '');
// A timed event with no end time counts as 1 hour
export const evStart = e => toMin(e.time);
export const evEnd = e => {
  const st = evStart(e),
    en = e.end ? toMin(e.end) : 0;
  return en > st ? en : Math.min(st + 60, 1440);
};
export const timeRange = e => `${e.time}–${fromMin(evEnd(e))}`;
// Multi-day event: endDate is after the start date (timed ones always have an end time too)
export const isMulti = e => !!(e.endDate && e.endDate > e.date);
export const evEndDT = e => {
  const d = toDate(e.endDate || e.date);
  d.setHours(0, e.end ? toMin(e.end) : evStart(e) + 60);
  return d;
};
// Days the event spans (up to 1 year)
export const evDays = e => {
  if (!isMulti(e)) return [e.date];
  const out = [],
    end = toDate(e.endDate);
  for (let d = toDate(e.date); d <= end && out.length < 366; d.setDate(d.getDate() + 1)) out.push(ymd(d));
  return out;
};
