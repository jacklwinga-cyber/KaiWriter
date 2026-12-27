import { describe, expect, it } from 'vitest';
import { outlineFromNotes, outlineFromQuote, parseQuote, presentationFromQuote, quoteSource, readNotes } from '../present/kaihub';
import { SLIDE_SIZES, normalizePresentation } from '../present/model';
import { reviewPresentation } from '../present/review';
import { isDataBlock } from '../design/dataBlock';

const file = (lines = 2) => ({
  format: 'kaihub-quote', version: 1, createdBy: 'KaiInvoice', kind: 'estimate', reference: 'EST-0042', date: '2026-12-01', validUntil: '2026-12-31',
  currency: 'GBP', title: 'Bathroom renovation', description: 'A full refit of the family bathroom. New suite and tiling.', notes: 'Terms: 30 days.',
  company: { name: 'JL Interiors', phone: '07700 900123', email: 'hello@example.co.uk' }, customer: { name: 'Mrs Smith' },
  lines: Array.from({ length: lines }, (_, i) => ({ description: `Item ${i + 1}`, category: i % 2 ? 'parts' : 'labour', quantity: 1, unitPence: 10001 + i, amountPence: 10001 + i })),
  totals: { subtotalPence: 0, vatRate: 20, vatPence: 0, cisRate: null, cisPence: 0, totalPence: 0, depositPence: 15000 },
});
const quote = (lines = 2) => {
  const f = file(lines);
  const sub = f.lines.reduce((s, l) => s + l.amountPence, 0);
  const vat = Math.round(sub * 0.2);
  f.totals = { ...f.totals, subtotalPence: sub, vatPence: vat, totalPence: sub + vat };
  return parseQuote(f).quote;
};

describe('KaiInvoice quotation to slides', () => {
  it('plans title, work, price breakdown, total and next steps with the exact figures', () => {
    const q = quote();
    const { outline, figures } = outlineFromQuote(q);
    expect(outline.slides.map((s) => s.title)).toEqual(['Bathroom renovation', 'About the work', 'What is included', 'Price breakdown', 'Estimate total', 'Next steps']);
    expect(outline.slides[0].message).toBe('Prepared for Mrs Smith · 01/12/2026');
    const table = outline.slides[3].table;
    expect(table[0]).toEqual(['Item', 'Qty', 'Price', 'Amount']);
    expect(table[1]).toEqual(['Item 1', '1', '£100.01', '£100.01']);
    expect(outline.slides[4].table).toEqual([['', 'Amount'], ['Subtotal', '£200.03'], ['VAT at 20%', '£40.01'], ['Total', '£240.04'], ['Deposit to start', '£150.00']]);
    expect(figures[4]).toEqual(['£200.03', '£40.01', '£240.04', '£150.00']);
    expect(outline.slides[5].points[0]).toBe('Accept the estimate by 31/12/2026');
    expect(outline.slides[5].message).toBe('07700 900123 · hello@example.co.uk');
    expect(outline.slides.every((s) => s.sources[0] === 'KaiInvoice estimate EST-0042')).toBe(true);
  });
  it('splits a long breakdown over several slides', () => {
    const { outline } = outlineFromQuote(quote(30));
    expect(outline.slides.filter((s) => s.title.startsWith('Price breakdown')).map((s) => s.title)).toEqual(['Price breakdown (1 of 3)', 'Price breakdown (2 of 3)', 'Price breakdown (3 of 3)']);
  });
  it('makes editable slides whose tables hold the figures, kept when saved, and the review flags a changed price', () => {
    const q = quote();
    const { outline, figures } = outlineFromQuote(q);
    const byId = Object.fromEntries(outline.slides.map((s, i) => [s.id, figures[i]]).filter(([, f]) => (f as string[]).length));
    const p = normalizePresentation(JSON.parse(JSON.stringify(presentationFromQuote(outline, byId, quoteSource(q), SLIDE_SIZES[0]))))!;
    const totalSlide = p.deck.artboards[4];
    const block = totalSlide.children.find((n) => isDataBlock(n))!;
    expect(isDataBlock(block) && block.data.kind === 'table' && block.data.rows[3][1]).toBe('£240.04');
    expect(p.slides[totalSlide.id].figures).toEqual({ source: 'KaiInvoice estimate EST-0042', values: ['£200.03', '£40.01', '£240.04', '£150.00'] });
    expect(reviewPresentation(p).filter((i) => i.kind === 'quote-figure')).toEqual([]);
    // Someone types over the total.
    const edited = { ...p, deck: { ...p.deck, artboards: p.deck.artboards.map((a) => (a.id !== totalSlide.id ? a : { ...a, children: a.children.map((n) => (isDataBlock(n) && n.data.kind === 'table' ? { ...n, data: { ...n.data, rows: n.data.rows.map((r) => r.map((c) => (c === '£240.04' ? '£240.00' : c))) } } : n)) })) } };
    const issues = reviewPresentation(edited).filter((i) => i.kind === 'quote-figure');
    expect(issues).toHaveLength(1);
    expect(issues[0].message).toMatch(/“£240\.04” from KaiInvoice estimate EST-0042 is no longer on this slide/);
  });
});

describe('KaiNotes notes to an outline', () => {
  const note = '# Site meeting\n\nVisited the house on Monday.\n\n## Progress\n- Tiles arrived\n- Plastering done\n\n- Decision: keep the existing window\n- Action: order the shower tray @Sam by Friday\n- [ ] Book electrician\n';
  it('gathers decisions and actions for a meeting, with who and when only where written', () => {
    const { notes } = readNotes(note, 'site.md');
    const o = outlineFromNotes(notes, 'meeting');
    expect(o.title).toBe('Site meeting');
    expect(o.slides.map((s) => s.title)).toContain('Decisions');
    const actions = o.slides.find((s) => s.title === 'Actions')!;
    expect(actions.table).toEqual([['Action', 'Who', 'When'], ['order the shower tray by Friday', 'Sam', 'Friday'], ['Book electrician', '[Who]', '[When]']]);
    expect(o.slides.find((s) => s.title === 'Decisions')!.points).toEqual(['keep the existing window']);
    expect(o.slides.flatMap((s) => s.points)).not.toContain('Action: order the shower tray @Sam by Friday');
  });
  it('reads a KaiNotes Share file with several notes for research', () => {
    const file = JSON.stringify({ format: 'kaihub-notes', version: 1, notes: [{ title: 'Paints', text: '- Low VOC\n- Washable' }, { title: 'Tiles', text: 'Porcelain lasts longest.' }] });
    const { notes } = readNotes(file, 'Research.kainotes.json');
    const o = outlineFromNotes(notes, 'research', 'Research');
    expect(o.slides.map((s) => s.title)).toEqual(expect.arrayContaining(['Research', 'Paints', 'Tiles']));
    expect(o.slides.find((s) => s.title === 'Paints')!.points).toEqual(['Low VOC', 'Washable']);
  });
  it('refuses an empty paste', () => {
    expect(() => readNotes('   ')).toThrow(/no text/);
  });
});
