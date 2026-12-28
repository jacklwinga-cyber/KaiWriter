import { describe, expect, it } from 'vitest';
import JSZip from 'jszip';
import { readCalendarFile } from '../calendarFile';

const ics = (uid: string, title: string, day: string) => ['BEGIN:VCALENDAR', 'VERSION:2.0', 'BEGIN:VEVENT', `UID:${uid}`, `DTSTART;VALUE=DATE:${day}`, `SUMMARY:${title}`, 'END:VEVENT', 'END:VCALENDAR', ''].join('\r\n');
const asFile = (name: string, bytes: Uint8Array | string) => {
  const buf = typeof bytes === 'string' ? new TextEncoder().encode(bytes) : bytes;
  return { name, size: buf.byteLength, arrayBuffer: async () => buf.slice().buffer, text: async () => new TextDecoder().decode(buf) };
};
const year = new Date().getFullYear() + 1;

describe('reading a calendar file', () => {
  it('reads a single .ics file', async () => {
    const r = await readCalendarFile(asFile('work.ics', ics('a@x', 'Site visit', `${year}0105`)));
    expect(r.calendars).toBe(1);
    expect(r.events.map((e) => e.title)).toEqual(['Site visit']);
  });

  it('reads the .zip that Google Calendar exports, with every calendar inside, without unzipping first', async () => {
    const zip = new JSZip();
    zip.file('person@gmail.com.ical/Work_abc.ics', ics('w@google.com', 'Quote for Patel', `${year}0201`));
    zip.file('person@gmail.com.ical/Family_def.ics', ics('f@google.com', 'Birthday', `${year}0302`));
    zip.file('__MACOSX/._Work_abc.ics', 'junk');
    zip.file('readme.txt', 'not a calendar');
    const r = await readCalendarFile(asFile('calendars.zip', await zip.generateAsync({ type: 'uint8array' })));
    expect(r.calendars).toBe(2);
    expect(r.events.map((e) => e.title).sort()).toEqual(['Birthday', 'Quote for Patel']);
  });

  it('explains a .zip with no calendars, and a file that is not a calendar', async () => {
    const zip = new JSZip(); zip.file('photo.txt', 'x');
    await expect(readCalendarFile(asFile('x.zip', await zip.generateAsync({ type: 'uint8array' })))).rejects.toThrow('no calendar (.ics) files');
    await expect(readCalendarFile(asFile('notes.ics', 'hello'))).rejects.toThrow('not a calendar');
  });

  it('refuses a file over 20 MB before reading it', async () => {
    await expect(readCalendarFile({ name: 'big.ics', size: 25_000_000, arrayBuffer: async () => new ArrayBuffer(0), text: async () => '' })).rejects.toThrow('too large');
  });
});
