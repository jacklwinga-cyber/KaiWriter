import { describe, expect, it } from 'vitest';
import { getTemplateContent } from '../../../templates';
import {
  BANK_HOLIDAYS_2027, dayName, daysInclusive, JOB_LABOUR, JOB_MATERIALS_TOTAL, LEDGER_HEADER, LEDGER_SAMPLE, LEDGER_SAMPLE_OPENING,
  ledger, mileageClaim, MILEAGE_SAMPLE, monthGrid, shiftHours, TIMESHEET_SAMPLE, TIMESHEET_TOTAL,
} from '../forms';

const text = (id: string, mode: 'placeholders' | 'sample' = 'sample') => {
  const out: string[] = [];
  const walk = (n: { type?: string; text?: string; children?: unknown[] }): string => {
    if (n.type === 'text') return n.text ?? '';
    const inner = (n.children ?? []).map((c) => walk(c as never)).join('');
    if (n.type === 'paragraph' || n.type === 'heading' || n.type === 'listitem') out.push(inner);
    return inner;
  };
  walk(JSON.parse(getTemplateContent(id, mode)!).root);
  return out;
};
const money = (s: string) => Number(s.replace(/[£,]/g, ''));

describe('expenses and cash ledger', () => {
  it('has every column asked for', () => {
    expect(LEDGER_HEADER).toEqual(['Date', 'Day', 'No. of days', 'Receipt no.', 'Purpose', 'Money in', 'Money out', 'Balance b/f', 'Balance', 'Sign 1', 'Sign 2', 'Comment']);
    const t = text('expenses-ledger', 'placeholders');
    for (const h of LEDGER_HEADER) expect(t).toContain(h);
  });
  it('leaves the blank ledger lines empty, one line each, so an empty ledger fits its first page', () => {
    const t = text('expenses-ledger', 'placeholders');
    for (const hint of ['[DD/MM/YYYY]', '[Day]', '[Receipt no.]', '[Purpose]', '[Initials]', '[Comment]']) expect(t).not.toContain(hint);
  });
  it('carries each balance forward and the totals reconcile', () => {
    const l = ledger(LEDGER_SAMPLE_OPENING, LEDGER_SAMPLE);
    let previous = LEDGER_SAMPLE_OPENING;
    for (const row of l.rows) {
      const [bf, bal] = [money(row[7] as string), money(row[8] as string)];
      expect(bf).toBe(previous);
      const moneyIn = row[5] ? money(row[5] as string) : 0, moneyOut = row[6] ? money(row[6] as string) : 0;
      expect(bal).toBeCloseTo(bf + moneyIn - moneyOut, 2);
      previous = bal;
    }
    expect(l.closing).toBeCloseTo(LEDGER_SAMPLE_OPENING + l.moneyIn - l.moneyOut, 2);
    expect(l.closing).toBe(263.27);
    const t = text('expenses-ledger');
    expect(t[t.indexOf('Closing balance carried forward') + 1]).toBe('£263.27');
  });
  it('blank ledger lines remember the table’s small type, so a typed date fits the Date column', () => {
    const cells: { children: unknown[]; textStyle?: string }[] = [];
    const walk = (n: { type?: string; children?: unknown[] }) => {
      if (n.type === 'table' && (n.children?.length ?? 0) > 10) {
        for (const row of (n.children as { children: { children: { children: unknown[]; textStyle?: string }[] }[] }[]).slice(1)) {
          for (const cell of row.children) cells.push(cell.children[0]);
        }
        return;
      }
      (n.children ?? []).forEach((c) => walk(c as never));
    };
    walk(JSON.parse(getTemplateContent('expenses-ledger', 'placeholders')!).root);
    expect(cells.length).toBe(12 * LEDGER_HEADER.length);
    for (const p of cells) {
      expect(p.children).toEqual([]);
      expect(p.textStyle).toBe('font-size: 12px');
    }
  });
  it('works out the day and the number of days', () => {
    const van = ledger(0, LEDGER_SAMPLE).rows[2];
    expect(van.slice(0, 3)).toEqual(['03/12/2026', 'Thu', '3']);
    expect(daysInclusive('08/12/2026', '09/12/2026')).toBe(2);
    expect(dayName('14/12/2026')).toBe('Monday');
  });
});

describe('calendars', () => {
  it('lays out months Monday first with the right dates', () => {
    expect(monthGrid(2027, 0)[0]).toEqual([0, 0, 0, 0, 1, 2, 3]); // 1 January 2027 is a Friday
    expect(monthGrid(2027, 1)).toHaveLength(4); // February 2027 starts on a Monday and fills four weeks
    expect(monthGrid(2026, 11).flat().filter(Boolean)).toHaveLength(31);
    expect(monthGrid(2027, 7).at(-1)).toEqual([30, 31, 0, 0, 0, 0, 0]);
  });
  it('lists the 2027 bank holidays for England and Wales on the right weekdays', () => {
    expect(BANK_HOLIDAYS_2027.map(([d]) => dayName(d))).toEqual(['Friday', 'Friday', 'Monday', 'Monday', 'Monday', 'Monday', 'Monday', 'Tuesday']);
    const t = text('year-planner').join('\n');
    for (const m of ['January 2027', 'June 2027', 'December 2027', 'Boxing Day (substitute day)']) expect(t).toContain(m);
  });
  it('the January 2027 sample marks its events on the right days', () => {
    const t = text('monthly-calendar');
    expect(t).toContain('January 2027');
    expect(t[t.indexOf('31') + 1]).toBe('Self Assessment deadline');
  });
});

describe('timesheet, mileage and job sheet', () => {
  it('timesheet hours are after breaks and add up', () => {
    expect(shiftHours(TIMESHEET_SAMPLE[0])).toBe(8.5);
    expect(shiftHours(TIMESHEET_SAMPLE[2])).toBe(9.25);
    expect(TIMESHEET_TOTAL).toBe(40.25); // 8.5 + 8.5 + 9.25 + 7.5 + 6.5
    const t = text('timesheet');
    expect(t[t.indexOf('Total hours') + 1]).toBe('40.25');
    expect(t[t.indexOf('Overtime (over 40 hours)') + 1]).toBe('0.25');
  });
  it('mileage uses 45p, then 25p after 10,000 miles in the year', () => {
    const c = mileageClaim(MILEAGE_SAMPLE);
    expect(c.miles).toBe(284);
    expect(c.amount).toBe(127.8);
    const over = mileageClaim([{ date: '01/03/2027', from: 'A', to: 'B', purpose: 'x', miles: 100 }], 9_960);
    expect(over.amount).toBe(33); // 40 at 45p (£18) + 60 at 25p (£15)
    expect(over.rows[0][5]).toBe('45p / 25p');
  });
  it('job sheet totals labour and materials', () => {
    expect(JOB_MATERIALS_TOTAL).toBe(188.8);
    const t = text('job-sheet');
    expect(t[t.indexOf('Total before VAT') + 1]).toBe('£391.80');
    expect(JOB_LABOUR.hours * JOB_LABOUR.rate).toBe(203);
  });
});

describe('wide forms open in landscape', () => {
  it('ledger and sign-in register set landscape with narrow margins; the others keep portrait', async () => {
    const { getTemplateById } = await import('../../../templates');
    for (const id of ['expenses-ledger', 'sign-in-register']) expect(getTemplateById(id)?.pageLayout).toEqual({ orientation: 'Landscape', margins: 'Narrow' });
    for (const id of ['monthly-calendar', 'year-planner', 'timesheet', 'mileage-log', 'job-sheet']) expect(getTemplateById(id)?.pageLayout).toBeUndefined();
  });
});
