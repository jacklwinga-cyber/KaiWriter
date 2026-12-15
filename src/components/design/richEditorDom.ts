/**
 * DOM helpers for KaiStudio's on-canvas text editor: the text box is drawn as styled spans in a
 * contentEditable element, and text, caret and selection are read back as plain character offsets
 * (a line break counts as one character, "\n"), so styles can be kept in TextNode runs.
 */
import { segments } from '../../lib/design/richText';
import { fontStack } from '../../lib/design/render';
import type { TextNode } from '../../lib/design/model';

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

/** HTML for the editor: one span per styled part, <br> for line breaks, and an end marker. */
export function editorHtml(t: Pick<TextNode, 'text' | 'runs' | 'fontFamily' | 'fontSize' | 'fontWeight' | 'italic' | 'underline' | 'colour'>, styled: boolean, zoom = 1): string {
  const parts = styled ? segments(t) : [{ a: 0, b: t.text.length, style: { family: t.fontFamily, size: t.fontSize, weight: t.fontWeight, italic: t.italic, underline: t.underline, colour: t.colour } }];
  const html = parts.map((s) => {
    const css = `font-family:${fontStack(s.style.family).replace(/"/g, "'")};font-size:${Math.round(s.style.size * zoom * 100) / 100}px;font-weight:${s.style.weight};font-style:${s.style.italic ? 'italic' : 'normal'};text-decoration:${s.style.underline ? 'underline' : 'none'};color:${s.style.colour}`;
    return `<span style="${css}">${t.text.slice(s.a, s.b).split('\n').map(esc).join('<br>')}</span>`;
  }).join('');
  // A <br> marked as the end keeps a final empty line visible and is never counted as text.
  return `${html}<br data-end="1">`;
}

const isEnd = (n: Node) => n.nodeName === 'BR' && (n as Element).getAttribute('data-end') === '1';
const BLOCK = new Set(['DIV', 'P', 'LI']);

/** The plain text inside a node: text nodes, <br> as "\n", and a new line before each block. */
export function textOf(root: Node): string {
  let out = '';
  const visit = (n: Node, first: boolean) => {
    if (n.nodeType === Node.TEXT_NODE) { out += (n as Text).data; return; }
    if (isEnd(n)) return;
    if (n.nodeName === 'BR') { out += '\n'; return; }
    if (BLOCK.has(n.nodeName) && !first && out && !out.endsWith('\n')) out += '\n';
    n.childNodes.forEach((c, i) => visit(c, i === 0 && first));
  };
  root.childNodes.forEach((c, i) => visit(c, i === 0));
  return out.replace(/\u00a0/g, ' ');
}

/** The character offset of a DOM position inside the editor. */
export function offsetOf(root: HTMLElement, node: Node, off: number): number {
  const r = document.createRange();
  r.setStart(root, 0);
  try { r.setEnd(node, off); } catch { return textOf(root).length; }
  return textOf(r.cloneContents()).length;
}

/** The editor's selection as character offsets, or null when it is outside the editor. */
export function selectionOffsets(root: HTMLElement): { a: number; b: number } | null {
  const sel = window.getSelection();
  if (!sel || !sel.rangeCount) return null;
  const r = sel.getRangeAt(0);
  if (!root.contains(r.startContainer) || !root.contains(r.endContainer)) return null;
  return { a: offsetOf(root, r.startContainer, r.startOffset), b: offsetOf(root, r.endContainer, r.endOffset) };
}

/** The DOM position of a character offset (before the end marker at most). */
function pointAt(root: HTMLElement, pos: number): [Node, number] {
  let count = 0;
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT | NodeFilter.SHOW_ELEMENT);
  for (let n = walker.nextNode(); n; n = walker.nextNode()) {
    if (n.nodeType === Node.TEXT_NODE) {
      const len = (n as Text).data.length;
      if (pos <= count + len) return [n, pos - count];
      count += len;
    } else if (n.nodeName === 'BR') {
      const parent = n.parentNode!;
      const index = Array.prototype.indexOf.call(parent.childNodes, n) as number;
      if (isEnd(n) || pos <= count) return [parent, index];
      count += 1;
    }
  }
  return [root, root.childNodes.length];
}

export function setSelectionOffsets(root: HTMLElement, a: number, b: number): void {
  const sel = window.getSelection();
  if (!sel) return;
  const r = document.createRange();
  const [sn, so] = pointAt(root, a);
  const [en, eo] = pointAt(root, b);
  r.setStart(sn, so);
  r.setEnd(en, eo);
  sel.removeAllRanges();
  sel.addRange(r);
}
