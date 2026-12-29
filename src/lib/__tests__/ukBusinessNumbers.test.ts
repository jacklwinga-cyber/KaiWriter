import { describe, expect, it } from 'vitest';
import { companyNumberProblem, ukVatProblem } from '../ukBusinessNumbers';

describe('UK VAT number format', () => {
  it('accepts the usual ways of writing it', () => {
    for (const ok of ['', 'GB123456789', 'GB 123 4567 89', '123456789', 'gb123456789', 'GB123456789012', 'GBGD001', 'XI123456789', 'IE6388047V', 'DE123456789']) expect(ukVatProblem(ok), ok).toBeNull();
  });
  it('points out a wrong number of digits or stray letters', () => {
    expect(ukVatProblem('GB 123 4567 8')).toMatch(/has 8/);
    expect(ukVatProblem('GB1234567890')).toMatch(/has 10/);
    expect(ukVatProblem('GB12345678O')).toMatch(/GB followed by 9 digits/);
  });
});

describe('Companies House number format', () => {
  it('accepts 8 digits or two letters and 6 digits', () => {
    for (const ok of ['', '01234567', 'SC123456', 'ni123456', 'OC 123456']) expect(companyNumberProblem(ok), ok).toBeNull();
  });
  it('suggests the leading zeros for a short number, and explains other mistakes', () => {
    expect(companyNumberProblem('1234567')).toMatch(/01234567/);
    expect(companyNumberProblem('SC12345')).toMatch(/8 characters/);
    expect(companyNumberProblem('123456789')).toMatch(/8 characters/);
  });
});
