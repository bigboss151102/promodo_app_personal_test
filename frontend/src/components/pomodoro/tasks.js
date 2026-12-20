/* Tasks in Pomodoro: list, Add task popup, Deadline link, compact Next-Deadline strip */
import html from './tasks.html?raw';
import modalHtml from './task-modal.html?raw';
import { $, esc, mount } from '../../core/dom.js';
import { on } from '../../core/bus.js';
import { settings, saveSettings } from '../../data/settings.repo.js';
import { allEvents, findEvent } from '../../data/events.repo.js';
import {
  allTasks,
  isCurrentTask,
  addTask,
  updateTask,
  removeTask,
  pickTask,
  setTaskDone,
  clearDoneTasks,
  creditCurrentTask,
  unlinkEventFromTasks,
} from '../../data/tasks.repo.js';
import { dm } from '../../lib/date.js';
import { isDeadline, getUrgency, getNextUrgentDeadlines, sortDeadlines } from '../../lib/deadline.js';
import { sameId } from '../../lib/id.js';
import { clampInt } from '../../lib/number.js';
import { t } from '../../i18n/i18n.js';
import { clearErrors, validate } from '../../ui/form.js';
import { closableModal } from '../../ui/modal.js';
import { status } from '../events/format.js';
import { showInCountdown, focusDeadline } from '../events/actions.js';

let editingId = null;

function populateDeadlineSelect(selectedId = null) {
  const sel = $('#taskDeadline');
  if (!sel) return;
  const candidates = sortDeadlines(allEvents().filter(e => isDeadline(e) && (!e.done || (selectedId != null && sameId(e.id, selectedId)))));
  sel.innerHTML =
    `<option value="">${esc(t('dlLinkNone'))}</option>` +
    candidates
      .map(e => {
        const selected = selectedId != null && sameId(e.id, selectedId) ? ' selected' : '';
        return `<option value="${esc(String(e.id))}"${selected}>${esc(e.name)} (${dm(e.date)})</option>`;
      })
      .join('');
}

function openTaskModal(task = null, focusEst = false) {
  const f = $('#taskForm');
  f.reset();
  clearErrors(f);
  editingId = task ? task.id : null;
  $('#taskTitle').textContent = t(task ? 'editTask' : 'newTask');
  $('#taskSubmit').textContent = t(task ? 'save' : 'add');
  $('#taskName').value = task ? task.name : '';
  $('#taskEst').value = task ? task.est : 1;
  populateDeadlineSelect(task?.eventId ?? null);
  $('#taskModal').hidden = false;
  const target = focusEst ? $('#taskEst') : $('#taskName');
  target.focus();
  target.select?.();
}

export function renderDeadlineStrip() {
  const host = $('#pomoDeadlines');
  if (!host) return;
  if (!settings.showDeadlineStrip) {
    host.hidden = true;
    host.innerHTML = '';
    return;
  }
  const urgent = getNextUrgentDeadlines(allEvents(), new Date(), 1);
  if (!urgent.length) {
    host.hidden = true;
    host.innerHTML = '';
    return;
  }
  const e = urgent[0];
  const [st, cls] = status(e);
  host.hidden = false;
  host.innerHTML = `
    <div class="pomo-dl-strip ${cls}">
      <i class="bi bi-flag-fill ic pomo-dl-ic" aria-hidden="true"></i>
      <button type="button" class="pomo-dl-name" data-strip-open="${e.id}" title="${esc(e.name)}">${esc(e.name)}</button>
      <span class="pomo-dl-badge ${cls}">${st}</span>
      <button type="button" class="pomo-dl-go" data-strip-focus="${e.id}" title="${t('dlFocusNow')}"><i class="bi bi-play-fill" aria-hidden="true"></i></button>
      <button type="button" class="pomo-dl-hide" data-strip-hide title="${t('dlStripHide')}"><i class="bi bi-x" aria-hidden="true"></i></button>
    </div>`;
}

export function renderTasks() {
  const tasks = allTasks(),
    ordered = [...tasks.filter(x => !x.done), ...tasks.filter(x => x.done)];
  const now = new Date();
  $('#taskList').innerHTML = ordered.length
    ? ordered
        .map(x => {
          const ev = x.eventId != null ? findEvent(x.eventId) : null;
          const u = ev ? getUrgency(ev, now) : '';
          const dlChip = ev
            ? `<span class="task-dl-chip ${u === 'overdue' || u === 'critical' ? 'warn' : ''}" title="${esc(ev.name)}"><i class="bi bi-flag ic" aria-hidden="true"></i>${t('dlDueChip', { d: dm(ev.date) })}</span>`
            : '';
          return `
      <div class="task ${isCurrentTask(x) ? 'on' : ''} ${x.done ? 'done' : ''}" data-tid="${x.id}" ${x.done ? '' : `title="${t('taskPick')}"`}>
        <input type="checkbox" class="cbx round" ${x.done ? 'checked' : ''} title="${t('markDone')}">
        <span class="tn">${esc(x.name)}${dlChip}</span>
        <button type="button" class="tc" data-tedit="${x.id}" title="${t('taskEdit')}"><i class="bi bi-stopwatch ic" aria-hidden="true"></i> ${x.act}/${x.est}</button>
        <button class="del" data-tdel="${x.id}" title="${t('del')}"><i class="bi bi-x-lg" aria-hidden="true"></i></button>
      </div>`;
        })
        .join('')
    : `<div class="empty" style="padding:6px 0">${t('taskEmpty')}</div>`;
  $('#tasksFoot').hidden = !tasks.some(x => x.done);
  renderDeadlineStrip();
}

// Called when a Focus session ends; returns a message if the current task was just completed
export function creditTask() {
  const finished = creditCurrentTask(settings.autoComplete);
  return finished ? t('taskDone', { name: finished.name }) : '';
}

export function mountTasks() {
  mount('tasks', html);
  mount('task-modal', modalHtml);
}
export function initTasks() {
  closableModal($('#taskModal'));
  $('#taskOpen').onclick = () => openTaskModal();
  const stepEst = d => {
    $('#taskEst').value = clampInt(+$('#taskEst').value + d, 1, 20, 1);
  };
  $('#taskEstDec').onclick = () => stepEst(-1);
  $('#taskEstInc').onclick = () => stepEst(1);
  $('#taskForm').onsubmit = e => {
    e.preventDefault();
    if (!validate([[$('#taskName'), 'errTaskName']])) return;
    const name = $('#taskName').value.trim(),
      est = clampInt($('#taskEst').value, 1, 20, 1);
    const rawEventId = $('#taskDeadline')?.value || '';
    const eventId = rawEventId ? (findEvent(rawEventId)?.id ?? rawEventId) : null;
    if (editingId) updateTask(editingId, name, est, settings.autoComplete, eventId);
    else addTask(name, est, eventId);
    editingId = null;
    $('#taskModal').hidden = true;
  };
  $('#taskList').onclick = e => {
    const row = e.target.closest('[data-tid]');
    if (!row || e.target.matches('input')) return; // the checkbox is handled in onchange
    if (e.target.closest('[data-tdel]')) removeTask(row.dataset.tid);
    else if (e.target.closest('[data-tedit]')) {
      const task = allTasks().find(x => sameId(x.id, row.dataset.tid));
      if (task) openTaskModal(task, true);
    } else pickTask(row.dataset.tid);
  };
  $('#taskList').onchange = e => {
    const row = e.target.closest('[data-tid]');
    if (row) setTaskDone(row.dataset.tid, e.target.checked);
  };
  $('#taskClear').onclick = clearDoneTasks;

  $('#pomoDeadlines').onclick = e => {
    const openBtn = e.target.closest('[data-strip-open]');
    if (openBtn) return showInCountdown(openBtn.dataset.stripOpen);
    const focusBtn = e.target.closest('[data-strip-focus]');
    if (focusBtn) return focusDeadline(focusBtn.dataset.stripFocus);
    if (e.target.closest('[data-strip-hide]')) {
      settings.showDeadlineStrip = false;
      saveSettings();
      renderDeadlineStrip();
    }
  };

  on('tasks:changed', renderTasks);
  on('events:changed', renderTasks);
  on('event:removed', id => unlinkEventFromTasks(id));
  on('settings:changed', key => {
    if (key === 'showDeadlineStrip') renderDeadlineStrip();
  });
  on('lang:changed', renderTasks);
}
