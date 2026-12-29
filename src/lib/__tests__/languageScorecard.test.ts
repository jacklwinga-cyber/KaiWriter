/**
 * Language scorecard (Phase 12).
 *
 * 1. Next-word prediction, measured on every run: on every word of the news and web sets, how often
 *    the curated context list offers anything, and how often the real next word is first or in the
 *    first three. Fails if it gets worse than today's measurement.
 * 2. KaiProofread scored exactly as the LanguageTool and Harper runs were (docs/KAIPROOFREAD_SCORECARD.md):
 * a grammar error is found when a correction (spelling, grammar or punctuation, not style advice)
 * covers the wrong word, a typo when any finding covers it; a correct sentence is flagged when it
 * gets any correction. Skipped unless KAI_COMPARE is
 * a folder holding fresh-2026-12.json (the frozen held-out set, kept outside this branch); results go to
 * $KAI_COMPARE/kaiproofread-us.json.
 *
 * Not run against `fresh-2026-12.json` while developing: it is measured, never tuned against.
 *
 *   KAI_COMPARE=/path/to/folder npx vitest run src/lib/__tests__/competitorCompare.test.ts
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import { contextFollowers, phraseContextFollowers } from '../../../packages/kaiproofread/src/contextPrediction';
import { handleLanguageRequest, type LanguageReply } from '../languageService';
import { DEFAULT_ADVANCED } from '../advancedWriting';
import type { WritingIssue } from '../writingAssist';

const DIR = process.env.KAI_COMPARE;
const DATA = 'packages/kaiproofread/bench/data/';
const load = (f: string) => JSON.parse(readFileSync(f.includes('/') ? f : DATA + f, 'utf8'));
const CORRECTIONS = new Set(['spelling', 'grammar', 'punctuation']);
const words = (t: string) => (t.match(/[\p{L}\p{N}'’]+/gu) ?? []).length;

async function lint(text: string): Promise<WritingIssue[]> {
  const out: WritingIssue[] = [];
  await handleLanguageRequest({ id: 1, op: 'document', text, ctx: { language: 'en-US', prefs: DEFAULT_ADVANCED, addons: [], accepted: [], includeSuggestions: true } }, (r: LanguageReply) => { if ('issues' in r) out.push(...r.issues); });
  return out;
}
/** All findings for typos (as the competitor scripts do); corrections only for everything else. */
const lintAll = async (texts: string[], all = false) => { const out: WritingIssue[][] = []; for (const t of texts) { const f = await lint(t); out.push(all ? f : f.filter((i) => CORRECTIONS.has(i.kind))); } return out; };
/** Same matching as the competitor scripts: the first whole-word occurrence of the wrong word. */
const hits = (t: string, ls: WritingIssue[], w: string) => {
  const at = t.search(new RegExp(`(?<![\\p{L}'])${w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?![\\p{L}])`, 'u'));
  const i = at < 0 ? t.indexOf(w) : at;
  return ls.find((l) => l.offset < i + w.length && i < l.offset + l.length);
};

/** Share of word positions where a list is offered, and accuracy where it is. */
function prediction(texts: string[]) {
  let positions = 0, offered = 0, top1 = 0, top3 = 0, phraseOffered = 0, phraseTop3 = 0;
  for (const t of texts) {
    const w = t.toLowerCase().replaceAll('’', "'").match(/[a-z]+(?:'[a-z]+)?/g) ?? [];
    for (let i = 1; i < w.length; i++) {
      positions++;
      const c = contextFollowers(w[i - 1]);
      if (c.length) { offered++; if (c[0] === w[i]) top1++; if (c.slice(0, 3).includes(w[i])) top3++; }
      const p = phraseContextFollowers(w.slice(Math.max(0, i - 3), i).join(' ')).candidates;
      if (p.length) { phraseOffered++; if (p.slice(0, 3).includes(w[i])) phraseTop3++; }
    }
  }
  return { positions, offered, top1, top3, phraseOffered, phraseTop3 };
}

it('next-word prediction does not get worse (measured on news and web writing)', () => {
  const news = prediction((load('pud.json').sentences as { text: string }[]).map((s) => s.text));
  const web = prediction((load('ewt.json').sentences as { text: string }[]).map((s) => s.text));
  // Measured 29 Dec 2026: news offered 57 times, 8 right in the first three; web 185 and 23.
  expect(news.offered).toBeGreaterThanOrEqual(57);
  expect(news.top3).toBeGreaterThanOrEqual(8);
  expect(web.offered).toBeGreaterThanOrEqual(185);
  expect(web.top3).toBeGreaterThanOrEqual(23);
  if (DIR) writeFileSync(`${DIR}/prediction.json`, JSON.stringify({ news, web }, null, 1));
});

it.skipIf(!DIR)('KaiProofread on the comparison data', async () => {
  const res: Record<string, unknown> = {};
  const t0 = performance.now();
  const pud = load('pud.json').sentences as { text: string }[];
  const pl = await lintAll(pud.map((s) => s.text));
  const pw = pud.reduce((n, s) => n + words(s.text), 0);
  res.pud = { words: pw, correctionsPer1k: +(pl.flat().length / pw * 1000).toFixed(2) };
  const ewt = load('ewt.json').sentences as { text: string; errors: { original: string; correction: string }[] }[];
  const el = await lintAll(ewt.map((s) => s.text), true);
  let errs = 0, found = 0, top1 = 0, top3 = 0;
  ewt.forEach((s, k) => { for (const e of s.errors) { errs++; const h = hits(s.text, el[k], e.original); if (h) { found++; const sug = h.suggestions.map((x) => x.toLowerCase()); if (sug[0] === e.correction.toLowerCase()) top1++; if (sug.slice(0, 3).includes(e.correction.toLowerCase())) top3++; } } });
  res.typos = { errors: errs, recall: +(found / errs).toFixed(3), top1: +(top1 / errs).toFixed(3), top3: +(top3 / errs).toFixed(3) };
  const gram = async (cases: { wrong: string; right: string; original?: string }[]) => {
    const scored = cases.filter((c) => c.original);
    const w = await lintAll(scored.map((c) => c.wrong)); const r = await lintAll(cases.map((c) => c.right));
    let f = 0; scored.forEach((c, k) => { if (hits(c.wrong, w[k], c.original!)) f++; });
    return { cases: scored.length, recall: +(f / scored.length).toFixed(3), correctSentencesFlagged: r.filter((x) => x.length > 0).length, correctSentences: cases.length };
  };
  res.grammarHeld = await gram(load('grammar-heldout.json').cases);
  res.coverage = await gram(load('grammar-v3.json').cases);
  const fresh = load(`${DIR}/fresh-2026-12.json`);
  res.freshGrammar = await gram(fresh.cases);
  const fs2 = await lintAll(fresh.spelling.map((s: { text: string }) => s.text), true);
  let fd = 0, ft = 0, n = 0;
  fresh.spelling.forEach((s: { text: string; errors: { original: string; correction: string }[] }, k: number) => { for (const e of s.errors) { n++; const h = hits(s.text, fs2[k], e.original); if (h) { fd++; if ((h.suggestions[0] ?? '').toLowerCase() === e.correction.toLowerCase()) ft++; } } });
  res.freshSpelling = { errors: n, detection: +(fd / n).toFixed(3), top1: +(ft / n).toFixed(3) };
  res.seconds = +((performance.now() - t0) / 1000).toFixed(1);
  res.heapMB = Math.round(process.memoryUsage().rss / 1048576);
  writeFileSync(`${DIR}/kaiproofread-us.json`, JSON.stringify(res, null, 1));
}, 1_800_000);
