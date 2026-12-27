import { describe, expect, it } from 'vitest';
import { drawDataBlock, isDataBlock, makeDataBlock, normalizeDataBlock, refreshDataBlocks } from '../design/dataBlock';
import { DIAGRAM_LAYOUTS, describeDiagram, diagramFromText, diagramToText, newDiagram, type DiagramData } from '../design/diagrams';
import type { DesignNode, GroupNode } from '../design/model';
import JSZip from 'jszip';
import { newPresentation } from '../present/model';
import { presentationPptx } from '../present/pptxExport';

const box = { x: 100, y: 120, w: 760, h: 340 };
const texts = (g: GroupNode) => g.children.filter((n): n is Extract<DesignNode, { type: 'text' }> => n.type === 'text').map((t) => t.text);
const inside = (g: GroupNode) => g.children.every((n) => n.x >= box.x - 1 && n.y >= box.y - 1 && n.x + n.w <= box.x + box.w + 1 && n.y + n.h <= box.y + box.h + 1);

describe('KaiPresent diagrams', () => {
  it('every layout draws editable shapes and text inside its box, with no made-up content', () => {
    for (const l of DIAGRAM_LAYOUTS) {
      const g = makeDataBlock(newDiagram(l.id), box);
      expect(isDataBlock(g)).toBe(true);
      expect(g.children.some((n) => n.type === 'image')).toBe(false);
      expect(g.children.length).toBeGreaterThan(2);
      expect(inside(g), `${l.id} stays inside its box`).toBe(true);
      // Placeholders are plainly labelled.
      for (const t of texts(g)) expect(t).toMatch(/^(Step|Milestone|Level|Idea|Shared|Option|Lead|Team|Point|\[Date\]|• Point)/);
    }
  });

  it('draws the same diagram every time from the same items', () => {
    const d = newDiagram('cycle');
    const a = drawDataBlock({ ...makeDataBlock(d, box), id: 'g1', data: d });
    const b = drawDataBlock({ ...makeDataBlock(d, box), id: 'g1', data: d });
    const strip = (g: GroupNode) => JSON.stringify(g.children.map(({ x, y, w, h, type }) => ({ x, y, w, h, type })));
    expect(strip(a)).toBe(strip(b));
  });

  it('process and steps have one box per item and an arrow between each pair', () => {
    for (const layout of ['process', 'steps'] as const) {
      const d: DiagramData = { ...newDiagram(layout), items: ['Plan', 'Build', 'Test', 'Ship', 'Learn'].map((text) => ({ text })) };
      const g = makeDataBlock(d, box);
      expect(texts(g)).toEqual(['Plan', 'Build', 'Test', 'Ship', 'Learn']);
      expect(g.children.filter((n) => n.name === 'Arrow')).toHaveLength(4);
      const boxes = g.children.filter((n) => /^Step \d/.test(n.name));
      expect(boxes).toHaveLength(5);
      const along = layout === 'process' ? boxes.map((b) => b.x) : boxes.map((b) => b.y);
      expect([...along].sort((p, q) => p - q)).toEqual(along);
    }
  });

  it('a hierarchy puts each child below its parent, and the parent over the middle of its children', () => {
    const items = diagramFromText('Director\n\tSales\n\t\tNorth\n\t\tSouth\n\tOperations', 'hierarchy');
    expect(items.map((i) => i.level ?? 0)).toEqual([0, 1, 2, 2, 1]);
    const g = makeDataBlock({ ...newDiagram('hierarchy'), items }, box);
    const b = (name: string) => g.children.find((n) => n.name === name && n.type === 'rect')!;
    expect(b('Sales').y).toBeGreaterThan(b('Director').y);
    expect(b('North').y).toBeGreaterThan(b('Sales').y);
    const mid = (n: DesignNode) => n.x + n.w / 2;
    expect(Math.abs(mid(b('Sales')) - (mid(b('North')) + mid(b('South'))) / 2)).toBeLessThan(1);
  });

  it('reads and writes the items as lines, keeping notes', () => {
    const d: DiagramData = { ...newDiagram('timeline'), items: [{ text: 'Kick-off', note: 'March' }, { text: 'Launch', note: 'June' }] };
    expect(diagramToText(d)).toBe('Kick-off — March\nLaunch — June');
    expect(diagramFromText(diagramToText(d), 'timeline')).toEqual(d.items);
    expect(diagramFromText('Option A\n- Cheaper\n- Slower\nOption B\n- Faster', 'comparison')).toEqual([
      { text: 'Option A', note: 'Cheaper\nSlower' }, { text: 'Option B', note: 'Faster' },
    ]);
    // Hyphenated words are not split as notes.
    expect(diagramFromText('Follow-up call', 'process')).toEqual([{ text: 'Follow-up call' }]);
  });

  it('is saved and read back, and redrawn when resized', () => {
    const g = makeDataBlock({ ...newDiagram('pyramid'), items: [{ text: 'Vision' }, { text: 'Goals' }, { text: 'Tasks' }] }, box);
    const back = normalizeDataBlock(JSON.parse(JSON.stringify(g.data)));
    expect(back).toEqual(g.data);
    expect(normalizeDataBlock({ kind: 'diagram', layout: 'nope', items: [{ text: 'x' }] })).toBeUndefined();
    expect(normalizeDataBlock({ kind: 'diagram', layout: 'venn', items: [] })).toBeUndefined();
    const [bigger] = refreshDataBlocks([{ ...g, w: 900, h: 400 }]) as GroupNode[];
    expect(bigger.children.find((n) => n.name === 'Level 3')!.w).toBeGreaterThan(g.children.find((n) => n.name === 'Level 3')!.w);
  });

  it('describes the diagram in words for screen readers', () => {
    const d: DiagramData = { ...newDiagram('cycle'), items: [{ text: 'Plan' }, { text: 'Do' }, { text: 'Check' }, { text: 'Act' }] };
    expect(describeDiagram(d)).toBe('Cycle diagram: Plan; Do; Check; Act');
  });

  it('goes into PowerPoint as separate editable shapes and text, not a picture', async () => {
    const p0 = newPresentation('Diagram');
    const a0 = p0.deck.artboards[0];
    const g = makeDataBlock({ ...newDiagram('process'), items: ['Survey', 'Quote', 'Fit'].map((text) => ({ text })) }, box);
    const p = { ...p0, deck: { ...p0.deck, artboards: [{ ...a0, children: [g] }] } };
    const r = await presentationPptx(p);
    const zip = await JSZip.loadAsync(await new Promise<ArrayBuffer>((res, rej) => { const fr = new FileReader(); fr.onload = () => res(fr.result as ArrayBuffer); fr.onerror = rej; fr.readAsArrayBuffer(r.blob); }));
    const xml = await zip.file('ppt/slides/slide1.xml')!.async('string');
    for (const t of ['Survey', 'Quote', 'Fit']) expect(xml).toContain(`<a:t>${t}</a:t>`);
    expect(xml).not.toContain('<p:pic>');
    expect((xml.match(/<p:sp>/g) ?? []).length).toBeGreaterThanOrEqual(8);
    expect(r.report.some((l) => /picture/.test(l))).toBe(false);
  });
});
