/* Tasks in Pomodoro: list, Add task popup, counting sessions toward the current task */
import html from './tasks.html?raw';
import modalHtml from './task-modal.html?raw';
import { $, esc, mount } from '../../core/dom.js';
import { on } from '../../core/bus.js';
import { settings } from '../../data/settings.repo.js';
import { allTasks, isCurrentTask, addTask, updateTask, removeTask, pickTask, setTaskDone, clearDoneTasks, creditCurrentTask } from '../../data/tasks.repo.js';
import { sameId } from '../../lib/id.js';
import { clampInt } from '../../lib/number.js';
import { t } from '../../i18n/i18n.js';
import { clearErrors, validate } from '../../ui/form.js';
import { closableModal } from '../../ui/modal.js';

let editingId = null;

function openTaskModal(task = null, focusEst = false) {
  const f = $('#taskForm');
  f.reset();
  clearErrors(f);
  editingId = task ? task.id : null;
  $('#taskTitle').textContent = t(task ? 'editTask' : 'newTask');
  $('#taskSubmit').textContent = t(task ? 'save' : 'add');
  $('#taskName').value = task ? task.name : '';
  $('#taskEst').value = task ? task.est : 1;
  $('#taskModal').hidden = false;
  const target = focusEst ? $('#taskEst') : $('#taskName');
  target.focus();
  target.select?.();
}

export function renderTasks() {
  const tasks = allTasks(),
    ordered = [...tasks.filter(x => !x.done), ...tasks.filter(x => x.done)];
  $('#taskList').innerHTML = ordered.length
    ? ordered
        .map(
          x => `
      <div class="task ${isCurrentTask(x) ? 'on' : ''} ${x.done ? 'done' : ''}" data-tid="${x.id}" ${x.done ? '' : `title="${t('taskPick')}"`}>
        <input type="checkbox" class="cbx round" ${x.done ? 'checked' : ''} title="${t('markDone')}">
        <span class="tn">${esc(x.name)}</span>
        <button type="button" class="tc" data-tedit="${x.id}" title="${t('taskEdit')}"><i class="bi bi-stopwatch ic" aria-hidden="true"></i> ${x.act}/${x.est}</button>
        <button class="del" data-tdel="${x.id}" title="${t('del')}"><i class="bi bi-x-lg" aria-hidden="true"></i></button>
      </div>`,
        )
        .join('')
    : `<div class="empty" style="padding:6px 0">${t('taskEmpty')}</div>`;
  $('#tasksFoot').hidden = !tasks.some(x => x.done);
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
    if (editingId) updateTask(editingId, name, est, settings.autoComplete);
    else addTask(name, est);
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
  on('tasks:changed', renderTasks);
  on('lang:changed', renderTasks);
}
