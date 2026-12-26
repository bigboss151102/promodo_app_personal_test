import { describe, it, expect } from 'vitest';
import {
  getEventKind,
  isDeadline,
  deadlineTargetTime,
  getUrgency,
  getTimeProgress,
  sortDeadlines,
  filterEvents,
  countByTabs,
  buildFocusStatsIndex,
  getEventFocusStats,
  getNextUrgentDeadlines,
  extractSafeUrl,
  reminderWindowMs,
} from '../src/lib/deadline.js';

const NOW = new Date(2026, 11, 20, 10, 0, 0); // 2026-12-20 10:00 local

describe('Deadline Pro domain logic', () => {
  it('classifies fixed holidays and explicit events as event, and custom items as deadline', () => {
    expect(getEventKind({ id: 1, fixed: true, name: 'Christmas', date: '2026-12-25' })).toBe('event');
    expect(getEventKind({ id: 'e1', kind: 'event', name: 'Birthday', date: '2026-12-22' })).toBe('event');
    expect(getEventKind({ id: 'd1', name: 'Legacy custom item', date: '2026-12-22' })).toBe('deadline');
    expect(isDeadline({ id: 'd2', kind: 'deadline', name: 'Report', date: '2026-12-22' })).toBe(true);
  });

  it('treats all-day deadline due today as expiring at 23:59:59, not overdue in the morning', () => {
    const dl = { id: 'd1', kind: 'deadline', name: 'Submit lab', date: '2026-12-20' };
    const target = deadlineTargetTime(dl);
    expect(target.getHours()).toBe(23);
    expect(target.getMinutes()).toBe(59);
    expect(getUrgency(dl, NOW)).toBe('critical');
  });

  it('computes urgency states accurately across overdue, critical, soon, normal, done and past events', () => {
    expect(getUrgency({ id: '1', kind: 'deadline', date: '2026-12-19' }, NOW)).toBe('overdue');
    expect(getUrgency({ id: '2', kind: 'deadline', date: '2026-12-20', time: '09:00' }, NOW)).toBe('overdue');
    expect(getUrgency({ id: '3', kind: 'deadline', date: '2026-12-20', time: '18:00' }, NOW)).toBe('critical');
    expect(getUrgency({ id: '4', kind: 'deadline', date: '2026-12-22' }, NOW)).toBe('soon');
    expect(getUrgency({ id: '5', kind: 'deadline', date: '2026-12-30' }, NOW)).toBe('normal');
    expect(getUrgency({ id: '6', kind: 'deadline', date: '2026-12-19', done: true }, NOW)).toBe('done');
    expect(getUrgency({ id: '7', kind: 'event', date: '2026-12-18' }, NOW)).toBe('past');
  });

  it('pins overdue incomplete deadlines first, followed by active deadlines, upcoming events, and completed items', () => {
    const items = [
      { id: 'done1', kind: 'deadline', name: 'Done', date: '2026-12-19', done: true, completedAt: '2026-12-19T12:00:00Z' },
      { id: 'ev1', kind: 'event', name: 'Holiday', date: '2026-12-25', fixed: true },
      { id: 'soon1', kind: 'deadline', name: 'Low prio', date: '2026-12-22', priority: 'low' },
      { id: 'soon2', kind: 'deadline', name: 'High prio', date: '2026-12-22', priority: 'high' },
      { id: 'overLow', kind: 'deadline', name: 'Overdue low', date: '2026-12-18', priority: 'low' },
      { id: 'overHigh', kind: 'deadline', name: 'Overdue high', date: '2026-12-19', priority: 'high' },
    ];
    const sorted = sortDeadlines(items, NOW).map(x => x.id);
    expect(sorted).toEqual(['overHigh', 'overLow', 'soon2', 'soon1', 'ev1', 'done1']);
  });

  it('filters by tab and supports Vietnamese accent-insensitive search', () => {
    const items = [
      { id: 'a', kind: 'deadline', name: 'Nộp Bệnh án Nội khoa', date: '2026-12-19', tag: 'study', note: 'Link classroom' },
      { id: 'b', kind: 'deadline', name: 'Ôn thi Ngoại', date: '2026-12-23', tag: 'exam' },
      { id: 'c', kind: 'deadline', name: 'Báo cáo tháng', date: '2026-12-31', tag: 'work' },
      { id: 'd', kind: 'deadline', name: 'Đã nộp bài', date: '2026-12-21', done: true },
      { id: 1, kind: 'event', fixed: true, name: 'Giáng sinh', date: '2026-12-25' },
    ];
    expect(countByTabs(items, NOW)).toEqual({ todo: 3, overdue: 1, week: 1, done: 1, events: 1, all: 5 });
    expect(filterEvents(items, { tab: 'overdue', now: NOW }).map(x => x.id)).toEqual(['a']);
    expect(filterEvents(items, { tab: 'week', now: NOW }).map(x => x.id)).toEqual(['b']);
    expect(filterEvents(items, { tab: 'done', now: NOW }).map(x => x.id)).toEqual(['d']);
    expect(filterEvents(items, { tab: 'events', now: NOW }).map(x => x.id)).toEqual([1]);
    expect(filterEvents(items, { tab: 'todo', query: 'benh an noi', now: NOW }).map(x => x.id)).toEqual(['a']);
    expect(filterEvents(items, { tab: 'todo', query: 'classroom', now: NOW }).map(x => x.id)).toEqual(['a']);
  });

  it('calculates time progress safely and aggregates Pomodoro focus stats per deadline', () => {
    const dl = {
      id: 'dl1',
      kind: 'deadline',
      date: '2026-12-22',
      time: '10:00',
      createdAt: new Date(2026, 11, 18, 10, 0, 0).toISOString(),
    };
    expect(getTimeProgress(dl, NOW)).toBe(50);
    expect(getTimeProgress({ ...dl, done: true }, NOW)).toBeNull();

    const tasks = [{ id: 't1', eventId: 'dl1', name: 'Write draft' }];
    const sessions = [
      { id: 's1', mode: 0, durationSec: 1500, taskId: 't1' },
      { id: 's2', mode: 0, durationSec: 1500, eventId: 'dl1' },
      { id: 's3', mode: 1, durationSec: 300, eventId: 'dl1' }, // break ignored
    ];
    expect(getEventFocusStats('dl1', tasks, sessions)).toEqual({ sessionsCount: 2, totalMinutes: 50, linkedTasksCount: 1 });
  });

  it('builds O(T + S) focus stats index matching getEventFocusStats without double counting', () => {
    const tasks = [
      { id: 't1', eventId: 'dl1', name: 'Draft' },
      { id: 't2', eventId: 42, name: 'Numeric event' },
    ];
    const sessions = [
      { id: 's1', mode: 0, durationSec: 1500, taskId: 't1', eventId: 'dl1' }, // both direct & viaTask -> count once
      { id: 's2', mode: 0, durationSec: 900, taskId: 't1' }, // viaTask only
      { id: 's3', mode: 0, durationSec: 1200, eventId: '42' }, // string/number id match
      { id: 's4', mode: 1, durationSec: 300, eventId: 'dl1' }, // break ignored
    ];
    const index = buildFocusStatsIndex(tasks, sessions);
    expect(index.get('dl1')).toEqual(getEventFocusStats('dl1', tasks, sessions));
    expect(index.get('dl1')).toEqual({ sessionsCount: 2, totalMinutes: 40, linkedTasksCount: 1 });
    expect(index.get('42')).toEqual(getEventFocusStats(42, tasks, sessions));
    expect(index.get('42')).toEqual({ sessionsCount: 1, totalMinutes: 20, linkedTasksCount: 1 });
  });

  it('orders past events newest-first and handles empty/single arrays in sortDeadlines', () => {
    expect(sortDeadlines([], NOW)).toEqual([]);
    const single = [{ id: 'only', kind: 'deadline', date: '2026-12-25' }];
    expect(sortDeadlines(single, NOW)).toEqual(single);
    const pastEvents = [
      { id: 'old1', kind: 'event', date: '2026-12-01' },
      { id: 'old2', kind: 'event', date: '2026-12-15' },
      { id: 'doneOld', kind: 'deadline', date: '2026-12-10', done: true, completedAt: '2026-12-10T10:00:00Z' },
      { id: 'doneNew', kind: 'deadline', date: '2026-12-11', done: true, completedAt: '2026-12-18T10:00:00Z' },
    ];
    expect(sortDeadlines(pastEvents, NOW).map(x => x.id)).toEqual(['doneNew', 'doneOld', 'old2', 'old1']);
  });

  it('picks next urgent deadlines, extracts safe URLs, and evaluates all-day + timed reminder windows', () => {
    const items = [
      { id: 'x1', kind: 'deadline', name: 'Far', date: '2026-12-30' },
      { id: 'x2', kind: 'deadline', name: 'Soon', date: '2026-12-21', time: '11:00' },
      { id: 'x3', kind: 'deadline', name: 'Done', date: '2026-12-19', done: true },
    ];
    expect(getNextUrgentDeadlines(items, NOW, 1).map(x => x.id)).toEqual(['x2']);
    expect(extractSafeUrl('Submit at https://classroom.google.com/c/123 ASAP')).toBe('https://classroom.google.com/c/123');
    expect(extractSafeUrl('javascript:alert(1)')).toBeNull();

    const timed = { id: 'r1', kind: 'deadline', name: 'Exam', date: '2026-12-20', time: '11:30' };
    expect(reminderWindowMs(timed, 120, NOW)).not.toBeNull();
    expect(reminderWindowMs(timed, 30, NOW)).toBeNull();

    const allDay = { id: 'r2', kind: 'deadline', name: 'Essay', date: '2026-12-21' };
    expect(reminderWindowMs(allDay, 2880, NOW)).not.toBeNull();
    expect(reminderWindowMs({ ...allDay, done: true }, 2880, NOW)).toBeNull();
  });
});
