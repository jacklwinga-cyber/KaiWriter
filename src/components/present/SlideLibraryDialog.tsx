/** Ready-made slides to add to this presentation, shown in its own colours, fonts and size. */
import { useMemo } from 'react';
import type { TextNode } from '../../lib/design/model';
import type { Presentation } from '../../lib/present/model';
import { SLIDE_LIBRARY, filledSlide } from '../../lib/present/templates';
import { SlideThumb } from './SlideThumb';

const GROUPS = ['Openings', 'Story', 'Evidence', 'Plans', 'People', 'Closings'] as const;

export function SlideLibraryDialog({ p, fit, onAdd, onClose }: { p: Presentation; fit: (n: TextNode) => TextNode; onAdd: (id: string) => void; onClose: () => void }) {
  const previews = useMemo(() => new Map(SLIDE_LIBRARY.map((s) => [s.id, filledSlide(p, s.layout, s.fill, s.name, fit).artboard])), [p.theme, p.size]); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <div className="kw-kp-modal" onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }} onKeyDown={(e) => { if (e.key === 'Escape') onClose(); }}>
      <div className="kw-kp-dialog kw-kp-tpl-preview" role="dialog" aria-modal="true" aria-labelledby="kw-kp-lib-title">
        <h2 id="kw-kp-lib-title">Ready-made slides</h2>
        <p className="kw-ds-hint">Added after the current slide, in this presentation’s colours, fonts and size. Replace the [bracketed] text with your own.</p>
        {GROUPS.map((g) => (
          <section key={g} aria-label={g}>
            <h3>{g}</h3>
            <ul className="kw-kp-tpl-slides">
              {SLIDE_LIBRARY.filter((s) => s.group === g).map((s) => (
                <li key={s.id}>
                  <button type="button" onClick={() => onAdd(s.id)} aria-label={`Add a ${s.name} slide`} title={s.hint}>
                    <SlideThumb slide={previews.get(s.id)!} label="" />
                    <b>{s.name}</b><small>{s.hint}</small>
                  </button>
                </li>
              ))}
            </ul>
          </section>
        ))}
        <div className="kw-kp-dialog-buttons"><button type="button" onClick={onClose}>Close</button></div>
      </div>
    </div>
  );
}
