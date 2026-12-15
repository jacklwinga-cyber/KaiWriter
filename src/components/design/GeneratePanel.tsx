/** KaiStudio procedural drawing tools: generate editable stars, clouds, mountains, plants, patterns and light. */
import { useState } from 'react';
import { findNode, type Box } from '../../lib/design/model';
import { GENERATOR_LABELS, generate, type GeneratorKind, type PatternKind } from '../../lib/design/procedural';
import { ColourField } from './StylePanels';
import type { EditorApi } from './editorTypes';

const DEFAULT_COLOURS: Record<GeneratorKind, [string, string]> = {
  stars: ['#FFF7ED', '#FDE68A'], particles: ['#99F6E4', '#F0ABFC'], clouds: ['#F9D5E5', '#FFFFFF'], mountains: ['#7B3FA0', '#2E2A6B'],
  dunes: ['#E0765A', '#7A2E3A'], stones: ['#5B3A57', '#2A1530'], cactus: ['#1F6F6B', '#0B1E24'], grass: ['#3F8F6B', '#A7F3D0'],
  shrub: ['#2D5A4A', '#86EFAC'], pattern: ['#7C3AED', '#F5F3FF'], flare: ['#FDBA74', '#FFFFFF'], beam: ['#5EEAD4', '#FFFFFF'],
};
const COUNTED: Partial<Record<GeneratorKind, [string, number, number, number]>> = {
  stars: ['Stars', 10, 2000, 150], particles: ['Particles', 5, 2000, 60], clouds: ['Clouds', 1, 60, 4], mountains: ['Ranges', 1, 8, 3],
  dunes: ['Dunes', 1, 8, 3], stones: ['Stones', 1, 200, 6], cactus: ['Plants', 1, 120, 3], grass: ['Tufts', 1, 120, 8], shrub: ['Shrubs', 1, 120, 3],
};
const PATTERNS: Array<[PatternKind, string]> = [['dots', 'Dots'], ['stars', 'Stars'], ['hexagons', 'Hexagons'], ['triangles', 'Triangles'], ['chevrons', 'Chevrons'], ['grid', 'Grid']];

export function GeneratePanel({ api }: { api: EditorApi }) {
  const [kind, setKind] = useState<GeneratorKind>('stars');
  const [colours, setColours] = useState<[string, string]>(DEFAULT_COLOURS.stars);
  const [count, setCount] = useState<number>(COUNTED.stars![3]);
  const [seed, setSeed] = useState(1);
  const [pat, setPat] = useState<PatternKind>('dots');
  const [into, setInto] = useState<'artboard' | 'selection'>('artboard');
  const counted = COUNTED[kind];
  const sel = api.selection.length === 1 ? findNode(api.design, api.selection[0]) : null;

  const pick = (k: GeneratorKind) => { setKind(k); setColours(DEFAULT_COLOURS[k]); if (COUNTED[k]) setCount(COUNTED[k]![3]); };
  const run = () => {
    const a = (into === 'selection' && sel ? sel.artboard : null) ?? api.design.artboards.find((x) => x.id === api.activeArtboardId) ?? api.design.artboards[0];
    if (!a) return;
    const box: Box = into === 'selection' && sel ? { x: sel.node.x, y: sel.node.y, w: sel.node.w, h: sel.node.h } : { x: 0, y: 0, w: a.w, h: a.h };
    try {
      const g = generate(kind, box, seed, colours, counted ? Math.max(counted[1], Math.min(counted[2], count)) : undefined, pat);
      api.addToArtboard([g], a.id);
      api.status(`Added ${GENERATOR_LABELS[kind].toLowerCase()} as an editable group (${g.children.length} objects). Ctrl+Z removes it.`);
    } catch (e) {
      api.status(e instanceof Error ? e.message : 'Could not generate that.');
    }
  };

  return (
    <div className="kw-ds-panel-body kw-ks-generate" aria-label="Generate">
      <h4>Generate</h4>
      <p className="kw-ds-hint">Draws repeating elements as editable vector objects in a new group. The same seed always gives the same result.</p>
      <label className="kw-ds-text">Draw<select value={kind} onChange={(e) => pick(e.target.value as GeneratorKind)}>
        {(Object.keys(GENERATOR_LABELS) as GeneratorKind[]).map((k) => <option key={k} value={k}>{GENERATOR_LABELS[k]}</option>)}
      </select></label>
      {kind === 'pattern' && <label className="kw-ds-text">Pattern<select value={pat} onChange={(e) => setPat(e.target.value as PatternKind)}>{PATTERNS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select></label>}
      {counted && <label className="kw-ds-text">{counted[0]}<input type="number" min={counted[1]} max={counted[2]} value={count} onChange={(e) => setCount(Number(e.target.value) || counted[1])} /></label>}
      <ColourField label="Colour" value={colours[0]} allowNone={false} api={api} onChange={(v) => v && setColours([v, colours[1]])} />
      {(kind === 'particles' || kind === 'pattern' || kind === 'mountains' || kind === 'dunes') && (
        <ColourField label={kind === 'pattern' ? 'Background' : 'Second colour'} value={colours[1]} allowNone={false} api={api} onChange={(v) => v && setColours([colours[0], v])} />
      )}
      <div className="kw-ds-row">
        <label className="kw-ds-text">Seed<input type="number" min={1} max={99999} value={seed} onChange={(e) => setSeed(Math.max(1, Number(e.target.value) || 1))} /></label>
        <button type="button" onClick={() => setSeed(1 + Math.floor(Math.random() * 99999))}>Shuffle</button>
      </div>
      <label className="kw-ds-text">Fill<select value={into} onChange={(e) => setInto(e.target.value as 'artboard' | 'selection')}>
        <option value="artboard">The whole artboard</option>
        <option value="selection" disabled={!sel}>The selected object’s area</option>
      </select></label>
      <button type="button" className="kw-ds-primary" onClick={run}>Generate {GENERATOR_LABELS[kind].toLowerCase()}</button>
    </div>
  );
}
