/**
 * Phase 11 security: HTML from outside (opened files, pasted pages) keeps its words and loses
 * everything that could run code or contact another website. Regression: a picture from another
 * website outside any paragraph used to stop the whole file opening (Lexical error 282).
 */
import { describe, it, expect } from 'vitest';
import { htmlToEditorState } from '../importDocument';

const blocks = (state: string) => (JSON.parse(state) as { root: { children: { type: string; children?: { text?: string; url?: string; children?: { text?: string }[] }[] }[] } }).root.children;
const text = (state: string) => JSON.stringify(JSON.parse(state));

describe('untrusted HTML (Phase 11)', () => {
  it('opens when a picture from another website sits outside a paragraph, and the picture is not loaded', () => {
    const s = htmlToEditorState('<h1>Quote</h1><img src="https://tracker.invalid/pixel.png" onerror="steal()"><p>End.</p>');
    expect(blocks(s).map((b) => b.type)).toEqual(['heading', 'paragraph', 'paragraph']);
    expect(text(s)).not.toMatch(/tracker\.invalid|steal/);
  });
  it('puts loose text at the top level into a paragraph', () => {
    expect(blocks(htmlToEditorState('<h1>A</h1>loose <b>words</b><p>B</p>')).map((b) => b.type)).toEqual(['heading', 'paragraph', 'paragraph']);
  });
  it('opens a page with a javascript: link: the words stay, the link does not (it used to refuse the whole file)', async () => {
    const { validateDocumentContent } = await import('../validateDocument');
    const s = htmlToEditorState('<h1>Quote</h1><p><a href="javascript:steal()">Click me</a> now.</p><p><a href="data:text/html,x">Data</a></p>');
    expect(() => validateDocumentContent(s)).not.toThrow();
    expect(text(s)).toMatch(/Click me/);
    expect(text(s)).not.toMatch(/javascript:|data:text/);
  });
  it('drops scripts, event handlers, frames and javascript: links but keeps the words', () => {
    const s = htmlToEditorState(`<p>Kitchen £4,200.</p><script>steal()</script><iframe src="https://evil.invalid/"></iframe>
      <p onmouseover="steal()"><a href="javascript:steal()">Click me</a> and <a href="https://example.com/terms">terms</a></p><svg onload="steal()"><circle r="5"/></svg>`);
    const all = text(s);
    expect(all).not.toMatch(/steal|evil\.invalid|javascript:/i);
    expect(all).toMatch(/Kitchen £4,200\./);
    expect(all).toMatch(/Click me/);
    expect(all).toMatch(/https:\/\/example\.com\/terms/);
  });
});
