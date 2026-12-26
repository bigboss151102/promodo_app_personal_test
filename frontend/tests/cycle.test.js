import { describe, it, expect } from 'vitest';
import { getCycleProgress, canResetCycle, createCycleSnapshot, restoreCycleSnapshot } from '../src/lib/cycle.js';

describe('Pomodoro cycle reset helpers', () => {
  it('reports no progress at 0/4 and hides quick cycle reset', () => {
    const p = getCycleProgress({ cycle: 0, longInterval: 4, cycleDone: false, modeIdx: 0 });
    expect(p).toEqual({ current: 0, total: 4, remaining: 4, onLong: false, hasProgress: false });
    expect(canResetCycle({ cycle: 0, longInterval: 4, cycleDone: false, modeIdx: 0 })).toBe(false);
  });

  it('tracks in-progress cycle counts accurately', () => {
    const p = getCycleProgress({ cycle: 3, longInterval: 4, cycleDone: false, modeIdx: 0 });
    expect(p).toEqual({ current: 3, total: 4, remaining: 1, onLong: false, hasProgress: true });
    expect(canResetCycle({ cycle: 3, longInterval: 4, cycleDone: false, modeIdx: 0 })).toBe(true);
  });

  it('treats completed cycle during Long Break as full progress (4/4)', () => {
    const p = getCycleProgress({ cycle: 0, longInterval: 4, cycleDone: true, modeIdx: 2 });
    expect(p).toEqual({ current: 4, total: 4, remaining: 0, onLong: true, hasProgress: true });
    expect(canResetCycle({ cycle: 0, longInterval: 4, cycleDone: true, modeIdx: 2 })).toBe(true);
  });

  it('clamps cycle when user lowers longInterval in settings', () => {
    const p = getCycleProgress({ cycle: 5, longInterval: 3, cycleDone: false, modeIdx: 0 });
    expect(p).toEqual({ current: 3, total: 3, remaining: 0, onLong: false, hasProgress: true });
  });

  it('creates and restores cycle snapshots cleanly for undo', () => {
    const snap = createCycleSnapshot({ cycle: 3, cycleDone: false, modeIdx: 0 });
    expect(restoreCycleSnapshot(snap, 0)).toEqual({ cycle: 3, cycleDone: false });

    const longSnap = createCycleSnapshot({ cycle: 0, cycleDone: true, modeIdx: 2 });
    expect(restoreCycleSnapshot(longSnap, 2)).toEqual({ cycle: 0, cycleDone: true });
    // If the user switched away from Long Break before clicking Undo, do not re-arm cycleDone
    expect(restoreCycleSnapshot(longSnap, 0)).toEqual({ cycle: 0, cycleDone: false });
  });
});
