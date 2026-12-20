/* Add / Edit Deadline & Event popup (shared by Countdown and Calendar) */
import html from './add-event-modal.html?raw';
import { $, $$, mount } from '../../core/dom.js';
import { findEvent, isFixedEvent } from '../../data/events.repo.js';
import { addDays, ymd, fromMin } from '../../lib/date.js';
import { getEventKind, getPriority, TAG_PRESETS } from '../../lib/deadline.js';
import { t } from '../../i18n/i18n.js';
import { clearErrors, fieldError, validate } from '../../ui/form.js';
import { picker } from '../../ui/picker.js';
import { closableModal } from '../../ui/modal.js';
import { createEvent, editEvent } from '../events/actions.js';

let editingId = null;
let formKind = 'deadline';
let formPrio = 'medium';
let formReminders = new Set();

function syncKindUI() {
  const isDl = formKind === 'deadline';
  $$('#evKindSeg [data-kind]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.kind === formKind)));
  $('#dlQuickRow').hidden = !isDl;
  $('#dlExtraFields').hidden = !isDl;
  $('#finishField').hidden = isDl;
  $('#evDtRow').classList.toggle('single', isDl);
  $('#startLbl').textContent = t(isDl ? 'dlDueLbl' : 'tStart');
}

function syncPrioUI() {
  $$('#evPrioSeg [data-prio]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.prio === formPrio)));
}

function syncRemindersUI() {
  $$('#evRemindChips [data-rem]').forEach(b => b.setAttribute('aria-pressed', String(formReminders.has(+b.dataset.rem))));
}

function syncTagUI(val) {
  const v = String(val || '')
    .trim()
    .toLowerCase();
  $$('#evTagChips [data-tag]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.tag === v)));
}

/* opts when opened from Calendar: { date, min, allDay, kind } */
export function openAdd(opts = {}) {
  const f = $('#addForm'),
    { date, min, allDay = false, kind = 'deadline' } = opts;
  f.reset();
  clearErrors(f);
  editingId = null;
  formKind = kind === 'event' ? 'event' : 'deadline';
  formPrio = 'medium';
  formReminders = new Set(formKind === 'deadline' ? [1440, 120] : []);
  $('#addTitle').textContent = t('newEvent');
  $('#addSubmit').textContent = t('add');
  $('#allDay').checked = allDay;
  $('#evTag').value = '';
  $('#evNote').value = '';
  syncKindUI();
  syncPrioUI();
  syncRemindersUI();
  syncTagUI('');
  const st = !date ? '' : allDay ? date : `${date}T${fromMin(min ?? 540)}`;
  const fin = date && !allDay && min != null && formKind === 'event' ? `${date}T${fromMin(Math.min(min + 60, 1439))}` : '';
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
  formKind = getEventKind(e);
  formPrio = getPriority(e);
  formReminders = new Set(Array.isArray(e.reminders) ? e.reminders.map(Number).filter(n => n > 0) : []);
  $('#addTitle').textContent = t('editEvent');
  $('#addSubmit').textContent = t('save');
  $('#name').value = e.name;
  $('#allDay').checked = allDay;
  $('#evTag').value = e.tag || '';
  $('#evNote').value = e.note || '';
  syncKindUI();
  syncPrioUI();
  syncRemindersUI();
  syncTagUI(e.tag || '');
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

function applyQuickPick(key) {
  const now = new Date();
  let days = 0;
  if (key === 'tomorrow') days = 1;
  else if (key === 'plus3') days = 3;
  else if (key === 'plus7') days = 7;
  const dStr = ymd(addDays(now, days));
  const allDay = $('#allDay').checked;
  const val = allDay ? dStr : `${dStr}T23:59`;
  setAddMode(allDay, val, '');
}

export const mountAddEvent = () => mount('add-event-modal', html);
export function initAddEvent() {
  closableModal($('#addModal'));

  $('#evKindSeg').onclick = e => {
    const btn = e.target.closest('[data-kind]');
    if (!btn) return;
    formKind = btn.dataset.kind;
    if (formKind === 'deadline' && !editingId && formReminders.size === 0) {
      formReminders = new Set([1440, 120]);
      syncRemindersUI();
    }
    syncKindUI();
  };

  $('#dlQuickRow').onclick = e => {
    const btn = e.target.closest('[data-quick]');
    if (btn) applyQuickPick(btn.dataset.quick);
  };

  $('#evPrioSeg').onclick = e => {
    const btn = e.target.closest('[data-prio]');
    if (!btn) return;
    formPrio = btn.dataset.prio;
    syncPrioUI();
  };

  $('#evRemindChips').onclick = e => {
    const btn = e.target.closest('[data-rem]');
    if (!btn) return;
    const mins = +btn.dataset.rem;
    if (formReminders.has(mins)) formReminders.delete(mins);
    else formReminders.add(mins);
    syncRemindersUI();
  };

  $('#evTagChips').onclick = e => {
    const btn = e.target.closest('[data-tag]');
    if (!btn) return;
    const tag = btn.dataset.tag;
    const cur = $('#evTag').value.trim().toLowerCase();
    $('#evTag').value = cur === tag ? '' : tag;
    syncTagUI($('#evTag').value);
  };

  $('#evTag').oninput = e => {
    const v = e.target.value.trim().toLowerCase();
    syncTagUI(TAG_PRESETS.includes(v) ? v : '');
  };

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
    const useEnd = formKind === 'event' && fin.value;
    if (useEnd && (allDay ? fin.value < st.value : fin.value <= st.value)) return fieldError(fin, 'errEndDT');
    clearErrors($('#addForm'));
    const [date, time] = st.value.split('T'),
      [endDate, end] = useEnd ? fin.value.split('T') : [];
    const name = $('#name').value.trim();
    const extra = {
      kind: formKind,
      priority: formPrio,
      tag: $('#evTag').value.trim(),
      note: $('#evNote').value.trim(),
      reminders: [...formReminders].sort((a, b) => b - a),
    };
    if (editingId) editEvent(editingId, name, date, time, end, endDate, extra);
    else createEvent(name, date, time, end, endDate, extra);
    closeAdd();
  };

  $('#allDay').onchange = e => {
    const on = e.target.checked,
      day = v => v.split('T')[0],
      st = $('#start').value,
      fin = $('#finish').value;
    clearErrors($('#addForm'));
    const defaultTime = formKind === 'deadline' ? '23:59' : '09:00';
    setAddMode(on, st && (on ? day(st) : `${day(st)}T${defaultTime}`), on && fin && day(fin) > day(st) ? day(fin) : '');
  };
}
