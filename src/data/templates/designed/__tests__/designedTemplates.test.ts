import { describe, expect, it } from 'vitest';
import { DOCUMENT_TEMPLATES, getTemplateContent } from '../../../templates';
import { extractWizardFields } from '../../../../lib/mergeFields';
import { DESIGNED } from '..';
import { gbp, priced } from '../../kit';

/** All the text in a serialized editor state, one string per paragraph-like block. */
function blocks(json: string): string[] {
  const out: string[] = [];
  const walk = (node: { type?: string; text?: string; children?: unknown[] }): string => {
    if (node.type === 'text') return node.text ?? '';
    if (node.type === 'linebreak') return '\n';
    const inner = (node.children ?? []).map((c) => walk(c as never)).join('');
    if (node.type === 'paragraph' || node.type === 'heading' || node.type === 'listitem') out.push(inner);
    return inner;
  };
  walk(JSON.parse(json).root);
  return out;
}
const allText = (json: string) => blocks(json).join('\n');
const money = (s: string) => Number(s.replace(/[£,]/g, ''));

describe('designed templates', () => {
  it('cover every template in the catalogue', () => {
    expect(DOCUMENT_TEMPLATES.filter((t) => !DESIGNED[t.id]).map((t) => t.id)).toEqual([]);
  });

  for (const t of DOCUMENT_TEMPLATES) {
    it(`${t.id}: placeholders carry fill-in fields, the sample has none`, () => {
      const placeholders = getTemplateContent(t.id, 'placeholders')!;
      const sample = getTemplateContent(t.id, 'sample')!;
      expect(placeholders).toBe(DESIGNED[t.id].content);
      expect(sample).toBe(DESIGNED[t.id].sample);
      expect(allText(placeholders)).toMatch(/\[[^\]]+\]/);
      expect(allText(sample)).not.toMatch(/\[[^\]\d][^\]]*\]/);
      expect(allText(sample).length).toBeGreaterThan(allText(placeholders).length * 0.6);
      expect(extractWizardFields(placeholders).length).toBeGreaterThan(0);
    });
  }
});

describe('sample figures add up', () => {
  it('priced line items: amounts, VAT and total', () => {
    const t = priced([{ description: 'A', qty: 4, unit: 'days', rate: 520 }, { description: 'B', qty: 1, unit: 'lot', rate: 2146.4 }]);
    expect(t.subtotal).toBe(4226.4);
    expect(t.vat).toBe(845.28);
    expect(t.total).toBe(5071.68);
    expect(gbp(t.total)).toBe('£5,071.68');
  });

  for (const id of ['invoice', 'quote', 'estimate', 'purchase-order', 'credit-note']) {
    it(`${id}: line amounts sum to the subtotal, VAT is 20%, total is right`, () => {
      const text = blocks(getTemplateContent(id, 'sample')!);
      const after = (label: RegExp) => money(text[text.findIndex((b) => label.test(b)) + 1]);
      const subtotal = after(/^Subtotal$/);
      const vat = after(/^VAT at 20%$/);
      const total = after(/^(Total due|Total|Estimated total|Order total|Total credit)$/);
      expect(vat).toBeCloseTo(Math.round(subtotal * 20) / 100, 2);
      expect(total).toBeCloseTo(subtotal + vat, 2);
      // Each line reads … unit price, VAT rate, amount: the amount follows the rate.
      const lineAmounts = text.flatMap((b, i) => (b === '20%' ? [money(text[i + 1])] : []));
      expect(lineAmounts.length).toBeGreaterThan(1);
      expect(lineAmounts.reduce((a, n) => a + n, 0)).toBeCloseTo(subtotal, 2);
    });
  }

  it('statement: running balance ends at the balance due', () => {
    const text = blocks(getTemplateContent('statement-of-account', 'sample')!);
    const due = money(text[text.indexOf('Balance due') + 1]);
    const charges = money(text[text.indexOf('Total charges') + 1]);
    const paid = money(text[text.indexOf('Total payments and credits') + 1]);
    expect(due).toBeCloseTo(charges - paid, 2);
    expect(text).toContain(gbp(due));
  });

  it('expense report: net plus VAT equals the reimbursement', () => {
    const text = blocks(getTemplateContent('expense-report', 'sample')!);
    const at = (label: string) => money(text[text.lastIndexOf(label) + 1]);
    expect(at('Total to reimburse')).toBeCloseTo(at('Net') + at('VAT'), 2);
  });
});
