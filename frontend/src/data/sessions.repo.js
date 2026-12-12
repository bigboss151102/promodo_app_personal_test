/* Pomodoro completed session history (`pomoSessions`). Writes emit 'sessions:changed'. */
import { source, persist } from './source.js';
import { emit } from '../core/bus.js';
import { newId, nowISO } from '../lib/id.js';
import { ymd } from '../lib/date.js';

let sessions = [];

const changed = () => {
  persist('pomoSessions', sessions);
  emit('sessions:changed');
};

export async function loadSessions() {
  const stored = await source.read('pomoSessions', []);
  sessions = Array.isArray(stored) ? stored : [];
}

export const allSessions = () => sessions;

export function recordSession({ mode = 0, durationSec = 0, startedAt, endedAt, date, taskId = null, taskName = '' }) {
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
  };
  sessions.push(entry);
  changed();
  return entry;
}
