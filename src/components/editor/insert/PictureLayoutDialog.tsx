import { useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import type { PicturesPerRow } from './insertPictureFiles';

const CHOICES: Array<{ perRow: PicturesPerRow; title: string; hint: string }> = [
  { perRow: 1, title: 'One per line', hint: 'Large pictures, one under another' },
  { perRow: 2, title: 'Two per row', hint: 'Side by side, about four to a page' },
  { perRow: 3, title: 'Three per row', hint: 'Small pictures in a tidy grid' },
];

/** Mini preview of the layout: grey boxes in rows. */
function Preview({ perRow }: { perRow: PicturesPerRow }) {
  return (
    <div aria-hidden="true" style={{ display: 'grid', gridTemplateColumns: `repeat(${perRow}, 1fr)`, gap: 3, width: 54, padding: 4, background: '#fff', borderRadius: 3, flex: '0 0 auto' }}>
      {Array.from({ length: perRow === 1 ? 2 : perRow * 2 }, (_, i) => <div key={i} style={{ height: perRow === 1 ? 18 : perRow === 2 ? 14 : 10, background: '#9aa7b8', borderRadius: 1 }} />)}
    </div>
  );
}

/** Asks how several pictures picked at once should be laid out on the page. */
export function PictureLayoutDialog({ count, onChoose, onCancel }: { count: number; onChoose: (perRow: PicturesPerRow) => void; onCancel: () => void }) {
  const first = useRef<HTMLButtonElement>(null);
  useEffect(() => { first.current?.focus(); }, []);
  return createPortal(
    <div className="kw-overlay" onKeyDown={(e) => { if (e.key === 'Escape') onCancel(); }}>
      <section className="kw-dialog" role="dialog" aria-modal="true" aria-labelledby="picture-layout-title" style={{ maxWidth: 420 }}>
        <header><h2 id="picture-layout-title">Insert {count} pictures</h2><button onClick={onCancel} aria-label="Cancel">×</button></header>
        <p>How should they be arranged on the page? You can still move, resize and crop each one afterwards.</p>
        <div role="group" aria-label="Layout" style={{ display: 'grid', gap: 8 }}>
          {CHOICES.map((c, i) => (
            <button key={c.perRow} ref={i === 1 ? first : undefined} type="button" onClick={() => onChoose(c.perRow)}
              style={{ display: 'flex', alignItems: 'center', gap: 12, padding: '10px 12px', textAlign: 'left', border: '1px solid var(--border-color)', borderRadius: 8, background: 'var(--bg-surface)', color: 'inherit', cursor: 'pointer' }}>
              <Preview perRow={c.perRow} />
              <span><strong style={{ display: 'block' }}>{c.title}</strong><small style={{ color: 'var(--text-secondary)' }}>{c.hint}</small></span>
            </button>
          ))}
        </div>
        <footer><button onClick={onCancel}>Cancel</button></footer>
      </section>
    </div>,
    document.body,
  );
}
