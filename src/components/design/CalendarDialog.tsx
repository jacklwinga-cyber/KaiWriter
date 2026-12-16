/** KaiStudio: make a calendar or planner as a new, fully editable design. */
import { useState } from 'react';
import type { Design } from '../../lib/design/model';
import {
  HOLIDAY_REGIONS, PLANNER_KINDS, buildCalendar, buildPlanner, defaultCalendarOptions, defaultPlannerOptions, monthName,
  type CalendarTheme, type HolidayRegion, type PageSize, type PlannerKind, type WeekStart,
} from '../../lib/design/calendars';

const SIZES: Array<[PageSize, string]> = [['a4', 'A4 portrait'], ['a4l', 'A4 landscape'], ['a5', 'A5'], ['a3', 'A3 poster'], ['letter', 'US Letter']];
export type CalendarChoice = 'calendar' | 'year' | PlannerKind;

export function CalendarDialog({ initial, theme, brandName, onCreate, onClose }: {
  initial: CalendarChoice; theme: CalendarTheme; brandName: string | null;
  onCreate: (d: Design, summary: string) => void; onClose: () => void;
}) {
  const cal = defaultCalendarOptions(), plan = defaultPlannerOptions();
  const [kind, setKind] = useState<CalendarChoice>(initial);
  const [year, setYear] = useState(cal.year);
  const [startMonth, setStartMonth] = useState(0);
  const [months, setMonths] = useState(12);
  const [start, setStart] = useState(plan.start);
  const [pages, setPages] = useState(1);
  const [weekStart, setWeekStart] = useState<WeekStart>(1);
  const [size, setSize] = useState<PageSize>(initial === 'year' ? 'a4l' : 'a4');
  const [photo, setPhoto] = useState(true);
  const [weekNumbers, setWeekNumbers] = useState(false);
  const [holidays, setHolidays] = useState<HolidayRegion>('england-wales');
  const [fromHour, setFromHour] = useState(7);
  const [toHour, setToHour] = useState(20);
  const [title, setTitle] = useState('');
  const [useBrand, setUseBrand] = useState(!!brandName);
  const isCalendar = kind === 'calendar' || kind === 'year';
  const pageWord = kind === 'weekly' || kind === 'meal' ? 'weeks' : kind === 'daily' ? 'days' : kind === 'todo' ? 'pages' : 'months';
  const maxPages = kind === 'daily' ? 31 : kind === 'monthly' || kind === 'habit' ? 12 : kind === 'todo' ? 10 : 53;

  const create = () => {
    const th = useBrand ? theme : undefined;
    const t = title.trim().slice(0, 80);
    if (isCalendar) {
      const d = buildCalendar({ layout: kind === 'year' ? 'year' : 'months', year, startMonth, months, weekStart, size, photo, weekNumbers: weekNumbers && weekStart === 1, holidays, title: t, ...(th ? { theme: th } : {}) });
      onCreate(d, kind === 'year' ? `Made a ${year} year planner on one page.` : `Made a calendar with ${d.artboards.length} month${d.artboards.length === 1 ? '' : 's'}, one per page.`);
    } else {
      const d = buildPlanner({ kind, start, pages, weekStart, size, holidays, fromHour, toHour, title: t, ...(th ? { theme: th } : {}) });
      onCreate(d, `Made a ${PLANNER_KINDS.find(([k]) => k === kind)![1].toLowerCase()} with ${d.artboards.length} page${d.artboards.length === 1 ? '' : 's'}.`);
    }
  };

  return (
    <div className="kw-ks-dialog kw-ks-calendar" role="dialog" aria-modal="true" aria-label="Calendar or planner" onKeyDown={(e) => { if (e.key === 'Escape') onClose(); }}>
      <div className="kw-ks-dialog-head"><h3>Calendar or planner</h3><button type="button" onClick={onClose}>Cancel</button></div>
      <p className="kw-ds-hint">Every date, box and line is an ordinary object you can restyle, move or delete. Print it or export a PDF from the Export menu.</p>
      <div className="kw-ks-calendar-grid">
        <label className="kw-ds-text">Make<select value={kind} autoFocus onChange={(e) => { const k = e.target.value as CalendarChoice; setKind(k); if (k === 'year') setSize('a4l'); }}>
          <optgroup label="Calendars"><option value="calendar">Calendar, a month per page</option><option value="year">Year on one page</option></optgroup>
          <optgroup label="Planners">{PLANNER_KINDS.map(([k, l]) => <option key={k} value={k}>{l}</option>)}</optgroup>
        </select></label>
        {isCalendar ? <>
          <label className="kw-ds-text">Year<input type="number" min={1900} max={2200} value={year} onChange={(e) => setYear(Number(e.target.value) || cal.year)} /></label>
          <label className="kw-ds-text">Starting in<select value={startMonth} onChange={(e) => setStartMonth(Number(e.target.value))}>
            {Array.from({ length: 12 }, (_, m) => <option key={m} value={m}>{monthName(m)}</option>)}
          </select></label>
          {kind === 'calendar' && <label className="kw-ds-text">Months<input type="number" min={1} max={24} value={months} onChange={(e) => setMonths(Math.max(1, Math.min(24, Number(e.target.value) || 1)))} /></label>}
        </> : <>
          <label className="kw-ds-text">{kind === 'monthly' || kind === 'habit' ? 'First month (any day in it)' : 'Starting'}<input type="date" value={start} onChange={(e) => e.target.value && setStart(e.target.value)} /></label>
          <label className="kw-ds-text">Number of {pageWord}<input type="number" min={1} max={maxPages} value={pages} onChange={(e) => setPages(Math.max(1, Math.min(maxPages, Number(e.target.value) || 1)))} /></label>
        </>}
        <label className="kw-ds-text">Page size<select value={size} onChange={(e) => setSize(e.target.value as PageSize)}>{SIZES.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select></label>
        <label className="kw-ds-text">Weeks start on<select value={weekStart} onChange={(e) => setWeekStart(Number(e.target.value) as WeekStart)}><option value={1}>Monday</option><option value={0}>Sunday</option></select></label>
        {kind !== 'todo' && kind !== 'habit' && kind !== 'meal' && <label className="kw-ds-text">Holidays<select value={holidays} onChange={(e) => setHolidays(e.target.value as HolidayRegion)}>{HOLIDAY_REGIONS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select></label>}
        {kind === 'daily' && <>
          <label className="kw-ds-text">From<select value={fromHour} onChange={(e) => setFromHour(Number(e.target.value))}>{Array.from({ length: 23 }, (_, h) => <option key={h} value={h}>{String(h).padStart(2, '0')}:00</option>)}</select></label>
          <label className="kw-ds-text">To<select value={toHour} onChange={(e) => setToHour(Number(e.target.value))}>{Array.from({ length: 24 }, (_, h) => h + 1).filter((h) => h > fromHour).map((h) => <option key={h} value={h}>{String(h % 24).padStart(2, '0')}:00</option>)}</select></label>
        </>}
        <label className="kw-ds-text">Title (optional)<input value={title} maxLength={80} placeholder={isCalendar ? 'e.g. Family calendar' : 'e.g. Project plan'} onChange={(e) => setTitle(e.target.value)} /></label>
      </div>
      <div className="kw-ds-row">
        {kind === 'calendar' && <label><input type="checkbox" checked={photo} onChange={(e) => setPhoto(e.target.checked)} /> Space for a photo on each month</label>}
        {kind === 'calendar' && <label><input type="checkbox" checked={weekNumbers && weekStart === 1} disabled={weekStart !== 1} onChange={(e) => setWeekNumbers(e.target.checked)} /> Week numbers (weeks from Monday)</label>}
        {brandName && <label><input type="checkbox" checked={useBrand} onChange={(e) => setUseBrand(e.target.checked)} /> Use {brandName} colours and fonts</label>}
      </div>
      {holidays !== 'none' && kind !== 'todo' && kind !== 'habit' && kind !== 'meal' && <p className="kw-ds-hint">Bank holidays follow the regular rules, including substitute days. One-off holidays announced for a single year are not included: add them by editing the day.</p>}
      <div className="kw-ds-row"><button type="button" className="kw-ds-primary" onClick={create}>Create</button></div>
    </div>
  );
}
