import { describe, expect, it } from 'vitest';
import { englishGrammarFindings, fixWebAddresses, maskNonProse, webAddressFindings } from '../../../packages/kaiproofread/src/index';

describe('mistyped web addresses', () => {
  it('flags the slip on the business card and gives the right start', () => {
    const f = webAddressFindings('http//:www.jlinteriorsandelectrical.co.uk');
    expect(f).toHaveLength(1);
    expect(f[0]).toMatchObject({ rule: 'web-address', original: 'http//:', suggestions: ['http://'] });
    expect(fixWebAddresses('http//:www.jlinteriorsandelectrical.co.uk')).toBe('http://www.jlinteriorsandelectrical.co.uk');
  });

  it('fixes the common slips', () => {
    expect(fixWebAddresses('https:/example.com/page')).toBe('https://example.com/page');
    expect(fixWebAddresses('http;//www.abc.co.uk')).toBe('http://www.abc.co.uk');
    expect(fixWebAddresses('htp://www.abc.com')).toBe('http://www.abc.com');
    expect(fixWebAddresses('https//abc.co.uk')).toBe('https://abc.co.uk');
    expect(fixWebAddresses('http:\\\\www.abc.com')).toBe('http://www.abc.com');
    expect(fixWebAddresses('wwww.abc.co.uk')).toBe('www.abc.co.uk');
    expect(fixWebAddresses('HTTP//:WWW.ABC.CO.UK')).toBe('http://WWW.ABC.CO.UK');
  });

  it('leaves correct addresses, times, ratios and the word http alone', () => {
    for (const ok of ['https://www.abc.co.uk', 'http://abc.com/x', 'www.abc.co.uk', 'abc.co.uk', 'The time is 10:30 and the ratio is 3:1.', 'Note: http is a protocol.', 'Email jo@www.abc.com']) {
      expect(webAddressFindings(ok)).toEqual([]);
      expect(fixWebAddresses(ok)).toBeNull();
    }
  });

  it('is part of the grammar check, and the spell checker skips the address so it is reported once', () => {
    const text = 'Visit http//:www.jlinteriorsandelectrical.co.uk today.';
    expect(englishGrammarFindings(text).filter((f) => f.rule === 'web-address')).toHaveLength(1);
    expect(maskNonProse(text)).not.toMatch(/jlinteriors/);
  });
});
