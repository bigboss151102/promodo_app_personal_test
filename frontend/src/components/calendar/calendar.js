/* Calendar: title, view switcher (Day / Week / Month / Year), navigation, grid clicks */
import html from './calendar.html?raw';
import { $, $$, mount } from '../../core/dom.js';
import { on } from '../../core/bus.js';
import { store } from '../../core/storage.js';
import { settings } from '../../data/settings.repo.js';
import { allEvents } from '../../data/events.repo.js';
import { ymd, toDate, addDays } from '../../lib/date.js';
import { evDays, byTime } from '../../lib/event-time.js';
import { t, locale, capitalize } from '../../i18n/i18n.js';
import { openAdd } from '../countdown/add-event-modal.js';
import { cal, HOUR, coarse } from './state.js';
import { renderMonth } from './month-view.js';
import { renderYear } from './year-view.js';
import { renderGrid, gridDays, updateNowLine } from './time-grid.js';
import { renderDayDetail, initDayDetail } from './day-detail.js';
import { initDragDrop, justDropped } from './drag-drop.js';

function calTitle() {
  const en = settings.lang === 'en',
    v = cal.view;
  if (cal.mode === 'year') return String(v.getFullYear());
  if (cal.mode === 'month') return t('calTitle', { m: en ? v.toLocaleDateString('en-US', { month: 'long' }) : v.getMonth() + 1, y: v.getFullYear() });
  const days = gridDays(),
    a = days[0],
    b = days[days.length - 1];
  if (cal.mode === 'day')
    return capitalize(a.toLocaleDateString(locale(), { weekday: 'long', day: 'numeric', month: en ? 'short' : 'numeric', year: 'numeric' }));
  if (en)
    return `${a.toLocaleDateString('en-US', { month: 'short', day: 'numeric' })} – ${b.toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}, ${b.getFullYear()}`;
  return `${a.getDate()}/${a.getMonth() + 1} – ${b.getDate()}/${b.getMonth() + 1}/${b.getFullYear()}`;
}

let calDirty = true;

export function renderCal(force = false) {
  if (!force && $('#panel-cal')?.hidden) {
    calDirty = true;
    return;
  }
  calDirty = false;
  const byDate = {};
  allEvents().forEach(e => evDays(e).forEach(d => (byDate[d] ||= []).push(e)));
  Object.values(byDate).forEach(list => list.sort(byTime));
  $('#calTitle').textContent = calTitle();
  $$('#calViews [data-cv]').forEach(b => b.setAttribute('aria-pressed', b.dataset.cv === cal.mode));
  if (cal.mode === 'year') renderYear(byDate);
  else if (cal.mode === 'month') renderMonth(byDate);
  else renderGrid(byDate);
  const how = t(coarse.matches ? 'dragTouch' : 'dragMouse');
  $('#calHint').textContent =
    cal.mode === 'year' ? t('hintYear') : cal.mode !== 'month' ? t('hintGrid', { drag: how }) : coarse.matches ? '' : t('hintMonth', { drag: how });
  renderDayDetail(byDate[cal.selDay] || []);
}

function setCalMode(m) {
  cal.mode = m;
  store.set('calMode', m);
  if (m === 'month' || m === 'year') {
    const d = toDate(cal.selDay);
    cal.view.setFullYear(d.getFullYear(), d.getMonth(), 1);
  }
  renderCal();
}
function selectDay(s) {
  cal.selDay = s;
  const d = toDate(s);
  if ((cal.mode === 'month' && d.getMonth() !== cal.view.getMonth()) || (cal.mode === 'year' && d.getFullYear() !== cal.view.getFullYear()))
    cal.view.setFullYear(d.getFullYear(), d.getMonth(), 1);
  renderCal();
}
function shiftCal(n) {
  if (cal.mode === 'year') cal.view.setFullYear(cal.view.getFullYear() + n);
  else if (cal.mode === 'month') cal.view.setMonth(cal.view.getMonth() + n);
  else cal.selDay = ymd(addDays(toDate(cal.selDay), n * (cal.mode === 'week' ? 7 : 1)));
  renderCal();
}
function goToday() {
  const n = new Date();
  cal.view.setFullYear(n.getFullYear(), n.getMonth(), 1);
  cal.selDay = ymd(n);
  renderCal();
}
function onGridClick(e) {
  if (justDropped()) return;
  const ym = e.target.closest('[data-month]');
  if (ym) {
    cal.view.setMonth(+ym.dataset.month);
    cal.mode = 'month';
    store.set('calMode', cal.mode);
    return renderCal();
  }
  const yd = e.target.closest('[data-yd]');
  if (yd) {
    cal.selDay = yd.dataset.yd;
    return e.detail === 2 ? setCalMode('day') : selectDay(cal.selDay);
  }
  const day = e.target.closest('.day');
  if (day) {
    cal.selDay = day.dataset.date;
    return e.detail === 2 ? setCalMode('day') : selectDay(day.dataset.date);
  } // double-click → Day view
  const dh = e.target.closest('.tg-dh');
  if (dh) {
    cal.selDay = dh.dataset.date;
    return cal.mode === 'week' ? setCalMode('day') : renderCal();
  }
  const ev = e.target.closest('[data-eid]');
  if (ev) return selectDay(ev.closest('[data-date]').dataset.date);
  const ad = e.target.closest('.tg-ad');
  if (ad) {
    selectDay(ad.dataset.date);
    return openAdd({ date: ad.dataset.date, allDay: true });
  }
  const col = e.target.closest('.tg-col');
  if (col) {
    const min = Math.floor(((e.clientY - col.getBoundingClientRect().top) / HOUR) * 2) * 30;
    selectDay(col.dataset.date);
    openAdd({ date: col.dataset.date, min: Math.min(Math.max(min, 0), 1410) });
  }
}

export const mountCalendar = () => mount('calendar', html);
export function initCalendar() {
  $('#calViews').onclick = e => {
    const b = e.target.closest('[data-cv]');
    if (b) setCalMode(b.dataset.cv);
  };
  $('#calGrid').onclick = onGridClick;
  $('#calPrev').onclick = () => shiftCal(-1);
  $('#calNext').onclick = () => shiftCal(1);
  $('#calToday').onclick = goToday;
  initDayDetail();
  initDragDrop();
  on('events:changed', () => renderCal());
  on('lang:changed', () => renderCal());
  on('tab:changed', tab => {
    if (tab !== 'cal') return;
    if (calDirty) renderCal(true);
    else updateNowLine();
  });
}
