/* Pomodoro tasks and the current task. Writes emit 'tasks:changed'. */
import { source, persist } from './source.js';
import { emit } from '../core/bus.js';
import { newId, sameId, nowISO } from '../lib/id.js';
import { recordTaskDone, unrecordTaskDone } from './sessions.repo.js';

let tasks = [],
  activeId = null;
const changed = () => {
  persist('pomoTasks', tasks);
  persist('pomoTaskActive', activeId);
  emit('tasks:changed');
};
const find = id => tasks.find(x => sameId(x.id, id));
const touch = task => {
  task.updatedAt = nowISO();
};

export async function loadTasks() {
  tasks = await source.read('pomoTasks', []);
  activeId = await source.read('pomoTaskActive', null);
}

export const allTasks = () => tasks;
export const currentTask = () => tasks.find(x => sameId(x.id, activeId) && !x.done);
export const isCurrentTask = task => sameId(task.id, activeId) && !task.done;
const nextTaskId = () => tasks.find(x => !x.done)?.id ?? null;

export function addTask(name, est) {
  const now = nowISO(),
    task = { id: newId(), name, est, act: 0, done: false, createdAt: now, updatedAt: now };
  tasks.push(task);
  if (!currentTask()) activeId = task.id;
  changed();
}
export function updateTask(id, name, est, autoComplete) {
  const task = find(id);
  if (!task) return;
  const oldEst = task.est;
  const wasDone = !!task.done;
  task.name = name;
  task.est = est;
  if (est > oldEst && task.done && task.act < est) {
    task.done = false;
    if (!currentTask()) activeId = task.id;
  } else if (autoComplete && !task.done && task.act >= est) {
    task.done = true;
    if (sameId(activeId, task.id)) activeId = nextTaskId();
  }
  touch(task);
  if (!wasDone && task.done) recordTaskDone(task.id, task.updatedAt);
  else if (wasDone && !task.done) unrecordTaskDone(task.id);
  changed();
}
export function removeTask(id) {
  tasks = tasks.filter(x => !sameId(x.id, id));
  if (sameId(activeId, id)) activeId = nextTaskId();
  changed();
}
// Make this the current task (finished tasks can't be picked)
export function pickTask(id) {
  const task = find(id);
  if (task && !task.done) activeId = task.id;
  changed();
}
export function setTaskDone(id, done) {
  const task = find(id);
  if (!task) return;
  const wasDone = !!task.done;
  task.done = !!done;
  touch(task);
  if (!wasDone && task.done) recordTaskDone(task.id, task.updatedAt);
  else if (wasDone && !task.done) unrecordTaskDone(task.id);
  if (done && sameId(activeId, task.id)) activeId = nextTaskId();
  if (!done && !currentTask()) activeId = task.id;
  changed();
}
export function clearDoneTasks() {
  tasks = tasks.filter(x => !x.done);
  changed();
}
// Add 1 session to the current task; return that task if it just reached its session count and was marked done
export function creditCurrentTask(autoComplete) {
  const task = currentTask();
  if (!task) return null;
  task.act++;
  touch(task);
  let finished = null;
  if (autoComplete && task.act >= task.est) {
    task.done = true;
    activeId = nextTaskId();
    finished = task;
    recordTaskDone(task.id, task.updatedAt);
  }
  changed();
  return finished;
}
