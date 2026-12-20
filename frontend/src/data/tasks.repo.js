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

export function addTask(name, est, eventId = null) {
  const now = nowISO(),
    task = { id: newId(), name, est, act: 0, done: false, ...(eventId != null ? { eventId } : {}), createdAt: now, updatedAt: now };
  tasks.push(task);
  if (!currentTask()) activeId = task.id;
  changed();
  return task;
}
export function updateTask(id, name, est, autoComplete, eventId) {
  const task = find(id);
  if (!task) return;
  const oldEst = task.est;
  const wasDone = !!task.done;
  task.name = name;
  task.est = est;
  if (eventId !== undefined) {
    if (eventId == null || eventId === '') delete task.eventId;
    else task.eventId = eventId;
  }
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
export function findOrCreateTaskForEvent(ev, defaultEst = 2) {
  if (!ev) return null;
  const existing = tasks.find(x => !x.done && x.eventId != null && sameId(x.eventId, ev.id));
  if (existing) {
    activeId = existing.id;
    changed();
    return existing;
  }
  const now = nowISO();
  const task = { id: newId(), name: ev.name, est: defaultEst, act: 0, done: false, eventId: ev.id, createdAt: now, updatedAt: now };
  tasks.push(task);
  activeId = task.id;
  changed();
  return task;
}
export function unlinkEventFromTasks(eventId) {
  let dirty = false;
  tasks.forEach(t => {
    if (t.eventId != null && sameId(t.eventId, eventId)) {
      delete t.eventId;
      dirty = true;
    }
  });
  if (dirty) changed();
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
