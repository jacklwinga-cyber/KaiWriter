import { describe, it, expect } from 'vitest';
import { vocabularyFindings } from '../src/vocabulary.js';

/** Fix for one word in a sentence, or undefined when the engine stays quiet about it. */
const fixFor = (text: string, word: string) =>
  vocabularyFindings(text).find((f) => f.original.toLowerCase() === word.toLowerCase())?.suggestions[0];

// [sentence, word, fix]: real mistakes the engine must correct.
const MISTAKES: [string, string, string][] = [
  ['I think there going to be late.', 'there', "they're"],
  ['They said their happy with the work.', 'their', "they're"],
  ['I hope their not too tired.', 'their', "they're"],
  ['The lads left there tools in the van.', 'there', 'their'],
  ['Let me know if your available on Monday.', 'your', "you're"],
  ['Call me when your ready.', 'your', "you're"],
  ['Thank you for you’re payment.', 'you’re', 'your'],
  ['Please send you’re invoice by Friday.', 'you’re', 'your'],
  ['I think its going to rain.', 'its', "it's"],
  ['Its not working.', 'Its', "it's"],
  ['Our advise is to wait until spring.', 'advise', 'advice'],
  ['Thank you for your advise.', 'advise', 'advice'],
  ['One of the wires was lose.', 'lose', 'loose'],
  ['The handle came lose again.', 'lose', 'loose'],
  ['The principle contractor will attend.', 'principle', 'principal'],
  ['It is a matter of principal.', 'principal', 'principle'],
  ['We agreed in principal, but the price changed.', 'principal', 'principle'],
  ['Thank you for the kind complement.', 'complement', 'compliment'],
  ['She paid me a complement on the finish.', 'complement', 'compliment'],
  ['We except card payments.', 'except', 'accept'],
  ['We do not except cash.', 'except', 'accept'],
  ['All rooms are finished accept the kitchen.', 'accept', 'except'],
];

// [sentence, word]: correct English that looks alike, where the engine must stay quiet.
const CORRECT: [string, string][] = [
  ['I think there is a problem.', 'there'],
  ['They said their happy hour starts at five.', 'their'],
  ['They said their late father built it.', 'their'],
  ['I know their going rate is high.', 'their'],
  ['Let me know if your free trial ends.', 'your'],
  ['Check if your right to cancel applies.', 'your'],
  ['When your ready meal arrives, heat it.', 'your'],
  ['You’re welcome to call.', 'you’re'],
  ['The company changed its name.', 'its'],
  ['We value its important features.', 'its'],
  ['Its true value is unknown.', 'Its'],
  ['We advise on all electrical work.', 'advise'],
  ['Let her advise on the colours.', 'advise'],
  ['Our staff that advise on pensions are qualified.', 'advise'],
  ['We have nothing to lose.', 'lose'],
  ['It is win or lose.', 'lose'],
  ['Did they lose the keys?', 'lose'],
  ['The principle of fairness applies.', 'principle'],
  ['The principal contractor will attend.', 'principal'],
  ['You repay it in principal and interest.', 'principal'],
  ['We have a full complement of staff.', 'complement'],
  ['The wine is a complement to the dish.', 'complement'],
  ['Find the complement.', 'complement'],
  ['Everyone except the manager came.', 'except'],
  ['We are open every day except Sunday.', 'except'],
  ['Once finished, accept the changes.', 'accept'],
  ['They all accept the terms.', 'accept'],
  ['We accept card payments.', 'accept'],
];

describe('confused words (Phase 4)', () => {
  it.each(MISTAKES)('corrects “%s”', (text, word, fix) => {
    expect(fixFor(text, word)?.replace(/’/g, "'").toLowerCase()).toBe(fix.replace(/’/g, "'"));
  });
  it.each(CORRECT)('leaves “%s” alone', (text, word) => {
    expect(fixFor(text, word)).toBeUndefined();
  });
});
