/** Search inside a PDF: highlight matches in a page's text layer, and find which pages match. */
import { useEffect, useRef } from 'react';
import type * as pdfjs from 'pdfjs-dist';

type Pdf = pdfjs.PDFDocumentProxy;

/** Escape text for use inside a regular expression. */
const escapeRe = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** Wrap each match of `query` inside the text layer's spans in <mark>. */
export function markMatches(container: HTMLElement, query: string): number {
  container.querySelectorAll('mark.kw-pdf-hit').forEach((m) => m.replaceWith(document.createTextNode(m.textContent ?? '')));
  container.querySelectorAll('span').forEach((s) => s.normalize());
  const q = query.trim();
  if (!q) return 0;
  const re = new RegExp(escapeRe(q), 'gi');
  let count = 0;
  container.querySelectorAll<HTMLSpanElement>('span:not(.markedContent)').forEach((span) => {
    if (span.children.length) return;
    const text = span.textContent ?? '';
    if (!re.test(text)) return;
    re.lastIndex = 0;
    const out = document.createDocumentFragment();
    let at = 0;
    for (let m = re.exec(text); m; m = re.exec(text)) {
      out.append(text.slice(at, m.index));
      const mark = document.createElement('mark');
      mark.className = 'kw-pdf-hit';
      mark.textContent = m[0];
      out.append(mark);
      at = m.index + m[0].length;
      count++;
    }
    out.append(text.slice(at));
    span.replaceChildren(out);
  });
  return count;
}

/** Text of every page, read once on first search. */
export function usePdfSearch(pdf: Pdf | null) {
  const pages = useRef<Promise<string[]> | null>(null);
  useEffect(() => { pages.current = null; }, [pdf]);
  return async (query: string): Promise<{ page: number; count: number }[]> => {
    const q = query.trim().toLowerCase();
    if (!pdf || !q) return [];
    pages.current ??= (async () => {
      const out: string[] = [];
      for (let i = 1; i <= pdf.numPages; i++) {
        const c = await (await pdf.getPage(i)).getTextContent();
        out.push(c.items.map((it) => ('str' in it ? it.str : '')).join(' ').toLowerCase());
      }
      return out;
    })();
    const texts = await pages.current;
    const hits: { page: number; count: number }[] = [];
    texts.forEach((t, i) => {
      let count = 0;
      for (let at = t.indexOf(q); at >= 0; at = t.indexOf(q, at + q.length)) count++;
      if (count) hits.push({ page: i + 1, count });
    });
    return hits;
  };
}

