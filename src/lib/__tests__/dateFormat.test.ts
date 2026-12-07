import { describe, expect, it } from 'vitest';
import { formatWordDate, normalizeDatePicture, showsTime } from '../dateFormat';

const when = new Date(2026, 11, 6, 7, 5, 9); // Sunday 6 December 2026, 07:05:09

describe('Word date-time pictures', () => {
  it('formats dates as Word does', () => {
    expect(formatWordDate(when, 'M/d/yyyy')).toBe('12/6/2026');
    expect(formatWordDate(when, 'dddd, MMMM d, yyyy')).toBe('Sunday, December 6, 2026');
    expect(formatWordDate(when, 'd-MMM-yy')).toBe('6-Dec-26');
    expect(formatWordDate(when, 'yyyy-MM-dd')).toBe('2026-12-06');
    expect(formatWordDate(when, 'MMM. d, yy')).toBe('Dec. 6, 26');
    expect(formatWordDate(when, 'h:mm:ss AM/PM')).toBe('7:05:09 AM');
    expect(formatWordDate(new Date(2026, 0, 1, 15, 0), 'HH:mm hh:mm am/pm')).toBe('15:00 03:00 pm');
    expect(formatWordDate(when, "'Day' d")).toBe('Day 6');
  });

  it('checks pictures and tells times apart', () => {
    expect(normalizeDatePicture('dddd, MMMM d')).toBe('dddd, MMMM d');
    expect(normalizeDatePicture('<script>')).toBe('dd/MM/yyyy');
    expect(normalizeDatePicture(3)).toBe('dd/MM/yyyy');
    expect(showsTime('MMMM d, yyyy')).toBe(false);
    expect(showsTime('h:mm AM/PM')).toBe(true);
  });
});

describe('UK dates by default', async () => {
  const { DATE_FORMATS, formatDate, formatDateTime } = await import('../dateFormat');
  it('uses day/month/year and a 24-hour clock', () => {
    const when = new Date(2026, 11, 6, 14, 5, 9);
    expect(DATE_FORMATS[0]).toBe('dd/MM/yyyy');
    expect(formatDate(when)).toBe('06/12/2026');
    expect(formatDateTime(when)).toBe('06/12/2026 14:05');
    expect(formatDate(new Date(2026, 0, 31))).toBe('31/01/2026');
  });
});
