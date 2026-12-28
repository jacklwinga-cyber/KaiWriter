import { describe, expect, it } from 'vitest';
import { ukPhoneProblem } from '../ukPhone';

describe('UK phone number check', () => {
  it('accepts correct numbers however they are spaced', () => {
    for (const ok of ['07700 900123', '07700900123', '020 7946 0958', '0161 496 0123', '+44 7700 900123', '+44 (0)7700 900123', '0044 20 7946 0958',
      '0800 123 456', '0800 123 4567', '(01632) 960123', '01632-960-123', '016977 3456']) expect(ukPhoneProblem(ok), ok).toBeNull();
  });

  it('points out a missing or extra digit', () => {
    expect(ukPhoneProblem('07700 90012')).toMatch(/has 10/);
    expect(ukPhoneProblem('07700 9001234')).toMatch(/has 12/);
    expect(ukPhoneProblem('+44 7700 90012')).toMatch(/has 10/);
    expect(ukPhoneProblem('020 7946 095')).toMatch(/has 10/);
  });

  it('notices a missing 0 and a stray +', () => {
    expect(ukPhoneProblem('7700 900123')).toMatch(/missing the 0/);
    expect(ukPhoneProblem('07700+900123')).toMatch(/only one “\+”/);
  });

  it('leaves other countries, words and part-typed numbers alone', () => {
    for (const skip of ['', '+1 212 555 0100', '+353 1 234 5678', '0033 1 23 45 67 89', 'Office: 020 7946 0958', '07700 900123 ext 4', '0770']) expect(ukPhoneProblem(skip), skip).toBeNull();
  });
});
