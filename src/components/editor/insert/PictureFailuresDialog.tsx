import { useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import { PICTURE_ACCEPT } from '../../../lib/imageImport';
import type { PictureFailure } from './insertPictureFiles';

/** What the person can do about each kind of problem. */
function advice(failure: PictureFailure): string {
  const name = failure.file.name.toLowerCase();
  if (/\.(heic|heif)$/.test(name)) return 'Open KaiWriter in Safari, or export the photo as JPEG, then choose it again.';
  if (/\.(dng|nef|cr2|cr3|arw|orf|rw2|raf|pef|srw)$/.test(name)) return 'Export the photo as JPEG from your photo app, then choose it again.';
  if (/\.svg$/.test(name)) return 'Export the drawing as PNG, then choose it again.';
  if (failure.file.size > 150 * 1024 * 1024) return 'Make the file smaller, or export it as JPEG.';
  return 'Try again, or export the picture as JPEG or PNG and choose that instead.';
}

/**
 * Lists the pictures that could not be inserted, with the reason and what to
 * do, so none goes missing without the person knowing.
 */
export function PictureFailuresDialog({ failures, inserted, onRetry, onReplace, onClose }: {
  failures: PictureFailure[];
  inserted: number;
  onRetry: (files: File[]) => void;
  onReplace: (files: File[]) => void;
  onClose: () => void;
}) {
  const first = useRef<HTMLButtonElement>(null);
  const input = useRef<HTMLInputElement>(null);
  useEffect(() => { first.current?.focus(); }, []);
  const count = failures.length;
  return createPortal(
    <div className="kw-overlay" onKeyDown={(e) => { if (e.key === 'Escape') onClose(); }}>
      <section className="kw-dialog" role="alertdialog" aria-modal="true" aria-labelledby="picture-failures-title" aria-describedby="picture-failures-summary" style={{ maxWidth: 560 }}>
        <header><h2 id="picture-failures-title">{count === 1 ? '1 picture was not inserted' : `${count} pictures were not inserted`}</h2><button onClick={onClose} aria-label="Close">×</button></header>
        <p id="picture-failures-summary">{inserted ? `${inserted} other picture${inserted === 1 ? ' was' : 's were'} inserted. ` : ''}Nothing else was changed in your document.</p>
        <ul aria-label="Pictures not inserted" style={{ maxHeight: 280, overflow: 'auto', paddingLeft: 18 }}>
          {failures.map((f, i) => (
            <li key={`${f.file.name}-${i}`}>
              <strong>{f.file.name || 'Pasted picture'}</strong>
              <div>{f.reason}</div>
              {!/export|safari/i.test(f.reason) && <small style={{ color: 'var(--text-secondary)' }}>{advice(f)}</small>}
            </li>
          ))}
        </ul>
        <input ref={input} type="file" hidden multiple accept={PICTURE_ACCEPT} onChange={(e) => { const files = [...(e.target.files ?? [])]; e.target.value = ''; if (files.length) onReplace(files); }} />
        <footer style={{ display: 'flex', gap: 8, flexWrap: 'wrap', justifyContent: 'flex-end' }}>
          <button onClick={onClose}>Close</button>
          <button onClick={() => input.current?.click()}>Choose other files…</button>
          <button ref={first} className="kw-primary" onClick={() => onRetry(failures.map((f) => f.file))}>Try again</button>
        </footer>
      </section>
    </div>,
    document.body,
  );
}
