import { useMemo, useRef, useState } from 'react';
import { LOGO_LAYOUTS, LOGO_VARIANTS, type LogoLayout, type LogoRole, type LogoVariant } from '../../lib/brand/brandProfile';
import { hasLogo, resolveLogo, variantPalette } from '../../lib/brand/logoArt';
import type { EditorApi } from './editorTypes';
import { LogoPreview } from '../brand/LogoPreview';

export const DRAG_TYPE = 'application/x-kaiwriter-design';
export type LibraryItem =
  | { kind: 'shape'; shape: 'rect' | 'ellipse' | 'polygon' | 'star' | 'line' }
  | { kind: 'text'; style: 'heading' | 'body' | 'accent' }
  | { kind: 'colour'; hex: string }
  | { kind: 'logo'; role: LogoRole; layout: LogoLayout; variant: LogoVariant }
  | { kind: 'image'; id: string };

const SHAPES: Array<[LibraryItem & { kind: 'shape' }, string, string]> = [
  [{ kind: 'shape', shape: 'rect' }, 'Rectangle', '▭'], [{ kind: 'shape', shape: 'ellipse' }, 'Ellipse', '◯'],
  [{ kind: 'shape', shape: 'polygon' }, 'Polygon', '⬡'], [{ kind: 'shape', shape: 'star' }, 'Star', '☆'], [{ kind: 'shape', shape: 'line' }, 'Line', '／'],
];

function Draggable({ item, label, onAdd, children, className }: { item: LibraryItem; label: string; onAdd: (i: LibraryItem) => void; children: React.ReactNode; className?: string }) {
  return (
    <button type="button" className={className ?? 'kw-ds-lib-item'} draggable title={`${label} — drag onto the canvas or click to add`} aria-label={label}
      onDragStart={(e) => { e.dataTransfer.setData(DRAG_TYPE, JSON.stringify(item)); e.dataTransfer.effectAllowed = 'copy'; }}
      onClick={() => onAdd(item)}>{children}</button>
  );
}

export function LibraryPanel({ api, onAdd, onFiles }: { api: EditorApi; onAdd: (i: LibraryItem) => void; onFiles: (files: File[]) => void }) {
  const b = api.brand;
  const palette = useMemo(() => (b ? variantPalette(b) : { dark: '#111111', mono: '#162C43' }), [b]);
  const [variant, setVariant] = useState<LogoVariant>('colour');
  const input = useRef<HTMLInputElement>(null);
  return (
    <div className="kw-ds-panel-body kw-ds-library">
      <h3>Shapes</h3>
      <div className="kw-ds-lib-grid">{SHAPES.map(([item, label, icon]) => <Draggable key={label} item={item} label={label} onAdd={onAdd}><span aria-hidden>{icon}</span></Draggable>)}</div>
      <h3>Text</h3>
      <div className="kw-ds-lib-list">
        {(['heading', 'body', 'accent'] as const).map((s) => {
          const f = b?.typography[s];
          // The spoken name is the visible words, so voice control ("click Add a heading") works.
          const words = s === 'heading' ? 'Add a heading' : s === 'body' ? 'Add body text' : 'Add a label';
          return <Draggable key={s} item={{ kind: 'text', style: s }} label={words} onAdd={onAdd} className="kw-ds-lib-text">
            <span style={f ? { fontFamily: `"${f.family}", sans-serif`, fontWeight: f.weight, fontStyle: f.style, textTransform: f.transform } : undefined}>{words}</span>
          </Draggable>;
        })}
      </div>
      <h3>Images</h3>
      <button type="button" onClick={() => input.current?.click()}>Upload image or SVG…</button>
      <input hidden multiple ref={input} type="file" accept="image/png,image/jpeg,image/webp,image/svg+xml,.svg" onChange={(e) => { if (e.target.files) onFiles([...e.target.files]); e.target.value = ''; }} />
      <p className="kw-ds-hint">You can also drop files from your computer onto the canvas.</p>
      {b ? <>
        <h3>{b.name} colours</h3>
        <div className="kw-ds-swatches kw-ds-lib-swatches">{b.colours.map((c) => <Draggable key={c.id} item={{ kind: 'colour', hex: c.hex }} label={`${c.name} ${c.hex}`} onAdd={onAdd} className="kw-ds-swatch"><span style={{ background: c.hex }} /></Draggable>)}</div>
        <p className="kw-ds-hint">Click a colour to apply it to the selection, or drag it onto an object.</p>
        {(['primary', 'secondary'] as const).filter((r) => hasLogo(b, r)).map((role) => (
          <div key={role}>
            <h3>{role === 'primary' ? 'Primary logo' : 'Secondary logo'}</h3>
            {role === 'primary' && <label className="kw-ds-text">Version<select value={variant} onChange={(e) => setVariant(e.target.value as LogoVariant)}>{LOGO_VARIANTS.map((v) => <option key={v.id} value={v.id}>{v.label}</option>)}</select></label>}
            <div className="kw-ds-lib-logos">
              {LOGO_LAYOUTS.map((l) => {
                const src = resolveLogo(b.logos[role], l.id, variant, palette);
                return src ? <Draggable key={l.id} item={{ kind: 'logo', role, layout: l.id, variant }} label={`${role} logo, ${l.label}, ${variant}`} onAdd={onAdd} className={`kw-ds-lib-logo${variant === 'light' || variant === 'white' ? ' is-dark' : ''}`}>
                  <LogoPreview src={src} palette={palette} alt="" />
                </Draggable> : null;
              })}
            </div>
          </div>
        ))}
        {b.imagery.length > 0 && <>
          <h3>Brand imagery</h3>
          <div className="kw-ds-lib-images">{b.imagery.map((img) => <Draggable key={img.id} item={{ kind: 'image', id: img.id }} label={img.name} onAdd={onAdd} className="kw-ds-lib-image"><img src={img.data} alt="" draggable={false} /></Draggable>)}</div>
        </>}
      </> : <p className="kw-ds-hint">Choose a brand profile above to use its logos, colours, fonts and images here.</p>}
    </div>
  );
}
