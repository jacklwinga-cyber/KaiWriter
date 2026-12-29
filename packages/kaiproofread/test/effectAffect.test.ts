/** “effect” used for “affect” after will/can/could, with controls where “effect” (bring about) is right. */
import { it, expect } from 'vitest';
import { vocabularyFindings } from '../src/vocabulary.js';
it('effect/affect: flags the verb after will or can, but not things people bring about', () => {
  const f = (t: string) => vocabularyFindings(t).filter((x) => x.original.toLowerCase() === 'effect').length;
  expect(f('The news will effect the market.')).toBe(1);
  expect(f('It will effect the results.')).toBe(1);
  expect(f('The weather could effect our plans.')).toBe(1);
  expect(f('The new manager will effect the changes.')).toBe(0);
  expect(f('The board will effect the necessary reforms.')).toBe(0);
  expect(f('We can effect the repairs on Monday.')).toBe(0);
  expect(f('The lawyers will effect the transfer.')).toBe(0);
});
