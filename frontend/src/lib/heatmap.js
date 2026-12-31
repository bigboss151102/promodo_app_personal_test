/* Pure helpers for daily focus goal progress and activity heatmap aggregation */
import { ymd, toDate, addDays } from './date.js';
import { sessionDate } from './report.js';

export function getDailyGoalProgress({ sessions = [], goalMinutes = 120, todayYmd = ymd(new Date()) } = {}) {
  let focusSec = 0;
  let sessionCount = 0;
  for (const s of sessions) {
    if (s?.mode !== 0) continue;
    if (sessionDate(s) !== todayYmd) continue;
    focusSec += Math.max(0, Number(s.durationSec) || 0);
    sessionCount++;
  }

  const goalMin = Math.max(0, Math.round(Number(goalMinutes) || 0));
  const enabled = goalMin > 0;
  const targetSec = goalMin * 60;
  const focusMin = Math.round(focusSec / 60);
  const pct = enabled ? Math.min(100, Math.round((focusSec / targetSec) * 100)) : 0;
  const reached = enabled && focusSec >= targetSec;
  const remainingMin = enabled ? Math.max(0, Math.ceil((targetSec - focusSec) / 60)) : 0;

  return {
    enabled,
    focusSec,
    focusMin,
    sessionCount,
    goalMin,
    pct,
    reached,
    remainingMin,
  };
}

export function heatmapLevel(focusSec, goalMinutes = 120) {
  const sec = Number(focusSec) || 0;
  if (sec <= 0) return 0;
  const targetSec = Math.max(30, Number(goalMinutes) || 120) * 60;
  if (sec >= targetSec) return 4;
  if (sec >= targetSec * 0.65) return 3;
  if (sec >= targetSec * 0.35) return 2;
  return 1;
}

export function buildFocusHeatmap({ sessions = [], weeks = 53, weekStart = 1, todayYmd = ymd(new Date()), goalMinutes = 120 } = {}) {
  const weekCount = Math.max(1, Math.round(Number(weeks) || 53));
  const ws = weekStart === 0 ? 0 : 1;
  const goalMin = Math.max(0, Math.round(Number(goalMinutes) || 0));
  const goalSec = goalMin * 60;

  const dayMap = new Map();
  for (const s of sessions) {
    if (s?.mode !== 0) continue;
    const day = sessionDate(s);
    if (!day) continue;
    const dur = Math.max(0, Number(s.durationSec) || 0);
    const existing = dayMap.get(day);
    if (existing) {
      existing.focusSec += dur;
      existing.focusCount++;
    } else {
      dayMap.set(day, { focusSec: dur, focusCount: 1 });
    }
  }

  const today = toDate(todayYmd);
  const offset = (today.getDay() - ws + 7) % 7;
  const currentWeekStart = addDays(today, -offset);
  const gridStart = addDays(currentWeekStart, -(weekCount - 1) * 7);
  const startYmd = ymd(gridStart);

  const columns = [];
  const months = [];
  let activeDays = 0;
  let totalFocusSec = 0;
  let bestDay = null;
  let goalReachedDays = 0;
  let prevMonth = -1;

  for (let col = 0; col < weekCount; col++) {
    const colStart = addDays(gridStart, col * 7);
    const m = colStart.getMonth();
    const y = colStart.getFullYear();
    if (col === 0 || m !== prevMonth) {
      if (months.length > 0 && col - months[months.length - 1].col < 2) {
        months[months.length - 1] = { col, month: m, year: y };
      } else {
        months.push({ col, month: m, year: y });
      }
      prevMonth = m;
    }

    const cells = [];
    for (let row = 0; row < 7; row++) {
      const cellDate = addDays(colStart, row);
      const dateStr = ymd(cellDate);
      const isFuture = dateStr > todayYmd;
      const isToday = dateStr === todayYmd;
      const entry = isFuture ? null : dayMap.get(dateStr);
      const focusSec = entry ? entry.focusSec : 0;
      const focusCount = entry ? entry.focusCount : 0;
      const level = isFuture ? 0 : heatmapLevel(focusSec, goalMinutes);

      cells.push({
        date: dateStr,
        focusSec,
        focusCount,
        level,
        isFuture,
        isToday,
      });

      if (!isFuture && focusSec > 0) {
        activeDays++;
        totalFocusSec += focusSec;
        if (!bestDay || focusSec > bestDay.focusSec) {
          bestDay = { date: dateStr, focusSec };
        }
        if (goalSec > 0 && focusSec >= goalSec) {
          goalReachedDays++;
        }
      }
    }
    columns.push(cells);
  }

  return {
    weeks: columns,
    weekStart: ws,
    months,
    activeDays,
    totalFocusSec,
    bestDay,
    goalReachedDays,
    startYmd,
    endYmd: todayYmd,
  };
}
