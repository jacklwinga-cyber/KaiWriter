/**
 * Links: address checking, links to headings in the same document
 * (headings get a stable anchor), and matchers for typed web/email addresses.
 */
import { $isHeadingNode, type HeadingNode } from '@lexical/rich-text';
import { createLinkMatcherWithRegExp } from '@lexical/link';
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
const URL_REGEX = /((https?:\/\/(www\.)?)|(www\.))[-a-zA-Z0-9@:%._+~#=]{1,256}\.[a-zA-Z0-9()]{1,6}\b([-a-zA-Z0-9()@:%_+.~#?&//=]*)(?<![-.,:;!?)])/;
const EMAIL_REGEX = /(([^<>()[\]\\.,;:\s@"]+(\.[^<>()[\]\\.,;:\s@"]+)*)|(".+"))@((\[[0-9]{1,3}\.[0-9]{1,3}\.[0-9]{1,3}\.[0-9]{1,3}])|(([a-zA-Z\-0-9]+\.)+[a-zA-Z]{2,}))/;

export const AUTO_LINK_MATCHERS = [
  createLinkMatcherWithRegExp(URL_REGEX, (text) => (text.startsWith('http') ? text : `https://${text}`)),
  createLinkMatcherWithRegExp(EMAIL_REGEX, (text) => `mailto:${text}`),
];
