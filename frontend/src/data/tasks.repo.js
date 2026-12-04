/* Công việc trong Pomodoro và việc đang làm. Ghi xong phát 'tasks:changed'. */
import { source, persist } from './source.js';
import { emit } from '../core/bus.js';
import { newId, sameId, nowISO } from '../lib/id.js';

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
export function removeTask(id) {
  tasks = tasks.filter(x => !sameId(x.id, id));
  if (sameId(activeId, id)) activeId = nextTaskId();
  changed();
}
// Chọn làm việc này (việc đã xong thì không chọn được)
export function pickTask(id) {
  const task = find(id);
  if (task && !task.done) activeId = task.id;
  changed();
}
export function setTaskDone(id, done) {
  const task = find(id);
  if (!task) return;
  task.done = done;
  touch(task);
  if (done && sameId(activeId, task.id)) activeId = nextTaskId();
  if (!done && !currentTask()) activeId = task.id;
  changed();
}
export function clearDoneTasks() {
  tasks = tasks.filter(x => !x.done);
  changed();
}
// Cộng 1 phiên cho việc đang làm; trả về việc đó nếu vừa đủ số phiên và được đánh dấu xong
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
  }
  changed();
  return finished;
}
