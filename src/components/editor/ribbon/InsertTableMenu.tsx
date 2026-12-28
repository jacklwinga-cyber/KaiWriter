/** Insert ▸ Table: a hover grid (up to 10 × 8), Insert Table…, Draw Table and Convert Text to Table. */
import { useEffect, useRef, useState } from 'react';
import { useDialogFocus } from '../useDialogFocus';
import { useLexicalComposerContext } from '@lexical/react/LexicalComposerContext';
import { $insertNodeToNearestRoot } from '@lexical/utils';
import { Table as TableIcon } from 'lucide-react';
import styles from '../../layout/MainLayout.module.css';
import { $convertTextToTable, $createDesignedTable } from '../table/tableActions';
import { showEditorNotice } from '../editorNotice';
import { DrawTableOverlay } from '../table/DrawTableOverlay';

const GRID_COLS = 10;
const GRID_ROWS = 8;

export function InsertTableMenu() {
  const [editor] = useLexicalComposerContext();
  const [open, setOpen] = useState(false);
  const [hover, setHover] = useState<{ r: number; c: number }>({ r: 0, c: 0 });
  const [dialog, setDialog] = useState(false);
  const [drawing, setDrawing] = useState(false);
  useEffect(() => {
    if (!open) return;
    const key = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpen(false); };
    document.addEventListener('keydown', key);
    return () => document.removeEventListener('keydown', key);
  }, [open]);

  const insert = (rows: number, cols: number, headerRow = true) => {
    editor.update(() => {
      const table = $createDesignedTable(rows, cols, headerRow);
      $insertNodeToNearestRoot(table);
      table.selectStart();
    });
    setOpen(false);
    editor.focus();
  };

  const convert = () => {
    let ok = false;
    editor.update(() => { ok = $convertTextToTable(); });
    setOpen(false);
    if (!ok) showEditorNotice('Select the lines to convert first. Separate cells with tabs or commas; each line becomes a row.');
  };

  return (
    <div style={{ position: 'relative' }}>
      <button
        type="button"
        className={styles.largeToolBtn}
        onClick={() => setOpen(!open)}
        aria-haspopup="menu"
        aria-expanded={open}
        title="Insert a table"
        data-kw-target="editor.insert.table"
      >
        <TableIcon size={24} style={{ color: 'var(--brand-primary)' }} />
        <span>Table</span>
      </button>
      {open && (
        <>
          <div style={{ position: 'fixed', inset: 0, zIndex: 199 }} onClick={() => setOpen(false)} />
          <div
            role="menu"
            aria-label="Insert table"
            data-kw-target="editor.insert.tableGrid"
            style={{
              position: 'absolute', top: '100%', left: 0, zIndex: 200, marginTop: 4, padding: 8,
              background: 'var(--bg-surface)', color: 'var(--text-primary)', border: '1px solid var(--border-color)',
              borderRadius: 8, boxShadow: '0 8px 24px rgba(0,0,0,0.2)', fontSize: 12,
            }}
          >
            <div style={{ marginBottom: 6 }} aria-live="polite">{hover.r && hover.c ? `${hover.c} × ${hover.r} table` : 'Insert table'}</div>
            <div
              style={{ display: 'grid', gridTemplateColumns: `repeat(${GRID_COLS}, 16px)`, gap: 2 }}
              onMouseLeave={() => setHover({ r: 0, c: 0 })}
            >
              {Array.from({ length: GRID_ROWS * GRID_COLS }, (_, i) => {
                const r = Math.floor(i / GRID_COLS) + 1;
                const c = (i % GRID_COLS) + 1;
                const on = r <= hover.r && c <= hover.c;
                return (
                  <button
                    key={i}
                    type="button"
                    aria-label={`${c} by ${r} table`}
                    onMouseEnter={() => setHover({ r, c })}
                    onFocus={() => setHover({ r, c })}
                    onClick={() => insert(r, c)}
                    style={{
                      width: 16, height: 16, padding: 0, cursor: 'pointer', borderRadius: 2,
                      border: `1px solid ${on ? 'var(--brand-primary)' : 'var(--border-color)'}`,
                      background: on ? 'var(--accent-light)' : 'var(--bg-primary)',
                    }}
                  />
                );
              })}
            </div>
            <div style={{ height: 1, background: 'var(--border-color)', margin: '8px 0' }} />
            <button type="button" role="menuitem" onClick={() => { setOpen(false); setDialog(true); }} style={menuItem}>Insert Table…</button>
            <button type="button" role="menuitem" onClick={() => { setOpen(false); setDrawing(true); }} style={menuItem} title="Drag a rectangle on the page to make a table that size">Draw Table</button>
            <button type="button" role="menuitem" onMouseDown={(e) => e.preventDefault()} onClick={convert} style={menuItem}>Convert Text to Table</button>
          </div>
        </>
      )}
      {dialog && <InsertTableDialog onClose={() => setDialog(false)} onInsert={insert} />}
      {drawing && <DrawTableOverlay onDone={() => setDrawing(false)} />}
    </div>
  );
}

const menuItem: React.CSSProperties = {
  display: 'block', width: '100%', textAlign: 'left', padding: '6px 8px', border: 'none', borderRadius: 4,
  background: 'transparent', color: 'inherit', cursor: 'pointer', fontSize: 12,
};

function InsertTableDialog({ onClose, onInsert }: { onClose: () => void; onInsert: (rows: number, cols: number, header: boolean) => void }) {
  const [rows, setRows] = useState('3');
  const [cols, setCols] = useState('3');
  const formRef = useRef<HTMLFormElement>(null);
  useDialogFocus(formRef, onClose);
  const [header, setHeader] = useState(true);
  const r = Math.round(Number(rows));
  const c = Math.round(Number(cols));
  const valid = r >= 1 && r <= 200 && c >= 1 && c <= 30;
  const field: React.CSSProperties = { width: 70, padding: '6px 8px', borderRadius: 6, border: '1px solid var(--border-color)', background: 'var(--bg-primary)', color: 'var(--text-primary)' };
  return (
    <div style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.45)', zIndex: 1000, display: 'flex', alignItems: 'center', justifyContent: 'center' }} onClick={onClose}>
      <form
        ref={formRef}
        role="dialog"
        aria-modal="true"
        aria-label="Insert table"
        onClick={(e) => e.stopPropagation()}
        onSubmit={(e) => { e.preventDefault(); if (valid) { onInsert(r, c, header); onClose(); } }}
        style={{ background: 'var(--bg-surface)', color: 'var(--text-primary)', borderRadius: 10, padding: 20, width: 'min(320px, calc(100vw - 32px))', boxShadow: '0 10px 40px rgba(0,0,0,0.3)', fontSize: 13 }}
      >
        <h2 style={{ margin: '0 0 12px', fontSize: 16 }}>Insert table</h2>
        <div style={{ display: 'flex', gap: 12 }}>
          <label>Columns<br /><input aria-label="Number of columns" type="number" min={1} max={30} value={cols} onChange={(e) => setCols(e.target.value)} style={field} autoFocus /></label>
          <label>Rows<br /><input aria-label="Number of rows" type="number" min={1} max={200} value={rows} onChange={(e) => setRows(e.target.value)} style={field} /></label>
        </div>
        <label style={{ display: 'flex', gap: 6, alignItems: 'center', marginTop: 10 }}>
          <input type="checkbox" checked={header} onChange={(e) => setHeader(e.target.checked)} /> Header row
        </label>
        {!valid && <p role="alert" style={{ color: 'var(--accent-error, #dc2626)', margin: '8px 0 0' }}>Use 1–30 columns and 1–200 rows.</p>}
        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8, marginTop: 16 }}>
          <button type="button" onClick={onClose} style={{ ...field, width: 'auto', cursor: 'pointer' }}>Cancel</button>
          <button type="submit" disabled={!valid} style={{ ...field, width: 'auto', cursor: 'pointer', background: 'var(--brand-primary)', color: '#fff', border: 'none' }}>Insert</button>
        </div>
      </form>
    </div>
  );
}
