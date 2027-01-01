/** Evaluate identical dictionary-backed candidates before/after the opt-in corpus
 * expansion. Existing PUD/EWT corpora were not used to choose the evidence threshold.
 * Count all adjacent prose positions, including abstentions; never cross punctuation.
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import { createVocabularyCatalog } from '../src/catalog';

const catalog = createVocabularyCatalog(async letter => readFileSync('public/lexicon/catalog/' + letter + '.tsv', 'utf8'));
type Counts = { positions: number; offered: number; top1: number; top3: number };
const counts = (): Counts => ({ positions: 0, offered: 0, top1: 0, top3: 0 });
const score = (c: Counts, candidates: string[], actual: string) => {
  c.positions++;
  if (candidates.length) c.offered++;
  if (candidates[0] === actual) c.top1++;
  if (candidates.slice(0, 3).includes(actual)) c.top3++;
};
const load = (file: string): string[] => (JSON.parse(readFileSync('packages/kaiproofread/bench/data/' + file, 'utf8')).sentences as { text: string }[]).map(s => s.text);

it('measures actual locale-accepted next-word and prefix predictions on unchanged news and web corpora', async () => {
  const report = [];
  for (const file of ['pud.json', 'ewt.json']) {
    const curated = counts(), corpus = counts(), basePrefix = counts(), corpusPrefix = counts(), frequencyPrefix = counts();
    const caches = Array.from({ length: 5 }, () => new Map<string, string[]>());
    const cached = async (cache: Map<string, string[]>, key: string, fn: () => Promise<{word:string}[]>) => {
      if (!cache.has(key)) cache.set(key, (await fn()).map(x => x.word));
      return cache.get(key)!;
    };
    for (const text of load(file)) {
      // Skip digits, compounds, punctuation and contractions instead of manufacturing word boundaries.
      const matches = [...text.toLowerCase().matchAll(/(?<![\p{L}\p{N}'’-])[a-z]+(?![\p{L}\p{N}'’-])/gu)];
      for (let i = 1; i < matches.length; i++) {
        const a = matches[i - 1], b = matches[i];
        if (!/^[ \t]+$/.test(text.slice(a.index! + a[0].length, b.index))) continue;
        const previous = a[0], actual = b[0], opts = { language: 'en-US' as const, limit: 3 };
        score(curated, await cached(caches[0], previous, () => catalog.next(previous, opts)), actual);
        score(corpus, await cached(caches[1], previous, () => catalog.next(previous, { ...opts, corpus: true })), actual);
        // Two already typed letters; exclude exact two-letter words from this comparison.
        if (actual.length < 3) continue;
        const prefix = actual.slice(0, 2), key = previous + ' ' + prefix;
        score(basePrefix, await cached(caches[2], key, () => catalog.complete(prefix, { ...opts, previous })), actual);
        score(corpusPrefix, await cached(caches[3], key, () => catalog.complete(prefix, { ...opts, previous, corpus: true })), actual);
        score(frequencyPrefix, await cached(caches[4], key, () => catalog.complete(prefix, { ...opts, previous, corpus: true, frequencyRank: true })), actual);
      }
    }
    report.push({ file, curated, corpus, basePrefix, corpusPrefix, frequencyPrefix });
    expect(frequencyPrefix.top1).toBeGreaterThanOrEqual(corpusPrefix.top1);
    expect(frequencyPrefix.top3).toBeGreaterThanOrEqual(corpusPrefix.top3);
    const freqMin = file === 'pud.json' ? [4016,5516] : [4936,6870];
    expect(frequencyPrefix.top1).toBeGreaterThanOrEqual(freqMin[0]);
    expect(frequencyPrefix.top3).toBeGreaterThanOrEqual(freqMin[1]);
    expect(corpus.top1).toBeGreaterThan(curated.top1);
    expect(corpus.top3).toBeGreaterThan(curated.top3);
    expect(corpusPrefix.top1).toBeGreaterThanOrEqual(basePrefix.top1);
    expect(corpusPrefix.top3).toBeGreaterThanOrEqual(basePrefix.top3);
    // Ratchet the measured 2.1.5 counts without weakening the older baseline.
    const minimum = file === 'pud.json'
      ? { positions: 15159, prefix: 12325, next1: 1722, next3: 2376, prefix1: 2697, prefix3: 3651 }
      : { positions: 16809, prefix: 13196, next1: 1553, next3: 2553, prefix1: 3158, prefix3: 4340 };
    expect(corpus.positions).toBe(minimum.positions);
    expect(corpusPrefix.positions).toBe(minimum.prefix);
    expect(corpus.top1).toBeGreaterThanOrEqual(minimum.next1);
    expect(corpus.top3).toBeGreaterThanOrEqual(minimum.next3);
    expect(corpusPrefix.top1).toBeGreaterThanOrEqual(minimum.prefix1);
    expect(corpusPrefix.top3).toBeGreaterThanOrEqual(minimum.prefix3);
  }
  if (process.env.KAI_PREDICTION_REPORT) writeFileSync(process.env.KAI_PREDICTION_REPORT, JSON.stringify(report, null, 2) + '\n');
}, 180_000);
