import { describe, expect, it } from 'vitest';
import { KAIQUOTE_FORMAT, formatMoney, parseQuote, toPence, ukDate } from '../src/index';

const good = () => ({
  format: KAIQUOTE_FORMAT, version: 1, createdAt: 1, createdBy: 'KaiInvoice', kind: 'estimate', reference: 'EST-0042',
  date: '2026-12-01', validUntil: '2026-12-31', currency: 'GBP', title: 'Bathroom renovation', description: 'Full refit.', notes: '',
  company: { name: 'JL Interiors', phone: '07700 900123', email: 'hello@example.co.uk', website: 'example.co.uk' },
  customer: { name: 'Mrs Smith' },
  lines: [
    { description: 'Strip out', category: 'labour', quantity: 1, unitPence: 45000, amountPence: 45000 },
    { description: 'Tiles', category: 'parts', quantity: 12.5, unitPence: 2399, amountPence: 29988 },
  ],
  totals: { subtotalPence: 74988, vatRate: 20, vatPence: 14998, cisRate: null, cisPence: 0, totalPence: 89986, depositPence: 20000 },
});

describe('KaiQuote contract', () => {
  it('reads a good file exactly, with no warnings', () => {
    const { quote, warnings } = parseQuote(JSON.stringify(good()));
    expect(warnings).toEqual([]);
    expect(quote.totals.totalPence).toBe(89986);
    expect(quote.lines[1].amountPence).toBe(29988);
    expect(quote.company.website).toBe('https://example.co.uk');
  });
  it('refuses amounts that are not whole pence rather than rounding them', () => {
    const f = good(); (f.totals as Record<string, unknown>).totalPence = 899.86;
    expect(() => parseQuote(f)).toThrow(/not an exact amount/);
    const g = good(); (g.lines[0] as Record<string, unknown>).amountPence = '45000';
    expect(() => parseQuote(g)).toThrow(/Line 1/);
  });
  it('warns, and changes nothing, when the figures do not add up', () => {
    const f = good(); f.totals.subtotalPence = 75000;
    const { quote, warnings } = parseQuote(f);
    expect(quote.totals.subtotalPence).toBe(75000);
    expect(warnings.join(' ')).toMatch(/lines add up to £749\.88.*subtotal is £750\.00/);
  });
  it('refuses other files and newer versions', () => {
    expect(() => parseQuote('{"format":"kaihub-brand-kit","version":1}')).toThrow('This file is not a KaiQuote.');
    expect(() => parseQuote({ ...good(), version: 2 })).toThrow(/newer app/);
    expect(() => parseQuote('not json')).toThrow(/not readable JSON/);
  });
  it('strips markup and control characters from text', () => {
    const f = good(); f.title = '<script>x</script>Bath\u0007room';
    expect(parseQuote(f).quote.title).toBe('scriptx/scriptBath room');
  });
  it('formats money the same everywhere and converts pounds exactly', () => {
    expect(formatMoney(123456789)).toBe('£1,234,567.89');
    expect(formatMoney(-5)).toBe('−£0.05');
    expect(formatMoney(100, 'CHF')).toBe('1.00 CHF');
    expect(toPence(1.005)).toBe(101);
    expect(toPence(0.1 + 0.2)).toBe(30);
    expect(ukDate('2026-12-31')).toBe('31/12/2026');
  });
});
