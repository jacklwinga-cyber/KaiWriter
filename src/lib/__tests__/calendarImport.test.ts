import { describe, expect, it } from 'vitest';
import { calendarToIcs, localDate, mergeImported, parseIcs, type CalendarEvent } from '../calendar';

const ics = (...events: string[]) => ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Test//EN', ...events, 'END:VCALENDAR', ''].join('\r\n');
const pad = (n: number) => String(n).padStart(2, '0');
/** What a UTC moment looks like on this device, as the calendar stores it. */
const local = (iso: string) => { const d = new Date(iso); return `${localDate(d)}T${pad(d.getHours())}:${pad(d.getMinutes())}`; };
const NOW = new Date('2026-12-26T12:00:00Z');

describe('importing .ics files', () => {
  it('reads a Google Calendar export: UTC times, all-day events, folded lines and escapes', () => {
    const r = parseIcs(ics(
      'BEGIN:VEVENT', 'DTSTART:20270105T093000Z', 'DTEND:20270105T103000Z', 'UID:abc123@google.com', 'SUMMARY:Site visit\\, Patel kitchen',
      'LOCATION:12 High Street', 'DESCRIPTION:Bring the tile samples\\nand the quote', 'BEGIN:VALARM', 'ACTION:DISPLAY', 'TRIGGER:-PT30M', 'DESCRIPTION:Reminder', 'END:VALARM', 'END:VEVENT',
      'BEGIN:VEVENT', 'DTSTART;VALUE=DATE:20270110', 'DTEND;VALUE=DATE:20270112', 'UID:holiday@google.com', 'SUMMARY:Long weekend away with the', ' family', 'END:VEVENT',
    ), NOW);
    expect(r.events).toEqual([
      { id: 'abc123@google.com', title: 'Site visit, Patel kitchen', start: local('2027-01-05T09:30:00Z'), end: local('2027-01-05T10:30:00Z'), allDay: false, location: '12 High Street', notes: 'Bring the tile samples\nand the quote' },
      { id: 'holiday@google.com', title: 'Long weekend away with thefamily', start: '2027-01-10', end: '2027-01-11', allDay: true, location: '', notes: '' },
    ]);
  });

  it('converts Outlook (Windows zone names) and Apple (IANA zones) times', () => {
    const r = parseIcs(ics(
      'BEGIN:VTIMEZONE', 'TZID:GMT Standard Time', 'BEGIN:STANDARD', 'DTSTART:16010101T020000', 'END:STANDARD', 'END:VTIMEZONE',
      'BEGIN:VEVENT', 'UID:outlook-1', 'DTSTART;TZID=GMT Standard Time:20270701T090000', 'DTEND;TZID=GMT Standard Time:20270701T100000', 'SUMMARY:Summer meeting', 'END:VEVENT',
      'BEGIN:VEVENT', 'UID:apple-1', 'DTSTART;TZID=America/New_York:20270115T140000', 'DURATION:PT1H30M', 'SUMMARY:Call with US supplier', 'END:VEVENT',
      'BEGIN:VEVENT', 'UID:odd-zone', 'DTSTART;TZID=Somewhere Unknown:20270115T140000', 'SUMMARY:Unknown zone', 'END:VEVENT',
    ), NOW);
    // 09:00 in London in July is 08:00 UTC (British Summer Time); 14:00 in New York in January is 19:00 UTC.
    expect(r.events[0]).toMatchObject({ start: local('2027-07-01T08:00:00Z'), end: local('2027-07-01T09:00:00Z') });
    expect(r.events[1]).toMatchObject({ start: local('2027-01-15T19:00:00Z'), end: local('2027-01-15T20:30:00Z') });
    expect(r.events[2]).toMatchObject({ start: '2027-01-15T14:00' });
    expect(r.zoneGuessed).toBe(1);
  });

  it('expands repeating events, skips excluded and cancelled dates, and uses edited single dates', () => {
    const r = parseIcs(ics(
      'BEGIN:VEVENT', 'UID:weekly', 'DTSTART:20270104T090000Z', 'DTEND:20270104T093000Z', 'RRULE:FREQ=WEEKLY;BYDAY=MO,WE;COUNT=6', 'EXDATE:20270106T090000Z', 'SUMMARY:Team stand-up', 'END:VEVENT',
      'BEGIN:VEVENT', 'UID:weekly', 'RECURRENCE-ID:20270111T090000Z', 'DTSTART:20270111T110000Z', 'DTEND:20270111T113000Z', 'SUMMARY:Team stand-up (moved)', 'END:VEVENT',
      'BEGIN:VEVENT', 'UID:gone', 'DTSTART:20270104T090000Z', 'STATUS:CANCELLED', 'SUMMARY:Cancelled', 'END:VEVENT',
    ), NOW);
    expect(r.events.map((e) => e.title)).toEqual(['Team stand-up', 'Team stand-up (moved)', 'Team stand-up', 'Team stand-up', 'Team stand-up']);
    expect(r.events[1].start).toBe(local('2027-01-11T11:00:00Z'));
    expect(r.repeating).toBe(1);
    expect(r.skippedReasons).toEqual(['1 cancelled']);
  });

  it('limits never-ending repeats to two years ahead and says so', () => {
    const r = parseIcs(ics('BEGIN:VEVENT', 'UID:daily', 'DTSTART;VALUE=DATE:20270101', 'RRULE:FREQ=DAILY', 'SUMMARY:Daily check', 'END:VEVENT'), NOW);
    expect(r.events.length).toBe(500);
    expect(r.truncated).toBeGreaterThan(0);
  });

  it('round-trips KaiWriter’s own export, and importing twice updates instead of copying', () => {
    const mine: CalendarEvent[] = [{ id: 'job-1', title: 'Bathroom, final fix', start: '2027-02-03T08:00', end: '2027-02-03T16:00', allDay: false, location: 'Leeds', notes: 'Line one\nLine two' },
      { id: 'job-2', title: 'Holiday', start: '2027-08-02', end: '2027-08-06', allDay: true, location: '', notes: '' }];
    const back = parseIcs(calendarToIcs(mine), NOW).events;
    expect(back).toEqual(mine);
    const once = mergeImported([], back);
    const twice = mergeImported(once.events, back);
    expect([once.added, twice.added, twice.updated, twice.events.length]).toEqual([2, 0, 2, 2]);
  });

  it('rejects files that are not calendars', () => {
    expect(() => parseIcs('hello', NOW)).toThrow(/not a calendar/);
  });
});
