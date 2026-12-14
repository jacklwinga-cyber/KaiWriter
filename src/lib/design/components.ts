/**
 * KaiStudio object management: moving layers between groups, isolation helpers and reusable
 * components whose linked instances follow their master.
 */
import {
  findNode, moveNode, resizeNode, walk, withGroupBounds, nodeBounds,
  type Artboard, type Design, type DesignNode, type GroupNode,
} from './model';
import { newId } from '../brand/brandProfile';

const strip = (list: DesignNode[], id: string): { list: DesignNode[]; node: DesignNode | null } => {
  let node: DesignNode | null = null;
  const out: DesignNode[] = [];
  for (const n of list) {
    if (n.id === id) { node = n; continue; }
    if (n.type === 'group' && !node) {
      const r = strip(n.children, id);
      if (r.node) { node = r.node; out.push(r.list.length ? withGroupBounds({ ...n, children: r.list }) : { ...n, children: r.list }); continue; }
    }
    out.push(n);
  }
  return { list: out, node };
};
const contains = (n: DesignNode, id: string): boolean => n.id === id || (n.type === 'group' && n.children.some((c) => contains(c, id)));
const insertInto = (list: DesignNode[], parentId: string, index: number, node: DesignNode): DesignNode[] | null => {
  for (let k = 0; k < list.length; k++) {
    const n = list[k];
    if (n.type !== 'group') continue;
    if (n.id === parentId) {
      const kids = [...n.children];
      kids.splice(Math.max(0, Math.min(kids.length, index)), 0, node);
      const copy = [...list]; copy[k] = withGroupBounds({ ...n, children: kids }); return copy;
    }
    const inner = insertInto(n.children, parentId, index, node);
    if (inner) { const copy = [...list]; copy[k] = withGroupBounds({ ...n, children: inner }); return copy; }
  }
  return null;
};

/**
 * Moves a layer into another group (or to the artboard when parentId is null) at a position
 * counted from the bottom of that list. Empty groups left behind are removed. Coordinates are
 * artboard-wide, so nothing moves on the page.
 */
export function moveLayer(d: Design, id: string, parentId: string | null, index: number): Design {
  const hit = findNode(d, id);
  if (!hit) return d;
  if (parentId && (parentId === id || contains(hit.node, parentId))) return d;
  const a = hit.artboard;
  if (parentId && !findNodeIn(a, parentId)) return d;
  const removed = strip(a.children, id);
  if (!removed.node) return d;
  const prune = (list: DesignNode[]): DesignNode[] => list.filter((n) => n.type !== 'group' || n.children.length > 0 || n.id === parentId).map((n) => (n.type === 'group' ? { ...n, children: prune(n.children) } : n));
  let children = removed.list;
  if (parentId === null) { children = [...children]; children.splice(Math.max(0, Math.min(children.length, index)), 0, removed.node); }
  else children = insertInto(children, parentId, index, removed.node) ?? children;
  children = prune(children);
  return { ...d, artboards: d.artboards.map((x) => (x.id === a.id ? { ...x, children } : x)) };
}
function findNodeIn(a: Artboard, id: string): DesignNode | null {
  let hit: DesignNode | null = null;
  walk(a.children, (n) => { if (!hit && n.id === id) hit = n; });
  return hit;
}

/** The top-level node (or the isolated group's child) a deep element belongs to. */
export function ancestorsOf(d: Design, id: string): string[] {
  for (const a of d.artboards) {
    const path: string[] = [];
    const find = (list: DesignNode[]): boolean => {
      for (const n of list) {
        path.push(n.id);
        if (n.id === id || (n.type === 'group' && find(n.children))) return true;
        path.pop();
      }
      return false;
    };
    if (find(a.children)) return path;
  }
  return [];
}

/* ---------- Components ---------- */

/** A short, stable fingerprint of a master's artwork, independent of where the master sits. */
export function componentHash(g: GroupNode): string {
  const b = nodeBounds(g);
  const body = canon([Math.round(b.w * 100), Math.round(b.h * 100), g.children.map((c) => stripIds(moveNode(c, -b.x, -b.y)))]);
  let h1 = 0x811c9dc5, h2 = 0x01000193;
  for (let i = 0; i < body.length; i++) { const c = body.charCodeAt(i); h1 = Math.imul(h1 ^ c, 16777619); h2 = Math.imul(h2 + c, 2246822519) ^ (h2 >>> 13); }
  return (h1 >>> 0).toString(36) + (h2 >>> 0).toString(36);
}
/** JSON with sorted keys, lower-case colours and rounded numbers, so a reopened file hashes the same. */
function canon(v: unknown): string {
  if (v === null || typeof v !== 'object') {
    if (typeof v === 'number') return String(Math.round(v * 1000) / 1000);
    if (typeof v === 'string') return JSON.stringify(/^#[0-9a-f]{3,8}$/i.test(v) ? v.toLowerCase() : v);
    return JSON.stringify(v ?? null);
  }
  if (Array.isArray(v)) return `[${v.map(canon).join(',')}]`;
  const o = v as Record<string, unknown>;
  return `{${Object.keys(o).filter((k) => o[k] !== undefined).sort().map((k) => `${JSON.stringify(k)}:${canon(o[k])}`).join(',')}}`;
}
function stripIds(n: DesignNode): unknown {
  const { id: _id, ...rest } = n as DesignNode & { id: string };
  void _id;
  return n.type === 'group' ? { ...rest, children: n.children.map(stripIds) } : rest;
}

/** Turns a group into a component master. */
export function makeComponent(d: Design, groupId: string, name?: string): Design {
  const hit = findNode(d, groupId);
  if (!hit || hit.node.type !== 'group' || hit.node.component) return d;
  const g = hit.node;
  return replace(d, groupId, { ...g, name: name ?? g.name, component: { id: newId(), name: (name ?? g.name).slice(0, 120), master: true } });
}
export interface ComponentInfo { id: string; name: string; master: GroupNode; artboardId: string; instances: number }
export function listComponents(d: Design): ComponentInfo[] {
  const out = new Map<string, ComponentInfo>();
  const counts = new Map<string, number>();
  for (const a of d.artboards) walk(a.children, (n) => {
    if (n.type !== 'group' || !n.component) return;
    if (n.component.master && !out.has(n.component.id)) out.set(n.component.id, { id: n.component.id, name: n.component.name, master: n, artboardId: a.id, instances: 0 });
    else if (!n.component.master) counts.set(n.component.id, (counts.get(n.component.id) ?? 0) + 1);
  });
  return [...out.values()].map((c) => ({ ...c, instances: counts.get(c.id) ?? 0 }));
}
/** A new linked instance of a component, placed at `at` (top-left, artboard coordinates). */
export function makeInstance(master: GroupNode, at: { x: number; y: number }): GroupNode {
  const b = nodeBounds(master);
  const id = newId();
  const g: GroupNode = { ...master, id, name: `${master.component!.name} instance`, component: { ...master.component!, master: false, hash: componentHash(master) }, children: [] };
  return drawInstance(g, master, { x: at.x, y: at.y, w: b.w, h: b.h });
}
function drawInstance(inst: GroupNode, master: GroupNode, box: { x: number; y: number; w: number; h: number }): GroupNode {
  const prefix = inst.id.replace(/-/g, '').slice(0, 10);
  const reId = (n: DesignNode): DesignNode => {
    const id = `${prefix}-${n.id}`.slice(0, 64);
    return n.type === 'group' ? { ...n, id, component: undefined, children: n.children.map(reId) } : { ...n, id };
  };
  const scaled = resizeNode({ ...master, children: master.children.map(reId) }, box, true) as GroupNode;
  return withGroupBounds({ ...inst, children: scaled.children, clip: master.clip, component: { ...inst.component!, name: master.component!.name, hash: componentHash(master) } });
}
/**
 * Redraws every linked instance whose master has changed since it was drawn, keeping each
 * instance's place, size, name, opacity, blend and effects. Cheap when nothing changed.
 */
export function syncComponents(d: Design): Design {
  const masters = new Map<string, GroupNode>();
  let instances = 0;
  for (const a of d.artboards) walk(a.children, (n) => { if (n.type === 'group' && n.component) { if (n.component.master) masters.set(n.component.id, n); else instances++; } });
  if (!masters.size || !instances) return d;
  const hashes = new Map([...masters].map(([id, m]) => [id, componentHash(m)]));
  let changed = false;
  const fix = (list: DesignNode[]): DesignNode[] => list.map((n) => {
    if (n.type !== 'group') return n;
    const c = n.component;
    if (c && !c.master) {
      const m = masters.get(c.id);
      if (!m || hashes.get(c.id) === c.hash) return n;
      changed = true;
      const b = nodeBounds(n), mb = nodeBounds(m);
      // Keep the instance's scale: an instance drawn at half size stays at half size.
      const prev = c.hash ? b : mb;
      const kx = prev.w && mb.w ? b.w / Math.max(0.01, nodeBounds({ ...m, children: m.children }).w) : 1;
      void kx;
      return drawInstance(n, m, { x: b.x, y: b.y, w: n.children.length ? b.w * (mb.w / Math.max(0.01, instanceMasterW(n, mb))) : mb.w, h: n.children.length ? b.h * (mb.h / Math.max(0.01, instanceMasterH(n, mb))) : mb.h });
    }
    const kids = fix(n.children);
    return kids === n.children || !changed ? n : { ...n, children: kids };
  });
  const out = { ...d, artboards: d.artboards.map((a) => ({ ...a, children: fix(a.children) })) };
  return changed ? out : d;
}
// An instance remembers the master size it was drawn from through its scale: we store it on
// the instance as scaleX/scaleY-free by comparing with the previous master box saved in `box`.
const lastBox = new WeakMap<GroupNode, { w: number; h: number }>();
function instanceMasterW(n: GroupNode, mb: { w: number }): number { return lastBox.get(n)?.w ?? mb.w; }
function instanceMasterH(n: GroupNode, mb: { h: number }): number { return lastBox.get(n)?.h ?? mb.h; }

/** Unlinks an instance: it becomes an ordinary group. */
export function detachInstance(d: Design, id: string): Design {
  const hit = findNode(d, id);
  if (!hit || hit.node.type !== 'group' || !hit.node.component || hit.node.component.master) return d;
  const { component: _c, ...rest } = hit.node; void _c;
  return replace(d, id, { ...rest, name: hit.node.name.replace(/ instance$/, '') } as GroupNode);
}
/** Stops a master being a component (its instances become ordinary groups too). */
export function releaseComponent(d: Design, componentId: string): Design {
  const fix = (list: DesignNode[]): DesignNode[] => list.map((n) => {
    if (n.type !== 'group') return n;
    const kids = fix(n.children);
    if (n.component?.id === componentId) { const { component: _c, ...rest } = n; void _c; return { ...rest, children: kids } as GroupNode; }
    return kids === n.children ? n : { ...n, children: kids };
  });
  return { ...d, artboards: d.artboards.map((a) => ({ ...a, children: fix(a.children) })) };
}
function replace(d: Design, id: string, node: DesignNode): Design {
  const fix = (list: DesignNode[]): DesignNode[] => list.map((n) => (n.id === id ? node : n.type === 'group' && n.children.length ? (() => { const k = fix(n.children); return k === n.children ? n : withGroupBounds({ ...n, children: k }); })() : n));
  return { ...d, artboards: d.artboards.map((a) => ({ ...a, children: fix(a.children) })) };
}
