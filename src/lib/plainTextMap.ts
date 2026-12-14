import {
  $createRangeSelection,
  $getRoot,
  $getSelection,
  $isLineBreakNode,
  $isRangeSelection,
  $isTextNode,
  $setSelection,
  type LexicalEditor,
  type LexicalNode,
  type TextNode,
} from 'lexical';

export interface PlainTextMap {
  text: string;
  segments: Array<{ node: TextNode; start: number; end: number }>;
}

/** Builds plain text aligned with {@link lexicalToPlainText} offset semantics. */
export function buildPlainTextMap(): PlainTextMap {
  const segments: PlainTextMap['segments'] = [];
  let text = '';

  const appendText = (node: TextNode) => {
    const content = node.getTextContent();
    if (!content) return;
    const start = text.length;
    text += content;
    segments.push({ node, start, end: text.length });
  };

  const walk = (node: LexicalNode): void => {
    if ($isTextNode(node)) {
      appendText(node);
      return;
    }
    if ($isLineBreakNode(node)) {
      text += '\n';
      return;
    }
    if ('getChildren' in node && typeof node.getChildren === 'function') {
      for (const child of node.getChildren()) {
        walk(child);
      }
    }
    const type = node.getType();
    if (type === 'paragraph' || type === 'heading' || type === 'listitem') {
      text += '\n';
    }
  };

  for (const child of $getRoot().getChildren()) {
    walk(child);
  }

  return { text, segments };
}

export function getPlainTextFromEditor(editor: LexicalEditor): string {
  let result = '';
  editor.read(() => {
    result = buildPlainTextMap().text;
  });
  return result;
}

export function getSelectedPlainText(editor: LexicalEditor): string {
  let result = '';
  editor.read(() => {
    const selection = $getSelection();
    if ($isRangeSelection(selection) && !selection.isCollapsed()) {
      result = selection.getTextContent();
    }
  });
  return result;
}

export function applyPlainTextEdit(
  map: PlainTextMap,
  offset: number,
  length: number,
  replacement: string,
): boolean {
  if (length <= 0 && !replacement) return false;

  const segment = map.segments.find((s) => offset >= s.start && offset < s.end);
  if (!segment) return false;

  if (offset < 0 || offset + length > map.text.length) return false;
  const original = map.text.slice(offset, offset + length);
  selectPlainTextRange(map, offset, length || 1);
  const selection = $getSelection();
  if (!$isRangeSelection(selection)) return false;
  if (length && selection.getTextContent() !== original) return false;
  if (!length) selection.focus.set(selection.anchor.key, selection.anchor.offset, selection.anchor.type);
  selection.insertText(replacement);
  return true;
}

export function selectPlainTextRange(
  map: PlainTextMap,
  offset: number,
  length: number,
): void {
  if (length <= 0) return;

  const startSegment = map.segments.find((s) => offset >= s.start && offset < s.end);
  if (!startSegment) return;

  const endPos = offset + length;
  const endSegment =
    map.segments.find((s) => endPos > s.start && endPos <= s.end) ??
    map.segments[map.segments.length - 1];

  const sel = $createRangeSelection();
  sel.anchor.set(startSegment.node.getKey(), offset - startSegment.start, 'text');
  sel.focus.set(
    endSegment.node.getKey(),
    Math.min(endPos - endSegment.start, endSegment.node.getTextContent().length),
    'text',
  );
  $setSelection(sel);
}

export function applyPlainTextEditInEditor(
  editor: LexicalEditor,
  offset: number,
  length: number,
  replacement: string,
): boolean {
  let applied = false;
  editor.update(() => {
    const map = buildPlainTextMap();
    applied = applyPlainTextEdit(map, offset, length, replacement);
  }, {discrete: true});
  return applied;
}

export function selectPlainTextRangeInEditor(
  editor: LexicalEditor,
  offset: number,
  length: number,
): void {
  editor.update(() => {
    const map = buildPlainTextMap();
    selectPlainTextRange(map, offset, length);
  });
}

export function getSelectedPlainTextOffset(editor: LexicalEditor): number | null {
 let result: number | null = null;
 editor.read(() => {
  const selection=$getSelection(); if(!$isRangeSelection(selection)) return;
  const point=selection.isBackward()?selection.focus:selection.anchor;
  const segment=buildPlainTextMap().segments.find(s=>s.node.getKey()===point.key);
  if(segment && point.type==='text') result=segment.start+point.offset;
 });
 return result;
}
/** Plain-text offsets of the current selection, or null if nothing is selected. */
export function getSelectionPlainTextRange(editor: LexicalEditor): { start: number; end: number } | null {
  let range: { start: number; end: number } | null = null;
  editor.getEditorState().read(() => {
    const selection = $getSelection();
    if (!$isRangeSelection(selection) || selection.isCollapsed()) return;
    const map = buildPlainTextMap();
    const toOffset = (key: string, offset: number, type: 'text' | 'element') => {
      if (type !== 'text') return null;
      const segment = map.segments.find((s) => s.node.getKey() === key);
      return segment ? segment.start + offset : null;
    };
    const a = toOffset(selection.anchor.key, selection.anchor.offset, selection.anchor.type);
    const b = toOffset(selection.focus.key, selection.focus.offset, selection.focus.type);
    if (a === null || b === null) return;
    range = { start: Math.min(a, b), end: Math.max(a, b) };
  });
  return range;
}
/** A piece of a plain-text range inside one text node. */
export interface TextNodePiece {
  key: string;
  start: number;
  end: number;
}

/**
 * For each range whose text still matches `original`, the text-node pieces it
 * covers (a range can span several nodes). Ranges whose text changed since
 * they were computed are left out, so stale suggestions are never highlighted.
 */
export function piecesForRanges<T extends { offset: number; length: number; original: string }>(
  map: PlainTextMap,
  ranges: T[],
): Array<{ range: T; pieces: TextNodePiece[] }> {
  const result: Array<{ range: T; pieces: TextNodePiece[] }> = [];
  const { segments } = map;
  for (const range of ranges) {
    const end = range.offset + range.length;
    if (range.length <= 0 || map.text.slice(range.offset, end) !== range.original) continue;
    // Segments are in document order: binary-search the first one ending after the range start.
    let lo = 0;
    let hi = segments.length;
    while (lo < hi) {
      const mid = (lo + hi) >> 1;
      if (segments[mid].end <= range.offset) lo = mid + 1;
      else hi = mid;
    }
    const pieces: TextNodePiece[] = [];
    for (let i = lo; i < segments.length && segments[i].start < end; i++) {
      const segment = segments[i];
      pieces.push({
        key: segment.node.getKey(),
        start: Math.max(range.offset, segment.start) - segment.start,
        end: Math.min(end, segment.end) - segment.start,
      });
    }
    if (pieces.length) result.push({ range, pieces });
  }
  return result;
}

