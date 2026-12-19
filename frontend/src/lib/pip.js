/* Pure Picture-in-Picture (PiP) helpers: browser capability detection & timer snapshot formatting */
import { pad } from './date.js';

export function detectPipSupport(win = typeof window !== 'undefined' ? window : null, doc = typeof document !== 'undefined' ? document : null) {
  if (typeof win?.documentPictureInPicture?.requestWindow === 'function') return 'document';
  const canCanvas = typeof win?.HTMLCanvasElement !== 'undefined' && typeof win.HTMLCanvasElement.prototype?.captureStream === 'function';
  if (doc?.pictureInPictureEnabled && canCanvas) return 'canvas';
  return 'none';
}

export function buildPipSnapshot({ modeIdx, left, total, running, cycle, longInterval, cycleDone, task, labels }) {
  const safeTotal = Math.max(1, Number(total) || 1);
  const safeLeft = Math.max(0, Number(left) || 0);
  const n = Math.max(1, Number(longInterval) || 4);
  const onLong = !!cycleDone && modeIdx === 2;
  const doneCount = onLong ? n : Math.min(Math.max(0, Number(cycle) || 0), n);
  return {
    modeIdx,
    modeLabel: labels.mode,
    timeText: `${pad(Math.floor(safeLeft / 60))}:${pad(safeLeft % 60)}`,
    progress: Math.min(1, Math.max(0, 1 - safeLeft / safeTotal)),
    running: !!running,
    paused: !running && safeLeft < safeTotal,
    cycleDoneCount: doneCount,
    longInterval: n,
    cycleText: `${doneCount}/${n}`,
    taskName: task?.name || '',
    taskProgress: task ? `${task.act}/${task.est}` : '',
    startLabel: running ? labels.pause : labels.start,
    resetLabel: labels.reset,
    noTaskLabel: labels.noTask,
  };
}
