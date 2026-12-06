/* Event date/time display (shared by Countdown & Calendar) */
import { toDate, daysLeft, dm } from '../../lib/date.js';
import { eventTime, isMulti, timeRange, evDays } from '../../lib/event-time.js';
import { t, locale, fmtDate } from '../../i18n/i18n.js';

const isIconName = v => /^[a-z0-9-]+$/.test(v || '');
export const evPrefix = () => '';
export const evIcon = e => `<i class="bi bi-${isIconName(e?.emoji) ? e.emoji : 'calendar-event'} ic" aria-hidden="true"></i>`;
export const holIcon = h => `<i class="bi bi-${isIconName(h?.[0]) ? h[0] : 'calendar-event'} ic" aria-hidden="true"></i>`;

// "09:00–10:00" · "All day" · "09:00 · until 04/12 17:00" (multi-day)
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

// Event date/time split into parts [icon, content]: date (or date range), time, number of days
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

// Status label: [text, class] — "3 days left" · "Today!" · "2h 5m left" · "1 day ago"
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
