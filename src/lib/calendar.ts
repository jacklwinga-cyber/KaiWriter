import { getStorageOwner, storageKey } from './idb';

export interface CalendarEvent {
  id: string; title: string; start: string; end: string;
  location: string; notes: string; allDay: boolean;
}
export function validateCalendarEvents(value: unknown): CalendarEvent[] {
  if (!Array.isArray(value) || value.length > 5000) throw new Error('Invalid calendar data.');
  for (const e of value) {
    if (!e || ['id','title','start','end','location','notes'].some(k => typeof e[k] !== 'string') || typeof e.allDay !== 'boolean' || !e.title.trim() || !Number.isFinite(Date.parse(e.start)) || !Number.isFinite(Date.parse(e.end)) || Date.parse(e.end) < Date.parse(e.start)) throw new Error('An event has invalid details or dates.');
  }
  return value as CalendarEvent[];
}
export function loadCalendar(scope=getStorageOwner()): CalendarEvent[] {
  const raw = localStorage.getItem(storageKey('kaiwriter-calendar',scope));
  return raw ? validateCalendarEvents(JSON.parse(raw)) : [];
}
export function saveCalendar(events: CalendarEvent[],scope=getStorageOwner()): void {
  validateCalendarEvents(events);
  const json = JSON.stringify(events);
  if (json.length > 3_000_000) throw new Error('Calendar storage is full. Export your events first.');
  localStorage.setItem(storageKey('kaiwriter-calendar',scope), json);
}
export function localDate(date: Date): string {
  return `${date.getFullYear()}-${String(date.getMonth()+1).padStart(2,'0')}-${String(date.getDate()).padStart(2,'0')}`;
}
const escape = (s: string) => s.replace(/\\/g,'\\\\').replace(/\r?\n/g,'\\n').replace(/,/g,'\\,').replace(/;/g,'\\;');
function fold(line: string): string {
  const lines: string[] = []; let part = '';
  for (const char of line) { if (new TextEncoder().encode(part+char).length > 74) {lines.push(part);part=' ';} part+=char; }
  return [...lines,part].join('\r\n');
}
export function calendarToIcs(events: CalendarEvent[]): string {
  const stamp = (date: Date) => date.toISOString().replace(/[-:]/g,'').replace(/\.\d{3}Z$/,'Z');
  const lines = ['BEGIN:VCALENDAR','VERSION:2.0','PRODID:-//KaiWriter//Calendar//EN','CALSCALE:GREGORIAN'];
  for (const e of events) {
    lines.push('BEGIN:VEVENT',`UID:${escape(e.id)}@kaiwriter.local`,`DTSTAMP:${stamp(new Date())}`);
    if (e.allDay) {
      const end = new Date(`${e.end.slice(0,10)}T12:00:00`); end.setDate(end.getDate()+1);
      lines.push(`DTSTART;VALUE=DATE:${e.start.slice(0,10).replace(/-/g,'')}`,`DTEND;VALUE=DATE:${localDate(end).replace(/-/g,'')}`);
    } else lines.push(`DTSTART:${stamp(new Date(e.start))}`,`DTEND:${stamp(new Date(e.end))}`);
    lines.push(`SUMMARY:${escape(e.title)}`,`LOCATION:${escape(e.location)}`,`DESCRIPTION:${escape(e.notes)}`,'END:VEVENT');
  }
  return [...lines,'END:VCALENDAR',''].map(fold).join('\r\n');
}
