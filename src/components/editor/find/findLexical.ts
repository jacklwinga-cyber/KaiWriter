/**
 * Find & Replace and Go To in the document (run inside editor.read/update).
 * Matching uses the same plain-text map as proofreading, so text deleted under
 * track changes is never found, and matches never cross paragraphs.
 */
import { $isHeadingNode } from '@lexical/rich-text';
import { $isLinkNode } from '@lexical/link';
import { $isTableNode } from '@lexical/table';
import { $dfs, $findMatchingParent } from '@lexical/utils';
import { $getSelection, $isRangeSelection, type LexicalNode, type TextNode } from 'lexical';
import { $styleIdOf, blockKindOf } from '../styles/styleState';
import { applyPlainTextEdit, buildPlainTextMap, selectPlainTextRange } from '../../../lib/plainTextMap';
import { $insertTrackedText, $markRangeDeleted } from '../trackChanges';
import { $isTrackedDeleteNode, type ChangeInfo } from '../nodes/TrackedChangeNodes';
import { buildMatcher, findInText, replacementFor, type FindOptions, type TextMatch } from './findCore';

export interface DocMatch {
  offset: number;
  length: number;
  original: string;
  match: TextMatch;
}

export interface FindResult {
  matches: DocMatch[];
  error: string | null;
}

/** Formatting the found text must have (Word's Find ▸ Format). */
export interface FindFormat {
  bold?: boolean;
  italic?: boolean;
  underline?: boolean;
  highlight?: boolean;
  /** Paragraph style id. */
  style?: string;
}

export function hasFindFormat(format: FindFormat | undefined): boolean {
  return Boolean(format && (format.bold || format.italic || format.underline || format.highlight || format.style));
}

function $textHasFormat(node: TextNode, format: FindFormat): boolean {
  if (format.bold && !node.hasFormat('bold')) return false;
  if (format.italic && !node.hasFormat('italic')) return false;
  if (format.underline && !node.hasFormat('underline')) return false;
  if (format.highlight && !node.hasFormat('highlight') && !/background(-color)?\s*:\s*(?!transparent)/i.test(node.getStyle())) return false;
  if (format.style) {
    const block = $findMatchingParent(node, (n) => blockKindOf(n) !== null);
    if (!block || $styleIdOf(block) !== format.style) return false;
  }
  return true;
}

/** Inside a tracked deletion (still shown, but no longer part of the text). */
function $isDeleted(node: LexicalNode): boolean {
  return $findMatchingParent(node, $isTrackedDeleteNode) !== null;
}

export function $findMatches(options: FindOptions, format?: FindFormat): FindResult {
  const withFormat = hasFindFormat(format);
  const map = buildPlainTextMap();
  const { text } = map;
  if (!options.query && withFormat) {
    // Formatting only: every run of text that has it, a paragraph at a time.
    const matches: DocMatch[] = [];
    let run: { start: number; end: number } | null = null;
    const flush = () => {
      if (run && run.end > run.start) {
        const original = text.slice(run.start, run.end);
        matches.push({ offset: run.start, length: run.end - run.start, original, match: { start: run.start, end: run.end, groups: [original] } as TextMatch });
      }
      run = null;
    };
    for (const seg of map.segments) {
      const ok = !$isDeleted(seg.node) && $textHasFormat(seg.node, format!);
      if (ok && run && run.end === seg.start) run.end = seg.end;
      else { flush(); if (ok) run = { start: seg.start, end: seg.end }; }
    }
    flush();
    return { matches, error: null };
  }
  const matcher = buildMatcher(options);
  if (!matcher) return { matches: [], error: null };
  if (!matcher.ok) return { matches: [], error: matcher.error };
  const matches = findInText(text, matcher.re)
    // A match must stay inside one paragraph.
    .filter((m) => !text.slice(m.start, m.end).includes('\n'))
    // Text that Track Changes marks as deleted is not searched.
    .filter((m) => !map.segments.some((seg) => seg.start < m.end && seg.end > m.start && $isDeleted(seg.node)))
    .filter((m) => !withFormat || map.segments
      .filter((seg) => seg.start < m.end && seg.end > m.start)
      .every((seg) => $textHasFormat(seg.node, format!)))
    .map((m) => ({ offset: m.start, length: m.end - m.start, original: text.slice(m.start, m.end), match: m }));
  return { matches, error: null };
}

/** Plain-text offsets of the selection (or caret), or null. */
export function $selectionOffsets(): { start: number; end: number } | null {
  const selection = $getSelection();
  if (!$isRangeSelection(selection)) return null;
  const map = buildPlainTextMap();
  const at = (key: string, offset: number) => {
    const s = map.segments.find((seg) => seg.node.getKey() === key);
    return s ? s.start + offset : null;
  };
  const a = selection.anchor.type === 'text' ? at(selection.anchor.key, selection.anchor.offset) : null;
  const f = selection.focus.type === 'text' ? at(selection.focus.key, selection.focus.offset) : null;
  if (a === null || f === null) return null;
  return { start: Math.min(a, f), end: Math.max(a, f) };
}

/** The match the selection is exactly on, if any. */
export function $currentMatchIndex(matches: DocMatch[]): number {
  const sel = $selectionOffsets();
  if (!sel) return -1;
  return matches.findIndex((m) => m.offset === sel.start && m.offset + m.length === sel.end);
}

/** Index of the next (or previous) match from the selection, wrapping around. */
export function $adjacentMatchIndex(matches: DocMatch[], direction: 'next' | 'previous'): number {
  if (!matches.length) return -1;
  const sel = $selectionOffsets() ?? { start: 0, end: 0 };
  if (direction === 'next') {
    const i = matches.findIndex((m) => m.offset >= sel.end && !(m.offset === sel.start && m.offset + m.length === sel.end));
    return i === -1 ? 0 : i;
  }
  for (let i = matches.length - 1; i >= 0; i -= 1) if (matches[i].offset < sel.start) return i;
  return matches.length - 1;
}

export function $selectMatch(match: DocMatch): void {
  selectPlainTextRange(buildPlainTextMap(), match.offset, match.length);
}

/**
 * Replace matches (all in this update, so one undo step), last first so
 * earlier offsets stay valid. With track changes on, replacements are
 * tracked (old text marked deleted, new text marked inserted).
 * Returns how many were replaced.
 */
export function $replaceMatches(
  matches: DocMatch[],
  replacement: string,
  options: { regex: boolean; matchCase: boolean },
  track: ChangeInfo | null,
): number {
  let count = 0;
  for (const m of [...matches].sort((a, b) => b.offset - a.offset)) {
    const text = replacementFor(m.match, replacement, options.regex, !options.matchCase);
    const map = buildPlainTextMap();
    if (map.text.slice(m.offset, m.offset + m.length) !== m.original) continue; // document changed
    if (!track) {
      if (applyPlainTextEdit(map, m.offset, m.length, text)) count += 1;
      continue;
    }
    selectPlainTextRange(map, m.offset, m.length);
    const selection = $getSelection();
    if (!$isRangeSelection(selection) || selection.isCollapsed()) continue;
    if (text) $insertTrackedText(selection, text, track);
    else $markRangeDeleted(selection, track, true);
    count += 1;
  }
  return count;
}

// ── Go To ────────────────────────────────────────────────────────────────

export type GoToKind = 'heading' | 'table' | 'image' | 'link';

export const GO_TO_KINDS: Array<{ kind: GoToKind; label: string }> = [
  { kind: 'heading', label: 'Heading' },
  { kind: 'table', label: 'Table' },
  { kind: 'image', label: 'Picture' },
  { kind: 'link', label: 'Link' },
];

const IS_KIND: Record<GoToKind, (n: LexicalNode) => boolean> = {
  heading: $isHeadingNode,
  table: $isTableNode,
  image: (n) => n.getType() === 'image',
  link: $isLinkNode,
};

/** Items of a kind, in document order. */
export function $goToTargets(kind: GoToKind): LexicalNode[] {
  return [...$dfs()].map((d) => d.node).filter(IS_KIND[kind]);
}

/** The next/previous item of a kind from the selection (wrapping), or null if there are none. */
export function $goToAdjacent(kind: GoToKind, direction: 'next' | 'previous'): LexicalNode | null {
  const targets = $goToTargets(kind);
  if (!targets.length) return null;
  const selection = $getSelection();
  const here = $isRangeSelection(selection) ? selection.focus.getNode() : selection?.getNodes()[0] ?? null;
  if (!here) return targets[0];
  const contains = (t: LexicalNode) => t.is(here) || here.getParents().some((p) => p.is(t));
  if (direction === 'next') return targets.find((t) => !contains(t) && here.isBefore(t)) ?? targets[0];
  for (let i = targets.length - 1; i >= 0; i -= 1) {
    if (!contains(targets[i]) && targets[i].isBefore(here)) return targets[i];
  }
  return targets[targets.length - 1];
}
