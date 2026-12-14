/** Modify Style / New Style, as in Word: name, based on, following paragraph, font and paragraph settings, with a preview. */
import { useState } from 'react';
import { createPortal } from 'react-dom';
import { X } from 'lucide-react';
import { previewLook } from './useDocumentStyles';
import { cssToReact } from './cssToReact';
import { FontPicker } from '../ribbon/FontPicker';
import { FONT_SIZES } from '../../../lib/fontList';
import { stylePropsToCss, type StyleBlock, type StyleDef, type StyleProps, type StyleSheet } from '../../../lib/documentStyles';

const BLOCK_LABELS: Record<StyleBlock, string> = {
  p: 'Paragraph', h1: 'Heading 1', h2: 'Heading 2', h3: 'Heading 3', h4: 'Heading 4', h5: 'Heading 5', h6: 'Heading 6', quote: 'Quote',
};

export function StyleDialog({
  sheet,
  initial,
  inherited,
  isNew,
  onSave,
  onClose,
}: {
  sheet: StyleSheet;
  initial: StyleDef;
  /** What the style shows before its own settings (its "based on" chain), for the preview. */
  inherited: (basedOn: string | null) => StyleProps;
  isNew: boolean;
  onSave: (def: StyleDef) => void;
  onClose: () => void;
}) {
  const [def, setDef] = useState<StyleDef>(initial);
  const [error, setError] = useState<string | null>(null);
  const props = def.props;
  const setProps = (patch: Partial<StyleProps>) => setDef((d) => {
    const next = { ...d.props, ...patch };
    for (const k of Object.keys(next) as (keyof StyleProps)[]) if (next[k] === undefined || (next[k] as unknown) === '') delete next[k];
    return { ...d, props: next };
  });
  const toggle = (key: 'bold' | 'italic' | 'underline') => setProps({ [key]: props[key] ? undefined : true });

  const field: React.CSSProperties = { padding: '6px 8px', borderRadius: 6, border: '1px solid var(--border-color)', background: 'var(--bg-primary)', color: 'var(--text-primary)', fontSize: 13 };
  const numberField = (key: 'spaceBeforePt' | 'spaceAfterPt' | 'indentLeftPt' | 'firstLinePt', label: string) => (
    <label style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
      {label}
      <input type="number" step={1} min={key === 'firstLinePt' || key === 'indentLeftPt' ? -200 : 0} max={400} placeholder="–"
        value={props[key] ?? ''} aria-label={`${label} (pt)`}
        onChange={(e) => setProps({ [key]: e.target.value === '' ? undefined : Number(e.target.value) })}
        style={{ ...field, width: 80 }} />
    </label>
  );
  const others = sheet.styles.filter((s) => s.id !== def.id);
  const preview = previewLook({ ...inherited(def.basedOn), ...props });

  const submit = () => {
    const name = def.name.trim();
    if (!name) return setError('Give the style a name.');
    if (sheet.styles.some((s) => s.id !== def.id && s.name.toLowerCase() === name.toLowerCase())) return setError('There’s already a style with that name.');
    onSave({ ...def, name });
  };

  return createPortal(
    <div style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.45)', zIndex: 1000, display: 'flex', alignItems: 'center', justifyContent: 'center' }} onClick={onClose}>
      <form
        role="dialog"
        aria-label={isNew ? 'New style' : 'Modify style'}
        onClick={(e) => e.stopPropagation()}
        onKeyDown={(e) => { if (e.key === 'Escape') onClose(); }}
        onSubmit={(e) => { e.preventDefault(); submit(); }}
        style={{ width: 'min(520px, calc(100vw - 32px))', maxHeight: 'calc(100vh - 32px)', overflowY: 'auto', background: 'var(--bg-surface)', color: 'var(--text-primary)', borderRadius: 10, padding: 20, boxShadow: '0 10px 40px rgba(0,0,0,0.3)', fontSize: 13, display: 'flex', flexDirection: 'column', gap: 14 }}
      >
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <h2 style={{ margin: 0, fontSize: 16 }}>{isNew ? 'New style' : `Modify style: ${initial.name}`}</h2>
          <button type="button" onClick={onClose} aria-label="Close" style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'inherit' }}><X size={18} /></button>
        </div>
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
          <label style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
            Name
            <input value={def.name} disabled={def.builtIn} autoFocus={isNew} onChange={(e) => { setError(null); setDef({ ...def, name: e.target.value }); }} style={field} maxLength={60} />
          </label>
          <label style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
            Paragraph type
            <select value={def.block} disabled={def.builtIn} onChange={(e) => setDef({ ...def, block: e.target.value as StyleBlock })} style={field}>
              {(Object.keys(BLOCK_LABELS) as StyleBlock[]).map((b) => <option key={b} value={b}>{BLOCK_LABELS[b]}</option>)}
            </select>
          </label>
          <label style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
            Based on
            <select value={def.basedOn ?? ''} disabled={def.id === 'Normal'} onChange={(e) => setDef({ ...def, basedOn: e.target.value || null })} style={field}>
              {def.id === 'Normal' && <option value="">(none)</option>}
              {others.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
            </select>
          </label>
          <label style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
            Style for following paragraph
            <select value={def.next ?? ''} onChange={(e) => setDef({ ...def, next: e.target.value || null })} style={field}>
              <option value="">{def.name || 'This style'} (same)</option>
              {others.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
            </select>
          </label>
        </div>

        <fieldset style={{ border: '1px solid var(--border-color)', borderRadius: 8, padding: '8px 12px', display: 'flex', flexWrap: 'wrap', gap: 10, alignItems: 'flex-end' }}>
          <legend style={{ padding: '0 4px' }}>Font</legend>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
            <span>Font</span>
            <FontPicker value={props.font ?? ''} emptyLabel="(Default font)" onChange={(font) => setProps({ font: font || undefined })} />
          </div>
          <label style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
            Size
            <select value={props.sizePt ? String(props.sizePt) : ''} onChange={(e) => setProps({ sizePt: e.target.value ? Number(e.target.value) : undefined })} style={{ ...field, width: 76 }}>
              <option value="">–</option>
              {props.sizePt && !FONT_SIZES.includes(String(props.sizePt)) && <option value={String(props.sizePt)}>{props.sizePt}</option>}
              {FONT_SIZES.map((v) => <option key={v} value={v}>{v}</option>)}
            </select>
          </label>
          <div role="group" aria-label="Font style" style={{ display: 'flex', gap: 4 }}>
            {(['bold', 'italic', 'underline'] as const).map((k) => (
              <button key={k} type="button" aria-pressed={Boolean(props[k])} onClick={() => toggle(k)} title={k[0].toUpperCase() + k.slice(1)}
                style={{ ...field, width: 34, cursor: 'pointer', fontWeight: k === 'bold' ? 700 : 400, fontStyle: k === 'italic' ? 'italic' : 'normal', textDecoration: k === 'underline' ? 'underline' : 'none', background: props[k] ? 'var(--bg-hover)' : field.background }}>
                {k[0].toUpperCase()}
              </button>
            ))}
          </div>
          <label style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
            Colour
            <span style={{ display: 'flex', gap: 4, alignItems: 'center' }}>
              <input type="color" aria-label="Font colour" value={props.color ?? '#000000'} onChange={(e) => setProps({ color: e.target.value })} style={{ width: 36, height: 30, padding: 0, border: 'none', background: 'none' }} />
              {props.color && <button type="button" onClick={() => setProps({ color: undefined })} style={{ ...field, padding: '4px 6px', cursor: 'pointer' }}>Automatic</button>}
            </span>
          </label>
        </fieldset>

        <fieldset style={{ border: '1px solid var(--border-color)', borderRadius: 8, padding: '8px 12px', display: 'flex', flexWrap: 'wrap', gap: 10, alignItems: 'flex-end' }}>
          <legend style={{ padding: '0 4px' }}>Paragraph</legend>
          <label style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
            Alignment
            <select value={props.align ?? ''} onChange={(e) => setProps({ align: (e.target.value || undefined) as StyleProps['align'] })} style={field}>
              <option value="">–</option>
              <option value="left">Left</option>
              <option value="center">Centre</option>
              <option value="right">Right</option>
              <option value="justify">Justify</option>
            </select>
          </label>
          <label style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
            Line spacing
            <select value={props.lineHeight ? String(props.lineHeight) : ''} onChange={(e) => setProps({ lineHeight: e.target.value ? Number(e.target.value) : undefined })} style={field}>
              <option value="">–</option>
              {['1', '1.15', '1.5', '2', '2.5', '3'].map((v) => <option key={v} value={v}>{v}</option>)}
              {props.lineHeight && !['1', '1.15', '1.5', '2', '2.5', '3'].includes(String(props.lineHeight)) && <option value={String(props.lineHeight)}>{props.lineHeight}</option>}
            </select>
          </label>
          {numberField('spaceBeforePt', 'Before')}
          {numberField('spaceAfterPt', 'After')}
          {numberField('indentLeftPt', 'Indent')}
          {numberField('firstLinePt', 'First line')}
        </fieldset>

        <div aria-label="Preview" style={{ border: '1px solid var(--border-color)', borderRadius: 8, padding: 12, minHeight: 56, overflow: 'hidden', background: 'var(--bg-paper)' }}>
          <div style={cssToReact(stylePropsToCss({ ...preview, sizePt: preview.sizePt ? Math.min(preview.sizePt, 28) : undefined }))}>
            {def.name || 'Style'}: the quick brown fox jumps over the lazy dog.
          </div>
        </div>
        {error && <p role="alert" style={{ margin: 0, color: 'var(--accent-error, #dc2626)' }}>{error}</p>}
        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
          <button type="button" onClick={onClose} style={{ ...field, cursor: 'pointer' }}>Cancel</button>
          <button type="submit" style={{ ...field, cursor: 'pointer', background: 'var(--brand-primary)', color: '#fff', border: 'none' }}>OK</button>
        </div>
      </form>
    </div>,
    document.body,
  );
}
