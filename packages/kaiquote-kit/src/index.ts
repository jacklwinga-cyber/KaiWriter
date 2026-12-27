/**
 * KaiQuote: the one file format KaiHub apps use to share a quotation or estimate.
 *
 * KaiInvoice writes it (an estimate ▸ "Send to KaiPresent"); KaiPresent reads it to make client
 * slides. A file is plain JSON, made on the person's device and opened by them in another app,
 * so nothing is uploaded to a shared server.
 *
 * Money is stored as whole pence (integers), never as decimals, so an approved amount is carried
 * exactly. Readers must show the quotation's own totals as written and never work them out
 * again: if the lines do not add up, `parseQuote` says so in a warning and changes nothing.
 * Readers must check every file with `parseQuote` before using it: the file comes from outside.
 *
 * No dependencies, no network, no DOM.
 */

export const KAIQUOTE_FORMAT = 'kaihub-quote';
export const KAIQUOTE_VERSION = 1;
export const KAIQUOTE_EXTENSION = '.kaiquote.json';
/** Largest whole file accepted, in characters. */
export const MAX_FILE_CHARS = 400_000;
export const MAX_LINES = 200;
/** Largest amount accepted: £1 billion, in pence. */
export const MAX_PENCE = 100_000_000_000;

export type QuoteKind = 'estimate' | 'quotation' | 'invoice';
export type LineCategory = 'labour' | 'parts' | 'other';
export interface QuoteLine {
  description: string;
  detail: string;
  category: LineCategory;
  quantity: number;
  /** Price for one, in pence, when the line has one. */
  unitPence: number | null;
  /** The line's value before VAT, in pence, as the quotation states it. */
  amountPence: number;
}
export interface QuoteTotals {
  subtotalPence: number;
  /** VAT rate as a percentage, e.g. 20. */
  vatRate: number;
  vatPence: number;
  /** CIS deduction rate as a percentage, or null when CIS does not apply. */
  cisRate: number | null;
  cisPence: number;
  totalPence: number;
  depositPence: number | null;
}
export interface QuoteParty { name: string; address: string; phone: string; email: string; website: string; vatNumber: string }
export interface KaiQuote {
  format: typeof KAIQUOTE_FORMAT;
  version: number;
  createdAt: number;
  /** The app that wrote the file, e.g. "KaiInvoice". */
  createdBy: string;
  kind: QuoteKind;
  /** The quotation's own reference, e.g. "EST-0042". */
  reference: string;
  /** Dates as YYYY-MM-DD. */
  date: string;
  validUntil: string;
  currency: string;
  title: string;
  description: string;
  notes: string;
  company: QuoteParty;
  customer: QuoteParty;
  lines: QuoteLine[];
  totals: QuoteTotals;
}

const LIMIT = { short: 160, address: 400, long: 4000, line: 600 };
const KINDS: QuoteKind[] = ['estimate', 'quotation', 'invoice'];
const CATEGORIES: LineCategory[] = ['labour', 'parts', 'other'];
const CURRENCIES: Record<string, string> = { GBP: '£', EUR: '€', USD: '$' };

/** Plain text only: no control characters (new lines kept where allowed), no angle brackets, trimmed, limited. */
export function cleanText(v: unknown, max: number, multiline = false): string {
  if (typeof v !== 'string') return '';
  const s = multiline ? v.replace(/\r\n?/g, '\n').replace(/\p{Cc}/gu, (ch) => (ch === '\n' ? ch : '')) : v.replace(/\p{Cc}/gu, ' ');
  return s.replace(/[<>]/g, '').trim().slice(0, max);
}
const cleanDate = (v: unknown) => (typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v.trim()) && !Number.isNaN(Date.parse(v.trim())) ? v.trim() : '');
const cleanEmail = (v: unknown) => { const s = cleanText(v, 254); return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(s) ? s : ''; };
const cleanUrl = (v: unknown) => {
  const s = cleanText(v, 300);
  if (!s) return '';
  const w = /^[a-z][a-z0-9+.-]*:/i.test(s) ? s : `https://${s}`;
  return /^https?:\/\/[^\s/$.?#].[^\s]*$/i.test(w) ? w : '';
};
function cleanParty(v: unknown): QuoteParty {
  const o = (v && typeof v === 'object' ? v : {}) as Record<string, unknown>;
  return {
    name: cleanText(o.name, LIMIT.short), address: cleanText(o.address, LIMIT.address, true),
    phone: cleanText(o.phone, 40).replace(/[^\d+()\-.\s]/g, ''), email: cleanEmail(o.email), website: cleanUrl(o.website),
    vatNumber: cleanText(o.vatNumber, 30),
  };
}
/** A whole number of pence, or null when the value is not one. Decimals are refused, not rounded. */
function pence(v: unknown): number | null {
  if (typeof v !== 'number' || !Number.isInteger(v) || Math.abs(v) > MAX_PENCE) return null;
  return v;
}
const rate = (v: unknown): number | null => (typeof v === 'number' && Number.isFinite(v) && v >= 0 && v <= 100 ? Math.round(v * 1000) / 1000 : null);

/**
 * Pounds (as stored by a money system, e.g. 1234.5) to whole pence, exactly: 1.005 → 101, 0.1 + 0.2 → 30.
 * For writers only; readers receive pence and never convert.
 */
export function toPence(pounds: number): number {
  if (!Number.isFinite(pounds)) return 0;
  const p = Number((Math.abs(pounds) * 100).toPrecision(12));
  const r = Math.round(p);
  return pounds < 0 && r !== 0 ? -r : r;
}

/** "£1,234.50" from 123450 pence. Fixed formatting, the same on every device. */
export function formatMoney(pencev: number, currency = 'GBP'): string {
  const neg = pencev < 0;
  const abs = Math.abs(Math.trunc(pencev));
  const pounds = Math.floor(abs / 100).toString().replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  const p = String(abs % 100).padStart(2, '0');
  const sym = CURRENCIES[currency];
  const body = sym ? `${sym}${pounds}.${p}` : `${pounds}.${p} ${currency}`;
  return neg ? `−${body}` : body;
}

/**
 * Checks a KaiQuote file (text or parsed JSON) and returns a clean copy and warnings. Throws with
 * a plain message when the file is not a KaiQuote, comes from a newer version, or any amount is
 * not a whole number of pence (a figure that cannot be carried exactly is refused, not guessed).
 */
export function parseQuote(input: unknown): { quote: KaiQuote; warnings: string[] } {
  let v = input;
  if (typeof v === 'string') {
    if (v.length > MAX_FILE_CHARS) throw new Error('This file is too large to be a KaiQuote.');
    try { v = JSON.parse(v); } catch { throw new Error('This file is not a KaiQuote (it is not readable JSON).'); }
  }
  if (!v || typeof v !== 'object' || (v as Record<string, unknown>).format !== KAIQUOTE_FORMAT) throw new Error('This file is not a KaiQuote.');
  const o = v as Record<string, unknown>;
  const version = Number(o.version);
  if (!Number.isInteger(version) || version < 1) throw new Error('This KaiQuote has no valid version.');
  if (version > KAIQUOTE_VERSION) throw new Error('This KaiQuote was made by a newer app. Update this app to open it.');
  const warnings: string[] = [];
  const bad = (what: string) => new Error(`${what} is not an exact amount in pence, so the quotation was not opened.`);

  const rawLines = Array.isArray(o.lines) ? o.lines : [];
  if (rawLines.length > MAX_LINES) warnings.push(`Only the first ${MAX_LINES} lines were read.`);
  const lines: QuoteLine[] = [];
  rawLines.slice(0, MAX_LINES).forEach((raw, i) => {
    if (!raw || typeof raw !== 'object') return;
    const r = raw as Record<string, unknown>;
    const amount = pence(r.amountPence);
    if (amount === null) throw bad(`Line ${i + 1}'s amount`);
    const unit = r.unitPence === null || r.unitPence === undefined ? null : pence(r.unitPence);
    if (unit === null && r.unitPence !== null && r.unitPence !== undefined) throw bad(`Line ${i + 1}'s price`);
    const q = typeof r.quantity === 'number' && Number.isFinite(r.quantity) ? Math.round(r.quantity * 1000) / 1000 : 1;
    lines.push({
      description: cleanText(r.description, LIMIT.line) || `Item ${i + 1}`, detail: cleanText(r.detail, LIMIT.line, true),
      category: CATEGORIES.includes(r.category as LineCategory) ? r.category as LineCategory : 'other', quantity: q, unitPence: unit, amountPence: amount,
    });
  });

  const t = (o.totals && typeof o.totals === 'object' ? o.totals : {}) as Record<string, unknown>;
  const need = (k: string, label: string) => { const n = pence(t[k]); if (n === null) throw bad(label); return n; };
  const totals: QuoteTotals = {
    subtotalPence: need('subtotalPence', 'The subtotal'), vatRate: rate(t.vatRate) ?? 0, vatPence: need('vatPence', 'The VAT'),
    cisRate: rate(t.cisRate), cisPence: t.cisPence === undefined ? 0 : need('cisPence', 'The CIS deduction'), totalPence: need('totalPence', 'The total'),
    depositPence: t.depositPence === null || t.depositPence === undefined ? null : need('depositPence', 'The deposit'),
  };

  const sum = lines.reduce((s, l) => s + l.amountPence, 0);
  const cur = cleanText(o.currency, 3).toUpperCase();
  const currency = /^[A-Z]{3}$/.test(cur) ? cur : 'GBP';
  if (lines.length && sum !== totals.subtotalPence) warnings.push(`The lines add up to ${formatMoney(sum, currency)}, but the quotation's subtotal is ${formatMoney(totals.subtotalPence, currency)}. The quotation's own figures are shown unchanged; check it in the app that made it.`);
  if (totals.subtotalPence + totals.vatPence - totals.cisPence !== totals.totalPence) warnings.push(`Subtotal plus VAT${totals.cisPence ? ' less CIS' : ''} does not equal the total of ${formatMoney(totals.totalPence, currency)}. The quotation's own figures are shown unchanged.`);

  const quote: KaiQuote = {
    format: KAIQUOTE_FORMAT, version,
    createdAt: typeof o.createdAt === 'number' && Number.isFinite(o.createdAt) ? o.createdAt : 0,
    createdBy: cleanText(o.createdBy, 80),
    kind: KINDS.includes(o.kind as QuoteKind) ? o.kind as QuoteKind : 'quotation',
    reference: cleanText(o.reference, 60), date: cleanDate(o.date), validUntil: cleanDate(o.validUntil), currency,
    title: cleanText(o.title, LIMIT.short), description: cleanText(o.description, LIMIT.long, true), notes: cleanText(o.notes, LIMIT.long, true),
    company: cleanParty(o.company), customer: cleanParty(o.customer), lines, totals,
  };
  return { quote, warnings };
}

/** "27/12/2026" from "2026-12-27" (UK order), or '' for no date. */
export function ukDate(iso: string): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso);
  return m ? `${m[3]}/${m[2]}/${m[1]}` : '';
}
