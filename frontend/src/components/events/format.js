/* Hiển thị ngày giờ của sự kiện (dùng chung cho Đếm ngược & Lịch) */
import { toDate, daysLeft, dm } from '../../lib/date.js';
import { eventTime, isMulti, timeRange, evDays } from '../../lib/event-time.js';
import { t, locale, fmtDate } from '../../i18n/i18n.js';

// "09:00–10:00" · "Cả ngày" · "09:00 · đến 04/12 17:00" (nhiều ngày)
export const timeLabel = e =>
  !e.time
    ? isMulti(e)
      ? `${t('allDay')} · ${t('until', { d: dm(e.endDate) })}`
      : t('allDay')
    : isMulti(e)
      ? `${e.time} · ${t('until', { d: `${dm(e.endDate)} ${e.end}` })}`
      : e.end
        ? timeRange(e)
        : e.time;

// Ngày giờ của sự kiện thành từng phần [icon, nội dung]: ngày (hoặc khoảng ngày), giờ, số ngày
const shortDay = (d, year) => d.toLocaleDateString(locale(), { weekday: 'short', day: '2-digit', month: '2-digit', ...(year && { year: 'numeric' }) });
const TO = '<span class="to">–</span>';
export function whenParts(e) {
  const s = toDate(e.date);
  if (!isMulti(e)) return [['calendar-event', fmtDate(s)], ...(e.time ? [['clock', e.end ? timeRange(e).replace('–', TO) : e.time]] : [])];
  const en = toDate(e.endDate),
    at = h => (e.time ? ` · ${h}` : '');
  return [
    ['calendar-range', `${shortDay(s, s.getFullYear() !== en.getFullYear())}${at(e.time)}${TO}${shortDay(en, true)}${at(e.end)}`],
    ['hourglass-split', t('spanDays', { n: evDays(e).length })],
  ];
}
export const partHTML = ([ic, h], cls = '') => `<span${cls && ` class="${cls}"`}><i class="bi bi-${ic} ic" aria-hidden="true"></i>${h}</span>`;

// Nhãn trạng thái: [chữ, class] — "Còn 3 ngày" · "Hôm nay!" · "Còn 2 giờ 5 phút" · "Đã qua 1 ngày"
export function status(e) {
  const d = daysLeft(e.date);
  if (d > 0) return [t('daysLeft', { n: d }), ''];
  if (d < 0) return [t('daysAgo', { n: -d }), 'past'];
  if (!e.time) return [t('todayParty'), 'is-today'];
  const mins = Math.ceil((eventTime(e) - new Date()) / 6e4);
  if (mins <= 0) return [t('happenedToday'), 'past'];
  const h = Math.floor(mins / 60),
    m = mins % 60;
  return [t('hm', { x: `${h ? h + t('hUnit') + ' ' : ''}${m ? m + t('mUnit') : ''}`.trim() }), 'is-today'];
}
