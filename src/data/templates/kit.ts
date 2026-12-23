/**
 * Design kit for KaiWriter's templates: a consistent, premium look built from
 * real document parts (tables, styled headings, rules), so every template opens
 * as an editable, Word-compatible document rather than a picture of one.
 *
 * Each template is written once as `(v) => blocks`. The same layout is filled
 * with merge fields (`[Client Name]`, completed by the setup wizard) or with a
 * complete, realistic example (Fill with sample content).
 */
import { lexicalBuilder as lb, type BlockNode, type Cell, type Inline, type TableOptions } from '../../lib/lexicalBuilder';

export const { run, para, lines, table, rule, numberedList, richBulletList, buildEditorState } = lb;
export type { BlockNode, Cell, Inline };

/** Accent colours, one per family of templates. Muted, print-safe, AA contrast on white. */
export const ACCENT = {
  navy: '#1F3A5F',
  teal: '#0F5C63',
  forest: '#2F5D3A',
  plum: '#5B2A5C',
  burgundy: '#7A2633',
  graphite: '#333F48',
  bronze: '#7A5318',
} as const;
export type Accent = (typeof ACCENT)[keyof typeof ACCENT];

export const GREY = '#5F6B76';
const TINT: Record<string, string> = {
  [ACCENT.navy]: '#EEF2F7', [ACCENT.teal]: '#E8F3F3', [ACCENT.forest]: '#EDF4EE', [ACCENT.plum]: '#F4EEF4',
  [ACCENT.burgundy]: '#F7EEEF', [ACCENT.graphite]: '#F0F2F3', [ACCENT.bronze]: '#F7F2EA',
};
export const tint = (accent: string) => TINT[accent] ?? '#F2F4F6';

/** Table Design styles that suit each accent. */
const TABLE_STYLE: Record<string, string> = {
  [ACCENT.navy]: 'list-blue', [ACCENT.teal]: 'banded-teal', [ACCENT.forest]: 'list-green', [ACCENT.plum]: 'list-gray',
  [ACCENT.burgundy]: 'list-gray', [ACCENT.graphite]: 'list-gray', [ACCENT.bronze]: 'banded-gold',
};

/** A heading in the accent colour. */
export function h1(content: string, accent: string): BlockNode {
  return lb.heading('h1', content, `color: ${accent}`);
}
export function h2(content: string, accent: string): BlockNode {
  return lb.heading('h2', content, `color: ${accent}`);
}
export function h3(content: string): BlockNode {
  return lb.heading('h3', content);
}

/** Body text. Strings are plain; pass runs for emphasis. */
export const p = (content: Inline, align = '') => para(content, align);
export const justified = (content: Inline) => para(content, 'justify');
export const bold = (content: string, color?: string) => run(content, { bold: true, color });
export const muted = (content: string, size = 13) => run(content, { color: GREY, size: Math.max(size, 12) });
export const small = (content: Inline) => para(typeof content === 'string' ? [muted(content, 11)] : content);
export const gap = () => lb.paragraph(lb.text(''));
export const bullets = (...items: Inline[]) => richBulletList(...items);
export const steps = (...items: Inline[]) => numberedList(...items);

/** "Label: value" with the label in bold. */
export const labelled = (label: string, value: string) => [run(`${label}: `, { bold: true }), run(value)];

/**
 * Letterhead masthead: the sender on the left, the document type and its key
 * references on the right, then a rule. `lines` are address/contact lines.
 */
export function masthead(o: { accent: string; name: string; lines: string[]; kind: string; meta?: [string, string][] }): BlockNode[] {
  const left: BlockNode[] = [
    para([run(o.name, { bold: true, color: o.accent, size: 20 })]),
    ...(o.lines.length ? [lines(o.lines.map((line) => [muted(line, 11)]))] : []),
  ];
  const right: BlockNode[] = [
    para([run(o.kind.toUpperCase(), { bold: true, color: o.accent, size: 24, spacing: 2 })], 'right'),
    ...(o.meta?.length ? [lines(o.meta.map(([k, v]) => [muted(`${k}  `, 11), run(v, { bold: true, size: 12 })]), 'right')] : []),
  ];
  return [table([[{ content: left }, { content: right }]], { borderless: true, widths: [330, 270] }), rule()];
}

/** A title page block for reports, plans and papers. */
export function titleBlock(o: { accent: string; eyebrow: string; title: string; subtitle?: string; meta?: [string, string][] }): BlockNode[] {
  return [
    para([run(o.eyebrow.toUpperCase(), { bold: true, color: o.accent, size: 12, spacing: 2 })]),
    h1(o.title, o.accent),
    ...(o.subtitle ? [para([run(o.subtitle, { color: GREY, size: 15, italic: true })])] : []),
    ...(o.meta?.length ? [keyDetails(o.meta, o.accent)] : []),
    rule(),
  ];
}

/** Two-column key details (reference, dates, parties), labels shaded. */
export function keyDetails(rows: [string, string][], accent: string, widths: number[] = [180, 420]): BlockNode {
  return table(rows.map(([k, v]) => [
    { content: [run(k, { bold: true, color: accent, size: 12 })], background: tint(accent) },
    { content: v },
  ]), { header: false, style: 'grid-light', widths });
}

/** Side-by-side address panels, e.g. "Bill to" and "Ship to" or the two parties. */
export function parties(accent: string, ...panels: { title: string; lines: string[] }[]): BlockNode {
  const width = Math.floor(600 / panels.length);
  return table([panels.map((panel) => ({
    content: [
      para([run(panel.title.toUpperCase(), { bold: true, color: accent, size: 11, spacing: 1 })]),
      lines(panel.lines.map((line, i) => (i === 0 ? [run(line, { bold: true })] : [run(line)]))),
    ],
  }))], { borderless: true, widths: panels.map(() => width) });
}

/** A data table in the accent's table style. The first row is the header. */
export function dataTable(rows: Cell[][], accent: string, o: Omit<TableOptions, 'style'> = {}): BlockNode {
  return table(rows, { style: TABLE_STYLE[accent] ?? 'grid-light', banded: true, ...o });
}

/** Right-aligned totals panel; the last row is the grand total, shaded. */
export function totals(rows: [string, string][], accent: string): BlockNode {
  return table(rows.map(([k, v], i) => {
    const last = i === rows.length - 1;
    return [
      { content: '', borderless: true },
      { content: [run(k, { bold: last, color: last ? accent : GREY })], align: 'right', background: last ? tint(accent) : undefined },
      { content: [run(v, { bold: last, color: last ? accent : undefined })], align: 'right', background: last ? tint(accent) : undefined },
    ];
  }), { header: false, style: 'lines', widths: [250, 210, 140] });
}

/** A shaded call-out panel for key messages, terms or summaries. */
export function callout(accent: string, title: string, ...body: Inline[]): BlockNode {
  return table([[{
    content: [para([run(title, { bold: true, color: accent })]), ...body.map((b) => para(b))],
    background: tint(accent),
  }]], { header: false, style: 'plain', widths: [600] });
}

/** Signature blocks for each party. */
export function signatures(accent: string, ...people: { role: string; name: string; title?: string }[]): BlockNode {
  const width = Math.floor(600 / people.length);
  return table([people.map((person) => ({
    content: [
      para([run(person.role.toUpperCase(), { bold: true, color: accent, size: 11, spacing: 1 })]),
      gap(),
      lines([
        [muted('Signature  ', 11), run('______________________________')],
        [muted('Name  ', 11), run(person.name, { bold: true })],
        ...(person.title ? [[muted('Position  ', 11), run(person.title)]] : []),
        [muted('Date  ', 11), run('____ / ____ / ________')],
      ]),
    ],
  }))], { borderless: true, widths: people.map(() => width) });
}

/** Closing line in small grey type (company registration, confidentiality, etc.). */
export const footerNote = (...notes: string[]) => [rule(), lines(notes.map((line) => [muted(line, 10)]), 'center')];

/** Money in pounds sterling, e.g. 1234.5 -> "£1,234.50". */
export function gbp(amount: number): string {
  return '£' + amount.toLocaleString('en-GB', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

export interface LineItem { description: string; detail?: string; qty: number; unit: string; rate: number; vat?: number }

/** Line items with correct arithmetic: amounts, subtotal, VAT at each rate, total. */
export function priced(items: LineItem[]): { rows: Cell[][]; subtotal: number; vat: number; total: number; vatRates: Map<number, number> } {
  let subtotal = 0;
  const vatRates = new Map<number, number>();
  const rows: Cell[][] = items.map((item) => {
    const amount = Math.round(item.qty * item.rate * 100) / 100;
    subtotal += amount;
    const rate = item.vat ?? 20;
    vatRates.set(rate, (vatRates.get(rate) ?? 0) + amount * rate / 100);
    return [
      { content: item.detail ? [para([run(item.description, { bold: true })]), lines([[muted(item.detail, 11)]])] : item.description },
      `${item.qty} ${item.unit}`,
      gbp(item.rate),
      `${rate}%`,
      gbp(amount),
    ];
  });
  const vat = [...vatRates.values()].reduce((a, b) => a + Math.round(b * 100) / 100, 0);
  return { rows, subtotal: Math.round(subtotal * 100) / 100, vat: Math.round(vat * 100) / 100, total: Math.round((subtotal + vat) * 100) / 100, vatRates };
}

export const LINE_HEADER: Cell[] = ['Description', 'Quantity', 'Unit price', 'VAT', 'Amount'];
export const LINE_WIDTHS = [250, 85, 95, 60, 110];
export const LINE_ALIGN = ['left', 'center', 'right', 'center', 'right'];

/** Placeholder line rows for the wizard version. */
export const blankLines = (n: number): Cell[][] =>
  Array.from({ length: n }, (_, i) => [`[Item ${i + 1} description]`, '[Qty]', '£0.00', '20%', '£0.00']);

/** Build both versions of a template from one layout. */
export function twoWays<V>(layout: (v: V) => BlockNode[], placeholders: V, sample: V): { content: string; sample: string } {
  return { content: buildEditorState(...layout(placeholders)), sample: buildEditorState(...layout(sample)) };
}
