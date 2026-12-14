import { describe, expect, it } from 'vitest';
import { addNodes, findNode, groupNodes, makeShape, newDesign, nodeBounds, resizeNode, updateNode, type GroupNode } from '../design/model';
import { normalizeDesign } from '../design/designStore';
import { ancestorsOf, componentHash, detachInstance, listComponents, makeComponent, makeInstance, moveLayer, releaseComponent, syncComponents } from '../design/components';

function scene() {
  let d = newDesign();
  const ab = d.artboards[0].id;
  const r1 = makeShape('rect', { x: 10, y: 10, w: 50, h: 40 }, '#ff0000');
  const r2 = makeShape('ellipse', { x: 80, y: 10, w: 30, h: 30 }, '#00ff00');
  const r3 = makeShape('star', { x: 200, y: 200, w: 40, h: 40 }, '#0000ff');
  d = addNodes(d, ab, [r1, r2, r3]);
  const g = groupNodes(d, [r1.id, r2.id]);
  return { d: g.design, ab, gid: g.id!, r1, r2, r3 };
}

describe('KaiStudio layers', () => {
  it('moves a layer into a group and back out without moving it on the page', () => {
    const { d, gid, r3 } = scene();
    const inside = moveLayer(d, r3.id, gid, 2);
    const g = findNode(inside, gid)!.node as GroupNode;
    expect(g.children.map((c) => c.id)).toContain(r3.id);
    expect(nodeBounds(g).w).toBeCloseTo(230);
    expect(findNode(inside, r3.id)!.node.x).toBe(200);
    expect(ancestorsOf(inside, r3.id)).toEqual([gid, r3.id]);
    const out = moveLayer(inside, r3.id, null, 0);
    expect(out.artboards[0].children[0].id).toBe(r3.id);
    // A group cannot go inside itself.
    expect(moveLayer(inside, gid, r3.id, 0)).toBe(inside);
  });

  it('removes a group left empty', () => {
    const { d, gid, r1, r2 } = scene();
    const a = moveLayer(moveLayer(d, r1.id, null, 0), r2.id, null, 0);
    expect(findNode(a, gid)).toBeNull();
  });

  it('keeps linked instances in step with their master', () => {
    const { d: d0, gid, ab } = scene();
    let d = makeComponent(d0, gid, 'Badge');
    const master = findNode(d, gid)!.node as GroupNode;
    expect(master.component).toMatchObject({ name: 'Badge', master: true });
    const half = makeInstance(master, { x: 300, y: 300 });
    d = addNodes(d, ab, [half]);
    // Shrink the instance to half size.
    d = updateNode(d, half.id, (n) => resizeNode(n, { x: 300, y: 300, w: nodeBounds(n).w / 2, h: nodeBounds(n).h / 2 }, true));
    d = syncComponents(d);
    expect(listComponents(d)[0]).toMatchObject({ name: 'Badge', instances: 1 });
    // Recolour the master's first shape: the instance follows and keeps its size and place.
    const first = (findNode(d, gid)!.node as GroupNode).children[0];
    d = syncComponents(updateNode(d, first.id, (n) => ({ ...n, fill: '#123456' } as typeof n)));
    const inst = findNode(d, half.id)!.node as GroupNode;
    expect(inst.children.some((c) => 'fill' in c && c.fill === '#123456')).toBe(true);
    expect(nodeBounds(inst).w).toBeCloseTo(nodeBounds(findNode(d, gid)!.node).w / 2, 1);
    expect(nodeBounds(inst).x).toBeCloseTo(300, 1);
    // Moving the master does not change its fingerprint, so nothing is redrawn.
    expect(componentHash(findNode(d, gid)!.node as GroupNode)).toBe(inst.component!.hash);
    // It survives saving and opening.
    const back = normalizeDesign(JSON.parse(JSON.stringify(d)))!;
    expect((findNode(back, half.id)!.node as GroupNode).component).toMatchObject({ master: false, name: 'Badge' });
    expect(syncComponents(back)).toBe(back);
    // Detach and release.
    const det = detachInstance(d, half.id);
    expect((findNode(det, half.id)!.node as GroupNode).component).toBeUndefined();
    const rel = releaseComponent(d, master.component!.id);
    expect(listComponents(rel)).toEqual([]);
  });
});
