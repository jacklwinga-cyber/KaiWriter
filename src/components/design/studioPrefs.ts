/**
 * KaiStudio workspace preferences: rulers, grid, minimap, theme, tool rail and keyboard
 * shortcuts. They belong to this browser (not to a design), so they live in localStorage.
 */
import { useCallback, useState } from 'react';
import { UNIT_PT, type Unit } from '../../lib/design/model';
import type { Tool } from './editorTypes';

export type StudioCommand = 'rulers' | 'grid' | 'snapGrid' | 'focus' | 'minimap' | 'fit';
export type ShortcutId = Tool | StudioCommand;

export const TOOL_LIST: Array<{ id: Tool; label: string; icon: string; key: string }> = [
  { id: 'select', label: 'Select', icon: '➤', key: 'V' },
  { id: 'hand', label: 'Pan', icon: '✋', key: 'H' },
  { id: 'pen', label: 'Pen (Bézier path)', icon: '✒', key: 'N' },
  { id: 'pencil', label: 'Pencil (freehand)', icon: '✎', key: 'B' },
  { id: 'rect', label: 'Rectangle', icon: '▭', key: 'R' },
  { id: 'ellipse', label: 'Ellipse', icon: '◯', key: 'O' },
  { id: 'polygon', label: 'Polygon', icon: '⬡', key: 'P' },
  { id: 'star', label: 'Star', icon: '☆', key: 'S' },
  { id: 'line', label: 'Line', icon: '／', key: 'L' },
  { id: 'text', label: 'Text', icon: 'T', key: 'T' },
];
export const COMMAND_LIST: Array<{ id: StudioCommand; label: string; key: string }> = [
  { id: 'rulers', label: 'Show or hide rulers and guides', key: 'Shift+R' },
  { id: 'grid', label: 'Show or hide the grid', key: "Ctrl+'" },
  { id: 'snapGrid', label: 'Snap to grid on or off', key: "Ctrl+Shift+'" },
  { id: 'minimap', label: 'Show or hide the minimap', key: 'Shift+M' },
  { id: 'focus', label: 'Full-screen focus mode', key: 'F' },
  { id: 'fit', label: 'Fit the artboard in the window', key: 'Ctrl+0' },
];
/** Shortcuts that stay fixed (listed in the dialog so people know they are taken). */
export const FIXED_SHORTCUTS: Array<[string, string]> = [
  ['Ctrl+Z', 'Undo'], ['Ctrl+Shift+Z', 'Redo'], ['Ctrl+Y', 'Redo'], ['Ctrl+C', 'Copy'], ['Ctrl+X', 'Cut'], ['Ctrl+V', 'Paste'],
  ['Ctrl+D', 'Duplicate'], ['Ctrl+A', 'Select all'], ['Ctrl+G', 'Group'], ['Ctrl+Shift+G', 'Ungroup'], ['Ctrl+]', 'Bring forward'],
  ['Ctrl+[', 'Send backward'], ['Ctrl++', 'Zoom in'], ['Ctrl+-', 'Zoom out'], ['Space', 'Pan while held'], ['Delete', 'Delete'],
  ['Escape', 'Deselect'], ['Arrow keys', 'Nudge (Shift: ×10)'],
];
export const DEFAULT_SHORTCUTS: Record<ShortcutId, string> = Object.fromEntries([
  ...TOOL_LIST.map((t) => [t.id, t.key]), ...COMMAND_LIST.map((c) => [c.id, c.key]),
]) as Record<ShortcutId, string>;

export interface StudioPrefs {
  rulers: boolean;
  grid: boolean;
  snapGrid: boolean;
  /** Grid spacing in the artboard's own unit. */
  gridStep: Record<Unit, number>;
  minimap: boolean;
  theme: 'auto' | 'light' | 'dark';
  railCollapsed: boolean;
  /** Lighter effects while editing, for slower devices. Export always uses full quality. */
  liteEffects: boolean;
  shortcuts: Record<ShortcutId, string>;
}
export const DEFAULT_PREFS: StudioPrefs = {
  rulers: true, grid: false, snapGrid: false, gridStep: { mm: 5, px: 10, in: 0.125, pt: 10 }, minimap: true,
  theme: 'auto', railCollapsed: false, liteEffects: false, shortcuts: DEFAULT_SHORTCUTS,
};
const KEY = 'kw-studio-prefs';

export function loadPrefs(): StudioPrefs {
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) ?? 'null') as Partial<StudioPrefs> | null;
    if (!raw || typeof raw !== 'object') return DEFAULT_PREFS;
    const bool = (v: unknown, d: boolean) => (typeof v === 'boolean' ? v : d);
    const step = { ...DEFAULT_PREFS.gridStep };
    for (const u of Object.keys(step) as Unit[]) { const v = Number(raw.gridStep?.[u]); if (v > 0 && v <= 1000) step[u] = v; }
    const shortcuts = { ...DEFAULT_SHORTCUTS };
    for (const id of Object.keys(shortcuts) as ShortcutId[]) { const v = raw.shortcuts?.[id]; if (typeof v === 'string' && v.length <= 24) shortcuts[id] = v; }
    return {
      rulers: bool(raw.rulers, true), grid: bool(raw.grid, false), snapGrid: bool(raw.snapGrid, false), gridStep: step,
      minimap: bool(raw.minimap, true), theme: raw.theme === 'light' || raw.theme === 'dark' ? raw.theme : 'auto',
      railCollapsed: bool(raw.railCollapsed, false), liteEffects: bool(raw.liteEffects, false), shortcuts,
    };
  } catch { return DEFAULT_PREFS; }
}
export function savePrefs(p: StudioPrefs) { try { localStorage.setItem(KEY, JSON.stringify(p)); } catch { /* private mode: keep for this visit */ } }

export function usePrefs() {
  const [prefs, setPrefs] = useState<StudioPrefs>(loadPrefs);
  const update = useCallback((patch: Partial<StudioPrefs> | ((p: StudioPrefs) => Partial<StudioPrefs>)) => {
    setPrefs((p) => { const next = { ...p, ...(typeof patch === 'function' ? patch(p) : patch) }; savePrefs(next); return next; });
  }, []);
  return [prefs, update] as const;
}

/** Grid spacing for an artboard, in points. */
export function gridPt(prefs: StudioPrefs, unit: Unit): number { return prefs.gridStep[unit] * UNIT_PT[unit]; }

const CODE_KEYS: Record<string, string> = { Quote: "'", Semicolon: ';', Comma: ',', Period: '.', Slash: '/', BracketLeft: '[', BracketRight: ']', Minus: '-', Equal: '=', Backquote: '`', Backslash: '\\' };
/**
 * "Ctrl+Shift+K" for a key event (⌘ counts as Ctrl), or null for a lone modifier. Letters,
 * digits and punctuation come from the physical key, so Shift or Option do not change them.
 */
export function comboOf(e: Pick<KeyboardEvent, 'key' | 'code' | 'ctrlKey' | 'metaKey' | 'shiftKey' | 'altKey'>): string | null {
  if (['Control', 'Meta', 'Shift', 'Alt', 'CapsLock', 'Tab', 'Dead'].includes(e.key)) return null;
  const code = e.code ?? '';
  const key = code.startsWith('Key') ? code.slice(3) : code.startsWith('Digit') ? code.slice(5) : CODE_KEYS[code]
    ?? (e.key === ' ' ? 'Space' : e.key.length === 1 ? e.key.toUpperCase() : e.key);
  return [e.ctrlKey || e.metaKey ? 'Ctrl' : '', e.altKey ? 'Alt' : '', e.shiftKey ? 'Shift' : '', key].filter(Boolean).join('+');
}
/** Shortcut ids sharing one combo, so the dialog can warn about clashes. */
export function clashes(map: Record<ShortcutId, string>): Map<string, ShortcutId[]> {
  const by = new Map<string, ShortcutId[]>();
  for (const [id, k] of Object.entries(map) as Array<[ShortcutId, string]>) if (k) by.set(k.toLowerCase(), [...(by.get(k.toLowerCase()) ?? []), id]);
  for (const [k] of FIXED_SHORTCUTS) { const ids = by.get(k.toLowerCase()); if (ids) by.set(k.toLowerCase(), [...ids, 'fixed' as ShortcutId]); }
  return new Map([...by].filter(([, ids]) => ids.length > 1));
}

/** Ruler thickness in screen pixels. */
export const RULER = 20;

/** A tick spacing (in the artboard's unit) at least `minPx` apart on screen. */
export function rulerStep(ptPerUnit: number, zoom: number, minPx = 50): number {
  const unitPx = ptPerUnit * zoom;
  for (let k = -3; k <= 6; k++) for (const m of [1, 2, 5]) { const s = m * 10 ** k; if (s * unitPx >= minPx) return s; }
  return 1e6;
}
