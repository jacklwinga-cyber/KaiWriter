/** “of” for “off” in phrasal verbs: the mistakes, and nouns that must be left alone. */
import { it, expect } from 'vitest';
import { vocabularyFindings } from '../src/vocabulary.js';
it('flags “turn of the lights”, not “the turn of the century” or “back of the house”', () => {
  const f = (t: string) => vocabularyFindings(t).filter((x) => x.original.toLowerCase() === 'of').map((x) => x.suggestions[0]);
  for (const t of ['Turn of the lights.', 'Please switch of the boiler.', 'He took of his coat.', 'Can you get of the bus here?', 'We need to log of now.', 'They paid of the loan.', 'She called of the meeting.']) expect(f(t), t).toEqual(['off']);
  for (const t of ['Back of the house.', 'Fall of the empire.', 'Sign of the times.', 'At the turn of the century.', 'A log of the error.', 'In a show of the strength.', 'The set of the film.', 'Call of the wild.', 'We heard the call of the wild.', 'It was a sign of the times.', 'The first drop of the season.']) expect(f(t), t).toEqual([]);
});
