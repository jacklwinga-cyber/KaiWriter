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

/* ---------- Importing .ics files (Google, Apple, Outlook and other calendars) ---------- */

export interface IcsImport {
  events: CalendarEvent[];
  /** Events left out, with the reason, e.g. cancelled or unreadable. */
  skipped: number;
  skippedReasons: string[];
  /** Repeating events that were expanded into their individual dates. */
  repeating: number;
  /** Events whose time zone could not be recognised, read as this device's local time. */
  zoneGuessed: number;
  /** Repeats beyond the import window or the per-event cap that were not added. */
  truncated: number;
}

const MAX_IMPORT = 5000;
const MAX_REPEATS = 500;
/** Repeating events are added up to this many days ahead of today. */
const REPEAT_WINDOW_DAYS = 2 * 365;
/** Outlook writes Windows time zone names; these are the common ones. */
const WINDOWS_ZONES: Record<string, string> = {
  'GMT Standard Time': 'Europe/London', 'Greenwich Standard Time': 'Atlantic/Reykjavik', 'UTC': 'UTC', 'Coordinated Universal Time': 'UTC',
  'W. Europe Standard Time': 'Europe/Berlin', 'Romance Standard Time': 'Europe/Paris', 'Central Europe Standard Time': 'Europe/Budapest',
  'Central European Standard Time': 'Europe/Warsaw', 'E. Europe Standard Time': 'Europe/Chisinau', 'FLE Standard Time': 'Europe/Kiev',
  'GTB Standard Time': 'Europe/Bucharest', 'Russian Standard Time': 'Europe/Moscow', 'E. Africa Standard Time': 'Africa/Nairobi',
  'South Africa Standard Time': 'Africa/Johannesburg', 'W. Central Africa Standard Time': 'Africa/Lagos', 'Egypt Standard Time': 'Africa/Cairo',
  'Arabian Standard Time': 'Asia/Dubai', 'India Standard Time': 'Asia/Kolkata', 'China Standard Time': 'Asia/Shanghai', 'Tokyo Standard Time': 'Asia/Tokyo',
  'Singapore Standard Time': 'Asia/Singapore', 'AUS Eastern Standard Time': 'Australia/Sydney', 'New Zealand Standard Time': 'Pacific/Auckland',
  'Eastern Standard Time': 'America/New_York', 'Central Standard Time': 'America/Chicago', 'Mountain Standard Time': 'America/Denver',
  'Pacific Standard Time': 'America/Los_Angeles', 'Atlantic Standard Time': 'America/Halifax', 'E. South America Standard Time': 'America/Sao_Paulo',
};

const unescapeText = (s: string) => s.replace(/\\(\\|;|,|n|N)/g, (_m, c: string) => (c === 'n' || c === 'N' ? '\n' : c));
const pad = (n: number) => String(n).padStart(2, '0');
const localStamp = (d: Date) => `${localDate(d)}T${pad(d.getHours())}:${pad(d.getMinutes())}`;

interface Prop { name: string; params: Record<string, string>; value: string }
function parseLine(line: string): Prop | null {
  // NAME;PARAM=a;PARAM="b:c":value: the first colon outside quotes ends the name and parameters.
  let quoted = false, at = -1;
  for (let i = 0; i < line.length; i++) { const c = line[i]; if (c === '"') quoted = !quoted; else if (c === ':' && !quoted) { at = i; break; } }
  if (at < 0) return null;
  const [name, ...rest] = line.slice(0, at).split(';');
  const params: Record<string, string> = {};
  for (const r of rest) { const eq = r.indexOf('='); if (eq > 0) params[r.slice(0, eq).toUpperCase()] = r.slice(eq + 1).replace(/^"|"$/g, ''); }
  return { name: name.toUpperCase(), params, value: line.slice(at + 1) };
}

/** The offset of a time zone from UTC at a moment, in milliseconds, or null if the zone is unknown. */
function zoneOffset(ms: number, zone: string): number | null {
  try {
    const parts = new Intl.DateTimeFormat('en-GB', { timeZone: zone, hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit' }).formatToParts(new Date(ms));
    const v = (t: string) => Number(parts.find((p) => p.type === t)?.value);
    return Date.UTC(v('year'), v('month') - 1, v('day'), v('hour'), v('minute'), v('second')) - Math.floor(ms / 1000) * 1000;
  } catch { return null; }
}
const knownZone = (tzid: string) => {
  const name = tzid.replace(/^\/+/, '').trim();
  const zone = WINDOWS_ZONES[name] ?? name;
  return zoneOffset(Date.now(), zone) === null ? null : zone;
};

interface When { date: Date; allDay: boolean; guessed: boolean }
/** A DTSTART/DTEND value as a moment (timed) or a local date (all day). */
function readWhen(p: Prop): When | null {
  const m = /^(\d{4})(\d{2})(\d{2})(?:T(\d{2})(\d{2})(\d{2})?(Z)?)?$/.exec(p.value.trim());
  if (!m) return null;
  const [y, mo, d] = [Number(m[1]), Number(m[2]) - 1, Number(m[3])];
  if (m[4] === undefined || p.params.VALUE === 'DATE') return { date: new Date(y, mo, d, 12), allDay: true, guessed: false };
  const [h, mi, s] = [Number(m[4]), Number(m[5]), Number(m[6] ?? 0)];
  if (m[7]) return { date: new Date(Date.UTC(y, mo, d, h, mi, s)), allDay: false, guessed: false };
  const tzid = p.params.TZID;
  if (!tzid) return { date: new Date(y, mo, d, h, mi, s), allDay: false, guessed: false };
  const zone = knownZone(tzid);
  if (!zone) return { date: new Date(y, mo, d, h, mi, s), allDay: false, guessed: true };
  const wall = Date.UTC(y, mo, d, h, mi, s);
  let at = wall - (zoneOffset(wall, zone) ?? 0);
  at = wall - (zoneOffset(at, zone) ?? 0); // once more, for times near a clock change
  return { date: new Date(at), allDay: false, guessed: false };
}
function readDuration(v: string): number | null {
  const m = /^([+-])?P(?:(\d+)W)?(?:(\d+)D)?(?:T(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?)?$/.exec(v.trim());
  if (!m) return null;
  const ms = (((Number(m[2] ?? 0) * 7 + Number(m[3] ?? 0)) * 24 + Number(m[4] ?? 0)) * 60 + Number(m[5] ?? 0)) * 60_000 + Number(m[6] ?? 0) * 1000;
  return m[1] === '-' ? -ms : ms;
}

const DAY_CODES = ['SU', 'MO', 'TU', 'WE', 'TH', 'FR', 'SA'];
/** Start dates of a repeating event (FREQ DAILY, WEEKLY, MONTHLY or YEARLY with INTERVAL, COUNT, UNTIL and BYDAY for weeks). */
function repeats(start: Date, rule: string, until: number, exdates: Set<string>, keyOf: (d: Date) => string): { dates: Date[]; truncated: number } {
  const r = Object.fromEntries(rule.split(';').map((x) => x.split('=') as [string, string]).map(([k, v]) => [k.toUpperCase(), v ?? '']));
  const freq = r.FREQ, interval = Math.max(1, Number(r.INTERVAL) || 1);
  const count = r.COUNT ? Math.max(1, Number(r.COUNT)) : Infinity;
  const untilRule = r.UNTIL ? readWhen({ name: 'UNTIL', params: {}, value: r.UNTIL })?.date.getTime() ?? Infinity : Infinity;
  const stop = Math.min(until, untilRule + 1);
  const byDay = (r.BYDAY ?? '').split(',').map((d) => DAY_CODES.indexOf(d.slice(-2))).filter((d) => d >= 0);
  const dates: Date[] = []; let made = 0, truncated = 0;
  const push = (d: Date) => {
    if (made >= count) return false;
    made++;
    if (d.getTime() >= stop) { truncated += d.getTime() < untilRule ? 1 : 0; return false; }
    if (!exdates.has(keyOf(d))) { if (dates.length < MAX_REPEATS) dates.push(d); else truncated++; }
    return true;
  };
  if (!['DAILY', 'WEEKLY', 'MONTHLY', 'YEARLY'].includes(freq)) { push(start); return { dates, truncated }; }
  for (let step = 0; step < 5000 && made < count; step++) {
    const base = new Date(start);
    if (freq === 'DAILY') base.setDate(start.getDate() + step * interval);
    if (freq === 'WEEKLY') base.setDate(start.getDate() + step * interval * 7);
    if (freq === 'MONTHLY') { base.setDate(1); base.setMonth(start.getMonth() + step * interval); if (start.getDate() > new Date(base.getFullYear(), base.getMonth() + 1, 0).getDate()) continue; base.setDate(start.getDate()); }
    if (freq === 'YEARLY') { base.setFullYear(start.getFullYear() + step * interval); if (base.getMonth() !== start.getMonth()) continue; }
    if (base.getTime() >= stop) { if (Number.isFinite(count) || untilRule > until) truncated += base.getTime() < untilRule ? 1 : 0; break; }
    if (freq === 'WEEKLY' && byDay.length) {
      const weekStart = new Date(base); weekStart.setDate(base.getDate() - base.getDay());
      for (const wd of [...byDay].sort((a, b) => a - b)) {
        const d = new Date(weekStart); d.setDate(weekStart.getDate() + wd);
        if (d.getTime() < start.getTime()) continue;
        if (!push(d)) break;
      }
    } else if (!push(base)) break;
  }
  return { dates, truncated };
}

/**
 * Reads an .ics file exported from Google Calendar, Apple Calendar, Outlook or another calendar.
 * Times are converted to this device's time zone. Repeating events become one event per date
 * (up to two years ahead and 500 dates each). Cancelled events are left out. Ids come from the
 * file's UIDs, so importing the same file again updates events instead of adding copies.
 */
export function parseIcs(text: string, now = new Date()): IcsImport {
  if (text.length > 20_000_000) throw new Error('That calendar file is too large to import.');
  if (!/BEGIN:VCALENDAR/i.test(text)) throw new Error('That file is not a calendar (.ics) file.');
  const lines = text.replace(/\r\n[ \t]|\n[ \t]/g, '').split(/\r?\n/);
  const out: IcsImport = { events: [], skipped: 0, skippedReasons: [], repeating: 0, zoneGuessed: 0, truncated: 0 };
  const reasons = new Map<string, number>();
  const skip = (why: string) => { out.skipped++; reasons.set(why, (reasons.get(why) ?? 0) + 1); };
  const until = now.getTime() + REPEAT_WINDOW_DAYS * 86_400_000;
  const overrides = new Map<string, Prop[]>(); // edited single dates of a repeating event, by UID + RECURRENCE-ID
  const blocks: Prop[][] = [];
  let cur: Prop[] | null = null, depth = 0;
  for (const raw of lines) {
    const line = raw.trimEnd();
    if (/^BEGIN:VEVENT$/i.test(line)) { cur = []; depth = 0; continue; }
    if (!cur) continue;
    if (/^BEGIN:/i.test(line)) { depth++; continue; } // VALARM inside an event
    if (/^END:VEVENT$/i.test(line)) { blocks.push(cur); cur = null; continue; }
    if (/^END:/i.test(line)) { depth--; continue; }
    if (depth > 0) continue;
    const p = parseLine(line);
    if (p) cur.push(p);
  }
  const get = (b: Prop[], n: string) => b.find((p) => p.name === n);
  for (const b of blocks) {
    const rid = get(b, 'RECURRENCE-ID'), uid = get(b, 'UID')?.value;
    if (rid && uid) { const w = readWhen(rid); if (w) overrides.set(`${uid}|${w.date.getTime()}`, b); }
  }
  const toEvent = (b: Prop[], id: string, startAt: When, shift = 0): CalendarEvent | null => {
    const dtend = get(b, 'DTEND'), dur = get(b, 'DURATION');
    const s = new Date(startAt.date.getTime() + shift);
    let e: Date;
    const endW = dtend ? readWhen(dtend) : null;
    if (endW) e = new Date(endW.date.getTime() + shift);
    else if (dur && readDuration(dur.value) !== null) e = new Date(s.getTime() + readDuration(dur.value)!);
    else e = new Date(s.getTime() + (startAt.allDay ? 86_400_000 : 0));
    if (startAt.allDay) {
      const last = new Date(e); last.setDate(last.getDate() - 1); // .ics all-day ends are the day after
      const end = last.getTime() < s.getTime() ? s : last;
      return { id, title: unescapeText(get(b, 'SUMMARY')?.value ?? '').trim().slice(0, 200) || 'Untitled event', start: localDate(s), end: localDate(end), allDay: true, location: unescapeText(get(b, 'LOCATION')?.value ?? '').slice(0, 300), notes: unescapeText(get(b, 'DESCRIPTION')?.value ?? '').slice(0, 5000) };
    }
    const end = e.getTime() < s.getTime() ? s : e;
    return { id, title: unescapeText(get(b, 'SUMMARY')?.value ?? '').trim().slice(0, 200) || 'Untitled event', start: localStamp(s), end: localStamp(end), allDay: false, location: unescapeText(get(b, 'LOCATION')?.value ?? '').slice(0, 300), notes: unescapeText(get(b, 'DESCRIPTION')?.value ?? '').slice(0, 5000) };
  };
  for (const b of blocks) {
    if (get(b, 'RECURRENCE-ID')) continue; // used as an override above
    if ((get(b, 'STATUS')?.value ?? '').toUpperCase() === 'CANCELLED') { skip('cancelled'); continue; }
    const dt = get(b, 'DTSTART'), start = dt ? readWhen(dt) : null;
    if (!start) { skip('no readable start date'); continue; }
    if (start.guessed) out.zoneGuessed++;
    const uid = (get(b, 'UID')?.value ?? '').replace(/@kaiwriter\.local$/, '') || `ics-${b.map((p) => p.value).join('|').length}-${start.date.getTime()}`;
    const rule = get(b, 'RRULE')?.value;
    if (!rule) { const ev = toEvent(b, uid.slice(0, 200), start); if (ev) out.events.push(ev); continue; }
    out.repeating++;
    const keyOf = (d: Date) => String(d.getTime());
    const ex = new Set<string>();
    for (const p of b.filter((x) => x.name === 'EXDATE')) for (const v of p.value.split(',')) { const w = readWhen({ ...p, value: v }); if (w) ex.add(keyOf(w.date)); }
    const { dates, truncated } = repeats(start.date, rule, until, ex, keyOf);
    out.truncated += truncated;
    for (const d of dates) {
      const o = overrides.get(`${uid}|${d.getTime()}`);
      const id = `${uid}#${start.allDay ? localDate(d) : d.toISOString()}`.slice(0, 220);
      if (o) {
        if ((get(o, 'STATUS')?.value ?? '').toUpperCase() === 'CANCELLED') continue;
        const os = get(o, 'DTSTART'), ow = os ? readWhen(os) : null;
        const ev = ow ? toEvent(o, id, ow) : null;
        if (ev) out.events.push(ev);
      } else {
        const ev = toEvent(b, id, start, d.getTime() - start.date.getTime());
        if (ev) out.events.push(ev);
      }
    }
  }
  if (out.events.length > MAX_IMPORT) { out.truncated += out.events.length - MAX_IMPORT; out.events = out.events.slice(0, MAX_IMPORT); }
  out.skippedReasons = [...reasons].map(([why, n]) => `${n} ${why}`);
  validateCalendarEvents(out.events);
  return out;
}

/** Adds imported events to the calendar: an event with the same id is replaced, never duplicated. */
export function mergeImported(existing: CalendarEvent[], imported: CalendarEvent[]): { events: CalendarEvent[]; added: number; updated: number } {
  const byId = new Map(existing.map((e) => [e.id, e]));
  let added = 0, updated = 0;
  for (const e of imported) { if (byId.has(e.id)) updated++; else added++; byId.set(e.id, e); }
  const events = [...byId.values()];
  if (events.length > MAX_IMPORT) throw new Error(`The calendar can hold up to ${MAX_IMPORT} events; this import would make ${events.length}.`);
  return { events, added, updated };
}
