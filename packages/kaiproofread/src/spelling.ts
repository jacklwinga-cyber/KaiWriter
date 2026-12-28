/**
 * Dictionary spelling for KaiProofread. The engine stays dependency-free: the caller passes any
 * dictionary that can say whether a word is correct and suggest replacements (KaiWriter uses
 * Hunspell dictionaries through nspell). This module decides which words to check, caches
 * repeated words and ranks suggestions.
 */
import type { Finding } from './index.js';
import { protectedSpans, maskLiterals } from './literalSpans.js';

export interface SpellDictionary {
  correct(word: string): boolean;
  suggest(word: string): string[];
}

export interface SpellingOptions {
  /** Words the person has accepted (personal dictionary, add-ons). Compared without case. */
  accepted?: Iterable<string>;
  /** At most this many findings (default 1,000). */
  limit?: number;
  /** At most this many suggestions per word (default 4). */
  suggestions?: number;
  /**
   * Optional ranking: a smaller number is a more common word. Suggestions are ordered by edit
   * distance first, then by this rank, so the likeliest common word comes first.
   */
  rank?: (word: string) => number | undefined;
  /** A cache shared between calls (for example across the chunks of one document). */
  cache?: Map<string, string[] | null>;
}

/** Spans that are not prose: links, e-mail addresses, @handles, #tags, file paths and `code`. */
const NOT_PROSE = /(?:^|\s)[@#][\w-]+|\b[\w-]+(?:[\\/][\w.-]+){2,}/giu;

const WORD = /[\p{L}]+(?:['’][\p{L}]+)*/gu;

/** Blank out spans that are not prose, keeping every offset where it was. */
export function maskNonProse(text: string): string {
  return maskLiterals(text, protectedSpans(text)).replace(NOT_PROSE, (m) => m.replace(/\S/g, '\uFFFC'));
}

/** True when a finding touches only prose, keeping the original UTF-16 offsets. */
export function isProseRange(text: string, masked: string, offset: number, length: number): boolean {
  return text.slice(offset, offset + length) === masked.slice(offset, offset + length);
}

/** Whether a word should be left alone: acronyms, names with inner capitals, and words beside digits. */
function skip(word: string, text: string, at: number): boolean {
  if (word.length < 2 || word.length > 40) return true;
  if (word === word.toUpperCase()) return true; // NASA, IBM
  if (/\p{Lu}/u.test(word.slice(1)) && !/^\p{Lu}+$/u.test(word)) return true; // KaiWriter, iPhone
  const before = text[at - 1] ?? '', after = text[at + word.length] ?? '';
  if (/[\d_]/.test(before) || /[\d_]/.test(after)) return true; // 3rd, x86, var_name
  return false;
}

/**
 * Edit distance where swapping two neighbouring letters counts as one edit ("teh" → "the"),
 * as typing mistakes usually are. Ignores case.
 */
export function editDistance(a: string, b: string): number {
  a = a.toLowerCase(); b = b.toLowerCase();
  if (a === b) return 0;
  let before: number[] = [];
  let prev = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i += 1) {
    const cur = [i];
    for (let j = 1; j <= b.length; j += 1) {
      cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) cur[j] = Math.min(cur[j], before[j - 2] + 1);
    }
    before = prev; prev = cur;
  }
  return prev[b.length];
}

const letters = (w: string) => [...w.toLowerCase()].sort().join('');

/**
 * Order suggestions: closest spelling first; among equally close ones, a word with the same
 * letters (a swapped pair, the commonest typing slip), then the more common word, then the
 * dictionary's own order.
 */
export function rankSuggestions(word: string, suggestions: string[], rank?: (w: string) => number | undefined): string[] {
  const same = letters(word);
  const keyed = suggestions.map((s, i) => ({ s, i, d: editDistance(word, s), a: letters(s) === same ? 0 : 1, r: rank?.(s.toLowerCase()) ?? Number.MAX_SAFE_INTEGER }));
  keyed.sort((a, b) => a.d - b.d || a.a - b.a || a.r - b.r || a.i - b.i);
  return keyed.map((k) => k.s);
}

/** Keep the case of the word being corrected: "Recieve" → "Receive", "RECIEVE" → "RECEIVE". */
function caseLike(word: string, s: string): string {
  if (word === word.toUpperCase() && word.length > 1) return s.toUpperCase();
  if (/^\p{Lu}/u.test(word) && /^\p{Ll}/u.test(s)) return s[0].toUpperCase() + s.slice(1);
  return s;
}

/**
 * Company and business abbreviations the English dictionaries leave out ("Acme plc", "Smith & Co
 * LLP"). They are always accepted, in any case, so letters and invoices aren't flagged.
 */
const BUSINESS_ABBREVIATIONS = new Set(['plc', 'ltd', 'llp', 'llc', 'lp', 'inc', 'gmbh', 'pty', 'cic', 'vat', 'ein', 'ebitda', 'kpi', 'kpis', 'roi', 'faq', 'faqs', 'eta', 'asap', 'hr', 'ceo', 'cfo', 'coo', 'cto']);

/** Dictionary spelling findings for `text`, with UTF-16 offsets. */
export function spellingFindings(text: string, dictionary: SpellDictionary, options: SpellingOptions = {}): Finding[] {
  const accepted = new Set([...(options.accepted ?? [])].map((w) => w.toLowerCase()));
  const limit = options.limit ?? 1000, per = options.suggestions ?? 4;
  if (limit <= 0) return [];
  const cache = options.cache ?? new Map<string, string[] | null>();
  const prose = maskNonProse(text);
  const out: Finding[] = [];
  for (const m of prose.matchAll(WORD)) {
    const word = m[0], at = m.index ?? 0;
    if (skip(word, prose, at) || accepted.has(word.toLowerCase()) || BUSINESS_ABBREVIATIONS.has(word.toLowerCase())) continue;
    // Try the word as written, then without a possessive or curly apostrophe.
    const plain = word.replace(/’/g, "'");
    let result = cache.get(plain);
    if (result === undefined) {
      const ok = dictionary.correct(plain) || dictionary.correct(plain.toLowerCase()) || (/'s$/i.test(plain) && dictionary.correct(plain.slice(0, -2)));
      result = ok ? null : rankSuggestions(plain, dictionary.suggest(plain), options.rank).slice(0, per).map((s) => caseLike(plain, s));
      cache.set(plain, result);
    }
    if (result) {
      out.push({ rule: 'spelling', kind: 'spelling', offset: at, length: word.length, original: word, suggestions: result,
        message: 'Possible spelling error. Choose a replacement or add this word to your dictionary.' });
      if (out.length >= limit) break;
    }
  }
  return out;
}
