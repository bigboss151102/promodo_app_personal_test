/* Pure helpers for Pomodoro Long Break cycle progress & undoable reset */

export function getCycleProgress({ cycle = 0, longInterval = 4, cycleDone = false, modeIdx = 0 } = {}) {
  const total = Math.max(1, Math.round(Number(longInterval) || 4));
  const onLong = !!cycleDone && Number(modeIdx) === 2;
  const rawCycle = Math.max(0, Math.floor(Number(cycle) || 0));
  const current = onLong ? total : Math.min(rawCycle, total);
  const remaining = Math.max(0, total - current);
  return {
    current,
    total,
    remaining,
    onLong,
    hasProgress: current > 0,
  };
}

export const canResetCycle = state => getCycleProgress(state).hasProgress;

export function createCycleSnapshot({ cycle = 0, cycleDone = false, modeIdx = 0 } = {}) {
  return {
    cycle: Math.max(0, Math.floor(Number(cycle) || 0)),
    cycleDone: !!cycleDone,
    modeIdx: Number(modeIdx) || 0,
  };
}

export function restoreCycleSnapshot(snapshot, currentModeIdx = 0) {
  if (!snapshot) return { cycle: 0, cycleDone: false };
  const cycle = Math.max(0, Math.floor(Number(snapshot.cycle) || 0));
  const cycleDone = !!snapshot.cycleDone && Number(currentModeIdx) === 2;
  return { cycle, cycleDone };
}
