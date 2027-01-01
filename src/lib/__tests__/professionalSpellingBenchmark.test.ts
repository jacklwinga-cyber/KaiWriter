import { readFileSync, writeFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { handleLanguageRequest, type LanguageReply } from '../languageService';

interface Case { id: string; group: string; text: string; original: string; correction: string; offset: number; corrected: string }
interface Dataset { cases: Case[]; controls: string[] }
const initial: Dataset = JSON.parse(readFileSync('packages/kaiproofread/bench/data/professional-spelling-2027-01.json','utf8'));
const ambiguity: Dataset = JSON.parse(readFileSync('packages/kaiproofread/bench/data/spelling-ambiguity-2027-01.json','utf8'));
const data = { cases: [...initial.cases, ...ambiguity.cases], controls: initial.controls };
async function spell(text: string, words: string[] = []) {
  const out: LanguageReply[] = [];
  await handleLanguageRequest({ id: 214, op: 'spell', text, language: 'en-GB', words }, r => out.push(r));
  const reply = out.find(r => 'matches' in r);
  if (!reply || !('matches' in reply)) throw new Error(JSON.stringify(out));
  return reply.matches;
}

describe('frozen UK professional spelling challenge', () => {
  it('measures first choice, top four, detection and clean controls', async () => {
    let found = 0, top1 = 0, top4 = 0;
    const misses: { id: string; suggestions: string[] }[] = [];
    for (const c of data.cases) {
      expect(c.text.slice(c.offset, c.offset + c.original.length), c.id).toBe(c.original);
      const issue = (await spell(c.text)).find(f => f.offset === c.offset && f.original === c.original);
      if (issue) found++;
      if (issue?.suggestions[0] === c.correction) top1++;
      else misses.push({ id: c.id, suggestions: issue?.suggestions ?? [] });
      if (issue?.suggestions.slice(0,4).includes(c.correction)) top4++;
    }
    const flags: { text: string; words: string[] }[] = [];
    for (const text of [...data.cases.map(c=>c.corrected), ...data.controls]) {
      const matches = await spell(text);
      if (matches.length) flags.push({ text, words: matches.map(f=>f.original) });
    }
    const result = { cases: data.cases.length, found, top1, top4, clean: data.cases.length + data.controls.length, flags, misses };
    if (process.env.KAI_SPELL_REPORT) writeFileSync(process.env.KAI_SPELL_REPORT, JSON.stringify(result,null,2)+'\n');
    expect(result.cases).toBe(70);
    // Preserve the verified 2.1.4 results, not just the old 2.1.3 baseline.
    expect(result.found).toBeGreaterThanOrEqual(69);
    expect(result.top1).toBeGreaterThanOrEqual(68);
    expect(result.top4).toBeGreaterThanOrEqual(69);
    expect(result.flags).toEqual([]);
  }, 90000);
});
