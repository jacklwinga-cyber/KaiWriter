import { describe, expect, it } from 'vitest';
import {
  chartFromGrid, drawDataBlock, formatNumber, gridFromChart, makeDataBlock, newChart, newTable, normalizeDataBlock, parseDelimited, parseNumber, refreshDataBlocks,
} from '../design/dataBlock';
import { moveNode, resizeNode, type GroupNode, type TextNode } from '../design/model';
import { normalizeDesign } from '../design/designStore';

const texts = (g: GroupNode) => g.children.filter((n): n is TextNode => n.type === 'text').map((t) => t.text);

describe('tables and charts on slides', () => {
  it('reads numbers the way people type them, and formats them', () => {
    expect(parseNumber('£1,200')).toBe(1200);
    expect(parseNumber('12%')).toBe(12);
    expect(parseNumber('(300)')).toBe(-300);
    expect(parseNumber('−4.5')).toBe(-4.5);
    expect(parseNumber('Kitchen')).toBeNull();
    expect(formatNumber(14000, 'gbp')).toBe('£14,000');
    expect(formatNumber(12.5, 'percent')).toBe('12.5%');
    expect(formatNumber(-250, 'usd')).toBe('−$250');
    expect(formatNumber(1234.5, 'decimal')).toBe('1,234.50');
  });

  it('splits pasted spreadsheet rows, CSV with quotes, and semicolon files', () => {
    expect(parseDelimited('Room\tCost\nKitchen\t£14,000\n')).toEqual([['Room', 'Cost'], ['Kitchen', '£14,000']]);
    expect(parseDelimited('a,"b, c",d\n1,"say ""hi""",3')).toEqual([['a', 'b, c', 'd'], ['1', 'say "hi"', '3']]);
    expect(parseDelimited('x;y\n1;2')).toEqual([['x', 'y'], ['1', '2']]);
    expect(parseDelimited('a,b\nonly')).toEqual([['a', 'b'], ['only', '']]);
  });

  it('turns a grid into chart data and back, and says how many cells were not numbers', () => {
    const { data, skipped } = chartFromGrid([['', 'Cost', 'Days'], ['Kitchen', '£14,000', '12'], ['Bathroom', 'tbc', '8']], newChart('column'));
    expect(data.categories).toEqual(['Kitchen', 'Bathroom']);
    expect(data.series.map((s) => [s.name, s.values])).toEqual([['Cost', [14000, 0]], ['Days', [12, 8]]]);
    expect(skipped).toBe(1);
    expect(gridFromChart(data)[1]).toEqual(['Kitchen', '14000', '12']);
  });

  it('draws a table from its data: every cell, header text and alternating rows', () => {
    const g = makeDataBlock({ ...newTable(3, 2), rows: [['Room', 'Cost'], ['Kitchen', '£14,000'], ['Bath', '£9,500']] }, { x: 10, y: 20, w: 400, h: 90 });
    expect(texts(g)).toEqual(['Room', 'Cost', 'Kitchen', '£14,000', 'Bath', '£9,500']);
    expect(g.children.filter((n) => n.type === 'rect' && n.name.startsWith('Cell'))).toHaveLength(6);
    const money = g.children.find((n) => n.type === 'text' && n.text === '£14,000') as TextNode;
    expect(money.align).toBe('right');
    expect((g.children.find((n) => n.type === 'text' && n.text === 'Room') as TextNode).fontWeight).toBe(700);
    expect({ x: g.x, y: g.y, w: g.w, h: g.h }).toEqual({ x: 10, y: 20, w: 400, h: 90 });
  });

  it('draws every chart type, with legend, labels and gridlines only when asked', () => {
    for (const kind of ['column', 'bar', 'line', 'area', 'pie', 'doughnut'] as const) {
      const g = makeDataBlock({ ...newChart(kind), title: 'Example', dataLabels: true }, { x: 0, y: 0, w: 480, h: 300 });
      expect(texts(g)).toContain('Example');
      expect(g.children.length).toBeGreaterThan(6);
      for (const n of g.children) { expect(n.x).toBeGreaterThanOrEqual(-0.5); expect(n.x + n.w).toBeLessThanOrEqual(480.5); expect(n.locked).toBe(true); }
    }
    const pie = makeDataBlock(newChart('pie'), { x: 0, y: 0, w: 300, h: 300 });
    expect(pie.children.filter((n) => n.type === 'path')).toHaveLength(4);
    const plain = makeDataBlock({ ...newChart('column'), legend: false, gridlines: false, dataLabels: false }, { x: 0, y: 0, w: 400, h: 300 });
    expect(plain.children.some((n) => n.name.startsWith('Legend'))).toBe(false);
    expect(plain.children.filter((n) => n.name === 'Gridline')).toHaveLength(1); // the zero line stays
  });

  it('draws again when moved or resized, and never shrinks when moved', () => {
    const g = makeDataBlock(newChart('line'), { x: 0, y: 0, w: 400, h: 300 });
    const moved = refreshDataBlocks([moveNode(g, 30, 40)])[0] as GroupNode;
    expect({ x: moved.x, y: moved.y, w: moved.w, h: moved.h }).toEqual({ x: 30, y: 40, w: 400, h: 300 });
    const big = refreshDataBlocks([resizeNode(g, { x: 0, y: 0, w: 800, h: 450 })])[0] as GroupNode;
    expect({ w: big.w, h: big.h }).toEqual({ w: 800, h: 450 }); // drawn for the new box (to the hundredth of a point)
    expect(big.data?.box).toEqual({ x: 0, y: 0, w: 800, h: 450 });
    const same = [g];
    expect(refreshDataBlocks(same)).toBe(same);
  });

  it('keeps the data through saving and refuses bad data', () => {
    const g = drawDataBlock(makeDataBlock(newChart('pie'), { x: 0, y: 0, w: 300, h: 300 }) as GroupNode & { data: NonNullable<GroupNode['data']> });
    const d = normalizeDesign({ format: 'kaiwriter-design', version: 2, id: 'd', name: 'x', artboards: [{ id: 'a', name: 'A', x: 0, y: 0, w: 960, h: 540, background: '#FFFFFF', children: [g] }] });
    const back = d!.artboards[0].children[0] as GroupNode;
    expect(back.data).toMatchObject({ kind: 'chart', chart: 'pie', categories: ['Item 1', 'Item 2', 'Item 3', 'Item 4'] });
    expect(normalizeDataBlock({ kind: 'chart', categories: [], series: [] })).toBeUndefined();
    expect(normalizeDataBlock({ kind: 'table', rows: [['a', 'b'], ['c']], cols: [5, 5] })).toMatchObject({ rows: [['a', 'b'], ['c', '']], cols: [0.5, 0.5] });
    expect(normalizeDataBlock({ kind: 'script', code: 'x' })).toBeUndefined();
  });
});
