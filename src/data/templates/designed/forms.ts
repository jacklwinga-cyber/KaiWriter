/**
 * Forms and record sheets: expenses and cash ledger, calendars, timesheet, mileage log,
 * site sign-in register and job sheet. Every figure in the sample versions is calculated
 * here (balances, days, hours, mileage), never typed in, so the arithmetic is always right.
 */
import {
  ACCENT, bold, bullets, dataTable, footerNote, gap, gbp, h2, keyDetails, masthead, muted, p, para,
  run, signatures, small, table, tint, titleBlock, totals, twoWays, type BlockNode, type Cell,
} from '../kit';
import { CLIENT, SENDER } from '../sampleProfiles';

const PH_COMPANY = { name: '[Your Company Name]', lines: ['[Address line 1]', '[Town, Postcode]', '[Phone] · [Email]'] };
const SAMPLE_COMPANY = { name: SENDER.name, lines: SENDER.lines.slice(0, 3) };

// ── Dates ──────────────────────────────────────────────────────────────────
export const DAY_NAMES = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
export const MONTH_NAMES = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

/** "14/12/2026" -> a UTC date. */
export function parseUk(date: string): Date {
  const [d, m, y] = date.split('/').map(Number);
  return new Date(Date.UTC(y, m - 1, d));
}
/** Monday = 0 … Sunday = 6. */
export const weekdayIndex = (date: Date) => (date.getUTCDay() + 6) % 7;
export const dayName = (date: string) => DAY_NAMES[weekdayIndex(parseUk(date))];
const pad = (n: number) => String(n).padStart(2, '0');
export const ukDate = (d: Date) => `${pad(d.getUTCDate())}/${pad(d.getUTCMonth() + 1)}/${d.getUTCFullYear()}`;
/** Days from one date to another, counting both (01/12 to 03/12 is 3 days). */
export const daysInclusive = (from: string, to: string) => Math.round((parseUk(to).getTime() - parseUk(from).getTime()) / 86_400_000) + 1;

/** The weeks of a month, Monday first: each week is 7 day numbers, 0 for days outside the month. */
export function monthGrid(year: number, month: number): number[][] {
  const first = weekdayIndex(new Date(Date.UTC(year, month, 1)));
  const days = new Date(Date.UTC(year, month + 1, 0)).getUTCDate();
  const cells = [...Array(first).fill(0), ...Array.from({ length: days }, (_, i) => i + 1)];
  while (cells.length % 7) cells.push(0);
  return Array.from({ length: cells.length / 7 }, (_, w) => cells.slice(w * 7, w * 7 + 7));
}

/** Bank holidays in England and Wales, 2027 (gov.uk). */
export const BANK_HOLIDAYS_2027: [string, string][] = [
  ['01/01/2027', 'New Year’s Day'],
  ['26/03/2027', 'Good Friday'],
  ['29/03/2027', 'Easter Monday'],
  ['03/05/2027', 'Early May bank holiday'],
  ['31/05/2027', 'Spring bank holiday'],
  ['30/08/2027', 'Summer bank holiday'],
  ['27/12/2027', 'Christmas Day (substitute day)'],
  ['28/12/2027', 'Boxing Day (substitute day)'],
];

// ── Expenses and cash ledger ─────────────────────────────────────────────────
export interface LedgerEntry { date: string; to?: string; receipt: string; purpose: string; moneyIn?: number; moneyOut?: number; sign1: string; sign2: string; comment: string }
export const LEDGER_HEADER: Cell[] = ['Date', 'Day', 'No. of days', 'Receipt no.', 'Purpose', 'Money in', 'Money out', 'Balance b/f', 'Balance', 'Sign 1', 'Sign 2', 'Comment'];
/** Sized for an A4 landscape page with narrow margins (about 1,000 px across). */
const LEDGER_WIDTHS = [86, 50, 52, 70, 170, 76, 76, 84, 84, 52, 52, 148];
const LEDGER_ALIGN = ['left', 'left', 'center', 'left', 'left', 'right', 'right', 'right', 'right', 'center', 'center', 'left'];

/** Ledger rows with each balance brought forward from the row above. */
export function ledger(opening: number, entries: LedgerEntry[]) {
  let balance = opening, moneyIn = 0, moneyOut = 0;
  const rows: Cell[][] = entries.map((e) => {
    const broughtForward = balance;
    balance = Math.round((balance + (e.moneyIn ?? 0) - (e.moneyOut ?? 0)) * 100) / 100;
    moneyIn += e.moneyIn ?? 0; moneyOut += e.moneyOut ?? 0;
    return [
      e.date, dayName(e.date).slice(0, 3), String(e.to ? daysInclusive(e.date, e.to) : 1), e.receipt, e.purpose,
      e.moneyIn ? gbp(e.moneyIn) : '', e.moneyOut ? gbp(e.moneyOut) : '', gbp(broughtForward), gbp(balance), e.sign1, e.sign2, e.comment,
    ];
  });
  return { rows, moneyIn: Math.round(moneyIn * 100) / 100, moneyOut: Math.round(moneyOut * 100) / 100, closing: balance };
}

interface Ledger {
  company: { name: string; lines: string[] }; title: string; period: string; holder: string; account: string;
  rows: Cell[][]; summary: [string, string][]; preparedBy: string; checkedBy: string; float: string;
}
const ledgerLayout = (v: Ledger): BlockNode[] => [
  ...masthead({ accent: ACCENT.teal, name: v.company.name, lines: v.company.lines, kind: 'Cash ledger', meta: [['Period', v.period], ['Cash book', v.account]] }),
  keyDetails([['Ledger', v.title], ['Held by', v.holder], ['Agreed float', v.float]], ACCENT.teal, [220, 780]),
  gap(),
  dataTable([LEDGER_HEADER, ...v.rows], ACCENT.teal, { widths: LEDGER_WIDTHS, align: LEDGER_ALIGN, size: 12 }),
  wideTotals(v.summary, ACCENT.teal),
  gap(),
  wideCallout(ACCENT.teal, 'How to keep this ledger',
    'Write one line for every amount in or out, the same day. Balance b/f is the balance on the line above; Balance is Balance b/f plus money in, minus money out.',
    'Number each receipt, keep it with this sheet and write its number in the Receipt no. column. Sign 1 is the person who spent or received the money; Sign 2 is the person who checked it.',
    'At the end of the period, count the cash: it should equal the closing balance carried forward. Record any difference in Comment and tell the cash-book holder.'),
  gap(),
  signatures(ACCENT.teal, { role: 'Prepared by', name: v.preparedBy }, { role: 'Checked by', name: v.checkedBy }),
  ...footerNote('Keep this ledger and its receipts with your accounting records: HMRC expects company records to be kept for at least six years.'),
];
/** The totals panel and call-out at the ledger's landscape width. */
function wideTotals(rows: [string, string][], accent: string): BlockNode {
  return table(rows.map(([k, v], i) => {
    const last = i === rows.length - 1;
    return [
      { content: '', borderless: true },
      { content: [run(k, { bold: last, color: last ? accent : '#5F6B76' })], align: 'right', background: last ? tint(accent) : undefined },
      { content: [run(v, { bold: last, color: last ? accent : undefined })], align: 'right', background: last ? tint(accent) : undefined },
    ];
  }), { header: false, style: 'lines', widths: [580, 280, 140] });
}
function wideCallout(accent: string, title: string, ...body: string[]): BlockNode {
  return table([[{ content: [para([run(title, { bold: true, color: accent })]), ...body.map((b) => para(b))], background: tint(accent) }]], { header: false, style: 'plain', widths: [1000] });
}
/** A blank ledger line: empty cells, one line high, like a paper cash book, so the empty ledger sits on its first page. */
const blankLedgerRow = (): Cell[] => Array.from({ length: LEDGER_HEADER.length }, () => '');

export const LEDGER_SAMPLE_OPENING = 300;
export const LEDGER_SAMPLE: LedgerEntry[] = [
  { date: '01/12/2026', receipt: 'PC-118', purpose: 'Float top-up from main account', moneyIn: 200, sign1: 'SR', sign2: 'DM', comment: 'Transfer ref NG-1201' },
  { date: '02/12/2026', receipt: 'PC-119', purpose: 'Parking, Canal Wharf site', moneyOut: 18, sign1: 'SR', sign2: 'DM', comment: 'Pay and display' },
  { date: '03/12/2026', to: '05/12/2026', receipt: 'PC-120', purpose: 'Van hire, Transit (3 days)', moneyOut: 186, sign1: 'JB', sign2: 'DM', comment: '£62.00 a day, VAT receipt' },
  { date: '07/12/2026', receipt: 'PC-121', purpose: 'Fixings and cable ties', moneyOut: 23.48, sign1: 'JB', sign2: 'DM', comment: 'Screwfix, Kirkstall' },
  { date: '08/12/2026', to: '09/12/2026', receipt: 'PC-122', purpose: 'Subsistence, Manchester job', moneyOut: 30, sign1: 'SR', sign2: 'DM', comment: '£15.00 a day allowance' },
  { date: '10/12/2026', receipt: 'PC-123', purpose: 'Cash sale, spare LED panels', moneyIn: 45, sign1: 'HA', sign2: 'DM', comment: 'Receipt book 7, no. 14' },
  { date: '14/12/2026', receipt: 'PC-124', purpose: 'Postage, signed-for certificates', moneyOut: 7.85, sign1: 'HA', sign2: 'DM', comment: 'Royal Mail' },
  { date: '15/12/2026', receipt: 'PC-125', purpose: 'Site welfare supplies', moneyOut: 16.4, sign1: 'SR', sign2: 'DM', comment: 'Tea, milk, hand soap' },
];
const ledgerSample = ledger(LEDGER_SAMPLE_OPENING, LEDGER_SAMPLE);

export const expensesLedger = twoWays(ledgerLayout, {
  company: PH_COMPANY, title: '[Petty cash / site float / project]', period: '[Start Date] to [End Date]', holder: '[Your Name]', account: '[Cash book no.]', float: '£[0.00]',
  rows: Array.from({ length: 12 }, blankLedgerRow),
  summary: [['Opening balance brought forward', '£0.00'], ['Total money in', '£0.00'], ['Total money out', '£0.00'], ['Closing balance carried forward', '£0.00']],
  preparedBy: '[Your Name]', checkedBy: '[Manager name]',
}, {
  company: SAMPLE_COMPANY, title: 'Petty cash and site float, Leeds office', period: '01/12/2026 to 15/12/2026', holder: 'Sam Reid, Site Supervisor', account: 'CB-07', float: gbp(500),
  rows: ledgerSample.rows,
  summary: [['Opening balance brought forward', gbp(LEDGER_SAMPLE_OPENING)], ['Total money in', gbp(ledgerSample.moneyIn)], ['Total money out', gbp(ledgerSample.moneyOut)], ['Closing balance carried forward', gbp(ledgerSample.closing)]],
  preparedBy: 'Sam Reid', checkedBy: SENDER.director,
});

// ── Monthly calendar ─────────────────────────────────────────────────────────
interface Month { owner: string; year: number; month: number; title: string; events: Record<number, string>; keyDates: [string, string][]; focus: string[] }
const calendarCell = (day: number, event: string | undefined, accent: string, weekend: boolean): Cell => (day === 0
  ? { content: '', background: '#F7F8F9' }
  : {
    content: [para([run(String(day), { bold: true, color: accent, size: 14 })]), ...(event ? [para([muted(event, 10)])] : [para('')])],
    background: weekend ? tint(accent) : undefined,
  });
const monthLayout = (v: Month): BlockNode[] => [
  ...titleBlock({ accent: ACCENT.navy, eyebrow: v.owner, title: v.title }),
  table([
    DAY_NAMES.map((d, i) => ({ content: [run(d.slice(0, 3).toUpperCase(), { bold: true, color: '#FFFFFF', size: 11, spacing: 1 })], align: 'center', background: i > 4 ? '#2D4F7C' : ACCENT.navy, header: true })),
    ...monthGrid(v.year, v.month).map((week) => week.map((day, i) => calendarCell(day, v.events[day], ACCENT.navy, i > 4))),
  ], { style: 'grid-light', widths: Array(7).fill(86) }),
  gap(),
  table([[
    { content: [para([bold('KEY DATES', ACCENT.navy)]), ...v.keyDates.map(([d, e]) => para([run(`${d}  `, { bold: true }), run(e)]))] },
    { content: [para([bold('FOCUS THIS MONTH', ACCENT.navy)]), bullets(...v.focus)] },
  ]], { borderless: true, widths: [300, 300] }),
];
const nextMonth = (() => { const now = new Date(); return { year: now.getMonth() === 11 ? now.getFullYear() + 1 : now.getFullYear(), month: (now.getMonth() + 1) % 12 }; })();
const JAN_2027_EVENTS: Record<number, string> = {
  1: 'New Year’s Day (bank holiday)', 4: 'Office reopens', 6: 'Toolbox talk 8:00', 11: 'Canal Wharf phase 2 starts',
  13: 'Pay VAT return', 15: 'Van MOT 9:30', 19: 'Client walk-round 14:00', 22: 'Payroll', 27: 'PAT testing, Leeds office', 29: 'Month-end invoices', 31: 'Self Assessment deadline',
};
export const monthlyCalendar = twoWays(monthLayout, {
  owner: '[Your Company Name]', ...nextMonth, title: `${MONTH_NAMES[nextMonth.month]} ${nextMonth.year}`,
  events: { 1: '[Event]' },
  keyDates: [['[Date]', '[Event or deadline]'], ['[Date]', '[Event or deadline]'], ['[Date]', '[Event or deadline]']],
  focus: ['[Priority 1]', '[Priority 2]', '[Priority 3]'],
}, {
  owner: SENDER.name, year: 2027, month: 0, title: 'January 2027', events: JAN_2027_EVENTS,
  keyDates: [['01/01', 'New Year’s Day, office closed'], ['13/01', 'Quarterly VAT payment (period to 30/11) clears'], ['31/01', 'Online Self Assessment return and payment due']],
  focus: ['Start Canal Wharf phase 2 on time (11/01)', 'Clear December invoices over 30 days', 'Book 18th Edition refresher for two electricians'],
});

// ── Year planner ─────────────────────────────────────────────────────────────
interface Year { owner: string; year: number; marks: Record<string, string>; holidays: [string, string][]; notes: string }
const yearLayout = (v: Year): BlockNode[] => {
  const holidaySet = new Set(v.holidays.map(([d]) => d));
  const month = (m: number): BlockNode[] => [
    para([run(`${MONTH_NAMES[m]} ${v.year}`, { bold: true, color: ACCENT.forest, size: 14 })]),
    table([
      DAY_NAMES.map((d) => ({ content: [run(d[0], { bold: true, color: ACCENT.forest, size: 10 })], align: 'center', background: tint(ACCENT.forest) })),
      ...monthGrid(v.year, m).map((week) => week.map((day, i) => {
        if (!day) return { content: '' };
        const key = `${pad(day)}/${pad(m + 1)}/${v.year}`;
        const mark = v.marks[key];
        const holiday = holidaySet.has(key);
        return {
          content: [run(String(day), { bold: holiday || Boolean(mark), color: holiday ? ACCENT.burgundy : i > 4 ? '#8A949C' : undefined, size: 10 }), ...(mark ? [run(` ${mark}`, { color: ACCENT.forest, size: 9 })] : [])],
          align: 'center', background: holiday ? '#F7EEEF' : undefined,
        };
      })),
    ], { style: 'grid-light', header: false, widths: Array(7).fill(86) }),
  ];
  return [
    ...titleBlock({ accent: ACCENT.forest, eyebrow: v.owner, title: `Year planner ${v.year}`, subtitle: 'Weeks start on Monday. Bank holidays are shaded.' }),
    ...MONTH_NAMES.flatMap((_, m) => month(m)),
    gap(),
    h2('Bank holidays (England and Wales)', ACCENT.forest),
    dataTable([['Date', 'Day', 'Holiday'], ...v.holidays.map(([d, name]) => [d, dayName(d), name])], ACCENT.forest, { widths: [130, 130, 340] }),
    small(v.notes),
  ];
};
export const yearPlanner = twoWays(yearLayout, {
  owner: '[Your Company Name]', year: 2027, marks: {}, holidays: BANK_HOLIDAYS_2027,
  notes: 'Add your own dates in the grid: [Holidays], [Deadlines], [Events]. Scotland and Northern Ireland have different bank holidays.',
}, {
  owner: SENDER.name, year: 2027, holidays: BANK_HOLIDAYS_2027,
  marks: { '31/01/2027': 'SA', '15/02/2027': 'Q', '28/05/2027': 'Q', '16/08/2027': 'Q', '15/11/2027': 'Q', '05/04/2027': 'YE', '24/12/2027': 'Shut' },
  notes: 'Marked: SA Self Assessment deadline · Q quarterly fire alarm and emergency lighting checks · YE tax year ends · Shut office closes for Christmas (24/12 to 03/01). Scotland and Northern Ireland have different bank holidays.',
});

// ── Timesheet ────────────────────────────────────────────────────────────────
export interface Shift { date: string; start: string; finish: string; breakMins: number; job: string; jobNo: string }
const minutes = (t: string) => { const [h, m] = t.split(':').map(Number); return h * 60 + m; };
/** Hours worked on a shift, after the break, to two decimal places. */
export const shiftHours = (s: Shift) => Math.round(((minutes(s.finish) - minutes(s.start) - s.breakMins) / 60) * 100) / 100;
interface Timesheet { company: { name: string; lines: string[] }; name: string; role: string; week: string; payroll: string; rows: Cell[][]; summary: [string, string][]; supervisor: string }
const timesheetLayout = (v: Timesheet): BlockNode[] => [
  ...masthead({ accent: ACCENT.navy, name: v.company.name, lines: v.company.lines, kind: 'Timesheet', meta: [['Week commencing', v.week], ['Payroll no.', v.payroll]] }),
  keyDetails([['Name', v.name], ['Role', v.role]], ACCENT.navy),
  gap(),
  dataTable([['Date', 'Day', 'Start', 'Finish', 'Break (min)', 'Hours', 'Job / site', 'Job no.'], ...v.rows], ACCENT.navy,
    { widths: [86, 44, 52, 54, 56, 52, 190, 66], align: ['left', 'left', 'center', 'center', 'center', 'right', 'left', 'left'], size: 11 }),
  totals(v.summary, ACCENT.navy),
  gap(),
  p('I confirm these hours are correct and were worked as shown.'),
  signatures(ACCENT.navy, { role: 'Employee', name: v.name }, { role: 'Approved by', name: v.supervisor }),
];
export const TIMESHEET_SAMPLE: Shift[] = [
  { date: '07/12/2026', start: '07:30', finish: '16:30', breakMins: 30, job: 'Canal Wharf, 2nd floor first fix', jobNo: 'NG-214' },
  { date: '08/12/2026', start: '07:30', finish: '16:30', breakMins: 30, job: 'Canal Wharf, 2nd floor first fix', jobNo: 'NG-214' },
  { date: '09/12/2026', start: '07:30', finish: '17:15', breakMins: 30, job: 'Canal Wharf, containment', jobNo: 'NG-214' },
  { date: '10/12/2026', start: '08:00', finish: '16:00', breakMins: 30, job: 'Quay Street, emergency lighting repair', jobNo: 'NG-221' },
  { date: '11/12/2026', start: '07:30', finish: '14:30', breakMins: 30, job: 'Canal Wharf, snagging', jobNo: 'NG-214' },
];
const tsHours = TIMESHEET_SAMPLE.map(shiftHours);
export const TIMESHEET_TOTAL = Math.round(tsHours.reduce((a, b) => a + b, 0) * 100) / 100;
export const timesheet = twoWays(timesheetLayout, {
  company: PH_COMPANY, name: '[Your Name]', role: '[Job Title]', week: '[DD/MM/YYYY]', payroll: '[Payroll no.]',
  rows: DAY_NAMES.map((d) => ['[Date]', d.slice(0, 3), '[00:00]', '[00:00]', '[0]', '0.00', '[Job / site]', '[Job no.]']),
  summary: [['Total hours', '0.00'], ['Overtime (over [40] hours)', '0.00']], supervisor: '[Manager name]',
}, {
  company: SAMPLE_COMPANY, name: 'Jordan Blake', role: 'Electrician (approved)', week: '07/12/2026', payroll: 'NG-0042',
  rows: TIMESHEET_SAMPLE.map((s, i) => [s.date, dayName(s.date).slice(0, 3), s.start, s.finish, String(s.breakMins), tsHours[i].toFixed(2), s.job, s.jobNo]),
  summary: [['Total hours', TIMESHEET_TOTAL.toFixed(2)], ['Overtime (over 40 hours)', Math.max(0, TIMESHEET_TOTAL - 40).toFixed(2)]], supervisor: 'Sam Reid',
});

// ── Mileage log ──────────────────────────────────────────────────────────────
export interface Trip { date: string; from: string; to: string; purpose: string; miles: number }
/** HMRC approved mileage allowance for cars and vans: 45p a mile for the first 10,000 business miles in the tax year, 25p after. */
export function mileageClaim(trips: Trip[], milesBefore = 0) {
  let done = milesBefore, total = 0;
  const rows: Cell[][] = trips.map((t) => {
    const at45 = Math.max(0, Math.min(t.miles, 10_000 - done));
    const amount = Math.round((at45 * 0.45 + (t.miles - at45) * 0.25) * 100) / 100;
    done += t.miles; total += amount;
    return [t.date, t.from, t.to, t.purpose, String(t.miles), at45 === t.miles ? '45p' : at45 ? '45p / 25p' : '25p', gbp(amount)];
  });
  return { rows, miles: done - milesBefore, amount: Math.round(total * 100) / 100 };
}
interface Mileage { company: { name: string; lines: string[] }; name: string; vehicle: string; period: string; rows: Cell[][]; summary: [string, string][]; approver: string }
const mileageLayout = (v: Mileage): BlockNode[] => [
  ...masthead({ accent: ACCENT.bronze, name: v.company.name, lines: v.company.lines, kind: 'Mileage log', meta: [['Period', v.period]] }),
  keyDetails([['Driver', v.name], ['Vehicle and registration', v.vehicle]], ACCENT.bronze),
  gap(),
  dataTable([['Date', 'From', 'To', 'Business purpose', 'Miles', 'Rate', 'Amount'], ...v.rows], ACCENT.bronze,
    { widths: [86, 84, 84, 166, 50, 54, 76], align: ['left', 'left', 'left', 'left', 'right', 'center', 'right'], size: 11 }),
  totals(v.summary, ACCENT.bronze),
  small('Rates are HMRC approved mileage allowance payments for cars and vans: 45p a mile for the first 10,000 business miles in the tax year, then 25p. Ordinary commuting between home and your permanent workplace is not business mileage.'),
  gap(),
  signatures(ACCENT.bronze, { role: 'Driver', name: v.name }, { role: 'Approved by', name: v.approver }),
];
export const MILEAGE_SAMPLE: Trip[] = [
  { date: '01/12/2026', from: 'Leeds office', to: 'Harrogate', purpose: 'Survey, Station Parade retail unit', miles: 34 },
  { date: '03/12/2026', from: 'Leeds office', to: 'Manchester', purpose: `Site meeting with ${CLIENT.contact}, Quay Street`, miles: 88 },
  { date: '08/12/2026', from: 'Leeds office', to: 'Wakefield', purpose: 'Collect materials, Pennine Electrical', miles: 22 },
  { date: '10/12/2026', from: 'Leeds office', to: 'Manchester', purpose: 'Emergency lighting repair, Quay Street', miles: 88 },
  { date: '14/12/2026', from: 'Leeds office', to: 'York', purpose: 'Quote visit, Micklegate office', miles: 52 },
];
const mileageSample = mileageClaim(MILEAGE_SAMPLE);
export const mileageLog = twoWays(mileageLayout, {
  company: PH_COMPANY, name: '[Your Name]', vehicle: '[Make, model, registration]', period: '[Start Date] to [End Date]',
  rows: Array.from({ length: 8 }, () => ['[Date]', '[From]', '[To]', '[Purpose]', '0', '45p', '£0.00']),
  summary: [['Total business miles', '0'], ['Total to claim', '£0.00']], approver: '[Manager name]',
}, {
  company: SAMPLE_COMPANY, name: 'Sam Reid', vehicle: 'Ford Transit Custom, YK24 NGE (own van)', period: '01/12/2026 to 15/12/2026',
  rows: mileageSample.rows, summary: [['Total business miles', String(mileageSample.miles)], ['Total to claim', gbp(mileageSample.amount)]], approver: SENDER.director,
});

// ── Site sign-in register ──────────────────────────────────────────────────────
interface Register { company: { name: string; lines: string[] }; site: string; date: string; manager: string; rows: Cell[][]; rules: string[] }
const registerLayout = (v: Register): BlockNode[] => [
  ...masthead({ accent: ACCENT.burgundy, name: v.company.name, lines: v.company.lines, kind: 'Sign-in register', meta: [['Date', v.date]] }),
  keyDetails([['Site', v.site], ['Site manager', v.manager]], ACCENT.burgundy, [220, 780]),
  gap(),
  wideCallout(ACCENT.burgundy, 'Everyone signs in and out', ...v.rules),
  gap(),
  dataTable([['Name', 'Company', 'Visiting', 'Vehicle reg.', 'Inducted', 'Time in', 'Time out', 'Signature'], ...v.rows], ACCENT.burgundy,
    { widths: [150, 160, 150, 100, 80, 70, 70, 220], align: ['left', 'left', 'left', 'left', 'center', 'center', 'center', 'left'], size: 12 }),
  small('This register is also the fire roll call. Information is kept for the length of the project and then for two years for health and safety records, under our privacy notice.'),
];
const SIGN_IN_RULES = ['Report to the site office before starting work. You must be inducted before entering the work area.', 'Wear a hard hat, high-visibility vest and safety boots at all times beyond the office.', 'In an emergency, leave by the nearest exit and go to the assembly point at the main gate. Do not use the lift.'];
export const signInRegister = twoWays(registerLayout, {
  company: PH_COMPANY, site: '[Site name and address]', date: '[DD/MM/YYYY]', manager: '[Your Name], [Phone]',
  rows: Array.from({ length: 14 }, () => ['', '', '', '', 'Y / N', '', '', '']).map((r, i) => (i === 0 ? ['[Name]', '[Company]', '[Person or area]', '[Reg.]', 'Y / N', '[00:00]', '[00:00]', ''] : r)),
  rules: SIGN_IN_RULES,
}, {
  company: SAMPLE_COMPANY, site: `Canal Wharf, ${CLIENT.site}`, date: '09/12/2026', manager: 'Sam Reid, 07700 900286',
  rows: [
    ['Jordan Blake', SENDER.short, 'Electrical, 2nd floor', 'YK24 NGE', 'Y', '07:24', '17:20', 'J. Blake'],
    ['Leah Moran', SENDER.short, 'Electrical, 2nd floor', '—', 'Y', '07:28', '17:18', 'L. Moran'],
    ['Tom Price', 'Aire Valley Plastering', 'Ceilings, 2nd floor', 'BD71 KXT', 'Y', '07:45', '16:05', 'T. Price'],
    ['Graham Holt', 'Pennine Electrical Wholesale', 'Deliveries', 'WF19 PEW', 'Y', '10:10', '10:35', 'G. Holt'],
    [CLIENT.contact, CLIENT.company, 'Site walk-round', 'MA22 HVP', 'Y', '14:00', '15:10', 'P. Desai'],
    ['Callum Shaw', 'Leeds Fire Systems', 'Alarm survey', 'YH70 LFS', 'Y', '14:30', '16:45', 'C. Shaw'],
  ],
  rules: SIGN_IN_RULES,
});

// ── Job sheet ────────────────────────────────────────────────────────────────
interface JobSheet {
  company: { name: string; lines: string[] }; jobNo: string; date: string; customer: string; site: string; contact: string;
  reported: string; tasks: Cell[][]; materials: Cell[][]; summary: [string, string][]; findings: string; engineer: string; customerSign: string;
}
const jobLayout = (v: JobSheet): BlockNode[] => [
  ...masthead({ accent: ACCENT.graphite, name: v.company.name, lines: v.company.lines, kind: 'Job sheet', meta: [['Job no.', v.jobNo], ['Date', v.date]] }),
  keyDetails([['Customer', v.customer], ['Site', v.site], ['Contact on site', v.contact], ['Fault or work requested', v.reported]], ACCENT.graphite),
  h2('Work carried out', ACCENT.graphite),
  dataTable([['Done', 'Task', 'Time'], ...v.tasks], ACCENT.graphite, { widths: [70, 450, 80], align: ['center', 'left', 'right'] }),
  h2('Materials used', ACCENT.graphite),
  dataTable([['Item', 'Qty', 'Unit price', 'Amount'], ...v.materials], ACCENT.graphite, { widths: [330, 70, 100, 100], align: ['left', 'center', 'right', 'right'] }),
  totals(v.summary, ACCENT.graphite),
  h2('Findings and recommendations', ACCENT.graphite),
  p(v.findings),
  gap(),
  p('The customer confirms the work above was completed and the site was left safe and tidy.'),
  signatures(ACCENT.graphite, { role: 'Engineer', name: v.engineer }, { role: 'Customer', name: v.customerSign }),
];
const JOB_MATERIALS: [string, number, number][] = [['3-hour maintained LED emergency bulkhead', 4, 38.5], ['Lithium battery pack, 3.6 V', 2, 14.2], ['Fixings and fire-rated cable clips', 1, 6.4]];
const jobMat = JOB_MATERIALS.map(([item, qty, rate]) => ({ item, qty, rate, amount: Math.round(qty * rate * 100) / 100 }));
export const JOB_MATERIALS_TOTAL = Math.round(jobMat.reduce((a, m) => a + m.amount, 0) * 100) / 100;
export const JOB_LABOUR = { hours: 3.5, rate: 58 };
export const jobSheet = twoWays(jobLayout, {
  company: PH_COMPANY, jobNo: '[Job no.]', date: '[DD/MM/YYYY]', customer: '[Client Company], [Client Name]', site: '[Site address]', contact: '[Name, phone]',
  reported: '[What the customer reported or asked for]',
  tasks: [['☐', '[Task]', '[0.0 h]'], ['☐', '[Task]', '[0.0 h]'], ['☐', '[Task]', '[0.0 h]']],
  materials: [['[Item]', '[Qty]', '£0.00', '£0.00'], ['[Item]', '[Qty]', '£0.00', '£0.00']],
  summary: [['Labour ([0.0] h at £[0.00])', '£0.00'], ['Materials', '£0.00'], ['Total before VAT', '£0.00']],
  findings: '[Anything found, any further work recommended, and whether a quote will follow.]',
  engineer: '[Your Name]', customerSign: '[Client Name]',
}, {
  company: SAMPLE_COMPANY, jobNo: 'NG-221', date: '10/12/2026', customer: `${CLIENT.company}, ${CLIENT.contact}`, site: `21 Quay Street, Manchester M3 4AE (stairwell B)`,
  contact: `Reception, ${CLIENT.phone}`, reported: 'Four emergency lights in stairwell B failed the monthly flick test on 01/12/2026.',
  tasks: [
    ['☑', 'Isolated circuit, tested the four failed fittings: batteries below 3 V, two units with failed charge LEDs', '0.75 h'],
    ['☑', 'Replaced two fittings with 3-hour maintained LED bulkheads; replaced batteries in two', '1.75 h'],
    ['☑', 'Full 3-hour duration test arranged for 11/12; 1-hour functional test passed on all four', '0.50 h'],
    ['☑', 'Updated the emergency lighting log book and labelled the fittings', '0.50 h'],
  ],
  materials: jobMat.map((m) => [m.item, String(m.qty), gbp(m.rate), gbp(m.amount)]),
  summary: [[`Labour (${JOB_LABOUR.hours} h at ${gbp(JOB_LABOUR.rate)})`, gbp(JOB_LABOUR.hours * JOB_LABOUR.rate)], ['Materials', gbp(JOB_MATERIALS_TOTAL)], ['Total before VAT', gbp(JOB_LABOUR.hours * JOB_LABOUR.rate + JOB_MATERIALS_TOTAL)]],
  findings: 'The other six fittings in stairwell B are the same 2014 model and their batteries are near the end of their life. We recommend replacing them before the annual test in March; a quote will follow by 17/12/2026.',
  engineer: 'Jordan Blake', customerSign: CLIENT.contact,
});
