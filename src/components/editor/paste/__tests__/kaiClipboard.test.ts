import { describe, expect, it } from 'vitest';
import { embedClip, extractClip, stripClip } from '../kaiClipboard';

const lexical = JSON.stringify({ namespace: 'KaiWriter', nodes: [{ type: 'table', children: [], note: 'quotes " and £ and <tags>' }] });
const html = '<table><tr><td>£1.00</td></tr></table>';

describe('KaiWriter copy carried in copied HTML', () => {
  it('carries the exact copy and gets it back unchanged', () => {
    const carried = embedClip(html, lexical);
    expect(carried).toContain(html);
    expect(extractClip(carried)).toBe(lexical);
  });
  it('leaves HTML from other apps alone', () => {
    expect(extractClip(html)).toBeNull();
    expect(extractClip('<span data-kw-clip="not json"></span>')).toBeNull();
  });
  it('removes the carried copy for Merge Formatting and other apps', () => {
    expect(stripClip(embedClip(html, lexical))).toBe(html);
  });
  it('does not carry very large copies', () => {
    const huge = JSON.stringify({ namespace: 'KaiWriter', nodes: [{ src: 'x'.repeat(3_100_000) }] });
    expect(embedClip(html, huge)).toBe(html);
  });
});
