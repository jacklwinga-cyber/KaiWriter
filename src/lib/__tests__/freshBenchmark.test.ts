/**
 * The fresh held-out benchmark (packages/kaiproofread/bench/data/fresh-2026-12.json). The set was
 * committed before its first run and is never used to develop rules. This file only measures.
 * `KAI_BENCH_WRITE=1` saves the numbers to packages/kaiproofread/bench/fresh-results.json; in the
 * normal test run it fails only if a score falls below the saved one.
 */
import { describe, expect, it } from 'vitest';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { handleLanguageRequest, type LanguageReply } from '../languageService';
import { DEFAULT_ADVANCED } from '../advancedWriting';
import type { ProofContext } from '../offlineProofreading';
import type { WritingIssue } from '../writingAssist';

type Case = { category: string; wrong: string; right: string; original: string };
type Spelling = { id: string; text: string; errors: { original: string; correction: string }[] };
const SET = JSON.parse(readFileSync('packages/kaiproofread/bench/data/fresh-2026-12.json', 'utf8')) as { language: string; cases: Case[]; spelling: Spelling[] };
const RESULTS = 'packages/kaiproofread/bench/fresh-results.json';
const CORRECTIONS = new Set(['spelling', 'grammar', 'punctuation']);
const ctx: ProofContext = { language: SET.language, prefs: DEFAULT_ADVANCED, addons: [], accepted: [], includeSuggestions: true };

async function checkEach(texts: string[]): Promise<WritingIssue[][]> {
  const starts: number[] = []; let at = 0;
  for (const t of texts) { starts.push(at); at += t.length + 1; }
  const all: WritingIssue[] = [];
  await handleLanguageRequest({ id: 1, op: 'document', text: texts.join('\n'), ctx }, (r: LanguageReply) => { if ('issues' in r) all.push(...r.issues); });
  return texts.map((t, i) => all.filter((x) => x.offset >= starts[i] && x.offset < starts[i] + t.length).map((x) => ({ ...x, offset: x.offset - starts[i] })));
}
const wordAt = (text: string, w: string) => { const m = new RegExp(`(?<![\\p{L}'])${w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?![\\p{L}])`, 'u').exec(text); return m ? m.index : text.indexOf(w); };
const covers = (i: WritingIssue, at: number, len: number) => i.offset < at + len && at < i.offset + i.length;
const r3 = (n: number) => +n.toFixed(3);
const apply = (text: string, i: WritingIssue, s: string) => (text.slice(0, i.offset) + s + text.slice(i.offset + i.length)).replace(/\s+/g, ' ').trim();

describe('KaiProofread on the fresh held-out set', () => {
  it('measures precision, recall, false alarms, suggestions, speed and memory', async () => {
    const errors = SET.cases.filter((c) => c.original), controls = SET.cases.filter((c) => !c.original);
    const heapBefore = process.memoryUsage().heapUsed;
    const started = performance.now();
    const wrong = await checkEach(errors.map((c) => c.wrong));
    const right = await checkEach(SET.cases.map((c) => c.right));
    const spelt = await checkEach(SET.spelling.map((s) => s.text));
    const ms = performance.now() - started;
    const heapMB = (process.memoryUsage().heapUsed - heapBefore) / 2 ** 20;
    const sentences = errors.length + SET.cases.length + SET.spelling.length;

    // Grammar: a hit is a correction over the wrong words; exact if one of its first three fixes gives the corrected sentence.
    let found = 0, exact = 0, flagsOnWrong = 0, trueFlags = 0;
    const missed: string[] = [];
    errors.forEach((c, k) => {
      const at = wordAt(c.wrong, c.original);
      const corrections = wrong[k].filter((i) => CORRECTIONS.has(i.kind));
      flagsOnWrong += corrections.length;
      const hits = corrections.filter((i) => covers(i, at, c.original.length));
      trueFlags += hits.length;
      if (!hits.length) { missed.push(`${c.category}: ${c.wrong}`); return; }
      found += 1;
      if (hits.some((h) => h.suggestions.slice(0, 3).some((s) => apply(c.wrong, h, s).toLowerCase() === c.right.toLowerCase()))) exact += 1;
    });
    // False alarms: any correction on a correct sentence (the corrected twins and the look-alike controls).
    const falseAlarms = right.map((list, k) => ({ text: SET.cases[k].right, list: list.filter((i) => CORRECTIONS.has(i.kind)) })).filter((x) => x.list.length);
    const controlAlarms = falseAlarms.filter((x) => controls.some((c) => c.right === x.text));

    // Spelling: detected, first suggestion right, right answer in the first three.
    let sErr = 0, sFound = 0, sTop1 = 0, sTop3 = 0;
    const sMissed: string[] = [];
    SET.spelling.forEach((s, k) => {
      for (const e of s.errors) {
        sErr += 1;
        const hit = spelt[k].find((i) => i.kind === 'spelling' && covers(i, wordAt(s.text, e.original), e.original.length));
        if (!hit) { sMissed.push(e.original); continue; }
        sFound += 1;
        const sugg = hit.suggestions.map((x) => x.toLowerCase());
        if (sugg[0] === e.correction.toLowerCase()) sTop1 += 1;
        if (sugg.slice(0, 3).includes(e.correction.toLowerCase())) sTop3 += 1;
      }
    });

    const results = {
      grammar: { errors: errors.length, recall: r3(found / errors.length), precision: r3(flagsOnWrong ? trueFlags / flagsOnWrong : 1), exactFix: r3(exact / errors.length) },
      falseAlarms: { correctSentences: SET.cases.length, flagged: falseAlarms.length, rate: r3(falseAlarms.length / SET.cases.length), lookAlikeControls: controls.length, controlsFlagged: controlAlarms.length },
      spelling: { errors: sErr, detection: r3(sFound / sErr), top1: r3(sTop1 / sErr), top3: r3(sTop3 / sErr) },
      speed: { sentences, msPerSentence: +(ms / sentences).toFixed(2) },
      memory: { heapGrowthMB: +heapMB.toFixed(1) },
      missedGrammar: missed,
      missedSpelling: sMissed,
      falseAlarmExamples: falseAlarms.slice(0, 10).map((x) => `${x.text} → ${x.list.map((i) => `${i.kind}: "${i.original}"`).join('; ')}`),
    };
    console.log(JSON.stringify(results, null, 1));
    if (process.env.KAI_BENCH_WRITE === '1') writeFileSync(RESULTS, `${JSON.stringify(results, null, 1)}\n`);
    else if (existsSync(RESULTS)) {
      const saved = JSON.parse(readFileSync(RESULTS, 'utf8')) as typeof results;
      expect(results.grammar.recall).toBeGreaterThanOrEqual(saved.grammar.recall);
      expect(results.grammar.exactFix).toBeGreaterThanOrEqual(saved.grammar.exactFix);
      expect(results.spelling.detection).toBeGreaterThanOrEqual(saved.spelling.detection);
      expect(results.spelling.top3).toBeGreaterThanOrEqual(saved.spelling.top3);
      expect(results.falseAlarms.flagged).toBeLessThanOrEqual(saved.falseAlarms.flagged);
    }
  }, 120_000);
});
