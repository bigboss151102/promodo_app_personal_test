/* Advance reminders for Deadlines & timed Events (supports per-item multi-offset reminders and all-day deadlines) */
import { store } from '../core/storage.js';
import { settings } from '../data/settings.repo.js';
import { allEvents } from '../data/events.repo.js';
import { isDeadline, reminderWindowMs } from '../lib/deadline.js';
import { t } from '../i18n/i18n.js';
import { evPrefix } from '../components/events/format.js';
import { toast } from '../ui/toast.js';
import { ring } from './audio.js';
import { notify } from './notify.js';

let reminded = store.get('reminded', {});

function formatRemindBody(e, diffMs) {
  const minsLeft = Math.max(1, Math.ceil(diffMs / 6e4));
  if (minsLeft >= 1440) return t('dlRemindInDays', { n: Math.round(minsLeft / 1440) });
  if (minsLeft >= 120) return t('dlRemindInHours', { n: Math.round(minsLeft / 60) });
  if (e.time) return t('remindBody', { time: e.time, n: minsLeft });
  return t('dlRemindInMins', { n: minsLeft });
}

export function checkReminders() {
  const now = new Date();
  const events = allEvents();
  const liveKeys = new Set();
  let dirty = false;

  events.forEach(e => {
    if (isDeadline(e) && e.done) return;
    const offsets = Array.isArray(e.reminders) && e.reminders.length ? e.reminders : settings.eventRemind > 0 ? [settings.eventRemind] : [];
    if (!offsets.length) return;

    offsets.forEach(offsetMin => {
      const key = `${e.id}@${e.date}T${e.time || 'allday'}@${offsetMin}`;
      liveKeys.add(key);
      if (reminded[key]) return;
      const win = reminderWindowMs(e, offsetMin, now);
      if (!win) return;
      reminded[key] = 1;
      dirty = true;
      const body = formatRemindBody(e, win.diffMs);
      ring(1);
      toast(`${e.name} - ${body}`, 'bell');
      notify(`${evPrefix(e)}${e.name}`, body);
    });
  });

  Object.keys(reminded).forEach(k => {
    if (!liveKeys.has(k)) {
      delete reminded[k];
      dirty = true;
    }
  });
  if (dirty) store.set('reminded', reminded);
}
