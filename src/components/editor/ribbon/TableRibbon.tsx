/**
 * The Table Design and Table Layout tabs (shown while the cursor is in a table): design (styles,
 * style options, shading, borders) and layout (rows and columns, merge,
 * size, alignment, sort, header repeat).
 */
import { useEffect, useState } from 'react';
import { useLexicalComposerContext } from '@lexical/react/LexicalComposerContext';
import { $isTableRowNode } from '@lexical/table';
import { $getTableIndent, $setTableIndent } from '../table/tableIndent';
import {
  AlignVerticalJustifyCenter, AlignVerticalJustifyEnd, AlignVerticalJustifyStart, ArrowDownAZ, ArrowUpZA,
  Columns3, Combine, Rows3, SplitSquareHorizontal, Trash2, PaintBucket, Grid3x3,
  SplitSquareVertical, Pilcrow, AlignHorizontalJustifyStart, AlignHorizontalJustifyCenter, AlignHorizontalJustifyEnd,
} from 'lucide-react';
import styles from '../../layout/MainLayout.module.css';
import { Dropdown } from './RibbonDropdown';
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
  /** Where the table sits across the page: '' (left), 'center' or 'right'. */
  tableAlign: string;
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

/** Word's two table tabs: Table Design (options, styles, shading, borders) and Table Layout (rows, columns, merge, size, alignment, data). */
export function TableRibbon({ trackChanges = false, part = 'design' }: { trackChanges?: boolean; part?: 'design' | 'layout' }) {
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
        tableAlign: ctx.table.getFormatType() === 'center' || ctx.table.getFormatType() === 'right' ? ctx.table.getFormatType() : '',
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
      {part === 'design' && (
        <>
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

      {/* Shading and borders, laid out as in Word */}
      <div className={styles.compactRibbonGroup} role="group" aria-label="Shading" style={{ alignItems: 'center' }}>
        <Dropdown label="Shading" icon={<PaintBucket size={24} />} title="Fill the selected cells with a colour">
          {(close) => (
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(8, 20px)', gap: 4, padding: 4 }} aria-label="Shading colours">
              {SHADES.map((c) => (
                <button key={c} type="button" title={`Shading ${c}`} aria-label={`Shading ${c}`} onMouseDown={(e) => e.preventDefault()}
                  onClick={() => { update(() => $setShading(c)); close(); }}
                  style={{ width: 20, height: 20, padding: 0, background: c, border: '1px solid #999', borderRadius: 2, cursor: 'pointer' }} />
              ))}
              <button type="button" onMouseDown={(e) => e.preventDefault()} onClick={() => { update(() => $setShading(null)); close(); }}
                style={{ gridColumn: '1 / -1', padding: '4px 6px', border: '1px solid var(--border-color)', borderRadius: 4, background: 'transparent', color: 'inherit', cursor: 'pointer', fontSize: 12 }}>
                No Colour
              </button>
            </div>
          )}
        </Dropdown>
      </div>
      <div className={styles.compactRibbonGroup} role="group" aria-label="Borders" style={{ alignItems: 'center', gap: 8 }}>
        <div className={styles.ribbonColumn} style={{ gap: 4 }}>
          <select aria-label="Line style" title="Line style" value={border.style} onChange={(e) => setBorder({ ...border, style: e.target.value as BorderStyle })}
            style={{ width: 130, fontSize: 12 }}>
            {([['solid', '────── Solid'], ['dashed', '– – – – Dashed'], ['dotted', '·········· Dotted'], ['double', '══════ Double']] as const).map(([v, l]) => <option key={v} value={v}>{l}</option>)}
          </select>
          <select aria-label="Line weight" title="Line weight" value={border.width} onChange={(e) => setBorder({ ...border, width: Number(e.target.value) })}
            style={{ width: 130, fontSize: 12 }}>
            {([[1, '¾ pt'], [2, '1½ pt'], [3, '2¼ pt'], [4, '3 pt'], [6, '4½ pt']] as const).map(([w, l]) => <option key={w} value={w}>{l}</option>)}
          </select>
        </div>
        <label className={styles.largeToolBtn} title="Pen colour for borders" style={{ cursor: 'pointer' }}>
          <input aria-label="Pen colour" type="color" value={border.color} onChange={(e) => setBorder({ ...border, color: e.target.value })}
            style={{ width: 26, height: 22, padding: 0, border: '1px solid var(--border-color)', background: 'transparent', cursor: 'pointer' }} />
          <span>Pen Colour</span>
        </label>
        <Dropdown label="Borders" icon={<Grid3x3 size={24} />} title="Apply the line style, weight and pen colour to the selected cells">
          {(close) => (
            <div role="menu" aria-label="Borders">
              {([['all', 'All Borders'], ['outside', 'Outside Borders'], ['inside', 'Inside Borders'], ['top', 'Top Border'], ['bottom', 'Bottom Border'], ['left', 'Left Border'], ['right', 'Right Border'], ['none', 'No Border (use the table style)']] as const).map(([v, l]) => (
                <button key={v} type="button" role="menuitem" onMouseDown={(e) => e.preventDefault()} onClick={() => { applyBorder(v as BorderPreset); close(); }}
                  style={{ display: 'block', width: '100%', textAlign: 'left', padding: '6px 8px', border: 'none', borderRadius: 4, background: 'transparent', color: 'inherit', cursor: 'pointer', fontSize: 13 }}>
                  {l}
                </button>
              ))}
            </div>
          )}
        </Dropdown>
      </div>

        </>
      )}
      {part === 'layout' && (
        <>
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
        {btn('Split table', () => runCommand('splitTable'), <SplitSquareVertical size={13} />, 'Split the table above this row (Ctrl+Shift+Enter)')}
        {btn('Convert to text', () => runCommand('toText'), <Pilcrow size={13} />, 'Convert the table to text, cells separated by tabs')}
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

      {/* Where the table sits across the page, as in Word's Table Properties. */}
      <div className={styles.compactRibbonGroup} role="group" aria-label="Table position" style={{ display: 'flex', flexDirection: 'column', gap: 2, justifyContent: 'center' }}>
        <span style={small}>Table position</span>
        <div style={{ display: 'flex', gap: 2 }}>
          {([['', 'Table on the left', AlignHorizontalJustifyStart], ['center', 'Table in the centre', AlignHorizontalJustifyCenter], ['right', 'Table on the right', AlignHorizontalJustifyEnd]] as const).map(([value, label, Icon]) => (
            <button key={value || 'left'} type="button" className={styles.toolbarBtn} title={label} aria-label={label} aria-pressed={snap.tableAlign === value}
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => update(() => { const ctx = $tableContext(); if (!ctx) return; if (ctx.table.getFormatType() !== value) ctx.table.setFormat(value); if ($getTableIndent(ctx.table)) $setTableIndent(ctx.table, 0); })}
              style={snap.tableAlign === value ? { background: 'var(--accent-light)' } : undefined}>
              <Icon size={14} />
            </button>
          ))}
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
        </>
      )}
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
