/** Adding, editing and removing links (run inside editor.update()). */
import { $createLinkNode, $isAutoLinkNode, $isLinkNode, $toggleLink, type LinkNode } from '@lexical/link';
import { $isHeadingNode } from '@lexical/rich-text';
import { $findMatchingParent } from '@lexical/utils';
import {
  $createTextNode,
  $getNodeByKey,
  $getSelection,
  $isRangeSelection,
  $isTextNode,
  type LexicalNode,
} from 'lexical';
import { $ensureHeadingAnchor } from './linkUtils';

export interface LinkTarget {
  /** A normalised address (see normalizeLinkUrl), or `heading:<node key>` for a place in this document. */
  url: string;
  text: string;
  newTab: boolean;
}

export function $linkAt(node: LexicalNode | null | undefined): LinkNode | null {
  // A typed address whose link was removed stays an (unlinked) auto-link node, so it isn't re-linked.
  return node ? ($findMatchingParent(node, (n) => $isLinkNode(n) && !($isAutoLinkNode(n) && n.getIsUnlinked())) as LinkNode | null) : null;
}

/** The link the selection is in (both ends in the same link), if any. */
export function $selectedLink(): LinkNode | null {
  const selection = $getSelection();
  if (!$isRangeSelection(selection)) return null;
  const a = $linkAt(selection.anchor.getNode());
  const f = $linkAt(selection.focus.getNode());
  return a && f && a.is(f) ? a : null;
}

/** What the link dialog starts with: the selected text and, inside a link, its address. */
export function $linkDialogDefaults(): { text: string; url: string; newTab: boolean; editing: boolean } {
  const link = $selectedLink();
  if (link) return { text: link.getTextContent(), url: link.getURL(), newTab: link.getTarget() === '_blank', editing: true };
  const selection = $getSelection();
  return { text: $isRangeSelection(selection) ? selection.getTextContent() : '', url: '', newTab: false, editing: false };
}

function resolveUrl(url: string): string | null {
  if (!url.startsWith('heading:')) return url;
  const heading = $getNodeByKey(url.slice('heading:'.length));
  return $isHeadingNode(heading) ? `#${$ensureHeadingAnchor(heading)}` : null;
}

/** Add a link at the selection, or update the link the selection is in. */
export function $applyLink(target: LinkTarget): boolean {
  const url = resolveUrl(target.url);
  if (!url) return false;
  const attrs = { target: target.newTab ? '_blank' : null, rel: target.newTab ? 'noopener noreferrer' : null };
  const existing = $selectedLink();
  if (existing) {
    existing.setURL(url).setTarget(attrs.target).setRel(attrs.rel);
    const text = target.text.trim();
    if (text && text !== existing.getTextContent()) {
      const first = existing.getFirstDescendant();
      const node = $createTextNode(text);
      if ($isTextNode(first)) node.setFormat(first.getFormat()).setStyle(first.getStyle());
      // Add the new text before removing the old: an empty link removes itself.
      const old = existing.getChildren();
      existing.append(node);
      for (const child of old) child.remove();
      node.select();
    }
    return true;
  }
  const selection = $getSelection();
  if (!$isRangeSelection(selection)) return false;
  const selected = selection.getTextContent();
  const text = target.text.trim() || (selection.isCollapsed() ? url.replace(/^mailto:/, '') : selected);
  if (selection.isCollapsed() || text !== selected) {
    // New text: insert it as a link (replacing any selected text).
    const link = $createLinkNode(url, attrs);
    const node = $createTextNode(text);
    node.setFormat(selection.format).setStyle(selection.style);
    link.append(node);
    selection.insertNodes([link]);
    link.selectEnd();
    return true;
  }
  $toggleLink(url, attrs);
  return true;
}

/** Remove the link the cursor is in (its text stays). */
export function $removeLink(): boolean {
  const link = $selectedLink();
  if (!link) {
    const selection = $getSelection();
    if ($isRangeSelection(selection) && !selection.isCollapsed()) {
      $toggleLink(null);
      return true;
    }
    return false;
  }
  if ($isAutoLinkNode(link)) {
    // Unwrapping a typed address would only be linked again as it's edited; Lexical's way is to mark it unlinked.
    link.setIsUnlinked(true);
    link.selectEnd();
    return true;
  }
  const children = link.getChildren();
  for (const child of children) link.insertBefore(child);
  link.remove();
  children[children.length - 1]?.selectEnd();
  return true;
}
