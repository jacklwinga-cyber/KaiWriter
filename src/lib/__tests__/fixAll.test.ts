import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { handleLanguageRequest, type LanguageReply } from '../languageService';
import { DEFAULT_ADVANCED } from '../advancedWriting';
import type { WritingIssue } from '../writingAssist';
import { applyPlan, planFixes, type FixMode } from '../fixAll';

async function check(text: string, language = 'en-GB'): Promise<WritingIssue[]> {
  const out: WritingIssue[] = [];
  await handleLanguageRequest({ id: 1, op: 'document', text, ctx: { language, prefs: DEFAULT_ADVANCED, addons: [], accepted: [], includeSuggestions: true } }, (r: LanguageReply) => { if ('issues' in r) out.push(...r.issues); });
  return out;
}
const fix = async (text: string, mode: FixMode = 'all', language = 'en-GB') => {
  const plan = planFixes(text, await check(text, language), mode);
  return { text: applyPlan(text, plan.fixes), plan };
};

describe('Fix All (Phase 9)', () => {
  it('applies high-confidence grammar fixes in one go', async () => {
    const r = await fix('We could of left earlier. She dont know the answer. Please send the the report.');
    expect(r.text).toBe("We could have left earlier. She doesn't know the answer. Please send the report.");
    expect(r.plan.fixes.map((f) => f.rule)).toEqual(['modal-of', 'agreement', 'repeated-word']);
  }, 60000);
  it('leaves dictionary spelling guesses and style for review', async () => {
    const r = await fix('Please recieve the qwertyx parcel.');
    expect(r.text).toContain('qwertyx');
    expect(r.plan.held).toBeGreaterThan(0);
  }, 60000);
  it('Fix Grammar and Fix Spelling only touch their own kind', async () => {
    const text = 'We could of went there alot.';
    const g = await fix(text, 'grammar'), s = await fix(text, 'spelling'), a = await fix(text, 'all');
    expect(g.text).not.toContain('a lot');
    expect(s.text).toContain('a lot');
    expect(s.text).toContain('could of');
    expect(a.text).toContain('a lot');
    expect(a.text).not.toContain('could of');
  }, 60000);
  it('never touches numbers, amounts, addresses or quoted words', async () => {
    for (const text of ['The total is £1,250 for 3 days work.', 'Email info@example.com or visit www.example.com today.', 'He wrote “we could of won” in the report.', 'She said "there going home" and left.']) {
      const r = await fix(text);
      expect(r.text, text).toBe(text);
    }
  }, 120000);
  it('abstains on correct text: names, a correct sentence, a quotation', async () => {
    for (const text of ['Their invoice was paid on time.', 'Ask Mr Then about the order.', 'The meeting is on Friday 14 March at 10:30.', 'Its handle is loose.']) {
      const r = await fix(text);
      expect(r.text, text).toBe(text);
    }
  }, 120000);
  it('on the practice cases it only ever gives the right sentence or leaves it alone', async () => {
    const load = (f: string) => JSON.parse(readFileSync(`packages/kaiproofread/bench/data/${f}`, 'utf8')).cases as { wrong: string; right: string }[];
    let fixed = 0; const worse: string[] = [];
    for (const c of [...load('grammar-cases.json'), ...load('grammar-v3.json')]) {
      const r = await fix(c.wrong, 'all', 'en-US');
      if (r.text === c.right) fixed += 1; else if (r.text !== c.wrong) worse.push(`${c.wrong} → ${r.text}`);
    }
    expect(worse).toEqual([]);
    expect(fixed).toBeGreaterThan(100);
  }, 600000);
  it('changes nothing in 1,000 correct news sentences', async () => {
    const pud = JSON.parse(readFileSync('packages/kaiproofread/bench/data/pud.json', 'utf8')).sentences as { text: string }[];
    const changed: string[] = [];
    for (const s of pud) { const r = await fix(s.text, 'all', 'en-US'); if (r.text !== s.text) changed.push(`${s.text} → ${r.text}`); }
    expect(changed).toEqual([]);
  }, 600000);
});
