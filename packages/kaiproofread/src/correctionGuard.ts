/**
 * The check every machine-made correction must pass before it is offered (Phase 10).
 *
 * A language model asked to "fix the grammar" often rewrites instead: it changes tense, drops
 * a "not", rounds a number or swaps a name. This guard accepts a proposed correction only
 * when it is plainly a correction of the same sentence:
 *
 * - every number, amount, date, time, e-mail and web address is still there, unchanged;
 * - every capitalised word in the middle of a sentence (a likely name) is still there;
 * - quoted text is identical;
 * - negation is unchanged (not, n't, never, no, nothing, none, nobody, neither, nor, without);
 * - only a few words change (at most 2, or 20% of the words for longer sentences);
 * - each changed word is a likely grammar or spelling fix: a small function word (a, the,
 *   is, have, to, of, …), another form of the same word (go → went is too far; walk →
 *   walked is fine), or a near spelling (recieve → receive).
 *
 * Anything else is refused, with the reasons, and the original text stays as it is.
 */

export interface GuardResult {
  accept: boolean;
  /** Why it was refused; empty when accepted. */
  reasons: string[];
  /** Words changed, as [before, after] pairs ('' for an added or removed word). */
  changes: [string, string][];
}

import { VARIANT_PAIRS } from './englishVariants.js';

/** British ↔ American spellings: swapping one for the other is a dialect change, not a fix. */
const VARIANT = new Map<string, string>();
for (const [gb, us] of VARIANT_PAIRS) { VARIANT.set(gb.toLowerCase(), us.toLowerCase()); VARIANT.set(us.toLowerCase(), gb.toLowerCase()); }

const CONTRACTION: [RegExp, string][] = [
  [/\b(\w+)n['’]t\b/gi, '$1 not'], [/\b(\w+)['’]re\b/gi, '$1 are'], [/\b(\w+)['’]ve\b/gi, '$1 have'],
  [/\b(\w+)['’]ll\b/gi, '$1 will'], [/\b(\w+)['’]d\b/gi, '$1 would'], [/\bI['’]m\b/gi, 'I am'], [/\b(it|that|there|what|who|he|she|here|where)['’]s\b/gi, '$1 is'],
];
/** Write every contraction out in full, so "They're" and "They are" compare equal. */
const expandContractions = (s: string) => CONTRACTION.reduce((t, [re, to]) => t.replace(re, to), s.replace(/\bcan['’]t\b/gi, 'can not').replace(/\bwon['’]t\b/gi, 'will not').replace(/\bcannot\b/gi, 'can not'));
/** Commas, semicolons, colons, dashes and brackets: changing these is a style choice the guard leaves to the writer. */
const INNER_PUNCT = /[,;:()\u2013\u2014]|\s-\s/g;

const FACT = /(?:[£$€¥]\s?)?\d(?:[\d,.:/-]*\d)?(?:\s?(?:%|am|pm|mm|cm|km|kg|ml|kwh|kw)\b|%)?|[\w.+-]+@[\w-]+(?:\.[\w-]+)+|https?:\/\/[^\s,;)]+[^\s,;).]|www\.[^\s,;)]+[^\s,;).]/gi;
const NEG_AUX = 'dont doesnt didnt cant wont isnt arent wasnt werent hasnt havent hadnt couldnt wouldnt shouldnt mustnt aint';
const NEGATION = new RegExp(`\\b(?:never|no|nothing|none|nobody|neither|nor|without)\\b|\\b(?:not|cannot|${NEG_AUX.split(' ').join('|')})\\b|n['’]t\\b`, 'gi');
/** Every way of saying "not" counts as the same thing. */
const negations = (s: string) => (s.match(NEGATION) ?? []).map((x) => { const l = x.toLowerCase(); return /^(?:never|no|nothing|none|nobody|neither|nor|without)$/.test(l) ? l : 'not'; });
const QUOTED = /“[^”]*”|"[^"]*"/g;

/** Small words whose swapping, adding or removing is what grammar fixes are made of. */
const FUNCTION_WORDS = new Set(`a an the this that these those some any much many few less fewer
is are was were be been being am 's 're 'm have has had having 've 'd do does did doing will would shall should can could may might must
to of in on at by for from with into onto about than then as
i me my mine we us our you your yours he him his she her it its they them their there theirs who whom whose which what
and or but if so because although though while whether
it's they're you're we're he's she's there's who's let's lets
don't doesn't didn't can't won't isn't aren't wasn't weren't hasn't haven't hadn't couldn't wouldn't shouldn't mustn't
${NEG_AUX}`.split(/\s+/).map((w) => w.replace(/'/g, '')));

/** Words a correction may add: the verb helpers grammar fixes need ("I going" → "I am going"). Adding "that", "the" or other optional words is style. */
const ADDABLE = new Set('am is are was were be been being have has had do does did will would shall should can could to'.split(' '));

const words = (s: string) => (s.match(/[\p{L}\p{N}'’]+/gu) ?? []).map((w) => w.replace(/’/g, "'"));
const lower = (s: string) => s.toLowerCase();
const multiset = (xs: string[]) => { const m = new Map<string, number>(); for (const x of xs) m.set(x, (m.get(x) ?? 0) + 1); return m; };
const sameMultiset = (a: string[], b: string[]) => { const ma = multiset(a), mb = multiset(b); if (ma.size !== mb.size) return false; for (const [k, v] of ma) if (mb.get(k) !== v) return false; return true; };

function editDistance(a: string, b: string): number {
  const d = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i += 1) {
    let prev = d[0]; d[0] = i;
    for (let j = 1; j <= b.length; j += 1) { const t = d[j]; d[j] = Math.min(d[j] + 1, d[j - 1] + 1, prev + (a[i - 1] === b[j - 1] ? 0 : 1)); prev = t; }
  }
  return d[b.length];
}

/** Word-level alignment: the words removed and added, in order, as before/after pairs. */
function wordChanges(a: string[], b: string[]): [string, string][] {
  const n = a.length, m = b.length;
  const dp = Array.from({ length: n + 1 }, () => new Array<number>(m + 1).fill(0));
  for (let i = n - 1; i >= 0; i -= 1) for (let j = m - 1; j >= 0; j -= 1) dp[i][j] = lower(a[i]) === lower(b[j]) && a[i] === b[j] ? dp[i + 1][j + 1] + 1 : Math.max(dp[i + 1][j], dp[i][j + 1]);
  const out: [string, string][] = [];
  let i = 0, j = 0, del: string[] = [], add: string[] = [];
  const flush = () => { const k = Math.max(del.length, add.length); for (let x = 0; x < k; x += 1) out.push([del[x] ?? '', add[x] ?? '']); del = []; add = []; };
  while (i < n || j < m) {
    if (i < n && j < m && a[i] === b[j]) { flush(); i += 1; j += 1; }
    else if (j < m && (i >= n || dp[i][j + 1] >= dp[i + 1][j])) { add.push(b[j]); j += 1; }
    else { del.push(a[i]); i += 1; }
  }
  flush();
  return out;
}

/** True when `before` → `after` looks like a grammar or spelling fix rather than a new word. */
function plausibleFix(before: string, after: string): boolean {
  const b = lower(before).replace(/'/g, ''), a = lower(after).replace(/'/g, '');
  if (!b || !a) return FUNCTION_WORDS.has(b || a);
  if (b === a) return true; // a capital letter only
  if (FUNCTION_WORDS.has(b) && FUNCTION_WORDS.has(a)) return true;
  // Another form of the same word: shared start, short different endings (walk/walked, child/children).
  let p = 0; while (p < Math.min(a.length, b.length) && a[p] === b[p]) p += 1;
  if (p >= 3 && a.length - p <= 4 && b.length - p <= 4) return true;
  // A near spelling of the same word.
  return editDistance(a, b) <= (Math.max(a.length, b.length) >= 7 ? 2 : 1);
}

function sentenceStarts(text: string): Set<number> {
  const starts = new Set<number>([0]);
  for (const m of text.matchAll(/[.!?:]["”’)]?\s+/g)) starts.add((m.index ?? 0) + m[0].length);
  return starts;
}
/** Capitalised words that do not start a sentence: likely names. "I" is not a name. */
function names(text: string): string[] {
  const starts = sentenceStarts(text);
  return [...text.matchAll(/\p{Lu}[\p{L}'’-]*/gu)].filter((m) => !starts.has(m.index ?? 0) && m[0] !== 'I' && !/^I['’]/.test(m[0])).map((m) => m[0]);
}

export function guardCorrection(original: string, proposed: string, maxChangedWords?: number): GuardResult {
  const reasons: string[] = [];
  const a = words(original), b = words(proposed);
  if (!proposed.trim()) return { accept: false, reasons: ['empty'], changes: [] };
  if (!sameMultiset((original.match(FACT) ?? []).map((x) => x.replace(/\s/g, '').toLowerCase()), (proposed.match(FACT) ?? []).map((x) => x.replace(/\s/g, '').toLowerCase()))) reasons.push('numbers, amounts, dates or addresses changed');
  if (!sameMultiset(negations(original), negations(proposed))) reasons.push('negation changed');
  if (!sameMultiset((original.match(QUOTED) ?? []).map((q) => q.slice(1, -1)), (proposed.match(QUOTED) ?? []).map((q) => q.slice(1, -1)))) reasons.push('quoted text changed');
  const kept = new Set(b);
  const lost = names(original).filter((n) => !kept.has(n.replace(/’/g, "'")) && !kept.has(n));
  if (lost.length) reasons.push(`names changed (${lost.join(', ')})`);
  if ((original.match(/[.!?](?:\s|$)/g) ?? []).length !== (proposed.match(/[.!?](?:\s|$)/g) ?? []).length) reasons.push('sentences split or joined');
  if ((original.match(INNER_PUNCT) ?? []).join('') !== (proposed.match(INNER_PUNCT) ?? []).join('')) reasons.push('commas or other punctuation changed');
  const changes = wordChanges(a, b).filter(([x, y]) => x !== y);
  const expandedChanges = wordChanges(words(expandContractions(original)), words(expandContractions(proposed))).filter(([x, y]) => x !== y);
  if (expandedChanges.length < changes.length) reasons.push('contractions written out or shortened');
  const bare = (w: string) => lower(w).replace(/'s?$/, '');
  const dialect = changes.filter(([x, y]) => x && y && VARIANT.get(bare(x)) === bare(y));
  if (dialect.length) reasons.push(`British/American spelling changed (${dialect.map(([x, y]) => `${x} → ${y}`).join(', ')})`);
  const lowerA = a.map(lower);
  const dropped = changes.filter(([x, y]) => x && !y && !lowerA.some((w, i) => w === lower(x) && (lowerA[i + 1] === w || lowerA[i - 1] === w)));
  if (dropped.length) reasons.push(`words removed (${dropped.map(([x]) => x).join(', ')})`);
  const added = changes.filter(([x, y]) => !x && y && !ADDABLE.has(lower(y)));
  if (added.length) reasons.push(`words added (${added.map(([, y]) => y).join(', ')})`);
  const swaps = changes.filter(([x, y]) => x && y && lower(x) !== lower(y) && FUNCTION_WORDS.has(bare(x).replace(/'/g, '')) && FUNCTION_WORDS.has(bare(y).replace(/'/g, '')));
  if (swaps.length > 1) reasons.push('several small words swapped');
  const limit = maxChangedWords ?? Math.max(2, Math.round(a.length * 0.2));
  if (changes.length > limit) reasons.push(`too many words changed (${changes.length}, limit ${limit})`);
  const odd = changes.filter(([x, y]) => !plausibleFix(x, y));
  if (odd.length) reasons.push(`not a correction: ${odd.map(([x, y]) => `${x || '∅'} → ${y || '∅'}`).join(', ')}`);
  return { accept: reasons.length === 0, reasons, changes };
}

const facts = (s: string) => (s.match(FACT) ?? []).map((x) => x.trim()).filter((x) => /\d|@|www\.|https?:/i.test(x));
const key = (x: string) => x.replace(/\s/g, '').toLowerCase();

/**
 * Plain-English notes on facts a rewrite lost, added or flipped: numbers, amounts, dates,
 * addresses, names and "not". Used to warn before an AI rewrite replaces the writer's text;
 * an empty list means none of these changed.
 */
export function factChanges(original: string, proposed: string): string[] {
  const notes: string[] = [];
  const now = new Map<string, number>(); for (const f of facts(proposed)) now.set(key(f), (now.get(key(f)) ?? 0) + 1);
  const was = new Map<string, number>(); for (const f of facts(original)) was.set(key(f), (was.get(key(f)) ?? 0) + 1);
  const seen = new Set<string>();
  for (const f of facts(original)) { const k = key(f); if (!seen.has(k) && (now.get(k) ?? 0) < (was.get(k) ?? 0)) notes.push(`${f} is not in the rewrite`); seen.add(k); }
  seen.clear();
  for (const f of facts(proposed)) { const k = key(f); if (!seen.has(k) && (was.get(k) ?? 0) < (now.get(k) ?? 0)) notes.push(`${f} is new in the rewrite`); seen.add(k); }
  const kept = new Set(words(proposed));
  for (const n of new Set(names(original))) if (!kept.has(n.replace(/’/g, "'")) && !kept.has(n)) notes.push(`${n} is not in the rewrite`);
  const a = negations(original).filter((x) => x === 'not' || x === 'never' || x === 'no').length;
  const b = negations(proposed).filter((x) => x === 'not' || x === 'never' || x === 'no').length;
  if (a !== b) notes.push(b < a ? 'a “not”, “no” or “never” was taken out' : 'a “not”, “no” or “never” was added');
  return notes;
}
