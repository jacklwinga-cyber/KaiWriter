import { saveDocument } from './documentStore';

type LexNode = Record<string, unknown>;

export interface HtmlImportResult {
  content: string;
  skippedImages: number;
}

export interface DocxImportResult {
  id: string;
  warnings: string[];
  skippedImages: number;
}

const MAX_DOCX_BYTES = 25 * 1024 * 1024;

const BOLD = 1;
const ITALIC = 2;
const STRIKE = 4;
const UNDERLINE = 8;
const CODE = 16;
const SUBSCRIPT = 32;
const SUPERSCRIPT = 64;

interface Ctx {
  skippedImages: number;
}

function textNode(text: string, format = 0): LexNode {
  return { type: 'text', version: 1, text, format, detail: 0, mode: 'normal', style: '' };
}

function block(type: string, children: LexNode[], extra: LexNode = {}): LexNode {
  return { type, version: 1, children, direction: 'ltr', format: '', indent: 0, ...extra };
}

function paragraph(children: LexNode[]): LexNode {
  return block('paragraph', children, { textFormat: 0, textStyle: '' });
}

function isSafeUrl(url: string): boolean {
  return /^(https?:\/\/|mailto:)/i.test(url);
}

function formatFor(tag: string): number {
  switch (tag) {
    case 'strong':
    case 'b':
      return BOLD;
    case 'em':
    case 'i':
      return ITALIC;
    case 'u':
      return UNDERLINE;
    case 's':
    case 'del':
    case 'strike':
      return STRIKE;
    case 'code':
      return CODE;
    case 'sub':
      return SUBSCRIPT;
    case 'sup':
      return SUPERSCRIPT;
    default:
      return 0;
  }
}

function inlineOne(child: Node, format: number, out: LexNode[], ctx: Ctx): void {
  if (child.nodeType === 3) {
    const t = child.textContent ?? '';
    if (t) out.push(textNode(t, format));
    return;
  }
  if (child.nodeType !== 1) return;
  const el = child as Element;
  const tag = el.tagName.toLowerCase();

  if (tag === 'br') {
    out.push({ type: 'linebreak', version: 1 });
    return;
  }
  if (tag === 'img') {
    ctx.skippedImages++;
    return;
  }
  if (tag === 'a') {
    const kids: LexNode[] = [];
    inlineChildren(el, format, kids, ctx);
    if (kids.length === 0) return;
    const href = el.getAttribute('href') ?? '';
    if (isSafeUrl(href)) {
      out.push(block('link', kids, { url: href, rel: 'noreferrer', target: null, title: null }));
    } else {
      out.push(...kids);
    }
    return;
  }
  inlineChildren(el, format | formatFor(tag), out, ctx);
}

function inlineChildren(parent: Node, format: number, out: LexNode[], ctx: Ctx): void {
  parent.childNodes.forEach((child) => inlineOne(child, format, out, ctx));
}

function inlineOf(el: Element, ctx: Ctx): LexNode[] {
  const out: LexNode[] = [];
  inlineChildren(el, 0, out, ctx);
  return out;
}

function listNode(el: Element, ctx: Ctx): LexNode {
  const numbered = el.tagName.toLowerCase() === 'ol';
  const items: LexNode[] = [];
  let n = 0;
  for (const li of Array.from(el.children)) {
    if (li.tagName.toLowerCase() !== 'li') continue;
    n++;
    const kids: LexNode[] = [];
    const nested: LexNode[] = [];
    li.childNodes.forEach((c) => {
      if (c.nodeType === 1 && /^(ul|ol)$/i.test((c as Element).tagName)) {
        nested.push(listNode(c as Element, ctx));
      } else {
        inlineOne(c, 0, kids, ctx);
      }
    });
    if (kids.length > 0) items.push(block('listitem', kids, { value: n }));
    for (const sub of nested) items.push(block('listitem', [sub], { value: n }));
  }
  return block('list', items, {
    listType: numbered ? 'number' : 'bullet',
    tag: numbered ? 'ol' : 'ul',
    start: 1,
  });
}

function blockChildren(parent: Node, out: LexNode[], ctx: Ctx): void {
  parent.childNodes.forEach((child) => {
    if (child.nodeType === 3) {
      const t = (child.textContent ?? '').trim();
      if (t) out.push(paragraph([textNode(t)]));
      return;
    }
    if (child.nodeType !== 1) return;
    const el = child as Element;
    const tag = el.tagName.toLowerCase();

    if (/^h[1-6]$/.test(tag)) {
      out.push(block('heading', inlineOf(el, ctx), { tag }));
    } else if (tag === 'p') {
      out.push(paragraph(inlineOf(el, ctx)));
    } else if (tag === 'ul' || tag === 'ol') {
      out.push(listNode(el, ctx));
    } else if (tag === 'blockquote') {
      out.push(block('quote', inlineOf(el, ctx)));
    } else if (tag === 'table') {
      for (const row of Array.from(el.querySelectorAll('tr'))) {
        const cells = Array.from(row.children).map((c) => (c.textContent ?? '').trim());
        const line = cells.join(' | ').trim();
        if (line) out.push(paragraph([textNode(line)]));
      }
      ctx.skippedImages += el.querySelectorAll('img').length;
    } else if (tag === 'div' || tag === 'section' || tag === 'article' || tag === 'body') {
      blockChildren(el, out, ctx);
    } else {
      out.push(paragraph(inlineOf(el, ctx)));
    }
  });
}

/** Convert mammoth-style HTML to a serialized Lexical editor state. Needs a DOM (browser or jsdom). */
export function htmlToLexical(html: string): HtmlImportResult {
  const doc = new DOMParser().parseFromString(html, 'text/html');
  const ctx: Ctx = { skippedImages: 0 };
  const blocks: LexNode[] = [];
  blockChildren(doc.body, blocks, ctx);
  if (blocks.length === 0) blocks.push(paragraph([]));
  return {
    content: JSON.stringify({
      root: { type: 'root', version: 1, children: blocks, direction: 'ltr', format: '', indent: 0 },
    }),
    skippedImages: ctx.skippedImages,
  };
}

/** Import a .docx file as a new document. Requires the `mammoth` package. */
export async function importDocxFile(file: File, name?: string): Promise<DocxImportResult> {
  if (!/\.docx$/i.test(file.name)) throw new Error('Only .docx files can be imported.');
  if (file.size > MAX_DOCX_BYTES) throw new Error('File is larger than the 25 MB import limit.');

  const mod = (await import('mammoth')) as typeof import('mammoth') & {
    default?: typeof import('mammoth');
  };
  const mammoth = mod.default ?? mod;

  const arrayBuffer = await file.arrayBuffer();
  const result = await mammoth.convertToHtml(
    { arrayBuffer },
    { convertImage: mammoth.images.imgElement(async () => ({ src: '' })) },
  );

  const { content, skippedImages } = htmlToLexical(result.value);
  const id = `doc_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
  await saveDocument({
    id,
    name: name?.trim() || file.name.replace(/\.docx$/i, '').trim() || 'Imported Document',
    lastModified: Date.now(),
    content,
  });
  return { id, warnings: result.messages.map((m) => m.message), skippedImages };
}
