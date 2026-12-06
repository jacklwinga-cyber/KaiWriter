/** Format Shape (fill, outline, text) and Edit Chart (type, title, data), with a live preview. */
import { useState } from 'react';
import { Shell } from '../dialogShell';
import { button, field, primary } from '../dialogStyles';
import {
  CHART_KINDS, SHAPE_KINDS, drawingDataUrl, normalizeDrawing,
  type ChartDrawing, type Drawing, type ShapeDrawing, type TextAlign,
} from '../../../lib/drawings';

const row: React.CSSProperties = { display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' };
const cell: React.CSSProperties = { ...field, width: 78, padding: '3px 5px', fontSize: 12 };

function ColorField({ label, value, onChange, allowNone }: { label: string; value: string | null; onChange: (v: string | null) => void; allowNone?: boolean }) {
  return (
    <label style={row}>
      <span style={{ width: 70 }}>{label}</span>
      <input type="color" aria-label={label} value={value ?? '#ffffff'} disabled={value === null} onChange={(e) => onChange(e.target.value.toUpperCase())} />
      {allowNone && (
        <label style={{ display: 'flex', gap: 4, alignItems: 'center' }}>
          <input type="checkbox" checked={value === null} onChange={(e) => onChange(e.target.checked ? null : '#4472C4')} /> None
        </label>
      )}
    </label>
  );
}

function ShapeFields({ d, set }: { d: ShapeDrawing; set: (p: Partial<ShapeDrawing>) => void }) {
  const lineLike = d.shape === 'line' || d.shape === 'arrow';
  return (
    <>
      <label style={row}>
        <span style={{ width: 70 }}>Shape</span>
        <select style={field} value={d.shape} onChange={(e) => set({ shape: e.target.value as ShapeDrawing['shape'] })}>
          {SHAPE_KINDS.map((k) => <option key={k.shape} value={k.shape}>{k.label}</option>)}
        </select>
      </label>
      {!lineLike && <ColorField label="Fill" value={d.fill} allowNone onChange={(fill) => set({ fill })} />}
      <ColorField label={lineLike ? 'Colour' : 'Outline'} value={d.stroke} allowNone={!lineLike} onChange={(stroke) => set({ stroke })} />
      <label style={row}>
        <span style={{ width: 70 }}>Weight</span>
        <input type="number" style={{ ...field, width: 70 }} min={0} max={20} step={0.25} value={d.strokeWidth} onChange={(e) => set({ strokeWidth: Number(e.target.value) })} /> px
      </label>
      {!lineLike && (
        <>
          <label style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
            Text
            <textarea style={{ ...field, minHeight: 64, resize: 'vertical' }} value={d.text} onChange={(e) => set({ text: e.target.value })} autoFocus={d.shape === 'textbox'} />
          </label>
          <div style={row}>
            <input type="color" aria-label="Text colour" title="Text colour" value={d.textColor} onChange={(e) => set({ textColor: e.target.value.toUpperCase() })} />
            <input type="number" aria-label="Font size" title="Font size (px)" style={{ ...field, width: 60 }} min={6} max={72} value={d.fontSize} onChange={(e) => set({ fontSize: Number(e.target.value) })} />
            <label style={{ display: 'flex', gap: 4, alignItems: 'center' }}><input type="checkbox" checked={d.bold} onChange={(e) => set({ bold: e.target.checked })} /> Bold</label>
            <select style={field} aria-label="Text alignment" value={d.align} onChange={(e) => set({ align: e.target.value as TextAlign })}>
              <option value="left">Left</option><option value="center">Centre</option><option value="right">Right</option>
            </select>
          </div>
        </>
      )}
    </>
  );
}

function ChartFields({ d, set }: { d: ChartDrawing; set: (p: Partial<ChartDrawing>) => void }) {
  const setValue = (s: number, i: number, v: string) => set({ series: d.series.map((x, k) => (k === s ? { ...x, values: x.values.map((y, j) => (j === i ? Number(v) || 0 : y)) } : x)) });
  return (
    <>
      <div style={row}>
        <select style={field} aria-label="Chart type" value={d.chart} onChange={(e) => set({ chart: e.target.value as ChartDrawing['chart'] })}>
          {CHART_KINDS.map((k) => <option key={k.chart} value={k.chart}>{k.label}</option>)}
        </select>
        <input style={{ ...field, flex: 1 }} aria-label="Chart title" placeholder="Chart title" value={d.title} onChange={(e) => set({ title: e.target.value })} />
      </div>
      {d.chart === 'pie' && <div style={{ fontSize: 12, opacity: 0.75 }}>A pie chart shows the first series.</div>}
      <div style={{ overflow: 'auto', maxHeight: 220, border: '1px solid var(--border-color)', borderRadius: 6, padding: 4 }}>
        <table style={{ borderCollapse: 'collapse' }}>
          <thead>
            <tr>
              <th />
              {d.series.map((s, k) => (
                <th key={k}>
                  <input style={{ ...cell, fontWeight: 600 }} aria-label={`Series ${k + 1} name`} value={s.name}
                    onChange={(e) => set({ series: d.series.map((x, j) => (j === k ? { ...x, name: e.target.value } : x)) })} />
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {d.categories.map((c, i) => (
              <tr key={i}>
                <td><input style={cell} aria-label={`Category ${i + 1}`} value={c} onChange={(e) => set({ categories: d.categories.map((x, j) => (j === i ? e.target.value : x)) })} /></td>
                {d.series.map((s, k) => (
                  <td key={k}><input style={cell} type="number" aria-label={`${s.name}, ${c}`} value={s.values[i]} onChange={(e) => setValue(k, i, e.target.value)} /></td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div style={row}>
        <button type="button" style={button} disabled={d.categories.length >= 24}
          onClick={() => set({ categories: [...d.categories, `Category ${d.categories.length + 1}`], series: d.series.map((s) => ({ ...s, values: [...s.values, 0] })) })}>+ Row</button>
        <button type="button" style={button} disabled={d.categories.length <= 1}
          onClick={() => set({ categories: d.categories.slice(0, -1), series: d.series.map((s) => ({ ...s, values: s.values.slice(0, -1) })) })}>− Row</button>
        <button type="button" style={button} disabled={d.series.length >= 6}
          onClick={() => set({ series: [...d.series, { name: `Series ${d.series.length + 1}`, values: d.categories.map(() => 0) }] })}>+ Series</button>
        <button type="button" style={button} disabled={d.series.length <= 1} onClick={() => set({ series: d.series.slice(0, -1) })}>− Series</button>
      </div>
    </>
  );
}

export function DrawingDialog({ initial, onApply, onClose }: { initial: Drawing; onApply: (d: Drawing) => void; onClose: () => void }) {
  const [draft, setDraft] = useState<Drawing>(initial);
  const checked = normalizeDrawing(draft) ?? initial;
  const preview = checked.kind === 'chart' ? drawingDataUrl(checked, 320, 200) : drawingDataUrl(checked, 220, checked.shape === 'line' || checked.shape === 'arrow' ? 30 : 120);
  return (
    <Shell title={draft.kind === 'chart' ? 'Edit Chart' : draft.shape === 'textbox' ? 'Format Text Box' : 'Format Shape'} onClose={onClose} width={draft.kind === 'chart' ? 560 : 400}>
      <div style={{ display: 'flex', justifyContent: 'center', background: 'var(--bg-primary)', borderRadius: 6, padding: 8 }}>
        <img src={preview} alt="Preview" style={{ maxWidth: '100%', height: draft.kind === 'chart' ? 200 : draft.shape === 'line' || draft.shape === 'arrow' ? 30 : 120 }} />
      </div>
      {draft.kind === 'shape'
        ? <ShapeFields d={draft} set={(p) => setDraft({ ...draft, ...p })} />
        : <ChartFields d={draft} set={(p) => setDraft({ ...draft, ...p })} />}
      <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end' }}>
        <button type="button" style={button} onClick={onClose}>Cancel</button>
        <button type="button" style={primary} onClick={() => onApply(checked)}>OK</button>
      </div>
    </Shell>
  );
}
