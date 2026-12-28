/**
 * KaiStudio inspector parts: number fields, the colour picker (square, hue, HEX/RGB/HSL,
 * eyedropper, palettes, harmonies, contrast), the gradient editor, effects, stroke options
 * and blend modes. Everything edits the design through `api.commit`, so it can be undone.
 */
import { useMemo, useRef, useState, type PointerEvent as RPointerEvent } from 'react';
import {
  HARMONY_LABELS, contrastRatio, contrastRating, defaultPaint, documentColours, harmony, hexToHsl, hexToHsv, hexToRgb, hslToHex, hsvToHex, paintCss, rgbToHex, type HarmonyKind,
} from '../../lib/design/colour';
import { EFFECT_LABELS, newEffect, sampleStops, type Effect, type EffectKind, type Gradient, type Paint } from '../../lib/design/style';
import type { EditorApi } from './editorTypes';

export function Num({ label, value, onChange, step = 1, min, max, suffix, kwTarget }: { label: string; value: number; onChange: (v: number) => void; step?: number; min?: number; max?: number; suffix?: string; kwTarget?: string }) {
  const [draft, setDraft] = useState<string | null>(null);
  return (
    <label className="kw-ds-num">
      <span>{label}</span>
      <input type="number" data-kw-target={kwTarget} step={step} min={min} max={max} value={draft ?? String(value)}
        onChange={(e) => { setDraft(e.target.value); const v = parseFloat(e.target.value); if (Number.isFinite(v)) onChange(min !== undefined ? Math.max(min, max !== undefined ? Math.min(max, v) : v) : max !== undefined ? Math.min(max, v) : v); }}
        onBlur={() => setDraft(null)} />
      {suffix && <small>{suffix}</small>}
    </label>
  );
}

interface EyeDropperCtor { new (): { open: () => Promise<{ sRGBHex: string }> } }
const eyeDropper = (): EyeDropperCtor | null => (typeof window !== 'undefined' && 'EyeDropper' in window ? (window as unknown as { EyeDropper: EyeDropperCtor }).EyeDropper : null);

/** A full colour picker: saturation/brightness square, hue, HEX, RGB, HSL, eyedropper and palettes. */
export function ColourPicker({ label, value, onChange, api, against }: { label: string; value: string; onChange: (hex: string) => void; api: EditorApi; against?: string | null }) {
  // The hue is remembered while the colour is grey (where HEX alone loses it).
  const [held, setHeld] = useState(() => ({ hex: value.toUpperCase(), hsv: hexToHsv(value) }));
  const hsv = held.hex === value.toUpperCase() ? held.hsv : hexToHsv(value);
  const [hk, setHk] = useState<HarmonyKind>('complementary');
  const square = useRef<HTMLDivElement>(null);
  const setFromHsv = (h: number, s: number, v: number) => { const hex = hsvToHex(h, s, v); setHeld({ hex, hsv: [h, s, v] }); onChange(hex); };
  const pick = (e: RPointerEvent<HTMLDivElement>) => {
    const r = square.current!.getBoundingClientRect();
    const s = Math.round(Math.max(0, Math.min(1, (e.clientX - r.left) / r.width)) * 100), v = Math.round((1 - Math.max(0, Math.min(1, (e.clientY - r.top) / r.height))) * 100);
    setFromHsv(hsv[0], s, v);
  };
  const [r, g, b] = hexToRgb(value);
  const [hh, ss, ll] = hexToHsl(value);
  const docColours = useMemo(() => documentColours(api.design, 16), [api.design]);
  const Eye = eyeDropper();
  const ratio = against ? contrastRatio(value, against) : null;
  const sw = (c: string, key: string) => <button key={key} type="button" title={c} aria-label={`${label} ${c}`} style={{ background: c }} onClick={() => onChange(c)} />;
  return (
    <div className="kw-ks-picker" role="group" aria-label={`${label} colour picker`}>
      <div ref={square} className="kw-ks-sv" style={{ backgroundColor: `hsl(${hsv[0]} 100% 50%)` }} role="slider" aria-label={`${label} saturation and brightness`} aria-valuetext={`saturation ${hsv[1]}%, brightness ${hsv[2]}%`} tabIndex={0}
        aria-valuenow={hsv[1]} aria-valuemin={0} aria-valuemax={100}
        onPointerDown={(e) => { (e.currentTarget as HTMLDivElement).setPointerCapture?.(e.pointerId); pick(e); }}
        onPointerMove={(e) => { if (e.buttons) pick(e); }}
        onKeyDown={(e) => {
          const d = e.shiftKey ? 10 : 2;
          const k = ({ ArrowLeft: [-d, 0], ArrowRight: [d, 0], ArrowUp: [0, d], ArrowDown: [0, -d] } as Record<string, [number, number]>)[e.key];
          if (k) { e.preventDefault(); setFromHsv(hsv[0], Math.max(0, Math.min(100, hsv[1] + k[0])), Math.max(0, Math.min(100, hsv[2] + k[1]))); }
        }}>
        <span style={{ left: `${hsv[1]}%`, top: `${100 - hsv[2]}%`, background: value }} />
      </div>
      <input type="range" className="kw-ks-hue" min={0} max={359} value={hsv[0]} aria-label={`${label} hue`} onChange={(e) => setFromHsv(Number(e.target.value), hsv[1] || 60, hsv[2] || 60)} />
      <div className="kw-ks-picker-row">
        <label>HEX<input aria-label={`${label} HEX value`} defaultValue={value} key={value} maxLength={7} onBlur={(e) => { const v = e.target.value.trim(); const h = /^#?[0-9a-f]{6}$/i.test(v) ? (v.startsWith('#') ? v : `#${v}`).toUpperCase() : null; if (h) onChange(h); }} onKeyDown={(e) => { if (e.key === 'Enter') (e.target as HTMLInputElement).blur(); }} /></label>
        {Eye && <button type="button" className="kw-ds-mini" title="Pick a colour from the screen" aria-label="Eyedropper" onClick={async () => { try { const res = await new Eye().open(); onChange(res.sRGBHex.toUpperCase().slice(0, 7)); } catch { /* cancelled */ } }}>⌖</button>}
      </div>
      <div className="kw-ks-picker-row kw-ks-triple">
        {(['R', 'G', 'B'] as const).map((k, i) => <Num key={k} label={k} value={[r, g, b][i]} min={0} max={255} onChange={(v) => { const c: [number, number, number] = [r, g, b]; c[i] = Math.round(v); onChange(rgbToHex(c)); }} />)}
      </div>
      <div className="kw-ks-picker-row kw-ks-triple">
        <Num label="H" value={hh} min={0} max={360} suffix="°" onChange={(v) => onChange(hslToHex(v, ss, ll))} />
        <Num label="S" value={ss} min={0} max={100} suffix="%" onChange={(v) => onChange(hslToHex(hh, v, ll))} />
        <Num label="L" value={ll} min={0} max={100} suffix="%" onChange={(v) => onChange(hslToHex(hh, ss, v))} />
      </div>
      {api.brand && api.brand.colours.length > 0 && <><small>Brand Kit</small><div className="kw-ds-swatches">{api.brand.colours.map((c) => sw(c.hex, c.id))}</div></>}
      {docColours.length > 0 && <><small>In this design</small><div className="kw-ds-swatches">{docColours.map((c) => sw(c, c))}</div></>}
      <div className="kw-ks-picker-row">
        <select aria-label="Colour harmony" value={hk} onChange={(e) => setHk(e.target.value as HarmonyKind)}>{(Object.keys(HARMONY_LABELS) as HarmonyKind[]).map((k) => <option key={k} value={k}>{HARMONY_LABELS[k]}</option>)}</select>
      </div>
      <div className="kw-ds-swatches" aria-label={`${HARMONY_LABELS[hk]} colours`}>{harmony(value, hk).map((c, i) => sw(c, `h${i}`))}</div>
      {ratio !== null && <p className="kw-ds-hint" aria-live="polite">Contrast with the background {ratio.toFixed(2)}:1 · {contrastRating(ratio)}</p>}
    </div>
  );
}

/** A colour row (native swatch, HEX, none) that opens the full picker. */
export function ColourField({ label, value, onChange, api, allowNone = true, against }: { label: string; value: string | null; onChange: (v: string | null) => void; api: EditorApi; allowNone?: boolean; against?: string | null }) {
  const [open, setOpen] = useState(false);
  return (
    <div className="kw-ds-colour">
      <span>{label}</span>
      <div className="kw-ds-colour-row">
        <input type="color" aria-label={label} value={(value ?? '#ffffff').toLowerCase()} onChange={(e) => onChange(e.target.value.toUpperCase())} />
        <input aria-label={`${label} HEX`} value={value ?? ''} placeholder="None" maxLength={7} onChange={(e) => { const v = e.target.value.trim(); if (/^#[0-9a-f]{6}$/i.test(v)) onChange(v.toUpperCase()); if (!v && allowNone) onChange(null); }} />
        {allowNone && <button type="button" className="kw-ds-mini" aria-pressed={value === null} onClick={() => onChange(null)} title="No colour">∅</button>}
        <button type="button" className="kw-ds-mini" aria-expanded={open} aria-label={`${label} colour picker`} title="Colour picker, palettes and harmonies" onClick={() => setOpen(!open)}>▾</button>
      </div>
      {!open && api.brand && <div className="kw-ds-swatches" role="group" aria-label={`${label} brand colours`}>
        {api.brand.colours.map((c) => <button key={c.id} type="button" title={`${c.name} ${c.hex}`} aria-label={`${c.name} ${c.hex}`} style={{ background: c.hex }} onClick={() => onChange(c.hex)} />)}
      </div>}
      {open && <ColourPicker label={label} value={value ?? '#FFFFFF'} onChange={onChange} api={api} against={against} />}
    </div>
  );
}

type PaintMode = 'solid' | 'linear' | 'radial' | 'conic' | 'field';
const MODE_LABELS: Record<PaintMode, string> = { solid: 'Solid', linear: 'Linear', radial: 'Radial', conic: 'Conic', field: 'Colour field' };

/** Fill or stroke paint: a solid colour, a multi-stop gradient or a colour field, all editable. */
export function PaintEditor({ label, solid, paint, onSolid, onPaint, api, against, allowNone = true, guided = false }: {
  /** The shape's Fill: the controls KaiAcademy's gradient tutorial points at. */
  guided?: boolean;
  label: string; solid: string | null; paint: Paint | undefined; onSolid: (v: string | null) => void; onPaint: (p: Paint | undefined) => void; api: EditorApi; against?: string | null; allowNone?: boolean;
}) {
  const mode: PaintMode = paint ? paint.kind : 'solid';
  const kwT = (id: string) => (guided ? id : undefined);
  const [stop, setStop] = useState(0);
  const bar = useRef<HTMLDivElement>(null);
  const setMode = (m: PaintMode) => {
    if (m === 'solid') { onPaint(undefined); return; }
    if (paint && paint.kind !== 'field' && m !== 'field') { onPaint({ ...paint, kind: m }); return; }
    onPaint(defaultPaint(m, solid ?? '#4472C4'));
    setStop(0);
  };
  const grad = paint && paint.kind !== 'field' ? paint as Gradient : null;
  const setGrad = (patch: Partial<Gradient>) => grad && onPaint({ ...grad, ...patch });
  const stops = grad?.stops ?? [];
  const sel = Math.min(stop, Math.max(0, stops.length - 1));
  const setStopAt = (i: number, patch: Partial<Gradient['stops'][number]>) => setGrad({ stops: stops.map((s, j) => (j === i ? { ...s, ...patch } : s)) });
  const offsetAt = (clientX: number) => { const r = bar.current!.getBoundingClientRect(); return Math.max(0, Math.min(1, (clientX - r.left) / r.width)); };
  return (
    <div className="kw-ks-paint" role="group" aria-label={`${label} paint`} data-kw-help="kaistudio-style" data-kw-target={kwT('studio.fill')}>
      <div className="kw-ks-seg" role="radiogroup" aria-label={`${label} type`}>
        {(Object.keys(MODE_LABELS) as PaintMode[]).map((m) => <button key={m} type="button" role="radio" aria-checked={mode === m} data-kw-target={m === 'linear' ? kwT('studio.fill.linear') : m === 'radial' ? kwT('studio.fill.radial') : undefined} onClick={() => setMode(m)}>{MODE_LABELS[m]}</button>)}
      </div>
      {mode === 'solid' && <ColourField label={label} value={solid} onChange={onSolid} api={api} allowNone={allowNone} against={against} />}
      {grad && <>
        <div ref={bar} className="kw-ks-stopbar" style={{ background: paintCss({ ...grad, kind: 'linear', angle: 0 }) }} aria-label={`${label} gradient stops. Click to add a stop.`} data-kw-target={kwT('studio.fill.stops')}
          onPointerDown={(e) => {
            if ((e.target as HTMLElement).closest('[data-stop]')) return;
            const t = offsetAt(e.clientX);
            const c = sampleStops(stops, t);
            const next = [...stops, { offset: Math.round(t * 1000) / 1000, colour: c.colour, opacity: c.opacity }];
            setGrad({ stops: next }); setStop(next.length - 1);
          }}>
          {stops.map((s, i) => (
            <button key={i} type="button" data-stop={i} data-kw-target={kwT('studio.fill.stop')} className="kw-ks-stop" aria-pressed={i === sel} aria-label={`Stop ${i + 1} at ${Math.round(s.offset * 100)}%`} style={{ left: `${s.offset * 100}%`, background: s.colour }}
              onPointerDown={(e) => { e.stopPropagation(); setStop(i); (e.currentTarget as HTMLElement).setPointerCapture?.(e.pointerId); }}
              onPointerMove={(e) => { if (e.buttons && i === sel) setStopAt(i, { offset: Math.round(offsetAt(e.clientX) * 1000) / 1000 }); }}
              onKeyDown={(e) => { const d = e.key === 'ArrowLeft' ? -0.01 : e.key === 'ArrowRight' ? 0.01 : 0; if (d) { e.preventDefault(); setStopAt(i, { offset: Math.max(0, Math.min(1, Math.round((s.offset + d) * 100) / 100)) }); } }} />
          ))}
        </div>
        {stops[sel] && <>
          <div className="kw-ds-grid2">
            <Num label="Stop position" value={Math.round(stops[sel].offset * 100)} min={0} max={100} suffix="%" onChange={(v) => setStopAt(sel, { offset: v / 100 })} />
            <Num label="Stop opacity" kwTarget={kwT('studio.fill.stopOpacity')} value={Math.round(stops[sel].opacity * 100)} min={0} max={100} suffix="%" onChange={(v) => setStopAt(sel, { opacity: v / 100 })} />
          </div>
          <ColourField label={`Stop ${sel + 1}`} value={stops[sel].colour} onChange={(v) => v && setStopAt(sel, { colour: v })} api={api} allowNone={false} against={against} />
          <div className="kw-ds-row">
            <button type="button" className="kw-ds-mini" disabled={stops.length <= 2} onClick={() => { setGrad({ stops: stops.filter((_, j) => j !== sel) }); setStop(0); }}>Delete stop</button>
            <button type="button" className="kw-ds-mini" onClick={() => setGrad({ stops: stops.map((s) => ({ ...s, offset: Math.round((1 - s.offset) * 1000) / 1000 })) })}>Reverse</button>
          </div>
        </>}
        <div className="kw-ds-grid2">
          {grad.kind !== 'radial' && <Num label="Angle" value={Math.round(grad.angle)} min={-360} max={360} suffix="°" onChange={(v) => setGrad({ angle: v })} />}
          {grad.kind !== 'conic' && <Num label="Scale" value={Math.round(grad.scale * 100)} min={5} max={1000} suffix="%" onChange={(v) => setGrad({ scale: v / 100 })} />}
          {grad.kind !== 'linear' && <Num label="Centre X" value={Math.round(grad.cx * 100)} min={-100} max={200} suffix="%" onChange={(v) => setGrad({ cx: v / 100 })} />}
          {grad.kind !== 'linear' && <Num label="Centre Y" value={Math.round(grad.cy * 100)} min={-100} max={200} suffix="%" onChange={(v) => setGrad({ cy: v / 100 })} />}
        </div>
        <p className="kw-ds-hint">Drag the round handles on the canvas to move the gradient.</p>
      </>}
      {paint?.kind === 'field' && <>
        <ColourField label="Base colour" value={paint.base} onChange={(v) => v && onPaint({ ...paint, base: v })} api={api} allowNone={false} />
        {paint.points.map((q, i) => (
          <fieldset key={i} className="kw-ks-fieldpt">
            <legend>Colour point {i + 1}</legend>
            <ColourField label={`Point ${i + 1}`} value={q.colour} onChange={(v) => v && onPaint({ ...paint, points: paint.points.map((p, j) => (j === i ? { ...p, colour: v } : p)) })} api={api} allowNone={false} />
            <div className="kw-ds-grid2">
              <Num label="X" value={Math.round(q.x * 100)} min={-50} max={150} suffix="%" onChange={(v) => onPaint({ ...paint, points: paint.points.map((p, j) => (j === i ? { ...p, x: v / 100 } : p)) })} />
              <Num label="Y" value={Math.round(q.y * 100)} min={-50} max={150} suffix="%" onChange={(v) => onPaint({ ...paint, points: paint.points.map((p, j) => (j === i ? { ...p, y: v / 100 } : p)) })} />
              <Num label="Spread" value={Math.round(q.radius * 100)} min={5} max={300} suffix="%" onChange={(v) => onPaint({ ...paint, points: paint.points.map((p, j) => (j === i ? { ...p, radius: v / 100 } : p)) })} />
            </div>
            <button type="button" className="kw-ds-mini" onClick={() => onPaint({ ...paint, points: paint.points.filter((_, j) => j !== i) })}>Remove point</button>
          </fieldset>
        ))}
        <button type="button" disabled={paint.points.length >= 12} onClick={() => onPaint({ ...paint, points: [...paint.points, { x: 0.5, y: 0.5, colour: paint.points[0]?.colour ?? '#F472B6', radius: 0.5 }] })}>Add colour point</button>
      </>}
    </div>
  );
}

const SPREAD_LABEL: Partial<Record<EffectKind, [string, number, number, number]>> = {
  extrude: ['Depth steps', 1, 60, 1], reflection: ['Fade', 0.1, 1, 0.05], bevel: ['Depth', 0, 20, 0.5], metallic: ['Depth', 0, 20, 0.5], glass: ['Depth', 0, 20, 0.5],
};

/** Non-destructive effects: add, turn on and off, reorder, edit and remove. */
export function EffectsPanel({ effects, onChange, api }: { effects: Effect[]; onChange: (e: Effect[] | undefined) => void; api: EditorApi }) {
  const set = (i: number, patch: Partial<Effect>) => onChange(effects.map((e, j) => (j === i ? { ...e, ...patch } : e)));
  const move = (i: number, d: number) => { const n = [...effects]; const [e] = n.splice(i, 1); n.splice(i + d, 0, e); onChange(n); };
  return (
    <div className="kw-ks-effects" role="group" aria-label="Effects">
      <select aria-label="Add effect" value="" onChange={(e) => { const k = e.target.value as EffectKind; if (k) onChange([...effects, newEffect(k)]); }}>
        <option value="">Add effect…</option>
        {(Object.keys(EFFECT_LABELS) as EffectKind[]).map((k) => <option key={k} value={k}>{EFFECT_LABELS[k]}</option>)}
      </select>
      {effects.map((e, i) => {
        const spread = SPREAD_LABEL[e.kind] ?? ['Size', 0, 50, 0.5];
        return (
          <fieldset key={i} className="kw-ks-effect">
            <legend>
              <label><input type="checkbox" checked={e.on} onChange={(ev) => set(i, { on: ev.target.checked })} /> {EFFECT_LABELS[e.kind]}</label>
              <span>
                <button type="button" className="kw-ds-mini" aria-label={`Move ${EFFECT_LABELS[e.kind]} up`} disabled={i === 0} onClick={() => move(i, -1)}>↑</button>
                <button type="button" className="kw-ds-mini" aria-label={`Move ${EFFECT_LABELS[e.kind]} down`} disabled={i === effects.length - 1} onClick={() => move(i, 1)}>↓</button>
                <button type="button" className="kw-ds-mini" aria-label={`Remove ${EFFECT_LABELS[e.kind]}`} onClick={() => { const n = effects.filter((_, j) => j !== i); onChange(n.length ? n : undefined); }}>✕</button>
              </span>
            </legend>
            {e.kind !== 'blur' && <ColourField label={`${EFFECT_LABELS[e.kind]} colour`} value={e.colour} onChange={(v) => v && set(i, { colour: v })} api={api} allowNone={false} />}
            <div className="kw-ds-grid2">
              {e.kind !== 'blur' && <Num label="Opacity" value={Math.round(e.opacity * 100)} min={0} max={100} suffix="%" onChange={(v) => set(i, { opacity: v / 100 })} />}
              {e.kind !== 'extrude' && <Num label="Softness" value={e.blur} min={0} max={200} step={0.5} suffix="pt" onChange={(v) => set(i, { blur: v })} />}
              {e.kind !== 'blur' && e.kind !== 'outerGlow' && e.kind !== 'innerGlow' && e.kind !== 'bloom' && e.kind !== 'ambient' && <>
                <Num label={e.kind === 'bevel' || e.kind === 'metallic' || e.kind === 'glass' ? 'Light turn' : 'Offset X'} value={e.dx} min={-500} max={500} step={0.5} onChange={(v) => set(i, { dx: v })} />
                <Num label={e.kind === 'bevel' || e.kind === 'metallic' || e.kind === 'glass' ? 'Light height' : 'Offset Y'} value={e.dy} min={-500} max={500} step={0.5} onChange={(v) => set(i, { dy: v })} />
              </>}
              {e.kind !== 'blur' && e.kind !== 'innerShadow' && e.kind !== 'innerGlow' && <Num label={spread[0]} value={e.spread} min={spread[1]} max={spread[2]} step={spread[3]} onChange={(v) => set(i, { spread: v })} />}
            </div>
          </fieldset>
        );
      })}
      {effects.length > 0 && <p className="kw-ds-hint">Effects stay editable. View ▸ Lite effects draws softer, cheaper versions on slower devices; exports always use the full effect.</p>}
    </div>
  );
}

/** Line ends, corners, alignment and dashes. */
export function StrokeOptions({ cap, join, align, dash, onChange, closed }: { cap?: string; join?: string; align?: string; dash?: number[]; closed: boolean; onChange: (p: { strokeCap?: 'butt' | 'round' | 'square'; strokeJoin?: 'miter' | 'round' | 'bevel'; strokeAlign?: 'center' | 'inside' | 'outside'; dash?: number[] }) => void }) {
  const [dashText, setDashText] = useState<string | null>(null);
  return (
    <div className="kw-ds-grid2">
      <label className="kw-ds-num"><span>Ends</span><select value={cap ?? 'round'} onChange={(e) => onChange({ strokeCap: e.target.value as 'butt' })}><option value="butt">Flat</option><option value="round">Round</option><option value="square">Square</option></select></label>
      <label className="kw-ds-num"><span>Corners</span><select value={join ?? 'round'} onChange={(e) => onChange({ strokeJoin: e.target.value as 'miter' })}><option value="miter">Sharp</option><option value="round">Round</option><option value="bevel">Bevelled</option></select></label>
      {closed && <label className="kw-ds-num"><span>Align</span><select value={align ?? 'center'} onChange={(e) => onChange({ strokeAlign: e.target.value as 'center' })}><option value="center">Centre</option><option value="inside">Inside</option><option value="outside">Outside</option></select></label>}
      <label className="kw-ds-num"><span>Dashes</span><input aria-label="Dash pattern" placeholder="e.g. 6 3" value={dashText ?? (dash ?? []).join(' ')}
        onChange={(e) => { setDashText(e.target.value); const v = e.target.value.split(/[\s,]+/).map(Number).filter((x) => Number.isFinite(x) && x > 0).slice(0, 12); onChange({ dash: v.length ? v : undefined }); }}
        onBlur={() => setDashText(null)} /></label>
    </div>
  );
}
