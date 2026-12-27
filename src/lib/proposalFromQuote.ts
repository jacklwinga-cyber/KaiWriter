/**
 * A KaiInvoice quotation (KaiQuote file, .kaiquote.json) as a customer proposal document.
 *
 * KaiInvoice stays the source of every figure: amounts, VAT, CIS, totals and deposit are the
 * quotation's own, written exactly and never worked out again. Anything the quotation does not
 * hold (photographs, specification, payment terms, next steps) becomes a [bracketed placeholder]
 * for the person to fill in. Nothing is invented.
 */
import { formatMoney, parseQuote, ukDate, KAIQUOTE_FORMAT, type KaiQuote } from '../../packages/kaiquote-kit/src/index';
import { lexicalBuilder as L, type BlockNode, type Cell } from './lexicalBuilder';


/** True when the text is a KaiQuote file (checked properly later by `parseQuote`). */
export function looksLikeQuote(text: string): boolean {
  return text.length < 500_000 && text.includes(`"${KAIQUOTE_FORMAT}"`);
}

const KIND: Record<KaiQuote['kind'], string> = { estimate: 'estimate', quotation: 'quotation', invoice: 'invoice' };
const muted = (s: string) => L.run(s, { color: '#555555', size: 13 });
// Plain text, so the words typed over it are plain too; Send and export lists any left unfilled.
const placeholder = (s: string) => L.para(`[${s}]`);
const nonEmpty = (s: string) => s.split(/\r?\n/).map((x) => x.trim()).filter(Boolean);

export interface QuoteProposal { name: string; content: string; warnings: string[]; placeholders: number }

export function proposalFromQuote(input: unknown): QuoteProposal {
  const { quote: q, warnings: problems } = parseQuote(input);
  const m = (p: number) => formatMoney(p, q.currency);
  const ref = q.reference ? `${KIND[q.kind]} ${q.reference}` : `KaiInvoice ${KIND[q.kind]}`;
  const blocks: BlockNode[] = [];
  let holes = 0;
  const hole = (s: string) => { holes++; blocks.push(placeholder(s)); };

  blocks.push(L.heading('h1', q.title ? `Proposal: ${q.title}` : 'Proposal'));
  if (!q.title) hole('Add a title for this proposal');
  const forLines = [q.customer.name ? `Prepared for ${q.customer.name}` : '', ...nonEmpty(q.customer.address)].filter(Boolean);
  if (forLines.length) blocks.push(L.lines(forLines));
  else hole('Add the customer’s name and address');
  blocks.push(L.para([muted([`Based on ${ref}`, q.date ? `dated ${ukDate(q.date)}` : '', q.validUntil && q.kind !== 'invoice' ? `valid until ${ukDate(q.validUntil)}` : ''].filter(Boolean).join(', ') + '.')]));

  blocks.push(L.heading('h2', 'About the work'));
  const about = nonEmpty(q.description);
  if (about.length) about.forEach((p) => blocks.push(L.para(p)));
  else hole('Describe the work and what the customer will get');

  blocks.push(L.heading('h2', 'Site photographs'));
  hole('Add site photographs: Insert ▸ Pictures');

  blocks.push(L.heading('h2', 'Specification'));
  const details = q.lines.filter((l) => l.detail);
  if (details.length) blocks.push(L.bulletList(...details.map((l) => `${l.description}: ${l.detail}`)));
  hole('Add materials, finishes and measurements');

  blocks.push(L.heading('h2', 'Costs'));
  const rows: Cell[][] = [[{ content: 'Item', header: true }, { content: 'Qty', header: true, align: 'right' }, { content: 'Unit price', header: true, align: 'right' }, { content: 'Amount', header: true, align: 'right' }]];
  for (const l of q.lines) {
    rows.push([l.detail ? { content: [L.para(l.description), L.para([muted(l.detail)])] } : l.description, { content: String(l.quantity), align: 'right' }, { content: l.unitPence === null ? '' : m(l.unitPence), align: 'right' }, { content: m(l.amountPence), align: 'right' }]);
  }
  const t = q.totals;
  const total = (label: string, value: string, bold = false): Cell[] => [{ content: bold ? L.run(label, { bold: true }) : label, colSpan: 3 }, { content: bold ? L.run(value, { bold: true }) : value, align: 'right' }];
  rows.push(total('Subtotal', m(t.subtotalPence)));
  rows.push(total(`VAT${t.vatRate ? ` at ${t.vatRate}%` : ''}`, m(t.vatPence)));
  if (t.cisRate !== null && t.cisPence) rows.push(total(`CIS deduction at ${t.cisRate}%`, `−${m(t.cisPence)}`));
  rows.push(total('Total', m(t.totalPence), true));
  blocks.push(L.table(rows, { style: 'grid-light', total: true, widths: [300, 60, 110, 130] }));
  if (t.depositPence !== null) blocks.push(L.para(`Deposit to confirm the work: ${m(t.depositPence)}.`));
  blocks.push(L.para([muted(`These figures come exactly from ${ref} in KaiInvoice. To change a price, change it in KaiInvoice and send the quotation again.`)]));

  blocks.push(L.heading('h2', 'Payment terms'));
  const notes = nonEmpty(q.notes);
  if (notes.length) notes.forEach((p) => blocks.push(L.para(p)));
  else hole('Add your payment terms');

  blocks.push(L.heading('h2', 'Next steps'));
  hole('Explain how the customer accepts this proposal');

  const from = [q.company.name, ...nonEmpty(q.company.address), [q.company.phone, q.company.email, q.company.website].filter(Boolean).join(' · '), q.company.vatNumber ? `VAT number ${q.company.vatNumber}` : ''].filter(Boolean);
  if (from.length) blocks.push(L.lines(from));
  else hole('Add your company name and contact details');

  const warnings = [
    `Made from ${ref}. Every figure is the quotation’s own; nothing was worked out again.`,
    ...problems,
    holes ? `${holes} part${holes === 1 ? '' : 's'} in [brackets] still need${holes === 1 ? 's' : ''} your words before you send it.` : '',
  ].filter(Boolean);
  const name = `Proposal – ${q.title || q.customer.name || q.reference || 'from KaiInvoice'}`.slice(0, 120);
  return { name, content: L.buildEditorState(...blocks), warnings, placeholders: holes };
}
