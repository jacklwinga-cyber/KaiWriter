/**
 * Accuracy and speed of the offline proofreader, measured on fixed data so changes can be compared.
 * `npm run bench:proofread` also rewrites docs/KAIPROOFREAD_BENCHMARKS.md and the baseline.
 * In the normal test run this fails if accuracy falls below the saved baseline.
 */
import { describe, expect, it } from 'vitest';
import { readFileSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import nspell from 'nspell';
import { handleLanguageRequest, dictionaryFor, type LanguageReply } from '../languageService';
import { DEFAULT_ADVANCED } from '../advancedWriting';
import type { ProofContext } from '../offlineProofreading';
import type { WritingIssue } from '../writingAssist';

const DATA = 'packages/kaiproofread/bench/data';
const BASELINE = 'packages/kaiproofread/bench/baseline.json';
const WRITE = process.env.KAI_BENCH_WRITE === '1';
const load = <T,>(f: string): T => JSON.parse(readFileSync(`${DATA}/${f}`, 'utf8')) as T;
const pud = load<{ sentences: { id: string; text: string }[] }>('pud.json').sentences;
const ewt = load<{ sentences: { id: string; text: string; errors: { original: string; correction: string }[] }[] }>('ewt.json').sentences;
type GrammarCase = { category: string; wrong: string; right: string; original: string; correction: string };
const cases = load<{ cases: GrammarCase[] }>('grammar-cases.json').cases;
const heldout = load<{ cases: GrammarCase[] }>('grammar-heldout.json').cases;
const v3 = load<{ cases: GrammarCase[] }>('grammar-v3.json').cases;

const CORRECTIONS = new Set(['spelling', 'grammar', 'punctuation']);
const ctx: ProofContext = { language: 'en-US', prefs: DEFAULT_ADVANCED, addons: [], accepted: [], includeSuggestions: true };
const words = (t: string) => (t.match(/[\p{L}\p{N}'’]+/gu) ?? []).length;
const pct = (n: number) => `${(n * 100).toFixed(1)}%`;

async function check(text: string, language = 'en-US'): Promise<WritingIssue[]> {
  const out: WritingIssue[] = [];
  await handleLanguageRequest({ id: 1, op: 'document', text, ctx: { ...ctx, language } }, (r: LanguageReply) => { if ('issues' in r) out.push(...r.issues); });
  return out;
}

/** Check many sentences in one request (one per line), then give each its own findings. */
/** Recall, exact fixes and false alarms for a set of grammar cases (controls have no `original`). */
async function scoreGrammar(set: GrammarCase[]) {
  const wrong = await checkEach(set.map((c) => c.wrong));
  const right = await checkEach(set.map((c) => c.right));
  const scored = set.filter((c) => c.original);
  const missed: string[] = [];
  let found = 0, exact = 0, twinsFlagged = 0, optional = 0;
  const perCategory: Record<string, [number, number]> = {};
  set.forEach((c, k) => {
    if (right[k].some((i) => i.kind === 'grammar' || i.kind === 'punctuation')) twinsFlagged += 1;
    if (!c.original) return;
    const at = wordAt(c.wrong, c.original);
    const hit = wrong[k].find((i) => CORRECTIONS.has(i.kind) && covers(i, at, c.original.length));
    perCategory[c.category] ??= [0, 0];
    perCategory[c.category][1] += 1;
    if (!hit) {
      if (wrong[k].some((i) => !CORRECTIONS.has(i.kind) && covers(i, at, c.original.length))) optional += 1;
      missed.push(c.category); return;
    }
    found += 1;
    perCategory[c.category][0] += 1;
    const fixed = hit.suggestions.slice(0, 3).map((sug) => c.wrong.slice(0, hit.offset) + sug + c.wrong.slice(hit.offset + hit.length));
    if (fixed.some((f) => f.replace(/\s+/g, ' ').toLowerCase() === c.right.toLowerCase())) exact += 1;
  });
  return { cases: scored.length, sentences: set.length, recall: +(found / scored.length).toFixed(3), exactFix: +(exact / scored.length).toFixed(3),
    correctedTwinsFlagged: twinsFlagged, missedCategories: [...new Set(missed)].sort(), optionalOnly: optional, perCategory };
}

async function checkEach(texts: string[]): Promise<WritingIssue[][]> {
  const starts: number[] = []; let at = 0;
  for (const t of texts) { starts.push(at); at += t.length + 1; }
  const all = await check(texts.join('\n'));
  return texts.map((t, i) => all.filter((x) => x.offset >= starts[i] && x.offset < starts[i] + t.length).map((x) => ({ ...x, offset: x.offset - starts[i] })));
}

const wordAt = (text: string, w: string) => { const m = new RegExp(`(?<![\\p{L}'])${w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?![\\p{L}])`, 'u').exec(text); return m ? m.index : text.indexOf(w); };
const covers = (i: WritingIssue, at: number, len: number) => i.offset < at + len && at < i.offset + i.length;

describe('KaiProofread benchmarks', () => {
  it('measures false alarms, error recall and speed against the saved baseline', async () => {
    // Correct writing: everything reported is a false alarm (corrections) or optional advice (suggestions).
    const pudIssues = await checkEach(pud.map((s) => s.text));
    const pudWords = pud.reduce((n, s) => n + words(s.text), 0);
    const flat = pudIssues.flat();
    const corrections = flat.filter((i) => CORRECTIONS.has(i.kind));
    const byKind: Record<string, number> = {};
    for (const i of flat) byKind[i.kind] = (byKind[i.kind] ?? 0) + 1;
    const topFalse = Object.entries(corrections.reduce<Record<string, number>>((m, i) => { const k = `${i.kind}: ${i.message.slice(0, 60)}`; m[k] = (m[k] ?? 0) + 1; return m; }, {})).sort((a, b) => b[1] - a[1]).slice(0, 8);
    const falseWords = Object.entries(corrections.filter((i) => i.kind === 'spelling').reduce<Record<string, number>>((m, i) => { m[i.original] = (m[i.original] ?? 0) + 1; return m; }, {})).sort((a, b) => b[1] - a[1]).slice(0, 15);
    // Meaning check for optional rewrites: applying the first suggestion must not drop or add a
    // name, a number or a negation (the words most likely to change what a sentence says). A
    // capitalised word counts as a name only after another word, so a sentence's first word does not.
    const critical = (t: string) => [...(t.toLowerCase().match(/\b(?:not|no|never|none|nor|cannot|\p{L}+n['’]t)\b|\b\d[\d.,]*\b/gu) ?? []), ...(t.match(/(?<=[\p{L}\d,;:]\s)\p{Lu}\p{L}+/gu) ?? [])].sort().join(' ');
    const rewrites = pudIssues.flatMap((list, k) => list.filter((i) => !CORRECTIONS.has(i.kind) && i.suggestions[0] !== undefined).map((i) => ({ i, text: pud[k].text })));
    const risky = rewrites.filter(({ i, text }) => critical(text) !== critical(`${text.slice(0, i.offset)}${i.suggestions[0]}${text.slice(i.offset + i.length)}`));
    const meaning = { rewrites: rewrites.length, changeNameNumberOrNegation: risky.length, examples: risky.slice(0, 5).map(({ i }) => `${i.original} → ${i.suggestions[0]}`) };
    // PUD mixes British and American writing. A British spelling flagged in American English
    // ("tumour", "programme") is the check doing its job for the chosen dialect, not a false
    // alarm, so it is counted on its own line.
    const otherDialect = await dictionaryFor('en-GB');
    const dialect = corrections.filter((i) => i.kind === 'spelling' && otherDialect.correct(i.original));
    const clean = {
      sentences: pud.length, words: pudWords,
      correctionsPer1k: +(corrections.length / pudWords * 1000).toFixed(2),
      falseAlarmsPer1k: +((corrections.length - dialect.length) / pudWords * 1000).toFixed(2),
      dialectPer1k: +(dialect.length / pudWords * 1000).toFixed(2),
      suggestionsPer1k: +((flat.length - corrections.length) / pudWords * 1000).toFixed(2),
      sentencesWithCorrection: +(pudIssues.filter((l) => l.some((i) => CORRECTIONS.has(i.kind))).length / pud.length).toFixed(3),
    };

    // Real typos in web writing.
    const ewtIssues = await checkEach(ewt.map((s) => s.text));
    const gb = await dictionaryFor('en-US');
    let errors = 0, found = 0, top1 = 0, top4 = 0, nonword = 0, nonwordFound = 0, nonwordTop1 = 0;
    ewt.forEach((s, k) => {
      for (const e of s.errors) {
        errors += 1;
        const at = wordAt(s.text, e.original);
        const hit = ewtIssues[k].find((i) => covers(i, at, e.original.length));
        const isNonword = !gb.correct(e.original) && !gb.correct(e.original.toLowerCase());
        if (isNonword) nonword += 1;
        if (!hit) continue;
        found += 1; if (isNonword) nonwordFound += 1;
        const sug = hit.suggestions.map((x) => x.toLowerCase());
        const want = e.correction.toLowerCase();
        if (sug[0] === want || sug[0]?.endsWith(` ${want}`) || sug[0]?.startsWith(`${want} `)) { top1 += 1; if (isNonword) nonwordTop1 += 1; }
        if (sug.slice(0, 4).some((x) => x === want)) top4 += 1;
      }
    });
    const typos = { errors, recall: +(found / errors).toFixed(3), top1: +(top1 / errors).toFixed(3), top4: +(top4 / errors).toFixed(3),
      nonwordErrors: nonword, nonwordRecall: +(nonwordFound / nonword).toFixed(3), nonwordTop1: +(nonwordTop1 / nonword).toFixed(3) };

    // Grammar and usage errors, each with its corrected twin: the development set, then a held-out set.
    const grammar = await scoreGrammar(cases);
    const held = await scoreGrammar(heldout);
    const coverage = await scoreGrammar(v3);

    // Speed: dictionary build, a fresh 50-page document, and the same document again (dictionary warm).
    const aff = readFileSync('src/vendor/dictionaries/en-GB/index.aff', 'utf8'), dic = readFileSync('src/vendor/dictionaries/en-GB/index.dic', 'utf8');
    let t = performance.now(); nspell(aff, dic); const buildMs = performance.now() - t;
    const page = 'The committee reviewed the quarterly results and agreed that the recieve process could of been faster. There was a long discusion about the budget, and everyone agreed to meet again next week.\n';
    const doc = page.repeat(Math.ceil(150_000 / page.length));
    t = performance.now(); await check(doc, 'en-GB'); const docMs = performance.now() - t;
    const para = page.repeat(10);
    t = performance.now(); await check(para, 'en-GB'); const paraMs = performance.now() - t;
    const speed = { machine: `${os.cpus()[0]?.model ?? 'unknown CPU'} (${os.cpus().length} cores), Node ${process.version}`,
      dictionaryBuildMs: Math.round(buildMs), documentChars: doc.length, documentWords: words(doc), documentMs: Math.round(docMs),
      wordsPerSecond: Math.round(words(doc) / (docMs / 1000)), paragraphMs: +paraMs.toFixed(1) };

    const result = { clean, typos, grammar, held, coverage, meaning, speed };
    if (process.env.KAI_BENCH_REPORT) writeFileSync(process.env.KAI_BENCH_REPORT, JSON.stringify(result, null, 2) + "\n");
    if (WRITE) {
      writeFileSync(BASELINE, JSON.stringify({ clean, typos, grammar: { ...grammar, missedCategories: undefined, perCategory: undefined }, heldout: { ...held, missedCategories: undefined, perCategory: undefined }, coverage: { ...coverage, missedCategories: undefined, perCategory: undefined }, meaning: { ...meaning, examples: undefined } }, null, 2) + '\n');
      writeFileSync('docs/KAIPROOFREAD_BENCHMARKS.md', report(result, byKind, topFalse, falseWords));
    } else {
      const base = JSON.parse(readFileSync(BASELINE, 'utf8')) as typeof result;
      expect(clean.correctionsPer1k).toBeLessThanOrEqual(base.clean.correctionsPer1k + 0.5);
      const baseFalse = (base.clean as { falseAlarmsPer1k?: number }).falseAlarmsPer1k;
      if (baseFalse !== undefined) expect(clean.falseAlarmsPer1k).toBeLessThanOrEqual(baseFalse + 0.5);
      expect(typos.recall).toBeGreaterThanOrEqual(base.typos.recall - 0.02);
      expect(typos.top1).toBeGreaterThanOrEqual(base.typos.top1 - 0.02);
      // Spelling ranking is a separate release gate: overall typo averages must not hide regressions.
      expect(typos.nonwordTop1).toBeGreaterThanOrEqual(base.typos.nonwordTop1);
      expect(typos.nonwordRecall).toBeGreaterThanOrEqual(base.typos.nonwordRecall);
      expect(typos.top4).toBeGreaterThanOrEqual(base.typos.top4);
      expect(grammar.recall).toBeGreaterThanOrEqual(base.grammar.recall - 0.02);
      expect(grammar.correctedTwinsFlagged).toBeLessThanOrEqual(base.grammar.correctedTwinsFlagged);
      const baseMeaning = (base as unknown as { meaning?: Meaning }).meaning;
      if (baseMeaning) expect(meaning.changeNameNumberOrNegation).toBeLessThanOrEqual(baseMeaning.changeNameNumberOrNegation);
      const baseCoverage = (base as unknown as { coverage?: typeof coverage }).coverage;
      if (baseCoverage) {
        expect(coverage.recall).toBeGreaterThanOrEqual(baseCoverage.recall - 0.02);
        expect(coverage.correctedTwinsFlagged).toBeLessThanOrEqual(baseCoverage.correctedTwinsFlagged);
      }
      const baseHeld = (base as unknown as { heldout?: typeof held }).heldout;
      if (baseHeld) {
        expect(held.recall).toBeGreaterThanOrEqual(baseHeld.recall - 0.02);
        expect(held.correctedTwinsFlagged).toBeLessThanOrEqual(baseHeld.correctedTwinsFlagged);
      }
    }
    expect(docMs).toBeLessThan(20_000);
  }, 120_000);
});

const BEFORE_V3: Record<string, string> = {'apostrophe': '3 of 4', 'article': '3 of 4', 'capitals': '2 of 4', 'comma-splice': '1 of 3', 'comparative': '3 of 4', 'conditional': '1 of 3', 'confused': '2 of 5', 'double-negative': '0 of 3', 'fragment': '0 of 3', 'homophone': '2 of 6', 'idiom': '3 of 4', 'irregular': '3 of 4', 'modal': '2 of 4', 'possessive': '2 of 3', 'preposition': '0 of 4', 'pronoun': '2 of 4', 'punctuation': '3 of 4', 'redundant': '0 of 4', 'run-on': '0 of 3', 'singular-plural': '0 of 4', 'subject-verb': '1 of 4', 'tense': '1 of 4', 'transcription': '4 of 5', 'uk-us': '4 of 4', 'verb-form': '3 of 4', 'word-order': '0 of 3'};
type Meaning = { rewrites: number; changeNameNumberOrNegation: number; examples: string[] };
type GrammarScore = { cases: number; sentences: number; recall: number; exactFix: number; correctedTwinsFlagged: number; missedCategories: string[]; optionalOnly: number; perCategory: Record<string, [number, number]> };
function report(r: { clean: Record<string, number>; typos: Record<string, number>; grammar: GrammarScore; held: GrammarScore; coverage: GrammarScore; meaning: Meaning; speed: Record<string, string | number> },
  byKind: Record<string, number>, topFalse: [string, number][], falseWords: [string, number][]): string {
  const { clean, typos, grammar, held, coverage, meaning, speed } = r;
  return `# KaiProofread benchmarks

Measured with \`npm run bench:proofread\` on ${new Date().toISOString().slice(0, 10)}, using KaiWriter's offline
pipeline exactly as the Spelling & Grammar pane runs it (background worker, American English
dictionary, all checks on, default settings). The data is described in
\`packages/kaiproofread/bench/data/README.md\`. The normal test run fails if accuracy drops below
these numbers (\`packages/kaiproofread/bench/baseline.json\`).

## False alarms on correct writing

${clean.sentences} edited news and Wikipedia sentences (${clean.words.toLocaleString('en-GB')} words, UD English PUD).

| Measure | Result |
| --- | --- |
| Corrections (spelling, grammar, punctuation) per 1,000 words | ${clean.correctionsPer1k} |
| … of which British spellings flagged in American English (correct for the chosen dialect) | ${clean.dialectPer1k} |
| **False alarms per 1,000 words** (everything else) | **${clean.falseAlarmsPer1k}** |
| Sentences with at least one correction | ${pct(clean.sentencesWithCorrection)} |
| Optional suggestions (clarity, style, tone) per 1,000 words | ${clean.suggestionsPer1k} |

Everything reported in this set is a false alarm or optional advice. By kind: ${Object.entries(byKind).map(([k, n]) => `${k} ${n}`).join(', ')}.

Most frequent false corrections:

${topFalse.map(([k, n]) => `- ${n} × ${k}`).join('\n')}

Words the dictionary does not know (mostly names and foreign words): ${falseWords.map(([w, n]) => `${w} (${n})`).join(', ')}.

### Meaning check for optional suggestions

Of the ${meaning.rewrites} optional suggestions (clarity, style, tone) with a replacement in this set,
${meaning.changeNameNumberOrNegation} would drop or add a name, a number or a negation (“not”, “no”, “never”) if applied.${meaning.examples.length ? ` Examples: ${meaning.examples.map((e) => `“${e}”`).join(', ')}.` : ''}
This is an automatic proxy: it cannot tell whether other rewordings keep the meaning, which is
why rewrites are only ever suggested, never applied automatically.

## Real typos in web writing

${typos.errors.toLocaleString('en-GB')} typos marked by annotators in the English Web Treebank, in ${ewt.length.toLocaleString('en-GB')} sentences.

| Measure | All typos | Misspellings (not dictionary words) |
| --- | --- | --- |
| Errors | ${typos.errors} | ${typos.nonwordErrors} |
| Found (recall) | ${pct(typos.recall)} | ${pct(typos.nonwordRecall)} |
| First suggestion is the correction | ${pct(typos.top1)} | ${pct(typos.nonwordTop1)} |
| Correction among the first four suggestions | ${pct(typos.top4)} | |

The rest of the typos are real words used wrongly (*inks* for *links*, *contradict* for
*contradicts*), which a dictionary cannot catch.

## Grammar and usage errors

${grammar.cases} errors written for this benchmark, each with a corrected twin (\`grammar-cases.json\`).

| Measure | Result |
| --- | --- |
| Found (recall) | ${pct(grammar.recall)} |
| A suggestion gives exactly the corrected sentence | ${pct(grammar.exactFix)} |
| Corrected twins and controls wrongly flagged (grammar or punctuation) | ${grammar.correctedTwinsFlagged} of ${grammar.sentences} |

Error types not caught yet: ${grammar.missedCategories.join(', ') || 'none'}.

The rules were written with this set in view, so these numbers flatter them. The held-out set
below is the fairer measure.

### Held-out set

${held.cases} different errors and ${held.sentences - held.cases} tricky correct sentences (\`grammar-heldout.json\`), written after the
sentence-level rules and not used to write them.

| Measure | Result |
| --- | --- |
| Found (recall) | ${pct(held.recall)} |
| A suggestion gives exactly the corrected sentence | ${pct(held.exactFix)} |
| Corrected twins and controls wrongly flagged (grammar or punctuation) | ${held.correctedTwinsFlagged} of ${held.sentences} |

Error types with misses: ${held.missedCategories.join(', ') || 'none'}.

History, for honesty: on its first run the held-out set found at least 49 of the 58 errors and
wrongly flagged 3 correct sentences ("Their going rate", "better then than", and "She and I
are" from an older duplicate rule). Those three false alarms were then fixed, and "did went"
and "might of forgotten" were added, so the set has been seen once; new held-out cases should
be added before the next round of rule work.

## Coverage of every grammar area (KaiProofread 3.0)

${coverage.cases} errors, about four for each grammar area in the KaiHub brief, and ${coverage.sentences - coverage.cases}
correct sentences that look like the patterns (\`grammar-v3.json\`). The set was written before the 3.0 rules and
measured first, then the rules were written with it in view, so it shows coverage rather than a fair
accuracy figure. The earlier held-out set above is the fairer check that nothing was overfitted.

| Measure | Before the 3.0 rules | Now |
| --- | --- | --- |
| Found as a correction (recall) | 44.6% (45 of 101) | ${pct(coverage.recall)} |
| A suggestion gives exactly the corrected sentence | 36.6% | ${pct(coverage.exactFix)} |
| Found only as an optional suggestion (clarity or style) | not measured | ${coverage.optionalOnly} |
| Corrected twins and controls wrongly flagged (grammar or punctuation) | 0 of 143 | ${coverage.correctedTwinsFlagged} of ${coverage.sentences} |

Found as corrections, by area (before → now):

| Area | Before | Now |
| --- | --- | --- |
${Object.entries(coverage.perCategory).sort().map(([k, [f, n]]) => `| ${k} | ${(BEFORE_V3[k] ?? '–')} | ${f} of ${n} |`).join('\n')}

Redundant wording (“return back”, “end result”) and sentence fragments are reported on purpose as
optional clarity suggestions, not corrections, because they are often deliberate. Informal words
(“gonna”) are only flagged when the tone goal is set to Formal.

## Speed

${speed.machine}.

| Measure | Result |
| --- | --- |
| Building the dictionary (once per worker) | ${speed.dictionaryBuildMs} ms |
| Checking a ${Number(speed.documentWords).toLocaleString('en-GB')}-word document (about ${Math.round(Number(speed.documentWords) / 500)} pages), dictionary warm | ${Number(speed.documentMs).toLocaleString('en-GB')} ms (${Number(speed.wordsPerSecond).toLocaleString('en-GB')} words a second) |
| Checking one 360-word passage | ${speed.paragraphMs} ms |

In the app this work runs in the background worker, so typing is not blocked while a long
document is checked; the pane shows progress and a new check cancels the old one.
`;
}
