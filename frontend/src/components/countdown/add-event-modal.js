/* Add / Edit event popup (shared by Countdown and Calendar) */
import html from './add-event-modal.html?raw';
import { $, mount } from '../../core/dom.js';
import { findEvent, isFixedEvent } from '../../data/events.repo.js';
import { fromMin } from '../../lib/date.js';
import { t } from '../../i18n/i18n.js';
import { clearErrors, fieldError, validate } from '../../ui/form.js';
import { picker } from '../../ui/picker.js';
import { closableModal } from '../../ui/modal.js';
import { createEvent, editEvent } from '../events/actions.js';

let editingId = null;

/* opts when opened from Calendar: { date, min } = the clicked time slot · { date, allDay: true } = all day */
export function openAdd(opts = {}) {
  const f = $('#addForm'),
    { date, min, allDay = false } = opts;
  f.reset();
  clearErrors(f);
  editingId = null;
  $('#addTitle').textContent = t('newEvent');
  $('#addSubmit').textContent = t('add');
  $('#allDay').checked = allDay;
  const st = !date ? '' : allDay ? date : `${date}T${fromMin(min ?? 540)}`;
  const fin = date && !allDay && min != null ? `${date}T${fromMin(Math.min(min + 60, 1439))}` : '';
  setAddMode(allDay, st, fin);
  $('#addModal').hidden = false;
  $('#name').focus();
}
export function openEdit(id) {
  const e = findEvent(id);
  if (!e || isFixedEvent(e)) return;
  const f = $('#addForm'),
    allDay = !e.time;
  f.reset();
  clearErrors(f);
  editingId = e.id;
  $('#addTitle').textContent = t('editEvent');
  $('#addSubmit').textContent = t('save');
  $('#name').value = e.name;
  $('#allDay').checked = allDay;
  const st = allDay ? e.date : `${e.date}T${e.time}`;
  const fin = allDay ? e.endDate || '' : e.end ? `${e.endDate || e.date}T${e.end}` : '';
  setAddMode(allDay, st, fin);
  $('#addModal').hidden = false;
  $('#name').focus();
  $('#name').select();
}
const closeAdd = () => {
  editingId = null;
  $('#addModal').hidden = true;
};
// "All day" on → pick a date only; off → pick date and time
function setAddMode(allDay, st, fin) {
  const mode = allDay ? 'date' : 'datetime';
  $('#start').placeholder = $('#finish').placeholder = t(allDay ? 'dPh' : 'dtPh');
  picker($('#start'), mode, st);
  picker($('#finish'), mode, fin);
}

export const mountAddEvent = () => mount('add-event-modal', html);
export function initAddEvent() {
  closableModal($('#addModal'));
  $('#addForm').onsubmit = ev => {
    ev.preventDefault();
    const st = $('#start'),
      fin = $('#finish'),
      allDay = $('#allDay').checked;
    if (
      !validate([
        [$('#name'), 'errEvName'],
        [st, allDay ? 'errStartD' : 'errStartDT'],
      ])
    )
      return;
    if (fin.value && (allDay ? fin.value < st.value : fin.value <= st.value)) return fieldError(fin, 'errEndDT');
    clearErrors($('#addForm'));
    const [date, time] = st.value.split('T'),
      [endDate, end] = fin.value ? fin.value.split('T') : [];
    const name = $('#name').value.trim();
    if (editingId) editEvent(editingId, name, date, time, end, endDate);
    else createEvent(name, date, time, end, endDate);
    closeAdd();
  };
  $('#allDay').onchange = e => {
    const on = e.target.checked,
      day = v => v.split('T')[0],
      st = $('#start').value,
      fin = $('#finish').value;
    clearErrors($('#addForm'));
    setAddMode(on, st && (on ? day(st) : `${day(st)}T09:00`), on && fin && day(fin) > day(st) ? day(fin) : '');
  };
}
