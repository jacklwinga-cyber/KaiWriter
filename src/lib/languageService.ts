/**
 * The work done by the background language worker, kept free of worker plumbing so tests can
 * call it directly. Dictionaries load once per English variant and stay in memory for the life
 * of the worker, so later checks skip the ~0.1 s build.
 */
import nspell from 'nspell';
import { spellingFindings, splitIntoChunks, editDistance, missingSpace, nearWords, documentConsistencyFindings, maskNonProse, isProseRange, type SpellDictionary, type RememberedCorrection } from '../../packages/kaiproofread/src/index';
import { ADDRESS_RULES, offlineIssues, snippet, type ProofContext } from './offlineProofreading';
import type { WritingIssue } from './writingAssist';
import { oxfordIseForm } from '../../packages/kaiproofread/src/englishVariants';
import { specialistSuggestionWords } from './subjectPacks';
import type { SpellingMatch } from './spellingEngine';

export type Variant = 'en-GB' | 'en-US';
export type LanguageRequest =
  | { id: number; op: 'spell'; text: string; language: string; words: string[]; personal?: string[]; specialist?: string[]; rememberedCorrections?: RememberedCorrection[] }
  | { id: number; op: 'document'; text: string; ctx: ProofContext; chunkSize?: number; rememberedCorrections?: RememberedCorrection[] }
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
    ).then(async ([aff, dic]) => withRareWords(nspell(aff.default, dic.default), variant));
    found.catch(() => dictionaries.delete(variant));
    dictionaries.set(variant, found);
  }
  return found;
}

/**
 * Real but less common words that the Hunspell dictionaries leave out ("subduction",
 * "volcanology", "menhirs"): SCOWL size 70, the largest size its author recommends for spell
 * checking (see src/vendor/lexicon/SCOWL-COPYRIGHT.txt). They are accepted, never suggested.
 */
async function withRareWords(base: SpellDictionary, variant: Variant): Promise<SpellDictionary> {
  const { default: text } = await (variant === 'en-GB' ? import('../vendor/lexicon/scowl70-en-GB.txt?raw') : import('../vendor/lexicon/scowl70-en-US.txt?raw'));
  const rare = new Set(text.split('\n'));
  const common = await commonWordsByLength();
  const isWord = (w: string) => base.correct(w);
  return {
    correct: (w) => {
      if (base.correct(w) || rare.has(w) || rare.has(w.toLowerCase())) return true;
      // British English accepts Oxford -ize spellings ("organize"); the UK dictionary lists only -ise.
      const ise = variant === 'en-GB' ? oxfordIseForm(w) : null;
      return ise !== null && (base.correct(ise) || rare.has(ise));
    },
    suggest: (w) => {
      const found = base.suggest(w);
      // Hunspell finds one-letter slips well but misses some two-letter ones ("matierals" →
      // only "laterals"; "maintainance" → nothing). Then look through the common words too.
      if (/^\p{Lu}/u.test(w)) {
        // Capitalised words are often names: their candidates stay exactly as the name checks
        // were tuned with. A short one the dictionary cannot place is usually a name ("Shen").
        if (found.some((s) => editDistance(w, s) <= 1) || w.length < 7) return found;
        return [...new Set([...found, ...nearWords(w, common, isWord).map((n) => caseOf(w, n))])];
      }
      // An ordinary word: a one-letter match need not be the word meant ("rewieved" has
      // "relieved" one letter away, but "reviewed" was meant), so the common words are searched
      // too, three letters deep for long words ("accidenlty" → "accidentally"). Ranking then
      // puts the likeliest first.
      const joined = missingSpace(w);
      if (w.length < 5 && found.some((s) => editDistance(w, s) <= 1)) return [...new Set([...found, ...joined])];
      const near = nearWords(w, common, isWord, 6, w.length >= 8 ? 3 : 2);
      return [...new Set([...found, ...near, ...joined])];
    },
  };
}

let commonWords: Promise<Map<number, string[]>> | null = null;
/** KaiLexicon's common words (SCOWL levels up to 50), grouped by length, for nearWords. */
function commonWordsByLength(): Promise<Map<number, string[]>> {
  if (!commonWords) {
    commonWords = import('../vendor/lexicon/rank-en.txt?raw').then(({ default: text }) => {
      const byLength = new Map<number, string[]>();
      for (const line of text.split('\n')) {
        const tab = line.indexOf('\t');
        if (tab < 0 || Number(line.slice(0, tab)) > 50) continue;
        for (const word of line.slice(tab + 1).split(' ')) {
          if (!/^[a-z]{3,}$/.test(word)) continue;
          const list = byLength.get(word.length) ?? [];
          list.push(word); byLength.set(word.length, list);
        }
      }
      return byLength;
    });
    commonWords.catch(() => { commonWords = null; });
  }
  return commonWords;
}
const caseOf = (w: string, s: string) => (/^\p{Lu}/u.test(w) ? s[0].toUpperCase() + s.slice(1) : s);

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
async function spell(text: string, language: string, words: string[], personal: string[] = [], rememberedCorrections?: RememberedCorrection[], specialist:string[]=[]): Promise<SpellingMatch[]> {
  const [dictionary, rank] = await Promise.all([dictionaryFor(variantOf(language)), commonnessRank()]);
  return spellingFindings(text, dictionary, { language:variantOf(language), accepted: words, personal, specialist, rememberedCorrections, limit: 500, rank })
    .map((f) => ({ offset: f.offset, original: f.original, suggestions: f.suggestions, ...(f.contextualFirst?{contextualFirst:true as const}:{}) }));
}

/** Handle one request; `post` sends replies (several for a document: one per chunk). */
export async function handleLanguageRequest(req: LanguageRequest, post: (reply: LanguageReply) => void): Promise<void> {
  if (req.op === 'cancel') { cancelled.add(req.id); return; }
  try {
    if (req.op === 'spell') {
      if (!req.language.startsWith('en')) throw new Error('The offline spelling dictionary currently supports English. Choose British or American English to use it.');
      post({ id: req.id, matches: await spell(req.text, req.language, req.words, req.personal, req.rememberedCorrections, req.specialist) });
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
      const spelling = spellingFindings(prosePart, dictionary, { language:variantOf(ctx.language), accepted: ctx.accepted, personal: ctx.personalWords, specialist: specialistSuggestionWords(ctx.addons??[]), rememberedCorrections: req.rememberedCorrections, cache, limit: 1000, rank, document: text })
        .map((f) => ({ offset: f.offset, original: f.original, suggestions: f.suggestions, ...(f.contextualFirst?{contextualFirst:true as const}:{}) }));
      // The checks see the real words (a blanked-out link would break the sentence around it);
      // findings inside links, e-mail addresses and code are dropped afterwards, except the
      // checks that exist for mistyped addresses.
      const issues = total >= 5000 ? [] : offlineIssues(part, { ...ctx, consistency: chunks.length === 1 ? ctx.consistency : false }, spelling).map((issue) => ({
        ...issue, id: `${issue.id}@${start}`, offset: issue.offset + start, context: snippet(text, issue.offset + start, issue.length),
      })).filter(issue => ADDRESS_RULES.has(issue.rule ?? '') || isProseRange(text, masked, issue.offset, issue.length)).slice(0, 5000 - total);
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
