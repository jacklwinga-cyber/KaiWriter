import { useState } from 'react';
import { CanvasRewrite } from './CanvasRewrite';
import { NodeOps } from './PathOpsPanel';
import {
  ARTBOARD_PRESETS, UNIT_PT, findNode, moveToIndex, newArtboard, nextArtboardX, shapeToPathPoints, updateArtboard, updateNode, rotateNode, centre,
  type Artboard, type DesignNode, type ShapeNode, type TextNode, type Unit, makePath,
} from '../../lib/design/model';
import { BRAND_FONTS, BUNDLED_FONTS } from '../../lib/brand/brandProfile';
import { fitText } from './fitText';
import type { EditorApi } from './editorTypes';
import { newId } from '../../lib/brand/brandProfile';

/** Families that go into PDFs as the real font (bundled, or a bundled metric-compatible stand-in). */
const PDF_SAFE = /^(inter|arimo|tinos|cousine|carlito|caladea|arial|helvetica|helvetica neue|times new roman|times|courier new|courier|calibri|cambria)$/i;

const toUnit = (pt: number, u: Unit) => Math.round((pt / UNIT_PT[u]) * 100) / 100;
const fromUnit = (v: number, u: Unit) => v * UNIT_PT[u];

function Num({ label, value, onChange, step = 1, min, max, suffix }: { label: string; value: number; onChange: (v: number) => void; step?: number; min?: number; max?: number; suffix?: string }) {
  const [draft, setDraft] = useState<string | null>(null);
  return (
    <label className="kw-ds-num">
      <span>{label}</span>
      <input type="number" step={step} min={min} max={max} value={draft ?? String(value)}
        onChange={(e) => { setDraft(e.target.value); const v = parseFloat(e.target.value); if (Number.isFinite(v)) onChange(min !== undefined ? Math.max(min, max !== undefined ? Math.min(max, v) : v) : v); }}
        onBlur={() => setDraft(null)} />
      {suffix && <small>{suffix}</small>}
    </label>
  );
}

function ColourField({ label, value, onChange, api, allowNone = true }: { label: string; value: string | null; onChange: (v: string | null) => void; api: EditorApi; allowNone?: boolean }) {
  return (
    <div className="kw-ds-colour">
      <span>{label}</span>
      <div className="kw-ds-colour-row">
        <input type="color" aria-label={label} value={(value ?? '#ffffff').toLowerCase()} onChange={(e) => onChange(e.target.value.toUpperCase())} />
        <input aria-label={`${label} HEX`} value={value ?? ''} placeholder="None" maxLength={7} onChange={(e) => { const v = e.target.value.trim(); if (/^#[0-9a-f]{6}$/i.test(v)) onChange(v.toUpperCase()); if (!v && allowNone) onChange(null); }} />
        {allowNone && <button type="button" className="kw-ds-mini" aria-pressed={value === null} onClick={() => onChange(null)} title="No colour">∅</button>}
      </div>
      {api.brand && <div className="kw-ds-swatches" role="group" aria-label={`${label} brand colours`}>
        {api.brand.colours.map((c) => <button key={c.id} type="button" title={`${c.name} ${c.hex}`} aria-label={`${c.name} ${c.hex}`} style={{ background: c.hex }} onClick={() => onChange(c.hex)} />)}
      </div>}
    </div>
  );
}

export function LayersPanel({ api }: { api: EditorApi }) {
  const a = api.design.artboards.find((x) => x.id === api.activeArtboardId) ?? api.design.artboards[0];
  const [dragId, setDragId] = useState<string | null>(null);
  const [renaming, setRenaming] = useState<string | null>(null);
  const row = (n: DesignNode, depth: number, index: number, count: number): React.ReactNode => (
    <li key={n.id}>
      <div className={`kw-ds-layer${api.selection.includes(n.id) ? ' is-selected' : ''}`} style={{ paddingLeft: 6 + depth * 14 }}
        draggable onDragStart={(e) => { setDragId(n.id); e.dataTransfer.effectAllowed = 'move'; e.dataTransfer.setData('text/plain', n.id); }}
        onDragOver={(e) => { if (dragId) e.preventDefault(); }}
        onDrop={(e) => {
          e.preventDefault(); e.stopPropagation();
          if (!dragId || dragId === n.id) return;
          const from = findNode(api.design, dragId), to = findNode(api.design, n.id);
          if (from && to && (from.parent?.id ?? null) === (to.parent?.id ?? null) && from.artboard.id === to.artboard.id) {
            api.commit((d) => moveToIndex(d, dragId, count - 1 - index));
          }
          setDragId(null);
        }}
        onClick={(e) => api.select(e.shiftKey ? (api.selection.includes(n.id) ? api.selection.filter((x) => x !== n.id) : [...api.selection, n.id]) : [n.id])}>
        <button type="button" className="kw-ds-mini" aria-label={n.hidden ? `Show ${n.name}` : `Hide ${n.name}`} aria-pressed={!n.hidden} onClick={(e) => { e.stopPropagation(); api.commit((d) => updateNode(d, n.id, (m) => ({ ...m, hidden: !m.hidden }))); }}>{n.hidden ? '◌' : '●'}</button>
        <button type="button" className="kw-ds-mini" aria-label={n.locked ? `Unlock ${n.name}` : `Lock ${n.name}`} aria-pressed={Boolean(n.locked)} onClick={(e) => { e.stopPropagation(); api.commit((d) => updateNode(d, n.id, (m) => ({ ...m, locked: !m.locked }))); }}>{n.locked ? '🔒' : '🔓'}</button>
        <span className="kw-ds-layer-type" aria-hidden>{({ group: '▣', rect: '▭', ellipse: '◯', polygon: '⬡', star: '☆', line: '／', path: '✎', text: 'T', image: '🖼' } as Record<string, string>)[n.type]}</span>
        {renaming === n.id
          ? <input autoFocus aria-label="Layer name" defaultValue={n.name} maxLength={120} onClick={(e) => e.stopPropagation()} onBlur={(e) => { const v = e.target.value.trim(); if (v) api.commit((d) => updateNode(d, n.id, (m) => ({ ...m, name: v }))); setRenaming(null); }} onKeyDown={(e) => { if (e.key === 'Enter' || e.key === 'Escape') (e.target as HTMLInputElement).blur(); }} />
          : <span className="kw-ds-layer-name" onDoubleClick={(e) => { e.stopPropagation(); setRenaming(n.id); }}>{n.name}</span>}
      </div>
      {n.type === 'group' && <ul>{[...n.children].reverse().map((c, i) => row(c, depth + 1, i, n.children.length))}</ul>}
    </li>
  );
  return (
    <div className="kw-ds-panel-body">
      <p className="kw-ds-hint">{a.name} · top layer first. Drag to reorder, double-click to rename.</p>
      {a.children.length === 0 && <p className="kw-ds-hint">No objects yet. Draw with the tools or drag from the library.</p>}
      <ul className="kw-ds-layers" aria-label="Layers">{[...a.children].reverse().map((n, i) => row(n, 0, i, a.children.length))}</ul>
    </div>
  );
}

export function ArtboardsPanel({ api, zoomTo }: { api: EditorApi; zoomTo: (a: Artboard) => void }) {
  const [preset, setPreset] = useState(ARTBOARD_PRESETS[0].id);
  const groups = [...new Set(ARTBOARD_PRESETS.map((p) => p.group))];
  return (
    <div className="kw-ds-panel-body">
      <div className="kw-ds-row">
        <select aria-label="Artboard size" value={preset} onChange={(e) => setPreset(e.target.value)}>
          {groups.map((g) => <optgroup key={g} label={g}>{ARTBOARD_PRESETS.filter((p) => p.group === g).map((p) => <option key={p.id} value={p.id}>{p.label}</option>)}</optgroup>)}
        </select>
        <button type="button" onClick={() => {
          const p = ARTBOARD_PRESETS.find((x) => x.id === preset)!;
          const a = newArtboard(p, p.label, nextArtboardX(api.design));
          api.commit((d) => ({ ...d, artboards: [...d.artboards, a] }));
          api.setActiveArtboard(a.id); zoomTo(a);
        }}>Add artboard</button>
      </div>
      <ul className="kw-ds-boards">
        {api.design.artboards.map((a) => (
          <li key={a.id} className={a.id === api.activeArtboardId ? 'is-active' : ''}>
            <button type="button" className="kw-ds-board-name" onClick={() => { api.setActiveArtboard(a.id); api.select([]); zoomTo(a); }}>{a.name}</button>
            <small>{toUnit(a.w, a.unit)} × {toUnit(a.h, a.unit)} {a.unit}</small>
            <span className="kw-ds-row">
              <button type="button" className="kw-ds-mini" onClick={() => {
                const copy: Artboard = JSON.parse(JSON.stringify(a));
                const fresh = (ns: DesignNode[]): DesignNode[] => ns.map((n) => (n.type === 'group' ? { ...n, id: newId(), children: fresh(n.children) } : { ...n, id: newId() }));
                const b = { ...copy, id: newId(), name: `${a.name} copy`, x: nextArtboardX(api.design), children: fresh(copy.children) };
                api.commit((d) => ({ ...d, artboards: [...d.artboards, b] }));
                api.setActiveArtboard(b.id);
              }}>Duplicate</button>
              <button type="button" className="kw-ds-mini" disabled={api.design.artboards.length < 2} onClick={() => {
                if (a.children.length && !window.confirm(`Delete the artboard “${a.name}” and everything on it?`)) return;
                api.commit((d) => ({ ...d, artboards: d.artboards.filter((x) => x.id !== a.id) }));
                api.setActiveArtboard(api.design.artboards.find((x) => x.id !== a.id)!.id);
              }}>Delete</button>
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}

export function ArtboardProperties({ api, a }: { api: EditorApi; a: Artboard }) {
  const set = (patch: Partial<Artboard>) => api.commit((d) => updateArtboard(d, a.id, patch));
  return (
    <div className="kw-ds-props">
      <h3>Artboard</h3>
      <label className="kw-ds-text">Name<input value={a.name} maxLength={120} onChange={(e) => set({ name: e.target.value })} /></label>
      <label className="kw-ds-text">Units<select value={a.unit} onChange={(e) => set({ unit: e.target.value as Unit })}><option value="mm">Millimetres</option><option value="in">Inches</option><option value="px">Pixels</option><option value="pt">Points</option></select></label>
      <div className="kw-ds-grid2">
        <Num label="Width" value={toUnit(a.w, a.unit)} min={1} step={a.unit === 'in' ? 0.01 : 1} onChange={(v) => set({ w: fromUnit(v, a.unit) })} suffix={a.unit} />
        <Num label="Height" value={toUnit(a.h, a.unit)} min={1} step={a.unit === 'in' ? 0.01 : 1} onChange={(v) => set({ h: fromUnit(v, a.unit) })} suffix={a.unit} />
        <Num label="Bleed" value={toUnit(a.bleed, a.unit)} min={0} step={a.unit === 'in' ? 0.0625 : 0.5} onChange={(v) => set({ bleed: fromUnit(v, a.unit) })} suffix={a.unit} />
        <Num label="Safe margin" value={toUnit(a.safe, a.unit)} min={0} step={a.unit === 'in' ? 0.0625 : 0.5} onChange={(v) => set({ safe: fromUnit(v, a.unit) })} suffix={a.unit} />
      </div>
      <ColourField label="Background" value={a.background} onChange={(v) => set({ background: v })} api={api} />
      <button type="button" onClick={() => set({ w: a.h, h: a.w })}>Swap portrait / landscape</button>
      <p className="kw-ds-hint">Red dashes show the bleed: extend backgrounds to it. Blue dots show the safe area: keep text inside it.</p>
    </div>
  );
}

export function NodeProperties({ api, n, a, editPoints }: { api: EditorApi; n: DesignNode; a: Artboard; editPoints: () => void }) {
  const u = a.unit;
  const set = (patch: Partial<DesignNode>) => api.commit((d) => updateNode(d, n.id, (m) => {
    const next = { ...m, ...patch } as DesignNode;
    return next.type === 'text' ? fitText(next, api.measure) : next;
  }));
  const fonts = [...new Set([...BUNDLED_FONTS, ...(api.brand ? [api.brand.typography.heading.family, api.brand.typography.body.family, api.brand.typography.accent.family] : []), ...BRAND_FONTS, ...(n.type === 'text' ? [n.fontFamily] : [])])];
  return (
    <div className="kw-ds-props">
      <h3>{n.name}</h3>
      <div className="kw-ds-grid2">
        <Num label="X" value={toUnit(n.x, u)} step={0.5} onChange={(v) => api.commit((d) => updateNode(d, n.id, (m) => moveByTo(m, fromUnit(v, u), m.y)))} suffix={u} />
        <Num label="Y" value={toUnit(n.y, u)} step={0.5} onChange={(v) => api.commit((d) => updateNode(d, n.id, (m) => moveByTo(m, m.x, fromUnit(v, u))))} suffix={u} />
        {n.type !== 'group' && <Num label="W" value={toUnit(n.w, u)} min={0.1} step={0.5} onChange={(v) => set({ w: fromUnit(v, u) })} suffix={u} />}
        {n.type !== 'group' && n.type !== 'text' && <Num label="H" value={toUnit(n.h, u)} min={0.1} step={0.5} onChange={(v) => set({ h: fromUnit(v, u) })} suffix={u} />}
        <Num label="Rotation" value={n.rotation} step={1} min={-180} max={180} suffix="°" onChange={(v) => api.commit((d) => updateNode(d, n.id, (m) => rotateNode(m, v - m.rotation, centre(m))))} />
        <Num label="Opacity" value={Math.round(n.opacity * 100)} min={0} max={100} suffix="%" onChange={(v) => set({ opacity: v / 100 })} />
      </div>
      {(n.type === 'rect' || n.type === 'ellipse' || n.type === 'polygon' || n.type === 'star' || n.type === 'path' || n.type === 'line') && <>
        {n.type !== 'line' && <ColourField label="Fill" value={n.fill} onChange={(v) => set({ fill: v })} api={api} />}
        <ColourField label="Stroke" value={n.stroke} onChange={(v) => set({ stroke: v, ...(v && !n.strokeWidth ? { strokeWidth: 1 } : {}) })} api={api} allowNone={n.type !== 'line'} />
        <div className="kw-ds-grid2">
          <Num label="Stroke width" value={Math.round(n.strokeWidth * 100) / 100} min={0} step={0.25} suffix="pt" onChange={(v) => set({ strokeWidth: v })} />
          {n.type === 'rect' && <Num label="Corner radius" value={toUnit(n.radius ?? 0, u)} min={0} step={0.5} suffix={u} onChange={(v) => set({ radius: fromUnit(v, u) })} />}
          {(n.type === 'polygon' || n.type === 'star') && <Num label={n.type === 'star' ? 'Points' : 'Sides'} value={n.sides ?? 5} min={3} max={64} onChange={(v) => set({ sides: Math.round(v) })} />}
          {n.type === 'star' && <Num label="Inner size" value={Math.round((n.innerRatio ?? 0.45) * 100)} min={5} max={100} suffix="%" onChange={(v) => set({ innerRatio: v / 100 })} />}
        </div>
        {n.type !== 'path' ? <button type="button" onClick={() => {
          const { points, closed } = shapeToPathPoints(n as ShapeNode);
          const p = { ...makePath(points, closed, n, (n as ShapeNode).type === 'line' ? null : (n as ShapeNode).fill, (n as ShapeNode).stroke, (n as ShapeNode).strokeWidth), id: n.id, name: `${n.name} path`, rotation: n.rotation, opacity: n.opacity };
          api.commit((d) => updateNode(d, n.id, () => p));
          api.status('Converted to a path. Double-click it to edit its points.');
        }}>Convert to path</button> : <button type="button" onClick={editPoints}>Edit points</button>}
      </>}
      <NodeOps api={api} n={n} />
      {n.type === 'text' && <TextProps n={n} set={set} fonts={fonts} api={api} />}
      {n.type === 'image' && <>
        <label className="kw-ds-text">Fit<select value={n.fit} onChange={(e) => set({ fit: e.target.value as 'contain' })}><option value="contain">Fit inside</option><option value="cover">Fill and crop</option><option value="fill">Stretch</option></select></label>
        <button type="button" onClick={() => { const r = n.naturalWidth / n.naturalHeight; set({ h: n.w / r }); }}>Original proportions</button>
        {/^data:image\/(png|jpeg|webp)/.test(n.src) && <p className="kw-ds-hint">{n.naturalWidth} × {n.naturalHeight} px · {Math.round(n.naturalWidth / (n.w / 72))} ppi at this size{Math.round(n.naturalWidth / (n.w / 72)) < 300 && a.unit !== 'px' ? ' — below 300 ppi for print' : ''}</p>}
      </>}
    </div>
  );
}
function moveByTo(m: DesignNode, x: number, y: number): DesignNode {
  const dx = x - m.x, dy = y - m.y;
  if (m.type === 'group') return { ...m, x, y, children: m.children.map((c) => moveByTo(c, c.x + dx, c.y + dy)) };
  return { ...m, x, y };
}

function TextProps({ n, set, fonts, api }: { n: TextNode; set: (p: Partial<TextNode>) => void; fonts: string[]; api: EditorApi }) {
  const styles = api.brand ? (['heading', 'body', 'accent'] as const).map((k) => ({ k, f: api.brand!.typography[k] })) : [];
  return <>
    <label className="kw-ds-text">Text<textarea rows={3} value={n.text} onChange={(e) => set({ text: e.target.value, name: e.target.value.split('\n')[0].slice(0, 30) || 'Text' })} /></label>
    {styles.length > 0 && <div className="kw-ds-row" role="group" aria-label="Brand text styles">{styles.map(({ k, f }) => (
      <button key={k} type="button" className="kw-ds-mini" onClick={() => set({ fontFamily: f.family, fontWeight: f.weight, italic: f.style === 'italic', fontSize: f.sizePt, lineHeight: f.lineHeight, letterSpacing: f.letterSpacing, transform: f.transform })}>{k[0].toUpperCase() + k.slice(1)}</button>))}</div>}
    <label className="kw-ds-text">Font<select value={n.fontFamily} onChange={(e) => set({ fontFamily: e.target.value })}>{fonts.map((f) => <option key={f} value={f}>{f.replace(/^KaiWriter /, '')}{PDF_SAFE.test(f) || f.startsWith('KaiWriter ') ? '' : ' *'}</option>)}</select></label>
    <div className="kw-ds-grid2">
      <Num label="Size" value={Math.round(n.fontSize * 10) / 10} min={1} max={2000} step={0.5} suffix="pt" onChange={(v) => set({ fontSize: v })} />
      <label className="kw-ds-num"><span>Weight</span><select value={n.fontWeight} onChange={(e) => set({ fontWeight: Number(e.target.value) })}>{[300, 400, 500, 600, 700, 800, 900].map((w) => <option key={w} value={w}>{w}</option>)}</select></label>
      <Num label="Letter spacing" value={Math.round(n.letterSpacing * 100) / 100} step={0.1} min={-50} max={200} suffix="pt" onChange={(v) => set({ letterSpacing: v })} />
      <Num label="Line height" value={n.lineHeight} step={0.05} min={0.5} max={5} onChange={(v) => set({ lineHeight: v })} />
    </div>
    <div className="kw-ds-row" role="group" aria-label="Text style">
      <button type="button" className="kw-ds-mini" aria-pressed={n.fontWeight >= 600} onClick={() => set({ fontWeight: n.fontWeight >= 600 ? 400 : 700 })}><b>B</b></button>
      <button type="button" className="kw-ds-mini" aria-pressed={n.italic} onClick={() => set({ italic: !n.italic })}><i>I</i></button>
      <button type="button" className="kw-ds-mini" aria-pressed={n.underline} onClick={() => set({ underline: !n.underline })}><u>U</u></button>
      <button type="button" className="kw-ds-mini" aria-pressed={n.transform === 'uppercase'} onClick={() => set({ transform: n.transform === 'uppercase' ? 'none' : 'uppercase' })}>AA</button>
    </div>
    <div className="kw-ds-row" role="radiogroup" aria-label="Alignment">
      {(['left', 'center', 'right', 'justify'] as const).map((al) => <button key={al} type="button" role="radio" className="kw-ds-mini" aria-checked={n.align === al} onClick={() => set({ align: al })}>{({ left: '⇤', center: '↔', right: '⇥', justify: '☰' })[al]}<span className="kw-sr">{al}</span></button>)}
    </div>
    <ColourField label="Text colour" value={n.colour} onChange={(v) => v && set({ colour: v })} api={api} allowNone={false} />
    <p className="kw-ds-hint">* Fonts marked with a star are not part of KaiWriter: PDF and image exports use Arimo in their place.</p>
    <CanvasRewrite key={n.id} n={n} api={api} />
  </>;
}
