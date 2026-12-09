/**
 * The PDF's pages are pictures of the laid-out document (so they look exactly
 * as on screen). This adds what a picture lacks, read from the same layout:
 * invisible text over each line, so the PDF's text can be selected, searched
 * and copied; clickable links (web, e-mail and within the document); and
 * bookmarks for the headings.
 */
import type { jsPDF } from 'jspdf';

export interface TextLine { page: number; x: number; y: number; width: number; size: number; text: string }
export interface LinkBox { page: number; x: number; y: number; width: number; height: number; url?: string; target?: number }
export interface Heading { page: number; level: number; title: string; y: number }
export interface TextLayer { lines: TextLine[]; links: LinkBox[]; headings: Heading[] }

/** Characters the PDF's built-in fonts can carry (Latin-1 and Windows' extras). */
const EXTRA = new Set([0x2013, 0x2014, 0x2018, 0x2019, 0x201a, 0x201c, 0x201d, 0x201e, 0x2020, 0x2021, 0x2022, 0x2026, 0x2030, 0x2039, 0x203a, 0x20ac, 0x2122, 0x152, 0x153, 0x160, 0x161, 0x178, 0x17d, 0x17e, 0x192, 0x2c6, 0x2dc]);
const encodable = (s: string) => Array.from(s).every((ch) => { const c = ch.codePointAt(0)!; return (c >= 0x20 && c <= 0x7e) || (c >= 0xa0 && c <= 0xff) || EXTRA.has(c); });
const SKIP = 'script,style,[data-pdf-gap],[aria-hidden="true"]';

/** Reads lines, links and headings from the laid-out article (CSS px, page by page). */
export function collectTextLayer(article: HTMLElement, pageHeight: number, maxLines = 60000): TextLayer {
  const origin = article.getBoundingClientRect();
  const lines: TextLine[] = [];
  const walker = document.createTreeWalker(article, NodeFilter.SHOW_TEXT, {
    acceptNode: (n) => (n.textContent?.trim() && !n.parentElement?.closest(SKIP) ? NodeFilter.FILTER_ACCEPT : NodeFilter.FILTER_REJECT),
  });
  const range = document.createRange();
  for (let node = walker.nextNode() as Text | null; node && lines.length < maxLines; node = walker.nextNode() as Text | null) {
    const style = getComputedStyle(node.parentElement!);
    if (style.visibility === 'hidden' || style.display === 'none') continue;
    const size = parseFloat(style.fontSize) || 16;
    const text = node.textContent ?? '';
    // Words, grouped into the lines the browser made.
    let current: { top: number; bottom: number; left: number; right: number; text: string } | null = null;
    const flush = () => {
      if (!current) return;
      const t = current.text.replace(/\s+/g, ' ').trim();
      if (t) {
        const top = current.top - origin.top;
        const page = Math.floor((top + (current.bottom - current.top) / 2) / pageHeight);
        lines.push({ page, x: current.left - origin.left, y: current.bottom - origin.top - page * pageHeight - (current.bottom - current.top) * 0.22, width: current.right - current.left, size, text: t });
      }
      current = null;
    };
    for (const m of text.matchAll(/\S+\s*/g)) {
      range.setStart(node, m.index!);
      range.setEnd(node, m.index! + m[0].trimEnd().length);
      const r = range.getClientRects()[0];
      if (!r || r.width === 0) continue;
      if (current && Math.abs(r.top - current.top) < size * 0.5 && r.left >= current.left) {
        current.right = Math.max(current.right, r.right);
        current.bottom = Math.max(current.bottom, r.bottom);
        current.text += m[0];
      } else {
        flush();
        current = { top: r.top, bottom: r.bottom, left: r.left, right: r.right, text: m[0] };
      }
    }
    flush();
  }

  const at = (top: number) => {
    const y = top - origin.top;
    const page = Math.max(0, Math.floor(y / pageHeight));
    return { page, y: y - page * pageHeight };
  };
  const anchors = new Map<string, number>();
  for (const el of Array.from(article.querySelectorAll<HTMLElement>('[id],[data-kw-anchor],a[name]'))) {
    const name = el.getAttribute('data-kw-anchor') || el.id || el.getAttribute('name');
    if (name && !anchors.has(name)) anchors.set(name, at(el.getBoundingClientRect().top).page);
  }
  const links: LinkBox[] = [];
  for (const a of Array.from(article.querySelectorAll<HTMLAnchorElement>('a[href]'))) {
    const href = a.getAttribute('href') ?? '';
    let url: string | undefined;
    let target: number | undefined;
    if (/^(https?:|mailto:|tel:)/i.test(href)) url = href;
    else if (href.startsWith('#')) target = anchors.get(decodeURIComponent(href.slice(1)));
    if (url === undefined && target === undefined) continue;
    for (const r of Array.from(a.getClientRects())) {
      if (!r.width || !r.height) continue;
      const p = at(r.top);
      links.push({ page: p.page, x: r.left - origin.left, y: p.y, width: r.width, height: r.height, url, target });
    }
  }
  const headings: Heading[] = [];
  for (const h of Array.from(article.querySelectorAll<HTMLElement>('h1,h2,h3'))) {
    const title = (h.textContent ?? '').replace(/\s+/g, ' ').trim();
    if (!title) continue;
    const p = at(h.getBoundingClientRect().top);
    headings.push({ page: p.page, level: Number(h.tagName[1]), title: title.slice(0, 200), y: p.y });
  }
  return { lines, links, headings };
}

/** Puts one page's invisible text and links on the PDF's current page. `k` converts CSS px to PDF points. */
export function drawTextLayerPage(pdf: jsPDF, layer: TextLayer, page: number, k: number): void {
  pdf.setFont('helvetica', 'normal');
  for (const line of layer.lines) {
    if (line.page !== page || !encodable(line.text)) continue;
    const size = line.size * k;
    pdf.setFontSize(size);
    const natural = pdf.getTextWidth(line.text);
    const scale = natural > 0 ? (line.width * k) / natural : 1;
    pdf.text(line.text, line.x * k, line.y * k, { renderingMode: 'invisible', baseline: 'alphabetic', horizontalScale: Math.max(0.2, Math.min(5, scale)) });
  }
  for (const link of layer.links) {
    if (link.page !== page) continue;
    const box = [link.x * k, link.y * k, link.width * k, link.height * k] as const;
    if (link.url) pdf.link(...box, { url: link.url });
    else if (link.target !== undefined) pdf.link(...box, { pageNumber: link.target + 1 });
  }
}

/** Bookmarks for the headings, nested by level, once all pages exist. */
export function addHeadingBookmarks(pdf: jsPDF, layer: TextLayer, pages: number): void {
  if (!layer.headings.length) return;
  const stack: Array<{ level: number; item: unknown }> = [];
  for (const h of layer.headings) {
    while (stack.length && stack[stack.length - 1].level >= h.level) stack.pop();
    const title = Array.from(h.title).filter((c) => encodable(c)).join('').trim() || `Page ${h.page + 1}`;
    const item = pdf.outline.add(stack.length ? stack[stack.length - 1].item : null, title, { pageNumber: Math.min(pages, h.page + 1) });
    stack.push({ level: h.level, item });
  }
}
