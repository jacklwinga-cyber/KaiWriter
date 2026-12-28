/** Font list with live preview (each name in its own font) and recently used fonts. */
import { useEffect, useMemo, useRef, useState } from 'react';
import { ChevronDown } from 'lucide-react';
import { FONT_CHOICES, LEGACY_FONTS, fontLabel, recentFonts, rememberFont, type FontChoice } from '../../../lib/fontList';

export function FontPicker({
  value,
  onChange,
  onUpload,
  extra = [],
  uploadLabel = 'Upload font…',
  width = 130,
  emptyLabel = 'Mixed fonts',
}: {
  /** What the box says when there is no font ('' value). */
  emptyLabel?: string;
  /** More fonts to list after the built-in ones (fonts imported on this device). */
  extra?: FontChoice[];
  uploadLabel?: string;
  width?: number;
  /** CSS font-family of the selection ('' when mixed). */
  value: string;
  onChange: (fontFamily: string) => void;
  /** Offer "Upload font…" (left out when not given). */
  onUpload?: () => void;
}) {
  const [open, setOpen] = useState(false);
  const [filter, setFilter] = useState('');
  const [recent, setRecent] = useState<FontChoice[]>([]);
  const rootRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      if (!rootRef.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener('mousedown', onDown);
    return () => document.removeEventListener('mousedown', onDown);
  }, [open]);

  const choose = (font: string) => {
    rememberFont(font);
    setOpen(false);
    setFilter('');
    onChange(font);
  };

  const q = filter.trim().toLowerCase();
  const matches = useMemo(() => [...FONT_CHOICES, ...extra].filter((f) => !q || f.label.toLowerCase().includes(q)), [q, extra]);
  const current = LEGACY_FONTS[value] ?? value;
  const recents = q ? [] : recent;

  const item = (f: FontChoice, key: string) => (
    <button
      key={key}
      type="button"
      role="option"
      aria-selected={f.value === current}
      onMouseDown={(e) => e.preventDefault()}
      onClick={() => choose(f.value)}
      style={{
        display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', gap: 8, width: '100%', padding: '5px 10px',
        border: 'none', borderRadius: 4, cursor: 'pointer', textAlign: 'left', color: 'inherit',
        background: f.value === current ? 'var(--bg-active, rgba(127,127,127,.2))' : 'transparent',
      }}
      onMouseEnter={(e) => { e.currentTarget.style.background = 'var(--bg-hover, rgba(127,127,127,.15))'; }}
      onMouseLeave={(e) => { e.currentTarget.style.background = f.value === current ? 'var(--bg-active, rgba(127,127,127,.2))' : 'transparent'; }}
    >
      <span style={{ fontFamily: f.value, fontSize: 15 }}>{f.label}</span>
      {f.note && <span style={{ fontSize: 10, color: 'var(--text-muted)' }}>{f.note}</span>}
    </button>
  );

  const heading = (text: string) => (
    <div style={{ fontSize: 10, textTransform: 'uppercase', letterSpacing: '0.05em', color: 'var(--text-muted)', padding: '6px 10px 2px' }}>{text}</div>
  );

  const shown = value ? ([...FONT_CHOICES, ...extra].find((f) => f.value === current)?.label ?? fontLabel(value)) : emptyLabel;
  return (
    <div ref={rootRef} style={{ position: 'relative' }} title="Choose a font, or import downloaded TTF, OTF, WOFF, WOFF2 or ZIP files">
      <button
        type="button"
        aria-label={`Font: ${shown}`}
        aria-haspopup="listbox"
        aria-expanded={open}
        title="Font"
        onMouseDown={(e) => e.preventDefault()}
        onClick={() => {
          if (!open) setRecent(recentFonts());
          setOpen((o) => !o);
        }}
        style={{
          width, display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 4,
          padding: '4px 6px', borderRadius: 6, border: '1px solid var(--border-color)', background: 'var(--bg-primary)',
          color: 'var(--text-primary)', cursor: 'pointer', fontSize: 13,
        }}
      >
        <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', fontFamily: value || undefined }}>
          {shown}
        </span>
        <ChevronDown size={12} />
      </button>
      {open && (
        <div
          style={{
            position: 'absolute', top: '100%', left: 0, zIndex: 300, width: 240, marginTop: 2, padding: 4,
            background: 'var(--bg-surface)', color: 'var(--text-primary)', border: '1px solid var(--border-color)',
            borderRadius: 8, boxShadow: '0 6px 20px rgba(0,0,0,0.25)', maxHeight: 380, overflowY: 'auto',
          }}
        >
          <input
            autoFocus
            aria-label="Search fonts"
            placeholder="Search fonts"
            value={filter}
            onChange={(e) => setFilter(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Escape') { e.preventDefault(); setOpen(false); }
              if (e.key === 'Enter' && matches[0]) choose(matches[0].value);
            }}
            style={{ width: '100%', boxSizing: 'border-box', padding: '6px 8px', marginBottom: 4, borderRadius: 4, border: '1px solid var(--border-color)', background: 'var(--bg-primary)', color: 'var(--text-primary)', fontSize: 12 }}
          />
          <div role="listbox" aria-label="Fonts">
            {recents.length > 0 && (
              <>
                {heading('Recently used')}
                {recents.map((f) => item(f, `recent-${f.value}`))}
                {heading('All fonts')}
              </>
            )}
            {matches.map((f) => item(f, f.value))}
            {!matches.length && <div style={{ padding: '6px 10px', fontSize: 12, color: 'var(--text-muted)' }}>No fonts match.</div>}
          </div>
          {onUpload && <button
            type="button"
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => { setOpen(false); onUpload(); }}
            style={{ width: '100%', marginTop: 4, padding: '6px 10px', border: 'none', borderTop: '1px solid var(--border-color)', background: 'transparent', color: 'var(--accent-primary)', cursor: 'pointer', textAlign: 'left', fontSize: 12 }}
          >
            {uploadLabel}
          </button>}
        </div>
      )}
    </div>
  );
}
