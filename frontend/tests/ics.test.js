import { describe, it, expect } from 'vitest';
import { escapeIcsText, buildIcsContent } from '../src/lib/ics.js';

describe('iCalendar (.ics) exporter', () => {
  it('escapes RFC 5545 reserved characters properly', () => {
    expect(escapeIcsText('A, B; C\\D\nLine 2')).toBe('A\\, B\\; C\\\\D\\nLine 2');
  });

  it('builds valid VCALENDAR with CRLF, timed + all-day VEVENTs, priority, tags, notes and VALARMs', () => {
    const ics = buildIcsContent(
      [
        {
          id: 'dl-1',
          kind: 'deadline',
          name: 'Nộp báo cáo, cuối kỳ',
          date: '2026-12-22',
          time: '14:30',
          priority: 'high',
          tag: 'study',
          note: 'Nộp trên Classroom\nhttps://example.com',
          reminders: [1440, 120],
        },
        {
          id: 'dl-2',
          kind: 'deadline',
          name: 'All-day task',
          date: '2026-12-25',
          done: true,
        },
      ],
      new Date('2026-12-20T02:00:00Z'),
    );

    expect(ics.startsWith('BEGIN:VCALENDAR\r\n')).toBe(true);
    expect(ics.endsWith('END:VCALENDAR\r\n')).toBe(true);
    expect(ics).toContain('UID:timer-traker-dl-1@local\r\n');
    expect(ics).toContain('SUMMARY:Nộp báo cáo\\, cuối kỳ\r\n');
    expect(ics).toContain('DTSTART:20261222T143000\r\n');
    expect(ics).toContain('PRIORITY:1\r\n');
    expect(ics).toContain('CATEGORIES:study\r\n');
    expect(ics).toContain('DESCRIPTION:Nộp trên Classroom\\nhttps://example.com\r\n');
    expect(ics).toContain('TRIGGER:-P1D\r\n');
    expect(ics).toContain('TRIGGER:-PT2H\r\n');
    expect(ics).toContain('DTSTART;VALUE=DATE:20261225\r\n');
    expect(ics).toContain('DTEND;VALUE=DATE:20261226\r\n');
    expect(ics).toContain('STATUS:COMPLETED\r\n');
  });
});
