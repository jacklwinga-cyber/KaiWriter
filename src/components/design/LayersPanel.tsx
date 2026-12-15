/**
 * KaiStudio's layers panel: the artboard's objects as a tree, top layer first, with
 * thumbnails, search, colour labels, show/hide, lock, rename, drag to reorder or nest,
 * isolate, and reusable components.
 */
import { memo, useMemo, useState, type DragEvent } from 'react';
import { addNodes, cloneNode, findNode, moveNode, nodeBounds, removeNodes, updateNode, type DesignNode, type GroupNode } from '../../lib/design/model';
import { nodeSvg, type Measure } from '../../lib/design/render';
import { LABEL_HEX, type LabelColour } from '../../lib/design/style';
import { detachInstance, listComponents, makeComponent, makeInstance, moveLayer, releaseComponent } from '../../lib/design/components';
import type { EditorApi } from './editorTypes';

const TYPE_ICON: Record<string, string> = { group: '▣', rect: '▭', ellipse: '◯', polygon: '⬡', star: '☆', line: '／', path: '✎', text: 'T', image: '🖼' };
const PAGE = 300;

const Thumb = memo(function Thumb({ n, measure }: { n: DesignNode; measure: Measure }) {
  const b = nodeBounds(n);
  const pad = Math.max(b.w, b.h) * 0.06 + 1;
  // Thumbnails skip effects (lite) so a long list stays quick to draw.
  const html = useMemo(() => nodeSvg({ ...n, hidden: false } as DesignNode, { measure, idPrefix: 'lt', lite: true }), [n, measure]);
  return <svg className="kw-ks-thumb" viewBox={`${b.x - pad} ${b.y - pad} ${b.w + 2 * pad} ${b.h + 2 * pad}`} preserveAspectRatio="xMidYMid meet" aria-hidden="true" dangerouslySetInnerHTML={{ __html: html }} />;
});

type Drop = { id: string; where: 'above' | 'below' | 'inside' } | null;

export function LayersPanel({ api, isolateId, setIsolate }: { api: EditorApi; isolateId: string | null; setIsolate: (id: string | null) => void }) {
  const a = api.design.artboards.find((x) => x.id === api.activeArtboardId) ?? api.design.artboards[0];
  const [query, setQuery] = useState('');
  const [closed, setClosed] = useState<Set<string>>(new Set());
  const [renaming, setRenaming] = useState<string | null>(null);
  const [menu, setMenu] = useState<string | null>(null);
  const [dragId, setDragId] = useState<string | null>(null);
  const [drop, setDrop] = useState<Drop>(null);
  const [limit, setLimit] = useState(PAGE);
  const [anchor, setAnchor] = useState<string | null>(null);

  // Rows in display order (top layer first), honouring closed groups and the search.
  const q = query.trim().toLowerCase();
  const rows = useMemo(() => {
    const out: Array<{ n: DesignNode; depth: number; parent: GroupNode | null; path: string }> = [];
    const visit = (list: DesignNode[], depth: number, parent: GroupNode | null, path: string) => {
      for (let i = list.length - 1; i >= 0; i--) {
        const n = list[i];
        const match = !q || n.name.toLowerCase().includes(q) || n.type.includes(q) || (n.label && n.label !== 'none' && n.label.includes(q)) || (n.type === 'group' && n.component?.name.toLowerCase().includes(q));
        if (match) out.push({ n, depth: q ? 0 : depth, parent, path });
        const open = q || !(closed.has(n.id) || (n.type === 'group' && n.collapsed && !closed.has(`open:${n.id}`)));
        if (n.type === 'group' && open) visit(n.children, depth + 1, n, path ? `${path} › ${n.name}` : n.name);
      }
    };
    visit(a.children, 0, null, '');
    return out;
  }, [a.children, closed, q]);

  const toggleOpen = (g: GroupNode) => setClosed((s) => {
    const next = new Set(s);
    const isOpen = !(s.has(g.id) || (g.collapsed && !s.has(`open:${g.id}`)));
    next.delete(g.id); next.delete(`open:${g.id}`);
    if (isOpen) next.add(g.id); else if (g.collapsed) next.add(`open:${g.id}`);
    return next;
  });
  const select = (id: string, e: { shiftKey: boolean; ctrlKey: boolean; metaKey: boolean }) => {
    if (e.ctrlKey || e.metaKey) api.select(api.selection.includes(id) ? api.selection.filter((x) => x !== id) : [...api.selection, id]);
    else if (e.shiftKey && anchor) {
      const ids = rows.map((r) => r.n.id);
      const [i, j] = [ids.indexOf(anchor), ids.indexOf(id)].sort((x, y) => x - y);
      if (i >= 0 && j >= 0) api.select(ids.slice(i, j + 1).filter((x) => findNode(api.design, x)?.parent?.id === findNode(api.design, id)?.parent?.id));
    } else { api.select([id]); setAnchor(id); }
  };
  const patch = (id: string, f: (n: DesignNode) => DesignNode) => api.commit((d) => updateNode(d, id, f));
  const duplicate = (n: DesignNode) => {
    const hit = findNode(api.design, n.id);
    if (!hit) return;
    const copy = moveNode(cloneNode(n), 10, 10);
    const siblings = hit.parent ? hit.parent.children : hit.artboard.children;
    api.commit((d) => moveLayer(addNodes(d, hit.artboard.id, [copy]), copy.id, hit.parent?.id ?? null, siblings.indexOf(n) + 1));
    api.select([copy.id]);
  };
  const onDragOver = (e: DragEvent<HTMLDivElement>, n: DesignNode) => {
    if (!dragId || dragId === n.id) return;
    e.preventDefault();
    const r = e.currentTarget.getBoundingClientRect();
    const f = (e.clientY - r.top) / r.height;
    const where = n.type === 'group' && f > 0.3 && f < 0.7 ? 'inside' : f < 0.5 ? 'above' : 'below';
    if (drop?.id !== n.id || drop.where !== where) setDrop({ id: n.id, where });
  };
  const onDrop = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    if (dragId && drop) {
      const target = findNode(api.design, drop.id);
      if (target) {
        if (drop.where === 'inside' && target.node.type === 'group') api.commit((d) => moveLayer(d, dragId, target.node.id, target.node.type === 'group' ? target.node.children.length : 0));
        else {
          const list = target.parent ? target.parent.children : target.artboard.children;
          let idx = list.findIndex((x) => x.id === target.node.id) + (drop.where === 'above' ? 1 : 0);
          const from = list.findIndex((x) => x.id === dragId);
          if (from >= 0 && from < idx) idx -= 1;
          api.commit((d) => moveLayer(d, dragId, target.parent?.id ?? null, idx));
        }
      }
    }
    setDragId(null); setDrop(null);
  };

  const shown = rows.slice(0, limit);
  return (
    <div className="kw-ds-panel-body kw-ks-layers-panel">
      <input type="search" className="kw-ks-layer-search" placeholder="Search layers, types or labels" aria-label="Search layers" value={query} onChange={(e) => { setQuery(e.target.value); setLimit(PAGE); }} />
      {isolateId && <div className="kw-ks-isolate-note" role="status">Isolated: {findNode(api.design, isolateId)?.node.name ?? 'group'} <button type="button" className="kw-ds-mini" onClick={() => setIsolate(null)}>Exit</button></div>}
      <p className="kw-ds-hint">{a.name} · top layer first. Drag to reorder or onto a group to put it inside. Double-click to rename.</p>
      {a.children.length === 0 && <p className="kw-ds-hint">No objects yet. Draw with the tools or drag from the library.</p>}
      {q && !rows.length && <p className="kw-ds-hint">No layers match “{query}”.</p>}
      <ul className="kw-ds-layers" role="tree" aria-label="Layers" aria-multiselectable="true">
        {shown.map(({ n, depth, path }) => {
          const g = n.type === 'group' ? n : null;
          const isOpen = g && !(closed.has(g.id) || (g.collapsed && !closed.has(`open:${g.id}`)));
          const sel = api.selection.includes(n.id);
          const label = n.label && n.label !== 'none' ? n.label : null;
          return (
            <li key={n.id} role="treeitem" aria-selected={sel} aria-level={depth + 1} aria-expanded={g ? Boolean(isOpen || q) : undefined}>
              <div className={`kw-ds-layer${sel ? ' is-selected' : ''}${drop?.id === n.id ? ` drop-${drop.where}` : ''}${n.hidden ? ' is-hidden' : ''}`}
                style={{ paddingLeft: 4 + depth * 14, borderLeftColor: label ? LABEL_HEX[label] : undefined }}
                draggable={!q} onDragStart={(e) => { setDragId(n.id); e.dataTransfer.effectAllowed = 'move'; e.dataTransfer.setData('text/plain', n.id); }}
                onDragOver={(e) => onDragOver(e, n)} onDragLeave={() => setDrop(null)} onDrop={onDrop} onDragEnd={() => { setDragId(null); setDrop(null); }}
                tabIndex={0} onClick={(e) => select(n.id, e)} onKeyDown={(e) => { if (e.key === 'Enter') select(n.id, e); if (e.key === 'F2') setRenaming(n.id); }}>
                {g ? <button type="button" className="kw-ks-twisty" aria-label={isOpen ? `Close ${n.name}` : `Open ${n.name}`} onClick={(e) => { e.stopPropagation(); toggleOpen(g); }}>{isOpen || q ? '▾' : '▸'}</button> : <span className="kw-ks-twisty" />}
                <Thumb n={n} measure={api.measure} />
                {renaming === n.id
                  ? <input autoFocus aria-label="Layer name" defaultValue={n.name} maxLength={120} onClick={(e) => e.stopPropagation()} onBlur={(e) => { const v = e.target.value.trim(); if (v && v !== n.name) patch(n.id, (m) => ({ ...m, name: v })); setRenaming(null); }} onKeyDown={(e) => { e.stopPropagation(); if (e.key === 'Enter' || e.key === 'Escape') (e.target as HTMLInputElement).blur(); }} />
                  : <span className="kw-ds-layer-name" onDoubleClick={(e) => { e.stopPropagation(); setRenaming(n.id); }} title={path ? `${path} › ${n.name}` : n.name}>
                    {g?.component ? <span className="kw-ks-comp" title={g.component.master ? 'Component master' : 'Linked instance'}>{g.component.master ? '◆' : '◇'} </span> : <span className="kw-ds-layer-type" aria-hidden>{TYPE_ICON[n.type]}</span>}
                    {n.name}{q && path ? <small> · {path}</small> : null}
                  </span>}
                <button type="button" className="kw-ds-mini" aria-label={n.hidden ? `Show ${n.name}` : `Hide ${n.name}`} aria-pressed={!n.hidden} onClick={(e) => { e.stopPropagation(); patch(n.id, (m) => ({ ...m, hidden: !m.hidden })); }}>{n.hidden ? '◌' : '●'}</button>
                <button type="button" className="kw-ds-mini" aria-label={n.locked ? `Unlock ${n.name}` : `Lock ${n.name}`} aria-pressed={Boolean(n.locked)} onClick={(e) => { e.stopPropagation(); patch(n.id, (m) => ({ ...m, locked: !m.locked })); }}>{n.locked ? '🔒' : '🔓'}</button>
                <button type="button" className="kw-ds-mini" aria-label={`More for ${n.name}`} aria-expanded={menu === n.id} onClick={(e) => { e.stopPropagation(); setMenu(menu === n.id ? null : n.id); }}>⋯</button>
              </div>
              {menu === n.id && (
                <div className="kw-ks-layer-menu" role="menu" aria-label={`${n.name} options`} onKeyDown={(e) => { if (e.key === 'Escape') setMenu(null); }}>
                  <button type="button" role="menuitem" onClick={() => { setRenaming(n.id); setMenu(null); }}>Rename</button>
                  <button type="button" role="menuitem" onClick={() => { duplicate(n); setMenu(null); }}>Duplicate</button>
                  <button type="button" role="menuitem" onClick={() => { api.commit((d) => removeNodes(d, [n.id])); setMenu(null); }}>Delete</button>
                  <button type="button" role="menuitem" onClick={() => { setIsolate(n.id); api.select([]); setMenu(null); }}>Isolate (edit on its own)</button>
                  {g && !g.component && <button type="button" role="menuitem" onClick={() => { api.commit((d) => makeComponent(d, g.id)); api.status(`${n.name} is now a component. Place copies from Add ▸ Components; they follow every change.`); setMenu(null); }}>Make component</button>}
                  {g?.component && !g.component.master && <button type="button" role="menuitem" onClick={() => { api.commit((d) => detachInstance(d, g.id)); api.status('Instance detached: it no longer follows the component.'); setMenu(null); }}>Detach instance</button>}
                  {g?.component && !g.component.master && <button type="button" role="menuitem" onClick={() => {
                    const id = g.component!.id; let found: string | null = null;
                    for (const ab of api.design.artboards) { const stack = [...ab.children]; while (stack.length && !found) { const x = stack.pop()!; if (x.type === 'group') { if (x.component?.id === id && x.component.master) found = x.id; stack.push(...x.children); } } }
                    if (found) { api.select([found]); setIsolate(found); api.status('Editing the component master. Its instances update as you work.'); } setMenu(null);
                  }}>Edit master</button>}
                  <div className="kw-ks-label-row" role="group" aria-label="Colour label">
                    {(Object.keys(LABEL_HEX) as LabelColour[]).map((c) => <button key={c} type="button" role="menuitemradio" aria-checked={(n.label ?? 'none') === c} aria-label={`Label ${c}`} title={c} style={{ background: c === 'none' ? undefined : LABEL_HEX[c] }} onClick={() => { patch(n.id, (m) => ({ ...m, label: c === 'none' ? undefined : c })); setMenu(null); }}>{c === 'none' ? '∅' : ''}</button>)}
                  </div>
                </div>
              )}
            </li>
          );
        })}
      </ul>
      {rows.length > limit && <button type="button" onClick={() => setLimit((l) => l + PAGE * 4)}>Show {Math.min(PAGE * 4, rows.length - limit)} more of {rows.length - limit}</button>}
    </div>
  );
}

/** Components in this design: place linked copies, or stop a master being a component. */
export function ComponentsList({ api }: { api: EditorApi }) {
  const list = useMemo(() => listComponents(api.design), [api.design]);
  const a = api.design.artboards.find((x) => x.id === api.activeArtboardId) ?? api.design.artboards[0];
  return (
    <div className="kw-ds-panel-body kw-ks-components">
      <h3>Components</h3>
      {!list.length && <p className="kw-ds-hint">Group objects, then choose Layers ▸ ⋯ ▸ Make component to reuse them. Copies stay linked to the original.</p>}
      <ul className="kw-ds-lib-list">
        {list.map((c) => (
          <li key={c.id} className="kw-ks-comp-row">
            <Thumb n={c.master} measure={api.measure} />
            <span className="kw-ds-layer-name">{c.name}<small> · {c.instances} linked</small></span>
            <button type="button" className="kw-ds-mini" onClick={() => {
              const b = nodeBounds(c.master);
              const inst = makeInstance(c.master, { x: (a.w - b.w) / 2, y: (a.h - b.h) / 2 });
              api.addToArtboard([inst], a.id);
              api.status(`Placed ${c.name}. It updates whenever the master changes.`);
            }}>Place</button>
            <button type="button" className="kw-ds-mini" title="Stop being a component; copies become ordinary groups" aria-label={`Release ${c.name}`} onClick={() => api.commit((d) => releaseComponent(d, c.id))}>✕</button>
          </li>
        ))}
      </ul>
    </div>
  );
}
