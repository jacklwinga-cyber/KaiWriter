/** Insert / edit link (Ctrl/⌘+K): text to display, address or a heading in this document, new tab. */
import { useState } from 'react';
import { Link2, X } from 'lucide-react';
import { normalizeLinkUrl, type HeadingEntry } from './linkUtils';

export function LinkDialog({
  initial,
  headings,
  onApply,
  onRemove,
  onClose,
}: {
  initial: { text: string; url: string; newTab: boolean; editing: boolean };
  headings: HeadingEntry[];
  onApply: (target: { text: string; url: string; newTab: boolean }) => void;
  onRemove: () => void;
  onClose: () => void;
}) {
  const startHeading = initial.url.startsWith('#') ? headings.find((h) => h.anchor === initial.url.slice(1)) : undefined;
  const [mode, setMode] = useState<'web' | 'place'>(startHeading ? 'place' : 'web');
  const [text, setText] = useState(initial.text);
  const [url, setUrl] = useState(startHeading ? '' : initial.url);
  const [headingKey, setHeadingKey] = useState(startHeading?.key ?? headings[0]?.key ?? '');
  const [newTab, setNewTab] = useState(initial.newTab);
  const [error, setError] = useState<string | null>(null);

  const submit = () => {
    if (mode === 'place') {
      if (!headingKey) {
        setError('This document has no headings to link to yet.');
        return;
      }
      onApply({ text, url: `heading:${headingKey}`, newTab: false });
      return;
    }
    const normalized = normalizeLinkUrl(url);
    if (!normalized) {
      setError('Enter a web address (https://…), an email address, or a phone number (tel:…).');
      return;
    }
    onApply({ text, url: normalized, newTab });
  };

  const field: React.CSSProperties = {
    width: '100%', boxSizing: 'border-box', padding: '8px 10px', borderRadius: 6, fontSize: 13,
    border: '1px solid var(--border-color)', background: 'var(--bg-primary)', color: 'var(--text-primary)',
  };
  const tab = (on: boolean): React.CSSProperties => ({
    flex: 1, padding: '6px 8px', borderRadius: 6, cursor: 'pointer', fontSize: 12, color: 'inherit',
    border: `1px solid ${on ? 'var(--brand-primary)' : 'var(--border-color)'}`, background: on ? 'var(--accent-light)' : 'transparent',
  });

  return (
    <div style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.45)', zIndex: 1000, display: 'flex', alignItems: 'center', justifyContent: 'center' }} onClick={onClose}>
      <form
        role="dialog"
        aria-label={initial.editing ? 'Edit link' : 'Insert link'}
        onClick={(e) => e.stopPropagation()}
        onKeyDown={(e) => { if (e.key === 'Escape') onClose(); }}
        onSubmit={(e) => { e.preventDefault(); submit(); }}
        style={{ width: 'min(440px, calc(100vw - 32px))', background: 'var(--bg-secondary, #fff)', color: 'var(--text-primary)', borderRadius: 10, padding: 20, boxShadow: '0 10px 40px rgba(0,0,0,0.3)', fontSize: 13 }}
      >
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
          <h2 style={{ margin: 0, fontSize: 16, display: 'flex', gap: 8, alignItems: 'center' }}><Link2 size={18} /> {initial.editing ? 'Edit link' : 'Insert link'}</h2>
          <button type="button" onClick={onClose} aria-label="Close" style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'inherit' }}><X size={18} /></button>
        </div>
        <label htmlFor="kw-link-text" style={{ display: 'block', marginBottom: 4 }}>Text to display</label>
        <input id="kw-link-text" value={text} onChange={(e) => setText(e.target.value)} style={field} placeholder="Leave empty to show the address" />
        <div style={{ display: 'flex', gap: 6, margin: '12px 0 8px' }}>
          <button type="button" style={tab(mode === 'web')} aria-pressed={mode === 'web'} onClick={() => setMode('web')}>Web or email address</button>
          <button type="button" style={tab(mode === 'place')} aria-pressed={mode === 'place'} onClick={() => setMode('place')}>Place in this document</button>
        </div>
        {mode === 'web' ? (
          <>
            <label htmlFor="kw-link-url" style={{ display: 'block', marginBottom: 4 }}>Address</label>
            <input id="kw-link-url" autoFocus value={url} onChange={(e) => { setUrl(e.target.value); setError(null); }} style={field} placeholder="https://example.com or name@example.com" />
            <label style={{ display: 'flex', gap: 6, alignItems: 'center', marginTop: 8 }}>
              <input type="checkbox" checked={newTab} onChange={(e) => setNewTab(e.target.checked)} /> Open in a new tab
            </label>
          </>
        ) : headings.length ? (
          <>
            <label htmlFor="kw-link-heading" style={{ display: 'block', marginBottom: 4 }}>Heading</label>
            <select id="kw-link-heading" value={headingKey} onChange={(e) => setHeadingKey(e.target.value)} style={field}>
              {headings.map((h) => (
                <option key={h.key} value={h.key}>{'  '.repeat(h.level - 1)}{h.text || '(empty heading)'}</option>
              ))}
            </select>
          </>
        ) : (
          <p style={{ color: 'var(--text-secondary)', margin: 0 }}>This document has no headings yet. Add a heading (Home ▸ Styles), then link to it.</p>
        )}
        {error && <p role="alert" style={{ color: 'var(--accent-error, #dc2626)', margin: '10px 0 0' }}>{error}</p>}
        <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8, marginTop: 16 }}>
          {initial.editing ? <button type="button" onClick={onRemove} style={{ ...field, width: 'auto', cursor: 'pointer', color: 'var(--accent-error, #dc2626)' }}>Remove link</button> : <span />}
          <span style={{ display: 'flex', gap: 8 }}>
            <button type="button" onClick={onClose} style={{ ...field, width: 'auto', cursor: 'pointer' }}>Cancel</button>
            <button type="submit" style={{ ...field, width: 'auto', cursor: 'pointer', background: 'var(--brand-primary)', color: '#fff', border: 'none' }}>OK</button>
          </span>
        </div>
      </form>
    </div>
  );
}
