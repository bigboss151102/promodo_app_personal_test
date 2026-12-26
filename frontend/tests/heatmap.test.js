import { describe, it, expect } from 'vitest';
import { getDailyGoalProgress, heatmapLevel, buildFocusHeatmap } from '../src/lib/heatmap.js';

describe('getDailyGoalProgress', () => {
  const today = '2026-12-26';

  it('sums only Focus sessions for today and computes percentage & remaining minutes', () => {
    const sessions = [
      { mode: 0, date: today, durationSec: 1500 },
      { mode: 1, date: today, durationSec: 300 }, // short break ignored
      { mode: 2, date: today, durationSec: 900 }, // long break ignored
      { mode: 0, date: today, durationSec: 1800 },
      { mode: 0, date: '2026-12-25', durationSec: 3600 }, // yesterday ignored
    ];
    const progress = getDailyGoalProgress({ sessions, goalMinutes: 120, todayYmd: today });
    expect(progress).toEqual({
      enabled: true,
      focusSec: 3300,
      focusMin: 55,
      sessionCount: 2,
      goalMin: 120,
      pct: 46,
      reached: false,
      remainingMin: 65,
    });
  });

  it('caps pct at 100 and marks reached once target is met or exceeded', () => {
    const sessions = [
      { mode: 0, date: today, durationSec: 4500 },
      { mode: 0, date: today, durationSec: 3600 },
    ];
    const progress = getDailyGoalProgress({ sessions, goalMinutes: 120, todayYmd: today });
    expect(progress).toEqual({
      enabled: true,
      focusSec: 8100,
      focusMin: 135,
      sessionCount: 2,
      goalMin: 120,
      pct: 100,
      reached: true,
      remainingMin: 0,
    });
  });

  it('handles disabled goal (goalMinutes = 0) cleanly', () => {
    const sessions = [{ mode: 0, date: today, durationSec: 1500 }];
    const progress = getDailyGoalProgress({ sessions, goalMinutes: 0, todayYmd: today });
    expect(progress).toEqual({
      enabled: false,
      focusSec: 1500,
      focusMin: 25,
      sessionCount: 1,
      goalMin: 0,
      pct: 0,
      reached: false,
      remainingMin: 0,
    });
  });

  it('derives session date from endedAt when date field is absent', () => {
    const endedAt = new Date(2026, 11, 26, 14, 30, 0).toISOString();
    const progress = getDailyGoalProgress({
      sessions: [{ mode: 0, endedAt, durationSec: 1800 }],
      goalMinutes: 60,
      todayYmd: today,
    });
    expect(progress.focusSec).toBe(1800);
    expect(progress.sessionCount).toBe(1);
    expect(progress.pct).toBe(50);
    expect(progress.remainingMin).toBe(30);
  });
});

describe('heatmapLevel', () => {
  it('maps focusSec to intensity levels 0..4 relative to goalMinutes', () => {
    // goalMinutes = 120 -> targetSec = 7200; 35% = 2520; 65% = 4680
    expect(heatmapLevel(0, 120)).toBe(0);
    expect(heatmapLevel(-10, 120)).toBe(0);
    expect(heatmapLevel(1, 120)).toBe(1);
    expect(heatmapLevel(2519, 120)).toBe(1);
    expect(heatmapLevel(2520, 120)).toBe(2);
    expect(heatmapLevel(4679, 120)).toBe(2);
    expect(heatmapLevel(4680, 120)).toBe(3);
    expect(heatmapLevel(7199, 120)).toBe(3);
    expect(heatmapLevel(7200, 120)).toBe(4);
    expect(heatmapLevel(14400, 120)).toBe(4);
  });

  it('applies 30-minute floor and 120-minute fallback when goalMinutes is small or zero', () => {
    // Small goalMinutes = 10 -> floor at 30 min (1800s)
    expect(heatmapLevel(1800, 10)).toBe(4);
    expect(heatmapLevel(900, 10)).toBe(2); // 900 >= 630 (35%) and < 1170 (65%)

    // goalMinutes = 0 -> falls back to 120 min (7200s)
    expect(heatmapLevel(7200, 0)).toBe(4);
    expect(heatmapLevel(1800, 0)).toBe(1);
  });
});

describe('buildFocusHeatmap', () => {
  it('builds a 53x7 grid aligned to Monday weekStart with future cells masked', () => {
    // 2026-12-26 is Saturday; Mon-Sun week is 2026-12-21..2026-12-27 (Sun 2026-12-27 is future)
    const today = '2026-12-26';
    const sessions = [
      { mode: 0, date: '2026-12-26', durationSec: 7200 },
      { mode: 0, date: '2026-12-25', durationSec: 3600 },
      { mode: 0, date: '2026-12-25', durationSec: 1800 },
      { mode: 1, date: '2026-12-24', durationSec: 900 }, // break ignored
      { mode: 0, date: '2026-12-27', durationSec: 3600 }, // future ignored
      { mode: 0, date: '2025-01-01', durationSec: 9000 }, // before grid start ignored in stats
    ];

    const hm = buildFocusHeatmap({ sessions, weeks: 53, weekStart: 1, todayYmd: today, goalMinutes: 120 });
    expect(hm.weeks).toHaveLength(53);
    expect(hm.weeks.every(col => col.length === 7)).toBe(true);
    expect(hm.weekStart).toBe(1);
    expect(hm.startYmd).toBe('2025-12-22');
    expect(hm.endYmd).toBe(today);

    const lastCol = hm.weeks[52];
    expect(lastCol[0].date).toBe('2026-12-21');
    expect(lastCol[4]).toEqual({
      date: '2026-12-25',
      focusSec: 5400,
      focusCount: 2,
      level: 3,
      isFuture: false,
      isToday: false,
    });
    expect(lastCol[5]).toEqual({
      date: '2026-12-26',
      focusSec: 7200,
      focusCount: 1,
      level: 4,
      isFuture: false,
      isToday: true,
    });
    expect(lastCol[6]).toEqual({
      date: '2026-12-27',
      focusSec: 0,
      focusCount: 0,
      level: 0,
      isFuture: true,
      isToday: false,
    });

    expect(hm.activeDays).toBe(2);
    expect(hm.totalFocusSec).toBe(12600);
    expect(hm.bestDay).toEqual({ date: '2026-12-26', focusSec: 7200 });
    expect(hm.goalReachedDays).toBe(1);
  });

  it('supports Sunday weekStart (0) and prevents overlapping month labels', () => {
    // 2026-12-26 is Saturday; Sun-Sat week is 2026-12-20..2026-12-26 (no future days)
    const hm = buildFocusHeatmap({ sessions: [], weeks: 53, weekStart: 0, todayYmd: '2026-12-26', goalMinutes: 120 });
    expect(hm.weekStart).toBe(0);
    expect(hm.weeks[52][0].date).toBe('2026-12-20');
    expect(hm.weeks[52][6].date).toBe('2026-12-26');
    expect(hm.weeks[52][6].isToday).toBe(true);
    expect(hm.weeks[52].some(c => c.isFuture)).toBe(false);
    expect(hm.bestDay).toBeNull();
    expect(hm.activeDays).toBe(0);

    // Month labels must be at least 2 columns apart and strictly increasing
    expect(hm.months.length).toBeGreaterThanOrEqual(12);
    for (let i = 1; i < hm.months.length; i++) {
      expect(hm.months[i].col - hm.months[i - 1].col).toBeGreaterThanOrEqual(2);
    }

    // Check tight initial partial month (col 0 = 2025-12-29, col 1 = 2026-01-05 -> < 2 cols apart)
    const tight = buildFocusHeatmap({ sessions: [], weeks: 8, weekStart: 1, todayYmd: '2026-02-20', goalMinutes: 120 });
    expect(tight.startYmd).toBe('2025-12-29');
    for (let i = 1; i < tight.months.length; i++) {
      expect(tight.months[i].col - tight.months[i - 1].col).toBeGreaterThanOrEqual(2);
    }
    expect(tight.months[0]).toEqual({ col: 1, month: 0, year: 2026 });
  });
});
