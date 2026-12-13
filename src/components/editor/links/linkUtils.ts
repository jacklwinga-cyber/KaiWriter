/**
 * Links: address checking, links to headings in the same document
 * (headings get a stable anchor), and matchers for typed web/email addresses.
 */
import { $isHeadingNode, type HeadingNode } from '@lexical/rich-text';
import { $dfs } from '@lexical/utils';
import { $getState, $setState, createState, type LexicalNode } from 'lexical';

/** A heading's anchor (the part after # in links to it). */
export const headingAnchorState = createState('kwAnchor', {
  parse: (v): string | null => (typeof v === 'string' && /^[A-Za-z][\w-]{0,39}$/.test(v) ? v : null),
});

/** Make a link address safe and complete, or null if it can't be used. */
export function normalizeLinkUrl(raw: string): string | null {
  const url = raw.trim();
  if (!url) return null;
  if (url.startsWith('#')) return /^#[A-Za-z][\w-]{0,39}$/.test(url) ? url : null;
  if (/^(mailto|tel):/i.test(url)) return /^mailto:[^\s@]+@[^\s@]+$|^tel:[+\d][\d\s().-]*$/i.test(url) ? url : null;
  if (/^[^\s@/:]+@[^\s@/]+\.[^\s@/]+$/.test(url)) return `mailto:${url}`;
  if (/^https?:\/\//i.test(url)) {
    try {
      new URL(url);
      return /\s/.test(url) ? null : url;
    } catch {
      return null;
    }
  }
  // "example.com/page" → https://example.com/page
  if (/^[a-z0-9-]+(\.[a-z0-9-]+)+(\/\S*)?$/i.test(url)) return `https://${url}`;
  return null;
}

/** Only these open from the editor (never javascript:, data:, file:). */
export function isOpenableUrl(url: string): boolean {
  return /^(https?:|mailto:|tel:)/i.test(url);
}

/** Bookmark-style anchor from heading text: letters, digits, hyphens; starts with a letter; ≤ 40 chars. */
export function slugify(text: string): string {
  const base = text
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 32);
  return /^[a-z]/.test(base) ? base : `h-${base || 'heading'}`.slice(0, 32);
}

export function $getHeadingAnchor(node: LexicalNode): string | null {
  return $getState(node, headingAnchorState);
}

/** The heading's anchor, creating a unique one from its text if it has none. */
export function $ensureHeadingAnchor(heading: HeadingNode): string {
  const existing = $getHeadingAnchor(heading);
  if (existing) return existing;
  const taken = new Set($listHeadings().map((h) => h.anchor).filter(Boolean) as string[]);
  const base = slugify(heading.getTextContent());
  let anchor = base;
  for (let i = 2; taken.has(anchor); i += 1) anchor = `${base}-${i}`.slice(0, 40);
  $setState(heading, headingAnchorState, anchor);
  return anchor;
}

export interface HeadingEntry {
  key: string;
  level: number;
  text: string;
  anchor: string | null;
}

/** Headings in document order (for "link to a place in this document"). */
export function $listHeadings(): HeadingEntry[] {
  const out: HeadingEntry[] = [];
  for (const { node } of $dfs()) {
    if ($isHeadingNode(node)) {
      out.push({ key: node.getKey(), level: Number(node.getTag().slice(1)) || 1, text: node.getTextContent().trim(), anchor: $getHeadingAnchor(node) });
    }
  }
  return out;
}

/** The heading with this anchor, if any. */
export function $findHeadingByAnchor(anchor: string): HeadingNode | null {
  for (const { node } of $dfs()) {
    if ($isHeadingNode(node) && $getHeadingAnchor(node) === anchor) return node;
  }
  return null;
}

// Typed addresses become links (AutoLinkPlugin).
/** Top-level domains a bare address like "example.com" must end in to be linked. */
const TLDS = new Set(
  // Endings that are also common words (it, me, in, at, no, is, …) are left out, so "done.It was" stays text.
  ('com net org edu gov mil int info biz io co ai app dev uk ca au nz ie de fr es nl ch se dk fi pl cz pt gr ru ua jp cn kr sg hk tw ph za ng ke tz ug gh rw zm zw eg br mx ar cl pe ae sa tr eu asia mobi xyz online site tech blog cloud')
    .split(' '),
);

/** Characters allowed in the rest of an address (path, query, fragment). */
const TAIL = String.raw`(?:[/?#][^\s<>"'“”‘’]*)?`;
const HOST = String.raw`(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,24}`;
const PATTERNS: { re: RegExp; url: (t: string) => string | null }[] = [
  // With a scheme: https://… or http://… (also localhost and IP addresses, with a port).
  // ftp:// is left as text: the editor only opens web, e-mail and phone links.
  { re: new RegExp(String.raw`\bhttps?://(?:${HOST}|localhost|\d{1,3}(?:\.\d{1,3}){3})(?::\d{1,5})?${TAIL}`, 'iu'), url: (t) => t.replace(/^[a-z]+/i, (m) => m.toLowerCase()) },
  { re: /\bmailto:[^\s@<>"]+@[^\s@<>"]+\.[a-z]{2,24}\b/iu, url: (t) => 'mailto:' + t.slice(7) },
  // www.example.com
  { re: new RegExp(String.raw`\bwww\.${HOST}(?::\d{1,5})?${TAIL}`, 'iu'), url: (t) => `https://${t[0].toLowerCase()}${t.slice(1)}` },
  // someone@example.com
  { re: /[a-z0-9._%+-]+@(?:[a-z0-9-]+\.)+[a-z]{2,24}\b/iu, url: (t) => `mailto:${t}` },
  // example.com, example.co.uk/page (only known endings, so "file.txt" or "e.g." stay text)
  {
    re: new RegExp(String.raw`(?<![\w@./:-])${HOST}(?::\d{1,5})?${TAIL}`, 'iu'),
    url: (t) => {
      const host = t.split(/[/?#:]/)[0];
      const tld = host.slice(host.lastIndexOf('.') + 1).toLowerCase();
      return TLDS.has(tld) ? `https://${t}` : null;
    },
  },
];

/** Trailing punctuation that ends a sentence rather than the address ("see example.com."). */
function trimAddress(text: string): string {
  let t = text;
  for (;;) {
    const last = t[t.length - 1];
    if (/[.,;:!?'"”’]/.test(last)) t = t.slice(0, -1);
    else if (last === ')' && (t.match(/\(/g)?.length ?? 0) < (t.match(/\)/g)?.length ?? 0)) t = t.slice(0, -1);
    else return t;
  }
}

/** The first web or e-mail address in `text`, in any common form, or null. */
export function findAddress(text: string): { index: number; length: number; text: string; url: string } | null {
  let best: { index: number; length: number; text: string; url: string } | null = null;
  for (const { re, url } of PATTERNS) {
    const g = new RegExp(re.source, re.flags.includes('g') ? re.flags : re.flags + 'g');
    for (let m = g.exec(text); m; m = g.exec(text)) {
      const found = trimAddress(m[0]);
      // An address directly followed by "@" is the start of an e-mail, not a web address.
      if (text[m.index + found.length] === '@') continue;
      const href = url(found);
      if (!href) continue;
      if (!best || m.index < best.index || (m.index === best.index && found.length > best.length)) best = { index: m.index, length: found.length, text: found, url: href };
      break;
    }
  }
  return best;
}

export const AUTO_LINK_MATCHERS = [findAddress];
