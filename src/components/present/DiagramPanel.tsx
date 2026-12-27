/** Inserting and editing diagrams. The items are typed by the user; new diagrams hold plain placeholders. */
import { useEffect, useState } from 'react';
import { drawDataBlock, makeDataBlock, PALETTE } from '../../lib/design/dataBlock';
import { DIAGRAM_LAYOUTS, diagramFromText, diagramToText, newDiagram, type DiagramData, type DiagramLayout } from '../../lib/design/diagrams';
import type { GroupNode } from '../../lib/design/model';

interface InsertProps { accent: string; font: string; size: { w: number; h: number }; add: (g: GroupNode) => void }
/** The “Diagrams” part of the Insert panel. */
export function DiagramInsert({ accent, font, size, add }: InsertProps) {
  const palette = [accent, ...PALETTE.filter((c) => c.toUpperCase() !== accent.toUpperCase())];
  const box = { x: size.w * 0.1, y: size.h * 0.24, w: size.w * 0.8, h: size.h * 0.64 };
  return (
    <div className="kw-ds-panel-body kw-kp-data-insert">
      <h3>Diagrams</h3>
      <div className="kw-kp-data-grid">
        {DIAGRAM_LAYOUTS.map((l) => (
          <button key={l.id} type="button" title={l.hint} aria-label={`Insert a ${l.label.toLowerCase()} diagram`}
            onClick={() => add(makeDataBlock(newDiagram(l.id, accent, font, palette), box, `${l.label} diagram`))}>{l.label}</button>
        ))}
      </div>
      <p className="kw-ds-hint">Diagrams stay editable: change the words, add or remove items, or switch the layout. They start with placeholders for your own text.</p>
    </div>
  );
}

type Block = GroupNode & { data: DiagramData };
interface EditProps { g: Block; update: (g: GroupNode) => void }
export function DiagramEditor({ g, update }: EditProps) {
  const d = g.data;
  const set = (data: DiagramData) => update(drawDataBlock({ ...g, data }));
  const layout = DIAGRAM_LAYOUTS.find((l) => l.id === d.layout) ?? DIAGRAM_LAYOUTS[0];
  const [text, setText] = useState(() => diagramToText(d));
  // Keep the box in step when the diagram changes elsewhere (undo, another selection).
  const [seen, setSeen] = useState(g.id + JSON.stringify(d.items));
  const key = g.id + JSON.stringify(d.items);
  if (key !== seen) { setSeen(key); if (JSON.stringify(diagramFromText(text, d.layout)) !== JSON.stringify(d.items)) setText(diagramToText(d)); }
  const items = diagramFromText(text, d.layout);
  const tooFew = items.length < layout.min, tooMany = items.length > layout.max;
  useEffect(() => {
    if (!items.length || JSON.stringify(items) === JSON.stringify(d.items)) return;
    const t = window.setTimeout(() => set({ ...d, items }), 250);
    return () => window.clearTimeout(t);
  });
  return (
    <div className="kw-ds-props kw-kp-props kw-kp-data kw-kp-diagram">
      <h3>Diagram</h3>
      <label className="kw-kp-field">Layout
        <select aria-label="Diagram layout" value={d.layout} onChange={(e) => {
          const next = e.target.value as DiagramLayout;
          const kept = diagramFromText(text, next);
          set({ ...d, layout: next, items: kept.length ? kept : d.items });
        }}>
          {DIAGRAM_LAYOUTS.map((l) => <option key={l.id} value={l.id}>{l.label}</option>)}
        </select>
      </label>
      <label className="kw-kp-field">Items, one per line
        <textarea aria-label="Diagram items, one per line" rows={Math.min(10, Math.max(4, text.split('\n').length + 1))} value={text}
          onKeyDown={(e) => {
            if (e.key !== 'Tab' || d.layout !== 'hierarchy') return;
            e.preventDefault();
            const el = e.currentTarget, start = el.value.lastIndexOf('\n', el.selectionStart - 1) + 1;
            const next = e.shiftKey ? el.value.slice(0, start) + el.value.slice(start).replace(/^\t/, '') : el.value.slice(0, start) + '\t' + el.value.slice(start);
            setText(next);
          }}
          onChange={(e) => setText(e.target.value)} />
      </label>
      <p className="kw-ds-hint">{layout.hint} {d.layout !== 'hierarchy' && d.layout !== 'comparison' ? 'Add detail after a dash: “Plan — agree the scope”.' : ''}</p>
      {(tooFew || tooMany) && <p className="kw-kp-warn" role="status">{tooFew ? `This layout needs at least ${layout.min} items.` : `This layout shows up to ${layout.max} items; the rest are kept but not drawn clearly. Try another layout or split the slide.`}</p>}
      <div className="kw-kp-row">
        <label className="kw-kp-field">Colour<input type="color" value={d.accent} aria-label="Diagram colour" onChange={(e) => set({ ...d, accent: e.target.value.toUpperCase() })} /></label>
        <label className="kw-kp-tick"><input type="checkbox" checked={d.colourful} onChange={(e) => set({ ...d, colourful: e.target.checked })} /> A different colour for each item</label>
      </div>
      <p className="kw-ds-hint">Drag the corners on the slide to resize; it redraws to fit. PowerPoint files get it as separate shapes and text you can still edit.</p>
    </div>
  );
}
