/* Thao tác với sự kiện kèm thông báo cho người dùng (dùng chung cho Đếm ngược & Lịch) */
import { addEvent, removeEvent, findEvent, setActiveEvent } from '../../data/events.repo.js';
import { t } from '../../i18n/i18n.js';
import { toast } from '../../ui/toast.js';
import { showTab } from '../tabs/tabs.js';
import { timeLabel } from './format.js';

export function createEvent(emoji, name, date, time, end, endDate) {
  const fields = { emoji, name, date };
  if (time) fields.time = time;
  if (time && end) fields.end = end;
  if (endDate && endDate > date && (!time || end)) fields.endDate = endDate;
  const e = addEvent(fields);
  toast(t('added', { name }) + (time ? t('addedAt', { time: timeLabel(e) }) : ''), true);
}
export function deleteEvent(id) {
  const e = findEvent(id);
  if (!e || !confirm(t('confirmDel', { name: e.name }))) return;
  removeEvent(id);
  toast(t('deleted'));
}
// Mở sự kiện trong tab Đếm ngược
export function showInCountdown(id) {
  setActiveEvent(id);
  showTab('count');
  window.scrollTo({ top: 0, behavior: 'smooth' });
}
