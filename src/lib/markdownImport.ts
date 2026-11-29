import { saveDocument } from './documentStore';

type LexNode = Record<string, unknown>;

const BOLD = 1;
const ITALIC = 2;
const STRIKE = 4;
const CODE = 16;

const INLINE_RE =
  /\*\*(.+?)\*\*|(?<!\w)__(.+?)__(?!\w)|~~(.+?)~~|`([^`]+)`|\[([^\]]+)\]\(([^)\s]+)\)|\*(.+?)\*|(?<!\w)_(.+?)_(?!\w)/g;

function textNode(text: string, format = 0): LexNode {
  return { type: 'text', version: 1, text, format, detail: 0, mode: 'normal', style: '' };
}

function block(type: string, children: LexNode[], extra: LexNode = {}): LexNode {
  return { type, version: 1, children, direction: 'ltr', format: '', indent: 0, ...extra };
}

function isSafeUrl(url: string): boolean {
  return /^(https?:\/\/|mailto:)/i.test(url);
}

function inline(src: string, base = 0): LexNode[] {
  const out: LexNode[] = [];
  let last = 0;
  for (const m of src.matchAll(new RegExp(INLINE_RE.source, 'g'))) {
    const idx = m.index ?? 0;
    if (idx > last) out.push(textNode(src.slice(last, idx), base));
    if (m[1] !== undefined || m[2] !== undefined) {
      out.push(...inline((m[1] ?? m[2]) as string, base | BOLD));
    } else if (m[3] !== undefined) {
      out.push(...inline(m[3], base | STRIKE));
    } else if (m[4] !== undefined) {
      out.push(textNode(m[4], base | CODE));
    } else if (m[5] !== undefined) {
      const kids = inline(m[5], base);
      if (isSafeUrl(m[6])) {
        out.push(block('link', kids, { url: m[6], rel: 'noreferrer', target: null, title: null }));
      } else {
        out.push(...kids);
      }
    } else {
      out.push(...inline((m[7] ?? m[8]) as string, base | ITALIC));
    }
    last = idx + m[0].length;
  }
  if (last < src.length) out.push(textNode(src.slice(last), base));
  return out;
}

const FENCE_RE = /^\s*```/;
const HEADING_RE = /^(#{1,6})\s+(.+?)\s*$/;
const RULE_RE = /^\s*(-{3,}|\*{3,}|_{3,})\s*$/;
const ITEM_RE = /^\s*([-*+]|\d+[.)])\s+(.*)$/;
const QUOTE_RE = /^\s*>\s?(.*)$/;

function startsBlock(line: string): boolean {
  return (
    FENCE_RE.test(line) ||
    HEADING_RE.test(line) ||
    RULE_RE.test(line) ||
    ITEM_RE.test(line) ||
    QUOTE_RE.test(line)
  );
}

/**
 * Convert Markdown to a serialized Lexical editor state (JSON string).
 * Supported: headings, paragraphs, bold, italic, strikethrough, inline code, links,
 * bullet and numbered lists (flat, no nesting), block quotes and fenced code.
 * Code blocks become paragraphs with code-formatted text.
 */
export function markdownToLexical(markdown: string): string {
  const lines = markdown.replace(/\r\n?/g, '\n').split('\n');
  const blocks: LexNode[] = [];
  let i = 0;

  while (i < lines.length) {
    const line = lines[i];

    if (line.trim() === '') {
      i++;
      continue;
    }

    if (FENCE_RE.test(line)) {
      i++;
      while (i < lines.length && !FENCE_RE.test(lines[i])) {
        const code = lines[i];
        blocks.push(block('paragraph', code ? [textNode(code, CODE)] : [], { textFormat: 0, textStyle: '' }));
        i++;
      }
      i++;
      continue;
    }

    const heading = HEADING_RE.exec(line);
    if (heading) {
      blocks.push(block('heading', inline(heading[2]), { tag: `h${heading[1].length}` }));
      i++;
      continue;
    }

    if (RULE_RE.test(line)) {
      i++;
      continue;
    }

    const item = ITEM_RE.exec(line);
    if (item) {
      const numbered = /\d/.test(item[1]);
      const items: LexNode[] = [];
      while (i < lines.length) {
        const m = ITEM_RE.exec(lines[i]);
        if (!m || /\d/.test(m[1]) !== numbered) break;
        items.push(block('listitem', inline(m[2]), { value: items.length + 1 }));
        i++;
      }
      blocks.push(
        block('list', items, {
          listType: numbered ? 'number' : 'bullet',
          tag: numbered ? 'ol' : 'ul',
          start: 1,
        }),
      );
      continue;
    }

    if (QUOTE_RE.test(line)) {
      const parts: string[] = [];
      while (i < lines.length && QUOTE_RE.test(lines[i])) {
        parts.push((QUOTE_RE.exec(lines[i]) as RegExpExecArray)[1]);
        i++;
      }
      blocks.push(block('quote', inline(parts.join(' ').trim())));
      continue;
    }

    const parts: string[] = [];
    while (i < lines.length && lines[i].trim() !== '' && !startsBlock(lines[i])) {
      parts.push(lines[i].trim());
      i++;
    }
    blocks.push(block('paragraph', inline(parts.join(' ')), { textFormat: 0, textStyle: '' }));
  }

  if (blocks.length === 0) blocks.push(block('paragraph', [], { textFormat: 0, textStyle: '' }));

  return JSON.stringify({
    root: { type: 'root', version: 1, children: blocks, direction: 'ltr', format: '', indent: 0 },
  });
}

/** Pick a title: explicit name, else the first H1/line of the Markdown, else a default. */
export function deriveTitle(markdown: string, fallback = 'Imported Document'): string {
  const h1 = /^#\s+(.+?)\s*$/m.exec(markdown);
  if (h1) return h1[1];
  const first = markdown.split(/\r?\n/).find((l) => l.trim() !== '');
  return first ? first.replace(/^#+\s*/, '').trim().slice(0, 80) : fallback;
}

/** Import Markdown text as a new document. Returns the new document id. */
export async function importMarkdownAsDocument(markdown: string, name?: string): Promise<string> {
  const id = `doc_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
  await saveDocument({
    id,
    name: name?.trim() || deriveTitle(markdown),
    lastModified: Date.now(),
    content: markdownToLexical(markdown),
  });
  return id;
}
