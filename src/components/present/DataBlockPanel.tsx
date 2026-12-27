/** Inserting and editing slide tables and charts. The data is typed, pasted or imported by the user; nothing is made up. */
import { useState } from 'react';
import {
  CHART_KINDS, NUMBER_FORMATS, PALETTE, chartFromGrid, drawDataBlock, gridFromChart, makeDataBlock, newChart, newTable, parseDelimited,
  type ChartData, type ChartKind, type DataBlock, type TableData,
} from '../../lib/design/dataBlock';
import type { GroupNode } from '../../lib/design/model';

type Block = GroupNode & { data: TableData | ChartData };

interface InsertProps { accent: string; font: string; size: { w: number; h: number }; add: (g: GroupNode) => void }
/** The “Tables and charts” part of the Insert panel. */
export function DataInsert({ accent, font, size, add }: InsertProps) {
  const box = (wf: number, hf: number) => ({ x: size.w * (1 - wf) / 2, y: size.h * (1 - hf) / 2 + size.h * 0.06, w: size.w * wf, h: size.h * hf });
  const palette = [accent, ...PALETTE.filter((c) => c.toUpperCase() !== accent.toUpperCase())];
  return (
    <div className="kw-ds-panel-body kw-kp-data-insert">
      <h3>Tables and charts</h3>
      <div className="kw-kp-data-grid">
        <button type="button" onClick={() => add(makeDataBlock(newTable(4, 3, accent, font), box(0.7, 0.42)))} aria-label="Insert a table">▦ Table</button>
        {CHART_KINDS.map((k) => (
          <button key={k.id} type="button" onClick={() => add(makeDataBlock({ ...newChart(k.id, font, palette) }, box(0.66, 0.6)))} aria-label={`Insert a ${k.label.toLowerCase()} chart`}>{k.label}</button>
        ))}
      </div>
      <p className="kw-ds-hint">New tables and charts hold placeholder values. Type your own figures, paste them from a spreadsheet or import a CSV or Excel file.</p>
    </div>
  );
}

/** Reads a CSV, TSV or Excel file into rows of text (the first sheet of a workbook). */
async function readGrid(f: File): Promise<string[][]> {
  if (/\.(xlsx|xlsm|xls|ods)$/i.test(f.name)) {
    const { parseWorkbook } = await import('../../lib/workbookFile');
    const sheets = await parseWorkbook(await f.arrayBuffer(), f.name);
    const rows = sheets[0]?.rows ?? [];
    const used = rows.filter((r) => r.some((c) => c.trim()));
    const width = Math.max(0, ...used.map((r) => r.reduce((m, c, i) => (c.trim() ? i + 1 : m), 0)));
    return used.slice(0, 60).map((r) => r.slice(0, Math.min(20, width)));
  }
  if (f.size > 5 * 1024 * 1024) throw new Error('Choose a file smaller than 5 MB.');
  return parseDelimited(await f.text());
}

interface EditProps { g: Block; update: (g: GroupNode) => void; status: (s: string) => void }
export function DataBlockEditor({ g, update, status }: EditProps) {
  const set = (data: DataBlock) => update(drawDataBlock({ ...g, data }));
  const [paste, setPaste] = useState('');
  const importGrid = (grid: string[][], from: string) => {
    if (!grid.length || !grid[0].length) { status(`No rows were found in ${from}.`); return; }
    if (g.data.kind === 'table') {
      const cols = grid[0].length;
      set({ ...g.data, rows: grid, cols: Array.from({ length: cols }, () => 1 / cols), align: undefined });
      status(`Put ${grid.length} row${grid.length === 1 ? '' : 's'} from ${from} into the table.`);
    } else {
      const { data, skipped } = chartFromGrid(grid, g.data);
      set(data);
      status(`Put ${data.categories.length} categor${data.categories.length === 1 ? 'y' : 'ies'} and ${data.series.length} series from ${from} into the chart.${skipped ? ` ${skipped} cell${skipped === 1 ? ' was' : 's were'} not a number and became 0.` : ''}`);
    }
  };
  const tools = (
    <details className="kw-kp-data-import">
      <summary>Paste or import data</summary>
      <textarea aria-label="Paste rows from a spreadsheet or CSV" rows={4} value={paste} onChange={(e) => setPaste(e.target.value)}
        placeholder={g.data.kind === 'chart' ? 'First row: series names. First column: categories.' : 'Rows from a spreadsheet, or comma-separated values'} />
      <div className="kw-kp-row">
        <button type="button" disabled={!paste.trim()} onClick={() => { importGrid(parseDelimited(paste), 'the pasted text'); setPaste(''); }}>Use pasted data</button>
        <label className="kw-ds-filebtn">Import file…<input type="file" accept=".csv,.tsv,.txt,.xlsx,.xls,.ods" aria-label="Import a CSV or spreadsheet file"
          onChange={async (e) => { const f = e.target.files?.[0]; e.target.value = ''; if (!f) return; try { importGrid(await readGrid(f), `“${f.name}”`); } catch (err) { status(err instanceof Error ? err.message : 'That file could not be read.'); } }} /></label>
      </div>
    </details>
  );
  return (
    <div className="kw-ds-props kw-kp-props kw-kp-data">
      <h3>{g.data.kind === 'table' ? 'Table' : 'Chart'}</h3>
      {g.data.kind === 'table' ? <TableEditor d={g.data} set={set} /> : <ChartEditor d={g.data} set={set} />}
      {tools}
      <p className="kw-ds-hint">Drag the corners on the slide to resize; it redraws to fit. PowerPoint files keep it as an editable {g.data.kind === 'table' ? 'table' : 'chart with its data'}.</p>
    </div>
  );
}

function TableEditor({ d, set }: { d: TableData; set: (d: TableData) => void }) {
  const cols = d.rows[0]?.length ?? 0;
  const cell = (r: number, c: number, v: string) => set({ ...d, rows: d.rows.map((row, i) => (i === r ? row.map((x, j) => (j === c ? v.slice(0, 2000) : x)) : row)) });
  const addRow = (at: number) => d.rows.length < 60 && set({ ...d, rows: [...d.rows.slice(0, at), Array(cols).fill(''), ...d.rows.slice(at)] });
  const delRow = (at: number) => d.rows.length > 1 && set({ ...d, rows: d.rows.filter((_, i) => i !== at) });
  const addCol = () => cols < 20 && set({ ...d, rows: d.rows.map((r) => [...r, '']), cols: [...d.cols.map((w) => (w * cols) / (cols + 1)), 1 / (cols + 1)], align: d.align ? [...d.align, 'left'] : undefined });
  const delCol = (at: number) => {
    if (cols <= 1) return;
    const rest = d.cols.filter((_, i) => i !== at), sum = rest.reduce((a, b) => a + b, 0);
    set({ ...d, rows: d.rows.map((r) => r.filter((_, i) => i !== at)), cols: rest.map((w) => w / sum), align: d.align?.filter((_, i) => i !== at) });
  };
  const widen = (at: number, by: number) => {
    const next = d.cols.map((w, i) => (i === at ? Math.max(0.05, w + by) : w));
    const sum = next.reduce((a, b) => a + b, 0);
    set({ ...d, cols: next.map((w) => w / sum) });
  };
  const align = (at: number, a: 'left' | 'center' | 'right') => set({ ...d, align: Array.from({ length: cols }, (_, i) => (i === at ? a : d.align?.[i] ?? 'left')) });
  return (
    <>
      <div className="kw-kp-row kw-kp-checks">
        <label><input type="checkbox" checked={d.header} onChange={(e) => set({ ...d, header: e.target.checked })} /> Header row</label>
        <label><input type="checkbox" checked={d.banded} onChange={(e) => set({ ...d, banded: e.target.checked })} /> Banded rows</label>
        <label>Colour <input type="color" value={d.accent} onChange={(e) => set({ ...d, accent: e.target.value.toUpperCase() })} aria-label="Table colour" /></label>
        <label>Text size <input type="number" min={6} max={48} value={d.fontSize} onChange={(e) => set({ ...d, fontSize: Math.max(6, Math.min(48, Number(e.target.value) || 14)) })} /></label>
      </div>
      <div className="kw-kp-sheet" role="grid" aria-label="Table cells">
        <div role="row" className="kw-kp-sheet-tools">
          <span className="kw-kp-rowtools" />
          {Array.from({ length: cols }, (_, c) => (
            <span key={c} role="columnheader" className="kw-kp-coltools">
              <button type="button" title="Narrower" aria-label={`Make column ${c + 1} narrower`} onClick={() => widen(c, -0.04)}>‹</button>
              <select aria-label={`Align column ${c + 1}`} value={d.align?.[c] ?? 'auto'} onChange={(e) => align(c, e.target.value as 'left')}>
                <option value="auto" disabled>Align</option><option value="left">Left</option><option value="center">Centre</option><option value="right">Right</option>
              </select>
              <button type="button" title="Wider" aria-label={`Make column ${c + 1} wider`} onClick={() => widen(c, 0.04)}>›</button>
              <button type="button" title="Delete column" aria-label={`Delete column ${c + 1}`} onClick={() => delCol(c)} disabled={cols <= 1}>×</button>
            </span>
          ))}
        </div>
        {d.rows.map((row, r) => (
          <div role="row" key={r}>
            <span className="kw-kp-rowtools">
              <button type="button" title="Delete row" aria-label={`Delete row ${r + 1}`} onClick={() => delRow(r)} disabled={d.rows.length <= 1}>×</button>
            </span>
            {row.map((v, c) => <input key={c} role="gridcell" aria-label={`Row ${r + 1}, column ${c + 1}`} value={v} onChange={(e) => cell(r, c, e.target.value)}
              onPaste={(e) => {
                const t = e.clipboardData.getData('text');
                if (!t.includes('\t') && !t.includes('\n')) return;
                e.preventDefault();
                const grid = parseDelimited(t);
                const rows = d.rows.map((x) => [...x]);
                grid.forEach((gr, i) => gr.forEach((gv, j) => { if (rows[r + i] && c + j < cols) rows[r + i][c + j] = gv; }));
                set({ ...d, rows });
              }} />)}
          </div>
        ))}
      </div>
      <div className="kw-kp-row">
        <button type="button" onClick={() => addRow(d.rows.length)} disabled={d.rows.length >= 60}>+ Row</button>
        <button type="button" onClick={addCol} disabled={cols >= 20}>+ Column</button>
      </div>
    </>
  );
}

function ChartEditor({ d, set }: { d: ChartData; set: (d: ChartData) => void }) {
  const pie = d.chart === 'pie' || d.chart === 'doughnut';
  const grid = gridFromChart(d);
  const setValue = (ci: number, si: number, v: string) => {
    const n = Number(v.replace(/[£$€,\s%]/g, ''));
    set({ ...d, series: d.series.map((s, i) => (i === si ? { ...s, values: s.values.map((x, j) => (j === ci ? (Number.isFinite(n) ? n : x) : x)) } : s)) });
  };
  const addCategory = () => d.categories.length < 200 && set({ ...d, categories: [...d.categories, `Item ${d.categories.length + 1}`], series: d.series.map((s) => ({ ...s, values: [...s.values, 0] })) });
  const delCategory = (i: number) => d.categories.length > 1 && set({ ...d, categories: d.categories.filter((_, j) => j !== i), series: d.series.map((s) => ({ ...s, values: s.values.filter((_, j) => j !== i) })) });
  const addSeries = () => d.series.length < 12 && set({ ...d, series: [...d.series, { name: `Series ${d.series.length + 1}`, colour: PALETTE[d.series.length % PALETTE.length], values: d.categories.map(() => 0) }] });
  const delSeries = (i: number) => d.series.length > 1 && set({ ...d, series: d.series.filter((_, j) => j !== i) });
  return (
    <>
      <label className="kw-kp-field">Chart type
        <select value={d.chart} onChange={(e) => set({ ...d, chart: e.target.value as ChartKind })}>{CHART_KINDS.map((k) => <option key={k.id} value={k.id}>{k.label}</option>)}</select>
      </label>
      <label className="kw-kp-field">Title<input value={d.title} placeholder="No title" onChange={(e) => set({ ...d, title: e.target.value.slice(0, 300) })} /></label>
      <div className="kw-kp-row kw-kp-checks">
        <label><input type="checkbox" checked={d.legend} onChange={(e) => set({ ...d, legend: e.target.checked })} /> Legend</label>
        <label><input type="checkbox" checked={d.dataLabels} onChange={(e) => set({ ...d, dataLabels: e.target.checked })} /> Data labels</label>
        {!pie && <label><input type="checkbox" checked={d.gridlines} onChange={(e) => set({ ...d, gridlines: e.target.checked })} /> Gridlines</label>}
        <label>Numbers <select value={d.format} onChange={(e) => set({ ...d, format: e.target.value as ChartData['format'] })}>{NUMBER_FORMATS.map((f) => <option key={f.id} value={f.id}>{f.label}</option>)}</select></label>
      </div>
      {pie && d.series.length > 1 && <p className="kw-ds-hint">A {d.chart} chart shows the first series only.</p>}
      <div className="kw-kp-sheet" role="grid" aria-label="Chart data">
        <div role="row">
          <span className="kw-kp-rowtools" />
          <span className="kw-kp-corner">Category</span>
          {d.series.map((s, si) => (
            <span key={si} className="kw-kp-series" role="columnheader">
              <input aria-label={`Series ${si + 1} name`} value={s.name} onChange={(e) => set({ ...d, series: d.series.map((x, i) => (i === si ? { ...x, name: e.target.value.slice(0, 200) } : x)) })} />
              {!pie && <input type="color" aria-label={`Series ${si + 1} colour`} value={s.colour} onChange={(e) => set({ ...d, series: d.series.map((x, i) => (i === si ? { ...x, colour: e.target.value.toUpperCase() } : x)) })} />}
              <button type="button" aria-label={`Delete series ${si + 1}`} onClick={() => delSeries(si)} disabled={d.series.length <= 1}>×</button>
            </span>
          ))}
        </div>
        {d.categories.map((cat, ci) => (
          <div role="row" key={ci}>
            <span className="kw-kp-rowtools"><button type="button" aria-label={`Delete ${cat || `row ${ci + 1}`}`} onClick={() => delCategory(ci)} disabled={d.categories.length <= 1}>×</button></span>
            <input role="gridcell" aria-label={`Category ${ci + 1}`} value={cat} onChange={(e) => set({ ...d, categories: d.categories.map((x, i) => (i === ci ? e.target.value.slice(0, 200) : x)) })} />
            {d.series.map((s, si) => <input key={`${si}:${s.values[ci]}`} role="gridcell" inputMode="decimal" aria-label={`${s.name}, ${cat}`} defaultValue={grid[ci + 1][si + 1]}
              onBlur={(e) => setValue(ci, si, e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') (e.target as HTMLInputElement).blur(); }} />)}
          </div>
        ))}
      </div>
      <div className="kw-kp-row">
        <button type="button" onClick={addCategory}>+ Category</button>
        {!pie && <button type="button" onClick={addSeries} disabled={d.series.length >= 12}>+ Series</button>}
      </div>
    </>
  );
}
