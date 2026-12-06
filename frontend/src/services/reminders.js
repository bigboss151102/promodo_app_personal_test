/* Advance reminders for timed events (while the page is open) */
import { store } from '../core/storage.js';
import { settings } from '../data/settings.repo.js';
import { allEvents } from '../data/events.repo.js';
import { eventTime } from '../lib/event-time.js';
import { t } from '../i18n/i18n.js';
import { evPrefix } from '../components/events/format.js';
import { toast } from '../ui/toast.js';
import { ring } from './audio.js';
import { notify } from './notify.js';

let reminded = store.get('reminded', {});
const remindKey = e => `${e.id}@${e.date}T${e.time}`;
export function checkReminders() {
  const mins = settings.eventRemind;
  if (!mins) return;
  const now = Date.now(),
    events = allEvents();
  events.forEach(e => {
    if (!e.time || reminded[remindKey(e)]) return;
    const diff = eventTime(e) - now;
    if (diff <= 0 || diff > mins * 6e4) return;
    reminded[remindKey(e)] = 1;
    const body = t('remindBody', { time: e.time, n: Math.ceil(diff / 6e4) });
    ring(1);
    toast(`${e.name} · ${body}`, 'bell');
    notify(`${evPrefix(e)}${e.name}`, body);
  });
  const live = new Set(events.filter(e => e.time).map(remindKey));
  Object.keys(reminded).forEach(k => {
    if (!live.has(k)) delete reminded[k];
  });
  store.set('reminded', reminded);
}
