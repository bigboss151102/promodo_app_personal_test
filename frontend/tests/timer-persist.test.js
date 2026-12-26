import { describe, it, expect } from 'vitest';
import { TIMER_PRESETS, findMatchingPreset, serializeTimerState, reconcileTimerState, extendTimerState } from '../src/lib/timer-persist.js';

describe('TIMER_PRESETS and findMatchingPreset', () => {
  it('defines the four built-in presets', () => {
    expect(TIMER_PRESETS).toEqual([
      { id: 'classic', minutes: [25, 5, 15], longInterval: 4 },
      { id: 'deep', minutes: [50, 10, 20], longInterval: 4 },
      { id: 'ultradian', minutes: [90, 20, 30], longInterval: 2 },
      { id: 'sprint', minutes: [15, 3, 10], longInterval: 4 },
    ]);
  });

  it('matches each built-in preset and returns custom otherwise', () => {
    expect(findMatchingPreset([25, 5, 15], 4)).toBe('classic');
    expect(findMatchingPreset([50, 10, 20], 4)).toBe('deep');
    expect(findMatchingPreset([90, 20, 30], 2)).toBe('ultradian');
    expect(findMatchingPreset([15, 3, 10], 4)).toBe('sprint');

    expect(findMatchingPreset([25, 5, 15], 3)).toBe('custom');
    expect(findMatchingPreset([30, 5, 15], 4)).toBe('custom');
    expect(findMatchingPreset(null, 4)).toBe('custom');
    expect(findMatchingPreset([25, 5], 4)).toBe('custom');
  });
});

describe('serializeTimerState', () => {
  it('serializes running and paused timer snapshots compactly', () => {
    const runningSnap = serializeTimerState({
      modeIdx: 0,
      total: 1500,
      left: 900,
      running: true,
      endAt: 1_700_000_900_000,
      startedAt: '2026-12-26T08:00:00.000Z',
      savedAt: 1_700_000_000_000,
    });
    expect(runningSnap).toEqual({
      v: 1,
      modeIdx: 0,
      total: 1500,
      left: 900,
      running: true,
      endAt: 1_700_000_900_000,
      startedAt: '2026-12-26T08:00:00.000Z',
      savedAt: 1_700_000_000_000,
    });

    const pausedSnap = serializeTimerState({
      modeIdx: 1,
      total: 300,
      left: 120,
      running: false,
      endAt: 1_700_000_900_000,
      startedAt: '',
      savedAt: 1_700_000_000_000,
    });
    expect(pausedSnap).toEqual({
      v: 1,
      modeIdx: 1,
      total: 300,
      left: 120,
      running: false,
      endAt: null,
      startedAt: null,
      savedAt: 1_700_000_000_000,
    });
  });

  it('fills savedAt automatically when omitted', () => {
    const before = Date.now();
    const snap = serializeTimerState({ modeIdx: 0, total: 1500, left: 1000, running: false });
    const after = Date.now();
    expect(snap.savedAt).toBeGreaterThanOrEqual(before);
    expect(snap.savedAt).toBeLessThanOrEqual(after);
  });
});

describe('reconcileTimerState', () => {
  const BASE = Date.UTC(2026, 11, 26, 9, 0, 0);

  it('rejects missing, malformed, wrong-version, invalid-mode, invalid-total, and stale payloads', () => {
    expect(reconcileTimerState(null, { now: BASE })).toBeNull();
    expect(reconcileTimerState({ v: 2, modeIdx: 0, total: 1500, left: 500, running: false, savedAt: BASE }, { now: BASE })).toBeNull();
    expect(reconcileTimerState({ v: 1, modeIdx: 3, total: 1500, left: 500, running: false, savedAt: BASE }, { now: BASE })).toBeNull();
    expect(reconcileTimerState({ v: 1, modeIdx: -1, total: 1500, left: 500, running: false, savedAt: BASE }, { now: BASE })).toBeNull();
    expect(reconcileTimerState({ v: 1, modeIdx: 0, total: 0, left: 0, running: false, savedAt: BASE }, { now: BASE })).toBeNull();
    expect(reconcileTimerState({ v: 1, modeIdx: 0, total: 1500, left: 500, running: false, savedAt: BASE - 13 * 3600 * 1000 }, { now: BASE })).toBeNull();
  });

  it('reconciles paused state and ignores unstarted or zero-left paused states', () => {
    expect(reconcileTimerState({ v: 1, modeIdx: 0, total: 1500, left: 1500, running: false, savedAt: BASE - 5000 }, { now: BASE })).toBeNull();
    expect(reconcileTimerState({ v: 1, modeIdx: 0, total: 1500, left: 0, running: false, savedAt: BASE - 5000 }, { now: BASE })).toBeNull();

    const paused = reconcileTimerState(
      {
        v: 1,
        modeIdx: 2,
        total: 900,
        left: 412.4,
        running: false,
        startedAt: '2026-12-26T08:50:00.000Z',
        savedAt: BASE - 60_000,
      },
      { now: BASE },
    );
    expect(paused).toEqual({
      status: 'paused',
      modeIdx: 2,
      total: 900,
      left: 412,
      startedAt: '2026-12-26T08:50:00.000Z',
    });

    // Extended (+5m) while paused can yield left === total with startedAt set -> still restorable
    const extended = reconcileTimerState(
      {
        v: 1,
        modeIdx: 0,
        total: 1740,
        left: 1740,
        running: false,
        startedAt: '2026-12-26T08:55:00.000Z',
        savedAt: BASE - 30_000,
      },
      { now: BASE },
    );
    expect(extended).toEqual({
      status: 'paused',
      modeIdx: 0,
      total: 1740,
      left: 1740,
      startedAt: '2026-12-26T08:55:00.000Z',
    });
  });

  it('reconciles actively running state and clamps remaining seconds to total', () => {
    const endAt = BASE + 600_000; // 10 minutes left
    const res = reconcileTimerState(
      {
        v: 1,
        modeIdx: 0,
        total: 1500,
        left: 700,
        running: true,
        endAt,
        startedAt: '2026-12-26T08:45:00.000Z',
        savedAt: BASE - 100_000,
      },
      { now: BASE },
    );
    expect(res).toEqual({
      status: 'running',
      modeIdx: 0,
      total: 1500,
      left: 600,
      endAt,
      startedAt: '2026-12-26T08:45:00.000Z',
    });

    // Clock jump backward should not yield left > total
    const clamped = reconcileTimerState({ v: 1, modeIdx: 0, total: 1500, left: 1500, running: true, endAt: BASE + 2_000_000, savedAt: BASE }, { now: BASE });
    expect(clamped.left).toBe(1500);
  });

  it('marks recently finished running timer as completed within grace window', () => {
    const endAt = BASE - 45_000; // finished 45s ago (within 5m grace)
    const res = reconcileTimerState(
      {
        v: 1,
        modeIdx: 0,
        total: 1500,
        left: 60,
        running: true,
        endAt,
        startedAt: '2026-12-26T08:34:15.000Z',
        savedAt: BASE - 105_000,
      },
      { now: BASE },
    );
    expect(res).toEqual({
      status: 'completed',
      modeIdx: 0,
      total: 1500,
      startedAt: '2026-12-26T08:34:15.000Z',
      endedAt: new Date(endAt).toISOString(),
    });

    // Exact grace boundary -> completed; 1ms past -> expired
    const graceMs = 5 * 60 * 1000;
    const atBoundary = reconcileTimerState(
      { v: 1, modeIdx: 0, total: 1500, left: 10, running: true, endAt: BASE - graceMs, savedAt: BASE - graceMs - 1000 },
      { now: BASE },
    );
    expect(atBoundary.status).toBe('completed');

    const pastBoundary = reconcileTimerState(
      { v: 1, modeIdx: 0, total: 1500, left: 10, running: true, endAt: BASE - graceMs - 1, savedAt: BASE - graceMs - 1000 },
      { now: BASE },
    );
    expect(pastBoundary.status).toBe('expired');
  });

  it('rejects running state with missing endAt and supports serialize -> reconcile round-trip', () => {
    expect(reconcileTimerState({ v: 1, modeIdx: 0, total: 1500, left: 600, running: true, endAt: null, savedAt: BASE }, { now: BASE })).toBeNull();

    const snap = serializeTimerState({
      modeIdx: 1,
      total: 300,
      left: 180,
      running: true,
      endAt: BASE + 180_000,
      startedAt: '2026-12-26T08:58:00.000Z',
      savedAt: BASE,
    });
    const reconciled = reconcileTimerState(snap, { now: BASE + 30_000 });
    expect(reconciled).toEqual({
      status: 'running',
      modeIdx: 1,
      total: 300,
      left: 150,
      endAt: BASE + 180_000,
      startedAt: '2026-12-26T08:58:00.000Z',
    });
  });

  it('marks long-overdue running timer as expired outside grace window', () => {
    const endAt = BASE - 2 * 3600 * 1000; // finished 2h ago (still within 12h maxStaleMs)
    const res = reconcileTimerState(
      {
        v: 1,
        modeIdx: 0,
        total: 1500,
        left: 300,
        running: true,
        endAt,
        startedAt: '2026-12-26T06:35:00.000Z',
        savedAt: endAt - 300_000,
      },
      { now: BASE },
    );
    expect(res).toEqual({
      status: 'expired',
      modeIdx: 0,
      total: 1500,
      startedAt: '2026-12-26T06:35:00.000Z',
      endedAt: new Date(endAt).toISOString(),
    });
  });
});

describe('extendTimerState', () => {
  it('adds 5 minutes by default without increasing total when within total', () => {
    expect(extendTimerState({ left: 600, total: 1500 })).toEqual({
      left: 900,
      total: 1500,
      addedSec: 300,
    });
  });

  it('increases total when extended left exceeds total', () => {
    expect(extendTimerState({ left: 1400, total: 1500, addSec: 300 })).toEqual({
      left: 1700,
      total: 1700,
      addedSec: 300,
    });
  });

  it('clamps to maxTotalSec and reports exact addedSec', () => {
    expect(extendTimerState({ left: 10_700, total: 10_800, addSec: 300 })).toEqual({
      left: 10_800,
      total: 10_800,
      addedSec: 100,
    });
    expect(extendTimerState({ left: 10_800, total: 10_800, addSec: 300 })).toEqual({
      left: 10_800,
      total: 10_800,
      addedSec: 0,
    });
  });
});
