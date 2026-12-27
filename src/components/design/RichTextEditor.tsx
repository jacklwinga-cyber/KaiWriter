/**
 * KaiStudio's on-canvas text editor. The text is edited in place with its styles visible, and
 * parts of it can be made bold, italic, underlined or another colour (Ctrl+B / Ctrl+I / Ctrl+U or
 * the small bar above the box). Styles are kept as runs on the text box, so the text stays live.
 */
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { removeNodes, updateNode, type Artboard, type TextNode } from '../../lib/design/model';
import { cssFont, layoutText, listStep } from '../../lib/design/render';
import { clearRange, colourRange, fontRange, rangeState, remapRuns, toggleStyle, type StyleToggle, type TextRun } from '../../lib/design/richText';
import { BRAND_FONTS, BUNDLED_FONTS } from '../../lib/brand/brandProfile';
import { useLocalFontFamilies } from './useLocalFonts';

const SIZES = [6, 8, 9, 10, 11, 12, 14, 16, 18, 20, 24, 28, 32, 36, 40, 48, 60, 72, 96, 120, 144];
import type { EditorApi, View } from './editorTypes';
import { fitText } from './fitText';
import { editorHtml, selectionOffsets, setSelectionOffsets, textOf } from './richEditorDom';

interface Doc { text: string; runs?: TextRun[] }

export function RichTextEditor({ n, a, view, api, done }: { n: TextNode; a: Artboard; view: View; api: EditorApi; done: () => void }) {
  const ref = useRef<HTMLDivElement>(null);
  const wrap = useRef<HTMLDivElement>(null);
  const doc = useRef<Doc>({ text: n.text, runs: n.runs });
  const history = useRef<Array<Doc & { a: number; b: number }>>([]);
  const future = useRef<Array<Doc & { a: number; b: number }>>([]);
  const lastSel = useRef({ a: 0, b: n.text.length });
  const composing = useRef(false);
  const finished = useRef(false);
  const [shown, setShown] = useState<Doc>({ text: n.text, runs: n.runs });
  const [state, setState] = useState(() => rangeState(n, 0, n.text.length));
  // Text on a path, vertical text and uppercase that changes length are drawn in one style.
  const styled = !n.textPath && !n.vertical && (n.transform !== 'uppercase' || n.text.toUpperCase().length === n.text.length);
  const node = (d: Doc): TextNode => ({ ...n, text: d.text, runs: d.runs });
  const local = useLocalFontFamilies();
  const fonts = [...new Set([n.fontFamily, ...BUNDLED_FONTS, ...local, ...(api.brand ? [api.brand.typography.heading.family, api.brand.typography.body.family, api.brand.typography.accent.family] : []), ...BRAND_FONTS, ...(state.family ? [state.family] : [])])];
  const sizes = [...new Set([...SIZES, n.fontSize, ...(state.size ? [state.size] : [])])].sort((x, y) => x - y);

  const paint = (a2: number, b2: number) => {
    const el = ref.current;
    if (!el) return;
    el.innerHTML = editorHtml(node(doc.current), styled, view.zoom);
    setSelectionOffsets(el, a2, b2);
    lastSel.current = { a: a2, b: b2 };
    setShown(doc.current);
    setState(rangeState(node(doc.current), a2, b2));
  };
  const change = (next: Doc, a2: number, b2: number) => {
    history.current.push({ ...doc.current, ...lastSel.current });
    if (history.current.length > 200) history.current.shift();
    future.current = [];
    doc.current = next;
    paint(a2, b2);
  };

  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    el.innerHTML = editorHtml(node(doc.current), styled, view.zoom);
    el.focus();
    setSelectionOffsets(el, 0, doc.current.text.length);
    // Runs once: the editor owns its content until it closes.
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    const onSel = () => {
      const el = ref.current;
      if (!el || composing.current) return;
      const s = selectionOffsets(el);
      if (!s) return;
      lastSel.current = s;
      setState(rangeState(node(doc.current), s.a, s.b));
    };
    document.addEventListener('selectionchange', onSel);
    return () => document.removeEventListener('selectionchange', onSel);
  }); // re-subscribes each render so it sees the current box

  const finish = () => {
    if (finished.current) return;
    finished.current = true;
    const { text: value, runs } = doc.current;
    // Nothing changed: close without adding an undo step.
    if (value === n.text && JSON.stringify(runs ?? []) === JSON.stringify(n.runs ?? [])) { done(); return; }
    if (!value.trim()) api.commit((d) => removeNodes(d, [n.id]));
    else api.commit((d) => updateNode(d, n.id, (m) => {
      const t = { ...(m as TextNode), text: value, name: value.split('\n')[0].slice(0, 30) };
      if (runs?.length) t.runs = runs; else delete t.runs;
      return fitText(t, api.measure);
    }));
    done();
  };

  /** Reads what the browser typed into the box and keeps the styles in place. */
  const onInput = () => {
    const el = ref.current;
    if (!el || composing.current) return;
    const value = textOf(el);
    if (value === doc.current.text) return;
    const s = selectionOffsets(el) ?? { a: value.length, b: value.length };
    history.current.push({ ...doc.current, ...lastSel.current });
    future.current = [];
    doc.current = { text: value, runs: remapRuns(doc.current.text, value, doc.current.runs, n) };
    paint(s.a, s.b);
  };

  const replaceSelection = (insert: string) => {
    const el = ref.current;
    const s = (el && selectionOffsets(el)) ?? lastSel.current;
    const lo = Math.min(s.a, s.b), hi = Math.max(s.a, s.b);
    const value = doc.current.text.slice(0, lo) + insert + doc.current.text.slice(hi);
    change({ text: value, runs: remapRuns(doc.current.text, value, doc.current.runs, n) }, lo + insert.length, lo + insert.length);
  };

  const format = (fn: (t: TextNode, a2: number, b2: number) => TextRun[] | undefined) => {
    if (!styled) return;
    const el = ref.current;
    const s = (el && selectionOffsets(el)) ?? lastSel.current;
    const lo = Math.min(s.a, s.b), hi = Math.max(s.a, s.b);
    if (hi <= lo) { api.status('Select some of the text first, then choose a style.'); el?.focus(); return; }
    change({ text: doc.current.text, runs: fn(node(doc.current), lo, hi) }, lo, hi);
    el?.focus();
  };
  const toggle = (what: StyleToggle) => format((t, a2, b2) => toggleStyle(t, a2, b2, what));
  /** Font or size from the bar's lists: applies to the selection kept from before the list opened. */
  const setFont = (patch: { family?: string; size?: number }) => {
    const { a: a2, b: b2 } = lastSel.current;
    const lo = Math.min(a2, b2), hi = Math.max(a2, b2);
    ref.current?.focus();
    if (hi <= lo) { setSelectionOffsets(ref.current!, lo, hi); api.status('Select some of the text first, then choose a font or size.'); return; }
    change({ text: doc.current.text, runs: fontRange(node(doc.current), lo, hi, patch) }, lo, hi);
  };

  /** Lists: Tab nests the selected paragraphs one level deeper, Shift+Tab brings them back. */
  const indent = (out: boolean) => {
    const el = ref.current;
    const s = (el && selectionOffsets(el)) ?? lastSel.current;
    let lo = Math.min(s.a, s.b), hi = Math.max(s.a, s.b);
    let text = doc.current.text, runs = doc.current.runs;
    const starts: number[] = [];
    for (let i = text.lastIndexOf('\n', lo - 1) + 1; i <= hi; i = text.indexOf('\n', i) + 1) { starts.push(i); if (text.indexOf('\n', i) < 0) break; }
    for (const p of starts.reverse()) {
      let tabs = 0; while (text[p + tabs] === '\t') tabs++;
      if (out ? tabs === 0 : tabs >= 4) continue;
      const next = out ? text.slice(0, p) + text.slice(p + 1) : `${text.slice(0, p)}\t${text.slice(p)}`;
      runs = remapRuns(text, next, runs, n);
      text = next;
      // The caret moves with the text: indenting at the start of a line puts it after the new tab.
      if (out) { if (lo > p) lo--; if (hi > p) hi--; } else { if (lo >= p) lo++; hi++; }
      hi = Math.max(lo, hi);
    }
    if (text !== doc.current.text) change({ text, runs }, lo, hi);
  };

  const undoRedo = (redo: boolean) => {
    const from = redo ? future.current : history.current, to = redo ? history.current : future.current;
    const prev = from.pop();
    if (!prev) return;
    to.push({ ...doc.current, ...lastSel.current });
    doc.current = { text: prev.text, runs: prev.runs };
    paint(prev.a, prev.b);
  };

  const onKeyDown = (e: React.KeyboardEvent) => {
    e.stopPropagation();
    const mod = e.ctrlKey || e.metaKey;
    if (e.key === 'Escape' || (e.key === 'Enter' && mod)) { e.preventDefault(); finish(); return; }
    if (e.key === 'Enter' && !composing.current) {
      e.preventDefault();
      // In a list, a new line starts at the same level as the line it follows.
      if (n.list) {
        const s = (ref.current && selectionOffsets(ref.current)) ?? lastSel.current;
        const t = doc.current.text, start = t.lastIndexOf('\n', Math.min(s.a, s.b) - 1) + 1;
        replaceSelection(`\n${/^\t*/.exec(t.slice(start))![0]}`);
      } else replaceSelection('\n');
      return;
    }
    if (e.key === 'Tab' && n.list && !mod) { e.preventDefault(); indent(e.shiftKey); return; }
    if (!mod || e.altKey) return;
    const k = e.key.toLowerCase();
    if (k === 'b' || k === 'i' || k === 'u') { e.preventDefault(); toggle(k === 'b' ? 'bold' : k === 'i' ? 'italic' : 'underline'); }
    else if (k === 'z') { e.preventDefault(); undoRedo(e.shiftKey); }
    else if (k === 'y') { e.preventDefault(); undoRedo(true); }
  };

  const boxHeight = layoutText({ ...node(shown), text: shown.text || ' ' }, api.measure).height;
  const left = (a.x + n.x) * view.zoom + view.x, top = (a.y + n.y) * view.zoom + view.y;
  const keep = (e: React.MouseEvent) => e.preventDefault(); // keeps the text selection when a button is pressed
  return (
    <div ref={wrap} className="kw-ks-rte" onBlur={(e) => { if (!wrap.current?.contains(e.relatedTarget as Node | null)) finish(); }}>
      {styled && (
        <div className="kw-ks-rte-bar" role="toolbar" aria-label="Style the selected text" style={{ left, top: Math.max(0, top - 38) }}>
          <select aria-label="Font of the selected text" value={state.family ?? ''} onChange={(e) => setFont({ family: e.target.value })}>
            {!state.family && <option value="" disabled>Mixed fonts</option>}
            {fonts.map((f) => <option key={f} value={f}>{f.replace(/^KaiWriter /, '')}</option>)}
          </select>
          <select aria-label="Size of the selected text" value={state.size ?? ''} onChange={(e) => setFont({ size: Number(e.target.value) })}>
            {!state.size && <option value="" disabled>Mixed</option>}
            {sizes.map((z) => <option key={z} value={z}>{z} pt</option>)}
          </select>
          <button type="button" onMouseDown={keep} onClick={() => toggle('bold')} aria-pressed={state.bold} title="Bold (Ctrl+B)"><b>B</b></button>
          <button type="button" onMouseDown={keep} onClick={() => toggle('italic')} aria-pressed={state.italic} title="Italic (Ctrl+I)"><i>I</i></button>
          <button type="button" onMouseDown={keep} onClick={() => toggle('underline')} aria-pressed={state.underline} title="Underline (Ctrl+U)"><u>U</u></button>
          <label title="Colour of the selected text">
            <span className="kw-sr-only">Colour of the selected text</span>
            <input type="color" value={(state.colour ?? n.colour).slice(0, 7)} onChange={(e) => { const hex = e.target.value; const { a: a2, b: b2 } = lastSel.current; const lo = Math.min(a2, b2), hi = Math.max(a2, b2); if (hi > lo) change({ text: doc.current.text, runs: colourRange(node(doc.current), lo, hi, hex) }, lo, hi); }} />
          </label>
          <button type="button" onMouseDown={keep} onClick={() => format(clearRange)} title="Clear the styles of the selected text">Clear</button>
        </div>
      )}
      <div ref={ref} className="kw-ds-text-editor" contentEditable suppressContentEditableWarning role="textbox" aria-multiline="true" aria-label="Edit text" spellCheck
        onInput={onInput} onKeyDown={onKeyDown}
        onCompositionStart={() => { composing.current = true; }}
        onCompositionEnd={() => { composing.current = false; onInput(); }}
        onPaste={(e) => { e.preventDefault(); replaceSelection(e.clipboardData.getData('text/plain').replace(/\r\n?/g, '\n')); }}
        onDrop={(e) => e.preventDefault()}
        style={{
          left, top, width: n.w * view.zoom, minHeight: boxHeight * view.zoom + 4,
          font: cssFont({ ...n, fontSize: n.fontSize * view.zoom }), lineHeight: n.lineHeight, letterSpacing: `${n.letterSpacing * view.zoom}px`, color: n.colour,
          textAlign: n.align === 'justify' ? 'justify' : n.align, textTransform: n.transform,
          // Lists: the text sits where it will be drawn (bullets appear when editing ends); a tab is one level.
          ...(n.list ? { boxSizing: 'border-box' as const, paddingLeft: listStep(n) * view.zoom, tabSize: `${listStep(n) * view.zoom}px` } : {}), transform: n.rotation ? `rotate(${n.rotation}deg)` : undefined,
        }} />
    </div>
  );
}
