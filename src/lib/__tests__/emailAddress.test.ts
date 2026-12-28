import { describe, expect, it } from 'vitest';
import { emailAddressFindings, englishGrammarFindings, fixEmailAddresses, maskNonProse } from '../../../packages/kaiproofread/src/index';

describe('mistyped e-mail addresses', () => {
  it('puts right slips in well-known providers and endings', () => {
    const cases: [string, string][] = [
      ['jo@gmial.com', 'jo@gmail.com'], ['jo@gamil.com', 'jo@gmail.com'], ['jo@gmai.com', 'jo@gmail.com'], ['jo@gmail.con', 'jo@gmail.com'],
      ['jo@gmail.co', 'jo@gmail.com'], ['jo@hotmail,co.uk', 'jo@hotmail.co.uk'], ['jo@hotmial.co.uk', 'jo@hotmail.co.uk'],
      ['jo@yaho.co.uk', 'jo@yahoo.co.uk'], ['jo@outlok.com', 'jo@outlook.com'], ['jo@btinternt.com', 'jo@btinternet.com'],
      ['jo@icloud.cmo', 'jo@icloud.com'], ['jo@acme.con', 'jo@acme.com'],
    ];
    for (const [typed, fixed] of cases) expect(fixEmailAddresses(typed), typed).toBe(fixed);
  });

  it('leaves real addresses alone, including small providers and company domains', () => {
    for (const ok of ['jo@gmail.com', 'jo@mail.com', 'jo@email.com', 'jo@live.co.uk', 'jo@sky.com', 'jo@me.com', 'jo@yahoo.com', 'jo@outlook.co.uk',
      'jo@protonmail.ch', 'info@jlinteriorsandelectrical.co.uk', 'jo@acme.co.uk', 'Email jo@gmail.com, thanks.']) {
      expect(emailAddressFindings(ok), ok).toEqual([]);
    }
  });

  it('is reported once in a document, on the part after the @', () => {
    const text = 'Send it to jo@hotmail,co.uk today.';
    const found = englishGrammarFindings(text).filter((f) => f.rule === 'email-address');
    expect(found).toHaveLength(1);
    expect(text.slice(found[0].offset, found[0].offset + found[0].length)).toBe('hotmail,co.uk');
    expect(maskNonProse(text)).not.toMatch(/hotmail|co\.uk/);
  });
});
