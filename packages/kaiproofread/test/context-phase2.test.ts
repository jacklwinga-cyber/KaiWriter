import { describe, expect, it } from 'vitest';
import { documentConsistencyFindings, proofreadDocument, vocabularyFindings } from '../src/index';

describe('new contextual confusion checks', () => {
  const cases = [
    ['I am not sure weather to proceed.', 'weather', 'whether'],
    ['We will go weather or not it rains.', 'weather', 'whether'],
    ['In the passed few weeks, we tested it.', 'passed', 'past'],
    ['Take a deep breathe.', 'breathe', 'breath'],
    ['They were unable to breath.', 'breath', 'breathe'],
    ['Please except our apologies.', 'except', 'accept'],
    ['We visited the construction sight.', 'sight', 'site'],
    ['I bought office stationary for the team.', 'stationary', 'stationery'],
    ['For your piece of mind, we checked it.', 'piece', 'peace'],
    ['Refer to the pervious invoice.', 'pervious', 'previous'],
  ];
  it.each(cases)('finds the intended error in %s', (text, wrong, right) => {
    const hit = vocabularyFindings(text).find(f => f.original === wrong && f.suggestions.includes(right));
    expect(hit).toBeDefined();
    expect(text.slice(hit!.offset, hit!.offset + hit!.length)).toBe(wrong);
  });
  const valid = [
    'I am not sure weather forecasts are reliable.', 'Whether or not it rains, we will go.',
    'She passed the exam.', 'We need breathable material.', 'He took a deep breath.',
    'The policy will effect the change.', 'The court will effect their release.',
    'Everyone except our manager attended.', 'The construction site was quiet.',
    'I bought an office stationary bike.', 'I will give you a piece of my mind.',
    'The pervious concrete allows water through.',
  ];
  it.each(valid)('preserves valid text %s', text => expect(vocabularyFindings(text)).toEqual([]));
});

describe('whole-document consistency', () => {
  const spacer = 'This is a normal sentence. '.repeat(12);
  const text = 'Please check this email. ' + spacer + 'Please check another email. ' + spacer + 'Send an e-mail.';
  it('uses the document majority across separate chunks', () => {
    const findings = [...proofreadDocument(text, { chunkSize: 200 })].flatMap(p => p.findings);
    const consistency = findings.filter(f => f.rule === 'consistency');
    expect(consistency).toHaveLength(1);
    expect(consistency[0].original).toBe('e-mail');
    expect(consistency[0].suggestions).toEqual(['email']);
    expect(text.slice(consistency[0].offset, consistency[0].offset + consistency[0].length)).toBe('e-mail');
    expect([...proofreadDocument(text, { chunkSize: 200, checks: { clarity: false } })].flatMap(p => p.findings).some(f => f.rule === 'consistency')).toBe(false);
  });
  it('does not let code or URLs choose the preferred style', () => {
    const sample = 'Please use email. Please send email. `e-mail e-mail e-mail` https://example.com/e-mail';
    expect(documentConsistencyFindings(sample)).toEqual([]);
  });
  it('does not infer document-wide proper-name spelling from hyphenation', () => {
    expect(documentConsistencyFindings('Southeast Asia. South-east Asia. North-West Region. Northwest Region.')).toEqual([]);
  });
  it('protects fences that span many chunks', () => {
    const sample = 'Before.\n```\n' + 'We could of left. '.repeat(100) + '\n```\nWe could of left.';
    const findings = [...proofreadDocument(sample, { chunkSize: 200 })].flatMap(p => p.findings).filter(f => f.original === 'of');
    expect(findings).toHaveLength(1);
    expect(findings[0].offset).toBe(sample.lastIndexOf('of'));
  });
});
