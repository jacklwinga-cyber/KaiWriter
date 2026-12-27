import { describe, expect, it } from 'vitest';
import { proofread, sentenceGrammarFindings, sentences, tokenize } from '../src/index';

const fixes = (text: string) => sentenceGrammarFindings(text).map((f) => `${f.original}>${f.suggestions[0] ?? ''}`);
const all = (text: string) => proofread(text, { language: 'en-GB' }).findings.filter((f) => f.kind === 'grammar' || f.kind === 'punctuation');

describe('KaiProofread sentence analysis', () => {
  it('corrects "their is" to "there is" without touching possessive "their"', () => {
    expect(fixes('Their is a problem with the invoice.')).toContain('Their>There');
    expect(fixes('I think their are two options.')).toContain('their>there');
    expect(fixes("Their wasn't any time.")).toContain('Their>There');
    for (const ok of ['Their invoice is late.', 'Their house is big.', 'Is their van outside?', 'Their being late is a problem.']) {
      expect(fixes(ok).filter((f) => f.endsWith('>There') || f.endsWith('>there'))).toEqual([]);
    }
  });

  it('splits sentences and tags words', () => {
    expect(sentences('One here. Two there! Three?').length).toBe(3);
    const tags = tokenize('She has wrote the letters').map((t) => t.tag);
    expect(tags[0]).toBe('PRON_SUBJ');
    expect(tags.some((x) => x.startsWith('VERB'))).toBe(true);
  });

  it('corrects verb forms', () => {
    expect(fixes('I seen the film yesterday.')).toContain('seen>saw');
    expect(fixes('She has wrote three letters.')).toContain('wrote>written');
    expect(fixes('Did you went to the shop?')).toContain('went>go');
    expect(fixes('We might of forgotten it.')).toContain('of>have');
    expect(fixes('He can sings well.')).toContain('sings>sing');
    expect(fixes('She walk to work every day.')).toContain('walk>walks');
  });

  it('corrects agreement and confused words in context', () => {
    expect(fixes('There is three reasons for this.').some((f) => f.startsWith('is>are'))).toBe(true);
    expect(fixes('The dog wagged it’s tail.').length).toBeGreaterThan(0);
    expect(fixes('Their going to the park tomorrow.').length).toBeGreaterThan(0);
    expect(fixes('This is better then that.')).toContain('then>than');
  });

  it('leaves correct sentences alone', () => {
    for (const ok of [
      'I saw the film yesterday.',
      'She has written three letters.',
      'He read the report last week.',
      'Their going rate is too high.',
      'This is better than that.',
      'She and I are going.',
      'He got off the bus.',
      'It was quiet, then the storm came.',
    ]) expect(all(ok), ok).toEqual([]);
  });

  it('flags a comma splice only between two full clauses', () => {
    expect(sentenceGrammarFindings('The meeting ran late, it was nearly nine.').some((f) => f.rule === 'comma-splice-pronoun')).toBe(true);
    expect(sentenceGrammarFindings('Quickly, it was nearly nine.').some((f) => f.rule === 'comma-splice-pronoun')).toBe(false);
  });
});
