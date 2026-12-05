/**
 * The Table tab (shown while the cursor is in a table): design (styles,
 * style options, shading, borders) and layout (rows and columns, merge,
 * size, alignment, sort, header repeat).
 */
import { useEffect, useState } from 'react';
import { useLexicalComposerContext } from '@lexical/react/LexicalComposerContext';
import { $isTableRowNode } from '@lexical/table';
import {
  AlignVerticalJustifyCenter, AlignVerticalJustifyEnd, AlignVerticalJustifyStart, ArrowDownAZ, ArrowUpZA,
  Columns3, Combine, Rows3, SplitSquareHorizontal, Trash2, PaintBucket, Grid3x3,
} from 'lucide-react';
import styles from '../../layout/MainLayout.module.css';
import {
  $applyBorders,
  $setCellSize,
  $setDesign,
  $setShading,
  $setVerticalAlign,
  $tableContext,
  type BorderPreset,
} from '../table/tableActions';
import {
  $getRowCantSplit,
  $getTableDesign,
  $setRowCantSplit,
  cellLook,
  DEFAULT_DESIGN,
  TABLE_STYLE_IDS,
  TABLE_STYLES,
  borderCss,
  type BorderStyle,
  type TableDesign,
  type TableStyleId,
} from '../table/tableDesign';
import { $measureColumnWidths } from '../table/tableDom';
import { useTableCommand } from '../table/useTableCommand';

const PX_PER_CM = 96 / 2.54;
const SHADES = ['#ffffff', '#f2f2f2', '#d9d9d9', '#fff2cc', '#fbe4d5', '#e2efd9', '#deebf7', '#d9e2f3', '#ededed', '#ffd966', '#f4b183', '#a9d08e', '#9dc3e6', '#8eaadb', '#595959', '#000000'];

interface Snapshot {
  design: TableDesign;
  valign: string;
  cantSplit: boolean;
  widthCm: string;
  heightCm: string;
}

function StylePreview({ id, design }: { id: TableStyleId; design: TableDesign }) {
  const rows = 4;
  const cols = 3;
  const d = { ...design, style: id };
  return (
    <table style={{ borderCollapse: 'collapse', width: 54, height: 34, tableLayout: 'fixed' }} aria-hidden>
      <tbody>
        {Array.from({ length: rows }, (_, r) => (
          <tr key={r}>
            {Array.from({ length: cols }, (_, c) => {
              const look = cellLook(d, { row: r, col: c, rowSpan: 1, colSpan: 1, rows, cols }, {});
              return (
                <td
                  key={c}
                  style={{
                    padding: 0, height: 7, background: look.fill ?? '#ffffff',
                    borderTop: borderCss(look.borders.top), borderBottom: borderCss(look.borders.bottom),
                    borderLeft: borderCss(look.borders.left), borderRight: borderCss(look.borders.right),
                  }}
                />
              );
            })}
          </tr>
        ))}
      </tbody>
    </table>
  );
}

export function TableRibbon({ trackChanges = false }: { trackChanges?: boolean }) {
  const [editor] = useLexicalComposerContext();
  const runCommand = useTableCommand(trackChanges);
  const [snap, setSnap] = useState<Snapshot | null>(null);
  const [border, setBorder] = useState<{ width: number; color: string; style: BorderStyle }>({ width: 1, color: '#000000', style: 'solid' });

  // Follow the cursor's table.
  useEffect(() => {
    const read = () => editor.read(() => {
      const ctx = $tableContext();
      if (!ctx) {
        setSnap(null);
        return;
      }
      const widths = $measureColumnWidths(editor, ctx.table);
      const row = ctx.anchor.getParent();
      const cellEl = editor.getElementByKey(ctx.anchor.getKey());
      setSnap({
        design: $getTableDesign(ctx.table) ?? { ...DEFAULT_DESIGN, headerRow: ctx.table.getFirstDescendant() ? ctx.anchor.hasHeader() : false, bandedRows: false },
        valign: ctx.anchor.getVerticalAlign() ?? 'top',
        cantSplit: $isTableRowNode(row) ? $getRowCantSplit(row) : false,
        widthCm: ((widths[0] && cellEl ? cellEl.offsetWidth : 0) / PX_PER_CM).toFixed(2),
        heightCm: (((row && editor.getElementByKey(row.getKey())?.offsetHeight) || 0) / PX_PER_CM).toFixed(2),
      });
    });
    read();
    // Braces matter: Lexical treats a listener's return value as a cleanup function.
    return editor.registerUpdateListener(() => { read(); });
  }, [editor]);

  if (!snap) {
    return (
      <div className={styles.ribbonToolbar}>
        <span style={{ fontSize: 12, color: 'var(--text-secondary)', alignSelf: 'center', padding: '0 12px' }}>
          Put the cursor in a table to see table tools.
        </span>
      </div>
    );
  }

  const design = snap.design;
  const update = (fn: () => void) => editor.update(fn);
  const setOption = (key: keyof TableDesign, value: boolean) => update(() => $setDesign({ [key]: value }));
  const applyBorder = (preset: BorderPreset) => update(() => $applyBorders(preset, border));
  const small: React.CSSProperties = { fontSize: 11, display: 'flex', alignItems: 'center', gap: 4, whiteSpace: 'nowrap' };
  const btn = (label: string, onClick: () => void, icon?: React.ReactNode, title?: string) => (
    <button type="button" className={styles.toolbarBtn} onMouseDown={(e) => e.preventDefault()} onClick={onClick} title={title ?? label} aria-label={title ?? label}
      style={{ display: 'flex', alignItems: 'center', gap: 4, fontSize: 11, width: 'auto', padding: '2px 6px' }}>
      {icon}{label}
    </button>
  );

  return (
    <div className={styles.ribbonToolbar} style={{ alignItems: 'stretch', gap: 6, overflowX: 'auto' }}>
      {/* Table styles */}
      <div className={styles.compactRibbonGroup} role="group" aria-label="Table styles" style={{ display: 'flex', gap: 4, alignItems: 'center' }}>
        {TABLE_STYLE_IDS.map((id) => (
          <button
            key={id}
            type="button"
            title={TABLE_STYLES[id].label}
            aria-label={`Table style: ${TABLE_STYLES[id].label}`}
            aria-pressed={design.style === id}
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => update(() => $setDesign({ style: id }))}
            style={{ padding: 2, borderRadius: 4, cursor: 'pointer', background: 'var(--bg-primary)', border: design.style === id ? '2px solid var(--brand-primary)' : '1px solid var(--border-color)' }}
          >
            <StylePreview id={id} design={design} />
          </button>
        ))}
      </div>

      {/* Style options */}
      <div className={styles.compactRibbonGroup} role="group" aria-label="Table style options" style={{ display: 'grid', gridTemplateColumns: 'auto auto', columnGap: 10, rowGap: 2, alignContent: 'center' }}>
        {([
          ['headerRow', 'Header row'], ['firstColumn', 'First column'],
          ['totalRow', 'Total row'], ['lastColumn', 'Last column'],
          ['bandedRows', 'Banded rows'], ['bandedColumns', 'Banded columns'],
        ] as const).map(([key, label]) => (
          <label key={key} style={small}>
            <input type="checkbox" checked={design[key]} onChange={(e) => setOption(key, e.target.checked)} /> {label}
          </label>
        ))}
      </div>

      {/* Shading and borders */}
      <div className={styles.compactRibbonGroup} role="group" aria-label="Shading and borders" style={{ display: 'flex', flexDirection: 'column', gap: 4, justifyContent: 'center' }}>
        <div style={{ display: 'flex', gap: 2, alignItems: 'center' }} aria-label="Cell shading">
          <PaintBucket size={13} aria-hidden />
          {SHADES.map((c) => (
            <button key={c} type="button" title={`Shading ${c}`} aria-label={`Shading ${c}`} onMouseDown={(e) => e.preventDefault()}
              onClick={() => update(() => $setShading(c))}
              style={{ width: 14, height: 14, padding: 0, background: c, border: '1px solid #999', borderRadius: 2, cursor: 'pointer' }} />
          ))}
          {btn('None', () => update(() => $setShading(null)), undefined, 'No shading')}
        </div>
        <div style={{ display: 'flex', gap: 4, alignItems: 'center' }}>
          <Grid3x3 size={13} aria-hidden />
          <select aria-label="Border style" value={border.style} onChange={(e) => setBorder({ ...border, style: e.target.value as BorderStyle })} style={{ fontSize: 11 }}>
            {(['solid', 'dashed', 'dotted', 'double'] as const).map((s) => <option key={s} value={s}>{s}</option>)}
          </select>
          <select aria-label="Border width" value={border.width} onChange={(e) => setBorder({ ...border, width: Number(e.target.value) })} style={{ fontSize: 11 }}>
            {[1, 2, 3, 4, 6].map((w) => <option key={w} value={w}>{w} px</option>)}
          </select>
          <input aria-label="Border colour" type="color" value={border.color} onChange={(e) => setBorder({ ...border, color: e.target.value })} style={{ width: 24, height: 18, padding: 0, border: 'none' }} />
          <select aria-label="Apply borders" value="" onChange={(e) => { if (e.target.value) applyBorder(e.target.value as BorderPreset); }} style={{ fontSize: 11 }}>
            <option value="">Borders…</option>
            <option value="all">All borders</option>
            <option value="outside">Outside borders</option>
            <option value="inside">Inside borders</option>
            <option value="top">Top border</option>
            <option value="bottom">Bottom border</option>
            <option value="left">Left border</option>
            <option value="right">Right border</option>
            <option value="none">No border (use table style)</option>
          </select>
        </div>
      </div>

      {/* Rows and columns */}
      <div className={styles.compactRibbonGroup} role="group" aria-label="Rows and columns" style={{ display: 'grid', gridTemplateColumns: 'auto auto', gap: 2, alignContent: 'center' }}>
        {btn('Insert above', () => runCommand('insertRowAbove'), <Rows3 size={13} />, 'Insert row above')}
        {btn('Insert below', () => runCommand('insertRowBelow'), <Rows3 size={13} />, 'Insert row below')}
        {btn('Insert left', () => runCommand('insertColumnLeft'), <Columns3 size={13} />, 'Insert column left')}
        {btn('Insert right', () => runCommand('insertColumnRight'), <Columns3 size={13} />, 'Insert column right')}
        {btn('Delete row', () => runCommand('deleteRow'), <Trash2 size={13} />)}
        {btn('Delete column', () => runCommand('deleteColumn'), <Trash2 size={13} />)}
      </div>

      {/* Merge, delete table */}
      <div className={styles.compactRibbonGroup} role="group" aria-label="Merge" style={{ display: 'flex', flexDirection: 'column', gap: 2, justifyContent: 'center' }}>
        {btn('Merge cells', () => runCommand('merge'), <Combine size={13} />)}
        {btn('Split cell', () => runCommand('split'), <SplitSquareHorizontal size={13} />)}
        {btn('Delete table', () => runCommand('deleteTable'), <Trash2 size={13} />)}
      </div>

      {/* Cell size */}
      <div className={styles.compactRibbonGroup} role="group" aria-label="Cell size" style={{ display: 'flex', flexDirection: 'column', gap: 2, justifyContent: 'center' }}>
        <SizeFields
          key={`${snap.widthCm}-${snap.heightCm}`}
          widthCm={snap.widthCm}
          heightCm={snap.heightCm}
          onApply={(w, h) => update(() => {
            const ctx = $tableContext();
            if (!ctx) return;
            $setCellSize($measureColumnWidths(editor, ctx.table), w ? w * PX_PER_CM : null, h ? h * PX_PER_CM : null);
          })}
        />
        <div style={{ display: 'flex', gap: 2 }}>
          {btn('Distribute rows', () => runCommand('distributeRows'))}
          {btn('Distribute columns', () => runCommand('distributeColumns'))}
        </div>
        <div style={{ display: 'flex', gap: 2 }}>
          {btn('AutoFit contents', () => runCommand('autofitContents'))}
          {btn('AutoFit window', () => runCommand('autofitWindow'))}
        </div>
      </div>

      {/* Alignment, sort, header, page breaks */}
      <div className={styles.compactRibbonGroup} role="group" aria-label="Alignment and data" style={{ display: 'flex', flexDirection: 'column', gap: 2, justifyContent: 'center' }}>
        <div style={{ display: 'flex', gap: 2 }}>
          {(['top', 'middle', 'bottom'] as const).map((a) => (
            <button key={a} type="button" className={styles.toolbarBtn} title={`Align ${a}`} aria-label={`Align ${a}`} aria-pressed={snap.valign === a}
              onMouseDown={(e) => e.preventDefault()} onClick={() => update(() => $setVerticalAlign(a))}
              style={snap.valign === a ? { background: 'var(--accent-light)' } : undefined}>
              {a === 'top' ? <AlignVerticalJustifyStart size={14} /> : a === 'middle' ? <AlignVerticalJustifyCenter size={14} /> : <AlignVerticalJustifyEnd size={14} />}
            </button>
          ))}
          {btn('', () => runCommand('sortAsc'), <ArrowDownAZ size={14} />, 'Sort A to Z by this column')}
          {btn('', () => runCommand('sortDesc'), <ArrowUpZA size={14} />, 'Sort Z to A by this column')}
        </div>
        <label style={small}>
          <input type="checkbox" checked={design.repeatHeader} disabled={!design.headerRow} onChange={(e) => setOption('repeatHeader', e.target.checked)} /> Repeat header row on each page
        </label>
        <label style={small}>
          <input
            type="checkbox"
            checked={snap.cantSplit}
            onChange={(e) => update(() => {
              const ctx = $tableContext();
              const row = ctx?.anchor.getParent();
              if ($isTableRowNode(row)) $setRowCantSplit(row, e.target.checked);
            })}
          /> Keep this row on one page
        </label>
      </div>
    </div>
  );
}

function SizeFields({ widthCm, heightCm, onApply }: { widthCm: string; heightCm: string; onApply: (w: number | null, h: number | null) => void }) {
  const [w, setW] = useState(widthCm);
  const [h, setH] = useState(heightCm);
  const commit = () => {
    const wn = Number(w);
    const hn = Number(h);
    onApply(wn > 0 && w !== widthCm ? wn : null, hn > 0 && h !== heightCm ? hn : null);
  };
  const field: React.CSSProperties = { width: 52, fontSize: 11, padding: '1px 3px' };
  return (
    <div style={{ display: 'flex', gap: 6, alignItems: 'center', fontSize: 11 }}>
      <label>W <input aria-label="Column width in centimetres" type="number" step="0.1" min="0.6" value={w} onChange={(e) => setW(e.target.value)} onBlur={commit} onKeyDown={(e) => { if (e.key === 'Enter') commit(); }} style={field} /> cm</label>
      <label>H <input aria-label="Row height in centimetres" type="number" step="0.1" min="0.5" value={h} onChange={(e) => setH(e.target.value)} onBlur={commit} onKeyDown={(e) => { if (e.key === 'Enter') commit(); }} style={field} /> cm</label>
    </div>
  );
}
