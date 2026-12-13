import { it, expect } from 'vitest';
import type { LexicalEditor } from 'lexical';
import { withTableLooks } from '../documentPdf';

it('copies the painted table look (style fill, borders, margins, text direction) into the PDF HTML', () => {
  const root = document.createElement('div');
  root.innerHTML = '<table><tbody><tr><td>A</td><td>B</td></tr></tbody></table>';
  const [a, b] = Array.from(root.querySelectorAll('td'));
  a.style.backgroundColor = 'rgb(68, 114, 196)';
  a.style.borderBottom = '2px dashed red';
  b.style.padding = '4px 10px';
  b.style.writingMode = 'vertical-rl';
  const editor = { getRootElement: () => root } as unknown as LexicalEditor;
  const html = withTableLooks('<p>x</p><table><tbody><tr><td><p>A</p></td><td><p>B</p></td></tr></tbody></table>', editor);
  const out = new DOMParser().parseFromString(html, 'text/html');
  const [oa, ob] = Array.from(out.querySelectorAll('td'));
  expect(oa.style.backgroundColor).toBe('rgb(68, 114, 196)');
  expect(oa.style.borderBottom).toBe('2px dashed red');
  expect(ob.style.padding).toBe('4px 10px');
  expect(ob.style.writingMode).toBe('vertical-rl');
  // A different number of tables (say, a stale view) leaves the HTML as it was.
  expect(withTableLooks('<p>none</p>', editor)).toBe('<p>none</p>');
});
