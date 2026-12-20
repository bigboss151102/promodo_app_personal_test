/* Event & Deadline date/time display, urgency badges, priority & tag formatting (shared by Countdown & Calendar) */
import { toDate, daysLeft, dm } from '../../lib/date.js';
import { eventTime, isMulti, timeRange, evDays } from '../../lib/event-time.js';
import { isDeadline, getPriority, getUrgency, deadlineTargetTime } from '../../lib/deadline.js';
import { t, locale, fmtDate } from '../../i18n/i18n.js';

const isIconName = v => /^[a-z0-9-]+$/.test(v || '');
export const evPrefix = () => '';
export const evIcon = e => {
  if (isIconName(e?.emoji)) return `<i class="bi bi-${e.emoji} ic" aria-hidden="true"></i>`;
  return `<i class="bi bi-${isDeadline(e) ? 'flag' : 'calendar-event'} ic" aria-hidden="true"></i>`;
};
export const holIcon = h => `<i class="bi bi-${isIconName(h?.[0]) ? h[0] : 'calendar-event'} ic" aria-hidden="true"></i>`;

const TAG_KEY_MAP = {
  study: 'dlTagStudy',
  work: 'dlTagWork',
  exam: 'dlTagExam',
  personal: 'dlTagPersonal',
};

export function tagLabel(tag) {
  if (!tag) return '';
  const key = TAG_KEY_MAP[String(tag).toLowerCase()];
  return key ? t(key) : String(tag);
}

export function priorityLabel(e) {
  const p = getPriority(e);
  if (p === 'high') return t('dlPrioHigh');
  if (p === 'low') return t('dlPrioLow');
  return t('dlPrioMedium');
}

export function calColorClass(e, now = new Date()) {
  if (!isDeadline(e)) return 'p0';
  if (e.done) return 'p2';
  const u = getUrgency(e, now);
  if (u === 'overdue' || getPriority(e) === 'high') return 'p1';
  if (getPriority(e) === 'low') return 'p4';
  return 'p3';
}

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

function fmtHM(mins) {
  const h = Math.floor(mins / 60),
    m = mins % 60;
  return `${h ? h + t('hUnit') + ' ' : ''}${m ? m + t('mUnit') : ''}`.trim() || `1${t('mUnit')}`;
}

// Status label: [text, class]
export function status(e, now = new Date()) {
  if (isDeadline(e)) {
    if (e.done) return [t('dlCompleted'), 'is-done'];
    const target = deadlineTargetTime(e);
    const diffMs = target.getTime() - now.getTime();
    if (diffMs <= 0) {
      const overMins = Math.max(1, Math.ceil(-diffMs / 6e4));
      const overDays = Math.floor(overMins / 1440);
      if (overDays >= 1) return [t('dlOverdueDays', { n: overDays }), 'is-overdue'];
      return [t('dlOverdueHours', { x: fmtHM(overMins) }), 'is-overdue'];
    }
    const leftMins = Math.ceil(diffMs / 6e4);
    if (leftMins < 1440) return [t('hm', { x: fmtHM(leftMins) }), 'is-critical'];
    const leftDays = Math.ceil(leftMins / 1440);
    if (leftDays <= 3) return [t('daysLeft', { n: leftDays }), 'is-soon'];
    return [t('daysLeft', { n: leftDays }), ''];
  }

  const d = daysLeft(e.date);
  if (d > 0) return [t('daysLeft', { n: d }), ''];
  if (d < 0) return [t('daysAgo', { n: -d }), 'past'];
  if (!e.time) return [t('todayParty'), 'is-today'];
  const mins = Math.ceil((eventTime(e) - now) / 6e4);
  if (mins <= 0) return [t('happenedToday'), 'past'];
  return [t('hm', { x: fmtHM(mins) }), 'is-today'];
}
