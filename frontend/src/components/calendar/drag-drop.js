/* Calendar: drag and drop events (mouse: drag right away · touch: long-press, then drag); drag the bottom edge to change the end time */
import { $, $$, esc } from '../../core/dom.js';
import { findEvent, updateEvent, isFixedEvent } from '../../data/events.repo.js';
import { ymd, toDate, addDays, fromMin } from '../../lib/date.js';
import { eventTime, evStart, evEnd, evEndDT, isMulti } from '../../lib/event-time.js';
import { t, locale } from '../../i18n/i18n.js';
import { toast } from '../../ui/toast.js';
import { timeLabel, evPrefix } from '../events/format.js';
import { cal, HOUR, SNAP } from './state.js';

let drag = null,
  dragJustEnded = false,
  autoScroll = 0;
const snap = m => Math.round(m / SNAP) * SNAP;
export const isDragging = () => !!drag;
export const cancelDrag = () => endDrag();
// Right after a drop: ignore the click (so it does not open a popup / select a day by accident)
export const justDropped = () => dragJustEnded;

function startDrag() {
  if (!drag) return;
  drag.active = true;
  document.body.classList.add(drag.resize ? 'cal-resizing' : 'cal-dragging');
  drag.el.classList.add('dragging-src');
  if (!drag.resize) {
    drag.ghost = document.createElement('div');
    drag.ghost.className = 'drag-ghost';
    drag.ghost.textContent = `${evPrefix(drag.ev)}${drag.ev.name}`;
    document.body.append(drag.ghost);
  }
  if (drag.touch) navigator.vibrate?.(12);
  moveDrag();
}
function showPreview(col, st, en) {
  let p = drag.preview;
  if (!col) {
    p?.remove();
    drag.preview = null;
    return;
  }
  if (!p) {
    p = drag.preview = document.createElement('div');
    p.className = 'tg-ev preview';
  }
  if (p.parentElement !== col) col.append(p);
  const h = ((en - st) * HOUR) / 60;
  p.classList.toggle('short', h < 36);
  p.style.cssText = `top:${(st * HOUR) / 60}px;height:${Math.max(h, 18) - 2}px;left:2px;right:2px`;
  p.innerHTML = `<b>${evPrefix(drag.ev)}${esc(drag.ev.name)}</b><span>${fromMin(st)}–${fromMin(en)}</span>`;
}
function moveDrag() {
  const { ev, x, y } = drag;
  $$('#calGrid .drop').forEach(c => c.classList.remove('drop'));
  if (drag.resize) {
    // Dragging the bottom edge: change the end time
    const col = drag.el.parentElement,
      st = evStart(ev);
    const en = Math.min(1440, Math.max(st + SNAP, snap(((y - col.getBoundingClientRect().top) * 60) / HOUR)));
    drag.target = { date: ev.date, time: ev.time, end: fromMin(en) };
    showPreview(col, st, en);
  } else {
    const hit = document.elementFromPoint(x, y);
    const col = hit?.closest('#calGrid .tg-col'),
      cell = hit?.closest('#calGrid .day, #calGrid .tg-ad');
    if (col) {
      // Dropped on the time grid: change date + time, keep the duration
      const dur = ev.time && !isMulti(ev) ? evEnd(ev) - evStart(ev) : 60;
      const st = Math.min(1440 - dur, Math.max(0, snap(((y - col.getBoundingClientRect().top) * 60) / HOUR - drag.grab)));
      drag.target = { date: col.dataset.date, time: fromMin(st), end: ev.time && ev.end ? fromMin(st + dur) : null };
      showPreview(col, st, st + dur);
    } else {
      // Dropped on a day cell (Month view): keep the time · dropped on the "All day" row: drop the time
      showPreview(null);
      const allDay = cell?.classList.contains('tg-ad');
      drag.target = cell ? { date: cell.dataset.date, time: allDay ? null : ev.time, end: allDay ? null : ev.end } : null;
      cell?.classList.add('drop');
    }
    drag.ghost.hidden = !!col;
    drag.ghost.style.transform = `translate(${x + 12}px, ${y + 14}px)`;
  }
  // Auto-scroll the time grid when dragging near the top / bottom edge
  const sc = $('#calGrid .tg-scroll');
  autoScroll = 0;
  if (sc) {
    const r = sc.getBoundingClientRect(),
      top = r.top + sc.querySelector('.tg-top').offsetHeight;
    if (x >= r.left && x <= r.right && y > r.top - 40 && y < r.bottom + 40) autoScroll = y < top + 36 ? -1 : y > r.bottom - 36 ? 1 : 0;
    if (autoScroll && !drag.raf) drag.raf = requestAnimationFrame(stepScroll);
  }
}
function stepScroll() {
  if (!drag) return;
  drag.raf = 0;
  const sc = $('#calGrid .tg-scroll');
  if (!autoScroll || !sc) return;
  sc.scrollTop += autoScroll * 10;
  moveDrag();
}
function endDrag(commit) {
  clearTimeout(drag.timer);
  cancelAnimationFrame(drag.raf);
  const { ev, target, active, from: dragFrom } = drag;
  drag.ghost?.remove();
  drag.preview?.remove();
  drag.el.classList.remove('dragging-src');
  $$('#calGrid .drop').forEach(c => c.classList.remove('drop'));
  document.body.classList.remove('cal-dragging', 'cal-resizing');
  drag = null;
  autoScroll = 0;
  if (!active) return;
  dragJustEnded = true;
  setTimeout(() => (dragJustEnded = false), 300); // ignore the click right after a drop
  if (commit && target) moveEvent(ev, target, dragFrom);
}
// Move an event to a new date/time (from = date of the grabbed cell, used for multi-day events)
function moveEvent(ev, { date, time, end }, from) {
  let endDate = null;
  if (isMulti(ev) && !ev.time) {
    // Multi-day all-day event: shift the whole block by the number of days dragged
    const shift = Math.round((toDate(date) - toDate(from)) / 864e5);
    date = ymd(addDays(toDate(ev.date), shift));
    endDate = ymd(addDays(toDate(ev.endDate), shift));
    time = end = null;
  } else if (isMulti(ev)) {
    // Multi-day event: shift the whole block by the number of days dragged, keeping the total duration
    const dur = evEndDT(ev) - eventTime(ev),
      shift = Math.round((toDate(date) - toDate(from)) / 864e5);
    const ns = addDays(toDate(ev.date), shift),
      [h, m] = (time || ev.time).split(':').map(Number);
    ns.setHours(h, m);
    const ne = new Date(+ns + dur);
    date = ymd(ns);
    time = fromMin(h * 60 + m);
    end = fromMin(ne.getHours() * 60 + ne.getMinutes());
    endDate = ymd(ne);
  }
  if (date === ev.date && (time || null) === (ev.time || null) && (end || null) === (ev.end || null) && (endDate || null) === (ev.endDate || null)) return;
  cal.selDay = date;
  updateEvent(ev.id, { date, time: time || null, end: time && end ? end : null, endDate: endDate && endDate > date ? endDate : null });
  const when = toDate(date).toLocaleDateString(locale(), { weekday: 'short', day: '2-digit', month: '2-digit' }) + (time ? ` · ${timeLabel(ev)}` : '');
  toast(t('moved', { name: ev.name, when }), true);
}

export function initDragDrop() {
  $('#calGrid').addEventListener('pointerdown', e => {
    const el = e.target.closest('[data-eid]'),
      ev = el && findEvent(el.dataset.eid);
    if (!ev || isFixedEvent(ev) || e.button !== 0 || drag) return;
    drag = {
      el,
      ev,
      pid: e.pointerId,
      x0: e.clientX,
      y0: e.clientY,
      x: e.clientX,
      y: e.clientY,
      active: false,
      target: null,
      resize: !!e.target.closest('.tg-rz'),
      touch: e.pointerType === 'touch',
      grab: el.classList.contains('tg-ev') ? ((e.clientY - el.getBoundingClientRect().top) * 60) / HOUR : 0, // grab point within the block (minutes)
      from: el.closest('[data-date]').dataset.date,
    }; // date of the grabbed cell (a multi-day event spans several cells)
    if (drag.touch) drag.timer = setTimeout(startDrag, 380);
    else e.preventDefault(); // prevent text selection while dragging
  });
  document.addEventListener('pointermove', e => {
    if (!drag || e.pointerId !== drag.pid) return;
    drag.x = e.clientX;
    drag.y = e.clientY;
    if (drag.active) return moveDrag();
    if (Math.hypot(drag.x - drag.x0, drag.y - drag.y0) < (drag.touch ? 8 : 4)) return;
    if (drag.touch) return endDrag(); // swiping before the long-press completes = page scroll
    startDrag();
  });
  document.addEventListener('pointerup', e => {
    if (drag && e.pointerId === drag.pid) endDrag(true);
  });
  document.addEventListener('pointercancel', e => {
    if (drag && e.pointerId === drag.pid) endDrag();
  });
  document.addEventListener(
    'touchmove',
    e => {
      if (drag?.active) e.preventDefault();
    },
    { passive: false },
  );
  document.addEventListener('contextmenu', e => {
    if (drag) e.preventDefault();
  });
}
