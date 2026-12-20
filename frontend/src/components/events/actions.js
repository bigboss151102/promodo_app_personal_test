/* Event & Deadline actions with user notifications (shared by Countdown, Calendar & Pomodoro) */
import { addEvent, updateEvent, toggleEventDone, removeEvent, findEvent, setActiveEvent, isFixedEvent } from '../../data/events.repo.js';
import { findOrCreateTaskForEvent } from '../../data/tasks.repo.js';
import { ymd } from '../../lib/date.js';
import { buildIcsContent } from '../../lib/ics.js';
import { t } from '../../i18n/i18n.js';
import { toast } from '../../ui/toast.js';
import { showTab } from '../tabs/tabs.js';
import { timeLabel } from './format.js';

function eventRangeFields(date, time, end, endDate) {
  return {
    date,
    time: time || null,
    end: time && end ? end : null,
    endDate: endDate && endDate > date && (!time || end) ? endDate : null,
  };
}

function extraFields(extra = {}) {
  const kind = extra.kind === 'event' ? 'event' : 'deadline';
  const out = { kind };
  if (kind === 'deadline') {
    out.priority = ['low', 'medium', 'high'].includes(extra.priority) ? extra.priority : 'medium';
    out.reminders = Array.isArray(extra.reminders) && extra.reminders.length ? extra.reminders : null;
  } else {
    out.priority = null;
    out.done = null;
    out.completedAt = null;
    out.reminders = null;
  }
  const tag = String(extra.tag || '').trim();
  const note = String(extra.note || '').trim();
  out.tag = tag || null;
  out.note = note || null;
  return out;
}

export function createEvent(name, date, time, end, endDate, extra = {}) {
  const fields = { name };
  Object.entries({ ...eventRangeFields(date, time, end, endDate), ...extraFields(extra) }).forEach(([k, v]) => {
    if (v != null) fields[k] = v;
  });
  const e = addEvent(fields);
  toast(t('added', { name }) + (time ? t('addedAt', { time: timeLabel(e) }) : ''), true);
  return e;
}

export function editEvent(id, name, date, time, end, endDate, extra = {}) {
  const e = findEvent(id);
  if (!e || isFixedEvent(e)) return;
  updateEvent(id, { name, ...eventRangeFields(date, time, end, endDate), ...extraFields(extra) });
  toast(t('evSaved', { name }), true);
}

export function toggleDoneAction(id, forceDone) {
  const e = findEvent(id);
  if (!e) return;
  const done = toggleEventDone(id, forceDone);
  if (done === null) return;
  toast(t(done ? 'dlDoneToast' : 'dlReopenToast', { name: e.name }), done ? true : undefined);
}

export function deleteEvent(id) {
  const e = findEvent(id);
  if (!e || !confirm(t('confirmDel', { name: e.name }))) return;
  removeEvent(id);
  toast(t('deleted'));
}

// Open an event in the Countdown tab
export function showInCountdown(id) {
  setActiveEvent(id);
  showTab('count');
  window.scrollTo({ top: 0, behavior: 'smooth' });
}

// 1-click "Focus now": link/select a Pomodoro task for this deadline and jump to Pomodoro tab
export function focusDeadline(id) {
  const e = findEvent(id);
  if (!e) return;
  findOrCreateTaskForEvent(e, 2);
  showTab('pomo');
  window.scrollTo({ top: 0, behavior: 'smooth' });
  toast(t('dlFocusToast', { name: e.name }), true);
}

// Download RFC 5545 .ics file for 1 or many events/deadlines
export function exportEventsIcs(list, baseName = '') {
  const items = (Array.isArray(list) ? list : [list]).filter(Boolean);
  if (!items.length) return toast(t('dlExportIcsEmpty'), 'warn');
  const ics = buildIcsContent(items);
  const blob = new Blob([ics], { type: 'text/calendar;charset=utf-8' });
  const slug = baseName
    ? baseName
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-|-$/g, '')
        .slice(0, 40)
    : `deadlines-${ymd(new Date())}`;
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = `${slug || 'timer-traker'}.ics`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  toast(t('dlExportIcsDone', { n: items.length }), true);
}
