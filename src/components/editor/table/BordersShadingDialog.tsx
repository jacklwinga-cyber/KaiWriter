/**
 * Word's Borders and Shading dialog for tables: a setting (None, Box, All,
 * Grid or Custom), the line style, colour and width, a preview whose edges
 * can be clicked on and off, what to apply it to, and the shading colour.
 */
import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useLexicalComposerContext } from '@lexical/react/LexicalComposerContext';
import { $applyBorders, $selectTablePart, $setShading, $tableContext, type BorderPreset } from './tableActions';
import { borderCss, type BorderSide, type BorderStyle } from './tableDesign';
import { DEFAULT_PEN, LINE_STYLES, WEIGHTS } from './tableDesignParts';

type Edge = 'top' | 'bottom' | 'left' | 'right' | 'insideH' | 'insideV' | 'diagDown' | 'diagUp';
type Setting = 'none' | 'box' | 'all' | 'grid' | 'custom';
const ALL_EDGES: Edge[] = ['top', 'bottom', 'left', 'right', 'insideH', 'insideV'];
const OUTSIDE: Edge[] = ['top', 'bottom', 'left', 'right'];

const SETTING_EDGES: Record<Exclude<Setting, 'custom'>, Edge[]> = {
  none: [],
  box: OUTSIDE,
  all: ALL_EDGES,
  grid: ALL_EDGES,
};

const field: React.CSSProperties = { minHeight: 26, padding: '2px 6px', border: '1px solid var(--border-color)', borderRadius: 4, background: 'var(--bg-primary)', color: 'var(--text-primary)', fontSize: 12 };
const label: React.CSSProperties = { display: 'flex', flexDirection: 'column', gap: 3, fontSize: 12 };
const button: React.CSSProperties = { padding: '5px 14px', border: '1px solid var(--border-color)', borderRadius: 5, background: 'var(--bg-surface)', color: 'var(--text-primary)', cursor: 'pointer', fontSize: 12 };

export function BordersShadingDialog({ onClose, initialPen = DEFAULT_PEN }: { onClose: () => void; initialPen?: BorderSide }) {
  const [editor] = useLexicalComposerContext();
  const [setting, setSetting] = useState<Setting>('all');
  const [edges, setEdges] = useState<Set<Edge>>(new Set(ALL_EDGES));
  const [pen, setPen] = useState<BorderSide>({ ...initialPen, style: initialPen.style === 'none' ? 'solid' : initialPen.style });
  const [applyTo, setApplyTo] = useState<'cell' | 'table'>(() => editor.getEditorState().read(() => (($tableContext()?.cells.length ?? 1) > 1 ? 'cell' : 'table')));
  const [shade, setShade] = useState<string | null>(null);
  const [shadeOn, setShadeOn] = useState(false);
  const dialog = useRef<HTMLDivElement>(null);

  useEffect(() => {
    dialog.current?.querySelector<HTMLElement>('button, input, select')?.focus();
    const key = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    document.addEventListener('keydown', key);
    return () => document.removeEventListener('keydown', key);
  }, [onClose]);

  const pick = (s: Setting) => {
    setSetting(s);
    if (s !== 'custom') setEdges(new Set(SETTING_EDGES[s]));
  };
  const toggle = (edge: Edge) => {
    const next = new Set(edges);
    if (next.has(edge)) next.delete(edge);
    else next.add(edge);
    setEdges(next);
    setSetting('custom');
  };

  const apply = () => {
    editor.update(() => {
      if (applyTo === 'table') $selectTablePart('table');
      if (!$tableContext()) return;
      // Clear the lines (as Word's None does), then draw each chosen one; Grid draws the outside heavier, as Word does.
      $applyBorders('none', pen);
      $applyBorders('all', { width: 0, color: pen.color, style: 'none' });
      const heavy: BorderSide = { ...pen, width: Math.max(pen.width, 2) };
      for (const edge of edges) $applyBorders(edge as BorderPreset, setting === 'grid' && OUTSIDE.includes(edge) ? heavy : pen);
      if (shadeOn) $setShading(shade);
    });
    onClose();
  };

  const line = borderCss(pen);
  const on = (e: Edge) => edges.has(e);
  const edgeButton = (e: Edge, name: string, style: React.CSSProperties) => (
    <button key={e} type="button" aria-label={name} aria-pressed={on(e)} title={name} onClick={() => toggle(e)}
      style={{ position: 'absolute', padding: 0, border: 'none', background: 'transparent', cursor: 'pointer', ...style }} />
  );

  // On the page itself: inside the ribbon, its edge fade would hide the dialog.
  return createPortal(
    <div style={{ position: 'fixed', inset: 0, zIndex: 1000, background: 'rgba(0,0,0,.35)', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 16 }}
      onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div ref={dialog} role="dialog" aria-modal="true" aria-label="Borders and Shading"
        style={{ width: 'min(560px, 100%)', maxHeight: '90vh', overflow: 'auto', background: 'var(--bg-surface)', color: 'var(--text-primary)', border: '1px solid var(--border-color)', borderRadius: 10, boxShadow: '0 10px 40px rgba(0,0,0,.35)', padding: 18, display: 'flex', flexDirection: 'column', gap: 14 }}>
        <h2 style={{ margin: 0, fontSize: 16 }}>Borders and Shading</h2>
        <div style={{ display: 'grid', gridTemplateColumns: 'auto 1fr auto', gap: 16, alignItems: 'start' }}>
          <div role="radiogroup" aria-label="Setting" style={{ display: 'flex', flexDirection: 'column', gap: 6, fontSize: 12 }}>
            <strong>Setting</strong>
            {([['none', 'None'], ['box', 'Box'], ['all', 'All'], ['grid', 'Grid'], ['custom', 'Custom']] as const).map(([v, l]) => (
              <label key={v} style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                <input type="radio" name="kw-bs-setting" checked={setting === v} onChange={() => pick(v)} /> {l}
              </label>
            ))}
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            <label style={label}>Style
              <select value={pen.style} onChange={(e) => setPen({ ...pen, style: e.target.value as BorderStyle })} style={field}>
                {LINE_STYLES.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
              </select>
            </label>
            <label style={label}>Colour
              <input type="color" value={pen.color} onChange={(e) => setPen({ ...pen, color: e.target.value })} style={{ ...field, width: 64, padding: 2 }} />
            </label>
            <label style={label}>Width
              <select value={String(pen.width)} onChange={(e) => setPen({ ...pen, width: Number(e.target.value) })} style={field}>
                {WEIGHTS.map(([w, l]) => <option key={w} value={String(w)}>{l}</option>)}
              </select>
            </label>
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 6, fontSize: 12 }}>
            <strong>Preview</strong>
            <span style={{ color: 'var(--text-secondary)', maxWidth: 150 }}>Click the edges of the picture to add or take away lines.</span>
            <div style={{ position: 'relative', width: 150, height: 110, background: '#fff', marginTop: 4 }} aria-label="Border preview">
              <div style={{ position: 'absolute', inset: 10, display: 'grid', gridTemplateColumns: '1fr 1fr', gridTemplateRows: '1fr 1fr',
                borderTop: on('top') ? line : '1px dashed #c8c8c8', borderBottom: on('bottom') ? line : '1px dashed #c8c8c8',
                borderLeft: on('left') ? line : '1px dashed #c8c8c8', borderRight: on('right') ? line : '1px dashed #c8c8c8' }}>
                {[0, 1, 2, 3].map((i) => (
                  <div key={i} style={{
                    borderRight: i % 2 === 0 ? (on('insideV') ? line : '1px dashed #c8c8c8') : undefined,
                    borderBottom: i < 2 ? (on('insideH') ? line : '1px dashed #c8c8c8') : undefined,
                    backgroundImage: [
                      on('diagDown') ? `linear-gradient(to top right, transparent calc(50% - 0.6px), ${pen.color} calc(50% - 0.6px), ${pen.color} calc(50% + 0.6px), transparent calc(50% + 0.6px))` : '',
                      on('diagUp') ? `linear-gradient(to bottom right, transparent calc(50% - 0.6px), ${pen.color} calc(50% - 0.6px), ${pen.color} calc(50% + 0.6px), transparent calc(50% + 0.6px))` : '',
                    ].filter(Boolean).join(', ') || undefined,
                    backgroundColor: shadeOn && shade ? shade : undefined,
                  }} />
                ))}
              </div>
              {edgeButton('top', 'Top border', { left: 10, right: 10, top: 4, height: 12 })}
              {edgeButton('bottom', 'Bottom border', { left: 10, right: 10, bottom: 4, height: 12 })}
              {edgeButton('left', 'Left border', { top: 10, bottom: 10, left: 4, width: 12 })}
              {edgeButton('right', 'Right border', { top: 10, bottom: 10, right: 4, width: 12 })}
              {edgeButton('insideH', 'Inside horizontal border', { left: 10, right: 10, top: 49, height: 12 })}
              {edgeButton('insideV', 'Inside vertical border', { top: 10, bottom: 10, left: 69, width: 12 })}
            </div>
            <div style={{ display: 'flex', gap: 4 }}>
              {(['diagDown', 'diagUp'] as const).map((d) => (
                <button key={d} type="button" aria-pressed={on(d)} onClick={() => toggle(d)}
                  style={{ ...button, padding: '3px 8px', background: on(d) ? 'var(--bg-hover)' : 'var(--bg-surface)', borderColor: on(d) ? 'var(--accent-primary)' : 'var(--border-color)' }}>
                  {d === 'diagDown' ? '╲ Diagonal down' : '╱ Diagonal up'}
                </button>
              ))}
            </div>
          </div>
        </div>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 16, alignItems: 'flex-end' }}>
          <label style={label}>Apply to
            <select value={applyTo} onChange={(e) => setApplyTo(e.target.value as 'cell' | 'table')} style={field}>
              <option value="cell">Selected cells</option>
              <option value="table">Table</option>
            </select>
          </label>
          <label style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 12 }}>
            <input type="checkbox" checked={shadeOn} onChange={(e) => setShadeOn(e.target.checked)} /> Shading
          </label>
          <label style={{ ...label, opacity: shadeOn ? 1 : 0.5 }}>Fill
            <span style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
              <input type="color" aria-label="Shading fill" disabled={!shadeOn} value={shade ?? '#ffffff'} onChange={(e) => setShade(e.target.value)} style={{ ...field, width: 64, padding: 2 }} />
              <button type="button" disabled={!shadeOn} onClick={() => setShade(null)} style={{ ...button, padding: '3px 8px' }}>No Colour</button>
            </span>
          </label>
        </div>
        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
          <button type="button" style={button} onClick={onClose}>Cancel</button>
          <button type="button" style={{ ...button, background: 'var(--accent-primary)', borderColor: 'var(--accent-primary)', color: 'var(--on-accent)' }} onClick={apply}>OK</button>
        </div>
      </div>
    </div>
  , document.body);
}
