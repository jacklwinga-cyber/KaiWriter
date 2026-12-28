/**
 * The work done by the background language worker, kept free of worker plumbing so tests can
 * call it directly. Dictionaries load once per English variant and stay in memory for the life
 * of the worker, so later checks skip the ~0.1 s build.
 */
import nspell from 'nspell';
import { spellingFindings, splitIntoChunks, documentConsistencyFindings, maskNonProse, isProseRange, type SpellDictionary } from '../../packages/kaiproofread/src/index';
import { offlineIssues, snippet, type ProofContext } from './offlineProofreading';
import type { WritingIssue } from './writingAssist';
import type { SpellingMatch } from './spellingEngine';

export type Variant = 'en-GB' | 'en-US';
export type LanguageRequest =
  | { id: number; op: 'spell'; text: string; language: string; words: string[] }
  | { id: number; op: 'document'; text: string; ctx: ProofContext; chunkSize?: number }
  | { id: number; op: 'cancel' };
export type LanguageReply =
  | { id: number; matches: SpellingMatch[] }
  | { id: number; progress: { done: number; total: number }; issues: WritingIssue[] }
  | { id: number; done: true }
  | { id: number; error: string };

const variantOf = (language: string): Variant => (/^en-(gb|au|nz|ie|za|in)/i.test(language) || language === 'en' ? 'en-GB' : 'en-US');
const dictionaries = new Map<Variant, Promise<SpellDictionary>>();

/** The Hunspell dictionary for a variant, built once. */
export function dictionaryFor(variant: Variant): Promise<SpellDictionary> {
  let found = dictionaries.get(variant);
  if (!found) {
    found = (variant === 'en-GB'
      ? Promise.all([import('../vendor/dictionaries/en-GB/index.aff?raw'), import('../vendor/dictionaries/en-GB/index.dic?raw')])
      : Promise.all([import('../vendor/dictionaries/en-US/index.aff?raw'), import('../vendor/dictionaries/en-US/index.dic?raw')])
    ).then(([aff, dic]) => nspell(aff.default, dic.default));
    found.catch(() => dictionaries.delete(variant));
    dictionaries.set(variant, found);
  }
  return found;
}

let ranks: Promise<(word: string) => number | undefined> | null = null;

/**
 * How common a word is (KaiLexicon, from SCOWL levels; smaller is more common), loaded once.
 * It orders spelling suggestions that are equally close, so "recieve" offers "receive" before
 * rarer look-alikes. Words outside the list are simply unranked.
 */
export function commonnessRank(): Promise<(word: string) => number | undefined> {
  if (!ranks) {
    ranks = import('../vendor/lexicon/rank-en.txt?raw').then(({ default: text }) => {
      const map = new Map<string, number>();
      for (const line of text.split('\n')) {
        const tab = line.indexOf('\t');
        if (tab < 0) continue;
        const level = Number(line.slice(0, tab));
        for (const word of line.slice(tab + 1).split(' ')) if (word && !map.has(word)) map.set(word, level);
      }
      return (word: string) => map.get(word);
    });
    ranks.catch(() => { ranks = null; });
  }
  return ranks;
}

const cancelled = new Set<number>();
const breathe = () => new Promise<void>((r) => setTimeout(r, 0));

/** Spelling only, as the older one-shot worker did (live checking in text fields). */
async function spell(text: string, language: string, words: string[]): Promise<SpellingMatch[]> {
  const [dictionary, rank] = await Promise.all([dictionaryFor(variantOf(language)), commonnessRank()]);
  return spellingFindings(text, dictionary, { accepted: words, limit: 500, rank })
    .map((f) => ({ offset: f.offset, original: f.original, suggestions: f.suggestions }));
}

/** Handle one request; `post` sends replies (several for a document: one per chunk). */
export async function handleLanguageRequest(req: LanguageRequest, post: (reply: LanguageReply) => void): Promise<void> {
  if (req.op === 'cancel') { cancelled.add(req.id); return; }
  try {
    if (req.op === 'spell') {
      if (!req.language.startsWith('en')) throw new Error('The offline spelling dictionary currently supports English. Choose British or American English to use it.');
      post({ id: req.id, matches: await spell(req.text, req.language, req.words) });
      return;
    }
    const { text, ctx } = req;
    const english = ctx.language.startsWith('en');
    if (!english) throw new Error('The offline spelling dictionary currently supports English. Choose British or American English to use it.');
    const [dictionary, rank] = await Promise.all([dictionaryFor(variantOf(ctx.language)), commonnessRank()]);
    const cache = new Map<string, string[] | null>();
    const chunks = splitIntoChunks(text, req.chunkSize ?? 8000);
    const masked = maskNonProse(text);
    const global = chunks.length > 1 && ctx.prefs.clarity && ctx.consistency !== false ? documentConsistencyFindings(text) : [];
    let total = 0;
    for (let i = 0; i < chunks.length; i += 1) {
      if (cancelled.delete(req.id)) return;
      const { start, text: part } = chunks[i];
      const prosePart = masked.slice(start, start + part.length);
      const spelling = spellingFindings(prosePart, dictionary, { accepted: ctx.accepted, cache, limit: 1000, rank })
        .map((f) => ({ offset: f.offset, original: f.original, suggestions: f.suggestions }));
      const issues = total >= 5000 ? [] : offlineIssues(prosePart, { ...ctx, consistency: chunks.length === 1 ? ctx.consistency : false }, spelling).map((issue) => ({
        ...issue, id: `${issue.id}@${start}`, offset: issue.offset + start, context: snippet(text, issue.offset + start, issue.length),
      })).filter(issue => isProseRange(text, masked, issue.offset, issue.length)).slice(0, 5000 - total);
      for (const f of global) {
        if (issues.length + total >= 5000) break;
        if (f.offset < start || f.offset + f.length > start + part.length ||
            issues.some(i => i.offset < f.offset + f.length && f.offset < i.offset + i.length)) continue;
        issues.push({ ...f, id: `consistency-${f.offset}`, source: 'local', context: snippet(text, f.offset, f.length) });
      }
      issues.sort((a, b) => a.offset - b.offset);
      total += issues.length;
      post({ id: req.id, progress: { done: i + 1, total: chunks.length }, issues });
      if (i + 1 < chunks.length) await breathe(); // lets a cancel message in
    }
    cancelled.delete(req.id);
    post({ id: req.id, done: true });
  } catch (err) {
    cancelled.delete(req.id);
    post({ id: req.id, error: err instanceof Error ? err.message : 'The offline writing check could not run.' });
  }
}
