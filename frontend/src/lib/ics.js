/* Pure RFC 5545 iCalendar (.ics) exporter for Deadlines and Events */
import { pad, toDate, addDays, ymd } from './date.js';
import { evEnd } from './event-time.js';
import { getPriority, isDeadline } from './deadline.js';

export function escapeIcsText(str) {
  return String(str || '')
    .replace(/\\/g, '\\\\')
    .replace(/\r\n|\r|\n/g, '\\n')
    .replace(/;/g, '\\;')
    .replace(/,/g, '\\,');
}

export function formatIcsDate(dateStr) {
  return String(dateStr || '').replace(/-/g, '');
}

export function formatIcsLocalDateTime(dateStr, hhmmStr) {
  const [h, m] = String(hhmmStr || '00:00')
    .split(':')
    .map(Number);
  return `${formatIcsDate(dateStr)}T${pad(h || 0)}${pad(m || 0)}00`;
}

export function formatIcsUtc(date = new Date()) {
  return (
    `${date.getUTCFullYear()}${pad(date.getUTCMonth() + 1)}${pad(date.getUTCDate())}` +
    `T${pad(date.getUTCHours())}${pad(date.getUTCMinutes())}${pad(date.getUTCSeconds())}Z`
  );
}

function icsPriority(e) {
  const p = getPriority(e);
  if (p === 'high') return 1;
  if (p === 'low') return 9;
  return 5;
}

function formatTrigger(mins) {
  const m = Math.max(1, Math.round(Number(mins) || 0));
  if (m % 1440 === 0) return `-P${m / 1440}D`;
  if (m % 60 === 0) return `-PT${m / 60}H`;
  return `-PT${m}M`;
}

export function buildIcsContent(events, now = new Date()) {
  const stamp = formatIcsUtc(now);
  const lines = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Timer Traker//Deadline Pro//EN', 'CALSCALE:GREGORIAN', 'METHOD:PUBLISH'];

  for (const e of events || []) {
    if (!e?.date || !e?.name) continue;
    lines.push('BEGIN:VEVENT');
    lines.push(`UID:timer-traker-${String(e.id)}@local`);
    lines.push(`DTSTAMP:${stamp}`);
    lines.push(`SUMMARY:${escapeIcsText(e.name)}`);

    if (!e.time) {
      const endPlusOne = ymd(addDays(toDate(e.endDate || e.date), 1));
      lines.push(`DTSTART;VALUE=DATE:${formatIcsDate(e.date)}`);
      lines.push(`DTEND;VALUE=DATE:${formatIcsDate(endPlusOne)}`);
    } else {
      lines.push(`DTSTART:${formatIcsLocalDateTime(e.date, e.time)}`);
      const endDate = e.endDate || e.date;
      if (e.end) {
        lines.push(`DTEND:${formatIcsLocalDateTime(endDate, e.end)}`);
      } else {
        const endMin = Math.min(evEnd(e), 1439);
        const endHHMM = `${pad(Math.floor(endMin / 60))}:${pad(endMin % 60)}`;
        lines.push(`DTEND:${formatIcsLocalDateTime(endDate, endHHMM)}`);
      }
    }

    if (isDeadline(e)) {
      lines.push(`PRIORITY:${icsPriority(e)}`);
      lines.push(`STATUS:${e.done ? 'COMPLETED' : 'CONFIRMED'}`);
    } else {
      lines.push('STATUS:CONFIRMED');
    }

    if (e.tag) lines.push(`CATEGORIES:${escapeIcsText(e.tag)}`);
    if (e.note) lines.push(`DESCRIPTION:${escapeIcsText(e.note)}`);

    const reminders = Array.isArray(e.reminders) ? e.reminders : [];
    for (const mins of reminders) {
      if (!(mins > 0)) continue;
      lines.push('BEGIN:VALARM');
      lines.push('ACTION:DISPLAY');
      lines.push(`DESCRIPTION:${escapeIcsText(e.name)}`);
      lines.push(`TRIGGER:${formatTrigger(mins)}`);
      lines.push('END:VALARM');
    }

    lines.push('END:VEVENT');
  }

  lines.push('END:VCALENDAR');
  return lines.join('\r\n') + '\r\n';
}
