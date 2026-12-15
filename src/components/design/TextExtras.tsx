/**
 * KaiStudio typography extras: text along an arc, a circle or a path, vertical text, auto-fit,
 * converting text to editable outlines, and importing fonts with a licence check.
 */
import { useState } from 'react';
import { findNode, removeNodes, updateNode, withGroupBounds, type DesignNode, type GroupNode, type PathNode, type TextNode } from '../../lib/design/model';
import type { EditorApi } from './editorTypes';
import { Num } from './StylePanels';

export function TextExtras({ n, set, api }: { n: TextNode; set: (p: Partial<TextNode>) => void; api: EditorApi }) {
  const [busy, setBusy] = useState(false);
  const pathSel = api.selection.length === 2 ? api.selection.map((id) => findNode(api.design, id)?.node).find((m) => m?.type === 'path') as PathNode | undefined : undefined;
  const kind = n.textPath?.kind ?? 'none';

  const putOnPath = () => {
    if (!pathSel) return;
    api.commit((d) => {
      return removeNodes(updateNode(d, n.id, (m) => ({
        ...(m as TextNode), x: pathSel.x, y: pathSel.y, w: pathSel.w, h: pathSel.h, rotation: pathSel.rotation, vertical: false, autoFit: false,
        textPath: { kind: 'custom', bend: 0, points: pathSel.points, closed: pathSel.closed },
      })), [pathSel.id]);
    });
    api.select([n.id]);
    api.status('The text now follows the path. The path itself became the text’s guide line.');
  };

  const toOutlines = async () => {
    setBusy(true);
    try {
      const [{ loadFontStack, outlineTextNode, outlineRichText }, { ringsFromSvgD, pathFromRings }, { hasRuns }] = await Promise.all([import('../../lib/design/fonts'), import('../../lib/design/geometry'), import('../../lib/design/richText')]);
      if (hasRuns(n)) {
        // Mixed styles: one outline shape per colour, turned with the box so nothing moves.
        const parts = await outlineRichText(n, api.measure);
        const byColour = new Map<string, string[]>();
        for (const part of parts) { const c = part.colour ?? n.colour; byColour.set(c, [...(byColour.get(c) ?? []), part.d]); }
        const cx = n.x + n.w / 2, cy = n.y + n.h / 2, rad = (n.rotation * Math.PI) / 180, cos = Math.cos(rad), sin = Math.sin(rad);
        const turn = (p: { x: number; y: number }) => ({ x: cx + (p.x - cx) * cos - (p.y - cy) * sin, y: cy + (p.x - cx) * sin + (p.y - cy) * cos });
        const paths: PathNode[] = [];
        let count = 0;
        for (const [c, ds] of byColour) {
          const rings = ringsFromSvgD(ds.join(' ')).map((r) => ({ ...r, points: r.points.map((p) => ({ ...p, ...turn(p), ...(p.in ? { in: turn(p.in) } : {}), ...(p.out ? { out: turn(p.out) } : {}) })) }));
          count += rings.length;
          const own = c.toUpperCase() !== n.colour.toUpperCase();
          const node = pathFromRings(rings, { fill: c, stroke: null, strokeWidth: 0, fillPaint: own ? undefined : n.fillPaint }, `${n.name} (outlines${byColour.size > 1 ? `, ${c}` : ''})`);
          if (node) paths.push({ ...node, fillRule: 'nonzero' });
        }
        if (!paths.length) { api.status('This text has nothing to outline.'); return; }
        const done: DesignNode = paths.length === 1
          ? { ...paths[0], id: n.id, effects: n.effects, blend: n.blend, opacity: n.opacity, label: n.label }
          : withGroupBounds({ type: 'group', id: n.id, name: `${n.name} (outlines)`, x: n.x, y: n.y, w: n.w, h: n.h, rotation: 0, children: paths, effects: n.effects, blend: n.blend, opacity: n.opacity, label: n.label } satisfies GroupNode);
        api.commit((dd) => updateNode(dd, n.id, () => done));
        api.status(`Converted to ${count} editable outline${count === 1 ? '' : 's'}${paths.length > 1 ? `, grouped by colour` : ''}. Undo (Ctrl+Z) brings the live text back.`);
        return;
      }
      const stack = await loadFontStack(n.fontFamily, n.fontWeight, n.italic);
      const d = outlineTextNode(n, stack, api.measure);
      const rings = ringsFromSvgD(d);
      const node = pathFromRings(rings, { fill: n.colour, stroke: null, strokeWidth: 0, fillPaint: n.fillPaint, effects: n.effects, blend: n.blend, opacity: n.opacity }, `${n.name} (outlines)`);
      if (!node) { api.status('This text has nothing to outline.'); return; }
      const path: PathNode = { ...node, id: n.id, fillRule: 'nonzero', rotation: n.rotation, label: n.label };
      api.commit((dd) => updateNode(dd, n.id, () => path));
      api.status(`Converted to ${rings.length} editable outline${rings.length === 1 ? '' : 's'}.${stack.substitute ? ` ${n.fontFamily} is not available, so ${stack.substitute} was used.` : ''} Undo (Ctrl+Z) brings the live text back.`);
    } catch {
      api.status('The text could not be converted to outlines.');
    } finally { setBusy(false); }
  };

  const importFont = async (file: File) => {
    setBusy(true);
    try {
      const [{ importLocalFonts }, { fontFileLicence }] = await Promise.all([import('../../lib/customFonts'), import('../../lib/design/fonts')]);
      const added = await importLocalFonts(file);
      const notes = added.map((f) => {
        const lic = fontFileLicence(new Uint8Array(f.data));
        return lic === 'restricted' ? `${f.name}: its licence does not allow embedding, so PDFs will draw its text as outlines`
          : lic === 'preview' ? `${f.name}: licensed for preview and print embedding only`
          : `${f.name}: added`;
      });
      if (added[0]) set({ fontFamily: added[0].family });
      api.status(`${notes.join('; ')}. Only use fonts your licence covers. Fonts stay on this device.`);
    } catch (e) {
      api.status(e instanceof Error ? e.message : 'The font could not be imported.');
    } finally { setBusy(false); }
  };

  return (
    <details className="kw-ks-section" open={kind !== 'none' || Boolean(n.vertical) || Boolean(n.autoFit)}>
      <summary>Text layout</summary>
      <label className="kw-ds-text">Shape
        <select value={kind} onChange={(e) => {
          const k = e.target.value;
          if (k === 'none') set({ textPath: undefined });
          else if (k === 'arc') set({ textPath: { kind: 'arc', bend: 40 }, vertical: false, autoFit: false, ...(n.align === 'left' ? { align: 'center' as const } : {}) });
          else if (k === 'circle') set({ textPath: { kind: 'circle', bend: 0 }, vertical: false, autoFit: false, h: Math.max(n.h, n.w), ...(n.align === 'left' ? { align: 'center' as const } : {}) });
        }}>
          <option value="none">Straight</option>
          <option value="arc">Curved (arc)</option>
          <option value="circle">Round a circle</option>
          {kind === 'custom' && <option value="custom">Along a path</option>}
        </select>
      </label>
      {n.textPath?.kind === 'arc' && <Num label="Bend" value={n.textPath.bend} min={-100} max={100} suffix="%" onChange={(v) => set({ textPath: { ...n.textPath!, bend: v } })} />}
      {n.textPath?.kind === 'circle' && <>
        <Num label="Start angle" value={n.textPath.bend} min={-180} max={180} suffix="°" onChange={(v) => set({ textPath: { ...n.textPath!, bend: v } })} />
        <p className="kw-ds-hint">Text runs clockwise round the edge of the box; alignment sets where it sits.</p>
      </>}
      {pathSel && <button type="button" onClick={putOnPath}>Put text on the selected path</button>}
      {!n.textPath && <div className="kw-ds-row">
        <label><input type="checkbox" checked={Boolean(n.vertical)} onChange={(e) => set({ vertical: e.target.checked || undefined, autoFit: false })} /> Vertical</label>
        <label><input type="checkbox" checked={Boolean(n.autoFit)} disabled={n.vertical} onChange={(e) => set({ autoFit: e.target.checked || undefined })} /> Auto-fit to box</label>
      </div>}
      {n.autoFit && <p className="kw-ds-hint">The font size follows the box: drag any handle to resize.</p>}
      <div className="kw-ds-row">
        <button type="button" disabled={busy || !n.text.trim()} onClick={toOutlines}>Convert to outlines</button>
        <label className="kw-ds-filebtn">Import font…<input type="file" accept=".ttf,.otf,.woff,.woff2,.zip" disabled={busy} onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; if (f) void importFont(f); }} /></label>
      </div>
    </details>
  );
}
