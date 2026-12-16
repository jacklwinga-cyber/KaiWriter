/**
 * KaiStudio calendars and planners. Each page is built from ordinary editable objects (rectangles,
 * lines and text in named groups), so a person can restyle, move or delete anything, and print
 * or export it like any other design. Dates are worked out here; nothing is fetched.
 */
import { ARTBOARD_PRESETS, makeShape, makeText, newArtboard, newDesign, nextArtboardX, withGroupBounds, PT_PER_MM, type Artboard, type Box, type Design, type DesignNode, type GroupNode, type TextNode } from './model';
import { newId } from '../brand/brandProfile';

// ---------- Dates ----------

export type WeekStart = 0 | 1; // 0 Sunday, 1 Monday
export type HolidayRegion = 'none' | 'england-wales' | 'scotland' | 'northern-ireland';
export const HOLIDAY_REGIONS: Array<[HolidayRegion, string]> = [
  ['none', 'None'], ['england-wales', 'UK bank holidays: England and Wales'], ['scotland', 'UK bank holidays: Scotland'], ['northern-ireland', 'UK bank holidays: Northern Ireland'],
];

const key = (y: number, m: number, d: number) => `${y}-${String(m + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
const dateOf = (k: string) => { const [y, m, d] = k.split('-').map(Number); return new Date(Date.UTC(y, m - 1, d)); };
const keyOf = (dt: Date) => key(dt.getUTCFullYear(), dt.getUTCMonth(), dt.getUTCDate());
const addDays = (k: string, n: number) => { const dt = dateOf(k); dt.setUTCDate(dt.getUTCDate() + n); return keyOf(dt); };
const weekday = (k: string) => dateOf(k).getUTCDay();
export const daysInMonth = (y: number, m: number) => new Date(Date.UTC(y, m + 1, 0)).getUTCDate();

/** Easter Sunday (Gregorian), as YYYY-MM-DD. */
export function easterSunday(y: number): string {
  const a = y % 19, b = Math.floor(y / 100), c = y % 100, d = Math.floor(b / 4), e = b % 4, f = Math.floor((b + 8) / 25), g = Math.floor((b - f + 1) / 3);
  const h = (19 * a + b - d - g + 15) % 30, i = Math.floor(c / 4), k = c % 4, l = (32 + 2 * e + 2 * i - h - k) % 7, m = Math.floor((a + 11 * h + 22 * l) / 451);
  const month = Math.floor((h + l - 7 * m + 114) / 31), day = ((h + l - 7 * m + 114) % 31) + 1;
  return key(y, month - 1, day);
}
const firstMonday = (y: number, m: number) => { let k = key(y, m, 1); while (weekday(k) !== 1) k = addDays(k, 1); return k; };
const lastMonday = (y: number, m: number) => { let k = key(y, m, daysInMonth(y, m)); while (weekday(k) !== 1) k = addDays(k, -1); return k; };

/**
 * UK bank holidays by the regular rules, with substitute weekdays when a fixed date falls at a
 * weekend. One-off holidays the government announces for a single year are not included.
 */
export function bankHolidays(y: number, region: HolidayRegion): Map<string, string> {
  const out = new Map<string, string>();
  if (region === 'none') return out;
  const fixed: Array<[string, string]> = [['New Year’s Day', key(y, 0, 1)]];
  if (region === 'scotland') fixed.push(['2nd January', key(y, 0, 2)]);
  if (region === 'northern-ireland') fixed.push(['St Patrick’s Day', key(y, 2, 17)], ['Battle of the Boyne', key(y, 6, 12)]);
  if (region === 'scotland') fixed.push(['St Andrew’s Day', key(y, 10, 30)]);
  fixed.push(['Christmas Day', key(y, 11, 25)], ['Boxing Day', key(y, 11, 26)]);
  const easter = easterSunday(y);
  out.set(addDays(easter, -2), 'Good Friday');
  if (region !== 'scotland') out.set(addDays(easter, 1), 'Easter Monday');
  out.set(firstMonday(y, 4), 'Early May bank holiday');
  out.set(lastMonday(y, 4), 'Spring bank holiday');
  out.set(region === 'scotland' ? firstMonday(y, 7) : lastMonday(y, 7), 'Summer bank holiday');
  const isWeekend = (k: string) => weekday(k) === 0 || weekday(k) === 6;
  // Fixed dates on a weekday keep their day; the rest move to the next free weekday, in order.
  for (const [name, k] of fixed) if (!isWeekend(k)) out.set(k, name);
  for (const [name, k] of fixed) {
    if (!isWeekend(k)) continue;
    let d = addDays(k, 1);
    while (isWeekend(d) || out.has(d)) d = addDays(d, 1);
    out.set(d, `${name} (substitute day)`);
  }
  return out;
}

/** ISO 8601 week number. */
export function isoWeek(k: string): number {
  const dt = dateOf(k), day = (dt.getUTCDay() + 6) % 7;
  dt.setUTCDate(dt.getUTCDate() - day + 3);
  const firstThursday = new Date(Date.UTC(dt.getUTCFullYear(), 0, 4));
  return 1 + Math.round(((dt.getTime() - firstThursday.getTime()) / 86400000 - 3 + ((firstThursday.getUTCDay() + 6) % 7)) / 7);
}

/** The weeks of a month as rows of seven day numbers (0 = a day of another month). */
export function monthWeeks(y: number, m: number, weekStart: WeekStart): number[][] {
  const lead = (weekday(key(y, m, 1)) - weekStart + 7) % 7, n = daysInMonth(y, m), cells: number[] = [];
  for (let i = 0; i < lead; i += 1) cells.push(0);
  for (let d = 1; d <= n; d += 1) cells.push(d);
  while (cells.length % 7) cells.push(0);
  const rows: number[][] = [];
  for (let i = 0; i < cells.length; i += 7) rows.push(cells.slice(i, i + 7));
  return rows;
}

const fmt = (locale: string, o: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat(locale, { timeZone: 'UTC', ...o });
export const monthName = (m: number, locale = 'en-GB') => fmt(locale, { month: 'long' }).format(new Date(Date.UTC(2021, m, 1)));
/** Weekday names in display order, starting on Sunday (0) or Monday (1). */
export function weekdayNames(weekStart: WeekStart, style: 'long' | 'short' | 'narrow' = 'short', locale = 'en-GB'): string[] {
  const f = fmt(locale, { weekday: style });
  return Array.from({ length: 7 }, (_, i) => f.format(new Date(Date.UTC(2021, 1, 7 + ((i + weekStart) % 7))))); // 7 Feb 2021 was a Sunday
}
/** A date written UK-style without commas ("Monday 4 January 2027"), whatever the browser's punctuation. */
const spaced = (locale: string, o: Intl.DateTimeFormatOptions, k: string) => fmt(locale, o).formatToParts(dateOf(k)).filter((p) => p.type !== 'literal').map((p) => p.value).join(' ');
const longDate = (k: string, locale: string) => spaced(locale, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }, k);
const shortDate = (k: string, locale: string) => fmt(locale, { day: 'numeric', month: 'short' }).format(dateOf(k));
/** The first day of the week that holds `k`. */
export function startOfWeek(k: string, weekStart: WeekStart): string { return addDays(k, -((weekday(k) - weekStart + 7) % 7)); }

// ---------- Look ----------

export interface CalendarTheme {
  primary: string; accent: string; ink: string; muted: string; line: string; tint: string;
  headFont: string; bodyFont: string; headWeight: number;
}
export const DEFAULT_THEME: CalendarTheme = {
  primary: '#1F3A5F', accent: '#C8553D', ink: '#1F2937', muted: '#64748B', line: '#CBD5E1', tint: '#F1F5F9', headFont: 'Inter', bodyFont: 'Inter', headWeight: 700,
};

export const PAGE_SIZES = ['a4', 'a4l', 'a5', 'a3', 'letter'] as const;
export type PageSize = typeof PAGE_SIZES[number];
const presetFor = (id: PageSize) => ARTBOARD_PRESETS.find((p) => p.id === id)!;

type Style = Partial<TextNode>;
const text = (th: CalendarTheme, s: string, box: Box, st: Style = {}, name?: string): TextNode => ({ ...makeText(s, box, { fontFamily: th.bodyFont, colour: th.ink, fontSize: 9, lineHeight: 1.15, ...st }), ...(name ? { name } : {}) });
const head = (th: CalendarTheme, s: string, box: Box, size: number, st: Style = {}, name?: string) => text(th, s, box, { fontFamily: th.headFont, fontWeight: th.headWeight, fontSize: size, lineHeight: 1.1, colour: th.primary, ...st }, name);
const rect = (box: Box, fill: string | null, stroke: string | null, name: string, strokeWidth = 0.75) => ({ ...makeShape('rect', box, fill, stroke), strokeWidth: stroke ? strokeWidth : 0, name });
const hline = (th: CalendarTheme, x: number, y: number, w: number, name = 'Line') => ({ ...makeShape('line', { x, y: y - 0.5, w, h: 1 }, null, th.line), strokeWidth: 0.5, name });
const box = (th: CalendarTheme, b: Box) => rect(b, null, th.muted, 'Tick box', 0.75);
const group = (name: string, children: DesignNode[], extra: Partial<GroupNode> = {}): GroupNode =>
  withGroupBounds({ id: newId(), type: 'group', name, x: 0, y: 0, w: 1, h: 1, rotation: 0, opacity: 1, children, collapsed: true, ...extra });
const mm = (n: number) => n * PT_PER_MM;

/** Ruled lines with optional tick boxes, filling `b`. */
function ruled(th: CalendarTheme, b: Box, gap: number, ticks = false, name = 'Lines'): GroupNode {
  const kids: DesignNode[] = [];
  for (let y = b.y + gap; y <= b.y + b.h + 0.01; y += gap) {
    if (ticks) {
      const s = Math.min(gap * 0.55, 9);
      kids.push(box(th, { x: b.x, y: y - s - 2, w: s, h: s }));
      kids.push(hline(th, b.x + s + 5, y, b.w - s - 5));
    } else kids.push(hline(th, b.x, y, b.w));
  }
  return group(name, kids);
}
/** A titled panel with ruled lines. */
function panel(th: CalendarTheme, title: string, b: Box, gap: number, ticks = false): GroupNode {
  const titleH = Math.max(12, gap);
  return group(title, [
    rect(b, null, th.line, 'Frame'),
    head(th, title, { x: b.x + 8, y: b.y + 6, w: b.w - 16, h: titleH }, Math.min(11, titleH * 0.8), {}, 'Heading'),
    ruled(th, { x: b.x + 8, y: b.y + 6 + titleH, w: b.w - 16, h: b.h - titleH - 12 }, gap, ticks),
  ]);
}

// ---------- Calendars ----------

export type CalendarLayout = 'months' | 'year';
export interface CalendarOptions {
  layout: CalendarLayout;
  year: number;
  /** First month shown, 0–11. */
  startMonth: number;
  /** Pages for a month-per-page calendar, 1–24. */
  months: number;
  weekStart: WeekStart;
  size: PageSize;
  /** A space for a picture above each month. */
  photo: boolean;
  holidays: HolidayRegion;
  weekNumbers: boolean;
  title: string;
  locale: string;
  theme: CalendarTheme;
}
export const defaultCalendarOptions = (now = new Date()): CalendarOptions => ({
  layout: 'months', year: now.getMonth() >= 9 ? now.getFullYear() + 1 : now.getFullYear(), startMonth: 0, months: 12, weekStart: 1, size: 'a4',
  photo: true, holidays: 'england-wales', weekNumbers: false, title: '', locale: 'en-GB', theme: DEFAULT_THEME,
});

const holidaysFor = (o: Pick<CalendarOptions, 'holidays'>, years: number[]) => {
  const all = new Map<string, string>();
  for (const y of new Set(years)) for (const [k, v] of bankHolidays(y, o.holidays)) all.set(k, v);
  return all;
};

/** A month grid (weekday heading and day cells) filling `b`. */
function monthGrid(o: CalendarOptions, y: number, m: number, b: Box, hol: Map<string, string>): GroupNode[] {
  const th = o.theme, weeks = monthWeeks(y, m, o.weekStart), names = weekdayNames(o.weekStart, b.w > mm(150) ? 'long' : 'short', o.locale);
  const wk = o.weekNumbers && o.weekStart === 1 ? Math.min(mm(8), b.w * 0.05) : 0;
  const cw = (b.w - wk) / 7, headH = Math.min(mm(8), b.h * 0.08), ch = (b.h - headH) / weeks.length;
  const headKids: DesignNode[] = names.map((n, i) => text(th, n, { x: b.x + wk + i * cw, y: b.y, w: cw, h: headH }, { fontSize: Math.min(10, cw * 0.16), fontWeight: 600, align: 'center', colour: th.muted }, n));
  const numSize = Math.max(7, Math.min(18, ch * 0.2, cw * 0.22)), noteSize = Math.max(6, Math.min(8, numSize * 0.55));
  const days: DesignNode[] = [], wkKids: DesignNode[] = [];
  weeks.forEach((row, r) => {
    const top = b.y + headH + r * ch;
    const first = row.find((d) => d > 0)!;
    if (wk) wkKids.push(text(th, String(isoWeek(key(y, m, first))), { x: b.x, y: top + 4, w: wk - 3, h: 10 }, { fontSize: noteSize + 1, colour: th.muted, align: 'right' }, 'Week number'));
    row.forEach((d, c) => {
      const cell: Box = { x: b.x + wk + c * cw, y: top, w: cw, h: ch };
      if (!d) { days.push(rect(cell, null, th.line, 'Empty day')); return; }
      const k = key(y, m, d), hName = hol.get(k), wd = weekday(k), weekend = wd === 0 || wd === 6;
      const kids: DesignNode[] = [
        rect(cell, weekend || hName ? th.tint : null, th.line, 'Cell'),
        text(th, String(d), { x: cell.x + 4, y: cell.y + 3, w: cw - 8, h: numSize * 1.3 }, { fontSize: numSize, fontWeight: 600, colour: hName ? th.accent : th.ink }, 'Date'),
      ];
      if (hName && ch > numSize * 2.4) kids.push(text(th, hName, { x: cell.x + 4, y: cell.y + 5 + numSize * 1.3, w: cw - 8, h: noteSize * 2.6 }, { fontSize: noteSize, colour: th.accent }, 'Holiday'));
      days.push(group(`${d} ${monthName(m, o.locale)}`, kids));
    });
  });
  return [group('Weekdays', headKids), ...(wkKids.length ? [group('Week numbers', wkKids)] : []), group('Days', days)];
}

function monthPage(o: CalendarOptions, y: number, m: number, hol: Map<string, string>, x: number): Artboard {
  const th = o.theme, p = presetFor(o.size), ab = newArtboard(p, `${monthName(m, o.locale)} ${y}`, x);
  const margin = mm(o.size === 'a5' ? 9 : 12), W = ab.w - margin * 2;
  const landscape = ab.w > ab.h;
  let top = margin;
  const kids: DesignNode[] = [];
  if (o.photo) {
    const ph: Box = landscape ? { x: margin, y: margin, w: W * 0.42, h: ab.h - margin * 2 } : { x: margin, y: margin, w: W, h: (ab.h - margin * 2) * 0.42 };
    kids.push(group('Photo area', [rect(ph, th.tint, null, 'Photo area: replace with your picture')], { collapsed: true }));
    if (!landscape) top = ph.y + ph.h + mm(6);
  }
  const left = o.photo && landscape ? margin + W * 0.42 + mm(8) : margin, width = o.photo && landscape ? W * 0.58 - mm(8) : W;
  const titleSize = Math.min(34, width * 0.07);
  kids.push(group('Heading', [
    head(th, monthName(m, o.locale), { x: left, y: top, w: width * 0.7, h: titleSize * 1.2 }, titleSize, {}, 'Month'),
    head(th, String(y), { x: left + width * 0.7, y: top + titleSize * 0.25, w: width * 0.3, h: titleSize }, titleSize * 0.6, { align: 'right', colour: th.accent }, 'Year'),
    ...(o.title ? [text(th, o.title, { x: left, y: top + titleSize * 1.25, w: width, h: 12 }, { fontSize: 9, colour: th.muted }, 'Title')] : []),
  ]));
  const gridTop = top + titleSize * 1.3 + (o.title ? 16 : 6);
  kids.push(...monthGrid(o, y, m, { x: left, y: gridTop, w: width, h: ab.h - margin - gridTop }, hol));
  ab.children = kids;
  return ab;
}

function yearPage(o: CalendarOptions, hol: Map<string, string>): Artboard {
  const th = o.theme, p = presetFor(o.size), ab = newArtboard(p, `${o.year} year planner`, 0);
  const margin = mm(o.size === 'a5' ? 9 : 12), landscape = ab.w > ab.h, cols = landscape ? 4 : 3, rows = 12 / cols;
  const titleSize = Math.min(40, ab.w * 0.06), top = margin + titleSize * 1.4 + (o.title ? 14 : 0);
  const kids: DesignNode[] = [group('Heading', [
    head(th, String(o.year), { x: margin, y: margin, w: ab.w - margin * 2, h: titleSize * 1.2 }, titleSize, {}, 'Year'),
    ...(o.title ? [text(th, o.title, { x: margin, y: margin + titleSize * 1.25, w: ab.w - margin * 2, h: 12 }, { fontSize: 9, colour: th.muted }, 'Title')] : []),
  ])];
  const gap = mm(5), cw = (ab.w - margin * 2 - gap * (cols - 1)) / cols, rh = (ab.h - margin - top - gap * (rows - 1)) / rows;
  const initials = weekdayNames(o.weekStart, 'narrow', o.locale);
  for (let i = 0; i < 12; i += 1) {
    const mIdx = (o.startMonth + i) % 12, y = o.year + Math.floor((o.startMonth + i) / 12);
    const bx = margin + (i % cols) * (cw + gap), by = top + Math.floor(i / cols) * (rh + gap);
    const nameH = Math.min(16, rh * 0.13), dw = cw / 7, dh = (rh - nameH * 1.9) / 6, size = Math.max(5.5, Math.min(9, dh * 0.55, dw * 0.5));
    const mk: DesignNode[] = [
      head(th, monthName(mIdx, o.locale), { x: bx, y: by, w: cw, h: nameH * 1.2 }, nameH * 0.8, {}, 'Month'),
      ...initials.map((n, c) => text(th, n, { x: bx + c * dw, y: by + nameH * 1.2, w: dw, h: nameH * 0.7 }, { fontSize: size * 0.9, align: 'center', colour: th.muted, fontWeight: 600 }, 'Weekday')),
    ];
    monthWeeks(y, mIdx, o.weekStart).forEach((row, r) => row.forEach((d, c) => {
      if (!d) return;
      const k = key(y, mIdx, d), wd = weekday(k), special = hol.has(k);
      mk.push(text(th, String(d), { x: bx + c * dw, y: by + nameH * 1.9 + r * dh, w: dw, h: dh }, { fontSize: size, align: 'center', colour: special ? th.accent : wd === 0 || wd === 6 ? th.muted : th.ink, fontWeight: special ? 700 : 400 }, special ? `${d}: ${hol.get(k)}` : String(d)));
    }));
    kids.push(group(`${monthName(mIdx, o.locale)} ${y}`, mk));
  }
  ab.children = kids;
  return ab;
}

/** A new calendar design: one month per page, or a year on one page. */
export function buildCalendar(opts: Partial<CalendarOptions> = {}): Design {
  const o = { ...defaultCalendarOptions(), ...opts, theme: { ...DEFAULT_THEME, ...opts.theme } };
  o.year = Math.max(1900, Math.min(2200, Math.round(o.year)));
  o.startMonth = Math.max(0, Math.min(11, Math.round(o.startMonth)));
  o.months = Math.max(1, Math.min(24, Math.round(o.months)));
  const count = o.layout === 'year' ? 12 : o.months;
  const hol = holidaysFor(o, Array.from({ length: count }, (_, i) => o.year + Math.floor((o.startMonth + i) / 12)));
  const name = o.layout === 'year' ? `${o.year} year planner` : `${o.months === 12 && o.startMonth === 0 ? o.year : `${monthName(o.startMonth, o.locale)} ${o.year}`} calendar`;
  const d = newDesign(o.title ? `${o.title} · ${name}` : name);
  d.artboards = [];
  if (o.layout === 'year') d.artboards.push(yearPage(o, hol));
  else for (let i = 0; i < o.months; i += 1) d.artboards.push(monthPage(o, o.year + Math.floor((o.startMonth + i) / 12), (o.startMonth + i) % 12, hol, nextArtboardX(d)));
  return d;
}

// ---------- Planners ----------

export type PlannerKind = 'weekly' | 'daily' | 'monthly' | 'todo' | 'habit' | 'meal';
export const PLANNER_KINDS: Array<[PlannerKind, string]> = [
  ['weekly', 'Weekly planner'], ['daily', 'Daily planner'], ['monthly', 'Monthly planner'], ['todo', 'To-do list'], ['habit', 'Habit tracker'], ['meal', 'Meal planner'],
];
export interface PlannerOptions {
  kind: PlannerKind;
  /** The first day (YYYY-MM-DD); weekly and meal pages start on the week holding it. */
  start: string;
  /** Pages: weeks, days or months depending on the kind (1–53). */
  pages: number;
  weekStart: WeekStart;
  size: PageSize;
  holidays: HolidayRegion;
  /** Daily planner hours, 0–23. */
  fromHour: number;
  toHour: number;
  title: string;
  locale: string;
  theme: CalendarTheme;
}
export const defaultPlannerOptions = (kind: PlannerKind = 'weekly', now = new Date()): PlannerOptions => ({
  kind, start: key(now.getFullYear(), now.getMonth(), now.getDate()), pages: 1, weekStart: 1, size: 'a4', holidays: 'england-wales', fromHour: 7, toHour: 20, title: '', locale: 'en-GB', theme: DEFAULT_THEME,
});

interface Page { ab: Artboard; m: number; W: number; th: CalendarTheme }
function page(o: PlannerOptions, name: string, x: number): Page {
  const ab = newArtboard(presetFor(o.size), name, x);
  return { ab, m: mm(o.size === 'a5' ? 9 : 12), W: ab.w - mm(o.size === 'a5' ? 18 : 24), th: o.theme };
}
/** The page heading; returns the y below it. */
function heading(pg: Page, title: string, sub: string): number {
  const { ab, m, W, th } = pg, size = Math.min(26, W * 0.055);
  ab.children.push(group('Heading', [
    head(th, title, { x: m, y: m, w: W, h: size * 1.2 }, size, {}, 'Title'),
    ...(sub ? [text(th, sub, { x: m, y: m + size * 1.25, w: W, h: 12 }, { fontSize: 9.5, colour: th.muted }, 'Subtitle')] : []),
    hline(th, m, m + size * 1.25 + (sub ? 16 : 4), W, 'Rule'),
  ]));
  return m + size * 1.25 + (sub ? 24 : 12);
}
const gapFor = (o: PlannerOptions) => (o.size === 'a5' ? mm(6) : mm(7));

function weeklyPage(o: PlannerOptions, start: string, hol: Map<string, string>, x: number): Artboard {
  const end = addDays(start, 6), pg = page(o, `Week of ${shortDate(start, o.locale)}`, x), { ab, m, W, th } = pg;
  const top = heading(pg, o.title || 'Weekly planner', `${longDate(start, o.locale)} – ${longDate(end, o.locale)}${o.weekStart === 1 ? ` · Week ${isoWeek(start)}` : ''}`);
  const gap = mm(4), cw = (W - gap) / 2, rh = (ab.h - m - top - gap * 3) / 4;
  for (let i = 0; i < 8; i += 1) {
    const b: Box = { x: m + (i % 2) * (cw + gap), y: top + Math.floor(i / 2) * (rh + gap), w: cw, h: rh };
    if (i === 7) { ab.children.push(panel(th, 'Notes', b, gapFor(o))); continue; }
    const k = addDays(start, i), h = hol.get(k);
    const p = panel(th, spaced(o.locale, { weekday: 'long', day: 'numeric', month: 'short' }, k), b, gapFor(o));
    if (h) p.children.push(text(th, h, { x: b.x + cw * 0.5, y: b.y + 8, w: cw * 0.5 - 8, h: 10 }, { fontSize: 7.5, colour: th.accent, align: 'right' }, 'Holiday'));
    ab.children.push(withGroupBounds(p));
  }
  return ab;
}

function dailyPage(o: PlannerOptions, day: string, hol: Map<string, string>, x: number): Artboard {
  const pg = page(o, shortDate(day, o.locale), x), { ab, m, W, th } = pg, h = hol.get(day);
  const top = heading(pg, longDate(day, o.locale), [o.title, h].filter(Boolean).join(' · '));
  const leftW = W * 0.55, gap = mm(5), rightX = m + leftW + gap, rightW = W - leftW - gap, bottom = ab.h - m;
  const from = Math.max(0, Math.min(23, Math.round(o.fromHour))), to = Math.max(from + 1, Math.min(24, Math.round(o.toHour)));
  const slotH = (bottom - top - 18) / (to - from), sched: DesignNode[] = [head(th, 'Schedule', { x: m, y: top, w: leftW, h: 14 }, 11, {}, 'Heading')];
  for (let hr = from; hr < to; hr += 1) {
    const y = top + 18 + (hr - from) * slotH;
    sched.push(text(th, `${String(hr).padStart(2, '0')}:00`, { x: m, y: y + 2, w: 34, h: 10 }, { fontSize: 8, colour: th.muted }, 'Time'));
    sched.push(hline(th, m + 36, y + slotH, leftW - 36, 'Slot'));
  }
  ab.children.push(group('Schedule', sched));
  const pr = (bottom - top) * 0.24, td = (bottom - top) * 0.44;
  ab.children.push(panel(th, 'Top three priorities', { x: rightX, y: top, w: rightW, h: pr }, (pr - 30) / 3, true));
  ab.children.push(panel(th, 'To do', { x: rightX, y: top + pr + gap, w: rightW, h: td }, gapFor(o), true));
  ab.children.push(panel(th, 'Notes', { x: rightX, y: top + pr + td + gap * 2, w: rightW, h: bottom - (top + pr + td + gap * 2) }, gapFor(o)));
  return ab;
}

function monthlyPage(o: PlannerOptions, y: number, mIdx: number, hol: Map<string, string>, x: number): Artboard {
  const pg = page(o, `${monthName(mIdx, o.locale)} ${y}`, x), { ab, m, W, th } = pg;
  const top = heading(pg, `${monthName(mIdx, o.locale)} ${y}`, o.title);
  const landscape = ab.w > ab.h, gap = mm(5);
  const gridW = landscape ? W * 0.72 : W, gridH = landscape ? ab.h - m - top : (ab.h - m - top) * 0.66;
  const co: CalendarOptions = { ...defaultCalendarOptions(), weekStart: o.weekStart, locale: o.locale, theme: th, weekNumbers: false };
  ab.children.push(...monthGrid(co, y, mIdx, { x: m, y: top, w: gridW, h: gridH }, hol));
  const sx = landscape ? m + gridW + gap : m, sy = landscape ? top : top + gridH + gap, sw = landscape ? W - gridW - gap : (W - gap) / 2, sh = landscape ? (gridH - gap) / 2 : ab.h - m - sy;
  ab.children.push(panel(th, 'Goals', { x: sx, y: sy, w: sw, h: sh }, gapFor(o), true));
  ab.children.push(panel(th, 'Notes', landscape ? { x: sx, y: sy + sh + gap, w: sw, h: sh } : { x: sx + sw + gap, y: sy, w: sw, h: sh }, gapFor(o)));
  return ab;
}

function todoPage(o: PlannerOptions, x: number, n: number): Artboard {
  const pg = page(o, n > 1 ? `To do ${n}` : 'To do', x), { ab, m, W, th } = pg;
  const top = heading(pg, o.title || 'To do', 'Tick each task when it is done.');
  const gap = mm(6), cw = (W - gap) / 2;
  ab.children.push(ruled(th, { x: m, y: top, w: cw, h: ab.h - m - top }, gapFor(o) * 1.1, true, 'Tasks (left)'));
  ab.children.push(ruled(th, { x: m + cw + gap, y: top, w: cw, h: ab.h - m - top }, gapFor(o) * 1.1, true, 'Tasks (right)'));
  return ab;
}

function habitPage(o: PlannerOptions, y: number, mIdx: number, x: number): Artboard {
  const pg = page(o, `Habits · ${monthName(mIdx, o.locale)} ${y}`, x), { ab, m, W, th } = pg;
  const top = heading(pg, o.title || 'Habit tracker', `${monthName(mIdx, o.locale)} ${y} · Colour in a square for each day you keep the habit.`);
  const days = daysInMonth(y, mIdx), nameW = W * 0.24, dw = (W - nameW) / days, rows = 12, rh = Math.min(mm(14), (ab.h - m - top - 16) / rows);
  const headKids: DesignNode[] = [text(th, 'Habit', { x: m, y: top, w: nameW, h: 12 }, { fontSize: 9, fontWeight: 600, colour: th.muted }, 'Habit')];
  for (let d = 1; d <= days; d += 1) {
    const wd = weekday(key(y, mIdx, d));
    headKids.push(text(th, String(d), { x: m + nameW + (d - 1) * dw, y: top, w: dw, h: 12 }, { fontSize: Math.min(8, dw * 0.45), align: 'center', colour: wd === 0 || wd === 6 ? th.accent : th.muted }, `Day ${d}`));
  }
  ab.children.push(group('Days', headKids));
  for (let r = 0; r < rows; r += 1) {
    const yy = top + 16 + r * rh, cells: DesignNode[] = [hline(th, m, yy + rh - 3, nameW - 6, 'Habit name')];
    const s = Math.min(dw - 2, rh - 6);
    for (let d = 0; d < days; d += 1) cells.push(rect({ x: m + nameW + d * dw + (dw - s) / 2, y: yy + (rh - s) / 2, w: s, h: s }, null, th.line, `Day ${d + 1}`));
    ab.children.push(group(`Habit ${r + 1}`, cells));
  }
  return ab;
}

function mealPage(o: PlannerOptions, start: string, x: number): Artboard {
  const pg = page(o, `Meals · ${shortDate(start, o.locale)}`, x), { ab, m, W, th } = pg;
  const top = heading(pg, o.title || 'Meal planner', `${longDate(start, o.locale)} – ${longDate(addDays(start, 6), o.locale)}`);
  const cols = ['Breakfast', 'Lunch', 'Dinner', 'Snacks'], dayW = W * 0.16, cw = (W - dayW) / cols.length;
  const tableH = (ab.h - m - top) * 0.7, rh = (tableH - 16) / 7;
  ab.children.push(group('Meals', cols.map((c, i) => text(th, c, { x: m + dayW + i * cw, y: top, w: cw, h: 12 }, { fontSize: 9, fontWeight: 600, colour: th.muted, align: 'center' }, c))));
  for (let i = 0; i < 7; i += 1) {
    const k = addDays(start, i), yy = top + 16 + i * rh;
    const kids: DesignNode[] = [text(th, spaced(o.locale, { weekday: 'short', day: 'numeric' }, k), { x: m, y: yy + 4, w: dayW - 4, h: 12 }, { fontSize: 9, fontWeight: 600 }, 'Day')];
    cols.forEach((c, j) => kids.push(rect({ x: m + dayW + j * cw, y: yy, w: cw, h: rh }, i % 2 ? th.tint : null, th.line, c)));
    ab.children.push(group(fmt(o.locale, { weekday: 'long' }).format(dateOf(k)), kids));
  }
  const sy = top + tableH + mm(5), sh = ab.h - m - sy, gap = mm(5);
  ab.children.push(panel(th, 'Shopping list', { x: m, y: sy, w: (W - gap) * 0.6, h: sh }, gapFor(o), true));
  ab.children.push(panel(th, 'Notes', { x: m + (W - gap) * 0.6 + gap, y: sy, w: (W - gap) * 0.4, h: sh }, gapFor(o)));
  return ab;
}

const validDay = (s: string) => /^\d{4}-\d{2}-\d{2}$/.test(s) && keyOf(dateOf(s)) === s;

/** A new planner design with one page per week, day or month. */
export function buildPlanner(opts: Partial<PlannerOptions> = {}): Design {
  const o = { ...defaultPlannerOptions(opts.kind), ...opts, theme: { ...DEFAULT_THEME, ...opts.theme } };
  if (!validDay(o.start)) o.start = defaultPlannerOptions().start;
  o.pages = Math.max(1, Math.min(o.kind === 'daily' ? 31 : o.kind === 'monthly' || o.kind === 'habit' ? 12 : o.kind === 'todo' ? 10 : 53, Math.round(o.pages)));
  const s = dateOf(o.start), label = PLANNER_KINDS.find(([k]) => k === o.kind)![1];
  const weekly = o.kind === 'weekly' || o.kind === 'meal', first = weekly ? startOfWeek(o.start, o.weekStart) : o.start;
  const lastYear = s.getUTCFullYear() + 2;
  const hol = holidaysFor(o as unknown as CalendarOptions, Array.from({ length: lastYear - s.getUTCFullYear() + 1 }, (_, i) => s.getUTCFullYear() + i));
  const d = newDesign(`${o.title ? `${o.title} · ` : ''}${label} from ${shortDate(first, o.locale)} ${dateOf(first).getUTCFullYear()}`);
  d.artboards = [];
  for (let i = 0; i < o.pages; i += 1) {
    const x = nextArtboardX(d), mIdx = (s.getUTCMonth() + i) % 12, yy = s.getUTCFullYear() + Math.floor((s.getUTCMonth() + i) / 12);
    const ab = o.kind === 'weekly' ? weeklyPage(o, addDays(first, i * 7), hol, x)
      : o.kind === 'daily' ? dailyPage(o, addDays(first, i), hol, x)
      : o.kind === 'monthly' ? monthlyPage(o, yy, mIdx, hol, x)
      : o.kind === 'habit' ? habitPage(o, yy, mIdx, x)
      : o.kind === 'meal' ? mealPage(o, addDays(first, i * 7), x)
      : todoPage(o, x, i + 1);
    d.artboards.push(ab);
  }
  return d;
}

/** Brand colours and fonts as a calendar theme. */
export function themeFromBrand(b: { colours: Array<{ role: string; hex: string }>; typography: { heading: { family: string; weight: number }; body: { family: string } } } | null): CalendarTheme {
  if (!b) return DEFAULT_THEME;
  const c = (role: string, f: string) => b.colours.find((x) => x.role === role)?.hex ?? f;
  return { ...DEFAULT_THEME, primary: c('primary', DEFAULT_THEME.primary), accent: c('accent', c('secondary', DEFAULT_THEME.accent)), ink: c('text', DEFAULT_THEME.ink), headFont: b.typography.heading.family || 'Inter', bodyFont: b.typography.body.family || 'Inter', headWeight: Math.max(600, b.typography.heading.weight || 700) };
}
