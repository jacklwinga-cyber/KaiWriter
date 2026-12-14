import { it, expect, afterEach, vi } from 'vitest';
import { initialRibbonCollapsed, saveRibbonCollapsed, isToggleRibbonShortcut } from '../../components/layout/ribbonCollapse';

afterEach(() => { localStorage.clear(); vi.unstubAllGlobals(); });
const screen = (phone: boolean) => vi.stubGlobal('matchMedia', (q: string) => ({ matches: phone && q.includes('600px') }));

it('starts collapsed on phones and expanded on larger screens', () => {
  screen(true); expect(initialRibbonCollapsed()).toBe(true);
  screen(false); expect(initialRibbonCollapsed()).toBe(false);
});

it('remembers the choice over the screen size', () => {
  screen(true); saveRibbonCollapsed(false); expect(initialRibbonCollapsed()).toBe(false);
  screen(false); saveRibbonCollapsed(true); expect(initialRibbonCollapsed()).toBe(true);
});

it('recognises Ctrl+F1 and Cmd+F1 only', () => {
  const k = (o: Partial<KeyboardEvent>) => isToggleRibbonShortcut({ key: 'F1', ctrlKey: false, metaKey: false, altKey: false, shiftKey: false, ...o });
  expect(k({ ctrlKey: true })).toBe(true);
  expect(k({ metaKey: true })).toBe(true);
  expect(k({})).toBe(false);
  expect(k({ ctrlKey: true, shiftKey: true })).toBe(false);
});
