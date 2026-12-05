import { useState } from 'react';
import { Globe, Loader2, X } from 'lucide-react';
import { useAuth } from '../../../contexts/AuthProvider';
import { ImageInsertError } from '../../../lib/imageProcessing';
import { prepareRemoteImage } from '../../../lib/remoteImages';

/** Insert ▸ Online Picture: copy a picture from a web address into the document. */
export function OnlinePictureDialog({
  onClose,
  onInsert,
}: {
  onClose: () => void;
  onInsert: (image: { src: string; altText: string }) => void;
}) {
  const { accessToken } = useAuth();
  const [url, setUrl] = useState('');
  const [alt, setAlt] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const submit = async () => {
    setBusy(true);
    setError(null);
    try {
      const image = await prepareRemoteImage(url, { accessToken });
      onInsert({ src: image.src, altText: alt.trim() || image.altText });
      onClose();
    } catch (err) {
      setError(err instanceof ImageInsertError ? err.message : 'Could not insert that picture.');
    } finally {
      setBusy(false);
    }
  };

  const field: React.CSSProperties = {
    width: '100%', boxSizing: 'border-box', padding: '8px 10px', borderRadius: 6, fontSize: 13,
    border: '1px solid var(--border-color)', background: 'var(--bg-primary)', color: 'var(--text-primary)',
  };

  return (
    <div
      style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.45)', zIndex: 1000, display: 'flex', alignItems: 'center', justifyContent: 'center' }}
      onClick={onClose}
    >
      <form
        role="dialog"
        aria-label="Insert online picture"
        onClick={(e) => e.stopPropagation()}
        onSubmit={(e) => { e.preventDefault(); void submit(); }}
        style={{ width: 'min(440px, calc(100vw - 32px))', background: 'var(--bg-secondary, #fff)', color: 'var(--text-primary)', borderRadius: 10, padding: 20, boxShadow: '0 10px 40px rgba(0,0,0,0.3)' }}
      >
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
          <h2 style={{ margin: 0, fontSize: 16, display: 'flex', gap: 8, alignItems: 'center' }}><Globe size={18} /> Online picture</h2>
          <button type="button" onClick={onClose} aria-label="Close" style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'inherit' }}><X size={18} /></button>
        </div>
        <label htmlFor="kw-online-url" style={{ display: 'block', fontSize: 13, marginBottom: 4 }}>Picture address</label>
        <input id="kw-online-url" type="url" required autoFocus placeholder="https://example.com/photo.jpg" value={url} onChange={(e) => setUrl(e.target.value)} style={field} />
        <label htmlFor="kw-online-alt" style={{ display: 'block', fontSize: 13, margin: '12px 0 4px' }}>Alt text (optional)</label>
        <input id="kw-online-alt" value={alt} onChange={(e) => setAlt(e.target.value)} placeholder="Describe the picture" style={field} />
        <p style={{ fontSize: 12, color: 'var(--text-secondary)', margin: '10px 0 0', lineHeight: 1.4 }}>
          KaiWriter copies the picture into your document. If the site doesn’t allow that, it’s fetched through KaiWriter’s server
          (signed-in users). Use pictures you have the right to use.
        </p>
        {error && <p role="alert" style={{ color: 'var(--accent-error, #dc2626)', fontSize: 13, margin: '10px 0 0' }}>{error}</p>}
        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8, marginTop: 16 }}>
          <button type="button" onClick={onClose} style={{ ...field, width: 'auto', cursor: 'pointer' }}>Cancel</button>
          <button type="submit" disabled={busy || !url.trim()} style={{ ...field, width: 'auto', cursor: 'pointer', background: 'var(--brand-primary)', color: '#fff', border: 'none', display: 'flex', gap: 6, alignItems: 'center' }}>
            {busy && <Loader2 size={14} className="spin" />} {busy ? 'Copying…' : 'Insert'}
          </button>
        </div>
      </form>
    </div>
  );
}
