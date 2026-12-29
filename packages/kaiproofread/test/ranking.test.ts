import { describe, it, expect } from 'vitest';
import { typingDistance, rankSuggestions, missingSpace } from '../src/spelling.js';

describe('typingDistance: how people really mistype', () => {
  it('counts a missed or doubled letter, a swapped pair and a neighbouring key as small slips', () => {
    expect(typingDistance('adress', 'address')).toBeLessThan(1);   // missed doubled letter
    expect(typingDistance('untill', 'until')).toBeLessThan(1);     // extra repeated letter
    expect(typingDistance('teh', 'the')).toBeLessThan(1);          // swapped pair
    expect(typingDistance('thw', 'the')).toBeLessThan(1);          // w is next to e
    expect(typingDistance('thz', 'the')).toBe(1);                  // z is nowhere near e
  });
  it('is zero for the same word, whatever the case', () => {
    expect(typingDistance('Invoice', 'invoice')).toBe(0);
  });
});

describe('rankSuggestions', () => {
  const rank = (w: string) => ({ featured: 35, feature: 35, station: 35, stain: 35, allot: 50, potatoes: 35, delays: 35, him: 35, imp: 40, alto: 50 } as Record<string, number | undefined>)[w];
  it('prefers a missed letter over a different word of the same length', () => {
    expect(rankSuggestions('featurd', ['feature', 'featured'], rank)[0]).toBe('featured');
    expect(rankSuggestions('staion', ['stain', 'station'], rank)[0]).toBe('station');
  });
  it('offers a contraction that only lacks its apostrophe first, but not a possessive', () => {
    expect(rankSuggestions('im', ['him', 'imp', "I'm"], rank)[0]).toBe("I'm");
    expect(rankSuggestions('potatos', ["potato's", 'potatoes'], rank)[0]).toBe('potatoes');
  });
  it('offers a phrase people type as one word, but no other split', () => {
    expect(rankSuggestions('alot', ['allot', 'alto', 'a lot'], rank)[0]).toBe('a lot');
    expect(rankSuggestions('delayis', ['delay is', 'delays'], rank)[0]).toBe('delays');
  });
  it('keeps the plain letter count first for capitalised words, which are often names', () => {
    expect(rankSuggestions('Shen', ['Shed', 'Sheen'])).toEqual(['Shed', 'Sheen']);
  });
});

describe('missingSpace', () => {
  it('splits only well-known phrases', () => {
    expect(missingSpace('infact')).toEqual(['in fact']);
    expect(missingSpace('eachother')).toEqual(['each other']);
    expect(missingSpace('delayis')).toEqual([]);
    expect(missingSpace('welcome')).toEqual([]);
  });
});
