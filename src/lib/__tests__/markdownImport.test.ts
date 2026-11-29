import { describe, expect, it } from 'vitest';
import { deriveTitle, markdownToLexical } from '../markdownImport';

type N = { type: string; children?: N[]; [k: string]: unknown };

function blocks(md: string): N[] {
  return (JSON.parse(markdownToLexical(md)) as { root: { children: N[] } }).root.children;
}

describe('markdownToLexical', () => {
  it('returns one empty paragraph for empty input', () => {
    const b = blocks('');
    expect(b).toHaveLength(1);
    expect(b[0].type).toBe('paragraph');
  });

  it('converts headings with the right tag', () => {
    const b = blocks('# One\n\n### Three');
    expect(b.map((n) => n.tag)).toEqual(['h1', 'h3']);
  });

  it('joins consecutive lines into one paragraph', () => {
    const b = blocks('line one\nline two\n\nnext');
    expect(b).toHaveLength(2);
    expect((b[0].children as N[])[0].text).toBe('line one line two');
  });

  it('applies bold, italic, strikethrough and code formats', () => {
    const kids = blocks('**b** *i* ~~s~~ `c`')[0].children as N[];
    const fmt = (t: string) => kids.find((k) => k.text === t)?.format;
    expect(fmt('b')).toBe(1);
    expect(fmt('i')).toBe(2);
    expect(fmt('s')).toBe(4);
    expect(fmt('c')).toBe(16);
  });

  it('builds bullet and numbered lists', () => {
    const b = blocks('- a\n- b\n\n1. x\n2. y');
    expect(b[0].listType).toBe('bullet');
    expect(b[0].children).toHaveLength(2);
    expect(b[1].listType).toBe('number');
    expect(b[1].children).toHaveLength(2);
  });

  it('keeps safe links and drops unsafe ones to plain text', () => {
    const safe = blocks('[site](https://example.com)')[0].children as N[];
    expect(safe[0].type).toBe('link');
    expect(safe[0].url).toBe('https://example.com');
    const unsafe = blocks('[x](javascript:alert(1))')[0].children as N[];
    expect(unsafe.every((n) => n.type !== 'link')).toBe(true);
  });

  it('turns block quotes into quote nodes', () => {
    expect(blocks('> wise words')[0].type).toBe('quote');
  });

  it('does not parse Markdown inside fenced code', () => {
    const b = blocks('```\n# not a heading\n```');
    expect(b).toHaveLength(1);
    expect(b[0].type).toBe('paragraph');
    expect((b[0].children as N[])[0].text).toBe('# not a heading');
  });

  it('does not italicise snake_case words', () => {
    const kids = blocks('use snake_case_name here')[0].children as N[];
    expect(kids.every((k) => k.format === 0)).toBe(true);
  });
});

describe('deriveTitle', () => {
  it('prefers the first H1', () => {
    expect(deriveTitle('intro\n# My Title\ntext')).toBe('My Title');
  });
  it('falls back to the first non-empty line, then the default', () => {
    expect(deriveTitle('\n\nHello world')).toBe('Hello world');
    expect(deriveTitle('')).toBe('Imported Document');
  });
});
