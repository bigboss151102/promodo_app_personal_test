/* Pure Deadline Pro domain logic: kind classification, urgency, sorting, filtering, progress, focus stats */
import { toDate } from './date.js';
import { eventTime } from './event-time.js';
import { sameId } from './id.js';

export const PRIORITIES = ['low', 'medium', 'high'];
export const PRIORITY_RANK = { high: 3, medium: 2, low: 1 };
export const TAG_PRESETS = ['study', 'work', 'exam', 'personal'];
export const REMINDER_PRESETS = [4320, 1440, 120, 30]; // 3d, 1d, 2h, 30m

const DAY_MS = 864e5;
const HOUR_MS = 36e5;

export const isFixedItem = e => !!e && (!!e.fixed || [1, 2, 3].some(id => sameId(e.id, id)));

export function getEventKind(e) {
  if (!e) return 'event';
  if (e.kind === 'deadline' && !e.fixed) return 'deadline';
  if (isFixedItem(e) || e.kind === 'event') return 'event';
  return 'deadline';
}

export const isDeadline = e => getEventKind(e) === 'deadline';

export function getPriority(e) {
  return PRIORITIES.includes(e?.priority) ? e.priority : 'medium';
}

/** Normalize string for accent-insensitive Vietnamese/English search */
export function normalizeSearch(str) {
  return String(str || '')
    .toLowerCase()
    .replace(/đ/g, 'd')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim();
}

function dayDiffFromNow(dateStr, now) {
  const start = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  return Math.round((toDate(dateStr) - start) / DAY_MS);
}

/** Effective target timestamp: all-day deadlines expire at 23:59:59.999 of due date; events use eventTime() */
export function deadlineTargetTime(e) {
  if (!e?.date) return new Date(0);
  if (e.time) return eventTime(e);
  if (isDeadline(e)) {
    const d = toDate(e.endDate || e.date);
    d.setHours(23, 59, 59, 999);
    return d;
  }
  return eventTime(e);
}

/** Urgency state: 'done' | 'overdue' | 'critical' (<24h) | 'soon' (<=3d) | 'normal' | 'past' */
export function getUrgency(e, now = new Date()) {
  if (!e) return 'normal';
  if (isDeadline(e)) {
    if (e.done) return 'done';
    const diff = deadlineTargetTime(e).getTime() - now.getTime();
    if (diff <= 0) return 'overdue';
    if (diff <= DAY_MS) return 'critical';
    if (diff <= 3 * DAY_MS) return 'soon';
    return 'normal';
  }
  const target = eventTime(e);
  const past = e.time ? target.getTime() <= now.getTime() : dayDiffFromNow(e.date, now) < 0;
  if (past) return 'past';
  if (dayDiffFromNow(e.date, now) === 0) return 'critical';
  return 'normal';
}

/** Elapsed percentage (0..100) from createdAt to deadline target, or null when not applicable */
export function getTimeProgress(e, now = new Date()) {
  if (!e || !isDeadline(e) || e.done || !e.createdAt) return null;
  const start = new Date(e.createdAt).getTime();
  const end = deadlineTargetTime(e).getTime();
  if (!Number.isFinite(start) || !Number.isFinite(end) || end <= start) return null;
  const pct = ((now.getTime() - start) / (end - start)) * 100;
  return Math.max(0, Math.min(100, Math.round(pct)));
}

/** Smart ordering: overdue deadlines -> active deadlines -> upcoming events -> done deadlines -> past events */
export function sortDeadlines(list, now = new Date()) {
  const arr = list || [];
  if (arr.length <= 1) return [...arr];
  const decorated = arr.map(e => {
    const dl = isDeadline(e);
    const u = getUrgency(e, now);
    const bucket = u === 'overdue' ? 0 : dl && u !== 'done' ? 1 : !dl && u !== 'past' ? 2 : u === 'done' ? 3 : 4;
    const prio = bucket <= 1 ? PRIORITY_RANK[getPriority(e)] : 0;
    const keyMs = bucket <= 1 ? deadlineTargetTime(e).getTime() : bucket === 3 ? new Date(e.completedAt || e.updatedAt || 0).getTime() : eventTime(e).getTime();
    return { e, bucket, prio, keyMs };
  });
  decorated.sort((a, b) => {
    if (a.bucket !== b.bucket) return a.bucket - b.bucket;
    if (a.bucket === 0) {
      const pr = b.prio - a.prio;
      if (pr !== 0) return pr;
      return a.keyMs - b.keyMs;
    }
    if (a.bucket === 1) {
      const dt = a.keyMs - b.keyMs;
      if (dt !== 0) return dt;
      return b.prio - a.prio;
    }
    if (a.bucket === 2) return a.keyMs - b.keyMs;
    return b.keyMs - a.keyMs;
  });
  return decorated.map(x => x.e);
}

export function filterEvents(list, { tab = 'todo', query = '', tag = '', now = new Date() } = {}) {
  const q = normalizeSearch(query);
  const tagNorm = normalizeSearch(tag);
  const nowMs = now.getTime();

  const matchesTab = e => {
    const dl = isDeadline(e);
    const u = getUrgency(e, now);
    if (tab === 'todo') return dl && !e.done;
    if (tab === 'overdue') return u === 'overdue';
    if (tab === 'week') {
      if (!dl || e.done) return false;
      const diff = deadlineTargetTime(e).getTime() - nowMs;
      return diff > 0 && diff <= 7 * DAY_MS;
    }
    if (tab === 'done') return dl && !!e.done;
    if (tab === 'events') return !dl;
    return true; // 'all'
  };

  return sortDeadlines(
    (list || []).filter(e => {
      if (!matchesTab(e)) return false;
      if (tagNorm && normalizeSearch(e.tag || '') !== tagNorm) return false;
      if (q) {
        const hay = normalizeSearch(`${e.name || ''} ${e.note || ''} ${e.tag || ''}`);
        if (!hay.includes(q)) return false;
      }
      return true;
    }),
    now,
  );
}

export function countByTabs(list, now = new Date()) {
  const counts = { todo: 0, overdue: 0, week: 0, done: 0, events: 0, all: (list || []).length };
  const nowMs = now.getTime();
  for (const e of list || []) {
    if (!isDeadline(e)) {
      counts.events++;
      continue;
    }
    if (e.done) {
      counts.done++;
      continue;
    }
    counts.todo++;
    const diff = deadlineTargetTime(e).getTime() - nowMs;
    if (diff <= 0) counts.overdue++;
    else if (diff <= 7 * DAY_MS) counts.week++;
  }
  return counts;
}

/** Build an O(T + S) index of completed Focus sessions and linked tasks keyed by String(eventId) */
export function buildFocusStatsIndex(tasks = [], sessions = []) {
  const taskToEvent = new Map();
  const byEvent = new Map();
  const ensure = evKey => {
    let entry = byEvent.get(evKey);
    if (!entry) {
      entry = { sessionsCount: 0, totalSec: 0, linkedTasksCount: 0 };
      byEvent.set(evKey, entry);
    }
    return entry;
  };

  for (const tk of tasks || []) {
    if (tk.eventId == null) continue;
    const evKey = String(tk.eventId);
    taskToEvent.set(String(tk.id), evKey);
    ensure(evKey).linkedTasksCount++;
  }

  for (const s of sessions || []) {
    if ((Number(s.mode) || 0) !== 0) continue;
    const dur = Number(s.durationSec) || 0;
    const directKey = s.eventId != null ? String(s.eventId) : null;
    const taskKey = s.taskId != null ? taskToEvent.get(String(s.taskId)) || null : null;
    if (directKey) {
      const entry = ensure(directKey);
      entry.sessionsCount++;
      entry.totalSec += dur;
    }
    if (taskKey && taskKey !== directKey) {
      const entry = ensure(taskKey);
      entry.sessionsCount++;
      entry.totalSec += dur;
    }
  }

  const out = new Map();
  for (const [evKey, v] of byEvent.entries()) {
    out.set(evKey, {
      sessionsCount: v.sessionsCount,
      totalMinutes: Math.round(v.totalSec / 60),
      linkedTasksCount: v.linkedTasksCount,
    });
  }
  return out;
}

/** Aggregate completed Focus sessions and linked tasks for a deadline */
export function getEventFocusStats(eventId, tasks = [], sessions = []) {
  const taskIds = new Set();
  for (const tk of tasks || []) {
    if (tk.eventId != null && sameId(tk.eventId, eventId)) taskIds.add(String(tk.id));
  }
  let sessionsCount = 0;
  let totalSec = 0;
  for (const s of sessions || []) {
    if ((Number(s.mode) || 0) !== 0) continue;
    const direct = s.eventId != null && sameId(s.eventId, eventId);
    const viaTask = s.taskId != null && taskIds.has(String(s.taskId));
    if (direct || viaTask) {
      sessionsCount++;
      totalSec += Number(s.durationSec) || 0;
    }
  }
  return {
    sessionsCount,
    totalMinutes: Math.round(totalSec / 60),
    linkedTasksCount: taskIds.size,
  };
}

/** Pick top N urgent incomplete deadlines for the compact strip in Pomodoro */
export function getNextUrgentDeadlines(list, now = new Date(), limit = 2) {
  return sortDeadlines(
    (list || []).filter(e => isDeadline(e) && !e.done),
    now,
  ).slice(0, limit);
}

/** Extract the first safe http(s) URL from a note string, or null */
export function extractSafeUrl(note) {
  const match = String(note || '').match(/https?:\/\/[^\s<>"']+/i);
  if (!match) return null;
  try {
    const url = new URL(match[0]);
    return url.protocol === 'http:' || url.protocol === 'https:' ? url.href : null;
  } catch {
    return null;
  }
}

/** Compute reminder trigger timestamp for an event and offset (minutes before target) */
export function reminderWindowMs(e, offsetMin, now = new Date()) {
  if (!e || !offsetMin || offsetMin <= 0) return null;
  if (isDeadline(e) && e.done) return null;
  let targetMs;
  if (e.time) {
    targetMs = eventTime(e).getTime();
  } else if (isDeadline(e)) {
    // All-day deadline: treat target as 23:59 of due date (or 09:00 for same-day <=120m alerts)
    const d = toDate(e.endDate || e.date);
    d.setHours(offsetMin <= 120 ? 9 : 23, offsetMin <= 120 ? 0 : 59, 0, 0);
    targetMs = d.getTime();
  } else {
    return null;
  }
  const diff = targetMs - now.getTime();
  if (diff <= 0 || diff > offsetMin * 6e4) return null;
  // Avoid firing a 3-day alert 5 minutes before due time if already inside a much tighter window? No, each offset fires once via reminded key.
  return { targetMs, diffMs: diff, hoursLeft: diff / HOUR_MS };
}
