/** KaiStudio path and object operations: booleans, clipping masks, outline stroke, simplify, reverse and blend mode. */
import { findNode, groupNodes, removeNodes, updateNode, type DesignNode, type PathNode, type ShapeNode } from '../../lib/design/model';
import { BOOLEAN_LABELS, booleanNodes, joinPaths, outlineStroke, reversePath, simplifyPath, type BooleanOp } from '../../lib/design/geometry';
import { BLEND_MODES, type BlendMode } from '../../lib/design/style';
import type { EditorApi } from './editorTypes';

const ICON: Record<BooleanOp, string> = { union: '⊕', subtract: '⊖', intersect: '⊗', exclude: '⊘' };

/** Selected ids in drawing order (bottom first), when they share one parent; otherwise null. */
function inOrder(api: EditorApi, ids: string[]): DesignNode[] | null {
  const hits = ids.map((id) => findNode(api.design, id)).filter((h): h is NonNullable<typeof h> => Boolean(h));
  if (hits.length !== ids.length || !hits.length) return null;
  const parent = hits[0].parent?.id ?? null, board = hits[0].artboard.id;
  if (hits.some((h) => (h.parent?.id ?? null) !== parent || h.artboard.id !== board)) return null;
  const list = hits[0].parent ? hits[0].parent.children : hits[0].artboard.children;
  return list.filter((n) => ids.includes(n.id));
}

export function SelectionOps({ api }: { api: EditorApi }) {
  const nodes = inOrder(api, api.selection);
  const run = (op: BooleanOp) => {
    if (!nodes) { api.status('Choose objects on the same layer to combine them.'); return; }
    const result = booleanNodes(nodes, op);
    if (!result) { api.status(op === 'intersect' ? 'These objects do not overlap.' : 'Those objects have no area to combine (open paths have none).'); return; }
    const keep = nodes[0].id;
    api.commit((d) => removeNodes(updateNode(d, keep, () => ({ ...result, id: keep })), nodes.slice(1).map((n) => n.id)));
    api.select([keep]);
    api.status(`${BOOLEAN_LABELS[op]}: made one editable path.`);
  };
  const mask = (kind: 'clip' | 'mask') => {
    if (!nodes || nodes.length < 2) return;
    const g = groupNodes(api.design, nodes.map((n) => n.id));
    if (!g.id) { api.status('Choose objects on the same layer.'); return; }
    const id = g.id;
    api.commit(() => updateNode(g.design, id, (m) => ({ ...m, clip: kind, name: kind === 'clip' ? 'Clipping group' : 'Mask group' })));
    api.select([id]);
    api.status(kind === 'clip' ? 'The top object now clips the others. Ungroup to release.' : 'The top object’s brightness now masks the others (white shows, black hides).');
  };
  const join = () => {
    if (!nodes || nodes.length !== 2 || nodes.some((n) => n.type !== 'path')) return;
    const joined = joinPaths(nodes[0] as PathNode, nodes[1] as PathNode);
    if (!joined) { api.status('Only open paths can be joined.'); return; }
    api.commit((d) => removeNodes(updateNode(d, nodes[0].id, () => joined), [nodes[1].id]));
    api.select([nodes[0].id]);
  };
  const disabled = !nodes || nodes.length < 2;
  return (
    <div className="kw-ds-panel-body">
      <h4>{api.selection.length} objects</h4>
      <p className="kw-ds-hint">Drag to move them together. Use the toolbar to align, distribute or group them.</p>
      <h4>Combine shapes</h4>
      <div className="kw-ds-row" role="group" aria-label="Combine shapes">
        {(Object.keys(BOOLEAN_LABELS) as BooleanOp[]).map((op) => <button key={op} type="button" disabled={disabled} onClick={() => run(op)} title={BOOLEAN_LABELS[op]}>{ICON[op]} {BOOLEAN_LABELS[op]}</button>)}
      </div>
      <div className="kw-ds-row">
        <button type="button" disabled={disabled} onClick={() => mask('clip')}>Make clipping mask</button>
        <button type="button" disabled={disabled} onClick={() => mask('mask')}>Make opacity mask</button>
        <button type="button" disabled={!nodes || nodes.length !== 2 || nodes.some((n) => n.type !== 'path')} onClick={join}>Join paths</button>
      </div>
      {!nodes && <p className="kw-ds-hint">Combining needs objects on the same layer.</p>}
    </div>
  );
}

export function NodeOps({ api, n }: { api: EditorApi; n: DesignNode }) {
  const set = (fn: (m: DesignNode) => DesignNode) => api.commit((d) => updateNode(d, n.id, fn));
  const painted = n.type === 'rect' || n.type === 'ellipse' || n.type === 'polygon' || n.type === 'star' || n.type === 'line' || n.type === 'path';
  return (
    <div className="kw-ks-ops">
      <label className="kw-ds-text">Blend mode<select value={n.blend ?? 'normal'} onChange={(e) => set((m) => ({ ...m, blend: e.target.value === 'normal' ? undefined : e.target.value as BlendMode }))}>
        {BLEND_MODES.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
      </select></label>
      {painted && <div className="kw-ds-grid2">
        <label className="kw-ds-text">Caps<select value={(n as ShapeNode).strokeCap ?? 'round'} onChange={(e) => set((m) => ({ ...m, strokeCap: e.target.value }) as DesignNode)}>
          <option value="butt">Flat</option><option value="round">Round</option><option value="square">Square</option></select></label>
        <label className="kw-ds-text">Corners<select value={(n as ShapeNode).strokeJoin ?? 'round'} onChange={(e) => set((m) => ({ ...m, strokeJoin: e.target.value }) as DesignNode)}>
          <option value="miter">Sharp</option><option value="round">Round</option><option value="bevel">Bevelled</option></select></label>
        <label className="kw-ds-text">Stroke position<select value={(n as ShapeNode).strokeAlign ?? 'center'} onChange={(e) => set((m) => ({ ...m, strokeAlign: e.target.value === 'center' ? undefined : e.target.value }) as DesignNode)}>
          <option value="center">Centre</option><option value="inside">Inside</option><option value="outside">Outside</option></select></label>
        <label className="kw-ds-text">Dashes<input placeholder="e.g. 6 3" defaultValue={(n as ShapeNode).dash?.join(' ') ?? ''} onBlur={(e) => {
          const dash = e.target.value.split(/[\s,]+/).map(Number).filter((v) => Number.isFinite(v) && v > 0).slice(0, 12);
          set((m) => ({ ...m, dash: dash.length ? dash : undefined }) as DesignNode);
        }} /></label>
      </div>}
      <div className="kw-ds-row" role="group" aria-label="Path operations">
        {painted && <button type="button" disabled={!(n as ShapeNode).stroke || !(n as ShapeNode).strokeWidth} onClick={() => {
          const out = outlineStroke(n as ShapeNode);
          if (!out) return;
          set(() => ({ ...out, id: n.id }));
          api.status('Stroke turned into a filled shape you can edit.');
        }}>Outline stroke</button>}
        {n.type === 'path' && <>
          <button type="button" onClick={() => { const before = n.points.length; set((m) => simplifyPath(m as PathNode, 1.5)); api.status(`Simplified (was ${before} points).`); }}>Simplify</button>
          <button type="button" onClick={() => set((m) => reversePath(m as PathNode))}>Reverse direction</button>
        </>}
        {n.type === 'group' && n.clip && <button type="button" onClick={() => set((m) => ({ ...m, clip: undefined, name: 'Group' }))}>Release {n.clip === 'clip' ? 'clipping mask' : 'mask'}</button>}
      </div>
    </div>
  );
}
