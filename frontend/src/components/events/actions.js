/* Event actions with user notifications (shared by Countdown & Calendar) */
import { addEvent, updateEvent, removeEvent, findEvent, setActiveEvent, isFixedEvent } from '../../data/events.repo.js';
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
export function createEvent(name, date, time, end, endDate) {
  const fields = { name };
  Object.entries(eventRangeFields(date, time, end, endDate)).forEach(([k, v]) => {
    if (v != null) fields[k] = v;
  });
  const e = addEvent(fields);
  toast(t('added', { name }) + (time ? t('addedAt', { time: timeLabel(e) }) : ''), true);
}
export function editEvent(id, name, date, time, end, endDate) {
  const e = findEvent(id);
  if (!e || isFixedEvent(e)) return;
  updateEvent(id, { name, ...eventRangeFields(date, time, end, endDate) });
  toast(t('evSaved', { name }), true);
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
