import { describe, expect, it } from 'vitest';
import { proofread, contextualGrammarFindings, planFixes } from '../src/index';

const cases = [
  ['I received the invoice form you yesterday.', 'form', 'from'],
  ['We heard form the customer today.', 'form', 'from'],
  ['He came form the office.', 'form', 'from'],
  ['She returned form the shop.', 'form', 'from'],
  ['Please sign and return the from.', 'from', 'form'],
  ['Please complete the from before Friday.', 'from', 'form'],
  ['They submitted the from yesterday.', 'from', 'form'],
  ['Please check weather we can start.', 'weather', 'whether'],
  ['Can you confirm weather they will attend?', 'weather', 'whether'],
  ['Let us establish weather it is ready.', 'weather', 'whether'],
  ['I forwarded the massage to my manager.', 'massage', 'message'],
  ['She replied to the massage yesterday.', 'massage', 'message'],
  ['He deleted the massage from his inbox.', 'massage', 'message'],
] as const;

const clean = [
  'I received the invoice from you yesterday.', 'We heard from the customer today.',
  'He came from the office.', 'Please sign and return the form.',
  'Please complete the form before Friday.', 'They submitted the form yesterday.',
  'Please check whether we can start.', 'Can you confirm whether they will attend?',
  'I forwarded the message to my manager.', 'She replied to the message yesterday.',
  'I received a massage yesterday.', 'I booked a massage for the client.',
  'The weather is improving.', 'Please check the weather before we leave.',
  'I reviewed the form you sent.', 'The form of the agreement is clear.',
  'Please submit the form to the office.', 'We came from Leeds.',
  'The forwarded massage voucher was accepted.', 'Check weather information before leaving.',
  'https://example.test/form', 'Please check `weather we can start`.',
  'He came form the office'.replace('form','from'),
] as const;

describe('mobile real-word contextual regression (review-only)', () => {
  it.each(cases)('detects %s', (text, original, replacement) => {
    const result = proofread(text, { checks: { clarity: false, tone: false } });
    const issue = result.findings.find(f => f.original === original && f.suggestions.includes(replacement));
    expect(issue).toBeDefined();
    expect(text.slice(issue!.offset, issue!.offset + issue!.length)).toBe(original);
    expect(planFixes(text, [issue!], 'all').fixes).toEqual([]);
  });
  it.each(clean)('preserves %s', text => {
    expect(contextualGrammarFindings(text).filter(f => f.rule.startsWith('context-mobile-'))).toEqual([]);
  });
});
