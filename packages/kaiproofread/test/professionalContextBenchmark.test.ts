import { readFileSync, writeFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { contextualGrammarFindings, proofread, planFixes, type Finding } from '../src/index.js';

interface Case { id: string; family: string; wrong: string; offset: number; original: string; correction: string; right: string }
interface Dataset { cases: Case[]; controls: string[]; protected: string[] }
const data = JSON.parse(readFileSync('packages/kaiproofread/bench/data/professional-context-2027-01.json', 'utf8')) as Dataset;
const check = (text: string) => proofread(text, { language: 'en-GB', checks: { spelling: false, clarity: false, tone: false, punctuation: false } }).findings;
const exact = (text: string, right: string, finding: Finding) => finding.suggestions.some(s => text.slice(0, finding.offset) + s + text.slice(finding.offset + finding.length) === right);
const onTarget = (c: Case, f: Finding) => f.offset < c.offset + c.original.length && c.offset < f.offset + f.length;

describe('frozen professional writing challenge (January 2027)', () => {
  it('measures the original challenge, clean twins and protected controls', () => {
    const families: Record<string, { cases: number; detected: number; exact: number }> = {};
    const misses: string[] = [], wrongFixes: string[] = [];
    for (const c of data.cases) {
      expect(c.wrong.slice(c.offset, c.offset + c.original.length), c.id).toBe(c.original);
      expect(c.wrong.slice(0, c.offset) + c.correction + c.wrong.slice(c.offset + c.original.length), c.id).toBe(c.right);
      const f = check(c.wrong);
      const row = families[c.family] ??= { cases: 0, detected: 0, exact: 0 };
      row.cases++;
      if (f.some(a => onTarget(c, a))) row.detected++; else misses.push(c.id);
      if (f.some(a => exact(c.wrong, c.right, a))) row.exact++; else wrongFixes.push(c.id);
    }
    const correct = [...data.cases.map(c => c.right), ...data.controls];
    const cleanFlags = correct.flatMap(text => check(text).map(f => ({ text, rule: f.rule, original: f.original, suggestions: f.suggestions })));
    const protectedFlags = data.protected.flatMap(text => contextualGrammarFindings(text).map(f => ({ text, rule: f.rule })));
    const totals = Object.values(families).reduce((a,b) => ({ cases: a.cases+b.cases, detected: a.detected+b.detected, exact: a.exact+b.exact }), { cases:0, detected:0, exact:0 });
    const result = { totals, families, misses, wrongFixes, cleanSentences: correct.length, cleanFlags, protectedSentences: data.protected.length, protectedFlags };
    if (process.env.KAI_CONTEXT_REPORT) writeFileSync(process.env.KAI_CONTEXT_REPORT, JSON.stringify(result, null, 2)+'\n');
    // Frozen before implementation; every expected edit must remain an exact fix.
    expect(totals).toEqual({ cases: 44, detected: 44, exact: 44 });
    expect(cleanFlags).toEqual([]);
    expect(protectedFlags).toEqual([]);
  });

  it('leaves the newly added patterns review-only, with exact original offsets', () => {
    const text = '😀 Please confirm weather you can attend. We look forward to hear from you. I have been waiting since three hours.';
    const found = contextualGrammarFindings(text).filter(f => ['context-whether-clause', 'context-gerund-complement', 'context-duration-for'].includes(f.rule));
    expect(found.map(f => f.suggestions[0])).toEqual(['whether', 'hearing', 'for']);
    for (const f of found) {
      expect(f.reviewOnly).toBe(true);
      expect(text.slice(f.offset, f.offset + f.length)).toBe(f.original);
      expect(f.contextOffset).toBeLessThanOrEqual(f.offset);
      expect(f.contextOffset + f.contextLength).toBeGreaterThanOrEqual(f.offset + f.length);
    }
    expect(planFixes(text, found, 'all').fixes).toEqual([]);
    expect(planFixes(text, check(text), 'grammar').fixes).toEqual([]);
  });

  it('honours the requested English spelling locale and disabled grammar', () => {
    const text = 'I apologise for cancel the appointment.';
    const find = (language: string) => proofread(text, { language, checks: { spelling: false, clarity: false, tone: false } }).findings.find(f => f.rule === 'context-gerund-object');
    expect(find('en-GB')?.suggestions).toEqual(['cancelling']);
    expect(find('en-US')?.suggestions).toEqual(['canceling']);
    expect(find('en-AU')?.suggestions).toEqual(['cancelling']);
    expect(find('fr-FR')).toBeUndefined();
    expect(proofread(text, { checks: { grammar: false } }).findings.some(f => f.rule === 'context-gerund-object')).toBe(false);
  });

  it.each([
    'I look forward to work with you.', 'Thanks for help with the project.',
    'Thank you for review of the specifications.', 'We look forward to the start of the project.',
    'Thanks for a visit to the workshop.', 'I look forward to hear. From the client.',
    'I look forward to Hear From You.', 'I look forward to `hear` from you.',
    'The carpenter was able to saw boards.', 'The gardener was able to fell trees.',
    'The technician could have read the instructions.', 'We might have had an issue.',
    'Please check weather conditions before travelling.', 'The weather you can see from the window is stormy.',
    'The contractor objects to loose access to the site.', 'Everyone replied except our sincere adviser.',
    'I have been working since three years before the renovation.',
    'I have been waiting since three years, two months and one day ago.',
    'The property has been empty since 2019.', 'I have been here since yesterday.',
    'We have been working since 3 days ago.', 'I have been working since three weeks before Easter.',
  ])('abstains in adversarial or uncertain contexts: %s', text => {
    expect(contextualGrammarFindings(text).filter(f => /^(?:context-gerund-|context-modal-perfect|context-able-infinitive|context-whether-clause|context-lose-access|context-accept-apology|context-duration-for)/.test(f.rule))).toEqual([]);
  });
});
