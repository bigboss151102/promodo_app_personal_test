/* Pomodoro completed session history (`pomoSessions`) and completed-task log (`pomoTaskDoneLog`).
   Writes emit 'sessions:changed'. When signed in, sessions also sync to /api/reports/sessions
   so server-side Reports & Ranking stay up to date with anti-cheat validation. */
import { source, persist, getDataSourceMode } from './source.js';
import { api } from '../core/api.js';
import { emit } from '../core/bus.js';
import { newId, sameId, nowISO } from '../lib/id.js';
import { ymd } from '../lib/date.js';

let sessions = [];
let taskDoneLog = [];

const changed = () => {
  persist('pomoSessions', sessions);
  persist('pomoTaskDoneLog', taskDoneLog);
  emit('sessions:changed');
};

export async function loadSessions() {
  const [storedSessions, storedTaskDone] = await Promise.all([source.read('pomoSessions', []), source.read('pomoTaskDoneLog', [])]);
  sessions = Array.isArray(storedSessions) ? storedSessions : [];
  taskDoneLog = Array.isArray(storedTaskDone) ? storedTaskDone : [];
}

export const allSessions = () => sessions;
export const allTaskDoneLog = () => taskDoneLog;

export function recordSession({ mode = 0, durationSec = 0, startedAt, endedAt, date, taskId = null, taskName = '', eventId = null }) {
  const endISO = endedAt || nowISO();
  const dur = Math.max(0, Math.round(Number(durationSec) || 0));
  const startISO = startedAt || new Date(new Date(endISO).getTime() - dur * 1000).toISOString();
  const entry = {
    id: newId(),
    mode: Number(mode) || 0,
    durationSec: dur,
    startedAt: startISO,
    endedAt: endISO,
    date: date || ymd(new Date(endISO)),
    taskId: taskId ?? null,
    taskName: taskName || '',
    ...(eventId != null ? { eventId } : {}),
  };
  sessions.push(entry);
  changed();
  if (getDataSourceMode() === 'http' && entry.durationSec >= 60 && entry.durationSec <= 10800) {
    api('/reports/sessions', { method: 'POST', body: entry }).catch(() => {});
  }
  return entry;
}

export function removeSession(id) {
  const before = sessions.length;
  sessions = sessions.filter(s => !sameId(s.id, id));
  if (sessions.length !== before) {
    changed();
    if (getDataSourceMode() === 'http') {
      api(`/reports/sessions/${encodeURIComponent(id)}`, { method: 'DELETE' }).catch(() => {});
    }
  }
}

export function clearSessions() {
  sessions = [];
  taskDoneLog = [];
  changed();
}

export function recordTaskDone(taskId, completedAt = nowISO()) {
  if (taskId == null || taskId === '') return;
  const date = ymd(new Date(completedAt));
  const existing = taskDoneLog.find(x => sameId(x.taskId, taskId));
  if (existing) {
    existing.date = date;
    existing.completedAt = completedAt;
  } else {
    taskDoneLog.push({ taskId: String(taskId), date, completedAt });
  }
  changed();
}

export function unrecordTaskDone(taskId) {
  const before = taskDoneLog.length;
  taskDoneLog = taskDoneLog.filter(x => !sameId(x.taskId, taskId));
  if (taskDoneLog.length !== before) changed();
}
