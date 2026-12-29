/**
 * Scores local-model outputs saved by packages/kaiproofread/bench/neural/llm_eval.py.
 * Skipped unless KAI_LLM_EVAL is the folder holding the out-*.json / fresh-*.json files;
 * the models and their outputs are not in the repository. Results are written to
 * $KAI_LLM_EVAL/scores.json. See docs/KAIPROOFREAD_LOCAL_MODELS.md.
 *
 *   KAI_LLM_EVAL=/path/to/outputs npx vitest run src/lib/__tests__/llmEvalScore.test.ts
 */
import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { it } from 'vitest';
import { guardCorrection } from '../../../packages/kaiproofread/src/correctionGuard';
import { handleLanguageRequest, type LanguageReply } from '../languageService';
import { DEFAULT_ADVANCED } from '../advancedWriting';
import type { WritingIssue } from '../writingAssist';
import { applyPlan, planFixes } from '../fixAll';

const DIR = process.env.KAI_LLM_EVAL;
/** Ignore spacing around punctuation, curly versus straight quotes and letter case. */
const norm = (s: string) => s.replace(/\s*([—–])\s*/g, '$1').replace(/[’‘]/g, "'").replace(/[“”]/g, '"').replace(/\s+([,.;:!?)"'])/g, '$1').replace(/(["(])\s+/g, '$1').replace(/[\s"]+/g, ' ').trim().toLowerCase();

async function rulesFix(text: string): Promise<string> {
  const out: WritingIssue[] = [];
  await handleLanguageRequest({ id: 1, op: 'document', text, ctx: { language: 'en-US', prefs: DEFAULT_ADVANCED, addons: [], accepted: [], includeSuggestions: true } }, (r: LanguageReply) => { if ('issues' in r) out.push(...r.issues); });
  return applyPlan(text, planFixes(text, out, 'all').fixes);
}

interface Row { set: string; input: string; want: string; error: boolean; output: string; ms: number }

it.skipIf(!DIR)('score local-model grammar corrections: raw, through the guard, and after the rules', async () => {
  const result: Record<string, unknown> = {};
  const rules = new Map<string, string>();
  for (const file of readdirSync(DIR!).filter((f) => /^(out|fresh)-.*\.json$/.test(f)).sort()) {
    const data = JSON.parse(readFileSync(`${DIR}/${file}`, 'utf8')) as { model: string; loadSeconds: number; peakRssMB: number; rows: Row[] };
    const sets: Record<string, Record<string, number>> = {};
    for (const r of data.rows) {
      if (!rules.has(r.input)) rules.set(r.input, await rulesFix(r.input));
      const ruled = rules.get(r.input)!;
      const guarded = guardCorrection(r.input, r.output).accept ? r.output : r.input;
      const hybrid = ruled !== r.input ? ruled : guarded;
      const s = (sets[r.set] ??= { errors: 0, rawFixed: 0, guardFixed: 0, rulesFixed: 0, hybridFixed: 0, correct: 0, rawChanged: 0, guardChanged: 0, rulesChanged: 0, hybridChanged: 0, totalMs: 0, n: 0 });
      s.totalMs += r.ms; s.n += 1;
      if (r.error) {
        s.errors += 1;
        for (const [k, v] of [['rawFixed', r.output], ['guardFixed', guarded], ['rulesFixed', ruled], ['hybridFixed', hybrid]] as const) s[k] += +(norm(v) === norm(r.want));
      } else {
        s.correct += 1;
        for (const [k, v] of [['rawChanged', r.output], ['guardChanged', guarded], ['rulesChanged', ruled], ['hybridChanged', hybrid]] as const) s[k] += +(norm(v) !== norm(r.input));
      }
    }
    for (const s of Object.values(sets)) { s.msPerSentence = Math.round(s.totalMs / s.n); delete s.totalMs; }
    result[file] = { model: data.model, loadSeconds: data.loadSeconds, peakRssMB: data.peakRssMB, sets };
  }
  writeFileSync(`${DIR}/scores.json`, JSON.stringify(result, null, 1));
}, 1_800_000);
