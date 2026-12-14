import { describe, expect, it, beforeEach } from 'vitest';
import { newDesign, snapBox, PT_PER_MM } from '../design/model';
import { normalizeDesign } from '../design/designStore';
import { clashes, comboOf, DEFAULT_SHORTCUTS, gridPt, loadPrefs, rulerStep, savePrefs, DEFAULT_PREFS } from '../../components/design/studioPrefs';

const key = (k: string, code: string, mods: Partial<KeyboardEvent> = {}) => ({ key: k, code, ctrlKey: false, metaKey: false, shiftKey: false, altKey: false, ...mods });

describe('KaiStudio workspace', () => {
  beforeEach(() => localStorage.clear());

  it('names key combinations from the physical key', () => {
    expect(comboOf(key('r', 'KeyR'))).toBe('R');
    expect(comboOf(key('R', 'KeyR', { shiftKey: true }))).toBe('Shift+R');
    expect(comboOf(key('"', 'Quote', { ctrlKey: true, shiftKey: true }))).toBe("Ctrl+Shift+'");
    expect(comboOf(key('0', 'Digit0', { metaKey: true }))).toBe('Ctrl+0');
    expect(comboOf(key('Shift', 'ShiftLeft', { shiftKey: true }))).toBeNull();
  });

  it('has no clashing default shortcuts, and finds clashes', () => {
    expect(clashes(DEFAULT_SHORTCUTS).size).toBe(0);
    expect([...clashes({ ...DEFAULT_SHORTCUTS, rect: 'V' }).values()][0]).toEqual(expect.arrayContaining(['select', 'rect']));
  });

  it('keeps preferences and ignores damaged values', () => {
    savePrefs({ ...DEFAULT_PREFS, grid: true, theme: 'dark', shortcuts: { ...DEFAULT_SHORTCUTS, pencil: 'Shift+P' } });
    const p = loadPrefs();
    expect(p.grid).toBe(true); expect(p.theme).toBe('dark'); expect(p.shortcuts.pencil).toBe('Shift+P');
    localStorage.setItem('kw-studio-prefs', JSON.stringify({ theme: 'neon', gridStep: { mm: -4 }, shortcuts: { rect: 42 } }));
    const q = loadPrefs();
    expect(q.theme).toBe('auto'); expect(q.gridStep.mm).toBe(5); expect(q.shortcuts.rect).toBe('R');
    expect(gridPt(q, 'mm')).toBeCloseTo(5 * PT_PER_MM);
  });

  it('chooses readable ruler steps', () => {
    expect(rulerStep(PT_PER_MM, 1)).toBe(20); // 20 mm ≈ 57 px apart
    expect(rulerStep(PT_PER_MM, 8)).toBe(5);
    expect(rulerStep(0.75, 0.1)).toBe(1000);
  });

  it('snaps to ruler guides and to the grid', () => {
    const ab = { w: 500, h: 500, safe: 0, guides: [{ axis: 'x' as const, at: 203 }] };
    const s = snapBox({ x: 200, y: 50, w: 40, h: 40 }, [], ab, 6);
    expect(s.dx).toBe(3);
    expect(s.guides.some((g) => g.axis === 'x' && g.at === 203)).toBe(true);
    const grid = snapBox({ x: 113, y: 77, w: 10, h: 10 }, [], { w: 500, h: 500, safe: 0 }, 2, 20);
    expect([113 + grid.dx, 77 + grid.dy]).toEqual([120, 80]);
  });

  it('saves ruler guides with the design and checks them on open', () => {
    const d = newDesign();
    d.artboards[0].guides = [{ axis: 'y', at: 120.5 }, { axis: 'z', at: 1 } as never, { axis: 'x', at: Number.NaN }];
    const back = normalizeDesign(JSON.parse(JSON.stringify(d)))!;
    expect(back.artboards[0].guides).toEqual([{ axis: 'y', at: 120.5 }]);
    expect(normalizeDesign(JSON.parse(JSON.stringify(newDesign())))!.artboards[0].guides).toBeUndefined();
  });
});
