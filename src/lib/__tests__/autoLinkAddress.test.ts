import { describe, expect, it } from 'vitest';
import { findAddress } from '../../components/editor/links/linkUtils';
import { autoFormatEdit, DEFAULT_AUTOFORMAT } from '../../components/editor/autoformat/autoFormatRules';

const link = (t: string) => {
  const m = findAddress(t);
  return m ? [m.text, m.url] : null;
};

describe('auto-link addresses', () => {
  it('links every common form', () => {
    expect(link('see https://example.com/a?b=1 end')).toEqual(['https://example.com/a?b=1', 'https://example.com/a?b=1']);
    expect(link('Https://Example.com end')).toEqual(['Https://Example.com', 'https://Example.com']);
    expect(link('www.kainoter.com end')).toEqual(['www.kainoter.com', 'https://www.kainoter.com']);
    expect(link('Www.kainoter.com')).toEqual(['Www.kainoter.com', 'https://www.kainoter.com']);
    expect(link('go to kainoter.com today')).toEqual(['kainoter.com', 'https://kainoter.com']);
    expect(link('example.co.uk/page')).toEqual(['example.co.uk/page', 'https://example.co.uk/page']);
    expect(link('github.com/foo/bar#x')).toEqual(['github.com/foo/bar#x', 'https://github.com/foo/bar#x']);
    expect(link('http://localhost:3000/x')).toEqual(['http://localhost:3000/x', 'http://localhost:3000/x']);
    expect(link('mailto:a@b.com')).toEqual(['mailto:a@b.com', 'mailto:a@b.com']);
    expect(link('mail someone@example.com now')).toEqual(['someone@example.com', 'mailto:someone@example.com']);
  });
  it('leaves sentence punctuation outside the link', () => {
    expect(link('Visit example.com.')?.[0]).toBe('example.com');
    expect(link('(see https://a.org/x)')?.[0]).toBe('https://a.org/x');
    expect(link('https://en.wikipedia.org/wiki/A_(b)')?.[0]).toBe('https://en.wikipedia.org/wiki/A_(b)');
  });
  it('does not link ordinary text', () => {
    for (const t of ['e.g. this', 'file.txt', 'v1.2.3', 'Dr. Smith.', '192.168.1.10', 'done.It was', 'report.docx', 'end.', 'ftp://files.example.org/x.zip']) expect(link(t), t).toBeNull();
  });
  it('AutoCorrect does not capitalise the start of an address', () => {
    expect(autoFormatEdit('https:', DEFAULT_AUTOFORMAT)).toBeNull();
    expect(autoFormatEdit('www.', DEFAULT_AUTOFORMAT)).toBeNull();
  });
});
