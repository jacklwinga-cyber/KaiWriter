/**
 * Phase 16.1: the flagship KaiHub workflow, checked with a file made by KaiInvoice's own
 * "Send to KaiPresent" code (jacklwinga-cyber/KaiInvoice#34, commit 0999f5e), not a hand-written
 * copy. fixtures/Estimate-DEMO-Q-117.kaiquote.json holds invented demonstration data only.
 * KaiInvoice is the source of every figure: the proposal and the slides must show exactly the
 * quotation's amounts and no amount of their own.
 */
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { proposalFromQuote, looksLikeQuote } from '../proposalFromQuote';
import { outlineFromQuote, parseQuote } from '../present/kaihub';
import { unfilledPlaceholders } from '../placeholders';

const FILE = readFileSync('src/lib/__tests__/fixtures/Estimate-DEMO-Q-117.kaiquote.json', 'utf8');
// The quotation's own figures in KaiInvoice (pounds): lines 400, 245.10, 200; subtotal 845.10,
// VAT 169.02, CIS 80, total 934.12, deposit 280.24.
const FIGURES = ['£400.00', '£245.10', '£200.00', '£845.10', '£169.02', '£80.00', '£934.12', '£280.24'];
const money = (t: string) => [...t.matchAll(/£[\d,]+\.\d\d/g)].map((m) => m[0]);
const textOf = (content: string) => {
  const out: string[] = [];
  const walk = (n: { text?: string; children?: unknown[] }) => { if (typeof n.text === 'string') out.push(n.text); (n.children as typeof n[] | undefined)?.forEach(walk); };
  walk(JSON.parse(content).root);
  return out.join('\n');
};

describe('KaiInvoice quotation to KaiWriter proposal, with the file KaiInvoice really writes', () => {
  it('is recognised as a quotation and read without warnings', () => {
    expect(looksLikeQuote(FILE)).toBe(true);
    const { quote, warnings } = parseQuote(FILE);
    expect(warnings).toEqual([]);
    expect(quote.createdBy).toBe('KaiInvoice');
  });
  it('shows every KaiInvoice figure exactly, and no amount KaiInvoice did not give', () => {
    const p = proposalFromQuote(FILE);
    const t = textOf(p.content);
    for (const f of FIGURES) expect(t, f).toContain(f);
    expect(new Set(money(t))).toEqual(new Set(FIGURES));
    expect(t).toContain('CIS deduction at 20%');
    expect(t).toContain('VAT number GB999999973');
    expect(t).toContain('Prepared for Mr B. Sample (demo)');
  });
  it('leaves what the quotation does not hold as [bracketed] parts to fill in, and says so', () => {
    const p = proposalFromQuote(FILE);
    const left = unfilledPlaceholders(textOf(p.content));
    expect(left.total).toBe(p.placeholders);
    expect(left.distinct.join(' ')).toMatch(/photographs/);
    expect(left.distinct.join(' ')).toMatch(/materials, finishes and measurements/);
    expect(p.warnings.join(' ')).toMatch(/nothing was worked out again/);
  });
  it('the same file plans KaiPresent slides with the same figures and no others', () => {
    const { quote } = parseQuote(FILE);
    const { outline, figures } = outlineFromQuote(quote);
    const all = JSON.stringify(outline);
    for (const f of ['£845.10', '£169.02', '£934.12']) expect(all, f).toContain(f);
    for (const m of money(all)) expect(FIGURES, m).toContain(m);
    expect(figures.flat().every((f) => money(f).every((m) => FIGURES.includes(m)))).toBe(true);
  });
});
