/** Change Case (Shift+F3 and Home ▸ Aa), as in Word. */
import { $getSelection, $isRangeSelection, $isTextNode, type TextNode } from 'lexical';
import { $findMatchingParent } from '@lexical/utils';
import { startsSentence } from '../autoformat/autoFormatRules';

export type CaseMode = 'sentence' | 'lower' | 'upper' | 'title' | 'toggle';

export const CASE_MODES: Array<{ mode: CaseMode; label: string }> = [
  { mode: 'sentence', label: 'Sentence case.' },
  { mode: 'lower', label: 'lowercase' },
  { mode: 'upper', label: 'UPPERCASE' },
  { mode: 'title', label: 'Capitalize Each Word' },
  { mode: 'toggle', label: 'tOGGLE cASE' },
];

// Keep each character's length so formatting runs and the selection stay put
// (e.g. "ß".toUpperCase() is "SS": leave it as it is).
const up = (c: string) => { const u = c.toUpperCase(); return u.length === c.length ? u : c; };
const low = (c: string) => { const l = c.toLowerCase(); return l.length === c.length ? l : c; };
const isLetter = (c: string) => /\p{L}/u.test(c);

/** Apply a case to text; `sentenceStart` says whether the text begins a sentence. */
export function applyCase(text: string, mode: CaseMode, sentenceStart = true): string {
  const chars = [...text];
  switch (mode) {
    case 'lower': return chars.map(low).join('');
    case 'upper': return chars.map(up).join('');
    case 'toggle': return chars.map((c) => (c === up(c) ? low(c) : up(c))).join('');
    case 'title': {
      let inWord = false;
      return chars.map((c) => {
        const letter = isLetter(c) || /\d/.test(c);
        const out = letter ? (inWord ? low(c) : up(c)) : c;
        // Apostrophes don't start a new word ("don't" → "Don't").
        inWord = letter || (inWord && /['’]/.test(c));
        return out;
      }).join('');
    }
    case 'sentence': {
      let capitalizeNext = sentenceStart;
      let sawEnd = false;
      return chars.map((c) => {
        if (isLetter(c)) {
          const out = capitalizeNext ? up(c) : low(c);
          capitalizeNext = false;
          sawEnd = false;
          return out;
        }
        if (/[.!?]/.test(c)) sawEnd = true;
        else if (/\s/.test(c) && sawEnd) capitalizeNext = true;
        else if (!/["'”’)\]]/.test(c)) sawEnd = false;
        return c;
      }).join('');
    }
  }
}

/** Shift+F3 cycles lowercase → Capitalize Each Word → UPPERCASE → lowercase. */
export function nextCaseInCycle(text: string): CaseMode {
  const letters = [...text].filter(isLetter).join('');
  if (!letters) return 'upper';
  if (letters === letters.toUpperCase()) return 'lower';
  if (letters === letters.toLowerCase()) return 'title';
  return 'upper'; // Capitalized or mixed → UPPERCASE
}

/** Select the word at a collapsed caret (Word changes the word under the cursor). */
function $selectWordAtCaret(): boolean {
  const selection = $getSelection();
  if (!$isRangeSelection(selection) || !selection.isCollapsed() || selection.anchor.type !== 'text') return false;
  const node = selection.anchor.getNode();
  const text = node.getTextContent();
  const at = selection.anchor.offset;
  const isWordChar = (c: string | undefined) => !!c && /[\p{L}\p{N}'’]/u.test(c);
  let start = at;
  let end = at;
  while (start > 0 && isWordChar(text[start - 1])) start -= 1;
  while (end < text.length && isWordChar(text[end])) end += 1;
  if (start === end) return false;
  node.select(start, end);
  return true;
}

/** Change the case of the selection (or the word at the cursor). Returns false if there is nothing to change. */
export function $changeCase(mode: CaseMode | 'cycle'): boolean {
  let selection = $getSelection();
  if (!$isRangeSelection(selection)) return false;
  if (selection.isCollapsed()) {
    if (!$selectWordAtCaret()) return false;
    selection = $getSelection();
    if (!$isRangeSelection(selection)) return false;
  }
  const isBackward = selection.isBackward();
  const nodes = selection.extract().filter((n): n is TextNode =>
    $isTextNode(n) && !$findMatchingParent(n, (p) => p.getType() === 'tracked-delete'));
  if (!nodes.length) return false;
  const text = nodes.map((n) => n.getTextContent()).join('');
  const resolved = mode === 'cycle' ? nextCaseInCycle(text) : mode;

  // Does the selection begin a sentence? Look at the paragraph text before it.
  const first = nodes[0];
  const block = first.getTopLevelElement();
  let before = '';
  if (block) {
    for (const t of block.getAllTextNodes()) {
      if (t.is(first)) break;
      before += t.getTextContent();
    }
  }
  const changed = applyCase(text, resolved, startsSentence(before));
  let at = 0;
  for (const n of nodes) {
    const len = n.getTextContentSize();
    const next = changed.slice(at, at + len);
    if (next !== n.getTextContent()) n.setTextContent(next);
    at += len;
  }
  // Keep the same text selected.
  const last = nodes[nodes.length - 1];
  const sel = $getSelection();
  if ($isRangeSelection(sel)) {
    const [a, f] = isBackward ? [last, first] : [first, last];
    sel.anchor.set(a.getKey(), isBackward ? a.getTextContentSize() : 0, 'text');
    sel.focus.set(f.getKey(), isBackward ? 0 : f.getTextContentSize(), 'text');
  }
  return true;
}
