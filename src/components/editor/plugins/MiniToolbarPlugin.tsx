/**
 * The mini toolbar, as in Word: after selecting text with the mouse, a small
 * toolbar above the selection offers font, size, bold, italic, underline,
 * font colour, highlight and styles. It goes away when you type, click
 * elsewhere or scroll. (Keyboard users have the same commands on the ribbon.)
 */
import { useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useLexicalComposerContext } from '@lexical/react/LexicalComposerContext';
import { $getSelectionStyleValueForProperty, $patchStyleText } from '@lexical/selection';
import { $getSelection, $isRangeSelection, FORMAT_TEXT_COMMAND, SELECTION_CHANGE_COMMAND, COMMAND_PRIORITY_LOW, type TextFormatType } from 'lexical';
import { Bold, Italic, Underline, Baseline, Highlighter, AArrowUp, AArrowDown } from 'lucide-react';
import { FontPicker } from '../ribbon/FontPicker';
import { FONT_SIZES, fontSizeInPixels, stepFontSize } from '../../../lib/fontList';
import { $beforeFormatChange } from '../trackChanges';
import { APPLY_STYLE_COMMAND } from '../styles/styleState';

const COLORS = ['#000000', '#c00000', '#e36c09', '#00b050', '#0070c0', '#7030a0', '#7f7f7f', '#ffffff'];
const HIGHLIGHTS = ['#ffff00', '#00ff00', '#00ffff', '#ff00ff', '#c0c0c0', 'transparent'];

const QUICK_STYLES: [string, string][] = [['Normal', 'Normal'], ['Title', 'Title'], ['Heading1', 'Heading 1'], ['Heading2', 'Heading 2'], ['Heading3', 'Heading 3'], ['Quote', 'Quote']];

interface Look { font: string; size: string; bold: boolean; italic: boolean; underline: boolean }

export function MiniToolbarPlugin() {
  const [editor] = useLexicalComposerContext();
  const [pos, setPos] = useState<{ top: number; left: number } | null>(null);
  const [look, setLook] = useState<Look>({ font: '', size: '', bold: false, italic: false, underline: false });
  const [palette, setPalette] = useState<'color' | 'highlight' | null>(null);
  const barRef = useRef<HTMLDivElement>(null);

  const readLook = useCallback(() => {
    editor.getEditorState().read(() => {
      const selection = $getSelection();
      if (!$isRangeSelection(selection)) return;
      setLook({
        font: $getSelectionStyleValueForProperty(selection, 'font-family', ''),
        size: String(fontSizeInPixels($getSelectionStyleValueForProperty(selection, 'font-size', '')) ?? ''),
        bold: selection.hasFormat('bold'),
        italic: selection.hasFormat('italic'),
        underline: selection.hasFormat('underline'),
      });
    });
  }, [editor]);

  const hide = useCallback(() => { setPos(null); setPalette(null); }, []);

  useEffect(() => {
    const show = () => {
      const domSelection = window.getSelection();
      const root = editor.getRootElement();
      if (!domSelection || domSelection.isCollapsed || !domSelection.rangeCount || !root?.contains(domSelection.anchorNode)) return;
      if (!editor.isEditable()) return;
      const rect = domSelection.getRangeAt(0).getBoundingClientRect();
      if (!rect.width && !rect.height) return;
      readLook();
      const top = rect.top - 48 < 8 ? rect.bottom + 8 : rect.top - 48;
      setPos({ top, left: Math.min(Math.max(8, rect.left + rect.width / 2 - 190), window.innerWidth - 390) });
    };
    // Shown after a mouse selection (as in Word), not while selecting with the keyboard.
    // Only a selection made with the mouse in the text shows it: a click on the ribbon
    // or a menu also ends in a mouseup, while the text selection is still there.
    let downInText = false;
    const onMouseUp = () => { if (downInText) setTimeout(show, 0); downInText = false; };
    const onKeyDown = (e: KeyboardEvent) => { if (!['Control', 'Meta', 'Shift', 'Alt'].includes(e.key)) hide(); };
    const onScroll = () => hide();
    let root: HTMLElement | null = null;
    const unregisterRoot = editor.registerRootListener((next, prev) => {
      prev?.removeEventListener('keydown', onKeyDown);
      next?.addEventListener('keydown', onKeyDown);
      root = next;
    });
    document.addEventListener('scroll', onScroll, true);
    // The mouse is often released just outside the text; show() checks the selection is in the editor.
    document.addEventListener('mouseup', onMouseUp);
    const unregisterSelection = editor.registerCommand(SELECTION_CHANGE_COMMAND, () => {
      const selection = $getSelection();
      if (!$isRangeSelection(selection) || selection.isCollapsed()) hide();
      else readLook();
      return false;
    }, COMMAND_PRIORITY_LOW);
    const onDocMouseDown = (e: MouseEvent) => {
      downInText = !!root?.contains(e.target as Node);
      if (barRef.current?.contains(e.target as Node)) return;
      if (downInText) return; // a new selection decides
      hide();
    };
    document.addEventListener('mousedown', onDocMouseDown);
    return () => {
      unregisterRoot();
      unregisterSelection();
      document.removeEventListener('mouseup', onMouseUp);
      root?.removeEventListener('keydown', onKeyDown);
      document.removeEventListener('scroll', onScroll, true);
      document.removeEventListener('mousedown', onDocMouseDown);
    };
  }, [editor, hide, readLook]);

  if (!pos) return null;

  const patch = (style: Record<string, string>) => editor.update(() => {
    const selection = $getSelection();
    if ($isRangeSelection(selection)) { $beforeFormatChange(selection); $patchStyleText(selection, style); }
  });
  const format = (f: TextFormatType) => { editor.dispatchCommand(FORMAT_TEXT_COMMAND, f); setTimeout(readLook, 0); };
  const setSize = (size: string) => { setLook((l) => ({ ...l, size })); patch({ 'font-size': `${size}px` }); };
  const btn = (active: boolean): React.CSSProperties => ({
    display: 'flex', alignItems: 'center', justifyContent: 'center', width: 26, height: 26, border: 0, borderRadius: 4, cursor: 'pointer',
    background: active ? 'var(--accent-light, rgba(127,127,127,0.25))' : 'transparent', color: 'inherit',
  });

  return createPortal(
    <div ref={barRef} role="toolbar" aria-label="Mini toolbar"
      // Keep the editor's selection while using the toolbar (but let inputs and lists take focus).
      onMouseDown={(e) => { if (!(e.target as HTMLElement).closest('input, select, [role=listbox]')) e.preventDefault(); }}
      style={{ position: 'fixed', top: pos.top, left: pos.left, zIndex: 950, display: 'flex', alignItems: 'center', gap: 2, padding: '4px 6px', background: 'var(--bg-surface)', color: 'var(--text-primary)', border: '1px solid var(--border-color)', borderRadius: 8, boxShadow: '0 6px 20px rgba(0,0,0,0.25)', fontSize: 12 }}>
      <div style={{ width: 120 }}>
        <FontPicker value={look.font} onChange={(font) => { setLook((l) => ({ ...l, font })); patch({ 'font-family': font }); }} />
      </div>
      <select aria-label="Font size" value={look.size} onChange={(e) => setSize(e.target.value)}
        style={{ width: 60, height: 26, background: 'var(--bg-primary)', color: 'inherit', border: '1px solid var(--border-color)', borderRadius: 4 }}>
        {look.size && !FONT_SIZES.includes(look.size) && <option value={look.size}>{look.size}</option>}
        {!look.size && <option value="" />}
        {FONT_SIZES.map((s) => <option key={s} value={s}>{s}</option>)}
      </select>
      <button type="button" aria-label="Increase font size" title="Increase font size" style={btn(false)} onClick={() => setSize(stepFontSize(look.size || '16', 1))}><AArrowUp size={15} /></button>
      <button type="button" aria-label="Decrease font size" title="Decrease font size" style={btn(false)} onClick={() => setSize(stepFontSize(look.size || '16', -1))}><AArrowDown size={15} /></button>
      <span style={{ width: 1, alignSelf: 'stretch', background: 'var(--border-color)', margin: '0 3px' }} />
      <button type="button" aria-label="Bold" aria-pressed={look.bold} title="Bold" style={btn(look.bold)} onClick={() => format('bold')}><Bold size={15} /></button>
      <button type="button" aria-label="Italic" aria-pressed={look.italic} title="Italic" style={btn(look.italic)} onClick={() => format('italic')}><Italic size={15} /></button>
      <button type="button" aria-label="Underline" aria-pressed={look.underline} title="Underline" style={btn(look.underline)} onClick={() => format('underline')}><Underline size={15} /></button>
      <div style={{ position: 'relative', display: 'flex' }}>
        <button type="button" aria-label="Font colour" aria-expanded={palette === 'color'} title="Font colour" style={btn(palette === 'color')} onClick={() => setPalette(palette === 'color' ? null : 'color')}><Baseline size={15} /></button>
        <button type="button" aria-label="Highlight" aria-expanded={palette === 'highlight'} title="Highlight" style={btn(palette === 'highlight')} onClick={() => setPalette(palette === 'highlight' ? null : 'highlight')}><Highlighter size={15} /></button>
        {palette && (
          <div role="group" aria-label={palette === 'color' ? 'Font colours' : 'Highlight colours'}
            style={{ position: 'absolute', top: 30, left: 0, display: 'grid', gridTemplateColumns: 'repeat(4, 22px)', gap: 4, padding: 6, background: 'var(--bg-surface)', border: '1px solid var(--border-color)', borderRadius: 6, boxShadow: '0 4px 16px rgba(0,0,0,0.25)' }}>
            {(palette === 'color' ? COLORS : HIGHLIGHTS).map((c) => (
              <button key={c} type="button" aria-label={c === 'transparent' ? 'No highlight' : c} title={c === 'transparent' ? 'No highlight' : c}
                onClick={() => { patch(palette === 'color' ? { color: c } : { 'background-color': c === 'transparent' ? '' : c }); setPalette(null); }}
                style={{ width: 22, height: 22, borderRadius: 3, cursor: 'pointer', border: '1px solid rgba(128,128,128,0.4)', background: c === 'transparent' ? 'repeating-conic-gradient(#ccc 0% 25%, #fff 0% 50%) 0 0 / 6px 6px' : c }} />
            ))}
          </div>
        )}
      </div>
      <span style={{ width: 1, alignSelf: 'stretch', background: 'var(--border-color)', margin: '0 3px' }} />
      <select aria-label="Styles" value="" onChange={(e) => { if (e.target.value) editor.dispatchCommand(APPLY_STYLE_COMMAND, e.target.value); }}
        style={{ height: 26, maxWidth: 110, background: 'var(--bg-primary)', color: 'inherit', border: '1px solid var(--border-color)', borderRadius: 4 }}>
        <option value="">Styles</option>
        {QUICK_STYLES.map(([id, name]) => <option key={id} value={id}>{name}</option>)}
      </select>
    </div>,
    document.body,
  );
}
