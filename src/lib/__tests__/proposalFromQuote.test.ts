import { describe, expect, it } from 'vitest';
import { proposalFromQuote } from '../proposalFromQuote';
import { unfilledPlaceholders } from '../placeholders';

/** DEMONSTRATION DATA: a made-up customer and prices, not a real quotation. */
export const DEMO_QUOTE = {
  format: 'kaihub-quote', version: 1, createdAt: 1, createdBy: 'KaiInvoice', kind: 'estimate', reference: 'DEMO-0042',
  date: '2027-01-04', validUntil: '2027-02-03', currency: 'GBP', title: 'Kitchen rewire and new lighting (demo)',
  description: 'Rewire the kitchen to current regulations.\nFit six LED downlights and under-cabinet lighting.', notes: '50% deposit to book, balance on completion.',
  company: { name: 'Demo Electrical Ltd', address: '1 Example Road\nBristol BS1 1AA', phone: '0117 000 0000', email: 'demo@example.com', website: '', vatNumber: 'GB000000000' },
  customer: { name: 'Mrs A. Example (demo)', address: '2 Sample Street\nBristol BS2 2BB', phone: '', email: '', website: '', vatNumber: '' },
  lines: [
    { description: 'Labour: rewire kitchen', detail: '2 electricians, 2 days', category: 'labour', quantity: 1, unitPence: 96000, amountPence: 96000 },
    { description: 'LED downlights', detail: 'IP65, 4000 K', category: 'parts', quantity: 6, unitPence: 1833, amountPence: 10998 },
  ],
  totals: { subtotalPence: 106998, vatRate: 20, vatPence: 21400, cisRate: null, cisPence: 0, totalPence: 128398, depositPence: 64199 },
};

const textOf = (content: string) => {
  const out: string[] = [];
  const walk = (n: { text?: string; children?: unknown[] }) => { if (typeof n.text === 'string') out.push(n.text); (n.children as typeof n[] | undefined)?.forEach(walk); };
  walk(JSON.parse(content).root);
  return out.join('\n');
};

describe('a KaiInvoice quotation as a proposal', () => {
  it('copies every figure exactly as the quotation states it', () => {
    const p = proposalFromQuote(DEMO_QUOTE);
    const t = textOf(p.content);
    for (const f of ['£960.00', '£18.33', '£109.98', '£1,069.98', '£214.00', '£1,283.98', '£641.99']) expect(t).toContain(f);
    expect(t).toContain('VAT at 20%');
    expect(t).toContain('Mrs A. Example (demo)');
    expect(t).toContain('50% deposit to book, balance on completion.');
    expect(p.name).toBe('Proposal – Kitchen rewire and new lighting (demo)');
  });
  it('never works a total out again: totals that do not add up are shown as written, with a warning', () => {
    const wrong = { ...DEMO_QUOTE, totals: { ...DEMO_QUOTE.totals, totalPence: 999999 } };
    const p = proposalFromQuote(wrong);
    expect(textOf(p.content)).toContain('£9,999.99');
    expect(p.warnings.join(' ')).toMatch(/does not equal the total/);
  });
  it('leaves what the quotation does not hold as [placeholders], not invented text', () => {
    const bare = { ...DEMO_QUOTE, title: '', description: '', notes: '', customer: { ...DEMO_QUOTE.customer, name: '', address: '' } };
    const p = proposalFromQuote(bare);
    const t = textOf(p.content);
    const holes = unfilledPlaceholders(t).distinct;
    expect(holes).toEqual(expect.arrayContaining(['[Add the customer’s name and address]', '[Add your payment terms]', '[Describe the work and what the customer will get]', '[Add site photographs: Insert ▸ Pictures]']));
    expect(p.placeholders).toBe(holes.length);
    expect(p.warnings.join(' ')).toMatch(new RegExp(`${holes.length} parts in \\[brackets\\]`));
    expect(t).not.toMatch(/payment within|30 days|net 30/i);
  });
  it('shows a CIS deduction only when the quotation has one', () => {
    expect(textOf(proposalFromQuote(DEMO_QUOTE).content)).not.toMatch(/CIS/);
    const cis = { ...DEMO_QUOTE, totals: { ...DEMO_QUOTE.totals, cisRate: 20, cisPence: 19200, totalPence: 109198 } };
    expect(textOf(proposalFromQuote(cis).content)).toContain('−£192.00');
  });
  it('refuses files that are not quotations', () => {
    expect(() => proposalFromQuote({ format: 'something-else' })).toThrow(/not a KaiQuote/);
    expect(() => proposalFromQuote('{not json')).toThrow();
  });
});

describe('unfilled placeholders', () => {
  it('finds bracketed words to fill in, but not references or empty brackets', () => {
    expect(unfilledPlaceholders('Dear [Client Name], see [1] and [a] and [Client Name] on [Date].')).toEqual({ distinct: ['[Client Name]', '[Date]'], total: 3 });
    expect(unfilledPlaceholders('No gaps here.').total).toBe(0);
  });
});

describe('the word pack for a flagged word', () => {
  it('names the switched-off pack that knows the word, and nothing once it is on', async () => {
    const { packForWord } = await import('../subjectPacks');
    const { readFileSync } = await import('node:fs');
    const load = async (url: string) => JSON.parse(readFileSync(`public${url}`, 'utf8'));
    expect((await packForWord('Downlights', [], load))?.id).toBe('building');
    expect(await packForWord('Downlights', [{ id: 'kailexicon-building', name: 'x', language: 'en', enabled: true, words: [], synonyms: {}, replacements: [] }], load)).toBeNull();
    expect(await packForWord('responce', [], load)).toBeNull();
  });
});
