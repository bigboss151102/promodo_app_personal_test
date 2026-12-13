import { describe, it, expect } from 'vitest';
import { getPeriodRange, shiftAnchor, computeStreak, buildReportData, csvCell, sessionsToCsv } from '../src/lib/report.js';

describe('report period ranges', () => {
  it('computes week range respecting weekStart (Monday vs Sunday)', () => {
    // 2026-12-09 is Wednesday
    const monWeek = getPeriodRange('week', '2026-12-09', 1);
    expect(monWeek.startYmd).toBe('2026-12-07');
    expect(monWeek.endYmd).toBe('2026-12-13');
    expect(monWeek.buckets).toHaveLength(7);
    expect(monWeek.buckets[0].dow).toBe(1);
    expect(monWeek.buckets[6].dow).toBe(0);

    const sunWeek = getPeriodRange('week', '2026-12-09', 0);
    expect(sunWeek.startYmd).toBe('2026-12-06');
    expect(sunWeek.endYmd).toBe('2026-12-12');
    expect(sunWeek.buckets[0].dow).toBe(0);
    expect(sunWeek.buckets[6].dow).toBe(6);
  });

  it('computes month range including leap years and year range with 12 months', () => {
    const febLeap = getPeriodRange('month', '2024-02-15');
    expect(febLeap.startYmd).toBe('2024-02-01');
    expect(febLeap.endYmd).toBe('2024-02-29');
    expect(febLeap.buckets).toHaveLength(29);

    const year2026 = getPeriodRange('year', '2026-06-10');
    expect(year2026.startYmd).toBe('2026-01-01');
    expect(year2026.endYmd).toBe('2026-12-31');
    expect(year2026.buckets).toHaveLength(12);
    expect(year2026.buckets[0].key).toBe('2026-01');
    expect(year2026.buckets[11].key).toBe('2026-12');
  });

  it('shifts anchor cleanly across week, month, and year', () => {
    const w = shiftAnchor('week', '2026-12-09', -1);
    expect(getPeriodRange('week', w, 1).startYmd).toBe('2026-11-30');

    const m = shiftAnchor('month', '2026-01-31', 1);
    expect(getPeriodRange('month', m).startYmd).toBe('2026-02-01');

    const y = shiftAnchor('year', '2026-06-01', 1);
    expect(getPeriodRange('year', y).startYmd).toBe('2027-01-01');
  });
});

describe('report streak & aggregation', () => {
  it('computes active streak from today or yesterday and ignores break-only days', () => {
    const sessions = [
      { mode: 0, date: '2026-12-12', durationSec: 1500 },
      { mode: 0, date: '2026-12-11', durationSec: 1500 },
      { mode: 0, date: '2026-12-10', durationSec: 1500 },
      { mode: 1, date: '2026-12-09', durationSec: 300 }, // break only -> breaks streak
      { mode: 0, date: '2026-12-08', durationSec: 1500 },
    ];
    expect(computeStreak(sessions, '2026-12-12')).toBe(3);
    // Yesterday-only keeps ongoing streak until today finishes
    expect(computeStreak(sessions.slice(1), '2026-12-12')).toBe(2);
    // Gap of 2+ days resets streak to 0
    expect(computeStreak([{ mode: 0, date: '2026-12-10', durationSec: 1500 }], '2026-12-12')).toBe(0);
    expect(computeStreak([], '2026-12-12')).toBe(0);
  });

  it('aggregates KPIs, buckets, task breakdown, and completed tasks per period', () => {
    const sessions = [
      {
        id: 's1',
        mode: 0,
        durationSec: 1500,
        date: '2026-12-07',
        startedAt: '2026-12-07T02:00:00.000Z',
        endedAt: '2026-12-07T02:25:00.000Z',
        taskId: 't1',
        taskName: 'Ôn thi',
      },
      {
        id: 's2',
        mode: 1,
        durationSec: 300,
        date: '2026-12-07',
        startedAt: '2026-12-07T02:25:00.000Z',
        endedAt: '2026-12-07T02:30:00.000Z',
        taskId: 't1',
        taskName: 'Ôn thi',
      },
      {
        id: 's3',
        mode: 0,
        durationSec: 1800,
        date: '2026-12-09',
        startedAt: '2026-12-09T03:00:00.000Z',
        endedAt: '2026-12-09T03:30:00.000Z',
        taskId: 't1',
        taskName: 'Ôn thi',
      },
      {
        id: 's4',
        mode: 0,
        durationSec: 900,
        date: '2026-12-09',
        startedAt: '2026-12-09T04:00:00.000Z',
        endedAt: '2026-12-09T04:15:00.000Z',
        taskId: null,
        taskName: '',
      },
      {
        id: 's5',
        mode: 0,
        durationSec: 1500,
        date: '2026-11-28',
        startedAt: '2026-11-28T04:00:00.000Z',
        endedAt: '2026-11-28T04:25:00.000Z',
        taskId: 't2',
        taskName: 'Old month',
      },
    ];
    const tasks = [
      { id: 't1', name: 'Ôn thi', done: true, updatedAt: new Date(2026, 11, 9, 10, 0).toISOString() },
      { id: 't2', name: 'Old task', done: true, updatedAt: new Date(2026, 10, 28, 10, 0).toISOString() },
      { id: 't3', name: 'Pending', done: false, updatedAt: new Date(2026, 11, 9, 10, 0).toISOString() },
    ];

    const week = buildReportData({ sessions, tasks, period: 'week', anchorDate: '2026-12-09', weekStart: 1, todayYmd: '2026-12-09' });
    expect(week.totalFocusSec).toBe(4200);
    expect(week.sessionCount).toBe(3);
    expect(week.tasksDoneCount).toBe(1);
    expect(week.streak).toBe(1);
    expect(week.maxFocusSec).toBe(2700);
    expect(week.buckets[0].focusSec).toBe(1500);
    expect(week.buckets[0].breakSec).toBe(300);
    expect(week.buckets[2].focusSec).toBe(2700);
    expect(week.taskBreakdown.map(t => [t.taskName, t.focusSec, t.sessionCount])).toEqual([
      ['Ôn thi', 3300, 2],
      ['', 900, 1],
    ]);

    const year = buildReportData({ sessions, tasks, period: 'year', anchorDate: '2026-12-09', weekStart: 1, todayYmd: '2026-12-09' });
    expect(year.totalFocusSec).toBe(5700);
    expect(year.sessionCount).toBe(4);
    expect(year.tasksDoneCount).toBe(2);
    expect(year.avgUnit).toBe('month');
    expect(year.avgFocusSec).toBe(Math.round(5700 / 12));
    expect(year.buckets[10].focusSec).toBe(1500); // Nov
    expect(year.buckets[11].focusSec).toBe(4200); // Dec
  });

  it('preserves completed task count via taskDoneLog after tasks are cleared and computes elapsed average', () => {
    const sessions = [
      { id: 's1', mode: 0, durationSec: 1800, date: '2026-12-07', startedAt: '2026-12-07T02:00:00.000Z', endedAt: '2026-12-07T02:30:00.000Z' },
      { id: 's2', mode: 0, durationSec: 1800, date: '2026-12-09', startedAt: '2026-12-09T03:00:00.000Z', endedAt: '2026-12-09T03:30:00.000Z' },
    ];
    // t1 is still in tasks AND in taskDoneLog (deduped); t-cleared was removed by clearDoneTasks()
    const tasks = [{ id: 't1', name: 'Active done', done: true, updatedAt: new Date(2026, 11, 8, 9, 0).toISOString() }];
    const taskDoneLog = [
      { taskId: 't1', date: '2026-12-08', completedAt: new Date(2026, 11, 8, 9, 0).toISOString() },
      { taskId: 't-cleared', date: '2026-12-09', completedAt: new Date(2026, 11, 9, 10, 0).toISOString() },
    ];

    // Ongoing week (Mon Dec 7 -> Wed Dec 9 = 3 elapsed days)
    const ongoing = buildReportData({ sessions, tasks, taskDoneLog, period: 'week', anchorDate: '2026-12-09', weekStart: 1, todayYmd: '2026-12-09' });
    expect(ongoing.tasksDoneCount).toBe(2);
    expect(ongoing.avgUnit).toBe('day');
    expect(ongoing.avgFocusSec).toBe(1200); // 3600 / 3 elapsed days

    // Past week (all 7 days elapsed)
    const past = buildReportData({ sessions, tasks, taskDoneLog, period: 'week', anchorDate: '2026-12-09', weekStart: 1, todayYmd: '2026-12-20' });
    expect(past.avgFocusSec).toBe(Math.round(3600 / 7));

    // Future week (0 elapsed)
    const future = buildReportData({ sessions, tasks, taskDoneLog, period: 'week', anchorDate: '2026-12-21', weekStart: 1, todayYmd: '2026-12-09' });
    expect(future.avgFocusSec).toBe(0);
  });
});

describe('report CSV serialization', () => {
  it('escapes commas, quotes, and newlines per RFC 4180', () => {
    expect(csvCell('plain')).toBe('plain');
    expect(csvCell('a, b')).toBe('"a, b"');
    expect(csvCell('say "hi"')).toBe('"say ""hi"""');
    expect(csvCell('line1\nline2')).toBe('"line1\nline2"');
  });

  it('outputs UTF-8 BOM, Vietnamese characters, and chronological rows', () => {
    const start1 = new Date(2026, 11, 9, 9, 5, 0).toISOString();
    const end1 = new Date(2026, 11, 9, 9, 30, 0).toISOString();
    const start2 = new Date(2026, 11, 9, 10, 0, 0).toISOString();
    const end2 = new Date(2026, 11, 9, 10, 5, 0).toISOString();

    const csv = sessionsToCsv(
      [
        { id: 'b', mode: 1, durationSec: 300, date: '2026-12-09', startedAt: start2, endedAt: end2, taskName: '' },
        { id: 'a', mode: 0, durationSec: 1500, date: '2026-12-09', startedAt: start1, endedAt: end1, taskName: 'Học "Tiếng Việt", phần 1' },
      ],
      { modeLabels: ['Tập trung', 'Nghỉ ngắn', 'Nghỉ dài'], emptyTaskLabel: 'Không gắn công việc' },
    );

    expect(csv.startsWith('\uFEFF')).toBe(true);
    const lines = csv.slice(1).split('\r\n');
    expect(lines).toHaveLength(3);
    expect(lines[0]).toBe('Date,Start Time,End Time,Mode,Duration (min),Task Name,Session ID');
    expect(lines[1]).toBe('2026-12-09,09:05:00,09:30:00,Tập trung,25,"Học ""Tiếng Việt"", phần 1",a');
    expect(lines[2]).toBe('2026-12-09,10:00:00,10:05:00,Nghỉ ngắn,5,Không gắn công việc,b');
  });
});
