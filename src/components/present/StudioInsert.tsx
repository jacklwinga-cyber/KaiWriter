/** Insert ▸ From KaiStudio: a saved KaiStudio design placed on the slide as an editable group. */
import { useState } from 'react';
import type { Design, GroupNode } from '../../lib/design/model';
import type { SlideSize } from '../../lib/present/model';
import { artboardAsGroup, studioArtboards } from '../../lib/present/studioAssets';
import { SlideThumb } from './SlideThumb';

export function StudioInsert({ size, add, status }: { size: SlideSize; add: (g: GroupNode) => void; status: (m: string) => void }) {
  const [designs, setDesigns] = useState<Design[] | null>(null);
  const load = () => {
    if (designs) return;
    import('../../lib/design/designStore').then((m) => m.listSavedDesigns()).then(setDesigns, () => { setDesigns([]); status('Could not read KaiStudio designs from this device.'); });
  };
  const items = designs ? studioArtboards(designs).slice(0, 60) : [];
  const box = { x: size.w * 0.15, y: size.h * 0.2, w: size.w * 0.7, h: size.h * 0.65 };
  return (
    <details className="kw-ds-panel-body kw-kp-studio" onToggle={(e) => { if ((e.target as HTMLDetailsElement).open) load(); }}>
      <summary><h3>From KaiStudio</h3></summary>
      {designs === null ? <p role="status">Loading…</p> : !items.length ? <p className="kw-ds-hint">No KaiStudio designs in this workspace yet. Designs you save in KaiStudio appear here.</p> : (
        <ul className="kw-kp-studio-list">
          {items.map(({ design, artboard }) => {
            const label = design.artboards.length > 1 ? `${design.name} – ${artboard.name}` : design.name;
            return (
              <li key={`${design.id}:${artboard.id}`}>
                <button type="button" aria-label={`Insert ${label} from KaiStudio`} onClick={() => {
                  const g = artboardAsGroup(artboard, label, box);
                  if (!g) { status('That design has nothing on it to insert.'); return; }
                  add(g); status(`Added ${label} as an editable group. Double-click into it to change a shape; the KaiStudio design is not changed.`);
                }}>
                  <SlideThumb slide={artboard} label="" />
                  <span>{label}</span>
                </button>
              </li>
            );
          })}
        </ul>
      )}
      <p className="kw-ds-hint">A copy is placed on the slide: every shape and text stays editable.</p>
    </details>
  );
}
