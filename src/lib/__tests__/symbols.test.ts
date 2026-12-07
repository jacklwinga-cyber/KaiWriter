import { describe, expect, it } from 'vitest';
import { charCode, recentSymbols, rememberSymbol, searchSymbols, specialCharacterFor } from '../symbols';

const key = (k: Partial<{ ctrlKey: boolean; metaKey: boolean; altKey: boolean; shiftKey: boolean; key: string; code: string }>) =>
  ({ ctrlKey: false, metaKey: false, altKey: false, shiftKey: false, key: '', code: '', ...k });

describe('symbols', () => {
  it('searches by name and group', () => {
    expect(searchSymbols('euro').map((s) => s.char)).toContain('€');
    expect(searchSymbols('greek small pi').map((s) => s.char)).toEqual(['π']);
    expect(searchSymbols('thumbs up').map((s) => s.char)).toContain('👍');
    expect(searchSymbols('em dash').map((s) => s.char)).toContain('—');
    expect(searchSymbols('zzzz')).toEqual([]);
    expect(charCode('©')).toBe('U+00A9');
  });

  it('remembers recent symbols, most recent first', () => {
    localStorage.clear();
    expect(recentSymbols()[0]).toBe('€');
    rememberSymbol('π');
    rememberSymbol('Ω');
    rememberSymbol('π');
    expect(recentSymbols().slice(0, 2)).toEqual(['π', 'Ω']);
    expect(recentSymbols()).toHaveLength(20);
  });

  it('maps Word shortcuts to special characters', () => {
    expect(specialCharacterFor(key({ ctrlKey: true, shiftKey: true, code: 'Space', key: ' ' }))).toBe(' ');
    expect(specialCharacterFor(key({ ctrlKey: true, altKey: true, code: 'KeyC', key: 'c' }))).toBe('©');
    expect(specialCharacterFor(key({ metaKey: true, altKey: true, code: 'KeyT', key: '†' }))).toBe('™');
    expect(specialCharacterFor(key({ ctrlKey: true, altKey: true, code: 'NumpadSubtract' }))).toBe('—');
    expect(specialCharacterFor(key({ ctrlKey: true, code: 'NumpadSubtract' }))).toBe('–');
    expect(specialCharacterFor(key({ ctrlKey: true, code: 'KeyC', key: 'c' }))).toBeNull();
    expect(specialCharacterFor(key({ altKey: true, code: 'KeyC' }))).toBeNull();
  });
});
