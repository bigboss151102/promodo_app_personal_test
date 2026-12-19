import { describe, it, expect } from 'vitest';
import { detectPipSupport, buildPipSnapshot } from '../src/lib/pip.js';

describe('Picture-in-Picture helpers', () => {
  it('prefers Document PiP when window.documentPictureInPicture.requestWindow exists', () => {
    const win = { documentPictureInPicture: { requestWindow: () => {} } };
    expect(detectPipSupport(win, {})).toBe('document');
  });

  it('falls back to Canvas Video PiP when Document PiP is unavailable but Canvas captureStream + Video PiP exist', () => {
    function MockCanvas() {}
    MockCanvas.prototype.captureStream = () => {};
    const win = { HTMLCanvasElement: MockCanvas };
    const doc = { pictureInPictureEnabled: true };
    expect(detectPipSupport(win, doc)).toBe('canvas');
  });

  it('returns none when neither Document PiP nor Video PiP is supported', () => {
    expect(detectPipSupport({}, { pictureInPictureEnabled: false })).toBe('none');
    expect(detectPipSupport(null, null)).toBe('none');
  });

  it('formats timer snapshot accurately for running focus session with task', () => {
    const snap = buildPipSnapshot({
      modeIdx: 0,
      left: 754,
      total: 1500,
      running: true,
      cycle: 2,
      longInterval: 4,
      cycleDone: false,
      task: { name: 'Write unit tests', act: 1, est: 3 },
      labels: { mode: 'Focus', start: 'Start', pause: 'Pause', reset: 'Reset', noTask: 'No active task' },
    });
    expect(snap.timeText).toBe('12:34');
    expect(snap.progress).toBeCloseTo(746 / 1500, 4);
    expect(snap.running).toBe(true);
    expect(snap.paused).toBe(false);
    expect(snap.cycleText).toBe('2/4');
    expect(snap.taskName).toBe('Write unit tests');
    expect(snap.taskProgress).toBe('1/3');
    expect(snap.startLabel).toBe('Pause');
  });

  it('marks paused state and full cycle count during completed Long Break', () => {
    const snap = buildPipSnapshot({
      modeIdx: 2,
      left: 600,
      total: 900,
      running: false,
      cycle: 0,
      longInterval: 4,
      cycleDone: true,
      task: null,
      labels: { mode: 'Long Break', start: 'Start', pause: 'Pause', reset: 'Reset', noTask: 'No active task' },
    });
    expect(snap.timeText).toBe('10:00');
    expect(snap.paused).toBe(true);
    expect(snap.cycleText).toBe('4/4');
    expect(snap.taskName).toBe('');
    expect(snap.startLabel).toBe('Start');
  });
});
