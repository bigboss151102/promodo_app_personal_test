/* Pure helpers for timer presets, persistence reconciliation, and live extension */

export const TIMER_PRESETS = [
  { id: 'classic', minutes: [25, 5, 15], longInterval: 4 },
  { id: 'deep', minutes: [50, 10, 20], longInterval: 4 },
  { id: 'ultradian', minutes: [90, 20, 30], longInterval: 2 },
  { id: 'sprint', minutes: [15, 3, 10], longInterval: 4 },
];

export function findMatchingPreset(minutes, longInterval) {
  if (!Array.isArray(minutes) || minutes.length < 3) return 'custom';
  const m0 = Number(minutes[0]);
  const m1 = Number(minutes[1]);
  const m2 = Number(minutes[2]);
  const li = Number(longInterval);
  const match = TIMER_PRESETS.find(p => p.minutes[0] === m0 && p.minutes[1] === m1 && p.minutes[2] === m2 && p.longInterval === li);
  return match ? match.id : 'custom';
}

export function serializeTimerState({ modeIdx, total, left, running, endAt, startedAt, savedAt } = {}) {
  const isRunning = !!running;
  return {
    v: 1,
    modeIdx,
    total,
    left,
    running: isRunning,
    endAt: isRunning ? (endAt ?? null) : null,
    startedAt: startedAt || null,
    savedAt: savedAt ?? Date.now(),
  };
}

export function reconcileTimerState(saved, { now = Date.now(), maxStaleMs = 12 * 3600 * 1000, maxAutoCompleteGraceMs = 5 * 60 * 1000 } = {}) {
  if (!saved || typeof saved !== 'object' || saved.v !== 1) return null;
  if (!Number.isInteger(saved.modeIdx) || saved.modeIdx < 0 || saved.modeIdx > 2) return null;
  if (!Number.isFinite(saved.total) || saved.total <= 0) return null;
  if (!Number.isFinite(saved.savedAt) || now - saved.savedAt > maxStaleMs) return null;

  if (!saved.running) {
    const isExtended = !!saved.startedAt && saved.left === saved.total;
    if (!Number.isFinite(saved.left) || saved.left <= 0 || (saved.left >= saved.total && !isExtended)) return null;
    return {
      status: 'paused',
      modeIdx: saved.modeIdx,
      total: saved.total,
      left: Math.max(1, Math.min(saved.total, Math.round(saved.left))),
      startedAt: saved.startedAt || null,
    };
  }

  if (!Number.isFinite(saved.endAt)) return null;
  const remainingSec = Math.round((saved.endAt - now) / 1000);
  if (remainingSec > 0) {
    return {
      status: 'running',
      modeIdx: saved.modeIdx,
      total: saved.total,
      left: Math.min(saved.total, remainingSec),
      endAt: saved.endAt,
      startedAt: saved.startedAt || null,
    };
  }

  const overdueMs = now - saved.endAt;
  const endedAt = new Date(saved.endAt).toISOString();
  if (overdueMs <= maxAutoCompleteGraceMs) {
    return {
      status: 'completed',
      modeIdx: saved.modeIdx,
      total: saved.total,
      startedAt: saved.startedAt || null,
      endedAt,
    };
  }

  return {
    status: 'expired',
    modeIdx: saved.modeIdx,
    total: saved.total,
    startedAt: saved.startedAt || null,
    endedAt,
  };
}

export function extendTimerState({ left, total, addSec = 300, maxTotalSec = 180 * 60 } = {}) {
  const curLeft = Math.max(0, Math.round(Number(left) || 0));
  const curTotal = Math.max(curLeft, Math.round(Number(total) || 0));
  const delta = Math.max(0, Math.round(Number(addSec) || 0));
  const cap = Math.max(curLeft, Math.round(Number(maxTotalSec) || 0));
  const nextLeft = Math.min(cap, curLeft + delta);
  const addedSec = nextLeft - curLeft;
  const nextTotal = Math.max(curTotal, nextLeft);
  return { left: nextLeft, total: nextTotal, addedSec };
}
