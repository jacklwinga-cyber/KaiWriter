/** Font dialog (Ctrl+D, as in Word): font, size, effects and character spacing, with a preview. */
import { useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useDialogFocus } from '../useDialogFocus';
import { loadFontFile } from './customFont';
import { X } from 'lucide-react';
import { FontPicker } from '../ribbon/FontPicker';
import { FONT_SIZES } from '../../../lib/fontList';

export interface FontSettings {
  family: string;
  /** Pixels, as the size box shows, '' = leave as is. */
  size: string;
  bold: boolean;
  italic: boolean;
  underline: boolean;
  strikethrough: boolean;
  superscript: boolean;
  subscript: boolean;
  smallCaps: boolean;
  allCaps: boolean;
  /** Points; positive = expanded, negative = condensed. */
  spacing: number;
}

export function FontDialog({
  initial,
  onApply,
  onClose,
  focusSize = false,
}: {
  initial: FontSettings;
  /** Start in the Size box (Ctrl+Shift+P). */
  focusSize?: boolean;
  onApply: (settings: FontSettings) => void;
  onClose: () => void;
}) {
  const [s, setS] = useState(initial);
  const formRef = useRef<HTMLFormElement>(null);
  useDialogFocus(formRef, onClose);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const set = (patch: Partial<FontSettings>) => setS((prev) => ({ ...prev, ...patch }));
  const spacingKind = s.spacing > 0 ? 'expanded' : s.spacing < 0 ? 'condensed' : 'normal';

  const field: React.CSSProperties = { padding: '6px 8px', borderRadius: 6, border: '1px solid var(--border-color)', background: 'var(--bg-primary)', color: 'var(--text-primary)', fontSize: 13 };
  const check = (key: keyof FontSettings, label: string, extra?: Partial<FontSettings>) => (
    <label style={{ display: 'flex', gap: 6, alignItems: 'center', cursor: 'pointer' }}>
      <input type="checkbox" checked={Boolean(s[key])} onChange={(e) => set({ [key]: e.target.checked, ...(e.target.checked ? extra : {}) })} />
      {label}
    </label>
  );

  const preview: React.CSSProperties = {
    fontFamily: s.family || undefined,
    fontSize: s.size ? `${Math.min(Number(s.size), 48)}px` : undefined,
    fontWeight: s.bold ? 700 : 400,
    fontStyle: s.italic ? 'italic' : 'normal',
    textDecorationLine: [s.underline && 'underline', s.strikethrough && 'line-through'].filter(Boolean).join(' ') || 'none',
    fontVariant: s.smallCaps ? 'small-caps' : 'normal',
    textTransform: s.allCaps ? 'uppercase' : 'none',
    letterSpacing: s.spacing ? `${s.spacing}pt` : 'normal',
  };

  return createPortal(
    <div style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.45)', zIndex: 1000, display: 'flex', alignItems: 'center', justifyContent: 'center' }} onClick={onClose}>
      <form
        ref={formRef}
        role="dialog"
        aria-modal="true"
        aria-label="Font"
        onClick={(e) => e.stopPropagation()}
        onSubmit={(e) => { e.preventDefault(); onApply(s); }}
        style={{ width: 'min(460px, calc(100vw - 32px))', background: 'var(--bg-surface)', color: 'var(--text-primary)', borderRadius: 10, padding: 20, boxShadow: '0 10px 40px rgba(0,0,0,0.3)', fontSize: 13, display: 'flex', flexDirection: 'column', gap: 14 }}
      >
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <h2 style={{ margin: 0, fontSize: 16 }}>Font</h2>
          <button type="button" onClick={onClose} aria-label="Close" style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'inherit' }}><X size={18} /></button>
        </div>
        <div style={{ display: 'flex', gap: 12, alignItems: 'flex-end' }}>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
            <span>Font</span>
            <FontPicker value={s.family} onChange={(family) => set({ family })} onUpload={() => fileRef.current?.click()} />
            <input ref={fileRef} type="file" accept=".ttf,.otf,.woff,.woff2" hidden onChange={(e) => {
              const file = e.target.files?.[0];
              e.target.value = '';
              if (!file) return;
              setUploadError(null);
              loadFontFile(file).then((family) => set({ family }), () => setUploadError('That font file couldn’t be read.'));
            }} />
          </div>
          <label style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
            Size
            <select value={s.size} onChange={(e) => set({ size: e.target.value })} style={{ ...field, width: 80 }} autoFocus={focusSize}>
              {!s.size && <option value="">–</option>}
              {s.size && !FONT_SIZES.includes(s.size) && <option value={s.size}>{s.size}</option>}
              {FONT_SIZES.map((v) => <option key={v} value={v}>{v}</option>)}
            </select>
          </label>
        </div>
        {uploadError && <p role="alert" style={{ margin: 0, color: 'var(--accent-error, #dc2626)' }}>{uploadError}</p>}
        <fieldset style={{ border: '1px solid var(--border-color)', borderRadius: 8, padding: '8px 12px', display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 6 }}>
          <legend style={{ padding: '0 4px' }}>Effects</legend>
          {check('bold', 'Bold')}
          {check('italic', 'Italic')}
          {check('underline', 'Underline')}
          {check('strikethrough', 'Strikethrough')}
          {check('superscript', 'Superscript', { subscript: false })}
          {check('subscript', 'Subscript', { superscript: false })}
          {check('smallCaps', 'Small caps', { allCaps: false })}
          {check('allCaps', 'All caps', { smallCaps: false })}
        </fieldset>
        <fieldset style={{ border: '1px solid var(--border-color)', borderRadius: 8, padding: '8px 12px', display: 'flex', gap: 12, alignItems: 'center', flexWrap: 'wrap' }}>
          <legend style={{ padding: '0 4px' }}>Character spacing</legend>
          <label style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
            Spacing
            <select
              value={spacingKind}
              onChange={(e) => set({ spacing: e.target.value === 'normal' ? 0 : (e.target.value === 'expanded' ? 1 : -1) * (Math.abs(s.spacing) || 1) })}
              style={field}
            >
              <option value="normal">Normal</option>
              <option value="expanded">Expanded</option>
              <option value="condensed">Condensed</option>
            </select>
          </label>
          <label style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
            By
            <input
              type="number"
              min={0}
              max={20}
              step={0.1}
              disabled={spacingKind === 'normal'}
              aria-label="Spacing in points"
              value={Math.abs(s.spacing)}
              onChange={(e) => {
                const n = Math.min(20, Math.max(0, Number(e.target.value) || 0));
                set({ spacing: spacingKind === 'condensed' ? -n : n });
              }}
              style={{ ...field, width: 70 }}
            />
            pt
          </label>
        </fieldset>
        <div aria-label="Preview" style={{ border: '1px solid var(--border-color)', borderRadius: 8, padding: 12, minHeight: 48, display: 'flex', alignItems: 'center', justifyContent: 'center', overflow: 'hidden', background: 'var(--bg-paper)' }}>
          <span style={preview}>
            AaBbYyZz
            {s.superscript && <sup>2</sup>}
            {s.subscript && <sub>2</sub>}
          </span>
        </div>
        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
          <button type="button" onClick={onClose} style={{ ...field, cursor: 'pointer' }}>Cancel</button>
          <button type="submit" style={{ ...field, cursor: 'pointer', background: 'var(--brand-primary)', color: '#fff', border: 'none' }}>OK</button>
        </div>
      </form>
    </div>,
    document.body,
  );
}
