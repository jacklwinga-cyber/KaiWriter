import { describe, expect, it } from 'vitest';
import { proofread, vocabularyFindings, ENGINE_VERSION } from '../src/index';

const rules = (text: string, language = 'en-GB') => proofread(text, { language }).findings.map((f) => `${f.rule}:${f.original}>${f.suggestions[0] ?? ''}`);

describe('KaiProofread engine', () => {
  it('reports its version and runs with no options', () => {
    const r = proofread('A short note.');
    expect(r.engine).toBe(`kaiproofread@${ENGINE_VERSION}`);
    expect(r.language).toBe('en-GB');
    expect(r.readability.words).toBe(3);
  });

  it('catches misheard phrases, confused words and repeats', () => {
    const found = rules('For all intensive purposes the plan works. We need to make due with less people. I run everyday. They left there bags. It will effect the results. The affect of the change was small. Who\'s car is this? Please turn of the lights. The the report is late. We have free reign.');
    for (const expected of [
      'misheard-phrase:For all intensive purposes>For all intents and purposes',
      'misheard-phrase:make due with>make do with',
      'confused-word:less>fewer',
      'confused-word:everyday>every day',
      'confused-word:there>their',
      'confused-word:effect>affect',
      'confused-word:affect>effect',
      "confused-word:Who's>Whose",
      'confused-word:of>off',
      'repeated-word:The the>The',
      'misheard-phrase:free reign>free rein',
    ]) expect(found).toContain(expected);
  });

  it('leaves correct writing alone', () => {
    const correct = [
      'The loose thread came away. We will not lose the match.',
      'There were fewer people and less traffic than last year.',
      'The effect on sales was clear, and it will affect the forecast.',
      'Whose turn is it? Who\'s coming tonight?',
      'They parked there because it was free. Their car is blue.',
      'An everyday task. I run every day.',
      'He said that that was fine. It is very very rare. Knock knock.',
      'The free reins hung loose. One and the same.',
      'Turn off the lights. A cup of tea.',
    ];
    for (const text of correct) expect(vocabularyFindings(text), text).toEqual([]);
  });

  it('matches the proofing language for UK and US spelling', () => {
    expect(rules('The color of the centre.', 'en-GB')).toContain('variant-spelling:color>colour');
    expect(rules('The color of the centre.', 'en-US')).toContain('variant-spelling:centre>center');
  });

  it('can switch groups of checks off and caps the number of findings', () => {
    const text = 'For all intensive purposes we could of left. The color is nice.';
    expect(proofread(text, { checks: { grammar: false, spelling: false } }).findings.filter((f) => f.kind === 'grammar' || f.kind === 'spelling')).toEqual([]);
    expect(proofread('the the '.repeat(50), { limit: 5 }).findings.length).toBe(5);
  });

  it('reports findings in order without overlaps, with offsets that point at the text', () => {
    const text = 'We could of went there. I has a idea. The the end.';
    const { findings } = proofread(text);
    for (let i = 1; i < findings.length; i++) expect(findings[i].offset).toBeGreaterThanOrEqual(findings[i - 1].offset + findings[i - 1].length);
    for (const f of findings) expect(text.slice(f.offset, f.offset + f.length)).toBe(f.original);
  });

  it('runs readability only for other languages', () => {
    const r = proofread('Das ist ein kleiner Test.', { language: 'de-DE' });
    expect(r.findings).toEqual([]);
    expect(r.tone).toBeNull();
    expect(r.readability.sentences).toBe(1);
  });
});

describe('shared word lists (rules/kaiproofread-rules.json)', () => {
  it('matches the engine, so apps loading the JSON apply the same rules', async () => {
    const { readFileSync } = await import('node:fs');
    const { rulesData } = await import('../src/index');
    const committed = JSON.parse(readFileSync('packages/kaiproofread/rules/kaiproofread-rules.json', 'utf8'));
    expect(committed).toEqual(rulesData());
  });
});
