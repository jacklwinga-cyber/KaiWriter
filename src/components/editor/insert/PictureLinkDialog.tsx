import { useState } from 'react';
import { createPortal } from 'react-dom';
import { normalizeLinkUrl } from '../links/linkUtils';

/** Word's Hyperlink… for a picture: a web address, an email address or a phone number. */
export function PictureLinkDialog({ initial, onApply, onRemove, onClose }: {
  initial: string;
  onApply: (url: string) => void;
  onRemove: () => void;
  onClose: () => void;
}) {
  const [url, setUrl] = useState(initial);
  const [error, setError] = useState('');
  const submit = () => {
    const normalized = normalizeLinkUrl(url);
    if (!normalized || normalized.startsWith('#')) { setError('Enter a web address (example.com), an email address, or a phone number (tel:…).'); return; }
    onApply(normalized);
  };
  return createPortal(
    <div className="kw-overlay" onKeyDown={(e) => { if (e.key === 'Escape') { e.preventDefault(); onClose(); } }}>
      <form className="kw-dialog" role="dialog" aria-modal="true" aria-labelledby="picture-link-title" style={{ maxWidth: 440 }}
        onSubmit={(e) => { e.preventDefault(); submit(); }}>
        <header><h2 id="picture-link-title">{initial ? 'Edit Hyperlink' : 'Insert Hyperlink'}</h2><button type="button" onClick={onClose} aria-label="Close">×</button></header>
        <label className="kw-field">Address
          <input autoFocus value={url} onChange={(e) => { setUrl(e.target.value); setError(''); }} placeholder="https://example.com or name@example.com" />
        </label>
        <p style={{ color: 'var(--text-secondary)', marginTop: 6 }}>In the document, Ctrl+click (⌘+click) the picture to open the link. It also works in Word and in PDFs made from this document where the reader supports links.</p>
        {error && <p role="alert">{error}</p>}
        <footer style={{ display: 'flex', gap: 8, justifyContent: 'flex-end' }}>
          {initial && <button type="button" onClick={onRemove} style={{ marginRight: 'auto' }}>Remove Link</button>}
          <button type="button" onClick={onClose}>Cancel</button>
          <button type="submit" className="kw-primary">OK</button>
        </footer>
      </form>
    </div>,
    document.body,
  );
}
