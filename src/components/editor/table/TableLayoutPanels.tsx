/**
 * The panels behind Table Layout's Properties, Cell Margins and Formula
 * buttons, as in Word's dialogs of the same names.
 */
import { useState } from 'react';
import { useLexicalComposerContext } from '@lexical/react/LexicalComposerContext';
import { $isTableRowNode } from '@lexical/table';
import { showEditorNotice } from '../editorNotice';
import { $getTableIndent, $setTableIndent } from './tableIndent';
import { $insertFormulaResult, $setCellSize, $setDesign, $setVerticalAlign, $tableContext, $tableTextGrid } from './tableActions';
import { $measureColumnWidths } from './tableDom';
import { $getRowCantSplit, $getTableDesign, $getTableMargins, $setRowCantSplit, $setTableMargins, DEFAULT_CELL_MARGINS } from './tableDesign';
import { NUMBER_FORMATS, PASTE_FUNCTIONS, suggestedFormula } from './tableFormula';

const PX_PER_CM = 96 / 2.54;
const cm = (px: number) => (Math.round((px / PX_PER_CM) * 100) / 100).toString();
const px = (cmText: string) => {
  const n = Number(cmText);
  return Number.isFinite(n) && n >= 0 ? n * PX_PER_CM : null;
};

const field: React.CSSProperties = { width: 70, minHeight: 24, padding: '2px 6px', border: '1px solid var(--border-color)', borderRadius: 4, background: 'var(--bg-primary)', color: 'var(--text-primary)', fontSize: 12 };
const row: React.CSSProperties = { display: 'flex', alignItems: 'center', gap: 8, fontSize: 12 };
const heading: React.CSSProperties = { fontSize: 12, fontWeight: 600, marginTop: 4 };
const actions: React.CSSProperties = { display: 'flex', justifyContent: 'flex-end', gap: 6, marginTop: 6 };
const button: React.CSSProperties = { padding: '4px 12px', border: '1px solid var(--border-color)', borderRadius: 5, background: 'var(--bg-surface)', color: 'var(--text-primary)', cursor: 'pointer', fontSize: 12 };
const primary: React.CSSProperties = { ...button, background: 'var(--accent-primary)', borderColor: 'var(--accent-primary)', color: 'var(--on-accent)' };

/** Cell Margins: the space between each cell's edge and its text, for the whole table. */
export function CellMarginsPanel({ close }: { close: () => void }) {
  const [editor] = useLexicalComposerContext();
  const [m] = useState(() => editor.getEditorState().read(() => {
    const ctx = $tableContext();
    return ctx ? $getTableMargins(ctx.table) : DEFAULT_CELL_MARGINS;
  }));
  const [values, setValues] = useState({ top: cm(m.top), bottom: cm(m.bottom), left: cm(m.left), right: cm(m.right) });
  const apply = () => {
    editor.update(() => {
      const ctx = $tableContext();
      if (!ctx) return;
      $setTableMargins(ctx.table, { top: px(values.top) ?? 0, bottom: px(values.bottom) ?? 0, left: px(values.left) ?? 0, right: px(values.right) ?? 0 });
    });
    close();
  };
  const input = (key: keyof typeof values, label: string) => (
    <label style={row}>
      <span style={{ width: 52 }}>{label}</span>
      <input type="number" step="0.01" min="0" max="5" aria-label={`${label} cell margin in centimetres`} value={values[key]} style={field}
        onChange={(e) => setValues({ ...values, [key]: e.target.value })} onKeyDown={(e) => { if (e.key === 'Enter') apply(); }} /> cm
    </label>
  );
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 6, width: 250 }}>
      <div style={heading}>Default cell margins</div>
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 6 }}>
        {input('top', 'Top')}{input('left', 'Left')}{input('bottom', 'Bottom')}{input('right', 'Right')}
      </div>
      <div style={actions}>
        <button type="button" style={button} onClick={() => setValues({ top: '0', bottom: '0', left: cm(DEFAULT_CELL_MARGINS.left), right: cm(DEFAULT_CELL_MARGINS.right) })}>Reset</button>
        <button type="button" style={primary} onClick={apply}>OK</button>
      </div>
    </div>
  );
}

/** Formula: =SUM(ABOVE) and the rest, with a number format; the result goes in at the cursor. */
export function FormulaPanel({ close }: { close: () => void }) {
  const [editor] = useLexicalComposerContext();
  const [formula, setFormula] = useState(() => editor.getEditorState().read(() => {
    const at = $tableTextGrid();
    return at ? suggestedFormula(at.grid, at.row, at.col) : '=SUM(ABOVE)';
  }));
  const [format, setFormat] = useState('');
  const [error, setError] = useState('');
  const apply = () => {
    let message: string | null = null;
    editor.update(() => { message = $insertFormulaResult(formula, format); });
    if (message) setError(message);
    else close();
  };
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 6, width: 280 }}>
      <label style={{ ...row, flexDirection: 'column', alignItems: 'stretch', gap: 3 }}>
        Formula
        <input aria-label="Formula" value={formula} style={{ ...field, width: 'auto' }} onChange={(e) => { setFormula(e.target.value); setError(''); }} onKeyDown={(e) => { if (e.key === 'Enter') apply(); }} />
      </label>
      <div style={row}>
        <label style={{ ...row, gap: 4 }}>Number format
          <select aria-label="Number format" value={format} onChange={(e) => setFormat(e.target.value)} style={{ ...field, width: 100 }}>
            {NUMBER_FORMATS.map((f) => <option key={f} value={f}>{f || 'As it is'}</option>)}
          </select>
        </label>
      </div>
      <div style={row}>
        <label style={{ ...row, gap: 4 }}>Paste function
          <select aria-label="Paste function" value="" onChange={(e) => { const f = e.target.value; if (f) setFormula(['SUM', 'AVERAGE', 'COUNT', 'MAX', 'MIN', 'PRODUCT'].includes(f) ? `=${f}(ABOVE)` : `=${f}()`); }} style={{ ...field, width: 100 }}>
            <option value="">…</option>
            {PASTE_FUNCTIONS.map((f) => <option key={f} value={f}>{f}</option>)}
          </select>
        </label>
      </div>
      <div style={{ fontSize: 11, color: 'var(--text-secondary)' }}>Use ABOVE, BELOW, LEFT or RIGHT, cells such as A1 or B2:B5 (columns are letters, rows numbers), and + − * / ^ %. The answer updates when the numbers change.</div>
      {error && <div role="alert" style={{ fontSize: 12, color: '#c0392b' }}>{error}</div>}
      <div style={actions}><button type="button" style={primary} onClick={apply}>OK</button></div>
    </div>
  );
}

/** Table Properties: the table, row, column and cell settings in one place. */
export function TablePropertiesPanel({ close }: { close: () => void }) {
  const [editor] = useLexicalComposerContext();
  const [initial] = useState(() => editor.getEditorState().read(() => {
    const ctx = $tableContext();
    if (!ctx) return null;
    const rowNode = ctx.anchor.getParent();
    const format = ctx.table.getFormatType();
    const cellEl = editor.getElementByKey(ctx.anchor.getKey());
    const rowEl = rowNode ? editor.getElementByKey(rowNode.getKey()) : null;
    const design = $getTableDesign(ctx.table);
    return {
      align: format === 'center' || format === 'right' ? format : '',
      indent: cm($getTableIndent(ctx.table)),
      height: cm(rowEl?.offsetHeight ?? 0),
      breakAcross: !($isTableRowNode(rowNode) && $getRowCantSplit(rowNode)),
      repeatHeader: design?.repeatHeader ?? false,
      headerRow: design?.headerRow ?? false,
      width: cm(cellEl?.offsetWidth ?? 0),
      valign: ctx.anchor.getVerticalAlign() ?? 'top',
    };
  }));
  const [v, setV] = useState(initial);
  if (!v || !initial) return <div style={{ fontSize: 12 }}>Put the cursor in a table first.</div>;
  const apply = () => {
    editor.update(() => {
      const ctx = $tableContext();
      if (!ctx) return;
      if (v.align !== initial.align) ctx.table.setFormat(v.align as '' | 'center' | 'right');
      $setTableIndent(ctx.table, v.align ? 0 : px(v.indent) ?? 0);
      const rowNode = ctx.anchor.getParent();
      if ($isTableRowNode(rowNode) && v.breakAcross !== initial.breakAcross) $setRowCantSplit(rowNode, !v.breakAcross);
      if (v.repeatHeader !== initial.repeatHeader) $setDesign({ repeatHeader: v.repeatHeader });
      const w = v.width !== initial.width ? px(v.width) : null;
      const h = v.height !== initial.height ? px(v.height) : null;
      if (w || h) $setCellSize($measureColumnWidths(editor, ctx.table), w, h);
      if (v.valign !== initial.valign) $setVerticalAlign(v.valign as 'top' | 'middle' | 'bottom');
    });
    if (v.repeatHeader && !v.headerRow) showEditorNotice('Repeat as header row needs Header Row turned on (Table Design tab).');
    close();
  };
  const set = (patch: Partial<typeof v>) => setV({ ...v, ...patch });
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 6, width: 300 }}>
      <div style={heading}>Table</div>
      <div style={row} role="radiogroup" aria-label="Table alignment">
        {([['', 'Left'], ['center', 'Centre'], ['right', 'Right']] as const).map(([value, label]) => (
          <label key={label} style={{ ...row, gap: 4 }}><input type="radio" name="kw-tp-align" checked={v.align === value} onChange={() => set({ align: value })} /> {label}</label>
        ))}
      </div>
      <label style={row}>Indent from left <input type="number" step="0.1" min="0" aria-label="Indent from left in centimetres" disabled={!!v.align} value={v.indent} style={field} onChange={(e) => set({ indent: e.target.value })} /> cm</label>
      <div style={heading}>Row</div>
      <label style={row}>Height <input type="number" step="0.1" min="0.5" aria-label="Row height in centimetres" value={v.height} style={field} onChange={(e) => set({ height: e.target.value })} /> cm</label>
      <label style={row}><input type="checkbox" checked={v.breakAcross} onChange={(e) => set({ breakAcross: e.target.checked })} /> Allow row to break across pages</label>
      <label style={row}><input type="checkbox" checked={v.repeatHeader} onChange={(e) => set({ repeatHeader: e.target.checked })} /> Repeat header row at the top of each page</label>
      <div style={heading}>Column</div>
      <label style={row}>Width <input type="number" step="0.1" min="0.6" aria-label="Column width in centimetres" value={v.width} style={field} onChange={(e) => set({ width: e.target.value })} /> cm</label>
      <div style={heading}>Cell</div>
      <div style={row} role="radiogroup" aria-label="Vertical alignment">
        {([['top', 'Top'], ['middle', 'Centre'], ['bottom', 'Bottom']] as const).map(([value, label]) => (
          <label key={value} style={{ ...row, gap: 4 }}><input type="radio" name="kw-tp-valign" checked={v.valign === value} onChange={() => set({ valign: value })} /> {label}</label>
        ))}
      </div>
      <div style={actions}>
        <button type="button" style={button} onClick={close}>Cancel</button>
        <button type="button" style={primary} onClick={apply}>OK</button>
      </div>
    </div>
  );
}
