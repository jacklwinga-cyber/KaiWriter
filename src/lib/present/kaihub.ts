/**
 * KaiPresent and the other KaiHub apps. Each app passes work on as a small versioned file the
 * person saves and opens (no shared server, no direct coupling):
 *
 * - a KaiInvoice quotation or estimate (KaiQuote, .kaiquote.json) becomes client slides. Every
 *   amount is the quotation's own figure, written exactly; nothing is worked out again, and the
 *   review lists any slide where an approved figure has been changed or removed;
 * - KaiNotes notes (KaiNotes Share, .kainotes.json, or plain text/Markdown) become an outline for
 *   a meeting, research or general presentation, using the same planner as documents.
 *
 * The outline is shown for review before any slides are made, as for every other plan.
 */
import { formatMoney, parseQuote, ukDate, type KaiQuote, type QuoteLine } from '../../../packages/kaiquote-kit/src/index';
import { parseNotesFile, textBlocks, type SharedNote } from '../../../packages/kainotes-kit/src/index';
import type { TextNode } from '../design/model';
import { presentationFromOutline } from './generate';
import type { Presentation, SlideSize, Theme } from './model';
import { blankSlide, keySentence, outlineFromDocument, type ConvertMode, type DocBlock, type Outline, type OutlineSlide } from './outline';

export { parseQuote, parseNotesFile };
export type { KaiQuote, SharedNote };

const ROWS_PER_SLIDE = 12;
const KIND_LABEL: Record<KaiQuote['kind'], string> = { estimate: 'Estimate', quotation: 'Quotation', invoice: 'Invoice' };

/** "KaiInvoice estimate EST-0042", for sources and review messages. */
export function quoteSource(q: KaiQuote): string {
  return `${q.createdBy || 'KaiInvoice'} ${KIND_LABEL[q.kind].toLowerCase()}${q.reference ? ` ${q.reference}` : ''}`;
}
const qty = (n: number) => (Number.isInteger(n) ? String(n) : String(n));
const contactLine = (q: KaiQuote) => [q.company.phone, q.company.email, q.company.website.replace(/^https?:\/\//, '')].filter(Boolean).join(' · ');

/** The outline for a quotation, and for each outline slide the exact figures it must keep showing. */
export function outlineFromQuote(q: KaiQuote): { outline: Outline; figures: string[][] } {
  const m = (p: number) => formatMoney(p, q.currency);
  const src = quoteSource(q);
  const slides: OutlineSlide[] = [];
  const figures: string[][] = [];
  const add = (s: OutlineSlide, f: string[] = []) => { s.sources = [src]; slides.push(s); figures.push(f); };

  const label = KIND_LABEL[q.kind];
  const title = q.title || `${label}${q.reference ? ` ${q.reference}` : ''}`;
  const t = blankSlide('title', title);
  t.message = [q.customer.name ? `Prepared for ${q.customer.name}` : '', q.date ? ukDate(q.date) : ''].filter(Boolean).join(' · ') || '[Add a subtitle]';
  t.notes = q.company.name ? `From ${q.company.name}.` : '';
  add(t);

  if (q.description) {
    const s = blankSlide('content', 'About the work');
    s.points = q.description.split(/\n+/).map((p) => keySentence(p.trim())).filter(Boolean).slice(0, 6);
    s.notes = q.description;
    if (s.points.length) add(s);
  }

  const labour = q.lines.filter((l) => l.category === 'labour');
  const parts = q.lines.filter((l) => l.category === 'parts');
  if (labour.length && parts.length) {
    const s = blankSlide('comparison', 'What is included');
    s.labels = ['Work', 'Materials'];
    s.points = labour.slice(0, 8).map((l) => l.description);
    s.points2 = parts.slice(0, 8).map((l) => l.description);
    if (labour.length > 8 || parts.length > 8) s.notes = 'The full list is on the price breakdown slides.';
    add(s);
  } else if (q.lines.length) {
    const s = blankSlide('content', 'Scope of work');
    s.points = q.lines.slice(0, 8).map((l) => l.description);
    if (q.lines.length > 8) s.notes = `${q.lines.length - 8} more items are on the price breakdown slides.`;
    add(s);
  }

  const showUnit = q.lines.some((l) => l.unitPence !== null);
  const row = (l: QuoteLine) => (showUnit ? [l.description, qty(l.quantity), l.unitPence === null ? '' : m(l.unitPence), m(l.amountPence)] : [l.description, qty(l.quantity), m(l.amountPence)]);
  const head = showUnit ? ['Item', 'Qty', 'Price', 'Amount'] : ['Item', 'Qty', 'Amount'];
  const chunks = Math.ceil(q.lines.length / ROWS_PER_SLIDE);
  for (let c = 0; c < chunks; c++) {
    const lines = q.lines.slice(c * ROWS_PER_SLIDE, (c + 1) * ROWS_PER_SLIDE);
    const s = blankSlide('table', chunks > 1 ? `Price breakdown (${c + 1} of ${chunks})` : 'Price breakdown');
    s.table = [head, ...lines.map(row)];
    s.message = `Prices before VAT, exactly as on ${src}.`;
    s.notes = lines.filter((l) => l.detail).map((l) => `${l.description}: ${l.detail}`).join('\n');
    add(s, lines.map((l) => m(l.amountPence)));
  }

  const tt = q.totals;
  const summary: string[][] = [['', 'Amount'], ['Subtotal', m(tt.subtotalPence)]];
  if (tt.vatPence || tt.vatRate) summary.push([`VAT at ${tt.vatRate}%`, m(tt.vatPence)]);
  if (tt.cisPence) summary.push([`CIS deduction${tt.cisRate !== null ? ` at ${tt.cisRate}%` : ''} (labour only)`, `−${m(tt.cisPence)}`]);
  summary.push([q.kind === 'invoice' ? 'Total due' : 'Total', m(tt.totalPence)]);
  if (tt.depositPence) summary.push(['Deposit to start', m(tt.depositPence)]);
  const sum = blankSlide('table', `${label} total`);
  sum.table = summary;
  sum.message = q.validUntil ? `Valid until ${ukDate(q.validUntil)}. Figures exactly as on ${src}.` : `Figures exactly as on ${src}.`;
  add(sum, summary.slice(1).map((r) => r[1]));

  const next = blankSlide('conclusion', 'Next steps');
  next.points = [
    q.kind === 'invoice' ? 'Payment details are on the invoice' : q.validUntil ? `Accept the ${label.toLowerCase()} by ${ukDate(q.validUntil)}` : `[How to accept the ${label.toLowerCase()}]`,
    tt.depositPence ? `Deposit of ${m(tt.depositPence)} to book the work` : '[When the work can start]',
    '[Any questions before we begin]',
  ];
  next.message = contactLine(q) || '[Add how to contact you]';
  next.notes = q.notes;
  add(next, tt.depositPence ? [m(tt.depositPence)] : []);

  return {
    outline: { title, subtitle: t.message, audience: q.customer.name ? 'Client' : '', purpose: 'proposal', tone: 'professional', language: 'en-GB', slides, notes: [] },
    figures,
  };
}

/**
 * Slides from a quotation's outline. Each slide records the exact figures it shows, so the review
 * can say when one has been changed or removed. The outline may have been edited in review: the
 * figures follow the outline slides by id, so a removed slide takes its figures with it.
 */
export function presentationFromQuote(outline: Outline, figuresById: Record<string, string[]>, source: string, size: SlideSize, options: { theme?: Theme; fit?: (n: TextNode) => TextNode } = {}): Presentation {
  const p = presentationFromOutline(outline, size, { ...options, name: outline.title });
  const slides = { ...p.slides };
  p.deck.artboards.forEach((a, i) => {
    const values = figuresById[outline.slides[i]?.id ?? ''] ?? [];
    if (values.length) slides[a.id] = { ...slides[a.id], figures: { source, values: values.slice(0, 40) } };
  });
  return { ...p, slides };
}

// ---- KaiNotes -------------------------------------------------------------------------------------

export type NotesMode = 'meeting' | 'research' | 'general';
export const NOTES_MODES: Array<{ id: NotesMode; label: string; hint: string }> = [
  { id: 'meeting', label: 'Meeting presentation', hint: 'Key points, then decisions and actions as a table to fill in' },
  { id: 'research', label: 'Research presentation', hint: 'One slide per note or heading, findings first, full text in the speaker notes' },
  { id: 'general', label: 'General presentation', hint: 'One slide per heading or note' },
];

const ACTION = /^(action|todo|to do|ap|next step)s?\s*[:-]\s*/i;
const DECISION = /^(decision|decided|agreed)\s*[:-]\s*/i;

/** Notes from a KaiNotes Share file, or plain text / Markdown pasted or opened as one note. */
export function readNotes(text: string, fileName = 'Notes'): { notes: SharedNote[]; warnings: string[] } {
  const trimmed = text.trim();
  if (trimmed.startsWith('{')) {
    const { file, warnings } = parseNotesFile(trimmed);
    return { notes: file.notes, warnings };
  }
  if (!trimmed) throw new Error('There is no text in these notes.');
  const title = /^#\s+(.+)$/m.exec(trimmed)?.[1].trim() || fileName.replace(/\.[^.]+$/, '') || 'Notes';
  return { notes: [{ id: 'n1', title: title.slice(0, 160), text: trimmed.slice(0, 40_000), tags: [], updatedAt: 0 }], warnings: [] };
}

/**
 * An outline from notes, offline. Each note's headings, lists and paragraphs feed the document
 * planner; for a meeting, lines marked "Action:" or "Decision:" (and unticked [ ] tasks) are
 * gathered on their own slides, and who and when are left as [placeholders] unless the note says.
 */
export function outlineFromNotes(notes: SharedNote[], mode: NotesMode, name = 'Notes'): Outline {
  const blocks: DocBlock[] = [];
  const actions: string[] = [];
  const decisions: string[] = [];
  const several = notes.length > 1;
  const title = several ? name.replace(/\.[^.]+$/, '') : notes[0]?.title || name;
  if (several) blocks.push({ kind: 'heading', level: 1, text: title });
  for (const n of notes) {
    const tb = textBlocks(n.text);
    const ownHeading = tb[0]?.kind === 'heading' && tb[0].text.trim().toLowerCase() === n.title.trim().toLowerCase();
    blocks.push({ kind: 'heading', level: several ? 2 : 1, text: n.title });
    for (const b of ownHeading ? tb.slice(1) : tb) {
      if (b.kind === 'list') {
        const keep: string[] = [];
        b.items.forEach((it, i) => {
          if (mode === 'meeting' && (ACTION.test(it) || b.tasks[i])) actions.push(it.replace(ACTION, ''));
          else if (mode === 'meeting' && DECISION.test(it)) decisions.push(it.replace(DECISION, ''));
          else keep.push(it);
        });
        if (keep.length) blocks.push({ kind: 'list', items: keep });
      } else if (b.kind === 'paragraph' && mode === 'meeting' && ACTION.test(b.text)) actions.push(b.text.replace(ACTION, ''));
      else if (b.kind === 'paragraph' && mode === 'meeting' && DECISION.test(b.text)) decisions.push(b.text.replace(DECISION, ''));
      else if (b.kind === 'heading') blocks.push({ kind: 'heading', level: (several ? 2 : 1) + Math.min(b.level, 3), text: b.text });
      else if (b.kind === 'table') blocks.push({ kind: 'table', rows: b.rows });
      else blocks.push(b);
    }
  }
  const docMode: ConvertMode = mode === 'research' ? 'detailed' : mode === 'meeting' ? 'executive' : 'client';
  const o = outlineFromDocument(blocks, title, docMode);
  const src = several ? `${notes.length} notes from KaiNotes` : `KaiNotes note “${notes[0]?.title ?? title}”`;
  let slides = o.slides.map((s) => ({ ...s, sources: s.sources.map((x) => x.replace(` of ${title}`, ` of ${src}`).replace(title, src)) }));
  if (mode === 'meeting') {
    // A meeting deck closes with what was decided and what happens next, not a generic conclusion.
    slides = slides.filter((s) => s.kind !== 'conclusion');
    if (decisions.length) { const d = blankSlide('content', 'Decisions'); d.points = decisions.slice(0, 10); d.sources = [src]; slides.push(d); }
    if (actions.length) {
      const a = blankSlide('table', 'Actions');
      const who = (s: string) => /(?:^|\s)@([A-Za-z][\w.-]{0,30})/.exec(s)?.[1] ?? /\(([A-Z][a-z]+(?: [A-Z][a-z]+)?)\)\s*$/.exec(s)?.[1] ?? '[Who]';
      const when = (s: string) => /\b(?:by|due)\s+(\d{1,2}\/\d{1,2}(?:\/\d{2,4})?|(?:mon|tues|wednes|thurs|fri|satur|sun)day|next week|end of \w+)\b/i.exec(s)?.[1] ?? '[When]';
      a.table = [['Action', 'Who', 'When'], ...actions.slice(0, 20).map((x) => [x.replace(/\s*@\S+/, '').trim(), who(x), when(x)])];
      a.message = 'Who and when are as written in the notes; [brackets] are for you to fill in.';
      a.sources = [src];
      slides.push(a);
    }
    if (!actions.length && !decisions.length) { const c = blankSlide('conclusion', 'Next steps'); c.points = ['[What happens next]']; c.message = '[Next meeting]'; slides.push(c); }
  }
  return { ...o, title, purpose: mode === 'research' ? 'report' : 'general', slides };
}
