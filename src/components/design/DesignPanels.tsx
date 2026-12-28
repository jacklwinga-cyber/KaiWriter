import { readPicture } from '../present/insertItems';
import { MAX_ARTBOARDS } from '../../lib/design/designStore';
import { resizeArtboards } from '../../lib/design/exportPlan';
import { useState } from 'react';
import { CanvasRewrite } from './CanvasRewrite';
import { NodeOps } from './PathOpsPanel';
import {
  ARTBOARD_PRESETS, UNIT_PT, newArtboard, nextArtboardX, shapeToPathPoints, updateArtboard, updateNode, rotateNode, centre,
  type Artboard, type DesignNode, type ShapeNode, type TextNode, type Unit, makePath,
} from '../../lib/design/model';
import { BRAND_FONTS, BUNDLED_FONTS } from '../../lib/brand/brandProfile';
import { fitText } from './fitText';
import { remapRuns, scaleRunSizes } from '../../lib/design/richText';
import { ColourField, EffectsPanel, Num, PaintEditor, StrokeOptions } from './StylePanels';
import { TextExtras } from './TextExtras';
import { useLocalFontFamilies } from './useLocalFonts';
import type { EditorApi } from './editorTypes';
import { newId } from '../../lib/brand/brandProfile';

/** Families that go into PDFs as the real font (bundled, or a bundled metric-compatible stand-in). */
const PDF_SAFE = /^(inter|arimo|tinos|cousine|carlito|caladea|arial|helvetica|helvetica neue|times new roman|times|courier new|courier|calibri|cambria)$/i;

const toUnit = (pt: number, u: Unit) => Math.round((pt / UNIT_PT[u]) * 100) / 100;
const fromUnit = (v: number, u: Unit) => v * UNIT_PT[u];

export function ArtboardsPanel({ api, zoomTo }: { api: EditorApi; zoomTo: (a: Artboard) => void }) {
  const [preset, setPreset] = useState(ARTBOARD_PRESETS[0].id);
  const groups = [...new Set(ARTBOARD_PRESETS.map((p) => p.group))];
  return (
    <div className="kw-ds-panel-body">
      <div className="kw-ds-row">
        <select aria-label="Artboard size" value={preset} onChange={(e) => setPreset(e.target.value)}>
          {groups.map((g) => <optgroup key={g} label={g}>{ARTBOARD_PRESETS.filter((p) => p.group === g).map((p) => <option key={p.id} value={p.id}>{p.label}</option>)}</optgroup>)}
        </select>
        <button type="button" disabled={api.design.artboards.length >= MAX_ARTBOARDS} title={api.design.artboards.length >= MAX_ARTBOARDS ? `A design can hold up to ${MAX_ARTBOARDS} artboards.` : undefined} onClick={() => {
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
              <button type="button" className="kw-ds-mini" disabled={api.design.artboards.length >= MAX_ARTBOARDS} onClick={() => {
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
      <BatchResize api={api} />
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
  const local = useLocalFontFamilies();
  const fonts = [...new Set([...BUNDLED_FONTS, ...local, ...(api.brand ? [api.brand.typography.heading.family, api.brand.typography.body.family, api.brand.typography.accent.family] : []), ...BRAND_FONTS, ...(n.type === 'text' ? [n.fontFamily] : [])])];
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
        {n.type !== 'line' && <PaintEditor guided label="Fill" solid={n.fill} paint={n.fillPaint} onSolid={(v) => set({ fill: v })} onPaint={(p) => set({ fillPaint: p, ...(p && !n.fill ? { fill: '#4472C4' } : {}) })} api={api} against={a.background} />}
        <PaintEditor label="Stroke" solid={n.stroke} paint={n.strokePaint} onSolid={(v) => set({ stroke: v, ...(v && !n.strokeWidth ? { strokeWidth: 1 } : {}) })} onPaint={(p) => set({ strokePaint: p, ...(p && !n.strokeWidth ? { strokeWidth: 2 } : {}) })} api={api} allowNone={n.type !== 'line'} against={a.background} />
        <div className="kw-ds-grid2">
          <Num label="Stroke width" value={Math.round(n.strokeWidth * 100) / 100} min={0} step={0.25} suffix="pt" onChange={(v) => set({ strokeWidth: v })} />
          {n.type === 'rect' && <Num label="Corner radius" value={toUnit(n.radius ?? 0, u)} min={0} step={0.5} suffix={u} onChange={(v) => set({ radius: fromUnit(v, u) })} />}
          {(n.type === 'polygon' || n.type === 'star') && <Num label={n.type === 'star' ? 'Points' : 'Sides'} value={n.sides ?? 5} min={3} max={64} onChange={(v) => set({ sides: Math.round(v) })} />}
          {n.type === 'star' && <Num label="Inner size" value={Math.round((n.innerRatio ?? 0.45) * 100)} min={5} max={100} suffix="%" onChange={(v) => set({ innerRatio: v / 100 })} />}
        </div>
        {(n.stroke || n.strokePaint) && n.strokeWidth > 0 && <StrokeOptions cap={n.strokeCap} join={n.strokeJoin} align={n.strokeAlign} dash={n.dash} closed={n.type !== 'line' && !(n.type === 'path' && !n.closed)} onChange={(p) => set(p)} />}
        {n.type !== 'path' ? <button type="button" onClick={() => {
          const { points, closed } = shapeToPathPoints(n as ShapeNode);
          const p = { ...makePath(points, closed, n, (n as ShapeNode).type === 'line' ? null : (n as ShapeNode).fill, (n as ShapeNode).stroke, (n as ShapeNode).strokeWidth), id: n.id, name: `${n.name} path`, rotation: n.rotation, opacity: n.opacity };
          api.commit((d) => updateNode(d, n.id, () => p));
          api.status('Converted to a path. Double-click it to edit its points.');
        }}>Convert to path</button> : <button type="button" onClick={editPoints}>Edit points</button>}
      </>}
      <NodeOps api={api} n={n} />
      <details className="kw-ks-section" open={Boolean(n.effects?.length)}>
        <summary>Effects{n.effects?.length ? ` (${n.effects.filter((e) => e.on).length})` : ''}</summary>
        <EffectsPanel effects={n.effects ?? []} onChange={(e) => set({ effects: e })} api={api} />
      </details>
      {n.type === 'text' && <TextProps n={n} set={set} fonts={fonts} api={api} />}
      {n.type === 'image' && <>
        <label className="kw-ds-text">Fit<select value={n.fit} onChange={(e) => set({ fit: e.target.value as 'contain' })}><option value="contain">Fit inside</option><option value="cover">Fill and crop</option><option value="fill">Stretch</option></select></label>
        <button type="button" onClick={() => { const r = n.naturalWidth / n.naturalHeight; set({ h: n.w / r }); }}>Original proportions</button>
        <label className="kw-ds-filebtn">Replace picture…<input type="file" accept="image/png,image/jpeg,image/webp,image/svg+xml,.svg" onChange={async (e) => {
          const f = e.target.files?.[0]; e.target.value = '';
          if (!f) return;
          try {
            const p = await readPicture(f);
            // The new picture keeps the frame's width and position; its height follows its own proportions.
            set({ src: p.url, naturalWidth: p.w, naturalHeight: p.h, h: n.fit === 'fill' ? n.h : n.w * (p.h / p.w), name: f.name.replace(/\.[^.]+$/, '').slice(0, 60) });
            api.status('Picture replaced. Ctrl+Z brings the old one back.');
          } catch (err) { api.status(err instanceof Error ? err.message : 'That picture could not be read.'); }
        }} /></label>
        <label className="kw-ds-text">Description (alt text)<textarea rows={2} maxLength={1000} value={n.alt ?? ''} disabled={n.decorative} placeholder="What the picture shows, for screen readers." onChange={(e) => set({ alt: e.target.value || undefined })} /></label>
        <label className="kw-ds-check"><input type="checkbox" checked={Boolean(n.decorative)} onChange={(e) => set({ decorative: e.target.checked || undefined })} />Decoration only (screen readers skip it)</label>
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
    <label className="kw-ds-text">Text<textarea rows={3} value={n.text} onChange={(e) => set({ text: e.target.value, runs: remapRuns(n.text, e.target.value, n.runs, n), name: e.target.value.split('\n')[0].slice(0, 30) || 'Text' })} /></label>
    {styles.length > 0 && <div className="kw-ds-row" role="group" aria-label="Brand text styles">{styles.map(({ k, f }) => (
      <button key={k} type="button" className="kw-ds-mini" onClick={() => set({ fontFamily: f.family, fontWeight: f.weight, italic: f.style === 'italic', fontSize: f.sizePt, lineHeight: f.lineHeight, letterSpacing: f.letterSpacing, transform: f.transform })}>{k[0].toUpperCase() + k.slice(1)}</button>))}</div>}
    <label className="kw-ds-text">Font<select value={n.fontFamily} onChange={(e) => set({ fontFamily: e.target.value })}>{fonts.map((f) => <option key={f} value={f}>{f.replace(/^KaiWriter /, '')}{PDF_SAFE.test(f) || f.startsWith('KaiWriter ') ? '' : ' *'}</option>)}</select></label>
    <div className="kw-ds-grid2">
      <Num label="Size" value={Math.round(n.fontSize * 10) / 10} min={1} max={2000} step={0.5} suffix="pt" onChange={(v) => set({ fontSize: v, ...(n.runs ? { runs: scaleRunSizes(n.runs, v / n.fontSize) } : {}) })} />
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
    {!n.textPath && !n.vertical && <div className="kw-ds-row" role="group" aria-label="List">
      <button type="button" className="kw-ds-mini" aria-pressed={n.list === 'bullet'} title="Bulleted list" onClick={() => set({ list: n.list === 'bullet' ? undefined : 'bullet' })}>• ≡<span className="kw-sr">Bulleted list</span></button>
      <button type="button" className="kw-ds-mini" aria-pressed={n.list === 'number'} title="Numbered list" onClick={() => set({ list: n.list === 'number' ? undefined : 'number' })}>1. ≡<span className="kw-sr">Numbered list</span></button>
      {n.list && <span className="kw-ds-hint">Tab nests a line while you type; Shift+Tab brings it back.</span>}
    </div>}
    <PaintEditor label="Text colour" solid={n.colour} paint={n.fillPaint} onSolid={(v) => v && set({ colour: v })} onPaint={(p) => set({ fillPaint: p })} api={api} allowNone={false} />
    <TextExtras n={n} set={set} api={api} />
    <p className="kw-ds-hint">* Fonts marked with a star are not part of KaiWriter: PDF and image exports use Arimo in their place.</p>
    <CanvasRewrite key={n.id} n={n} api={api} />
  </>;
}

/** Batch resize: gives every chosen artboard a preset size, scaling the artwork or only the page. */
function BatchResize({ api }: { api: EditorApi }) {
  const [preset, setPreset] = useState('');
  const [mode, setMode] = useState<'scale' | 'canvas'>('scale');
  const [picked, setPicked] = useState<string[]>([]);
  const groups = [...new Set(ARTBOARD_PRESETS.map((p) => p.group))];
  const ids = picked.filter((id) => api.design.artboards.some((a) => a.id === id));
  return (
    <details className="kw-ks-section">
      <summary>Resize several artboards</summary>
      <fieldset className="kw-ks-formats"><legend>Artboards</legend>
        {api.design.artboards.map((a) => <label key={a.id} className="kw-ds-check"><input type="checkbox" checked={ids.includes(a.id)} onChange={(e) => setPicked(e.target.checked ? [...ids, a.id] : ids.filter((x) => x !== a.id))} />{a.name}</label>)}
      </fieldset>
      <label className="kw-ds-text">New size<select value={preset} onChange={(e) => setPreset(e.target.value)}>
        <option value="">Choose a size…</option>
        {groups.map((g) => <optgroup key={g} label={g}>{ARTBOARD_PRESETS.filter((p) => p.group === g).map((p) => <option key={p.id} value={p.id}>{p.label}</option>)}</optgroup>)}
      </select></label>
      <label className="kw-ds-text">Artwork<select value={mode} onChange={(e) => setMode(e.target.value as 'scale' | 'canvas')}>
        <option value="scale">Scale to fit the new size</option><option value="canvas">Keep as it is (change the page only)</option>
      </select></label>
      <button type="button" disabled={!ids.length || !preset} onClick={() => {
        const p = ARTBOARD_PRESETS.find((x) => x.id === preset)!;
        api.commit((d) => { const r = resizeArtboards(d, ids, p.w, p.h, mode); return { ...r, artboards: r.artboards.map((a) => (ids.includes(a.id) ? { ...a, unit: p.unit, bleed: p.bleed ?? a.bleed } : a)) }; });
        api.status(`Resized ${ids.length} artboard${ids.length === 1 ? '' : 's'} to ${p.label}. Ctrl+Z undoes it.`);
      }}>Resize {ids.length || ''} artboard{ids.length === 1 ? '' : 's'}</button>
    </details>
  );
}
