// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import { htmlToLexical } from '../docxImport';

type N = { type: string; children?: N[]; [k: string]: unknown };

function run(html: string) {
  const r = htmlToLexical(html);
  const blocks = (JSON.parse(r.content) as { root: { children: N[] } }).root.children;
  return { blocks, skippedImages: r.skippedImages };
}

describe('htmlToLexical', () => {
  it('returns one empty paragraph for empty input', () => {
    const { blocks } = run('');
    expect(blocks).toHaveLength(1);
    expect(blocks[0].type).toBe('paragraph');
  });

  it('converts headings and paragraphs', () => {
    const { blocks } = run('<h1>Title</h1><h3>Sub</h3><p>Body</p>');
    expect(blocks.map((b) => b.type)).toEqual(['heading', 'heading', 'paragraph']);
    expect(blocks.map((b) => b.tag)).toEqual(['h1', 'h3', undefined]);
  });

  it('combines inline formats', () => {
    const { blocks } = run('<p><strong><em>both</em></strong> <u>under</u> <s>gone</s></p>');
    const kids = blocks[0].children as N[];
    const fmt = (t: string) => kids.find((k) => k.text === t)?.format;
    expect(fmt('both')).toBe(3);
    expect(fmt('under')).toBe(8);
    expect(fmt('gone')).toBe(4);
  });

  it('keeps safe links and flattens unsafe ones', () => {
    const { blocks } = run('<p><a href="https://example.com">ok</a><a href="javascript:x">bad</a></p>');
    const kids = blocks[0].children as N[];
    expect(kids[0].type).toBe('link');
    expect(kids[0].url).toBe('https://example.com');
    expect(kids[1].type).toBe('text');
  });

  it('builds bullet and numbered lists, including nesting', () => {
    const { blocks } = run('<ul><li>a<ul><li>a1</li></ul></li><li>b</li></ul><ol><li>x</li></ol>');
    expect(blocks[0].listType).toBe('bullet');
    const items = blocks[0].children as N[];
    expect(items).toHaveLength(3);
    expect((items[1].children as N[])[0].type).toBe('list');
    expect(blocks[1].listType).toBe('number');
  });

  it('turns table rows into one paragraph per row', () => {
    const { blocks } = run('<table><tr><td>A</td><td>B</td></tr><tr><td>C</td><td>D</td></tr></table>');
    expect(blocks).toHaveLength(2);
    expect(((blocks[0].children as N[])[0]).text).toBe('A | B');
  });

  it('counts skipped images and keeps surrounding text', () => {
    const { blocks, skippedImages } = run('<p>before <img src="" alt="x"> after</p>');
    expect(skippedImages).toBe(1);
    expect((blocks[0].children as N[]).map((k) => k.text)).toEqual(['before ', ' after']);
  });

  it('maps blockquotes and line breaks', () => {
    const { blocks } = run('<blockquote>quote</blockquote><p>a<br>b</p>');
    expect(blocks[0].type).toBe('quote');
    expect((blocks[1].children as N[]).map((k) => k.type)).toEqual(['text', 'linebreak', 'text']);
  });
});
