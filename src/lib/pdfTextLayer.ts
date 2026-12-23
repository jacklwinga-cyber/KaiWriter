/**
 * The PDF's pages are pictures of the laid-out document (so they look exactly
 * as on screen). This adds what a picture lacks, read from the same layout:
 * invisible text over each line, so the PDF's text can be selected, searched
 * and copied; clickable links (web, e-mail and within the document); and
 * bookmarks for the headings.
 */
import type { jsPDF } from 'jspdf';
import { latexToText } from '../components/editor/equations/latexText';
import { buildTextLayerFont, textFontCharacters } from './pdfTextFont';

export interface TextLine { page: number; x: number; y: number; width: number; size: number; text: string }
export interface LinkBox { page: number; x: number; y: number; width: number; height: number; url?: string; target?: number }
export interface Heading { page: number; level: number; title: string; y: number }
export interface TextLayer { lines: TextLine[]; links: LinkBox[]; headings: Heading[] }

/** Characters the PDF's built-in fonts can carry (Latin-1 and Windows' extras). */
const EXTRA = new Set([0x2013, 0x2014, 0x2018, 0x2019, 0x201a, 0x201c, 0x201d, 0x201e, 0x2020, 0x2021, 0x2022, 0x2026, 0x2030, 0x2039, 0x203a, 0x20ac, 0x2122, 0x152, 0x153, 0x160, 0x161, 0x178, 0x17d, 0x17e, 0x192, 0x2c6, 0x2dc]);
const encodable = (s: string) => Array.from(s).every((ch) => { const c = ch.codePointAt(0)!; return (c >= 0x20 && c <= 0x7e) || (c >= 0xa0 && c <= 0xff) || EXTRA.has(c); });
/**
 * Text outside those characters (Greek, Cyrillic, and the accented letters of Central
 * European languages such as Polish, Czech or Turkish) uses Liberation Sans, the font
 * pdf.js ships for the same purpose. It is fetched only when a document needs it.
 * The characters it covers, as code point ranges in hex:
 */
const UNICODE_RANGES = '20-7e a0-17f 192 1fa-1ff 218-21b 2c6-2c7 2c9 2d8-2dd 37e 384-38a 38c 38e-3a1 3a3-3ce 400-45f 472-473 490-491 1e80-1e85 1ef2-1ef3 2010-2011 2013-2015 2017-201e 2020-2022 2026 2030 2032-2033 2039-203a 203c 203e 2044 207f 20a3-20a4 20a7 20ac 2105 2113 2116 2122 2126 212e 215b-215e 2190-2195 21a8 2202 2206 220f 2211-2212 2215 2219-221a 221e-221f 2229 222b 2248 2260-2261 2264-2265 2302 2310 2320-2321 2500 2502 250c 2510 2514 2518 251c 2524 252c 2534 253c 2550-256c 2580 2584 2588 258c 2590-2593 25a0-25a1 25aa-25ac 25b2 25ba 25bc 25c4 25ca-25cb 25cf 25d8-25d9 25e6 263a-263c 2640 2642 2660 2663 2665-2666 266a-266c fb01-fb02'
  .split(' ').map((r) => r.split('-').map((h) => parseInt(h, 16))).map(([a, b]) => [a, b ?? a] as const);
const coveredByUnicodeFont = (s: string) => Array.from(s).every((ch) => { const c = ch.codePointAt(0)!; return UNICODE_RANGES.some(([a, b]) => c >= a && c <= b); });
export const UNICODE_FONT = 'KwLiberationSans';
/** The generated font for every other script (see pdfTextFont.ts). */
export const SCRIPT_FONT = 'KwScriptText';

/** Which fonts a PDF has besides the built-in ones. `true` is the older form: the Unicode font only. */
export type TextLayerFonts = boolean | { unicode: boolean; script: ReadonlySet<number> | null };
const fontsOf = (fonts: TextLayerFonts) => (typeof fonts === 'boolean' ? { unicode: fonts, script: null } : fonts);
const coveredByScriptFont = (s: string, script: ReadonlySet<number> | null) => !!script && Array.from(s).every((ch) => script.has(ch.codePointAt(0)!));
/** Characters the generated font can't carry (outside the Basic Multilingual Plane, such as most emoji) are left out of its lines. */
const scriptText = (s: string, script: ReadonlySet<number>) => Array.from(s).filter((ch) => script.has(ch.codePointAt(0)!)).join('');

/** Whether a line can be written into the PDF at all: with the built-in font, the Unicode font or the generated script font. */
export function textLayerCanCarry(text: string, fonts: TextLayerFonts): boolean {
  const { unicode, script } = fontsOf(fonts);
  return encodable(text) || (unicode && coveredByUnicodeFont(text)) || (!!script && scriptText(text, script).trim().length > 0);
}

/**
 * Adds the generated font for lines no other font covers (Chinese, Japanese, Korean, Arabic,
 * Hebrew, Thai, Indic scripts…). Returns the characters it maps, or null when none was needed.
 */
export function addScriptFontIfNeeded(pdf: jsPDF, layer: TextLayer): Set<number> | null {
  const lines = layer.lines.filter((l) => !encodable(l.text) && !coveredByUnicodeFont(l.text)).map((l) => l.text);
  if (!lines.length) return null;
  try {
    // jsPDF rewrites Arabic into its joined letter forms before writing it, so map those too.
    const shape = (pdf as unknown as { processArabic?: (text: string) => string }).processArabic;
    const shaped = shape ? lines.filter((t) => /[\u0600-\u06ff\u0750-\u077f\u08a0-\u08ff]/.test(t)).map((t) => { try { return shape.call(pdf, t); } catch { return ''; } }) : [];
    const codes = textFontCharacters([...lines, ...shaped]);
    if (!codes.length) return null;
    const bytes = buildTextLayerFont(codes);
    let binary = '';
    for (let i = 0; i < bytes.length; i += 0x8000) binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
    pdf.addFileToVFS('KaiWriterText.ttf', binary);
    pdf.addFont('KaiWriterText.ttf', SCRIPT_FONT, 'normal', 'Identity-H');
    return new Set(codes);
  } catch {
    return null;
  }
}

/**
 * Adds the Unicode font to the PDF if some line needs it. Returns whether it was added;
 * without it those lines are left to the page picture, as before.
 */
export async function addUnicodeFontIfNeeded(pdf: jsPDF, layer: TextLayer, loadFont: () => Promise<ArrayBuffer> = fetchUnicodeFont): Promise<boolean> {
  if (!layer.lines.some((l) => !encodable(l.text) && coveredByUnicodeFont(l.text))) return false;
  try {
    const bytes = new Uint8Array(await loadFont());
    let binary = '';
    for (let i = 0; i < bytes.length; i += 0x8000) binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
    pdf.addFileToVFS('LiberationSans-Regular.ttf', binary);
    pdf.addFont('LiberationSans-Regular.ttf', UNICODE_FONT, 'normal', 'Identity-H');
    return true;
  } catch {
    return false;
  }
}

async function fetchUnicodeFont(): Promise<ArrayBuffer> {
  const { default: url } = await import('pdfjs-dist/standard_fonts/LiberationSans-Regular.ttf?url');
  const response = await fetch(url);
  if (!response.ok) throw new Error('The PDF text font could not be loaded.');
  return response.arrayBuffer();
}

const SKIP = 'script,style,[data-pdf-gap],[aria-hidden="true"]';


/** Reads lines, links and headings from the laid-out article (CSS px, page by page). */
export function collectTextLayer(article: HTMLElement, pageHeight: number, maxLines = 60000): TextLayer {
  const origin = article.getBoundingClientRect();
  const lines: TextLine[] = [];
  // Text, plus each equation as one element: KaTeX's drawn glyphs would read as scattered
  // fragments, so an equation's text is its plain form (E = mc²) over where it is drawn.
  const walker = document.createTreeWalker(article, NodeFilter.SHOW_TEXT | NodeFilter.SHOW_ELEMENT, {
    acceptNode: (n) => {
      if (n.nodeType === Node.ELEMENT_NODE) {
        const el = n as Element;
        if (el.matches(SKIP)) return NodeFilter.FILTER_REJECT;
        return el.hasAttribute('data-latex') ? NodeFilter.FILTER_ACCEPT : NodeFilter.FILTER_SKIP;
      }
      return n.textContent?.trim() && !n.parentElement?.closest(SKIP) ? NodeFilter.FILTER_ACCEPT : NodeFilter.FILTER_REJECT;
    },
  });
  const range = document.createRange();
  for (let next = walker.nextNode(); next && lines.length < maxLines; next = walker.nextNode()) {
    if (next.nodeType === Node.ELEMENT_NODE) {
      const el = next as HTMLElement;
      const latex = el.getAttribute('data-latex') ?? '';
      const plain = latexToText(latex);
      // A symbol the PDF's fonts can't carry (∛, say): the LaTeX as typed is still searchable.
      const text = textLayerCanCarry(plain, true) ? plain : latex.replace(/\s+/g, ' ').trim();
      // A display equation is centred in a full-width block; its drawn part is the .katex inside.
      const r = (el.querySelector('.katex') ?? el).getBoundingClientRect();
      if (text && r.width && r.height) {
        const size = Math.min(parseFloat(getComputedStyle(el).fontSize) || 16, r.height);
        const top = r.top - origin.top;
        const page = Math.floor((top + r.height / 2) / pageHeight);
        lines.push({ page, x: r.left - origin.left, y: top + r.height - page * pageHeight - r.height * 0.22, width: r.width, size, text });
      }
      continue;
    }
    const node = next as Text;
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
    // A linked picture: the picture's own box (the link around a block picture can have no size of its own).
    const rects = a.querySelector('img') ? [a.querySelector('img')!.getBoundingClientRect()] : Array.from(a.getClientRects());
    for (const r of rects) {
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
export function drawTextLayerPage(pdf: jsPDF, layer: TextLayer, page: number, k: number, fonts: TextLayerFonts = false): void {
  const { unicode, script } = fontsOf(fonts);
  let font = '';
  for (const line of layer.lines) {
    if (line.page !== page || !textLayerCanCarry(line.text, fonts)) continue;
    const want = encodable(line.text) ? 'helvetica' : unicode && coveredByUnicodeFont(line.text) ? UNICODE_FONT : SCRIPT_FONT;
    const text = want === SCRIPT_FONT && script && !coveredByScriptFont(line.text, script) ? scriptText(line.text, script) : line.text;
    if (want !== font) { pdf.setFont(want, 'normal'); font = want; }
    const size = line.size * k;
    pdf.setFontSize(size);
    const natural = pdf.getTextWidth(text);
    const scale = natural > 0 ? (line.width * k) / natural : 1;
    pdf.text(text, line.x * k, line.y * k, { renderingMode: 'invisible', baseline: 'alphabetic', horizontalScale: Math.max(0.2, Math.min(5, scale)) });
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
