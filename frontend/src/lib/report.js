/* Pure report aggregation, streak calculation, and RFC 4180 CSV export helpers */
import { pad, ymd, toDate, addDays } from './date.js';

const YMD_RE = /^\d{4}-\d{2}-\d{2}$/;

const toLocalMidnight = v => {
  if (typeof v === 'string' && YMD_RE.test(v)) return toDate(v);
  const d = v instanceof Date ? new Date(v.getTime()) : new Date(v || Date.now());
  return Number.isNaN(d.getTime()) ? toDate(ymd(new Date())) : new Date(d.getFullYear(), d.getMonth(), d.getDate());
};

export function sessionDate(s) {
  if (s?.date && YMD_RE.test(s.date)) return s.date;
  const d = new Date(s?.endedAt || s?.startedAt || '');
  return Number.isNaN(d.getTime()) ? '' : ymd(d);
}

const taskDoneDate = task => {
  const d = new Date(task?.updatedAt || task?.createdAt || '');
  return Number.isNaN(d.getTime()) ? '' : ymd(d);
};

export function getPeriodRange(period = 'week', anchor = new Date(), weekStart = 1) {
  const d = toLocalMidnight(anchor);
  if (period === 'year') {
    const y = d.getFullYear();
    const start = new Date(y, 0, 1);
    const end = new Date(y, 11, 31);
    const buckets = Array.from({ length: 12 }, (_, m) => ({
      key: `${y}-${pad(m + 1)}`,
      year: y,
      month: m,
      focusSec: 0,
      focusCount: 0,
      breakSec: 0,
    }));
    return { period, start, end, startYmd: ymd(start), endYmd: ymd(end), buckets };
  }
  if (period === 'month') {
    const y = d.getFullYear();
    const m = d.getMonth();
    const daysInMonth = new Date(y, m + 1, 0).getDate();
    const start = new Date(y, m, 1);
    const end = new Date(y, m, daysInMonth);
    const buckets = Array.from({ length: daysInMonth }, (_, i) => {
      const dayDate = new Date(y, m, i + 1);
      return {
        key: ymd(dayDate),
        date: dayDate,
        day: i + 1,
        focusSec: 0,
        focusCount: 0,
        breakSec: 0,
      };
    });
    return { period, start, end, startYmd: ymd(start), endYmd: ymd(end), buckets };
  }
  // 'week'
  const offset = (d.getDay() - weekStart + 7) % 7;
  const start = addDays(d, -offset);
  const end = addDays(start, 6);
  const buckets = Array.from({ length: 7 }, (_, i) => {
    const dayDate = addDays(start, i);
    return {
      key: ymd(dayDate),
      date: dayDate,
      dow: dayDate.getDay(),
      focusSec: 0,
      focusCount: 0,
      breakSec: 0,
    };
  });
  return { period: 'week', start, end, startYmd: ymd(start), endYmd: ymd(end), buckets };
}

export function shiftAnchor(period, anchor, step) {
  const d = toLocalMidnight(anchor);
  if (period === 'year') return new Date(d.getFullYear() + step, 0, 1);
  if (period === 'month') return new Date(d.getFullYear(), d.getMonth() + step, 1);
  return addDays(d, step * 7);
}

export function computeStreak(sessions = [], todayYmd = ymd(new Date())) {
  const focusDays = new Set();
  for (const s of sessions) {
    if (s?.mode !== 0) continue;
    const day = sessionDate(s);
    if (day) focusDays.add(day);
  }
  if (!focusDays.size) return 0;

  let cur = toLocalMidnight(todayYmd);
  if (!focusDays.has(ymd(cur))) {
    cur = addDays(cur, -1);
    if (!focusDays.has(ymd(cur))) return 0;
  }

  let streak = 0;
  while (focusDays.has(ymd(cur))) {
    streak++;
    cur = addDays(cur, -1);
  }
  return streak;
}

export function buildReportData({ sessions = [], tasks = [], period = 'week', anchorDate = new Date(), weekStart = 1, todayYmd = ymd(new Date()) }) {
  const range = getPeriodRange(period, anchorDate, weekStart);
  const bucketMap = new Map(range.buckets.map(b => [b.key, b]));

  const periodSessions = sessions
    .filter(s => {
      const day = sessionDate(s);
      return day && day >= range.startYmd && day <= range.endYmd;
    })
    .slice()
    .sort((a, b) => String(b.endedAt || b.startedAt || '').localeCompare(String(a.endedAt || a.startedAt || '')));

  let totalFocusSec = 0;
  let sessionCount = 0;
  const taskMap = new Map();

  for (const s of periodSessions) {
    const day = sessionDate(s);
    const dur = Math.max(0, Number(s.durationSec) || 0);
    const bucketKey = range.period === 'year' ? day.slice(0, 7) : day;
    const bucket = bucketMap.get(bucketKey);

    if (s.mode === 0) {
      totalFocusSec += dur;
      sessionCount++;
      if (bucket) {
        bucket.focusSec += dur;
        bucket.focusCount++;
      }
      const taskKey = s.taskId != null && s.taskId !== '' ? `id:${String(s.taskId)}` : s.taskName ? `name:${s.taskName}` : 'none';
      const existing = taskMap.get(taskKey);
      if (existing) {
        existing.focusSec += dur;
        existing.sessionCount++;
        if (!existing.taskName && s.taskName) existing.taskName = s.taskName;
      } else {
        taskMap.set(taskKey, {
          key: taskKey,
          taskId: s.taskId ?? null,
          taskName: s.taskName || '',
          focusSec: dur,
          sessionCount: 1,
        });
      }
    } else if (bucket) {
      bucket.breakSec += dur;
    }
  }

  const tasksDoneCount = tasks.filter(task => {
    if (!task?.done) return false;
    const doneDay = taskDoneDate(task);
    return doneDay && doneDay >= range.startYmd && doneDay <= range.endYmd;
  }).length;

  const taskBreakdown = Array.from(taskMap.values()).sort((a, b) => b.focusSec - a.focusSec || b.sessionCount - a.sessionCount);
  const maxFocusSec = range.buckets.reduce((max, b) => Math.max(max, b.focusSec), 0);
  const streak = computeStreak(sessions, todayYmd);

  return {
    ...range,
    totalFocusSec,
    sessionCount,
    streak,
    tasksDoneCount,
    maxFocusSec,
    taskBreakdown,
    periodSessions,
  };
}

export function csvCell(value) {
  const s = value == null ? '' : String(value);
  return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

export function formatLocalTime(iso) {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  return `${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;
}

export function sessionsToCsv(sessions = [], { modeLabels = ['Focus', 'Short Break', 'Long Break'], emptyTaskLabel = '' } = {}) {
  const header = ['Date', 'Start Time', 'End Time', 'Mode', 'Duration (min)', 'Task Name', 'Session ID'];
  const sorted = sessions.slice().sort((a, b) => String(a.startedAt || a.endedAt || '').localeCompare(String(b.startedAt || b.endedAt || '')));

  const rows = sorted.map(s => {
    const durMin = Math.round(((Number(s.durationSec) || 0) / 60) * 100) / 100;
    const modeLabel = modeLabels[s.mode] ?? String(s.mode ?? '');
    return [sessionDate(s), formatLocalTime(s.startedAt), formatLocalTime(s.endedAt), modeLabel, durMin, s.taskName || emptyTaskLabel, s.id ?? '']
      .map(csvCell)
      .join(',');
  });

  return '\uFEFF' + [header.map(csvCell).join(','), ...rows].join('\r\n');
}
